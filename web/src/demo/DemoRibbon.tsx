'use client';

import { usePathname } from 'next/navigation';
import { useProtocol } from '@/contexts/ProtocolContext';
import { demoSecret } from './fixtures';
import { downloadDemoSecret } from './download';

export function DemoRibbon() {
  const { demo, revision } = useProtocol();
  const pathname = usePathname();
  if (!demo) return null;
  const id = Number(pathname.match(/^\/event\/(\d+)$/)?.[1] || 0);
  const sample = demoSecret(id);
  return <div className="demo-ribbon" role="status">
    <div><strong>DEMO MODE</strong><span>Fictional local data · no wallet signatures or GNOT</span></div>
    <div className="demo-ribbon-actions">
      <span className="demo-clock" title="Simulated time">{new Date(demo.now() * 1000).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC</span>
      {sample && <button type="button" onClick={() => downloadDemoSecret(sample)}>Sample secret ↓</button>}
      {demo.scenario === 'account-switch' && <button type="button" onClick={() => demo.switchAccount()}>Switch demo account</button>}
      <button type="button" onClick={() => demo.advance(id || undefined)}>Advance phase →</button>
      <button type="button" onClick={() => { demo.reset(); window.location.reload(); }}>Reset scenario</button>
      <span className="sr-only">Revision {revision}</span>
    </div>
  </div>;
}
