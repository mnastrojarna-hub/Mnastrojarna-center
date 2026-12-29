-- MNCAD: firmy, tarify, platby a blokování (vlna 28, TA28-01).
-- Spouští se jednou v projektu qoquknfrhhahlmwznvff (SQL Editor). Po spuštění se pro uživatele NIC nezmění: `settings.enabled`
-- je false a dokud ho majitel v CRM nezapne, nikdo se nepřihlašuje a program se chová jako dosud.
--
-- Zásady:
--  * O tom, co firma smí, rozhoduje databáze. Stránka stav jen ukazuje – cokoli jen ve stránce by šlo obejít.
--  * Stav se nikde neukládá, vždy se počítá ze zaplaceného období. Neplatič proto přejde na tarif zdarma sám, bez úlohy,
--    která by mohla nedoběhnout, a po zaplacení se vše vrátí hned.
--  * Nezaplaceno = konec placených věcí, ne ztráta dat. Data se tady nikdy nemažou.
--  * Spravuje jen CRM (záložka MNCAD) přes `cad_billing_admin_*` s vlastním klíčem v hlavičce. Klíč vydá
--    `cad_billing_private.new_admin_key`; otevírá jen firmy a platby, k modelům zákazníků nevede. Přihlášení v MNCADu správu nedává.
--  * Kdo co změnil, je v `log`.
--  * Ceny a limity jsou v tabulce `plans`; změna ceny neplatí zpětně (výzva k platbě nese vlastní částku).
--  * „Výzva k platbě“ není daňový doklad. Ten vystavuje účetnictví.
begin;

create schema cad_billing_private;
revoke all on schema cad_billing_private from public, anon, authenticated, service_role;

-- Kontrolní číslice IBAN (mod 97): překlep v čísle účtu by poslal platby jinam. Jen české účty, QR platba je v Kč.
create function cad_billing_private.iban_ok(p text) returns boolean language sql immutable set search_path = ''
as $$ select case when p ~ '^CZ[0-9]{22}$' then (substr(p, 5) || '1235' || substr(p, 3, 2))::numeric % 97 = 1 else false end $$;

create table cad_billing_private.settings (
  id boolean primary key default true check (id),
  -- hlavní vypínač; stránka ho čte každou chvíli přes `cad_billing_on`
  enabled boolean not null default false,
  due_days integer not null default 14 check (due_days between 1 and 90),
  -- kolik dní po konci zaplaceného období ještě vše běží (s upozorněním)
  grace_days integer not null default 14 check (grace_days between 0 and 90),
  -- účet pro platby (IBAN); zadá správce, stránka ho dostane jen u nezaplacené výzvy
  account text check (account is null or cad_billing_private.iban_ok(account))
);
insert into cad_billing_private.settings default values;

-- Limity: null = bez omezení, 0 = tarif to nemá.
create table cad_billing_private.plans (
  code text primary key check (code ~ '^[a-z0-9-]{2,30}$'),
  name text not null,
  sort integer not null,
  -- cena za měsíc v haléřích bez DPH; null = zatím neurčená, tarif nejde prodat
  month_price bigint check (month_price >= 0),
  members integer check (members > 0),
  compute_minutes integer check (compute_minutes >= 0),
  storage_mb integer check (storage_mb >= 0),
  share_days integer check (share_days > 0),
  file_mb integer check (file_mb > 0),
  own_sheet boolean not null default false,
  priority integer not null default 0
);
insert into cad_billing_private.plans (code, name, sort, month_price, members, compute_minutes, storage_mb, share_days, file_mb, own_sheet, priority) values
  ('zdarma', 'Zdarma',      0, 0,    1,    0,    0,       10,   null,  false, 0),
  ('firma',  'Firma',       1, null, 5,    600,  51200,   365,  2048,  true,  1),
  ('vykon',  'Firma Výkon', 2, null, null, 6000, 1024000, null, 10240, true,  2),
  -- neprodává se; licence pro majitele a vlastní lidi
  ('bez-omezeni', 'Bez omezení', 3, null, null, null, null, null, null, true, 3);

create table cad_billing_private.admin_keys (
  name text primary key check (length(name) between 1 and 50),
  hash bytea not null unique check (length(hash) = 32),
  created_at timestamptz not null default now()
);

create table cad_billing_private.firms (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (length(btrim(name)) between 2 and 200),
  ico text check (ico ~ '^[0-9]{8}$'),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  plan text not null default 'zdarma' references cad_billing_private.plans (code),
  trial_until date,
  -- poslední den zaplaceného období; počítá se ze zaplacených výzev
  paid_until date,
  -- licence daná majitelem bez platby; 'infinity' = bez konce
  granted_until date,
  -- počet lidí dohodnutý s firmou; null = podle tarifu
  seats integer check (seats > 0),
  blocked_at timestamptz,
  blocked_reason text,
  -- otisk SHA-256 firemního klíče; samotný klíč databáze nezná a znovu ho neukáže
  key_hash bytea unique check (length(key_hash) = 32),
  key_at timestamptz
);
create unique index cad_billing_firms_ico on cad_billing_private.firms (ico) where ico is not null;

