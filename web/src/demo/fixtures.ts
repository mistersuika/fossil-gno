import type { Claim, VoteRecord } from '@/lib/rpc';
import type { Secret } from '@/lib/commitment';
import type { WalletState } from '@/lib/wallet';

export const DEMO_NOW = 1_795_521_600; // 2026-11-24 12:00:00 UTC, deliberately fixed.
export const DEMO_WALLET = 'g1' + 'a'.repeat(38);
export const OTHER_WALLET = 'g1' + 'b'.repeat(38);
export const THIRD_WALLET = 'g1' + 'c'.repeat(38);
export const FOURTH_WALLET = 'g1' + 'd'.repeat(38);
export const EMPTY_WALLET = 'g1' + 'e'.repeat(38);
export const DEMO_STAKE = 1_000_000n;
export const DEMO_SALT = '11'.repeat(32);

export const demoWallet: WalletState = {
  address: DEMO_WALLET, chainId: 'dev', networkName: 'Fictional demo', balance: '100000000ugnot',
};

const demoHashes: Record<number, string> = {
  1: 'dee101ff1ddfae5ea369b6964d4a1046914c9e40777c29079e64418c3892bbff',
  3: 'a2d7af61224a03a8924cc2cf1995c80cb54947cb0c6a9f6ee5215b29f036cdf4',
  4: '7593349a815af31664318f02f0357e313d2d7d47a6f826b1f835133f7ee6b6f0',
  7: 'ba21185b42c343b268243c68e2d343d131f97b9bdad22b9d2b61fe96d2400106',
  9: 'bb523a54c6b90f00fcac7a3d3572ca5c0931c000a7772d53079261d1014045d1',
  10: '3e8040bc0fd93f8bc61908e2fc39b3753eea635aefd2ef5e6eb824d4936d333b',
};

export function demoSecret(id: number): Secret | null {
  const hash = demoHashes[id];
  if (!hash) return null;
  return { format: 'fossil-secret-v1', chainId: 'dev', realm: 'gno.land/r/suika/fossil/v1',
    claimId: String(id), address: DEMO_WALLET, vote: id !== 4, saltHex: DEMO_SALT, commitment: hash };
}

function claim(id: number, title: string, category: string, ageHours: number, commits: number,
  votesTrue = 0, votesFalse = 0, result = ''): Claim {
  const createdAt = DEMO_NOW - ageHours * 3600;
  const commitEnd = createdAt + 72 * 3600;
  const revealEnd = commitEnd + 48 * 3600;
  const resolved = !!result;
  const winners = result === 'TIE' ? votesTrue + votesFalse : result === 'TRUE' ? votesTrue : result === 'FALSE' ? votesFalse : 0;
  const loss = BigInt(commits - winners) * DEMO_STAKE;
  const fee = winners ? loss * 3n / 100n : 0n;
  const share = winners ? (loss - fee) / BigInt(winners) : 0n;
  const proposerPayout = resolved ? fee : 0n;
  const winnerPayout = winners ? DEMO_STAKE + share : 0n;
  return {
    id, proposer: id === 2 || id === 9 || id === 10 ? OTHER_WALLET : DEMO_WALLET,
    title, description: `Fictional statement ${id}, written solely for the Fossil local design review. Its wording is not a verified fact.`,
    category, createdAt, commitEnd, revealEnd, chainId: 'dev', commits, votesTrue, votesFalse,
    status: resolved ? 'RESOLVED' : 'OPEN', result, stake: DEMO_STAKE,
    poolRemaining: resolved ? BigInt(commits) * DEMO_STAKE - proposerPayout : BigInt(commits) * DEMO_STAKE,
    winners, rewardPerWinner: share, winnerPayout, proposerPayout, claimsPaid: 0, bonusCutoff: '',
  };
}

export type DemoState = {
  now: number; height: number; connected: boolean; walletAddress: string; claims: Claim[];
  votes: Record<string, VoteRecord>;
};

export function voteKey(id: number, address: string): string { return `${id}:${address}`; }

