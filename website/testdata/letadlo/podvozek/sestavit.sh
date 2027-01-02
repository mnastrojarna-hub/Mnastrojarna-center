#!/bin/bash
# Postaví hlavní podvozek z textů: díly s výkresy → normálie → podsestavy → celek → kolize, výkres, STEP (a pohyb).
# bash sestavit.sh <cesta k mcad.mjs> <výstupní složka> [pohyb]
set -eu
here="$(cd "$(dirname "$0")" && pwd)"; cli="$(realpath "$1")"; out="$(mkdir -p "$2" && cd "$2" && pwd)"
. "$here/spolecne.sh"
ls "$here"/*.txt "$here/sestavy/normalie.txt" | dily
for f in "$here"/sestavy/P0[1-9]-*.txt "$here"/sestavy/P1[0-3]-*.txt; do stav "$f" "$(basename "$f" .txt)"; done
celek "$here/sestavy" "${3:-}"
