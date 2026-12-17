const localRealm = 'gno.land/r/suika/fossil/v1';
export const localEndpoint = 'http://127.0.0.1:26657';
const profiles = {
  local: { chainId: 'dev', rpc: '/rpc', realm: localRealm },
  onyx: {
    chainId: 'onyx-1', rpc: 'https://rpc.onyx.testnets.gno.land:443',
    realm: 'gno.land/r/g1xng0aea0kw87vcppm8r4dw0qydg0sxwu577ph7/fossil/v1',
  },
  mainnet: {
    chainId: 'gnoland-1', rpc: 'https://rpc.gno.land:443',
    realm: 'gno.land/r/g1xng0aea0kw87vcppm8r4dw0qydg0sxwu577ph7/fossil/v1',
  },
  // The existing fictional commitments use the local v1 domain, without an endpoint.
  preview: { chainId: 'dev', rpc: '', realm: localRealm },
  disabled: { chainId: '', rpc: '', realm: '' },
} as const;

function selectProfile(): keyof typeof profiles {
  const name = process.env.NEXT_PUBLIC_FOSSIL_PROFILE;
  if (name !== 'local' && name !== 'onyx' && name !== 'mainnet' && name !== 'preview') return 'disabled';
  const p = profiles[name];
  const chain = process.env.NEXT_PUBLIC_GNO_CHAIN_ID;
  const rpc = process.env.NEXT_PUBLIC_GNO_RPC;
  const realm = process.env.NEXT_PUBLIC_GNO_REALM;
  // Legacy variables can only assert values, never supply destinations.
  if ((chain !== undefined && chain !== p.chainId) || (rpc !== undefined && rpc !== p.rpc) ||
      (realm !== undefined && realm !== p.realm)) return 'disabled';
  return name;
}

const profile = selectProfile();
export const config = Object.freeze({ profile, ...profiles[profile], pageSize: 10 });
export function isLocalConfiguration(): boolean {
  return profile === 'local';
}
