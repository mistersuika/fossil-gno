import type { Secret } from '../lib/commitment.ts';

export function downloadDemoSecret(secret: Secret): void {
  const payload = JSON.stringify({ ...secret, demoOnly: true, warning: 'Fictional local demonstration. No real vote or on-chain commitment.' }, null, 2) + '\n';
  const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `DEMO-fossil-${secret.claimId}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
