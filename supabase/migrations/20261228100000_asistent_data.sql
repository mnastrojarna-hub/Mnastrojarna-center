-- AI asistent: přesné dotazy nad celou databází (jen super admin) + přehledové pohledy s firemní logikou.
-- Pohledy leží ve schématu `asistent`, které není vystavené přes API (čte je jen funkce assistant_query).

create schema if not exists asistent;
revoke all on schema asistent from public;

-- ── Zakázky (jeden řádek = jedna zakázka; sloučené zakázky se nepočítají) ─────────────────────────────
create or replace view asistent.zakazky as
with o as (
  select o.*,
         job_stage_rank(case when o.status in ('pozastaveno', 'reklamace')
                             then coalesce(o.side_from_stage, o.claim_from_stage, o.status) else o.status end) as eff_rank
  from orders o
  where o.merged_into_id is null
)
select
  o.id,
  o.number                                   as cislo,
  o.title                                    as nazev,
  o.status::text                             as stav_klic,
  case o.status
    when 'poptavka' then 'Poptávka' when 'naceneni' then 'Nacenění' when 'nabidka' then 'Nabídka odeslaná'
    when 'objednavka' then 'Objednávka' when 'potvrzeno' then 'Potvrzená objednávka' when 've_vyrobe' then 'Ve výrobě'
    when 'dodano_k_nam' then 'Dodáno k nám' when 'na_sklade' then 'Na skladě' when 'montaz' then 'Montáž'
    when 'dodano_zakaznikovi' then 'Dodáno zákazníkovi' when 'fakturovano' then 'Vyfakturováno' when 'dokonceno' then 'Dokončeno'
    when 'pozastaveno' then 'Pozastaveno' when 'reklamace' then 'Reklamace' when 'nerealizovano' then 'Nerealizováno'
    when 'zruseno' then 'Zrušeno' end       as stav,
  job_stage_rank(o.status)                   as stav_poradi,
  o.status not in ('dokonceno', 'nerealizovano', 'zruseno') as aktivni,
  o.customer_id                              as zakaznik_id,
  c.name                                     as zakaznik,
  ow.full_name                               as obchodnik,
  asg.full_name                              as zpracovava,
  o.customer_inquiry_number                  as cislo_poptavky_zakaznika,
  o.inquiry_date                             as datum_poptavky,
  f.quote_number                             as cislo_nabidky,
  f.quote_key                                as stav_nabidky,
  o.customer_order_number                    as cislo_objednavky_zakaznika,
  o.order_date                               as datum_objednavky,
  f.order_key                                as stav_objednavky,
  (not coalesce(o.awaiting_customer_po, false)
     and (nullif(btrim(o.customer_order_number), '') is not null or o.eff_rank >= 3)) as ma_objednavku,
  coalesce(o.awaiting_customer_po, false)    as vyrabi_se_bez_objednavky,
  (o.awaiting_po_since at time zone 'Europe/Prague')::date as bez_objednavky_od,
  f.confirmation_key                         as stav_potvrzeni_objednavky,
  o.value                                    as hodnota_bez_dph,
  o.currency                                 as mena,
  o.purchase_cost                            as nakup_bez_dph,
  o.margin                                   as marze,
  o.customer_required_date                   as termin_pozadovany_zakaznikem,
  o.due_date                                 as termin_dodani,
  o.expected_delivery_date                   as termin_ocekavany,
  f.fulfilment_key                           as stav_plneni,
  o.manufacturing_location                   as misto_vyroby,
  o.technology                               as technologie,
  o.items_count                              as polozek,
  o.items_delivered                          as polozek_dodano,
  coalesce((o.items_count > 0 and o.items_delivered = o.items_count) or o.eff_rank >= 9, false) as dodano_vse,
  coalesce(o.items_count > 0 and o.items_delivered < o.items_count and (o.items_delivered > 0 or o.items_partial > 0), false) as dodano_castecne,
  coalesce(o.status not in ('nerealizovano', 'zruseno') and o.eff_rank between 3 and 8
     and not (o.items_count > 0 and o.items_delivered = o.items_count), false) as nedodano,
  f.delivery_key                             as stav_dodani,
  (o.last_delivery_at at time zone 'Europe/Prague')::date as posledni_dodani,
  o.delivery_note_number                     as cislo_dodaciho_listu,
  o.delivery_note_confirmed_at               as dodaci_list_podepsan_dne,
  coalesce(o.status not in ('nerealizovano', 'zruseno')
     and (o.items_delivered > 0 or o.items_partial > 0 or o.last_delivery_at is not null or o.eff_rank >= 9)
     and (o.delivery_note_confirmed_at is null
          or o.delivery_note_confirmed_at < (o.last_delivery_at at time zone 'Europe/Prague')::date), false) as chybi_podepsany_dodaci_list,
  o.invoice_number                           as cislo_faktury,
  o.invoice_date                             as datum_faktury,
  o.invoice_due_date                         as splatnost_faktury,
  f.payment_key                              as stav_uhrady,
  o.paid_at                                  as zaplaceno_dne,
  o.priority::text                           as priorita,
  o.note                                     as poznamka,
  o.hold_reason                              as duvod_pozastaveni,
  o.lost_reason                              as duvod_nerealizace,
  o.created_at::date                         as zalozeno,
  o.updated_at                               as zmeneno
