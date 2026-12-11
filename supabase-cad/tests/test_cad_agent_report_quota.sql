-- Regresní zkouška kvót příjmu (migrace 20261211150000) po nasazení všech migrací do TESTOVACÍ databáze.
-- Spustit jako vlastník migrací: psql -v ON_ERROR_STOP=1 -f. Všechny změny se na konci vrátí (rollback).
-- Syntetická data, adresy z dokumentačních rozsahů (RFC 5737).
begin;

-- 1) Stejný otisk: 10 uložených, další jen započítané se stejnou odpovědí; nečerpá kvótu zdroje.
set local role anon;
select set_config('request.headers', '{"x-forwarded-for":"192.0.2.10, 10.0.0.1"}', true);
do $$
declare
  payload constant jsonb := '{"kind":"bug","version":"9.9.9-test","source":"cli","operation":"pole *","expected":"12 kusů","actual":"3 kusy","code":"feature.failed"}';
  rid uuid;
begin
  for i in 1..25 loop
    rid := ('00000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid;
    if public.cad_agent_submit_report(rid, payload || jsonb_build_object('actual', 'varianta ' || i)) is distinct from jsonb_build_object('id', rid) then
      raise exception 'Hlášení % nedostalo potvrzení', i;
    end if;
  end loop;
end;
$$;
reset role;
do $$
declare
  n integer;
  f record;
begin
  select count(*) into n from cad_agent_private.reports where report ->> 'version' = '9.9.9-test';
  if n <> 10 then raise exception 'Stejný otisk: uloženo % místo 10', n; end if;
  select * into f from cad_agent_private.fingerprint_daily;
  if f.stored <> 10 or f.suppressed <> 15 or f.first_report_id <> '00000000-0000-4000-8000-000000000001' then
    raise exception 'Počty otisku nesedí: %', row_to_json(f);
  end if;
  select used into n from cad_agent_private.intake_quota where bucket like 'c:%';
  if n <> 10 then raise exception 'Potlačená opakování čerpala kvótu zdroje: %', n; end if;
  if exists (select 1 from cad_agent_private.intake_quota where bucket ~ '192|10\.0') then
    raise exception 'Adresa klienta uložena v otevřené podobě';
  end if;
  select submitted into n from cad_agent_private.daily_intake;
  if n <> 10 then raise exception 'Společná mez započítala % místo 10', n; end if;
end;
$$;

-- 2) Opakování stejného UUID se stejným obsahem kvótu nečerpá; jiný obsah = 23505.
set local role anon;
select set_config('request.headers', '{"x-forwarded-for":"192.0.2.10"}', true);
do $$
declare
  payload constant jsonb := '{"kind":"bug","version":"9.9.9-test","source":"cli","operation":"pole *","expected":"12 kusů","actual":"varianta 1","code":"feature.failed"}';
begin
  perform public.cad_agent_submit_report('00000000-0000-4000-8000-000000000001', payload);
  begin
    perform public.cad_agent_submit_report('00000000-0000-4000-8000-000000000001', payload || '{"actual":"jiné"}');
    raise exception 'Jiný obsah pod stejným UUID prošel';
  exception when unique_violation then null;
  end;
end;
$$;
reset role;

-- 3) Jeden zdroj s různými otisky: 100 nových za den, 101. = 54000; jiný zdroj pokračuje.
set local role anon;
select set_config('request.headers', '{"x-forwarded-for":"198.51.100.7"}', true);
do $$
declare
  base constant jsonb := '{"kind":"friction","version":"9.9.9-test","source":"http","expected":"x","actual":"y"}';
begin
  for i in 1..100 loop
    perform public.cad_agent_submit_report(('00000000-0000-4000-8001-' || lpad(i::text, 12, '0'))::uuid, base || jsonb_build_object('operation', 'příkaz ' || i));
  end loop;
  begin
    perform public.cad_agent_submit_report('00000000-0000-4000-8001-000000000101', base || '{"operation":"příkaz 101"}');
    raise exception 'Zdroj překročil kvótu 100 za den';
  exception when sqlstate '54000' then
    if sqlerrm <> 'CAD report source quota reached' then raise; end if;
  end;
