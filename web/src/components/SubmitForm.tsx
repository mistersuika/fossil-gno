'use client';
import { useEffect, useState } from 'react';
import { useWallet } from '@/contexts/WalletContext';
import { CATEGORIES, type Category } from '@/lib/types';
import type { RealmCall } from '@/lib/transactionContext';
import { parseStake } from '@/lib/amount';
import { makeSecret, type Secret } from '@/lib/commitment';
import { config, isLocalConfiguration } from '@/lib/config';
import { useProtocol } from '@/contexts/ProtocolContext';
import { SecretBackup } from './SecretBackup';

const bytes = (value: string) => new TextEncoder().encode(value).length;
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : String(cause);
const sectionLabel = 'font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--subtle)]';

export function SubmitForm({ onSuccess }: { onSuccess?: (id: string) => void }) {
  const { wallet, node, refreshNode } = useWallet();
  const { adapter: protocol, demo } = useProtocol();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Category>('Science');
  const [stake, setStake] = useState('2');
  const [vote, setVote] = useState<boolean | null>(null);
  const [secret, setSecret] = useState<Secret | null>(null);
  const [submission, setSubmission] = useState<RealmCall['submission']>();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const reset = () => { setSecret(null); setSaved(false); setNotice(''); };
  useEffect(() => { reset(); }, [wallet?.address, wallet?.chainId]);
  const ready = !!wallet && !!node && wallet.chainId === config.chainId && node.chainId === config.chainId && (!!demo || isLocalConfiguration());

  async function prepare() {
    setError('');
    try {
      if (!wallet || !node || !ready) throw new Error('Connect Adena to the local dev node first.');
      if (bytes(title) < 1 || bytes(title) > 140) throw new Error('Statement must contain 1 to 140 UTF-8 bytes.');
      if (bytes(description) < 1 || bytes(description) > 2000) throw new Error('Context must contain 1 to 2,000 UTF-8 bytes.');
      if (!CATEGORIES.includes(category)) throw new Error('Invalid category.');
      const amount = parseStake(stake);
      if (vote === null) throw new Error('Choose TRUE or FALSE for your initial vote.');
      const id = await protocol.count() + 1;
      const prepared = await makeSecret({ chainId: config.chainId, realm: config.realm, claimId: String(id), address: wallet.address, vote });
      setSubmission(Object.freeze({ title, description, category, amount }));
      setSecret(prepared); setSaved(false); setNotice('Verify your encrypted backup before signing.');
    } catch (cause) { setError(errorText(cause)); }
  }

  async function submit() {
    if (!secret || !wallet || !saved) return;
    setBusy(true); setError(''); setNotice(demo ? 'Applying simulated submission…' : 'Waiting for Adena signature…');
    try {
      const amount = parseStake(stake), id = Number(secret.claimId);
      const tx = await protocol.callRealm({ wallet, secret, submission, func: 'Submit', args: [secret.claimId, title, description, category, secret.commitment, amount.toString()], send: amount });
      setNotice(demo ? 'Simulated submission saved in local demo state.' : `Transaction ${tx.hash.slice(0, 12)}… sent. Checking realm state…`);
      await protocol.waitFor(async () => {
        const [claim, record] = await Promise.all([protocol.getClaim(id), protocol.getVote(id, wallet.address)]);
        return !!claim && claim.proposer === wallet.address && claim.title === title && record?.commitment === secret.commitment;
      });
      await refreshNode(); onSuccess?.(secret.claimId);
    } catch (cause) { setError(errorText(cause)); setNotice(''); }
    finally { setBusy(false); }
  }

  if (secret) return <div className="historical-submit-form">
    <section className="border-t border-[var(--border)] py-10">
      <div className={sectionLabel}>Confirmation</div>
      <h2 className="mt-3 text-[26px] font-semibold tracking-[-0.03em] text-[var(--foreground)]">Review your claim</h2>
      <div className="mt-8 divide-y divide-[var(--border)] border-y border-[var(--border)]">
        {([['Claim', title], ['Category', category], ['Context', description], ['Initial vote', secret.vote ? 'True' : 'False'], ['Stake', `${stake} GNOT per voter`], ['Voting', '72 hours'], ['Reveal', '48 hours']] as const).map(([label, value]) =>
          <div key={label} className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-[110px_1fr] sm:gap-6">
            <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--subtle)]">{label}</span>
            <span className="text-sm leading-relaxed text-[var(--foreground)] break-words whitespace-pre-wrap">{value}</span>
          </div>
        )}
      </div>
      <p className="mt-6 max-w-xl text-[13px] leading-relaxed text-[var(--subtle)]">{!demo && 'Keep funds available for storage and network fees through reveal and withdrawal. '}Once signed, the claim, category, stake and phase durations cannot be edited. Your first vote is committed immediately. Keep its secret and reveal the vote before that phase closes.</p>
    </section>
    <SecretBackup key={secret.commitment} secret={secret} verified={saved} onVerified={setSaved} />
    {error && <p className="border-t border-[var(--border)] py-5 text-sm text-[var(--no-light)]" role="alert">{error}</p>}
    {notice && <p className="border-t border-[var(--border)] py-5 text-sm text-[var(--muted)]">{notice}</p>}
    <section className="flex flex-wrap items-center gap-4 border-t border-[var(--border)] pt-8 pb-14">
      <button type="button" onClick={reset} disabled={busy} className="h-11 px-5 border border-[var(--border-strong)] text-[13px] font-medium text-[var(--foreground)] rounded-[var(--radius-sm)] hover:bg-[var(--surface-raised)] disabled:opacity-40">Edit claim</button>
      <button type="button" onClick={() => void submit()} disabled={!saved || busy} className="h-11 px-5 bg-[var(--accent)] text-[var(--accent-contrast)] text-[13px] font-medium rounded-[var(--radius-sm)] hover:bg-[var(--accent-hover)] disabled:opacity-40 disabled:cursor-not-allowed">{busy ? (demo ? 'Saving locally…' : 'Confirming on-chain…') : (demo ? 'Simulate publication' : 'Sign and publish')}</button>
    </section>
  </div>;

  return <div className="historical-submit-form">
    <section className="border-t border-[var(--border)] py-8">
      <div className={sectionLabel}>01 · Category</div>
      <div className="mt-5 flex flex-wrap gap-x-7 gap-y-3">{CATEGORIES.map((cat) => <button key={cat} type="button" onClick={() => { setCategory(cat); reset(); }} className={`text-[11px] uppercase tracking-[0.08em] transition-colors ${category === cat ? 'text-[var(--foreground)] underline underline-offset-4' : 'text-[var(--subtle)] hover:text-[var(--foreground)]'}`}>{cat}</button>)}</div>
    </section>

    <section className="border-t border-[var(--border)] py-8">
      <label htmlFor="claim-statement" className={sectionLabel}>02 · Claim statement</label>
      <textarea id="claim-statement" value={title} onChange={(event) => { setTitle(event.target.value); reset(); }} placeholder="State one clear claim." rows={3} className="mt-5 w-full resize-none bg-transparent border border-[var(--border)] rounded-[var(--radius-sm)] px-4 py-4 text-[16px] leading-relaxed text-[var(--foreground)] placeholder:text-[var(--subtle)] outline-none focus:border-[var(--border-strong)]" />
      <div className="mt-2 flex justify-end"><span className="font-mono text-[11px] text-[var(--subtle)]">{bytes(title)}/140 bytes</span></div>
    </section>

    <section className="border-t border-[var(--border)] py-8">
      <label htmlFor="claim-context" className={sectionLabel}>03 · Context</label>
      <p className="mt-3 text-xs leading-relaxed text-[var(--subtle)]">Add the context participants need to evaluate this claim. Required by the Gno realm.</p>
      <textarea id="claim-context" value={description} onChange={(event) => { setDescription(event.target.value); reset(); }} placeholder="Sources, references or useful context…" rows={4} className="mt-5 w-full resize-none bg-transparent border border-[var(--border)] rounded-[var(--radius-sm)] px-4 py-4 text-sm leading-relaxed text-[var(--foreground)] placeholder:text-[var(--subtle)] outline-none focus:border-[var(--border-strong)]" />
      <div className="mt-2 flex justify-end"><span className="font-mono text-[11px] text-[var(--subtle)]">{bytes(description)}/2000 bytes</span></div>
    </section>

    <section className="border-t border-[var(--border)] py-8">
      <div className={sectionLabel}>04 · Parameters</div>
      <div className="mt-7 space-y-8">
        <div><label htmlFor="claim-stake" className="block text-[13px] font-medium text-[var(--foreground)]">Stake</label>
          <div className="mt-3 max-w-xs relative"><input id="claim-stake" inputMode="decimal" value={stake} onChange={(event) => { setStake(event.target.value); reset(); }} className="w-full h-11 bg-transparent border border-[var(--border)] rounded-[var(--radius-sm)] px-3 pr-16 text-sm text-[var(--foreground)] outline-none focus:border-[var(--border-strong)]"/><span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-[var(--subtle)]">GNOT</span></div>
          <p className="mt-2 text-[12px] text-[var(--subtle)]">{demo ? 'Fictional GNOT only. No funds or network fees are involved.' : 'Minimum 2 GNOT. Allow about 3 GNOT at this stake, including storage and network fees. Costs may be higher.'}</p>
        </div>
      </div>
    </section>

    <section className="border-t border-[var(--border)] py-8">
      <div className={sectionLabel}>05 · Initial vote</div>
      <div className="mt-6 grid grid-cols-2 gap-3 max-w-xl">{([true, false] as const).map((choice) => <button key={String(choice)} type="button" aria-pressed={vote === choice} onClick={() => { setVote(choice); reset(); }} className={`h-12 border rounded-[var(--radius-sm)] text-sm font-medium transition-colors ${vote === choice ? 'border-[var(--foreground)] text-[var(--foreground)] bg-[var(--surface-raised)]' : 'border-[var(--border)] text-[var(--subtle)] hover:text-[var(--foreground)]'}`}>{choice ? 'True' : 'False'}</button>)}</div>
    </section>

    {error && <p className="border-t border-[var(--border)] py-5 text-sm text-[var(--no-light)]" role="alert">{error}</p>}
    {notice && <p className="border-t border-[var(--border)] py-5 text-sm text-[var(--muted)]">{notice}</p>}
    <section className="border-t border-[var(--border)] pt-8 pb-14">
      {!demo && !isLocalConfiguration() && <p className="text-xs text-[var(--muted)]">Read only · submission disabled.</p>}
      <button type="button" onClick={() => void prepare()} disabled={!ready} className="h-11 px-5 border border-[var(--border-strong)] text-[13px] font-medium text-[var(--foreground)] rounded-[var(--radius-sm)] disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[var(--surface-raised)]">Review claim · {stake || '0'} GNOT</button>
      <p className="mt-4 max-w-lg text-[12px] leading-relaxed text-[var(--subtle)]">{demo ? 'Review before simulating. The fictional statement and initial sealed vote stay in local demo state.' : 'A losing or unrevealed vote forfeits the stake unless nobody reveals.'}</p>
      {!wallet && <p className="mt-4 text-[12px] text-[var(--subtle)]">{demo ? 'Connect the fictional demo wallet to simulate submission.' : 'Connect Adena on the local dev network to submit.'}</p>}
    </section>
  </div>;
}
