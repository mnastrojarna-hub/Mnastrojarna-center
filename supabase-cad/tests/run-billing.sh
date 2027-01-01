#!/bin/bash
# Zkouška tarifů v jednorázové místní databázi PostgreSQL 16+; po sobě uklidí.
set -euo pipefail
R=$(cd "$(dirname "$0")/.." && pwd); B=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1); D=$(mktemp -d /var/tmp/cad-billing-XXXXXX)
cp "$R"/migrations/20261205150000_cad_agent_reports.sql "$R"/migrations/2026122809*.sql "$R"/migrations/20270101090000_cad_server.sql "$R"/tests/test_cad_billing.sql "$R"/tests/test_cad_server.sql "$D"/
cat > "$D/0.sql" <<'S'
create role anon; create role authenticated; create role service_role; create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
S
chmod 755 "$D"; chmod a+r "$D"/*
P=(); if [ "$(id -u)" = 0 ]; then chown postgres "$D"; P=(runuser -u postgres --); fi # server odmítá běžet pod rootem
cd /
trap '"${P[@]}" "$B/pg_ctl" -D "$D/d" -m immediate stop >/dev/null 2>&1; rm -rf "$D"' EXIT
"${P[@]}" "$B/initdb" -D "$D/d" -U postgres -A trust --locale=C.UTF-8 -E UTF8 >/dev/null
"${P[@]}" "$B/pg_ctl" -D "$D/d" -o "-k $D -c listen_addresses='' -c fsync=off" -l "$D/log" -w start >/dev/null
q() { "${P[@]}" "$B/psql" -h "$D" -U postgres -d postgres -qAt -v ON_ERROR_STOP=1 "$@"; }
for f in "$D"/0.sql "$D"/20[0-9][0-9]*.sql "$D"/test_*.sql; do q -f "$f" | tail -1; done

# Dva zároveň na poslední místo: první drží otevřenou transakci, druhý musí počkat a už se nevejde.
q <<'S'
insert into auth.users (id) select ('00000000-0000-4000-9000-00000000000' || i)::uuid from generate_series(1, 6) i;
update cad_billing_private.settings set enabled = true;
insert into cad_billing_private.firms (name, email, plan, key_hash) values ('Souběh', 'x@example.test', 'firma', cad_billing_private.key_hash('SOUBEH'));
insert into cad_billing_private.members select ('00000000-0000-4000-9000-00000000000' || i)::uuid, id from cad_billing_private.firms, generate_series(1, 4) i;
S
join() { q -c "begin" -c "set local request.jwt.claim.sub = '00000000-0000-4000-9000-00000000000$1'" -c "set local role authenticated" -c "select public.cad_billing_join('soubeh')" -c "select pg_sleep($2)" -c "commit" | sed -n 1p; }
join 5 2 > "$D/a" & sleep 0.7; join 6 0 > "$D/b"; wait %1
[ "$(cat "$D/a")$(cat "$D/b")" = '{"ok": true}{"ok": false, "reason": "full"}' ] || { echo "souběh: $(cat "$D/a" "$D/b")"; exit 1; }
[ "$(q -c "select count(*) from cad_billing_private.members")" = 5 ]
echo "soubeh: vse v poradku"
