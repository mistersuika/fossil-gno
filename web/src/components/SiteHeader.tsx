'use client';

import Link from 'next/link';
import { useWallet } from '@/contexts/WalletContext';
import { WalletConnect } from './WalletConnect';
import { WalletActivityMenu } from './WalletActivityMenu';

export function SiteHeader() {
  const { wallet } = useWallet();
  return <header className="site-header">
    <div className="site-header-inner">
      <Link href="/" className="site-brand" aria-label="Fossil home">FOSSIL</Link>
      <div className="site-header-actions">{wallet ? <WalletActivityMenu wallet={wallet} /> : <WalletConnect label="Connect wallet" />}</div>
    </div>
  </header>;
}
