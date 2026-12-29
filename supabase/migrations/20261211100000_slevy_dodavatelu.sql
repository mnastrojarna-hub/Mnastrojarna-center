-- Slevy dodavatelů (majitel 11. 12. 2026): čtvrtletní zpětná sleva v % z částky bez DPH u vybraných dodavatelů,
-- počítaná z vyfakturovaných a zaplacených zakázek. Vidí jen skutečný super admin a uživatelé ze seznamu
-- integration_settings.supplier_rebates_viewers (id profilů oddělená čárkou) — plný přístup sám nestačí
-- (technolog nevidí, obchodník ano).
--  1) supplier_rebates — nastavení slevy dodavatele (procento, základ, od kdy)
--  2) supplier_rebate_periods — uzavřený kvartál dodavatele (zmrazený výpočet + vyúčtování)
--  3) supplier_rebates_readable() — druhá linie pro REST; aplikace čte a zapisuje servisním klíčem a hlídá sama

create table if not exists supplier_rebates (
  id           uuid primary key default uuid_generate_v4(),
  supplier_id  uuid not null unique references suppliers(id) on delete cascade,
  percent      numeric(6,3) not null check (percent >= 0 and percent <= 100),
  -- z čeho se sleva počítá: 'nakup' = náš nákup u dodavatele na zakázce (bez DPH), 'zakazka' = hodnota zakázky (bez DPH)
  base         text not null default 'nakup' check (base in ('nakup', 'zakazka')),
  valid_from   date,                                   -- sleva platí pro zakázky zaplacené od tohoto dne (null = vždy)
  active       boolean not null default true,
  note         text,
  created_by   uuid references profiles(id) on delete set null,
  updated_by   uuid references profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists supplier_rebate_periods (
  id             uuid primary key default uuid_generate_v4(),
  supplier_id    uuid not null references suppliers(id) on delete cascade,
  year           int not null check (year between 2000 and 2200),
  quarter        int not null check (quarter between 1 and 4),
  percent        numeric(6,3) not null,
  base           text not null,
  jobs_count     int not null default 0,
  base_amount    numeric(14,2) not null default 0,     -- základ bez DPH
  rebate_amount  numeric(14,2) not null default 0,     -- sleva bez DPH
  lines          jsonb not null default '[]'::jsonb,   -- zmrazený výpis zakázek
  settled_at     date,                                 -- vyúčtováno (dobropis / zápočet) dne
  settled_note   text,
  note           text,
  closed_by      uuid references profiles(id) on delete set null,
  closed_at      timestamptz not null default now(),
  unique (supplier_id, year, quarter)
);
create index if not exists idx_supplier_rebate_periods_q on supplier_rebate_periods(year, quarter);

/** Slevy dodavatelů smí vidět: skutečný super admin (bez „plného přístupu") a uživatelé ze seznamu v nastavení. */
create or replace function supplier_rebates_readable() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select p.active and (
      (p.role = 'super_admin' and not coalesce(p.full_access, false))
      or p.id::text = any(string_to_array(replace(coalesce(
           (select value from integration_settings where key = 'supplier_rebates_viewers'), ''), ' ', ''), ','))
    ) from profiles p where p.id = auth.uid()), false)
$$;

alter table supplier_rebates enable row level security;
alter table supplier_rebate_periods enable row level security;
drop policy if exists "supplier_rebates_select" on supplier_rebates;
create policy "supplier_rebates_select" on supplier_rebates for select using (supplier_rebates_readable());
drop policy if exists "supplier_rebate_periods_select" on supplier_rebate_periods;
create policy "supplier_rebate_periods_select" on supplier_rebate_periods for select using (supplier_rebates_readable());
-- zápis jen servisní role (aplikace)

-- Výchozí: slevy vidí obchodník (majitel = super admin vidí vždy). Jen když nastavení ještě není.
insert into integration_settings (key, value)
select 'supplier_rebates_viewers', p.id::text from profiles p
 where lower(p.email) = 'vit.volny@mnastrojarna.cz'
   and not exists (select 1 from integration_settings where key = 'supplier_rebates_viewers');
