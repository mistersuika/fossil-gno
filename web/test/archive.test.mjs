import './local-profile.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { address, bool, fixture, money, num, prepare, str, wallet } from './h1-fixture.mjs';
import { commitment } from '../src/lib/commitment.ts';
import { config } from '../src/lib/config.ts';
import { getVote, getClaim } from '../src/lib/rpc.ts';
import { callRealm } from '../src/lib/wallet.ts';
import { publicPosition } from '../src/lib/stratum.ts';
import { matchesArchive } from '../src/lib/archiveReceipt.ts';
import { withdrawBatch } from '../src/lib/rewardBatch.ts';
import { personalActions, personalStake } from '../src/lib/personalActivity.ts';

// Unsigned Gno v1.9.0 amino.MustMarshal(std.Tx{Msgs: []std.Msg{msg}}) fixtures.
const vectors = {
  "Reveal": "CqgBCgovdm0ubV9jYWxsEpkBCihnMWpnOG10dXR1OWtoaGZ3YzRueG11aGNwZnRmMHBhamRoZnZzcWY1Ihpnbm8ubGFuZC9yL3N1aWthL2Zvc3NpbC92MSoGUmV2ZWFsMgExMgR0cnVlMkBhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFh",
  "ClaimReward": "CmQKCi92bS5tX2NhbGwSVgooZzFqZzhtdHV0dTlraGhmd2M0bnhtdWhjcGZ0ZjBwYWpkaGZ2c3FmNSIaZ25vLmxhbmQvci9zdWlrYS9mb3NzaWwvdjEqC0NsYWltUmV3YXJkMgEx",
  "Submit": "CtQBCgovdm0ubV9jYWxsEsUBCihnMWpnOG10dXR1OWtoaGZ3YzRueG11aGNwZnRmMHBhamRoZnZzcWY1EgwxMjUwMDAwdWdub3QiGmduby5sYW5kL3Ivc3Vpa2EvZm9zc2lsL3YxKgZTdWJtaXQyATEyB0V4YW1wbGUyB0NvbnRleHQyB1NjaWVuY2UyQGJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmIyBzEyNTAwMDA=",
  "Commit": "CrABCgovdm0ubV9jYWxsEqEBCihnMWpnOG10dXR1OWtoaGZ3YzRueG11aGNwZnRmMHBhamRoZnZzcWY1EgwxMjUwMDAwdWdub3QiGmduby5sYW5kL3Ivc3Vpa2EvZm9zc2lsL3YxKgZDb21taXQyATEyQGJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmI="
};
function record(s, revealed, choice, paid=false, digest='') {
  const field=str(digest);
  if (!digest) delete field.V;
  s.vote=[{T:{ID:config.realm+'.VoteRecord'},V:{Fields:[field,bool(+revealed),bool(+choice),bool(+paid)]}},bool(1)];
}
function archive(t, result='TRUE') {
  const s=fixture(t,1250000), f=s.fields, end=Math.floor(Date.now()/1000)-172860;
  f[1]=address(wallet.address);
  f[5]=money(end-259200); f[6]=money(end); f[7]=money(end+172800);
  s.phase='RESOLVED'; f[12]=str(s.phase); f[13]=str(result);
  if (result!=='CANCELLED') {
    f[result==='TRUE'?10:11]=num(1); f[16]=num(1); f[18]=money(1250000);
  }
  record(s,result!=='CANCELLED',result==='TRUE');
  return s;
}
for(const side of ['TRUE','FALSE']) test('STRATUM and payment after '+side,async t=>{
  const s=archive(t,side);
  const {claim,wallet}=await prepare();
  const vote=await getVote(1,wallet.address,claim);
  const rows=[{claim,vote}];
  assert.equal(publicPosition(rows[0]),side);
  assert.equal(personalActions(rows,Date.now()/1000).rewards.length,1);
  assert.equal(personalStake(rows,wallet.address).available,1250000n);
  await callRealm({wallet,func:'ClaimReward',claim,args:['1'],payout:claim.stake});
  assert.equal(s.calls.length,1);
});
test('STRATUM distinguishes an archived absence from FALSE and a missing record',async t=>{
  const s=archive(t);
  s.fields[9]=num(2); s.fields[15]=s.fields[18]=money(2462500);
  s.fields[17]=money(1212500); s.fields[19]=money(37500);
  record(s,false,false);
  const claim=await getClaim(1),vote=await getVote(1,wallet.address,claim);
  assert.equal(publicPosition({claim,vote}),'Not publicly revealed');
  assert.equal(personalStake([{claim,vote}],wallet.address).commitments,1);
  assert.equal(personalActions([{claim,vote}],Date.now()/1000).rewards.length,0);
});
test('empty cancelled record only allowed after refund',async t=>{
  const s=archive(t,'CANCELLED');
  await assert.rejects(getVote(1,wallet.address));
  record(s,false,false,true);
  s.fields[15]=money(0);s.fields[20]=num(1);
  assert.equal((await getVote(1,wallet.address)).claimed,true);
  const {claim,wallet:connected}=await prepare();
  s.ledger=[money(1250000),money(1250000),money(0)];
  await assert.rejects(callRealm({wallet:connected,claim,func:'ClaimReward',args:['1'],payout:claim.stake}));
  assert.equal(s.calls.length,0);
});
test('missing active digest and forged archives block signing',async t=>{
  const s=fixture(t), tx=await prepare();
  for(const flags of [[false,false],[false,true],[true,true],[true,false,true]]) {
    record(s,...flags);
    await assert.rejects(getVote(1,wallet.address));
    await assert.rejects(callRealm(tx));
  }
  const end=Math.floor(Date.now()/1000)-60;
  s.fields[5]=money(end-259200);s.fields[6]=money(end);s.fields[7]=money(end+172800);
  s.fields[1]=address(wallet.address);s.phase='REVEAL';
  record(s,false,false);
  await assert.rejects(callRealm({wallet:tx.wallet,claim:await getClaim(1),func:'Reveal',secret:tx.secret,
    args:['1','true',tx.secret.saltHex]}));
  assert.equal(s.calls.length,0);
});
test('legacy revealed record remains readable, arbitrary digest rejected',async t=>{
  const s=archive(t);
  record(s,true,true,false,'a'.repeat(64));
  assert.equal((await getVote(1,wallet.address)).commitment,'a'.repeat(64));
  record(s,true,true,false,'short');
  await assert.rejects(getVote(1,wallet.address));
});
test('serial withdrawal blocks a changed archived choice even with two empty hashes',async()=>{
  const claim={id:1,status:'RESOLVED',result:'TIE',stake:1n,winnerPayout:1n};
  const vote={commitment:'',revealed:true,vote:true,claimed:false};
  let calls=0;
  const adapter={getClaim:async()=>claim,getVote:async()=>({...vote,vote:false}),callRealm:async()=>calls++,now:()=>1};
  await assert.rejects(withdrawBatch(adapter,wallet,[{claim,vote}],new AbortController().signal,()=>{},()=>{}));
  assert.equal(calls,0);
});
test('Gno 1.9 receipts bind the archived vote to its v1 commitment',async t=>{
  archive(t);
  const claim=await getClaim(1),v=await getVote(1,wallet.address);
  const digest=await commitment({...wallet,realm:config.realm,claimId:1n,vote:true,saltHex:'a'.repeat(64)});
  for(const [func,tx] of Object.entries(vectors)) {
    const bytes=atob(tx);
    const p={func,id:1,commitment:func==='Reveal'?digest:'b'.repeat(64)};
    const vote={...v,claimed:func==='ClaimReward'};
    assert.ok(await matchesArchive(bytes,wallet.address,claim,vote,p));
    for(const bad of [bytes.slice(0,-1),bytes+bytes,bytes.replace(config.realm,'x'.repeat(config.realm.length))])
      await assert.rejects(matchesArchive(bad,wallet.address,claim,vote,p));
    await assert.rejects(matchesArchive(bytes,'wrong',claim,vote,p));
    if(func==='Reveal'){
      await assert.rejects(matchesArchive(bytes,wallet.address,claim,{...vote,vote:false},p));
      assert.equal(await matchesArchive(bytes,wallet.address,claim,vote,{...p,commitment:'0'.repeat(64)}),false);
    }
  }
});
test('pending Reveal after reload needs a matching receipt, no secret or resend',async t=>{
  const s=archive(t);
  const {checkPending,pendingFor}=await import('../src/lib/transactions.ts');
  const rpc=globalThis.fetch;
  const tx=vectors.Reveal;
  const hash=createHash('sha256').update(Buffer.from(tx,'base64')).digest('base64');
  globalThis.fetch=async (url,init)=>init?.body && JSON.parse(init.body).method==='tx'
    ? Response.json({jsonrpc:'2.0',id:1,result:{tx,hash,height:'123',tx_result:{ResponseBase:{Error:null}}}})
    : rpc(url,init);
  const digest=await commitment({...wallet,realm:config.realm,claimId:1n,vote:true,saltHex:'a'.repeat(64)});
  const name=['fossil-tx-v1','dev',config.realm,wallet.address,'Reveal',1].join(':');
  let raw;
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    length:1,key:()=>name,getItem:()=>raw,removeItem:()=>{raw=null;},
  }});
  t.after(()=>{if(old) Object.defineProperty(globalThis,'localStorage',old); else delete globalThis.localStorage;});
  window.dispatchEvent=()=>true;
  for(const [h,c] of [['',digest],[hash,'0'.repeat(64)],[hash,digest]]) {
    raw=JSON.stringify({func:'Reveal',id:1,hash:h,commitment:c});
    const [item]=pendingFor(wallet.address);
    const check=checkPending(wallet.address,item);
    if(!h || c!==digest) {
      await assert.rejects(check,/Outcome unknown/);
      assert.ok(raw && !raw.includes('a'.repeat(64)));
    } else {
      assert.match(await check,/confirmed/);
      assert.equal(raw,null);
    }
  }
  assert.equal(s.calls.length,0);
});
