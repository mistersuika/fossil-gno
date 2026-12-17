import type { Claim } from './rpc';

function cell(value: string | number): string {
  const text = String(value);
  // Spreadsheet applications may execute a cell that starts with a formula prefix.
  const safe = /^[\s\u0000-\u001f\u200b-\u200d\ufeff]*[=+@-]/u.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function archiveCsv(claims: Claim[]): string {
  const rows = [
    ['id', 'title', 'description', 'category', 'created_at_utc', 'proposer', 'result', 'revealed_true', 'revealed_false'],
    ...claims.map((claim) => [
      claim.id, claim.title, claim.description, claim.category,
      new Date(claim.createdAt * 1000).toISOString(), claim.proposer,
      claim.result, claim.votesTrue, claim.votesFalse,
    ]),
  ];
  return `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}
