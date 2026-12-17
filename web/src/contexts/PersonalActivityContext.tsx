'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { config } from '@/lib/config';
import { personalActions, type PersonalEntry } from '@/lib/personalActivity';
import type { WalletState } from '@/lib/wallet';
import type { ProtocolAdapter } from './ProtocolContext';

const RECENT_LIMIT = 20;
type Snapshot = { key: string; entries: PersonalEntry[]; total: number; scanned: number; loading: boolean; error: string; updatedAt: number };
const empty: Snapshot = { key: '', entries: [], total: 0, scanned: 0, loading: false, error: '', updatedAt: 0 };
type Value = Snapshot & { reveals: ReturnType<typeof personalActions>['reveals']; rewards: ReturnType<typeof personalActions>['rewards']; refresh: () => Promise<void>; complete: boolean };
const Context = createContext<Value | null>(null);
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : String(cause);

export function PersonalActivityProvider({ wallet, adapter, revision, children }: { wallet: WalletState | null; adapter: ProtocolAdapter; revision: number; children: React.ReactNode }) {
  const key = wallet ? `${wallet.chainId}:${wallet.address}` : '';
  const [snapshot, setSnapshot] = useState<Snapshot>(empty);
  const [clock, setClock] = useState(() => adapter.now());
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++generation.current;
    if (!wallet) { setSnapshot(empty); return; }
    setSnapshot((previous) => ({ ...(previous.key === key ? previous : empty), key, loading: true, error: '' }));
    try {
      if (wallet.chainId !== config.chainId) throw new Error(`Wallet is on ${wallet.chainId}; expected ${config.chainId}.`);
      const total = await adapter.count();
      const claims = total ? await adapter.list(Math.max(0, total - RECENT_LIMIT), Math.min(RECENT_LIMIT, total)) : [];
      const entries: PersonalEntry[] = [];
      for (let offset = 0; offset < claims.length; offset += 4) {
        const batch = claims.slice(offset, offset + 4);
        entries.push(...await Promise.all(batch.map(async (claim) => ({ claim, vote: await adapter.getVote(claim.id, wallet.address, claim) }))));
      }
      if (request !== generation.current) return;
      setSnapshot({ key, entries: entries.filter(({ claim, vote }) => claim.proposer === wallet.address || vote), total, scanned: claims.length, loading: false, error: '', updatedAt: adapter.now() });
      setClock(adapter.now());
    } catch (cause) {
      if (request !== generation.current) return;
      setSnapshot((previous) => ({ ...(previous.key === key ? previous : empty), key, loading: false, error: errorText(cause) }));
    }
  }, [wallet?.address, wallet?.chainId, adapter, key]);

  useEffect(() => {
    generation.current++;
    if (!wallet) { setSnapshot(empty); return; }
    void refresh();
    const timer = window.setInterval(() => { setClock(adapter.now()); void refresh(); }, 60_000);
    return () => { generation.current++; window.clearInterval(timer); };
  }, [refresh, revision, wallet?.address, wallet?.chainId, adapter]);

  const current = snapshot.key === key ? snapshot : { ...empty, key };
  const actions = useMemo(() => personalActions(current.entries, clock), [current.entries, clock]);
  return <Context.Provider value={{ ...current, ...actions, refresh, complete: current.scanned >= current.total && !current.error }}>{children}</Context.Provider>;
}

export function usePersonalActivity(): Value {
  const value = useContext(Context);
  if (!value) throw new Error('PersonalActivityProvider is missing.');
  return value;
}
