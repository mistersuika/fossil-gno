'use client';
import { useEffect, useState } from 'react';
import { useWallet } from '@/contexts/WalletContext';
import { makeSecret, type Secret } from '@/lib/commitment';
import { config } from '@/lib/config';
import type { Claim } from '@/lib/rpc';
import { useProtocol } from '@/contexts/ProtocolContext';
import { formatGnot } from '@/lib/amount';
import { SecretBackup } from './SecretBackup';
const errorText=(cause:unknown)=>cause instanceof Error?cause.message:String(cause);
export function CommitForm({ claim, onSuccess }: { claim:Claim; onSuccess:()=>void }) {
  const { wallet } = useWallet();
  const { adapter: protocol, demo } = useProtocol();
  const [vote,setVote]=useState<boolean|null>(null);
  const [secret,setSecret]=useState<Secret|null>(null);
  const [saved,setSaved]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  useEffect(()=>{setVote(null);setSecret(null);setSaved(false);},[claim.id,wallet?.address]);
  async function prepare(){
    setError('');
    try {
      if (!wallet || vote===null) throw new Error('Connect Adena and choose a vote.');
      const prepared=await makeSecret({chainId:claim.chainId,realm:config.realm,claimId:String(claim.id),address:wallet.address,vote});
      setSecret(prepared);setSaved(false);setNotice('');
    } catch(cause){setError(errorText(cause));}
  }
  async function commit(){
    if(!wallet||!secret||!saved)return;
    setBusy(true);setError('');setNotice(demo?'Applying simulated commitment…':'Waiting for Adena signature…');
    try {
      const tx=await protocol.callRealm({wallet,claim,secret,func:'Commit',args:[String(claim.id),secret.commitment],send:claim.stake});
      setNotice(demo?'Simulated commitment saved locally.':`Transaction ${tx.hash.slice(0,12)}… sent. Checking commitment…`);
      await protocol.waitFor(async()=>(await protocol.getVote(claim.id,wallet.address))?.commitment===secret.commitment);
      setNotice(demo?'Demo vote committed. Keep the demonstration secret for reveal.':'Commitment confirmed on-chain. Keep your secret for reveal.');onSuccess();
    } catch(cause){setError(errorText(cause));setNotice('');}
    finally{setBusy(false);}
  }
  return <section className="protocol-action"><h2>Cast your vote</h2><p>Stake {formatGnot(claim.stake)} GNOT · A losing vote costs the stake. Missing reveal does too, unless nobody reveals. {demo ? 'Save the demonstration secret; this local action only stores a fictional commitment.' : 'For a 2 GNOT stake, budget about 3 GNOT including storage and network fees. Costs may vary. Save your secret before signing.'}</p>
    <div className="vote-choice"><button type="button" aria-pressed={vote===true} onClick={()=>{setVote(true);setSecret(null);setSaved(false);}}>TRUE</button><button type="button" aria-pressed={vote===false} onClick={()=>{setVote(false);setSecret(null);setSaved(false);}}>FALSE</button></div>
    {!secret?<button type="button" className="line-button" disabled={!wallet||vote===null} onClick={()=>void prepare()}>Prepare commitment</button>:<><SecretBackup key={secret.commitment} secret={secret} verified={saved} onVerified={setSaved}/><button type="button" className="primary-action" disabled={!saved||busy} onClick={()=>void commit()}>{busy?'Confirming…':'Confirm vote'}</button></>}
    {notice&&<p className="message">{notice}</p>}{error&&<p className="message error" role="alert">{error}</p>}
  </section>;
}
