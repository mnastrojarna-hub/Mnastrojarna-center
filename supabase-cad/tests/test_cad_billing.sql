-- Zkouška tarifů a plateb (migrace 20261228090000). Jen TESTOVACÍ databáze: psql -v ON_ERROR_STOP=1 -f. Na konci rollback.
begin;
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000001', 'Sef@example.test', now()),
  ('00000000-0000-4000-8000-000000000002', 'kolega@example.test', null),
  ('00000000-0000-4000-8000-000000000003', 'cizi@example.test', now()),
  ('00000000-0000-4000-8000-000000000004', 'd@example.test', null), ('00000000-0000-4000-8000-000000000005', 'e@example.test', null),
  ('00000000-0000-4000-8000-000000000006', 'f@example.test', null), ('00000000-0000-4000-8000-000000000007', 'g@example.test', null);
create temp table spravce as select cad_billing_private.new_admin_key('CRM') k; grant select on spravce to anon, authenticated;
-- '1' až '7' = přihlášený uživatel, 'a' = server CRM (bez přihlášení, s klíčem správy)
create function pg_temp.jako(n text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', case when n = 'a' then '' else '00000000-0000-4000-8000-00000000000' || n end, true),
    set_config('role', case when n = 'a' then 'anon' else 'authenticated' end, true),
    set_config('request.headers', case when n = 'a' then (select jsonb_build_object('x-mncad-admin-key', k, 'x-mncad-admin-who', 'majitel') from spravce) else '{"x-mncad-admin-who": "majitel"}' end::text, true) $$;
create function pg_temp.ma(co text, a anyelement, b anyelement) returns void language plpgsql as $$ begin if a is distinct from b then raise exception '%: je %, má být %', co, a, b; end if; end $$;
create function pg_temp.spadne(co text, q text, kod text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then if sqlstate <> kod then raise exception '%: % %', co, sqlstate, sqlerrm; end if; return; end;
  raise exception '%: prošlo, nemělo', co;
end $$;
create temp table t (firma uuid, sym bigint, klic text); grant all on t to anon, authenticated; insert into t values (null, null, null);

-- 1) po nasazení je vše vypnuté a nikdo nesmí na tabulky ani na správu
set local role anon;
select pg_temp.ma('vypnuto', public.cad_billing_me(), '{"enabled": false}'::jsonb); select pg_temp.ma('vypínač', public.cad_billing_on(), false);
select pg_temp.spadne('anon tabulka', 'select * from cad_billing_private.firms', '42501');
select pg_temp.spadne('anon správa', 'select public.cad_billing_admin_overview()', '42501');
select set_config('request.headers', '{"x-mncad-admin-key": "mncad_admin_0000", "x-mncad-admin-who": "majitel"}', true);
select pg_temp.spadne('špatný klíč správy', 'select public.cad_billing_admin_overview()', '42501');
select pg_temp.spadne('zapnutí se špatným klíčem', 'select public.cad_billing_admin_enable(true)', '42501');
select pg_temp.spadne('vydání klíče správy', $q$select cad_billing_private.new_admin_key('x')$q$, '42501');
set local role authenticated; select pg_temp.jako('3');
select pg_temp.spadne('cizí správa', 'select public.cad_billing_admin_overview()', '42501');
select pg_temp.spadne('cizí zapnutí', 'select public.cad_billing_admin_enable(true)', '42501');
select pg_temp.spadne('cizí klíč', 'select public.cad_billing_admin_key(gen_random_uuid())', '42501');
select pg_temp.spadne('cizí přesun', 'select public.cad_billing_admin_member(gen_random_uuid(), null)', '42501');
select pg_temp.spadne('cizí platby', $q$select public.cad_billing_admin_payments('[]')$q$, '42501');
select pg_temp.spadne('vnitřní funkce', 'select cad_billing_private.settle(1, current_date)', '42501');

select pg_temp.spadne('cizí účet', $q$select public.cad_billing_admin_account('CZ6508000000192000145399')$q$, '42501');
select pg_temp.spadne('cizí zkušební doba', 'select public.cad_billing_admin_trial(gen_random_uuid(), $$firma$$, 5)', '42501');
select pg_temp.ma('vypnuto i pro přihlášeného', public.cad_billing_me(), '{"enabled": false}'::jsonb);
select pg_temp.ma('vypnuto: klíč se nezadává', public.cad_billing_join('MN-x') ->> 'reason', 'off'); select pg_temp.ma('vypnuto: výpočet se nepřidělí', public.cad_billing_take_compute(1), false);

-- 2) správce založí firmu; bez ceny nejde vystavit výzva
select pg_temp.jako('a');
select public.cad_billing_admin_enable(true); select pg_temp.ma('vypínač zapnutý', public.cad_billing_on(), true);
update t set (firma, klic) = (select (x ->> 'id')::uuid, x ->> 'key' from public.cad_billing_admin_firm('Zkušební s.r.o.', 'sef@example.test', '12345678', 'firma', 0) x);
select pg_temp.ma('podoba klíče', klic ~ '^MN(-[2-9A-HJ-NP-Z]{4}){6}$', true) from t;
select pg_temp.spadne('bez ceny', format('select public.cad_billing_admin_request(%L, %L, 1, 21)', firma, 'firma'), '22023') from t;
select public.cad_billing_admin_plan('firma', 100000);
-- stejný e-mail jako u firmy nikoho nepřipojí; jen klíč. Smí být s mezerami, malými písmeny, bez MN a s 1 místo L
select pg_temp.jako('1'); select pg_temp.ma('e-mail nestačí', public.cad_billing_me() ->> 'state', 'free');
select pg_temp.ma('klíč opsaný po svém', public.cad_billing_join(lower(replace(replace(substr(klic, 3), '-', '  '), 'L', '1'))), '{"ok": true}'::jsonb) from t;
select pg_temp.ma('podruhé tentýž', public.cad_billing_join(klic) ->> 'ok', 'true') from t;
select pg_temp.ma('bez výzvy účet nevidí', public.cad_billing_me() ->> 'account', null::text); select pg_temp.jako('a');
update t set sym = public.cad_billing_admin_request(firma, 'firma', 1, 21);
select pg_temp.spadne('překlep v účtu', $q$select public.cad_billing_admin_account('CZ6508000000192000145398')$q$, '22023');
select pg_temp.spadne('účet null', 'select public.cad_billing_admin_account(null)', '22023');
select public.cad_billing_admin_account('CZ6508000000192000145399');

