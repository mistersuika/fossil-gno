import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DemoAdapter } from '../src/demo/adapter.ts';
import { DEMO_WALLET, OTHER_WALLET, demoWallet } from '../src/demo/fixtures.ts';
import { consensusAlignment, individualPayout, personalActions, personalStake } from '../src/lib/personalActivity.ts';

test('individual payout uses the immutable cutoff and refunds cancelled stakes', () => {
  const claim = { status: 'RESOLVED', result: 'TRUE', stake: 34n, winnerPayout: 50n, bonusCutoff: OTHER_WALLET };
  const yes = { revealed: true, vote: true, claimed: false };
  assert.equal(individualPayout(claim, yes, DEMO_WALLET), 51n);
  assert.equal(individualPayout(claim, yes, OTHER_WALLET), 51n);
  assert.equal(individualPayout(claim, yes, 'g1' + 'z'.repeat(38)), 50n);
  assert.equal(individualPayout(claim, { ...yes, vote: false }, DEMO_WALLET), 0n);
  assert.equal(individualPayout({ ...claim, result: 'CANCELLED' }, { ...yes, revealed: false }, DEMO_WALLET), 34n);
  assert.equal(individualPayout({ ...claim, result: 'CANCELLED' }, null, DEMO_WALLET), 0n);
});

test('consensus alignment counts only revealed votes with a final majority', () => {
  const entry = (result, vote, revealed = true, status = 'RESOLVED') => ({
    claim: { status, result }, vote: { vote, revealed, claimed: false },
  });
  assert.deepEqual(consensusAlignment([
    entry('TRUE', true), entry('FALSE', false), entry('TRUE', false),
    entry('TIE', true), entry('CANCELLED', false), entry('TRUE', true, false),
    entry('TRUE', true, true, 'REGISTERED'),
  ]), { aligned: 2, opposed: 1 });
  assert.deepEqual(consensusAlignment([]), { aligned: 0, opposed: 0 });
});

test('stake totals separate committed, paid and unclaimed amounts', () => {
  const claim = (id, status, result, proposerPayout, winnerPayout) => ({ id, stake: 1_000_000n, status, result, proposer: DEMO_WALLET, proposerPayout, winnerPayout, bonusCutoff: '' });
  const vote = (revealed, claimed) => ({ revealed, claimed, vote: true });
  assert.deepEqual(personalStake([
    { claim: claim(1, 'REGISTERED', '', 0n, 0n), vote: vote(false, false) },
    { claim: claim(2, 'RESOLVED', 'TRUE', 300_000n, 1_500_000n), vote: vote(true, true) },
    { claim: claim(3, 'RESOLVED', 'TRUE', 200_000n, 1_400_000n), vote: vote(true, false) },
    { claim: claim(4, 'RESOLVED', 'CANCELLED', 0n, 0n), vote: vote(false, false) },
  ], DEMO_WALLET), { staked: 4_000_000n, openCommitments: 1_000_000n, claimedRewards: 1_500_000n, proposerPayouts: 500_000n, available: 2_400_000n, commitments: 4 });
});

async function activity(adapter, address = DEMO_WALLET) {
  const claims = await adapter.list(0, 50);
  return personalActions(await Promise.all(claims.map(async (claim) => ({ claim, vote: await adapter.getVote(claim.id, address) }))), adapter.now());
}

test('on-chain vote state drives pending reveals and claimable rewards', async () => {
  const adapter = new DemoAdapter('active', null, true);
  const before = await activity(adapter);
  assert.deepEqual(before.reveals.map(({ claim }) => claim.id), [3]);
  assert.deepEqual(before.rewards.map(({ claim }) => claim.id), [9, 8, 7]);
  assert.ok(!before.rewards.some(({ claim }) => claim.id === 10), 'claimed reward is absent');

  const noActions = new DemoAdapter('no-actions', null, true);
  assert.equal((await activity(noActions)).reveals.length, 0);
  assert.equal((await activity(noActions)).rewards.length, 0);

  const multiple = new DemoAdapter('multiple-reveals', null, true);
  assert.deepEqual((await activity(multiple)).reveals.map(({ claim }) => claim.id), [4, 3]);
  multiple.advance(3);
  assert.equal((await activity(multiple)).reveals.length, 0, 'expired reveals disappear');
});

test('failed reveal preserves the action; successful claims remove only confirmed rights', async () => {
  const failed = new DemoAdapter('failed-reveal', null, true);
  await assert.rejects(failed.callRealm({ wallet: demoWallet, func: 'Reveal', args: ['3', 'true', '11'.repeat(32)] }), /SIMULATED REVEAL FAILURE/);
  assert.deepEqual((await activity(failed)).reveals.map(({ claim }) => claim.id), [3]);

  const adapter = new DemoAdapter('active', null, true);
  await adapter.callRealm({ wallet: demoWallet, func: 'ClaimReward', args: ['9'] });
  assert.deepEqual((await activity(adapter)).rewards.map(({ claim }) => claim.id), [8, 7]);
});

test('demo account switch changes the wallet and its derived action set', async () => {
  const adapter = new DemoAdapter('account-switch', null, true);
  const first = await adapter.readWallet();
  const original = await activity(adapter, first.address);
  adapter.switchAccount();
  const next = await adapter.readWallet();
  assert.equal(next.address, OTHER_WALLET);
  assert.notDeepEqual(await activity(adapter, next.address), original);
  adapter.disconnectWallet();
  await assert.rejects(adapter.readWallet(), /disconnected/);
});
