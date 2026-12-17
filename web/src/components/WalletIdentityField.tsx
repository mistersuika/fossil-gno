'use client';

import { useEffect, useMemo, useState, type Ref } from 'react';
import { walletIdentityHash } from '@/lib/identicon';

/** One public identity, rendered at the same square aspect ratio in the header and profile. */
export function WalletIdentityField({ address, chainId, size, className = '', svgRef }: { address: string; chainId: string; size?: number; className?: string; svgRef?: Ref<SVGSVGElement> }) {
  const [hash, setHash] = useState<Uint8Array | null>(null);
  useEffect(() => {
    let active = true;
    setHash(null);
    void walletIdentityHash(address, chainId).then((value) => { if (active) setHash(value); }).catch(() => { if (active) setHash(null); });
    return () => { active = false; };
  }, [address, chainId]);
  const points = useMemo(() => {
    if (!hash) return [];
    return Array.from({ length: 52 * 52 }, (_, index) => {
      const x = index % 52;
      const y = Math.floor(index / 52);
      const ridge = 22 + (hash[0] % 7 - 3) + (4 + hash[1] / 120) * Math.sin(x * (0.16 + hash[2] / 2600) + hash[3] / 30)
        + 2.4 * Math.sin(x * 0.43 + hash[4] / 26);
      const distance = Math.abs(y - ridge);
      const grain = (hash[(x + y * 7) % 32] + x * 73 + y * 151 + x * y * 19) % 101;
      const whiteGrain = (hash[(x * 3 + y * 11) % 32] + x * 29 + y * 47 + x * y * 7) % 101;
      if (y > ridge + 5 && y < ridge + 14 && whiteGrain < 63) return <circle key={index} cx={x * 10 + 5} cy={y * 10 + 5} r="3" fill="#fff" />;
      if (distance < 4 && grain < 76) return <rect key={index} x={x * 10 + 2} y={y * 10 + 2} width="7" height="7" />;
      return <circle key={index} cx={x * 10 + 5} cy={y * 10 + 5} r={distance < 9 && grain < 43 ? 2.5 : grain < 8 ? 2 : 1.15} />;
    });
  }, [hash]);
  return <svg ref={svgRef} className={`wallet-identity-field ${className}`} width={size} height={size} viewBox="0 0 520 520" role="img" aria-label="Deterministic black and white pixel field from this public wallet address" xmlns="http://www.w3.org/2000/svg">{points}</svg>;
}
