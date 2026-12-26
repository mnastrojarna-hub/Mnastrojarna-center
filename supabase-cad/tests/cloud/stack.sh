#!/usr/bin/env bash
# Místní Supabase (databáze + Storage API + PostgREST) pro zkoušku cloudové mezipaměti MNCADu. Nic nejde na ostrý projekt.
#   stack.sh up      spustí kontejnery, nasadí migraci ../../migrations/20261226120000_cad_cloud_cache.sql, opravu 20261226190000 a bránu na 127.0.0.1:8700
#   stack.sh down    kontejnery i data smaže
#   stack.sh psql …  dotaz do databáze;   stack.sh files   soubory, které úložiště opravdu má na disku
# Klíče jsou náhodné a platí jen pro tyto kontejnery.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
D="${CLOUD_DIR:-/tmp/mncad-cloud-stack}"
PG=54329 ST=54330 RS=54331 GW="${CLOUD_PORT:-8700}"
db() { docker exec -i -e PGPASSWORD=test mncad-cloud-db psql -q -U supabase_admin -h 127.0.0.1 -p 54329 -d postgres -v ON_ERROR_STOP=1 "$@"; }
case "${1:-up}" in
  down)
    [ -f "$D/gateway.pid" ] && kill "$(cat "$D/gateway.pid")" 2>/dev/null || true
    docker rm -f mncad-cloud-db mncad-cloud-storage mncad-cloud-rest >/dev/null 2>&1 || true
    docker volume rm mncad-cloud-files >/dev/null 2>&1 || true
    rm -rf "$D" ;;
  psql) shift; db "$@" ;;
  files) docker exec mncad-cloud-storage sh -c 'find /data -type f | grep cad-cloud | wc -l' ;;
  up)
    mkdir -p "$D"
    SECRET=$(openssl rand -hex 32)
    jwt() { node -e 'const c=require("crypto"),b=(x)=>Buffer.from(JSON.stringify(x)).toString("base64url"),h=b({alg:"HS256",typ:"JWT"})+"."+b({role:process.argv[2],iss:"test",iat:1,exp:4102444800});console.log(h+"."+c.createHmac("sha256",process.argv[1]).update(h).digest("base64url"))' "$SECRET" "$1"; }
    ANON=$(jwt anon) SERVICE=$(jwt service_role)
    docker run -d --name mncad-cloud-db --network host -e POSTGRES_PASSWORD=test -e PGPORT=$PG -e POSTGRES_PORT=$PG -e JWT_SECRET="$SECRET" -e JWT_EXP=3600 supabase/postgres:17.12.0.013 postgres -c config_file=/etc/postgresql/postgresql.conf -p $PG -c listen_addresses=127.0.0.1 >/dev/null
    for _ in $(seq 60); do docker exec -e PGPASSWORD=test mncad-cloud-db psql -U supabase_admin -h 127.0.0.1 -p $PG -d postgres -c 'select 1' >/dev/null 2>&1 && break; sleep 2; done
    docker exec -i -e PGPASSWORD=test mncad-cloud-db psql -q -U supabase_admin -h 127.0.0.1 -p $PG -d postgres -c "alter role authenticator password 'test'; alter role supabase_storage_admin password 'test';"
    docker run -d --name mncad-cloud-storage --network host -v mncad-cloud-files:/data -e SERVER_HOST=127.0.0.1 -e SERVER_PORT=$ST -e SERVER_ADMIN_PORT=54332 -e ANON_KEY="$ANON" -e SERVICE_KEY="$SERVICE" -e PGRST_JWT_SECRET="$SECRET" -e AUTH_JWT_SECRET="$SECRET" \
      -e DATABASE_URL="postgres://supabase_storage_admin:test@127.0.0.1:$PG/postgres" -e FILE_SIZE_LIMIT=52428800 -e STORAGE_BACKEND=file -e FILE_STORAGE_BACKEND_PATH=/data -e TENANT_ID=stub -e REGION=stub -e GLOBAL_S3_BUCKET=stub -e ENABLE_IMAGE_TRANSFORMATION=false supabase/storage-api:v1.112.46 >/dev/null
    for _ in $(seq 60); do curl -sf "http://127.0.0.1:$ST/status" >/dev/null && break; sleep 1; done
    # úklid v testu volá bránu na tomto počítači; jinak je migrace beze změny
    sed "s#'https://qoquknfrhhahlmwznvff.supabase.co'#'http://127.0.0.1:$GW'#" "$here/../../migrations/20261226120000_cad_cloud_cache.sql" "$here/../../migrations/20261226190000_cad_cloud_read_operation.sql" |
      docker exec -i -e PGPASSWORD=test mncad-cloud-db psql -q -U "${CLOUD_ROLE:-postgres}" -h 127.0.0.1 -p $PG -d postgres -v ON_ERROR_STOP=1 >"$D/migration.log"
    docker run -d --name mncad-cloud-rest --network host -e PGRST_DB_URI="postgres://authenticator:test@127.0.0.1:$PG/postgres" -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET="$SECRET" -e PGRST_SERVER_HOST=127.0.0.1 -e PGRST_SERVER_PORT=$RS postgrest/postgrest:v16.8 >/dev/null
    ANON="$ANON" ST=$ST RS=$RS GW=$GW nohup node "$here/gateway.mjs" >"$D/gateway.log" 2>&1 &
    echo $! >"$D/gateway.pid"
    for _ in $(seq 30); do curl -sf -X POST "http://127.0.0.1:$GW/rest/v1/rpc/cad_cloud_status" -H 'content-type: application/json' -d '{}' && break; sleep 1; done
    echo ;;
esac
