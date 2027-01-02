# Společné kroky stavby podvozků (hlavní i příďový); čeká proměnné cli a out. Chyby se odsud neodesílají (zkušební běh).
export MCAD_REPORT_URL=http://127.0.0.1:9/ MNCAD_REPORT_URL=http://127.0.0.1:9/ LC_ALL=C.UTF-8
mkdir -p "$out/mcad" "$out/log"
stav() { # <text> <jméno běhu> [formáty]; díl i podsestava se ukládají s výkresem – bez nich list celku nejde vydat
  local d="$out/beh/$2"; mkdir -p "$d"
  if [ -n "${3:-}" ]; then cp "$1" "$d/vstup.txt"; else grep -v "^export" "$1" > "$d/vstup.txt"; fi
  node "$cli" run "$d/vstup.txt" --files "$out/mcad" --out "$d" --formats "mcad${3:+,$3}" --full --timeout 3000 > "$out/log/$2.log" 2>&1 || { echo "CHYBA $2 (log/$2.log)"; grep -a '✗' "$out/log/$2.log" | head -3; return 1; }
  cp "$d"/*.mcad "$out/mcad/"; echo "ok $2 $(grep -a 'clash=' "$out/log/$2.log" | grep -ao 'clash=[^ ]*' | tail -1)"
}
export -f stav; export cli out
dily() { xargs -P 2 -I{} bash -c 'stav "{}" "dil-$(basename "{}" .txt)"'; }
celek() { # <složka sestavy> [pohyb] – výkres s kusovníkem do PDF, STEP; pohyb s kontrolou kolizí v celém rozsahu asi 5 min
  cat "$1"/P20-*.txt "$1/P22-vykres.txt" > "$out/celek.txt"; stav "$out/celek.txt" celek pdf,step
  grep -aE '^(D |Σ|F |✓ L.*kontrola STEP)' "$out/log/celek.log" | cut -c1-240 | tail -5
  [ "${2:-}" = pohyb ] || return 0
  cat "$1"/P20-*.txt "$1/P21-pohyb.txt" > "$out/pohyb.txt"; stav "$out/pohyb.txt" pohyb
  grep -aE '^= L.* motion.*clash.steps|^⚠|OVĚŘEN podle' "$out/log/pohyb.log" | cut -c1-400 | tail -6
}