-- Člověk patří nejvýš do jedné firmy. Členství vzniká jen firemním klíčem nebo rukou správce tarifů, nikdy podle e-mailu:
-- e-mail účtu nemusí být ověřený a cizí člověk by si ho mohl zaregistrovat.
create table cad_billing_private.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  firm_id uuid not null references cad_billing_private.firms (id),
  -- kontakt pro platby: jen on vidí výzvy a účet; určuje ho majitel
  pays boolean not null default false,
  added_at timestamptz not null default now()
);
create index cad_billing_members_firm on cad_billing_private.members (firm_id);
-- Pokusy zadat firemní klíč, na účet a den.
create table cad_billing_private.key_tries (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  tries integer not null,
  primary key (user_id, day)
);

create sequence cad_billing_private.symbol start 2800001 maxvalue 9999999999;
create table cad_billing_private.requests (
  symbol bigint primary key default nextval('cad_billing_private.symbol'),
  firm_id uuid not null references cad_billing_private.firms (id),
  plan text not null references cad_billing_private.plans (code),
  months integer not null check (months between 1 and 24),
  -- haléře bez DPH a k úhradě celkem
  net bigint not null check (net > 0),
  total bigint not null check (total >= net),
  issued_on date not null default current_date,
  due_on date not null,
  paid_on date,
  void_at timestamptz,
  -- co zaplacením začalo platit a co platilo předtím, aby šla chybně přiřazená platba vrátit
  paid_until date,
  before_until date,
  before_plan text,
  check (paid_on is null or void_at is null)
);
create index cad_billing_requests_firm on cad_billing_private.requests (firm_id, issued_on);

-- Přijaté platby z banky. `ref` = číslo pohybu, stejný výpis jde nahrát víckrát bez dvojího započtení.
create table cad_billing_private.payments (
  ref text primary key check (length(ref) between 1 and 100),
  received_on date not null,
  amount bigint not null check (amount > 0),
  symbol bigint,
  matched bigint references cad_billing_private.requests (symbol),
  -- proč se nespárovala: symbol | castka | zaplaceno | zruseno | vraceno (správce přiřazení zrušil); mimo = správce ji označil, že k tarifům nepatří
  problem text,
  imported_at timestamptz not null default now()
);
create unique index cad_billing_payments_matched on cad_billing_private.payments (matched) where matched is not null;

create table cad_billing_private.usage (
  firm_id uuid not null references cad_billing_private.firms (id),
  month date not null check (month = date_trunc('month', month)::date),
  metric text not null check (metric in ('compute_minutes')),
  used bigint not null check (used >= 0),
  primary key (firm_id, month, metric)
);

create table cad_billing_private.log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  -- přihlášený uživatel MNCADu (jeho ID), nebo správce z CRM
  who text,
  firm_id uuid,
  what text not null,
  data jsonb not null default '{}'
);

do $$
declare t text;
begin
  foreach t in array array['settings', 'plans', 'admin_keys', 'firms', 'members', 'key_tries', 'requests', 'payments', 'usage', 'log'] loop
    execute format('alter table cad_billing_private.%I enable row level security', t);
  end loop;
end;
$$;
revoke all on all tables in schema cad_billing_private from public, anon, authenticated, service_role;
revoke all on all sequences in schema cad_billing_private from public, anon, authenticated, service_role;

create function cad_billing_private.today() returns date language sql stable set search_path = ''
as $$ select (now() at time zone 'Europe/Prague')::date $$;

-- Do kdy má firma placené věci: ze zaplacených výzev nebo z licence od majitele.
create function cad_billing_private.paid_to(f cad_billing_private.firms) returns date
language sql immutable set search_path = '' as $$ select greatest(f.paid_until, f.granted_until) $$;

-- Stav firmy: blocked | active | trial | grace (po splatnosti, ještě běží) | unpaid (placené věci stojí) | free
create function cad_billing_private.state(f cad_billing_private.firms) returns text
language sql stable set search_path = ''
as $$
  select case
    when f.blocked_at is not null then 'blocked'
    when f.plan = 'zdarma' then 'free'
    when cad_billing_private.paid_to(f) >= cad_billing_private.today() then 'active'
    when f.trial_until >= cad_billing_private.today() then 'trial'
    when cad_billing_private.paid_to(f) + s.grace_days >= cad_billing_private.today() then 'grace'
    else 'unpaid' end
  from cad_billing_private.settings s
$$;

create function cad_billing_private.effective(f cad_billing_private.firms) returns text
language sql stable set search_path = ''
as $$ select case when cad_billing_private.state(f) in ('active', 'trial', 'grace') then f.plan else 'zdarma' end $$;