from o
left join job_flow_v f on f.id = o.id
left join customers c on c.id = o.customer_id
left join profiles ow on ow.id = o.owner_id
left join profiles asg on asg.id = o.assignee_id;

comment on view asistent.zakazky is 'Zakázky s firemní logikou: stav, objednávka zákazníka (ma_objednavku / vyrabi_se_bez_objednavky), dodání (nedodano, dodano_castecne, chybi_podepsany_dodaci_list), faktura a úhrada. Částky bez DPH.';

-- ── Nabídky zákazníkům ─────────────────────────────────────────────────────────────────────────────
create or replace view asistent.nabidky as
select
  q.id,
  q.number                                   as cislo,
  q.revision                                 as revize,
  q.title                                    as nazev,
  q.customer_id                              as zakaznik_id,
  c.name                                     as zakaznik,
  q.job_id                                   as zakazka_id,
  o.number                                   as zakazka,
  q.state                                    as stav_klic,
  case q.state
    when 'rozpracovana' then 'Rozpracovaná' when 'ke_schvaleni' then 'Ke schválení' when 'schvalena' then 'Schválená (neodeslaná)'
    when 'odeslana' then 'Odeslaná (čeká na odpověď)' when 'prijata' then 'Přijatá (objednáno)' when 'zamitnuta' then 'Zamítnutá'
    when 'archivovana' then 'Archivovaná' else q.state end as stav,
  q.total                                    as celkem_bez_dph,
  q.currency                                 as mena,
  q.created_at::date                         as vytvoreno,
  q.sent_at                                  as odeslano,
  (q.sent_at at time zone 'Europe/Prague')::date as odeslano_dne,
  (q.sent_at is not null or q.state in ('odeslana', 'prijata', 'zamitnuta')) as byla_odeslana,
  q.valid_until                              as platnost_do,
  q.accepted_at                              as prijata_dne,
  q.rejected_at                              as zamitnuta_dne,
  coalesce(q.rejected_reason, q.lost_reason) as duvod_zamitnuti,
  coalesce(q.state = 'prijata' or (o.id is not null and not coalesce(o.awaiting_customer_po, false)
     and (nullif(btrim(o.customer_order_number), '') is not null or job_stage_rank(case when o.status in ('pozastaveno', 'reklamace')
            then coalesce(o.side_from_stage, o.claim_from_stage, o.status) else o.status end) >= 3)), false) as ma_objednavku,
  o.customer_order_number                    as cislo_objednavky_zakaznika,
  o.order_date                               as datum_objednavky,
  coalesce(q.archived, false) or q.state = 'archivovana' or q.superseded_by is not null as archivovana,
  q.lead_time_days                           as dodaci_lhuta_dni,
  cr.full_name                               as vytvoril,
  ow.full_name                               as obchodnik,
  coalesce(q.ai_generated, false)            as vytvorila_ai
