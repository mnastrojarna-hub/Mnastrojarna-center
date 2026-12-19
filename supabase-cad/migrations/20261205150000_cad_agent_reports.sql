-- Příjem anonymizovaných hlášení MNCAD a neveřejná fronta k vyřízení.
begin;

create schema cad_agent_private;
revoke all on schema cad_agent_private from public, anon, authenticated, service_role;

create table cad_agent_private.reports (
  id uuid primary key,
  created_at timestamptz not null default now(),
  report jsonb not null,
  status text not null default 'new' check (status in ('new', 'triaged', 'resolved', 'dismissed')),
  reviewed_at timestamptz,
  triage_note text check (char_length(triage_note) <= 2000)
);

create index cad_agent_reports_created on cad_agent_private.reports (created_at, id);
create index cad_agent_reports_status_created on cad_agent_private.reports (status, created_at, id);

-- Společná denní mez hlídá obsazené místo i u požadavků bez identity.
-- Počítají se jen nové záznamy, nikoli opakování téhož UUID.
create table cad_agent_private.daily_intake (
  day date primary key,
  submitted integer not null check (submitted between 1 and 1000)
);

alter table cad_agent_private.reports enable row level security;
alter table cad_agent_private.daily_intake enable row level security;
revoke all on all tables in schema cad_agent_private from public, anon, authenticated, service_role;

