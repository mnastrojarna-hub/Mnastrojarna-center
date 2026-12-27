-- MNCAD: firmy, tarify, platby a blokování (vlna 28, TA28-01).
-- Spouští se jednou v projektu qoquknfrhhahlmwznvff (SQL Editor). Po spuštění se pro uživatele NIC nezmění: `settings.enabled`
-- je false a dokud se nezapne, `cad_billing_me` odpovídá „vypnuto“ a nic nikomu nebrání.
--
-- Zásady:
--  * O tom, co firma smí, rozhoduje databáze. Stránka stav jen ukazuje – cokoli jen ve stránce by šlo obejít.
--  * Stav se nikde neukládá, vždy se počítá ze zaplaceného období. Neplatič proto přejde na tarif zdarma sám, bez úlohy,
--    která by mohla nedoběhnout, a po zaplacení se vše vrátí hned.
--  * Nezaplaceno = konec placených věcí, ne ztráta dat. Data se tady nikdy nemažou.
--  * Kdo co změnil, je v `log`. Záznam platby jde jen vrátit novým záznamem, ne smazat.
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
  ('vykon',  'Firma Výkon', 2, null, null, 6000, 1024000, null, 10240, true,  2);

create table cad_billing_private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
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
  blocked_at timestamptz,
  blocked_reason text
);
create unique index cad_billing_firms_ico on cad_billing_private.firms (ico) where ico is not null;

-- Člověk patří nejvýš do jedné firmy. Pozvaný se připojí sám při prvním přihlášení se stejným ověřeným e-mailem.
create table cad_billing_private.members (
  firm_id uuid not null references cad_billing_private.firms (id),
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  user_id uuid unique references auth.users (id) on delete set null,
  role text not null default 'member' check (role in ('admin', 'member')),
  added_at timestamptz not null default now(),
  primary key (email)
);
create index cad_billing_members_firm on cad_billing_private.members (firm_id);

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
  -- proč se nespárovala: symbol | castka | zaplaceno | zruseno; mimo = správce ji označil, že k tarifům nepatří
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
  by_user uuid,
  firm_id uuid,
  what text not null,
  data jsonb not null default '{}'
);

do $$
declare t text;
begin
  foreach t in array array['settings', 'plans', 'admins', 'firms', 'members', 'requests', 'payments', 'usage', 'log'] loop
    execute format('alter table cad_billing_private.%I enable row level security', t);
  end loop;
end;
$$;
revoke all on all tables in schema cad_billing_private from public, anon, authenticated, service_role;
revoke all on all sequences in schema cad_billing_private from public, anon, authenticated, service_role;

create function cad_billing_private.today() returns date language sql stable set search_path = ''
as $$ select (now() at time zone 'Europe/Prague')::date $$;

-- Stav firmy: blocked | active | trial | grace (po splatnosti, ještě běží) | unpaid (placené věci stojí) | free
create function cad_billing_private.state(f cad_billing_private.firms) returns text
language sql stable set search_path = ''
as $$
  select case
    when f.blocked_at is not null then 'blocked'
    when f.plan = 'zdarma' then 'free'
    when f.paid_until >= cad_billing_private.today() then 'active'
    when f.trial_until >= cad_billing_private.today() then 'trial'
    when f.paid_until + s.grace_days >= cad_billing_private.today() then 'grace'
    else 'unpaid' end
  from cad_billing_private.settings s
$$;

create function cad_billing_private.effective(f cad_billing_private.firms) returns text
language sql stable set search_path = ''
as $$ select case when cad_billing_private.state(f) in ('active', 'trial', 'grace') then f.plan else 'zdarma' end $$;

create function cad_billing_private.note(p_firm uuid, p_what text, p_data jsonb) returns void
language sql set search_path = ''
as $$ insert into cad_billing_private.log (by_user, firm_id, what, data) values (auth.uid(), p_firm, p_what, coalesce(p_data, '{}')) $$;

create function cad_billing_private.need_admin() returns void
language plpgsql stable set search_path = ''
as $$
begin
  if not exists (select 1 from cad_billing_private.admins where user_id = auth.uid()) then
    raise exception 'Jen pro správce tarifů' using errcode = '42501';
  end if;
end;
$$;

-- Firma přihlášeného. Připojí pozvaného podle e-mailu z účtu, jen když je e-mail ověřený.
create function cad_billing_private.my_firm() returns cad_billing_private.firms
language plpgsql set search_path = ''
as $$
declare f cad_billing_private.firms;
begin
  if auth.uid() is null then return null; end if;
  update cad_billing_private.members m set user_id = u.id
    from auth.users u
    where u.id = auth.uid() and u.email_confirmed_at is not null and m.email = lower(u.email) and m.user_id is null
      and not exists (select 1 from cad_billing_private.members x where x.user_id = u.id);
  select x.* into f from cad_billing_private.firms x join cad_billing_private.members m on m.firm_id = x.id where m.user_id = auth.uid();
  return f;
end;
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

-- Co smí přihlášený. Nepřihlášený nebo bez firmy = tarif zdarma. Vypnuté tarify pozná jen správce (musí je mít jak zapnout).
create function public.cad_billing_me() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  s cad_billing_private.settings;
  f cad_billing_private.firms;
  p cad_billing_private.plans;
  st text;
  adm boolean := exists (select 1 from cad_billing_private.admins where user_id = auth.uid());
  pay jsonb;
