'use client';

import { useMemo, useState } from 'react';
import { StratumExplorer } from '@/components/StratumExplorer';
import { config } from '@/lib/config';
import { formatGnot } from '@/lib/amount';
import { publicPosition } from '@/lib/stratum';
import type { PersonalEntry } from '@/lib/personalActivity';
import styles from './ProfileStudy.module.css';

type Props = {
  address: string; entries: PersonalEntry[]; owner: boolean; copied: boolean;
  copy: () => void; onOpen: (id: number | null) => void;
  panel: (name: 'pending' | 'claims' | 'stake' | 'alignment') => void;
  reveals: number; payouts: bigint; stake: bigint;
  loading: boolean; error: string; more: boolean; scan: () => void;
};

const date = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
const number = (i: number) => String(i + 1).padStart(2, '0');

function Position({entry}: {entry: PersonalEntry}) {
  return <span className={styles.position}>
    <span>Vote <b>{entry.vote?.revealed ? publicPosition(entry) : 'Unrevealed'}</b></span>
    <span>Result <b>{entry.claim.result}</b></span>
  </span>;
}

// This component mounts only inside the isolated development preview.
export function ProfileStudy({address, entries: archive, owner, copied, copy, onOpen, panel,
  reveals, payouts, stake, loading, error, more, scan}: Props) {
  const [edition,setEdition] = useState(() => new URLSearchParams(window.location.search).get('study') === 'edition');
  const [id,select] = useState<number | null>(null);
  const entries = useMemo(() => [...archive].sort((a,b) =>
    b.claim.createdAt - a.claim.createdAt || b.claim.id - a.claim.id), [archive]);
  const index = Math.max(0,entries.findIndex(item => item.claim.id === id));
  const current = entries[index];
  const empty = !current && !loading && !error && !more;
  const variant = edition ? 'edition' : 'gallery';
  function switchLayout() {
    if (window.parent === window) {
      const url = new URL(window.location.href);
      url.searchParams.set('study', edition ? 'gallery' : 'edition');
      window.history.replaceState(window.history.state, '', url);
    }
    setEdition(!edition);
  }
  const dateOf = (entry: PersonalEntry) => date.format(entry.claim.createdAt * 1000);

  return <section className={styles.study} data-layout={variant}>
    <header className={styles.heading}>
      <h1>STRATUM</h1>
      <button type="button" onClick={copy} title={address} aria-label="Copy wallet address">
        {copied ? 'Copied' : address.slice(0,6)+'…'+address.slice(-4)}
      </button>
    </header>
    <div className={styles.art}>
      <StratumExplorer address={address} chainId={config.chainId} entries={entries}
        onOpen={onOpen} selection={{id, select, numbered:edition}} />
    </div>
    {!edition && entries.length > 1 && <nav aria-label="Archive index" className={styles.rail}>
      {entries.map(({claim},i) => <button key={claim.id} type="button" aria-current={i===index}
        aria-label={number(i)+' '+claim.title} onFocus={()=>select(claim.id)}
        onPointerEnter={e=>{if(e.pointerType==='mouse') select(claim.id)}}
        onClick={()=>select(claim.id)}>{number(i)}</button>)}
    </nav>}
    {!current ? <div role="status" className={styles.blank}>
      {error ? 'Archive unavailable.' : loading ? 'Reading the archive…' : more ? 'No records in this selection.' :
        <><h2>No records yet.</h2><p>{owner ? 'Your first resolved claim will appear here.' : 'This address has no archived claims.'}</p></>}
    </div> : edition ? <div className={styles.register}>
      <span className="sr-only" aria-live="polite" id="stratum-caption">{current.claim.title} · {publicPosition(current)} · Result {current.claim.result}</span>
      {entries.map((entry,i) => <button type="button" className={styles.row} key={entry.claim.id}
        aria-current={index===i} onFocus={()=>select(entry.claim.id)}
        onPointerEnter={e=>{if(e.pointerType==='mouse') select(entry.claim.id)}}
        onClick={()=>onOpen(entry.claim.id)}>
        <span className={styles.folio}>{number(i)}</span>
        <span className={styles.title}>{entry.claim.title}</span>
        <span className={styles.meta}><time>{dateOf(entry)}</time><Position entry={entry} /></span>
      </button>)}
    </div> : <div className={styles.caption} aria-live="polite" id="stratum-caption">
      <button type="button" key={current.claim.id} onClick={()=>onOpen(current.claim.id)}>
        <time>{dateOf(current)}</time>
        <span className={styles.title}>{current.claim.title}</span>
        <Position entry={current} />
      </button>
    </div>}
    {owner && <nav aria-label="Personal activity" className={styles.actions}>
      <button type="button" onClick={()=>panel('claims')}>History</button>
      {reveals > 0 && <button type="button" onClick={()=>panel('pending')}>Reveal <b>{reveals}</b></button>}
      {payouts > 0n && <button type="button" onClick={()=>panel('pending')}>Payouts <b>{formatGnot(payouts)} GNOT</b></button>}
      {stake > 0n && <button type="button" onClick={()=>panel('stake')}>Stake <b>{formatGnot(stake)} GNOT</b></button>}
      {empty && !stake && <a href="/archive">Browse archive</a>}
    </nav>}
    <div className={styles.options}>
      {error && <span role="alert">{error}</span>}
      {(more || error) && <button disabled={loading} onClick={scan}>{error ? 'Retry' : 'Read older claims'}</button>}
      <button type="button" onClick={switchLayout}>{edition ? 'Gallery' : 'Index'} view</button>
      {owner && window.parent === window && <a href={'/profile?study='+variant+'&previewWallet=connected&scenario='+(empty?'profile':'empty')}>{empty?'View populated demo':'View empty demo'}</a>}
    </div>
  </section>;
}
