// PKGPATH: gno.land/r/suika/fossil/main
package main

import (
	"chain"
	"gno.land/r/suika/fossil/v1"
	"testing"
)

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"))
	testing.IssueCoins(chain.PackageAddress(fossil.RealmPath), chain.Coins{chain.NewCoin("ugnot", fossil.MinStake)})
	testing.SetOriginSend(chain.Coins{chain.NewCoin("ugnot", fossil.MinStake)})
	fossil.Submit(cross(cur), fossil.Count()+1, "", "Description", "Science", "0000000000000000000000000000000000000000000000000000000000000000", fossil.MinStake)
}

// Error:
// title length must be 1..140 bytes
