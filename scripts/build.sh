#!/usr/bin/env bash
set -euo pipefail

project_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
dist_root="$project_root/dist"

rm -rf "$dist_root"
mkdir -p "$dist_root/server" "$dist_root/.openai"
node "$project_root/scripts/pack-worker.mjs"
manifest="$project_root/.openai/hosting.json"
if [[ ! -f "$manifest" ]]; then
  manifest="$project_root/.openai/hosting.example.json"
  echo "Using the example manifest for local validation. Configure a private Site before deployment."
fi
cp "$manifest" "$dist_root/.openai/hosting.json"

echo "Built $dist_root"
