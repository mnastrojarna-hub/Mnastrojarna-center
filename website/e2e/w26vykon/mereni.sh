#!/bin/bash
# Sady měření výkonu velkých sestav (.github/workflows/mereni-vykonu.yml; jde pustit i ručně: bash e2e/w26vykon/mereni.sh otaceni).
# Změna tohoto souboru na pracovní větvi měření spustí. Každé číslo se měří třikrát.
set -e
[ "$1" = seznam ] && { echo '["odezva-4a","odezva-4b","odezva-4c","odezva-3a","odezva-3b","odezva-3c","odezva-2a","odezva-2b","jadra-4","jadra-3"]'; exit 0; }
cd "$(dirname "$0")/../.."
export E2E_BIG_DIR="${E2E_BIG_DIR:-${RUNNER_TEMP:-/tmp}/mereni}" E2E_BASE="${E2E_BASE:-http://127.0.0.1:4191}"
mkdir -p "$E2E_BIG_DIR"
if ! curl -sf "$E2E_BASE/cad/" >/dev/null; then node e2e/lib/static.mjs out 4191 & SRV=$!; trap 'kill $SRV' EXIT; sleep 2; fi
nproc; free -m | sed -n 2p
soubor() { # 3000 | b30000
  local f="$E2E_BIG_DIR/mn-perf-$1.step"
  [ -s "$f" ] || { case $1 in b*) node scripts/gen-perf-asm.mjs --bolts "${1#b}" --out "$f";; *) node scripts/gen-perf-asm.mjs --parts "$1" --out "$f";; esac | grep MB; }
}
case $1 in
  otaceni)
    for p in 300 3000 6000 b30000; do
      soubor $p
      for i in 1 2 3; do uptime; E2E_PERF_PARTS=$p node e2e/cad-perf-orbit.e2e.cjs || true; done
      case $p in 6000|b30000) for i in 1 2 3; do echo "odlehčené otáčení $p"; E2E_PERF_LIGHT=1 E2E_PERF_PARTS=$p node e2e/cad-perf-orbit.e2e.cjs || true; done;; esac
      rm -f "$E2E_BIG_DIR/mn-perf-$p.step"
    done ;;
  jadra-*) # doba otevření 3 000 dílů podle počtu jader procesoru
    soubor 3000
    for i in 1 2; do uptime; E2E_CORES=${1#jadra-} E2E_PERF_PARTS=3000 node e2e/cad-perf-orbit.e2e.cjs || true; done ;;
  odezva-*) # první běh po startu stroje je nejpomalejší, proto víc strojů a pár běhů
    c=${1#odezva-}
    for i in 1 2 3; do uptime; E2E_CORES=${c%[abc]} node e2e/w26vykon/cad-perf-longest.e2e.cjs || true; done ;;
  otevreni-*)
    p=${1#otevreni-}
    soubor $p
    for i in 1 2 3; do uptime; E2E_REOPEN_ONLY=measure E2E_PERF_PARTS=$p node e2e/w26vykon/cad-perf-reopen.e2e.cjs || true; done ;;
esac
