-- ============================================================
-- 20261202100000 — Zakázka 2026/011: podepsaný DL vyfocený přes focení se nezapsal (majitel 2. 12.)
-- Faktura vystavená předem (výjimka Fakturovat před dodáním), podepsaný DL je v Dokumentech, ale potvrzení
-- dodání chybělo → „Nahrát podepsaný DL", 2/3, stav Dodáno zákazníkovi. Oprava v kódu: focení rozpozná
-- podpis / razítko převzetí (receiptConfirmed). Jednorázově: potvrzení z nejnovějšího nahraného DL (ne
-- vygenerovaného) a s fakturou stav Vyfakturováno. Jen když je zakázka právě jedna a potvrzení chybí.
-- ============================================================

do $$
declare
  v_jobs uuid[];
  v_job uuid;
  v_file record;
begin
  select array_agg(o.id) into v_jobs from orders o
   where o.merged_into_id is null and job_po_base(o.number) = '2026/011';
  if coalesce(array_length(v_jobs, 1), 0) <> 1 then
    raise notice 'Zakázka 011: nalezeno % zakázek — nic se nemění.', coalesce(array_length(v_jobs, 1), 0);
    return;
  end if;
  v_job := v_jobs[1];
  if exists (select 1 from orders where id = v_job and delivery_note_confirmed_at is not null) then
    raise notice 'Zakázka 011: potvrzení DL už je — beze změny.';
    return;
  end if;
  select id, created_at, ai_extracted into v_file from job_files
   where job_id = v_job and kind::text = 'dodaci_list' and coalesce(origin::text, '') <> 'generated' and not coalesce(archived, false)
   order by created_at desc limit 1;
  if v_file.id is null then
    raise notice 'Zakázka 011: nahraný dodací list nenalezen — beze změny.';
    return;
  end if;
  update job_files set title = 'Potvrzený dodací list' where id = v_file.id;
  update orders set
    delivery_note_confirmed_at = coalesce(
      case when coalesce(v_file.ai_extracted->>'documentDate', '') ~ '^\d{4}-\d{2}-\d{2}$' then (v_file.ai_extracted->>'documentDate')::date end,
      (v_file.created_at at time zone 'Europe/Prague')::date),
    status = case when coalesce(btrim(invoice_number), '') <> '' and status in ('dodano_k_nam', 'na_sklade', 'montaz', 'dodano_zakaznikovi')
                  then 'fakturovano'::job_stage else status end
  where id = v_job;
  raise notice 'Zakázka 011: potvrzení DL zapsáno z dokumentu %.', v_file.id;
end $$;