from quotes q
left join customers c on c.id = q.customer_id
left join orders o on o.id = q.job_id
left join profiles cr on cr.id = q.created_by
left join profiles ow on ow.id = q.owner_id;

comment on view asistent.nabidky is 'Naše nabídky zákazníkům. Aktuální nabídky = archivovana = false. Nabídka bez objednávky = byla_odeslana and not ma_objednavku and not archivovana and stav_klic <> ''zamitnuta''.';

-- ── Faktury vydané (i dobropisy a faktury zapsané jen na zakázce) se stavem úhrady ────────────────────
-- Platby se zapisují k zakázce BEZ DPH (job_payments.amount; null = celý zbytek) a na fakturu se přepočtou
-- poměrem s DPH / bez DPH — stejně jako v přehledu Faktury vydané.
create or replace view asistent.faktury_vydane as
with pay as (
  select job_id,
         coalesce(sum(amount) filter (where amount > 0), 0) as paid_net,
         bool_or(amount is null) as paid_rest,
         bool_or(coalesce(settles, false)) as settles,
         max(paid_on) as last_paid_on
  from job_payments where paid_on is not null group by job_id
), src as (
  select i.id, i.number, false as jen_na_zakazce, i.credit_note_of is not null as dobropis, orig.number as dobropis_k_fakture,
         coalesce(i.customer_id, o.customer_id) as customer_id, i.order_id, i.issue_date, i.taxable_date, i.due_date, upper(coalesce(i.currency, 'CZK')) as currency,
         coalesce(i.subtotal, 0) as net, coalesce(i.vat_amount, 0) as vat, coalesce(i.total, 0) as gross,
         i.status::text as status, i.sent_at,
         (o.invoice_number is not null and btrim(o.invoice_number) = btrim(i.number)) as job_matches
  from invoices i
  left join invoices orig on orig.id = i.credit_note_of
  left join orders o on o.id = i.order_id
  union all
  select o.id, btrim(o.invoice_number), true, false, null,
         o.customer_id, o.id, o.invoice_date, o.invoice_date, o.invoice_due_date, upper(coalesce(o.currency, 'CZK')),
         round(coalesce(o.value, 0), 2), round(coalesce(o.value, 0) * 0.21, 2), round(coalesce(o.value, 0) * 1.21, 2),
         'vystavena', o.invoice_sent_at, true
  from orders o
  where o.merged_into_id is null and nullif(btrim(o.invoice_number), '') is not null
    and not exists (select 1 from invoices i where btrim(i.number) = btrim(o.invoice_number))
), calc as (
  select s.*, o.number as job_number, o.paid_at as job_paid_at, p.last_paid_on,
         case
           when s.dobropis or s.status = 'stornovana' then 0
           when s.status = 'uhrazena' or (s.job_matches and (o.paid_at is not null or coalesce(p.settles, false) or coalesce(p.paid_rest, false))) then s.gross
           when s.job_matches then least(s.gross, round(coalesce(p.paid_net, 0) * case when s.net > 0 then s.gross / s.net else 1 end, 2))
           else 0 end as paid_raw
  from src s
  left join orders o on o.id = s.order_id
  left join pay p on p.job_id = s.order_id
), fin as (
  select c.*, case when c.gross > 0 and c.paid_raw >= c.gross - 0.5 then c.gross else c.paid_raw end as paid
  from calc c
)
select
  f.id,
  f.number                                   as cislo,
  case when f.dobropis then 'dobropis' else 'faktura' end as typ,
  f.dobropis_k_fakture,
  f.jen_na_zakazce                           as vystavena_mimo_system,
  (f.status = 'stornovana')                  as stornovana,
  f.customer_id                              as zakaznik_id,
  cu.name                                    as zakaznik,
  f.order_id                                 as zakazka_id,
  f.job_number                               as zakazka,
  f.issue_date                               as vystaveno,
  f.taxable_date                             as zdanitelne_plneni,
  f.due_date                                 as splatnost,
  f.currency                                 as mena,
  f.net                                      as bez_dph,
  f.vat                                      as dph,
  f.gross                                    as s_dph,
  f.paid                                     as uhrazeno_s_dph,
  case when f.dobropis or f.status = 'stornovana' then 0 else greatest(0, round(f.gross - f.paid, 2)) end as zbyva_uhradit_s_dph,
  case
    when f.status = 'stornovana' then 'storno'
    when f.dobropis then 'dobropis'
    when f.gross - f.paid <= 0 then 'zaplaceno'
    when f.due_date < (now() at time zone 'Europe/Prague')::date then 'po_splatnosti'
    when f.paid > 0 then 'castecne'
    else 'nezaplaceno' end                   as stav_uhrady,
  (not f.dobropis and f.status <> 'stornovana' and f.gross - f.paid > 0) as nezaplacena,
  (not f.dobropis and f.status <> 'stornovana' and f.gross - f.paid > 0
     and f.due_date < (now() at time zone 'Europe/Prague')::date) as po_splatnosti,
  case when not f.dobropis and f.status <> 'stornovana' and f.gross - f.paid > 0
            and f.due_date < (now() at time zone 'Europe/Prague')::date
       then (now() at time zone 'Europe/Prague')::date - f.due_date end as dni_po_splatnosti,
  case when f.gross - f.paid <= 0 and not f.dobropis then coalesce(f.last_paid_on, f.job_paid_at) end as zaplaceno_dne,
  f.sent_at                                  as odeslano_zakaznikovi
