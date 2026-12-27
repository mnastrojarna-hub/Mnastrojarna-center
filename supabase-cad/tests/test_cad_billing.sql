-- Zkouška tarifů a plateb (migrace 20261228090000). Jen TESTOVACÍ databáze: psql -v ON_ERROR_STOP=1 -f. Na konci rollback.
begin;
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-00000000000a', 'spravce@example.test', now()),
  ('00000000-0000-4000-8000-000000000001', 'Sef@example.test', now()),
  ('00000000-0000-4000-8000-000000000002', 'neovereny@example.test', null),
  ('00000000-0000-4000-8000-000000000003', 'cizi@example.test', now());
insert into cad_billing_private.admins values ('00000000-0000-4000-8000-00000000000a');
create function pg_temp.jako(n text) returns void language sql as $$ select set_config('request.jwt.claim.sub', case when n = '' then '' else '00000000-0000-4000-8000-00000000000' || n end, true) $$;
create function pg_temp.ma(co text, a anyelement, b anyelement) returns void language plpgsql as $$ begin if a is distinct from b then raise exception '%: je %, má být %', co, a, b; end if; end $$;
create function pg_temp.spadne(co text, q text, kod text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then if sqlstate <> kod then raise exception '%: % %', co, sqlstate, sqlerrm; end if; return; end;
  raise exception '%: prošlo, nemělo', co;
end $$;
create temp table t (firma uuid, sym bigint); grant all on t to authenticated; insert into t values (null, null);

-- 1) po nasazení je vše vypnuté a nikdo nesmí na tabulky ani na správu
set local role anon;
select pg_temp.ma('vypnuto', public.cad_billing_me(), '{"enabled": false}'::jsonb);
select pg_temp.spadne('anon tabulka', 'select * from cad_billing_private.firms', '42501');
select pg_temp.spadne('anon správa', 'select public.cad_billing_admin_overview()', '42501');
set local role authenticated; select pg_temp.jako('3');
select pg_temp.spadne('cizí správa', 'select public.cad_billing_admin_overview()', '42501');
select pg_temp.spadne('cizí zapnutí', 'select public.cad_billing_admin_enable(true)', '42501');
select pg_temp.spadne('cizí platby', $q$select public.cad_billing_admin_payments('[]')$q$, '42501');
select pg_temp.spadne('vnitřní funkce', 'select cad_billing_private.settle(1, current_date)', '42501');

select pg_temp.spadne('cizí účet', $q$select public.cad_billing_admin_account('CZ6508000000192000145399')$q$, '42501');
select pg_temp.spadne('cizí zkušební doba', 'select public.cad_billing_admin_trial(gen_random_uuid(), $$firma$$, 5)', '42501');
select pg_temp.ma('vypnuto i pro přihlášeného', public.cad_billing_me(), '{"enabled": false}'::jsonb);

-- 2) správce založí firmu; bez ceny nejde vystavit výzva
select pg_temp.jako('a');
select pg_temp.ma('správce vypnuté tarify vidí', public.cad_billing_me(), '{"enabled": false, "admin": true}'::jsonb);
select public.cad_billing_admin_enable(true);
update t set firma = public.cad_billing_admin_firm('Zkušební s.r.o.', 'sef@example.test', '12345678', 'firma', 0);
select pg_temp.spadne('bez ceny', format('select public.cad_billing_admin_request(%L, %L, 1, 21)', firma, 'firma'), '22023') from t;
select public.cad_billing_admin_plan('firma', 100000);
select pg_temp.jako('1'); select pg_temp.ma('bez výzvy účet nevidí', public.cad_billing_me() ->> 'account', null::text); select pg_temp.jako('a');
update t set sym = public.cad_billing_admin_request(firma, 'firma', 1, 21);
select pg_temp.spadne('překlep v účtu', $q$select public.cad_billing_admin_account('CZ6508000000192000145398')$q$, '22023');
select pg_temp.spadne('účet null', 'select public.cad_billing_admin_account(null)', '22023');
select public.cad_billing_admin_account('CZ6508000000192000145399');

