#!/usr/bin/env -S nix shell nixpkgs#bash nixpkgs#curl nixpkgs#jq nixpkgs#gawk --command bash
# Pin sources.json to the latest bun GitHub release (or the version given as $1,
# e.g. 1.5.0). Hashes come from the release's SHASUMS256.txt, so no binaries are
# downloaded.
set -euo pipefail

repo=oven-sh/bun
dir=$(cd "$(dirname "$0")" && pwd)

if [[ -n ${1:-} ]]; then
  tag=bun-v${1#bun-v}
else
  tag=$(curl -fsSL "https://api.github.com/repos/$repo/releases/latest" | jq -r .tag_name)
fi
version=${tag#bun-v}
sums=$(curl -fsSL "https://github.com/$repo/releases/download/$tag/SHASUMS256.txt")

declare -A assets=(
  [x86_64-linux]=bun-linux-x64.zip
  [aarch64-linux]=bun-linux-aarch64.zip
  [x86_64-darwin]=bun-darwin-x64.zip
  [aarch64-darwin]=bun-darwin-aarch64.zip
)

json=$(jq -n --arg v "$version" '{version: $v, assets: {}}')
for system in $(printf '%s\n' "${!assets[@]}" | sort); do
  name=${assets[$system]}
  hex=$(awk -v n="$name" '$2 == n { print $1 }' <<<"$sums")
  [[ -n $hex ]] || { echo "no checksum for $name in $tag" >&2; exit 1; }
  sri=$(nix hash convert --hash-algo sha256 --to sri "$hex")
  json=$(jq --arg s "$system" --arg n "$name" --arg h "$sri" '.assets[$s] = {name: $n, hash: $h}' <<<"$json")
done

printf '%s\n' "$json" >"$dir/sources.json"
echo "bun pinned to $version"
