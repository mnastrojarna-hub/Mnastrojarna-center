-- Majitel 16. 12. 2026:
--  1) Dobropis k vydané faktuře: řádek v evidenci faktur (invoices) s odkazem na původní fakturu; číslo „D-<číslo faktury>".
--     Vede se mezi Fakturami vydanými (export pro účetní najednou), všude označený jako dobropis.
--  2) Faktury dodavatelů: archiv po exportu pro účetní. Exportované ZAPLACENÉ faktury se přesunou do archivu
--     (v běžném seznamu už nejsou), nezaplacené zůstávají vidět. exported_at = kdy šly účetní (filtr „Nové od exportu").

alter table invoices add column if not exists credit_note_of uuid references invoices(id) on delete restrict;
alter table invoices add column if not exists credit_reason text;
create index if not exists idx_invoices_credit_note_of on invoices(credit_note_of) where credit_note_of is not null;

alter table supplier_invoices add column if not exists archived_at timestamptz;
alter table supplier_invoices add column if not exists archived_by uuid references profiles(id) on delete set null;
alter table supplier_invoices add column if not exists exported_at timestamptz;
alter table supplier_invoices add column if not exists exported_by uuid references profiles(id) on delete set null;
create index if not exists idx_supplier_invoices_archived on supplier_invoices(archived_at) where archived_at is not null;
