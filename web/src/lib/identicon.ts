export type IdenticonCell = { x: number; y: number; shape: 'dot' | 'pixel' };
const DOMAIN = 'fossil-wallet-identicon-v1';

export async function walletIdentityHash(address: string, chainId: string): Promise<Uint8Array> {
  const canonicalAddress = address.trim().toLowerCase();
  const canonicalChain = chainId.trim().toLowerCase();
  if (!/^g1[0-9a-z]{38}$/.test(canonicalAddress) || !canonicalChain) throw new Error('Invalid public wallet identity.');
  const input = new TextEncoder().encode(`${DOMAIN}\0${canonicalChain}\0${canonicalAddress}`);
  return new Uint8Array(await crypto.subtle.digest('SHA-256', input));
}

export async function walletIdenticon(address: string, chainId: string): Promise<IdenticonCell[]> {
  const hash = await walletIdentityHash(address, chainId);
  const cells: IdenticonCell[] = [];
  for (let y = 0; y < 7; y++) {
    for (let x = 0; x < 4; x++) {
      const index = y * 4 + x;
      if ((hash[index] & 1) === 0) continue;
      const shape = (hash[index] & 2) === 0 ? 'dot' : 'pixel';
      cells.push({ x, y, shape });
      if (x !== 3) cells.push({ x: 6 - x, y, shape });
    }
  }
  return cells.length ? cells : [{ x: 3, y: 3, shape: 'pixel' }];
}
