# FOSSIL

*A record of collective belief.*

FOSSIL is an archive on Gno.land. People take a position on a claim, keep their
vote private until voting closes, then reveal it. The archive preserves what
participants believed at that moment. A majority is a record of agreement,
not proof that a statement is true.

**[Mainnet realm](https://gno.land/r/g1xng0aea0kw87vcppm8r4dw0qydg0sxwu577ph7/fossil/v1)** ·
`gnoland-1` · Publication block `2332829` ·
[White paper source](web/src/app/whitepaper/page.tsx)

The mainnet contract is live. **This web client is read-only on mainnet and Onyx.**
Connecting Adena does not enable financial transactions. No wallet or funds are
needed to explore the Design Lab.

## Run the web client

Use Node.js 26.10.0 and npm 11.19.1 for the tested setup. Run the following in a
POSIX shell from the repository root. The lockfile pins the dependency tree.
A fresh install requires access to the npm registry.

```sh
cd web
npm ci
npm test
export NEXT_PUBLIC_FOSSIL_PROFILE=mainnet
npm run build -- --webpack
./node_modules/.bin/tsc --noEmit
npm start
```

Open [FOSSIL](http://127.0.0.1:3000), the
[archive](http://127.0.0.1:3000/archive) or the
[white paper](http://127.0.0.1:3000/whitepaper). The browser reads from
`https://rpc.gno.land:443`. Use the same profile at build and start time.
No API token, private key or environment file is required.

### Design Lab

From a second terminal at the repository root:

```sh
cd web
NEXT_PUBLIC_FOSSIL_PROFILE=preview FOSSIL_NEXT_DIST_DIR=.next-preview npm run dev -- --webpack --port 3218
```

Open [Design Lab](http://127.0.0.1:3218/preview). The lab uses fictional
accounts, claims and balances. Its examples are separate from mainnet.
Use only throwaway passphrases for test backups. The preview route is excluded
from production builds.

## How a claim works

- The proposer sets a common stake and casts the first sealed vote. The minimum
  stake is 2 GNOT. At that stake, 3 GNOT is a suggested budget including fees
  and storage, not a guaranteed ceiling.
- Voting lasts 72 hours. Participants then have 48 hours to reveal. Keep the
  encrypted backup and its passphrase separately. The wallet alone cannot
  reconstruct a lost vote secret.
- Only revealed votes count. A simple majority decides the outcome, with no
  quorum. Losing and unrevealed stakes fund the distribution. The proposer
  receives 3% of lost stakes rounded down to whole ugnot. FOSSIL takes 0%.
- A tie returns eligible stakes and shares the remaining pool among revealers.
  With no reveals, each participant can reclaim their stake once.
- STRATUM presents an individual archive using a deterministic composition.
  A revealed vote replaces the sealed commitment in the ordered register.

## Verify the contract

[mainnet/](mainnet/) contains the three V1 publication files and their SHA-256
checksums. [realm/](realm/) contains the local test variant, including file
tests. The module path and the commitment domain's realm path differ between
the two variants. Do not mix vote backups or hashes across networks.

```sh
(cd mainnet && shasum -a 256 -c SHA256SUMS)
```

For the regression suite, install the [Gno v1.8.0 CLI](https://github.com/gnolang/gno/tree/v1.8.0)
as `gno` on PATH, or set `GNO_BIN` to its absolute path. Run from the repository
root with `curl`, `tar`, `mktemp` and `shasum` available:

```sh
./scripts/check-gno.sh
```

The script verifies the publication files, fetches the pinned Gno source
archive, checks its digest, stages the AVL dependency in a temporary cache,
tests the local realm and lints both variants. No node, signing or deployment
is involved. These checks do not certify the live chain or replace an
independent security review.

## Source snapshot

This repository starts with a single source snapshot. The upstream references
below identify the inputs and are not commits in this new history.

- Web application and tests: `109dafece659b541af0a3b0e76685e46ac76e199`.
- V1 mainnet package: `cfec488ac5a9d7e55a9f1cec1de4aacbc799f5d3`.
- [Martian Mono](web/public/fonts/OFL-martianmono.txt) is bundled under the SIL Open Font License.

Never commit wallet files, passphrases, local configuration or reveal backups.

## Optional browser checks

The two standalone browser scripts are separate from `npm test`. In `web/`,
install their isolated runner and a compatible browser:

```sh
npm install --prefix .next-h3-tools --ignore-scripts --no-audit --no-fund playwright-core@1.63.0
node .next-h3-tools/node_modules/playwright-core/cli.js install chromium
```

With the mainnet build above, run
`NEXT_PUBLIC_FOSSIL_PROFILE=mainnet npm start -- --port 3194` in one terminal
and `node test/candidate-browser.mjs` in another, both in `web/`.
This check blocks off-origin requests and uses no wallet extension.

For the fictional backup flow, start the Design Lab on port 3193 instead of
3218, then run `NEXT_PUBLIC_FOSSIL_PROFILE=preview node test/h3-browser.mjs`
from `web/`. Stop each test server with Ctrl+C when finished.
