#!/bin/bash
[ "$1" = seznam ] && { echo '["a","b"]'; exit 0; }
cd "$(dirname "$0")/../.."
export E2E_BIG_DIR="$RUNNER_TEMP/mereni" E2E_BASE=http://127.0.0.1:4191; mkdir -p "$E2E_BIG_DIR"
node e2e/lib/static.mjs out 4191 & SRV=$!; sleep 2
for i in 1 2 3; do uptime; timeout 400 node e2e/cad-perf-responsive.e2e.cjs; done
kill $SRV; true
