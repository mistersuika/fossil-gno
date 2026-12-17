'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Claim } from '@/lib/rpc';
import { searchSuggestions } from '@/lib/searchSuggestions';
import { archivedRecords } from '@/lib/editorialFeatures';
import { useWallet } from '@/contexts/WalletContext';
import { useProtocol } from '@/contexts/ProtocolContext';

const SCAN_LIMIT = 50;

export function LandingSearch() {
  const router = useRouter();
  const { node, nodeError, wallet } = useWallet();
  const { adapter } = useProtocol();
  const [query, setQuery] = useState('');
  const [records, setRecords] = useState<Claim[]>([]);
  const [loadedCount, setLoadedCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const eligible = query.trim().length >= 2;
  const suggestions = useMemo(() => searchSuggestions(wallet ? records : archivedRecords(records), query), [records, query, wallet]);

  useEffect(() => {
    if (!eligible || !node || loadedCount === node.count) return;
    if (node.count === 0) { setRecords([]); setLoadedCount(0); setError(false); return; }
    let current = true;
    setLoading(true);
    setError(false);
    const limit = Math.min(node.count, SCAN_LIMIT);
    void adapter.list(node.count - limit, limit)
      .then((result) => { if (current) { setRecords(result); setLoadedCount(node.count); } })
      .catch(() => { if (current) { setRecords([]); setLoadedCount(node.count); setError(true); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [eligible, node?.count, loadedCount, adapter]);

  function submit() {
    setOpen(false);
    router.push(query.trim() ? `/archive?q=${encodeURIComponent(query)}` : '/archive');
  }

  return <form className="editorial-proposal-search" role="search" onSubmit={(event) => { event.preventDefault(); submit(); }} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <div className="editorial-proposal-search-field"><input id="editorial-search" type="search" role="combobox" aria-label="Search the collective record" aria-autocomplete="list" aria-expanded={open && eligible} aria-controls="editorial-search-suggestions" aria-activedescendant={open && highlighted >= 0 ? `editorial-suggestion-${highlighted}` : undefined} autoComplete="off" maxLength={200} value={query} onFocus={() => setOpen(true)} onChange={(event) => { setQuery(event.target.value); setHighlighted(-1); setOpen(true); }} onKeyDown={(event) => {
      if (event.key === 'Escape') { setOpen(false); setHighlighted(-1); event.preventDefault(); }
      if (event.key === 'ArrowDown' && suggestions.length) { event.preventDefault(); setOpen(true); setHighlighted((index) => (index + 1) % suggestions.length); }
      if (event.key === 'ArrowUp' && suggestions.length) { event.preventDefault(); setOpen(true); setHighlighted((index) => index < 0 ? suggestions.length - 1 : (index + suggestions.length - 1) % suggestions.length); }
      if (event.key === 'Enter' && open && highlighted >= 0 && suggestions[highlighted]) { event.preventDefault(); setOpen(false); router.push(`/event/${suggestions[highlighted].id}`); }
    }} placeholder="Search anything..." /><button type="submit">SEARCH</button></div>
    {open && eligible && <div id="editorial-search-suggestions" className="editorial-suggestions" role="listbox" aria-label="Matching records">
      {loading || !node && !nodeError ? <p role="status">Loading recent records…</p>
        : nodeError || error ? <p role="status">Suggestions are unavailable. Press Enter to search the archive.</p>
          : suggestions.length === 0 ? <p role="status">{node?.count ? `No matches in the latest ${Math.min(node.count, SCAN_LIMIT)} records. Press Enter to search the archive.` : 'The archive has no records yet.'}</p>
            : <>{suggestions.map((claim, index) => <button id={`editorial-suggestion-${index}`} role="option" aria-selected={highlighted === index} type="button" key={claim.id} onMouseEnter={() => setHighlighted(index)} onClick={() => { setOpen(false); router.push(`/event/${claim.id}`); }}><span>#{claim.id}</span><strong>{claim.title}</strong><small>{claim.category}</small></button>)}<p className="editorial-suggestions-scope">Latest {Math.min(node?.count || 0, SCAN_LIMIT)} records only · Enter searches the archive</p></>}
    </div>}
  </form>;
}
