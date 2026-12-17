'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Claim } from '@/lib/rpc';
import { archivedRecords } from '@/lib/editorialFeatures';
import { useProtocol } from '@/contexts/ProtocolContext';
import { useWallet } from '@/contexts/WalletContext';

const SCAN_LIMIT = 50;
type ArchiveData = {
  archived: Claim[];
  loading: boolean;
  error: boolean;
  scope: number;
  demo: boolean;
};
const Context = createContext<ArchiveData | null>(null);

export function LandingArchiveData({ children }: { children: React.ReactNode }) {
  const { adapter, demo, revision } = useProtocol();
  const { node, nodeError } = useWallet();
  const [records, setRecords] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const scope = Math.min(node?.count || 0, SCAN_LIMIT);

  useEffect(() => {
    let current = true;
    if (!node) {
      setRecords([]);
      setLoading(!nodeError);
      setError(Boolean(nodeError));
      return;
    }
    if (node.count === 0) {
      setRecords([]);
      setLoading(false);
      setError(false);
      return;
    }
    setLoading(true);
    setError(false);
    void adapter.list(node.count - scope, scope)
      .then((result) => { if (current) setRecords(result); })
      .catch(() => { if (current) { setRecords([]); setError(true); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [adapter, node?.count, nodeError, revision, scope]);

  const archived = useMemo(() => archivedRecords(records).slice(0, 12), [records]);
  return <Context.Provider value={{ archived, loading, error, scope, demo: Boolean(demo) }}>{children}</Context.Provider>;
}

export function useLandingArchiveData(): ArchiveData {
  const value = useContext(Context);
  if (!value) throw new Error('LandingArchiveData is missing.');
  return value;
}
