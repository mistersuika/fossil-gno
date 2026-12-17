import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NEXT_PUBLIC_FOSSIL_PROFILE = 'mainnet';
const {config} = await import('../src/lib/config.ts');
const {getVote} = await import('../src/lib/rpc.ts');
const {callRealm} = await import('../src/lib/wallet.ts');
const {trackedCall} = await import('../src/lib/transactions.ts');
const address = 'g1xng0aea0kw87vcppm8r4dw0qydg0sxwu577ph7';

test('mainnet reads compact votes only with matching archive context', async t => {
  assert.equal(config.chainId, 'gnoland-1');
  assert.equal(config.rpc, 'https://rpc.gno.land:443');
  assert.equal(config.realm, 'gno.land/r/'+address+'/fossil/v1');
  const yes = {T:{value:'4'}, N:'AQAAAAAAAAA='};
  const vote = {T:{ID:config.realm+'.VoteRecord'},V:{Fields:[{T:{value:'16'}},yes,yes,{T:{value:'4'}}]}};
  const Data = Buffer.from(JSON.stringify({results:[vote,yes]})).toString('base64');
  t.mock.method(globalThis,'fetch',async()=>Response.json({jsonrpc:'2.0',id:1,result:{response:{ResponseBase:{Data}}}}));
  const claim = {id:1, proposer:address, chainId:config.chainId, commitEnd:1, revealEnd:2,status:'RESOLVED',votesTrue:1};
  assert.equal((await getVote(1,address,claim)).vote,true);
  for (const bad of [{id:2},{chainId:'onyx-1'},{votesTrue:0}])
    await assert.rejects(getVote(1,address,{...claim,...bad}));
});

test('mainnet refuses every operation before reaching a wallet',async()=>{
  for (const func of ['Submit','Commit','Reveal','Resolve','ClaimReward']) {
    const input={func,wallet:{address,chainId:config.chainId},args:['1']};
    await assert.rejects(callRealm(input),/Invalid network/);
    await assert.rejects(trackedCall(input),/Local transaction locking unavailable/);
  }
});

test('Adena mainnet accepts only pinned HTTPS roots and never signs', async t => {
  const {connectWallet,readWallet,disconnectWallet}=await import('../src/lib/wallet.ts');
  const ok=data=>({status:'success',code:0,data});
  const chainId='gnoland-1';
  let rpcUrl, networkId=chainId, calls=0;
  globalThis.window={location:new URL('http://127.0.0.1:3000'),adena:{
    AddEstablish:async()=>ok({}),
    GetAccount:async()=>ok({address,chainId}),
    GetNetwork:async()=>ok({chainId:networkId,rpcUrl}),
    DoContract:async()=>{calls++},
  }};
  window.top=window;
  t.after(()=>{disconnectWallet(); delete globalThis.window; assert.equal(calls,0)});
  for (rpcUrl of ['https://rpc.onbloc.xyz:443','https://rpc.onbloc.xyz/', 'https://rpc.gno.land','https://rpc.gno.land/','https://rpc.gno.land:443','https://rpc.gno.land:443/','HTTPS://RPC.GNO.LAND/']) {
    const wallet=await connectWallet();
    assert.equal(await readWallet(),wallet);
    await assert.rejects(callRealm({wallet,func:'Resolve',args:['1']}),/Invalid network/);
  }
  rpcUrl='https://rpc.gno.land:444';
  await assert.rejects(readWallet(),/Unverified Adena RPC/);
  for (rpcUrl of [undefined,{},'http://rpc.onbloc.xyz','https://rpc.onbloc.xyz:444','https://rpc.onbloc.xyz.evil.invalid','https://rpc.onbloc.xyz/?x','http://rpc.gno.land','https://rpc.gno.land:444','https://rpc.gno.land.example.org',
    'https://rpc.gno.land@evil.invalid','https://user@rpc.gno.land','https://rpc.gno.land/path',
    'https://rpc.gno.land/../','https://rpc.gno.land?','https://rpc.gno.land/#','https://rpc.gno.land//',
    'https://rpc.gno.land\n','https://rpc.onyx.testnets.gno.land:443']) {
    await assert.rejects(connectWallet(),/Unverified Adena RPC/);
  }
  rpcUrl='https://rpc.gno.land';
  networkId='onyx-1';
  await assert.rejects(connectWallet(),/Inconsistent Adena network/);
});
