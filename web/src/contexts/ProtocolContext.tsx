'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import type { DemoAdapter } from '@/demo/adapter';
import type { liveAdapter } from '@/lib/liveAdapter';

export type ProtocolAdapter = typeof liveAdapter;

type ProtocolContextValue = { adapter: ProtocolAdapter; demo: DemoAdapter | null; revision: number };
const Context = createContext<ProtocolContextValue | null>(null);

export function ProtocolProvider({ scenario, previewConnected, children }: { scenario: string | null; previewConnected: boolean | null; children: React.ReactNode }) {
  const [demo] = useState(() => process.env.NODE_ENV === 'development' && scenario
    ? new (require('@/demo/adapter') as typeof import('@/demo/adapter')).DemoAdapter(scenario, undefined, previewConnected) : null);
  const [revision, setRevision] = useState(0);
  const [adapter] = useState<ProtocolAdapter>(() => {
    if (demo) return demo;
    const liveAdapter = process.env.NEXT_PUBLIC_FOSSIL_PROFILE === 'preview' ? null
      : (require('@/lib/liveAdapter') as typeof import('@/lib/liveAdapter')).liveAdapter;
    if (!liveAdapter) throw new Error('Preview unavailable.');
    return { ...liveAdapter, waitFor: async (check, attempts) => {
      await liveAdapter.waitFor(check, attempts);
      setRevision((current) => current + 1);
    } };
  });
  useEffect(() => demo?.subscribe(() => setRevision((current) => current + 1)), [demo]);
  return <Context.Provider value={{ adapter, demo, revision }}>{children}</Context.Provider>;
}

export function useProtocol(): ProtocolContextValue {
  const value = useContext(Context);
  if (!value) throw new Error('ProtocolProvider is missing.');
  return value;
}
