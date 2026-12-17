'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { WalletState } from '@/lib/wallet';
import { config } from '@/lib/config';
import { useProtocol } from './ProtocolContext';
import { PersonalActivityProvider } from './PersonalActivityContext';

const PendingTransactions = process.env.NEXT_PUBLIC_FOSSIL_PROFILE === 'local'
  ? (require('@/components/PendingTransactions') as typeof import('@/components/PendingTransactions')).PendingTransactions : null;

export type NodeState = { chainId: string; height: number; count: number };
type Context = {
  wallet: WalletState | null; walletError: string;
  node: NodeState | null; nodeError: string;
  connect: () => Promise<boolean>; disconnect: () => void; refreshNode: () => Promise<void>;
};
const WalletContext = createContext<Context | null>(null);
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : String(cause);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const { adapter, demo, revision } = useProtocol();
  const [wallet, setWallet] = useState<WalletState | null>(() => process.env.NODE_ENV === 'development' && demo?.connected()
    ? (require('@/demo/fixtures') as typeof import('@/demo/fixtures')).demoWallet : null);
  const [walletError, setWalletError] = useState('');
  const [node, setNode] = useState<NodeState | null>(null);
  const [nodeError, setNodeError] = useState('');
  const refreshNode = useCallback(async () => {
    try {
      const info = await adapter.status();
      if (info.chainId !== config.chainId) throw new Error(`Node is on ${info.chainId}; expected ${config.chainId}.`);
      setNode({ ...info, count: await adapter.count() }); setNodeError('');
    } catch (cause) { setNode(null); setNodeError(errorText(cause)); }
  }, [adapter]);
  useEffect(() => { void refreshNode(); if (demo) return; const timer = setInterval(() => void refreshNode(), 15_000); return () => clearInterval(timer); }, [refreshNode, demo]);
  useEffect(() => { if (demo) void refreshNode(); }, [demo, revision, refreshNode]);
  useEffect(() => {
    if (!demo) return;
    if (!demo.connected()) { setWallet(null); return; }
    void demo.readWallet().then(setWallet).catch((cause) => { setWallet(null); setWalletError(errorText(cause)); });
  }, [demo, revision]);
  const connection = useRef(0);
  useEffect(() => () => {
    connection.current++;
    if (!demo) adapter.disconnectWallet();
  }, [demo, adapter]);
  useEffect(() => {
    if (!wallet || demo) return;
    let cancelled = false;
    const ticket = connection.current;
    let reading = false;
    const timer = setInterval(async () => {
      if (reading || ticket !== connection.current) return;
      reading = true;
      try { await adapter.readWallet(); }
      catch (cause) {
        if (!cancelled && ticket === connection.current) { setWallet(null); setWalletError(errorText(cause)); }
      }
      finally { reading = false; }
    }, 5_000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [wallet, adapter, demo]);
  const connect = async () => {
    const attempt = ++connection.current;
    setWalletError('');
    try {
      const connected = await adapter.connectWallet();
      if (attempt !== connection.current) return false;
      setWallet(connected);
      return true;
    } catch (cause) {
      if (attempt === connection.current) { setWallet(null); setWalletError(errorText(cause)); }
      return false;
    }
  };
  const disconnect = () => {
    connection.current++;
    adapter.disconnectWallet();
    setWallet(null);
    setWalletError('');
  };
  return <WalletContext.Provider value={{wallet,walletError,node,nodeError,connect,disconnect,refreshNode}}>{PendingTransactions && wallet && !demo && config.profile === 'local' && <PendingTransactions key={wallet.address} address={wallet.address} />}<PersonalActivityProvider wallet={wallet} adapter={adapter} revision={revision}>{children}</PersonalActivityProvider></WalletContext.Provider>;
}
export function useWallet(): Context {
  const value = useContext(WalletContext);
  if (!value) throw new Error('WalletProvider is missing.');
  return value;
}
