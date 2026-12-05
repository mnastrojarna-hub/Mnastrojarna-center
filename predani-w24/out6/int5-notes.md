# Vlna 24 – integrace 5 (kola 7–11, int5)

Worktree `.claude/worktrees/w24-int`, start 7a41db5e (int4), větev `claude/cnc-sales-os-ai-cbR2f`.

## Sloučení (pořadí, --no-ff)

| commit | co |
| --- | --- |
| 2426e948 | novější commity větve z origin (jen PREDANI-CAD.md) |
| 648bfa8b | kolo 7–11 stopa k11 (57f64b25) – R8 a Chytré kóty (z8 kapsa, k9 sedlo/osazení/obrys, k11 zapuštěný kvádr/přesah) |
| 0fa4189b | kolo 10 stopa v10 (d660017a) – umístění textů kót = kontrola listu, patní kružnice |
| 5f5ed680 | kolo 10 stopa s10 (05d45350) – text pole, vazba drážky při načtení, minimum vůle, materiál pružiny, úhel svaru, vodítka rámu |
| 89043d7b | kolo 8–9 stopa xc (439da439) – platný STEP (xa koule/kužel, xc anuloid zaoblení, šev koule, hrot p-křivek) |
| db199535 | kolo 8–9 stopa xd (0346633f) – xb pružina STEP, prodloužení plochy, soukolí s uložením; xd výkon kolizí |
| 3cf75a92 | kolo 11 stopa xe (7bf53b48) – jednoznačná spojitá kontrola kolizí soukolí (podmínky splněny: out6/xe-claims.json, 1 commit nad 0346633f, čistý status) |
| 78d8bb34 | novější commity větve z origin (560e213e, 5571ca16 – jen PREDANI-CAD.md) |

Žádná stopa nevrácena (dropped: nic).

## Konflikty (řešení)

- `drawing-dims.ts` (v10 × k11): importy `visibleBoxSpan` (dim-visible) i `featureNames` (dim-brep) – v10 turnedDims filtruje
  patní válce ozubení přes `featureNames(doc).teeth`; k9 dim-brep na teeth nesahá.
- `agent-gears.ts` GEAR_COMMANDS (xd × xb): řádek čelního soukolí s `[auto ano|ne]` i `[uložení]` (cs/en/de), položka
  `soukolí šnek … uložení` (xb) zachována. `agent-guide.ts`: oba odstavce (zadané x1/x2 bez auto + volba `uložení`/hrubá fáze).
- `motion-clearance-panel.tsx` (xe × s10): import `clearancePoints` (s10 minimum vůle v místě kontaktu) i `REFINE_AUTO`/`refineAuto`
  (xe automatické zjemnění). `motion-clearance.ts` sloučen automaticky (xe nesahá na `locateBetween`).
- `public/cad/schema-pro-ai.md` vždy přegenerován `npm run docs:text`; tahák cs 5110, en 5080, de 5103 B (≤ 5120). Slovníky
  `cad-i18n-build.mjs` (chybí 0).

## Souhra – opravy (malé commity)

1. **8f25fd9a xa × xb × xc** – nový `src/cad/w24r11/int5-souhra.test.ts`: VER6-PERO-STEP (hřídel s drážkou pro pero,
   celý řetěz zápisu STEP → ✓ věrná kopie, po znovuotevření `kontrola přesně` valid=1 vcheck=exact, 0 vadných, týž objem
   84 048 mm³); kvádr + pružina tlačná v jednom dílu (STEP ✓, po znovuotevření platný – dřív na základu s10 ✗ reload-invalid,
   opraveno xb springs-exact + práh xa); výchozí materiál pružiny bez ⚠, nerez 1.4310 v ocelovém dílu pravdivé ⚠
   spring.material-mismatch; tažná pružina (bez L0, F0 5) v prázdném dílu bez ⚠.
