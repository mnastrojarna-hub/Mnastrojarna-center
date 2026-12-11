-- Lokální regresní zkouška migrace 20261211120000 (čtecí token fronty) po nasazení obou migrací do testovací databáze.
-- Spustit jako vlastník migrací: psql -v ON_ERROR_STOP=1 -f. Všechny testovací změny se vrátí (rollback).
-- Token níže je syntetický jen pro tento test; skutečný token nikdy nepatří do repozitáře.
begin;

insert into cad_agent_private.reader_tokens (token_sha256, label)
values (sha256(convert_to('test-only-reader-token-0123456789abcdef', 'UTF8')), 'test');
insert into cad_agent_private.reader_tokens (token_sha256, label, revoked_at)
values (sha256(convert_to('test-only-revoked-token-0123456789abcdef', 'UTF8')), 'revoked', now());

set local role anon;
do $$
declare
  first_id constant uuid := '552fce1c-1848-4d3e-80f3-37f666190101';
  payload constant jsonb := '{"kind":"bug","version":"1.0.0","source":"cli","operation":"rotovat 360 · path=cli","expected":"auto-report","actual":"✗ feature.failed","code":"feature.failed","step":2,"duration_ms":10}';
  got integer;
  bad text;
begin
  perform public.cad_agent_submit_report(first_id, payload);

  -- bez hlavičky, se špatným, krátkým nebo odvolaným tokenem: odmítnuto, nic se nevrátí
  foreach bad in array array[
    null,
    '{}',
    '{"x-cad-reader-token":"wrong-token-wrong-token-wrong-token-0000"}',
    '{"x-cad-reader-token":"short"}',
    '{"x-cad-reader-token":"test-only-revoked-token-0123456789abcdef"}',
    'not json'
  ] loop
    perform set_config('request.headers', coalesce(bad, ''), true);
    begin
      perform * from public.cad_agent_report_queue_token();
      raise exception 'Čtení fronty bez platného tokenu prošlo (%)', bad;
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.cad_agent_set_report_status_token(first_id, 'triaged');
      raise exception 'Změna stavu bez platného tokenu prošla (%)', bad;
    exception when insufficient_privilege then null;
    end;
  end loop;

  -- anon dál nesmí volat širokou frontu ani číst tabulky
  begin
    perform public.cad_agent_report_queue();
    raise exception 'Anon smí číst širokou frontu';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from cad_agent_private.reader_tokens;
    raise exception 'Anon smí číst otisky tokenů';
  exception when insufficient_privilege then null;
  end;
  begin
    perform cad_agent_private.reader_token_ok();
    raise exception 'Anon smí volat interní kontrolu tokenu';
  exception when insufficient_privilege then null;
  end;

  -- platný token: čtení fronty
  perform set_config('request.headers', '{"x-cad-reader-token":"test-only-reader-token-0123456789abcdef","apikey":"sb_publishable_test"}', true);
  select count(*) into got from public.cad_agent_report_queue_token() where id = first_id and report ->> 'code' = 'feature.failed';
  if got <> 1 then
    raise exception 'Token nepřečetl nové hlášení';
  end if;

  -- přechody: new → resolved ne, new → triaged ano, triaged → new ne, triaged → resolved ano, resolved → triaged ne
  begin
    perform public.cad_agent_set_report_status_token(first_id, 'resolved');
    raise exception 'Token přeskočil triaged';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.cad_agent_set_report_status_token(first_id, 'new');
    raise exception 'Token vrátil stav na new';
  exception when invalid_parameter_value then null;
  end;
  if public.cad_agent_set_report_status_token(first_id, 'triaged', 'Syntetická reprodukce') ->> 'status' <> 'triaged' then
    raise exception 'new → triaged neprošlo';
  end if;
  begin
    perform public.cad_agent_set_report_status_token(first_id, 'triaged');
    raise exception 'triaged → triaged prošlo';
  exception when invalid_parameter_value then null;
  end;
  if public.cad_agent_set_report_status_token(first_id, 'resolved') ->> 'status' <> 'resolved' then
    raise exception 'triaged → resolved neprošlo';
  end if;
  begin
    perform public.cad_agent_set_report_status_token(first_id, 'triaged');
    raise exception 'resolved → triaged prošlo';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.cad_agent_set_report_status_token('552fce1c-1848-4d3e-80f3-37f666190199', 'triaged');
    raise exception 'Neexistující hlášení prošlo';
  exception when no_data_found then null;
  end;
  begin
    perform public.cad_agent_set_report_status_token(first_id, 'resolved', repeat('a', 2001));
    raise exception 'Příliš dlouhá poznámka prošla';
  exception when invalid_parameter_value then null;
  end;

  select count(*) into got from public.cad_agent_report_queue_token(null, 'resolved') where id = first_id and triage_note = 'Syntetická reprodukce';
  if got <> 1 then
    raise exception 'Stav ani poznámka se nepropsaly';
  end if;
end;
$$;
reset role;

rollback;
