import test from 'node:test';
import assert from 'node:assert/strict';
import { DemoAdapter } from '../src/demo/adapter.ts';
import { DEMO_SALT, DEMO_STAKE, DEMO_WALLET, demoSecret, initialDemoState, voteKey } from '../src/demo/fixtures.ts';
import { commitment } from '../src/lib/commitment.ts';
import { makeReviewReport, parseReviewState, reviewMarkdown } from '../src/demo/reviewReport.ts';

const realm = 'gno.land/r/suika/fossil/v1';
const wallet = { address: DEMO_WALLET, chainId: 'dev', networkName: 'Fictional demo', balance: '100000000ugnot' };

test('all fixtures represent their advertised phases, results, and exact local accounting', async () => {
  const demo = new DemoAdapter('active', null);
  assert.equal(await demo.count(), 10);
  assert.equal(await demo.phase(1), 'COMMIT');
  assert.equal(await demo.phase(3), 'REVEAL');
  assert.equal(await demo.phase(5), 'RESOLVED');
  assert.deepEqual((await demo.list(0, 50)).map((claim) => claim.result),
    ['', '', '', '', 'TRUE', 'FALSE', 'TIE', 'CANCELLED', 'TRUE', 'TRUE']);
  for (const claim of await demo.list(0, 50)) {
    assert.ok(initialDemoState('active').votes[voteKey(claim.id, claim.proposer)], `proposer of #${claim.id} must have committed first`);
    const ledger = await demo.accounting(claim.id);
    assert.equal(ledger.received, BigInt(claim.commits) * DEMO_STAKE);
    assert.equal(ledger.distributed + ledger.remaining, ledger.received);
    assert.equal(ledger.remaining, claim.poolRemaining);
    assert.ok(claim.poolRemaining >= 0n);
  }
  assert.equal((await demo.getClaim(7)).winnerPayout, DEMO_STAKE);
  assert.equal((await demo.getClaim(8)).result, 'CANCELLED');
  assert.equal((await demo.getClaim(8)).poolRemaining, 2n * DEMO_STAKE);
  assert.equal((await demo.getVote(9, DEMO_WALLET)).claimed, false);
  assert.equal((await demo.getVote(10, DEMO_WALLET)).claimed, true);
});

test('sample secrets match the versioned commitment and reject another statement', async () => {
  for (const id of [1, 3, 4, 7, 9, 10]) {
    const secret = demoSecret(id);
    assert.equal(secret.saltHex.length, 64);
    assert.equal(secret.commitment, await commitment({ chainId: 'dev', realm, claimId: BigInt(id), address: DEMO_WALLET, vote: secret.vote, saltHex: DEMO_SALT }));
    assert.notEqual(secret.commitment, await commitment({ chainId: 'dev', realm, claimId: BigInt(id + 1), address: DEMO_WALLET, vote: secret.vote, saltHex: DEMO_SALT }));
  }
});

