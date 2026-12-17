import './local-profile.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fixture, prepare, wallet, num } from './h1-fixture.mjs';
import * as api from '../src/lib/wallet.ts';

const ok = data => ({status:'success',code:0,data});
const other = 'g105zwf7j6zejv3rgu3luyfelq4q7w4sphgtqde3';
const rpc = 'http://127.0.0.1:26657';
const network = {chainId:'dev',rpcUrl:rpc};
async function blocked(s, fn) {
  const err = await fn().then(()=>null,e=>e);
  assert.equal(s.calls.length,0,'unexpected DoContract');
  assert.ok(err instanceof Error && !(err instanceof TypeError),'expected an explicit rejection');
}

for (const [label, change] of Object.entries({
  'invalid address checksum': a => a.GetAccount=async()=>ok({...wallet,address:wallet.address.slice(0,-1)+'q'}),
  'account chain missing': a => a.GetAccount=async()=>ok({address:wallet.address}),
  'account and network disagree': a => a.GetAccount=async()=>ok({...wallet,chainId:'onyx-1'}),
  'network unavailable': a => delete a.GetNetwork,
  'network failed': a => a.GetNetwork=async()=>({status:'failure',code:1000}),
  'network threw': a => a.GetNetwork=async()=>{throw Error('offline')},
  'network chain missing': a => a.GetNetwork=async()=>ok({rpcUrl:rpc}),
  'unknown RPC': a => a.GetNetwork=async()=>ok({...network,rpcUrl:rpc+'/other'}),
  'RPC absent': a => a.GetNetwork=async()=>ok({chainId:'dev'}),
  'ambiguous connection error': a => a.AddEstablish=async()=>({status:'failure',code:4000,type:'ALREADY_CONNECTED'}),
  'embedded preview': () => window.top={},
  'public origin with local build': () => window.location=new URL('https://example.invalid'),
})) test('H2 '+label,async t=>{
  const s=fixture(t);
  change(window.adena);
  await blocked(s,async()=>api.callRealm(await prepare()));
});

for (const [label,change] of Object.entries({
  'changed account': a=>a.GetAccount=async()=>ok({...wallet,address:other}),
  'changed network': a=>a.GetNetwork=async()=>ok({...network,chainId:'gnoland-1'}),
  'same chain different RPC': a=>a.GetNetwork=async()=>ok({...network,rpcUrl:'http://127.0.0.1:26658'}),
  'provider replaced': a=>window.adena={...a},
  'account changes during verification': a=>{
    let n=0;
    a.GetAccount=async()=>ok(++n===1?wallet:{...wallet,address:other});
  },
  'network changes during verification': a=>{
    let n=0;
    a.GetNetwork=async()=>ok(++n===1?network:{...network,chainId:'onyx-1'});
  },
  'disconnected session': ()=>api.disconnectWallet?.(),
  'wallet state copied': (_,tx)=>tx.wallet={...tx.wallet},
  'unexpected function': (_,tx)=>tx.func='Unknown',
  'unexpected fee override': (_,tx)=>tx.gasFee=1,
  'network override': (_,tx)=>tx.networkInfo=network,
  'malformed argument': (_,tx)=>tx.args[1]=[tx.args[1]],
  'different stake': (_,tx)=>tx.send+=1n,
  'unexpected realm': (_,tx)=>{ tx.secret={...tx.secret,realm:tx.secret.realm+'x'}; },
  'changed argument in flight': (a,tx)=>a.GetAccount=async()=>{tx.args[0]='2';return ok(wallet)},
})) test('H2 '+label,async t=>{
  const s=fixture(t), tx=await prepare();
  change(window.adena,tx);
  await blocked(s,()=>api.callRealm(tx));
});

for(const field of ['title','amount','numeric send']) test('H2 Submit '+field,async t=>{
  const s=fixture(t), tx=await prepare();
  s.count=num(0);
  tx.func='Submit';
  delete tx.claim;
  tx.submission={title:'Example',description:'Context',category:'Science',amount:tx.send};
  if(field==='amount') tx.send=10n;
  if(field==='numeric send') tx.send=Number(tx.send);
  tx.args=['1',field==='title'?'Changed':'Example','Context','Science',tx.secret.commitment,String(tx.send)];
  await blocked(s,()=>api.callRealm(tx));
});

test('H2 approval refused once without retry',async t=>{
  const s=fixture(t), tx=await prepare();
  window.adena.DoContract=async msg=>{s.calls.push(msg);return {status:'failure',code:4000,type:'SIGN_REJECTED'}};
  await assert.rejects(api.callRealm(tx));
  assert.equal(s.calls.length,1);
});
test('H2 local exact allowlisted message only',async t=>{
  const s=fixture(t), tx=await prepare();
  await api.callRealm(tx);
  assert.deepEqual(s.calls,[{messages:[{type:'/vm.m_call',value:{
    caller:wallet.address,send:'2000000ugnot',pkg_path:'gno.land/r/suika/fossil/v1',func:'Commit',args:tx.args,
  }}]}]);
});

