-- MCAD: výpočetní server (vlna 28, SV28-02 a VE28-07). Navazuje na 20261228090000_cad_billing.sql, spouští se jednou po ní.
-- Samo o sobě nic nezapne: dokud je `settings.enabled` false, server žádnou úlohu nespustí.
--
-- Zásady:
--  * Kdo jsem a kolik smím, řekne databáze podle přihlášení uživatele; server svému ani cizímu tvrzení nevěří.
--  * Minuty se odečtou předem a nevyužité se vrátí jednou. Vrátit je smí jen server s vlastním klíčem, uživatel ne.
--  * Klíč serveru otevírá jen vyúčtování úloh a zápis zatížení. K firmám, platbám ani modelům nevede.
--  * O úloze se ukládá číslo, firma a minuty. Názvy, soubory ani obsah ne.
begin;

create table cad_billing_private.server_keys (
  name text primary key check (length(name) between 1 and 50),
  hash bytea not null unique check (length(hash) = 32),
  created_at timestamptz not null default now()
);
create table cad_billing_private.server_jobs (
  job text primary key check (job ~ '^S-[0-9a-z]{10,40}$'),
  firm_id uuid not null references cad_billing_private.firms (id) on delete cascade,
  -- měsíc, ze kterého se minuty odečetly; vracejí se do téhož
  month date not null,
  taken integer not null check (taken > 0),
  used integer check (used between 0 and taken),
  at timestamptz not null default now()
);
create index cad_billing_server_jobs_at on cad_billing_private.server_jobs (at);
create table cad_billing_private.server_load (
  server text not null references cad_billing_private.server_keys (name) on update cascade on delete cascade,
  at timestamptz not null default now(),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 4096),
  primary key (server, at)
);
alter table cad_billing_private.server_keys enable row level security;
alter table cad_billing_private.server_jobs enable row level security;
alter table cad_billing_private.server_load enable row level security;
revoke all on cad_billing_private.server_keys, cad_billing_private.server_jobs, cad_billing_private.server_load from public, anon, authenticated, service_role;

-- Klíč výpočetního serveru (160 náhodných bitů). Vrátí ho jednou, zůstane otisk; nové vydání starý zruší.
-- Spouští majitel v SQL Editoru: select cad_billing_private.new_server_key('vypocet-1');
create function cad_billing_private.new_server_key(p_name text) returns text
language plpgsql set search_path = ''
as $$
declare k text := 'mcad_server_' || encode(substr(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 1, 20), 'hex');
begin
  insert into cad_billing_private.server_keys (name, hash) values (p_name, sha256(convert_to(k, 'UTF8')))
  on conflict (name) do update set hash = excluded.hash, created_at = now();
  return k;
end;
$$;

create function cad_billing_private.need_server(p_key text) returns text
language plpgsql stable set search_path = ''
as $$
declare n text;
begin
  select name into n from cad_billing_private.server_keys where hash = sha256(convert_to(left(p_key, 200), 'UTF8'));
  if n is null then raise exception 'Klíč výpočetního serveru neplatí' using errcode = '42501'; end if;
  return n;
end;
$$;

-- Zbývající minuty firmy v tomto měsíci; null = bez omezení.
create function cad_billing_private.minutes_left(f cad_billing_private.firms) returns integer
language sql stable set search_path = ''
as $$
  select case when p.compute_minutes is not null then greatest(0, p.compute_minutes - coalesce((select u.used from cad_billing_private.usage u
      where u.firm_id = f.id and u.metric = 'compute_minutes' and u.month = date_trunc('month', cad_billing_private.today())::date), 0))::integer end
    from cad_billing_private.plans p where p.code = cad_billing_private.effective(f)
$$;

-- Kdo volá: jeho číslo, firma a co tarif dovolí. Bez přihlášení funkce není dostupná.
create function public.cad_server_who() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare f cad_billing_private.firms;
begin
  if auth.uid() is null then return '{"ok": false, "reason": "login"}'; end if;
  if not (select enabled from cad_billing_private.settings) then return '{"ok": false, "reason": "off"}'; end if;
  f := cad_billing_private.my_firm();
  if f.id is null then return '{"ok": false, "reason": "firm"}'; end if;
  return (select jsonb_build_object('ok', true, 'user', auth.uid(), 'firm', f.id, 'priority', p.priority, 'file_mb', p.file_mb, 'minutes', cad_billing_private.minutes_left(f))
    from cad_billing_private.plans p where p.code = cad_billing_private.effective(f));
