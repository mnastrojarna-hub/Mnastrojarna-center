# Samostatná databáze hlášení MNCADu

Příjem hlášení běží v CAD projektu s referencí `qoquknfrhhahlmwznvff`. Migrace z této složky se nasazuje samostatně. Workflow **Supabase Deploy** v kořeni repozitáře obsluhuje CRM.

## První aktivace

1. V Supabase SQL Editoru otevřete projekt `qoquknfrhhahlmwznvff`. Spusťte jednou [migraci příjmu hlášení](migrations/20261205150000_cad_agent_reports.sql). Použijte databázového správce tohoto projektu. [SQL Editor projektu CAD](https://supabase.com/dashboard/project/qoquknfrhhahlmwznvff/sql/new)
2. Po obnovení schématu PostgREST ověřte jednou syntetické hlášení podle [specifikace příjmu](../website/public/cad/report-api.md) a použijte nově vygenerované UUID. Rozhraní vrátí totéž UUID. Opakování shodného požadavku potvrdí stejný záznam. Příjem má kapacitu 1 000 nových záznamů za pražský kalendářní den. Opakování přijatého hlášení další položku nezabere.
3. Pro denní úlohu nastavte vlastní databázové přihlášení s rolí `cad_agent_report_reader`. Pro změnu stavu použijte oddělené přihlášení s rolí `cad_agent_report_maintainer`. Soukromé údaje patří do chráněné konfigurace provozního účtu. [Denní provoz a kontrola oprav](../website/docs/cad-report-operations.md)

Pro ověření práv a chování v testovací databázi použijte [regresi příjmu](tests/test_cad_agent_reports.sql). Test vkládá syntetická data v transakci a na konci je vrátí zpět.
