import './local-profile.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import * as protocol from '../src/lib/commitment.ts';
import { fixture, wallet } from './h1-fixture.mjs';
import { callRealm, connectWallet } from '../src/lib/wallet.ts';
import { getClaim } from '../src/lib/rpc.ts';

const pass = randomBytes(24).toString('base64');
const make = (vote=true) => protocol.makeSecret({vote,chainId:'dev',claimId:'1',
  address:wallet.address,realm:'gno.land/r/suika/fossil/v1'});
const prepared = await make();
const legacy = JSON.stringify(prepared);

// Run the same assertions against the actual legacy download / import on 400b9eb.
async function oldExport(secret) {
  let blob;
  const previous = [globalThis.document, URL.createObjectURL, globalThis.setTimeout];
  try {
    globalThis.document={body:{append(){}},createElement:()=>({click(){},remove(){}})};
    URL.createObjectURL=b=>{blob=b;return 'blob:fake'};
    globalThis.setTimeout=()=>0;
    protocol.downloadSecret(secret);
    return blob.text();
  } finally { [globalThis.document, URL.createObjectURL, globalThis.setTimeout]=previous; }
}
const api=existsSync(new URL('../src/lib/backup.ts',import.meta.url)) ? await import('../src/lib/backup.ts') : {
  encryptBackup:oldExport,
  async openBackup(raw,_,expected) {
    if(Buffer.byteLength(raw)>16384 || JSON.parse(raw).demoOnly) throw Error('rejected by RevealForm');
    const secret=await protocol.parseSecret(raw);
    protocol.validateSecretForReveal(secret,expected);
    return {secret,legacy:false};
  },
  confirmBackup:(raw,_,secret)=>protocol.verifyBackupCopy(raw,secret),
};
const {encryptBackup,openBackup,confirmBackup}=api;
const file=await encryptBackup(prepared,pass);
const header=JSON.parse(file);
const modify=changes=>JSON.stringify({...header,...changes});
const flip=text=> (text?.[0]==='A'?'B':'A')+(text?.slice(1)??'');
const reject=(raw,pw=pass,context=prepared)=>assert.rejects(openBackup(raw,pw,context));

test('H3 file contains only public envelope fields',()=>{
  assert.ok(!file.includes(prepared.saltHex) && !file.includes(pass) && !file.includes(prepared.address));
  assert.deepEqual(Object.keys(header).sort(),['cipher','ciphertext','demoOnly','format','iterations','iv','kdf','salt']);
  assert.equal(header.format,'fossil-backup-v2');
  assert.equal(header.iterations,600000);
  assert.equal(header.kdf,'PBKDF2-SHA256');
  assert.equal(header.cipher,'AES-256-GCM');
});
test('H3 export uses fresh KDF salt and IV',async()=>{
  const second=JSON.parse(await encryptBackup(prepared,pass));
  assert.ok(second.salt!==header.salt && second.iv!==header.iv && second.ciphertext!==header.ciphertext);
});
test('H3 equal file sizes for either vote',async()=>{
  assert.equal(file.length,(await encryptBackup(await make(false),pass)).length);
});
test('H3 backup round trip preserves exact v1 commitment and preimage',async()=>{
  const restored=await openBackup(file,pass,prepared);
  assert.ok(!restored.legacy && JSON.stringify(restored.secret)===legacy);
  assert.ok(await protocol.commitment({...restored.secret,claimId:1n})===prepared.commitment);
});
test('H3 wrong passphrase',()=>reject(file,pass+'!'));
test('H3 empty passphrase',()=>reject(file,''));
test('H3 weak passphrase cannot export',()=>assert.rejects(encryptBackup(prepared,'short')));
test('H3 unprotected historical v1 is labelled and readable',async()=>{
  const old=await openBackup(legacy,'',prepared);
  assert.ok(old.legacy && old.secret.commitment===prepared.commitment);
});
test('H3 invalid legacy salt',()=>reject(JSON.stringify({...prepared,saltHex:'00'})));
test('H3 altered legacy vote',()=>reject(JSON.stringify({...prepared,vote:false})));
test('H3 demo file refused outside preview',()=>reject(JSON.stringify({...prepared,demoOnly:true})));
test('H3 oversized file refused',()=>reject(legacy+' '.repeat(16384)));
test('H3 truncated file refused',()=>reject(file.slice(0,-5)));
for (const [field,value] of Object.entries({
  format:'other', cipher:'AES-CBC', iterations:2**31, kdf:'none',
  iv:flip(header.iv),salt:flip(header.salt),ciphertext:flip(header.ciphertext),demoOnly:true,extra:1,
})) test('H3 invalid or changed '+field,()=>reject(modify({[field]:value})));
for(const field of ['chainId','realm','claimId','address','commitment'])
  test('H3 refuses different '+field,()=>reject(file,pass,{...prepared,[field]:'different'}));