end;
$$;

-- Odečte minuty úlohy předem, nejvýš kolik firmě zbývá. Totéž číslo úlohy podruhé nic neodečte a vrátí stejnou odpověď.
create function public.cad_server_take(p_job text, p_minutes integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  w jsonb := public.cad_server_who();
  f cad_billing_private.firms;
  j cad_billing_private.server_jobs;
  n integer;
begin
  if not (w ->> 'ok')::boolean then return w; end if;
  if p_minutes is null or p_minutes not between 1 and 1440 or p_job is null or p_job !~ '^S-[0-9a-z]{10,40}$' then raise exception 'Neplatné zadání úlohy' using errcode = '22023'; end if;
  -- zámek firmy: dvě úlohy naráz si nesmí rozebrat tytéž minuty
  select * into f from cad_billing_private.firms where id = (w ->> 'firm')::uuid for update;
  select * into j from cad_billing_private.server_jobs where job = p_job;
  if j.job is not null then
    if j.firm_id <> f.id or j.used is not null then return '{"ok": false, "reason": "minutes"}'; end if;
    return jsonb_build_object('ok', true, 'taken', j.taken);
  end if;
  n := least(p_minutes, coalesce(cad_billing_private.minutes_left(f), p_minutes));
  if n < 1 or not public.cad_billing_take_compute(n) then return '{"ok": false, "reason": "minutes"}'; end if;
  insert into cad_billing_private.server_jobs (job, firm_id, month, taken) values (p_job, f.id, date_trunc('month', cad_billing_private.today())::date, n);
  delete from cad_billing_private.server_jobs where at < now() - interval '100 days';
  return jsonb_build_object('ok', true, 'taken', n);
end;
$$;

-- Vyúčtuje skončenou úlohu: nevyužité minuty se vrátí. Opakované volání i neznámá úloha = true, už není co vracet.
create function public.cad_server_settle(p_key text, p_job text, p_minutes integer) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare j cad_billing_private.server_jobs;
begin
  perform cad_billing_private.need_server(p_key);
  update cad_billing_private.server_jobs set used = least(taken, greatest(0, p_minutes)) where job = p_job and used is null and p_minutes is not null returning * into j;
  if j.job is not null then
    update cad_billing_private.usage set used = greatest(0, used - (j.taken - j.used)) where firm_id = j.firm_id and month = j.month and metric = 'compute_minutes';
  end if;
  return true;
end;
$$;

-- Řádek měření zatížení, jednou za minutu. Drží se 90 dní.
create function public.cad_server_load_add(p_key text, p_row jsonb) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare n text := cad_billing_private.need_server(p_key);
begin
  insert into cad_billing_private.server_load (server, data) values (n, p_row) on conflict do nothing;
  delete from cad_billing_private.server_load where server = n and at < now() - interval '90 days';
  return true;
end;
$$;

-- Zatížení pro CRM (klíč správy): poslední řádky každého serveru, nejnovější první.
create function public.cad_billing_admin_server_load(p_hours integer default 24) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform cad_billing_private.need_admin();
  return coalesce((select jsonb_agg(x.data || jsonb_build_object('server', x.server, 'received_at', x.at) order by x.at desc) from (
    select * from cad_billing_private.server_load where at > now() - make_interval(hours => least(greatest(p_hours, 1), 2160)) order by at desc limit 5000) x), '[]');
end;
$$;

revoke all on function cad_billing_private.new_server_key(text), cad_billing_private.need_server(text), cad_billing_private.minutes_left(cad_billing_private.firms) from public, anon, authenticated, service_role;
revoke all on function public.cad_server_who(), public.cad_server_take(text, integer), public.cad_server_settle(text, text, integer), public.cad_server_load_add(text, jsonb), public.cad_billing_admin_server_load(integer) from public, anon, authenticated, service_role;
grant execute on function public.cad_server_who(), public.cad_server_take(text, integer) to authenticated;
grant execute on function public.cad_server_settle(text, text, integer), public.cad_server_load_add(text, jsonb), public.cad_billing_admin_server_load(integer) to anon;

commit;