from fin f
left join customers cu on cu.id = f.customer_id;

comment on view asistent.faktury_vydane is 'Naše vydané faktury a dobropisy se stavem úhrady. Nezaplacené = nezaplacena, po splatnosti = po_splatnosti; dluh = sum(zbyva_uhradit_s_dph). Dobropisy (typ = dobropis, částky kladné = kolik se vrací) a storna (stornovana) se do dluhu nepočítají. Sčítej zvlášť podle měny.';

-- ── Faktury přijaté (od dodavatelů) ────────────────────────────────────────────────────────────────
create or replace view asistent.faktury_prijate as
select
  s.id,
  s.number                                   as cislo,
  coalesce(su.name, s.supplier_name)         as dodavatel,
  s.supplier_id                              as dodavatel_id,
  s.supplier_ico                             as ico,
  s.variable_symbol                          as variabilni_symbol,
  s.issue_date                               as vystaveno,
  s.due_date                                 as splatnost,
  upper(coalesce(s.currency, 'CZK'))         as mena,
  s.total_net                                as bez_dph,
  s.total_vat                                as dph,
  s.total_gross                              as s_dph,
  coalesce(s.paid_amount, 0)                 as uhrazeno,
  case when s.payment_status = 'zaplaceno' then 0 else greatest(0, coalesce(s.total_gross, 0) - coalesce(s.paid_amount, 0)) end as zbyva_uhradit,
  s.payment_status                           as stav_uhrady,
  (s.payment_status <> 'zaplaceno' and s.due_date < (now() at time zone 'Europe/Prague')::date) as po_splatnosti,
  s.paid_at                                  as zaplaceno_dne,
  coalesce(s.is_credit_note, false)          as dobropis,
  coalesce(s.is_proforma, false)             as zalohova,
  s.status                                   as stav_zpracovani,
  s.archived_at is not null                  as v_archivu,
  s.exported_at                              as exportovano_ucetni,
  (select string_agg(distinct o.number, ', ') from supplier_invoice_allocations a join orders o on o.id = a.job_id
     where a.invoice_id = s.id)             as zakazky,
  s.note                                     as poznamka
from supplier_invoices s
left join suppliers su on su.id = s.supplier_id
where s.duplicate_of_id is null;

