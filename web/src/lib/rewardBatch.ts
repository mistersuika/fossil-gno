import { individualPayout, personalActions, type PersonalEntry } from './personalActivity.ts';
import type { WalletState } from './wallet.ts';
import type { RealmCall } from './transactionContext.ts';
import type { getClaim, getVote, waitFor } from './rpc.ts';

type Adapter = {
  getClaim: typeof getClaim; getVote: typeof getVote; waitFor: typeof waitFor; now: () => number;
  callRealm: (call: RealmCall, signal: AbortSignal) => Promise<{hash:string}>;
};

export async function withdrawBatch(adapter: Adapter, wallet: WalletState, entries: PersonalEntry[],
  signal: AbortSignal, progress: (index:number,total:number) => void, paid: (id:number) => void) {
  const unique = new Map(entries.map(entry => [entry.claim.id,entry]));
  let index = 0;
  for (const [id, prepared] of unique) {
    signal.throwIfAborted();
    progress(++index,unique.size);
    const [claim,vote] = await Promise.all([adapter.getClaim(id),adapter.getVote(id,wallet.address)]);
    signal.throwIfAborted();
    if (!claim || claim.id !== id || !vote || !prepared.vote ||
        vote.revealed !== prepared.vote.revealed || vote.vote !== prepared.vote.vote ||
        (vote.commitment !== prepared.vote.commitment &&
          !(claim.result === 'CANCELLED' && vote.claimed && vote.commitment === '')))
      throw new Error('Cannot verify payout.');
    if (!vote.claimed) {
      const payout = individualPayout(prepared.claim,prepared.vote,wallet.address);
      if (!personalActions([{claim,vote}],adapter.now()).rewards.length || payout <= 0n ||
          payout !== individualPayout(claim,vote,wallet.address)) throw new Error('Payout changed.');
      await adapter.callRealm({wallet, claim:prepared.claim, payout, func:'ClaimReward', args:[String(id)]},signal);
      await adapter.waitFor(async () => (await adapter.getVote(id,wallet.address))?.claimed === true);
    }
    signal.throwIfAborted();
    paid(id);
  }
}