for (const [label, profile, overrides, expected] of [
  ['missing',undefined,{},false], ['invalid','unknown',{},false],
  ['mainnet','mainnet',{},false], ['onyx','onyx',{},false], ['preview','preview',{},false],
  ['mismatched realm','local',{NEXT_PUBLIC_GNO_REALM:'gno.land/r/unknown/v1'},false],
  ['blank chain','local',{NEXT_PUBLIC_GNO_CHAIN_ID:''},false],
  ['mismatched network','local',{NEXT_PUBLIC_GNO_CHAIN_ID:'gnoland-1'},false],
  ['public with dev ID','mainnet',{NEXT_PUBLIC_GNO_CHAIN_ID:'dev'},false],
  ['local', 'local',{},true],
]) test('H2 profile '+label,()=>{
  const script=`
    import {isLocalConfiguration,config} from './src/lib/config.ts';
    import {callRealm} from './src/lib/wallet.ts';
    let calls=0;
    const {connectWallet}=await import('./src/lib/wallet.ts');
    const {makeSecret}=await import('./src/lib/commitment.ts');
    const ok=data=>({status:'success',code:0,data});
    const account={address:'${wallet.address}',chainId:'dev'};
    globalThis.window={location:new URL('http://127.0.0.1:3000'),adena:{
      AddEstablish:async()=>ok({}),GetAccount:async()=>ok(account),
      GetNetwork:async()=>ok({chainId:'dev',rpcUrl:'${rpc}'}),
      DoContract:async()=>{calls++;return ok({hash:'A'.repeat(43)+'='})},
    }};
    window.top=window;
    const Data=Buffer.from(JSON.stringify({results:[{T:{value:'65536'}}]})).toString('base64');
    globalThis.fetch=async url=>Response.json({jsonrpc:'2.0',id:1,result:url.endsWith('/status')?
      {node_info:{network:'dev'},sync_info:{latest_block_height:'123'}}:{response:{ResponseBase:{Data}}}});
    try {
      const wallet=await connectWallet();
      const secret=await makeSecret({...account,realm:config.realm,claimId:'1',vote:true});
      const {confirmBackup,encryptBackup}=await import('./src/lib/backup.ts');
      const pass=crypto.randomUUID();
      await confirmBackup(await encryptBackup(secret,pass),pass,secret);
      const submission={title:'Example',description:'Context',category:'Science',amount:2000000n};
      await callRealm({wallet,func:'Submit',secret,submission,send:2000000n,
        args:['1','Example','Context','Science',secret.commitment,'2000000']});
    } catch {}
    console.log(JSON.stringify([isLocalConfiguration(),calls,config.chainId]));
  `;
  const env={...overrides,NEXT_PUBLIC_FOSSIL_PROFILE:profile};
  const r=spawnSync(process.execPath,['--experimental-strip-types','--input-type=module','-e',script],{env,encoding:'utf8'});
  assert.equal(r.status,0);
  const [allowed,calls,chain]=JSON.parse(r.stdout);
  assert.equal(calls,expected?1:0);
  assert.equal(allowed,expected);
  if(label==='mainnet') assert.equal(chain,'gnoland-1');
  if(label==='onyx') assert.equal(chain,'onyx-1');
});

for (const [label,reply] of Object.entries({
  'interrupted approval':async()=>{throw Error('interrupted')},
  'failed execution':async()=>ok({hash:'A'.repeat(43)+'=',deliverTx:{code:1}}),
  'invalid hash':async()=>ok({hash:'bad'}),
  'ambiguous success':async()=>ok({hash:'A'.repeat(43)+'=',error:{message:'failure'}}),
})) test('H2 '+label+' never retried',async t=>{
  const s=fixture(t);
  window.adena.DoContract=async msg=>{s.calls.push(msg);return reply()};
  await assert.rejects(api.callRealm(await prepare()));
  assert.equal(s.calls.length,1);
});

for (const [label, change] of Object.entries({
  'route changed during preparation': () => { window.location.pathname='/event/2'; },
  'disconnect during read': () => { api.disconnectWallet?.(); },
  'provider changed during read': () => { window.adena={...window.adena}; },
  'account response carries an error': () => ({error:'locked'}),
  'account marked inactive': () => ({status:'IN_ACTIVE'}),
  'synthetic session identity differs from master': () => ({sessionAddress:other}),
})) test('H2 '+label,async t=>{
  const s=fixture(t), tx=await prepare();
  window.adena.GetAccount=async()=>ok({...wallet,...change()});
  await blocked(s,()=>api.callRealm(tx));
});

test('H2 concurrent sends: no second request reaches the wallet', async t=>{
  const s=fixture(t), tx=await prepare();
  const results=await Promise.allSettled([api.callRealm(tx),api.callRealm(tx)]);
  assert.equal(s.calls.length,1);
  assert.deepEqual(results.map(r=>r.status),['fulfilled','rejected']);
});
