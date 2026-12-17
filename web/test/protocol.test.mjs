import test from 'node:test';
import assert from 'node:assert/strict';
import { commitment, makeSecret, parseSecret, validateSecretForReveal, verifyBackupCopy, hexToBytes, newSalt } from '../src/lib/commitment.ts';
import { parseGnot, formatGnot } from '../src/lib/amount.ts';
import { pageRange } from '../src/lib/pagination.ts';

const base = {
  chainId: 'dev', realm: 'gno.land/r/suika/fossil/v1', claimId: 1n,
  address: 'g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5',
  saltHex: '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f',
};
test('SHA-256 matches both Gno/Python vectors and isolates context', async () => {
  assert.equal(await commitment({...base, vote:true}), '4f223ca251f331cd66bf4a2056cbad40e77df7824aeb805fd6d7e0719e576954');
  assert.equal(await commitment({...base, vote:false}), 'f8274841a114fb15d385cac4b7a9ab1051d16ae999722c7397d0dbcaaa08a85d');
  const original = await commitment({...base, vote:true});
  for (const change of [
    {chainId:'other'}, {realm:'gno.land/r/suika/fossil/v2'}, {claimId:2n},
    {address:'g105zwf7j6zejv3rgu3luyfelq4q7w4sphgtqde3'},
    {saltHex:'ff'.repeat(32)},
  ]) assert.notEqual(await commitment({...base, vote:true, ...change}), original);
  assert.throws(() => hexToBytes('00'.repeat(31)));
});
test('Onyx commitment binds the candidate path and onyx-1 without local fallback', async () => {
  const onyx = {
    ...base,
    chainId: 'onyx-1',
    realm: 'gno.land/r/g1fwc9g49kul9msmwaw66legzzh69pw9fvupywxq/fossil/v1',
  };
  assert.equal(await commitment({...onyx, vote:true}), '197418368e28fef6787ec039baf46cf66e97165610ca90dfa4a90804af3545a1');
  assert.equal(await commitment({...onyx, vote:false}), '9edf31339663f90ba13ae20a9589b76af89f788828723fb32b1496eb57a65e1a');
  assert.notEqual(await commitment({...onyx, vote:true}), await commitment({...base, vote:true}));
  await assert.rejects(commitment({...onyx, realm:undefined, vote:true}));
});
test('secret round trip validates all fields and rejects alteration', async () => {
  const secret = await makeSecret({chainId:base.chainId,realm:base.realm,claimId:'1',address:base.address,vote:true});
  assert.equal(secret.saltHex.length,64);
  assert.deepEqual(await parseSecret(JSON.stringify(secret)),secret);
  for (const changed of [{vote:false},{claimId:'2'},{address:'g105zwf7j6zejv3rgu3luyfelq4q7w4sphgtqde3'},{saltHex:'00'.repeat(32)}]) {
    await assert.rejects(parseSecret(JSON.stringify({...secret,...changed})));
  }
});
test('secure salt generation and reveal context reject wrong wallet, record, or on-chain hash', async () => {
  const first = newSalt(), second = newSalt();
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.notEqual(first, second);
  const secret = await makeSecret({chainId:base.chainId,realm:base.realm,claimId:'1',address:base.address,vote:true});
  const expected = {chainId:base.chainId,realm:base.realm,claimId:'1',address:base.address,commitment:secret.commitment};
  assert.doesNotThrow(() => validateSecretForReveal(secret, expected));
  for (const change of [
    {chainId:'test3'}, {realm:'gno.land/r/suika/fossil/v2'}, {claimId:'2'},
    {address:'g105zwf7j6zejv3rgu3luyfelq4q7w4sphgtqde3'}, {commitment:'0'.repeat(64)},
  ]) assert.throws(() => validateSecretForReveal(secret, {...expected,...change}));
});
test('backup re-import accepts only the prepared secret, including vote and salt', async () => {
  const input = {chainId:base.chainId,realm:base.realm,claimId:'1',address:base.address,vote:true};
  const prepared = await makeSecret(input);
  await assert.doesNotReject(verifyBackupCopy(JSON.stringify(prepared), prepared));
  await assert.rejects(verifyBackupCopy('{', prepared));
  await assert.rejects(verifyBackupCopy(JSON.stringify({...prepared, chainId:'other'}), prepared));
  await assert.rejects(verifyBackupCopy(JSON.stringify({...prepared, address:'g105zwf7j6zejv3rgu3luyfelq4q7w4sphgtqde3'}), prepared));
  await assert.rejects(verifyBackupCopy(JSON.stringify({...prepared, claimId:'2'}), prepared));
  await assert.rejects(verifyBackupCopy(JSON.stringify({...prepared, saltHex:'00'.repeat(32)}), prepared));
  const another = await makeSecret(input);
  await assert.rejects(verifyBackupCopy(JSON.stringify(another), prepared));
});
test('GNOT amounts are exact and bounded', () => {
  assert.equal(parseGnot('0.000001'),1n);
  assert.equal(parseGnot('1.25'),1250000n);
  assert.equal(formatGnot(1250000n),'1.25');
  for (const invalid of ['0','-1','1.0000001','1e3','9223372036855']) assert.throws(() => parseGnot(invalid));
});

test('archive pages cover each ID exactly once', () => {
  assert.deepEqual(pageRange(15,0,10),{after:5,limit:10});
  assert.deepEqual(pageRange(15,1,10),{after:0,limit:5});
  assert.deepEqual(pageRange(21,2,10),{after:0,limit:1});
  assert.throws(() => pageRange(15,2,10));
  const pages = [0, 1, 2].flatMap((page) => {
    const { after, limit } = pageRange(125, page, 50);
    return Array.from({ length: limit }, (_, index) => after + limit - index);
  });
  assert.equal(pages.length, 125);
  assert.deepEqual(pages, Array.from({ length: 125 }, (_, index) => 125 - index));
});
