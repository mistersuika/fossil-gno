import './local-profile.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { callRealm } from '../src/lib/wallet.ts';
import { list } from '../src/lib/rpc.ts';
import { fixture, prepare, money, num, str, bool, wallet, address } from './h1-fixture.mjs';

async function blocked(state, action) {
  const error = await action().then(() => null, e => e);
  assert.equal(state.calls.length, 0, 'signature requested for unverified context');
  assert.match(error?.message ?? '', /Invalid|inconsistent|changed|unverified|Unexpected/i);
}

for (const [label, change] of Object.entries({
  'wrong claim id': s => s.fields[0]=num(2),
  'wrong chain': s => s.fields[8]=str('other'),
  'wrong realm': s => s.type='gno.land/r/example/other.Claim',
  'wrong node network': s => s.chain='other',
  'zero stake': s => s.fields[14]=money(0),
  'negative stake': s => s.fields[14]=money(-1),
  'inconsistent pool': s => s.fields[15]=money(1),
  'inconsistent ledger': s => s.ledger[0]=money(2),
  'inconsistent deadlines': s => s.fields[7]=s.fields[6],
  'inconsistent phase': s => s.phase='REVEAL',
  'malformed text': s => s.fields[2]={V:{value:42}},
  'missing counter': s => s.fields[10]=null,
  'wrong numeric type': s => s.fields[14]=num(2000000),
  'impossible votes': s => s.fields[10]=num(2),
  'duplicate vote': s => s.vote=record('0'.repeat(64)),
  'bad schema': s => s.fields.pop(),
})) test('H1 '+label, async t => {
  const s = fixture(t);
  change(s);
  await blocked(s, async () => callRealm(await prepare()));
});

for (const [label, change] of Object.entries({
  'new stake and pool': s => {
    s.fields[14]=s.fields[15]=money(100);
    s.ledger=[money(100),money(0),money(100)];
  },
  'different title': s => s.fields[2]=str('Different'),
  'different amount sent': (_,tx) => tx.send=10n,
  'different ID argument': (_,tx) => tx.args[0]='2',
  'different commitment': (_,tx) => tx.args[1]='0'.repeat(64),
})) test('H1 after preparation: '+label, async t => {
  const s = fixture(t), tx = await prepare();
  change(s,tx);
  await blocked(s, () => callRealm(tx));
});

test('H1 valid local detail, list and exact message', async t => {
  const s=fixture(t), tx=await prepare();
  assert.equal(tx.claim.title,'Example');
  assert.deepEqual(await list(0,1),[tx.claim]);
  await callRealm(tx);
  assert.deepEqual(s.calls,[{messages:[{type:'/vm.m_call',value:{
    caller:tx.wallet.address,send:'2000000ugnot',pkg_path:'gno.land/r/suika/fossil/v1',
    func:'Commit',args:['1',tx.secret.commitment],
  }}]}]);
});

function moveTo(s, phase) {
  const end = Math.floor(Date.now()/1000) - (phase==='REVEAL' ? 60 : 172860);
  s.phase=phase;
  if (phase !== 'PENDING_RESULT') s.fields[1]=address(wallet.address);
  s.fields[5]=money(end-259200);
  s.fields[6]=money(end);
  s.fields[7]=money(end+172800);
  if (phase==='RESOLVED') {
    s.fields[12]=str('RESOLVED');
    s.fields[13]=str('CANCELLED');
  }
}
function record(hash) {
  return [{T:{ID:'gno.land/r/suika/fossil/v1.VoteRecord'},V:{Fields:[str(hash),bool(0),bool(0),bool(0)]}},bool(1)];
}
for (const func of ['Submit','Reveal','Resolve','ClaimReward']) {
  for (const valid of [false,true]) test('H1 '+func+(valid?' valid':' inconsistent'), async t => {
    const s=fixture(t);
    if (func!=='Submit') moveTo(s, {Reveal:'REVEAL',Resolve:'PENDING_RESULT',ClaimReward:'RESOLVED'}[func]);
    const tx=await prepare();
    tx.func=func;
    const {secret}=tx;
    tx.args=['1'];
    delete tx.send;
    if (func==='Submit') {
      s.count=num(valid?0:1);
      tx.args.push('Example','Context','Science',secret.commitment,'2000000');
      tx.send=2000000n;
      tx.submission = {title:'Example',description:'Context',category:'Science',amount:2000000n};
      delete tx.claim;
    } else if (func==='Reveal') {
      tx.args.push('true',secret.saltHex);
      s.vote=record(valid?secret.commitment:'0'.repeat(64));
    } else if (func==='Resolve') {
      if (!valid) s.phase='COMMIT';
    } else {
      s.vote=record(secret.commitment);
      tx.payout=valid?2000000n:1n;
    }
    if (!valid) return blocked(s,()=>callRealm(tx));
    await callRealm(tx);
    assert.equal(s.calls.length,1);
    const msg=s.calls[0].messages[0].value;
    assert.equal(msg.func,func);
    assert.deepEqual(msg.args,tx.args);
    assert.equal(msg.send,func==='Submit'?'2000000ugnot':'');
  });
}

