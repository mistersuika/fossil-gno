import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveCsv } from '../src/lib/archiveCsv.ts';

test('archive CSV escapes user text and neutralizes spreadsheet formulas', () => {
  const csv = archiveCsv([{
    id: 7,
    title: '=HYPERLINK("https://example.invalid")',
    description: 'First line\nSecond, "quoted" line',
    category: 'Science', createdAt: 1_700_000_000,
    proposer: 'g1example', result: 'TIE', votesTrue: 2, votesFalse: 2,
  }]);
  assert.match(csv, /^\uFEFF"id","title"/);
  assert.match(csv, /"'=HYPERLINK\(""https:\/\/example\.invalid""\)"/);
  assert.match(csv, /"First line\nSecond, ""quoted"" line"/);
  assert.match(csv, /"TIE","2","2"\r\n$/);
  assert.match(archiveCsv([{ id: 1, title: '\u200b+SUM(1,1)', description: '', category: 'Science', createdAt: 1_700_000_000, proposer: 'g1example', result: 'TRUE', votesTrue: 1, votesFalse: 0 }]), /"'\u200b\+SUM\(1,1\)"/);
});
