-- Lokální regresní zkouška migrace 20261205150000 po jejím nasazení do testovací databáze.
-- Spustit jako vlastník migrace pomocí psql -v ON_ERROR_STOP=1 -f. Všechny testovací změny se vrátí.
begin;

set local role anon;
do $$
declare
  report_id constant uuid := '552fce1c-1848-4d3e-80f3-37f666190001';
  payload constant jsonb := '{"kind":"bug","version":"unknown","source":"cli","operation":"měřit","expected":"Délka 5 mm","actual":"Délka 6 mm","step":3,"duration_ms":0}';
  invalid jsonb;
begin
  if public.cad_agent_submit_report(report_id, payload) is distinct from jsonb_build_object('id', report_id) then
    raise exception 'Anonymní zápis nevrátil potvrzení';
  end if;
  foreach invalid in array array[
    payload || '{"attachment":"výkres"}'::jsonb,
    payload || '{"step":"3"}'::jsonb,
    payload || '{"duration_ms":86400001}'::jsonb,
    payload || '{"operation":"\u00a0\u2009\ufeff"}'::jsonb,
    payload || '{"actual":"Délka \u0085 6 mm"}'::jsonb,
    payload || '{"actual":"sb_secret_TEST_ONLY"}'::jsonb,
    payload || '{"actual":"Bearer\tFAKE_TEST_TOKEN_123"}'::jsonb,
    payload || '{"actual":"eyJFAKE_BASIS.partTwo12.partThree3"}'::jsonb,
    payload || '{"actual":"https://example.test/s#private-link"}'::jsonb,
    payload || '{"actual":null}'::jsonb,
    payload || jsonb_build_object('operation', repeat('a', 401)),
    payload - 'expected'
  ] loop
    begin
      perform public.cad_agent_submit_report('552fce1c-1848-4d3e-80f3-37f666190002', invalid);
      raise exception 'Neplatný payload byl přijat';
    exception when invalid_parameter_value then null;
    end;
  end loop;
  begin
    perform public.cad_agent_report_queue();
    raise exception 'Anon smí číst frontu';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from cad_agent_private.reports;
    raise exception 'Anon smí číst tabulku';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

set local role authenticated;
do $$
declare
  report_id constant uuid := '552fce1c-1848-4d3e-80f3-37f666190001';
  new_id constant uuid := '552fce1c-1848-4d3e-80f3-37f666190002';
  retry_payload constant jsonb := '{"kind":"bug","version":"unknown","source":"cli","operation":"měřit","expected":"Délka 5 mm","actual":"\u2009Délka 6 mm\u00a0","step":3.0,"duration_ms":0}';
  new_payload constant jsonb := '{"kind":"friction","version":"0.1.0","source":"browser","operation":"výkres uložit","expected":"PDF","actual":"Reference #42 nefunguje","duration_ms":86400000}';
begin
  if public.cad_agent_submit_report(report_id, retry_payload) is distinct from jsonb_build_object('id', report_id)
     or public.cad_agent_submit_report(new_id, new_payload) is distinct from jsonb_build_object('id', new_id) then
    raise exception 'Přihlášený uživatel nedostal potvrzení zápisu';
  end if;
  begin
    perform public.cad_agent_submit_report(report_id, new_payload);
    raise exception 'Obsazené UUID nesmí potvrdit jiný payload';
  exception when unique_violation then null;
  end;
  begin
    perform public.cad_agent_set_report_status(report_id, 'resolved');
    raise exception 'Přihlášený uživatel smí měnit stav';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

set local role cad_agent_report_reader;
do $$
declare
  first_id constant uuid := '552fce1c-1848-4d3e-80f3-37f666190001';
  next_id constant uuid := '552fce1c-1848-4d3e-80f3-37f666190002';
  first_created timestamptz;
  actual text;
  next_item uuid;
begin
  select created_at, report ->> 'actual' into first_created, actual
  from public.cad_agent_report_queue() where id = first_id;
  if first_created is null or actual is distinct from 'Délka 6 mm' then
    raise exception 'Opakování UUID změnilo původní hlášení';
  end if;
  select id into next_item
  from public.cad_agent_report_queue((first_created at time zone 'Europe/Prague')::date, 'new', 1, first_created, first_id);
  if next_item is distinct from next_id then
    raise exception 'Stránkování vynechalo stejně staré hlášení';
  end if;
  begin
    perform public.cad_agent_set_report_status(first_id, 'resolved');
    raise exception 'Čtenář smí měnit stav';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

set local role cad_agent_report_maintainer;
do $$
declare
  report_id constant uuid := '552fce1c-1848-4d3e-80f3-37f666190001';
begin
  perform public.cad_agent_set_report_status(report_id, 'resolved', 'Vyřešeno v testu');
  if exists (select 1 from public.cad_agent_report_queue() where id = report_id)
     or not exists (
       select 1 from public.cad_agent_report_queue(null, 'resolved')
       where id = report_id and triage_note = 'Vyřešeno v testu' and reviewed_at is not null
     ) then
    raise exception 'Změna stavu se nepropsala do fronty';
  end if;
end;
$$;
reset role;

-- Společná mez: 1000 po migraci 20261205150000, 5000 po migraci kvót 20261211150000 (podle nasazeného stavu).
insert into cad_agent_private.daily_intake (day, submitted)
values (
  (now() at time zone 'Europe/Prague')::date,
  case when to_regclass('cad_agent_private.intake_quota') is null then 1000 else 5000 end
)
on conflict (day) do update set submitted = excluded.submitted;

set local role anon;
do $$
declare
  payload constant jsonb := '{"kind":"bug","version":"unknown","source":"cli","operation":"měřit","expected":"Délka 5 mm","actual":"Délka 6 mm","step":3,"duration_ms":0}';
begin
  perform public.cad_agent_submit_report('552fce1c-1848-4d3e-80f3-37f666190001', payload);
  begin
    perform public.cad_agent_submit_report('552fce1c-1848-4d3e-80f3-37f666190003', payload);
    raise exception 'Nové hlášení překročilo denní mez';
  exception when sqlstate '54000' then null;
  end;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from cad_agent_private.reports where id = '552fce1c-1848-4d3e-80f3-37f666190003') then
    raise exception 'Odmítnuté hlášení zůstalo v tabulce';
  end if;
end;
$$;

rollback;
