package fossil

import (
	"chain"
	"chain/runtime"
	"gno.land/p/nt/avl/v0"
	"strconv"
	"testing"
	"time"
)

const (
	alice address = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"
	bob   address = "g1njxh4leja7h52ea0lnq9crx3j6782g77nc7yd4"
	carol address = "g1zws0kzx0cugf0ajuqhaym7a7zsnqwhq2alnfa4"
	saltA         = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"
	saltB         = "202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f"
)

func setNow(unix int64) {
	ctx := testing.GetContext()
	ctx.Time = time.Unix(unix, 0)
	testing.SetContext(ctx)
}

var testCaller address

func as(voter address) { testCaller = voter }
func resetTestClaims() {
	claims = avl.NewTree()
	books = avl.NewTree()
	claimCount = 0
	lockedTotal = 0
}
func submitCall(cur realm, id uint64, title, description, category, hash string) uint64 {
	testing.SetRealm(testing.NewUserRealm(testCaller))
	testing.SetOriginSend(chain.Coins{chain.NewCoin(StakeDenom, MinStake)})
	testing.IssueCoins(chain.PackageAddress(RealmPath), chain.Coins{chain.NewCoin(StakeDenom, MinStake)})
	return Submit(cross(cur), id, title, description, category, hash, MinStake)
}
func commitCall(cur realm, id uint64, hash string) {
	testing.SetRealm(testing.NewUserRealm(testCaller))
	testing.SetOriginSend(chain.Coins{chain.NewCoin(StakeDenom, MinStake)})
	testing.IssueCoins(chain.PackageAddress(RealmPath), chain.Coins{chain.NewCoin(StakeDenom, MinStake)})
	Commit(cross(cur), id, hash)
}
func revealCall(cur realm, id uint64, vote bool, salt string) {
	testing.SetRealm(testing.NewUserRealm(testCaller))
	testing.SetOriginSend(nil)
	Reveal(cross(cur), id, vote, salt)
}
func resolveCall(cur realm, id uint64) string {
	testing.SetRealm(testing.NewUserRealm(testCaller))
	testing.SetOriginSend(nil)
	return Resolve(cross(cur), id)
}
func expectPanic(t *testing.T, f func()) {
	did := false
	func() {
		defer func() {
			if recover() != nil {
				did = true
			}
		}()
		f()
	}()
	if !did {
		t.Fatal("expected panic")
	}
}
func newClaim(cur realm, t *testing.T, voter address, vote bool, salt string) uint64 {
	as(voter)
	id := Count() + 1
	hash := Commitment(runtime.ChainID(), id, voter, vote, salt)
	got := submitCall(cur, id, "Titre", "Description", "Science", hash)
	if got != id {
		t.Fatalf("id %d, want %d", got, id)
	}
	return id
}
func commitAs(cur realm, id uint64, voter address, vote bool, salt string) {
	as(voter)
	claim, _ := Get(id)
	commitCall(cur, id, Commitment(claim.ChainID, id, voter, vote, salt))
}

func TestCommitmentVectorAndIsolation(t *testing.T) {
	got := Commitment("dev", 1, alice, true, saltA)
	const want = "4f223ca251f331cd66bf4a2056cbad40e77df7824aeb805fd6d7e0719e576954"
	if got != want {
		t.Fatalf("vector: got %s want %s", got, want)
	}
	if Commitment("dev", 1, alice, false, saltA) != "f8274841a114fb15d385cac4b7a9ab1051d16ae999722c7397d0dbcaaa08a85d" {
		t.Fatal("false vector")
	}
	if got == Commitment("dev", 2, alice, true, saltA) ||
		got == Commitment("other", 1, alice, true, saltA) ||
		got == Commitment("dev", 1, bob, true, saltA) ||
		got == Commitment("dev", 1, alice, false, saltA) ||
		got == Commitment("dev", 1, alice, true, saltB) {
		t.Fatal("commitment domain isolation")
	}
	expectPanic(t, func() { Commitment("dev", 1, alice, true, "00") })
	expectPanic(t, func() {
		Commitment("dev", 1, alice, true, "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")
	})
}

