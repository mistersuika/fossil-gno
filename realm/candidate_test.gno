package fossil

import (
	"chain"
	"chain/runtime"
	"testing"
)

// Independent small-state oracle. In address order, 0 means absent at Reveal,
// 1 means FALSE and 2 means TRUE. Fees use small amounts and direct arithmetic.
func TestCandidateThreeWalletMatrix(cur realm, t *testing.T) {
	resetTestClaims()
	users := []address{alice, bob, carol}
	salts := []string{saltA, saltB, saltA}
	stakes := []int64{1, 33, 34, 67, 100, 101}
	var issued int64
	for n := 0; n < 27; n++ {
		setNow(1700000000 + int64(n)*500000)
		choice := []int{n % 3, n / 3 % 3, n / 9}
		stake := MinStake + stakes[n%len(stakes)]
		id := stakedSubmit(cur, t, stake, stake+2, choice[0] == 2)
		stakedCommit(cur, id, bob, choice[1] == 2, saltB)
		stakedCommit(cur, id, carol, choice[2] == 2, saltA)
		issued += stake*3 + 2
		c, _ := Get(id)
		if c.CommitEnd-c.CreatedAt != 259200 || c.RevealEnd-c.CommitEnd != 172800 {
			t.Fatal("phase duration")
		}
		setNow(c.CommitEnd)
		var yes, no int
		for i := 2; i >= 0; i-- {
			if choice[i] == 0 {
				continue
			}
			as(users[i])
			revealCall(cur, id, choice[i] == 2, salts[i])
			if choice[i] == 2 {
				yes++
			} else {
				no++
			}
		}
		want := "CANCELLED"
		if yes > no {
			want = "TRUE"
		} else if no > yes {
			want = "FALSE"
		} else if yes > 0 {
			want = "TIE"
		}
		var recipients []address
		for i, user := range users {
			if want == "CANCELLED" || (want == "TIE" && choice[i] != 0) ||
				(want == "TRUE" && choice[i] == 2) || (want == "FALSE" && choice[i] == 1) {
				recipients = append(recipients, user)
			}
		}
		setNow(c.RevealEnd)
		before := testBalance(alice)
		as(carol)
		count := int64(len(recipients))
		fee := (3-count)*stake*3/100
		if resolveCall(cur, id) != want || testBalance(alice)-before != fee {
			t.Fatalf("outcome or proposer payment in case %d", n)
		}
		net := 3*stake - fee
		left := net
		for j := range recipients {
			i := (n + j) % len(recipients)
			user := recipients[i]
			amount := net / count
			if int64(i) < net%count {
				amount++
			}
			prior := testBalance(user)
			if claimAs(cur, id, user) != amount || testBalance(user)-prior != amount {
				t.Fatalf("entitlement in case %d, rank %d", n, i)
			}
			left -= amount
			assertAccounting(t, id, 3*stake, 3*stake-left, left)
			assertLedgerConservation(t, []uint64{id}, issued)
		}
		if left != 0 {
			t.Fatal("unallocated balance")
		}
	}
}

func TestCandidateReadIsolationAndRender(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1700000000)
	as(alice)
	title := "<em>Fossil</em>"
	description := "[label](https://example.invalid)\n# heading"
	hash := Commitment(runtime.ChainID(), 1, alice, true, saltA)
	id := submitCall(cur, 1, title, description, "Science", hash)
	c, ok := Get(id)
	v, voted := GetVote(id, alice)
	page := List(0, 1)
	if !ok || !voted || len(page) != 1 {
		t.Fatal("missing copies")
	}
	c.Title = "changed"
	v.Claimed = true
	page[0].PoolRemaining = 0
	fresh, _ := Get(id)
	record, _ := GetVote(id, alice)
	if fresh.Title != title || fresh.Description != description || fresh.PoolRemaining != MinStake || record.Claimed {
		t.Fatal("copy changed persistent state")
	}
	if Render("") != "# Fossil\n\nAffirmations enregistrées : 1" ||
		Render(description) != "Consultez Get(id) pour lire une affirmation." {
		t.Fatal("Render must only expose a count or fixed text")
	}
}

func TestCandidateSurplusSeparateFromReserves(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1700000000)
	testing.IssueCoins(chain.PackageAddress(RealmPath), chain.Coins{chain.NewCoin(StakeDenom, 17)})
	id := stakedSubmit(cur, t, 2000101, 2000111, false)
	c, _ := Get(id)
	setNow(c.RevealEnd)
	as(bob)
	if resolveCall(cur, id) != "CANCELLED" || claimAs(cur, id, alice) != 2000101 {
		t.Fatal("refund")
	}
	locked, balance := Escrow()
	if locked != 0 || balance != 17 || testBalance(alice) != 2000111 {
		t.Fatal("surplus must not be allocated to participants")
	}
}

func TestCandidateEncodingBounds(t *testing.T) {
	if !validTitle(longString(138)+"é") || validTitle(longString(139)+"é") ||
		!validDescription(longString(1998)+"é") || validDescription(longString(1999)+"é") {
		t.Fatal("limits are in bytes")
	}
	for _, s := range []string{"", saltA[:63], saltA+"0", "G"+saltA[1:], "A"+saltA[1:]} {
		expectPanic(t, func() { validateHex32(s) })
		expectPanic(t, func() { Commitment("dev", 1, alice, true, s) })
	}
}

// Exercise the same public caller policy for each entry point. Empty calls
// deliberately check the guard before any business validation or transfer.
func TestCandidateDirectCallerPolicy(cur realm, t *testing.T) {
	resetTestClaims()
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/demo/other"))
	testing.SetOriginSend(nil)
	calls := []func(){
		func() { Submit(cross(cur), 1, "", "", "", "", 0) },
		func() { Commit(cross(cur), 1, "") },
		func() { Reveal(cross(cur), 1, false, "") },
		func() { Resolve(cross(cur), 1) },
		func() { ClaimReward(cross(cur), 1) },
	}
	for i, call := range calls {
		if revive(call) != "direct wallet call required" {
			t.Fatalf("unexpected caller guard at entry %d", i)
		}
	}
	locked, balance := Escrow()
	if Count() != 0 || locked != 0 || balance != 0 {
		t.Fatal("caller rejection changed state")
	}
}

func TestV1Minimum(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1700000000)
	if MinStake != 2000000 {
		t.Fatal("V1 minimum must be 2 GNOT")
	}
	for _, amount := range []int64{0, 1, 1999999} {
		if revive(func() { stakedSubmit(cur, t, amount, 2000000, true) }) == nil || Count() != 0 || lockedTotal != 0 {
			t.Fatal("below-minimum stake accepted")
		}
	}
	id := stakedSubmit(cur, t, 2000000, 2000000, true)
	stakedCommit(cur, id, bob, false, saltB)
	assertAccounting(t, id, 4000000, 0, 4000000)
}