export function initialDemoState(scenario = 'active'): DemoState {
  if (scenario === 'empty') return { now: DEMO_NOW, height: 100, connected: false, walletAddress: DEMO_WALLET, claims: [], votes: {} };
  const claims = [
    claim(1, 'A new community archive was opened this morning.', 'Society', 1, 1),
    claim(2, 'A public observatory published its first annual record.', 'Science', 24, 3),
    claim(3, 'A city museum catalogued its complete mineral collection.', 'Society', 80, 3),
    claim(4, 'An open protocol documented its earliest release.', 'Technology', 90, 3, 0, 1),
    claim(5, 'A regional archive digitized one million pages.', 'Technology', 200, 3, 2, 1, 'TRUE'),
    claim(6, 'A proposed transit service began operating in spring.', 'Politics', 210, 3, 1, 2, 'FALSE'),
    claim(7, 'Two published timelines agreed on the same date.', 'Science', 220, 2, 1, 1, 'TIE'),
    claim(8, 'A committee issued its report before the deadline.', 'Economics', 230, 2, 0, 0, 'CANCELLED'),
    claim(9, 'A coastal survey recorded a measurable shift.', 'Science', 240, 3, 2, 1, 'TRUE'),
    claim(10, 'A public library opened a new digital collection.', 'Society', 250, 3, 2, 1, 'TRUE'),
  ];
  const votes: Record<string, VoteRecord> = {};
  const add = (id: number, address: string, revealed: boolean, choice: boolean, claimed = false) => {
    votes[voteKey(id, address)] = { commitment: address === DEMO_WALLET && demoHashes[id] ? demoHashes[id] : id.toString(16).padStart(64, '0'), revealed, vote: choice, claimed };
  };
  add(1, DEMO_WALLET, false, true);
  add(2, OTHER_WALLET, false, true); add(2, THIRD_WALLET, false, false); add(2, FOURTH_WALLET, false, true);
  add(3, DEMO_WALLET, false, true); add(3, OTHER_WALLET, false, false); add(3, THIRD_WALLET, false, true);
  add(4, DEMO_WALLET, true, false); add(4, OTHER_WALLET, false, true); add(4, THIRD_WALLET, false, false);
  add(5, OTHER_WALLET, true, true); add(5, scenario === 'public-one' ? FOURTH_WALLET : THIRD_WALLET, true, true); add(5, DEMO_WALLET, true, false);
  add(6, OTHER_WALLET, true, false); add(6, THIRD_WALLET, true, false); add(6, DEMO_WALLET, true, true);
  add(7, DEMO_WALLET, true, true); add(7, OTHER_WALLET, true, false);
  add(8, DEMO_WALLET, false, true); add(8, OTHER_WALLET, false, false);
  add(9, DEMO_WALLET, true, true); add(9, OTHER_WALLET, true, true); add(9, THIRD_WALLET, true, false);
  add(10, DEMO_WALLET, true, true, true); add(10, OTHER_WALLET, true, true); add(10, THIRD_WALLET, true, false);
  claims[9].claimsPaid = 1;
  claims[9].poolRemaining -= claims[9].winnerPayout;
  if (scenario === 'no-actions') {
    votes[voteKey(3, DEMO_WALLET)].revealed = true;
    claims[2].votesTrue++;
    votes[voteKey(7, DEMO_WALLET)].claimed = true;
    votes[voteKey(9, DEMO_WALLET)].claimed = true;
    votes[voteKey(8, DEMO_WALLET)].claimed = true;
    claims[6].claimsPaid++;
    claims[6].poolRemaining -= claims[6].winnerPayout;
    claims[8].claimsPaid++;
    claims[8].poolRemaining -= claims[8].winnerPayout;
    claims[7].claimsPaid++;
    claims[7].poolRemaining -= claims[7].stake;
  }
  if (scenario === 'multiple-reveals') {
    votes[voteKey(4, DEMO_WALLET)].revealed = false;
    claims[3].votesFalse--;
  }
  return { now: DEMO_NOW, height: 100, connected: ['reveal', 'revealed', 'tie', 'claimable', 'claimed', 'profile', 'no-actions', 'multiple-reveals', 'failed-reveal', 'account-switch'].includes(scenario), walletAddress: DEMO_WALLET, claims, votes };
}
