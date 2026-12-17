'use client';

import { useEffect, useState } from 'react';
import { walletIdenticon, type IdenticonCell } from '@/lib/identicon';

export function WalletIdenticon({ address, chainId, size = 28, className = '' }: { address: string; chainId: string; size?: number; className?: string }) {
  const [cells, setCells] = useState<IdenticonCell[]>([]);
  useEffect(() => {
    let active = true;
    setCells([]);
    void walletIdenticon(address, chainId).then((next) => { if (active) setCells(next); }).catch(() => { if (active) setCells([]); });
    return () => { active = false; };
  }, [address, chainId]);
  return <svg className={className} width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Wallet identicon" xmlns="http://www.w3.org/2000/svg">
    <rect x="0.5" y="0.5" width="63" height="63" fill="var(--background)" stroke="var(--foreground)" strokeWidth="1" />
    {cells.map(({ x, y, shape }) => shape === 'dot'
      ? <circle key={`${x}-${y}`} cx={8 + x * 8} cy={8 + y * 8} r="2.9" fill="var(--foreground)" />
      : <rect key={`${x}-${y}`} x={5 + x * 8} y={5 + y * 8} width="6" height="6" fill="var(--foreground)" />)}
  </svg>;
}
