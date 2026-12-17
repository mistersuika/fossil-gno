package fossil

import (
	"chain"
	"chain/banker"
	"chain/runtime"
	"testing"
)

func testBalance(addr address) int64 {
	return banker.NewReadonlyBanker().GetCoin(addr, StakeDenom)
}
func stakedSubmit(cur realm, t *testing.T, stake, sent int64, proposerVote bool) uint64 {
	if sent < stake {
		t.Fatal("test setup: sent below stake")
	}
	as(alice)
	id := Count() + 1
	hash := Commitment(runtime.ChainID(), id, alice, proposerVote, saltA)
	testing.SetRealm(testing.NewUserRealm(alice))
	testing.SetOriginSend(chain.Coins{chain.NewCoin(StakeDenom, sent)})
	testing.IssueCoins(chain.PackageAddress(RealmPath), chain.Coins{chain.NewCoin(StakeDenom, sent)})
	return Submit(cross(cur), id, "Titre", "Description", "Science", hash, stake)
}
func stakedCommit(cur realm, id uint64, voter address, vote bool, salt string) {
	claim, _ := Get(id)
	hash := Commitment(claim.ChainID, id, voter, vote, salt)
	testing.SetRealm(testing.NewUserRealm(voter))
	testing.SetOriginSend(chain.Coins{chain.NewCoin(StakeDenom, claim.Stake)})
	testing.IssueCoins(chain.PackageAddress(RealmPath), chain.Coins{chain.NewCoin(StakeDenom, claim.Stake)})
	Commit(cross(cur), id, hash)
}
func claimAs(cur realm, id uint64, voter address) int64 {
	testing.SetRealm(testing.NewUserRealm(voter))
	testing.SetOriginSend(nil)
	return ClaimReward(cross(cur), id)
}

func TestEconomyInsufficientReservePreservesClaim(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1700000000)
	id := stakedSubmit(cur, t, 2000100, 2000100, true)
	claim, _ := Get(id)
	setNow(claim.CommitEnd)
	as(alice)
	revealCall(cur, id, true, saltA)
	setNow(claim.RevealEnd)
	as(bob)
	resolveCall(cur, id)
	pay(cross(cur), bob, 1) // simulation d'un déficit externe, impossible via l'API publique
	testing.SetRealm(testing.NewUserRealm(alice))
	testing.SetOriginSend(nil)
	if got := revive(func() { ClaimReward(cross(cur), id) }); got == nil {
		t.Fatal("underfunded withdrawal should abort")
	}
	claim, _ = Get(id)
	record, _ := GetVote(id, alice)
	if record.Claimed || claim.ClaimsPaid != 0 || claim.PoolRemaining != 2000100 {
		t.Fatal("failed withdrawal consumed claim")
	}
	testing.IssueCoins(chain.PackageAddress(RealmPath), chain.Coins{chain.NewCoin(StakeDenom, 1)})
	if claimAs(cur, id, alice) != 2000100 {
		t.Fatal("restored reserve did not allow withdrawal")
	}
	assertAccounting(t, id, 2000100, 2000100, 0)
}

func assertAccounting(t *testing.T, id uint64, wantReceived, wantDistributed, wantRemaining int64) {
	received, distributed, remaining := Accounting(id)
	if received != wantReceived || distributed != wantDistributed ||
		remaining != wantRemaining || received != distributed+remaining {
		t.Fatalf("accounting id=%d: received=%d distributed=%d remaining=%d", id, received, distributed, remaining)
	}
}

// Teste aussi les balances natives : Accounting seul est dérivé de PoolRemaining.
func assertLedgerConservation(t *testing.T, ids []uint64, issued int64) {
	var locked int64
	for _, id := range ids {
		received, paid, remaining := Accounting(id)
		if received != paid+remaining {
			t.Fatalf("claim %d: funds are not conserved", id)
		}
		locked = checkedAdd(locked, remaining)
	}
	accounted, balance := Escrow()
	if accounted != locked || balance != locked ||
		issued != balance+testBalance(alice)+testBalance(bob)+testBalance(carol) {
		t.Fatalf("ledger: issued=%d accounted=%d balance=%d wallets=%d/%d/%d",
			issued, accounted, balance,
			testBalance(alice), testBalance(bob), testBalance(carol))
	}
}

