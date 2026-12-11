-- Kvóty příjmu hlášení MNCADu podle zdroje, otisku a verze (vlna 25, kolo 2, nález ověření VER-4).
-- Navazuje na 20261205150000_cad_agent_reports.sql (a nezávisle na 20261211120000_cad_agent_report_reader_token.sql).
--
-- Dřív: jediná společná mez 1 000 nových hlášení za pražský den. Kdokoli s veřejným klíčem ji mohl anonymně vyčerpat
-- a tím zablokovat hlášení všech ostatních agentů (DoS fronty). Teď:
--   * stejný OTISK (druh, verze, zdroj, kód, maskovaný příkaz) se za den uloží nejvýš 10×; další shodná hlášení se jen
--     započítají (`suppressed`) a volající dostane stejné potvrzení jako u uloženého – záplava stejné chyby nic neblokuje;
--   * jeden ZDROJ (otisk adresy klienta z hlaviček PostgREST se solí, adresa se neukládá) nejvýš 100 nových hlášení za den;
--   * jedna VERZE aplikace nejvýš 2 000 za den (rozbité vydání nezahltí frontu ostatních verzí);
--   * společná mez zvýšena na 5 000 za den – je to už jen strop úložiště, ne jediná ochrana.
-- Odmítnutí kvótou = SQLSTATE 54000 (klient hlášení ponechá ve frontě neodeslaných a zkusí ho později).
-- Páteční úloha vidí opakování: `cad_agent_report_repeats_token` (čtecí token) / `cad_agent_report_repeats` (role).
begin;

alter table cad_agent_private.daily_intake drop constraint if exists daily_intake_submitted_check;
alter table cad_agent_private.daily_intake add constraint daily_intake_submitted_check check (submitted between 1 and 5000);

-- Využití kvót za den: `c:` zdroj (otisk adresy), `v:` verze aplikace. Jen otisky MD5, žádná adresa ani text verze.
create table cad_agent_private.intake_quota (
  day date not null,
  bucket text not null check (bucket ~ '^[cv]:[0-9a-f]{32}$'),
  used integer not null default 0 check (used >= 0),
  primary key (day, bucket)
);

-- Opakování stejného otisku za den: kolik se uložilo, kolik jen započítalo, první uložené hlášení.
create table cad_agent_private.fingerprint_daily (
  day date not null,
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{32}$'),
  first_report_id uuid not null,
  stored integer not null default 0 check (stored >= 0),
  suppressed integer not null default 0 check (suppressed >= 0),
  last_seen timestamptz not null default now(),
  primary key (day, fingerprint)
);

-- Sůl otisku adresy (náhodná při nasazení, nikdy se nevrací). Bez ní by šel otisk IPv4 adresy zpětně dohledat.
create table cad_agent_private.intake_salt (
  id boolean primary key default true check (id),
  salt text not null check (char_length(salt) >= 32)
);
insert into cad_agent_private.intake_salt (salt)
values (md5(random()::text || clock_timestamp()::text) || md5(random()::text || pg_backend_pid()::text));

alter table cad_agent_private.intake_quota enable row level security;
alter table cad_agent_private.fingerprint_daily enable row level security;
alter table cad_agent_private.intake_salt enable row level security;
revoke all on table cad_agent_private.intake_quota, cad_agent_private.fingerprint_daily, cad_agent_private.intake_salt
  from public, anon, authenticated, service_role;

-- Adresa klienta z hlaviček požadavku PostgREST (první položka x-forwarded-for, jinak cf-connecting-ip / x-real-ip);
-- bez hlaviček (přímé SQL) společný zdroj 'none'.
create function cad_agent_private.intake_client()
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  headers json;
  addr text;
begin
  begin
    headers := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    headers := null;
  end;
  addr := btrim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'cf-connecting-ip', headers ->> 'x-real-ip', ''), ',', 1));
  if addr = '' or char_length(addr) > 100 then
    return 'none';
  end if;
  return lower(addr);
end;
$$;
revoke all on function cad_agent_private.intake_client() from public, anon, authenticated, service_role;

