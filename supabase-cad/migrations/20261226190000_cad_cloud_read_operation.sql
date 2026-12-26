-- MNCAD: cloudová mezipaměť – stažení otevřené sady na hostované Supabase (vlna 26, C1).
-- Spouští se jednou v projektu qoquknfrhhahlmwznvff (SQL Editor) po 20261226120000_cad_cloud_cache.sql; opakované spuštění nevadí.
--
-- Na ostrém serveru (Storage 1.112.1) stažení otevřené sady vracelo 404, ač tatáž verze místně funguje: podmínka na přesný
-- název operace `storage.object.get…` tam neplatila. Místo povoleného názvu se proto zakazují operace, které by daly víc
-- než jeden známý soubor nebo delší přístup (výpis, podepsaný odkaz, kopie, přesun, nahrání). Ostatní podmínky zůstávají:
-- potvrzená a nevypršelá sada a nejvýš 10 minut od `cad_cloud_open` se čtecím tokenem.
begin;

do $guard$
begin
  if to_regprocedure('cad_cloud_private.may(text,text)') is null then
    raise exception 'Tady cloud MNCADu neni. Prepnete se do projektu qoquknfrhhahlmwznvff. Nic se nezmenilo.';
  end if;
end
$guard$;

create or replace function cad_cloud_private.may(p_name text, p_what text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s cad_cloud_private.sets;
  op text := lower(coalesce(current_setting('storage.operation', true), ''));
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
  -- číst: jen stažení konkrétního souboru, nikdy výpis seznamu ani odkaz s delší platností
  return found_file and op !~ '(list|search|sign|copy|move|upload)' and s.ready and s.expires_at > now() and s.read_until > now();
end;
$$;

commit;
