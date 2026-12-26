-- MNCAD: šifrovaná cloudová mezipaměť odlehčených sítí velké sestavy (vlna 26, C1).
-- Spouští se jednou v projektu qoquknfrhhahlmwznvff (SQL Editor), nezávisle na migracích hlášení.
--
-- Co server vidí: náhodné názvy souborů, velikosti, časy a zašifrované bajty. Klíč má jen prohlížeč; v databázi jsou jen
-- otisky (SHA-256) dvou náhodných tokenů: čtecího (odvozený z klíče) a mazacího (zná ho jen zařízení, které data uložilo).
--
-- Práva: anon nemá přístup k žádné tabulce. Nahrát smí jen do míst předem vyhrazených `cad_cloud_begin`, číst jen krátce po
-- `cad_cloud_open` se čtecím tokenem, vypsat seznam ani přepsat soubor nesmí nikdo, smazat přes úložiště jde jen
-- soubor sady, která vypršela nebo ji smazal majitel mazacího tokenu.
--
-- Pevné stropy (tabulka `settings`): dohromady 500 MB z 1 GB tarifu zdarma, sestava 40 MB, soubor 8 MB, 2 GB stažení za
-- měsíc z 5 GB, počty uložení a otevření za den. Nad strop se nic neuloží, žádný placený přesah nevzniká.
--
-- Mazání: řádek v `storage.objects` není soubor. Supabase přímé mazání řádků odmítá a soubor by v úložišti zůstal a dál
-- ubíral místo. Úklid proto volá Storage API (pg_net, veřejný klíč) a místo uvolní, až když objekt opravdu zmizí. Když
-- úklid přestane chodit, nové ukládání se samo zastaví (`cleanup`).
begin;

create extension if not exists pg_cron;
create extension if not exists pg_net;

create schema cad_cloud_private;
revoke all on schema cad_cloud_private from public, anon, authenticated, service_role;

create table cad_cloud_private.settings (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  project_url text not null check (project_url ~ '^https?://[^/]+$'),
  -- veřejný (publishable) klíč, stejný jako ve stránce; nikdy sem nepatří tajný klíč
  public_key text not null check (public_key !~ '^sb_secret_'),
  max_total_bytes bigint not null default 524288000,
  max_set_bytes bigint not null default 41943040,
  max_file_bytes integer not null default 8388608,
  max_sets integer not null default 300,
  max_days integer not null default 30,
  saves_per_day integer not null default 100,
  saves_per_client integer not null default 20,
  opens_per_client integer not null default 100,
  max_month_download bigint not null default 2147483648,
  salt text not null default md5(random()::text || clock_timestamp()::text) || md5(random()::text || pg_backend_pid()::text)
);
insert into cad_cloud_private.settings (project_url, public_key)
values ('https://qoquknfrhhahlmwznvff.supabase.co', 'sb_publishable_l6RdTX8RH5Akf3q7EwreKA_E2_H3G8B');

create table cad_cloud_private.sets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ready boolean not null default false,
  read_sha256 bytea not null check (octet_length(read_sha256) = 32),
  delete_sha256 bytea not null check (octet_length(delete_sha256) = 32),
  -- do kdy smí úložiště soubory sady vydat (prodlouží každé otevření se čtecím tokenem)
  read_until timestamptz not null default '-infinity'
);
create index cad_cloud_sets_expires on cad_cloud_private.sets (expires_at);

create table cad_cloud_private.files (
  name text primary key check (name ~ '^v1/[0-9a-f]{32}\.bin$'),
  set_id uuid not null references cad_cloud_private.sets (id),
  seq integer not null,
  size integer not null check (size > 0),
  -- místo, které soubor zabírá: do potvrzení celý nejvyšší dovolený soubor, potom skutečná velikost
  held integer not null,
  tries integer not null default 0,
  tried_at timestamptz
);
create unique index cad_cloud_files_set on cad_cloud_private.files (set_id, seq);

-- Počítadla: `s:` uložení, `o:` otevření (otisk adresy se solí a dnem), `s` uložení celkem, `m` stažené bajty za měsíc.
create table cad_cloud_private.usage (
  day date not null,
  bucket text not null check (bucket ~ '^([so]:[0-9a-f]{32}|s|m)$'),
  used bigint not null default 0,
  primary key (day, bucket)
);

alter table cad_cloud_private.settings enable row level security;
alter table cad_cloud_private.sets enable row level security;
alter table cad_cloud_private.files enable row level security;
alter table cad_cloud_private.usage enable row level security;
revoke all on all tables in schema cad_cloud_private from public, anon, authenticated, service_role;