func TestSubmitAndPagination(cur realm, t *testing.T) {
	resetTestClaims()
	start := Count()
	for i := 0; i < 105; i++ {
		id := newClaim(cur, t, alice, true, saltA)
		claim, ok := Get(id)
		if !ok || claim.Proposer != alice || claim.Commits != 1 ||
			claim.CommitEnd-claim.CreatedAt != CommitSeconds ||
			claim.RevealEnd-claim.CommitEnd != RevealSeconds ||
			claim.Status != StatusRegistered || claim.Result != "" {
			t.Fatalf("bad claim %+v", claim)
		}
		rec, ok := GetVote(id, alice)
		if !ok || rec.Revealed || rec.Commitment == "" {
			t.Fatal("missing private proposer commitment")
		}
	}
	if Count() != start+105 {
		t.Fatal("wrong count")
	}
	cursor := start
	total := 0
	for {
		page := List(cursor, MaxPageSize)
		if len(page) == 0 {
			break
		}
		for _, c := range page {
			total++
			if c.ID != start+uint64(total) {
				t.Fatal("pagination order")
			}
		}
		cursor = page[len(page)-1].ID
	}
	if total != 105 || len(List(cursor, 1)) != 0 || len(List(start, 0)) != 0 {
		t.Fatal("pagination count")
	}
	c, _ := Get(start + 1)
	c.Title = "changed"
	c2, _ := Get(start + 1)
	if c2.Title != "Titre" {
		t.Fatal("get returned mutable state")
	}
	page := List(start, 1)
	page[0].Title = "also changed"
	c2, _ = Get(start + 1)
	if c2.Title != "Titre" {
		t.Fatal("list returned mutable state")
	}
	record, _ := GetVote(start+1, alice)
	record.Commitment = "changed"
	stored, _ := GetVote(start+1, alice)
	if stored.Commitment == "changed" {
		t.Fatal("vote lookup returned mutable state")
	}
	if _, ok := Get(0); ok {
		t.Fatal("zero id")
	}
	if _, ok := Get(Count() + 1); ok {
		t.Fatal("future id")
	}
	expectPanic(t, func() { List(0, MaxPageSize+1) })
	if Render("") == "" {
		t.Fatal("render")
	}
}

func TestVoteAndResolveTrue(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1700000000)
	id := newClaim(cur, t, alice, true, saltA)
	commitAs(cur, id, bob, true, saltB)
	if Phase(id) != "COMMIT" {
		t.Fatal("commit phase")
	}
	as(alice)
	c, _ := Get(id)
	setNow(c.CommitEnd - 1)
	commitAs(cur, id, carol, false, saltA)
	setNow(c.CommitEnd)
	if Phase(id) != "REVEAL" {
		t.Fatal("reveal boundary")
	}
	as(bob)
	as(carol)
	as(alice)
	revealCall(cur, id, true, saltA)
	as(bob)
	revealCall(cur, id, true, saltB)
	as(carol)
	revealCall(cur, id, false, saltA)
	as(alice)
	c, _ = Get(id)
	if c.VotesTrue != 2 || c.VotesFalse != 1 || c.Commits != 3 {
		t.Fatalf("counts %+v", c)
	}
	setNow(c.RevealEnd - 1)
	setNow(c.RevealEnd)
	if Phase(id) != "PENDING_RESULT" {
		t.Fatal("pending phase")
	}
	if resolveCall(cur, id) != ResultTrue {
		t.Fatal("true majority")
	}
	if Phase(id) != StatusResolved {
		t.Fatal("resolved phase")
	}
}

func TestFalseMajorityAndExceptionalOutcomes(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1701000000)
	id := newClaim(cur, t, alice, false, saltA)
	commitAs(cur, id, bob, false, saltB)
	c, _ := Get(id)
	setNow(c.CommitEnd)
	as(alice)
	revealCall(cur, id, false, saltA)
	as(bob)
	revealCall(cur, id, false, saltB)
	setNow(c.RevealEnd)
	as(carol)
	if resolveCall(cur, id) != ResultFalse {
		t.Fatal("false majority")
	}
	tie := newClaim(cur, t, alice, true, saltA)
	commitAs(cur, tie, bob, false, saltB)
	tc, _ := Get(tie)
	setNow(tc.CommitEnd)
	as(alice)
	revealCall(cur, tie, true, saltA)
	as(bob)
	revealCall(cur, tie, false, saltB)
	setNow(tc.RevealEnd)
	as(carol)
	if Phase(tie) != "PENDING_RESULT" {
		t.Fatal("tie must remain unresolved before Resolve")
	}
	if resolveCall(cur, tie) != ResultTie {
		t.Fatal("tie result")
	}
	tc, _ = Get(tie)
	if tc.Status != StatusResolved || tc.Result != ResultTie || tc.VotesTrue != 1 || tc.VotesFalse != 1 || tc.Commits != 2 {
		t.Fatal("tie result or history")
	}
	zero := newClaim(cur, t, alice, true, saltA)
	commitAs(cur, zero, bob, false, saltB)
	zc, _ := Get(zero)
	setNow(zc.RevealEnd)
	if Phase(zero) != "PENDING_RESULT" {
		t.Fatal("zero must remain unresolved before Resolve")
	}
	if resolveCall(cur, zero) != ResultCancelled {
		t.Fatal("zero must be cancelled")
	}
	zc, _ = Get(zero)
	if zc.Status != StatusResolved || zc.Result != ResultCancelled || zc.VotesTrue != 0 || zc.VotesFalse != 0 || zc.Commits != 2 {
		t.Fatal("cancelled result or history")
	}
	if Phase(zero) != StatusResolved {
		t.Fatal("cancelled claim must be resolved")
	}
}

