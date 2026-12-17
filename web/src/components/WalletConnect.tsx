'use client';
import { useWallet } from '@/contexts/WalletContext';
import { useProtocol } from '@/contexts/ProtocolContext';
export function WalletConnect({ label, onConnected }: { label?: string; onConnected?: () => void }) {
  const { wallet, walletError, connect } = useWallet();
  const {demo}=useProtocol();
  return <div className="relative">
    {wallet ? <span className="font-mono text-[11px] text-[var(--foreground)]">{wallet.address.slice(0,6)}...{wallet.address.slice(-4)}</span> :
      <button type="button" className="wallet-connect" onClick={async () => { if (await connect()) onConnected?.(); }}>{label || (demo ? 'Connect demo wallet' : 'Connect Adena')}</button>}
    {walletError && <p className="wallet-error" role="alert">{walletError}</p>}
  </div>;
}
