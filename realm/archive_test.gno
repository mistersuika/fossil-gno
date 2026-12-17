package fossil

import (
	"strconv"
	"testing"
)

// Test-only traversal. Independently reconstruct heights, ordering and counts.
func checkTree(t *testing.T, p *entry, lo, hi address) (int, uint64, uint64, uint64) {
	if p == nil {
		return 0, 0, 0, 0
	}
	if p.who <= lo || p.who >= hi {
		t.Fatal("unordered address")
	}
	lh, ly, ln, lp := checkTree(t, p.left, lo, p.who)
	rh, ry, rn, rp := checkTree(t, p.right, p.who, hi)
	if lh-rh > 1 || rh-lh > 1 {
		t.Fatal("unbalanced")
	}
	h := lh + 1
	if rh >= lh {
		h = rh + 1
	}
	y, n, d := ly+ry, ln+rn, lp+rp
	switch p.payload {
	case "T":
		y++
	case "F":
		n++
	case "":
	default:
		validateHex32(p.payload)
		d++
	}
	if h != p.height || y != p.yes || n != p.no || d != p.pending {
		t.Fatal("stale AVL metadata")
	}
	return h, y, n, d
}

func TestArchiveRotations(t *testing.T) {
	for _, order := range []string{"abc", "cba", "acb", "cab"} {
		var root *entry
		for i := 0; i < 3; i++ {
			root = insert(root, address(order[i:i+1]), saltA)
		}
		checkTree(t, root, "", "z")
		if root.who != "b" || root.left.who != "a" || root.right.who != "c" {
			t.Fatal("rotation")
		}
	}
}

func TestArchiveRanks(t *testing.T) {
	for _, step := range []int{1, 62, 17} {
		var root *entry
		for i := 0; i < 63; i++ {
			root = insert(root, address(strconv.Itoa(100+(step*i+31)%63)), saltA)
			if i%10 == 0 {
				checkTree(t, root, "", "z")
			}
		}
		checkTree(t, root, "", "z")
		for i := 62; i >= 0; i-- {
			who := address(strconv.Itoa(100 + i))
			if i%3 == 0 {
				archiveVote(root, who, "T")
			} else if i%3 == 1 {
				archiveVote(root, who, "F")
			}
		}
		checkTree(t, root, "", "z")
		for _, side := range []string{ResultTrue, ResultFalse, ResultTie} {
			var rank uint64
			for i := 0; i < 63; i++ {
				if i%3 == 2 || (side == ResultTrue && i%3 != 0) || (side == ResultFalse && i%3 != 1) {
					continue
				}
				rank++
				if selectWinner(root, side, rank) != address(strconv.Itoa(100+i)) {
					t.Fatal("wrong lexical rank")
				}
			}
			if rank != rankCount(root, side) {
				t.Fatal("wrong total")
			}
			expectPanic(t, func() { selectWinner(root, side, rank+1) })
		}
	}
}

func TestArchiveOwnerOnly(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1700000000)
	id := stakedSubmit(cur, t, 2000101, 2000101, true)
	stakedCommit(cur, id, bob, false, saltB)
	stakedCommit(cur, id, carol, false, saltA)
	c, _ := Get(id)
	setNow(c.CommitEnd)
	as(alice)
	revealCall(cur, id, true, saltA)
	a, _ := GetVote(id, alice)
	if !a.Revealed || !a.Vote || a.Commitment != "" {
		t.Fatal("revealed trace")
	}
	setNow(c.RevealEnd)
	as(bob)
	resolveCall(cur, id)
	b, ok := GetVote(id, bob)
	if !ok || b.Commitment != "" || b.Revealed || b.Claimed {
		t.Fatal("resolver absence")
	}
	if revive(func() { claimAs(cur, id, bob) }) == nil {
		t.Fatal("unrevealed winner")
	}
	setNow(c.RevealEnd + 315360000)
	if claimAs(cur, id, alice) != 5880297 || revive(func() { claimAs(cur, id, alice) }) == nil {
		t.Fatal("late reward or replay")
	}
	absent, _ := GetVote(id, carol)
	if len(absent.Commitment) != 64 || absent.Revealed || absent.Claimed {
		t.Fatal("third party cleanup")
	}
	checkTree(t, ledger(id).root, "", "z")
}

func TestArchiveCancellation(cur realm, t *testing.T) {
	resetTestClaims()
	setNow(1700000000)
	id := stakedSubmit(cur, t, 2000101, 2000101, true)
	stakedCommit(cur, id, bob, false, saltB)
	c, _ := Get(id)
	setNow(c.RevealEnd)
	as(bob)
	if resolveCall(cur, id) != ResultCancelled || claimAs(cur, id, alice) != 2000101 {
		t.Fatal("cancel")
	}
	a, _ := GetVote(id, alice)
	b, _ := GetVote(id, bob)
	if a.Commitment != "" || !a.Claimed || a.Revealed || len(b.Commitment) != 64 || b.Claimed {
		t.Fatal("owner-only refund")
	}
	setNow(c.RevealEnd + 315360000)
	if revive(func() { claimAs(cur, id, alice) }) == nil || claimAs(cur, id, bob) != 2000101 {
		t.Fatal("late refund")
	}
	checkTree(t, ledger(id).root, "", "z")
	assertAccounting(t, id, 4000202, 4000202, 0)
}
