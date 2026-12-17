import { backupReceipt } from "./backup.ts";
import { validatePhase } from "./claimValidation.ts";
import { verifyContext, type RealmCall } from "./transactionContext.ts";
import { isGnoAddress } from "./address.ts";
import { config, isLocalConfiguration, localEndpoint } from "./config.ts";

type AdenaResponse<T = unknown> = {
  code?: number; status?: string; type?: string; message?: string; data?: T; error?: unknown;
};

type AdenaAccount = { address?: string; chainId?: string; coins?: string; status?: string; sessionAddress?: string };
type AdenaNetwork = { chainId?: string; rpcUrl?: string; chainName?: string };

type TxPhase = { code?: number; error?: unknown; Error?: unknown };
type TxResult = { hash?: string; height?: string; checkTx?: TxPhase; deliverTx?: TxPhase };
function failed(phase?: TxPhase): boolean {
  return phase !== undefined && (!phase || typeof phase !== 'object' || Array.isArray(phase) ||
    !!phase.error || !!phase.Error || (phase.code !== undefined && phase.code !== 0));
}

type Adena = {
  AddEstablish(name: string): Promise<AdenaResponse>;
  GetAccount(): Promise<AdenaResponse<AdenaAccount>>;
  GetNetwork?(): Promise<AdenaResponse<AdenaNetwork>>;
  DoContract(tx: { messages: Array<{ type: string; value: Record<string, unknown> }> }): Promise<AdenaResponse<TxResult>>;
};

declare global { interface Window { adena?: Adena } }

export type WalletState = { address: string; chainId: string; networkName: string; balance: string };

function provider(): Adena {
  if (!window.adena) throw new Error("Adena was not found. Install or enable the extension in this browser.");
  return window.adena;
}

function unwrap<T>(response: AdenaResponse<T>, action: string): T {
  if (!response || response.status !== "success" || response.code !== 0 || response.error ||
      (response.data && typeof response.data === 'object' && 'error' in response.data && response.data.error)) {
    if (response?.type === 'CONNECTION_REJECTED' && response.status === 'failure' && response.code === 4000)
      throw new Error('Connection rejected.');
    throw new Error(`Adena rejected ${action}.`);
  }
  return response.data as T;
}

type Session = { adena: Adena; wallet: WalletState };
let session: Session | undefined;
let generation = 0;

export function disconnectWallet() {
  generation++;
  session = undefined;
}