-- Neveřejný bucket: veřejná adresa souboru neexistuje, vše jde přes práva níže.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cad-cloud', 'cad-cloud', false, 8388608, array['application/octet-stream'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Otisk adresy klienta (adresa se neukládá). Hlavičku cf-connecting-ip nastavuje Cloudflare, klient ji nepodvrhne.
create function cad_cloud_private.client(p_salt text)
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
  addr := btrim(split_part(coalesce(headers ->> 'cf-connecting-ip', headers ->> 'x-real-ip', headers ->> 'x-forwarded-for', 'none'), ',', 1));
  return md5(p_salt || current_date::text || lower(left(addr, 100)));
end;
$$;

-- Přičte `p_add`, jen když se vejde pod mez; jinak false a nic se nezapíše.
create function cad_cloud_private.take(p_day date, p_bucket text, p_add bigint, p_limit bigint)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  if p_add > p_limit then return false; end if;
  insert into cad_cloud_private.usage as u (day, bucket, used)
  values (p_day, p_bucket, p_add)
  on conflict (day, bucket) do update set used = u.used + p_add where u.used + p_add <= p_limit;
  return found;
end;
$$;

-- Obsazené místo: vyhrazené i uložené soubory (i vypršelé, dokud opravdu nezmizí) a soubory bez záznamu.
create function cad_cloud_private.held()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select sum(f.held) from cad_cloud_private.files as f), 0)::bigint
       + coalesce((select sum(coalesce((o.metadata ->> 'size')::bigint, 8388608)) from storage.objects as o
                   where o.bucket_id = 'cad-cloud' and not exists (select 1 from cad_cloud_private.files as f where f.name = o.name)), 0)::bigint;
$$;

-- Proč teď nejde ukládat; null = jde.
create function cad_cloud_private.closed(s cad_cloud_private.settings)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when not s.enabled then 'off'
    -- pojistka: vypršelá data, která úklid do 6 hodin nesmazal
    when exists (select 1 from cad_cloud_private.sets as x where x.expires_at < now() - interval '6 hours') then 'cleanup'
    when (select count(*) from cad_cloud_private.sets) >= s.max_sets or cad_cloud_private.held() >= s.max_total_bytes then 'full'
  end;
$$;

