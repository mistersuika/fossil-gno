import { readRpc } from './transport.ts';
import { config } from "./config.ts";

import { requireContext, validateClaim, validateArchive } from './claimValidation.ts';

type GnoValue = {
  T?: { value?: string; ID?: string };
  N?: string;
  V?: { value?: string; Fields?: GnoValue[]; Base?: { List?: GnoValue[] } };
};

export type Claim = {
  id: number; proposer: string; title: string; description: string; category: string;
  createdAt: number; commitEnd: number; revealEnd: number; chainId: string;
  commits: number; votesTrue: number; votesFalse: number; status: string; result: string;
  stake: bigint; poolRemaining: bigint; winners: number; rewardPerWinner: bigint;
  winnerPayout: bigint; proposerPayout: bigint; claimsPaid: number; bonusCutoff: string;
};

export type VoteRecord = { commitment: string; revealed: boolean; vote: boolean; claimed: boolean };

// Gno v1.8.0 qeval_json omits zero-valued payloads but retains their type.
function decodeNumber(value: GnoValue, type = "1024"): bigint {
  requireContext(value?.T?.value === type && value.V == null);
  if (value.N === undefined) return 0n;
  requireContext(typeof value.N === "string" && /^[A-Za-z0-9+/]{11}=$/.test(value.N));
  const bytes = Uint8Array.from(atob(value.N), char => char.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  return type === "1024" ? view.getBigInt64(0,true) : view.getBigUint64(0,true);
}

function asNumber(value: GnoValue, type = "65536"): number {
  const n = Number(decodeNumber(value,type));
  requireContext(Number.isSafeInteger(n));
  return n;
}

function asString(value: GnoValue, address = false): string {
  requireContext(value?.T && value.N === undefined &&
    (address ? value.T.ID === ".uverse.address" : value.T.value === "16"));
  if (value.V == null) return "";
  requireContext(typeof value.V.value === "string");
  return value.V.value;
}
function asBool(value: GnoValue): boolean {
  const n = decodeNumber(value,"4");
  requireContext(n <= 1n);
  return n === 1n;
}

export function decodeClaim(value: GnoValue, expectedId: number): Claim {
  const f = value.V?.Fields;
  if (!Array.isArray(f) || f.length !== 22) throw new Error("Unexpected Gno statement schema.");
  requireContext(value.T?.ID === config.realm + ".Claim");
  return validateClaim({
    id: asNumber(f[0]), proposer: asString(f[1], true), title: asString(f[2]),
    description: asString(f[3]), category: asString(f[4]),
    createdAt: asNumber(f[5], "1024"), commitEnd: asNumber(f[6], "1024"), revealEnd: asNumber(f[7], "1024"),
    chainId: asString(f[8]), commits: asNumber(f[9]), votesTrue: asNumber(f[10]),
    votesFalse: asNumber(f[11]), status: asString(f[12]), result: asString(f[13]),
    stake: decodeNumber(f[14]), poolRemaining: decodeNumber(f[15]),
    winners: asNumber(f[16]), rewardPerWinner: decodeNumber(f[17]),
    winnerPayout: decodeNumber(f[18]), proposerPayout: decodeNumber(f[19]),
    claimsPaid: asNumber(f[20]), bonusCutoff: asString(f[21], true),
  }, expectedId);
}

export function decodeVote(value: GnoValue): VoteRecord {
  const f = value.V?.Fields;
  if (!Array.isArray(f) || f.length !== 4) throw new Error("Unexpected Gno vote schema.");
  requireContext(value.T?.ID === config.realm + ".VoteRecord");
  const record = { commitment: asString(f[0]), revealed: asBool(f[1]), vote: asBool(f[2]), claimed: asBool(f[3]) };
  // Onyx uses the original schema. An empty typed string on the compact
  // realm also needs a matching claim before it can be used (getVote).
  requireContext((record.revealed || !record.vote) &&
    (/^[0-9a-f]{64}$/.test(record.commitment) ||
      ((config.profile === 'local' || config.profile === 'mainnet') && record.commitment === '' && f[0].V !== null)));
  return record;
}

function base64Utf8(value: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(value)));
}

function fromBase64Utf8(value: string): string {
  return new TextDecoder('utf-8', {fatal:true}).decode(Uint8Array.from(atob(value), (char) => char.charCodeAt(0)));
}

async function query(path: string, data: string): Promise<unknown> {
  if (!config.realm || !config.rpc) throw new Error('No approved RPC and realm for this profile.');
  const json = await readRpc(config.rpc, JSON.stringify({
    jsonrpc: "2.0", id: 1, method: "abci_query", params: { path, data: base64Utf8(data) },
  }));
  const base = json.result?.response?.ResponseBase;
  if (!base || base.Error != null || typeof base.Data !== 'string') throw new Error('Realm query failed.');
  try { return JSON.parse(fromBase64Utf8(base.Data)); }
  catch { throw new Error('Invalid realm response.'); }
}

export async function receipt(hash: string, latest: number): Promise<'included' | 'failed'> {
  return (await verifiedReceipt(hash, latest)).status;
}