-- Klíč správy pro server CRM (160 náhodných bitů). Vrátí ho jednou, v databázi zůstane otisk; nové vydání starý zruší.
-- Spouští majitel v SQL Editoru: select cad_billing_private.new_admin_key('CRM');
create function cad_billing_private.new_admin_key(p_name text) returns text
language plpgsql set search_path = ''
as $$
declare k text := 'mncad_admin_' || encode(substr(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 1, 20), 'hex');
begin
  insert into cad_billing_private.admin_keys (name, hash) values (p_name, sha256(convert_to(k, 'UTF8')))
  on conflict (name) do update set hash = excluded.hash, created_at = now();
  return k;
end;
$$;

-- Kdo z CRM volá, nebo null bez platného klíče. Jméno se bere jen spolu s klíčem, jinak by se za správce mohl vydávat kdokoli.
create function cad_billing_private.admin_who() returns text
language sql stable set search_path = ''
as $$
  select k.name || ': ' || coalesce(nullif(left(h ->> 'x-mncad-admin-who', 200), ''), '?')
    from (select nullif(current_setting('request.headers', true), '')::jsonb h) x
    join cad_billing_private.admin_keys k on k.hash = sha256(convert_to(h ->> 'x-mncad-admin-key', 'UTF8'))
$$;

create function cad_billing_private.need_admin() returns void
language plpgsql stable set search_path = ''
as $$ begin if cad_billing_private.admin_who() is null then raise exception 'Klíč správy MNCADu neplatí' using errcode = '42501'; end if; end; $$;

create function cad_billing_private.note(p_firm uuid, p_what text, p_data jsonb) returns void
language sql set search_path = ''
as $$ insert into cad_billing_private.log (who, firm_id, what, data) values (coalesce(cad_billing_private.admin_who(), auth.uid()::text), p_firm, p_what, coalesce(p_data, '{}')) $$;

create function cad_billing_private.my_firm() returns cad_billing_private.firms
language sql stable set search_path = ''
as $$ select f from cad_billing_private.firms f join cad_billing_private.members m on m.firm_id = f.id where m.user_id = auth.uid() $$;

-- Klíč bez ohledu na mezery, pomlčky a velikost písmen; I a 1 v klíči nejsou, kdo je opíše, myslel L.
create function cad_billing_private.key_hash(p text) returns bytea language sql immutable set search_path = ''
as $$ select sha256(convert_to(translate(regexp_replace(regexp_replace(upper(p), '[^A-Z0-9]', '', 'g'), '^MN(?=.{24}$)', ''), 'I1', 'LL'), 'UTF8')) $$;

-- Vydá firmě nový klíč (120 náhodných bitů) a vrátí ho; víckrát ho nikdo neuvidí. Starý přestane platit, lidé zůstávají.
create function cad_billing_private.issue_key(p_firm uuid) returns text
language plpgsql set search_path = ''
as $$
declare
  h bytea := sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()));
  k text;
begin
  select string_agg(substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', get_byte(h, i) % 32 + 1, 1) || case when i % 4 = 3 and i < 23 then '-' else '' end, '' order by i)
    into k from generate_series(0, 23) i;
  update cad_billing_private.firms set key_hash = cad_billing_private.key_hash(k), key_at = now() where id = p_firm;
  if not found then raise exception 'Firma není' using errcode = '22023'; end if;
  perform cad_billing_private.note(p_firm, 'key', null);
  return 'MN-' || k;
end;
$$;

-- Zamkne firmu a řekne, jestli má místo pro dalšího. Počítá se dohodnutý počet, jinak objednaný tarif: lidé se smějí připojit i před první platbou.
create function cad_billing_private.has_seat(p_firm uuid) returns boolean
language plpgsql set search_path = ''
as $$
begin
  perform 1 from cad_billing_private.firms where id = p_firm for update;
  return exists (
    select 1 from cad_billing_private.firms f join cad_billing_private.plans p on p.code = f.plan
     where f.id = p_firm and coalesce(coalesce(f.seats, p.members) > (select count(*) from cad_billing_private.members m where m.firm_id = p_firm), true));
end;
$$;

create function cad_billing_private.people(p_firm uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'email', u.email, 'pays', m.pays, 'added_at', m.added_at) order by m.added_at), '[]')
    from cad_billing_private.members m join auth.users u on u.id = m.user_id where m.firm_id = p_firm
$$;

-- Nezaplacené výzvy firmy, nejstarší první.
create function cad_billing_private.to_pay(p_firm uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('symbol', r.symbol, 'plan', p.name, 'months', r.months, 'total', r.total, 'due_on', r.due_on,
      'overdue', r.due_on < cad_billing_private.today()) order by r.issued_on, r.symbol), '[]')
    from cad_billing_private.requests r join cad_billing_private.plans p on p.code = r.plan
    where r.firm_id = p_firm and r.paid_on is null and r.void_at is null
