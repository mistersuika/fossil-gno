import type { Claim } from './rpc';

export function searchSuggestions(records: Claim[], query: string, limit = 6): Claim[] {
  const needle = query.trim().toLocaleLowerCase();
  if (needle.length < 2) return [];
  return records.filter((claim) => [String(claim.id), claim.title, claim.description, claim.category]
    .some((value) => value.toLocaleLowerCase().includes(needle)))
    .sort((a, b) => b.createdAt - a.createdAt || b.id - a.id)
    .slice(0, limit);
}
