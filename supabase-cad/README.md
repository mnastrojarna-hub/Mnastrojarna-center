# Samostatná databáze hlášení MNCADu

Příjem hlášení běží v CAD projektu s referencí `qoquknfrhhahlmwznvff`. Migrace z této složky se nasazuje samostatně. Workflow **Supabase Deploy** v kořeni repozitáře obsluhuje CRM.

## První aktivace

1. V Supabase SQL Editoru otevřete projekt `qoquknfrhhahlmwznvff`. Spusťte jednou [migraci příjmu hlášení](migrations/20261205150000_cad_agent_reports.sql). Použijte databázového správce tohoto projektu. [SQL Editor projektu CAD](https://supabase.com/dashboard/project/qoquknfrhhahlmwznvff/sql/new)
2. Po obnovení schématu PostgREST ověřte jednou syntetické hlášení podle [specifikace příjmu](../website/public/cad/report-api.md) a použijte nově vygenerované UUID. Rozhraní vrátí totéž UUID. Opakování shodného požadavku potvrdí stejný záznam. Kapacitu příjmu určují kvóty z [migrace kvót](migrations/20261211150000_cad_agent_report_quota.sql) (za pražský kalendářní den: stejný otisk nejvýš 10× uložen, další jen započteny; jeden zdroj 100; jedna verze 2 000; celkem 5 000 – viz kapitola Kvóty níže). Opakování přijatého hlášení (stejné UUID) další položku nezabere.
3. Pro záložní úlohu na vlastním stroji nastavte vlastní databázové přihlášení s rolí `cad_agent_report_reader`. Pro změnu stavu použijte oddělené přihlášení s rolí `cad_agent_report_maintainer`. Soukromé údaje patří do chráněné konfigurace provozního účtu. [Provoz a kontrola oprav](../website/docs/cad-report-operations.md)

Pro ověření práv a chování v testovací databázi použijte [regresi příjmu](tests/test_cad_agent_reports.sql). Test vkládá syntetická data v transakci a na konci je vrátí zpět.

## Úzké čtení fronty čtecím tokenem (vlna 25)

Týdenní úloha „MNCAD noční oprava hlášení (čt → pá)“ (každý čtvrtek v noci, 23:17 Praha; do 19. 12. 2026 pátek dopoledne; Claude Code v cloudu; záložně Codex) čte frontu a posouvá stav hlášení **bez tajného (service) klíče a bez hesla
k databázi**. Stačí veřejný (publishable) klíč projektu a čtecí token v hlavičce `x-cad-reader-token`. V databázi je jen
SHA-256 otisk tokenu. Token neumí nic jiného než číst frontu (`cad_agent_report_queue_token`) a posouvat stav hlášení
dopředu `new → triaged → resolved | dismissed` (`cad_agent_set_report_status_token`).

Postup pro majitele (jednou):

1. V SQL Editoru projektu `qoquknfrhhahlmwznvff` spusťte jednou [migraci čtecího tokenu](migrations/20261211120000_cad_agent_report_reader_token.sql).
   Předchozí migrace příjmu musí už být nasazená. [SQL Editor projektu CAD](https://supabase.com/dashboard/project/qoquknfrhhahlmwznvff/sql/new)
2. Na **svém** počítači vygenerujte token a jeho otisk. Token nikam neposílejte, nevkládejte do chatu ani do repozitáře:

   ```bash
   TOKEN=$(openssl rand -hex 32)            # 64 znaků, zůstává jen u vás
   printf %s "$TOKEN" | sha256sum | cut -c1-64   # otisk (64 hex znaků) – jen ten jde do databáze
   ```

3. Do SQL Editoru vložte **jen otisk** z kroku 2 (místo `OTISK`):

   ```sql
   insert into cad_agent_private.reader_tokens (token_sha256, label) values (decode('OTISK', 'hex'), 'denni-uloha');
   ```

4. Token uložte v nastavení prostředí Claude Code jako síťové tajemství prostředí týdenní (čtvrteční noční) úlohy: hostitel `qoquknfrhhahlmwznvff.supabase.co`, hlavička
   `x-cad-reader-token`, bez předpony (v Claude Code formulář `request_credential`; agent hodnotu nikdy neuvidí). Proxy ji
   pak doplní ke každému požadavku na projekt. Skript [`cad-report-queue.mjs`](../website/scripts/cad-report-queue.mjs)
   v tomto režimu (výchozí, nebo `CAD_FEEDBACK_MODE=token`) posílá jen veřejný klíč; hlavičku přidá sám jen tehdy, když
   dostane hodnotu v proměnné `CAD_FEEDBACK_READER_TOKEN` (např. Codex na vlastním stroji).
5. Ověření: `CAD_FEEDBACK_DIR=<soukromá složka 0700> node website/scripts/cad-report-queue.mjs` vypíše počet hlášení.
   Bez tokenu odpoví databáze 401/403 („CAD report reader token required“). Stav: `node website/scripts/cad-report-queue.mjs
   --set-status triaged --id <uuid> --note "…"`.
6. **Proxy (vlna 25, kolo 3).** Token doplňuje proxy prostředí Claude Code, a `fetch` v Node 22 proměnné proxy sám nečte –
   bez proxy by požadavek šel přímo, bez tokenu, a skončil 401. Skript proto při nastavené `HTTPS_PROXY` / `https_proxy`
   použije proxy automaticky ([`cad-report-proxy.mjs`](../website/scripts/cad-report-proxy.mjs)): je-li nainstalovaný balík
   `undici`, nastaví `setGlobalDispatcher(new EnvHttpProxyAgent())`; jinak se jednou spustí znovu s `NODE_USE_ENV_PROXY=1`
   (vestavěný `EnvHttpProxyAgent` Node 22, respektuje i `NO_PROXY`). Adresa proxy se nevypisuje. Bez proxy v prostředí
   jde spojení přímo jako dřív (Codex nebo vlastní stroj s `CAD_FEEDBACK_READER_TOKEN`). Zkouška bez sítě:
   `node --test website/scripts/cad-report-proxy.test.mjs` (podvržená proxy na 127.0.0.1 ukončí tunel sama; skutečný
   Supabase se nekontaktuje).

Zneplatnění tokenu (únik, výměna): `update cad_agent_private.reader_tokens set revoked_at = now() where label = 'denni-uloha';`
a založte nový podle kroků 2–4.

Regresní zkouška: [test čtecího tokenu](tests/test_cad_agent_report_reader_token.sql) (po obou migracích, v transakci,
s rollbackem). Ověřeno na PostgreSQL 16 se syntetickými rolemi `anon`, `authenticated`, `service_role`.

## Cloudová mezipaměť velkých sestav (vlna 26, C1)

**Zapnuto 26. 12. 2026.** [Migrace](migrations/20261226120000_cad_cloud_cache.sql) založí soukromé úložiště `cad-cloud` a pět funkcí `cad_cloud_*`.
Server drží jen zašifrované soubory s náhodnými názvy, jejich velikost a dobu platnosti. Klíč, názvy, čísla výkresů ani otisky
dílů nikdy nedostane. Stačí tarif zdarma.

Postup pro majitele (jednou):

1. V SQL Editoru projektu `qoquknfrhhahlmwznvff` (tarif Free) spusťte celou migraci a po ní opravu
   [20261226190000](migrations/20261226190000_cad_cloud_read_operation.sql) (bez ní nejde stáhnout). První migrace sama zapne rozšíření `pg_cron` a `pg_net`
   a naplánuje úklid každých 10 minut.
2. Ověřte `select public.cad_cloud_status();` → `{"ok": true, …}`. `reason: cleanup` znamená, že úklid vypršelých
   sestav přes 6 hodin neběží; server pak nic nového nepřijme.
3. V `website/src/cad/w26cloud/config.ts` je `CLOUD_READY = true`; sestavení s `NEXT_PUBLIC_CAD_CLOUD=off` cloud vypne.

Pevné stropy (tabulka `cad_cloud_private.settings`): celkem 500 MB, sestava 40 MB, soubor 8 MB, 300 sestav, nejvýš 30 dní,
100 uložení za den (20 z jednoho zařízení), 100 otevření z jednoho zařízení za den, 2 GB stahování za měsíc. Free má 1 GB a 5 GB
na celou organizaci, zbytek je rezerva. Po dosažení stropu server uložení odmítne a sestava zůstane jen v počítači.

Vypnutí hned a bez nasazení webu: `update cad_cloud_private.settings set enabled = false;` (uložené sestavy se dál samy mažou).
Smazat vše: `update cad_cloud_private.sets set expires_at = now();` – soubory zmizí při nejbližších úklidech.

Zkouška proti místní Supabase v Dockeru (skutečné Storage API, PostgREST, pg_cron): `CLOUD_DIR=/tmp/cad-cloud
supabase-cad/tests/cloud/stack.sh up` a `node supabase-cad/tests/cloud/test.mjs`.

## Kvóty příjmu podle zdroje, otisku a verze (vlna 25, kolo 2)

[Migrace kvót](migrations/20261211150000_cad_agent_report_quota.sql) se spouští po obou předchozích. Nahrazuje jedinou
společnou mez (1 000 za den), kterou šlo anonymně vyčerpat a zablokovat tím hlášení všech ostatních:

- stejný otisk hlášení (druh, verze, zdroj, kód, maskovaný příkaz) se za pražský den uloží nejvýš 10×, další se jen
  započítají (`suppressed`) a odesílatel dostane stejné potvrzení – záplava jedné chyby nic neblokuje;
- jeden zdroj (otisk adresy klienta se solí; adresa se neukládá) nejvýš 100 nových hlášení za den, pak `54000`;
- jedna verze aplikace nejvýš 2 000 za den;
- společná mez 5 000 za den zůstává jako strop úložiště.

Páteční úloha vidí opakování přes `cad_agent_report_repeats_token` (čtecí token): `node website/scripts/cad-report-queue.mjs
--repeats [--day RRRR-MM-DD]` zapíše `repeats.json` (jen den, první ID otisku a počty) do soukromé složky; záložní cesta
přes `psql` volá `cad_agent_report_repeats` (role `cad_agent_report_reader`). Regresní zkouška: [test kvót](tests/test_cad_agent_report_quota.sql) (po všech třech
migracích, v transakci, s rollbackem; ověřeno na PostgreSQL 16). Útočník s mnoha adresami dál může vyčerpat společnou mez
5 000 – proti tomu by pomohla až captcha nebo podpis klienta (mimo tento krok).

## Vzdálený MCP server (vlna 27)

Funkce `functions/mncad-mcp` běží bez databáze a bez tajných klíčů. Zapnutí krok za krokem: [MCP-NASAZENI.md](MCP-NASAZENI.md).

## Tarify firem (vlna 28)

Firmy, výzvy k platbě, párování plateb a blokování. Zapnutí krok za krokem: [TARIFY-NASAZENI.md](TARIFY-NASAZENI.md).
