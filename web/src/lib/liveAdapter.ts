import * as rpc from './rpc.ts';
import { trackedCall } from './transactions.ts';
import { connectWallet, disconnectWallet, readWallet } from './wallet.ts';

export const liveAdapter = {
  status: rpc.status, count: rpc.count, getClaim: rpc.getClaim, list: rpc.list,
  phase: rpc.phase, getVote: rpc.getVote, accounting: rpc.accounting,
  waitFor: rpc.waitFor, callRealm: trackedCall, connectWallet, disconnectWallet, readWallet,
  now: () => Math.floor(Date.now() / 1000),
};
