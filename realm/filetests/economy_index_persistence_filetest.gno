// PKGPATH: gno.land/r/suika/fossil/main
package main

import (
	"chain"
	"chain/runtime"
	"gno.land/r/suika/fossil/v1"
	"testing"
	"time"
)

const alice address = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"
const bob address = "g1njxh4leja7h52ea0lnq9crx3j6782g77nc7yd4"
const carol address = "g1zws0kzx0cugf0ajuqhaym7a7zsnqwhq2alnfa4"
const saltA = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"
const saltB = "202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f"

func tick(n int64) { ctx := testing.GetContext(); ctx.Time = time.Unix(n, 0); testing.SetContext(ctx) }
func stake() {
	testing.IssueCoins(chain.PackageAddress(fossil.RealmPath), chain.Coins{chain.NewCoin("ugnot", 2000034)})
	testing.SetOriginSend(chain.Coins{chain.NewCoin("ugnot", 2000034)})
}
func main(cur realm) {
	tick(1700000000)
	testing.SetRealm(testing.NewUserRealm(alice))
	stake()
	fossil.Submit(cross(cur), 1, "Title", "Description", "Science",
		fossil.Commitment(runtime.ChainID(), 1, alice, true, saltA), 2000034)
	testing.SetRealm(testing.NewUserRealm(bob))
	stake()
	fossil.Commit(cross(cur), 1, fossil.Commitment(runtime.ChainID(), 1, bob, true, saltB))
	testing.SetRealm(testing.NewUserRealm(carol))
	stake()
	fossil.Commit(cross(cur), 1, fossil.Commitment(runtime.ChainID(), 1, carol, false, saltA))
	tick(1700259200)
	testing.SetRealm(testing.NewUserRealm(bob))
	testing.SetOriginSend(nil)
	fossil.Reveal(cross(cur), 1, true, saltB)
	testing.SetRealm(testing.NewUserRealm(carol))
	fossil.Reveal(cross(cur), 1, false, saltA)
	testing.SetRealm(testing.NewUserRealm(alice))
	fossil.Reveal(cross(cur), 1, true, saltA)
	tick(1700432000)
	fossil.Resolve(cross(cur), 1)
	claim, ok := fossil.Get(1)
	if !ok || claim.BonusCutoff != alice || claim.ProposerPayout != 60001 {
		panic("indexed payout plan lost")
	}
	testing.SetRealm(testing.NewUserRealm(bob))
	if fossil.ClaimReward(cross(cur), 1) != 2970050 {
		panic("bob payout wrong")
	}
	testing.SetRealm(testing.NewUserRealm(alice))
	if fossil.ClaimReward(cross(cur), 1) != 2970051 {
		panic("alice payout wrong")
	}
	received, distributed, remaining := fossil.Accounting(1)
	if received != 6000102 || distributed != 6000102 || remaining != 0 {
		panic("payout conservation failed")
	}
	panic("index persisted across calls")
}

// Error:
// index persisted across calls
