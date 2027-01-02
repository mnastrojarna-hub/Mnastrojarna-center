#!/bin/bash
# Postaví podvozek z textů: díly → normálie → podsestavy → celek → kolize, výkres, STEP. Chyby se odsud neodesílají (zkušební běh).
# bash sestavit.sh <cesta k mcad.mjs> <výstupní složka> [pohyb]
set -eu
export MCAD_REPORT_URL=http://127.0.0.1:9/ MNCAD_REPORT_URL=http://127.0.0.1:9/ LC_ALL=C.UTF-8
here="$(cd "$(dirname "$0")" && pwd)"; cli="$(realpath "$1")"; out="$(mkdir -p "$2" && cd "$2" && pwd)"
mkdir -p "$out/mcad" "$out/log"
stav() { # <text> <jméno běhu>; výkresy dílů se tu nedělají, rozhoduje uložený díl
  local d="$out/beh/$2"; mkdir -p "$d"
  if [ "$2" = celek ]; then cp "$1" "$d/vstup.txt"; else grep -v "^výkres\|^export" "$1" > "$d/vstup.txt"; fi
  node "$cli" run "$d/vstup.txt" --files "$out/mcad" --out "$d" --formats mcad --full --timeout 3000 > "$out/log/$2.log" 2>&1 || { echo "CHYBA $2 (log/$2.log)"; grep -a '✗' "$out/log/$2.log" | head -3; return 1; }
  cp "$d"/*.mcad "$out/mcad/"; echo "ok $2 $(grep -a 'clash=' "$out/log/$2.log" | grep -ao 'clash=[^ ]*' | tail -1)"
}
export -f stav; export here cli out
ls "$here"/*.txt "$here/sestavy/normalie.txt" | xargs -P 2 -I{} bash -c 'stav "{}" "dil-$(basename "{}" .txt)"'
for f in "$here"/sestavy/P0[1-9]-*.txt "$here"/sestavy/P10-noha.txt; do stav "$f" "$(basename "$f" .txt)"; done
cat "$here/sestavy/P20-hlavni-podvozek.txt" "$here/sestavy/P22-vykres.txt" > "$out/celek.txt"; stav "$out/celek.txt" celek
grep -aE '^(D "Hlavní|Σ)' "$out/log/celek.log" | tail -2
# pohyb zatahování s kontrolou kolizí v celém rozsahu (asi 5 min): třetí parametr „pohyb“
[ "${3:-}" = pohyb ] || exit 0
cat "$here/sestavy/P20-hlavni-podvozek.txt" "$here/sestavy/P21-pohyb.txt" > "$out/pohyb.txt"; stav "$out/pohyb.txt" pohyb
grep -aE '^= L.* motion.*clash.steps|^⚠|motion.proof' "$out/log/pohyb.log" | tail -6