$$;

-- Hlavní vypínač. Čte ho každá otevřená stránka, i bez přihlášení; nic jiného neprozradí.
create function public.cad_billing_on() returns boolean
language sql stable security definer set search_path = ''
as $$ select enabled from cad_billing_private.settings $$;

-- Co smí přihlášený. Bez firmy = tarif zdarma. Výzvy a účet dostane jen kontakt pro platby, ostatní jeho e-mail.
create function public.cad_billing_me() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  s cad_billing_private.settings;
  f cad_billing_private.firms;
  p cad_billing_private.plans;
  st text;
  payer boolean;
  pay jsonb;
begin
  select * into s from cad_billing_private.settings;
  if not s.enabled then return '{"enabled": false}'; end if;
  f := cad_billing_private.my_firm();
  st := case when f.id is null then 'free' else cad_billing_private.state(f) end;
  select * into p from cad_billing_private.plans where code = case when f.id is null then 'zdarma' else cad_billing_private.effective(f) end;
  select m.pays into payer from cad_billing_private.members m where m.user_id = auth.uid();
  pay := case when payer then cad_billing_private.to_pay(f.id) else '[]' end;
  return jsonb_build_object(
    'enabled', true, 'state', st, 'firm', f.name,
    'ordered', (select name from cad_billing_private.plans where code = f.plan),
    -- null u zaplaceného stavu = bez konce
    'until', nullif(case st when 'active' then cad_billing_private.paid_to(f) when 'trial' then f.trial_until when 'grace' then cad_billing_private.paid_to(f) + s.grace_days end, 'infinity'),
    'paid_until', nullif(cad_billing_private.paid_to(f), 'infinity'), 'blocked_reason', f.blocked_reason,
    'plan', to_jsonb(p) - 'sort' - 'month_price',
    'compute_used', coalesce((select used from cad_billing_private.usage where firm_id = f.id and metric = 'compute_minutes'
      and month = date_trunc('month', cad_billing_private.today())::date), 0),
    'payer', coalesce(payer, false),
    'pay_contact', (select string_agg(u.email, ', ') from cad_billing_private.members m join auth.users u on u.id = m.user_id where m.firm_id = f.id and m.pays),
    'to_pay', pay, 'account', case when pay <> '[]' then s.account end);
end;
$$;

-- Vyžádá minuty výpočtu před spuštěním úlohy. Výpočetní server volá s přihlášením uživatele; false = nespouštět.
create function public.cad_billing_take_compute(p_minutes integer) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  f cad_billing_private.firms;
  cap integer;
begin
  if p_minutes is null or p_minutes < 1 or p_minutes > 1440 then raise exception 'Neplatný počet minut' using errcode = '22023'; end if;
  if not (select enabled from cad_billing_private.settings) then return false; end if;
  f := cad_billing_private.my_firm();
  if f.id is null then return false; end if;
  select compute_minutes into cap from cad_billing_private.plans where code = cad_billing_private.effective(f);
  if cap is not null and p_minutes > cap then return false; end if;
  insert into cad_billing_private.usage as u (firm_id, month, metric, used)
  values (f.id, date_trunc('month', cad_billing_private.today())::date, 'compute_minutes', p_minutes)
  on conflict (firm_id, month, metric) do update set used = u.used + p_minutes where cap is null or u.used + p_minutes <= cap;
  return found;
end;
$$;

-- ── Účet ──
-- Připojí účet k firmě podle klíče; kdo už v nějaké je, přejde do nové. Neúspěch vrací slovem, ne výjimkou: ta by smazala
-- i započtený pokus.
create function public.cad_billing_join(p_key text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  h bytea := cad_billing_private.key_hash(left(p_key, 100));
  fid uuid;
  n integer;
begin
  if me is null then raise exception 'Nejdřív se přihlaste' using errcode = '42501'; end if;
  if not (select enabled from cad_billing_private.settings) then return '{"ok": false, "reason": "off"}'; end if;
  delete from cad_billing_private.key_tries where user_id = me and day < cad_billing_private.today();
  insert into cad_billing_private.key_tries as k (user_id, day, tries) values (me, cad_billing_private.today(), 1)
  on conflict (user_id, day) do update set tries = k.tries + 1 returning tries into n;
  if n > 10 then return '{"ok": false, "reason": "tries"}'; end if;
  select id into fid from cad_billing_private.firms where key_hash = h for update;
  if fid is null then return '{"ok": false, "reason": "key"}'; end if;
  if exists (select 1 from cad_billing_private.members where user_id = me and firm_id = fid) then return '{"ok": true}'; end if;
  if not cad_billing_private.has_seat(fid) then return '{"ok": false, "reason": "full"}'; end if;
  insert into cad_billing_private.members (user_id, firm_id) values (me, fid)
  on conflict (user_id) do update set firm_id = excluded.firm_id, pays = false, added_at = now();
  perform cad_billing_private.note(fid, 'member.join', null);
  return '{"ok": true}';
end;
$$;

create function public.cad_billing_leave() returns void
language plpgsql security definer set search_path = ''
as $$
declare fid uuid;
begin
  delete from cad_billing_private.members where user_id = auth.uid() returning firm_id into fid;
  if fid is not null then perform cad_billing_private.note(fid, 'member.leave', null); end if;
end;
$$;

-- Vše, co o přihlášeném víme (GDPR).
create function public.cad_billing_my_data() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', u.id, 'email', u.email,
      'firm', (select jsonb_build_object('name', f.name, 'joined_at', m.added_at, 'billing_contact', m.pays)
        from cad_billing_private.members m join cad_billing_private.firms f on f.id = m.firm_id where m.user_id = u.id),
      'log', coalesce((select jsonb_agg(jsonb_build_object('at', l.at, 'what', l.what) order by l.id)
        from cad_billing_private.log l where l.who = u.id::text or l.data ->> 'user' = u.id::text), '[]'))
    from auth.users u where u.id = auth.uid()
