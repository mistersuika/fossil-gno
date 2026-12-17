import { config } from './config.ts';
import { CATEGORIES } from './types.ts';
import type { Claim, VoteRecord } from './rpc.ts';

export const MAX_AMOUNT = (1n << 63n) - 1n;
const address = /^g1[0-9a-z]{38}$/;
const bytes = (s: string) => new TextEncoder().encode(s).length;

export function requireContext(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid or inconsistent claim context. Refresh before continuing.');
}

export function validateContent(title: string, description: string, category: string) {
  requireContext(title && bytes(title) <= 140 && description && bytes(description) <= 2000 &&
    CATEGORIES.some(c => c === category));
}

// Mirrors the immutable v1 claim and distribution rules, including unit bonuses.
export function validateClaim(c: Claim, id: number): Claim {
  validateContent(c.title, c.description, c.category);
  requireContext(c.id === id && id > 0 && c.chainId === config.chainId && address.test(c.proposer));
  requireContext(c.createdAt > 0 && c.commitEnd === c.createdAt + 72*3600 &&
    c.revealEnd === c.commitEnd + 48*3600 && c.revealEnd <= 8640000000000);
  const total = BigInt(c.commits) * c.stake;
  const revealed = c.votesTrue + c.votesFalse;
  requireContext(c.commits > 0 && revealed <= c.commits && c.stake > 0n && total <= MAX_AMOUNT);
  if (c.status === 'REGISTERED') {
    requireContext(!c.result && c.poolRemaining === total && !c.winners && !c.claimsPaid &&
      !c.rewardPerWinner && !c.winnerPayout && !c.proposerPayout && !c.bonusCutoff);
  } else {
    const tie = c.votesTrue === c.votesFalse;
    const result = !revealed ? 'CANCELLED' : tie ? 'TIE' : c.votesTrue > c.votesFalse ? 'TRUE' : 'FALSE';
    const winners = tie ? revealed : Math.max(c.votesTrue,c.votesFalse);
    const recipients = winners || c.commits;
    requireContext(c.status === 'RESOLVED' && c.result === result && c.winners === winners &&
      c.claimsPaid <= recipients);
    const lost = BigInt(c.commits - recipients) * c.stake;
    const fee = lost * 3n / 100n;
    const reward = (lost - fee) / BigInt(recipients);
    const bonus = (lost - fee) % BigInt(recipients);
    requireContext(c.proposerPayout === fee && c.rewardPerWinner === reward &&
      c.winnerPayout === (winners ? c.stake + reward : 0n) &&
      (bonus ? address.test(c.bonusCutoff) : !c.bonusCutoff));
    // The set of already paid bonus recipients is not part of Claim.
    const unpaid = BigInt(recipients - c.claimsPaid);
    const remainingBonus = c.poolRemaining - unpaid * (c.stake + reward);
    requireContext(remainingBonus >= 0n && remainingBonus <= unpaid &&
      remainingBonus <= bonus && bonus - remainingBonus <= BigInt(c.claimsPaid));
  }
  return Object.freeze(c);
}

export function validatePhase(c: Claim, phase: string, now: number) {
  const expected = now < c.commitEnd ? 'COMMIT' : now < c.revealEnd ? 'REVEAL' :
    c.status === 'RESOLVED' ? 'RESOLVED' : 'PENDING_RESULT';
  requireContext(now >= c.createdAt && phase === expected &&
    (c.status === 'RESOLVED') === (phase === 'RESOLVED') &&
    (phase !== 'COMMIT' || (!c.votesTrue && !c.votesFalse)));
}

export function validateRead(c: Claim, phase: string, now: number,
  ledger: { received: bigint; distributed: bigint; remaining: bigint },
  account: string | undefined, vote: VoteRecord | null) {
  validatePhase(c, phase, now);
  requireContext(ledger.received === c.stake * BigInt(c.commits) &&
    ledger.remaining === c.poolRemaining && ledger.distributed === ledger.received - ledger.remaining);
  if (!account) return;
  if (!vote) {
    requireContext(c.proposer !== account);
    return;
  }
  if (!vote.commitment) validateArchive(c, vote, account);
  requireContext(c.proposer === account || c.commits > 1);
  requireContext(!vote.claimed || (c.status === 'RESOLVED' && c.claimsPaid > 0));
  if (vote.revealed) {
    requireContext((vote.vote ? c.votesTrue : c.votesFalse) > 0);
  } else {
    requireContext(!vote.vote && c.votesTrue + c.votesFalse < c.commits);
  }
}

// Validate the compact state even for profile reads that do not sign.
export function validateArchive(c: Claim, v: VoteRecord, account: string) {
  const now = Math.floor(Date.now()/1000);
  requireContext(c.chainId === config.chainId && (account === c.proposer || c.commits > 1) &&
    now >= c.commitEnd && (c.status !== 'RESOLVED' || now >= c.revealEnd));
  if (!v.revealed) {
    // An unpaid cancellation still needs its original digest until the refund.
    requireContext(c.status === 'RESOLVED' && !v.vote && c.votesTrue + c.votesFalse < c.commits &&
      v.claimed === (c.result === 'CANCELLED'));
  } else {
    requireContext((v.vote ? c.votesTrue : c.votesFalse) > 0);
  }
  if (v.claimed) requireContext(c.status === 'RESOLVED' && c.claimsPaid > 0 &&
    (c.result === 'CANCELLED' || c.result === 'TIE' || c.result === (v.vote ? 'TRUE' : 'FALSE')));
}
