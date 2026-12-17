import type { Claim } from './rpc';

export type FeatureKind = 'latest' | 'stake' | 'commits' | 'result';
export type EditorialFeature = { kind: FeatureKind; claim: Claim; metric: bigint | number };

/** Only definitive results belong in the landing's archive ribbon and record field. */
export function archivedRecords(records: Claim[]): Claim[] {
  return records.filter((claim) => claim.status === 'RESOLVED')
    .sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
}

export function editorialFeatures(records: Claim[]): EditorialFeature[] {
  if (records.length === 0) return [];
  const newestFirst = (a: Claim, b: Claim) => b.createdAt - a.createdAt || b.id - a.id;
  const latest = [...records].sort(newestFirst)[0];
  const stakeRanked = [...records].sort((a, b) => {
    const difference = BigInt(b.commits) * b.stake - BigInt(a.commits) * a.stake;
    return difference > 0n ? 1 : difference < 0n ? -1 : newestFirst(a, b);
  });
  const commitmentsRanked = [...records].sort((a, b) => b.commits - a.commits || newestFirst(a, b));
  const used = new Set([latest.id]);
  const features: EditorialFeature[] = [{ kind: 'latest', claim: latest, metric: latest.createdAt }];
  const addWinner = (kind: 'stake' | 'commits', ranking: Claim[], value: (claim: Claim) => bigint | number) => {
    const winnerValue = value(ranking[0]);
    const distinctWinner = ranking.find((record) => value(record) === winnerValue && !used.has(record.id));
    if (distinctWinner) { features.push({ kind, claim: distinctWinner, metric: winnerValue }); used.add(distinctWinner.id); }
  };
  addWinner('stake', stakeRanked, (claim) => BigInt(claim.commits) * claim.stake);
  addWinner('commits', commitmentsRanked, (claim) => claim.commits);
  const recentResult = [...records].filter((record) => record.status === 'RESOLVED').sort(newestFirst).find((record) => !used.has(record.id));
  if (recentResult) features.push({ kind: 'result', claim: recentResult, metric: recentResult.createdAt });
  return features;
}
