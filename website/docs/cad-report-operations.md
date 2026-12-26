# Provoz hlášení a týdenní (noční) opravy MNCADu

Uživatel nebo agent odešle problém (bez tajemství a kontaktů; zákaznické soubory se nepřikládají) přes [formulář](https://www.mnastrojarna.cz/cad/report/) nebo `mncad report --input report.json`. Fronta v Supabase je soukromá. Týdenní nasazení zůstává samostatný krok správce.

## Hlavní cesta: týdenní naplánovaná úloha (od 20. 12. 2026 každý čtvrtek v noci; 11.–19. 12. 2026 pátek dopoledne)

Frontu vyzvedává **každý čtvrtek v noci (23:17 Praha, ze čtvrtka na pátek)** naplánovaná úloha **„MNCAD noční oprava hlášení (čt → pá)“**: nové sezení Claude Code v cloudu na větvi `claude/cnc-sales-os-ai-cbR2f`. Úloha přečte nová hlášení (`node website/scripts/cad-report-queue.mjs`, režim tokenu) a opakování potlačená kvótou příjmu (`--repeats`, soubor `repeats.json`: jen den, první ID otisku a počty), sloučí duplicity, každé reprodukuje syntetickým vstupem, opraví s regresním testem a po zelené bráně (i18n, typová kontrola, lint, celý vitest, dotčené e2e, build:ftp) **pushne na `claude/cnc-sales-os-ai-cbR2f`**; stav hlášení posune na `triaged` (`--set-status`). Co bránou neprojde, čeká na majitele.

Přístup: čtecí token majitel uloží v nastavení prostředí Claude Code jako síťové tajemství (hostitel `qoquknfrhhahlmwznvff.supabase.co`, hlavička `x-cad-reader-token`, bez předpony; formulář `request_credential`). Tajný (service) klíč ani heslo databáze úloha nepoužívá. Postup založení tokenu je v [README projektu CAD](../../supabase-cad/README.md).

Proxy: token doplňuje proxy prostředí, proto `cad-report-queue.mjs` při nastavené `HTTPS_PROXY` / `https_proxy` posílá požadavky přes ni automaticky (`scripts/cad-report-proxy.mjs`: balík `undici` → `EnvHttpProxyAgent` v procesu, jinak jedno znovuspuštění s `NODE_USE_ENV_PROXY=1`, vestavěný `EnvHttpProxyAgent` Node 22 včetně `NO_PROXY`). Bez toho by `fetch` šel přímo, bez tokenu, a čtení skončilo HTTP 401. Ověření bez sítě: `node --test scripts/cad-report-proxy.test.mjs` (podvržená proxy na 127.0.0.1).

Níže popsaný postup se `systemd` a `psql` je **záložní cesta** (Codex nebo vlastní server).

## Čtení hlášení z kola 19: vazby a stavy

- **Vazby v jednom hlášení:** `cause=L<n> follow-ups=<k> steps=… codes=…` = navazující ✗ jedné příčiny (oprav jen příčinu); `group count=<n> steps=…` = jeden klíč (kód + typ prvku) mnohokrát v jednom běhu; `retry-ok=L<n> via="…"` = náhradní cesta, kterou agent obešel selhání (samostatně jako `report.retry-ok` z dalšího běhu); `phase=` (build, check, export, drawing, assembly, handover, run, agent), `scope=` (feature, solid, file, drawing, assembly) a `change=` (add, edit, delete, none) třídí hlášení bez reprodukce.
- **⚠ předpokladů** `material.density-assumed` a `handover.unsourced` přichází jedno na zakázku (počet a seznam v textu, další výskyty jen v počtu opakování).
- **Stavy:** ve frontě klienta → přijato (potvrzené `p_request_id`) → `triaged` → `resolved` | `dismissed`. Agent vidí jen první dva (`mncad report --status`).
- **Vývojová kopie:** CLI/MCP/hák z checkoutu repozitáře nebo pod vitestem na skutečný příjem nepošle (důvod ve frontě „vývojová kopie“). Testovací hlášení, která přesto přijdou (verze z checkoutu, zakázky ze zkoušek), označ `dismissed` s poznámkou „test z integrace“.

## Každé hlášení i klikáním v menu (závazné, M26-03)

Co selhalo agentovi textem, CLI nebo MCP, vyzkoušejte a opravte i pro člověka: pás karet, kontextová nabídka, panel, myš a číselná pole, na počítači i v telefonu. Chybějící nebo nepoužitelná cesta v menu je chyba se stejnou prioritou.

1. Najděte cestu v menu ke stejné funkci a projděte ji se syntetickým dílem. Číselné pole musí vzít `23,5` i `23.5`.
2. Výsledek musí být stejný jako z příkazu a hláška srozumitelná bez znalosti příkazů.
3. Přidejte klikací e2e (Playwright, `website/e2e/`). Skryté varianty v pásu rozbalí `website/e2e/lib/ribbon.cjs`.
4. U každé opravy zapište „GUI: cesta v menu + e2e“, nebo důvod, proč cesta v menu není (jen provoz CLI, háku nebo serveru).

## Hlášení obejití (závazné, M26-07)

Hák kitu odmítne známé cesty mimo MNCAD. Nástroji, který běží mimo hák (jiný hostitel, příkaz na jiném stroji), zabránit neumí: obejití tam jde jen poznat a nahlásit (`bypass.suspected`, kontrola výstupní složky v `předat` a `mncad end`). Po každém novém hlášení obejití přidejte:

1. zákaz v háku `mncad-guard.mjs`, jde-li cestu zavřít, jinak detektor výstupu;
2. test, který bez opravy projde touto cestou (vzor `website/src/cad/w25obejit18`), a případ do sady zkoušek obejití;
3. test, že podobná poctivá práce se neblokuje.

## Přístup ke čtení

Samostatná [migrace CAD](../../supabase-cad/README.md) vytváří funkci `cad_agent_report_queue` a role. Pro pravidelný běh dejte přihlašovací databázové roli úlohy pouze členství v `cad_agent_report_reader`. Připojení uložte do soukromého profilu `psql` a použijte `CAD_FEEDBACK_PGSERVICE`. Použijte ověřené TLS připojení (`sslmode=verify-full`) a soukromé soubory `PGSERVICEFILE` a `PGPASSFILE`, jsou-li potřeba.

Alternativou je RPC přes HTTPS s `CAD_FEEDBACK_PROJECT_REF=qoquknfrhhahlmwznvff` a s `CAD_FEEDBACK_SUPABASE_KEY` v tajemství čtecí úlohy. Tato varianta vyžaduje soukromý klíč se služebním oprávněním projektu CAD. Běžný veřejný klíč má pouze právo hlásit problém. Soukromý klíč patří do chráněného nastavení čtecí úlohy mimo repozitář a proces asistenta.

Na hostiteli s Node.js 22 založte pod provozním účtem soukromý adresář mimo pracovní kopie Git. Použijte jeho skutečnou cestu v `CAD_FEEDBACK_DIR`.

```sh
mkdir -m 700 /var/lib/mncad-feedback/pull
export CAD_FEEDBACK_DIR=/var/lib/mncad-feedback/pull
export CAD_FEEDBACK_PGSERVICE=mncad-reports
node website/scripts/cad-report-queue.mjs
```

Výsledný `queue.json` má oprávnění 0600. Při chybě čtení nebo neplatné odpovědi zůstane poslední soubor zachovaný. Jednotlivé neplatné záznamy se přeskočí a v soukromém souboru zůstanou pouze jejich ověřitelná UUID. Výstup příkazu obsahuje počty záznamů. Zpracovávají se nejstarší nové případy včetně starších nedořešených hlášení. Výchozí velikost je 20, volbou `--limit` lze zvolit 1 až 100. Pro přesný den v časovém pásmu `Europe/Prague` přidejte `--day YYYY-MM-DD`. Přijaté případy načtete s `--status triaged` do samostatné soukromé složky. Pro další stránku předávejte hodnoty `nextCursor.createdAt` a `nextCursor.id` jako `--after-created-at` a `--after-id` spolu se stejným filtrem.

## Záložní cesta: vytvoření návrhu na vlastním stroji

Databázové čtení spouštějte pod samostatným účtem. Asistenta provozujte pod vyhrazeným účtem nebo v kontejneru s vlastní kopií repozitáře, omezenou dávkou hlášení a přihlášením do služby asistenta. Provozní tajemství, privátní pracovní adresáře a přístup ke GitHubu nebo Supabase držte mimo pracovníka. Důvěryhodný krok občerství místní `origin/main` a předá pouze omezený soubor fronty. `CAD_FEEDBACK_ASSISTANT` nastavte na `codex` nebo `claude`.

Spouštěč připraví jednu pracovní kopii pro pražský den a drží zámek proti souběhu. K přezkoumání zůstává kopie a soukromé závěrečné shrnutí asistenta. `CAD_FEEDBACK_DIR` určuje soukromou pracovní složku asistenta a `CAD_FEEDBACK_QUEUE_FILE` vstupní soubor z důvěryhodného kroku. Spouštěč čeká na lokální, již připravenou dávku.

```sh
export CAD_FEEDBACK_ASSISTANT=codex
export CAD_FEEDBACK_DIR=/var/lib/mncad-feedback/repair
export CAD_FEEDBACK_QUEUE_FILE=/var/lib/mncad-feedback/repair/queue.json
bash website/scripts/cad-report-repair.sh
```

Codex běží v režimu `workspace-write` s vypnutou sítí pro příkazy. Varianta Claude omezuje nástroje na čtení a editaci souborů. Správce ověřuje výsledky a spouští zkoušky, které asistent nemohl provést. Přihlášení k asistentovi nastavte prostředky provozního účtu. Klíče pro službu hlášení ani pro GitHub nejsou součástí [zadání asistenta](cad-report-repair-task.md).

Příklad místního `systemd` pro běh každý den v 06:00 pražského času. Účet `cad-reports` má přístup k připojení databáze a vlastní adresář `pull` s oprávněním 0700. Účet `cad-repair` vlastní svou kopii repozitáře, adresář `repair` s oprávněním 0700 a přihlášení asistenta. Sdílený je jen export předaný systémem jako `queue.json`. Před spuštěním asistenta služba aktualizuje `origin/main` z veřejného repozitáře. Programy `node`, `git`, `flock`, `psql` při databázovém přístupu a zvolený asistent musí být v `PATH` příslušné úlohy.

`mncad-feedback-pull.service`

```ini
[Unit]
Description=Soukromé čtení hlášení MNCADu
After=network-online.target
OnSuccess=mncad-feedback-repair.service

[Service]
Type=oneshot
User=cad-reports
Environment=CAD_FEEDBACK_DIR=/var/lib/mncad-feedback/pull
EnvironmentFile=/etc/mncad-feedback/pull.env
ExecStart=/usr/bin/node /srv/mnastrojarna-trusted/website/scripts/cad-report-queue.mjs
```

`mncad-feedback-repair.service`

```ini
[Unit]
Description=Denní příprava oprav z hlášení MNCADu
After=network-online.target

[Service]
Type=oneshot
User=cad-repair
WorkingDirectory=/srv/mnastrojarna-worker
Environment=CAD_FEEDBACK_DIR=/var/lib/mncad-feedback/repair
Environment=CAD_FEEDBACK_ASSISTANT=codex
LoadCredential=queue.json:/var/lib/mncad-feedback/pull/queue.json
Environment=GIT_TERMINAL_PROMPT=0
ExecStartPre=/usr/bin/git -c credential.helper= fetch --no-tags https://github.com/mnastrojarna-hub/Mnastrojarna-center.git +refs/heads/main:refs/remotes/origin/main
ExecStart=/usr/bin/bash /srv/mnastrojarna-worker/website/scripts/cad-report-repair.sh
```

`mncad-feedback.timer`

```ini
[Unit]
Description=Jednou denně připravit návrh opravy MNCADu

[Timer]
OnCalendar=*-*-* 06:00:00 Europe/Prague
Persistent=true
Unit=mncad-feedback-pull.service

[Install]
WantedBy=timers.target
```

Příklad soukromého `/etc/mncad-feedback/pull.env` pro čtecí službu.

```ini
CAD_FEEDBACK_PGSERVICE=mncad-reports
```

Je-li fronta prázdná, pracovní kopie nevznikne. Selže-li asistent po založení kopie, správce najde rozpracovaný stav a soukromý záznam daného dne. Automatický běh zůstane nedokončený a zachová úpravy. Po kontrole použijte `bash website/scripts/cad-report-repair.sh --resume` pro přímé navázání na dnešní kopii a původní dávku. O den později otevřete rozpracovanou kopii přímo.

## Kontrola návrhu a týdenní vydání

1. Porovnejte změny na větvi `repair/cad-feedback-YYYY-MM-DD` s načteným základem. Prověřte obsah proti reprodukci z hlášení a spusťte cílené zkoušky i příslušnou širší kontrolu. U exportu znovu načtěte výstup v MNCADu.
2. Otevřete návrh PR s popisem opravy a výsledkem zkoušek. Do souborů, popisu PR ani výpisů CI nevkládejte frontu, původní texty, interní ID, pracovní cesty, zákaznická data ani tajemství. Syntetickou reprodukci lze přiložit po kontrole obsahu.
3. V soukromé frontě označte přijatý případ `triaged`: hlavní cesta (čtvrteční noční úloha) tokenem `node website/scripts/cad-report-queue.mjs --set-status triaged --id <uuid>`, záložní cesta přes `psql` funkcí `cad_agent_set_report_status` s oddělenou rolí `cad_agent_report_maintainer`. Stav `resolved` patří ověřené přijaté opravě, `dismissed` posouzenému nerelevantnímu případu nebo duplikátu. Odůvodnění uchovávejte v soukromé frontě. Neověřený případ ponechte `new`.
4. Ověřte verze: `node website/scripts/cad-version.mjs` vypíše verzi zdrojového stromu, nasazeného webu a npm (`latest.json` je v `.gitignore`, v čistém klonu proto chybí a verzi gitu z něj číst nejde).
5. Správce při týdenním vydání schválí a sloučí ověřené PR. Sestaví a publikuje web standardním postupem. Migraci zavádí samostatně podle [postupu projektu CAD](../../supabase-cad/README.md). Časovač nastaví po potvrzení migrace, soukromého čtení a přihlášení asistenta.

## Třídění podle oprav kola 19 (stopa vstup)

- `motion.video-format` (⚠ „CLI neumí kódovat WebM – uloženo animované PNG“) z verzí do kola 18: ověřená náhrada už je ℹ a nehlásí se; starší hlášení s úplným počtem snímků označte `triaged` → `dismissed` „není chyba – ověřená náhrada APNG, od kola 19 ℹ“. Hlášení s „obraz se nemění“ zůstává skutečným nálezem.
- `asm.faces-truncated` a navazující `op.failed` „nic neodpovídá Ø…“ u vazby / pohybu: od kola 19 sestava čte plochy dílu celé – po ověření syntetickou reprodukcí `resolved`.
- `host.app-only` + `op.failed` „připojte soubor … --files“ u PDF předlohy: od kola 19 jen jedna chyba s přechodem do prohlížeče; chybějící soubor `file.missing`, jiný formát `reference.unsupported` (nový kód).
- `drawing.output-mismatch` „znaky, které vložené písmo nemá … □ / ⌑“ a `drawing.note-title-data` „C11–C13 obsahuje materiál“: od kola 19 projdou.
