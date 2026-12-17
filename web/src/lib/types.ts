export const CATEGORIES = ['Science', 'Economics', 'Politics', 'Society', 'Technology'] as const;
export type Category = typeof CATEGORIES[number];
export const RESULT_LABELS: Record<string,string> = {
  TRUE: 'TRUE', FALSE: 'FALSE', TIE: 'TIE', CANCELLED: 'CANCELLED',
};
export const PHASE_LABELS: Record<string,string> = {
  COMMIT: 'COMMIT', REVEAL: 'REVEAL', PENDING_RESULT: 'READY TO RESOLVE', RESOLVED: 'RESOLVED',
};
export const shortAddress = (address: string) => `${address.slice(0, 8)}…${address.slice(-6)}`;
