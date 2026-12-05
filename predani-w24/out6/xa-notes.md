# Vlna 24 kolo 8 – stopa xa (RES7-XV-TV034, RES7-XV-KUZEL)

Worktree `.claude/worktrees/w24r8-xa` (základ 47fffc9e, nepushováno). Commity:

- 7a554a4b – přesné analytické plochy při zápisu STEP (formats/step-surfaces.ts, export.ts, práh v step-pcurves.ts)
- be42f8b3 – regresní testy (w24r8/xa-presne-plochy.test.ts), syntetický vadný STEP pro bránu (w24r8/step-damage.ts)
- 9c5141dd – testy brány na synteticky poškozeném STEP místo zaobleného kužele (x-presna, greens-g, e2e cad-w22-g 7c,
  cad-w24r4-x TG2); jediná implementace poškození e2e/lib/step-damage.cjs
- 679ac822 – návod pro AI (agent-guide + schema-pro-ai.md), hlavička step-pcurves.ts, nové e2e cad-w24r8-xa
- 8fa3004a – e2e cad-w24r8-xa: řádek kontroly platného tělesa nemá „bad=“ (oprava parseru testu; 16/16 ✓)

## Příčiny (obě v zápisu STEP, model je v obou případech přesně platný)

### RES7-XV-KUZEL – `kužel 20 5 30` + `zaoblit 2`
Zaoblení hrany u špičky kužele dá „vřetenový“ anuloid (Geom_ToroidalSurface s velkým poloměrem R menším než malý r).
Norma STEP TOROIDAL_SURFACE s R < r nepřipouští, zapisovač OCCT (TopoDSToStep_MakeStepFace) ho proto převede na
SURFACE_OF_REVOLUTION, jehož tvořicí kružnici APROXIMUJE neracionálním B-splajnem (ShapeConstruct, 1e-6 mm). Hrany na té
ploše (šev, okrajové kružnice) pak v souboru leží od plochy až ~4e-7 mm. Soubor nenese tolerance hran – čtečka je odhadne
z 23 vzorků na hranu (×1,00001) a přesná kontrola (BRepCheck) mezi vzorky najde víc → 1 z 5 ploch vadná.

### RES7-XV-TV034 – průnik dvou těles (kužel + koule ve špičce, kopie, průnik)
Hrany průsečnice kužele s koulí mají v modelu toleranci 1,23e-7 mm a p-křivka na kouli se od 3D křivky odchyluje
~1,2e-7. Zpřesnění p-křivek při zápisu (x2, step-pcurves.ts) zkoumalo jen hrany s tolerancí nad 1,5e-7 → tyto hrany
přeskočilo; čtečka jim z 23 vzorků odhadne toleranci menší než skutečná odchylka mezi vzorky → 3 ze 7 ploch (kulové)
vadné. Stejná vada (stejná příčina) u kvádru ∩ koule (1/7), koule rozříznuté přes šev (2/4), otvoru v plášti válce přes
šev (1/5).

## Oprava – jedno místo exportu (writeStepFile, všechny cesty: text, CLI, HTTP, window.mncad, menu)

1. `formats/step-surfaces.ts` (nové) – `exactStepSurfaces(shape)`: v textu BREP tvaru, který jde do zapisovače, se každý
   záznam vřetenového anuloidu (`5 …` s R < r) nahradí rotační plochou s PŘESNOU tvořicí kružnicí (Geom_SurfaceOfRevolution
   z Geom_Circle) téže parametrizace (u = úhel otočení, v = úhel na kružnici; pravotočivá i levotočivá soustava), R ≈ 0 →
   koule. P-křivky, 3D křivky, tolerance ani topologie se nemění; zapisovač ji zapíše jako SURFACE_OF_REVOLUTION + CIRCLE
   bez aproximace. Při čemkoli nečekaném null → zapíše se původní tvar (oprava je jen vylepšení).
2. `formats/step-pcurves.ts` – práh `TOL_SKIP` 1,5e-7 → 1,0001e-7: zpřesňují se i hrany s tolerancí těsně nad výchozí
   1e-7 (p-křivka s odchylkou do DEV_MIN 7e-8 se dál nemění – díly, které už ✓, zůstávají beze změny).
3. `formats/export.ts` – `writeStepFile`: exactStepSurfaces → refinePcurves → zápis; obě úpravy v try/catch, tvary se
   uvolní.

Obecně podle geometrie, ne podle názvu dílu. Brána exportu (✗ out.reload-invalid pro soubor, který po načtení přesnou
kontrolou neprojde) se nemění.

### Ablace (src/cad/w24r8, dočasná sonda vi.mock, smazaná; výstupy scratchpad w24/xa8/abl-*.txt)