comment on view asistent.faktury_prijate is 'Přijaté faktury od dodavatelů se stavem úhrady a zakázkami, na které jsou rozdělené.';

-- ── Dotaz asistenta: jen čtení, jen super admin ──────────────────────────────────────────────────────
create or replace function public.assistant_query(p_sql text, p_limit integer default 300)
returns jsonb
language plpgsql
security definer
set search_path = asistent, public, pg_temp
as $$
declare
  q text := btrim(coalesce(p_sql, ''));
  lim integer := least(greatest(coalesce(p_limit, 300), 1), 2000);
  res jsonb;
  n integer;
begin
  if not public.is_super_admin() then
    raise exception 'Dotazy nad celou databází smí jen super admin.' using errcode = '42501';
  end if;
  q := regexp_replace(q, ';\s*$', '');
  if q = '' or q !~* '^\s*(select|with)\M' then
    raise exception 'Povolen je jen jeden dotaz SELECT (nebo WITH … SELECT).';
  end if;
  if position(';' in q) > 0 then
    raise exception 'Jen jeden příkaz — bez středníku.';
  end if;
  if q ~* '\m(auth|vault|storage|net|cron|pgsodium|pgsodium_masks|supabase_functions|supabase_migrations|extensions|realtime|graphql|graphql_public|pg_catalog|information_schema)\s*\.'
     or q ~* '\m(pg_[a-z0-9_]+|current_setting|set_config|dblink[a-z_]*|lo_[a-z_]+|copy)\M'
     or q ~* '\m(integration_settings|password_reset_codes|mail_tick_target|assistant_query)\M' then
    raise exception 'Dotaz sahá na systémové nebo tajné údaje (nastavení integrací, hesla, systémové katalogy) — ty asistent nečte.';
  end if;
  -- čtení a nic jiného: zápis v dotazu (i přes funkci) skončí chybou
  set local transaction_read_only = on;
  set local statement_timeout = '20s';  -- těžký dotaz nesmí zdržet databázi
  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb), count(*) from (select * from (%s) _q limit %s) t', q, lim + 1)
    into res, n;
  if n > lim then
    return jsonb_build_object('radku', lim, 'oriznuto', true, 'data', res - lim);
  end if;
  return jsonb_build_object('radku', n, 'oriznuto', false, 'data', res);
end;
$$;

revoke all on function public.assistant_query(text, integer) from public, anon;
grant execute on function public.assistant_query(text, integer) to authenticated;

-- Popis dat pro asistenta: tabulky a pohledy, sloupce, typy (výčty s hodnotami), vazby. Jen super admin.
create or replace function public.assistant_schema()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare res jsonb;
begin
  if not public.is_super_admin() then
    raise exception 'Jen super admin.' using errcode = '42501';
  end if;
  select jsonb_agg(jsonb_build_object(
           'schema', n.nspname, 'name', c.relname, 'view', c.relkind in ('v', 'm'),
           'comment', obj_description(c.oid, 'pg_class'),
           'columns', (
             select jsonb_agg(jsonb_build_object(
                      'name', a.attname,
                      'type', case when t.typtype = 'e'
                                   then 'enum(' || (select string_agg(e.enumlabel, '|' order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid) || ')'
                                   else format_type(a.atttypid, null) end,
                      'ref', (select fc.relname from pg_constraint k join pg_class fc on fc.oid = k.confrelid
                               where k.conrelid = c.oid and k.contype = 'f' and k.conkey = array[a.attnum] limit 1))
                    order by a.attnum)
             from pg_attribute a join pg_type t on t.oid = a.atttypid
             where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped))
         order by n.nspname, c.relname)
    into res
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'asistent') and c.relkind in ('r', 'v', 'm', 'p')
    and c.relname not in ('integration_settings', 'password_reset_codes', 'mail_tick_target');
  return coalesce(res, '[]'::jsonb);
end;
$$;

revoke all on function public.assistant_schema() from public, anon;
grant execute on function public.assistant_schema() to authenticated;
