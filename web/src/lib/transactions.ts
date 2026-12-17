import { config, isLocalConfiguration } from './config.ts';
import { callRealm, Declined } from './wallet.ts';
import type { RealmCall } from './transactionContext.ts';
import { getClaim, getVote, verifiedReceipt, status } from './rpc.ts';
import { matchesArchive } from './archiveReceipt.ts';

type Pending = { func: string; id: number; hash: string; commitment?: string };
const prefix = (address: string) => ['fossil-tx-v1',config.chainId,config.realm,address,''].join(':');
const key = (address: string, p: Pending) => prefix(address) + p.func + ':' + p.id;
const uncertain = 'Outcome unknown. Check the transaction and node before retrying. No automatic resend.';
const changed = () => window.dispatchEvent(new Event('fossil-transactions'));

export function pendingFor(address: string): Pending[] {
  const items: Pending[] = [];
  if (!isLocalConfiguration()) return items;
  for (let i=0; i<localStorage.length; i++) {
    const name = localStorage.key(i);
    if (!name?.startsWith(prefix(address))) continue;
    const raw = localStorage.getItem(name);
    if (!raw || raw.length > 512) throw new Error('Invalid transaction record.');
    const p = JSON.parse(raw);
    if (!p || !['Submit','Commit','Resolve','Reveal','ClaimReward'].includes(p.func) ||
        !Number.isSafeInteger(p.id) || p.id < 1 || name !== key(address,p) ||
        typeof p.hash !== 'string' || (p.hash && !/^(?:[0-9a-fA-F]{64}|[A-Za-z0-9+/]{43}=)$/.test(p.hash)) ||
        (['Commit','Submit','Reveal'].includes(p.func) && !/^[0-9a-f]{64}$/.test(p.commitment)))
      throw new Error('Invalid transaction record.');
    items.push(p);
  }
  return items;
}

async function outcome(address: string, p: Pending) {
  const node = await status();
  if (node.chainId !== config.chainId || node.height < 1) return 'pending';
  const receipt = p.hash ? await verifiedReceipt(p.hash,node.height) : null;
  if (receipt?.status === 'failed') return 'failed';
  if (p.func === 'Resolve') return (await getClaim(p.id))?.status === 'RESOLVED' ? 'confirmed' : 'pending';
  const claim = await getClaim(p.id);
  if (!claim) return 'pending';
  const vote = await getVote(p.id,address,claim);
  if (!vote) return 'pending';
  if (!vote.commitment) {
    if (!receipt) return 'pending';
    return await matchesArchive(receipt.bytes,address,claim,vote,p) ? 'confirmed' : 'pending';
  }
  if (p.func === 'ClaimReward') return vote.claimed && claim.status === 'RESOLVED' ? 'confirmed' : 'pending';
  if (vote.commitment !== p.commitment || (p.func === 'Reveal' && !vote.revealed) ||
      (p.func === 'Submit' && claim.proposer !== address)) return 'pending';
  return 'confirmed';
}

async function locked<T>(address: string, task: () => Promise<T>): Promise<T> {
  if (!isLocalConfiguration() || !navigator.locks) throw new Error('Local transaction locking unavailable.');
  return navigator.locks.request(prefix(address), {ifAvailable:true}, lock => {
    if (!lock) throw new Error('Transaction in progress in this browser.');
    return task();
  });
}

async function reconcile(address: string, p: Pending, attempts: number) {
  const name = key(address,p);
  for (let i=0; i<attempts; i++) {
    if (i) await new Promise(resolve => setTimeout(resolve,1200));
    const result = await outcome(address,p).catch(() => 'pending');
    if (result === 'pending') continue;
    if (localStorage.getItem(name) !== JSON.stringify(p)) throw new Error(uncertain);
    localStorage.removeItem(name);
    changed();
    if (result === 'failed') throw new Error('Execution failed according to the node. Check fees before retrying.');
    return;
  }
  throw new Error(uncertain);
}

// Checking a persisted record never calls Adena or reconstructs a signing request.
export function checkPending(address: string, p: Pending) {
  return locked(address, async () => {
    const stored = pendingFor(address).find(item => key(address,item) === key(address,p));
    if (!stored || stored.hash !== p.hash) throw new Error('Transaction record changed. Refresh.');
    await reconcile(address,stored,1);
    return stored.hash ? 'Receipt and realm state confirmed.' : 'Realm state observed. Transaction hash unavailable.';
  });
}

export function trackedCall(request: RealmCall, signal?: AbortSignal) {
  const address = request.wallet.address;
  const p: Pending = {func:request.func,id:Number(request.args[0]),hash:'',commitment:request.secret?.commitment};
  const name = key(address,p);
  return locked(address, async () => {
    if (localStorage.getItem(name) !== null) throw new Error(uncertain);
    let sent = false;
    let tx;
    try {
      tx = await callRealm(request, () => {
        signal?.throwIfAborted();
        if (request.wallet.address !== address || request.func !== p.func || request.args[0] !== String(p.id) ||
            request.secret?.commitment !== p.commitment || localStorage.getItem(name) !== null) throw new Error('Transaction changed.');
        localStorage.setItem(name,JSON.stringify(p));
        sent = true;
      });
      p.hash = tx.hash;
      localStorage.setItem(name,JSON.stringify(p));
    } catch (error) {
      if (!sent) throw error;
      if (error instanceof Declined) { localStorage.removeItem(name); throw error; }
      throw new Error(uncertain);
    } finally { if (sent) changed(); }
    await reconcile(address,p,5);
    return tx;
  });
}
