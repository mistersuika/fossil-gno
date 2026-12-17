import type { PersonalEntry } from './personalActivity.ts';

/** Stable documentary positions; these coordinates carry no statistical meaning. */
export function stratumPosition(id: number): { x: number; y: number } {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid record ID.');
  const hash = (Math.imul(id, 0x9e3779b1) ^ Math.imul(id + 17, 0x85ebca6b)) >>> 0;
  return { x: 14 + (hash % 73), y: 13 + (Math.floor(hash / 73) % 74) };
}

/** Only explicitly revealed votes may disclose a wallet's choice. */
export function publicPosition(entry: PersonalEntry): string {
  return entry.vote?.revealed ? (entry.vote.vote ? 'TRUE' : 'FALSE') : 'Not publicly revealed';
}