export async function verifiedReceipt(hash: string, latest: number) {
  requireContext(!!config.realm && !!config.rpc && /^(?:[0-9a-fA-F]{64}|[A-Za-z0-9+/]{43}=)$/.test(hash));
  const key = hash.length === 64 ? btoa(String.fromCharCode(...hash.match(/../g)!.map(x => parseInt(x,16)))) : hash;
  const {result} = await readRpc(config.rpc, JSON.stringify({jsonrpc:'2.0', id:1, method:'tx', params:{hash:key}}));
  const base = result.tx_result?.ResponseBase;
  requireContext(result.hash === key && typeof result.height === 'string' && /^[1-9]\d*$/.test(result.height) &&
    Number.isSafeInteger(Number(result.height)) && Number(result.height) <= latest && typeof result.tx === 'string' && result.tx.length > 0 &&
    base && typeof base === 'object' && !Array.isArray(base) && 'Error' in base);
  const bytes = atob(result.tx);
  const digest = await crypto.subtle.digest('SHA-256', Uint8Array.from(bytes, c => c.charCodeAt(0)));
  requireContext(btoa(String.fromCharCode(...new Uint8Array(digest))) === key);
  if (base.Error != null) {
    requireContext(typeof base.Error === 'object' && typeof base.Error['@type'] === 'string' && base.Error['@type'].length > 0);
    return { status: 'failed' } as const;
  }
  return { status: 'included', bytes } as const;
}

function quoted(value: string): string { return JSON.stringify(value); }
function claimID(id: number): number {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid statement ID.");
  return id;
}

async function evaluate(expression: string, size = 1): Promise<GnoValue[]> {
  const response = await query("vm/qeval_json", `${config.realm}.${expression}`) as { results?: GnoValue[] };
  if (!Array.isArray(response?.results) || response.results.length !== size) throw new Error("Unexpected qeval_json response.");
  return response.results;
}

export async function status(): Promise<{ chainId: string; height: number }> {
  if (!config.rpc) throw new Error('No RPC for this profile.');
  const json = await readRpc(config.rpc + '/status', undefined, 65536);
  const chainId = json.result?.node_info?.network;
  const rawHeight = json.result?.sync_info?.latest_block_height;
  requireContext((typeof rawHeight === "string" && /^\d+$/.test(rawHeight)) || typeof rawHeight === "number");
  const height = Number(rawHeight);
  requireContext(Number.isSafeInteger(height) && height >= 0);
  if (typeof chainId !== "string" || !/^[a-zA-Z0-9_.-]{1,64}$/.test(chainId)) throw new Error("Chain ID is missing from the RPC response.");
  return { chainId, height };
}

export async function count(): Promise<number> { return asNumber((await evaluate("Count()"))[0]); }

export async function getClaim(id: number): Promise<Claim | null> {
  const result = await evaluate(`Get(${claimID(id)})`, 2);
  return asBool(result[1]) ? decodeClaim(result[0], id) : null;
}

export async function list(after: number, limit: number): Promise<Claim[]> {
  if (!Number.isSafeInteger(after) || after < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    throw new Error("Invalid archive page.");
  }
  const result = await evaluate(`List(${after},${limit})`);
  const slice = result[0];
  requireContext(slice && typeof slice === 'object' && slice.T && (slice.V == null || typeof slice.V === 'object'));
  const entries = slice.V?.Base == null ? [] : slice.V.Base.List;
  requireContext(Array.isArray(entries) && entries.length <= limit);
  return entries.map((entry, i) => decodeClaim(entry, claimID(after + i + 1)));
}

export async function phase(id: number): Promise<string> {
  const value = asString((await evaluate(`Phase(${claimID(id)})`))[0]);
  requireContext(["COMMIT","REVEAL","PENDING_RESULT","RESOLVED"].includes(value));
  return value;
}

export async function getVote(id: number, address: string, context?: Claim): Promise<VoteRecord | null> {
  if (!/^g1[0-9a-z]{38}$/.test(address)) throw new Error("Invalid wallet address.");
  const result = await evaluate(`GetVote(${claimID(id)},${quoted(address)})`, 2);
  if (!asBool(result[1])) return null;
  const vote = decodeVote(result[0]);
  if (!vote.commitment) {
    const claim = context ?? await getClaim(id);
    requireContext(claim && claim.id === id);
    validateArchive(claim, vote, address);
  }
  return vote;
}

export async function accounting(id: number): Promise<{ received: bigint; distributed: bigint; remaining: bigint }> {
  const result = await evaluate(`Accounting(${claimID(id)})`, 3);
  return { received: decodeNumber(result[0]), distributed: decodeNumber(result[1]), remaining: decodeNumber(result[2]) };
}

export async function waitFor(check: () => Promise<boolean>, attempts = 3): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    try { if (await check()) return; } catch { /* RPC may lag behind a broadcast. */ }
    if (i+1 < attempts) await new Promise((resolve) => setTimeout(resolve, 1_200));
  }
  throw new Error("Transaction sent, but the new state was not confirmed. Check the node before trying again.");
}