func TestEconomyLedgerEveryTransitionAndRepeatedCalls(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1700000000)
	first := stakedSubmit(cur, t, 2000101, 2000104, true)
	assertLedgerConservation(t, []uint64{first}, 2000104)
	second := stakedSubmit(cur, t, 2000037, 2000037, false)
	ids := []uint64{first, second}
	assertLedgerConservation(t, ids, 4000141)
	stakedCommit(cur, first, bob, true, saltB)
	assertLedgerConservation(t, ids, 6000242)
	stakedCommit(cur, first, carol, false, saltA)
	assertLedgerConservation(t, ids, 8000343)

	claim, _ := Get(first)
	setNow(claim.CommitEnd)
	as(alice)
	revealCall(cur, first, true, saltA)
	assertLedgerConservation(t, ids, 8000343)
	as(bob)
	revealCall(cur, first, true, saltB)
	assertLedgerConservation(t, ids, 8000343)
	as(carol)
	revealCall(cur, first, false, saltA)
	assertLedgerConservation(t, ids, 8000343)
	setNow(claim.RevealEnd)
	as(bob)
	if resolveCall(cur, first) != ResultTrue {
		t.Fatal("expected TRUE")
	}
	assertLedgerConservation(t, ids, 8000343)
	if claimAs(cur, first, alice) != 2970150 {
		t.Fatal("wrong first payout")
	}
	assertLedgerConservation(t, ids, 8000343)
	testing.SetRealm(testing.NewUserRealm(alice))
	testing.SetOriginSend(nil)
	if revive(func() { ClaimReward(cross(cur), first) }) == nil {
		t.Fatal("duplicate claim accepted")
	}
	assertLedgerConservation(t, ids, 8000343)
	if claimAs(cur, first, bob) != 2970150 {
		t.Fatal("wrong second payout")
	}
	assertLedgerConservation(t, ids, 8000343)
	if revive(func() { resolveCall(cur, first) }) == nil {
		t.Fatal("duplicate resolution accepted")
	}
	assertLedgerConservation(t, ids, 8000343)
	if resolveCall(cur, second) != ResultCancelled {
		t.Fatal("zero reveal must cancel")
	}
	assertLedgerConservation(t, ids, 8000343)
	if claimAs(cur, second, alice) != 2000037 {
		t.Fatal("cancelled proposer refund")
	}
	assertLedgerConservation(t, ids, 8000343)
	if testBalance(alice) != 5030193 || testBalance(bob) != 2970150 || testBalance(carol) != 0 {
		t.Fatal("unexpected final wallet balances")
	}
}