end;
$$;
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.5"}', true);
do $$
begin
  perform public.cad_agent_submit_report('00000000-0000-4000-8002-000000000001', '{"kind":"blocker","version":"9.9.9-test","source":"browser","operation":"stop","expected":"a","actual":"b"}');
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from cad_agent_private.reports where id = '00000000-0000-4000-8001-000000000101') then
    raise exception 'Odmítnuté hlášení zůstalo v tabulce';
  end if;
  if not exists (select 1 from cad_agent_private.reports where id = '00000000-0000-4000-8002-000000000001') then
    raise exception 'Jiný zdroj byl zablokován vyčerpáním cizí kvóty';
  end if;
end;
$$;

-- 4) Kvóta verze: nad 2000 za den 54000 i z nového zdroje (simulace naplněním počítadla).
insert into cad_agent_private.intake_quota (day, bucket, used)
values ((now() at time zone 'Europe/Prague')::date, 'v:' || md5('8.8.8-test'), 2000);
set local role authenticated;
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.77"}', true);
do $$
begin
  begin
    perform public.cad_agent_submit_report('00000000-0000-4000-8003-000000000001', '{"kind":"bug","version":"8.8.8-test","source":"cli","operation":"x","expected":"a","actual":"b"}');
    raise exception 'Verze překročila kvótu';
  exception when sqlstate '54000' then
    if sqlerrm <> 'CAD report version quota reached' then raise; end if;
  end;
  -- jiná verze ze stejného zdroje projde (kvóta zdroje se odmítnutím nespotřebovala)
  perform public.cad_agent_submit_report('00000000-0000-4000-8003-000000000002', '{"kind":"bug","version":"7.7.7-test","source":"cli","operation":"x","expected":"a","actual":"b"}');
end;
$$;
reset role;
do $$
declare
  n integer;
begin
  select used into n from cad_agent_private.intake_quota
  where bucket = 'c:' || md5((select salt from cad_agent_private.intake_salt) || (now() at time zone 'Europe/Prague')::date::text || '203.0.113.77');
  if n <> 1 then raise exception 'Odmítnutí verzí čerpalo kvótu zdroje (%).', n; end if;
end;
$$;

-- 5) Společná mez 5000 dál platí.
update cad_agent_private.daily_intake set submitted = 5000 where day = (now() at time zone 'Europe/Prague')::date;
set local role anon;
select set_config('request.headers', '{"x-real-ip":"203.0.113.99"}', true);
do $$
begin
  begin
    perform public.cad_agent_submit_report('00000000-0000-4000-8004-000000000001', '{"kind":"bug","version":"6.6.6-test","source":"cli","operation":"x","expected":"a","actual":"b"}');
    raise exception 'Společná mez neplatí';
  exception when sqlstate '54000' then
    if sqlerrm <> 'Daily CAD report intake capacity reached' then raise; end if;
  end;
end;
$$;

-- 6) Anon nevidí tabulky kvót, sůl ani opakování; čtecí role ano.
do $$
begin
  begin
    perform * from cad_agent_private.intake_salt;
    raise exception 'Anon čte sůl';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from public.cad_agent_report_repeats();
    raise exception 'Anon čte opakování';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
set local role cad_agent_report_reader;
do $$
declare
  r record;
begin
  select * into r from public.cad_agent_report_repeats() where suppressed > 0;
  if r.first_report_id <> '00000000-0000-4000-8000-000000000001' or r.stored <> 10 or r.suppressed <> 15 then
    raise exception 'Čtecí role nevidí opakování: %', row_to_json(r);
  end if;
end;
$$;
reset role;

-- 7) Token: bez hlavičky 42501 (jen když je nasazená migrace čtecího tokenu).
set local role anon;
select set_config('request.headers', '{}', true);
do $$
begin
  if to_regprocedure('public.cad_agent_report_repeats_token(date)') is null then
    raise exception 'Chybí cad_agent_report_repeats_token (nasaďte migraci čtecího tokenu před kvótami)';
  end if;
  begin
    perform * from public.cad_agent_report_repeats_token();
    raise exception 'Opakování čitelná bez tokenu';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

rollback;