$$;

-- Zruší účet přihlášeného. Firma, její platby a doklady zůstávají; v záznamu změn zůstane jen číslo účtu, bez e-mailu.
create function public.cad_billing_delete_me() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Nejdřív se přihlaste' using errcode = '42501'; end if;
  perform cad_billing_private.note((select firm_id from cad_billing_private.members where user_id = auth.uid()), 'account.delete', null);
  delete from auth.users where id = auth.uid();
end;
$$;

-- ── Správa ze serveru CRM (klíč v hlavičce x-mncad-admin-key, kdo v x-mncad-admin-who) ──
create function public.cad_billing_admin_overview() returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform cad_billing_private.need_admin();
  return jsonb_build_object(
    'enabled', (select enabled from cad_billing_private.settings),
    'account', (select account from cad_billing_private.settings),
    'plans', (select jsonb_agg(to_jsonb(p) order by p.sort) from cad_billing_private.plans p),
    'firms', coalesce((select jsonb_agg(jsonb_build_object(
        'id', f.id, 'name', f.name, 'ico', f.ico, 'email', f.email, 'plan', f.plan, 'state', cad_billing_private.state(f),
        'paid_until', f.paid_until, 'granted_until', f.granted_until, 'until', cad_billing_private.paid_to(f), 'seats', f.seats,
        'compute_used', (select used from cad_billing_private.usage u where u.firm_id = f.id and u.metric = 'compute_minutes' and u.month = date_trunc('month', cad_billing_private.today())::date),
        'trial_until', f.trial_until, 'blocked_reason', f.blocked_reason,
        'key_at', f.key_at, 'people', cad_billing_private.people(f.id),
        'overdue', (select coalesce(sum(r.total), 0) from cad_billing_private.requests r where r.firm_id = f.id and r.paid_on is null
          and r.void_at is null and r.due_on < cad_billing_private.today()),
        'to_pay', cad_billing_private.to_pay(f.id)
      ) order by f.name) from cad_billing_private.firms f), '[]'),
    'unmatched', coalesce((select jsonb_agg(to_jsonb(y) order by y.received_on) from cad_billing_private.payments y where y.matched is null and y.problem <> 'mimo'), '[]'),
    -- poslední přiřazené platby; `last` = jde vrátit (poslední zaplacená výzva firmy)
    'matched', coalesce((select jsonb_agg(to_jsonb(m)) from (
        select y.ref, y.received_on, y.amount, r.symbol, f.name as firm, f.paid_until is not distinct from r.paid_until as last
          from cad_billing_private.payments y join cad_billing_private.requests r on r.symbol = y.matched join cad_billing_private.firms f on f.id = r.firm_id
         order by y.received_on desc, r.symbol desc limit 30) m), '[]'),
    'log', coalesce((select jsonb_agg(to_jsonb(l) || jsonb_build_object('email', u.email, 'firm', f.name) order by l.id desc)
      from (select * from cad_billing_private.log order by id desc limit 100) l
      left join auth.users u on u.id::text = l.who left join cad_billing_private.firms f on f.id = l.firm_id), '[]'));
end;
$$;