// Vérifie le solde natif du realm après les quatre issues dans un même état.
// Teste les droits unitaires et le remboursement CANCELLED.
func TestEconomyFourOutcomesShareOneEscrow(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1710000000)
	ids := []uint64{}
	var issued int64
	for i := 0; i < 4; i++ {
		id := stakedSubmit(cur, t, 2000034, 2000034, true)
		ids = append(ids, id)
		issued += 2000034
		assertLedgerConservation(t, ids, issued)
		stakedCommit(cur, id, bob, i == 0 || i == 3, saltB)
		issued += 2000034
		assertLedgerConservation(t, ids, issued)
		stakedCommit(cur, id, carol, i == 2, saltA)
		issued += 2000034
		assertLedgerConservation(t, ids, issued)
	}
	first, _ := Get(ids[0])
	as(alice)
	if revive(func() { revealCall(cur, ids[0], true, saltA) }) == nil ||
		revive(func() { resolveCall(cur, ids[0]) }) == nil {
		t.Fatal("premature phase call accepted")
	}
	assertLedgerConservation(t, ids, issued)
	setNow(first.CommitEnd)
	for i, id := range ids {
		if i == 3 {
			continue
		}
		as(alice)
		revealCall(cur, id, true, saltA)
		assertLedgerConservation(t, ids, issued)
		as(bob)
		revealCall(cur, id, i == 0, saltB)
		assertLedgerConservation(t, ids, issued)
		if i < 2 {
			as(carol)
			revealCall(cur, id, false, saltA)
			assertLedgerConservation(t, ids, issued)
		}
	}
	as(alice)
	if revive(func() { revealCall(cur, ids[0], true, saltA) }) == nil {
		t.Fatal("duplicate reveal accepted")
	}
	assertLedgerConservation(t, ids, issued)
	setNow(first.RevealEnd)
	as(carol)
	if revive(func() { revealCall(cur, ids[2], true, saltA) }) == nil {
		t.Fatal("late reveal accepted")
	}
	assertLedgerConservation(t, ids, issued)
	want := []string{ResultTrue, ResultFalse, ResultTie, ResultCancelled}
	for i, id := range ids {
		as(carol)
		if got := resolveCall(cur, id); got != want[i] {
			t.Fatalf("result id=%d got=%s want=%s", id, got, want[i])
		}
		assertLedgerConservation(t, ids, issued)
		if revive(func() { resolveCall(cur, id) }) == nil {
			t.Fatal("duplicate resolution accepted")
		}
		assertLedgerConservation(t, ids, issued)
	}
	for _, item := range []struct {
		id uint64
		wallet address
	}{
		{ids[0], alice}, {ids[0], bob},
		{ids[1], bob}, {ids[1], carol},
		{ids[2], alice}, {ids[2], bob},
	} {
		wantAmount := int64(2970050)
		if (item.id == ids[0] && item.wallet == alice) ||
			(item.id == ids[1] && item.wallet == bob) ||
			(item.id == ids[2] && item.wallet == alice) {
			wantAmount = 2970051
		}
		if got := claimAs(cur, item.id, item.wallet); got != wantAmount {
			t.Fatalf("payout id=%d got=%d", item.id, got)
		}
		assertLedgerConservation(t, ids, issued)
		if revive(func() { claimAs(cur, item.id, item.wallet) }) == nil {
			t.Fatal("duplicate payout accepted")
		}
		assertLedgerConservation(t, ids, issued)
	}
	for _, item := range []struct {
		id uint64
		wallet address
	}{
		{ids[0], carol}, {ids[1], alice},
		{ids[2], carol},
	} {
		if revive(func() { claimAs(cur, item.id, item.wallet) }) == nil {
			t.Fatal("ineligible payout accepted")
		}
		assertLedgerConservation(t, ids, issued)
	}
	for _, wallet := range []address{alice, bob, carol} {
		if claimAs(cur, ids[3], wallet) != 2000034 {
			t.Fatal("cancelled stake refund")
		}
		assertLedgerConservation(t, ids, issued)
	}
	if issued != 24000408 || testBalance(alice) != 8120139 ||
		testBalance(bob) != 10910185 || testBalance(carol) != 4970084 {
		t.Fatalf("final balances: issued=%d alice=%d bob=%d carol=%d",
			issued, testBalance(alice), testBalance(bob), testBalance(carol))
	}
	for _, id := range ids {
		assertAccounting(t, id, 6000102, 6000102, 0)
	}
}

func TestEconomyMajorityTrue(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1700000000)
	id := stakedSubmit(cur, t, 2000100, 2000100, true)
	stakedCommit(cur, id, bob, true, saltB)
	stakedCommit(cur, id, carol, false, saltA)
	claim, _ := Get(id)
	if claim.Stake != 2000100 || claim.PoolRemaining != 6000300 || claim.Commits != 3 {
		t.Fatal("stake registration")
	}
	assertAccounting(t, id, 6000300, 0, 6000300)
	setNow(claim.CommitEnd)
	as(alice)
	revealCall(cur, id, true, saltA)
	as(bob)
	revealCall(cur, id, true, saltB)
	as(carol)
	revealCall(cur, id, false, saltA)
	setNow(claim.RevealEnd)
	as(bob)
	if resolveCall(cur, id) != ResultTrue {
		t.Fatal("wrong result")
	}
	claim, _ = Get(id)
	if claim.Winners != 2 || claim.RewardPerWinner != 970048 ||
		claim.WinnerPayout != 2970148 || claim.ProposerPayout != 60003 || claim.BonusCutoff != alice {
		t.Fatalf("wrong payout plan: %+v", claim)
	}
	if testBalance(alice) != 60003 || testBalance(bob) != 0 || testBalance(carol) != 0 {
		t.Fatal("wrong immediate proposer payout")
	}
	assertAccounting(t, id, 6000300, 60003, 5940297)
	if claimAs(cur, id, alice) != 2970149 || claimAs(cur, id, bob) != 2970148 {
		t.Fatal("wrong winner payout")
	}
	if testBalance(alice) != 3030152 || testBalance(bob) != 2970148 || testBalance(carol) != 0 {
		t.Fatal("wrong final balances")
	}
	assertAccounting(t, id, 6000300, 6000300, 0)
	locked, actual := Escrow()
	if locked != 0 || actual != 0 {
		t.Fatalf("escrow: %d / %d", locked, actual)
	}
}