2. **100871a7 s10 × výpis vazeb** – korpus 66-motion-conflict: s10 na konci běhu vydal ⚠ mate.in-conflict pro vazbu, kterou
   už v témž běhu ohlásil výpis `sestava vazby` (tentýž text a důvod, jiný kód) → zdvojená ⚠. `mate-conflicts.ts` teď přeskočí
   vazbu, jejíž důvod a popis už v běhu zazněl (kód mate.in-conflict nebo ⚠ výpisu, týž dokument). Testy v int5-souhra (3).
3. **520e3dbe zlaté snímky** – 50-stale-results a 66-motion-conflict: záměrná změna s10 (`stav` hlásí vazbu v konfliktu
   s důvodem, řádek „Vazby:“ ho uvede). Zachyceno z prohlížeče (cad-engine-parity capture, PARITY_ONLY), rozdíl jen tyto
   řádky (50: ⚠ řádek 5 + detail stavu, 66: detail stavu); Node = prohlížeč.

## Souhra a)–d)

- a) v10 × k9/k11 (placeAxis jako překážka textu): k9-*, k11-*, w24r10/v-*, z8-kapsy, korpus parity – zelené (parita po 3.);
  e2e cad-w24r8-k9, cad-w24r11-k, cad-w24r10-v, cad-w24r7-z8, **cad-drawing-springs celé zelené** (dřívější „deska se sedlem“
  vyřešil k9).
- b) s10 × xd × xe (locateBetween/finish × hrubá fáze, keš, automatické zjemnění): po sloučení xe 16 souborů / 95 testů zelených
  (s-kernel vč. VER6-VULE-MINIMUM, xd-soukoli-vykon-kernel, xd-pair-mesh, xe-spojite-kernel, nq-motion-refine, motion-clearance,
  agent-clearance, clearance-report, motion-views-clearance, xb-soukoli-pohyb(-kernel), s-rules/s-text/s-ram, int5-souhra,
  agent-cheatsheet; log out6/int5-xe-souhra.log). e2e na sestavení s xe: cad-w24r11-xe, cad-w24r9-xd, cad-w24r8-xb,
  cad-w24r10-s, cad-w24r6-sa (AS-526), cad-w24r4-b, cad-w24r4-nq, cad-w24r4-x3b, cad-w24r4-s, cad-w15-asm – 10/10 zelené.
- c) řetěz STEP: přehrání tmp7-xv (63 položek, CLI s --out do tmp11-int5/o). Proti tmp9-xc: 72 ==, 2 lepší (L_pl022arc valid 0→1,
  N_spring navíc ✓ kontroly STEP), nic horšího. Proti r9xd/rep: 66 ==, lepší B_txt01/M_tv034/O_tv034strict (✗ reload-invalid → ✓),
  B_txt01__rb/M_tv034__r1 (check.invalid → valid), F_pl015a/L_pl022arc jen sloučení řádků ℹ (šum časů BRepCheck), nic horšího.
  (tmp11-int5/compare-vs-xc.txt, compare-vs-xd.txt.) Kvádr + pružina v jednom dílu ✓ (viz 1.).
- d) s10 ⚠ (mate.in-conflict, spring.material-mismatch): v poctivém korpusu jediná falešná ⚠ = zdvojení v 66 (opraveno 2.);
  výchozí materiál pružiny ocel → bez ⚠; celý vitest i e2e bez dalších nálezů.

## Kontroly (website/)

- i18n `--check`: exit 0 (chybí 0, nespárováno 131) – i po sloučení xe.
- tsc (heavy): 0 – před xe i po xe (out6/int5-tsc-xe.log).
- lint (heavy): 0 chyb, 6 starých varování (ribbon.tsx, settings-dialog.tsx …) – i po xe (out6/int5-lint-xe.log).
- celý vitest 1 (100871a7, out6/int5-vitest-1.log): 522/528 souborů (5 skipped), 6084 passed, 2 failed (parita 50/66 →
  opraveno 3.), 19 skipped.