-- 3) nezaplaceno = zdarma, výpočet stojí; výzvu a účet vidí jen kontakt pro platby, kterého určí majitel
select pg_temp.jako('1');
select pg_temp.ma('první připojený není nic navíc', public.cad_billing_me() -> 'to_pay', '[]'::jsonb); select pg_temp.ma('ani účet', public.cad_billing_me() ->> 'account', null::text);
select pg_temp.jako('a'); select public.cad_billing_admin_member('00000000-0000-4000-8000-000000000001', firma, true) from t;
select pg_temp.jako('1');
select pg_temp.ma('nezaplaceno', public.cad_billing_me() ->> 'state', 'unpaid');
select pg_temp.ma('platí zdarma', public.cad_billing_me() #>> '{plan,code}', 'zdarma');
select pg_temp.ma('k úhradě s DPH', (public.cad_billing_me() #>> '{to_pay,0,total}')::bigint, 121000::bigint);
select pg_temp.ma('účet u výzvy', public.cad_billing_me() ->> 'account', 'CZ6508000000192000145399');
select pg_temp.ma('výzva', public.cad_billing_me() #> '{to_pay,0}' ->> 'plan', 'Firma');
select pg_temp.ma('není po splatnosti', (public.cad_billing_me() #>> '{to_pay,0,overdue}')::boolean, false);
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

-- 6) lidé: nejvýš 5; ostatní vidí jen e-mail kontaktu; po výměně klíče starý neplatí a lidé zůstávají
select pg_temp.jako('2'); select pg_temp.ma('kolega', public.cad_billing_join(klic) ->> 'ok', 'true') from t;
select pg_temp.ma('kolega má tarif', public.cad_billing_me() ->> 'state', 'active'); select pg_temp.ma('kontakt', public.cad_billing_me() ->> 'pay_contact', 'Sef@example.test');
select pg_temp.jako('3'); select pg_temp.ma('cizí', public.cad_billing_me() ->> 'firm', null::text);
select pg_temp.jako('a'); select pg_temp.ma('dva lidé', jsonb_array_length(public.cad_billing_admin_overview() #> '{firms,0,people}'), 2);
create temp table stary as select klic from t; grant all on stary to anon, authenticated;
update t set klic = public.cad_billing_admin_key(firma);
select pg_temp.jako('4'); select pg_temp.ma('starý klíč', public.cad_billing_join(klic) ->> 'reason', 'key') from stary;
select pg_temp.ma('nový klíč', public.cad_billing_join(klic) ->> 'ok', 'true') from t;
select pg_temp.jako('2'); select pg_temp.ma('připojený zůstal', public.cad_billing_me() ->> 'state', 'active');
select pg_temp.jako('5'); select pg_temp.ma('čtvrtý', public.cad_billing_join(klic) ->> 'ok', 'true') from t;
select pg_temp.jako('6'); select pg_temp.ma('pátý', public.cad_billing_join(klic) ->> 'ok', 'true') from t;
select pg_temp.jako('7'); select pg_temp.ma('šestý', public.cad_billing_join(klic) ->> 'reason', 'full') from t;
select pg_temp.jako('6'); select public.cad_billing_leave(); select pg_temp.ma('odešel', public.cad_billing_me() ->> 'state', 'free');
select pg_temp.jako('a'); select public.cad_billing_admin_licence(firma, 'firma', 4, null) from t; -- dohodnutý počet lidí přebije tarif
select pg_temp.jako('6'); select pg_temp.ma('dohodnuté 4 místa', public.cad_billing_join(klic) ->> 'reason', 'full') from t;
select pg_temp.jako('a'); select public.cad_billing_admin_licence(firma, 'firma', null, null) from t;
-- hádání: nejvýš 10 pokusů na účet a den, potom ani správný klíč
select pg_temp.jako('7'); select public.cad_billing_join('MN-' || i) from generate_series(1, 9) i;
select pg_temp.ma('po deseti pokusech', public.cad_billing_join(klic) ->> 'reason', 'tries') from t;
select pg_temp.jako('a'); select public.cad_billing_admin_key(firma, true) from t;
select pg_temp.jako('6'); select pg_temp.ma('zrušený klíč', public.cad_billing_join(klic) ->> 'reason', 'key') from t;
reset role; select pg_temp.ma('klíč v databázi není', (select count(*) from cad_billing_private.firms f, t where f::text like '%' || right(t.klic, 9) || '%'), 0::bigint);
select pg_temp.ma('ani v záznamu', (select count(*) from cad_billing_private.log l, t where l.data::text like '%' || right(t.klic, 9) || '%'), 0::bigint);
set local role authenticated;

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
-- chybně přiřazená platba: vrátí se přesně předchozí stav, starší platbu před novější vrátit nejde
select pg_temp.jako('a');
select pg_temp.spadne('vrátit starší', format('select public.cad_billing_admin_unassign(%L)', x ->> 'ref'), '22023')
  from jsonb_array_elements(public.cad_billing_admin_overview() -> 'matched') x where not (x ->> 'last')::boolean;
select public.cad_billing_admin_unassign('p1');
select pg_temp.jako('1'); select pg_temp.ma('vráceno: zase nezaplaceno', public.cad_billing_me() ->> 'state', 'unpaid');
select pg_temp.ma('vráceno: období jako předtím', (public.cad_billing_me() ->> 'paid_until')::date, (now() at time zone 'Europe/Prague')::date - 15);
select pg_temp.jako('a'); select pg_temp.ma('platba zase čeká', public.cad_billing_admin_overview() #>> '{unmatched,0,problem}', 'vraceno');
select pg_temp.spadne('vrátit podruhé', 'select public.cad_billing_admin_unassign(''p1'')', '22023');
select public.cad_billing_admin_assign('p1', sym) from t;
select pg_temp.jako('1'); select pg_temp.ma('znovu přiřazeno', public.cad_billing_me() ->> 'state', 'active');
select pg_temp.spadne('zákazník platbu nevrátí', 'select public.cad_billing_admin_unassign(''p1'')', '42501');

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
create temp table t2 as select public.cad_billing_admin_firm('Zkouší a.s.', 'cizi@example.test', null, 'zdarma', 0) x; grant all on t2 to anon, authenticated;
select public.cad_billing_admin_trial((x ->> 'id')::uuid, 'vykon', 10) from t2;
select pg_temp.jako('3'); select public.cad_billing_join(x ->> 'key') from t2; select pg_temp.ma('zkouška', public.cad_billing_me() ->> 'state', 'trial'); select pg_temp.ma('zkouší výkon', public.cad_billing_me() #>> '{plan,code}', 'vykon');
reset role; update cad_billing_private.firms set trial_until = cad_billing_private.today() - 1 where email = 'cizi@example.test';
set local role authenticated; select pg_temp.ma('po zkoušce', public.cad_billing_me() ->> 'state', 'unpaid');
-- 10) majitel vidí lidi všech firem, mění role, přesouvá (jen kam se vejdou) a odebírá
select pg_temp.jako('a');
select pg_temp.ma('lidé v přehledu', public.cad_billing_admin_overview() #>> '{firms,0,people,0,email}', 'cizi@example.test');
select public.cad_billing_admin_member('00000000-0000-4000-8000-000000000002', (x ->> 'id')::uuid, true) from t2;
select pg_temp.jako('2'); select pg_temp.ma('přesunutý platí za novou', public.cad_billing_me() ->> 'payer', 'true'); select pg_temp.ma('jiné firmy', public.cad_billing_me() ->> 'firm', 'Zkouší a.s.');
reset role; update cad_billing_private.firms set plan = 'zdarma' where email = 'cizi@example.test'; set local role authenticated; select pg_temp.jako('a');
select pg_temp.spadne('přesun do plné', format('select public.cad_billing_admin_member(%L, %L)', '00000000-0000-4000-8000-000000000005', x ->> 'id'), '53400') from t2;
select public.cad_billing_admin_member('00000000-0000-4000-8000-000000000002', null);
select pg_temp.spadne('kdo v žádné firmě není', $q$select public.cad_billing_admin_member('00000000-0000-4000-8000-000000000002', null)$q$, '22023');
select pg_temp.jako('a'); select pg_temp.ma('přehled', public.cad_billing_admin_overview() #>> '{firms,1,state}', 'active');

-- 11) licence od majitele: bez konce, bez omezení, i bez platby; přechod do jiné firmy novým klíčem shodí i právo na platby
create temp table t3 as select public.cad_billing_admin_firm('Vlastní', 'vlastni@example.test', null, 'bez-omezeni', 0, null, 'infinity') x; grant all on t3 to anon, authenticated;
select pg_temp.jako('1'); select pg_temp.ma('přechod', public.cad_billing_join(x ->> 'key') ->> 'ok', 'true') from t3;
select pg_temp.ma('bez konce', public.cad_billing_me() ->> 'state', 'active'); select pg_temp.ma('konec', public.cad_billing_me() ->> 'until', null::text); select pg_temp.ma('platby', public.cad_billing_me() ->> 'payer', 'false');
select pg_temp.ma('výpočet bez stropu', public.cad_billing_take_compute(1440), true) from generate_series(1, 9);
select pg_temp.jako('a'); select public.cad_billing_admin_licence((x ->> 'id')::uuid, 'bez-omezeni', null, ((now() at time zone 'Europe/Prague')::date - 1)) from t3;
select pg_temp.jako('1'); select pg_temp.ma('po konci licence odklad', public.cad_billing_me() ->> 'state', 'grace');
select pg_temp.ma('moje data', public.cad_billing_my_data() #>> '{firm,name}', 'Vlastní');
select pg_temp.ma('cizí data v nich nejsou', public.cad_billing_my_data()::text like '%kolega%', false);
select public.cad_billing_delete_me(); reset role;
select pg_temp.ma('účet je pryč', (select count(*) from auth.users where id = '00000000-0000-4000-8000-000000000001') + (select count(*) from cad_billing_private.members where user_id = '00000000-0000-4000-8000-000000000001'), 0::bigint);

-- 12) vypnutí za běhu: stav i placená kapacita hned stojí, údaje zůstávají; každý zásah má jméno, uživatel si ho nepůjčí
select pg_temp.jako('a'); select public.cad_billing_admin_enable(false);
select pg_temp.jako('4'); select pg_temp.ma('vypnuto za běhu', public.cad_billing_me(), '{"enabled": false}'::jsonb); select pg_temp.ma('kapacita stojí', public.cad_billing_take_compute(1), false);
select pg_temp.jako('a'); select pg_temp.ma('firmy zůstaly', jsonb_array_length(public.cad_billing_admin_overview() -> 'firms'), 3);
select pg_temp.ma('provoz', public.cad_billing_admin_health() ->> 'in_firms', '3');
reset role;
select pg_temp.ma('správa podepsaná', (select count(*) from cad_billing_private.log where what in ('enable', 'firm.create', 'licence', 'key', 'block', 'account') and who is distinct from 'CRM: majitel'), 0::bigint);
select pg_temp.ma('uživatel jako správce ne', (select count(*) from cad_billing_private.log where what like 'member.join' and who like 'CRM%'), 0::bigint);
rollback;
\echo tarify: vse v poradku