-- Jediné rozhodnutí o právu k souboru v úložišti (volají ho pravidla na storage.objects).
create function cad_cloud_private.may(p_name text, p_what text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s cad_cloud_private.sets;
  op text := coalesce(current_setting('storage.operation', true), '');
  found_file boolean;
begin
  select x.* into s from cad_cloud_private.files as f join cad_cloud_private.sets as x on x.id = f.set_id where f.name = p_name;
  found_file := found;
  if p_what = 'put' then
    return found_file and not s.ready and s.expires_at > now() and s.created_at > now() - interval '1 hour';
  end if;
  -- smazat: jen vypršelé, zrušené, nebo soubor bez záznamu (nahrávání doběhlo až po úklidu)
  if p_what = 'delete' or op ~ 'delete' then
    return not found_file or s.expires_at <= now();
  end if;
  -- číst: jen stažení konkrétního souboru, nikdy výpis seznamu
  return found_file and op ~ '^storage\.object\.get' and s.ready and s.expires_at > now() and s.read_until > now();
end;
$$;

-- Smaže soubory sad, kterým skončila platnost, přes Storage API; záznam zmizí až po souboru.
create function cad_cloud_private.sweep(p_set uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  cfg cad_cloud_private.settings;
  r record;
  n integer := 0;
begin
  select * into cfg from cad_cloud_private.settings;
  -- nedokončené nahrávání
  update cad_cloud_private.sets set expires_at = now() where not ready and expires_at > now() and created_at < now() - interval '1 hour';
  -- co už v úložišti není, uvolní místo
  delete from cad_cloud_private.files as f using cad_cloud_private.sets as s
  where s.id = f.set_id and s.expires_at <= now()
    and not exists (select 1 from storage.objects as o where o.bucket_id = 'cad-cloud' and o.name = f.name);
  delete from cad_cloud_private.sets as s
  where s.expires_at <= now() and not exists (select 1 from cad_cloud_private.files as f where f.set_id = s.id);

  for r in
    select o.name from storage.objects as o
    left join cad_cloud_private.files as f on f.name = o.name
    left join cad_cloud_private.sets as s on s.id = f.set_id
    where o.bucket_id = 'cad-cloud'
      and (f.name is null or s.expires_at <= now())
      and (p_set is null or s.id = p_set)
      and (f.tried_at is null or f.tried_at < now() - interval '5 minutes')
    order by f.tries nulls first
    limit 200
  loop
    perform net.http_delete(
      url := cfg.project_url || '/storage/v1/object/cad-cloud/' || r.name,
      headers := jsonb_build_object('apikey', cfg.public_key, 'Authorization', 'Bearer ' || cfg.public_key),
      timeout_milliseconds := 20000
    );
    update cad_cloud_private.files set tries = tries + 1, tried_at = now() where name = r.name;
    n := n + 1;
  end loop;

  if p_set is null then
    delete from cad_cloud_private.usage where day < current_date - 40;
  end if;
  return n;
end;
$$;

-- ── Rozhraní pro prohlížeč a CLI ──────────────────────────────────────────────

create function public.cad_cloud_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('ok', cad_cloud_private.closed(s) is null, 'reason', cad_cloud_private.closed(s), 'max_days', s.max_days, 'max_bytes', s.max_set_bytes, 'file_bytes', s.max_file_bytes)
  from cad_cloud_private.settings as s;
$$;

-- Vyhradí místo. `p_read`, `p_delete` = SHA-256 tokenů (hex).
create function public.cad_cloud_begin(p_sizes integer[], p_days integer, p_read text, p_delete text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cfg cad_cloud_private.settings;
  why text;
  n integer := coalesce(cardinality(p_sizes), 0);
  total bigint;
  sid uuid;
  who text;
  until timestamptz;
begin
  if n < 1 or n > 64 or p_days is null or p_read !~ '^[0-9a-f]{64}$' or p_delete !~ '^[0-9a-f]{64}$' or p_read is null or p_delete is null or p_read = p_delete
     or array_position(p_sizes, null) is not null then
    raise exception using errcode = '22023', message = 'Invalid CAD cloud request';
  end if;
  -- zámek: stropy se počítají vždy jen pro jeden požadavek najednou
  select * into cfg from cad_cloud_private.settings for update;
  why := cad_cloud_private.closed(cfg);
  if why is not null then return jsonb_build_object('ok', false, 'reason', why); end if;
  if p_days < 1 or p_days > cfg.max_days then
    raise exception using errcode = '22023', message = 'Invalid CAD cloud lifetime';
  end if;
  select sum(x) into total from unnest(p_sizes) as x;
  if exists (select 1 from unnest(p_sizes) as x where x < 1 or x > cfg.max_file_bytes) or total > cfg.max_set_bytes then
    return jsonb_build_object('ok', false, 'reason', 'too-big', 'max_bytes', cfg.max_set_bytes);
  end if;
  -- do potvrzení se počítá nejvyšší dovolená velikost každého souboru (skutečnou úložiště předem nezná)
  if cad_cloud_private.held() + n::bigint * cfg.max_file_bytes > cfg.max_total_bytes then
    return jsonb_build_object('ok', false, 'reason', 'full');
  end if;
  who := cad_cloud_private.client(cfg.salt);
  if not cad_cloud_private.take(current_date, 's:' || who, 1, cfg.saves_per_client) or not cad_cloud_private.take(current_date, 's', 1, cfg.saves_per_day) then
    return jsonb_build_object('ok', false, 'reason', 'too-many');
  end if;
  until := now() + p_days * interval '1 day';
  insert into cad_cloud_private.sets (expires_at, read_sha256, delete_sha256)
  values (until, decode(p_read, 'hex'), decode(p_delete, 'hex')) returning id into sid;
  insert into cad_cloud_private.files (name, set_id, seq, size, held)
  select 'v1/' || replace(gen_random_uuid()::text, '-', '') || '.bin', sid, x.i, x.size, cfg.max_file_bytes
  from unnest(p_sizes) with ordinality as x(size, i);
  return jsonb_build_object('ok', true, 'id', sid, 'expires_at', until,
    'names', (select jsonb_agg(f.name order by f.seq) from cad_cloud_private.files as f where f.set_id = sid));
end;
$$;

-- Potvrdí sadu, když v úložišti leží všechny soubory v ohlášené velikosti; jinak ji zruší.
create function public.cad_cloud_commit(p_id uuid, p_delete text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s cad_cloud_private.sets;
begin
  select * into s from cad_cloud_private.sets as x
  where x.id = p_id and x.delete_sha256 = sha256(convert_to(p_delete, 'UTF8')) and x.expires_at > now() for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not-found'); end if;
  if s.ready then return jsonb_build_object('ok', true, 'expires_at', s.expires_at); end if;
  if exists (
    select 1 from cad_cloud_private.files as f
    left join storage.objects as o on o.bucket_id = 'cad-cloud' and o.name = f.name
    where f.set_id = p_id and (o.name is null or (o.metadata ->> 'size')::bigint is distinct from f.size)
  ) then
    update cad_cloud_private.sets set expires_at = now() where id = p_id;
    perform cad_cloud_private.sweep(p_id);
    return jsonb_build_object('ok', false, 'reason', 'incomplete');
  end if;
  update cad_cloud_private.files set held = size where set_id = p_id;
  update cad_cloud_private.sets set ready = true where id = p_id;
  return jsonb_build_object('ok', true, 'expires_at', s.expires_at);
end;
$$;

-- Povolí na 10 minut stažení souborů sady a započte je do měsíčního stropu. Špatný token = totéž co neexistující sada.
create function public.cad_cloud_open(p_id uuid, p_read text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cfg cad_cloud_private.settings;
  s cad_cloud_private.sets;
  total bigint;
begin
  select * into s from cad_cloud_private.sets as x
  where x.id = p_id and x.read_sha256 = sha256(convert_to(p_read, 'UTF8')) and x.ready and x.expires_at > now() for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not-found'); end if;
  select * into cfg from cad_cloud_private.settings;
  if not cfg.enabled then return jsonb_build_object('ok', false, 'reason', 'off'); end if;
  if not cad_cloud_private.take(current_date, 'o:' || cad_cloud_private.client(cfg.salt), 1, cfg.opens_per_client) then
    return jsonb_build_object('ok', false, 'reason', 'too-many');
  end if;
  select sum(f.size) into total from cad_cloud_private.files as f where f.set_id = p_id;
  if not cad_cloud_private.take(date_trunc('month', current_date)::date, 'm', total, cfg.max_month_download) then
    return jsonb_build_object('ok', false, 'reason', 'traffic');
  end if;
  update cad_cloud_private.sets set read_until = now() + interval '10 minutes' where id = p_id;
  return jsonb_build_object('ok', true, 'expires_at', s.expires_at,
    'files', (select jsonb_agg(jsonb_build_object('name', f.name, 'size', f.size) order by f.seq) from cad_cloud_private.files as f where f.set_id = p_id));
end;
$$;

-- Smazání hned (jen s mazacím tokenem). Opakování i cizí pokus dostane stejnou odpověď.
create function public.cad_cloud_delete(p_id uuid, p_delete text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  update cad_cloud_private.sets set expires_at = least(expires_at, now())
  where id = p_id and delete_sha256 = sha256(convert_to(p_delete, 'UTF8'));
  if found then perform cad_cloud_private.sweep(p_id); end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on all functions in schema cad_cloud_private from public, anon, authenticated, service_role;
revoke all on function public.cad_cloud_status(), public.cad_cloud_begin(integer[], integer, text, text), public.cad_cloud_commit(uuid, text),
  public.cad_cloud_open(uuid, text), public.cad_cloud_delete(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.cad_cloud_status(), public.cad_cloud_begin(integer[], integer, text, text), public.cad_cloud_commit(uuid, text),
  public.cad_cloud_open(uuid, text), public.cad_cloud_delete(uuid, text) to anon, authenticated;
grant usage on schema cad_cloud_private to anon, authenticated;
grant execute on function cad_cloud_private.may(text, text) to anon, authenticated;

-- Bez pravidla pro UPDATE: přepsat uložený soubor nejde.
create policy "cad_cloud_put" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'cad-cloud' and cad_cloud_private.may(name, 'put'));
create policy "cad_cloud_get" on storage.objects for select to anon, authenticated
  using (bucket_id = 'cad-cloud' and cad_cloud_private.may(name, 'get'));
create policy "cad_cloud_delete" on storage.objects for delete to anon, authenticated
  using (bucket_id = 'cad-cloud' and cad_cloud_private.may(name, 'delete'));

select cron.schedule('cad-cloud-sweep', '*/10 * * * *', 'select cad_cloud_private.sweep()');
select cron.schedule('cad-cloud-sweep-log', '17 4 * * *',
  $job$delete from cron.job_run_details where end_time < now() - interval '7 days' and jobid in (select jobid from cron.job where jobname like 'cad-cloud-%')$job$);

notify pgrst, 'reload schema';

commit;
