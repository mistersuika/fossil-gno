import './local-profile.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { fixture, num, money, str, address } from './h1-fixture.mjs';
import { getClaim, phase, getVote, accounting, decodeClaim } from '../src/lib/rpc.ts';

test('claim decoder requires the new immutable bonus cutoff field', t => {
  const { fields, type } = fixture(t);
  // Three stakes of 100, two winners, fee 3: 97 distributable, 48 each, one unit bonus.
  fields.splice(9,13,num(3),num(2),num(1),str('RESOLVED'),str('TRUE'),
    money(100),money(297),num(2),money(48),money(148),money(3),num(0),address('g1'+'a'.repeat(38)));
  const value = { T: { ID:type }, V: { Fields:fields } };
  assert.equal(decodeClaim(value,1).bonusCutoff, 'g1' + 'a'.repeat(38));
  fields.pop();
  assert.throws(() => decodeClaim(value,1), /schema/);
});

test('invalid statement IDs never reach the Gno expression evaluator', async () => {
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => { requests++; throw new Error('RPC must not be called'); };
  try {
    for (const id of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, '1);Resolve(1)']) {
      await assert.rejects(getClaim(id), /Invalid statement ID/);
      await assert.rejects(phase(id), /Invalid statement ID/);
      await assert.rejects(getVote(id, 'g1' + 'a'.repeat(38)), /Invalid statement ID/);
      await assert.rejects(accounting(id), /Invalid statement ID/);
    }
    assert.equal(requests, 0);
  } finally { globalThis.fetch = originalFetch; }
});
