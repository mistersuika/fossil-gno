'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Claim } from '@/lib/rpc';
import { CATEGORIES, type Category } from '@/lib/types';
import { useWallet } from '@/contexts/WalletContext';
import { useProtocol } from '@/contexts/ProtocolContext';
import { SiteHeader } from './SiteHeader';
import { Footer } from './Footer';
import { formatDate } from '@/lib/amount';
import { archiveCsv } from '@/lib/archiveCsv';

type Mode = 'active' | 'reveal' | 'archive';
type Indexed = { claim: Claim; phase: string };
type Outcome = 'all' | 'TRUE' | 'FALSE' | 'TIE' | 'CANCELLED';
const COPY = {
  active: { eyebrow: 'Participation', title: 'Active claims', empty: 'No claims are currently open for participation.' },
  reveal: { eyebrow: 'Disclosure', title: 'Reveal', empty: 'No claims are currently in the reveal phase.' },
  archive: { eyebrow: 'Collective record', title: 'Archive', empty: 'No claims have been archived yet.' },
} as const;
const BATCH = 20;
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : String(cause);

export function RecordIndexPage({ mode }: { mode: Mode }) {
  const { node, nodeError, refreshNode } = useWallet();
  const { adapter: protocol, demo, revision } = useProtocol();
  const [rows, setRows] = useState<Indexed[]>([]);
  const [scanned, setScanned] = useState(0);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | 'All'>('All');
  const [outcome, setOutcome] = useState<Outcome>('all');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const copy = COPY[mode];

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const categoryParam = params.get('category');
    if (categoryParam && CATEGORIES.includes(categoryParam as Category)) setCategory(categoryParam as Category);
    setQuery(params.get('q') || '');
  }, [mode]);

  const scan = useCallback(async (reset = false) => {
    const countNow = node?.count ?? 0;
    const examined = reset ? 0 : scanned;
    if (examined >= countNow) { setTotal(countNow); return; }
    setBusy(true); setError('');
    try {
      const limit = Math.min(BATCH, countNow - examined);
      const after = countNow - examined - limit;
      const claims = (await protocol.list(after, limit)).reverse();
      const phases = await Promise.all(claims.map((claim) => protocol.phase(claim.id)));
      const batch = claims.map((claim, index) => ({ claim, phase: phases[index] }));
      setRows((existing) => reset ? batch : [...existing, ...batch]);
      setScanned(examined + claims.length); setTotal(countNow);
    } catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  }, [node?.count, scanned, protocol]);
  useEffect(() => { setRows([]); setScanned(0); setTotal(0); if (node?.count) void scan(true); }, [mode, node?.count]);
  useEffect(() => {
    if (rows.length === 0) return;
    let active = true;
    void Promise.all(rows.map(async ({ claim }) => ({ claim, phase: await protocol.phase(claim.id) })))
      .then((updated) => { if (active) setRows(updated); })
      .catch((cause) => { if (active) setError(errorText(cause)); });
    return () => { active = false; };
  }, [node?.height, revision, protocol]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const selected = rows.filter(({ claim, phase: current }) => {
      if (mode === 'active' && current !== 'COMMIT') return false;
      if (mode === 'reveal' && current !== 'REVEAL') return false;
      if (mode === 'archive' && claim.status !== 'RESOLVED') return false;
      if (outcome !== 'all' && mode === 'archive' && claim.result !== outcome) return false;
      if (category !== 'All' && claim.category !== category) return false;
      return !needle || [String(claim.id), claim.title, claim.description, claim.category, claim.proposer].some((value) => value.toLowerCase().includes(needle));
    });
    return [...selected].sort((a, b) => sort === 'newest' ? b.claim.createdAt - a.claim.createdAt : a.claim.createdAt - b.claim.createdAt);
  }, [rows, mode, category, outcome, query, sort]);

  function exportCsv() {
    const csv = archiveCsv(filtered.map(({ claim }) => claim));
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'fossil-archive-scanned.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return <div className="min-h-screen bg-[var(--background)] flex flex-col fossil-document" data-record-mode={mode}><SiteHeader />
    <main className="flex-1 min-h-[calc(100vh-58px)] w-full max-w-5xl mx-auto px-6 lg:px-8 fossil-document-main">
      <section className="pt-10 md:pt-14 pb-10 border-b border-[var(--border)] fossil-page-hero">
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--subtle)]">{copy.eyebrow}</span>
        <h1 className="mt-4 text-[44px] md:text-[68px] leading-none font-medium tracking-[-0.07em] text-[var(--foreground)]">{copy.title}</h1>
      </section>
      <section className="py-8 fossil-index-controls">
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={mode === 'archive' ? 'Search the collective record...' : 'Search claims...'} aria-label={mode === 'archive' ? 'Search the archive' : 'Search claims'} className="w-full h-11 px-4 bg-transparent border border-[var(--border)] rounded-[var(--radius-sm)] text-[13px] text-[var(--foreground)] placeholder:text-[var(--subtle)] outline-none focus:border-[var(--border-strong)]" />
        <nav className="mt-6 flex flex-wrap gap-x-7 gap-y-3" aria-label="Categories">{(['All', ...CATEGORIES] as (Category | 'All')[]).map((cat) => <button type="button" key={cat} aria-pressed={category === cat} onClick={() => setCategory(cat)} className={`text-[11px] uppercase tracking-[0.08em] transition-colors ${category === cat ? 'text-[var(--foreground)] underline underline-offset-4' : 'text-[var(--subtle)] hover:text-[var(--foreground)]'}`}>{cat}</button>)}</nav>
        {mode === 'archive' && <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-x-5 gap-y-2">{([['all','All outcomes'],['TRUE','True'],['FALSE','False'],['TIE','Tied'],['CANCELLED','Cancelled']] as const).map(([value,label]) => <button type="button" key={value} aria-pressed={outcome === value} onClick={() => setOutcome(value)} className={`text-[11px] uppercase tracking-[0.08em] ${outcome === value ? 'text-[var(--foreground)] underline underline-offset-4' : 'text-[var(--subtle)] hover:text-[var(--foreground)]'}`}>{label}</button>)}</div>
          <div className="flex items-center gap-4">{(['newest','oldest'] as const).map((value) => <button type="button" key={value} aria-pressed={sort === value} onClick={() => setSort(value)} className={`text-[11px] uppercase tracking-[0.08em] ${sort === value ? 'text-[var(--foreground)] underline underline-offset-4' : 'text-[var(--subtle)] hover:text-[var(--foreground)]'}`}>{value}</button>)}</div>
        </div>}
      </section>
      <div className="fossil-index-summary py-5"><span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--subtle)]">{filtered.length} {filtered.length === 1 ? 'claim' : 'claims'} · {scanned} scanned / {total || node?.count || 0} {demo ? 'fictional records' : 'on chain'}</span>{mode === 'archive' && <button type="button" onClick={exportCsv} disabled={filtered.length === 0} title="Exports the currently scanned and filtered entries only">Export CSV ↓</button>}</div>
      {(nodeError || error) && <div className="py-6 text-sm text-[var(--no-light)]" role="alert"><p>{demo ? 'The simulated archive is unavailable in this scenario.' : 'The Gno archive is unavailable. Search results could not be loaded.'}</p><button type="button" onClick={() => { if (nodeError) void refreshNode(); else void scan(true); }} className="mt-3 underline underline-offset-4">Retry</button></div>}
      {busy && rows.length === 0 && <p className="py-24 text-center font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--subtle)]">Loading</p>}
      {!busy && filtered.length === 0 && !error && !nodeError && <div className="py-14 md:py-16 border-t border-[var(--border)] text-center"><p className="text-[15px] font-medium text-[var(--foreground)]">{query.trim() || category !== 'All' || (mode === 'archive' && outcome !== 'all') ? 'No matches in scanned records' : copy.empty}</p><p className="mt-2 text-[13px] text-[var(--subtle)]">{query.trim() || category !== 'All' || (mode === 'archive' && outcome !== 'all') ? scanned < total ? `Searched ${scanned} of ${total} records. Scan older claims below or try another query.` : 'All available records were searched. Try another query or filter.' : null}</p></div>}
      {filtered.length > 0 && <div className="border-t border-[var(--border)] mb-20 fossil-record-list">{filtered.map(({ claim }) => <Link key={claim.id} href={`/event/${claim.id}`} className="group block border-b border-[var(--border)] hover:bg-[var(--surface-raised)]/35 transition-colors fossil-record-row">
        {mode === 'archive' ? <div className="grid grid-cols-[70px_minmax(0,1fr)_auto] md:grid-cols-[110px_minmax(0,1fr)_140px] items-center gap-3 md:gap-5 py-5 md:py-6 fossil-record-grid"><span className="font-mono text-[11px] tracking-[0.04em] text-[var(--subtle)]"><strong className="fossil-record-id">#{claim.id}</strong>{formatDate(claim.createdAt)}</span><div className="min-w-0"><p className="fossil-claim-preview break-words text-[14px] md:text-[15px] font-medium tracking-[-0.01em] text-[var(--foreground)]">{claim.title}</p><p className="mt-1 font-mono text-[11px] uppercase tracking-[0.05em] text-[var(--subtle)]">{claim.category}</p></div><span className="text-right font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--subtle)]">{claim.result}</span></div>
        : <div className="py-6 md:py-7 fossil-record-grid"><span className="fossil-record-id">#{claim.id}</span><p className="fossil-claim-preview max-w-3xl text-[16px] md:text-[17px] leading-[1.5] font-medium tracking-[-0.01em] text-[var(--foreground)]">{claim.title}</p><div className="mt-3 font-mono text-[11px] uppercase tracking-[0.05em] text-[var(--subtle)]">{claim.category} · {mode === 'active' ? `${claim.commits} commits · closes ${formatDate(claim.commitEnd)}` : `${claim.votesTrue + claim.votesFalse} / ${claim.commits} revealed · closes ${formatDate(claim.revealEnd)}`}</div></div>}
      </Link>)}</div>}
      {scanned < total && <button type="button" disabled={busy} onClick={() => void scan()} className="mb-20 text-[12px] uppercase tracking-[0.08em] text-[var(--foreground)] underline underline-offset-4 disabled:opacity-40">{busy ? 'Loading…' : 'Scan older claims'}</button>}
      {scanned < total && <p className="mb-5 font-mono text-[11px] text-[var(--subtle)]">Search and filters apply only to scanned claims.</p>}
    </main><Footer /></div>;
}
