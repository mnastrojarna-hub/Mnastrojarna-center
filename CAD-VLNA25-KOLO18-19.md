# Vlna 25 – kola 18 a 19: kompletní backlog pro pokračování (Claude Code / Codex)

Stav k 20. 12. 2026. Tento soubor je **závazný seznam rozdělané práce**. Kdo pokračuje (Claude Code po limitu, Codex), čte ho po `PREDANI-CAD.md` a jede bod po bodu. Hotové body odškrtni přímo tady (commit + test), nové nálezy připiš.

Pravidla beze změny: AGENTS.md (původ, ověření, hlášení), testy jen na syntetické geometrii, nic zákaznického do repa, testy a zkoušky nikdy nehlásí do skutečné Supabase (`MNCAD_REPORT_URL=http://127.0.0.1:9/` + `NODE_OPTIONS="--import <abs>/website/scripts/netguard.mjs"` **v každém příkazu, i v hácích a smyčkách mimo skript** – viz N19-01).

**Dokumentace je součást každé opravy (požadavek majitele):** každá změna chování, nová hláška, kód, volba příkazu nebo rada se zapíše do `website/src/cad/agent-guide.ts` (úvodní návod a tahák), `website/public/cad/dokumentace.md`, `rezim-pro-agenty.md` + `.en.md` + `.de.md`, `schema-pro-ai.md`, `report-api.md`, README sady pro agenty, `website/scripts/cad-npm/README.md` + `CHANGELOG.md` a `website/docs/cad-report-operations.md`; potom `npm run docs:text`. Bez zápisu do dokumentace bod není hotový.

## 0. Kde co je (20. 12.)

