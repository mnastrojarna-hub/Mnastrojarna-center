# Vlna 24 kolo 8 – stopa xb (RES7-XV-PRUZINA, RES7-XV-PL022-OBLOUK, RES7-XV-PAIR08-POHYB)

Worktree `.claude/worktrees/w24r8-xb` (základ 47fffc9e, detached, nepushováno). Commity:

- d18898b7 – pružina: přesné hrany broušených konců, STEP po načtení přesně platný (RES7-XV-PRUZINA)
- 1494335e – prodloužení rovinné plochy přes oblouk: přesný pás, jeden verdikt (RES7-XV-PL022-OBLOUK)
- f1938fe7 – soukolí s uložením: pohyb šnekového soukolí textem i průvodcem (RES7-XV-PAIR08-POHYB)
- a912a9c7 – test jádra soukolí s uložením čte i podrobné řádky protokolu
HEAD a912a9c7 (vše commitnuto, pracovní strom čistý; e2e soubory jsou součástí f1938fe7).

## RES7-XV-PRUZINA – opraveno

Příčina: model pružiny byl přesně platný, ale průsečnice roviny broušení s tažením drátu (broušené konce, výchozí `ends
ground`) měla 3D křivku odchýlenou od plochy drátu až o 7e-7 mm. STEP tolerance hran nenese; čtečka je odhadne z 23 bodů
na hranu a přesná kontrola (BRepCheck) mezi nimi najde víc → po zpětném načtení 1–2 vadné plochy drátu (2×20×50: 2/9,
2×16×38: 1/9, sestavy qa4 85_dyn_vedena / R_KVAZI 2/18) → ✗ out.reload-invalid.

Oprava při stavbě pružiny (nový `ext/springs-exact.ts`, volání v `ext/springs-kernel.ts`): p-křivky na rovinách
broušení se uloží do hran, průsečnice dostanou přesnou 3D křivku i obě p-křivky (zpřesnění `formats/step-pcurves.ts`
použito jen pro čtení – bez změny), hustá kontrola odchylky hran (1000 bodů) ≤ 8e-8 mm; jinak tažení s přesnější
tolerancí. Objem beze změny (1 706,6 / 1 040,6 mm³). Tažná pružina byla platná už dřív (hlídá test).

## RES7-XV-PL022-OBLOUK – opraveno (jeden verdikt)

Příčina: pás `prodloužit plochu E… délka G1|G2` byl vždy B-spline proložený 33 body; u roviny oříznuté kružnicí
(90° oblouk R10) se po sešití hrana pásu odchylovala od přesné kružnice → prvek ✓ „těleso platné“, ale `kontrola
přesně` NEPLATNÉ 1/9 a export ⚠ geom.exact-invalid.

Oprava:
- `surf-plane-strip.ts` (nové) – pokračování roviny (G1 i G2 = táž rovina): pás na téže rovině ohraničený touž hranou,
  soustřednou kružnicí R ± délka (vypouklý / vydutý oblouk), rovnoběžkou (úsečka), proložením v rovině (obecná křivka)
  a úsečkami na koncích; uzavřená kružnice → mezikruží. Hook v `surf-a.ts` (extensionStrip).
- `ext/surface-extend-check.ts` (nové) + hook v `ext/surface-a.ts` (surf.extendEdge): plocha s pásy se přesně
  zkontroluje; neprošlá se zpřesní (refinePcurves beze změny), jinak prvek ⚠ (noteFeatureWarning) – nikdy ✓ proti
  `kontrola přesně`.
- Replay L_pl022arc: kontrola přesně valid=1 (dřív 0) pro G2 i G1, prvek ✓, znovu otevřené STEP valid=1, V 20,785 cm³
  beze změny. Export zůstává ⚠ out.free-surfaces (soubor nese volné skořepiny – pravdivé, stejně jako před opravou).

## RES7-XV-PAIR08-POHYB – opraveno

Příčina: `soukolí šnek …` vkládá jen kola a vazbu Ozubení – šnek nemá osu, `pohyb motor rotační "Šnek m2 q8 z4"` končil
✗ „nemá vazbu Závěs“ bez cesty dál; průvodce Soukolí (frame) vkládal uložení jen válcovým kolům, šneku a šnekovému kolu ne.

