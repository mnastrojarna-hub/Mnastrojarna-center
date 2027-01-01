#!/usr/bin/env bash
# Pobídne web, aby si nainstaloval vydání z GitHubu, a ověří, že opravdu běží. Volá .github/workflows/web-deploy.yml.
# Proměnné: WEB, SHA (commit vydání), VERZE (verze MCADu ve vydání), POKUSU (kolikrát zkusit spojení, výchozí 12), PAUZA (s, výchozí 15).
# Kódy: 0 = na webu běží nová verze · 75 = na web se nedá dovolat (zkusit z jiného stroje) · 1 = skutečná chyba nasazení
set -uo pipefail
: "${WEB:?}" "${SHA:?}" "${VERZE:?}"
POKUSU=${POKUSU:-12}; PAUZA=${PAUZA:-15}; TMP=$(mktemp)
trap 'rm -f "$TMP"' EXIT

C=000
for i in $(seq 1 "$POKUSU"); do
  C=$(curl -sS -m 20 -o "$TMP" -w '%{http_code}' "$WEB/nasazeni/?stav") || C=000
  [ "$C" = 000 ] || break
  [ "$i" = "$POKUSU" ] || sleep "$PAUZA"
done
if [ "$C" = 000 ]; then
  echo "::warning::Vydání je hotové, ale tento stroj se na $WEB nedovolal."
  exit 75
fi
# ochrana hostingu občas odmítne sdílenou adresu stroje GitHubu (odpoví 200 s prostým textem) – vydání za to nemůže
if grep -qi 'IP address may be blocked' "$TMP"; then
  echo "::warning::Hosting odmítl adresu tohoto stroje, zkusí to jiný."
  exit 75
fi
grep -q '"ok":true' "$TMP" || { echo "::error::Aktualizační skript na webu odpověděl $C: $(head -c 300 "$TMP")"; exit 1; }
cat "$TMP"; echo

fails=0; hotovo=
for _ in $(seq 1 120); do
  R=$(curl -sS -m 150 "$WEB/nasazeni/?krok" || true)
  echo "$R" | cut -c1-300
  S=$(node -e 'try{const r=JSON.parse(process.argv[1]);console.log(r.ok?r.state:"chyba")}catch{console.log("chyba")}' "$R")
  case "$S" in
    hotovo|aktualni)
      if echo "$R" | grep -q "$SHA"; then hotovo=1; break; fi
      sleep "$PAUZA" ;; # CDN GitHubu ještě vrací předchozí vydání
    chyba)
      fails=$((fails+1))
      if [ "$fails" -ge 8 ]; then
        [ -z "$R" ] && { echo "::warning::Spojení s $WEB se během nasazení ztratilo."; exit 75; }
        echo "::error::Nasazení selhalo: $R"; exit 1
      fi
      sleep "$PAUZA" ;;
    bezi|klid) sleep "$PAUZA" ;;
  esac
done
[ -n "$hotovo" ] || { echo "::error::Web nové vydání nenainstaloval včas."; exit 1; }

L=$(curl -fsS -m 30 "$WEB/cad/cli/latest.json?t=$SHA" | node -p "JSON.parse(require('fs').readFileSync(0,'utf8')).version")
echo "Na webu: $L, vydáno: $VERZE"
[ "$L" = "$VERZE" ] || { echo "::error::Na webu běží $L, čekala se $VERZE"; exit 1; }
curl -fsS -m 30 -o /dev/null "$WEB/cad/" || { echo "::error::Stránka /cad/ neodpovídá"; exit 1; }
# hned po výměně souborů umí hosting jednu žádost nechat viset (18: 30 s bez odpovědi, další za 1 s) – chyba je to, až když neodpoví pětkrát
sdileni=""
for _ in 1 2 3 4 5; do
  curl -fsS -m 30 "$WEB/cad/share/?ping" | grep -q '"ok":true' && { sdileni=1; break; }
  sleep "$PAUZA"
done
[ -n "$sdileni" ] || { echo "::error::Sdílení odkazem neodpovídá"; exit 1; }
[ -z "${GITHUB_STEP_SUMMARY:-}" ] || echo "### Web nasazen: MCAD $VERZE" >> "$GITHUB_STEP_SUMMARY"
