import type { Claim, VoteRecord } from './rpc.ts';

export type PersonalEntry = { claim: Claim; vote: VoteRecord | null };
export type PersonalAction = PersonalEntry & { kind: 'reveal' | 'reward' };

/** Wallet amounts in inspected claims. Payouts include returned principal. */
export function personalStake(entries: PersonalEntry[], address: string): { staked: bigint; openCommitments: bigint; claimedRewards: bigint; proposerPayouts: bigint; available: bigint; commitments: number } {
  let staked = 0n;
  let openCommitments = 0n;
  let claimedRewards = 0n;
  let proposerPayouts = 0n;
  let available = 0n;
  let commitments = 0;
  for (const { claim, vote } of entries) {
    if (vote) { staked += claim.stake; commitments++; if (claim.status !== 'RESOLVED') openCommitments += claim.stake; }
    if (claim.status !== 'RESOLVED') continue;
    if (claim.proposer === address) proposerPayouts += claim.proposerPayout;
    const payout = individualPayout(claim, vote, address);
    if (payout > 0n) {
      if (vote?.claimed) claimedRewards += payout;
      else available += payout;
    }
  }
  return { staked, openCommitments, claimedRewards, proposerPayouts, available, commitments };
}

/** Agreement with resolved majorities among inspected, revealed votes only. */
export function consensusAlignment(entries: PersonalEntry[]): { aligned: number; opposed: number } {
  let aligned = 0;
  let opposed = 0;
  for (const { claim, vote } of entries) {
    if (!vote?.revealed || claim.status !== 'RESOLVED' || (claim.result !== 'TRUE' && claim.result !== 'FALSE')) continue;
    if (vote.vote === (claim.result === 'TRUE')) aligned++;
    else opposed++;
  }
  return { aligned, opposed };
}

export function isWinningVote(claim: Claim, vote: VoteRecord | null): boolean {
  return !!vote?.revealed && claim.status === 'RESOLVED' &&
    (claim.result === 'TIE' || (claim.result === 'TRUE' && vote.vote) || (claim.result === 'FALSE' && !vote.vote));
}

/** Exact wallet entitlement after resolution, including CANCELLED refunds. */
export function individualPayout(claim: Claim, vote: VoteRecord | null, address: string): bigint {
  if (!vote || claim.status !== 'RESOLVED') return 0n;
  if (claim.result === 'CANCELLED') return claim.stake;
  if (!isWinningVote(claim, vote)) return 0n;
  return claim.winnerPayout + (claim.bonusCutoff && address <= claim.bonusCutoff ? 1n : 0n);
}

export function personalActions(entries: PersonalEntry[], now: number): { reveals: PersonalAction[]; rewards: PersonalAction[] } {
  const reveals: PersonalAction[] = [];
  const rewards: PersonalAction[] = [];
  for (const entry of entries) {
    const { claim, vote } = entry;
    if (!vote) continue;
    if (claim.status !== 'RESOLVED' && now >= claim.commitEnd && now < claim.revealEnd && !vote.revealed) {
      reveals.push({ ...entry, kind: 'reveal' });
    } else if (claim.status === 'RESOLVED' &&
      (claim.result === 'CANCELLED' || isWinningVote(claim, vote)) && !vote.claimed) {
      rewards.push({ ...entry, kind: 'reward' });
    }
  }
  reveals.sort((a, b) => a.claim.revealEnd - b.claim.revealEnd || a.claim.id - b.claim.id);
  rewards.sort((a, b) => b.claim.id - a.claim.id);
  return { reveals, rewards };
}
