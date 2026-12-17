'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Claim } from '@/lib/rpc';
import { useProtocol } from '@/contexts/ProtocolContext';
import { useWallet } from '@/contexts/WalletContext';
import { formatDate } from '@/lib/amount';

const RECENT_SCAN = 20;

export function ArchiveDiscovery() {
  const { adapter, demo, revision } = useProtocol();
  const { node, nodeError } = useWallet();
  const [claims, setClaims] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const count = node?.count ?? 0;
    if (!node || count === 0) { setClaims([]); setLoading(!node && !nodeError); return; }
    setLoading(true);
    setError('');
    void adapter.list(Math.max(0, count - RECENT_SCAN), Math.min(count, RECENT_SCAN))
      .then((recent) => {
        if (active) setClaims(recent.filter((claim) => claim.status === 'RESOLVED').sort((a, b) => b.id - a.id).slice(0, 3));
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : String(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [adapter, node?.count, nodeError, revision]);

  return <section className="home-discovery" aria-labelledby="home-discovery-title">
    <div className="home-discovery-intro">
      <span className="editorial-index">01 / PUBLIC RECORD</span>
      <div>
        <h2 id="home-discovery-title">Inside the archive</h2>
        <p>Each entry keeps a community&apos;s revealed result in its historical context. Browse the record without a wallet.</p>
      </div>
      <Link href="/archive" className="editorial-text-link">Explore the archive <span aria-hidden="true">↗</span></Link>
    </div>
    <div className="home-discovery-list" aria-live="polite">
      {loading && <p className="home-discovery-empty">Loading recent records…</p>}
      {!loading && (error || nodeError) && <p className="home-discovery-empty">The archive is unavailable right now. <Link href="/archive">Open the archive ↗</Link></p>}
      {!loading && !error && !nodeError && claims.length === 0 && <p className="home-discovery-empty">{node?.count ? `No resolved entries were found in the latest ${Math.min(node.count, RECENT_SCAN)} records.` : 'The archive has no entries yet.'} <Link href="/archive">Browse the full archive ↗</Link></p>}
      {!loading && !error && !nodeError && claims.map((claim) => <Link className="home-discovery-row" href={`/event/${claim.id}`} key={claim.id}>
        <span className="home-discovery-id">#{claim.id.toString().padStart(4, '0')}</span>
        <span className="home-discovery-title">{claim.title}</span>
        <span className="home-discovery-meta">{claim.category}<br />{formatDate(claim.createdAt)}</span>
        <span className="home-discovery-result">{claim.result}</span>
      </Link>)}
    </div>
    {demo && <p className="home-discovery-note">Fictional records for the local Design Lab.</p>}
  </section>;
}
