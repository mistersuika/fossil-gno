import assert from 'node:assert/strict';
import { test } from 'node:test';
import { walletIdenticon, walletIdentityHash } from '../src/lib/identicon.ts';

test('wallet identicon is deterministic, canonicalized, mirrored and network scoped', async () => {
  const first = 'g1' + 'a'.repeat(38);
  const second = 'g1' + 'b'.repeat(38);
  const cells = await walletIdenticon(first, 'dev');
  assert.deepEqual(cells, await walletIdenticon(` ${first.toUpperCase()} `, ' DEV '));
  assert.notDeepEqual(cells, await walletIdenticon(second, 'dev'));
  assert.notDeepEqual(cells, await walletIdenticon(first, 'other-chain'));
  assert.ok(cells.length > 0);
  for (const cell of cells) {
    assert.ok(cells.some((other) => other.x === 6 - cell.x && other.y === cell.y && other.shape === cell.shape));
  }
  await assert.rejects(walletIdenticon('invalid', 'dev'));
});

test('square identity seed uses the full address and chain in a stable SHA-256 digest', async () => {
  const address = 'g1' + 'a'.repeat(38);
  const digest = await walletIdentityHash(address, 'dev');
  assert.equal(digest.length, 32);
  assert.deepEqual(digest, await walletIdentityHash(` ${address.toUpperCase()} `, ' DEV '));
  assert.notDeepEqual(digest, await walletIdentityHash('g1' + 'b'.repeat(38), 'dev'));
  assert.notDeepEqual(digest, await walletIdentityHash(`${address.slice(0, -1)}b`, 'dev'));
  assert.notDeepEqual(digest, await walletIdentityHash(address, 'other-chain'));
});
