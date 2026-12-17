export const DOMAIN = "FOSSIL-COMMIT-V1";
export const SALT_BYTES = 32;
const encoder = new TextEncoder();

export type Secret = {
  format: "fossil-secret-v1";
  chainId: string;
  realm: string;
  claimId: string;
  address: string;
  vote: boolean;
  saltHex: string;
  commitment: string;
};

function field(value: string): Uint8Array {
  const bytes = encoder.encode(value);
  return concat(encoder.encode(`${bytes.length}:`), bytes);
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
}

export function hexToBytes(hex: string): Uint8Array {
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error("The salt must contain 32 lowercase hexadecimal bytes.");
  return Uint8Array.from(hex.match(/../g)!, (pair) => Number.parseInt(pair, 16));
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function newSalt(): string {
  if (!globalThis.crypto?.getRandomValues) throw new Error("Secure random number generation is unavailable.");
  return bytesToHex(globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES)));
}

export async function commitment(input: {
  chainId: string; realm: string; claimId: bigint; address: string; vote: boolean; saltHex: string;
}): Promise<string> {
  const { chainId, realm, claimId, address, vote, saltHex } = input;
  if (claimId < 1n || claimId > 0xffff_ffff_ffff_ffffn) throw new Error("Statement ID is outside the uint64 range.");
  if (!chainId || !realm || !address) throw new Error("Commitment context is incomplete.");
  const id = new Uint8Array(8);
  new DataView(id.buffer).setBigUint64(0, claimId, false);
  const payload = concat(
    field(DOMAIN), field(chainId), field(realm), id, field(address),
    Uint8Array.of(vote ? 1 : 0), hexToBytes(saltHex),
  );
  const digest = await globalThis.crypto.subtle.digest("SHA-256", payload as BufferSource);
  return bytesToHex(new Uint8Array(digest));
}

export async function makeSecret(input: Omit<Secret, "format" | "saltHex" | "commitment">): Promise<Secret> {
  const saltHex = newSalt();
  const digest = await commitment({
    chainId: input.chainId, realm: input.realm, claimId: BigInt(input.claimId),
    address: input.address, vote: input.vote, saltHex,
  });
  return Object.freeze({ format: "fossil-secret-v1" as const, ...input, saltHex, commitment: digest });
}

export async function parseSecret(raw: string): Promise<Secret> {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error("Invalid secret file."); }
  if (!parsed || typeof parsed !== "object") throw new Error("Invalid secret file.");
  const value = parsed as Record<string, unknown>;
  if (value.format !== "fossil-secret-v1" || typeof value.chainId !== "string" ||
      typeof value.realm !== "string" || typeof value.claimId !== "string" ||
      !/^\d+$/.test(value.claimId) || typeof value.address !== "string" ||
      typeof value.vote !== "boolean" || typeof value.saltHex !== "string" ||
      typeof value.commitment !== "string" || !/^[0-9a-f]{64}$/.test(value.commitment)) {
    throw new Error("Secret file is incomplete or invalid.");
  }
  const recomputed = await commitment({
    chainId: value.chainId, realm: value.realm, claimId: BigInt(value.claimId),
    address: value.address, vote: value.vote, saltHex: value.saltHex,
  });
  if (recomputed !== value.commitment) throw new Error("The secret does not match its commitment.");
  return value as Secret;
}

export function validateSecretForReveal(secret: Secret, expected: {
  chainId: string; realm: string; claimId: string; address: string; commitment: string;
}): void {
  if (secret.chainId !== expected.chainId || secret.realm !== expected.realm ||
      secret.claimId !== expected.claimId || secret.address !== expected.address) {
    throw new Error('This secret belongs to a different chain, realm, statement, or wallet.');
  }
  if (secret.commitment !== expected.commitment) {
    throw new Error('Secret does not match the on-chain commitment.');
  }
}

/** A re-import checks the bytes the user can actually read back from a file. */
export async function verifyBackupCopy(raw: string, prepared: Secret): Promise<void> {
  const parsed = await parseSecret(raw);
  validateSecretForReveal(parsed, {
    chainId: prepared.chainId, realm: prepared.realm, claimId: prepared.claimId,
    address: prepared.address, commitment: prepared.commitment,
  });
  if (parsed.vote !== prepared.vote || parsed.saltHex !== prepared.saltHex) {
    throw new Error('The imported file is not the prepared vote secret.');
  }
}
