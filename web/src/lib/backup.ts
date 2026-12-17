import { parseSecret, validateSecretForReveal, type Secret } from './commitment.ts';

const encoder = new TextEncoder();
const format = 'fossil-backup-v2';
const iterations = 600_000;
const payloadSize = 1024;
export const fileLimit = 16_384;
const invalid = 'Cannot open backup. Check the file, passphrase and environment.';
type Expected = Parameters<typeof validateSecretForReveal>[1];

// A new export, a failed check or an unmounted form invalidates the previous receipt.
type Copy = { raw: string; receipt?: symbol };
const copies = new WeakMap<Secret, Copy>();
export function forgetBackup(secret: Secret) { copies.delete(secret); }
export function backupReceipt(secret?: Secret) {
  const receipt = secret && copies.get(secret)?.receipt;
  if (!receipt) throw new Error('Unverified backup. Re-import the encrypted file before signing.');
  return receipt;
}

function encode(bytes: Uint8Array) { return btoa(String.fromCharCode(...bytes)); }
function decode(value: unknown, length: number) {
  if (typeof value !== 'string' || value.length !== 4 * Math.ceil(length / 3)) throw new Error(invalid);
  const bytes = Uint8Array.from(atob(value), c => c.charCodeAt(0));
  if (bytes.length !== length || encode(bytes) !== value) throw new Error(invalid);
  return bytes;
}

function header(demoOnly: boolean, salt: string, iv: string) {
  return { format, cipher: 'AES-256-GCM', kdf: 'PBKDF2-SHA256', iterations, demoOnly, salt, iv };
}
function algorithm(h: ReturnType<typeof header>) {
  return { name: 'AES-GCM', iv: decode(h.iv, 12), tagLength: 128,
    additionalData: encoder.encode(JSON.stringify(h)) };
}

async function derive(passphrase: string, salt: string) {
  const normalized = passphrase.normalize('NFC');
  if (Array.from(normalized.trim()).length < 15 || normalized.length > 256 ||
      /[\u0000-\u001f\u007f\ud800-\udfff]/u.test(normalized)) {
    throw new Error('Use a unique passphrase of 15 to 256 characters.');
  }
  const bytes = encoder.encode(normalized);
  try {
    const key = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
    return await crypto.subtle.deriveKey({ name:'PBKDF2', hash:'SHA-256', iterations, salt:decode(salt,16) },
      key, { name:'AES-GCM', length:256 }, false, ['encrypt','decrypt']);
  } finally { bytes.fill(0); }
}

export async function encryptBackup(secret: Secret, passphrase: string, demoOnly = false) {
  const copy: Copy = { raw: '' };
  copies.set(secret, copy);
  const h = header(demoOnly, encode(crypto.getRandomValues(new Uint8Array(16))),
    encode(crypto.getRandomValues(new Uint8Array(12))));
  const key = await derive(passphrase, h.salt);
  // Fixed-size JSON padded with legal trailing whitespace, including for true vs false.
  const bytes = new Uint8Array(payloadSize).fill(32);
  try {
    const json = JSON.stringify(secret);
    const { read } = encoder.encodeInto(json, bytes);
    if (read !== json.length) throw new Error(invalid);
    const encrypted = await crypto.subtle.encrypt(algorithm(h), key, bytes);
    if (copies.get(secret) !== copy) throw new Error(invalid);
    copy.raw = JSON.stringify({ ...h, ciphertext:encode(new Uint8Array(encrypted)) });
    return copy.raw;
  } finally { bytes.fill(0); }
}

export function backupKind(raw: string): 'encrypted' | 'legacy' {
  try {
    if (raw.length <= fileLimit && encoder.encode(raw).length <= fileLimit) {
      const version = JSON.parse(raw)?.format;
      if (version === format) return 'encrypted';
      if (version === 'fossil-secret-v1') return 'legacy';
    }
  } catch { /* JSON errors may contain private input. */ }
  throw new Error(invalid);
}

async function decrypt(raw: string, passphrase: string, demoOnly: boolean): Promise<Secret> {
  const { salt, iv, ciphertext } = JSON.parse(raw);
  const h = header(demoOnly, salt, iv);
  // Exactly one canonical serialization. No duplicate fields or attacker-selected KDF work.
  if (JSON.stringify({ ...h, ciphertext }) !== raw) throw new Error(invalid);
  const params = algorithm(h);
  const data = decode(ciphertext, payloadSize + 16);
  const key = await derive(passphrase, salt);
  const clear = new Uint8Array(await crypto.subtle.decrypt(params, key, data));
  try { return await parseSecret(new TextDecoder('utf-8', { fatal:true }).decode(clear)); }
  finally { clear.fill(0); }
}

export async function openBackup(raw: string, passphrase: string, expected: Expected, demoOnly = false) {
  let secret: Secret;
  const legacy = backupKind(raw) === 'legacy';
  try {
    if (legacy && (JSON.parse(raw).demoOnly ?? false) !== demoOnly) throw new Error(invalid);
    secret = legacy ? await parseSecret(raw) : await decrypt(raw,passphrase,demoOnly);
  } catch { throw new Error(invalid); }
  validateSecretForReveal(secret, expected);
  return { secret, legacy };
}

export async function confirmBackup(raw: string, passphrase: string, prepared: Secret, demoOnly = false) {
  const previous = copies.get(prepared);
  if (!previous) throw new Error(invalid);
  const copy: Copy = { raw:previous.raw };
  copies.set(prepared,copy);
  if (raw !== copy.raw || !raw) throw new Error('Select the latest encrypted download for this vote.');
  const { secret, legacy } = await openBackup(raw,passphrase,prepared,demoOnly);
  if (legacy || secret.vote !== prepared.vote || secret.saltHex !== prepared.saltHex ||
      copies.get(prepared) !== copy) throw new Error(invalid);
  if (!demoOnly) copy.receipt = Symbol();
}

export async function readBackupFile(file: File) {
  if (!file.size || file.size > fileLimit) throw new Error('Select a backup of up to 16 KiB.');
  try { return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()); }
  catch { throw new Error(invalid); }
}
