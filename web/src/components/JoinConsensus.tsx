'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useWallet } from '@/contexts/WalletContext';
import { useProtocol } from '@/contexts/ProtocolContext';
import { config } from '@/lib/config';

export function JoinConsensus() {
  const router = useRouter();
  const { wallet, walletError, connect } = useWallet();
  const { demo } = useProtocol();
  const [connecting, setConnecting] = useState(false);
  const [continueAfterConnect, setContinueAfterConnect] = useState(false);
  const [message, setMessage] = useState('');

  function goToParticipation() {
    if (demo && window.parent !== window) {
      window.parent.postMessage({ type: 'fossil-preview-join' }, window.location.origin);
      return;
    }
    router.push('/active');
  }

  useEffect(() => {
    if (!continueAfterConnect || !wallet) return;
    setContinueAfterConnect(false);
    if (wallet.chainId !== config.chainId) {
      setMessage(`Adena is on ${wallet.chainId}; Fossil expects ${config.chainId}. Switch networks before participating.`);
      return;
    }
    goToParticipation();
  }, [continueAfterConnect, wallet, router, demo]);

  async function join() {
    setMessage('');
    if (wallet) {
      if (wallet.chainId !== config.chainId) setMessage(`Adena is on ${wallet.chainId}; Fossil expects ${config.chainId}. Switch networks before participating.`);
      else goToParticipation();
      return;
    }
    setConnecting(true);
    const connected = await connect();
    setConnecting(false);
    if (connected) setContinueAfterConnect(true);
  }

  return <div className="editorial-proposal-join"><button className="editorial-proposal-primary" type="button" disabled={connecting} onClick={() => void join()}>{connecting ? 'CONNECTING…' : 'JOIN THE CONSENSUS'}</button>{(message || walletError) && <p role="alert">{message || walletError}</p>}</div>;
}
