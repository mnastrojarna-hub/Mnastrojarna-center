#!/bin/bash
# Postaví celý motor z textů: díly → podsestavy → celek → kolize. Chyby se odsud neodesílají (zkušební běh).
set -eu
export MCAD_REPORT_URL=http://127.0.0.1:9/ MNCAD_REPORT_URL=http://127.0.0.1:9/ LC_ALL=C.UTF-8
here="$(cd "$(dirname "$0")" && pwd)"; cli="$(realpath "$1")"; out="$(mkdir -p "$2" && cd "$2" && pwd)"
mkdir -p "$out/mcad" "$out/log"
stav() { # <text> <jméno běhu>
  local d="$out/beh/$2"; mkdir -p "$d"
  node "$cli" run "$1" --files "$out/mcad" --out "$d" --formats mcad --full --timeout 6000 --max-mem 7000 > "$out/log/$2.log" 2>&1 || { echo "CHYBA $2 (log/$2.log)"; return 1; }
  cp "$d"/*.mcad "$out/mcad/"; echo "ok $2"
}
export -f stav; export here cli out
ls "$here"/dily/*.txt | xargs -P 3 -I{} bash -c 'stav "{}" "dil-$(basename "{}" .txt)"'
for f in "$here"/sestavy/*.txt; do [ "$(basename "$f")" = motor.txt ] || stav "$f" "$(basename "$f" .txt)"; done
stav "$here/sestavy/motor.txt" motor
printf 'otevřít "Proudový motor.mcad"\nstav\nkolize\n' > "$out/kolize.txt"
stav "$out/kolize.txt" kolize; grep -aE '^(D|Σ)' "$out/log/kolize.log"
