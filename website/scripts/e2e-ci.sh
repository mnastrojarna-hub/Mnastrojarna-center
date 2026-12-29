#!/usr/bin/env bash
# Zkoušky v prohlížeči nad hotovým sestavením. Použití: scripts/e2e-ci.sh <složka out> <složka výstupu> <díl> <počet dílů>
set -uo pipefail
out=$1; d=$2; dil=$3; n=$4; port=3291; mkdir -p "$d"
# CLI ze stejného sestavení (zkoušky porovnávající prohlížeč s CLI)
[ -d public/cad/cli ] || cp -r "$out/cad/cli" public/cad/cli
node e2e/lib/static.mjs "$out" $port & srv=$!; trap 'kill $srv' EXIT; sleep 1
export E2E_BASE=http://127.0.0.1:$port
# řádek seznamu = název zkoušky a za mezerou volitelně PROM=hodnota (část dlouhé zkoušky, ať se vejde do dílu)
bad=0; i=0; ran=0
while read -r t arg; do
  case "$t" in ''|\#*) continue;; esac
  i=$((i+1)); [ $(( (i-1) % n + 1 )) -eq "$dil" ] || continue
  f=e2e/$t.e2e.cjs; [ -f "$f" ] || f=e2e/$t.cjs; env=(); [ -z "$arg" ] || { env=("$arg"); t="$t-$(tr -c 'A-Za-z0-9\n' _ <<< "$arg")"; }; mkdir -p "$d/$t"
  D="$d/$t/" timeout 1800 env "${env[@]}" node "$f" "$d/$t/" > "$d/$t.txt" 2>&1 < /dev/null; c=$?
  ok=$(grep -cE '^ *(ok|✓|OK)' "$d/$t.txt"); fail=$(grep -cE '^ *(FAIL|✗)' "$d/$t.txt"); ran=$((ran+1))
  echo "$t kod=$c ok=$ok fail=$fail"
  # zkoušky výkonu: naměřené hodnoty i u zeleného běhu, ať je vidět vývoj
  case "$t" in *perf*) grep -E '[0-9] (ms|MB|snímků/s)' "$d/$t.txt" | grep -vE '^ *(ok|✓|OK|FAIL|✗)' | cut -c1-260 | head -12;; esac
  if [ $c -ne 0 ] || [ "$fail" -ne 0 ] || [ "$ok" -eq 0 ]; then bad=1; grep -E '^ *(FAIL|✗)' "$d/$t.txt" | head -20; tail -n 5 "$d/$t.txt"; fi
done < e2e/ci-seznam.txt
[ $ran -gt 0 ] || { echo "Díl $dil nemá žádnou zkoušku."; exit 1; }
exit $bad
