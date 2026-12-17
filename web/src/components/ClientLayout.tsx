'use client';
import { useEffect, useState } from 'react';
import { config } from '@/lib/config';
import { usePathname } from 'next/navigation';
import { ProtocolProvider } from '@/contexts/ProtocolContext';
import { WalletProvider } from '@/contexts/WalletContext';
const DemoRibbon = process.env.NODE_ENV === 'development' ? (require('@/demo/DemoRibbon') as typeof import('@/demo/DemoRibbon')).DemoRibbon : null;
export function ClientLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mode, setMode] = useState<{ lab: boolean; scenario: string | null; previewConnected: boolean | null } | null>(null);
  useEffect(() => {
    const allowed = process.env.NODE_ENV === 'development' && config.profile === 'preview';
    const lab = allowed && window.location.pathname.startsWith('/preview');
    let scenario: string | null = null;
    let previewConnected: boolean | null = null;
    if (allowed) {
      const params = new URLSearchParams(window.location.search);
      scenario = params.get('scenario') || window.sessionStorage.getItem('fossil-demo-scenario') || 'active';
      const wallet = params.get('previewWallet');
      previewConnected = wallet === 'connected' ? true : wallet === 'disconnected' ? false : null;
      window.sessionStorage.setItem('fossil-demo-scenario', scenario);
    }
    setMode({ lab, scenario, previewConnected });
  }, []);
  useEffect(() => {
    if (mode?.scenario && window.parent !== window) {
      window.parent.postMessage({ type: 'fossil-preview-location', pathname, search: window.location.search }, window.location.origin);
    }
  }, [mode?.scenario, pathname]);
  if (!mode) return null;
  if (mode.lab) return <>{children}</>;
  if (!mode.scenario && (config.profile === 'preview' || config.profile === 'disabled'))
    return <p role="alert">Fossil network profile disabled or inconsistent.</p>;
  return <ProtocolProvider scenario={mode.scenario} previewConnected={mode.previewConnected}><WalletProvider>{mode.scenario && DemoRibbon && <DemoRibbon />}{children}</WalletProvider></ProtocolProvider>;
}
