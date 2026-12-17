'use client';
import { useRef, useState } from 'react';
import { useWallet } from '@/contexts/WalletContext';
import type { Secret } from '@/lib/commitment';
import { backupKind, openBackup, readBackupFile } from '@/lib/backup';
import { config } from '@/lib/config';
import type { Claim, VoteRecord } from '@/lib/rpc';
import { useProtocol } from '@/contexts/ProtocolContext';

export function RevealForm({ claim, record, onSuccess }: { claim:Claim; record:VoteRecord; onSuccess:()=>void }) {
  const { wallet } = useWallet();
  const { adapter: protocol, demo } = useProtocol();
  const [secret,setSecret]=useState<Secret|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const password=useRef<HTMLInputElement>(null);
  const [encrypted,setEncrypted]=useState('');
  const [legacy,setLegacy]=useState(false);
  const [opening,setOpening]=useState(false);

  async function load(file?: File, retry=false) {
    if (opening || busy || (!file && !retry)) return;
    const passphrase=retry ? password.current?.value ?? '' : '';
    if (password.current) password.current.value='';
    setOpening(true); setSecret(null); setLegacy(false); setError(''); setNotice('');
    if (!retry) setEncrypted('');
    try {
      const raw=file ? await readBackupFile(file) : encrypted;
      if (!retry && backupKind(raw)==='encrypted') { setEncrypted(raw); return; }
      if (!wallet) throw new Error('Connect the participating wallet first.');
      const result=await openBackup(raw,passphrase,{
        chainId:claim.chainId,realm:config.realm,claimId:String(claim.id),
        address:wallet.address,commitment:record.commitment,
      },!!demo);
      setLegacy(result.legacy);
      setSecret(result.secret);
      setEncrypted('');
    } catch {
      setError('Could not verify this backup. Check the file, passphrase, wallet and statement.');
    } finally { setOpening(false); }
  }
  async function reveal(){
    if(!wallet||!secret)return;
    setBusy(true);setError('');setNotice(demo?'Applying simulated reveal…':'Waiting for Adena signature…');
    try{
      const tx=await protocol.callRealm({wallet,claim,secret,func:'Reveal',args:[String(claim.id),String(secret.vote),secret.saltHex]});
      setNotice(demo?'Simulated vote revealed locally.':`Transaction ${tx.hash.slice(0,12)}… sent. Checking reveal…`);
      await protocol.waitFor(async()=>{const now=await protocol.getVote(claim.id,wallet.address);return !!now?.revealed&&now.vote===secret.vote;});
      setSecret(null);setNotice(demo?'Demo vote revealed.':'Vote revealed and confirmed on-chain.');onSuccess();
    }catch{setError('Reveal was not confirmed. Check the vote status before trying again.');setNotice('');}
    finally{setBusy(false);}
  }
  return <section className="protocol-action"><div className="section-label">Participation</div><h2>Reveal your vote</h2><p>Import your saved secret before the phase closes. Its chain, statement, wallet, and commitment are checked locally before you sign.</p>
    <label className="form-field file-input"><span>Backup JSON · encrypted v2 or legacy v1</span>
      <input type="file" accept=".json,application/json" disabled={busy||opening}
        onChange={event=>{ void load(event.target.files?.[0]); event.target.value=''; }}/>
    </label>
    {encrypted && <>
      <label className="form-field"><span>Backup passphrase</span>
        <input type="password" ref={password} autoComplete="off" spellCheck={false} maxLength={256} disabled={opening}/>
      </label>
      <button type="button" className="line-button" disabled={opening} onClick={()=>void load(undefined,true)}>
        {opening?'Checking…':'Unlock backup'}
      </button>
    </>}
    {legacy && <p role="status">Unencrypted v1 backup. Anyone with a copy can read your vote and salt. Keep it private.</p>}
    {secret&&<p className="message">CHOICE VERIFIED / {secret.vote?'TRUE':'FALSE'} / MATCHES ON-CHAIN HASH</p>}
    <button type="button" className="primary-action" disabled={!secret||busy} onClick={()=>void reveal()}>{busy?'Revealing…':'Reveal vote'}</button>
    {notice&&<p className="message">{notice}</p>}{error&&<p className="message error" role="alert">{error}</p>}
  </section>;
}
