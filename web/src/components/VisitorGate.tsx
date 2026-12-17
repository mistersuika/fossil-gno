'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useWallet } from '@/contexts/WalletContext';

export function VisitorGate({ children }: { children: React.ReactNode }) {
  const { wallet } = useWallet();
  const router = useRouter();

  useEffect(() => {
    if (!wallet) router.replace('/archive');
  }, [wallet, router]);

  return wallet ? <>{children}</> : null;
}