-- Otisk hlášení: druh, verze, zdroj, kód a (klientem maskovaný) příkaz – ne volný text expected / actual.
create function cad_agent_private.report_fingerprint(p_report jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select md5(concat_ws(chr(31), p_report ->> 'kind', p_report ->> 'version', p_report ->> 'source', coalesce(p_report ->> 'code', ''), lower(p_report ->> 'operation')));
$$;
revoke all on function cad_agent_private.report_fingerprint(jsonb) from public, anon, authenticated, service_role;

-- Zvýší využití kvóty `bucket` o 1, pokud je pod mezí; vrací false při vyčerpání.
create function cad_agent_private.take_quota(p_day date, p_bucket text, p_limit integer)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  insert into cad_agent_private.intake_quota as q (day, bucket, used)
  values (p_day, p_bucket, 1)
  on conflict (day, bucket) do update
    set used = q.used + 1
    where q.used < p_limit;
  return found;
end;
$$;
revoke all on function cad_agent_private.take_quota(date, text, integer) from public, anon, authenticated, service_role;

create or replace function public.cad_agent_submit_report(p_request_id uuid, p_report jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  per_fingerprint constant integer := 10;
  per_client constant integer := 100;
  per_version constant integer := 2000;
  per_day constant integer := 5000;
  normalized jsonb := cad_agent_private.normalize_report(p_report);
  today date := (now() at time zone 'Europe/Prague')::date;
  fp text;
  fp_stored integer;
  salt text;
begin
  if p_request_id is null or normalized is null then
    raise exception using errcode = '22023', message = 'Invalid CAD report';
  end if;

  -- Opakování téhož UUID kvóty nečerpá: shodný obsah = stejné potvrzení, jiný obsah = 23505.
  if exists (select 1 from cad_agent_private.reports as r where r.id = p_request_id) then
    if not exists (select 1 from cad_agent_private.reports as r where r.id = p_request_id and r.report = normalized) then
      raise exception using errcode = '23505', message = 'CAD report ID already used for a different payload';
    end if;
    return jsonb_build_object('id', p_request_id);
  end if;

  -- Stejný otisk nad mezí: jen se započítá, nic jiného nečerpá, odpověď je stejná jako u uloženého hlášení.
  fp := cad_agent_private.report_fingerprint(normalized);
  select f.stored into fp_stored
  from cad_agent_private.fingerprint_daily as f
  where f.day = today and f.fingerprint = fp
  for update;
  if fp_stored is not null and fp_stored >= per_fingerprint then
    update cad_agent_private.fingerprint_daily as f
    set suppressed = f.suppressed + 1, last_seen = now()
    where f.day = today and f.fingerprint = fp;
    return jsonb_build_object('id', p_request_id);
  end if;

  select s.salt into salt from cad_agent_private.intake_salt as s where s.id;
  if not cad_agent_private.take_quota(today, 'c:' || md5(salt || today::text || cad_agent_private.intake_client()), per_client) then
    raise exception using errcode = '54000', message = 'CAD report source quota reached';
  end if;
  if not cad_agent_private.take_quota(today, 'v:' || md5(normalized ->> 'version'), per_version) then
    raise exception using errcode = '54000', message = 'CAD report version quota reached';
  end if;

  insert into cad_agent_private.reports (id, report)
  values (p_request_id, normalized)
  on conflict (id) do nothing;
  if not found then
    -- souběh dvou stejných požadavků: druhý se chová jako opakování (kvóty vrátí rollback výjimky jen při jiném obsahu)
    if not exists (select 1 from cad_agent_private.reports as r where r.id = p_request_id and r.report = normalized) then
      raise exception using errcode = '23505', message = 'CAD report ID already used for a different payload';
    end if;
    return jsonb_build_object('id', p_request_id);
  end if;

  insert into cad_agent_private.daily_intake as d (day, submitted)
  values (today, 1)
  on conflict (day) do update
    set submitted = d.submitted + 1
    where d.submitted < per_day;
  if not found then
    raise exception using errcode = '54000', message = 'Daily CAD report intake capacity reached';
  end if;

  insert into cad_agent_private.fingerprint_daily as f (day, fingerprint, first_report_id, stored)
  values (today, fp, p_request_id, 1)
  on conflict (day, fingerprint) do update
    set stored = f.stored + 1, last_seen = now();

  return jsonb_build_object('id', p_request_id);
end;
$$;
revoke all on function public.cad_agent_submit_report(uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.cad_agent_submit_report(uuid, jsonb) to anon, authenticated;

-- Opakování za den (nebo za všechny dny): první uložené hlášení otisku, počet uložených a jen započítaných.
create function public.cad_agent_report_repeats(p_day date default null)
returns table (day date, first_report_id uuid, stored integer, suppressed integer, last_seen timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select f.day, f.first_report_id, f.stored, f.suppressed, f.last_seen
  from cad_agent_private.fingerprint_daily as f
  where (p_day is null or f.day = p_day) and (f.stored > 1 or f.suppressed > 0)
  order by f.day, f.suppressed desc, f.stored desc, f.first_report_id
  limit 500;
$$;
revoke all on function public.cad_agent_report_repeats(date) from public, anon, authenticated, service_role;
grant execute on function public.cad_agent_report_repeats(date)
  to service_role, cad_agent_report_reader, cad_agent_report_maintainer;

-- Totéž pro páteční úlohu s čtecím tokenem (vyžaduje migraci 20261211120000; bez ní se tato část přeskočí).
do $do$
begin
  if to_regprocedure('cad_agent_private.reader_token_ok()') is null then
    return;
  end if;
  execute $fn$
    create function public.cad_agent_report_repeats_token(p_day date default null)
    returns table (day date, first_report_id uuid, stored integer, suppressed integer, last_seen timestamptz)
    language plpgsql
    stable
    security definer
    set search_path = ''
    as $body$
    begin
      if not cad_agent_private.reader_token_ok() then
        raise exception using errcode = '42501', message = 'CAD report reader token required';
      end if;
      return query select * from public.cad_agent_report_repeats(p_day);
    end;
    $body$
  $fn$;
  execute 'revoke all on function public.cad_agent_report_repeats_token(date) from public, anon, authenticated, service_role';
  execute 'grant execute on function public.cad_agent_report_repeats_token(date) to anon, authenticated, service_role';
end;
$do$;

notify pgrst, 'reload schema';

commit;
