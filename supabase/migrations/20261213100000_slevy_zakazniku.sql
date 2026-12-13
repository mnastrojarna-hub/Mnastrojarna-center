-- Slevy zákazníkům (majitel 13. 12. 2026) — oprava zadání: zpětnou čtvrtletní slevu poskytujeme MY našim ZÁKAZNÍKŮM
-- (ne dodavatelé nám). Vždy % z celé hodnoty zakázky bez DPH, bez ohledu na marži; jen zakázky vyfakturované
-- a zaplacené. Nahrazuje supplier_rebates z 20261211100000 (ty se zruší, jsou-li prázdné).
--  1) customer_rebates — nastavení slevy zákazníka (procento, od kdy)
--  2) customer_rebate_periods — uzavřený kvartál zákazníka (zmrazený výpočet + vyúčtování)
--  3) customer_rebates_readable() — druhá linie pro REST; aplikace čte a zapisuje servisním klíčem a hlídá sama

create table if not exists customer_rebates (
  id           uuid primary key default uuid_generate_v4(),
  customer_id  uuid not null unique references customers(id) on delete cascade,
  percent      numeric(6,3) not null check (percent >= 0 and percent <= 100),
  valid_from   date,                                   -- sleva platí pro zakázky zaplacené od tohoto dne (null = vždy)
  active       boolean not null default true,
  note         text,
  created_by   uuid references profiles(id) on delete set null,
  updated_by   uuid references profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists customer_rebate_periods (
  id             uuid primary key default uuid_generate_v4(),
  customer_id    uuid not null references customers(id) on delete cascade,
  year           int not null check (year between 2000 and 2200),
  quarter        int not null check (quarter between 1 and 4),
  percent        numeric(6,3) not null,
  jobs_count     int not null default 0,
  base_amount    numeric(14,2) not null default 0,     -- součet hodnot zakázek bez DPH
  rebate_amount  numeric(14,2) not null default 0,     -- sleva bez DPH
  lines          jsonb not null default '[]'::jsonb,   -- zmrazený výpis zakázek
  settled_at     date,                                 -- vyúčtováno (dobropis / zápočet) dne
  settled_note   text,
  note           text,
  closed_by      uuid references profiles(id) on delete set null,
  closed_at      timestamptz not null default now(),
  unique (customer_id, year, quarter)
);
create index if not exists idx_customer_rebate_periods_q on customer_rebate_periods(year, quarter);

-- Slevy zákazníkům smí vidět: skutečný super admin (bez „plného přístupu") a uživatelé ze seznamu v nastavení.
create or replace function customer_rebates_readable() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select p.active and (
      (p.role = 'super_admin' and not coalesce(p.full_access, false))
      or p.id::text = any(string_to_array(replace(coalesce(
           (select value from integration_settings where key = 'customer_rebates_viewers'), ''), ' ', ''), ','))
    ) from profiles p where p.id = auth.uid()), false)
$$;

alter table customer_rebates enable row level security;
alter table customer_rebate_periods enable row level security;
drop policy if exists "customer_rebates_select" on customer_rebates;
create policy "customer_rebates_select" on customer_rebates for select using (customer_rebates_readable());
drop policy if exists "customer_rebate_periods_select" on customer_rebate_periods;
create policy "customer_rebate_periods_select" on customer_rebate_periods for select using (customer_rebates_readable());
-- zápis jen servisní role (aplikace)

-- Kdo vidí: převzít seznam z původního nastavení, jinak výchozí Vít Volný. Jen když nové nastavení ještě není.
insert into integration_settings (key, value)
select 'customer_rebates_viewers', coalesce(
         (select value from integration_settings where key = 'supplier_rebates_viewers'),
         (select p.id::text from profiles p where lower(p.email) = 'vit.volny@mnastrojarna.cz' limit 1))
 where not exists (select 1 from integration_settings where key = 'customer_rebates_viewers')
   and coalesce(
         (select value from integration_settings where key = 'supplier_rebates_viewers'),
         (select p.id::text from profiles p where lower(p.email) = 'vit.volny@mnastrojarna.cz' limit 1)) is not null;
delete from integration_settings where key = 'supplier_rebates_viewers';

-- Původní (mylné) tabulky slev dodavatelů zrušit — jen když v nich nic není.
do $$
begin
  if to_regclass('public.supplier_rebates') is not null and to_regclass('public.supplier_rebate_periods') is not null then
    if not exists (select 1 from supplier_rebates) and not exists (select 1 from supplier_rebate_periods) then
      drop table supplier_rebate_periods;
      drop table supplier_rebates;
      drop function if exists supplier_rebates_readable();
    else
      raise notice 'supplier_rebates nejsou prázdné — ponechány (aplikace je už nepoužívá)';
    end if;
  end if;
end $$;
