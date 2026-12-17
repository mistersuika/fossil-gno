import test from 'node:test';
import assert from 'node:assert/strict';
import { searchSuggestions } from '../src/lib/searchSuggestions.ts';

test('suggestions match title, text, category and ID within the supplied records', () => {
  const records = [
    { id: 12, title: 'Moon survey', description: 'A dated observation', category: 'Science', createdAt: 20 },
    { id: 42, title: 'Public library', description: 'Community books', category: 'Society', createdAt: 30 },
  ];
  assert.deepEqual(searchSuggestions(records, 'moon').map((item) => item.id), [12]);
  assert.deepEqual(searchSuggestions(records, 'community').map((item) => item.id), [42]);
  assert.deepEqual(searchSuggestions(records, 'science').map((item) => item.id), [12]);
  assert.deepEqual(searchSuggestions(records, '42').map((item) => item.id), [42]);
  assert.deepEqual(searchSuggestions(records, 'm'), []);
  assert.deepEqual(searchSuggestions([], 'moon'), []);
});