func TestTieTenAgainstTen(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1710000000)
	id := newClaim(cur, t, alice, true, saltA)
	voters := []address{}
	choices := []bool{}
	for i := 1; i < 20; i++ {
		voter := address("g1testvoter" + strconv.Itoa(i))
		vote := i < 10
		voters = append(voters, voter)
		choices = append(choices, vote)
		commitAs(cur, id, voter, vote, saltB)
	}
	before, _ := Get(id)
	setNow(before.CommitEnd)
	as(alice)
	revealCall(cur, id, true, saltA)
	for i, voter := range voters {
		as(voter)
		revealCall(cur, id, choices[i], saltB)
	}
	setNow(before.RevealEnd)
	as(bob)
	if resolveCall(cur, id) != ResultTie {
		t.Fatal("10 against 10 must tie")
	}
	after, _ := Get(id)
	if after.VotesTrue != 10 || after.VotesFalse != 10 || after.Commits != 20 ||
		after.Title != before.Title || after.Proposer != before.Proposer ||
		after.CreatedAt != before.CreatedAt || after.CommitEnd != before.CommitEnd ||
		after.RevealEnd != before.RevealEnd || after.ChainID != before.ChainID {
		t.Fatalf("tie counters or history changed: %+v", after)
	}
	page := List(id-1, 1)
	if len(page) != 1 || page[0].Result != ResultTie || page[0].VotesTrue != 10 {
		t.Fatal("list does not expose resolved tie")
	}
}

func TestSingleRevealAndUnrevealedCommitments(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1720000000)
	id := newClaim(cur, t, alice, false, saltA)
	commitAs(cur, id, bob, true, saltB)
	commitAs(cur, id, carol, false, saltA)
	before, _ := Get(id)
	setNow(before.CommitEnd)
	as(bob)
	revealCall(cur, id, true, saltB)
	setNow(before.RevealEnd)
	if resolveCall(cur, id) != ResultTrue {
		t.Fatal("single revealed vote must win")
	}
	after, _ := Get(id)
	if after.Commits != 3 || after.VotesTrue != 1 || after.VotesFalse != 0 ||
		after.Status != StatusResolved || after.Result != ResultTrue {
		t.Fatalf("unrevealed commitments affected tally: %+v", after)
	}
	proposerVote, _ := GetVote(id, alice)
	otherVote, _ := GetVote(id, carol)
	if proposerVote.Revealed || otherVote.Revealed {
		t.Fatal("unrevealed commitments changed")
	}
}

func TestValidation(t *testing.T) {
	if validTitle("") || validTitle(longString(141)) || !validTitle("Title") ||
		validDescription("") || validDescription(longString(2001)) || !validDescription("Description") ||
		validCategory("Unknown") || !validCategory("Science") ||
		!validPageSize(0) || !validPageSize(MaxPageSize) || validPageSize(MaxPageSize+1) {
		t.Fatal("input validation")
	}
	if nextID(0) != 1 || nextID(^uint64(0)-1) != ^uint64(0) {
		t.Fatal("id boundary")
	}
	expectPanic(t, func() { nextID(^uint64(0)) })
	end1, end2 := deadlines(1700000000)
	if end1 != 1700259200 || end2 != 1700432000 {
		t.Fatal("deadline arithmetic")
	}
	expectPanic(t, func() { deadlines(-1) })
	expectPanic(t, func() { deadlines(int64(^uint64(0) >> 1)) })
}
func longString(n int) string {
	s := ""
	for i := 0; i < n; i++ {
		s += "x"
	}
	return s
}