Oprava:
- NOVÁ VOLBA `uložení` (EN `bearings`, DE `lagerung`) příkazu `soukolí` (agent-gears.ts parsePair → `pairScript(res, lang,
  { frame })`). Pro šnek `gears/pair-script.ts` `wormBearing`: díl „Ložisko <šnek>“ = `trubka de di (shaftL−0,5) v 0 0
  −shaftL` (di = čep + 0,2; u m2: 12 / 10,2 × 3,5), vložený ve stejné poloze a natočení jako šnek, ukotvený, `sestava
  vazba závěs "<šnek>" Ø10 "Ložisko …" Ø10,2`. Šnekové kolo je nově v CYL_EXTS → čep Ø11,8 × b v díře, Závěs.
- PRŮVODCE (GUI, wizard-state planPair, frame:true) teď u šneku vloží totéž: sestava má 5 vazeb (Ozubení, Ukotvit ×2,
  Závěs ×2) místo 1 – ZÁMĚRNÁ ZMĚNA.
- Nový řádek GEAR_COMMANDS (návod, CLI help, job.test smoke): `soukolí šnek m 2 q 8 z1 4 z2 28 uložení`.
- Protokol soukolí s uložením vypíše info řádek s dalším krokem (`pohyb motor rotační "…" 0..90 kroky 12`, kolize
  diskrétně).
- Hláška motoru bez uložení (`asm-agent-kin.ts` motorMate + nový `gears/pair-hint.ts` gearMotorHint): u šnekového
  soukolí přesný příkaz `soukolí šnek m 2 q 8 z1 4 z2 28 uložení` (zpětně z prvků kol, ověřeno solvePair – týž příkaz dá
  táž kola, i s hand/x/bore2), u ostatních druhů obecný tvar s volbou `uložení`. Chyba zůstává ✗ (motor nevznikne).
- Návod pro AI (agent-guide.ts: řádek tabulky + odstavec u soukolí), `public/cad/schema-pro-ai.md` přegenerováno
  (`npm run docs:text`). Tahák (agent-cheatsheet, strop 5 120 B, 5 067 B) soukolí neobsahuje – nedoplňováno.

Výsledky: CLI 12 kroků diskrétně clash.steps=0/13 real=0 (≈ 300 s); jádro (test) 4 kroky 0/5 real=0; šnek 90°, kolo
12,857° (jedna rozteč 360/28); vazby splněny ve všech krocích.

UPOZORNĚNÍ (výkon, ne správnost): výchozí spojitá kontrola kolizí mezi polohami (`pohyb … kolize` bez `pohyb kolize
diskrétně`) u těsných ložisek (vůle 0,1 mm) a zubů (vůle setiny mm) půlí úseky až do vyčerpání rozpočtu zjemnění
(max(64, 4·kroky) poloh) – u šnekového soukolí 12 kroků > 1 100 s (CLI timeout). Proto návod, info řádek i hláška vedou
na `pohyb kolize diskrétně`. Výchozí nastavení studie NEZMĚNĚNO. GUI e2e vypíná zaškrtnutí „spojitě“.

## Záměrné změny testů / snímků

- `src/cad/agent-gears.test.ts`: GEAR_COMMANDS soukolí řádků 5 → 6 (+ `soukolí šnek … uložení`).
- `e2e/cad-w24r4-x3b.e2e.cjs`: průvodce šnek → `Vazby: 5 (5 ok)` (dřív 1); ruční rám v kroku 3 se přeskočí, když ho vložil
  průvodce (Ložisko Šnek m2 q8 z4) – kolize/pohyb z kroku 3 dál testuje.
- Zlaté snímky korpusu: ŽÁDNÁ změna (parity.test.ts 130 passed).

## Brána exportu

Beze změny: ✗ out.reload-invalid pro soubor, který po zpětném načtení přesnou kontrolou neprojde, zůstává (agent-out.test
22a/k4 a k1-kernel na syntetickém vstupu; x-presna REG-3-2 a greens-g dál na zaobleném kuželi – xb kužel nemění, ty
přepisuje stopa xa na synteticky poškozený STEP). Žádný test ani e2e nepoužíval pružinu ani prodloužení plochy jako
poctivý ✗ vzorek (grep `reload-invalid|check=fail|NEPROJDE` v src/ a e2e/) → nic k přepsání. Replay v_91_vadny_step
beze změny.

## Přehrání sady xv (S/w24/tmp7-xv/s/*.txt + qa4 vstupy, znovuotevření __rb/__r1/ra_pair08)

