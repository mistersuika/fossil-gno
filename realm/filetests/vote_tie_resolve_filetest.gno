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
const saltA = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"
const saltB = "202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f"

func tick(n int64) { ctx := testing.GetContext(); ctx.Time = time.Unix(n, 0); testing.SetContext(ctx) }
func main(cur realm) {
	tick(1700000000)
	testing.SetRealm(testing.NewUserRealm(alice))
	h := fossil.Commitment(runtime.ChainID(), 1, alice, true, saltA)
	_ = h
	testing.IssueCoins(chain.PackageAddress(fossil.RealmPath), chain.Coins{chain.NewCoin("ugnot", fossil.MinStake)})
	testing.SetOriginSend(chain.Coins{chain.NewCoin("ugnot", fossil.MinStake)})
	fossil.Submit(cross(cur), 1, "Title", "Description", "Science", h, fossil.MinStake)
	testing.SetRealm(testing.NewUserRealm(bob))
	hb := fossil.Commitment(runtime.ChainID(), 1, bob, false, saltB)
	testing.IssueCoins(chain.PackageAddress(fossil.RealmPath), chain.Coins{chain.NewCoin("ugnot", fossil.MinStake)})
	testing.SetOriginSend(chain.Coins{chain.NewCoin("ugnot", fossil.MinStake)})
	fossil.Commit(cross(cur), 1, hb)
	tick(1700259200)
	testing.SetRealm(testing.NewUserRealm(alice))
	testing.SetOriginSend(nil)
	fossil.Reveal(cross(cur), 1, true, saltA)
	testing.SetRealm(testing.NewUserRealm(bob))
	testing.SetOriginSend(nil)
	fossil.Reveal(cross(cur), 1, false, saltB)
	tick(1700432000)
	testing.SetOriginSend(nil)
	fossil.Resolve(cross(cur), 1)
	testing.SetOriginSend(nil)
	fossil.Resolve(cross(cur), 1)
}

// Error:
// already resolved
