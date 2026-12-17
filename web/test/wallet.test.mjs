import './local-profile.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, prepare } from './h1-fixture.mjs';
import { connectWallet, callRealm } from '../src/lib/wallet.ts';

const address = 'g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5';
const wallet = { address, chainId: 'dev', networkName: 'Local', balance: '1000000ugnot' };

test('Adena can reconnect after an existing permission', async t => {
  fixture(t);
  Object.assign(window.adena, {
    AddEstablish: async () => ({ status: 'failure', code: 4001, type: 'ALREADY_CONNECTED' }),
    GetAccount: async () => ({ status: 'success', code: 0, data: { address, chainId: 'dev', coins: '1000000ugnot' } }),
  });
  assert.equal((await connectWallet()).address, address);
});

test('Adena rejection surfaces without a transaction', async t => {
  fixture(t);
  Object.assign(window.adena, {
    AddEstablish: async () => ({ status: 'failure', code: 4000, type: 'CONNECTION_REJECTED', message: 'Connection rejected' }),
  });
  await assert.rejects(connectWallet(), /Connection rejected/);
});

test('realm call sends exact ugnot, checks network, and requires a hash', async t => {
  const state = fixture(t);
  const tx = await prepare();
  assert.deepEqual(await callRealm(tx), { hash: 'A'.repeat(43)+'=' });
  const [submitted] = state.calls;
  assert.deepEqual(submitted.messages[0], {
    type: '/vm.m_call',
    value: { caller: address, send: '2000000ugnot', pkg_path: 'gno.land/r/suika/fossil/v1', func: 'Commit', args: ['1', tx.secret.commitment] },
  });
  const localNetwork = window.adena.GetNetwork;
  window.adena.GetNetwork = async () => ({status:'success',code:0,data:{chainId:'test3',rpcUrl:'http://127.0.0.1:26657'}});
  globalThis.window.adena.GetAccount = async () => ({ status: 'success', code: 0, data: { address, chainId: 'test3' } });
  await assert.rejects(callRealm(tx), /expected dev/);
  globalThis.window.adena.GetAccount = async () => ({ status: 'success', code: 0, data: { address, chainId: 'dev' } });
  window.adena.GetNetwork = localNetwork;
  globalThis.window.adena.DoContract = async () => ({ status: 'success', code: 0, data: {} });
  await assert.rejects(callRealm(await prepare()), /transaction hash/);
});
