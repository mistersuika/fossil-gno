import { commitment } from '../lib/commitment.ts';
import { individualPayout } from '../lib/personalActivity.ts';
import type { Claim, VoteRecord } from '../lib/rpc.ts';
import type { WalletState } from '../lib/wallet.ts';
import { DEMO_NOW, DEMO_WALLET, demoWallet, initialDemoState, voteKey, type DemoState } from './fixtures.ts';

type CallInput = { wallet: WalletState; func: string; args: string[]; send?: bigint };
type Ledger = { received: bigint; distributed: bigint; remaining: bigint };
const STORAGE_PREFIX = 'fossil-demo-state-v1:';
const REALM = 'gno.land/r/suika/fossil/v1';

function serialize(state: DemoState): string {
  return JSON.stringify(state, (_, value) => typeof value === 'bigint' ? { __demoBigInt: value.toString() } : value);
}
function deserialize(raw: string): DemoState {
  return JSON.parse(raw, (_, value) => value && typeof value === 'object' && '__demoBigInt' in value ? BigInt(value.__demoBigInt) : value) as DemoState;
}
function idOf(raw: string): number {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid simulated statement ID.');
  return id;
}

/** Local fiction only. This module never imports RPC, Adena, or a transaction implementation. */
export class DemoAdapter {
  readonly isDemo = true;
  readonly scenario: string;
  private state: DemoState;
  private listeners = new Set<() => void>();
  private storage: Pick<Storage, 'getItem' | 'setItem'> | null;

  constructor(scenario = 'active', storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof sessionStorage === 'undefined' ? null : sessionStorage, connected: boolean | null = null) {
    this.scenario = scenario;
    this.storage = storage;
    let restored: DemoState | null = null;
    try { const saved = storage?.getItem(STORAGE_PREFIX + scenario); if (saved) restored = deserialize(saved); } catch { /* An invalid local snapshot resets to fixtures. */ }
    this.state = restored || initialDemoState(scenario);
    if (connected !== null) this.state.connected = connected;
  }

  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private changed() {
    this.state.height++;
    try { this.storage?.setItem(STORAGE_PREFIX + this.scenario, serialize(this.state)); } catch { /* Session state still works without storage. */ }
    this.listeners.forEach((listener) => listener());
  }
  reset() { this.state = initialDemoState(this.scenario); this.changed(); }
  now(): number { return this.state.now; }
  connected(): boolean { return this.state.connected; }
  async connectWallet(): Promise<WalletState> { this.state.connected = true; this.changed(); return this.readWallet(); }
  disconnectWallet(): void { this.state.connected = false; this.changed(); }
  switchAccount(): void {
    if (this.scenario !== 'account-switch') return;
    this.state.walletAddress = this.state.walletAddress === DEMO_WALLET ? 'g1' + 'b'.repeat(38) : DEMO_WALLET;
    this.changed();
  }
  async readWallet(): Promise<WalletState> { if (!this.state.connected) throw new Error('Demo wallet is disconnected.'); return { ...demoWallet, address: this.state.walletAddress || DEMO_WALLET }; }
  async status(): Promise<{ chainId: string; height: number }> { return { chainId: 'dev', height: this.state.height }; }
  async count(): Promise<number> { return this.state.claims.length; }