function checkPage() {
  if (window.top !== window || window.location.pathname.startsWith('/preview') ||
      config.profile === 'preview' || config.profile === 'disabled') {
    throw new Error('Invalid wallet environment.');
  }
  if (isLocalConfiguration() && !['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname)) {
    throw new Error('Local wallet access requires a loopback origin.');
  }
}

function verifiedWalletRpc(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  if (config.profile === 'mainnet') {
    // Adena 1.24.1 primary and fallback, for wallet reads only. Fossil still
    // queries config.rpc exclusively. Match raw roots before URL normalization
    // can discard credentials, whitespace, dot segments or empty delimiters.
    return /^https:\/\/(?:rpc\.gno\.land|rpc\.onbloc\.xyz)(?::443)?\/?$/i.test(value);
  }
  const endpoint = isLocalConfiguration() ? localEndpoint : config.rpc;
  return !!endpoint && (value === endpoint || value === endpoint + '/');
}

async function inspect(adena: Adena): Promise<WalletState> {
  const account = unwrap(await adena.GetAccount(), "the wallet read");
  if (!isGnoAddress(account?.address)) throw new Error('Invalid Adena account address.');
  if ((account.status !== undefined && account.status !== 'ACTIVE') || account.sessionAddress !== undefined) {
    throw new Error('Unverified or inactive Adena account.');
  }
  const { address, chainId, coins } = account;
  if (!adena.GetNetwork) throw new Error('Adena cannot verify the active RPC.');
  const network = unwrap(await adena.GetNetwork(), 'the network read');
  if (chainId !== config.chainId || network?.chainId !== config.chainId) {
    throw new Error(`Inconsistent Adena network; expected ${config.chainId}.`);
  }
  if (!verifiedWalletRpc(network.rpcUrl)) {
    throw new Error('Unverified Adena RPC endpoint.');
  }
  if (provider() !== adena) throw new Error('Adena provider changed.');
  return Object.freeze({ address, chainId, networkName: chainId, balance: typeof coins === 'string' && coins.length <= 128 ? coins : '' });
}

export async function connectWallet(): Promise<WalletState> {
  checkPage();
  disconnectWallet();
  const ticket = generation;
  const adena = provider();
  const established = await adena.AddEstablish('Fossil ' + config.profile);
  if (!(established?.type === 'ALREADY_CONNECTED' && established.status === 'failure' && established.code === 4001)) {
    unwrap(established, 'the connection');
  }
  const wallet = await inspect(adena);
  if (generation !== ticket) throw new Error('Wallet connection cancelled.');
  session = { adena, wallet };
  return wallet;
}

function current(expected?: WalletState): Session {
  checkPage();
  if (!session || (expected && session.wallet !== expected) || provider() !== session.adena) {
    throw new Error('Wallet session changed. Reconnect before signing.');
  }
  return session;
}

export async function readWallet(): Promise<WalletState> {
  const active = current();
  try {
    const fresh = await inspect(active.adena);
    if (current() !== active || fresh.address !== active.wallet.address) throw new Error('Adena account changed.');
    return active.wallet;
  } catch (error) {
    if (session === active) disconnectWallet();
    throw error;
  }
}

export class Declined extends Error {}
let pending = false;
export async function callRealm(request: RealmCall, beforeSend?: () => void): Promise<{ hash: string }> {
  if (!isLocalConfiguration() || pending) throw new Error('Invalid network or pending transaction.');
  const active = current(request.wallet);
  const receipt = request.func === 'Submit' || request.func === 'Commit' ? backupReceipt(request.secret) : null;
  const input = structuredClone(request);
  const page = window.location.href;
  const sendRequest = active.adena.DoContract;
  pending = true;
  try {
    await readWallet();
    const stage = await verifyContext(input);
    await readWallet();
    // Reject stale requests even when their snapshot would independently be valid.
    if (current(request.wallet) !== active || active.adena.DoContract !== sendRequest || window.location.href !== page ||
        request.func !== input.func || request.send !== input.send || request.payout !== input.payout ||
        request.args.length !== input.args.length || input.args.some((v,i) => request.args[i] !== v)) {
      throw new Error('Transaction changed before approval.');
    }
    if (receipt && receipt !== backupReceipt(request.secret)) throw new Error('Backup changed before approval.');
    if (stage && input.claim) validatePhase(input.claim, stage, Math.floor(Date.now()/1000));
    // No networkInfo, fee, memo, additional messages or caller-provided envelope.
    beforeSend?.();
    const response = await sendRequest.call(active.adena, {
      messages: [{
        type: '/vm.m_call',
        value: {
          caller: active.wallet.address, send: input.send === undefined ? '' : input.send + 'ugnot',
          pkg_path: config.realm, func: input.func, args: input.args,
        },
      }],
    });
    if (response?.status === 'failure' && response.type === 'SIGN_REJECTED' && response.code === 4000 && !response.data)
      throw new Declined('Signature declined.');
    const result = unwrap(response, 'the transaction');
    if (!result || failed(result.checkTx) || failed(result.deliverTx) || typeof result.hash !== 'string' ||
        !/^(?:[0-9a-fA-F]{64}|[A-Za-z0-9+/]{43}=)$/.test(result.hash)) {
      throw new Error('Unverified transaction hash. Check node state before retrying.');
    }
    return { hash: result.hash };
  } finally {
    pending = false;
  }
}
