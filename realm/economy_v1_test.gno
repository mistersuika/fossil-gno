package fossil

import (
	"strconv"
	"testing"
)

func TestCancelledRefundsRemainReserved(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1731000000)
	id := stakedSubmit(cur, t, 2000034, 2000034, true)
	stakedCommit(cur, id, bob, false, saltB)
	stakedCommit(cur, id, carol, true, saltA)
	claim, _ := Get(id)
	setNow(claim.RevealEnd)
	as(carol)
	if resolveCall(cur, id) != ResultCancelled {
		t.Fatal("expected CANCELLED")
	}
	claim, _ = Get(id)
	if claim.ProposerPayout != 0 || claim.PoolRemaining != 6000102 ||
		claim.BonusCutoff != "" || claim.Winners != 0 {
		t.Fatalf("cancelled rights: %+v", claim)
	}
	assertAccounting(t, id, 6000102, 0, 6000102)
	if claimAs(cur, id, bob) != 2000034 {
		t.Fatal("bob refund")
	}
	assertAccounting(t, id, 6000102, 2000034, 4000068)
	if revive(func() { claimAs(cur, id, bob) }) == nil ||
		revive(func() { claimAs(cur, id, address("g1outsider")) }) == nil {
		t.Fatal("duplicate or outsider refund accepted")
	}
	assertAccounting(t, id, 6000102, 2000034, 4000068)
	if claimAs(cur, id, alice) != 2000034 {
		t.Fatal("proposer must reclaim only own stake")
	}
	claim, _ = Get(id)
	if claim.ClaimsPaid != 2 || claim.PoolRemaining != 2000034 {
		t.Fatal("unclaimed carol stake must remain reserved")
	}
	accounted, balance := Escrow()
	if accounted != 2000034 || balance != 2000034 {
		t.Fatalf("unclaimed reserve %d / %d", accounted, balance)
	}
	if claimAs(cur, id, carol) != 2000034 {
		t.Fatal("last refund")
	}
	assertAccounting(t, id, 6000102, 6000102, 0)
}

func TestUnitBonusIndependentOfRevealAndWithdrawalOrder(cur realm, t *testing.T) {
	for run := 0; run < 2; run++ {
		resetTestClaims()
		setNow(1732000000 + int64(run)*1000000)
		id := stakedSubmit(cur, t, 2000034, 2000034, true)
		stakedCommit(cur, id, bob, true, saltB)
		stakedCommit(cur, id, carol, false, saltA)
		claim, _ := Get(id)
		setNow(claim.CommitEnd)
		if run == 0 {
			as(alice)
			revealCall(cur, id, true, saltA)
			as(bob)
			revealCall(cur, id, true, saltB)
		} else {
			as(bob)
			revealCall(cur, id, true, saltB)
			as(alice)
			revealCall(cur, id, true, saltA)
		}
		as(carol)
		revealCall(cur, id, false, saltA)
		// The index survives separate realm calls and an unrelated claim write.
		index := ledger(id).root
		if index.yes != 2 || index.no != 1 || rankCount(index,ResultTie) != 3 {
			t.Fatal("revealed address index was not persisted")
		}
		key := string(selectWinner(index,ResultTrue,1))
		if key != string(alice) {
			t.Fatalf("canonical first address = %s", key)
		}
		setNow(claim.RevealEnd)
		as(carol)
		if resolveCall(cur, id) != ResultTrue {
			t.Fatal("expected TRUE")
		}
		claim, _ = Get(id)
		if claim.ProposerPayout != 60001 || claim.WinnerPayout != 2970050 ||
			claim.BonusCutoff != alice || claim.PoolRemaining != 5940101 {
			t.Fatalf("wrong immutable payout plan: %+v", claim)
		}
		if run == 0 {
			if claimAs(cur, id, alice) != 2970051 || claimAs(cur, id, bob) != 2970050 {
				t.Fatal("normal order payouts")
			}
		} else if claimAs(cur, id, bob) != 2970050 || claimAs(cur, id, alice) != 2970051 {
			t.Fatal("reverse order payouts")
		}
		assertAccounting(t, id, 6000102, 6000102, 0)
	}
}

func TestManyWinnersReceiveAtMostOneUnit(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1735000000)
	id := stakedSubmit(cur, t, 2040034, 2040034, true)
	for i := 0; i < 33; i++ {
		wallet := address("g1many" + strconv.Itoa(10+i))
		stakedCommit(cur, id, wallet, true, saltB)
	}
	loser := address("g1loser")
	stakedCommit(cur, id, loser, false, saltA)
	claim, _ := Get(id)
	setNow(claim.CommitEnd)
	for i := 32; i >= 0; i-- {
		wallet := address("g1many" + strconv.Itoa(10+i))
		as(wallet)
		revealCall(cur, id, true, saltB)
	}
	as(loser)
	revealCall(cur, id, false, saltA)
	as(alice)
	revealCall(cur, id, true, saltA)
	setNow(claim.RevealEnd)
	as(loser)
	if resolveCall(cur, id) != ResultTrue {
		t.Fatal("expected TRUE")
	}
	claim, _ = Get(id)
	if claim.Winners != 34 || claim.ProposerPayout != 61201 ||
		claim.WinnerPayout != 2098234 || claim.BonusCutoff != address("g1many41") {
		t.Fatalf("34-winner plan: %+v", claim)
	}
	if claimAs(cur, id, address("g1many42")) != 2098234 {
		t.Fatal("last winner must not receive bonus")
	}
	for i := 41; i >= 10; i-- {
		if claimAs(cur, id, address("g1many"+strconv.Itoa(i))) != 2098235 {
			t.Fatal("each selected winner gets exactly one unit")
		}
	}
	if claimAs(cur, id, alice) != 2098235 ||
		revive(func() { claimAs(cur, id, loser) }) == nil {
		t.Fatal("first winner or losing wallet rights incorrect")
	}
	assertAccounting(t, id, 71401190, 71401190, 0)
}
