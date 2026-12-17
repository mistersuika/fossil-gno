import './local-profile.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fixture, prepare, bool, str, wallet } from './h1-fixture.mjs';
import { config, localEndpoint } from '../src/lib/config.ts';
import { relay } from '../src/lib/localProxy.ts';
import { boundedJson } from '../src/lib/transport.ts';
import { receipt, status, count, list, phase } from '../src/lib/rpc.ts';
import { trackedCall, pendingFor, checkPending } from '../src/lib/transactions.ts';
import { withdrawBatch } from '../src/lib/rewardBatch.ts';

const json = result => Response.json({jsonrpc:'2.0',id:1,result});
const tx = btoa('test bytes');
const hash = createHash('sha256').update('test bytes').digest('base64');
const result = {hash,height:'123',tx,tx_result:{ResponseBase:{Error:null}}};
const origin = 'http://localhost:3000';
const query = expression => ({id:1,jsonrpc:'2.0',method:'abci_query',params:{path:'vm/qeval_json',data:btoa(config.realm+'.'+expression)}});
function post(body,headers={},path='/rpc') {
  return relay(new Request(origin+path,{method:'POST',headers:{host:'localhost:3000',origin,'content-type':'application/json',...headers},body:JSON.stringify(body)}));
}

test('M2 only pinned, rebuilt reads, no cookies or redirects',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,init)=>{calls.push({url,init});return json({});});
  for (const expression of ['Count()','List(0,50)','Get(1)','Phase(1)','Accounting(1)','GetVote(1,"'+wallet.address+'")']) {
    const body=query(expression);
    assert.equal((await post({...body,extra:'ignored'},{cookie:'test'})).status,200);
    const {url,init}=calls.at(-1);
    assert.equal(url,localEndpoint);
    assert.equal(init.redirect,'error');
    assert.equal(init.credentials,'omit');
    assert.deepEqual(JSON.parse(init.body),body);
    assert.equal(init.headers.cookie,undefined);
  }
  assert.equal((await post({id:1,jsonrpc:'2.0',method:'tx',params:{hash}})).status,200);
  assert.equal((await relay(new Request(origin+'/rpc/status',{headers:{host:'localhost:3000'}}))).status,200);
  assert.equal(calls.at(-1).url,localEndpoint+'/status');
});
test('M2 deny unsupported reads, writes, oversized body, host and origin before fetch',async t=>{
  const spy=t.mock.method(globalThis,'fetch',async()=>json({}));
  const q=query('Count()');
  for(const args of [[{...q,method:'broadcast_tx_commit'}],[[q]],[query('List(0,51)')],[query('Get(0)')],
    [query('Resolve(1)')],[query('Count() ')],[{...q,params:{...q.params,data:btoa('other.Count()')}}],
    [q,{origin:'https://example.invalid'}],[q,{origin:''}],[q,{host:'example.invalid'}],[q,{},'/rpc/status'],
    [q,{},'/rpc?a=1'],[q,{'content-type':'text/plain'}],[{...q,padding:'x'.repeat(4100)}]]) {
    assert.ok((await post(...args)).status>=400);
  }
  assert.equal(spy.mock.callCount(),0);
});
test('L1 incremental limit, declared length, UTF-8 and timeout',async()=>{
  for (const input of [new Response('{}',{headers:{'content-length':'100'}}),new Response(new Uint8Array([123,34,255,34,58,49,125])),
    new Response(new ReadableStream({start(c){c.enqueue(Buffer.from('{"a":'));c.enqueue(Buffer.from('1234}'));}}))])
    await assert.rejects(boundedJson(input,8,new AbortController().signal));
  const stop=new AbortController();
  const pending=boundedJson(new Response(new ReadableStream()),100,stop.signal);
  stop.abort();
  await assert.rejects(pending);
});
test('L1 opaque errors, unexpected ID, malformed payloads and phase',async t=>{
  const state=fixture(t);
  state.phase='unexpected';
  await assert.rejects(phase(1));
  assert.equal((await list(0,1)).length,1);
  for (const body of [{jsonrpc:'2.0',id:2,result:{}},{error:{message:'untrusted'}},
    {jsonrpc:'2.0',id:1,result:{response:{ResponseBase:{Error:{},Log:'untrusted'}}}},
    {jsonrpc:'2.0',id:1,result:{response:{ResponseBase:{Data:btoa('untrusted')}}}}]) {
    globalThis.fetch=async()=>Response.json(body);
    await assert.rejects(count(),e=>!e.message.includes('untrusted'));
  }
  globalThis.fetch=async()=>json({node_info:{network:'a'.repeat(128)},sync_info:{latest_block_height:'123'}});
  await assert.rejects(status());
});

