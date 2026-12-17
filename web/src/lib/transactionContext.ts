import { MIN_STAKE } from './amount.ts';
import { config } from './config.ts';
import { commitment, type Secret } from './commitment.ts';
import { MAX_AMOUNT, requireContext, validateContent, validateRead } from './claimValidation.ts';
import { individualPayout } from './personalActivity.ts';
import { accounting, count, getClaim, getVote, phase, status, type Claim } from './rpc.ts';
import type { WalletState } from './wallet.ts';

export type RealmCall = {
  wallet: WalletState; func: string; args: string[]; send?: bigint;
  submission?: { title: string; description: string; category: string; amount: bigint };
  claim?: Claim; secret?: Secret; payout?: bigint;
};

async function verifyCommitment(tx: RealmCall, digest: string) {
  const s = tx.secret;
  requireContext(s && s.format === 'fossil-secret-v1' && typeof s.vote === 'boolean' && s.chainId === config.chainId && s.realm === config.realm &&
    s.address === tx.wallet.address && s.claimId === tx.args[0] && s.commitment === digest);
  requireContext(await commitment({ ...s, claimId: BigInt(s.claimId) }) === digest);
}

// Cross-check independent reads for consistency. They are NOT proofs of chain state.
export async function verifyContext(tx: RealmCall) {
  const { args, wallet, func, send, claim } = tx;
  requireContext(Object.keys(tx).every(k => ['wallet','func','args','send','submission','claim','secret','payout'].includes(k)));
  requireContext(Array.isArray(args) && args.length <= 6 && Array.from(args).every(a => typeof a === 'string'));
  requireContext(send === undefined || typeof send === 'bigint');
  const id = Number(args[0]);
  requireContext(Number.isSafeInteger(id) && id > 0 && String(id) === args[0]);
  requireContext(config.realm === 'gno.land/r/suika/fossil/v1' && wallet.chainId === config.chainId);
  const node = await status();
  requireContext(node.chainId === config.chainId && Number.isSafeInteger(node.height) && node.height > 0);
  if (func === 'Submit') {
    requireContext(args.length === 6 && send && send >= MIN_STAKE && send <= MAX_AMOUNT &&
      args[5] === String(send) && id === await count() + 1);
    const reviewed = tx.submission;
    requireContext(reviewed && reviewed.title === args[1] && reviewed.description === args[2] &&
      reviewed.category === args[3] && reviewed.amount === send);
    validateContent(args[1],args[2],args[3]);
    await verifyCommitment(tx,args[4]);
    return;
  }

  requireContext(claim && id === claim.id);
  const [fresh, stage, ledger, vote] = await Promise.all([
    getClaim(id), phase(id), accounting(id), getVote(id,wallet.address),
  ]);
  requireContext(fresh && (Object.keys(fresh) as (keyof Claim)[]).every(k => fresh[k] === claim[k]));
  validateRead(fresh, stage, Math.floor(Date.now()/1000), ledger, wallet.address, vote);

  if (func === 'Commit') {
    requireContext(stage === 'COMMIT' && !vote &&
      args.length === 2 && fresh.stake >= MIN_STAKE && send === fresh.stake && ledger.received + send <= MAX_AMOUNT);
    await verifyCommitment(tx,args[1]);
    return stage;
  }
  requireContext(send === undefined);
  if (func === 'Reveal') {
    requireContext(stage === 'REVEAL' && vote && !vote.revealed && !vote.claimed && args.length === 3 &&
      tx.secret && args[1] === String(tx.secret.vote) && args[2] === tx.secret.saltHex);
    await verifyCommitment(tx,vote.commitment);
  } else if (func === 'Resolve') {
    requireContext(stage === 'PENDING_RESULT' && args.length === 1);
  } else {
    requireContext(func === 'ClaimReward' && stage === 'RESOLVED' && args.length === 1 &&
      vote && !vote.claimed && tx.payout && tx.payout > 0n && tx.payout <= ledger.remaining &&
      tx.payout === individualPayout(fresh,vote,wallet.address));
  }
  return stage;
}
