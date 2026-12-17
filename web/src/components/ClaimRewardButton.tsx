'use client';
import type { Claim } from '@/lib/rpc';
import { useState } from 'react';
import { useWallet } from '@/contexts/WalletContext';
import { useProtocol } from '@/contexts/ProtocolContext';
import { formatGnot } from '@/lib/amount';
export function ClaimRewardButton({ id, statement, amount, isTie = false, isCancelled = false, onSuccess }: { id:number; statement:Claim; amount:bigint; isTie?:boolean; isCancelled?:boolean; onSuccess:()=>void }) {
  const {wallet}=useWallet();const {adapter:protocol,demo}=useProtocol();const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
  async function claim(){if(!wallet)return;setBusy(true);setError('');setNotice(demo?'Applying simulated claim…':'Waiting for Adena signature…');try{
    const tx=await protocol.callRealm({wallet,claim:statement,payout:amount,func:'ClaimReward',args:[String(id)]});setNotice(demo?`Simulated ${isCancelled?'refund':'payout'} claimed locally.`:`Transaction ${tx.hash.slice(0,12)}… sent. Checking withdrawal…`);
    await protocol.waitFor(async()=>(await protocol.getVote(id,wallet.address))?.claimed===true);setNotice(demo?`Demo ${isCancelled?'refund':'payout'} marked claimed.`:`${isCancelled?'Refund':'Payout'} confirmed on-chain.`);onSuccess();
  }catch(cause){setError(cause instanceof Error?cause.message:String(cause));setNotice('');}finally{setBusy(false);}}
  return <div className="protocol-action"><div className="section-label">Settlement</div><h2>{isCancelled?'Stake refund':isTie?'Stake return':'Claim reward'}</h2><p>{isCancelled?'No vote was revealed. Each participant can reclaim their own stake.':isTie?'The result was tied. Your eligible payout is available.':'Your revealed position was on the winning side.'}</p><div className="mt-7 border-y border-[var(--border)] py-4 flex items-center justify-between gap-6"><span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--subtle)]">Total</span><span className="text-[14px] font-semibold text-[var(--foreground)]">{formatGnot(amount)} GNOT</span></div><button type="button" className="primary-action mt-7" disabled={!wallet||busy} onClick={()=>void claim()}>{busy?'Claiming…':isCancelled?'Claim refund':isTie?'Claim payout':'Claim reward'}</button>{notice&&<p className="message">{notice}</p>}{error&&<p className="message error" role="alert">{error}</p>}</div>;
}