-- Provoz MNCADu: hlášení chyb (jen počty, obsah ne) a minuty výpočtu po měsících.
create function public.cad_billing_admin_health() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare reports jsonb;
begin
  perform cad_billing_private.need_admin();
  if to_regclass('cad_agent_private.reports') is not null then
    execute $q$select jsonb_build_object('open', count(*) filter (where status in ('new', 'triaged')), 'new', count(*) filter (where status = 'new'),
      'week', count(*) filter (where created_at > now() - interval '7 days'), 'last_at', max(created_at),
      'days', (select jsonb_agg(jsonb_build_object('day', d::date, 'n', (select count(*) from cad_agent_private.reports r where (r.created_at at time zone 'Europe/Prague')::date = d::date)) order by d)
        from generate_series(cad_billing_private.today() - 13, cad_billing_private.today(), interval '1 day') d))
      from cad_agent_private.reports$q$ into reports;
  end if;
  return jsonb_build_object('reports', reports, 'accounts', (select count(*) from auth.users), 'in_firms', (select count(*) from cad_billing_private.members),
    'compute', coalesce((select jsonb_agg(jsonb_build_object('month', month, 'minutes', used) order by month desc) from
      (select month, sum(used) used from cad_billing_private.usage where metric = 'compute_minutes' group by month order by month desc limit 6) c), '[]'));
end;
$$;