| díl | celá oprava | bez přesných ploch | práh 1,5e-7 | bez obojího |
| --- | --- | --- | --- | --- |
| zaoblený kužel (KUZEL) | OK | BAD 1/5 | OK | BAD 1/5 |
| průnik kuželů (TV-034) | OK | OK | BAD 3/7 | BAD 3/7 |
| kvádr ∩ koule | OK | OK | BAD 1/7 | BAD 1/7 |
| koule rozříznutá přes šev | OK | OK | BAD 2/4 | BAD 2/4 |
| válec s otvorem v plášti přes šev | OK | OK | BAD 1/5 | BAD 1/5 |

Objem souboru = objem modelu ve všech případech. Každá část opravy je nutná a postačující pro svůj řádek.
Dřív zkoušený posun rozsahu švových hran do [0, 2π) ablace ukázala jako zbytečný – odstraněn (minimální diff).

## Doklady

- Regresní test `src/cad/w24r8/xa-presne-plochy.test.ts` (10 testů ✓): záznamy BREP (ekvivalence parametrizace bod po bodu),
  KUZEL (tori=1, SURFACE_OF_REVOLUTION+CIRCLE v souboru, po načtení 0/5 vadných, objem rel. < 1e-9; `refine:false` 1/5),
  TV-034 (≈ 11 946 mm³, po načtení platné, rel. < 1e-7; bez úprav vadné), sada 17 dílů (kužel + zaoblení / sražení, koule
  ∩ / − / + kužel, koule s otvorem v ose / bokem / mimo šev / slepým přes šev, kvádr ∩ koule, koule rozříznutá přes šev,
  válec s otvorem přes šev, kužel + koule ve špičce, anuloid řezaný kvádrem) – 0 vadných, rel. objem < 1e-6; doklad
  otevřením (`export step "dil"` → `otevřít "dil.step"` → `kontrola přesně` → valid=1 vcheck=exact, ✓ věrná kopie, týž
  objem) pro kužel i TV-034; brána na synteticky poškozeném STEP.
- Bez opravy (oba kusy vráceny): 5 z 10 testů padá (KUZEL 1/5, TV-034 3/7, sada, oba doklady otevřením) – xa8/bez-opravy2.txt.
- CLI přehrání sady (viz níže): skutečný soubor auditora QA3_PRUNIK_DVOU_TELES_NEPLATNY.mncad (M_tv034) – export
  „✓ … těles: 2, objem 11 946 mm³ (rozdíl 0,0000 %) → věrná kopie modelu · p-křivky zpřesněny při zápisu: hran 4
  (3,5e-7 → 4,8e-9 mm)“ (dřív ✗ out.reload-invalid); STEP samostatně otevřen (`--open X.step`, `kontrola přesně`) →
  valid=1 vcheck=exact, V 11,946 cm³ (dřív valid=0 bad=3). Přísný režim (O_tv034strict) dřív STOP, teď OK.
  Kužel (B_txt01 L18 „KONTROLA_kuzel“) → ✓ věrná kopie, 4 030 mm³; znovuotevření valid=1, V 4,03 cm³ (dřív bad=1).

## Brána exportu – „poctivý ✗“ na synteticky poškozeném souboru

Testy brány dřív používaly skutečné díly, jejichž STEP po načtení neprošel (závit do x2, setback do x3a, zaoblený kužel
do teď). Každé zlepšení zápisu jim vzalo vstup. Proto `e2e/lib/step-damage.cjs` (jedna implementace pro vitest i e2e;
`src/cad/w24r8/step-damage.ts` typovaný obal + `damagedStepKernel` = „vadný zapisovač“ pro jádro v testech): v souboru
STEP kvádru se jedna rovná hrana (LINE mezi dvěma PLANE) nahradí lomenou čarou (B-splajn 1. stupně, 45 pólů; sudé na
přímce, liché o 0,01 mm kolmo mimo obě roviny). Čtečka vzorkuje v sudých pólech (odchylka 0 → tolerance 1e-7), přesná
kontrola mezi nimi najde 0,01 mm → 2 z 6 ploch vadné, těleso a objem zachované. Soubor zůstane vadný, ať se zápis zlepší
jakkoli. Přepsané testy: w24r4/x-presna.test.ts (REG-3-2), w22/greens-g.test.ts (22a + kolo 6), e2e cad-w22-g 7c
(prohlížeč `importFile` = CLI `--open`, 2 z 6), e2e cad-w24r4-x TG2 (menu = konzole = exportFile = text, 2/6; zaoblený
kužel z menu teď ✓).

## Přehrání sady xv (S/w24/tmp7-xv/s/*.txt, CLI s --out, porovnání se základem tmp7-xv/o = out6/xv-result.json)

Skripty `S/w24/tmp8-xa/*.sh` (kopie tmp7-xv s W = tento worktree), porovnání `tmp8-xa/compare.py` → `tmp8-xa/compare.txt`
(úroveň každého řádku protokolu ✓/⚠/✗/ℹ + objem/platnost z `= L… check` po znovuotevření):

