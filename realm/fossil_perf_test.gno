package fossil

import (
	"chain/runtime"
	"gno.land/p/nt/avl/v0"
	"strconv"
	"testing"
)

// Paires de tests pour soustraire le coût de la préparation du scénario.
// Les chiffres mesurent le gas GnoVM local, pas un tarif de réseau public.
func perfClaims(cur realm, t *testing.T, n int) uint64 {
	claims = avl.NewTree()
	books = avl.NewTree()
	claimCount = 0
	lockedTotal = 0
	setNow(1730000000)
	var id uint64
	for i := 0; i < n; i++ {
		id = newClaim(cur, t, alice, true, saltA)
	}
	return id
}
func TestPerfBase1(cur realm, t *testing.T) { perfClaims(cur, t, 1) }
func TestPerfGet1(cur realm, t *testing.T) {
	id := perfClaims(cur, t, 1)
	Get(id)
}
func TestPerfList1(cur realm, t *testing.T) {
	id := perfClaims(cur, t, 1)
	List(id-1, 1)
}
func TestPerfBase10(cur realm, t *testing.T) { perfClaims(cur, t, 10) }
func TestPerfGet10(cur realm, t *testing.T) {
	id := perfClaims(cur, t, 10)
	Get(id)
}
func TestPerfBase50(cur realm, t *testing.T) { perfClaims(cur, t, 50) }
func TestPerfGet50(cur realm, t *testing.T) {
	id := perfClaims(cur, t, 50)
	Get(id)
}
func TestPerfBase100(cur realm, t *testing.T) { perfClaims(cur, t, 100) }
func TestPerfGet100(cur realm, t *testing.T) {
	id := perfClaims(cur, t, 100)
	Get(id)
}
func TestPerfList50Of100(cur realm, t *testing.T) {
	perfClaims(cur, t, 100)
	List(50, 50)
}
func TestPerfBase500(cur realm, t *testing.T) { perfClaims(cur, t, 500) }
func TestPerfGet500(cur realm, t *testing.T) {
	id := perfClaims(cur, t, 500)
	Get(id)
}
func TestPerfList50Of500(cur realm, t *testing.T) {
	perfClaims(cur, t, 500)
	List(450, 50)
}
func TestPerfGet100Twice(cur realm, t *testing.T) {
	id := perfClaims(cur, t, 100)
	Get(id)
	Get(id)
}
func TestPerfList50AfterGet100(cur realm, t *testing.T) {
	id := perfClaims(cur, t, 100)
	Get(id)
	List(50, 50)
}

func perfSubmitReady(cur realm, t *testing.T, existing int) (uint64, string) {
	perfClaims(cur, t, existing)
	id := Count() + 1
	return id, Commitment(runtime.ChainID(), id, alice, true, saltA)
}
func TestPerfSubmit1Base(cur realm, t *testing.T) { perfSubmitReady(cur, t, 0) }
func TestPerfSubmit1(cur realm, t *testing.T) {
	id, hash := perfSubmitReady(cur, t, 0)
	as(alice)
	submitCall(cur, id, "Titre", "Description", "Science", hash)
}
func TestPerfSubmit100Base(cur realm, t *testing.T) { perfSubmitReady(cur, t, 99) }
func TestPerfSubmit100(cur realm, t *testing.T) {
	id, hash := perfSubmitReady(cur, t, 99)
	as(alice)
	submitCall(cur, id, "Titre", "Description", "Science", hash)
}

func perfCommitReady(cur realm, t *testing.T, existing int) (uint64, string) {
	id := perfClaims(cur, t, 1)
	for i := 0; i < existing; i++ {
		commitAs(cur, id, address("g1perf"+strconv.Itoa(i)), true, saltB)
	}
	claim, _ := Get(id)
	return id, Commitment(claim.ChainID, id, bob, false, saltB)
}
func TestPerfCommitBase(cur realm, t *testing.T) { perfCommitReady(cur, t, 0) }
func TestPerfCommit(cur realm, t *testing.T) {
	id, hash := perfCommitReady(cur, t, 0)
	as(bob)
	commitCall(cur, id, hash)
}
func TestPerfCommit20Base(cur realm, t *testing.T) { perfCommitReady(cur, t, 20) }
func TestPerfCommit20(cur realm, t *testing.T) {
	id, hash := perfCommitReady(cur, t, 20)
	as(bob)
	commitCall(cur, id, hash)
}

func perfRevealReady(cur realm, t *testing.T) uint64 {
	id := perfClaims(cur, t, 1)
	claim, _ := Get(id)
	setNow(claim.CommitEnd)
	return id
}
func TestPerfRevealBase(cur realm, t *testing.T) { perfRevealReady(cur, t) }
func TestPerfReveal(cur realm, t *testing.T) {
	id := perfRevealReady(cur, t)
	as(alice)
	revealCall(cur, id, true, saltA)
}

