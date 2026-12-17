'use client';
import { useEffect, useState } from 'react';
import { useProtocol } from '@/contexts/ProtocolContext';
export function CountdownTimer({ until, label }: { until: number; label: string }) {
  const {adapter,demo,revision}=useProtocol();
  const [now, setNow] = useState(() => adapter.now());
  useEffect(() => { setNow(adapter.now()); if(demo)return; const timer=setInterval(() => setNow(adapter.now()), 60_000); return () => clearInterval(timer); }, [adapter,demo,revision]);
  const diff=Math.max(0,until-now);
  const days=Math.floor(diff/86400), hours=Math.floor((diff%86400)/3600), minutes=Math.floor((diff%3600)/60);
  return <div className="countdown"><span>{label}</span><strong>{diff ? `${days}D ${String(hours).padStart(2,'0')}H ${String(minutes).padStart(2,'0')}M` : 'ENDED'}</strong></div>;
}