func TestEconomyProposerLoses(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1701000000)
	id := stakedSubmit(cur, t, 2000100, 2000100, true)
	stakedCommit(cur, id, bob, false, saltB)
	stakedCommit(cur, id, carol, false, saltA)
	claim, _ := Get(id)
	setNow(claim.CommitEnd)
	as(alice)
	revealCall(cur, id, true, saltA)
	as(bob)
	revealCall(cur, id, false, saltB)
	as(carol)
	revealCall(cur, id, false, saltA)
	setNow(claim.RevealEnd)
	as(alice)
	if resolveCall(cur, id) != ResultFalse {
		t.Fatal("wrong result")
	}
	if testBalance(alice) != 60003 {
		t.Fatal("losing proposer must receive fee only")
	}
	claimAs(cur, id, bob)
	claimAs(cur, id, carol)
	if testBalance(alice) != 60003 || testBalance(bob) != 2970149 || testBalance(carol) != 2970148 {
		t.Fatal("wrong balances with losing proposer")
	}
	assertAccounting(t, id, 6000300, 6000300, 0)
}

func TestEconomyTieAndNoReveal(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1702000000)
	tie := stakedSubmit(cur, t, 2000100, 2000100, true)
	stakedCommit(cur, tie, bob, false, saltB)
	claim, _ := Get(tie)
	setNow(claim.CommitEnd)
	as(alice)
	revealCall(cur, tie, true, saltA)
	as(bob)
	revealCall(cur, tie, false, saltB)
	setNow(claim.RevealEnd)
	as(carol)
	if resolveCall(cur, tie) != ResultTie {
		t.Fatal("tie result")
	}
	claim, _ = Get(tie)
	if claim.RewardPerWinner != 0 || claim.ProposerPayout != 0 || claim.WinnerPayout != 2000100 {
		t.Fatal("perfect tie must refund revealers")
	}
	claimAs(cur, tie, alice)
	claimAs(cur, tie, bob)
	if testBalance(alice) != 2000100 || testBalance(bob) != 2000100 {
		t.Fatal("wrong tie refunds")
	}
	assertAccounting(t, tie, 4000200, 4000200, 0)

	zero := stakedSubmit(cur, t, 2000100, 2000100, true)
	stakedCommit(cur, zero, bob, false, saltB)
	claim, _ = Get(zero)
	setNow(claim.RevealEnd)
	as(carol)
	if resolveCall(cur, zero) != ResultCancelled {
		t.Fatal("zero reveal must cancel")
	}
	claim, _ = Get(zero)
	if claim.ProposerPayout != 0 || claim.PoolRemaining != 4000200 || claim.Winners != 0 {
		t.Fatal("zero reveal payout plan")
	}
	if testBalance(alice) != 2000100 || testBalance(bob) != 2000100 {
		t.Fatal("cancelled resolution must reserve both stakes")
	}
	assertAccounting(t, zero, 4000200, 0, 4000200)
	if claimAs(cur, zero, bob) != 2000100 || claimAs(cur, zero, alice) != 2000100 {
		t.Fatal("cancelled refunds")
	}
	assertAccounting(t, zero, 4000200, 4000200, 0)
}

func TestEconomyTieWithNonRevealer(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1703000000)
	id := stakedSubmit(cur, t, 2000100, 2000100, true)
	stakedCommit(cur, id, bob, false, saltB)
	stakedCommit(cur, id, carol, true, saltA)
	claim, _ := Get(id)
	setNow(claim.CommitEnd)
	as(alice)
	revealCall(cur, id, true, saltA)
	as(bob)
	revealCall(cur, id, false, saltB)
	setNow(claim.RevealEnd)
	as(carol)
	if resolveCall(cur, id) != ResultTie {
		t.Fatal("tie result")
	}
	claim, _ = Get(id)
	if claim.ProposerPayout != 60003 || claim.RewardPerWinner != 970048 ||
		claim.WinnerPayout != 2970148 {
		t.Fatal("tie with non-revealer distribution")
	}
	claimAs(cur, id, alice)
	claimAs(cur, id, bob)
	if testBalance(alice) != 3030152 || testBalance(bob) != 2970148 || testBalance(carol) != 0 {
		t.Fatal("wrong tie balances")
	}
	assertAccounting(t, id, 6000300, 6000300, 0)
}