func perfRevealReadyN(cur realm, t *testing.T, n int) uint64 {
	id := perfClaims(cur, t, 1)
	for i := 0; i < n; i++ {
		commitAs(cur, id, address("g1perfreveal"+strconv.Itoa(i)), true, saltB)
	}
	commitAs(cur, id, bob, true, saltB)
	claim, _ := Get(id)
	setNow(claim.CommitEnd)
	for i := 0; i < n; i++ {
		as(address("g1perfreveal" + strconv.Itoa(i)))
		revealCall(cur, id, true, saltB)
	}
	return id
}
func TestPerfReveal20Base(cur realm, t *testing.T) { perfRevealReadyN(cur, t, 20) }
func TestPerfReveal20(cur realm, t *testing.T) {
	id := perfRevealReadyN(cur, t, 20)
	as(bob)
	revealCall(cur, id, true, saltB)
}
func TestPerfReveal100Base(cur realm, t *testing.T) { perfRevealReadyN(cur, t, 100) }
func TestPerfReveal100(cur realm, t *testing.T) {
	id := perfRevealReadyN(cur, t, 100)
	as(bob)
	revealCall(cur, id, true, saltB)
}

func perfResolveReady(cur realm, t *testing.T) uint64 {
	id := perfRevealReady(cur, t)
	as(alice)
	revealCall(cur, id, true, saltA)
	claim, _ := Get(id)
	setNow(claim.RevealEnd)
	return id
}
func TestPerfResolveBase(cur realm, t *testing.T) { perfResolveReady(cur, t) }
func TestPerfResolve(cur realm, t *testing.T) {
	id := perfResolveReady(cur, t)
	as(bob)
	resolveCall(cur, id)
}

func perfResolveWinnersN(cur realm, t *testing.T, n int) uint64 {
	id := perfClaims(cur, t, 1)
	for i := 0; i < n-1; i++ {
		commitAs(cur, id, address("g1perfwinner"+strconv.Itoa(i)), true, saltB)
	}
	commitAs(cur, id, bob, false, saltB)
	claim, _ := Get(id)
	setNow(claim.CommitEnd)
	as(alice)
	revealCall(cur, id, true, saltA)
	for i := 0; i < n-1; i++ {
		as(address("g1perfwinner" + strconv.Itoa(i)))
		revealCall(cur, id, true, saltB)
	}
	as(bob)
	revealCall(cur, id, false, saltB)
	setNow(claim.RevealEnd)
	return id
}
func TestPerfResolve20WinnersBase(cur realm, t *testing.T) { perfResolveWinnersN(cur, t, 20) }
func TestPerfResolve20Winners(cur realm, t *testing.T) {
	id := perfResolveWinnersN(cur, t, 20)
	as(bob)
	resolveCall(cur, id)
}
func TestPerfResolve100WinnersBase(cur realm, t *testing.T) { perfResolveWinnersN(cur, t, 100) }
func TestPerfResolve100Winners(cur realm, t *testing.T) {
	id := perfResolveWinnersN(cur, t, 100)
	as(bob)
	resolveCall(cur, id)
}

func perfResolveReadyN(cur realm, t *testing.T, claimsN, votersN int) uint64 {
	id := perfClaims(cur, t, claimsN)
	for i := 0; i < votersN; i++ {
		commitAs(cur, id, address("g1perfresolve"+strconv.Itoa(i)), false, saltB)
	}
	claim, _ := Get(id)
	setNow(claim.CommitEnd)
	as(alice)
	revealCall(cur, id, true, saltA)
	setNow(claim.RevealEnd)
	return id
}
func TestPerfResolve500Base(cur realm, t *testing.T) { perfResolveReadyN(cur, t, 500, 0) }
func TestPerfResolve500(cur realm, t *testing.T) {
	id := perfResolveReadyN(cur, t, 500, 0)
	as(bob)
	resolveCall(cur, id)
}
func TestPerfResolve100VotersBase(cur realm, t *testing.T) { perfResolveReadyN(cur, t, 1, 100) }
func TestPerfResolve100Voters(cur realm, t *testing.T) {
	id := perfResolveReadyN(cur, t, 1, 100)
	as(bob)
	resolveCall(cur, id)
}

func perfClaimReady(cur realm, t *testing.T) uint64 {
	id := perfResolveReady(cur, t)
	as(bob)
	resolveCall(cur, id)
	return id
}
func TestPerfClaimBase(cur realm, t *testing.T) { perfClaimReady(cur, t) }
func TestPerfClaim(cur realm, t *testing.T) {
	id := perfClaimReady(cur, t)
	claimAs(cur, id, alice)
}
func perfClaimReadyN(cur realm, t *testing.T, claimsN, votersN int) uint64 {
	id := perfResolveReadyN(cur, t, claimsN, votersN)
	as(bob)
	resolveCall(cur, id)
	return id
}
func TestPerfClaim500Base(cur realm, t *testing.T) { perfClaimReadyN(cur, t, 500, 0) }
func TestPerfClaim500(cur realm, t *testing.T) {
	id := perfClaimReadyN(cur, t, 500, 0)
	claimAs(cur, id, alice)
}
func TestPerfClaim100VotersBase(cur realm, t *testing.T) { perfClaimReadyN(cur, t, 1, 100) }
func TestPerfClaim100Voters(cur realm, t *testing.T) {
	id := perfClaimReadyN(cur, t, 1, 100)
	claimAs(cur, id, alice)
}
