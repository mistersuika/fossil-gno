import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stratumPosition, publicPosition } from '../src/lib/stratum.ts';

test('documentary markers are stable, bounded and record-specific', () => {
  assert.deepEqual(stratumPosition(42), stratumPosition(42));
  assert.notDeepEqual(stratumPosition(42), stratumPosition(43));
  for (let id = 1; id <= 500; id++) {
    const { x, y } = stratumPosition(id);
    assert.ok(x >= 14 && x <= 86 && y >= 13 && y <= 86);
  }
  assert.throws(() => stratumPosition(0));
});

test('wallet choice appears only when the on-chain vote is revealed', () => {
  const entry = (vote) => ({ claim: { id: 1 }, vote });
  assert.equal(publicPosition(entry(null)), 'Not publicly revealed');
  assert.equal(publicPosition(entry({ revealed: false, vote: true })), 'Not publicly revealed');
  assert.equal(publicPosition(entry({ revealed: false, vote: false })), 'Not publicly revealed');
  assert.equal(publicPosition(entry({ revealed: true, vote: true })), 'TRUE');
  assert.equal(publicPosition(entry({ revealed: true, vote: false })), 'FALSE');
});