-- Založí firmu a vrátí její klíč. p_email = kam firmě psát kvůli platbám, k přihlášení neslouží.
create function public.cad_billing_admin_firm(p_name text, p_email text, p_ico text, p_plan text, p_trial_days integer default 0,
  p_seats integer default null, p_until date default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare fid uuid;
begin
  perform cad_billing_private.need_admin();
  insert into cad_billing_private.firms (name, email, ico, plan, seats, granted_until, trial_until)
  values (btrim(p_name), lower(btrim(p_email)), nullif(btrim(p_ico), ''), p_plan, p_seats, p_until,
    case when p_trial_days > 0 then cad_billing_private.today() + least(p_trial_days, 90) end)
  returning id into fid;
  perform cad_billing_private.note(fid, 'firm.create', jsonb_build_object('plan', p_plan, 'trial', p_trial_days, 'seats', p_seats, 'until', p_until));
  return jsonb_build_object('id', fid, 'key', cad_billing_private.issue_key(fid));
end;
$$;

-- Licence bez platby: tarif, počet lidí (null = podle tarifu) a platnost (null = jen podle plateb, 'infinity' = bez konce).
create function public.cad_billing_admin_licence(p_firm uuid, p_plan text, p_seats integer, p_until date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform cad_billing_private.need_admin();
  update cad_billing_private.firms set plan = p_plan, seats = p_seats, granted_until = p_until where id = p_firm;
  if not found then raise exception 'Firma není' using errcode = '22023'; end if;
  perform cad_billing_private.note(p_firm, 'licence', jsonb_build_object('plan', p_plan, 'seats', p_seats, 'until', p_until));
end;
$$;

-- Nový klíč (starý přestane platit), nebo jen zrušení klíče: nikdo další se nepřipojí, připojení lidé zůstávají.
create function public.cad_billing_admin_key(p_firm uuid, p_revoke boolean default false) returns text
language plpgsql security definer set search_path = ''
as $$
begin
  perform cad_billing_private.need_admin();
  if not p_revoke then return cad_billing_private.issue_key(p_firm); end if;
  update cad_billing_private.firms set key_hash = null, key_at = null where id = p_firm;
  if not found then raise exception 'Firma není' using errcode = '22023'; end if;
  perform cad_billing_private.note(p_firm, 'key.revoke', null);
  return null;
end;
$$;

-- Připojený člověk: kontakt pro platby, jiná firma, nebo odebrat (p_firm null).
create function public.cad_billing_admin_member(p_user uuid, p_firm uuid, p_pays boolean default false) returns void
language plpgsql security definer set search_path = ''
as $$
declare old uuid;
begin
  perform cad_billing_private.need_admin();
  select firm_id into old from cad_billing_private.members where user_id = p_user for update;
  if old is null then raise exception 'Ten člověk v žádné firmě není' using errcode = '22023'; end if;
  if p_firm is null then
    delete from cad_billing_private.members where user_id = p_user;
  else
    if p_firm <> old and not cad_billing_private.has_seat(p_firm) then raise exception 'Firma má plno, její tarif víc lidí nedovoluje' using errcode = '53400'; end if;
    update cad_billing_private.members set firm_id = p_firm, pays = p_pays where user_id = p_user;
  end if;
  perform cad_billing_private.note(coalesce(p_firm, old), 'member.admin', jsonb_build_object('user', p_user, 'from', old, 'to', p_firm, 'pays', p_pays));
end;
$$;

-- Zkušební doba firmy, která už je založená. Zaplacené období nemění.
create function public.cad_billing_admin_trial(p_firm uuid, p_plan text, p_days integer) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform cad_billing_private.need_admin();
  if p_plan = 'zdarma' or p_days is null or p_days not between 1 and 90 then raise exception 'Zkušební doba je 1 až 90 dní placeného tarifu' using errcode = '22023'; end if;
  update cad_billing_private.firms set plan = p_plan, trial_until = cad_billing_private.today() + p_days
    where id = p_firm and coalesce(greatest(paid_until, granted_until) < cad_billing_private.today(), true);
  if not found then raise exception 'Firma má zaplaceno, zkušební dobu nepotřebuje' using errcode = '22023'; end if;
  perform cad_billing_private.note(p_firm, 'trial', jsonb_build_object('plan', p_plan, 'days', p_days));
end;
$$;

create function public.cad_billing_admin_account(p_iban text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform cad_billing_private.need_admin();
  if not cad_billing_private.iban_ok(p_iban) then raise exception 'Číslo účtu nesedí, zkontrolujte ho' using errcode = '22023'; end if;
  update cad_billing_private.settings set account = p_iban;
  perform cad_billing_private.note(null, 'account', jsonb_build_object('account', p_iban));
end;
$$;

create function public.cad_billing_admin_plan(p_code text, p_month_price bigint) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform cad_billing_private.need_admin();
  update cad_billing_private.plans set month_price = p_month_price where code = p_code and code not in ('zdarma', 'bez-omezeni');
  if not found then raise exception 'Takový placený tarif není' using errcode = '22023'; end if;
  perform cad_billing_private.note(null, 'plan.price', jsonb_build_object('plan', p_code, 'month_price', p_month_price));
end;
$$;

create function public.cad_billing_admin_enable(p_on boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform cad_billing_private.need_admin();
  update cad_billing_private.settings set enabled = p_on;
  perform cad_billing_private.note(null, 'enable', jsonb_build_object('on', p_on));
end;
$$;

-- Blokace ručně (p_reason) a odblokování (null). Zaplacené období běží dál.
create function public.cad_billing_admin_block(p_firm uuid, p_reason text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform cad_billing_private.need_admin();
  update cad_billing_private.firms set blocked_at = case when p_reason is not null then now() end, blocked_reason = p_reason where id = p_firm;
  if not found then raise exception 'Firma není' using errcode = '22023'; end if;
  perform cad_billing_private.note(p_firm, case when p_reason is null then 'unblock' else 'block' end, jsonb_build_object('reason', p_reason));
end;
$$;

-- Výzva k platbě. Vrací variabilní symbol. p_vat = sazba DPH v procentech (určí účetní).
create function public.cad_billing_admin_request(p_firm uuid, p_plan text, p_months integer, p_vat numeric) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  price bigint;
  sym bigint;
begin
  perform cad_billing_private.need_admin();
  if p_vat is null or p_vat < 0 or p_vat > 30 then raise exception 'Neplatná sazba DPH' using errcode = '22023'; end if;
  select month_price into price from cad_billing_private.plans where code = p_plan;
  if coalesce(price, 0) = 0 then raise exception 'Tarif nemá určenou cenu' using errcode = '22023'; end if;
  insert into cad_billing_private.requests (firm_id, plan, months, net, total, issued_on, due_on)
  select p_firm, p_plan, p_months, price * p_months, round(price * p_months * (1 + p_vat / 100)), cad_billing_private.today(), cad_billing_private.today() + due_days
  from cad_billing_private.settings returning symbol into sym;
  perform cad_billing_private.note(p_firm, 'request', jsonb_build_object('symbol', sym, 'plan', p_plan, 'months', p_months));
  return sym;
end;
$$;

create function public.cad_billing_admin_void(p_symbol bigint) returns void
language plpgsql security definer set search_path = ''
as $$
declare fid uuid;
begin
  perform cad_billing_private.need_admin();
  update cad_billing_private.requests set void_at = now() where symbol = p_symbol and paid_on is null and void_at is null returning firm_id into fid;
  if fid is null then raise exception 'Výzva není, je zaplacená, nebo už zrušená' using errcode = '22023'; end if;
  perform cad_billing_private.note(fid, 'request.void', jsonb_build_object('symbol', p_symbol));
end;
$$;

-- Zaplacená výzva prodlouží období: navazuje na zaplacené; po výpadku začíná dnem platby, stojící dny se neplatí.
create function cad_billing_private.settle(p_symbol bigint, p_on date) returns void
language plpgsql set search_path = ''
as $$
declare
  r cad_billing_private.requests;
  f cad_billing_private.firms;
  g integer;
  start_on date;
  end_on date;
begin
  select * into r from cad_billing_private.requests where symbol = p_symbol for update;
  select * into f from cad_billing_private.firms where id = r.firm_id for update;
  select grace_days into g from cad_billing_private.settings;
  start_on := case when isfinite(cad_billing_private.paid_to(f)) and cad_billing_private.paid_to(f) + g >= p_on then cad_billing_private.paid_to(f) + 1 else p_on end;
  end_on := (start_on + make_interval(months => r.months))::date - 1;
  update cad_billing_private.requests set paid_on = p_on, paid_until = end_on, before_until = f.paid_until, before_plan = f.plan where symbol = p_symbol;
  update cad_billing_private.firms set plan = r.plan, paid_until = end_on where id = f.id;
  perform cad_billing_private.note(f.id, 'paid', jsonb_build_object('symbol', p_symbol, 'on', p_on));
end;
$$;

-- Pohyby z banky: [{"ref":"…","on":"2027-01-05","amount":120879,"symbol":2800001}] (haléře). Spáruje jen přesnou částku.
create function public.cad_billing_admin_payments(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  x record;
  r cad_billing_private.requests;
  why text;
  ok integer := 0;
  bad integer := 0;
  dup integer := 0;
begin
  perform cad_billing_private.need_admin();
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 5000 then raise exception 'Čekám nejvýš 5000 pohybů' using errcode = '22023'; end if;
  for x in select * from jsonb_to_recordset(p_rows) as t (ref text, "on" date, amount bigint, symbol bigint) loop
    if exists (select 1 from cad_billing_private.payments where ref = x.ref) then dup := dup + 1; continue; end if;
    select * into r from cad_billing_private.requests where symbol = x.symbol for update;
    why := case when r.symbol is null then 'symbol' when r.void_at is not null then 'zruseno' when r.paid_on is not null then 'zaplaceno'
      when r.total <> x.amount then 'castka' end;
    insert into cad_billing_private.payments (ref, received_on, amount, symbol, matched, problem)
    values (x.ref, x."on", x.amount, x.symbol, case when why is null then r.symbol end, why);
    if why is null then perform cad_billing_private.settle(r.symbol, x."on"); ok := ok + 1; else bad := bad + 1; end if;
  end loop;
  return jsonb_build_object('matched', ok, 'unmatched', bad, 'known', dup);
end;
$$;

-- Nespárovanou platbu přiřadí správce ručně (překlep v symbolu, zaplaceno víc najednou…). Symbol null = platba k tarifům nepatří.
create function public.cad_billing_admin_assign(p_ref text, p_symbol bigint) returns void
language plpgsql security definer set search_path = ''
as $$
declare y cad_billing_private.payments;
begin
  perform cad_billing_private.need_admin();
  select * into y from cad_billing_private.payments where ref = p_ref and matched is null for update;
  if y.ref is null then raise exception 'Nespárovaná platba není' using errcode = '22023'; end if;
  perform cad_billing_private.note(null, 'assign', jsonb_build_object('ref', p_ref, 'amount', y.amount, 'symbol', p_symbol));
  if p_symbol is null then
    update cad_billing_private.payments set problem = 'mimo' where ref = p_ref;
    return;
  end if;
  perform 1 from cad_billing_private.requests where symbol = p_symbol and paid_on is null and void_at is null for update;
  if not found then raise exception 'Výzva není, je zaplacená, nebo zrušená' using errcode = '22023'; end if;
  update cad_billing_private.payments set matched = p_symbol where ref = p_ref;
  perform cad_billing_private.settle(p_symbol, y.received_on);
end;
$$;

-- Vrátí přiřazení platby: firma má zase to, co před ním, výzva je znovu otevřená a platba čeká na přiřazení. Jen poslední
-- zaplacená výzva firmy, starší období by jinak nenavazovala. Tarif, který správce mezitím změnil ručně, zůstane.
create function public.cad_billing_admin_unassign(p_ref text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r cad_billing_private.requests;
  f cad_billing_private.firms;
begin
  perform cad_billing_private.need_admin();
  select q.* into r from cad_billing_private.requests q join cad_billing_private.payments y on y.matched = q.symbol where y.ref = p_ref for update;
  if r.symbol is null then raise exception 'Přiřazená platba není' using errcode = '22023'; end if;
  select * into f from cad_billing_private.firms where id = r.firm_id for update;
  if f.paid_until is distinct from r.paid_until then raise exception 'Nejdřív vraťte novější platbu této firmy' using errcode = '22023'; end if;
  update cad_billing_private.firms set paid_until = r.before_until, plan = case when f.plan = r.plan then r.before_plan else f.plan end where id = f.id;
  update cad_billing_private.requests set paid_on = null, paid_until = null, before_until = null, before_plan = null where symbol = r.symbol;
  update cad_billing_private.payments set matched = null, problem = 'vraceno' where ref = p_ref;
  perform cad_billing_private.note(f.id, 'unassign', jsonb_build_object('ref', p_ref, 'symbol', r.symbol));
end;
$$;

-- Práva: nikdo nesahá na tabulky; funkce volá jen přihlášený, vypínač a stav i nepřihlášený. Správa jde přes veřejný klíč
-- projektu, sama ale chce klíč správy (need_admin); servisní klíč projektu se nepoužívá.
revoke all on all functions in schema cad_billing_private from public, anon, authenticated, service_role;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'cad\_billing\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to %s', f, case when f::text like '%cad\_billing\_admin\_%' then 'anon' else 'authenticated' end);
  end loop;
end;
$$;
grant execute on function public.cad_billing_on(), public.cad_billing_me() to anon;

commit;