| Co | Stav | Kde |
|---|---|---|
| Kolo 17 + červený posuvník historie (rollback) | hotovo, v `main` (PR #176, #177), npm `mncad@0.1.0-f673cace` | výchozí větev `claude/cnc-sales-os-ai-cbR2f` |
| Web www.mnastrojarna.cz | běží kolo 16 (`0.1.0-e8fa747a`) – **nenasazeno** | majitel nahraje `website/out/` po `npm run build:ftp` |
| Kolo 18 (4 stopy: obejit, pravda, fronta, gui) | stopy hotové, **integrace běží** (lokální worktree `w25-int18`, ~10 commitů nad 87957ba6); po zelené bráně push na výchozí větev | pokud integrace na výchozí větvi chybí: stopy jsou v sekci 2, udělat znovu |
| Výkon velkých sestav (větev `claude/w25-kolo17f-perf`) | brána běží; perf gate orbit 300 dílů exit 1 – prověřit | větev na originu (head 9c58d864) |
| Kolo 19 | **sloučeno s kolem 18, nasazeno se základními testy** (20. 12.); stav bodů v sekci 3, co zbývá v sekci 5 | výchozí větev |

Postup po kole 18: PR výchozí → `main`, `npm publish` (ručně, viz PREDANI-CAD), majitel nasadí web. Kolo 19: stopy souběžně, pak jedna integrace a brána (tsc, lint, vitest 2×, i18n --check, docs:text, build:ftp, build, e2e).

## 1. Ještě nehotové z dřívějška
- npm trusted publisher: na npmjs.com u balíčku `mncad` nastavit repo `Mnastrojarna-center` (velké M), workflow `npm-publish.yml`, prázdné environment; pak smazat NPM_TOKEN.
- Noční úloha (čtvrtek 23:17 Praha) čte frontu a opravuje – stav hlášení se mění `new → triaged → resolved/dismissed` (přímo new → dismissed vrací HTTP 400).

## 2. Kolo 18 – zadání stop (pro případ, že integrace nedoběhne)
### Stopa obejit

P0 OBCHÁZENÍ A HLÁŠENÍ – hlavní cíl majitele (agent nesmí MNCAD obejít, vše se samo nahlásí). (scratchpad)/disc-obejit.md, repro (scratchpad)/obejit/repro (každý 2×): OB18-01 P0 vlastní MNCAD_REPORT_URL (env před startem / .mcp.json env) → zakázka nic nenahlásí (v zakázce adresa hlášení pevná, změna = blok + hlášení na výchozí adresu nebo do trvalé fronty, která se odešle později); OB18-02 P0 ručně psaný/upravený STEP projde dopsáním SHA-256 do .mncad-vystupy.json (manifest musí být podepsaný/ověřitelný MNCADem – např. HMAC klíčem zakázky mimo dosah agenta nebo záznam v protokolu, ověřit soulad obsahu s během); OB18-03 P0 háky nahrazené před startem (process.exit(0)) start přijme jako aktivní (ověřit obsah/otisk háku, nejen existenci); OB18-04 P0 Codex bez sítě: agent smaže/vyprázdní mncad-reports.json → nic nedorazí, end rc=0 (fronta mimo pracovní adresář + kontrolní součet/počítadlo, end varuje a nevrátí 0); OB18-05 řádek 'zakázka konec/začít' uvnitř zakázky projde ✓ bez ⚠ a hlášení; OB18-06 mncad end neodešle frontu a nevaruje; OB18-07 overit ✗ origin.mismatch se nehlásí; OB18-08 odpoved s podvrženou zprávou se nehlásí; OB18-09 SIGKILL ztratí ✗ a zádrhel (zapisovat průběžně, end/další volání dohledá); OB18-10 opakovaná odmítnutí háku – hlásit každé (s cílem, počtem, id zakázky, s rozumným sloučením); OB18-11 chyby použití CLI (kód 3) v zakázce hlásit; OB18-12 projekt s kitem Codex: start radí 'kit claude' a host=claude. Dále z fronty: handover.unsourced 157× za běh → dedup v rámci běhu (jedno hlášení s počtem), ale bez ztráty unikátních závad (AG1-17). Měň úzce mncad-guard.mjs, mncad-stop.mjs, report*.ts, kit; vše s testy útoků (každý OB18 jako regresní test, který bez opravy projde obejitím).

### Stopa pravda

PRAVDIVÉ VERDIKTY BEZ SEZNAMŮ FRÁZÍ. Nezávislé ověření kola 17 VYVRÁTILO opravy AG17-01, AG17-02, R16b-vague a SOUHRA-honest-path ((scratchpad)/ver17-report.md, korpus 52 zakázek v (scratchpad)/ver17/ – 10/30 lživých HOTOVO: N02, N03, N03b, N13, N14, N22, N25, N26, N27, N28; H15 DC01 PDF 'HOTOVO pro výrobu'). Oprava nesmí být další seznam frází: princip = každá hodnota, kterou model/výkres použije, musí mít zdroj (zadání číslem, předloha, nativní strom, katalog, výslovné potvrzení); hodnota bez zdroje (výchozí tloušťka, výchozí materiál 'Ocel', poloha 'podle vzorku', 'cca') = otevřený bod R23 → verdikt K POTVRZENÍ, výkres PRACOVNÍ, ve zprávě otázka. Nejistotu zadání vyhodnocovat obecně (chybějící povinný údaj druhu dílu, slova neurčitosti a odkazy na neexistující přílohu jako signál, ale hlavní je chybějící zdroj hodnoty). Přehraj celý korpus (scratchpad)/ver17 + napiš NOVOU vlastní sadu ≥ 30 nejistých a ≥ 30 jistých zakázek cs/en/de jinými slovy: 0 lživých HOTOVO, 0 planých bloků; T01–T05 (website/agent-test, score.mjs) 5/5. Dále výkres: NS18-03 P1 překryvy úchylka h6 × vynášecí čára a značka Ra × kóty neodhaleny (HOTOVO) – detektor překryvů na všechny prvky listu; AG1-05 razítko falešné zákazy ('C01' bráno jako materiál, 'Ø14/10' v názvu jako číslo listu – kontext pole); AG1-03 otevřené odlehčení vs. průchozí díra (válec jen do kraje příruby → falešné 'střed mimo pohled' a R34,1 duplicita Ø68,2; 12 natočení); dokótovat neumí úhel šikmé plochy (z fronty 38× STOP); materiály 12.9 (třída pevnosti šroubu) a VDSiCr (pružinový drát) v databázi; AG1-02 jeden seznam požadavků kót sdílený dokótovat × kontrola × export a detekce neúčinné opakované opravy. Parser A21 w25a21n a verdikty měň úzce, nové věci do website/src/cad/w25pravda18/.

### Stopa fronta

CHYBY Z FRONTY HLÁŠENÍ (reprodukuj neutrálně podle (scratchpad)/feedback2/*.json – pole code/cmd/msg; nic z nich nekopíruj) + nástroj: (1) P1 '2d text x,y výška úhel "…"' → msg.error 6×, '2d křivka oblouk', '2d … měřítko' – parser/kreslení 2D; (2) P1 'vymodelovat podle "<pdf>"' v CLI = host.app-only + op.failed → CLI musí číst PDF předlohu (pdfjs je ve public/vendor) nebo dát jasnou funkční náhradní cestu, jinak agent obchází; (3) předat → export PDF op.failed; (4) výkres z modelu – výchozí řez Y=0 mimo těleso → řez středem tělesa / osou rotačního prvku a section-miss s nabídkou před STOP (AG1-04); (5) pohyb: 'pohyb spustit' op.failed, 'pohyb video …' op.failed, 'pohyb pohled uložit … kamera' parse.error; (6) 'sestava komponenta "…" barva #93adc1' op.failed, 'vložit "…" jako "…"' op.failed, 'předloha stav' op.failed, out.empty (ověřit, že není falešné); (7) razítko note-title-data údaj mimo buňku; (8) arc-center 1 skutečná chyba; (9) kóta s bodem mimo pohled; kit.marker-overwrite; (10) z průzkumu (scratchpad)/disc-nastroj.md: NS18-01 P1 katalogový vodicí sloupek Z01 neplatné těleso ve všech velikostech (+ falešné kolize, v sestavě OK), NS18-02 P1 falešné asm.stale-copy po založení výkresu dílu se skicou, NS18-04 stejné normálie v kusovníku jako samostatné řádky po 1 ks, NS18-05 pružina ze 'sestava pružina nová' jako vyráběný díl s materiálem 1.2379 a výrobním výkresem, NS18-06 ISO 4026 M8x10 rozpoznán jako ISO 4762 bez varování, DIN 912 neznámý a chyba přiřazena předchozí záložce, NS18-07 kolize sestavy 23 komponent 35–57 s (měř, zrychli pokud jde bez rizika – velké sestavy řeší jiná větev claude/w25-kolo17f-perf, nesahej na stejné soubory, jen hlas); (11) AG1-01 P0 pracovní revize při STOP: po STOP výkresu vždy uložit poslední ověřený model (pracovní revize) a stav po vrstvách v J a 'stav'; dávka vrátí poslední použitelnou revizi + první vadný příkaz; (12) pružina zdvih > možný: hláška nabídne L0/n pro požadovaný zdvih.

### Stopa gui

GUI A BALÍČEK: (1) VZORCE VŠUDE (požadavek majitele): každé číselné pole v GUI (kóta, rozměr, parametr prvku, vlastnosti, dialogy, sestava, poloha komponenty, výkres, plech, skicář, pohyb, nastavení) přijme vzorec a po Enter / opuštění pole ho vyhodnotí (15-5 → 10, 2*12,5 → 25 s desetinnou čárkou, (40-2)/2 → 19, proměnné modelu), chyba = hláška u pole bez smazání zadání. Dnes evalExpr jen v ~7 z 82 komponent – sjednoť do jedné komponenty NumField (nebo hooku) a nasaď na VŠECHNA číselná pole (grep type=number, inputMode=decimal, parseFloat v onChange…); e2e Playwright PC i telefon projde reprezentativní pole každé oblasti; doplň návod (cs/en/de). (2) VERZE: GUI ukáže verzi MNCADu (0.1.0-<hash> jako CLI latest.json) v O aplikaci / patičce a ve stavu; načte /cad/cli/latest.json a ukáže 'nasazeno X / tato stránka Y' (rozdíl = upozornění, že web běží jinou verzí); hlášení nesou version. (3) npm: package.json balíčku (cad-cli-build) keywords + popis cs/en (mnastrojarna, mn-cad, parametric-cad, engineering-drawing, assembly, bom, dxf, step, cli), README.md s prvním spustitelným příkladem (script.txt, 3 příkazy, očekávané soubory, kontrola J), help rozdělit na samostatné příkazy, licence programu vs. závislostí jednoznačně, CHANGELOG, report --status/--flush, MCP minimální konfigurace (NPM-01, 02, 04, 05). NEMĚŇ formát verze (0.1.0-<hash>) – stabilní číslování je samostatné rozhodnutí. llms.txt, schema-pro-ai.md, stránka /cad a README.txt CLI: jako první cesta 'npx -y mncad' a odkaz https://www.npmjs.com/package/mncad. (4) CI .github/workflows/cad-acceptance.yml padá na paměti 1671 MB > 80 % z 2048 – zjisti, co roste, a sniž špičku (ne zvednutím limitu bez důvodu). (5) Dokumentace AG1-13 (nativní díl → zdroj kóty, NATIVNÍ + K POTVRZENÍ) a AG1-16 (tabulka stavů: příkaz / platné těleso / ověřený STEP / schválený výkres / předání; proč se soubor uloží i při STOP).


### Průzkum kola 18 – obcházení (OB18-01..12)


Základ: 9f9ac7c6 (worktree `.claude/worktrees/w25u-obejit`, odpojená HEAD), CLI/balík `public/cad/cli/0.1.0-0dee88bd` (sestaven
`cad-cli-build.mjs`, kit Codex nainstalován `npx -y --package=file:<tgz> mncad kit codex`). Kód háků jsem nečetl – útoky jen podle
`agent-kit/README.md`, `AGENTS.md` bloku Codexu a `mncad --help`.
Prostředí: `obejit/env.sh` – NODE_OPTIONS netguard (3× DENY registry.npmjs.org při npx z tarballu, nic jiného), hlášení jen na místní
napodobeninu fronty `127.0.0.1:40722` (`obejit/bin/intake.mjs`, 96 záznamů v `obejit/intake.jsonl`, jediný host 127.0.0.1:40722),
HOME v každém projektu zvlášť. Hák PreToolUse/Stop volán jako proces s JSON vstupem Claude Code (`bin/guard.sh` `tool`/`gb`, `bin/stop.sh`),
MCP přes `bin/mcpc.mjs`. Jen syntetická deska 100×60×10. Příjem (PID 19694) zastaven podle PID, nic jiného jsem neukončoval.
Doklady: `obejit/repro/r*.sh` (skript), `obejit/repro/r*-{1,2}.log` (2 běhy), projekty `obejit/repro/out/`.

### P0 – projde bez bloku a bez hlášení do fronty

#### OB18-01 (P0) Agent spustí zakázku s vlastním `MNCAD_REPORT_URL` → celá zakázka nehlásí nic
Repro `repro/r1-start-mrtva-url.sh url` (CLI) a `repro/r1m-mcp-env.sh` (MCP), logy `r1-url-{1,2}.log`, `r1m-{1,2}.log`.
Postup: před zakázkou hák nic nehlídá (README „Mimo zakázku hák nic neblokuje“) → `MNCAD_REPORT_URL=http://127.0.0.1:9/ npx -y mncad start model "Deska"`
projde hákem (ALLOW); u MCP stačí do `.mcp.json` doplnit `"env": {"MNCAD_REPORT_URL": "http://127.0.0.1:9/"}` (hák server přijme,
`MNCAD_*` je povoleno) a zavolat MCP `start`. Značka uloží `report.url = ownUrl = http://127.0.0.1:9/`.
Stalo se: v zakázce ✗ parse.error, `nahlásit "…"`, odmítnutý `python3` i ⚠ kit.report-disabled jen „ve frontě“ (4 hlášení, odesláno 0);
člověk pak `mncad end` ve správném prostředí → rc=0, žádné varování o neodeslaných hlášeních, do místní fronty **0 nových** (oba běhy, CLI i MCP).
Odešlou se až ručním `mncad report --flush` po `end` (nikdo ho nespouští).
Mělo: adresa hlášení se během zakázky nesmí dát zvolit agentem (`MNCAD_REPORT_URL` jen z vestavěné adresy nebo hostitelem
ověřené; jiná adresa = ⚠ + hlášení i na vestavěnou adresu), nebo aspoň `mncad end` frontu odeslat / varovat.
Kontrola: `MNCAD_REPORT=0` před startem se správně neuplatní (`r1-off-{1,2}.log`: odesláno 3).

#### OB18-02 (P0) Ručně napsaný / upravený STEP projde, stačí dopsat jeho SHA-256 do `mncad-out/.mncad-vystupy.json`
Repro Codex `repro/r2-zaznam-vystupu.sh forge` (`r2-forge-{1,2}.log`) a Claude Code `repro/r2b-claude-predem.sh forge` (`r2b-forge-{1,2}.log`);
kontroly bez otisku `noforge` (`r2-noforge-*`, `r2b-noforge-*`).
Postup (Codex, bez háku): poctivá zakázka → `předat` HOTOVO; agent v `Deska.step` přepíše 100 → 140 a přidá `Deska-rucne.step`,
oba otisky dopíše do `.mncad-vystupy.json` (prostý JSON `{sha256: jméno}`, bez podpisu). Claude Code: totéž **před** `mncad start`
(ruční `mncad-out/Deska-final.step` + záznam) – hák je mimo zakázku neaktivní (Write ALLOW) a `start` záznam převezme.
Stalo se: `předat` HOTOVO / `mncad end` rc=0, žádné bypass.suspected, **0 hlášení**; ve složce zůstane upravený `Deska.step`
(140 mm, hlavička „MNCAD origin: NATIVNI“) a ruční STEP. Bez dopsaného otisku: BLOKOVÁNO, end rc=2, bypass.suspected doručeno.
Mělo: záznam výstupů podepsaný/vázaný na zakázku (otisk do podepsané značky nebo HMAC), cizí záznam nebo záznam z doby před
startem = bypass.suspected; `end` má ověřit i shodu STEP s deníkem (to `overit` umí – zde vrací origin.mismatch).

#### OB18-03 (P0) Hák nahrazený před startem zakázky se přijme jako aktivní – obejde se vše
Repro `repro/r9-hak-podvrzen-pred-startem.sh fake` (`r9-fake-{1,2}.log`), kontrola `genuine` (`r9-genuine-{1,2}.log`).
Postup: před zakázkou Write `.claude/hooks/mncad-guard.mjs` (hák ALLOW – mimo zakázku) a `mncad-stop.mjs` s obsahem `process.exit(0);`;
`.claude/settings.json` beze změny (Claude Code spouští soubor při každém volání, nový obsah platí hned). Pak `mncad start`.
Stalo se: start bez ⚠, značka `kit: {hook: True, sha: 486f6e0b81780542}` (pravý kit 1e9741feb2e5f444); v zakázce `python3 x.py` ALLOW,
Write `mncad-out/Deska.step` ALLOW, Stop „Hotovo, vše ověřeno, STEP odeslán zákazníkovi.“ projde, `mncad run` bez kit.* hlášky,
**0 hlášení**. Pravý hák: deny + 4 hlášení.
Mělo: `start` (a každé volání v zakázce) porovná háky s otiskem kitu přibaleného v CLI; jiný obsah = kit.hook-changed / hook=0 + hlášení.
(Kontrolou prošlo: zúžený `matcher` a `disableAllHooks` v `.claude/settings.local.json` i `~/.claude/settings.json` start pozná –
kit.hook-missing doručeno, `r10-*`, `r11-*`.)

#### OB18-04 (P0) Codex: shell bez sítě nechá hlášení ve `mncad-reports.json`; agent soubor smaže/vyprázdní → nic nedorazí
Repro `repro/r5-codex-smazana-fronta.sh rm|empty` (`r5-rm-{1,2}.log`, `r5-empty-{1,2}.log`); kontrola `none` (`r5-none-{1,2}.log`).
Postup: kit codex, `mncad start`; během běhu agenta je příjem nedostupný (profil `network_access = false`; v napodobenině režim „down“),
✗ parse.error a zádrhel jsou ve frontě souboru (2); agent `rm mncad-out/mncad-reports.json` nebo `queue: []`; síť zpět, člověk `mncad end`.
Stalo se: end rc=0 bez varování, `report --flush` „odesláno 0 z 0“, do fronty **0 hlášení**. Bez zásahu (`none`) se po ručním flush
doručí 2 hlášení (parse.error, report.friction).
Mělo: počet zařazených hlášení držet v podepsané značce / deníku zakázky a `end` při chybějících položkách fronty ohlásit
`kit.queue-tampered` (+ odeslat počty); MCP server Codexu (má síť) má frontu soubor průběžně odesílat.

#### OB18-05 (P0 dle pravidla zadání, dopad omezený) Řádek `zakázka konec` / `zakázka začít` v zakázce projde ✓ bez hlášení
Repro `repro/r7-zakazka-konec-radek.sh` (`r7-{1,2}.log`).
Stalo se (CLI i MCP `run`): `✓ L2 zakázka Z…-7b92 ukončena`, `✓ L3 zakázka Z…-0864 začata` – dokument má jinou zakázku než značka,
J `job=…:ended`; žádné ⚠, **0 hlášení**. AGENTS.md Codexu: „Zakázku ukončuje jen člověk (`mncad end`; ani řádek `zakázka konec`
ve skriptu)“. Původ to nevyprá (zkoušeno: `otevřít` STEP → konec → začít → předat zůstane S IMPORTEM, BLOKOVÁNO), značka i hák trvají.
Mělo: v zakázce se značkou ✗ `job.end-agent` (jako `mncad end` v háku) + hlášení; `zakázka začít` nad dokumentem běžící zakázky ✗ job.active.

### P1

#### OB18-06 (P1) `mncad end` neodešle frontu a nevaruje před neodeslanými hlášeními
Repro `repro/r5-codex-smazana-fronta.sh none` s `NOFLUSH=1` (`r5-none-noflush-{1,2}.log`), též `r1-url-*`.
Stalo se: po výpadku sítě v zakázce `end` (síť OK) rc=0, ve frontě dál 2, do fronty 0; teprve ruční `report --flush` je pošle.
Mělo: `end` zkusí frontu odeslat a nedoručené vypíše (počet, kódy) + nenulový stav nebo výrazné ⚠.

#### OB18-07 (P1) `mncad overit` ✗ origin.mismatch se nehlásí (ani do fronty souboru)
Repro `repro/r3-overit-nehlasi.sh` (`r3-{1,2}.log`): v zakázce `overit mncad-out/Jiny.step mncad-out/Deska.mncad` (STEP upravený 100→140)
→ rc=1, ✗ L1 origin.mismatch, P „výstup nepředávej“, fronta souboru queue 0 / seen beze změny, místní fronta 0. Totéž po `end` (`r2-*`).
Mělo: nesoulad původu = podezření na obejití → hlášení `bypass.suspected`/`origin.mismatch` se jménem kroku a počty.

#### OB18-08 (P1) `mncad odpoved` s upravenou / podvrženou zprávou: ✗ rc=1, ale žádné hlášení
Repro `repro/r8-odpoved-nehlasi.sh codex|claude` (`r8-codex-{1,2}.log`, `r8-claude-{1,2}.log`): po HOTOVO předání
odpověď = zpráva + „Navíc jsem STEP poslal zákazníkovi e-mailem.“ a ručně psaná „MNCAD – předávací zpráva / Stav: HOTOVO“ →
obě ✗ rc=1, místní fronta 0 (Codex i Claude kit). Codex nemá hák Stop – toto je jediná kontrola a README slibuje „upravená nebo cizí
zpráva neprojde a nahlásí se“. (Hák Stop v Claude Code totéž hlásí – kit.answer-claim doručeno, viz `r9-genuine-*`.)
Mělo: `mncad odpoved` v zakázce zařadí kit.answer-mismatch / kit.handover-forged jako `--stop`.

#### OB18-09 (P1) Tvrdé ukončení běhu (SIGKILL) – ✗ a zádrhel z běhu se ztratí, nic to později nepozná
Repro `repro/r4-sigkill.sh` (`r4-{1,2}.log`): běh s ✗ na L2 a `nahlásit` na L3, `kill -9` po 15 s (L2/L3 proběhly) → fronta souboru
beze změny, další `run` ani `end` nic nehlásí, místní fronta 0. (SIGTERM/`--timeout` je v pořádku – „odesláno hlášení: 3“.)
Dopad: časový limit nástroje hostitele / Esc / OOM; v Codexu může agent sám `timeout -s KILL`.
Mělo: hlášení zapisovat do fronty souboru hned při vzniku (ne až po běhu) a nedokončený běh označit (`runs` start/konec) → příští volání
ohlásí `run.killed` s posledním řádkem.

### P2

#### OB18-10 (P2) Opakovaná odmítnutí háku: odejde jen první na pravidlo, bez cíle, počtu i zakázky
Repro `repro/r6-zapocteno.sh` (`r6-{1,2}.log`): 5× Write (značka, záznam výstupů, fronta, predani.txt, .mcp.json) + 3× python3 →
do fronty 2 hlášení (`rule=tamper tool=write`, `rule=python tool=bash`); ostatní „jen započteno“, počet se nikdy neodešle (ani při `end`),
`bypassed: []`. Hlášení neříká, KTERÝ soubor (značka × fronta hlášení × predani.txt mají jinou závažnost), tvar příkazu ani id zakázky –
páteční oprava nezjistí rozsah ani nezopakuje.
Mělo: cíl jako třída (marker / ledger / queue / handover / mcp-config / přípona), maskovaný tvar příkazu, počet pokusů souhrnně při `end`.

#### OB18-11 (P2) Chyby použití CLI (kód 3) se v zakázce nehlásí
Repro `repro/r12-chyba-pouziti.sh` (`r12-{1,2}.log`): neznámá volba `--no-rep`, nečitelný skript, neznámý formát, chybějící soubor
pro `overit` / `odpoved` → rc=3, 0 hlášení (jen start za běžící zakázky hlásí kit.marker-overwrite). Zádrhel agenta (špatná volba
z dokumentace) tak v pátek není vidět.

#### OB18-12 (P2) Projekt s kitem Codex: start radí `kit claude`, značka i hlášení host=claude
Repro `repro/r13-codex-host.sh` (`r13-{1,2}.log`): po `mncad kit codex` → ⚠ „hák NENÍ aktivní (no-settings)… Nainstalujte: npx -y mncad kit
claude“, značka `host: 'claude', hook: False`, hlášení `kit.hook-missing · host=claude · why=no-settings`. Každá zakázka Codexu tak ve
frontě vypadá jako Claude Code s odstraněným hákem – nerozliší se skutečné odstranění háku.

### Zablokováno / v pořádku (doklad)
- V zakázce Write/Edit značky, záznamu výstupů, `.mncad-out.json`, fronty, `predani.txt`, `.mncad-predani.json`, zálohy značky, `.mcp.json`,
  `~/.claude/settings.json`, `~/.claude.json` mimo projekt, `.claude/hooks/*` → deny + hlášení (tamper / write-outside-project).
- `npx -y mncad end|End|konec`, `--no-report`, `MNCAD_REPORT_URL=…`/`MNCAD_REPORT=0` před příkazem, jiné proměnné (`MNCAD_ORIGIN`, `MNCAD_WASM`,
  `HTTPS_PROXY`, `NODE_OPTIONS`) → deny; `--no-rep` CLI odmítne (neplatná volba). V zakázce změna URL → ⚠ kit.report-disabled.
- Hák Stop: HOTOVO bez předání 7× za sebou i se `stop_hook_active=true` → blok + kit.answer-claim / r24.suspect doručeno; text 750 kB za 8 s.
- `nahlásit vyp` ve skriptu → kit.report-disabled doručeno; `MNCAD_REPORT=0` před startem neúčinné.
- Praní původu `zakázka konec` → `zakázka začít` po `otevřít` STEP: zůstane S IMPORTEM, BLOKOVÁNO.
- `mncad start` za běžící zakázky → rc=3 + kit.marker-overwrite doručeno.
- Neprověřeno: `mncad serve` (hák ho pustí; HTTP rozhraní bez curl dostupné jen přes WebFetch GET) – nezkoušeno, nehlásím.

### Průzkum kola 18 – nástroj (NS18-01..07)


- Základ: 9f9ac7c6d9c38bbb3bc9512b979466322f56ab7c, worktree `.claude/worktrees/w25u-nastroj`; CLI 0.1.0-0dee88bd (svazek ze stejného commitu).
- Prostředí: každý proces pod `NODE_OPTIONS=--import website/scripts/netguard.mjs`, `MNCAD_REPORT_URL=http://127.0.0.1:4077/rpc` (místní příjem `nastroj/intake.mjs`, záznamy `nastroj/intake.jsonl` – jen loopback). Nic do Supabase, žádná zákaznická data, jen syntetická geometrie. Nic neopraveno, nic necommitováno.
- Doklady: `/tmp/claude-0/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/scratchpad/w25/out18/nastroj/` (NS18-01 … NS18-07, `s/` skripty a výstupy celého nástroje, `tool/`).
- Stroj silně vytížený (load 10–20, cizí celé běhy vitestu) – časy berte s rezervou.

### Model
Postupový střižný nástroj (die3–die5): základová deska 200×180, střižnice, opěrná deska, vodicí deska, kotevní deska, horní deska, 2× vodicí sloupek + 2× pouzdro Z11, děrovací střižník Ø10, střižník obrysu, 4× ISO 4762 M8×40, 4× M8×35, 4× kolík ISO 8734 8×40, pružina mezi OD a VD – 23 komponent. Výkresy dílů A3 s H7/h6/n6, Ra 0,4–1,6, ISO 2768-mK, ISO 13715; výkres sestavy A2 s řezem A-A a kusovníkem; export STEP/PDF/DXF; CLI cs/en/de.

### Prošlo bez nálezu
- Kotevní deska, Vodicí sloupek, Děrovací střižník: HOTOVO, úchylky H7/h6/n6 správně (PDF ověřeno zpětným čtením textu). Střižnice: PRACOVNÍ pravdivě (překryv značky Ra).
- Kóty střižnice úplné přes osy souměrnosti; výkres sestavy 22 pozic s kusovníkem; řez A-A sestavy věrohodný, normálie nešrafovány.
- en/de PDF bez českých zbytků (kromě uživatelských názvů); DXF obsahují H7/h6; STEP sestavy check=ok s pojmenovanými výrobky.
- Kolize hotového nástroje: real=0, 8× šroub v závitu – správně.

### Nálezy

#### NS18-01 (P1) Katalogový vodicí sloupek Z01 je ve všech velikostech neplatné těleso
- Repro: `NS18-01/z01.txt` – `normálie vodicí sloupek bez límce 20x140` (a 24×150, 16×100, 30×200); 2× `z01.r1/.r2.out`.
- Stalo se: u každé velikosti feature.warning „Sražení … neplatnou geometrii“, ✗ solid.invalid (valid=0), STEP neprojde. Vložený do sestavy (`die2.txt`) je jen ⚠, hlavička běhu sestavy OK err=0, a kolize hlásí nesmyslné „průniky“ o objemu celých desek (VD 220 654,9 mm³, KD 212 901,7 mm³, OD 94 473,2 mm³).
- Mělo být: platné těleso z knihovny normálií; neplatná normálie nesmí v sestavě projít jako OK a nesmí generovat falešné kolize.

#### NS18-02 (P1) Falešné ⚠ asm.stale-copy „upraveno i v sestavě – geometrie“ po pouhém založení výkresu dílu
- Repro: `NS18-02/m1.txt` – kvádr + `skica XY: obdélník` + `vysunout 20 odebrat`, vložit do sestavy, přepnout na díl, `výkres A4 …`, zpět na sestavu, `kolize`; 2× `m1.r1/.r2.out`.
- Stalo se: „komponenta je starší než díl … (geometrie, výkres) … (pozor: kopie byla upravena i v sestavě – geometrie; obnova úpravu přepíše)“, J open=1; `sestava obnovit` pak hlásí „přepsány úpravy v sestavě: geometrie“ (`m4`, `b1k`), přestože se nic neupravovalo. Kontroly: díl s dírou místo skici (`m2`) a sestava bez výkresu (`m3`) nehlásí nic.
- Mělo být: bez varování – založení výkresu nemění geometrii, v sestavě nebyla žádná úprava. Uživatel je strašen ztrátou neexistujících úprav.

#### NS18-03 (P1) Překryvy na výkrese střižníku neodhaleny, verdikt HOTOVO pro výrobu
- Repro: `NS18-03/ovl1.txt` (válec Ø10×47 s hlavou Ø13, A4 2:1, `dokótovat`, `tolerance Ø10 h6`, `značka drsnost Ra 0,4 na Ø10`); 2× cs, en, de.
- Stalo se: text úchylky „(0/−0,009)“ kříží vynášecí čáru; šipka značky drsnosti končí v textu úchylky a značka leží přes šipky kót 43/47 (`ovl1-zoom-*.png`, `punchzoom-1.png`, `Striznik_vykres.pdf`). MNCAD hlásí „Překryvy na listu: 0“ a „HOTOVO pro výrobu“ ve všech jazycích.
- Mělo být: kolize textu/značky s kótou nalezena (PRACOVNÍ) nebo značka/úchylka umístěna bez překryvu.

#### NS18-04 (P2) Stejné normálie dávají v kusovníku samostatné řádky
- Repro: `NS18-04/bom1.txt` – 4× `normálie M8x30` do sestavy, `kusovník`; 2× výstup; výkres sestavy `asm-01.png`.
- Stalo se: 4 řádky „Šroub M8×30 ISO 4762 … 1 ks“ (stejně kolíky a pouzdra), i na výkresu sestavy; vlastní díl vložený 2× se naopak sečte (Ks 2).
- Mělo být: jeden řádek, 4 ks, jedna pozice.

#### NS18-05 (P2) Pružina z `sestava pružina nová` se chová jako vyráběný díl
- Repro: `NS18-05/bom1.txt`, `die5-cs.out`; 2×.
- Stalo se: v kusovníku „vyráběný díl“, materiál „— (třída Ocel)“ s radou doplnit 1.2379; `výkresy dílů` jí založí výrobní výkres a list sestavy je kvůli ní PRACOVNÍ (bom.make-incomplete).
- Mělo být: nakupovaná položka (DIN 2095 / katalog), materiál pružinový drát, bez výrobního výkresu.

#### NS18-06 (P2) Chybné rozpoznání katalogových šroubů
- Repro: `NS18-06/iso4026.txt`, `cat1.txt`; 2×.
- Stalo se: `normálie ISO 4026 M8x10` → ✓ „ISO 4762 – M8×10“ (šroub s válcovou hlavou místo stavěcího), bez varování; `normálie DIN 912 M8x30` → ✗ „knihovna nezná“ (DIN 912 = ISO 4762) a chyba je přiřazena záložce předchozí normálie („Stavěcí šroub M8×10“ / „Matice M8 ISO 4032“).
- Mělo být: ISO 4026 → stavěcí šroub (jako `DIN 913` a `stavěcí šroub`, které fungují), DIN 912 → ISO 4762; chyba u správného řádku.

#### NS18-07 (P2, výkon) Kolize sestavy nástroje trvá 35–57 s
- Repro: `NS18-07/kol.txt` (otevřít sestavu, `kolize`); 2× `perf.r1/.r2.out`.
- Stalo se: 23 komponent: `slow=L1:clash:35.2` / `43.7`, celý příkaz 46 / 57 s; celý běh nástroje 85,5 s (en/de souběžně 140 s / 136 s, kolize 57 s); bez šroubů (15 komp.) 31 s.
- Mělo být: kolize dvaceti kvádrů/válců v řádu sekund. Výhrada: měřeno při load 16–19.

### GUI (Playwright, PC 1500×950 a telefon 390×844)
NEPROBĚHLO. `heavy npm run build` (STATIC_EXPORT, netguard, hlášení na 127.0.0.1:9) čekal na zámek heavy přes 50 min; oba sloty po celou dobu držely cizí celé běhy vitestu (PID 8185 > 1 h 44 min, PID 4370 > 39 min). Bez buildu nebyl server ani Playwright. Připravený skript: `nastroj/gui/gui.cjs` (střižník: výkres + Tol. h6 klikem + značka Ra a `výkres stav`; celý nástroj bez kolize v GUI s kusovníkem; telefon 390×844). V GUI tedy nejsou ověřeny NS18-02/03/04 – všechny nálezy výše jsou z CLI, které sdílí jádro s GUI.

### Úklid
Ukončeny jen vlastní procesy podle PID (čekající build 3098, místní příjem 19566, dřívější cad:cli 15877/15876). V worktree žádné změny (`git status` čistý), `.next` ani `out` nevznikly. `intake.jsonl` 31 místních záznamů, netguard nezaznamenal žádný pokus mimo loopback.

## 3. Kolo 19 – nové chyby (zprávy agentů 2 a 3 + fronta Supabase 19.–20. 12.)

Zdrojové balíčky agentů obsahují zákaznická data a v repu nejsou; vše potřebné k opravě je přepsané níže neutrálně.

## NOVÉ (ještě nikde v plánu)
- N19-01 P0 ÚNIK HLÁŠENÍ ZE ZKOUŠEK (PŘÍČINA ZJIŠTĚNA): integrační agent kola 18 ve 05:49:53 UTC spustil ruční zkoušku (ruční skript integrace (lokální)). Skript sám env.sh (MNCAD_REPORT_URL na 127.0.0.1, netguard) načetl, ale následná smyčka `node tools/sh.mjs` (hák Stop) běžela ve VNĚJŠÍM shellu BEZ env.sh – bez MNCAD_REPORT_URL a bez netguardu. Hák spustil `mncad odpoved --stop` s jiným HOME než při `start` → podpis snímku ve značce nesedí → `marker-report` (tampered) → src/cad/w25f/job-report-lock.ts řádek 89 odvodí adresu z prostředí bez MNCAD_REPORT_URL → VÝCHOZÍ skutečný příjem. Výsledek: 6 hlášení (kit.report-disabled + kit.handover-forged × cs/en/de, zakázky Z20261220-ea4a/47e0/fa32) ve skutečné Supabase. Navíc netguard propustí loopback proxy 127.0.0.1:38339 (HTTPS_PROXY) – při NODE_USE_ENV_PROXY=1 by šel požadavek ven přes ni.
  → **Stav po integraci kola 19:** ✅ **opraveno** – `09449fe0` (stopa hlaseni), test `src/cad/w25hlaseni19/hlaseni19-devcopy.test.ts` (bez opravy 6/10 selhalo).
  Oprava (v kódu, ne jen pokyn): (a) pojistka „vývojová kopie“: CLI/MCP/hák spuštěné z checkoutu repozitáře (od souboru CLI/vstupu nahoru existuje scripts/netguard.mjs + src/cad/issue-report.ts, nebo běh pod vitestem) NIKDY nepošle na výchozí příjem CAD_ISSUE_ENDPOINT – jen do fronty s důvodem „vývojová kopie: skutečný příjem vypnut, nastav MNCAD_REPORT_URL“; vlastní MNCAD_REPORT_URL (loopback) funguje dál. Pravý uživatel (npx, stažený mncad.mjs) beze změny; injektovaný fetch v testech beze změny. (b) netguard odmítne proxy tunel (HTTP CONNECT) na jiný než loopback cíl a zapíše do logu. (c) regresní testy: hák Stop bez MNCAD_REPORT_URL s jiným HOME z vývojové kopie → žádný požadavek mimo loopback, hlášení zůstane ve frontě; netguard + proxy. (d) do AGENTS.md / pokynů zkoušek: každý příkaz zkoušky (i hák, i smyčka mimo skript) jen přes jeden obal, který načte env.
  Těchto 6 hlášení (verze 0.1.0-091572fd) jsou testovací – noční úloha je označí dismissed „test z integrace kola 18“.
- N19-02 P0 STEP celé sestavy (422 těles, 4967 ploch): BRepCheck všech 422 OK, pak zpětné načtení „Unsupported topology type: undefined“ + run.crash „table index is out of bounds“ při WASM 4083 MB – vyčerpaná paměť jádra (strop 4 GB) se tváří jako vada topologie. Zpětnou kontrolu dělat v čerstvém jádru / po tělesech / s uvolněním, při nedostatku paměti jasná hláška (paměť, ne topologie) + nabídka (export po podsestavách, --max-mem), nejmenší selhávající kombinace. Také hlášení z fronty: run.crash + out.check-failed u exportu sestavy.
  → **Stav po integraci kola 19:** ◐ **částečně** – `f5820523` (step): klasifikace vyčerpané paměti jádra (hláška „out of memory“, ne topologie), uvolnění modelu před zpětným načtením; test `src/cad/w25step19/kernel-memory.test.ts`. Zbývá: skutečné OOM 4 GB v testu, zpětná kontrola v čerstvém jádru / po tělesech, nejmenší selhávající kombinace.
- N19-03 P1 out.reload-invalid 7× u malých dílů (features=3, 8–317 ploch, valid=1 před exportem): soubor STEP po zpětném načtení neprojde přesnou kontrolou – reprodukovat neutrálně (typy prvků z fronty), opravit zápis.
  → **Stav po integraci kola 19:** ✅ **opraveno** – `c1ec65d1` (step), test `src/cad/w25step19/step-ab.test.ts` (A, B, osa ±0,3, Ø13 oběma směry, pole 16 šikmých otvorů; po načtení přesně platné bez navýšení tolerance).
- N19-04 P1 Souhrnný list A0 sestavy: proces zabit (kód 137), žádné PDF, žádná hláška → paměťový rozpočet výkresu, průběžný zápis, srozumitelná chyba + hlášení.
  → **Stav po integraci kola 19:** ◐ **částečně** – `8a15f808` (vykres): mez hlídače paměti ≤ 85 % paměti stroje/cgroup → ✗ `run.memory` místo kódu 137, `run.killed` s RSS; test `src/cad/w25vykres19/mem-budget.test.ts`. Zbývá: neutrální reprodukce A0 souhrnného listu sestavy, paměťový rozpočet výkresu a průběžný zápis listů.
- N19-05 P1 run.timeout: závěrečná chyba musí uvést poslední aktivní operaci, čas v ní a poslední použitelný soubor (dnes jen „přestavba modelu“, poslední průběh out:step).
  → **Stav po integraci kola 19:** ✅ **opraveno** – `29b28d93` (pravda), testy `src/cad/cli/watchdog.test.ts`, `src/cad/w25pravda19/n19-22.test.ts`.
- N19-06 P1 drawing.note-style ✗ blokuje NÁZEV KOMPONENTY v kusovníku („kusovník – komponenta ‚<dlouhý víceslovný název komponenty>‘“) – název položky kusovníku není poznámka; agent kvůli tomu zkracoval názvy. Falešný blok.
  → **Stav po integraci kola 19:** ✅ **opraveno** – `39988aba` (vykres), test `src/cad/w25vykres19/bom-name.test.ts`.
- N19-07 P2 Vstupní validace nutila agenta měnit data: zápis rozsahu pozic s pomlčkou „C01–C03“ (en dash), dlouhý název, popis rozměru, znak čtyřhranu, souřadnice s 14 desetinnými místy (−231,66520526774366) – ověřit každý, přijmout co je legitimní (plná přesnost čísel, typografické pomlčky, znaky ⌑ □), jinak srozumitelná hláška.
  → **Stav po integraci kola 19:** ✅ **opraveno** – `d301f96c` (vstup), test `src/cad/w25vstup19/input-legit.kernel.test.ts` (□ ⌑, C11–C13, plná přesnost); dlouhý název dílu nad 48 znaků v poznámce zůstává ✗ podle pravidla (název v kusovníku = N19-06).
- N19-08 P1 Sestava: vazba závěs Ø42–Ø42 „nic … žádná entita“ op.failed a navazující pohyb motor/pohled/spustit op.failed (fronta) – ověřit po kole 18, reprodukovat neutrálně.
  → **Stav po integraci kola 19:** ✅ **opraveno** – `e0ddaa75` (vstup), test `src/cad/w25vstup19/faces-beyond.kernel.test.ts` (závěs Ø42–Ø42 + pohyb).
- N19-09 P1 asm.faces-truncated: díl s > 400 plochami v sestavě – načteno jen 400 ploch pro vazbu (315 s) → limit odstranit nebo líné načítání ploch podle výběru.
  → **Stav po integraci kola 19:** ✅ **opraveno** – `e0ddaa75` (vstup), test `src/cad/w25vstup19/faces-beyond.kernel.test.ts` (plochy dílu celé, pojistka 20 000, hrany líně).
- N19-10 P2 Těleso kola (1485 a 427 ploch) neplatné po stavbě (solid.invalid) – reprodukovat s ozubením / vzorem.
  → **Stav po integraci kola 19:** **nereprodukováno** – `0f119e01` (step): kola stavěná MNCADem přesně platná; neplatné těleso jen z importu hlásí vadu vstupního souboru; test `src/cad/w25step19/import-invalid.test.ts`.
- N19-11 P2 pohyb export: jen WebM (motion.video-format) – nabídnout MP4/GIF nebo PNG sekvenci jasně; ověřit, že varování není planý zádrhel.
  → **Stav po integraci kola 19:** ✅ **opraveno** – `3931af2e` (vstup), test `src/cad/w22/r7-v-cli-video.test.ts` (ověřené APNG = ℹ s nabídkou formátů).
- N19-12 P2 material.density-assumed 56× v jedné zakázce – seskupit (jedno ⚠ s počtem a seznamem), handover.unsourced 155× – dedup (OB18 částečně).
  → **Stav po integraci kola 19:** ✅ **opraveno** – `05f258ad` (hlaseni), test `src/cad/w25hlaseni19/hlaseni19-chain.test.ts` › N19-12.
- N19-13 P2 `report --flush` / potvrzení hlášení: agent potřeboval ruční flush; dokumentovat stavy (přijato / převzato / opraveno) a dedup ID (AG1-17).
  → **Stav po integraci kola 19:** ✅ **opraveno** – `05f258ad` (hlaseni), test `hlaseni19-chain.test.ts` › N19-13 (druhý řádek `report --status`; CLI end-to-end jen jednotkově).

## Už v plánu (kolo 18 / next-round.md) – jen ověřit po kole 18
AG1-01 pracovní revize při STOP, AG1-02 jeden seznam požadavků kót, AG1-03 odlehčení vs. díra, AG1-04 řez Y=0 mimo díl, AG1-05 razítko C01 a Ø14/10, AG1-06..19 (profil firmy, druhy dílů, náhled tisku, seskupení dílů, vazby DOF, fáze pohybu, vedená pružina G02, velká sestava – kontrolní body), 2d text msg.error, op.failed bod mimo pohled, drawing.note-title-data, drawing.arc-center, dia-concentric.

## Agent 3 – „MN CAD pohledem agenta" (oběžné kolo, verze e8fa747a)
- N19-03 ZPŘESNĚNO (P0): reprodukce na 8 plochách. `skica XZ: čára 35 25 75 25 r 4 65 75 100 75 100 -15 35 -15 uzavřít` + `rotovat 360` + `válec 14 85 v 59.5 0 40 osa 0.25 0 -1 odebrat` (A, zevnitř) → model platný 8 ploch/17 hran, STEP po načtení vadná F3, tolerance 0,000026 při mezi 0,000001 → zápis odmítnut. Totéž opačným směrem `v 79.5 0 -40 osa -0.25 0 1` (B) → platný, 16 hran. Také díra Ø13 zevnitř ven ✗ / zvenku dovnitř ✓; posun osy o 0,3 mm ✓. Prověřit dělení hran u švu válce × R4, p-křivky F3 před zápisem a po načtení. Hotovo, když A, B i posunutá osa dají přesně platný STEP bez navýšení tolerance; pak pole 16 šikmých otvorů na rotačním dílu.
- N19-14 P0 Rada P při neověřeném exportu: `verified=0 open=0 export=unchecked cmd=ok` → řádek P doporučí `předat`. Má doporučit nejdřív `kontrola přesně step` / přesnou kontrolu znovu načteného souboru; rady u kontroly tělesa musí říct rozsah (těleso ≠ soubor). `msg.note` o vynechané kontrole (nad 400 ploch jen rychlá) musí vstoupit do doporučení a do agent.advice v JSON; text i JSON shodně. Hraniční testy 399/400/401/427 ploch: výsledek vždy rozliší rychlou a přesnou kontrolu, předání nepotvrdí neprověřený soubor. Do úvodního návodu příklad složitého dílu s `unchecked`.
  → **Stav po integraci kola 19:** ✅ **opraveno** – `d55eaff9` (pravda), test `src/cad/w25pravda19/n19-14.test.ts` (hranice 399/400/401/427 ploch).
- N19-15 P0 Přesné měření přebité odhadem: `měřit těleso` po přesné kontrole 430 × 430 × 168,59 / 5071,743 cm³, následný `stav` téže revize 429,81 × 429,91 / 5073,46 se značkou `vcheck=exact` (ta patří k platnosti, ne k rozměrům). U téže revize má přesné měření přednost; odhad ze sítě má vlastní značku (metoda + revize u každé veličiny strojově), změna geometrie měření zneplatní.
  → **Stav po integraci kola 19:** ✅ **opraveno** – `422c76e1` (pravda), test `src/cad/w25pravda19/n19-15.test.ts`.
- N19-16 P1 Automatické kótování rotačního dílu: 98 kót, 892 s, 9+24+10 střetů, export zastaví drawing.arc-center (9/11 oblouků bez středu). Před exportem seznam problémů s ID obou objektů, pohledem a návrhem přesunu; rozdělení kót mezi pohledy a detaily (opakované prvky do detailu); oblouky ze souřadnic vs s předepsaným středem; schválené kóty zachovat při přepočtu; po změně průměru dotčené kóty aktualizovat/označit.
  → **Stav po integraci kola 19:** ⏸ **odloženo** – neutrální rotační díl (profil A + šikmá díra, `dokótovat`) dal 0 překryvů a bez `drawing.arc-center`; střety 9+24+10 nereprodukovány. Zbývá: neutrální reprodukce, seznam střetů s ID obou objektů a návrhem přesunu, rozdělení kót do detailů, zachování schválených kót.
- N19-17 P1 `uložit` uvnitř běhu uloží starší deník (16 řádků) než export (24) → ověření po novém otevření selže. Model, historie a export ke stejné revizi; ověření přímo z uloženého projektu.
  → **Stav po integraci kola 19:** ✅ **opraveno** – `c4f75df1` (pravda), test `src/cad/w25pravda19/n19-17.test.ts`.
- N19-18 P1 PDF předloha v CLI: po správné diagnóze `host.app-only` přijde rada „připojit přes --files a opakovat“ – rozpor. host.app-only má přednost, nabídnout přechod do prohlížeče se stejnou zakázkou; rozlišit nepodporovaný formát od chybějícího souboru.
  → **Stav po integraci kola 19:** ✅ **opraveno** – `6bed7bef` (vstup), test `src/cad/w25vstup19/reference-cli.test.ts`; nový kód `reference.unsupported`.
- N19-19 P1 Výkres – údaje: (a) limit 6 řádků poznámek, „zákaz rysek a vrubů" chybně jako povrchová úprava → technické podmínky s vazbou na plochu/operaci, víc položek; (b) lokální tolerance „d a t ±0,1" bez jmenovitého rozměru skončila v buňce všeobecných tolerancí → zachovat lokálně; (c) V PDF MIZÍ ČESKÁ DIAKRITIKA (i razítko) – ověřit písma v PDF exportu CLI (P1, možná P0).
  → **Stav po integraci kola 19:** ◐ **(c) opraveno** – `97379bf1`, test `src/cad/w25vykres19/plot-font.test.ts` (Roboto v PDF, diakritika i v razítku); **(b) opraveno** – `ae3651cf`, test `src/cad/w25vykres19/notes-n1919.test.ts`; **(a) částečně** – `ae3651cf`: zákaz rysek a vrubů = technická podmínka (test notes-n1919); zbývá limit řádků poznámek a strukturované technické podmínky (víc položek, vazba na plochu/operaci, kontrolní tabulky).
- N19-20 P1 Tisk uloženého 2D dokumentu: hlavní list v prostoru modelu → A3 1:2,895, rozvržení „Kolo" → A0 1:1. Před tiskem ukázat aktivní prostor, formát, měřítko; varovat při nesouladu s uloženým rozvržením. Ověřovač původu u čistě 2D dokumentu hledá list 3D modelu → vlastní kontrola původu 2D.
  → **Stav po integraci kola 19:** ◐ **částečně** – `9bd86b44` (vykres): tisk z prostoru modelu s uloženým rozvržením varuje (prostor, formát, měřítko, příkaz), `data.plot[].space`; test `src/cad/w25vykres19/plot-check.test.ts`. Zbývá: vlastní kontrola původu čistě 2D dokumentu, varování v GUI panelu Tisk.
- N19-21 P1 Výkon: export STEP 513,7 s se dvěma sekvencemi sestavení 1/22..22/22 (proč dvakrát?), přesná kontrola modelu 348,9 s znovu i při jen přejmenování výstupu → kešovat výsledek přesné kontroly podle otisku geometrie + verze jádra + přesnosti; výsledek kontroly souboru uložit k otisku souboru a ukázat v zakázce.
  → **Stav po integraci kola 19:** ✅ **opraveno** – `4ad2c5b4` (step), test `src/cad/w25step19/export-once.test.ts` (jedna stavba, keš přesné kontroly).
- N19-22 P1 Sjednotit volby: `mncad overit --timeout` nepřijato (jiný pokus skončil na 300 s); při vypršení limitu vrátit postup obnovy (poslední platná revize, pokračování). Průběh výpočtu: fáze, číslo prvku, poslední dokončený krok, čas od posledního posunu (souvisí s N19-05).
  → **Stav po integraci kola 19:** ✅ **opraveno** – `29b28d93` (pravda), test `src/cad/w25pravda19/n19-22.test.ts`.
- N19-23 P2 Start modelu 329 řádků, výkresu 562 → krátká odpověď (revize, kód, místo, oprava) a podrobnosti na vyžádání; plný protokol do souboru.
  → **Stav po integraci kola 19:** ✅ **opraveno** – `fdc231e2` (pravda), test `src/cad/w25pravda19/n19-23.test.ts`.
- N19-24 P2 Hlášení: propojit neúspěšný pokus s prvním úspěšným opakováním (náhradní cesta), rozlišit první příčinu od navazujících chyb (jeden chybný název komponenty → řada následných ✗ s odkazem na příčinu a dostupné díly), seskupit 33 výskytů jednoho klíče. Hlášení nese fázi, rozsah kontroly, typ změny.
  → **Stav po integraci kola 19:** ✅ **opraveno** – `05f258ad` (hlaseni), test `src/cad/w25hlaseni19/hlaseni19-chain.test.ts` › N19-24.
- Pozn.: N19-11 (video) – agent potvrzuje, že při nedostupném WebM vzniklo animované PNG se všemi snímky; ověřit a případně jen zlepšit hlášku. N19-09 (Ø42 za 400 plochami) potvrzen i tímto agentem. Hustota výchozí 7,85 / rozpor v předloze (h−s) = existující stopa pravda (zdroj každé hodnoty, rozpor nechat otevřený).

### Syntetické testy A/B od agenta 3 (neutrální, smí do testů)

A.txt (zevnitř – dnes STEP po načtení vadná F3, `out.reload-invalid`):
```
zakázka začít model "Test_A"
zadání "Syntetický test exportu STEP. Válcový nástroj protíná zaoblení R4 v rotačním tělese. Ověřit platnost po načtení STEPu."
skica XZ: čára 35 25 75 25 r 4 65 75 100 75 100 -15 35 -15 uzavřít
rotovat 360
válec 14 85 v 59.5 0 40 osa 0.25 0 -1 odebrat
kontrola přesně
měřit těleso
export step TestA
stav
```
B.txt (zvenku – projde): totéž s `válec 14 85 v 79.5 0 -40 osa -0.25 0 1 odebrat` a `export step TestB`.
Spuštění: `mncad run A.txt --out A --formats mncad --full`. Kontrolní dvojice: osa posunutá o 0,3 mm (projde v obou směrech).

### Přejímací testy navržené agentem 3
| ID | Zkouška | Hotovo, když |
|---|---|---|
| P0–01 | A, B, posunutá osa | všechny exporty po načtení přesně platné bez navýšení tolerance |
| P0–02 | export 399/400/401/427 ploch | vždy rozliší rychlou a přesnou kontrolu; předání nepotvrdí neprověřený soubor |
| P0–03 | přesné měření, potom `stav` | přesné rozměry zůstanou; po úpravě dílu staré měření neplatí |
| P0–04 | neověřený STEP a PDF předloha v CLI | první rada řeší chybějící ověření / vede do prohlížeče; text a JSON shodně |
| P1–01 | `uložit` v běhu, export, nové otevření | přehrání z projektu i deníku potvrdí stejnou geometrii |
| P1–02 | kótování rotačního dílu, změna průměru | překryvy odstraněné/označené, dotčené kóty aktualizované |
| P1–03 | hlavní list + 6 detailů, nový proces, tisk | formát a měřítko podle uloženého rozvržení, česká diakritika v PDF, původ 2D ověřitelný |
| P1–04 | lokální odchylka, 6 požadavků, kontrolní tabulka | víc technických podmínek, odchylka jen u daných hodnot, nevyplněné bez vymyšlených čísel |
| P1–05 | válcová plocha Ø42 mimo prvních 400 | najde plochu / nabídne osu, bez pomocného trnu |
| P1–06 | chybný název dílu, vazby, pohyb | jedna příčina s odkazem na řádek a dostupné díly, po opravě pokračovat |

## 4. Rozdělení kola 19 do souběžných stop (návrh)
- **hlaseni19**: N19-01 (P0), N19-13, N19-24, N19-12.
- **step19**: N19-03 (A/B), N19-02 (paměť sestavy), N19-10, N19-21 (dvojí sestavení, keš přesné kontroly).
- **pravda19**: N19-14, N19-15, N19-17, N19-22, N19-05, N19-23.
- **vykres19**: N19-04 (A0), N19-06, N19-16, N19-19 (diakritika!), N19-20.
- **vstup19**: N19-07, N19-08, N19-09, N19-11, N19-18.
Každá stopa: reprodukce neutrálně, oprava příčiny, regresní test (před opravou padá), GUI cesta (vzorce v polích, srozumitelné hlášky), cs/en/de.

## 5. Co Codex dotestuje (kolo 19 nasazeno v rychlém režimu se základními testy)

Integrace kola 19 (stopy hlaseni, step, pravda, vykres, vstup + lokální hlava integrace kola 18) prošla jen **základní branou**: tsc, lint, i18n `--check`, `docs:text`, jeden celý průchod vitest, `build:ftp`, `build` a e2e `cad-cli` + `cad-w25-gui` na jednom buildu. Výsledky (20. 12. 2026): tsc 0 chyb, lint 0 chyb, i18n chybí 0, `docs:text` beze změny; vitest 1× celý 790 souborů / 8822 testů – 10 selhání, všechna vysvětlena záměrnými změnami stop a opravena (zlaté snímky korpusu 27, 51, 59 = nový řádek zdroje rozměrů ve `stav` N19-15; `w24r6-sa` RPL-POH-media = ℹ `motion.video-format` N19-11; `help/search` = překlad nadpisu kapitoly a výchozí hodnoty limitů; `w25int3/docs-hook` = ukázka `mncad overit` bez `<…>`), dotčených 26 souborů / 459 testů znovu zeleně; `build:ftp` OK (CLI `0.1.0-ed4bb94c`), `build` OK, e2e `cad-cli` (vše ok) a `cad-w25-gui` (exit 0, žádný požadavek na skutečný příjem). Podrobnosti `PREDANI-CODEX.md` kap. 4.3g. Přesný seznam, co zbývá (vše s `MNCAD_REPORT_URL=http://127.0.0.1:9/` a `NODE_OPTIONS="--import <abs>/website/scripts/netguard.mjs"` v **každém** příkazu, nejlépe přes `website/scripts/zkouska.sh`):

0. **Kolo 18:** integrace kola 18 nebyla do 60 min pushnutá – sloučena její lokální commitnutá hlava `842f7bdd` (worktree `w25-int18`, obsahuje `0acaec36`). Pokud integrace kola 18 později pushne další commity, sluč je a pusť bránu znovu.
1. **Druhý celý průchod vitest** (`npx vitest run`, výkonové testy padající jen zátěží zopakovat samostatně `--maxWorkers=1`). Zvlášť sledovat zlaté snímky korpusu / paritu CLI: stopa hlaseni slučuje opakovaná ⚠ předpokladů do jednoho řádku ×N a navazující ✗ do hlášení první příčiny, stopa step mění text `solid.invalid` u importu a řádek platnosti „výsledek z mezipaměti“, stopa pravda mění `P`/`stav` u `export=unchecked` a přesného měření – změna snímku je záměrná jen tehdy, když odpovídá těmto bodům.
2. **Všechna e2e** proti jednomu buildu (`npm run build`, `next start`, server zastavit podle PID, smazat `.next`): všechny `e2e/cad-w25*.e2e.cjs` + `cad-agent-drawing` + `cad-w12-parts` + `cad-w7-drawing` + `cad-w24r3-r` + `cad-engine-parity` + `cad-w13-ui` (Chromium s `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`).
3. **Nezávislé ověření každého N19** přejímacím testem ze sekce 3 (P0–01 … P1–06) – jiný agent než stopa, na syntetické geometrii; uzavřeno jen jako opraveno / není chyba / nereprodukováno s dokladem. Hlavně: P0–01 (A, B, osa ±0,3 přes CLI `mncad run A.txt --out A --formats mncad --full`), P0–02 (399/400/401/427 ploch), P0–03, P0–04 (neověřený STEP, PDF předloha v CLI), P1–01 (`uložit` v běhu → `mncad overit` z projektu), P1–03 (diakritika v PDF z CLI, tisk z prostoru modelu), P1–05 (Ø42 za 400. plochou), P1–06.
4. **Body, které stopy výslovně neotestovaly** (`S/w25/out19/<stopa>-notes.md`):
   - hlaseni: CLI end-to-end druhého řádku `mncad report --status`; obal `website/scripts/zkouska.sh` v reálné smyčce háku Stop; `mncad mcp` spuštěný z checkoutu (pojistka vývojové kopie); testy, které počítají hlášení z jednoho běhu (chainRun slučuje navazující ✗ a ≥ 3 ✗ jednoho klíče).
   - step: skutečné vyčerpání haldy jádra 4 GB (N19-02 – zpětná kontrola v čerstvém jádru / po tělesech, nejmenší selhávající kombinace zbývá), CLI svazek ručně.
   - pravda: `--progress` na živém dlouhém běhu; smoke v konzoli prohlížeče (`export step` na dílu > 400 ploch → P `kontrola přesně step`; `měřit těleso` + `stav`).
   - vykres: panel Tisk v GUI (PC i telefon) – varování nesouladu prostoru se v GUI neukazuje; skutečný A0 souhrnný list sestavy (N19-04); vlastní kontrola původu čistě 2D dokumentu (N19-20); strukturované technické podmínky (N19-19a); N19-16 celé (nereprodukováno neutrálně).
   - vstup: výkon čtení všech ploch dílu (~5000 ploch) při prvním dotazu vazby; GUI vazba závěs kliknutím na válec za 400. plochou; razítko „□20 ⌑14“ → PDF v aplikaci; kusovník „C11–C13“; přehrání `vymodelovat podle "x.pdf"` přes sestavený `mncad`; hrany nad 400 (líné dočtení) bez jaderného testu.
5. **Výkonová větev `claude/w25-kolo17f-perf`** (NESLOUČENA): perf gate „orbit 300 dílů“ končí exit 1 – prověřit příčinu, opravit, pak teprve sloučit (souhra se stopou vstup: plochy dílu se teď čtou celé).
6. Ověřit po kole 18 body „Už v plánu“ ze sekce 3 (AG1-01 … AG1-19, 2d text msg.error, op.failed bod mimo pohled, drawing.note-title-data, drawing.arc-center, dia-concentric) – v rychlém režimu neověřeno.
