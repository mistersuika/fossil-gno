import './local-profile.mjs';
import { randomUUID } from 'node:crypto';
import { confirmBackup, encryptBackup } from '../src/lib/backup.ts';
import { connectWallet } from '../src/lib/wallet.ts';
import { config } from '../src/lib/config.ts';
import { makeSecret } from '../src/lib/commitment.ts';
import { getClaim } from '../src/lib/rpc.ts';

export const wallet = { address: 'g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5', chainId: 'dev' };
export function num(n, value = '65536') {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt.asUintN(64, BigInt(n)));
  return { T: { value }, N: b.toString('base64') };
}
export const money = n => num(n, '1024');
export const bool = n => num(n, '4');
export const address = value => ({ T: { ID: '.uverse.address' }, V: { value } });
export const str = value => ({ T: { value: '16' }, V: { value } });

export function fixture(t, stake=2000000) {
  const now = Math.floor(Date.now()/1000);
  const fields = [num(1), address('g1'+'a'.repeat(38)), str('Example'), str('Context'), str('Science'),
    money(now-60), money(now-60+259200), money(now-60+432000), str('dev'),
    num(1), num(0), num(0), str('REGISTERED'), str(''), money(stake), money(stake),
    num(0), money(0), money(0), money(0), num(0), address('')];
  const state = {
    fields, type: config.realm+'.Claim', chain: 'dev', phase: 'COMMIT', calls: [],
    ledger: [money(stake),money(0),money(stake)], vote: [{},bool(0)], count: num(1),
  };
  const old = globalThis.window;
  t.after(() => { globalThis.window = old; });
  globalThis.window = { location: new URL('http://127.0.0.1:3000/event/1'), adena: {
    AddEstablish: async () => ({status:'success',code:0}),
    GetNetwork: async () => ({status:'success',code:0,data:{chainId:'dev',rpcUrl:'http://127.0.0.1:26657'}}),
    GetAccount: async () => ({ status:'success', code:0, data:wallet }),
    DoContract: async tx => {
      state.calls.push(tx);
      return { status:'success', code:0, data:{ hash:'A'.repeat(43)+'=' } };
    },
  } };
  window.top = window;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url === '/rpc/status') return Response.json({jsonrpc:'2.0',id:1,result:{
      node_info:{network:state.chain}, sync_info:{latest_block_height:'123'}
    }});
    const expr = Buffer.from(JSON.parse(init.body).params.data, 'base64').toString();
    const method = expr.slice(config.realm.length+1).split('(')[0];
    const claim = { T:{ID:state.type}, V:{Fields:fields} };
    const results = {
      Get:[claim,bool(1)], List:[{T:{},V:{Base:{List:[claim]}}}], Phase:[str(state.phase)],
      Accounting:state.ledger, GetVote:state.vote, Count:[state.count],
    }[method];
    if (!results) throw Error('Unexpected fake RPC method');
    const Data = Buffer.from(JSON.stringify({results})).toString('base64');
    return Response.json({jsonrpc:'2.0',id:1,result:{response:{ResponseBase:{Data}}}});
  });
  return state;
}

export async function prepare() {
  const wallet = await connectWallet();
  const claim = await getClaim(1);
  const secret = await makeSecret({chainId:claim.chainId, realm:config.realm,
    claimId:String(claim.id), address:wallet.address, vote:true});
  const pass = randomUUID();
  await confirmBackup(await encryptBackup(secret,pass),pass,secret);
  return {wallet, claim, secret, func:'Commit', args:[String(claim.id),secret.commitment], send:claim.stake};
}
