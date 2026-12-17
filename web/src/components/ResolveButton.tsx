'use client';
import type { Claim } from '@/lib/rpc';
import { useState } from 'react';
import { useWallet } from '@/contexts/WalletContext';
import { useProtocol } from '@/contexts/ProtocolContext';
export function ResolveButton({ id, statement, onSuccess }: { id:number; statement:Claim; onSuccess:()=>void }) {
  const {wallet}=useWallet();const {adapter:protocol,demo}=useProtocol();const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
  async function resolve(){if(!wallet)return;setBusy(true);setError('');setNotice(demo?'Applying simulated resolution…':'Waiting for Adena signature…');try{
    const tx=await protocol.callRealm({wallet,claim:statement,func:'Resolve',args:[String(id)]});setNotice(demo?'Simulated result saved locally.':`Transaction ${tx.hash.slice(0,12)}… sent. Checking result…`);
    await protocol.waitFor(async()=>(await protocol.getClaim(id))?.status==='RESOLVED');setNotice(demo?'Demo result finalized.':'Result confirmed on-chain.');onSuccess();
  }catch(cause){setError(cause instanceof Error?cause.message:String(cause));setNotice('');}finally{setBusy(false);}}
  return <div className="protocol-action"><div className="section-label">Resolution</div><h2>Ready to finalize</h2><p>The reveal phase has ended. Any direct wallet can finalize the result and distribute the pooled stakes.</p><button type="button" className="primary-action" disabled={!wallet||busy} onClick={()=>void resolve()}>{busy?'Finalizing…':'Finalize result'}</button>{notice&&<p className="message">{notice}</p>}{error&&<p className="message error" role="alert">{error}</p>}</div>;
}