create function cad_agent_private.normalize_report(p_report jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  trim_chars constant text := U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
  secret_pattern constant text := $pattern$(^|[^A-Za-z0-9_])(sb_secret_[A-Za-z0-9_-]+|Bearer[ \t]+[A-Za-z0-9_.-]{12,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})($|[^A-Za-z0-9_])|https?://[^[:space:]"'<>]+#[^[:space:]"'<>]+$pattern$;
  normalized jsonb := p_report;
  field_name text;
  text_value text;
  number_value numeric;
  max_length integer;
  lower_bound integer;
  upper_bound integer;
begin
  if jsonb_typeof(p_report) is distinct from 'object' then return null; end if;
  if octet_length(p_report::text) > 24576 then return null; end if;
  if not (p_report ?& array['kind', 'version', 'source', 'operation', 'expected', 'actual'])
     or p_report - array['kind', 'version', 'source', 'operation', 'expected', 'actual', 'code', 'step', 'duration_ms'] <> '{}'::jsonb then
    return null;
  end if;

  if jsonb_typeof(p_report -> 'kind') is distinct from 'string'
     or p_report ->> 'kind' not in ('bug', 'blocker', 'friction')
     or jsonb_typeof(p_report -> 'source') is distinct from 'string'
     or p_report ->> 'source' not in ('cli', 'browser', 'http') then
    return null;
  end if;

  for field_name, max_length in
    select * from (values ('version', 120), ('operation', 400), ('expected', 2000), ('actual', 2000), ('code', 120)) as fields(name, limit_chars)
  loop
    if not (p_report ? field_name) then continue; end if;
    if jsonb_typeof(p_report -> field_name) is distinct from 'string' then return null; end if;
    text_value := p_report ->> field_name;
    if char_length(text_value) > max_length
       or btrim(text_value, trim_chars) = ''
       or text_value ~ U&'[\0001-\0008\000B\000C\000E-\001F\007F-\009F]'
       or text_value ~* secret_pattern then
      return null;
    end if;
    normalized := jsonb_set(normalized, array[field_name], to_jsonb(btrim(text_value, trim_chars)));
  end loop;

  for field_name, lower_bound, upper_bound in
    select * from (values ('step', 1, 1000000), ('duration_ms', 0, 86400000)) as fields(name, min_value, max_value)
  loop
    if not (p_report ? field_name) then continue; end if;
    if jsonb_typeof(p_report -> field_name) is distinct from 'number' then return null; end if;
    number_value := (p_report ->> field_name)::numeric;
    if number_value <> trunc(number_value) or number_value not between lower_bound and upper_bound then return null; end if;
    normalized := jsonb_set(normalized, array[field_name], to_jsonb(number_value::integer));
  end loop;
  return normalized;
end;
$$;
revoke all on function cad_agent_private.normalize_report(jsonb) from public, anon, authenticated, service_role;

create function public.cad_agent_submit_report(p_request_id uuid, p_report jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized jsonb := cad_agent_private.normalize_report(p_report);
begin
  if p_request_id is null or normalized is null then
    raise exception using errcode = '22023', message = 'Invalid CAD report';
  end if;

  insert into cad_agent_private.reports (id, report)
  values (p_request_id, normalized)
  on conflict (id) do nothing;

  if found then
    insert into cad_agent_private.daily_intake (day, submitted)
    values ((now() at time zone 'Europe/Prague')::date, 1)
    on conflict (day) do update
      set submitted = daily_intake.submitted + 1
      where daily_intake.submitted < 1000;
    if not found then
      raise exception using errcode = '54000', message = 'Daily CAD report intake capacity reached';
    end if;
  elsif not exists (
    select 1 from cad_agent_private.reports as r where r.id = p_request_id and r.report = normalized
  ) then
    raise exception using errcode = '23505', message = 'CAD report ID already used for a different payload';
  end if;

  -- Stejná odpověď pro nový záznam i přesné opakování, bez vracení uložených dat.
  return jsonb_build_object('id', p_request_id);
end;
$$;
revoke all on function public.cad_agent_submit_report(uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.cad_agent_submit_report(uuid, jsonb) to anon, authenticated;

create function public.cad_agent_report_queue(
  p_day date default null,
  p_status text default 'new',
  p_limit integer default 100,
  p_after_created_at timestamptz default null,
  p_after_id uuid default null
)
returns table (id uuid, created_at timestamptz, status text, reviewed_at timestamptz, triage_note text, report jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_limit is null or p_limit not between 1 and 100
     or (p_after_created_at is null) <> (p_after_id is null)
     or p_status not in ('new', 'triaged', 'resolved', 'dismissed') then
    raise exception using errcode = '22023', message = 'Invalid CAD report queue filter';
  end if;
  return query
    select r.id, r.created_at, r.status, r.reviewed_at, r.triage_note, r.report
    from cad_agent_private.reports as r
    where (p_status is null or r.status = p_status)
      and (
        p_day is null
        or (
          r.created_at >= (p_day::timestamp at time zone 'Europe/Prague')
          and r.created_at < ((p_day + 1)::timestamp at time zone 'Europe/Prague')
        )
      )
      and (p_after_id is null or (r.created_at, r.id) > (p_after_created_at, p_after_id))
    order by r.created_at, r.id
    limit p_limit;
end;
$$;

create function public.cad_agent_set_report_status(p_report_id uuid, p_status text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_reviewed_at timestamptz;
begin
  if p_report_id is null or p_status is null or p_status not in ('new', 'triaged', 'resolved', 'dismissed')
     or char_length(p_note) > 2000 then
    raise exception using errcode = '22023', message = 'Invalid CAD report triage status';
  end if;
  update cad_agent_private.reports as r
  set status = p_status,
      reviewed_at = case when p_status = 'new' then null else now() end,
      triage_note = coalesce(p_note, r.triage_note)
  where r.id = p_report_id
  returning r.reviewed_at into new_reviewed_at;
  if not found then
    raise exception using errcode = 'P0002', message = 'CAD report not found';
  end if;
  return jsonb_build_object('id', p_report_id, 'status', p_status, 'reviewed_at', new_reviewed_at);
end;
$$;

revoke all on function public.cad_agent_report_queue(date, text, integer, timestamptz, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.cad_agent_set_report_status(uuid, text, text)
  from public, anon, authenticated, service_role;

-- Přihlašovací údaje ke své roli si nastaví správce. Role nejsou přiděleny PostgREST authenticatoru.
create role cad_agent_report_reader nologin;
create role cad_agent_report_maintainer nologin;
grant usage on schema public to cad_agent_report_reader, cad_agent_report_maintainer;
grant execute on function public.cad_agent_report_queue(date, text, integer, timestamptz, uuid)
  to service_role, cad_agent_report_reader, cad_agent_report_maintainer;
grant execute on function public.cad_agent_set_report_status(uuid, text, text)
  to service_role, cad_agent_report_maintainer;

notify pgrst, 'reload schema';

commit;
