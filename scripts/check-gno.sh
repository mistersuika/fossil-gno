#!/bin/sh
# Local checks only. Run with the Gno v1.8.0 CLI on PATH.
set -eu
cd "$(dirname "$0")/.."
(cd mainnet && shasum -a 256 -c SHA256SUMS)
bin=$(command -v "${GNO_BIN:-gno}")
"$bin" version | grep -F 'v1.8.0'
work=$(mktemp -d "${TMPDIR:-/tmp}/fossil-check.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
curl -fsSL https://codeload.github.com/gnolang/gno/tar.gz/refs/tags/v1.8.0 -o "$work/gno.tgz"
echo "8c02780c3978303bb52c01bd93e0f4f112c990eb73a07de688a9ed0403a81b74  $work/gno.tgz" | shasum -a 256 -c -
tar -xzf "$work/gno.tgz" -C "$work"
export GNOROOT="$work/gno-1.8.0" GNOHOME="$work/home"
# Pin the AVL library in a disposable module cache. The marker is its package address.
modules="$GNOHOME/pkg/mod"
mkdir -p "$modules/gno.land/p/nt/avl" "$modules/.markers"
cp -R "$GNOROOT/examples/gno.land/p/nt/avl/v0" "$modules/gno.land/p/nt/avl/v0"
: > "$modules/.markers/g1zws0kzx0cugf0ajuqhaym7a7zsnqwhq2alnfa4"
cp -R realm mainnet gnowork.toml "$work/"
cd "$work"
"$bin" test ./realm/... -v
"$bin" lint ./realm/...
"$bin" lint ./mainnet/...
