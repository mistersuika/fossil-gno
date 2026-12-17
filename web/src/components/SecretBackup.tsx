'use client';
import { useEffect, useRef, useState } from 'react';
import { confirmBackup, encryptBackup, forgetBackup, readBackupFile } from '@/lib/backup';
import type { Secret } from '@/lib/commitment';
import { useProtocol } from '@/contexts/ProtocolContext';

export function SecretBackup({ secret, verified, onVerified }: {
  secret: Secret; verified: boolean; onVerified: (value: boolean) => void;
}) {
  const { demo } = useProtocol();
  const password = useRef<HTMLInputElement>(null);
  const [downloaded,setDownloaded] = useState(false);
  const [file,setFile] = useState<File>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  useEffect(() => () => forgetBackup(secret), [secret]);

  function reset() {
    forgetBackup(secret);
    onVerified(false);
    setFile(undefined);
    setDownloaded(false);
    setError('');
  }

  async function processCopy() {
    if (busy || !password.current) return;
    const passphrase = password.current.value;
    password.current.value = '';
    setBusy(true);
    setError('');
    onVerified(false);
    try {
      if (downloaded) {
        if (!file) return;
        await confirmBackup(await readBackupFile(file), passphrase, secret, !!demo);
        setFile(undefined);
        onVerified(true);
      } else {
        const raw = await encryptBackup(secret, passphrase, !!demo);
        const url = URL.createObjectURL(new Blob([raw], {type:'application/json'}));
        const link = document.createElement('a');
        link.href = url;
        link.download = `${demo ? 'DEMO-' : ''}fossil-v2-${secret.claimId}-${crypto.randomUUID().slice(0,8)}.json`;
        document.body.append(link);
        try { link.click(); }
        finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 10_000); }
        setDownloaded(true);
      }
    } catch {
      setError(downloaded ? 'Could not verify. Use the latest download and its exact passphrase.' :
        'Could not encrypt. Use a longer passphrase and a browser with Web Crypto in a secure context.');
    } finally { setBusy(false); }
  }

  return <div className="secret-backup">
    <div className="section-label">{demo ? 'Demo backup' : 'Encrypted backup'} / Statement #{secret.claimId}</div>
    <p>{demo ? 'Use a throwaway passphrase for this fictional vote.' :
      'Keep the file and passphrase separately until you reveal. Your wallet alone cannot recover either. Losing one may cost your stake.'}</p>
    <code>{secret.commitment}</code>
    {verified ? <p role="status">Backup verified. Keep both the file and passphrase until reveal.</p> : <>
      {downloaded ? <label className="form-field file-input">
        <span>2 · Select the file you just saved</span>
        <input type="file" accept=".json,application/json" disabled={busy}
          onChange={event=>{ setFile(event.target.files?.[0]); setError(''); }} />
      </label> : <p>Use a unique passphrase of 15–256 characters. Never use your wallet password or recovery phrase. Encryption cannot protect a compromised device.</p>}
      <label className="form-field">
        <span>{downloaded ? 'Enter the passphrase again' : '1 · Create a backup passphrase'}</span>
        <input key={String(downloaded)} type="password" ref={password} autoComplete="off" maxLength={256}
          spellCheck={false} disabled={busy} />
      </label>
      <button type="button" className="line-button" disabled={busy || (downloaded && !file)} onClick={()=>void processCopy()}>
        {busy ? 'Working…' : downloaded ? 'Verify backup' : 'Download encrypted backup'}
      </button>
    </>}
    {downloaded && <button type="button" className="line-button" disabled={busy} onClick={reset}>Start over</button>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
