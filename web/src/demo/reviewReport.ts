export type ReviewStatus = 'NOT REVIEWED' | 'KEEP' | 'NEEDS CHANGES';
export type Review = { status: ReviewStatus; comment: string };
export type ReviewPage = { key: string; label: string; path: string };

export function parseReviewState(raw: string, pages: readonly ReviewPage[]): Record<string, Review> {
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const saved = value as Record<string, unknown>;
  const result: Record<string, Review> = {};
  for (const page of pages) {
    const entry = saved[page.key];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const review = entry as Record<string, unknown>;
    const status = review.status;
    if (status !== 'NOT REVIEWED' && status !== 'KEEP' && status !== 'NEEDS CHANGES') continue;
    result[page.key] = { status, comment: typeof review.comment === 'string' ? review.comment.slice(0, 2000) : '' };
  }
  return result;
}

export function makeReviewReport(pages: readonly ReviewPage[], reviews: Record<string, Review | undefined>, exportedAt: string) {
  return {
    title: 'Fossil Design Lab review', version: 1, exportedAt,
    pages: pages.map((item) => ({ page: item.label, route: item.path, status: reviews[item.key]?.status || 'NOT REVIEWED', comment: reviews[item.key]?.comment || '' })),
  };
}

export function reviewMarkdown(report: ReturnType<typeof makeReviewReport>): string {
  return [`# ${report.title}`, '', `Exported: ${report.exportedAt}`, '',
    ...report.pages.flatMap((item) => [`## ${item.page} — ${item.status}`, '', `Route: \`${item.route}\``, '', item.comment || '_No feedback yet._', ''])].join('\n');
}
