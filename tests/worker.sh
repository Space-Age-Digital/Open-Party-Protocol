#!/usr/bin/env bash
# The protocol tests against the Cloudflare version, run locally with wrangler (no account needed).
set -euo pipefail
cd "$(dirname "$0")/.."
log=$(mktemp)
setsid npx wrangler dev --config packages/server/wrangler.jsonc --port 8787 --var RATE_PER_MINUTE:10000 >"$log" 2>&1 &
pid=$!
trap 'kill -- -$pid 2>/dev/null || true' EXIT  # the whole group: wrangler starts children
for _ in $(seq 60); do curl -sf --noproxy '*' http://localhost:8787/ >/dev/null && break; sleep 1; done
OPP_SERVER=http://localhost:8787 node --test tests/protocol.ts || { cat "$log"; exit 1; }