test('M1 receipt verifies bytes, height, hash and execution',async t=>{
  const spy=t.mock.method(globalThis,'fetch',async()=>json(result));
  assert.equal(await receipt(Buffer.from(hash,'base64').toString('hex'),123),'included');
  assert.equal(JSON.parse(spy.mock.calls[0].arguments[1].body).params.hash,hash);
  for(const change of [{tx:btoa('wrong')},{height:'0'},{height:'124'},{tx_result:{ResponseBase:{}}},{hash:'wrong'},{tx_result:{}},{tx_result:{ResponseBase:{Error:false}}}]) {
    globalThis.fetch=async()=>json({...result,...change});
    await assert.rejects(receipt(hash,123));
  }
  globalThis.fetch=async()=>json({...result,tx_result:{ResponseBase:{Error:{'@type':'test'}}}});
  assert.equal(await receipt(hash,123),'failed');
});

async function setup(t) {
  const state=fixture(t);
  const storage=new Map();
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    get length(){return storage.size;},key:i=>[...storage.keys()][i],getItem:k=>storage.get(k)??null,
    setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k),
  }});
  t.after(()=>{if(old) Object.defineProperty(globalThis,'localStorage',old); else delete globalThis.localStorage;});
  window.dispatchEvent=()=>true;
  const input=await prepare();
  const rpc=globalThis.fetch;
  globalThis.fetch=async(url,init)=>init?.body && JSON.parse(init.body).method==='tx'?json(result):rpc(url,init);
  function confirm(){state.vote=[{T:{ID:config.realm+'.VoteRecord'},V:{Fields:[str(input.secret.commitment),bool(0),bool(0),bool(0)]}},bool(1)];}
  return {state,storage,input,confirm};
}
test('M1 double click, single dispatch and receipt plus matching state',async t=>{
  const {state,input,storage,confirm}=await setup(t);
  window.adena.DoContract=async msg=>{
    assert.equal(storage.size,1);
    state.calls.push(msg); confirm();
    return {status:'success',code:0,data:{hash}};
  };
  const responses=await Promise.allSettled([trackedCall(input),trackedCall(input)]);
  assert.equal(responses.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(state.calls.length,1);
  assert.equal(storage.size,0);
});
test('M1 lost response survives reload, no secrets, late state only, no resend',async t=>{
  const {state,input,storage,confirm}=await setup(t);
  window.adena.DoContract=async msg=>{state.calls.push(msg);throw Error('interrupted');};
  await assert.rejects(trackedCall(input),/Outcome unknown/);
  const fresh=await import('../src/lib/transactions.ts?reload');
  const [record]=fresh.pendingFor(wallet.address);
  assert.deepEqual(record,{func:'Commit',id:1,hash:'',commitment:input.secret.commitment});
  await assert.rejects(fresh.trackedCall(input));
  await assert.rejects(fresh.checkPending(wallet.address,record));
  confirm();
  assert.match(await fresh.checkPending(wallet.address,record),/hash unavailable/);
  assert.equal(storage.size,0);
  assert.equal(state.calls.length,1);
});
test('M1 refusal releases reservation, cancellation and unavailable storage prevent dispatch',async t=>{
  const {input,storage,state}=await setup(t);
  window.adena.DoContract=async msg=>{state.calls.push(msg);return {status:'failure',code:4000,type:'SIGN_REJECTED'};};
  await assert.rejects(trackedCall(input),/declined/);
  assert.equal(storage.size,0);
  await assert.rejects(trackedCall(input,AbortSignal.abort()));
  localStorage.setItem=()=>{throw Error('quota');};
  await assert.rejects(trackedCall(input));
  assert.equal(state.calls.length,1);
});
test('M1 indexed transaction without expected vote remains pending',async t=>{
  const {storage,input,confirm}=await setup(t);
  storage.set(['fossil-tx-v1','dev',config.realm,wallet.address,'Commit',1].join(':'),
    JSON.stringify({func:'Commit',id:1,hash,commitment:input.secret.commitment}));
  const [record]=pendingFor(wallet.address);
  await assert.rejects(checkPending(wallet.address,record));
  assert.equal(storage.size,1);
  confirm();
  assert.match(await checkPending(wallet.address,record),/confirmed/);
});
for (const mode of ['success','decline','missing','close']) test('M1 serial payouts '+mode,async()=>{
  const controller=new AbortController(), calls=[], paid=[];
  const entries=[1,1,2,3].map(id=>({claim:{id,status:'RESOLVED',result:'CANCELLED',stake:1n},vote:{commitment:'x',claimed:false}}));
  const adapter={
    now:()=>0,getClaim:async id=>entries.find(e=>e.claim.id===id).claim,
    getVote:async id=>mode==='missing'&&id===2?null:{commitment:'x',claimed:calls.includes(id)},
    callRealm:async ({claim:{id}})=>{
      calls.push(id);
      if(id===2 && mode==='decline') throw Error('declined');
      if(id===2 && mode==='close') controller.abort();
    },
    waitFor:async check=>assert.ok(await check()),
  };
  const batch=withdrawBatch(adapter,wallet,entries,controller.signal,()=>{},id=>paid.push(id));
  if(mode==='success') await batch; else await assert.rejects(batch);
  assert.deepEqual(calls,mode==='success'?[1,2,3]:mode==='missing'?[1]:[1,2]);
  assert.deepEqual(paid,mode==='success'?[1,2,3]:[1]);
});