func TestEconomyUnitBonusAndIndependentPools(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1704000000)
	id1 := stakedSubmit(cur, t, 2000001, 2000003, false)
	if testBalance(alice) != 2 {
		t.Fatal("overpayment not refunded")
	}
	stakedCommit(cur, id1, bob, true, saltB)
	stakedCommit(cur, id1, carol, false, saltA)
	id2 := stakedSubmit(cur, t, 2000050, 2000050, true)
	claim1, _ := Get(id1)
	claim2, _ := Get(id2)
	locked, actual := Escrow()
	if locked != 8000053 || actual != 8000053 {
		t.Fatalf("independent escrow: %d / %d", locked, actual)
	}
	setNow(claim1.CommitEnd)
	as(alice)
	revealCall(cur, id1, false, saltA)
	as(bob)
	revealCall(cur, id1, true, saltB)
	setNow(claim1.RevealEnd)
	as(carol)
	if resolveCall(cur, id1) != ResultTie {
		t.Fatal("small tie")
	}
	claim1, _ = Get(id1)
	if claim1.ProposerPayout != 60000 || claim1.WinnerPayout != 2970001 || claim1.BonusCutoff != alice ||
		claim1.RewardPerWinner != 970000 {
		t.Fatalf("small amount rounding: %+v", claim1)
	}
	if claimAs(cur, id1, bob) != 2970001 {
		t.Fatal("wrong small payout")
	}
	if claimAs(cur, id1, alice) != 2970002 {
		t.Fatal("wrong small proposer stake return")
	}
	assertAccounting(t, id1, 6000003, 6000003, 0)
	assertAccounting(t, id2, 2000050, 0, 2000050)
	locked, actual = Escrow()
	if locked != 2000050 || actual != 2000050 {
		t.Fatalf("pool mixing: %d / %d", locked, actual)
	}
	setNow(claim2.RevealEnd)
	as(alice)
	if resolveCall(cur, id2) != ResultCancelled {
		t.Fatal("second pool cancel")
	}
	assertAccounting(t, id2, 2000050, 0, 2000050)
	if claimAs(cur, id2, alice) != 2000050 {
		t.Fatal("second pool refund")
	}
	assertAccounting(t, id2, 2000050, 2000050, 0)
	locked, actual = Escrow()
	if locked != 0 || actual != 0 {
		t.Fatal("escrow not empty")
	}
}

func TestEconomySingleRevealProposerAbsent(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1705000000)
	id := stakedSubmit(cur, t, 2000100, 2000100, false)
	stakedCommit(cur, id, bob, true, saltB)
	claim, _ := Get(id)
	setNow(claim.CommitEnd)
	as(bob)
	revealCall(cur, id, true, saltB)
	setNow(claim.RevealEnd)
	as(carol)
	if resolveCall(cur, id) != ResultTrue {
		t.Fatal("single reveal result")
	}
	claim, _ = Get(id)
	if claim.Winners != 1 || claim.ProposerPayout != 60003 ||
		claim.RewardPerWinner != 1940097 || claim.WinnerPayout != 3940197 {
		t.Fatalf("single reveal plan: %+v", claim)
	}
	if claimAs(cur, id, bob) != 3940197 || testBalance(alice) != 60003 ||
		testBalance(bob) != 3940197 {
		t.Fatal("single reveal payout")
	}
	assertAccounting(t, id, 4000200, 4000200, 0)
}

func TestEconomyUnanimity(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1706000000)
	id := stakedSubmit(cur, t, 2000100, 2000100, true)
	stakedCommit(cur, id, bob, true, saltB)
	claim, _ := Get(id)
	setNow(claim.CommitEnd)
	as(alice)
	revealCall(cur, id, true, saltA)
	as(bob)
	revealCall(cur, id, true, saltB)
	setNow(claim.RevealEnd)
	as(carol)
	resolveCall(cur, id)
	claim, _ = Get(id)
	if claim.ProposerPayout != 0 || claim.RewardPerWinner != 0 ||
		claim.WinnerPayout != 2000100 {
		t.Fatal("unanimity without loser")
	}
	claimAs(cur, id, alice)
	claimAs(cur, id, bob)
	if testBalance(alice) != 2000100 || testBalance(bob) != 2000100 {
		t.Fatal("unanimity refunds")
	}
	assertAccounting(t, id, 4000200, 4000200, 0)

	id = stakedSubmit(cur, t, 2000100, 2000100, true)
	stakedCommit(cur, id, bob, true, saltB)
	stakedCommit(cur, id, carol, false, saltA)
	claim, _ = Get(id)
	setNow(claim.CommitEnd)
	as(alice)
	revealCall(cur, id, true, saltA)
	as(bob)
	revealCall(cur, id, true, saltB)
	setNow(claim.RevealEnd)
	as(carol)
	resolveCall(cur, id)
	claim, _ = Get(id)
	if claim.ProposerPayout != 60003 || claim.WinnerPayout != 2970148 {
		t.Fatal("unanimity with non-revealer")
	}
	claimAs(cur, id, alice)
	claimAs(cur, id, bob)
	if testBalance(alice) != 5030252 || testBalance(bob) != 4970248 || testBalance(carol) != 0 {
		t.Fatal("unanimity with non-revealer balances")
	}
	assertAccounting(t, id, 6000300, 6000300, 0)
}

