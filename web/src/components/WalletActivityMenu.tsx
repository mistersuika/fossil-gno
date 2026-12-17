'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { WalletState } from '@/lib/wallet';
import { useWallet } from '@/contexts/WalletContext';
import { usePersonalActivity } from '@/contexts/PersonalActivityContext';
import { useProtocol } from '@/contexts/ProtocolContext';
import { WalletIdentityField } from './WalletIdentityField';

export function WalletActivityMenu({ wallet }: { wallet: WalletState }) {
  const { disconnect } = useWallet();
  const { demo } = useProtocol();
  const { reveals, rewards, scanned, total, complete, loading, error, refresh } = usePersonalActivity();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const count = reveals.length + rewards.length;
  const scope = complete ? 'All claims checked' : `Latest ${scanned} of ${total} claims checked`;

  useEffect(() => { setOpen(false); }, [pathname, wallet.address]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!container.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);

  async function copyAddress() {
    try { await navigator.clipboard.writeText(wallet.address); setCopied(true); window.setTimeout(() => setCopied(false), 1500); }
    catch { setCopied(false); }
  }

  return <div className="wallet-activity-control" ref={container}>
    <button ref={button} type="button" className="site-account-button" onClick={() => setOpen((value) => !value)} aria-label={count ? `Account menu, ${count} ${demo ? 'fictional' : error ? 'last known' : complete ? 'on-chain' : 'recent'} actions` : 'Account menu'} aria-expanded={open} aria-controls="wallet-activity-menu">
      <WalletIdentityField address={wallet.address} chainId={wallet.chainId} size={32} />
      <span>{wallet.address.slice(0, 6)}…{wallet.address.slice(-4)}</span>
      {count > 0 && <span className="wallet-action-indicator" aria-hidden="true" />}
    </button>
    {open && <section id="wallet-activity-menu" className="site-account-menu" aria-label="Personal activity">
      <div className="wallet-menu-identity"><strong>{demo ? 'Demo wallet' : 'Your wallet'}</strong></div>
      <div className="wallet-menu-address-line"><button type="button" className="wallet-copy-address" aria-label="Copy wallet address" title="Copy address" onClick={() => void copyAddress()}>{wallet.address.slice(0, 10)}…{wallet.address.slice(-8)}</button><span role="status" aria-live="polite">{copied ? 'Copied' : ''}</span></div>
      <div className="wallet-menu-section">
        <div className="wallet-menu-section-head"><span>Actions</span><button type="button" onClick={() => void refresh()} disabled={loading}>Refresh</button></div>
        {loading && scanned === 0 && <p className="wallet-menu-state">Checking recent claims…</p>}
        {error && <p className="wallet-menu-state" role="alert">Activity could not be refreshed. {error}</p>}
        {!loading && !error && count === 0 && <p className="wallet-menu-state">{complete ? 'No pending actions.' : `No recent actions.`}</p>}
        {count > 0 && <>
          {reveals.length > 0 && <Link href="/profile#pending-reveals" onClick={() => setOpen(false)} className="wallet-menu-action"><span>Reveal required <strong>{reveals.length}</strong></span></Link>}
          {rewards.length > 0 && <Link href="/profile#pending-rewards" onClick={() => setOpen(false)} className="wallet-menu-action"><span>Claim rewards <strong>{rewards.length}</strong></span></Link>}
        </>}
        <p className="wallet-menu-scope">{error ? 'Last available snapshot' : scope}{!complete && ' · Older actions may exist.'}</p>
      </div>
      <nav className="wallet-menu-links" aria-label="Personal navigation">
        <Link href="/profile" onClick={() => setOpen(false)}>Stratum</Link>
        <Link href="/submit" onClick={() => setOpen(false)}>Submit</Link>
      </nav>
      <button type="button" className="wallet-menu-disconnect" onClick={() => { setOpen(false); disconnect(); }}>Disconnect</button>
    </section>}
  </div>;
}
