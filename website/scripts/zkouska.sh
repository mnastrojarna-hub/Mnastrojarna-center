#!/usr/bin/env bash
# Vlna 25 kolo 19 (N19-01): JEDINÝ obal pro každý příkaz zkoušky a vývojového testu MNCADu – i hák (mncad-stop.mjs,
# mncad-guard.mjs), smyčku a jednorázový příkaz mimo skript. Načte prostředí, které nikdy nepošle hlášení do skutečné
# Supabase: MNCAD_REPORT_URL na loopback (nebo ponechá vlastní loopback) a netguard (jen loopback, ani proxy tunel ven).
# Použití:  website/scripts/zkouska.sh node tools/sh.mjs …   ·   website/scripts/zkouska.sh npx vitest run …
#           eval "$(website/scripts/zkouska.sh --env)"   (vypíše export řádky pro celý shell)
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ng="$here/netguard.mjs"
url="${MNCAD_REPORT_URL:-}"
case "$url" in
  http://127.*|http://localhost*|http://\[::1\]*) ;;
  *) url="http://127.0.0.1:9/" ;;
esac
opts="${NODE_OPTIONS:-}"
case "$opts" in *"$ng"*) ;; *) opts="--import $ng${opts:+ $opts}" ;; esac
log="${NETGUARD_LOG:-$PWD/netguard.log}"
if [ "${1:-}" = "--env" ]; then
  printf 'export MNCAD_REPORT_URL=%q\nexport NODE_OPTIONS=%q\nexport NETGUARD_LOG=%q\n' "$url" "$opts" "$log"
  exit 0
fi
[ $# -gt 0 ] || { echo "použití: zkouska.sh <příkaz…> | --env" >&2; exit 2; }
export MNCAD_REPORT_URL="$url" NODE_OPTIONS="$opts" NETGUARD_LOG="$log"
exec "$@"
