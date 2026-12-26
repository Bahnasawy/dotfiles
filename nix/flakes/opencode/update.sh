#!/usr/bin/env -S nix shell nixpkgs#bash nixpkgs#curl nixpkgs#jq nixpkgs#gawk --command bash
# Pin sources.json to the latest opencode GitHub release (or the tag given as $1).
# Hashes come from the release's SHA256SUMS, so no binaries are downloaded.
set -euo pipefail

repo=sst/opencode
dir=$(cd "$(dirname "$0")" && pwd)

tag=${1:-$(curl -fsSL "https://api.github.com/repos/$repo/releases/latest" | jq -r .tag_name)}
version=${tag#v}
sums=$(curl -fsSL "https://github.com/$repo/releases/download/$tag/SHA256SUMS")

declare -A assets=(
  [x86_64-linux]=opencode-linux-x64.tar.gz
  [aarch64-linux]=opencode-linux-arm64.tar.gz
  [x86_64-darwin]=opencode-darwin-x64.zip
  [aarch64-darwin]=opencode-darwin-arm64.zip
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
echo "opencode pinned to $version"
