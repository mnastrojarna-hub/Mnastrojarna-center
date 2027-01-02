#!/bin/bash
# Postaví trojsedadlo z textů: díly s výkresy → normálie → podsestavy → celek → kolize, výkres, STEP → tři řady za sebou;
# s „pohyb“ i sklopení opěradla, loketní opěrky a stolku, s „pevnost“ výpočty při 9 g (asi 15 minut).
# bash sestavit.sh <cesta k mcad.mjs> <výstupní složka> [pohyb] [pevnost]
set -eu
here="$(cd "$(dirname "$0")" && pwd)"; cli="$(realpath "$1")"; out="$(mkdir -p "$2" && cd "$2" && pwd)"; co=" ${3:-} ${4:-} "
. "$here/../podvozek/spolecne.sh"
S="$here/sestavy"
ls "$here"/*.txt "$S/normalie.txt" | dily
for f in "$S"/S06-*.txt "$S"/S01-*.txt "$S"/S02-operadlo.txt "$S"/S0[345]-*.txt; do stav "$f" "$(basename "$f" .txt)"; done
[[ "$co" == *" pohyb "* ]] && p=pohyb || p=""
celek "$S" "$p"
stav "$S/P30-rada.txt" rada
if [ -n "$p" ]; then
  grep -v "^stav\|^kolize\|^výkres" "$S/S02-operadlo.txt" | cat - "$S/S02-pohyb.txt" > "$out/stolek.txt"; stav "$out/stolek.txt" stolek
fi
if [[ "$co" == *" pevnost "* ]]; then
  stav "$S/P40-pevnost.txt" pevnost
  grep -aE '^= L[0-9]+ strength' "$out/log/pevnost.log" | grep -av progress | grep -aoE 'strength "[^"]*"|vm.max=[^ ]*|safety=[^ ]*' | paste - - -
fi
