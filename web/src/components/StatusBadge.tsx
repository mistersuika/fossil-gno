const styles: Record<string, string> = {
  COMMIT: 'bg-[var(--surface-raised)] text-[var(--foreground)] border-[var(--border)]',
  REVEAL: 'bg-[var(--phase-reveal-bg)] text-[var(--foreground)] border-[var(--phase-reveal-border)]',
  PENDING_RESULT: 'bg-[var(--surface-raised)] text-[var(--muted)] border-[var(--border)]',
  TRUE: 'bg-[var(--yes-bg)] text-[var(--yes)] border-[var(--yes-border)]',
  FALSE: 'bg-[var(--no-bg)] text-[var(--no)] border-[var(--no-border)]',
  TIE: 'bg-[var(--surface-raised)] text-[var(--muted)] border-[var(--border)]',
  CANCELLED: 'bg-[var(--surface-raised)] text-[var(--muted)] border-[var(--border)]',
};
const labels: Record<string, string> = { COMMIT:'Voting', REVEAL:'Reveal', PENDING_RESULT:'Ready to resolve', TRUE:'True', FALSE:'False', TIE:'Tied', CANCELLED:'Cancelled' };
export function StatusBadge({ value }: { value: string }) {
  return <span className={`inline-flex items-center gap-1.5 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.05em] rounded-[var(--radius-sm)] border ${styles[value] || styles.PENDING_RESULT}`}>{labels[value] || value}</span>;
}