- parita: Node 130 skriptů zelená po 3.; e2e cad-engine-parity (prohlížeč, compare) zelená (958 s).
- build:ftp (heavy): exit 0; out/cad/share/{index.php, store.php, .htaccess, .user.ini} + out/.htaccess; out smazán.
- CLI s --out do scratchpadu (tmp11-int5/k/o): kapsa obdélník + dokótovat HOTOVO, zapuštěný kvádr HOTOVO, výstupek přes hranu
  HOTOVO, plech s prolisem dokótovat HOTOVO, kolo m3 z30 bez patní Ø HOTOVO, soukolí šnek uložení + pohyb kolize 12 kroků
  (diskrétně: 0/13, real=0, OK warn=0), STEP koule s otvorem ✓ věrná kopie. Po xe (tmp11-int5/k/ox): diskrétně OK 31,7 s;
  spojitě (výchozí, automatické zjemnění) „kontrolováno spojitě i mezi polohami (13 poloh + 1308 mezipoloh; mez posunu 1344)“,
  OK warn=0, 53 s.

## E2E (next build + next start :3829, swiftshader; logy out6/int5-e2e/<jméno>.log, souhrn _summary.txt)

Běh 1 (520e3dbe, 160 skriptů, dva proudy z fronty): 142 zelených, 18 s chybou.
- časování (samostatně znovu `-r1` zelené): cad-w22-a2 (klik bez WebGL), cad-w22-d (balónky bez WebGL), cad-w24r4-b (AS-526),
  cad-w24r5-live3 (L10 offline → limited).
- předchozí stav (14) – doloženo během na **7a41db5e** (dočasný worktree, vlastní `next build`, server :3839, logy
  out6/int5-e2e/base/): stejná množina selhaných tvrzení (porovnání FAIL/ERR řádků head × základ = shodné u všech 14):
  cad-agent-drawing, cad-agent-out, cad-bodies, cad-e-export, cad-doc2text, cad-ext-forms, cad-tips, cad-w12-parts,
  cad-w15-reference, cad-w16-short, cad-w24r2-m1, cad-w24r3-o, cad-w24r3-r, cad-w7-drawing. U 6 navíc CLI repro head = základ
  (int5/pre/*: agent-drawing, agent-out, bodies, w12, r3o, w7). Žádný z jejich e2e souborů ani dotčených zdrojů (doc-script.ts,
  reference/, asm-weld-dialog.tsx) se od 7a41db5e nezměnil.
Běh 2 (3cf75a92 = se xe, nové sestavení): 10 skriptů dotčených xe zelených (viz b).
Servery zastaveny podle PID, .next smazán (w24-int i dočasný základ; dočasný worktree odstraněn).

## Konečný vitest

VITEST_FINAL

## Otevřené / předat dál (předchozí stav, ne regrese int5)

- cad-agent-drawing: ruční kóta `text "(100)"` (pomocná v závorce s hodnotou z modelu) = ✗ R13 „ručně přepsaná hodnota“ → list
  agenta neprojde (CLI: int5/pre/agent-drawing.txt). Buď R13 má přijmout „(hodnota z modelu)“, nebo e2e upravit.
- cad-agent-out: `výkres A3 / kótovat / výkres export pdf` u konzoly je dnes bez nálezu (✓) – e2e čeká ℹ + ⚠ pod zápisem.
- cad-bodies: text chyby „tělesa: 1 „Těleso 1“, 2 „Čep““ (číslované) – e2e čeká starý tvar.
- cad-e-export A / cad-doc2text C: skript dokumentu píše `promítání E` (tc1 – skript nezávislý na Nastavení); E10 `author: ""`.
- cad-w12-parts, cad-w7-drawing: R8 chybí úhly úkosu/kužele a šikmých ploch sražení (vr2 M1-18).
- cad-w24r3-o: vd1 R18d duplicitní kóty (a1 100 = a10 100 …) → PRACOVNÍ; e2e čeká HOTOVO.
- cad-w24r3-r R15b, cad-ext-forms (pole „Střed úlevy“), cad-tips (asmWeld bez řádku „co“), cad-w15-reference (DXF 1:2 text ≠
  geometrie), cad-w16-short (3 pravidla .htaccess), cad-w24r2-m1 U149 (výchozí režim zrcadlení „tvar“).
