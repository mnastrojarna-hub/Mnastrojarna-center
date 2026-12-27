#!/bin/bash
# Sady měření výkonu velkých sestav (.github/workflows/mereni-vykonu.yml; jde pustit i ručně: bash e2e/w26vykon/mereni.sh otaceni-300).
# Změna tohoto souboru na pracovní větvi měření spustí. Každé číslo se měří třikrát.
set -e
# Co měřit příštím pushem (poslední změna: přizpůsobení pohledu stranou). Všechny sady: odezva-a..d (první otevření na čtyřech strojích), otaceni-300|3000|6000|b30000, otevreni-3000|b30000.
SADY="odezva-a odezva-b odezva-c odezva-d"
# S čím srovnat odezvu na témže stroji (celý hash commitu, prázdné = s ničím)
ZAKLAD="9733690732ce429b8eee07486011f865a6f5b080"
[ "$1" = zaklad ] && { echo "$ZAKLAD"; exit 0; }
[ "$1" = seznam ] && { printf '["%s"]\n' "${SADY// /\",\"}"; exit 0; }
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
  otaceni-*)
    p=${1#otaceni-}
    soubor $p
    for i in 1 2 3; do uptime; E2E_PERF_PARTS=$p node e2e/cad-perf-orbit.e2e.cjs || true; done
    for i in 1 2 3; do echo "zapnuté „Při otáčení jen velké díly“"; E2E_PERF_LIGHT=1 E2E_PERF_PARTS=$p node e2e/cad-perf-orbit.e2e.cjs || true; done ;;
  odezva-*) # první běh po startu stroje je nejpomalejší, proto víc strojů a pár běhů
    # 5 kol, sestavení se střídají; na strojích a, c začíná základ, na b, d tahle větev (první běh je studený)
    [ -d out-zaklad ] && { node e2e/lib/static.mjs out-zaklad 4192 & SRV2=$!; trap 'kill $SRV $SRV2' EXIT; sleep 1; }
    odezva() { [ "$1" = zaklad ] && { [ -d out-zaklad ] || return 0; }; echo "sestavení: $1"; if [ "$1" = zaklad ]; then E2E_BASE=http://127.0.0.1:4192 node e2e/cad-perf-responsive.e2e.cjs || true; else node e2e/cad-perf-responsive.e2e.cjs || true; fi; }
    for i in 1 2 3 4 5; do uptime; case $1 in *-a|*-c) odezva zaklad; odezva vetev;; *) odezva vetev; odezva zaklad;; esac; done
    for co in otevření kolize; do E2E_LONGEST=$co node e2e/w26vykon/cad-perf-longest.e2e.cjs || true; done ;;
  otevreni-*)
    p=${1#otevreni-}
    soubor $p
    for i in 1 2 3; do uptime; E2E_REOPEN_ONLY=measure E2E_PERF_PARTS=$p node e2e/w26vykon/cad-perf-reopen.e2e.cjs || true; done ;;
esac