begin
  select * into s from cad_billing_private.settings;
  if not s.enabled then return jsonb_build_object('enabled', false) || case when adm then '{"admin": true}'::jsonb else '{}'::jsonb end; end if;
  f := cad_billing_private.my_firm();
  st := case when f.id is null then 'free' else cad_billing_private.state(f) end;
  select * into p from cad_billing_private.plans where code = case when f.id is null then 'zdarma' else cad_billing_private.effective(f) end;
  pay := cad_billing_private.to_pay(f.id);
  return jsonb_build_object(
    'enabled', true, 'state', st, 'firm', f.name, 'admin', adm,
    'ordered', (select name from cad_billing_private.plans where code = f.plan),
    'firm_admin', exists (select 1 from cad_billing_private.members where user_id = auth.uid() and role = 'admin'),
    'until', case st when 'active' then f.paid_until when 'trial' then f.trial_until when 'grace' then f.paid_until + s.grace_days end,
    'paid_until', f.paid_until, 'blocked_reason', f.blocked_reason,
    'plan', to_jsonb(p) - 'sort' - 'month_price',
    'compute_used', coalesce((select used from cad_billing_private.usage where firm_id = f.id and metric = 'compute_minutes'
      and month = date_trunc('month', cad_billing_private.today())::date), 0),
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

-- ── Firma si spravuje lidi sama ──
create function public.cad_billing_members(p_add text default null, p_remove text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  f cad_billing_private.firms;
  cap integer;
  add_mail text := lower(btrim(p_add));
begin
  f := cad_billing_private.my_firm();
  if f.id is null or not exists (select 1 from cad_billing_private.members where user_id = auth.uid() and role = 'admin') then
    raise exception 'Lidi ve firmě spravuje její správce' using errcode = '42501';
  end if;
  perform 1 from cad_billing_private.firms where id = f.id for update; -- dvě pozvánky najednou nepřekročí počet lidí
  if p_remove is not null then
    if exists (select 1 from cad_billing_private.members where email = lower(btrim(p_remove)) and user_id = auth.uid()) then
      raise exception 'Sebe odebrat nejde' using errcode = '22023';
    end if;
    delete from cad_billing_private.members where firm_id = f.id and email = lower(btrim(p_remove));
    perform cad_billing_private.note(f.id, 'member.remove', jsonb_build_object('email', lower(btrim(p_remove))));
  end if;
  if p_add is not null then
    select members into cap from cad_billing_private.plans where code = cad_billing_private.effective(f);
    if cap is not null and (select count(*) from cad_billing_private.members where firm_id = f.id) >= cap then
      raise exception 'Tarif dovoluje nejvýš % lidí', cap using errcode = '53400';
    end if;
    if exists (select 1 from cad_billing_private.members where email = add_mail) then
      raise exception 'Tento e-mail už někam patří' using errcode = '23505';
    end if;
    insert into cad_billing_private.members (firm_id, email) values (f.id, add_mail);
    perform cad_billing_private.note(f.id, 'member.add', jsonb_build_object('email', add_mail));
  end if;
  return (select jsonb_agg(jsonb_build_object('email', email, 'role', role, 'joined', user_id is not null) order by role, email)
    from cad_billing_private.members where firm_id = f.id);
end;
$$;

-- ── Správce tarifů (majitel) ──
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
        'paid_until', f.paid_until, 'trial_until', f.trial_until, 'blocked_reason', f.blocked_reason,
        'members', (select count(*) from cad_billing_private.members m where m.firm_id = f.id),
        'overdue', (select coalesce(sum(r.total), 0) from cad_billing_private.requests r where r.firm_id = f.id and r.paid_on is null
          and r.void_at is null and r.due_on < cad_billing_private.today()),
        'to_pay', cad_billing_private.to_pay(f.id)
      ) order by f.name) from cad_billing_private.firms f), '[]'),
    'unmatched', coalesce((select jsonb_agg(to_jsonb(y) order by y.received_on) from cad_billing_private.payments y where y.matched is null and y.problem <> 'mimo'), '[]'));
end;
$$;

create function public.cad_billing_admin_firm(p_name text, p_email text, p_ico text, p_plan text, p_trial_days integer default 0) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare fid uuid;
begin
  perform cad_billing_private.need_admin();
  insert into cad_billing_private.firms (name, email, ico, plan, trial_until)
  values (btrim(p_name), lower(btrim(p_email)), nullif(btrim(p_ico), ''), p_plan,
    case when p_trial_days > 0 then cad_billing_private.today() + least(p_trial_days, 90) end)
  returning id into fid;
  insert into cad_billing_private.members (firm_id, email, role) values (fid, lower(btrim(p_email)), 'admin');
  perform cad_billing_private.note(fid, 'firm.create', jsonb_build_object('plan', p_plan, 'trial', p_trial_days));
  return fid;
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
    where id = p_firm and coalesce(paid_until < cad_billing_private.today(), true);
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
  update cad_billing_private.plans set month_price = p_month_price where code = p_code and code <> 'zdarma';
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
begin
  select * into r from cad_billing_private.requests where symbol = p_symbol for update;
  select * into f from cad_billing_private.firms where id = r.firm_id for update;
  select grace_days into g from cad_billing_private.settings;
  start_on := case when f.paid_until + g >= p_on then f.paid_until + 1 else p_on end;
  update cad_billing_private.requests set paid_on = p_on where symbol = p_symbol;
  update cad_billing_private.firms set plan = r.plan, paid_until = (start_on + make_interval(months => r.months))::date - 1 where id = f.id;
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

-- Práva: nikdo nesahá na tabulky; funkce volá jen přihlášený, stav i nepřihlášený.
revoke all on all functions in schema cad_billing_private from public, anon, authenticated, service_role;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'cad\_billing\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
grant execute on function public.cad_billing_me() to anon;

commit;