  private async pause() { if (this.scenario === 'loading') await new Promise((resolve) => setTimeout(resolve, 2_000)); }
  private fail() { if (this.scenario === 'error') throw new Error('SIMULATED RPC ERROR — no blockchain request was made.'); }
  async getClaim(id: number): Promise<Claim | null> { this.fail(); await this.pause(); const found = this.state.claims.find((item) => item.id === id); return found ? { ...found } : null; }
  async list(after: number, limit: number): Promise<Claim[]> {
    if (!Number.isSafeInteger(after) || after < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw new Error('Invalid demo page.');
    this.fail(); await this.pause();
    return this.state.claims.filter((item) => item.id > after).slice(0, limit).map((item) => ({ ...item }));
  }
  async phase(id: number): Promise<string> {
    const item = this.state.claims.find((entry) => entry.id === id);
    if (!item) throw new Error('Simulated statement not found.');
    if (item.status === 'RESOLVED') return 'RESOLVED';
    if (this.state.now < item.commitEnd) return 'COMMIT';
    if (this.state.now < item.revealEnd) return 'REVEAL';
    return 'PENDING_RESULT';
  }
  async getVote(id: number, address: string): Promise<VoteRecord | null> {
    const record = this.state.votes[voteKey(id, address)];
    return record ? { ...record } : null;
  }
  async accounting(id: number): Promise<Ledger> {
    const item = this.state.claims.find((entry) => entry.id === id);
    if (!item) throw new Error('Simulated statement not found.');
    const received = BigInt(item.commits) * item.stake;
    return { received, distributed: received - item.poolRemaining, remaining: item.poolRemaining };
  }
  async waitFor(check: () => Promise<boolean>): Promise<void> {
    if (!(await check())) throw new Error('The simulated action did not update the demo state.');
  }
  advance(id?: number) {
    const item = this.state.claims.find((entry) => entry.id === id) || this.state.claims.find((entry) => entry.status !== 'RESOLVED');
    if (!item) return;
    if (this.state.now < item.commitEnd) this.state.now = item.commitEnd + 1;
    else if (this.state.now < item.revealEnd) this.state.now = item.revealEnd + 1;
    else this.state.now += 3600;
    this.changed();
  }

  async callRealm(input: CallInput): Promise<{ hash: string }> {
    const address = this.state.walletAddress || DEMO_WALLET;
    if (!this.state.connected || input.wallet.address !== address) throw new Error('Connect the fictional demo wallet first.');
    const [rawID] = input.args;
    const id = idOf(rawID);
    let item = this.state.claims.find((entry) => entry.id === id);
    const key = voteKey(id, address);
    switch (input.func) {
      case 'Submit': {
        const [, title, description, category, hash, rawStake] = input.args;
        if (id !== this.state.claims.length + 1 || !title || !description || !category || !/^[0-9a-f]{64}$/.test(hash)) throw new Error('Invalid simulated submission.');
        const stake = BigInt(rawStake);
        if (stake < 1n || input.send !== stake) throw new Error('Demo stake does not match the statement.');
        item = { id, proposer: address, title, description, category, createdAt: this.state.now,
          commitEnd: this.state.now + 72 * 3600, revealEnd: this.state.now + 120 * 3600,
          chainId: 'dev', commits: 1, votesTrue: 0, votesFalse: 0, status: 'OPEN', result: '',
          stake, poolRemaining: stake, winners: 0, rewardPerWinner: 0n, winnerPayout: 0n,
          proposerPayout: 0n, claimsPaid: 0, bonusCutoff: '' };
        this.state.claims.push(item);
        this.state.votes[key] = { commitment: hash, revealed: false, vote: false, claimed: false };
        break;
      }
      case 'Commit': {
        if (!item || await this.phase(id) !== 'COMMIT' || this.state.votes[key]) throw new Error('Simulated commitment is unavailable.');
        const hash = input.args[1];
        if (!/^[0-9a-f]{64}$/.test(hash) || input.send !== item.stake) throw new Error('Invalid simulated commitment or stake.');
        this.state.votes[key] = { commitment: hash, revealed: false, vote: false, claimed: false };
        item.commits++; item.poolRemaining += item.stake;
        break;
      }
      case 'Reveal': {
        if (this.scenario === 'failed-reveal') throw new Error('SIMULATED REVEAL FAILURE — the vote remains pending.');
        if (!item || await this.phase(id) !== 'REVEAL') throw new Error('Simulated reveal phase is closed.');
        const record = this.state.votes[key];
        if (!record || record.revealed) throw new Error('No unrevealed demo vote is available.');
        const vote = input.args[1] === 'true';
        const hash = await commitment({ chainId: 'dev', realm: REALM, claimId: BigInt(id), address, vote, saltHex: input.args[2] });
        if (hash !== record.commitment) throw new Error('Demo secret does not match the commitment.');
        record.revealed = true; record.vote = vote;
        if (vote) item.votesTrue++; else item.votesFalse++;
        break;
      }
      case 'Resolve': {
        if (!item || await this.phase(id) !== 'PENDING_RESULT') throw new Error('Simulated resolution is unavailable.');
        const revealed = item.votesTrue + item.votesFalse;
        item.result = revealed === 0 ? 'CANCELLED' : item.votesTrue === item.votesFalse ? 'TIE' : item.votesTrue > item.votesFalse ? 'TRUE' : 'FALSE';
        item.status = 'RESOLVED';
        item.winners = item.result === 'TIE' ? revealed : item.result === 'TRUE' ? item.votesTrue : item.result === 'FALSE' ? item.votesFalse : 0;
        if (item.winners === 0) { item.proposerPayout = 0n; break; }
        const losing = BigInt(item.commits - item.winners) * item.stake;
        const fee = losing * 3n / 100n;
        item.rewardPerWinner = (losing - fee) / BigInt(item.winners);
        item.proposerPayout = fee;
        item.winnerPayout = item.stake + item.rewardPerWinner;
        const dust = (losing - fee) % BigInt(item.winners);
        const winners = Object.entries(this.state.votes)
          .filter(([voteKey, record]) => voteKey.startsWith(`${id}:`) && record.revealed &&
            (item?.result === 'TIE' || (item?.result === 'TRUE' && record.vote) || (item?.result === 'FALSE' && !record.vote)))
          .map(([voteKey]) => voteKey.slice(String(id).length + 1)).sort();
        if (winners.length !== item.winners) throw new Error('Simulated winner index is inconsistent.');
        item.bonusCutoff = dust ? winners[Number(dust - 1n)] : '';
        item.poolRemaining = BigInt(item.commits) * item.stake - fee;
        break;
      }
      case 'ClaimReward': {
        const record = this.state.votes[key];
        if (!item || item.status !== 'RESOLVED' || !record || record.claimed) throw new Error('No simulated reward is available.');
        const payout = individualPayout(item, record, address);
        if (payout <= 0n || item.poolRemaining < payout) throw new Error('No simulated payout is available.');
        record.claimed = true; item.claimsPaid++; item.poolRemaining -= payout;
        break;
      }
      default: throw new Error('Unsupported demo action.');
    }
    this.changed();
    return { hash: `DEMO-${input.func.toUpperCase()}-${String(this.state.height).padStart(6, '0')}` };
  }
}

export { DEMO_NOW };
