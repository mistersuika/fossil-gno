import { commitment } from './commitment.ts';
import { config } from './config.ts';
import { requireContext } from './claimValidation.ts';
import type { Claim, VoteRecord } from './rpc.ts';

// Only the length-delimited fields of Gno v1.9 std.Tx, Any and vm.MsgCall.
// Unknown wire types, duplicate scalar fields and non-canonical lengths fail closed.
// A receipt is already hash-checked. Its contents never enter persistent storage.
function fields(bytes: string, last: number, repeated: number) {
  const values: string[][] = Array.from({length:last + 1}, () => []);
  let previous = 0;
  for (let i=0; i<bytes.length;) {
    const tag = bytes.charCodeAt(i++);
    const index = tag >> 3;
    requireContext((tag & 7) === 2 && index >= 1 && index <= last &&
      (index > previous || (index === previous && index === repeated)) &&
      values[index].length < 6);
    previous = index;
    let size = 0;
    for (let shift=0; ; shift+=7) {
      requireContext(shift <= 14 && i < bytes.length);
      const b = bytes.charCodeAt(i++);
      size += (b & 127) * 2**shift;
      if (b < 128) {
        requireContext(!shift || b !== 0);
        break;
      }
    }
    requireContext(i + size <= bytes.length);
    values[index].push(bytes.slice(i, i + size));
    i += size;
  }
  return values;
}

export async function matchesArchive(bytes: string, account: string, claim: Claim, record: VoteRecord,
  pending: {id:number; func:string; commitment?:string}) {
  const tx = fields(bytes, 4, 3);
  requireContext(tx[1].length === 1 && claim.id === pending.id && claim.chainId === config.chainId);
  const any = fields(tx[1][0], 2, 0);
  requireContext(any[1][0] === '/vm.m_call' && any[2].length === 1);
  const call = fields(any[2][0], 6, 6);
  const args = call[6];
  requireContext(call[1][0] === account && call[4][0] === config.realm &&
    call[5][0] === pending.func && args[0] === String(claim.id));
  if (pending.func === 'Reveal') {
    requireContext(!call[2].length && record.revealed && args.length === 3 && args[1] === String(record.vote));
    // Recompute from the already public transaction, including after reload.
    return pending.commitment === await commitment({chainId:claim.chainId, realm:config.realm,
      claimId:BigInt(claim.id), address:account, vote:record.vote, saltHex:args[2]});
  }
  if (pending.func === 'ClaimReward') return !call[2].length && args.length === 1 && record.claimed;
  requireContext(call[2][0] === String(claim.stake)+'ugnot');
  if (pending.func === 'Commit') return args.length === 2 && args[1] === pending.commitment;
  const utf8 = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  const text = (raw:string) => utf8.decode(Uint8Array.from(raw,c=>c.charCodeAt(0)));
  return pending.func === 'Submit' && claim.proposer === account && args.length === 6 &&
    text(args[1]) === claim.title && text(args[2]) === claim.description && text(args[3]) === claim.category &&
    args[4] === pending.commitment && args[5] === String(claim.stake);
}
