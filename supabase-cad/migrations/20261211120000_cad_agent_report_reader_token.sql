-- Úzké čtení fronty hlášení MNCADu čtecím tokenem (vlna 25, plán kap. 5.2). Navazuje na 20261205150000_cad_agent_reports.sql
-- a nic v ní nemění. Denní úloha čte frontu a mění stav hlášení přes PostgREST s veřejným (publishable) klíčem a hlavičkou
-- `x-cad-reader-token`; v databázi je jen SHA-256 otisk tokenu. Token neumí nic jiného než číst frontu a posouvat stav
-- hlášení new → triaged → resolved / dismissed. Tajný (service) klíč projektu se nepoužívá.
begin;

create table cad_agent_private.reader_tokens (
  token_sha256 bytea primary key check (octet_length(token_sha256) = 32),
  label text not null default 'daily' check (char_length(label) between 1 and 80),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table cad_agent_private.reader_tokens enable row level security;
revoke all on table cad_agent_private.reader_tokens from public, anon, authenticated, service_role;

-- Token z hlavičky požadavku PostgREST (request.headers, názvy malými písmeny). Délka 32 až 256 znaků; porovnává se otisk.
create function cad_agent_private.reader_token_ok()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  headers json;
  token text;
begin
  begin
    headers := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    return false;
  end;
  token := headers ->> 'x-cad-reader-token';
  if token is null or char_length(token) not between 32 and 256 then
    return false;
  end if;
  return exists (
    select 1
    from cad_agent_private.reader_tokens as t
    where t.token_sha256 = sha256(convert_to(token, 'UTF8'))
      and t.revoked_at is null
  );
end;
$$;
revoke all on function cad_agent_private.reader_token_ok() from public, anon, authenticated, service_role;

create function public.cad_agent_report_queue_token(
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
  if not cad_agent_private.reader_token_ok() then
    raise exception using errcode = '42501', message = 'CAD report reader token required';
  end if;
  return query
    select q.id, q.created_at, q.status, q.reviewed_at, q.triage_note, q.report
    from public.cad_agent_report_queue(p_day, p_status, p_limit, p_after_created_at, p_after_id) as q;
end;
$$;

create function public.cad_agent_set_report_status_token(p_report_id uuid, p_status text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_status text;
begin
  if not cad_agent_private.reader_token_ok() then
    raise exception using errcode = '42501', message = 'CAD report reader token required';
  end if;
  if p_report_id is null or p_status is null or p_status not in ('triaged', 'resolved', 'dismissed')
     or char_length(p_note) > 2000 then
    raise exception using errcode = '22023', message = 'Invalid CAD report triage status';
  end if;
  select r.status into current_status from cad_agent_private.reports as r where r.id = p_report_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'CAD report not found';
  end if;
  -- Token posouvá stav jen dopředu: new → triaged, triaged → resolved | dismissed.
  if not ((current_status = 'new' and p_status = 'triaged')
          or (current_status = 'triaged' and p_status in ('resolved', 'dismissed'))) then
    raise exception using errcode = '22023', message = 'CAD report status transition not allowed';
  end if;
  return public.cad_agent_set_report_status(p_report_id, p_status, p_note);
end;
$$;

revoke all on function public.cad_agent_report_queue_token(date, text, integer, timestamptz, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.cad_agent_set_report_status_token(uuid, text, text)
  from public, anon, authenticated, service_role;
-- Ochranou je token v hlavičce; bez platného tokenu obě funkce odmítnou (42501) a nic nevrátí.
grant execute on function public.cad_agent_report_queue_token(date, text, integer, timestamptz, uuid) to anon, authenticated;
grant execute on function public.cad_agent_set_report_status_token(uuid, text, text) to anon, authenticated;

notify pgrst, 'reload schema';

commit;
