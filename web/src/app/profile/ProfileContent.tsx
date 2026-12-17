'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { SiteHeader } from '@/components/SiteHeader';
import { Footer } from '@/components/Footer';
import { useWallet } from '@/contexts/WalletContext';
import { useProtocol } from '@/contexts/ProtocolContext';
import { withdrawBatch } from '@/lib/rewardBatch';
import { formatGnot } from '@/lib/amount';
import { usePersonalActivity } from '@/contexts/PersonalActivityContext';
import { consensusAlignment, individualPayout, personalActions, personalStake, type PersonalEntry } from '@/lib/personalActivity';
import { StratumExplorer } from '@/components/StratumExplorer';
import { publicPosition } from '@/lib/stratum';
import { config, isLocalConfiguration } from '@/lib/config';
import { pageRange } from '@/lib/pagination';

const ProfileStudy = process.env.NODE_ENV === 'development' && config.profile === 'preview'
  ? (require('./ProfileStudy') as typeof import('./ProfileStudy')).ProfileStudy : null;

type Entry = PersonalEntry;
type Panel = 'record' | 'claims' | 'pending' | 'alignment' | 'stake';
export default function ProfileContent({ profileAddress }: { profileAddress?: string }) {
  const router = useRouter();
  const { wallet } = useWallet();
  const address = profileAddress || wallet?.address || '';
  const owner = !!wallet && wallet.address === address;
  const { adapter: protocol, demo } = useProtocol();
  const recent = usePersonalActivity();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [cursor, setCursor] = useState(0);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [recordQuery, setRecordQuery] = useState('');
  const [knownId, setKnownId] = useState('');
  const [copied, setCopied] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimProgress, setClaimProgress] = useState('');
  const [claimError, setClaimError] = useState('');
  const [claimedIds, setClaimedIds] = useState<number[]>([]);
  const [scanAttempted, setScanAttempted] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const scanning = useRef(false);
  const scanGeneration = useRef(0);
  const canWithdraw = owner && (!!demo || isLocalConfiguration());
  useEffect(() => { scanGeneration.current++; scanning.current = false; setEntries([]); setCursor(0); setTotal(0); setScanAttempted(false); setSelectedId(null); setError(''); setClaimedIds([]); setClaimError(''); setClaimProgress(''); }, [address]);
  async function scan() {
    if (!address || scanning.current) return;
    const generation = scanGeneration.current;
    scanning.current = true;
    setBusy(true); setError('');
    try {
      const snapshotTotal = cursor === 0 ? await protocol.count() : total;
      if (generation !== scanGeneration.current) return;
      setTotal(snapshotTotal);
      if (cursor >= snapshotTotal) { setTotal(snapshotTotal); return; }
      const { after, limit } = pageRange(snapshotTotal, Math.floor(cursor / 50), 50);
      const batch = (await protocol.list(after, limit)).reverse();
      for (let offset = 0; offset < batch.length; offset += 4) {
        const found: Entry[] = await Promise.all(batch.slice(offset, offset + 4).map(async (claim) => ({ claim, vote: await protocol.getVote(claim.id, address, claim) })));
        if (generation !== scanGeneration.current) return;
        setEntries((existing) => [...existing, ...found.filter(({ claim, vote }) => claim.proposer === address || vote)]);
      }
      if (generation !== scanGeneration.current) return;
      setCursor(cursor + batch.length); setTotal(snapshotTotal);
    } catch (cause) { if (generation === scanGeneration.current) setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { if (generation === scanGeneration.current) { scanning.current = false; setBusy(false); setScanAttempted(true); } }
  }
  useEffect(() => { if (profileAddress && address || demo && owner) void scan(); }, [profileAddress, address, demo, owner]);
  const available = useMemo(() => {
    if (!owner) return entries.filter(({ claim }) => claim.status === 'RESOLVED');
    if (cursor === 0 && entries.length === 0) return recent.entries;
    const newest = new Map(entries.map((entry) => [entry.claim.id, entry]));
    for (const entry of recent.entries) newest.set(entry.claim.id, entry);
    return [...newest.values()].sort((a, b) => b.claim.id - a.claim.id);
  }, [owner, cursor, entries, recent.entries]);
  const shown = useMemo(() => available.filter(({ claim }) => !query.trim() || [claim.title, claim.description, claim.category, String(claim.id)].some((value) => value.toLowerCase().includes(query.trim().toLowerCase()))), [available, query]);
  const proposed = available.filter(({ claim }) => claim.proposer === address).length;
  const participated = available.filter(({ vote }) => !!vote).length;
  const archived = useMemo(() => available.filter(({ claim }) => claim.status === 'RESOLVED'), [available]);
  const completed = archived.length;
  const alignment = consensusAlignment(available);
  const stakeSummary = personalStake(available, address);
  const scoredVotes = alignment.aligned + alignment.opposed;
  const scanScope = !owner || cursor > 0 ? `${cursor} / ${total} claims checked` : `${recent.scanned} / ${recent.total} latest claims checked`;
  const actions = personalActions(available, protocol.now());
  const reveals = actions.reveals;
  const rewards = actions.rewards.filter(({ claim }) => !claimedIds.includes(claim.id));
  const fullyScanned = !owner ? scanAttempted && cursor >= total : cursor > 0 ? cursor >= total : recent.complete;
  const selected = available.find(({ claim }) => claim.id === selectedId) || null;
  const archiveMatches = recordQuery.trim() ? archived.filter(({ claim }) => [claim.title, claim.description, claim.category, String(claim.id)].some((value) => value.toLowerCase().includes(recordQuery.trim().toLowerCase()))).slice(0, 5) : [];
  useEffect(() => {
    if (!owner) return;
    function openActions() {
      if (['#pending-reveals', '#pending-rewards'].includes(window.location.hash)) setPanel('pending');
    }
    openActions();
    window.addEventListener('hashchange', openActions);
    return () => window.removeEventListener('hashchange', openActions);
  }, [owner]);
  useEffect(() => {
    if (panel && !dialog.current?.open) dialog.current?.showModal();
    if (!panel && dialog.current?.open) dialog.current.close();
  }, [panel]);
  async function copyAddress() { if (!address) return; try { await navigator.clipboard.writeText(address); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { setCopied(false); } }
  const batch = useRef<AbortController | null>(null);
  useEffect(() => () => { batch.current?.abort(); }, [panel, wallet, address]);
  async function claimAll() {
    if (!canWithdraw || !wallet || batch.current || claiming || rewards.length === 0) return;
    setClaiming(true); setClaimError('');
    const controller = new AbortController();
    batch.current = controller;
    try {
      await withdrawBatch(protocol, wallet, rewards, controller.signal,
        (index,total) => setClaimProgress(`${index} / ${total} · ${demo ? 'simulated claim' : 'confirm in Adena'}`),
        id => setClaimedIds(ids => [...ids,id]));
      setClaimProgress(demo ? 'Simulated rewards claimed.' : 'Claims confirmed on-chain.');
      await recent.refresh();
    } catch (cause) {
      if (controller.signal.aborted) { setClaimProgress('Stopped. Check pending transactions.'); return; }
      setClaimError(cause instanceof Error ? cause.message : String(cause));
      setClaimProgress('Stopped. Any confirmed claims remain claimed; check pending transactions before continuing.');
      await recent.refresh();
    } finally { batch.current = null; setClaiming(false); }
  }

  function openRecord(id: number | null) { setSelectedId(id); setPanel('record'); }
  return <div className="min-h-screen bg-[var(--background)] flex flex-col fossil-document fossil-profile"><SiteHeader />
    <main className="flex-1 w-full max-w-5xl mx-auto px-6 lg:px-8 fossil-document-main">
      {address && demo && ProfileStudy ? <ProfileStudy key={address}
        address={address} entries={archived} owner={owner} copied={copied} copy={copyAddress}
        onOpen={openRecord} panel={setPanel} reveals={reveals.length}
        payouts={rewards.reduce((sum, item) => sum + individualPayout(item.claim, item.vote, address), 0n)}
        stake={stakeSummary.staked} loading={busy || (owner && recent.loading)}
        error={error || (owner ? recent.error : '')} more={!fullyScanned} scan={scan}
      /> : address && <section className="trace">
        <header className="trace-heading">
          <h1>STRATUM</h1>
          <button type="button" className="wallet-copy-address" title={address} aria-label="Copy wallet address" onClick={() => void copyAddress()}>{address}</button>
          <span role="status">{copied ? 'Copied' : ''}</span>
        </header>
        <div className="trace-art">
          <StratumExplorer key={address} address={address} chainId={config.chainId} entries={archived} onOpen={openRecord} />
          {!completed && <p className="stratum-profile-status" role="status">{busy || (owner && recent.loading) ? 'Reading records…' : error || (owner && recent.error) ? 'Archive unavailable.' : 'No archived participation found.'}</p>}
        </div>
        <div className="trace-index">
          {owner ? <>
            <nav aria-label="Personal activity" className="trace-links">
              <button type="button" onClick={() => setPanel('claims')}>History <span>{available.length}</span></button>
              <button type="button" onClick={() => setPanel('pending')}>Reveals <span>{reveals.length}</span> · Payouts <span>{rewards.length}</span></button>
            </nav>
            <div className="trace-secondary">
              <button type="button" onClick={() => setPanel('alignment')}>Alignment {scoredVotes ? Math.round(alignment.aligned / scoredVotes * 100)+'%' : '—'}</button>
              <button type="button" onClick={() => setPanel('stake')}>Stake {formatGnot(stakeSummary.staked)} GNOT</button>
              <Link href="/submit">Propose ↗</Link>
            </div>
            {recent.error && <p role="alert">Recent activity unavailable: {recent.error}</p>}
          </> : <p className="trace-secondary">{completed} archived · {proposed} proposed · Alignment {scoredVotes ? Math.round(alignment.aligned / scoredVotes * 100)+'%' : '—'}</p>}
          {completed > 0 && <>
            <label htmlFor="stratum-archive-search" className="sr-only">Search this wallet’s archived records</label>
            <input id="stratum-archive-search" type="search" placeholder="Search this wallet’s archive…" value={recordQuery} onChange={(event) => setRecordQuery(event.target.value)} className="stratum-archive-search" />
            {recordQuery.trim() && <div className="stratum-archive-results" role="status">{archiveMatches.length ? archiveMatches.map(({ claim, vote }) => <button key={claim.id} type="button" className="stratum-record-row" onClick={() => openRecord(claim.id)}><span>#{String(claim.id).padStart(4, '0')}</span><strong>{claim.title}</strong><small>{claim.result} · {publicPosition({ claim, vote })}</small></button>) : <p>No matching archived record in inspected claims.</p>}</div>}
          </>}
          <div className="trace-scope">
            <span>{demo ? 'Demo · ' : ''}{scanScope}</span>
            {(!fullyScanned || error) && <button type="button" disabled={busy} onClick={() => void scan()}>{busy ? 'Reading…' : error ? 'Retry' : cursor ? 'Read older claims' : 'Read latest 50'}</button>}
          </div>
          {error && <p role="alert">Records unavailable: {error}</p>}
        </div>
      </section>}
      {address && <dialog ref={dialog} aria-labelledby="profile-panel-title" className="fossil-profile-dialog" onClose={() => { batch.current?.abort(); setPanel(null);
          if (['#pending-reveals', '#pending-rewards'].includes(window.location.hash)) {
            window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
          }
        }} onClick={(event) => { if (event.target === event.currentTarget) setPanel(null); }}>
        <div className="fossil-profile-dialog-content">
          <header><div><span className="editorial-index">{panel === 'record' ? 'PUBLIC TRACE' : 'PERSONAL RECORD'}</span><h2 id="profile-panel-title">{panel === 'record' ? 'Record' : panel === 'claims' ? 'History' : panel === 'pending' ? 'Pending' : panel === 'alignment' ? 'Consensus alignment' : 'Stake'}</h2></div><button type="button" aria-label="Close details" onClick={() => setPanel(null)}>Close ×</button></header>
          <p className="fossil-profile-dialog-scope">{demo ? 'Fictional local records' : scanScope}. {fullyScanned ? 'All claims checked.' : 'Older activity may exist.'}</p>
          {panel === 'record' && <div className="fossil-profile-dialog-body">
            {selected && <div className="stratum-record-feature"><span className="editorial-index">RECORD #{String(selected.claim.id).padStart(4, '0')} · {selected.claim.result || selected.claim.status}</span><h3>{selected.claim.title}</h3><p>{selected.claim.proposer === address ? 'Proposed' : 'Participated'} · Wallet position: {publicPosition(selected)}</p>{wallet || selected.claim.status === 'RESOLVED' ? <Link href={`/event/${selected.claim.id}`} className="fossil-profile-text-button">Open record{!demo && ' ↗'}</Link> : <p>Active record details require a connected wallet.</p>}</div>}
            {!selected && <p>No participation found in inspected records.</p>}
            <div className="stratum-record-tools">{completed > 1 && <button type="button" onClick={() => { setSelectedId(archived[(archived.findIndex(({claim}) => claim.id === selectedId) + 1) % completed].claim.id); }}>Next record{!demo && ' →'}</button>}</div>

          </div>}
          {panel === 'pending' && <div className="fossil-profile-dialog-body">
            {recent.loading && recent.scanned === 0 && <p>Checking recent claims…</p>}
            {reveals.length + rewards.length === 0 && <p>No pending actions found in inspected claims.</p>}
            {reveals.length > 0 && <div id="pending-reveals" className="fossil-profile-action-group"><h3>Reveal required <span>{reveals.length}</span></h3>{reveals.map(({ claim }) => <Link key={claim.id} href={`/event/${claim.id}`} className="fossil-profile-action-row"><span>REVEAL</span><strong>#{claim.id} · {claim.title}</strong><small>Before {new Date(claim.revealEnd * 1000).toLocaleString('en-GB')}</small></Link>)}</div>}
            {rewards.length > 0 && <div id="pending-rewards" className="fossil-profile-action-group"><div className="fossil-profile-rewards-head"><div><h3>Payouts <span>{rewards.length}</span></h3><p>{demo ? 'Fictional payouts only.' : !canWithdraw ? 'Read only · withdrawals disabled.' : 'Approve each payout in Adena. Closing stops subsequent requests.'}</p></div><button type="button" disabled={!canWithdraw || claiming} onClick={() => void claimAll()} className="primary-action">{claiming ? `Claiming ${claimProgress}` : `Claim all ${rewards.length} available payouts`}</button></div>{rewards.map(({ claim, vote }) => <div key={claim.id} className="fossil-profile-action-row"><span>{claim.result === 'CANCELLED' ? 'REFUND' : 'AVAILABLE'}</span><strong>#{claim.id} · {claim.title}</strong><small>{formatGnot(individualPayout(claim, vote, address))} GNOT</small></div>)}{claimProgress && !claiming && <p role="status">{claimProgress}</p>}{claimError && <p role="alert">{claimError}</p>}</div>}
            {!fullyScanned && <button type="button" onClick={() => setPanel('claims')} className="fossil-profile-text-button">Scan older claims in history</button>}
          </div>}
          {panel === 'alignment' && <div className="fossil-profile-dialog-body"><div className="fossil-profile-totals"><div><span>Aligned</span><strong>{alignment.aligned}</strong></div><div><span>Opposed</span><strong>{alignment.opposed}</strong></div><div><span>In score</span><strong>{scoredVotes}</strong></div></div><p>Agreement with the recorded majority, not factual accuracy. Only revealed votes on resolved TRUE or FALSE claims count.</p>
            {available.filter(({ claim, vote }) => vote?.revealed && claim.status === 'RESOLVED' && (claim.result === 'TRUE' || claim.result === 'FALSE')).map(({ claim, vote }) => <div key={claim.id} className="fossil-profile-detail-row"><span>#{claim.id} · {claim.title}</span><small>Voted {vote?.vote ? 'TRUE' : 'FALSE'} · Result {claim.result} · {vote?.vote === (claim.result === 'TRUE') ? 'Aligned' : 'Opposed'}</small></div>)}
            {scoredVotes === 0 && <p>No eligible revealed votes in inspected claims.</p>}
          </div>}
          {panel === 'stake' && <div className="fossil-profile-dialog-body"><div className="fossil-profile-totals"><div><span>Committed</span><strong>{formatGnot(stakeSummary.staked)} GNOT</strong></div><div><span>Open commitments</span><strong>{formatGnot(stakeSummary.openCommitments)} GNOT</strong></div><div><span>Claimed rewards</span><strong>{formatGnot(stakeSummary.claimedRewards)} GNOT</strong></div><div><span>Proposer payouts</span><strong>{formatGnot(stakeSummary.proposerPayouts)} GNOT</strong></div><div><span>Available rewards</span><strong>{formatGnot(stakeSummary.available)} GNOT</strong></div></div><p>{stakeSummary.commitments} wallet commitments in inspected claims. Claimed rewards include returned principal; they are not net profit. Proposer payouts occur at resolution. Available rewards have not been claimed.</p>
            {available.filter(({ claim, vote }) => vote || claim.proposer === address && claim.proposerPayout > 0n).map(({ claim, vote }) => <div key={claim.id} className="fossil-profile-detail-row"><span>#{claim.id} · {claim.title}</span><small>{vote ? `${formatGnot(claim.stake)} GNOT staked` : 'No wallet vote found'}{individualPayout(claim, vote, address) > 0n ? ` · ${formatGnot(individualPayout(claim, vote, address))} GNOT ${vote?.claimed ? 'paid out' : 'available'}` : ''}{claim.status === 'RESOLVED' && claim.proposer === address && claim.proposerPayout > 0n ? ` · ${formatGnot(claim.proposerPayout)} GNOT proposer payout` : ''}</small></div>)}
          </div>}
          {panel === 'claims' && <div className="fossil-profile-dialog-body"><div className="fossil-profile-totals"><div><span>Proposed</span><strong>{proposed}</strong></div><div><span>Participated</span><strong>{participated}</strong></div><div><span>Final results</span><strong>{completed}</strong></div></div>
            <form className="fossil-profile-known-id" onSubmit={(event) => { event.preventDefault(); if (/^[1-9]\d*$/.test(knownId) && Number.isSafeInteger(Number(knownId))) router.push(`/event/${knownId}`); }}><label>Known claim ID<input type="text" inputMode="numeric" value={knownId} onChange={(event) => setKnownId(event.target.value)} placeholder="ID from your secret file" /></label><button type="submit" disabled={!/^[1-9]\d*$/.test(knownId) || !Number.isSafeInteger(Number(knownId))}>Open claim</button></form>
            <input type="search" aria-label="Search history" placeholder="Search history..." value={query} onChange={(event) => setQuery(event.target.value)} className="fossil-profile-search" />
            {shown.length === 0 && <p>No activity found in inspected claims.</p>}
            {shown.map(({ claim, vote }) => <div key={claim.id} className="fossil-profile-detail-row"><Link href={`/event/${claim.id}`}>#{claim.id} · {claim.title} ↗</Link><small>{claim.proposer === address ? 'Proposed' : 'Participated'} · {claim.result || 'In progress'}{vote?.revealed ? ` · Voted ${vote.vote ? 'TRUE' : 'FALSE'}` : vote ? ' · Vote unrevealed' : ''}</small></div>)}
            {(!scanAttempted || cursor < total) && <button type="button" disabled={busy} onClick={() => void scan()} className="fossil-profile-text-button">{busy ? 'Scanning…' : cursor === 0 ? 'Scan latest 50 claims' : 'Scan next 50 older claims'}</button>}
            {error && <p role="alert">{error}</p>}
          </div>}
        </div>
      </dialog>}
    </main><Footer /></div>;
}
