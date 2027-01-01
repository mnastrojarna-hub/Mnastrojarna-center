#!/usr/bin/env bash
# Sestaví obraz výpočetního serveru a spustí v něm jednu úlohu; STEP musí být stejný jako z příkazu mcad. Po sobě uklidí jen svůj kontejner.
set -euo pipefail
cd "$(dirname "$0")/.."
N="mcad-server-zkouska-$$"
P="${PORT:-8796}"
T=$(mktemp -d)
trap 'docker logs "$N" 2>&1 | tail -5; docker rm -f "$N" >/dev/null 2>&1 || true; rm -rf "$T"' EXIT
docker build --network host -q -t mcad-server -f server/Dockerfile server/dist
docker run -d --name "$N" --network host --tmpfs /data:uid=1000,gid=1000,mode=700 --shm-size 2g --memory 4g --cap-drop ALL \
  --security-opt no-new-privileges --security-opt "seccomp=$PWD/server/seccomp.json" --security-opt systempaths=unconfined --security-opt apparmor=unconfined \
  -e MCAD_SERVER_AUTH=mistni -e MCAD_SERVER_HOST=127.0.0.1 -e "MCAD_SERVER_PORT=$P" -e MCAD_REPORT_URL=http://127.0.0.1:9/ mcad-server >/dev/null
for _ in $(seq 30); do curl -fs "http://127.0.0.1:$P/healthz" && break; sleep 1; done
echo
K=$(docker exec "$N" node /opt/mcad-server/server.mjs uzivatel --firma zkouska --jmeno jana)
DIL=e2e/dily-server/hranol.txt
ID=$(node -e 'console.log(JSON.stringify({script:require("fs").readFileSync(process.argv[1],"utf8"),formats:"step"}))' "$DIL" | curl -fs -H "Authorization: Bearer $K" -d @- "http://127.0.0.1:$P/v1/jobs" | node -pe 'JSON.parse(require("fs").readFileSync(0)).id')
R=$(curl -fs -H "Authorization: Bearer $K" "http://127.0.0.1:$P/v1/jobs/$ID?wait=55")
A=$(echo "$R" | node -pe 'const r=JSON.parse(require("fs").readFileSync(0));console.error(r.status,r.seconds+" s",r.peak_mb+" MB");r.files.find((f)=>f.format==="step").sha256')
MCAD_REPORT_URL=http://127.0.0.1:9/ HOME="$T" node server/dist/cad/mcad.mjs run "$DIL" --out "$T/o" --formats step >/dev/null 2>&1 || true
B=$(sha256sum "$T"/o/*.step | cut -d' ' -f1)
[ "$A" = "$B" ] || { echo "CHYBA: STEP z kontejneru ($A) a z příkazu ($B) se liší"; exit 1; }
echo "ok   kontejner: úloha doběhla, STEP stejný jako z příkazu mcad"
