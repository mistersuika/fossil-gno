'use client';

import Link from 'next/link';
import { formatDate } from '@/lib/amount';
import type { Claim } from '@/lib/rpc';
import { useLandingArchiveData } from './LandingArchiveData';

function ArchiveItem({ claim, duplicate = false }: { claim: Claim; duplicate?: boolean }) {
  const revealed = claim.votesTrue + claim.votesFalse;
  const trueWidth = revealed ? `${claim.votesTrue / revealed * 100}%` : '0%';
  return <Link className="editorial-ribbon-record" href={`/event/${claim.id}`} tabIndex={duplicate ? -1 : undefined} aria-hidden={duplicate ? true : undefined}>
    <span className="editorial-ribbon-kicker">{claim.category}</span>
    <span className="editorial-ribbon-content"><span className="editorial-ribbon-folio">#{String(claim.id).padStart(4, '0')}<small>{formatDate(claim.createdAt)}</small></span><strong>{claim.title}</strong></span>
    <span className="editorial-ribbon-outcome"><span>RESULT {claim.result}</span><span className="editorial-ribbon-chart" aria-label={revealed ? `${claim.votesTrue} true and ${claim.votesFalse} false revealed votes` : 'No votes revealed'}><span className="editorial-ribbon-bar"><i style={{ width: trueWidth }} /></span><small>{revealed ? `${claim.votesTrue} TRUE / ${claim.votesFalse} FALSE` : '0 VOTES REVEALED'}</small></span></span>
  </Link>;
}

export function EditorialArchiveStrip() {
  const { archived, loading, error, scope, demo } = useLandingArchiveData();
  const moving = archived.length >= 4;
  return <section className="editorial-strip" aria-label="From the archive">
    <div className="editorial-strip-heading"><span>FROM THE ARCHIVE</span><span>{demo ? 'FICTIONAL LOCAL DATA' : scope ? `RESOLVED WITHIN LATEST ${scope} RECORDS` : null}</span></div>
    {loading ? <p className="editorial-strip-empty">Loading archive records…</p>
      : error ? <p className="editorial-strip-empty" role="alert">The archive is unavailable. <Link href="/archive">Open archive ↗</Link></p>
        : archived.length === 0 ? <p className="editorial-strip-empty">{scope ? 'No resolved claims in this selection.' : 'No archived claims yet.'} <Link href="/archive">Open archive ↗</Link></p>
          : moving ? <div className="editorial-ribbon-window" data-ribbon="moving"><div className="editorial-ribbon-track" style={{ animationDuration: `${archived.length * 22}s` }}><div className="editorial-ribbon-group">{archived.map((claim) => <ArchiveItem key={claim.id} claim={claim} />)}</div><div className="editorial-ribbon-group" aria-hidden="true">{archived.map((claim) => <ArchiveItem key={claim.id} claim={claim} duplicate />)}</div></div></div>
            : <div className="editorial-ribbon-static" data-ribbon="static">{archived.map((claim) => <ArchiveItem key={claim.id} claim={claim} />)}</div>}
  </section>;
}
