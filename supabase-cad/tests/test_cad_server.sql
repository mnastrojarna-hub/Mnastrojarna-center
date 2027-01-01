-- Zkouška databázové části výpočetního serveru (migrace 20270101090000). Jen TESTOVACÍ databáze. Na konci rollback.
begin;
insert into auth.users (id, email) select ('00000000-0000-4000-8100-00000000000' || i)::uuid, 'u' || i || '@example.test' from generate_series(1, 3) i;
create temp table k as select cad_billing_private.new_server_key('vypocet-1') s, cad_billing_private.new_admin_key('CRM2') a; grant select on k to anon, authenticated;
create function pg_temp.jako(n text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', case when n in ('s', 'a') then '' else '00000000-0000-4000-8100-00000000000' || n end, true),
    set_config('role', case when n in ('s', 'a') then 'anon' else 'authenticated' end, true),
    set_config('request.headers', case when n = 'a' then (select jsonb_build_object('x-mncad-admin-key', a) from k) else '{}' end::text, true) $$;
create function pg_temp.ma(co text, a anyelement, b anyelement) returns void language plpgsql as $$ begin if a is distinct from b then raise exception '%: je %, má být %', co, a, b; end if; end $$;
create function pg_temp.spadne(co text, q text, kod text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then if sqlstate <> kod then raise exception '%: % %', co, sqlstate, sqlerrm; end if; return; end;
  raise exception '%: prošlo, nemělo', co;
end $$;
insert into cad_billing_private.firms (id, name, email, plan, granted_until) values
  ('00000000-0000-4000-8200-000000000001', 'Alfa', 'a@example.test', 'firma', 'infinity'), ('00000000-0000-4000-8200-000000000002', 'Beta', 'b@example.test', 'bez-omezeni', 'infinity');
insert into cad_billing_private.members values ('00000000-0000-4000-8100-000000000001', '00000000-0000-4000-8200-000000000001'), ('00000000-0000-4000-8100-000000000002', '00000000-0000-4000-8200-000000000002');

-- vypnuté tarify, nepřihlášený, bez firmy
select pg_temp.jako('1'); select pg_temp.ma('vypnuto', public.cad_server_who() ->> 'reason', 'off'); select pg_temp.ma('vypnuto: nespustí', public.cad_server_take('S-0000000001', 1) ->> 'reason', 'off');
reset role; update cad_billing_private.settings set enabled = true;
select pg_temp.jako('s'); select pg_temp.spadne('nepřihlášený', 'select public.cad_server_who()', '42501'); select pg_temp.spadne('nepřihlášený minuty', $q$select public.cad_server_take('S-0000000001', 1)$q$, '42501');
select pg_temp.jako('3'); select pg_temp.ma('bez firmy', public.cad_server_take('S-0000000001', 1) ->> 'reason', 'firm');

-- minuty: předem, nejvýš zbytek, vrácení jednou
select pg_temp.jako('1'); select pg_temp.ma('kdo', public.cad_server_who() - 'user' - 'firm', '{"ok": true, "priority": 1, "file_mb": 2048, "minutes": 600}'::jsonb);
select pg_temp.ma('odečet', public.cad_server_take('S-0000000001', 590) ->> 'taken', '590'); select pg_temp.ma('totéž číslo podruhé', public.cad_server_take('S-0000000001', 590) ->> 'taken', '590');
select pg_temp.ma('zbývá', public.cad_server_who() ->> 'minutes', '10'); select pg_temp.ma('jen zbytek', public.cad_server_take('S-0000000002', 15) ->> 'taken', '10');
select pg_temp.ma('došlo', public.cad_server_take('S-0000000003', 1) ->> 'reason', 'minutes');
select pg_temp.spadne('divné číslo úlohy', $q$select public.cad_server_take('x', 1)$q$, '22023'); select pg_temp.spadne('záporné minuty', $q$select public.cad_server_take('S-0000000009', -5)$q$, '22023');
select pg_temp.spadne('vrátit si sám nesmí', $q$select public.cad_server_settle('x', 'S-0000000001', 0)$q$, '42501');
select pg_temp.jako('s'); select pg_temp.spadne('vrácení bez klíče', $q$select public.cad_server_settle('mcad_server_0', 'S-0000000001', 0)$q$, '42501');
select pg_temp.ma('vrácení', public.cad_server_settle(s, 'S-0000000001', 3), true) from k; select pg_temp.ma('podruhé nic', public.cad_server_settle(s, 'S-0000000001', 0), true) from k; select pg_temp.ma('neznámá', public.cad_server_settle(s, 'S-9999999999', 0), true) from k;
select pg_temp.ma('víc než odečteno', public.cad_server_settle(s, 'S-0000000002', 999), true) from k;
select pg_temp.jako('1'); select pg_temp.ma('po vrácení', public.cad_server_who() ->> 'minutes', '587'); select pg_temp.ma('vyúčtovaná se znovu nespustí', public.cad_server_take('S-0000000001', 1) ->> 'reason', 'minutes');
-- druhá firma: bez omezení, cizí úloha nejde převzít
select pg_temp.jako('2'); select pg_temp.ma('bez omezení', public.cad_server_who() -> 'minutes', 'null'::jsonb); select pg_temp.ma('bez omezení odečet', public.cad_server_take('S-0000000005', 1440) ->> 'taken', '1440'); select pg_temp.ma('cizí číslo', public.cad_server_take('S-0000000002', 1) ->> 'ok', 'false');

-- zatížení: píše server, čte jen správa
select pg_temp.jako('s'); select public.cad_server_load_add(s, '{"running": 3}') from k; select pg_temp.spadne('zápis bez klíče', $q$select public.cad_server_load_add('x', '{}')$q$, '42501'); select pg_temp.spadne('není objekt', format('select public.cad_server_load_add(%L, %L)', s, '[]'), '23514') from k;
select pg_temp.spadne('čtení bez klíče správy', 'select public.cad_billing_admin_server_load(24)', '42501');
select pg_temp.jako('a'); select pg_temp.ma('čtení', public.cad_billing_admin_server_load(24) -> 0 ->> 'running', '3');
select pg_temp.spadne('klíč serveru správu neotevře', $q$select set_config('request.headers', (select jsonb_build_object('x-mncad-admin-key', s)::text from k), true); select public.cad_billing_admin_overview()$q$, '42501');
-- tabulky a vnitřní funkce nikdo zvenku
select pg_temp.jako('1'); select pg_temp.spadne('tabulka úloh', 'select * from cad_billing_private.server_jobs', '42501'); select pg_temp.spadne('vydání klíče', $q$select cad_billing_private.new_server_key('x')$q$, '42501');
reset role; update cad_billing_private.firms set blocked_at = now() where name = 'Alfa';
select pg_temp.jako('1'); select pg_temp.ma('blokovaná firma nepočítá', public.cad_server_take('S-0000000007', 1) ->> 'reason', 'minutes');
reset role; select 'vypocetni server: vse v poradku';
rollback;
