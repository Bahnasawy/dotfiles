#!/bin/sh
# Register the local plugin marketplaces in this repo and install their plugins.
# Marketplace registration is per machine (~/.claude/plugins/known_marketplaces.json),
# so paths are resolved here instead of being hardcoded in settings.json.
set -eu
dir=$(cd "$(dirname "$0")" && pwd)

for m in "$dir"/*/.claude-plugin/marketplace.json; do
  root=$(dirname "$(dirname "$m")")
  name=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["name"])' "$m")
  claude plugin marketplace add "$root" || claude plugin marketplace update "$name" || true
  for p in $(python3 -c 'import json,sys;print(" ".join(p["name"] for p in json.load(open(sys.argv[1]))["plugins"]))' "$m"); do
    claude plugin install "$p@$name" || true
  done
done
