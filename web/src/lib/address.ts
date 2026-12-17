// Canonical Gno Bech32: HRP "g", 20 bytes (32 symbols), six checksum symbols.
// BIP-173 polymod over HRP expansion and the complete encoded data.
const alphabet = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

export function isGnoAddress(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== 40 || !value.startsWith('g1')) return false;
  let check = 1;
  for (const word of [3, 0, 7, ...Array.from(value.slice(2), c => alphabet.indexOf(c))]) {
    if (word < 0) return false;
    const high = check >>> 25;
    check = ((check & 0x1ffffff) << 5) ^ word;
    for (let i = 0; i < 5; i++) if ((high >>> i) & 1) check ^= generators[i];
  }
  return check === 1;
}
