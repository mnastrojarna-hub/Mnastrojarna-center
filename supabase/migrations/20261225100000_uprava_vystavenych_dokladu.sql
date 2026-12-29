-- Úprava vystaveného dokladu (faktura, dobropis, dodací list) beze změny čísla:
-- co bylo na dokladu ručně opraveno, drží doklad sám (zakázka se nemění).
alter table invoices
  add column if not exists customer_order_number text,
  add column if not exists doc_items jsonb,
  add column if not exists edited_at timestamptz,
  add column if not exists edited_by uuid references profiles(id) on delete set null;

alter table delivery_notes
  add column if not exists customer_order_number text,
  add column if not exists edited_at timestamptz,
  add column if not exists edited_by uuid references profiles(id) on delete set null;

comment on column invoices.customer_order_number is 'Číslo objednávky zákazníka opravené přímo na dokladu (null = ze zakázky).';
comment on column invoices.doc_items is 'Položky dokladu po ruční úpravě (null = položky zakázky).';
