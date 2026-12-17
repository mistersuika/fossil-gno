import test from 'node:test';
import assert from 'node:assert/strict';
import { archivedRecords, editorialFeatures } from '../src/lib/editorialFeatures.ts';

test('landing archive includes only final results, newest first', () => {
  const records = [
    { id: 2, createdAt: 20, status: 'OPEN' },
    { id: 4, createdAt: 10, status: 'RESOLVED', result: 'CANCELLED' },
    { id: 1, createdAt: 30, status: 'RESOLVED', result: 'TRUE' },
    { id: 3, createdAt: 10, status: 'RESOLVED', result: 'TIE' },
  ];
  assert.deepEqual(archivedRecords(records).map((claim) => claim.id), [1, 4, 3]);
  assert.deepEqual(records.map((claim) => claim.id), [2, 4, 1, 3]);
});

test('editorial rankings use only loaded records and exact committed stake', () => {
  const records = [
    { id: 4, createdAt: 40, status: 'RESOLVED', commits: 2, stake: 9_000_000n },
    { id: 8, createdAt: 80, status: 'OPEN', commits: 7, stake: 1_000_000n },
    { id: 6, createdAt: 60, status: 'RESOLVED', commits: 3, stake: 8_000_000n },
  ];
  const result = editorialFeatures(records);
  assert.deepEqual(result.map(({ kind, claim }) => [kind, claim.id]), [['latest', 8], ['stake', 6], ['result', 4]]);
  assert.equal(result[1].metric, 24_000_000n);
  assert.deepEqual(editorialFeatures([]), []);
});

test('equally ranked statements remain distinct and use creation time for latest', () => {
  const records = [
    { id: 10, createdAt: 10, status: 'RESOLVED', commits: 3, stake: 1_000_000n },
    { id: 1, createdAt: 100, status: 'OPEN', commits: 1, stake: 1_000_000n },
    { id: 2, createdAt: 90, status: 'OPEN', commits: 3, stake: 1_000_000n },
    { id: 3, createdAt: 80, status: 'RESOLVED', commits: 3, stake: 1_000_000n },
  ];
  const result = editorialFeatures(records);
  assert.deepEqual(result.map(({ kind, claim }) => [kind, claim.id]), [['latest', 1], ['stake', 2], ['commits', 3], ['result', 10]]);
});
