#!/bin/bash
# Postaví příďový podvozek: vlastní díly, díly společné s hlavním podvozkem, podsestavy, celek (a pohyb).
# bash sestavit.sh <cesta k mcad.mjs> <výstupní složka> [pohyb]
set -eu
here="$(cd "$(dirname "$0")" && pwd)"; cli="$(realpath "$1")"; out="$(mkdir -p "$2" && cd "$2" && pwd)"; hlavni="$here/../podvozek"
. "$hlavni/spolecne.sh"
{ ls "$here"/*.txt "$here/sestavy/normalie.txt"
  for n in teleso-zamku viko-zamku cep-zamku pruzina-zamku cep-50-90 cep-50-110 cep-30-90 podlozka-cepu-50 podlozka-cepu-30 konzola-vzpery konzola-zavesu kladka-zavesu hak-zavesu; do echo "$hlavni/$n.txt"; done; } | dily
for f in "$here"/sestavy/P0[1-9]-*.txt "$here"/sestavy/P1[0-2]-*.txt; do stav "$f" "$(basename "$f" .txt)"; done
celek "$here/sestavy" "${3:-}"