test('H3 new commitment cannot be confirmed with plaintext',async()=>{
  const secret=await make();
  await encryptBackup(secret,pass);
  await assert.rejects(confirmBackup(JSON.stringify(secret),pass,secret));
});
test('H3 confirmation requires latest file, matching passphrase and secret',async()=>{
  const secret=await make(), first=await encryptBackup(secret,pass), last=await encryptBackup(secret,pass);
  await assert.rejects(confirmBackup(first,pass,secret));
  await assert.rejects(confirmBackup(last,pass+'!',secret));
  await assert.rejects(confirmBackup(last,pass,prepared));
  await confirmBackup(last,pass,secret);
});
test('H3 malformed JSON does not echo private content',async()=>{
  const marker='X'+randomBytes(4).toString('hex');
  await assert.rejects(openBackup(marker+' invalid',pass,prepared),e=>!e.message.includes(marker));
});
test('H3 operations do not use network, console, storage or wallet',async t=>{
  let count=0;
  const unexpected=()=>{ count++; throw Error('unexpected side effect') };
  for (const name of ['log','debug','info','warn','error']) t.mock.method(console,name,unexpected);
  t.mock.method(globalThis,'fetch',unexpected);
  const old=globalThis.window;
  globalThis.window=new Proxy({}, {get:unexpected});
  try {
    const secret=await make();
    const raw=await encryptBackup(secret,pass);
    await confirmBackup(raw,pass,secret);
    await openBackup(raw,pass,secret);
    await assert.rejects(openBackup('{',pass,secret));
    assert.equal(count,0);
  } finally { globalThis.window=old; }
});
for(const func of ['Submit','Commit']) test('H3 '+func+' requires verified copy at wallet boundary',async t=>{
  const s=fixture(t), connected=await connectWallet(), secret=await make();
  const tx={wallet:connected,secret,func,args:['1',secret.commitment],send:2000000n};
  if(func==='Submit'){
    s.count={T:{value:'65536'}};
    tx.submission={title:'Example',description:'Context',category:'Science',amount:tx.send};
    tx.args=['1','Example','Context','Science',secret.commitment,'2000000'];
  } else tx.claim=await getClaim(1);
  const raw=await encryptBackup(secret,pass);
  async function blocked(){
    const err=await callRealm(tx).then(()=>null,e=>e);
    assert.equal(s.calls.length,0);
    assert.ok(err instanceof Error);
  }
  await blocked();
  await assert.rejects(confirmBackup(raw,pass+'!',secret));
  await blocked();
  await confirmBackup(raw,pass,secret);
  await callRealm(tx);
  assert.equal(s.calls.length,1);
  assert.ok(!JSON.stringify(s.calls).includes(secret.saltHex));
});

test('H3 file cannot be verified after re-export or failed check',async t=>{
  const s=fixture(t), connected=await connectWallet(), secret=await make();
  const tx={wallet:connected,claim:await getClaim(1),secret,func:'Commit',args:['1',secret.commitment],send:2000000n};
  const first=await encryptBackup(secret,pass);
  await confirmBackup(first,pass,secret);
  const second=await encryptBackup(secret,pass);
  await assert.rejects(callRealm(tx));
  await confirmBackup(second,pass,secret);
  await assert.rejects(confirmBackup(second,pass+'!',secret));
  await assert.rejects(callRealm(tx));
  assert.equal(s.calls.length,0);
});
test('H3 preview backup cannot authorize a real operation',async t=>{
  const s=fixture(t), connected=await connectWallet(), secret=await make();
  const demo=await encryptBackup(secret,pass,true);
  await confirmBackup(demo,pass,secret,true);
  await reject(demo,pass,secret);
  await assert.rejects(callRealm({wallet:connected,claim:await getClaim(1),secret,func:'Commit',args:['1',secret.commitment],send:2000000n}));
  assert.equal(s.calls.length,0);
});

test('H3 v2 can be read independently using Node crypto',async()=>{
  const {createDecipheriv,pbkdf2Sync}=await import('node:crypto');
  assert.equal(header.format,'fossil-backup-v2');
  const {ciphertext,...aad}=header;
  const key=pbkdf2Sync(pass,Buffer.from(header.salt,'base64'),600000,32,'sha256');
  const data=Buffer.from(ciphertext,'base64');
  const dec=createDecipheriv('aes-256-gcm',key,Buffer.from(header.iv,'base64'));
  dec.setAAD(Buffer.from(JSON.stringify(aad)));
  dec.setAuthTag(data.subarray(-16));
  const clear=Buffer.concat([dec.update(data.subarray(0,-16)),dec.final()]);
  assert.equal(clear.length,1024);
  assert.ok(clear.toString().trimEnd()===legacy);
  clear.fill(0);key.fill(0);
});
test('H3 authenticated demo flag cannot be relabelled',async()=>{
  const secret=await make(), raw=await encryptBackup(secret,pass,true);
  await reject(JSON.stringify({...JSON.parse(raw),demoOnly:false}),pass,secret);
});
test('H3 NFC passphrase recovery across keyboard layouts',async()=>{
  const secret=await make(), raw=await encryptBackup(secret,pass+'é');
  await reject(raw,pass+'e',secret);
  const result=await openBackup(raw,pass+'e\u0301',secret);
  assert.ok(result.secret.commitment===secret.commitment);
});
test('H3 no downgrade when encryption is unavailable',async t=>{
  const secret=await make();
  t.mock.method(crypto.subtle,'encrypt',async()=>{throw Error('offline')});
  await assert.rejects(encryptBackup(secret,pass));
});
test('H3 backup invalidated while wallet checks are pending',async t=>{
  const s=fixture(t), connected=await connectWallet(), secret=await make();
  await confirmBackup(await encryptBackup(secret,pass),pass,secret);
  const original=window.adena.GetAccount;
  window.adena.GetAccount=async()=>{api.forgetBackup?.(secret);return original()};
  const tx={wallet:connected,claim:await getClaim(1),secret,func:'Commit',args:['1',secret.commitment],send:2000000n};
  await assert.rejects(callRealm(tx));
  assert.equal(s.calls.length,0);
});