test('complete simulated submit, reveal, resolve, and claim stays inside the adapter', async () => {
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => { requests++; throw new Error('Unexpected network call'); };
  try {
    const demo = new DemoAdapter('empty', null);
    assert.equal(await demo.count(), 0);
    await demo.connectWallet();
    const hash = await commitment({ chainId: 'dev', realm, claimId: 1n, address: DEMO_WALLET, vote: true, saltHex: DEMO_SALT });
    const submit = await demo.callRealm({ wallet, func: 'Submit', args: ['1', 'Fictional test', 'Local only', 'Science', hash, String(DEMO_STAKE)], send: DEMO_STAKE });
    assert.match(submit.hash, /^DEMO-SUBMIT-/);
    assert.equal((await demo.getClaim(1)).commits, 1);
    await assert.rejects(demo.callRealm({ wallet, func: 'Reveal', args: ['1', 'true', DEMO_SALT] }), /reveal phase/);
    demo.advance(1);
    assert.equal(await demo.phase(1), 'REVEAL');
    await assert.rejects(demo.callRealm({ wallet, func: 'Reveal', args: ['1', 'false', DEMO_SALT] }), /does not match/);
    await demo.callRealm({ wallet, func: 'Reveal', args: ['1', 'true', DEMO_SALT] });
    assert.equal((await demo.getClaim(1)).votesTrue, 1);
    demo.advance(1);
    assert.equal(await demo.phase(1), 'PENDING_RESULT');
    await demo.callRealm({ wallet, func: 'Resolve', args: ['1'] });
    assert.equal((await demo.getClaim(1)).result, 'TRUE');
    await assert.rejects(demo.callRealm({ wallet, func: 'Resolve', args: ['1'] }), /resolution is unavailable/);
    await demo.callRealm({ wallet, func: 'ClaimReward', args: ['1'] });
    assert.equal((await demo.getClaim(1)).poolRemaining, 0n);
    assert.equal((await demo.getVote(1, DEMO_WALLET)).claimed, true);
    await assert.rejects(demo.callRealm({ wallet, func: 'ClaimReward', args: ['1'] }), /No simulated reward/);
    assert.equal(requests, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('simulated commit, cancellation, claims, and scenario storage are independent', async () => {
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) || null, setItem: (key, value) => store.set(key, value) };
  const active = new DemoAdapter('active', storage);
  await active.connectWallet();
  const hash = await commitment({ chainId: 'dev', realm, claimId: 2n, address: DEMO_WALLET, vote: false, saltHex: DEMO_SALT });
  await active.callRealm({ wallet, func: 'Commit', args: ['2', hash], send: DEMO_STAKE });
  assert.equal((await active.getClaim(2)).commits, 4);
  assert.equal((await new DemoAdapter('active', storage).getVote(2, DEMO_WALLET)).commitment, hash);
  assert.equal(await new DemoAdapter('empty', storage).count(), 0);
  active.advance(2);
  await active.callRealm({ wallet, func: 'Reveal', args: ['2', 'false', DEMO_SALT] });
  assert.equal((await active.getClaim(2)).votesFalse, 1);

  const cancelled = new DemoAdapter('cancelled', null);
  await cancelled.connectWallet();
  assert.equal((await cancelled.getClaim(8)).result, 'CANCELLED');
  assert.equal((await cancelled.getClaim(8)).proposerPayout, 0n);
  assert.equal((await cancelled.getClaim(8)).poolRemaining, 2n * DEMO_STAKE);
  assert.equal((await cancelled.getVote(8, DEMO_WALLET)).revealed, false);
  await cancelled.callRealm({ wallet, func: 'ClaimReward', args: ['8'] });
  assert.equal((await cancelled.getClaim(8)).poolRemaining, DEMO_STAKE);
  await assert.rejects(cancelled.callRealm({ wallet, func: 'ClaimReward', args: ['8'] }), /No simulated reward/);
  assert.deepEqual(initialDemoState('empty').claims, []);
});

test('preview wallet state is explicit for the same scenario and never enables real calls', async () => {
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) || null, setItem: (key, value) => store.set(key, value) };
  const disconnected = new DemoAdapter('claimable', storage, false);
  assert.equal(disconnected.connected(), false);
  await assert.rejects(disconnected.readWallet(), /disconnected/);
  await assert.rejects(disconnected.callRealm({ wallet, func: 'ClaimReward', args: ['9'] }), /Connect the fictional demo wallet/);
  const connected = new DemoAdapter('claimable', storage, true);
  assert.equal(connected.connected(), true);
  assert.equal((await connected.readWallet()).address, DEMO_WALLET);
  assert.equal((await connected.getClaim(9)).result, (await disconnected.getClaim(9)).result);
  await connected.connectWallet();
  assert.equal(new DemoAdapter('claimable', storage, false).connected(), false);
});

test('review export identifies every page, status and comment without demo secrets', () => {
  const report = makeReviewReport([
    { key: 'landing', label: 'Landing', path: '/' },
    { key: 'detail', label: 'Statement detail', path: '/event/2' },
  ], { detail: { status: 'NEEDS CHANGES', comment: 'Increase mobile spacing.' } }, '2026-11-24T12:00:00.000Z');
  assert.deepEqual(report.pages.map((page) => page.status), ['NOT REVIEWED', 'NEEDS CHANGES']);
  assert.equal(report.pages[1].comment, 'Increase mobile spacing.');
  assert.match(reviewMarkdown(report), /## Statement detail — NEEDS CHANGES[\s\S]*Increase mobile spacing/);
  assert.doesNotMatch(JSON.stringify(report), /saltHex|commitment|demoOnly/);
  assert.deepEqual(parseReviewState(JSON.stringify({ detail: { status: 'KEEP', comment: 'a'.repeat(2100) }, unknown: { status: 'KEEP' } }), [{ key: 'detail', label: 'Statement detail', path: '/event/2' }]),
    { detail: { status: 'KEEP', comment: 'a'.repeat(2000) } });
  assert.deepEqual(parseReviewState('{"detail":{"status":"INVALID","comment":"x"}}', [{ key: 'detail', label: 'Statement detail', path: '/event/2' }]), {});
});