Porovnání proti S/w24/tmp7-xv/o/* (a xv-result.json, sha 47fffc9e): 65 běhů beze změny (stav, ✗/⚠ kódy, F řádky, objemy
D / check ±0,1 %, valid). Rozdíly jen zlepšení:
- N_spring: FAIL err=2 (✗ out.reload-invalid) → OK; F step check=fail → check=ok; znovu otevřené 3 STEP valid 0 → 1,
  objemy 1,707 / 1,041 cm³ beze změny.
- v_85_dyn_vedena, v_R_KVAZI (sestavy qa4 s toutéž pružinou 2×20×50): FAIL ✗ out.reload-invalid → OK, znovu otevřené
  valid 0 → 1, 94,273 cm³ beze změny.
- L_pl022arc: warn 6 → 2 (zbývá pravdivé ⚠ out.free-surfaces ×2), kontrola přesně valid 0 → 1 (G2 i G1), D valid 0 → 1,
  20,785 cm³ beze změny.
- D_pair08_mot: dál ✗ (motor bez uložení), text chyby navíc s přesným příkazem.
- A_exact__re (xv) ≈ moje A_exact__rb (stejné soubory v jednom běhu): objemy a valid shodné. ra_pair08 přehráno zvlášť –
  shodné (valid 2/2, clash 0, 5,75 + 34,463 cm³).
Výstupy: S/w24/r8xb/rep/o/*, souhrn S/w24/r8xb/rep/cmp.txt.

## Rizika souhry

- xa mění `formats/step-pcurves.ts` (práh TOL_SKIP) a přidává `formats/step-surfaces.ts` do writeStepFile; xb
  step-pcurves jen volá (refinePcurves) – bez konfliktu souborů. Po sloučení přehrát N_spring a L_pl022arc.
- Sdílené soubory: agent-guide.ts (2 vlastní místa), asm-agent-kin.ts (1 import + 1 řádek), agent-gears.ts, pair-script.ts.
- Kdo v e2e počítá vazby sestavy z průvodce šnekového soukolí (`Vazby: 1`), musí počítat 5.
- i18n: klíče v `scripts/i18n/en|de/45-w24r8-xb.tsv` (1 PL022 + 4 PAIR08), en.ts/de.ts přegenerováno.

## Kontroly (HEAD a912a9c7)

- tsc (heavy): exit 0 (S/w24/r8xb/tsc2.log).
- eslint změněných souborů (heavy, 18 souborů .ts/.cjs): exit 0, bez nálezů.
- vitest (heavy, 38 souborů: všechny `src/cad/**/step*|export*|kernel*|x*` + w24r8/xb-* + agent-gears, wizard-state,
  w24r2-s, gears, springs (ext, springs/, springs-int, springs-asm, place-w24r3, seat-kernel, agent-springs), surf-a,
  ext/surface-a, agent-surfaces, k1-kernel, w24r3b-g2, agent-motion, cli/job, agent-cheatsheet): 37 passed + 1 skipped
  (step-big.measure), 349 testů passed, 2 skipped (S/w24/r8xb/vitest-all.log).
- parita korpusu `src/cad/engine/parity.test.ts`: 130 passed – zlaté snímky beze změny.
- `node scripts/cad-i18n-build.mjs --check`: exit 0 (chybí 0).
- CLI help: `mncad help commands` vypíše `soukolí šnek m 2 q 8 z1 4 z2 28 uložení` a `[uložení]/[bearings]/[lagerung]`
  u soukolí; `mncad help search soukolí uložení` najde řádek tabulky i odstavec návodu.
- e2e (heavy: `npm run build` → `next start -p 3791`, Chromium swiftshader; pak server zastaven, `.next` smazáno):
  - `e2e/cad-w24r8-xb.e2e.cjs` – 11/11 ok (PRUZINA menu Soubor → STEP ✓ věrná kopie 1 707 mm³ + Uložit jako + konzole
    týž verdikt; PAIR08 průvodce Vazby 5 (5 ok), panel Pohybová studie myší: motor na Závěs šneku v ložisku 0→90°,
    4 kroky, kolize v polohách → „Kolize: žádný průnik v 5 polohách“, šnek 90°, kolo 12,857°, `pohyb stav`
    clash.steps=0/5 real=0, bez chyb stránky). Snímky S/w24/r8xb/e2e/xb/*.png.
  - `e2e/cad-w24r4-x3b.e2e.cjs` (upravené) – 8/8 ok (Vazby 5 (5 ok), Kolize GUI „Bez průniku“, pohyb 0/5, kolo 12,857°).
    Snímky S/w24/r8xb/e2e/x3b/*.png. Log S/w24/r8xb/e2e/run.log.