func TestEconomyDistributionExhaustiveSmall(t *testing.T) {
	for commits := uint64(1); commits <= 6; commits++ {
		for stake := int64(1); stake <= 25; stake++ {
			for yes := uint64(0); yes <= commits; yes++ {
				for no := uint64(0); no <= commits-yes; no++ {
					result := ResultCancelled
					if yes > no {
						result = ResultTrue
					} else if no > yes {
						result = ResultFalse
					} else if yes > 0 {
						result = ResultTie
					}
					winners, bonus, payout, proposer, dust := calculateDistribution(commits, stake, yes, no, result)
					total := int64(commits) * stake
					if proposer < 0 || dust < 0 || (result != ResultCancelled &&
						int64(winners)*payout+proposer+dust != total) {
						t.Fatalf("conservation: commits=%d stake=%d yes=%d no=%d", commits, stake, yes, no)
					}
					if result == ResultCancelled {
						if winners != 0 || payout != 0 || proposer != 0 || dust != 0 {
							t.Fatal("cancelled plan")
						}
					} else if payout != stake+bonus || payout < stake || winners == 0 || dust >= int64(winners) {
						t.Fatal("winner plan")
					}
				}
			}
		}
	}
}

func TestEconomyRoundingAndInvalidTallies(t *testing.T) {
	for _, item := range []struct {
		stake, bonus, payout, proposer, dust int64
	}{
		{33, 16, 49, 0, 1},
		{34, 16, 50, 1, 1},
		{100, 48, 148, 3, 1},
		{10000, 4850, 14850, 300, 0},
	} {
		winners, bonus, payout, proposer, dust := calculateDistribution(3, item.stake, 2, 1, ResultTrue)
		if winners != 2 || bonus != item.bonus || payout != item.payout || proposer != item.proposer ||
			dust != item.dust || 2*payout+proposer+dust != 3*item.stake {
			t.Fatalf("rounding failed for stake %d", item.stake)
		}
	}
	for _, item := range []struct {
		stake int64
		winners uint64
		fee, dust int64
	}{
		{1, 2, 0, 1},
		{34, 34, 1, 33},
		{10000, 9701, 300, 9700},
	} {
		winners, bonus, payout, proposer, dust := calculateDistribution(
			item.winners+1, item.stake, item.winners, 1, ResultTrue)
		if winners != item.winners || bonus != 0 || payout != item.stake ||
			proposer != item.fee || dust != item.dust ||
			checkedAdd(checkedAdd(checkedPool(winners, payout), proposer), dust) !=
				checkedPool(item.winners+1, item.stake) {
			t.Fatalf("large winner-set dust failed for stake=%d winners=%d",
				item.stake, item.winners)
		}
	}
	expectPanic(t, func() { calculateDistribution(2, 100, 2, 1, ResultTrue) })
	expectPanic(t, func() { calculateDistribution(2, 100, 0, 0, ResultTie) })
	expectPanic(t, func() { calculateDistribution(2, 100, 1, 1, ResultTrue) })
}

func TestEconomyAmountBoundaries(t *testing.T) {
	max := int64(^uint64(0) >> 1)
	if checkedAdd(max-1, 1) != max || checkedPool(1, max) != max {
		t.Fatal("maximum amount")
	}
	expectPanic(t, func() { checkedAdd(max, 1) })
	expectPanic(t, func() { checkedPool(2, max) })
	expectPanic(t, func() { checkedPool(^uint64(0), 1) })
	w, bonus, payout, proposer, dust := calculateDistribution(1, max, 1, 0, ResultTrue)
	if w != 1 || bonus != 0 || payout != max || proposer != 0 || dust != 0 {
		t.Fatal("maximum valid distribution")
	}
	expectPanic(t, func() { calculateDistribution(2, max, 1, 0, ResultTrue) })
}
