'use client';
import { validateRead } from '@/lib/claimValidation';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { SiteHeader } from '@/components/SiteHeader';
import { Footer } from '@/components/Footer';
import { WalletConnect } from '@/components/WalletConnect';
import { CountdownTimer } from '@/components/CountdownTimer';
import { CommitForm } from '@/components/CommitForm';
import { RevealForm } from '@/components/RevealForm';
import { ResolveButton } from '@/components/ResolveButton';
import { ClaimRewardButton } from '@/components/ClaimRewardButton';
import { useWallet } from '@/contexts/WalletContext';
import { useProtocol } from '@/contexts/ProtocolContext';
import type { Claim, VoteRecord } from '@/lib/rpc';
import { formatDate, formatGnot } from '@/lib/amount';
import { config, isLocalConfiguration } from '@/lib/config';
import { shortAddress } from '@/lib/types';
import { individualPayout } from '@/lib/personalActivity';

type Ledger = { received: bigint; distributed: bigint; remaining: bigint };
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : String(cause);
const metaLabel = 'font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--subtle)]';

export default function ClaimDetailPage() {
  const params = useParams(); const id = Number(params.id);
  const router = useRouter();
  const { wallet, node } = useWallet();
  const { adapter: protocol, demo } = useProtocol();
  const [claim, setClaim] = useState<Claim | null>(null);
  const [currentPhase, setCurrentPhase] = useState('');
  const [record, setRecord] = useState<VoteRecord | null>(null);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    if (!Number.isSafeInteger(id) || id < 1) { setError('Invalid statement ID.'); setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const found = await protocol.getClaim(id);
      if (!found) throw new Error('Statement not found on this network.');
      const [p, v, a] = await Promise.all([protocol.phase(id), wallet ? protocol.getVote(id, wallet.address) : Promise.resolve(null), protocol.accounting(id)]);
      if (!demo) validateRead(found, p, protocol.now(), a, wallet?.address, v);
      setClaim(found); setCurrentPhase(p); setRecord(v); setLedger(a);
    } catch (cause) { setError(errorText(cause)); setClaim(null); }
    finally { setLoading(false); }
  }, [id, wallet?.address, protocol, demo]);
  useEffect(() => { void refresh(); }, [refresh, node?.height]);
  useEffect(() => {
    if (claim && claim.status !== 'RESOLVED' && !wallet) router.replace('/archive');
  }, [claim, wallet, router]);
  // Remount prepared forms if a refresh replaces the displayed financial context.
  const formKey = JSON.stringify([wallet?.address, claim, record?.commitment],
    (_, value) => typeof value === 'bigint' ? String(value) : value);
  const resolved = claim?.status === 'RESOLVED';
  const visitorBlocked = !!claim && !resolved && !wallet;
  const totalVotes = claim ? claim.votesTrue + claim.votesFalse : 0;
  const payout = claim && wallet ? individualPayout(claim, record, wallet.address) : 0n;
  const eligible = payout > 0n;
  const canWrite = (!!demo || isLocalConfiguration()) && !!wallet && !!node && wallet.chainId === config.chainId && node.chainId === config.chainId;
  const truePercent = totalVotes && claim ? claim.votesTrue / totalVotes * 100 : 0;
  const falsePercent = totalVotes && claim ? claim.votesFalse / totalVotes * 100 : 0;

  return <div className="min-h-screen bg-[var(--background)] flex flex-col fossil-document fossil-detail"><SiteHeader />
    <main className="flex-1 min-h-[calc(100vh-58px)] w-full max-w-5xl mx-auto px-6 lg:px-8 fossil-document-main">
      {loading && !claim && <p className="py-24 text-center font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--subtle)]">Loading claim</p>}
      {!claim && !loading && <p className="py-24 text-center text-sm text-[var(--no-light)]" role="alert">{error || 'Statement unavailable.'}</p>}
      {claim && claim.id === id && !visitorBlocked && <>
        <section className="pt-10 md:pt-14 pb-10 border-b border-[var(--border)] fossil-page-hero">
          {resolved && <div className="mb-8 border-b border-[var(--border)] pb-3"><Link href="/archive" className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--subtle)] hover:text-[var(--foreground)]">Archive</Link></div>}
          <div className="fossil-detail-folio"><span>{resolved ? 'ARCHIVE ENTRY' : 'STATEMENT'}</span><strong>#{claim.id.toString().padStart(4, '0')}</strong><span>{claim.chainId}</span></div>
          <div className="fossil-detail-phase flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--subtle)]"><span>{currentPhase === 'COMMIT' ? 'Voting phase' : currentPhase === 'REVEAL' ? 'Reveal phase' : resolved ? 'Resolved' : 'Awaiting result'}</span><span>·</span><span>{claim.category}</span>{resolved && <><span>·</span><span>{claim.result}</span></>}</div>
          <div className="fossil-detail-date mt-3 font-mono text-[11px] tracking-[0.06em] text-[var(--subtle)]">Recorded · {formatDate(claim.createdAt)}</div>
          <h1 className="fossil-detail-title mt-6 max-w-4xl text-[34px] md:text-[54px] leading-[1.12] font-medium tracking-[-0.06em] text-[var(--foreground)] break-words">{claim.title}</h1>
          <p className="fossil-detail-description mt-7 max-w-3xl text-[14px] md:text-[15px] leading-[1.75] text-[var(--muted)] whitespace-pre-wrap break-words">{claim.description}</p>
        </section>
        <section className="py-7 border-b border-[var(--border)]"><div className="grid grid-cols-2 md:grid-cols-4 gap-x-8 gap-y-7">
          <div><p className={metaLabel}>Proposer</p><Link href={`/profile/${claim.proposer}`} className="mt-2 inline-block font-mono text-[12px] text-[var(--foreground)] underline underline-offset-4" title={`Public profile: ${claim.proposer}`}>{shortAddress(claim.proposer)}</Link></div>
          <div><p className={metaLabel}>Stake</p><p className="mt-2 text-[13px] font-medium text-[var(--foreground)]">{formatGnot(claim.stake)} GNOT</p></div>
          <div><p className={metaLabel}>Participants</p><p className="mt-2 text-[13px] font-medium text-[var(--foreground)]">{claim.commits}</p></div>
          <div><p className={metaLabel}>Pool</p><p className="mt-2 text-[13px] font-medium text-[var(--foreground)]">{ledger ? formatGnot(ledger.received) : '—'} GNOT</p></div>
        </div></section>
        {(currentPhase === 'COMMIT' || currentPhase === 'REVEAL') && <section className="py-7 border-b border-[var(--border)] max-w-full"><div className="max-w-xl">{currentPhase === 'COMMIT' ? <CountdownTimer until={claim.commitEnd} label="Voting closes in" /> : <CountdownTimer until={claim.revealEnd} label="Reveal closes in" />}</div></section>}
        {resolved && <section className="py-9 border-b border-[var(--border)]">
          <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--subtle)]">Final result</div>
          <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-2"><span className="text-[24px] md:text-[28px] font-semibold tracking-[-0.03em] text-[var(--foreground)]">{claim.result === 'CANCELLED' ? 'CANCELLED' : claim.result === 'TIE' ? 'TIED' : claim.result}</span><span className="font-mono text-[11px] tracking-[0.06em] text-[var(--subtle)]">{totalVotes} of {claim.commits} commitments revealed</span></div>
          {totalVotes > 0 && <div className="fossil-result-visual mt-8 max-w-2xl">
            <div className="fossil-result-meter" role="img" aria-label={`${claim.votesTrue} TRUE votes and ${claim.votesFalse} FALSE votes among ${totalVotes} revealed votes`}>
              <span className="fossil-result-meter-true" style={{ width: `${truePercent}%` }} />
              <span className="fossil-result-meter-false" style={{ width: `${falsePercent}%` }} />
            </div>
            <div className="fossil-result-legend">{([['True', claim.votesTrue, truePercent], ['False', claim.votesFalse, falsePercent]] as const).map(([label, count, percent]) => <div key={label}><span>{label}</span><strong>{count} / {totalVotes} · {percent.toFixed(0)}%</strong></div>)}</div>
          </div>}
          <p className="mt-6 text-[12px] leading-relaxed text-[var(--subtle)]">{claim.result === 'CANCELLED' ? 'No votes were revealed.' : 'Only revealed votes count.'}</p>
        </section>}
        {(!resolved || wallet) && <section className="py-10 md:py-12 mb-16"><div className="max-w-xl">
          <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--subtle)] mb-5">Participation</div>
          {!wallet && <><p className="text-sm text-[var(--muted)]">Connect to inspect your vote.</p><div className="mt-5"><WalletConnect label="Connect wallet" /></div></>}
          {wallet && !canWrite && <p className="text-sm text-[var(--no-light)]">{!demo && !isLocalConfiguration() ? 'Read only · transactions disabled.' : 'Check the wallet and node network. Actions are disabled.'}</p>}
          {canWrite && currentPhase === 'COMMIT' && !record && <CommitForm key={formKey} claim={claim} onSuccess={() => void refresh()} />}
          {record && currentPhase === 'COMMIT' && <p className="text-sm text-[var(--muted)]">Your commitment is recorded. Keep the secret file until reveal.</p>}
          {canWrite && currentPhase === 'REVEAL' && record && !record.revealed && <RevealForm key={formKey} claim={claim} record={record} onSuccess={() => void refresh()} />}
          {currentPhase === 'REVEAL' && record?.revealed && <p className="text-sm text-[var(--muted)]">{demo ? 'Your fictional vote was revealed in this local demo.' : 'Your vote has been revealed on-chain.'}</p>}
          {currentPhase === 'REVEAL' && !record && <p className="text-sm text-[var(--muted)]">Only wallets that committed a vote can reveal.</p>}
          {currentPhase === 'PENDING_RESULT' && canWrite && <ResolveButton id={id} statement={claim} onSuccess={() => void refresh()} />}
          {currentPhase === 'PENDING_RESULT' && !canWrite && <p className="text-sm text-[var(--muted)]">{demo ? 'Connect the demo wallet to resolve this fictional statement.' : 'Voting has closed. Connect Adena on dev to resolve.'}</p>}
          {resolved && eligible && !record?.claimed && canWrite && <ClaimRewardButton id={id} statement={claim} amount={payout} isTie={claim.result === 'TIE'} isCancelled={claim.result === 'CANCELLED'} onSuccess={() => void refresh()} />}
          {resolved && eligible && record?.claimed && <p className="text-sm text-[var(--muted)]">{formatGnot(payout)} GNOT {demo ? 'marked claimed in this local demo.' : 'claimed on-chain.'}</p>}
          {resolved && !eligible && <p className="text-sm text-[var(--muted)]">{record ? 'This wallet has no individual payout to claim.' : 'Connect the participating wallet to inspect its rights.'}</p>}
          {resolved && wallet?.address === claim.proposer && <p className="mt-4 text-xs text-[var(--subtle)]">Proposer payout: {formatGnot(claim.proposerPayout)} GNOT, {demo ? 'simulated at resolution.' : 'paid at resolution.'}</p>}
          <button type="button" className="mt-7 text-[12px] underline underline-offset-4 text-[var(--muted)] hover:text-[var(--foreground)]" onClick={() => void refresh()}>{demo ? 'Refresh demo state' : 'Refresh from chain'}</button>
          {error && <p className="mt-4 text-sm text-[var(--no-light)]" role="alert">{error}</p>}
        </div></section>}
      </>}
    </main><Footer /></div>;
}