test('H1 deadline crossed while reading the wallet', async t => {
  const s = fixture(t), tx = await prepare();
  const clock = t.mock.method(Date, 'now', Date.now);
  globalThis.window.adena.GetAccount = async () => {
    clock.mock.mockImplementation(() => tx.claim.commitEnd * 1000);
    return { status:'success', code:0, data:tx.wallet };
  };
  await blocked(s,()=>callRealm(tx));
});

test('H1 typed Gno zero values can omit their payload', async t => {
  const s = fixture(t);
  for (const i of [10,11,16,17,18,19,20]) delete s.fields[i].N;
  for (const i of [13,21]) delete s.fields[i].V;
  delete s.vote[1].N;
  await callRealm(await prepare());
  assert.equal(s.calls.length,1);
});

test('H1 wrong list position cannot enter the profile', async t => {
  const s = fixture(t);
  await blocked(s,async () => {
    const [claim] = await list(1,1);
    await callRealm({...await prepare(), claim});
  });
});

test('H1 RPC changing after display cannot substitute another reveal phase', async t => {
  const s=fixture(t);
  moveTo(s,'REVEAL');
  const tx=await prepare();
  s.phase='COMMIT';
  s.vote=record(tx.secret.commitment);
  await blocked(s,()=>callRealm({...tx,func:'Reveal',send:undefined,args:['1','true',tx.secret.saltHex]}));
});

test('H1 refund contradicts a revealed vote', async t => {
  const s = fixture(t);
  moveTo(s,'RESOLVED');
  const tx = await prepare();
  s.vote = record(tx.secret.commitment);
  s.vote[0].V.Fields[1] = bool(1);
  await blocked(s,()=>callRealm({...tx,func:'ClaimReward',send:undefined,args:['1'],payout:tx.claim.stake}));
});

test('H1 valid tie remains readable and payable', async t => {
  const s = fixture(t);
  moveTo(s,'RESOLVED');
  s.fields.splice(9,10,num(2),num(1),num(1),str('RESOLVED'),str('TIE'),
    money(2000000),money(4000000),num(2),money(0),money(2000000));
  s.ledger=[money(4000000),money(0),money(4000000)];
  const tx = await prepare();
  s.vote = record(tx.secret.commitment);
  s.vote[0].V.Fields[1] = s.vote[0].V.Fields[2] = bool(1);
  await callRealm({...tx,func:'ClaimReward',send:undefined,args:['1'],payout:tx.claim.stake});
  assert.equal(s.calls.length,1);
});

for (const func of ['Submit','Commit']) test('V1 rejects 1.999999 GNOT before Adena '+func, async t => {
  const s=fixture(t,1999999), tx=await prepare();
  if(func==='Submit'){
    s.count=num(0);
    tx.func=func;
    delete tx.claim;
    tx.submission={title:'Example',description:'Context',category:'Science',amount:tx.send};
    tx.args=['1','Example','Context','Science',tx.secret.commitment,String(tx.send)];
  }
  await blocked(s,()=>callRealm(tx));
});

test('V1 budget is separate from the minimum stake',async()=>{
  const {parseStake}=await import('../src/lib/amount.ts');
  assert.throws(()=>parseStake('1.999999'),/2 GNOT/);
  assert.equal(parseStake('2'),2000000n);
  assert.equal(parseStake('2.000001'),2000001n);
});