-- 3) nezaplaceno = zdarma, výpočet stojí
select pg_temp.jako('1');
select pg_temp.ma('nezaplaceno', public.cad_billing_me() ->> 'state', 'unpaid');
select pg_temp.ma('platí zdarma', public.cad_billing_me() #>> '{plan,code}', 'zdarma');
select pg_temp.ma('k úhradě s DPH', (public.cad_billing_me() #>> '{to_pay,0,total}')::bigint, 121000::bigint);
select pg_temp.ma('účet u výzvy', public.cad_billing_me() ->> 'account', 'CZ6508000000192000145399');
select pg_temp.ma('výzva', public.cad_billing_me() #> '{to_pay,0}' ->> 'plan', 'Firma');
select pg_temp.ma('není po splatnosti', (public.cad_billing_me() #>> '{to_pay,0,overdue}')::boolean, false);
select pg_temp.ma('šéf je správce firmy', (public.cad_billing_me() ->> 'firm_admin')::boolean, true);
select pg_temp.ma('výpočet stojí', public.cad_billing_take_compute(1), false);

-- 4) platby: špatná částka ani symbol nic nezapnou, správná ano; opakovaný výpis se nezapočte dvakrát
select pg_temp.jako('a');
select pg_temp.ma('nespárované', public.cad_billing_admin_payments(jsonb_build_array(
  jsonb_build_object('ref', 'p1', 'on', cad.d, 'amount', 120999, 'symbol', sym), jsonb_build_object('ref', 'p2', 'on', cad.d, 'amount', 121000, 'symbol', 5))),
  '{"matched": 0, "unmatched": 2, "known": 0}'::jsonb) from t, (select (now() at time zone 'Europe/Prague')::date d) cad;
select pg_temp.jako('1'); select pg_temp.ma('pořád nezaplaceno', public.cad_billing_me() ->> 'state', 'unpaid');
select pg_temp.jako('a');
select pg_temp.ma('spárováno', public.cad_billing_admin_payments(jsonb_build_array(jsonb_build_object('ref', 'p3', 'on', (now() at time zone 'Europe/Prague')::date, 'amount', 121000, 'symbol', sym))) ->> 'matched', '1') from t;
select pg_temp.ma('znovu tentýž výpis', public.cad_billing_admin_payments(jsonb_build_array(jsonb_build_object('ref', 'p3', 'on', (now() at time zone 'Europe/Prague')::date, 'amount', 121000, 'symbol', sym))) ->> 'known', '1') from t;
select pg_temp.jako('1');
select pg_temp.ma('zaplaceno', public.cad_billing_me() ->> 'state', 'active');
select pg_temp.ma('po zaplacení účet zase nevidí', public.cad_billing_me() ->> 'account', null::text);
select pg_temp.ma('do', (public.cad_billing_me() ->> 'until')::date, ((now() at time zone 'Europe/Prague')::date + interval '1 month')::date - 1);

-- 5) limit výpočtu (600 min) platí přesně
select pg_temp.ma('500', public.cad_billing_take_compute(500), true);
select pg_temp.ma('přes', public.cad_billing_take_compute(101), false);
select pg_temp.ma('přesně', public.cad_billing_take_compute(100), true);
select pg_temp.ma('spotřeba', (public.cad_billing_me() ->> 'compute_used')::int, 600);

-- 6) lidé: nejvýš 5, neověřený e-mail se nepřipojí, cizí nic nevidí
select public.cad_billing_members('neovereny@example.test');
select public.cad_billing_members('c@example.test'); select public.cad_billing_members('d@example.test'); select public.cad_billing_members('e@example.test');
select pg_temp.spadne('šestý', $q$select public.cad_billing_members('f@example.test')$q$, '53400');
select pg_temp.spadne('sebe', $q$select public.cad_billing_members(null, 'sef@example.test')$q$, '22023');
select pg_temp.jako('2'); select pg_temp.ma('neověřený', public.cad_billing_me() ->> 'state', 'free');
select pg_temp.jako('3'); select pg_temp.ma('cizí', public.cad_billing_me() ->> 'firm', null::text);
select pg_temp.spadne('cizí lidé', 'select public.cad_billing_members()', '42501');
reset role; update auth.users set email_confirmed_at = now() where email like 'neov%';
set local role authenticated; select pg_temp.jako('2'); select pg_temp.ma('po ověření', public.cad_billing_me() ->> 'state', 'active');
select pg_temp.spadne('člen není správce', $q$select public.cad_billing_members('g@example.test')$q$, '42501');

-- 7) čas: po konci období 14 dní běží s upozorněním, potom se vypne samo; platba ho hned vrátí
reset role; update cad_billing_private.firms set paid_until = cad_billing_private.today() - 14;
set local role authenticated; select pg_temp.jako('1'); select pg_temp.ma('odklad', public.cad_billing_me() ->> 'state', 'grace');
reset role; update cad_billing_private.firms set paid_until = cad_billing_private.today() - 15;
set local role authenticated; select pg_temp.ma('po odkladu', public.cad_billing_me() ->> 'state', 'unpaid');
select pg_temp.ma('výpočet zase stojí', public.cad_billing_take_compute(1), false);
select pg_temp.jako('a'); update t set sym = public.cad_billing_admin_request(firma, 'firma', 12, 21);
select public.cad_billing_admin_assign('p1', sym) from t; -- ruční přiřazení nespárované platby
select pg_temp.ma('zbylá nespárovaná', jsonb_array_length(public.cad_billing_admin_overview() -> 'unmatched'), 1);
select public.cad_billing_admin_assign('p2', null); -- k tarifům nepatří
select pg_temp.ma('odložená se nenabízí', public.cad_billing_admin_overview() -> 'unmatched', '[]'::jsonb);
select pg_temp.ma('a výpis ji zná', public.cad_billing_admin_payments('[{"ref": "p2", "on": "2027-01-05", "amount": 121000, "symbol": 5}]') ->> 'known', '1');
select pg_temp.jako('1'); select pg_temp.ma('po výpadku od dne platby', (public.cad_billing_me() ->> 'until')::date, ((now() at time zone 'Europe/Prague')::date + interval '12 months')::date - 1);

-- 8) ruční blokace přebije zaplacení a odblokování vše vrátí; zaplacenou výzvu zrušit nejde
select pg_temp.jako('a'); select public.cad_billing_admin_block(firma, 'zneužití') from t;
select pg_temp.jako('1'); select pg_temp.ma('blokace', public.cad_billing_me() #>> '{plan,code}', 'zdarma');
select pg_temp.ma('důvod', public.cad_billing_me() ->> 'blocked_reason', 'zneužití');
select pg_temp.jako('a'); select public.cad_billing_admin_block(firma, null) from t;
select pg_temp.spadne('zrušit zaplacenou', format('select public.cad_billing_admin_void(%s)', sym), '22023') from t;
select pg_temp.jako('1'); select pg_temp.ma('odblokováno', public.cad_billing_me() ->> 'state', 'active');

-- 9) zkušební doba: nová firma i firma bez zaplaceného období; zaplacené období nepřepíše
select pg_temp.jako('a');
select pg_temp.spadne('zkouška zaplacené', format('select public.cad_billing_admin_trial(%L, %L, 10)', firma, 'vykon'), '22023') from t;
select pg_temp.spadne('zkouška zdarma', format('select public.cad_billing_admin_trial(%L, %L, 10)', firma, 'zdarma'), '22023') from t;
select public.cad_billing_admin_trial(public.cad_billing_admin_firm('Zkouší a.s.', 'cizi@example.test', null, 'zdarma', 0), 'vykon', 10);
select pg_temp.jako('3'); select pg_temp.ma('zkouška', public.cad_billing_me() ->> 'state', 'trial'); select pg_temp.ma('zkouší výkon', public.cad_billing_me() #>> '{plan,code}', 'vykon');
reset role; update cad_billing_private.firms set trial_until = cad_billing_private.today() - 1 where email = 'cizi@example.test';
set local role authenticated; select pg_temp.ma('po zkoušce', public.cad_billing_me() ->> 'state', 'unpaid');
select pg_temp.jako('a'); select pg_temp.ma('přehled', public.cad_billing_admin_overview() #>> '{firms,1,state}', 'active');
reset role;
select pg_temp.ma('záznamy', (select count(*) > 10 from cad_billing_private.log), true);
rollback;
\echo tarify: vse v poradku
