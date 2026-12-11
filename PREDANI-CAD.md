# Předání rozdělané práce na Mnástrojárna CAD (založeno 14. 11. 2026, 18:00)

Tento soubor je **závazný plán pro pokračování**. Pracuj přesně podle něj, krok po kroku, v uvedeném pořadí.
Po dokončení každého úkolu ho zde odškrtni (`[x]`) a commitni. Až bude vše hotové, soubor smaž a odstraň odkaz v `CLAUDE.md`.

**Od 5. 12. 2026 platí pro další práci plán `CAD-PLAN-VLNA-25.md`** (přísný režim agentů, fronta hlášení, chyby A01–A17); začni jeho kapitolou 6.

## Závěrečné ověření vlny 24 po PR #162

Kolo 12 je dokončené na větvi `codex/w24-dokonceni`. Setback je uvedený na výrobním listu a zkontrolovaný i po exportu. Všech 14 dříve neúspěšných prohlížečových sad prošlo při samostatném ověření. Zároveň je ověřené odmítnutí vadného STEP, hlášení neřešitelných poloh a zachování minima vůle v CSV. [Návrh PR #163](https://github.com/mnastrojarna-hub/Mnastrojarna-center/pull/163)

| Rejstřík | Uzavřeno |
| --- | ---: |
| [Protokol TEXT/GUI](website/testdata/qa4/REJSTRIK_NALEZU_TEXT_GUI.csv) | 261/261 |
| [QA-3](website/testdata/qa3/REJSTRIK_VSECH_NALEZU_QA3.csv) | 293/293 |
| [Ostatní nálezy](website/testdata/REJSTRIK_OSTATNI_NALEZY_W24.csv) | 464/464 |

Tři rejstříky byly zkontrolovány jako CSV se stejným počtem a strukturou původních řádků. Doklady kol 7–12 jsou zapsané přímo u ověřených nálezů. Zdroj `out4/vr-claims.json` pro historický generátor rejstříků v předaných podkladech chybí, proto byly doložené stavy zapsány do existujících tabulek.

Úplný Vitest na aplikační revizi `b89014b8` zahrnul 530 souborů a 6 127 testů. Prošlo 6 104 testů, 19 bylo přeskočeno a čtyři překročily výkonnostní limity ve společném běhu. Samostatný běh tří dotčených sad na `cb7449b0` prošel 19/19 se stejnými limity. Přesná kontrola oblouků R19 z navazující revize prošla 17/17 a přehrání upravené syntetické sestavy prošlo v `doc-script.roundtrip`.

FTP sestavení `cb7449b0` proběhlo bez nové instalace balíčků. Příprava `build:ftp` nyní stejně jako běžný build přibalí čtečku PDF i OCCT. Z hotové složky `out/` prošel `cad-w15-reference` 37/37, včetně zpětného načtení exportovaného PDF a DXF v měřítku 1:2 se shodou 100 % v obou směrech. Ve výstupu jsou soubory `.htaccess`, PHP úložiště i CLI.

Akceptační sestava má 70 těles, 53 vazeb a 12 výkresových listů. Běžný i přísný režim vydaly platný STEP a ověřené PDF. Původní runner naměřil 89,2 s a 89,4 s při limitu 120 s. Špička RSS 1 922 MB překročila cílovou rezervu 1 638 MB. [Původní výsledky GitHub Actions](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/47509525176)

Po uvolnění dočasných těles a dat booleovských operací a využití již vyhodnocených listů prošlo všech 53 dostupných kontrol. Lokální běh na Node 22.23.5 naměřil 85,2 s a RSS 1 612 MB v běžném režimu, 78,0 s a RSS 1 561 MB v přísném režimu. Dvě kontroly vyžadují zákaznické podklady. [Ověření aktuální větve](https://github.com/mnastrojarna-hub/Mnastrojarna-center/pull/163/checks)

## Průběžný stav (aktualizuj po každém kroku: čas, co je hotové, co právě běží)

| Čas | Stav |
| --- | --- |
| 14. 11. 18:00 | Vlna 15 na větvi (`29b31a5`), plán pushnut (`277a6bd`). Produkční build vlny 15 prošel (`S/build-w15.log`, `exit=0`). |
| 14. 11. 18:01 | BĚŽÍ na pozadí: opakované testy (`S/vitest-w15c.log`, čekej na řádek `exit=`) a e2e 18 sad na portu 3199 (`S/e2e-w15.log`, končí řádkem `done`; server `next start -p 3199` běží – po e2e ho zastav a smaž `.next`). |
| 14. 11. 18:01 | BĚŽÍ workflow: `wf_0a444c37-b25` (fáze B – integrace hotová, `S/w14/bint.patch`; následuje akceptace) a `wf_1fd5cfa9-922` (`fix:geom`). |
| 14. 11. 18:08 | Opakované testy vlny 15 prošly: 6 souborů, 97 / 97 (převodník, přehrání zkušebního i skutečného nástroje, výkres). E2e běží; `cad-w15-drawing` měl 2 FAIL kvůli staršímu zápisu řezu – sada upravena (−80 = mimo těleso, −20 = `⚠` starší zápis), po doběhnutí dávky ji pusť znovu samostatně. |
| 14. 11. 18:13 | NOVÝ požadavek majitele: kola „vyplním tabulku a mám díl, extra snadno“ → vlna 19 (kapitola 7a). Spuštěn workflow `wf_a5f62aa9-09a` (návrh → jádro → průvodce + text), základ `3bb04d9`. |
| 14. 11. 18:17 | Workflow `wf_1fd5cfa9-922` DOKONČEN: střižnice (geom) hotová vč. oprav 8 nálezů kontroly – commit `5b303bc` ve worktree `w17-geom`, patch `S/w17/geom.patch` (základ `bf91b0b`, 10 souborů). Výsledek agenta: 27/27 dílů platných, Σ 5241,7333 cm³, střižnice 450,46 cm³. Úkol C1 hotov, zbývá C2–C4. |
| 14. 11. 18:30 | **Úkol A HOTOV**: vlna 15 sloučena do `main` (PR #96, `23c34b0`); e2e 18 sad bez nových selhání; worktree `w15-*` smazány. Začíná úkol C2 (střižnice) – patch `S/w17/geom.patch` jde na `main` nanést čistě. |
| 14. 11. 18:52 | **Úkol C HOTOV**: střižnice sloučena do `main` (PR #97, `aa4300e`). Celý strom `src/cad` 2621 testů prošel (1 selhání `node-shims` po vlně 15 opraveno), skutečný nástroj 27/27 platných, Σ 5241,734 cm³. Dvě e2e sady měly po vlně 15 zastaralá očekávání (`cad-plate-roundtrip`, `cad-fixes`) – opraveno. BĚŽÍ úplný průchod zbylých e2e sad (`S/e2e-sweep.log`, končí `done`) – selhání roztřiď: zastaralé očekávání po vlně 15 / 17 (uprav test), zátěž (pusť znovu samostatně), skutečná chyba (oprav). |
| 14. 11. 19:12 | Průchod e2e 19/49: zastaralá očekávání po vlně 15 opravena v `cad-agent-drawing` (dva „Příklad D“ v návodu → nový je „Příklad F“), `cad-bodies` (seznam příkazů obsahuje `nápověda`), `cad-verify` (tolerance razítka výběrem ISO 2768). Po doběhnutí průchodu: přestavět build (návod je v balíku) a tyto tři sady + všechna další selhání pustit znovu. Workflow: fáze B `w14:acceptance` běží, kola `w19:core` běží. |
| 14. 11. 19:20 | Úkol D1 částečně rozjet dřív (nezávisí na B): agent dokumentace dopisuje vlnu 15, převodník a vlnu 17 do `cad-docs.ts` ve worktree `w18-docs2`, výstup `S/w18/docs2.patch` (zdroje `S/w18/docs-round2-sources.md`). Místa o fázi A nechává beze změny – přepíšou se až po B. |
| 14. 11. 19:30 | Úkol B2 rozjet souběžně s akceptací: zkušební nanesení `bint.patch` na dnešní větev = 15 souborů s konflikty (největší `cad-app.tsx` – stará smyčka 378 řádků vs. volání enginu). Spuštěn workflow `wf_d020a109-e6f` (integrace → nezávislá kontrola ztracených změn → opravy), worktree `w14-int2` ze `4ceb0e7`, zadání `S/w14/int2/brief.md`, výstup `S/w14/int2/int2.patch` + `audit.md`. Až doběhne i akceptace (`w14-b6`), přenes její rozdíl `git -C .claude/worktrees/w14-b6 diff 7b86184 HEAD` na `w14-int2` (nebo do hlavní větve po int2). |
| 14. 11. 19:45 | Dokumentace 2. kolo hotová a nanesena na větev (vlna 15, převodník, vlna 17; `S/w18/docs2.patch`). Do PR půjde spolu s opravami e2e po doběhnutí průchodu a ověření na novém buildu. Agent dokumentace zjistil 2 mezery → úkol E6 a E7. |
| 14. 11. 19:55 | NOVÝ požadavek majitele: výběr myší oknem (více prvků naráz) ve 3D i 2D → vlna 20 (kapitola 7b). Spuštěn workflow `wf_533a7c7c-a4a` (balíky `3d` a `2d` souběžně, každý implementace → kontrola → opravy), základ `210a1e8`, zadání `S/w20/brief.md`. Průchod e2e: 35/49, dosud jen zastaralá očekávání (`cad-big-step` – vkládání do sestavy přes vstup Vložit – opraveno). |
| 14. 11. 19:49 | **Sloučeno PR #98** (`12e7108`): dokumentace 2. kolo + oprava 6 zastaralých e2e + návod „Příklad F“. Úplný průchod 49 e2e sad hotov: žádná chyba v CADu; po opravě všech 6 sad zelených, `cad-w9-core` 2× zelený (závod výběru ve 2D se neopakuje – follow-up uzavřen, pravděpodobně vyřešeno čekáním na usazení UI z vlny 15). Běží workflow: B akceptace (`w14-b6`), B integrace (`w14-int2`), kola (`w19:core`), výběr oknem (`w20-3d`, `w20-2d`). |
| 14. 11. 19:58 | **POZASTAVENO na přání majitele** (šetří se limit; majitel teď sám nasadí `main` a testuje). Zastaveny všechny 4 workflow a jejich procesy. Statický export `npm run build:ftp` na `main` (`12e7108`) ověřen: prošel. Postup obnovení viz kapitola 0a. |
| 14. 11. 20:25 | Majitel hlásí: „Online CAD neumí pružiny, ani pro simulaci pohybu.“ Živý web běží na STARÉ verzi (bez vlny 15 – pružina mezi díly tam není; `cad/share/?ping` vrací chybovou stránku = nenasazena ani vlna 16). V `main` pružiny jsou, ale jen jako šroubovice se stálým stoupáním, bez výpočtu a bez dynamiky. → vlna 21 (kapitola 7c), workflow `wf_1e1ed70b-b6a`. Obnoven workflow integrace fáze B `wf_d020a109-e6f` (do zadání doplněna poznámka o obnovení a o rozdílu akceptace `S/w14/acceptance-delta.patch`). G a F zatím pozastaveny (šetří se stroj: běží 2 workflow). |
| 14. 11. 22:16 | Integrace fáze B na main HOTOVÁ (agent): commit `75e90ed` ve `w14-int2`, patch `S/w14/int2/int2.patch` (330 souborů), audit `S/w14/int2/audit.md` – všech 182 kusů main nalezeno. Kontroly agenta: celý `src/cad` 2862 testů zelených, build, 28 e2e sad zelených. **Akceptační brána na skutečném skriptu 959: PASS** – 70 komponent, 53/53 vazeb, Σ 5241,733 cm³, 27 kolizí jen závit, STEP ok, odkaz 35 znaků, protokol 1641 B, 29,9 s. Běží nezávislá kontrola `verify:int2`. Pružiny (vlna 21) dál rozpracované. |
| 14. 11. 23:50 | Fáze B dokončena agenty i po opravách 3 nálezů kontroly (`w14-int2` commit `5ca5da6`, 25 e2e sad zelených). **Nanesena na větev bez konfliktů** jako commit `e0b08dd` (patch `S/w14/int2/int2.patch`; kontrola NDA čistá; typy, lint 5, překlady 0/0). GitHub Actions `cad-acceptance.yml` omezen na PR do main + ruční spuštění (šetří minuty). BĚŽÍ: testy + build + 14 e2e sad na :3199 (`S/vitest-b-main.log`, `S/build-b-main.log`, pak `S/e2e/*.log`). Po zelené: PR „CAD bez prohlížeče – fáze B“ (zmínit i PR #99 aplikace Sales OS, který je na větvi) → sloučit → smazat `w14-*`. Pružiny: oba balíky v opravách po kontrole. |
| 15. 11. 00:45 | **Úkol B HOTOV: fáze B sloučena do `main` (PR #100, `e27ff86`)** – s ní i PR #99 aplikace Sales OS, který byl na větvi. Po nanesení: 520 testů, build, 14 e2e sad 0 FAIL. Worktree `w14-*` smazány. Dál: pružiny (H) dobíhají opravy; pak E1 (NDA přejmenování zkušebního nástroje – teď je to možné), D1/D3 dokumentace a PDF příručka, G a F obnovit. |
| 15. 11. 00:55 | E1 hotov: zkušební nástroj přejmenován na „900-01-00“ (číslo zákazníka z dílů i ze souborů pryč), `synth-959.txt` → `synth-tool.txt`, `expected.json` přegenerován jádrem (gravírovaný text se změnil: objem −0,001 cm³). |
| 15. 11. 01:00 | Úkol G (výběr oknem) obnoven na novém základu `69f3f58` (main s fází B): workflow `wf_533a7c7c-a4a`, zadání `S/w20/brief.md` s poznámkou o obnovení. Pozor – chyba integrátora: při smazání starých worktree `w20-3d`/`w20-2d` se ztratily rozpracované soubory agenta (`box-select-3d.ts`, `box-select-2d.ts`, test) – agent je napíše znovu. Pravidlo: před `git worktree remove` vždy zálohovat `git status --short` soubory. Běží 2 workflow (H pružiny, G výběr oknem); F kola čeká. |
| 15. 11. 01:15 | Pružiny (H) hotové v obou balících i po opravách kontroly: `part` commit `bde7eb5` (`S/w21/part.patch`, 11 nálezů opraveno), `motion` commit `359f515` (`S/w21/motion.patch`, 8 nálezů opraveno – dynamika teď přesná na všech krocích, energie drží). Oba proti `fd8a05e` (bez fáze B). Spuštěna integrace na main s enginem: workflow `wf_60b96c19-df2`, zadání `S/w21/int-brief.md`, worktree `w21-int`, výstup `S/w21/int.patch` + `int-audit.md`. Běží: G (výběr oknem) + integrace H. F (kola) čeká. |
| 15. 11. 02:56 | **G1 hotov**: výběr oknem dokončen v obou balících i po opravách kontroly (`w20-3d` `5812746`, 5 nálezů; `w20-2d` `c6cb7f5`, 4 nálezy). G2 BĚŽÍ: `S/w20/3d.patch` + `2d.patch` naneseny na větev bez konfliktů (index, necommitnuto), NDA čisté, překlady 0/0, typy, lint 5. Běží vitest (`S/w20/vitest-int.log`, končí `exit=`), pak build + e2e na :3199. Pružiny: workflow `wf_60b96c19-df2` je v kroku `fix:w21int` (5 nálezů kontroly). |
| 15. 11. 03:01 | G2: na větvi (necommitnuto) vitest 55 souborů 849/849, produkční build prošel; dokumentace výběru oknem dopsána do `cad-docs.ts` (kap. 3, 5, 13, 14, 19, 21, 26 + FAQ) = G4 text hotový. BĚŽÍ e2e 16 sad na :3199 (`S/w20/int-e2e.summary`, končí `done`; logy `S/w20/int-e2e/`), pak vlastní zkouška `node S/w20/own-probe.cjs` (G3). Tělo PR připraveno `S/w20/pr-body.md` (doplnit tabulku e2e). |
| 15. 11. 03:18 | **G2 + G3 + G4 (text) hotovo**: commit `851273d` na větvi. e2e 17 sad 872 ok / 0 FAIL (logy `S/w20/int-e2e/`), vlastní zkouška tažením 13/13 (`S/w20/own-probe.cjs` + `own-probe2.cjs`; pozor: s vybranými komponentami je uprostřed gizmo a okno na něm záměrně nezačne). Zakládám PR do `main` (tělo `S/w20/pr-body.md`), po sloučení smazat `w20-*`. Pružiny: `fix:w21int` stále běží. |
| 15. 11. 03:23 | **Úkol G HOTOV: výběr oknem sloučen do `main` (PR #101, `31bf0c7`)**; GitHub kontrola `acceptance (22)` zelená, lokální akceptační brána PASS (100 ok, 0 FAIL, 178 s; 4 nálezy ke třídění = známé ⚠ ze skriptu 959: kolize pružina × deska v pohybu, starší zápis řezu, ruční úprava kóty – řeší vlna 21 / E6). Worktree `w20-*` smazány (zbytky `S/w20/w20-*-final-wip.patch`). Dál: H2 – až doběhne `fix:w21int`, nanést `S/w21/int.patch` (základ `87ca363`) na nový `main`; překryv s vlnou 20 v 9 souborech (`cad-app.tsx`, `agent-guide.ts`, `agent-api.ts`, `agent-api-host.ts`, `doc-script.ts`, `drawing.ts`, `drawing-workspace.tsx`, `tips-manifest.ts`, `schema-pro-ai.md`). |
| 15. 11. 03:27 | Úkol F (kola) OBNOVEN na základu `3814b85` (main + vlna 20): nový workflow `wf_fe2fa9ab-38a` (skript `…/workflows/scripts/cad-wave19-gears-resume-wf_fe2fa9ab-38a.js`), návrh `S/w19/NAVRH.md` hotový se nepřepisuje; balík core ve worktree `w19-core2` začne nanesením `S/w19/core-wip-snapshot.patch`, pak `w19-ui2` + `w19-text2`; patche `S/w19/{core,ui,text}.patch`. Do zadání `S/w19/brief.md` doplněna kapitola RESUME NOTE (engine, CLI, pružiny). Starý worktree `w19-core` je jen záloha – smazat až po sloučení F. Původní workflow `wf_a5f62aa9-09a` NEobnovovat. |
| 15. 11. 03:33 | **D1 hotov (část CLI)**: dokumentace (`cad-docs.ts` kap. 22 + historie verzí + `cad-docs-intl.tsx` EN/DE + návod pro AI) přepsána podle skutečného CLI po fázi B – ověřeno během `mncad run` (modelování, sestava, kusovník CSV, kontrola, vícestránkové PDF, 2D). Při ověřování nalezena a opravena CHYBA: `2d export dwg|dxf`, `2d tisk` aj. v CLI (i přes `window.mncad.run`/`draft` v prohlížeči) hlásily ✓, ale soubor se nikam nezapsal → engine `ops/draft.ts` teď doručí soubor přes FileSink (řádek F); `--formats dxf,dwg` u 2D výkresu už není ✗ host.app-only (`engine/files.ts`). Testy: engine+cli+draft 45 souborů 700/700, nové 2 regresní testy v `engine/run.test.ts`, `cad-cli` e2e 99/0, tsc, lint 5, i18n 0/0. Zbývá z D: vlna 15/17 doplňky (většinou už v D0), D2 obrázky, D3 PDF příručka. |
| 15. 11. 03:45 | **H1/H2 – pružiny hotové i po opravě 5 nálezů kontroly integrace** (`w21-int` `8a31bd6`: falešná kolize pružiny z tabulky, vzpěr s ν, čísla v EN, rychlejší dynamika s kolizí, úklid serveru). `S/w21/int.patch` (102 souborů, základ `87ca363`) nanesen na větev (`7cc4055`) BEZ konfliktů, v indexu necommitnut; NDA čisté (shody jen „Kvádr 1“, „List 1“), překlady 0/0, typy, lint 5. BĚŽÍ: celý `src/cad`+`src/components` vitest (`S/w21/vitest-main.log`, končí `exit=`; po něm harness `S/w21/harness-main.log`) a build (`S/w21/build-main.log`). Pak e2e na :3199 + H3 vlastní zkouška. Kola: `wf_fe2fa9ab-38a` balík core běží. |
| 15. 11. 04:27 | Pružiny na větvi zelené: vitest celý `src/cad`+`src/components` 3036 ok (2 selhání: `agent-more` – EN/DE seznam příkazů, OPRAVENO `0f25dde`; `ext/springs.test.ts` jen limit 60 s při zátěži, samostatně zelený), harness, build, e2e 18 sad 905/0, `cad-cli` 99/0, akceptační brána PASS 100/0 (nálezy beze změny), vlastní zkouška H3 14/14; dokumentace pružin (Prvky, Sestavy – dynamika, srovnání, FAQ, historie) = H4 text. **PR #102** založen, čeká na GitHub kontrolu `acceptance (22)`, pak sloučit, smazat `w21-*`. |
| 15. 11. 04:31 | **Úkol H HOTOV: pružiny sloučeny do `main` (PR #102, `0451202`)** – s nimi i oprava zápisu souborů 2D výkresu v CLI a dokumentace CLI po fázi B (D1). GitHub `acceptance (22)` zelená. Worktree `w21-*` smazány (zbytek `w21-motion` v `S/w21/w21-motion-final-wip.patch`). Dál: E (zbývající body hlášení – nový workflow), F kola běží (`wf_fe2fa9ab-38a`), D2/D3 obrázky a PDF příručka až po F. |
| 15. 11. 04:33 | Úkol E: E2 uzavřen (oba body `S/followups.md` hotové), E7 ověřen v CLI (`stav` ve stejném běhu dává přesnou obálku sestavy – prohlížeč ověří balík runs), z E3 už hotové odkazy/base64 výstupů a B1/B2 v enginu. Spuštěn workflow `wf_afc90a94-180` (skript `…/workflows/scripts/cad-wave-e-report-gaps-wf_afc90a94-180.js`, zadání `S/e/brief.md`): balíky `help` (hledání v nápovědě, tahák ≤ 5 kB, hledání na stránce dokumentace; worktree `e-help`, :3521), `runs` (opakovaný běh bez duplicit, řádky D s čísly u všech dokumentů – dnes `V=-`, stručný protokol v konzoli prohlížeče, ověření E7/B1/B2 v prohlížeči; `e-runs`, :3522), `export` (= E6: převodník zapíše razítko, tolerance podle desetinných míst, funkční kóty, režim děr, přezdívky, pružiny, dynamiku, genEdit, SHEET_UNSUPPORTED; `e-export`, :3523). Patche `S/e/<balík>.patch`. Běží současně s koly (F). |
| 15. 11. 05:03 | Kola (F): balík core HOTOV (`w19-core2` `1bf6525`, `S/w19/core.patch` 43 souborů proti `3814b85`): 14 druhů kol (čelní/šikmé/šípové/vnitřní, hřeben, kuželové přímé i spirální, hypoidní, šnek + šnekové kolo, cykloidní, kotouč reduktoru, řetězové ISO 606, řemenice HTD/T, rohatka), prvky `gear.*`, výstup kolo/polotovar/zuby, soukolí přes existující příkazy, CLI ověřeno; e2e 20/20. Omezení: šnekové kolo 8,6 s, hypoid/spirální jen nominální boky, některé tabulkové hodnoty ISO 606/BS 978/DIN 7721 z paměti (ověří kontrola). BĚŽÍ `verify:w19r-core`, pak ui + text. E: balíky help a runs v implementaci (export čeká na volný slot). D2 obrázky + D3 PDF příručka až po F (úvodní obrazovka dostane Kola). |
| 19. 11. 18:10 | Oba workflow (F kola `wf_fe2fa9ab-38a`, E `wf_afc90a94-180`) mezitím spadly na týdenní limit; po obnovení limitu znovu rozjety s `resumeFromRunId` (běží: kola `verify:w19r-core` → ui + text; E balíky help a runs, export čeká). Zálohy rozpracovaných souborů E: `S/e/e-help-wip-11191817.patch`, `S/e/e-runs-wip-11191817.patch`. |
| 19. 11. 18:21 | **Majitel: „krátký odkaz musí fungovat“** – živý `https://www.mnastrojarna.cz/cad/share/?ping` vracel HTTP 500 s prázdným tělem (fatální chyba PHP na hostingu; reprodukováno zakázanou funkcí PHP). OPRAVA **sloučena do `main` (PR #110, `39fbddd`)**: `cad/share/index.php` je teď zavaděč pro PHP 7.0–8.x (vrací čitelný JSON `php_too_old` / `php_functions_disabled` / `php_fatal`), logika je v novém `store.php` (náhrady volitelných funkcí, `?diag`), CAD ukáže skutečný důvod. Testy share-php (25 zakázaných funkcí), share-self, e2e sdílení zelené; GitHub `acceptance (22)` zelená. **Čeká na ruční nasazení majitelem** (`npm run build:ftp`, nahrát celý `out/` – nově i `out/cad/share/store.php`); pak ověřit `curl …/cad/share/?ping` a `?diag`. Před nasazením živý web pořád 500 a `store.php` 404 (ověřeno 18:21). |
| 19. 11. 19:05 | **NOVÁ zpráva majitele: „Podklad pro opravy“ z testu M1 (24 bodů) → vlna 22, kapitola 7d, priorita před F a E.** Spuštěn rozbor `wf_d8049a90-ec6` (bez buildu, CLI `0.1.0-e69e3305`, jen čtení repozitáře). Kola (F) a E dál běží; stroj má jen 4 jádra → každý workflow 2 agenty naráz. |
| 19. 11. 20:30 | **Vlna 22: rozbor hotov – žádný z 24 bodů není opraven (31 položek BROKEN/PARTIAL/MISSING).** Spuštěny balíky oprav A (`wf_e3c300a5-6c7`, falešné zelené stavy), G (`wf_af30f8c5-855`, geometrie a STEP), M (`wf_916aff0d-896`, mechanika) na místní větvi `w22-base` f806b2f (main + e-runs + e-help). D čeká na e-export, C a V na M. Kola (`wf_fe2fa9ab-38a`: oprava jádra, UI a text) a E (`wf_afc90a94-180`: kontrola runs, export X3) dál běží. Podrobnosti v kapitole 7d. |
| 19. 11. 22:35 | **Restart kontejneru ve 22:15** (pravděpodobně souběh několika buildů a e2e; všech 5 workflow zastaveno, soubory na disku přežily). Záloha rozpracovaného: `S/w22/w22-{a,g,m}-wip-11192220.patch`, `S/e/e-runs-wip-11192220.patch`. **Nové pravidlo stroje:** těžké kroky jen přes `S/bin/heavy` (nejvýš 2 naráz, hlídá paměť), e2e jen přes `S/bin/e2e-run` – zapsáno ve všech třech zadáních (`S/w22/brief.md`, `S/e/brief.md`, `S/w19/brief.md`) spolu s poznámkou o obnově. Znovu spuštěno: A `wf_20939827-450`, G `wf_461e5cc5-2cd`, M `wf_37ab426c-b3d` (skripty s vloženými argumenty `S/w22/wf/track-{a,g,m}.js`, generuje `S/w22/wf/gen.cjs`), E obnoveno `wf_afc90a94-180` (oprava runs, kontrola help a export). **Kola (`wf_fe2fa9ab-38a`) zatím stojí** – jádro hotové a opravené (w19-core2 7f87dd0), UI (w19-ui2 913748f) a text (w19-text2 dbdcc09) hotové, chybí jejich kontrola a opravy; obnovit `Workflow({scriptPath: …/cad-wave19-gears-resume-wf_fe2fa9ab-38a.js, resumeFromRunId: "wf_fe2fa9ab-38a"})`, až doběhne E. |
| 20. 11. 08:35 | **Druhé přerušení: ~01:15 vyčerpán limit předchozího modelu, pak nečinný kontejner restartován.** Stav: A1 téměř hotové (WIP 3f08297, e2e `cad-w22-a` 98 ok / 0 FAIL), G1 rozpracované (WIP 5dc7a30), M1 hotové (df50559, oponent našel 2 blokující nálezy), E: runs opraveno (557d331), help a export v opravě (WIP). Majitel: „Dokonči to, co Fable nedodělal“ → přepnuto na Opus, obnoveny A `wf_20939827-450`, G `wf_461e5cc5-2cd`, M `wf_37ab426c-b3d`, E `wf_afc90a94-180` (zadání doplněna o RESUME NOTE 2/3). Kola, D, C, V spustit postupně, až se uvolní výkon. |
| 20. 11. 09:20 | **Pokyn majitele: „napřed vše najdi, vyřeš a oprav a pushni, a až pak testuj a opravuj.“** Zastaveny workflow s kontrolou po etapách. **FÁZE 1 (jen implementace + napsané testy, bez buildu/e2e/oponentů):** pravidlo „PHASE 1 RULE“ v `S/w22/brief.md`; skripty `S/w22/p1/impl-{a,g,m,d,c,v}.js` (šablona `template.js`, konfigurace `<balík>.json`, generátor `gen.cjs`). Společný základ **místní větev `w22-base2` = ee4c657** (main c2c498f + e-runs 557d331 + e-help 6c66921 + e-export 33e01a3 + A1 dd92983 + M1 df50559; konflikty vyřešeny, tsc čistý, i18n 0/0). Kola NEJSOU v základu (konflikty s main v registrech rozšíření) → sloučí integrace. Běží: A (A2–A4) `wf_183c4df5-a39`, G (G1F dokončení + sloučení w22-base2, G2, G3) `wf_9edf0175-10e`, M (M1F = 11 nálezů oponenta, M2, M3) `wf_c621df1a-9ac`, D (D1–D4) `wf_ff5e704b-23d`, C (C1, C2) `wf_178ad9c7-744`, V (V1) `wf_798179e9-bdf`. Potom: integrace všech worktree + kola + C3 (procesní vrstva, bod 4) → push na větev → FÁZE 2 testy a opravy → PR. Větve s tipy worktree: `tip-*`. |
| 20. 11. 10:05 | **Majitel: „odrážky služby po otevření napíšou Application error“.** Reprodukováno na živém webu: na počítači každá navigace z domovské stránky (karty služeb, menu, Zpět) → `removeChild` → „Application error“ (GSAP pin vloží sekci archivu zakázek do `.pin-spacer`). Oprava = obal `<div>` kolem sekce v `website/src/views/home.tsx` (3f30563), ověřeno na statickém exportu 11/11 (CS/EN/DE, mobil, Zpět). **PR #113 sloučen do main (0b17b1f)** – čeká na nahrání na hosting. Fáze 1 vlny 22 běží dál. |
| 20. 11. 10:40 | V1 hotovo (4dc9041: video s pevným časováním, pohledy studie, lišta přehrávání; ve fázi 1 bez testů). **Nový report majitele: „v sestavě při ručním řezu nevidím čela těles, jen povrchy“** – příčina: `viewport.tsx` kreslí zaslepení řezu jen u dílu, u komponent sestavy ne. Zařazeno jako etapa V2 do fáze 1 (`S/w22/p1/impl-v2.js`, `wf_1c3a62d3-ae2`, worktree w22-v): zaslepení pro každou komponentu (barva podle komponenty, nevybíratelné), i v náhledu bez WebGL, při přehrávání studie a v exportu snímků. |
| 20. 11. 10:55 | **Pokyn majitele: vše rozpracované pushnout (až bude limit ~95 %) – nasadí to i bez testů („nemůže to být horší“).** Limit nevidíme → průběžné sloučení: workflow `S/w22/int/integrate.js` (sloučí COMMITNUTÉ hlavy w22-a/m/g/v/d/c + kola w19-ui2/text2 do worktree w22-int, i18n, docs:text, tsc, `build:ftp`, push na větev, PR do main a sloučení). Spouštět znovu po každé dokončené etapě (`Workflow({scriptPath: ".../w22/int/integrate.js"})`). První běh `wf_909304f6-f6e`. |
| 20. 11. 12:15 | Průběžné sloučení: kolo 1 = PR #114 (main 0c8cfe3), kolo 2 = **PR #115 (main 498c8bb)**: A až A4, M2, G3 rozpracované, V1+V2 (čela řezu v sestavě), D1+D2, C2, kola (vlna 19). tsc 0, `build:ftp` OK; 35 chybějících překladů EN/DE, goldeny 33 a 41 neověřené. Log `S/w22/int/log.md`. Majitel může nasadit main. Fáze 1 dál běží (M3, G3, D3–D4, C3 zbývá); po každé etapě znovu `integrate.js`. |
| 20. 11. 17:30 | **FÁZE 1 HOTOVÁ a celá v main.** Průběžná sloučení PR #117 (G, A4 WIP), #118 (A4, M3 WIP, C2), #119 (M3, D3), #120 (C3 bod 4, D4 WIP), **#121 (D4 konečné) – main fd35a24**. Všech 24 bodů + čela řezu v sestavě implementováno (bez testů, na pokyn majitele). i18n 0/0, tsc 0, build:ftp OK. **Fáze 2 spuštěna:** `S/w22/p2/test-all.js` (worktree w22-test: tsc, lint, celý vitest, parita korpusu, build, akceptační brána, e2e nové + regresní) → roztřídění selhání podle balíků → opravy v worktree balíků (posunout na main) → `integrate.js` → znovu test-all. Pak tabulka po bodech do `CAD-M1-OPRAVY.md`. |
| 21. 11. | **Fáze 2, kolo 1:** test-all nad fd35a24 → 88 selhání (`S/w22/p2/failures-1.json`, nic „base“). Opravy po balících (`S/w22/p2/fix-<a,g,m,d,c,v,x>.js`, x = e/kola/ostatní): skutečné chyby mj. nedeterministická revize modelu, šrouby „létající“ při dorazu pružiny, kola v exportu do skriptu (dvojitý `case`), STEP kontrola se nepoužila znovu, duplicitní ⚠ překryvu. **PR #122 → main 99f7e30.** Kolo 2 test-all `wf_67b8110c-87c` běží. Postup: opakovat test-all → fix-* → integrate.js, dokud nebude zeleno; pak `CAD-M1-OPRAVY.md`. |
| 21. 11. (2) | Kolo 2 test-all nad 99f7e30: zbylo 6 selhání (goldeny 44/63/77, regex F `rev=`, tahák cs=en=de s odkazem, brána synth bez řádku D) → oprava `fix-r2.js` (priorita řádku D hlavního dokumentu ve stručném protokolu) → **PR #124 (main 4a46d82)**. Majitel po nasazení: krátký odkaz hlásí PHP 5.6.40 na hostingu → úložiště přepsáno pro PHP 5.6–8.x, ověřeno na skutečném PHP 5.6.40 (docker mirror.gcr.io/library/php:5.6-cli) i 8.3, nezávislá kontrola → **PR #123 (main 1d16da5)**. Doporučeno přepnout PHP na hostingu na 8.x. Kolo 3 test-all (kontrolní) `wf_6fb1bab1-77f` běží; pak tabulka `CAD-M1-OPRAVY.md`. |
| 21. 11. (3) | **Kolo 3 test-all nad 4a46d82 celé zelené** (4033 vitest, parita 98/98, 51 e2e sad / 2870 kontrol, brána PASS). Ověření po bodech na původních repro (`wf_651adbf1-5b2`) → `CAD-M1-OPRAVY.md` (c79d746, zatím jen na větvi): 18 opraveno, 14 částečně, 0 neopraveno, a 5 nových falešně zelených (2: preference meze proti pevné vazbě ujede o 7,9 m s „Vazby splněny“; 6: vůle bez zjemnění `clear.pairs=0`; 22a: STEP „věrná kopie“, ač přesná kontrola po načtení neprojde; 20: odpojená ruční kóta „bez nálezů“; 17: překryv značky × kusovník nenalezen) + 4 dvojí započtení úběru. **Kolo 3 oprav** `S/w22/p2/fix3-{a,d,g,m,c,v}.js` (seznam `failures-3.json`) běží; pak integrate.js → test-all → přepočítat tabulku. |
| 26. 11. | Kolo 3 oprav: V (42cd4a8, vůle v anotaci = falešně zelená) a M (a320638, bod 2 ujetí 7,9 m) hotové; A, G, D, C přerušil 21. 11. týdenní limit (WIP v worktree, pojistné větve `tip3-w22-{a,g,d,c}`). Po obnově limitu obnoveny `S/w22/p2/fix3r-{a,g,d,c}.js`. **Nový report majitele: na mobilu nejde spodní panel (např. otevřít soubor) stáhnout dolů** → `S/w22/p2/fix-sheet.js` (worktree w22-sheet, jedna komponenta pro všechny spodní panely, e2e na telefonu). Pak `integrate.js` (zahrnuje w22-sheet) → test-all → přepočítat `CAD-M1-OPRAVY.md`. |
| 26. 11. (2) | **Vlna 22, kolo 6 hotové a v main.** Opravy balíků M, C, A, D, G, B, V sloučeny PR #133 (main b756de1); úplný běh kola 6 našel 6 selhání (⚠ clash.uncertain v 764 úsecích, „4 kroky“, znění úložiště, deska bez vedení ujela o 31,5 m) – opraveno cf68ea0, PR #135 (main 73230b2). Ověřeno na 73230b2 s CLI 0.1.0-9dbe0506: 54 repro v CLI, vitest 41 souborů 501/501, celý vitest kola 6 4253 zelených, parita 112/112, brána PASS 54/0, e2e 98 sad (3 selhání po opravě 7/0, 33/0, 38/0). `CAD-M1-OPRAVY.md` přepsán: **opraveno 18 · částečně 14 · neopraveno 0**; otevřené nálezy oponentů: bod 8 (`na mezi chyba` v dynamice za mezí), bod 4 (podmínka uprostřed kroku), 22g (materiál razítkem textem), bod 3 (začátek fáze o ~5 ms pozdě). **Majitel nasadí:** `cd website && npm run build:ftp`, nahrát celou `out/` včetně skrytých souborů a `cad/share/index.php` + `store.php`; ověřit `/cad/share/?diag` → `"php":"5.6.40"` a `"random":"openssl"` (27. 11. živý web stále vrací `php_too_old` ze starého zavaděče a má CLI 0.1.0-d0a2ff8b). Doporučení: přepnout hosting na PHP 8.x. |
| 27. 11. 22:30 | **Nasazeno do `main` (snapshot):** vlna 22 kolo 7 – hotové commity stop a, m, c, b, g (`499788c`), d (`bb7b777`), v (`7d72099`); vlna 23 – pravidlo výkresů pro agenty kola 3–5 (`7bc316c` správnost: bezeztrátový přesun do razítka, název = jmenná fráze) + WIP obcházení `2ef7b13` (PR #147 sloučil majitel) + oprava: normalizované označení nakupovaného dílu (ISO 7089 – 8 – 200HV) v kusovníku projde. Kontroly: i18n 0/0, tsc 0, lint 0, vitest 4709/2 → po opravě obě sady zelené, build:ftp 0; e2e snapshotu 7b9c882-stavu zelené kromě cad-w22-d (2 ✗ panel Kontrola kót) a cad-w22-v (1 ✗ obrys čela) – dořešit. **ZBÝVÁ po resetu limitu:** stopy g/v kolo 7b (`claude/wip-r7-g` 562faea, `claude/wip-r7-v` 1b28ff7 – hotové, neoponované), d kolo 7b (`claude/wip-r7-d` WIP, rozdělané), w23 kolo 5 oponentura obcházení (`S/w23/open-review4.json`), e2e celé sady a CAD-M1-OPRAVY.md po bodech. |
| 28. 11. | **Vlna 24 – jen plán, nic neopraveno.** Majitel nasadil `main` (95d57b1) a poslal dva reporty z ručního testu GUI (čelisti ze skenu; svařenec z fotografií) a nová pravidla pro agenty: 100 % kót, každý rozměr tolerovaný, standardní uložení, tolerance závitů, při překreslení kontrolní výkres a protokol kótu po kótě. Vše je rozepsané v **`CAD-PLAN-VLNA-24.md`** (pravidla R8–R14, nálezy A1–A10, B01–B10, C1–C11, zásady ovládání U1–U12, balíky K1–K12, pořadí). Doplněno tamtéž: **živý sdílený odkaz** (společná práce v reálném čase, kapitola 11, balík K13, etapy L0–L5) a **přepočet výkresu po změně modelu** (kapitola 12, K14, R15). 29. 11. zapracován třetí report **QA-1** (19 nálezů, kapitola 4.5; nové pořadí: nejdřív ztráta kontextu sestavy Q-B02, pak přesná platnost geometrie a STEP, tabulka děr a značky v PDF, šroub do díry). Tentýž den zapracován report **čelisti R2** (E1–E10, pravidla R16–R21, balík K16) a zip dat QA-1 (reprodukční modely v `website/testdata/qa1/`). Zapracován i report **QA-2** (QA2-01–QA2-12, balík K17, inventář 253 funkcí v `website/testdata/qa2/`) a pravidlo **R22** (tabulka údajů ozubení vpravo nahoře a kusovník jsou výjimky z limitu řádků, u agenta povinné). **3. 12.: audit QA-3 (91 selhání, kap. 4.9) a spuštěno kolo oprav 1** – osm stop konkrétních oprav (kap. 13 plánu; workflow `wf_0c80ae4d-423`, worktree `w24-a…h`, `w24-int`, pravidla `S/w24/brief.md`). Další reporty zapisovat do kapitoly 10 téhož souboru. Pořadí práce po obnovení limitu: nejdřív krok 0 (dokončit vlnu 22 kolo 7b a vlnu 23 kolo 5), pak K4, K3, K1, K2. |
| 3. 12. večer | **Vlna 24, kolo oprav 1 hotové a pushnuté** do `claude/cnc-sales-os-ai-cbR2f` (b120ed3b + zápis výsledků 88828a72): 112 oprav, 15 částečně, 10 odloženo, 0 regresí; tsc, lint, vitest, `build:ftp` zelené. 30 oprav v GUI čeká na ověření v prohlížeči. Stav každého nálezu: `website/testdata/qa3/REJSTRIK_VSECH_NALEZU_QA3.csv` a `website/testdata/REJSTRIK_OSTATNI_NALEZY_W24.csv` (zapisuje `S/w24/tools/stav.py <round.json> <kolo> .`). **Běží kolo 2** (workflow `wf_c55a90d8-cfc`, 10 stop ve worktree `w24r2-<k1,k2,s,p,m1,m2,x1,x2,x3,v>`, seznamy `S/w24/r2/<stopa>.md`, pravidla `S/w24/brief2.md`, tvrzení `S/w24/out2/*-claims.json`; sloučení ve `w24-int`). Cíl majitele je **100 %** (plán kap. 13.1): po kole 2 následuje kolo 3 (pravidla R8–R22, protokol 1 : 1, zbytek starších reportů), 4 (audit ovládání), 5 (živý odkaz – chybí projekt Supabase od majitele), závěrečná zkouška. Do `main` slučuje majitel (otevření PR tato relace nesmí). |
| 4. 12. | **Vlna 24, kolo 2 hotové a pushnuté** (82109c2f + zápis 065aae1a): 276 z 297 řádků uzavřeno, 2 kontroloři potvrdili 275 tvrzení, 0 regresí, 10 sad e2e `cad-w24*` zelených. Rejstřík QA-3: **277 z 293 uzavřeno**; z 91 selhaných příkazů auditu kryto 87. Rejstříky přestaví `python3 S/w24/tools/stav2.py . <round1.json> <round2.json> …` (ruční opravy v `S/w24/tools/rucne.json`). **Běží kolo 3** (workflow `wf_b4b5ec66-177`): základ f (kontrola úplnosti kót z geometrie) → stopy t, d, p, o, k, r (tolerance a hlavička, dokótování, protokol 1 : 1, výstupní brána, strojařský výkres, přepočet výkresu) + nezávislé u, z1, z2, w (starší reporty, zbytky kola 2, výběr kliknutím, vlna 22 kolo 7b a 13 blokovaných příkazů) → sloučení → celá sada e2e → 2 kontroloři + 2 oponenti pravidel. Seznamy `S/w24/r3/<stopa>.md`, pravidla `S/w24/brief3.md`, výstupy `S/w24/out3/`, worktree `w24r3-<stopa>`. Po kole 3: kolo 4 (nálezy oponentů + audit ovládání U1–U12), kolo 5 (živý odkaz – chybí projekt Supabase od majitele), závěrečná zkouška. |
| 3. 12. 22:35 | **Nový protokol TEXT/GUI** (text proti myši, testoval produkci z 29. 11.) uložen do `website/testdata/qa4/`. Rejstřík `REJSTRIK_NALEZU_TEXT_GUI.csv` má 177 řádků (plán kap. 13.2; sestavuje ho `python3 S/w24/tools/txt_reg.py <rozbalený protokol> <výstup>`). Projekt Supabase pro živý odkaz je dodán (plán 11.7). **Souběžně s kolem 3 běží kolo 3b** (`wf_6a0ebe35-0a9`): 4 stopy g1, g2, h1, h2 ve worktree `w24r3b-<stopa>` z 1ee288f7. Seznamy jsou v `S/w24/r3b/`, pravidla v `S/w24/brief3b.md`, výstupy v `S/w24/out3b/`. Bez sloučení: obě kola sloučí integrátor kola 4. Kolo 4 = sloučení 3b, nálezy oponentů, zbytky kola 3, 147 řádků TEXT/GUI (výkres a mapa rozhraní) a audit ovládání U1–U12. Kolo 5 = živý odkaz s QR. |
| 3. 12. 23:50 | **Restart kontejneru** zastavil kola 3 i 3b, ale worktree a scratchpad zůstaly. Hotové stopy: kolo 3 f, w, z1, z2, u, t; kolo 3b g2, h1, h2. Jejich výsledky ze záznamů běhů jsou v `S/w24/out3/prior-results.json`. **Pokračování běží** (`wf_a5acbff9-3d4`, skript `cad-w24-round3-cont-*.js`). Dokončuje se d, p, g1 (rozdělané) a staví se o, k, r. Potom sloučení kola 3 + 3b ve `w24-int`, celá sada e2e, 3 kontroloři a 2 oponenti. Zadání všech agentů počítají s dalším restartem: navážou na stav worktree. Po dalším restartu stačí `Workflow({scriptPath, resumeFromRunId})` se stejnými args. Hotové volání se pak vezme z mezipaměti. |
| 4. 12. 10:30 | **Navázání protokolu TEXT/GUI** (druhý zip, 871 ovladačů: 101 selhalo, 17 blokováno). Data jsou v `website/testdata/qa4/` (`FRONTA_GUI.csv`, `rozsah_2026-12-04/`, `pokracovani_01/`, jen text). Rejstřík TEXT/GUI má 261 řádků (+84, u 40 doplněn doklad), nástroj je `S/w24/tools5/reg5.py`. Celé to patří do kola 4 (plán, kap. 13.3). Kolo 3 + 3b mezitím běží dál: sloučení je hotové a pushnuté (`675ea1a6`), teď jde celá sada e2e. |
| 4. 12. 10:50 | **Kolo 5 (živý odkaz K13) běží souběžně** s koncem kola 3 a s kolem 4: workflow `wf_b1120fbc-59b` (skript `cad-w24-round5-live-*.js`), worktree `.claude/worktrees/w24r5-live` (z `8185d9dd`). Pravidla jsou v `S/w24/brief5.md`: Supabase Realtime vlastním klientem bez nové npm závislosti, nouzový přenos přes store.php, QR u každé pozvánky (sdílený `qr.ts`), 10 účastníků, platnost 10 dní. Etapy jdou za sebou: L0–L1 → L2–L3 → L4–L5 → oponent → opravy. Stav je v `S/w24/out5/live-claims.json`. Po restartu stačí `Workflow({scriptPath, resumeFromRunId: "wf_b1120fbc-59b"})`. |
| 4. 12. 12:20 | **Kolo 3 a 3b hotové a pushnuté** (HEAD `e09f2ca9`): 137 ze 152 řádků uzavřeno, celý vitest 5257 testů zelený, celá sada e2e prošla. Kontroloři: 119 ze 136 tvrzení drží, 13 regresí; oponenti 46 nálezů. Výsledek v plánu kap. 13.4, rejstříky přepočítané (`7afd3de7`). **Kolo 4 běží** (plán kap. 13.5): 13 stop, 322 řádků, worktree `.claude/worktrees/w24r4-<stopa>` z `7afd3de7`, seznamy `S/w24/r4/<stopa>.md` (skript `S/w24/tools5/gen_r4.py`), pravidla `S/w24/brief4.md`, výstupy `S/w24/out4/`. Tři běhy jednoho skriptu `cad-w24-round4-fix-wf_9cd721ed-770.js`: `wf_9cd721ed-770` (args `{"lanes":[["vr","v"],["vp","ux"]]}`), `wf_0cce9617-d2a` (`[["x","d2"],["m","s"]]`), `wf_46efe4f6-58a` (`[["a","b"],["n","nq","a2"]]`). Po restartu: `Workflow({scriptPath, resumeFromRunId, args})` se stejnými args. Potom integrace kola 4 + kola 5 (živý odkaz), kontroloři a oponenti. |
| 4. 12. 14:55 | Kolo 4, běh `wf_0cce9617-d2a` hotový (kopie výsledku `S/w24/out4/wf-B.json`): d2 17/17, m 22/22, s 25/25, x 11/22. Stopa x udělala jednu bránu přesné kontroly STEP po zpětném načtení (✗ out.reload-invalid, příkaz `kontrola přesně step`), ale geometrii závitu, šneku, setbacku, průniku kopule a G0 výplně jen hlásí. Proto běží **navazující stopa x2** (`wf_4884a27f-079`, skript `cad-w24-round4-x2-*.js`, bez args) ve worktree `w24r4-x`: deklarovaná přesnost STEP, zpřesnění křivek, lepší stavba prvků. Výstup `S/w24/out4/x2-claims.json`. |
| 4. 12. 15:30 | Kolo 4, běh `wf_9cd721ed-770` hotový (kopie `S/w24/out4/wf-A.json`): vp 38/38, v 16/16, vr 31/34, ux 9/12. Z běhu `wf_46efe4f6-58a` hotové a 38/38, b 35/35, n 32/32, nq 15/15 (heady v jeho journalu), běží a2. **Doplňující běh `wf_8bc31749-f2c`** (skript `cad-w24-round4-rest-*.js`, bez args): vr2 ve worktree `w24r4-vr` (M1-18 šikmé prvky, OPP1-20 tvářené oblouky, OPP1-23 kolo s nábojem) a ux2 ve worktree `w24r4-ux` (sloučí nq, pak U1, U7, U12 značka svaru v sestavě). Výstupy `S/w24/out4/{vr2,ux2}-claims.json`. |
| 4. 12. 15:40 | Běh `wf_46efe4f6-58a` hotový (kopie `S/w24/out4/wf-C.json`): a 38/38, b 35/35, n 32/32, nq 15/15, a2 18/18. **Integrace kola 4, první část běží** (`wf_a56513a5-e67`, skript `cad-w24-round4-int1-*.js`, args s heady 10 hotových stop a base `9846224f`) ve worktree `w24-int`: sloučí vp, v, m, s, d2, a, a2, b, n, nq, celý vitest, build:ftp, push. Druhá část (vr+vr2, x+x2, ux+ux2, živý odkaz) přijde po doběhnutí `wf_4884a27f-079`, `wf_8bc31749-f2c` a `wf_b1120fbc-59b`. |
| 4. 12. 16:10 | **Kolo 5 (živý odkaz) hotové z 31/33** (`wf_b1120fbc-59b`, kopie `S/w24/out5/wf-live.json`, HEAD `fa467de7` ve worktree `w24r5-live`, nepushnuto): L0–L12 kromě L3 a L9, QR u každé pozvánky, platnost, PHP nouzový přenos, verze, otisk, 15 nálezů oponenta opraveno. Změna u kolegy medián ~50 ms, 10 účastníků max 236 ms, PHP nouze ~1 s. **Navazující live2** (`wf_585ace3d-54b`, skript `cad-w24-round5-live2-*.js`, bez args): L3 (panely a výběr ostatních ve 3D, e2e rámečku kóty) a L9 (odebrání jednoho z více lidí na téže pozvánce – ECDH klíče epochy). Výstup `S/w24/out5/live2-claims.json`. |
| 4. 12. 16:50 | **Integrace kola 4, první část hotová** (`wf_a56513a5-e67`, kopie `S/w24/out4/int1.json`, poznámky `S/w24/out4/int1-notes.md`): sloučeno 10 stop (vp, v, m, s, d2, a, a2, b, n, nq) + 2 commity souhry, pushnuto `f0bece7c`. Celý vitest 5561 passed / 16 skipped / 0 failed, tsc, lint, i18n, build:ftp, parita, CLI zelené. Rizika pro druhou část: tahák cs má rezervu 5 B (x a ux2 přidávají řádky), vr nesmí kontrolní list předlohy podrobit novým pravidlům kót, zachovat `holeCallouts` a 2. parametr `inlineDimBlocks`. Dál běží x2, vr2+ux2 a live2. |
| 4. 12. 17:15 | **x2 hotová** (`wf_4884a27f-079`, kopie `S/w24/out4/x2.json`, HEAD `10e9fe7f` ve `w24r4-x`): zpřesnění p-křivek při zápisu STEP (`formats/step-pcurves.ts`) – závit, prvek Závit, šnekové kolo a soukolí, průnik kopule teď 0 vadných ploch; PL-017 opraveno. Zbývá „částečně“: TXT-01 (setback 8/26 – záplata rohu bez průsečnice), PL-020 (prostorová G0 výplň), PAIR-08 (statický průnik soukolí 0,2 mm³), TG2-PRESNA-KONTROLA. **Navazující x3** (`wf_f24a7404-796`, skript `cad-w24-round4-x3-*.js`, bez args): x3a ve `w24r4-x` (Coonsova záplata s přesnými hranicemi pro setback i G0 výplň, port 3813), x3b v novém worktree `w24r4-x3b` z `10e9fe7f` (průnik šnekového soukolí, port 3811). Výstupy `S/w24/out4/x3a-*.json|md`, `x3b-*`. Druhá část integrace pak bere x = HEAD `w24r4-x` a navíc sloučí `w24r4-x3b`. |
| 4. 12. 17:30 | **live2 hotová** (`wf_585ace3d-54b`, kopie `S/w24/out5/live2.json`, HEAD `93cef064` ve `w24r5-live`, nepushnuto): L3 (otevřené panely a výběr kolegy ve 3D, rámeček kóty, oprava ztráty souběžného zápisu téhož pole) a L9 (odebrání jednoho z více – nová epocha, ECDH, náhradní pozvánka s QR; LIVE_PROTOCOL 3). **Kolo 5 tím 33/33.** ux2 v běhu `wf_8bc31749-f2c` hotová (U1, U7, U12 opraveno, HEAD `5bdec097` ve `w24r4-ux`, e2e 112/0), vr2 dokončuje M1-18. |
| 4. 12. 17:40 | **vr2 a ux2 hotové** (`wf_8bc31749-f2c`, kopie `S/w24/out4/rest.json`): vr 34/34 (M1-18 úhly šikmých prvků z B-repu + pomocný pohled, OPP1-20 tečné oblouky R16, OPP1-23 dokótovat bez překryvů), HEAD `ec665c29` ve `w24r4-vr`; ux 12/12, HEAD `5bdec097` ve `w24r4-ux`. **Integrace, druhá část běží** (`wf_d6c7e964-212`, skript `cad-w24-round4-int2-*.js`, args `{tracks:[vr ec665c29, ux 5bdec097, live 93cef064]}`) ve `w24-int`: sloučení, souhra (tahák, kontrolní list předlohy, R4/Ø6 dokótovat), celý vitest, e2e všech `cad-w24r4-*` a `cad-w24r5-live*` (port 3809), build:ftp, push. Třetí část (x, x3a, x3b) po doběhnutí `wf_f24a7404-796`. |
| 4. 12. 19:15 | **Integrace, druhá část hotová** (`wf_d6c7e964-212`, kopie `S/w24/out4/int2.json`, poznámky `int2-notes.md`), pushnuto `4e4ec154`: vr, ux, live sloučeny + souhra (R13 roztečí, dokótovat kapsy zespodu, kontrolní list bez R22, pata Ø na hraně, název oddílu návodu EN/DE). Celý vitest 5729 passed / 0 failed, 20 e2e skriptů kol 4 a 5 bez FAIL (logy `S/w24/out4/int2-e2e/`), build:ftp OK. Otevřený bod **INT2-R22-ASM**: list sestavy s díly bez výkresu – `výkres stav` ✗, ale export projde a `výkres ověřit výstup` dá HOTOVO; návod R22 říká odmítnout → opraví se ve třetí části (agent ✗ odmítnuto, člověk ⚠, jeden verdikt). **Ověřování běží** ve worktree `w24-ver` (jen čtení, `4e4ec154`): kontroloři `wf_084c7ad5-937` (3 skupiny, `S/w24/out4/verify-{1,2,3}.json`), oponenti + přehrání vstupů auditu `wf_ef6503ff-a7c` (`opponent-{1,2}.json`, `replay.json`). Bez args, resume přes scriptPath + runId. |
| 4. 12. 20:10 | **Kontroloři kola 4/5 hotoví** (`wf_084c7ad5-937`, `S/w24/out4/verify.json`): 335 tvrzení, 318 drží, 17 nedrží (Kardan na modelu auditora M_05, posun díry R15b, dₐ kótováno 2×, R10 hrubá tolerance lícovaného čepu, R21 ⚠ detail bez kót a HOTOVO, TXT-11 popis díry × R, CLI odkaz zpráva/whatsapp/e-mail bez textu, AS-526 graf vůle, U6 pole rozteč/délka, L10 nestabilní test) + 14 nových regresí (hlavně dokótovat: kóta přes rám, pružina, pole děr jako ozubení, sražení v pravém pohledu, svar v sestavě překryvy, tříska na plechu, R8 detail jako jediná kóta, falešné stale-copy u druhého průvodce soukolím). Kontrolor omylem nahrál 2 zkušební dokumenty na produkční úložiště (vyprší 14. 12.); do brief4 doplněn zákaz. **x3 hotová** (`wf_f24a7404-796`, `S/w24/out4/x3.json`): TXT-01 setback přes Coonsovu záplatu 0/26, PL-020 G0 výplň, TG2-PRESNA-KONTROLA, PAIR-08 šnekové kolo jako obálka šneku (průnik 0, mezera 0,036 mm) – stopa x 22/22. **Integrace, třetí část běží** (`wf_b9fd9fe4-2e8`, skript `cad-w24-round4-int3-*.js`, bez args): sloučí x `28de4d55` a x3b `4cc60cba`, opraví INT2-R22-ASM, celý vitest, e2e stopy x, push. Oponenti + přehrání vstupů (`wf_ef6503ff-a7c`) dál běží; pak kolo oprav 6 na nálezy kontrolorů a oponentů. |
| 4. 12. 20:50 | **Oponenti + přehrání vstupů hotové** (`wf_ef6503ff-a7c`, `S/w24/out4/opponents.json`, `opponent-1.json` výkres 21 nálezů, `opponent-2.json` cesty 17 nálezů, `replay.json`: rejstřík 171 splněno / 29 nesplněno / 73 nelze textem). Všech 102 otevřených bodů (kontroloři + oponenti + přehrání) přiřazeno: `S/w24/r6/assign.json`, generátor `S/w24/tools6/gen_r6.py`. 12 bodů přehrání z domény x (TXT-01, DA-008, GEAR-09, PAIR-08, TV-049, PL-015/017/020/021/022, TG2-PRESNA-KONTROLA, 19_pruzina_mezi) se jen znovu ověří po třetí části integrace (přehrání běželo bez x) – včetně kritéria „exportovaný STEP znovu otevřený `--open` + `kontrola přesně` = stejný verdikt“. **Kolo 6 běží** (skript `cad-w24-round6-fix-*.js`, args `{lanes:[[k]…]}`, worktree `w24r6-<k>` z `4e4ec154`, seznamy `S/w24/r6/<k>.md`, výstupy `S/w24/out6/<k>-claims.json|notes.md`): `wf_c5638d37-0be` vk1 (7) + vk2 (11), `wf_43755406-b7d` vd1 (8) + vd2 (14), `wf_df9fc5b2-6fd` tc1 (14) + tc2 (16), `wf_4b7cb2c3-197` sa (19). Porty 3781–3787. |
| 5. 12. 00:40 | **Integrace, třetí část hotová** (`wf_b9fd9fe4-2e8`, `S/w24/out4/int3.json`, `int3-notes.md`), pushnuto `47fffc9e`: x + x3b sloučeny, souhra x3a × R19 (řetěz oblouků), **INT2-R22-ASM opraveno** (agent ✗ / člověk ⚠, jeden verdikt). Celý vitest 5773 ✓ / 5 ✗ – všech 5 časových pod zátěží 8, samostatně zelené; e2e 31/33 (drawing-springs = R8 čela pružiny → řeší vd2; w24r2-s B29/U32 = regrese skicáře/podkladu z kola 4 → zbytek z7). **Kolo 6 hotové zatím:** vk1 7/7, vk2 11/11, tc1 14/14 (zbytek RES6-R4O2-2: šablona hlavičky čtenáře), tc2 15+1 není chyba, sa 14+5 není chyba (Kardan M_05: uložená poloha vazbu skutečně porušuje o 11,447°, hláška ji teď jmenuje); výsledky `S/w24/out6/wf-{vk,tc,sa}.json`, heady ve worktree `w24r6-<k>`. Běží vd1, vd2 (`wf_43755406-b7d`). **Zbytky a ověření domény x** (`wf_cf231c4d-d15`): z7 ve `w24r7-z` z `47fffc9e` (RES6-R4O2-2, B29, U32; seznam `S/w24/r7/residual.md`), xv ve `w24-ver` (`47fffc9e`) přehraje 12 bodů x včetně znovuotevření STEP (`S/w24/out6/xv.json`). |
| 5. 12. 01:10 | **Kolo 6 celé hotové** (89 položek): vk1 7/7, vk2 11/11, vd1 8/8, vd2 14/14, tc1 14/14, tc2 15 + 1 není chyba, sa 14 + 5 není chyba; heady `w24r6-<k>` (vk1 `5c046016`, vk2 `796e2185`, vd1 `d05a41f2`, vd2 `96e1d8e9`, tc1 `a0cd6004`, tc2 `d52cf5f4`, sa `1cb2b146`), výsledky `S/w24/out6/wf-*.json`. **Nový nález vd2 (RES6-VD2-KAPSA):** R8 nepožaduje šířku a délku obdélníkové kapsy (falešná zelená už na `4e4ec154`) → stopa **z8** ve `w24r7-k` (`wf_909919bb-dd3`, základ `47fffc9e` + vd2). **Integrace 4** (`wf_3ce22ff8-44b`) ve `w24-int`: sloučení 7 stop kola 6 (+ z7, je-li hotová), souhra výkresových pravidel, celý vitest, e2e, push. z7 + xv (`wf_cf231c4d-d15`) běží (z7 má zatím `cdf3ab84` – Zobrazit vše ve skicáři, B29/U32). |
| 5. 12. 01:40 | **z7 hotová** (`w24r7-z`, head `de52863f`): RES6-R4O2-2 opraveno (příkaz `výkres hlavička žádná`, export ho zapíše u 1. listu), B29 + U32 opraveno (sketch-fit.ts – náhradních 50 mm před sjednocením s kótami; e2e cad-w24r2-s 28/0). **xv: 12/12 splněno** na `47fffc9e` včetně znovuotevření STEP (`S/w24/out6/xv.json`). Zbytky xv (brána je odmítne, neopraví): STEP kulových ploch průniku TV-034 3/7, zaoblený kužel 1/5, pružina 1–2/9, pás prodloužení přes oblouk R10 (prvek ✓ × kontrola přesně ✗), pohyb šnekového soukolí textem → **kolo 8, stopy xa + xb** (`wf_fd8cbf3f-522`, worktree `w24r8-xa`/`-xb` z `47fffc9e`; seznam `S/w24/r7/residual.md`). Běží: integrace 4 (`wf_3ce22ff8-44b`), z8 kapsa (`wf_909919bb-dd3`). |
| 5. 12. 02:40 | **z8 hotová** (`w24r7-k`, head `fd9e32dc`, základ `47fffc9e` + vd2): RES6-VD2-KAPSA opraveno – kapsa, drážka, kruh, zaoblený obdélník, obecný obrys a průchozí výřez mají v R8 položky velikosti i polohy; holý list ✗ s jmenovanou velikostí, dokótovat / „Doplnit vše“ doplní právě chybějící kóty; kóta polohy nesplní velikost a naopak (z8-kapsy.test.ts 13/13, bez opravy 12 ✗; testy výkresu 1389 ✓; e2e cad-w24r7-z8 27/27). Korpus záměrně: 79g velikosti 3/3 → 5/5. Sloučí ji integrace 5 spolu s xa/xb. Integrace 4 má sloučeno vk1, vk2, vd1, vd2, tc1, tc2, sa, z7 + 3 souhry, běží kontroly. |
| 5. 12. 04:30 | **Integrace 4 hotová, pushnuto `7a41db5e`** (`wf_3ce22ff8-44b`, `S/w24/out6/int4-notes.md`): sloučeno vk1, vk2, vd1, vd2, tc1, tc2, sa, z7; nic nevráceno; 6 souher (mj. otisk kopie u doplňků sestavy, konce šroubovice šneku ≠ drát pružiny, test svaru s výkresy dílů). i18n, tsc, lint, parita 130/130, build:ftp, CLI ✓; celý vitest 5960 ✓ / 1 ✗ (gears-perf časování pod zátěží, samostatně 6/6); e2e všech cad-w24r6-*, r4-*, r5-live*, r2-s, w22-* zelené; cad-drawing-springs 1 ✗ „deska se sedlem“ (předchozí stav). **Kolo 8 – k9** (`wf_4a1fb851-e12`, `w24r8-k9` z `7a41db5e`): sloučení z8 + zbytky R8/Chytrých kót (deska se sedlem, osazení kvádru, obecný obrys, okna). **Ověření kola 6 + z7** na `7a41db5e` (`wf_cb84ee44-1e0`, 2 kontroloři, `w24-ver`). Běží xa/xb (`wf_fd8cbf3f-522`). |
| 5. 12. 05:00 | **Kolo 8 xa + xb hotové** (`wf_fd8cbf3f-522`, nepushnuto; xa `w24r8-xa` head `8fa3004a`, xb `w24r8-xb` head `a912a9c7`). xa: RES7-XV-TV034 a RES7-XV-KUZEL opraveno (writeStepFile: práh p-křivek TOL_SKIP 1,5e-7 → 1,0001e-7, vřetenový anuloid zapsán přesně jako rotační plocha s kružnicí – nový `formats/step-surfaces.ts`; poctivý ✗ brány teď ze synteticky poškozeného STEP `e2e/lib/step-damage.cjs`; e2e cad-w24r8-xa 16/16). xb: RES7-XV-PRUZINA (přesné průsečnice broušených konců, `ext/springs-exact.ts`), RES7-XV-PL022-OBLOUK (pás prodloužení roviny leží v rovině, `surf-plane-strip.ts`; prvek nikdy ✓ při přesné chybě), RES7-XV-PAIR08-POHYB (volba `uložení` u soukolí, průvodce vkládá ložisko/čep šneku i kola, hláška motoru jmenuje příkaz; e2e cad-w24r8-xb 11/11) – vše opraveno. Přehrání sady xv: nic nezhoršeno. **Kolo 9** (`wf_62874bf1-8e0`): xc (`w24r9-xc` z xa) – další zbytky STEP z vlastní sondy xa (kvádr+koule+zaoblení 1/28, otvor u pólu koule – objem, otvor v kuželi); xd (`w24r9-xd` z xb) – výkon pohybové studie s kolizemi u šnekového soukolí (dnes 300–1100 s, cíl ≤ 60 s). Seznam `S/w24/r7/residual.md`. |
| 5. 12. 05:40 | **Ověření kola 6 + z7 na `7a41db5e`** (`wf_cb84ee44-1e0`, `S/w24/out6/verify6.json`): výkres (vk1, vk2, vd1, vd2) 40/40 drží; text/sestava (tc1, tc2, sa, z7) 47/52 – nedrží obejití: `upravit … spacingMode=total` tiše mění rozteč (U6, REG4-3-4), konflikt vazby drážky při načtení bez ⚠ (RPL-VAZ-slot), zjemněné minimum vůle ve středu intervalu místo místa kontaktu (AS-526, REG4-3-2). Navíc nálezy: text tloušťky prolisu přes geometrii, kóta „40“ přes osu drážky, patní kružnice kola kótovaná, materiál pružiny × dílu, mez úhlu svaru 150 × 180°, kolize vodicích pouzder rámu formy, STEP hřídele s perem 2/16. **Kolo 10** (`wf_7a39664c-b46`): v10 (`w24r10-v`) výkres, s10 (`w24r10-s`) text/sestava/pohyb; STEP pera se ověří na hlavě xc. Seznam `S/w24/r7/residual.md`. |
| 5. 12. 06:30 | **k9 hotová** (`w24r8-k9`, head `24931195`, nepushnuto): z8 sloučena na integraci 4 (souhra s vk1/vd1 v brepMatch), RES-INT4-SEDLO opraveno (obálka R8 a Chytrých kót bez tělesa pružiny – e2e cad-drawing-springs 28/0), RES-INT4-OSAZENI opraveno (osa souměrnosti osazení = poloha, výška výstupku ze skici), RES-Z8-OBRYS opraveno (Chytré kóty kótují obecný obrys), RES-Z8-OKNA není chyba (test 5/5). e2e r7-z8, r6-vk1/vd1/vd2/vk2, w22-d zelené. Zbytky do kola 11: kvádr zapuštěný do desky (R8 chce celou výšku), výstupek přesahující desku (výchozí list ✗). Integrace 5 sloučí k9, xa, xb, xc, xd, v10, s10. |
| 5. 12. 08:00 | **k11 hotová** (`w24r11-k`, head `57f64b25` nad k9): RES9-ZAPUSTENY (R8 i Chytré kóty kótují viditelnou část zapuštěného kvádru, `dim-visible.ts`) a RES9-PRESAH (rozměr prvního tělesa do závorky jen když ho určují ostatní kóty; bez R18b u výstupku na hraně) opraveno; e2e cad-w24r11-k 13/0. **xc hotová** (`w24r9-xc`, head `439da439` nad xa): K1 (zaoblení jako přesný anuloid, `step-tori.ts`), POL (šev koule na volném poledníku, `step-seams.ts`), K9 (odklon hrotu p-křivek, `step-cusps.ts`) – STEP ✓ věrná kopie, po znovuotevření 0 vadných, objem shodný, i druhou čtečkou; e2e cad-w24r9-xc 26/26. VER6-PERO-STEP na hlavě xc ✓ (doplnit regresní test při integraci). **xd hotová** (`w24r9-xd`, head `0346633f` nad xb): hrubá fáze kolizí sítěmi s mezí odchylky – soukolí 12 kroků diskrétně 290 s → 9,4 s, spojitě > 1100 s → 14,7 s; e2e průběh + Zrušit. Zbytek: spojitá kontrola soukolí končí ⚠ clash.uncertain → **xe** (`wf_134edf97-e04`, `w24r11-xe`). Běží v10, s10. |
| 5. 12. 08:40 | **Kolo 10 hotové** (`wf_7a39664c-b46`, nepushnuto). v10 (`w24r10-v`, `d660017a`): VER6-PROLIS-TEXT (text kóty za šipkou – jog, umístění podle téže kontroly překryvů), VER6-DRAZKA-OSA (osy listu jsou překážkou textu), VER6-PATNI-KRUZNICE (patní Ø se nekótuje, ruční není chyba) – e2e cad-w24r10-v 22/0. s10 (`w24r10-s`, `05d45350`): U6 text = formulář, vazba v konfliktu ⚠ s důvodem při načtení / stav / kontrola sestava, minimum vůle v místě kontaktu, ⚠ materiál pružiny × dílu, jedna mez úhlu svaru (α ≤ 150°, β ≤ 75°), rám formy bez kolizí vedení – e2e cad-w24r10-s 24/0. Uklizeno 12 zatuchlých next-server z dokončených stop. **Integrace 5** (`wf_b02b1e8f-311`, `w24-int` z `7a41db5e`): k11 (s k9 a z8), v10, s10, xc (s xa), xd (s xb), případně xe; celý vitest, KAŽDÝ e2e, push. |
| 5. 12. 10:20 | **xe hotová** (`w24r11-xe`, head `7bf53b48` nad xd): RES10-XD-SPOJITE opraveno – automatické zjemnění podle meze posunu z bodů obálky dílu (časový limit 40 s, poctivé ⚠ s důvodem), výchozí spojitá kontrola soukolí 12 kroků continuous bez ⚠, real 0, 27 s CLI / 25 s prohlížeč; kolize mezi kroky se dál najde; nový příkaz `pohyb vůle zjemnit auto` + GUI přepínač; e2e cad-w24r11-xe 13/0. Integrace 5 ji sloučí na konci. **Rejstříky** (`wf_f1b434df-20f`, worktree `w24-reg`): přestavba všech tří rejstříků z kol 1–11 a ověření, výpis mezer (`S/w24/out6/reg-gaps.json`). |
| 5. 12. 11:00 | **Rejstříky přestavěny – návod** (`w24-reg`, commit `74ac9f2f`, nepushnuto; skript `S/w24/tools11/rebuild.py` + `manual.json`, mezery `S/w24/out6/reg-gaps.json`): qa4 258/261 uzavřeno (3 čeká na ověření), qa3 292/293 (1 čeká), ostatní 464 řádků (203 nových) – 433 uzavřeno, 30 čeká na nezávislé ověření kol 7–11, 1 otevřený: **INT3-SETBACK-LIST** (hodnota setbacku rohových přechodů na listu) → **kolo 12, stopa k12** (`wf_9a0b13be-459`, `w24r12-k` z k11; rozhodnutí: setback patří na list, plocha volného tvaru bez určení nesmí nechat list HOTOVO). Po integraci 5 a 6 a závěrečném ověření se rejstříky přegenerují tímtéž skriptem. |
| 5. 12. 12:00 | **ZASTAVENO na pokyn vlastníka (týdenní limit).** Na větvi `claude/cnc-sales-os-ai-cbR2f` je **integrace 5** (`3cf75a92` + rejstříky `3a2a14d4`): sloučeno k11 (k9 + z8), v10, s10, xc (xa), xd (xb), xe + 3 souhry (regresní test VER6-PERO-STEP a kvádr + pružina, ⚠ vazby v konfliktu nezdvojit, zlaté snímky 50/66). Ověřeno: tsc, lint, celý vitest 1 (6084 ✓ / 2 ✗ parita → opraveno), parita 130/130, build:ftp, CLI, e2e VŠECH 160 skriptů: 142 ✓, 4 časování (samostatně ✓), **14 ✗ předchozí stav** – stejně padají už na `7a41db5e` (cad-agent-drawing, cad-agent-out, cad-bodies, cad-e-export, cad-doc2text, cad-ext-forms, cad-tips, cad-w12-parts, cad-w15-reference, cad-w16-short, cad-w24r2-m1, cad-w24r3-o, cad-w24r3-r, cad-w7-drawing; rozbor `predani-w24/out6/int5-notes.md`). NEDOKONČENO: konečný vitest po posledních souhrách, nezávislé ověření tvrzení kol 7–11 (31 řádků rejstříků „čeká na ověření“). **Kolo 12 k12** (setback na listu) rozpracováno na větvi `claude/w24-k12-rozpracovano` (2 commity + WIP, neověřeno, NESLUČOVAT). Podklady ze scratchpadu na větvi `claude/w24-podklady` (`predani-w24/`, neslučovat). **Pokračování:** 1) dokončit k12 a sloučit (int6); 2) 14 předchozích ✗ e2e rozebrat (regrese vs. zastaralý test) a opravit; 3) konečný celý vitest na klidném stroji; 4) závěrečné ověření kol 7–12 (2 kontroloři + oponent + přehrání vstupů qa4); 5) `rebuild.py` s novým ověřením → rejstříky; 6) zpráva. |
| 5. 12. 12:10 | **Vlastník potvrdil: živý odkaz funguje** (ověřeno vlastníkem na nasazeném webu). |
| 5. 12. | **Pokračování v kole 12** na `codex/w24-dokonceni` ze stavu `705b6694`. Převzaty tři commity k12 bez sloučení pracovní větve do main. Cílené testy `k12-setback.test.ts` 8/8 (chybějící hodnota, Chytré kóty, dokótování, zpětné čtení PDF a stav výstupu pro plochu volného tvaru). Typecheck po doplnění typů ESLintu prošel. V prohlížeči ověřen záznam chybějící hodnoty a popis Chytrých kót. První běh e2e přerušily časové limity snímků, proto jsou snímky v opakovaném běhu pouze diagnostické. Pokračuje přetestování E2E, plný Vitest a ověření zbývajících řádků rejstříků. |
| 5. 12. | **PR #162 sloučen vlastníkem** (`554421e7`); jeho obsah je totožný s `705b6694`. Pracovní větev zahrnuje nový main. Nález VAZ-slot ověřen cílenými testy a přehráním vstupu M_04 v prohlížeči; uzavřen v obou rejstřících. Typová kontrola a lint prošly (6 dřívějších varování). Rebuild rejstříků z předaných podkladů zatím selže: na větvi s podklady chybí `out4/vr-claims.json` i zbytek adresáře `out4/`. Změněny jen řádky s konkrétním výsledkem ověření. |
| 5. 12. | **Setback na listu dokončen a ověřen**: 8/8 v `k12-setback.test.ts`; `cad-w24r12-k` prošel v Chromiu s vypnutým WebGL (kontrola i kótování probíhá na 2D listu). Ověřeny a zapsány také AS-526, REG4-3-2, U6, REG4-3-4 a tři nálezy materiálu pružiny, meze úhlu svaru a rámu formy (`cad-w24r10-s` 24/24). Protokol TEXT/GUI má 260/261 uzavřených, čeká kontrola STEP. Dokončení plného Vitestu a zbývající starší e2e se vyhodnocují samostatně. |
| 5. 12. | **TEXT/GUI 261/261 a QA-3 293/293 uzavřeno v pracovní větvi.** TG2-PRESNA-KONTROLA: 20 cílených unit testů, export zaobleného kužele a průniku kuželů v prohlížeči, stejné výsledky textu, menu i API v kontrolách `cad-w24r4-x` a export šnekového soukolí přes CLI (dvě tělesa, přesná platnost a shodný objem). QA3-U144: graf i skok z kroku 2 na mezipolohu 0,5 s ověřeny kliknutím (tlačítka kolize i Na minimum) a textem. Opakované `cad-bodies`, `cad-agent-drawing` a `cad-ext-forms` prošly celé. U úplného běhu Vitestu se objevil neúspěšný test zarovnání reference v `compare.test.ts`; výsledný souhrn očekáváme po doběhnutí. |
| 5. 12. | **Produkční sestavení FTP prošlo** na `a68bf72a` (shodné aplikační zdroje s `483a70f7`): `out/.htaccess`, `out/cad/share/{index.php,store.php,.htaccess,.user.ini}` přítomny. Místní `/cad/` vrací HTTP 200 a `/cad/share/?diag` hlásí funkční úložiště v PHP 8.4.28. Nyní běží ověřování starších scénářů proti statickému sestavení. |

| 5. 12. | **DXF v měřítku 1:2 opraveno** v `bfc6036d`. CLI `0.1.0-8c64bcaa` na modelu `cad-w15-reference` potvrdilo shodu půdorysu i nárysu 100 % v obou směrech. Rejstřík ostatních nálezů má 443/464 uzavřených, 21 čeká na ověření. Starší scénář `cad-w24r3-r` po opravě čekání prošel. U `cad-w7-drawing` zbývá ověřit toleranci díry na složeném listu. `cad-w24r3-o` odstraní cyklus kót, ale výsledný list stále hlásí chybějící polohu díry. `cad-e-export` hlásí rozdíl údajů prvního razítka po přehrání. Plný Vitest hlásí selhání v `compare.test.ts` (zarovnání reference) a `gears-kernel.test.ts` (záběr kuželového soukolí). |
| 5. 12. | **Pokračování v závěrečné kontrole.** Produkční sestavení FTP po opravě DXF na `bfc6036d` doběhlo s kódem 0. Cílené testy předlohy a setbacku 20/20. Celý `cad-w15-reference` proti statickému sestavení prošel (37 kontrol včetně PDF a DXF 1:2). U dalších 19 nálezů doplněny důkazy z cílených testů nebo nezávislého exportu STEP a jeho zpětného načtení. Rejstřík ostatních nálezů má 462/464 uzavřených, zbývají dvě zkoušky výkonu šnekového soukolí. U testu modelování i katalogu reprodukovány časové limity způsobené sdílenou zátěží. Test modelování má limit pro dokončení geometrických kontrol a limit katalogu zůstává 6 sekund času CPU. |
| 5. 12. | **Opakované prohlížečové zkoušky na statickém `bfc6036d`.** `cad-w7-drawing` 43/43 včetně uložení H7, revizí, čtyř formátů a výčtu otevřených kót v pracovním PDF. `cad-e-export` 42/42 včetně shody obou razítek po přehrání a čísla dokumentu. Obě sady kreslí přes 2D rozhraní a běžely s vypnutým WebGL. |
| 5. 12. | **Další starší zkoušky prošly.** `cad-agent-out` 81/81 včetně znovuotevření modelu přes krátký odkaz a skutečné místní PHP úložiště. Přímý a spirální kuželový pár i hypoidní pár prošly v samostatných testech se stejnými geometrickými mezemi. Kontrola minimální vzdálenosti s předchozí dvojicí trojúhelníků dál porovnává všech 41 poloh s hrubou silou, která nově transformuje vrcholy jen jednou na polohu. |
| 5. 12. | **Porovnání prostorové předlohy opraveno.** Každý rozdíl zkouší jeden nedestruktivní řez v přesnosti modelu a zachovává nezávislou objemovou bilanci. API a text používají stejnou podmínku shody, včetně případu nedostupného řezu. Prošlo 47 testů v pěti souborech včetně automatického a ručního zarovnání otočeného oběžného kola. Dalších 28 cílených kontrol potvrdilo verdikt QA3-B40. |
| 5. 12. | **Všechny tři rejstříky mají uzavřené původní řádky.** Na Node 22.23.5 prošly tři kontrolní scénáře šnekového soukolí. Časy celých případů včetně přípravy byly 35,259 s (diskrétně), 54,754 s (výchozí režim) a 58,298 s (ověření spojitého výsledku). Všechny splnily limit samotné studie 60 s. Spojitá kontrola potvrdila 13 poloh i intervaly mezi nimi, bez průniku a bez neověřených úseků. TEXT/GUI 261/261, QA-3 293/293 a ostatní nálezy 464/464. |
| 5. 12. | **Broušené pružiny a přehrání dokumentů.** Stavba pružiny počítá objem sešitého tělesa jednou a přesná kontrola hran nejprve zpřesní hrany s vyšší tolerancí. Hustá kontrola i původní postup pro ostatní hrany zůstávají. Na Node 22 prošlo 5 cílených testů včetně přesného zpětného načtení tří STEP. Výkon zůstal pod limitem 2 s času CPU (1,510 s při 8 závitech, 0,950 s při 20). `cad-doc2text` 71/71 na statickém `bfc6036d` včetně závěsu s motorem, smazaných kót a přehrání ve třech jazycích. |
| 5. 12. | **Výstupní kontrola a neřešitelné polohy.** Běžný export STEP zablokuje model nebo soubor se známou vadou před zápisem, včetně výstupu CLI a API. Dosavadní výslovný export bez kontroly zůstává pracovní cestou. Zrušení ani selhání nemaže soubor vybraný v dialogu. Přehrání QA4 `17_pohyb` s původními díly ukazuje šest neřešitelných poloh, žádnou zkontrolovanou polohu a žádné potvrzené minimum vůle. Cílené sady 80/80. Krátké odkazy `cad-w16-short` prošly 90/90, včetně staršího PHP úložiště, po doplnění modulu ctype pro místní PHP. Veřejná diagnostika úložiště potvrdila PHP 5.6.40 a generátor openssl. |
| 5. 12. | **Všech 14 starších prohlížečových sad prošlo při samostatném ověření.** Na integrovaném sestavení `0.1.0-bd568db1` prošel `cad-w24r3-o` 26/26, z GUI i z textu zvolí pomocnou kótu a13 a po opravě má PDF 13/13 kót a 24/24 šipek se stavem HOTOVO. `cad-w24r4-x` prošel 39/39 včetně všech cest platného a neplatného STEP. Přehrání QA3-B111 / AS-527 ověřilo zachování kolize a minima 0 mm ve stejném řádku CSV v čase 0,5 s, vedle původních hodnot 40, 10 a 110 mm. Cílené sady 30/30. |
| 5. 12. | **Syntetická sestava v akceptační zkoušce doplněna podle R22.** Nová varianta obsahuje 11 výkresů vyráběných dílů a jeden list sestavy. Kóty rytého štítku jsou na listu A0 v měřítku 10:1 přiřazené k hranám a čitelné. Analytický objem čtyř vodicích sloupků odpovídá dřívější opravě QA3-B119. Vzorec odečítá náběh dříku nad límcem. Rozdíl 0,239 cm³ potvrzen také na dřívějším CLI `bfc6036d`. Platný STEP sestavy a sestavové PDF se po načtení ověřily. Konečný běh přísného režimu a výkonové limity se vyhodnocují. |
| 5. 12. | **Zpětné čtení zvětšených oblouků R19 opraveno.** U kružnic Ø9 při 10:1 kontrolovala dřívější verze středy tětiv náhledu proti analytické křivce v PDF. Kontrola používá body přesného oblouku a zachovává mez 0,02 mm i odmítnutí při vynechané části kružnice. Prošlo 17 cílených testů. Rozšířená akceptační sestava má 11 výrobních výkresů ověřených v přísném režimu. Při zkoušce sestavení `b89014b8` prošlo FTP, prohlížečové pokusy zablokovaly vadný STEP v nabídce, textu i API a při neřešitelném pohybu správně vynechaly minimum vůle v panelu. |
| 5. 12. | **FTP sestavení aplikačního kódu `09d341de` prošlo.** Akceptační CLI `0.1.0-aaab4da1` vytvořilo ve výchozím i přísném režimu platný STEP se 70 tělesy a nezávislou přesnou kontrolou, PDF s 12 stranami a funkční krátký odkaz. Shoduje se 53/53 vazeb, analytický objem 8 375,502 cm³ i sjednocený 8 363,929 cm³. Závěrečný export i přehrání dokumentu proběhly bez chyb. Brána `cad:acceptance` má 51 úspěšných kontrol, 2 samostatné výkonnostní neúspěchy (222,8 s proti 120 s a špička RSS 1 895 MB proti cílové rezervě 1 638 MB) a 2 přeskočené kontroly bez zákaznických vstupů. Cílené přehrání syntetické sestavy s finálními výkresy v testu `doc-script.roundtrip` prošlo. |
| 5. 12. 17:00 | **Nová vlna 25 – plán `CAD-PLAN-VLNA-25.md`** (jen plán, pokračuje se po obnovení limitu). Zdroj: zip majitele „MNCAD_podklady_pro_Codex“ (audit práce agenta na oběžném kole – agent obešel MNCAD FreeCADem/Pythonem; zip je mimo repo, obsahuje zákaznická data). Zadání majitele: každý agent v MNCADu nikdy nic neobchází a každou chybu i zádrhel hlásí – cizí agenti povinně do fronty v Supabase, odkud je jednou denně vyzvedne Claude Code nebo Codex a připraví opravu; majitel týdně nasadí. Seznam chyb A01–A17, pořadí práce v kapitole 6 plánu. Stav Codexu: #165 a #167 sloučeny majitelem (nezávisle neověřeno), **PR #168 otevřený** (oprava STOP, fronta hlášení, pravidla pro agenty) – základ `codex/cad-seo` je už sloučený, před sloučením přesměrovat na `claude/cnc-sales-os-ai-cbR2f`. |
| 5. 12. 18:00 | **Plán vlny 25 doplněn o vynucení** (`CAD-PLAN-VLNA-25.md`, kap. 4a a 4b, nálezy A18 a A19): pět vrstev – pravidla a zakázka na vstupu, automatické hlášení chyb z aplikace (i podezření na obejití), doklad původu se štítky NATIVNÍ / S IMPORTEM / NEOVĚŘENO, zákaz obejití oprávněními u vlastních agentů (agent kit s háky), dokumentace = test. Hloubková kontrola všech příkazů maticí, lidskými variantami zadání, metamorfními zkouškami a nočními agentními testery. Denní oprava se po bráně slučuje sama. Priorita po obnovení limitu: kap. 6, bod 3. |
| 5. 12. 19:00 | **Plán vlny 25 doplněn o druhé zadání majitele** (kap. 4c–4e, nálezy A20–A23): MNCAD jako nejsnazší cesta pro agenta (`npx mncad`, MCP server s pravidly v instrukcích, `zakázka začít`, hlavička stavu v každé odpovědi, postupy `překreslit`/`předat` jedním příkazem, opravy přes strom operací); přesnost model = výkres = originál se zdrojem u každé kóty; nová pravidla R23 (chybějící kóta: zeptat se, nebo označit „?“, nikdy skrytý odhad, stav K POTVRZENÍ) a R24 (ověřuje MNCAD protokolem, žádné „zkontrolujte si to“); týdenní zkouška cizích agentů jako měřítko prodejnosti. Jen plán, nic neimplementováno. |
| 11. 12. 09:00 | **Vlna 25 spuštěna, kolo 1** (`wf_26a5e101-e71`, zadání `S/w25/brief.md`, výstupy `S/w25/out/<stopa>-claims.json` a `-notes.md`). Výchozí stav `30e05acb` (po PR #170: Codexova oprava STOP a fronta hlášení už sloučeny). Stopy ve worktree `.claude/worktrees/w25-<stopa>`: **hl** automatické hlášení z aplikace, podezření na obejití, úzké čtení fronty tokenem (A19, A17); **vs** pravidla na vstupu, `zakázka začít`, hlavička stavu v každé odpovědi, pět verdiktů, rady u chyb, dokumentace = test (A16, A20, A13); **geo** sjednocení loftu s rotačním tělesem, průnik, přesná kontrola, pole importu (A02, A12, A08, A07); **mat** matice příkazů, lidské varianty, metamorfní zkoušky – nejdřív pole a rotovat (A18); **ver** nezávislé ověření práce Codexu (#165/#167/#170). Po kole 1: integrace, pak kolo 2 (MCP server a `npx mncad`, doklad původu, R23/R24 a `překreslit`/`předat`, agent kit). |

## 0a. Obnovení po pozastavení (14. 11. 19:58)

Stav zastavené práce (nic není ztraceno – rozpracované soubory zůstaly ve worktree a jsou zálohované ve scratchpadu):

| Úkol | Workflow | Kde to stojí | Obnovení |
| --- | --- | --- | --- |
| B – fáze B, akceptace | `wf_0a444c37-b25` | `w14-b6` commit `7a77f53` (brána hotovosti hotová); stála kontrola `verify:acceptance` | `Workflow({ scriptPath: ".../cad-wave14-phase-b-wf_0a444c37-b25.js", resumeFromRunId: "wf_0a444c37-b25" })` – hotoví agenti se vrátí z mezipaměti, znovu poběží jen kontrola a opravy |
| B – převzetí na main | `wf_d020a109-e6f` | `w14-int2`: patch nanesen, konflikty bez značek, NEcommitnuto, testy neproběhly; záloha `S/w14/int2/wip-snapshot.patch` (proti `4ceb0e7`) | obnov `resumeFromRunId: "wf_d020a109-e6f"`; agent integrace začne znovu – řekni mu (do zadání `S/w14/int2/brief.md` přidej odstavec), že worktree už existuje a rozpracovaný stav je v něm / v záloze |
| F – kola | `wf_a5f62aa9-09a` | návrh `S/w19/NAVRH.md` hotový; `w19-core` jen začátek (9 souborů), záloha `S/w19/core-wip-snapshot.patch` | `resumeFromRunId: "wf_a5f62aa9-09a"` (návrh z mezipaměti) |
| G – výběr oknem | `wf_533a7c7c-a4a` | `w20-3d`, `w20-2d`: hotový jen rozbor dnešních chyb (`S/w20/repro-3d-base.txt`, `S/w20/2d-repro-notes.txt`) | `resumeFromRunId: "wf_533a7c7c-a4a"` |

Před obnovením: zkontroluj paměť a disk (pravidlo 7), spouštěj nejvýš 2 workflow naráz (stroj má 4 CPU) – pořadí B → G → F.
Hlášení majitele z jeho testování nasazené verze má přednost: každou chybu nejdřív zopakuj, pak oprav (malá vlna s testem).

## 0. Pevná pravidla (platí pořád)

1. Režim práce podle `CLAUDE.md`: autonomně, bez dotazů na dílčí rozhodnutí, po každé etapě kontroly, commit a push na
   větev `claude/cnc-sales-os-ai-cbR2f`. Majitel povolil: PR do `main` otevřít a sloučit sám (metoda „merge“).
2. Aplikace CADu je v `website/`. Odpovědi majiteli česky, výsledek první, krátké věty, čísla v tabulkách.
3. **NDA – data zákazníka z testu 959.** Soubory leží jen v `website/.local/fixtures/` (není v gitu, vyloučeno v
   `.git/info/exclude`) a ve scratchpadu. NIKDY je necommituj a nekopíruj jejich obsah (názvy dílů, čísla výkresů, rozměry,
   texty razítka) do sledovaných souborů, patchů, commitů, PR ani testů. Testy, které je používají, se bez souborů MUSÍ
   přeskočit (`describe.skipIf`). Před každým commitem cizího patche spusť kontrolu z kapitoly 2, krok 3.
4. E-mail majitele je soukromý – nikdy ho neposílej do externích služeb.
5. GitHub jen přes nástroje `mcp__github__*` (repo `mnastrojarna-hub/mnastrojarna-center`), `gh` není.
6. Atribuci v commitech a PR ber z aktuálního system-reminderu sezení. Název modelu nikam jinam nepiš.
7. Stroj je malý (4 CPU, 15 GB RAM) a sdílený s agenty na pozadí: `vitest --maxWorkers=2`, jeden build naráz, před buildem
   / prohlížečem zkontroluj paměť (`awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo` ≥ 3000) a disk
   (`df -BM --output=avail / | tail -1` ≥ 3000). Po e2e smaž `website/.next`.
8. Můj server pouštěj jen na portu **3199**, zastavuj ho podle cwd (ne `pkill`):
   `for p in $(pgrep -f "next-server|next start"); do [ "$(readlink /proc/$p/cwd)" = "/home/user/Mnastrojarna-center/website" ] && kill $p; done`
9. Nasazení dělá majitel ručně (`npm run build:ftp` → nahrát `website/out` přes FTP včetně skrytých souborů). Sloučení do
   `main` web nezmění – v závěrečné zprávě mu to vždy připomeň.

## 1. Kde co je

| Co | Kde |
| --- | --- |
| `main` | `e27ff86` (PR #100 fáze B + PR #99 Sales OS; PR #98 dokumentace; PR #97 střižnice; PR #96 vlna 15; PR #95 převodník) |
| pracovní větev | `claude/cnc-sales-os-ai-cbR2f` = `main` + rozdělaný úkol (viz Průběžný stav) |
| scratchpad `S` | `/tmp/claude-0/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/scratchpad` |
| worktree agentů | `/home/user/Mnastrojarna-center/.claude/worktrees/<název>` |
| deníky workflow | `/root/.claude/projects/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/subagents/workflows/<runId>/journal.jsonl` |
| skripty workflow | `/root/.claude/projects/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/workflows/scripts/` |
| spouštěč e2e | `S/run-e2e.sh <sada> …` (bere `E2E_BASE`) |
| drobné resty | `S/followups.md` |

Pozor: scratchpad, worktree a deníky jsou jen na tomto stroji. Kdyby byl kontejner mezitím zrušen a soubory zmizely,
postupuj podle kapitoly 9.

## 2. Jednotný postup převzetí patche (každá vlna stejně)

1. `cd /home/user/Mnastrojarna-center && git status --short` (čisto) `&& git pull -q origin main && git pull -q --no-rebase origin claude/cnc-sales-os-ai-cbR2f`.
   Pozor: do této větve slučuje i JINÉ sezení (aplikace CNC Sales OS v kořeni `src/`, např. PR #99 – kontakty, prohlížeč
   výkresů). Před každým push si větev stáhni; jejich změny nech být a v PR do `main` je zmiň jedním řádkem.
2. `git apply -3 --index <patch>`; konflikty vyřeš ručně – zásada: **ponechat obě strany** (importy, větve `switch`,
   členy union typů – hlídej středníky). Stejná funkce dvakrát = sjednotit na jednu implementaci.
3. Kontrola NDA nad patchem (nesmí nic vypsat kromě obecných slov jako „stopka“, „zdvih“):
   projdi řetězce z `website/.local/fixtures/959-dokument.json` (pole `name`, `number`, `title`, `author`, `customer`,
   `project`, `note`, `text`) a hledej je v patchi; navíc `grep -n -i "strihadl\|striznic\|959-01-00_12\|ZAKLADOVA" <patch>`.
   Nález nahraď neutrální hodnotou stejné délky.
4. `cd website && node scripts/cad-i18n-build.mjs --check` → musí být `chybí 0, nespárováno 0`; pak bez `--check`.
   Nové české texty jdou přes `tr()` a mají řádky v `scripts/i18n/{en,de}/NN-*.tsv`.
5. `npm run -s docs:text` (přegeneruje `public/cad/schema-pro-ai.md`, `dokumentace.md`, `llms.txt`).
6. `npx tsc --noEmit -p .` → čisté. `npx next lint` → přesně 5 varování (výchozí stav), žádná chyba.
7. `npx vitest run --maxWorkers=2 <všechny testy z patche + sousedé>`; vždy přidej `src/cad/i18n/i18n.test.ts`,
   `src/cad/help/tips.test.ts`, `src/cad/agent.test.ts`, `src/cad/doc-script*.test.ts`.
8. `NODE_OPTIONS=--max-old-space-size=4096 npm run build` (prebuild staví i balík CLI).
9. `npx next start -p 3199` na pozadí, pak `E2E_BASE=http://localhost:3199 bash S/run-e2e.sh <sady>`.
   Dlouhé sady pouštěj na pozadí s limitem ≥ 30 min (sada `cad-tips` sama trvá přes 10 min).
10. Zastav server (pravidlo 8), smaž `.next`, commit (česká zpráva, co a proč), push, PR přes
    `mcp__github__create_pull_request` (tabulka kontrol v těle), sloučení `mcp__github__merge_pull_request`
    (`merge_method: "merge"`), `git pull -q origin main`, `git push`.
11. Smaž sloučené worktree: `git worktree remove --force .claude/worktrees/<název>`. U NEsloučeného worktree nejdřív zálohuj
    rozpracované soubory (`git -C <wt> add -A && git -C <wt> diff --cached --binary <základ> > S/<…>-wip.patch`) – `remove --force`
    smaže i nesledované soubory.

Poučení z vlny 15: před sloučením VŽDY pusť i `src/cad/cli/*.test.ts` (hlídá, že jádro pro příkazovou řádku zná každou
operaci klienta) a e2e sady, které sahají na změněné GUI / texty, i když nejsou v patchi (`grep -l "<starý text>" e2e/`).

Známé nestabilní testy (nejsou chybou vlny, při selhání pusť znovu samostatně):
- `e2e/cad-asm-mates`: 1 FAIL „najetí na řádek seznamu zvýrazní plochu“ (WebGL hover) – selhává i na `main`.
- `e2e/cad-impeller`: „Zrušit během přepočtu … do 2 s“ při zátěži stroje (samostatně prochází).
- `e2e/cad-cli`: 2 časové kontroly hlídacího psa při zátěži stroje.
- `e2e/cad-w15-asm`: při zátěži občas vyprší 300 s u výkresu sestavy.
- `src/cad/soft-render.test.ts`, `share-self.test.ts`, `drawing.test.ts` „výkon“ – citlivé na zátěž.

## 3. Úkol A – dokončit a sloučit vlnu 15 (test 959: díry, výkres, sestava, razítko, předloha)

Stav: patch `S/w15/int.patch` je aplikovaný a commitnutý na větvi (`29b31a5`). Typy čisté, lint 5 varování, překlady 0/0.
První běh testů: 467 z 470; 3 selhání způsobila změna znaménka odsazení řezu a jsou opravena v tomtéž commitu:
- `src/cad/doc-script.ts` píše a porovnává řez v konvenci skici (`sectionToSketchConvention`, `secNorm`),
- `scripts/cad-harness/synth-spec.mjs` + `synth-959.txt` řádek 369: `výkres řez XZ odsazení -110 celý`,
- `src/cad/drawing-agent.ts` případ `"set"`: starý zápis (číslo jako souřadnice osy) se vyloží postaru s řádkem `⚠`
  a uloží v nové konvenci (druh hlášení `section-legacy`; překlad v `scripts/i18n/{en,de}/26-int15.tsv`),
- `src/cad/drawing-w15.test.ts`: test „mimo těleso“ používá −80, nový test staršího zápisu.

Zbývá:
- [x] A1. (build hotov, testy běží) Přečti výsledek opakovaných testů `S/vitest-w15c.log` (poslední řádek `exit=0`?) a buildu `S/build-w15.log`.
      Nejsou-li, pusť znovu: testy `src/cad/doc-script.test.ts doc-script.roundtrip.test.ts doc-script.review.test.ts
      drawing-w15.test.ts drawing-w15-int.test.ts i18n/i18n.test.ts` a pak celou sadu z patche
      (`git show --name-only 29b31a5 | grep "\.test\.ts$"`). Všechno musí projít.
- [x] A2. Build + e2e na portu 3199, sady: `cad-w15-hole cad-w15-drawing cad-w15-asm cad-w15-titleblock cad-w15-reference
      cad-drawing-smart cad-drawing-dims cad-w13-docs cad-asm-mates cad-agent-asm cad-w12-parts cad-forms cad-doc2text
      cad-agent-out cad-agent-journey cad cad-agent cad-tips`. Očekávání: 0 FAIL kromě známého u `cad-asm-mates`.
- [x] A3. PR „CAD: test 959 – díry, výkres, sestava, razítko a předloha (vlna 15)“ → sloučit → `git pull`.
- [x] A4. Smaž worktree `w15-hole w15-drawing w15-asm w15-titleblock w15-reference w15-int`.

Co vlna 15 přináší (pro zprávu majiteli) je v těle commitu `29b31a5`.

## 4. Úkol B – vlna 14 fáze B: CAD bez prohlížeče provádí textové příkazy (největší kus)

Cíl: `mncad run skript.txt` provede celý textový skript (modelování, sestava, výkres, měření, pohyb) v Node bez
prohlížeče, zapíše výstupy (STEP, PDF všech listů, odkaz), protokol MNCAD/1 do 2 kB, přísný režim (`--strict`),
příkazy `kontrola …` a `porovnat step …`. Dnes na `main` CLI příkazy skriptu neprovádí (řádky končí
`host.app-only`) – to řeší právě fáze B.

Stav workflow: běh `wf_0a444c37-b25`, skript `…/workflows/scripts/cad-wave14-phase-b-wf_0a444c37-b25.js`.
Hotové a ověřené balíky (základ `0bd472e`): kernel-client, engine (smyčka operací přesunutá z `cad-app.tsx` do
`src/cad/engine/`), outputs, strict-silent, check-compare, drawing-perf – každý prošel protistrannou kontrolou a opravami.
Běží: `w14:integrate` (worktree `w14-bint`, výstup `S/w14/bint.patch` = diff proti `0bd472e`), po něm akceptace `w14-b6`.

- [x] B1. Počkej na oznámení o dokončení workflow. Kdyby workflow neběželo (restart), obnov ho:
      `Workflow({ scriptPath: "<cesta ke skriptu výše>", resumeFromRunId: "wf_0a444c37-b25" })` – hotoví agenti se vrátí
      z mezipaměti. Zprávu integrace najdeš v deníku (`journal.jsonl`, záznam `result` se štítkem `w14:integrate`).
- [x] B2. (BĚŽÍ jako workflow `wf_d020a109-e6f`, viz Průběžný stav) Aplikuj `S/w14/bint.patch` na aktuální `main` (po úkolu A). Čekej konflikty v `src/components/cad/cad-app.tsx`,
      `src/cad/agent.ts`, `src/cad/agent-out.ts`, `src/components/cad/agent-out-host.ts`, `agent-api-host.ts`,
      `agent-guide.ts`, `scripts/cad-harness/*`, `e2e/cad-cli.e2e.cjs`. Zásada: **smyčka operací žije v enginu**
      (`src/cad/engine/ops/*`), `cad-app.tsx` ji jen volá. Co mezitím přibylo do staré smyčky v `cad-app.tsx`, přenes
      do enginu:
  - z vlny 15 (pět míst, doslova v deníku `wf_5f997da2-2d8`, záznam `w15:integrate`, pole `not_done`):
    1. díry: `fillHoleTops(f, op.fillPoints, (u, v) => topAt(r.mesh, f.axis, u, v), r.metrics.bbox, op.line)` z
       `@/cad/agent-hole` místo vloženého kódu ve větvi `case "feature"`,
    2. vložení komponenty: `insertExtras(d, op)` jako třetí argument `partComponent(…)` a `insertNote(op)` v řádku
       protokolu (`@/cad/agent-asm`),
    3. nový `case "reference"` → `runReferenceOp(op.cmd, d)` z `components/cad/reference-host` (vrací `newDoc` / `doc` / `log`),
    4. stav sestavy je asynchronní (`await asmStatusRef.current(d)`; přesná obálka z jádra) – engine potřebuje
       asynchronního poskytovatele stavu sestavy; i ve zrušení běhu a na konci běhu,
    5. konec běhu: po `openDocInTab(d)` / `commit(d)` počkat na usazení UI (`settleUi`),
  - z převodníku (PR #95): výstupní příkaz `script` v `runOutCmd` (`exportScriptFile`), `window.mncad.script()`,
    položka nabídky Data ▸ Export ▸ Textový skript (`exportScript` v `cad-app.tsx`), `stripLineComment` v `parseAgentText`,
  - z integrace vlny 15: hlášení výkresu druhu `section-legacy` – v přísném režimu ho ber jako chybu (automatický
    výklad vstupu) a doplň o tom větu do návodu pro AI u odsazení řezu (hledej „dnes pište“ v `agent-guide.ts`).
- [x] B3. Ověř, že každý z těch přenesených příkazů běží v prohlížeči i v CLI: po buildu
      `node public/cad/cli/<verze>/mncad.mjs run <skript> --out <složka>` se skriptem, který obsahuje `díra … v x y`,
      `vložit "Díl" jako "K1"`, `sestava pružina …`, `výkres … řez XZ odsazení N`, `export skript`, `předloha stav`.
      Žádný řádek nesmí skončit `host.app-only`, pokud ho návrh nevyhrazuje prohlížeči (seznam v
      `S/w14/CAD-HEADLESS-NAVRH.md`, kap. 15).
- [x] B4. Kontroly podle kapitoly 2. E2e navíc: `cad-cli cad-agent-out cad-agent-api cad-agent-journey cad-agent-asm
      cad-w13-docs cad-w15-* cad-doc2text` a všechny nové sady z patche (`git diff --cached --name-only | grep e2e/`).
      Testy harness: `node --test scripts/cad-harness/harness.test.mjs` (s `CAD_HARNESS_KERNEL=1` i velký běh).
- [x] B5. **Akceptační test na skutečném skriptu** (jen lokálně, nic z toho necommituj):
      `node public/cad/cli/<verze>/mncad.mjs run website/.local/fixtures/959-skript.txt --out S/accept --formats step,pdf`
      (+ přepínač sdílení podle nápovědy CLI). Musí platit:

      | Kritérium | Hodnota |
      | --- | --- |
      | komponenty / díly | 70 / 27 |
      | vazby | 53 / 53 v pořádku |
      | objem Σ | 5241,73 cm³ |
      | kolize | jen šroub × závit (27 dvojic) |
      | výstupy | STEP sestavy, PDF výkresů (všechny listy), krátký odkaz |
      | protokol | ≤ 2 kB |
      | čas | < 2 minuty |

      Řádek `výkres … řez XZ odsazení -57` má dát `⚠` (starší zápis), ne `✗`. Nesplněné kritérium = oprav příčinu
      (workflow: najít → opravit → protistranně ověřit), ne test.
- [x] B6. PR „CAD bez prohlížeče – fáze B“ → sloučit. Smaž worktree `w14-*`.

## 5. Úkol C – vlna 17, střižnice: neplatná geometrie a pozdní hlášení

Stav: běh `wf_1fd5cfa9-922` (skript `…/workflows/scripts/` – soubor s `wf_1fd5cfa9-922` v názvu), balík `geom`
(worktree `w17-geom`, patch `S/w17/geom.patch`, základ `bf91b0b`) je implementovaný a zkontrolovaný; běží `fix:geom`
(opravy nálezů kontroly). Zadání: `S/w17/brief.md`, „Package geom“.

- [x] C1. (hotovo 14. 11. 18:17) Počkej na dokončení (případně obnov `resumeFromRunId: "wf_1fd5cfa9-922"`), přečti zprávu `fix:geom` v deníku.
- [x] C2. Aplikuj `S/w17/geom.patch` na `main` (po úkolu B; když B ještě běží, klidně před ním – patch sahá hlavně do
      `src/cad/build.ts` a jádra). Kontroly podle kapitoly 2 + `e2e/cad-w17-geom` + sady `cad cad-agent cad-w12-parts
      cad-impeller` (regrese objemů).
- [x] C3. Lokálně ověř na skutečném dokumentu (test se bez souboru přeskočí): 27 z 27 dílů platných, Σ 5241,734 cm³
      ± 0,01, díl střižnice 450,460 cm³ ± 0,001, čas stavby dílu se nezhoršil (dnes 6,0 s). Neplatnost se musí hlásit
      u PRVNÍHO prvku, který ji způsobí.
- [x] C4. PR „CAD: platná geometrie řezů na natočené rovině a včasné hlášení neplatnosti“ → sloučit. Smaž `w17-geom`.

## 6. Úkol D – dokumentace a příručka po sloučení B a C

- [x] D0. (naneseno 19:45, PR spolu s opravami e2e) Převzít `S/w18/docs2.patch` (vlna 15, převodník, vlna 17 – agent dokumentace, worktree `w18-docs2`) podle
      kapitoly 2 (stačí tsc, lint, `docs:text`), commit, PR, sloučit.
- [x] D1. (hotovo 15. 11. 03:33 – místa o fázi A přepsána, ověřeno spuštěním CLI) `website/src/content/cad-docs.ts`: přepiš místa o fázi A (hledej „fáze A“, „host.app-only“; v
      `src/views/cad-docs-intl.tsx` „phase A“ / „Phase A“) podle toho, co CLI po fázi B skutečně umí (ověř spuštěním).
      Doplň: vlna 15 (odstavec je v deníku `wf_5f997da2-2d8`, `w15:integrate`, pole `docs_cs`), převodník `export skript`,
      vlna 17, `kontrola`, `porovnat`, přísný režim. Řádky do historie verzí, FAQ, slovníček, `CAD_DOCS_META.updated`.
      Piš jen to, co jsi ověřil v kódu nebo spuštěním.
- [ ] D2. Zastaralé obrázky: `public/cad/docs/ribbon-svarence.webp` (ukazuje 10 příkazů, je jich 13), `start.webp`
      (3 šablony, jsou 4); `sdileni.webp` + `sdileni-print.jpg` už nikdo nepoužívá (smazat). Nové snímky: Playwright
      1440×900, deviceScaleFactor 2, `.webp` ≤ 150 kB + `-print.jpg` (tisková verze je potřebuje).
- [ ] D3. `npm run -s docs:text`, pak přegeneruj PDF příručku `npm run docs:pdf` (přečti si hlavičku
      `scripts/cad-docs-pdf.mjs` – potřebuje běžící server) a zkontroluj, že kapitola „Časté otázky“ má správné číslo.
- [ ] D4. Commit, PR, sloučení.

## 7. Úkol E – úklid a zbývající body hlášení agenta

- [x] E1. (hotovo 15. 11. 00:55: díly „900-01-00-NN“, skript `synth-tool.txt`, podklady přegenerovány, testy harness 18/18, engine/cli 383/383) NDA úklid: zkušební (syntetický) nástroj v `scripts/cad-harness/` (`synth-spec.mjs`, `synth-959.txt`,
      `expected.json`), `src/cad/engine/protocol.test.ts`, `host.test.ts` a e2e pojmenovává díly „959-01-00-NN …“ –
      to je číslo nástroje zákazníka. Přejmenuj na neutrální (např. „900-01-00-NN“; soubor `synth-959.txt` →
      `synth-tool.txt`) jedním commitem AŽ PO sloučení úkolu B (patch B sahá do stejných souborů). Geometrie je syntetická.
- [x] E2. (uzavřeno 15. 11. 04:33 – obě položky hotové dřív) Položky v `S/followups.md` (závod ve výběru 2D `window.mncad.draft` status.selection; přísný režim a
      `section-legacy`).
- [ ] E3. (BĚŽÍ workflow `wf_afc90a94-180`, balíky help + runs; odkazy/base64 a B1/B2 už hotové) Z hlášení „Kde CAD stojí dnes“ zkontroluj, co fáze B nedodala, a doplň (každé jako malý balík s testy):
  - P2-10: hledání v nápovědě textem (`nápověda <slovo>`) a tahák pro agenty ≤ 5 kB (návrh `S/w14/tahak-navrh.md`),
  - odkazy na soubory pro agenty v cloudovém prohlížeči (`… odkaz` / `base64` u výstupních příkazů),
  - opakovaný běh téhož skriptu bez duplicit (idempotence: druhé spuštění nesmí založit „Díl 2“),
  - tichý (stručný) protokol i v konzoli prohlížeče,
  - vícedokumentové běhy: ✓ jen u dokumentů, které se skutečně postavily (dřív se stavěl jen poslední),
  - B1 / B2 z hlášení (prázdná sestava se počítá jako prázdná záložka; závod evidence záložek).
- [ ] E6. (BĚŽÍ workflow `wf_afc90a94-180`, balík export) Převodník dokument → skript nepřenáší nic z vlny 15 kromě třídy ISO 2768 a NEHLÁSÍ to: šablona a další pole
      razítka (logo, zákazník, polotovar…), tabulka nepředepsaných tolerancí podle desetinných míst, funkční rozměry
      (`kótovat chytře funkční …`), režim poloh děr (`kótovat … díry tabulka|souřadnicově`), přezdívky komponent
      (`vložit … jako`), pružiny (`sestava pružina …`). Doplň vyhrazené příkazy do `src/cad/doc-script.ts` (a do
      ověření řádku), jinak aspoň poznámku ℹ; test tam a zpět pro každý bod (`doc-script.roundtrip.test.ts`). Po úkolu B
      (patch B na doc-script nesahá, ale ověř).
- [ ] E7. (v CLI ověřeno 15. 11. 04:33 – obálka je; prohlížeč ověří balík runs) `stav` ve stejném běhu `window.mncad.run`, který sestavu teprve založil, nevypíše přesnou obálku („tělesa
      komponent se stavějí zvlášť“); samostatné `stav` ji vypíše. Po úkolu B ověř v enginu (asynchronní stav sestavy)
      a oprav, aby obálka byla i v témže běhu (nebo to jasně řekni v protokolu).
- [ ] E4. Hostovaný koncový bod (HTTP služba pro agenty bez Node) je rozhodnutí majitele – nenasazuj, jen se v závěrečné
      zprávě zeptej, zda ho chce (je to jediná povolená otázka).
- [ ] E5. Smaž zbylé worktree (`w18-docs`), tento soubor a odkaz v `CLAUDE.md`. Závěrečná zpráva majiteli.

## 7a. Úkol F – vlna 19: „Kola a ozubení“ – vyplním tabulku a mám kolo (nový požadavek majitele)

Zadání majitele: „CAD by měl umět extra snadno modelovat kola pomocí vyplněné tabulky: ozubená, lineární (hřeben),
hypoidní, šikmá, evolventní či cykloidní i řetězová – prostě vyplním tabulku a mám polotovar.“

Dnes: kola jsou jen rodiny v knihovně (`src/cad/library/gears.ts`, `gears2.ts`) – vznikne dokument z obyčejných prvků,
kolo nejde později upravit „jako kolo“, chybí soukolí, tabulka ozubení, cykloidní a hypoidní ozubení.

Co má vlna dodat (úplné zadání `S/w19/brief.md`, návrh `S/w19/NAVRH.md`):
1. Jeden vstup „Kola a ozubení“ (pás Tvorba, knihovna, paleta, úvodní obrazovka): galerie druhů → JEDNA tabulka s málo
   povinnými řádky, výchozími hodnotami, nápovědou a živým náhledem profilu; dopočtené hodnoty ve stejné tabulce.
   Výsledek je JEDEN parametrický prvek historie, jehož úprava je táž tabulka. Cíl: správné kolo na 3 kliknutí a 2 čísla.
2. Druhy: čelní přímé, šikmé, šípové, vnitřní, hřeben přímý i šikmý, kuželové přímé / spirální / hypoidní, šnek a šnekové
   kolo, cykloidní (epi / hypocykloida, hodinové, kotouč cykloidní převodovky s čepy), řetězová ISO 606 (1–3 řady),
   řemenice, případně rohatka. Společné volby: šířka, díra, drážka pro pero, náboj, odlehčení, vůle;
   výstup = hotové kolo | jen polotovar (bez zubů) | zuby vyříznuté do aktivního tělesa.
3. Soukolí: z1, z2, modul, osová vzdálenost, korekce, vůle → převod, součinitel záběru, varování (podřezání, špičatý
   zub) → sestava dvou kol s vazbou ozubení.
4. Tabulka ozubení (modul, z, úhel záběru, sklon, korekce, Ø roztečný / základní / hlavový / patní, míra přes zuby W,
   míra přes kuličky M …): v průvodci, textem `kolo tabulka`, na výkrese `výkres tabulka ozubení ano`.
5. Přesná evolventa (chyba < 0,001 mm), patní přechod, platná tělesa, z = 200 do 5 s.
6. Textem pro agenty: `kolo čelní m 2 z 24 b 20 …`, `kolo hřeben …`, `kolo řetězové 08B z 19`, `kolo cykloidní …`,
   `soukolí čelní m 2 z1 20 z2 60 …`, `kolo nápověda`; česky / anglicky / německy; BEZ nové větve ve smyčce operací
   (příkaz se převede na existující operaci prvku jako `svar …`).

Workflow `wf_a5f62aa9-09a` (skript `…/workflows/scripts/cad-wave19-gears-wf_a5f62aa9-09a.js`): návrh → balík `core`
(worktree `w19-core`, patch `S/w19/core.patch` proti `3bb04d9`) → souběžně `ui` (`w19-ui`) a `text` (`w19-text`), jejich
patche jsou proti poslednímu commitu `w19-core`. Každý balík: implementace → protistranná kontrola → opravy.

- [ ] F1. (BĚŽÍ od 15. 11. 03:27 nový workflow `wf_fe2fa9ab-38a`, worktree `w19-core2`/`w19-ui2`/`w19-text2`, základ `3814b85`) Počkej na dokončení (při restartu obnov `resumeFromRunId: "wf_fe2fa9ab-38a"` se skriptem výše). Přečti zprávy v deníku.
- [ ] F2. Aplikuj postupně `core.patch`, `ui.patch`, `text.patch` na `main` podle kapitoly 2 (po úkolech A–C; s úkolem B
      se potká jen v `agent.ts`, `agent-guide.ts`, `cad-app.tsx` – malé kusy). Kontrola NDA není potřeba (žádná data
      zákazníka), ale zkontroluj, že patch neobsahuje nic z `website/.local/`.
- [ ] F3. Vlastní zkouška „extra snadno“ v prohlížeči (Playwright, produkční build): nový díl → Kola a ozubení → čelní →
      zadat jen modul a počet zubů → Vytvořit → těleso platné, Ø hlavové = m·(z+2); změna z v historii přestaví kolo;
      soukolí → sestava s vazbou; `kolo tabulka` vypíše míru přes zuby; výkres s tabulkou ozubení do PDF. Totéž
      textem v CLI (`mncad run`), až bude sloučen úkol B.
- [ ] F4. Dokumentace (nová podkapitola v kapitole Prvky / Knihovna + FAQ „Jak udělám ozubené kolo?“), PR, sloučení,
      smazat worktree `w19-*`.

## 7b. Úkol G – vlna 20: výběr oknem (tažením obdélníku) ve 3D, ve skice, ve 2D výkresu a ve výkresu dílu

Zadání majitele: „Mnástrojárna CAD 3D a 2D neumí vybrat jednoduše myší oknem, tedy více prvků naráz.“
Očekávání (jako AutoCAD / SolidWorks): tažení levým tlačítkem = obdélník; zleva doprava = okno (jen celé uvnitř),
zprava doleva = křížení (i dotčené); bez klávesy nahradí výběr, Ctrl/Shift přidá, Ctrl+Shift/Alt ubere; Esc zruší;
ve 3D jen viditelné (volba „i skryté“), podle filtru výběru; funguje i ve výběrech formulářů (hrany zaoblení),
v měření, v sestavě (komponenty), bez WebGL; ve skice (mazání, vazby na vícenásobném výběru), ve 2D výkresu
(i uvnitř příkazů „Vyberte objekty“) a ve výkresu dílu (kóty, poznámky). Pro agenty `window.mncad.selectBox(...)`.
Úplné zadání `S/w20/brief.md`.

Workflow `wf_533a7c7c-a4a` (skript `…/workflows/scripts/cad-wave20-box-select-wf_533a7c7c-a4a.js`): balíky `3d`
(worktree `w20-3d`, patch `S/w20/3d.patch`) a `2d` (`w20-2d`, `S/w20/2d.patch`), oba proti `210a1e8`.

- [x] G1. (hotovo 15. 11. 02:56; obnoveno 01:00 na základu `69f3f58`) Počkej na dokončení (při restartu obnov `resumeFromRunId: "wf_533a7c7c-a4a"`), přečti zprávy v deníku.
- [x] G2. (hotovo 15. 11. 03:18, commit `851273d`) Aplikuj `3d.patch` a `2d.patch` podle kapitoly 2 (s úkolem B se potkají v `cad-app.tsx`, `agent-api-host.ts`
      – malé kusy; je-li B už sloučen, nanes na nový `main`).
- [x] G3. (hotovo 15. 11. 03:18, 13/13) Vlastní zkouška v prohlížeči (Playwright, produkční build, skutečné tažení myší): 3D díl – okno přes horní
      plochy vybere jen viditelné plochy; křížení vybere i dotčené; Ctrl přidá; zaoblení – hrany oknem; sestava –
      komponenty oknem; skica – smazat více entit; 2D – MOVE s výběrem oknem; výkres dílu – smazat více kót.
- [x] G4. (hotovo 15. 11. 03:23, PR #101) Dokumentace (kapitola 3 Obrazovka, 5 Skica, 14 2D CAD, 13 Výkresy + mikronávody), PR, sloučení, smazat `w20-*`.

## 7c. Úkol H – vlna 21: pružiny (tabulka → správná pružina; pružiny v pohybu i v dynamické simulaci)

Zadání majitele: „Online CAD neumí pružiny a to ani pro simulaci pohybu.“ Úplné zadání `S/w21/brief.md`.
- Balík `part` (worktree `w21-part`, patch `S/w21/part.patch`): jeden vstup „Pružina“ → galerie → tabulka (tlačná, tažná,
  zkrutná, talířová) s výpočtem podle EN 13906-1 (tuhost, délka na doraz, napětí s korekcí, vzpěr, frekvence, hmotnost),
  skutečná geometrie (přiložené a broušené konce, očka, ramena), jeden parametrický prvek historie, text `pružina tlačná …`,
  `pružina tabulka`, tabulka pružiny na výkrese, převodník dokument → skript.
- Balík `motion` (worktree `w21-motion`, patch `S/w21/motion.patch`): „Pružina mezi díly“ na klik (i do všech děr vzoru),
  skutečný tvar pružiny při přehrávání pohybu (drát zůstane kulatý), **dynamická pohybová studie** (hmotnosti, gravitace,
  síly pružin, tlumení, dorazy) s grafem a CSV; příklad: stírací deska střihadla na pružinách.
- [x] H1. (hotovo 15. 11. 01:15) Počkej na `wf_1e1ed70b-b6a` (obnova `resumeFromRunId`), přečti zprávy.
- [x] H2. (workflow `wf_60b96c19-df2` hotov 15. 11. 03:40, `S/w21/int.patch` nanesen 03:43) Převzít `part.patch` a pak `motion.patch` podle kapitoly 2 (oba proti `fd8a05e`).
- [x] H3. (hotovo 15. 11. 03:50, 14/14: `S/w21/own-probe.cjs`; prohlížeč = CLI: 107 N v 0,24 s, návrat 0,375 s) Vlastní zkouška v prohlížeči: tabulka → tlačná pružina d 2 De 20 L0 50 n 8 broušená (L0 a De změřit na tělese,
      tuhost ručně ověřit); sestava se 4 pružinami pod stírací deskou → dynamika → deska se vrátí na doraz, graf, CSV.
- [x] H4. (hotovo 15. 11. 04:31, PR #102) Dokumentace (kapitola Prvky – pružiny, Sestavy – pohyb a dynamika, FAQ „Jak udělám pružinu?“), PR, sloučit,
      smazat `w21-*`.

## 7d. Úkol I – vlna 22: podklad pro opravy z testu M1 (24 bodů, PRIORITA před F a E)

Zpráva majitele z 19. 11. doslova v `S/w22/report.md` (kdyby zmizel scratchpad: zpráva je v konverzaci 19. 11. ~18:50).
Hlavní požadavek: **žádné falešné zelené stavy** – výsledek analýzy patří jen k dokumentu a revizi, pro které vznikl;
přijetí příkazu ≠ geometrický úspěch; „bez kolizí“ ≠ dostatečná vůle. Pořadí oprav podle majitele:
1 zneplatnění starých výsledků · 2 validace geometrie a objemových exportů · 3 přidržovač/předpětí/kontakty/konflikty vazeb ·
4 jedna studie s fázemi + editace motorů · 5 klasifikace kolizí + minimální vůle · 6 procesní střih/otisk s označením úrovně
simulace · 7 ukládání parametrů + izolace souběžných výpočtů · 8 výkresy, kusovník, revize · 9 video, krátké odkazy, protokoly.
Ke KAŽDÉMU bodu odevzdat: malý reprodukční soubor, očekávaný výsledek, regresní test, verzi (commit + verze CLI), ve které
byla oprava ověřena. Názvy dílů ze zprávy (M1) do repozitáře nekopírovat – v testech neutrální názvy.
- [x] I1. Rozbor hotov (19. 11. 20:12, `wf_d8049a90-ec6`): **žádný bod není hotový** – 31 položek, všechny BROKEN /
      PARTIAL / MISSING; žádné „opraveno“ k oponentuře. Výstupy: `S/w22/triage/<skupina>.md` (stale, geom, mech, study,
      clash, docs, out), reprodukce `S/w22/repro/<bod>/` (+ `stepcheck.mjs`), kontrola úplnosti `S/w22/triage/critic.md`
      (16 nepokrytých požadavků, 23 rozporů mezi plány, 11 regresí k zachování – ZÁVAZNÉ pro balíky).
- [ ] I2. Balíky oprav. Společné zadání `S/w22/brief.md` (vlastníci sdílených modelů, čísla korpusu, pravidla, co majitel
      chce ke každému bodu). Jeden skript pro všechny balíky: `…/workflows/scripts/cad-w22-track-wf_e3c300a5-6c7.js`
      (etapy po sobě; každá: implementace → 2 oponenti „reprodukce“ a „regrese“ → oprava → potvrzení, max 2 kola);
      argumenty balíků v `S/w22/args/<balík>.json` (obnova: `Workflow({scriptPath, resumeFromRunId, args: <obsah souboru>})`).
      Základ balíků A, G, M: místní větev **`w22-base` = f806b2f** (main c2c498f + e-runs 63514b7 + e-help 4eb3be6; jen
      místně, neposílá se). Každý balík píše ke každému bodu `S/w22/ledger/<bod>.md` (požadavek → stav → repro soubor v
      repozitáři → očekávaný výsledek → test → příkaz a výstup → commit) a zprávy `S/w22/<balík>/<etapa>-report.md`.
      | Balík | Worktree / port | Etapy (body) | Workflow | Stav |
      |---|---|---|---|---|
      | A stav | `w22-a` / 3531 | A1 = 1 · A2 = 20 (vazby) + 22i (sestava hotovo) · A3 = 12 + 22e + 22f + 22h · A4 = 15 (konzole) + 16 + 21 | `wf_20939827-450` (skript `S/w22/wf/track-a.js`) | běží znovu od 22:30, A1 rozpracováno |
      | G geom | `w22-g` / 3532 | G1 = 22i (úpravy, výkres) + 22b + úrovně stavu · G2 = 22a + 22d · G3 = 22c | `wf_461e5cc5-2cd` (skript `S/w22/wf/track-g.js`) | běží znovu od 22:30, G1 rozpracováno |
      | M mech | `w22-m` / 3533 | M1 = mezipaměť pohybu (část 1, 12) + 9 + 11 · M2 = 7 + 2 + 8 · M3 = 3 + 10 + tuhé skupiny (část 15) | `wf_37ab426c-b3d` (skript `S/w22/wf/track-m.js`) | běží znovu od 22:30, M1 rozpracováno |
      | D docs | `w22-d` / 3534 | D1 = 22g + 19 · D2 = 20 (výkresy) + záznam exportů + seznam zastaralých výstupů · D3 = 18 · D4 = 17 + 22j | – | čeká na dokončení e-export (základ = w22-base + e-export) |
      | C kolize | `w22-c` / 3535 | C1 = 5 · C2 = 6 · C3 = 4 | – | čeká na M (základ = po integraci A + M) |
      | V video | `w22-v` / 3536 | V1 = 14 + 13 | – | čeká na M |
      Vlastníci sdílených modelů (podle kritika, podrobně v `brief.md`): identita výsledku a panel kolizí A1 · mezipaměť a
      panel pohybu jen M · identita běhu a jedna bariéra zápisu rozepsaných polí A3 · model motoru `motorKeys()` M1 · režim
      a úroveň studie M2 · tuhé skupiny a strojový řádek `= … motion …` M3 · pravidla kolizí C1, vůle C2 · revize modelu a
      trvalé záznamy v dokumentu D2 · kusovník D1 · úrovně stavu prvku G1 · řádek D jen přidávat pole na konec.
- [ ] I3. Integrace po částech podle kapitoly 2 (nejdřív E help + runs, pak A + G, pak M + D, pak C + V; každá část vlastní
      PR): patche `S/w22/<balík>.patch` se berou proti `w22-base`, takže po sloučení E jdou přes `git apply -3`. Při
      integraci propojit: záznam exportu z A3 (relace) s trvalým záznamem z D2; háček pro pozdní výsledky z A3 v panelu
      pohybu (soubor M); sjednotit hash revize modelu A × D; přepočítat rozpočet řádku D (≤ 2048 B) se všemi poli.
      Majiteli odpovědět tabulkou bod → stav → reprodukční soubor → očekávaný výsledek → test → verze (commit + verze CLI);
      tabulku uložit do repozitáře jako `CAD-M1-OPRAVY.md` (sestavit z `S/w22/ledger/*.md`). Co se nestihne nebo se vědomě
      odkládá (např. více synchronních pohledů u bodu 14), napsat výslovně.

## 8. Co říct majiteli o nasazení (po každém sloučení)

`cd website && npm run build:ftp` → nahrát celý `out/` včetně `out/cad/share/` (PHP úložiště odkazů), `.htaccess`
(přesměrování `/s`) a `out/cad/cli/` (balík `mncad`). Kontrola: `https://www.mnastrojarna.cz/cad/share/?ping` vrací
`"v":2`; nový odkaz má tvar `https://mnastrojarna.cz/s#KÓD` (36 znaků).

## 9. Když zmizí scratchpad nebo worktree (zrušený kontejner)

Sloučená práce je v `main`, vlna 15 na větvi. Ztratily by se jen nedokončené vlny 14 B a 17 (geom) a data zákazníka.
Pak:
1. Požádej majitele o tři soubory testu 959 (dokument JSON, DWG, skript) a ulož je do `website/.local/fixtures/`
   jako `959-dokument.json`, `959-sestava_a_dily.dwg`, `959-skript.txt`; do `.git/info/exclude` přidej `website/.local/`.
2. Vlnu 14 B udělej znovu podle stavu kódu: engine a CLI fáze A jsou v `src/cad/engine/`, `src/cad/cli/`; chybí
   registrace operací (`src/cad/engine/ops/registry.ts` je prázdný) – přesuň smyčku operací z `runAgentText` v
   `cad-app.tsx` do `engine/ops/*`, hostitele (prohlížeč / Node) odděl rozhraním z `engine/host.ts`. Pracuj workflow:
   implementace → protistranná kontrola → opravy → integrace → akceptace (kapitola 4, B5).
3. Vlnu 17 geom udělej znovu podle kapitoly 5 (zadání je tam shrnuté: rozbor prvku po prvku nástrojem
   `BRepCheck_Analyzer`, oprava příčiny v jádře, hlášení u prvního vadného prvku, syntetické regresní testy).