- 59 běhů / znovuotevření beze změny (všechna ✓ zůstala ✓, objemy shodné – rozdíl 0).
- Zlepšení (✗ → ✓, objem shodný, rel. 0): B_txt01 L18 zaoblený kužel (+ znovuotevření bad 1 → 0); M_tv034 L4 (+ znovuotevření
  bad 3 → 0); O_tv034strict (STOP → OK); N_spring L6, L11 – pružiny 2×20×50 a 2×16×38 (+ znovuotevření bad 1–2 → 0, „p-křivky
  zpřesněny: hran 5“ – práh 1,0001e-7); v_85_dyn_vedena a v_R_KVAZI (sestava s pružinou, ✗ → bez ✗; znovuotevření bad 2 → 0).
- H_pl020: táž ℹ „těleso: přesná kontrola platnosti – platné, ploch 9“ připsaná k L15 místo L12 (asynchronní poznámka
  kontroly modelu, s exportem STEP nesouvisí) – počty err/warn/note shodné.
- A_exact znovuotevřen jedním během (reopenb) místo po souborech (reopen) – objemy a platnost shodné (9,063 / 45,232 ×2 /
  47,008 cm³, valid=1).
- website/mncad-out nezměněno (vždy --out).

## Souhra s xb (kolo 8)

xb RES7-XV-PRUZINA (d18898b7) mění jen ext/springs-*.ts – žádný společný soubor s xa. Ověřeno dočasným `git cherry-pick -n
d18898b7` v tomto worktree: w24r8/xb-pruzina.test.ts 7/7 ✓ a xa-presne-plochy.test.ts 10/10 ✓ současně; změny poté vráceny
(bez commitu). Práh 1,0001e-7 v xa sám o sobě opravuje i STEP pružin starého modelu (viz N_spring) – obě opravy se doplňují.

## Co zůstává (předexistující, brána je u nich pravdivá – mimo řádky xa)

- kvádr + koule + zaoblení (K1): vlastní mezera zaoblení / koule 3,3e-6 mm v modelu (tolerance modelu 4,4e-6); STEP
  tolerance hran nenese, čtečka (XSAlgo CheckPCurve) nahradí p-křivku průmětem z 23 bodů → mezi body 1,1e-4 → ✗ 1/28.
  Zápis to neopraví (UNCERTAINTY nepomůže: 2,07e-6 vs 3,39e-6).
- koule + válec 6 40 v 5 0 -20 odebrat (D2) a dva otvory (V6): čtečka zahodí pár švových hran u pólu → V 790 místo 13 347
  (BAD 1/2), resp. platné, ale V 1 580 místo 12 557 → zachytí kontrola objemu (out.check-failed).
- kužel 30 10 30 + válec 6 40 v 8 0 -5 odebrat (K9): plocha kužele po načtení vadná, všechny hrany v toleranci (vada na
  úrovni drátu / plochy), stejně před i po opravě.

## Kontroly

- tsc (heavy) exit 0; eslint změněných souborů (heavy) exit 0; `node scripts/cad-i18n-build.mjs --check` exit 0 (chybí 0;
  nové řetězce tr() žádné); korpus `src/cad/engine/parity.test.ts` 130/130 ✓.
- vitest (heavy) 44 souborů – step*/export*/kernel*/x*/w24r*/x* + všechny testy s writeStepFile / refinePcurves /
  out.reload-invalid / export step: 43 ✓ + 1 přeskočený soubor (check-959 – bez zdrojového dokumentu), 444 testů ✓,
  2 přeskočené.
- e2e (heavy: `npm run build` → `next start -p 3790`, Chromium swiftshader; skript scratchpad w24/xa8/e2e.sh, výstupy
  w24/xa8/e2e/): cad-w24r8-xa 16/16 ✓ (zaoblený kužel a průnik kuželů – Soubor → STEP AP214 myší, úloha „ok“, ✓ věrná
  kopie; stažený soubor znovu otevřen → `kontrola přesně` valid=1 vcheck=exact, V 4,03 / 11,946 cm³ = model; synteticky
  poškozený STEP otevřen → valid=0 bad=2, Soubor → STEP úloha „fail“, ✗ 2/6, nikdy věrná kopie; bez chyb stránky),
  cad-w22-g 84/84 ✓ (7c: prohlížeč = CLI, 2 z 6, lišta exportu z menu ✗), cad-w24r4-x 39/39 ✓ (TG2: menu = konzole =
  exportFile = text 2/6; zaoblený kužel z menu ✓). První běh cad-w24r8-xa 12/16 – chyba parseru v testu (čekal `bad=`
  i u platného tělesa), opraveno v 8fa3004a a znovu spuštěno (nový build). Server zastaven, .next smazán.
