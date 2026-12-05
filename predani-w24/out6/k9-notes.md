# Vlna 24 kolo 8 – stopa k9 (souhra z8, RES-INT4-SEDLO, RES-INT4-OSAZENI, RES-Z8-OBRYS, RES-Z8-OKNA)

Worktree `.claude/worktrees/w24r8-k9` (základ 7a41db5e = integrace 4, NEPUSHOVÁNO). Commity:

- 5fad86f0 – KROK 0: `git merge --no-ff fd9e32dc` (stopa z8) – konflikt `dim-brep.ts` brepMatch vyřešen tak, že zůstává
  obojí: vd1 `envAx` (osy obálky rotačního dílu) i z8 smyčka „určeno řetězem kót“ (`base()` bere hranu bboxu, datum
  i osu obálky). Slovníky en/de přegenerované (`cad-i18n-build`), `docs:text` beze změny.
- 9bfc04b4 – souhra z8 × vk1/vd1 (k9-souhra-z8.test.ts 3/3): pomocná kóta „(50)“ nesplní šířku kapsy (vk1 platí i pro
  položky z8), určující 50 ji splní; řetěz 0→20, 0→70 + pomocná (50) dá jediné zdůvodnění „určeno řetězem kót“ (žádné
  dvojí `why`). Obávaný duplicitní klíč i18n nevznikl (vk1 má „určeno řetězem kót – pomocná ({0}) jen informuje“).
- c8fed1d3 – opravy RES-INT4-SEDLO / OSAZENI / Z8-OBRYS (+ výška výstupku), doklad Z8-OKNA, regresní testy, e2e
  cad-w24r8-k9, návod (agent-guide + schema-pro-ai.md), i18n `45-w24r8-k9.tsv` (en, de).
- 24931195 – e2e cad-w24r8-k9: hloubka ↧8 se ověřuje v anotacích listu (symbol se v SVG kreslí čarami).

## Příčiny a opravy

### RES-INT4-SEDLO – opraveno
Příčina: obálka dílu pro Chytré kóty (`realPartGeom` → `geom.bbox`) i pro R8 (`viewsBbox(views)` / `brep.bbox`) zahrnovala
těleso pružiny („nové těleso“ ve sedle desky, vinutí do Z 66 nad deskou Z 0…60). Chytré kóty proto daly celkovou výšku
65,998, výšku desky jen jako pomocnou „(60)“ (boxDims „první těleso“ v řetězu s celkovým) a R8 hlásil chybějící polohy
horní plochy F6 Z 60 a dna sedla F11 Z 45.
Oprava: `kernel-ops.ts springFreeGeom()` – když díl má těleso, které je JEN pružina (`drawing-doc.ts springOnlyBodies()`,
stejné jmenování těles jako `bodies.ts`), a vedle něj jiný materiál, sestaví tělesa (`buildShape(doc).bodies`), z výtahu
B-repu odebere plochy těles pružiny (`withoutFaces`) a obálku vezme jen z ostatních těles; PartGeom nese `springFree`
(jména těles). `drawing-dims.ts partExt()` – Chytré kóty berou rozsah pohledu z této obálky (flushOrd, positionDims,
prismaticDims, boxDims); `dim-complete.ts checkSheet` bere bbox z obálky bez pružiny a do „nezkontrolováno“ dá
„těleso pružiny „Pružina“ (rozměry určuje pružina – tabulka pružiny)“. Díl, který je jen pružina, se nemění (volná délka
38,485 zůstává). Nález vk1 (pomocná (60) neurčuje výšku) platí dál – test to ověřuje.

### RES-INT4-OSAZENI – opraveno
Příčina: `boxDims` u přidaného kvádru, jehož střed leží na středu dílu (osazení uprostřed), kótu polohy přeskočil
(„souměrný“) a nic místo ní nenakreslil → R8 „poloha plochy … X 30 / Y 15“ ✗. Nesouměrné osazení bylo v pořádku.
Oprava: místo kóty polohy se nakreslí **osa souměrnosti** (`c.lay.placeAxis`, klíč `sym:<pohled>:<osa>:<střed>`), kterou
R8 uznává jako polohu („osa souměrnosti“, ISO 129-1). Navíc `bossHeight()` – výstupek vysunutý ze SKICI (přidání na
desku) dostane výšku v pohledu z boku (dřív tloušťka desky jen pomocná „(10)“ a ✗ „poloha plochy F3 – Z 10“; vada
existovala už před k9, nalezena při ověřování osazení).
Hraniční případ (nezměněno, poctivé ✗): výstupek ze skici PŘESAHUJÍCÍ desku – kóty desky se do horního pohledu nevejdou
(„nevešlo se čistě na list“), R8 ✗ jmenuje 100 / 60 / polohy a `výkres dokótovat` je doplní (6/6, 5/5).

### RES-Z8-OBRYS – opraveno
Příčina: `extrudeDims` obecný obrys skici (úsečky, lomená čára, oblouky) přeskočil s hláškou „obecný obrys … kótujte ručně“.
Oprava: `generalProfileDims()` – vrcholy obrysu (konce úseček, vrcholy lomené čáry, konce oblouků) jdou do `positionDims`
(řetězově / od základny podle stylu) → poloha každé stěny i délka a šířka obrysu (R8 je skládá řetězem); oblouky
seskupené podle poloměru dostanou popis „n× R…“ s odkazem na oblouk; neprůchozí odebrání „↧ hloubka“. Hláška „kótujte
ručně“ zůstává jen pro elipsu, spline a mnohoúhelník (nový klíč, přeloženo). `outlineVisible` počítá i úsečky / lomené čáry.

### RES-Z8-OKNA – není chyba
Okno / kapsa / kruhové okno řezané kvádrem nebo válcem `… odebrat` R8 kontroluje modelem rovin a válců z B-repu: každá
stěna okna je rovina, jejíž poloha musí být kótou nebo řetězem určena; Ø válce je položka. Falešná zelená nevzniká –
doloženo testem k9-okna.test.ts (5/5, prochází i BEZ oprav k9): jen polohy X 20 / Y 20 → ✗ jmenuje stěny X 70 a Y 50;
jedna stěna → ✗ (≥ 3 položky); polohy + šířky nebo souřadnicově všechny stěny → ✓; kapsa kvádrem bez hloubky → ✗ Z 12;
kruhové okno bez Ø → ✗ Ø20.

## Testy
- Regresní testy (každý soubor zvlášť, ~3 s): `src/cad/w24r8/k9-sedlo.test.ts` 3/3, `k9-osazeni.test.ts` 5/5,
  `k9-obrys.test.ts` 5/5, `k9-okna.test.ts` 5/5, `k9-souhra-z8.test.ts` 3/3. Bez oprav (git stash jen zdrojů) padají
  sedlo 2/3, osazení 3/5, obrys 5/5; okna projdou i bez oprav (= doklad „není chyba“).
- Testy výkresu + parita (heavy, 104 souborů): 1426 passed, 3 failed → tři VĚDOMÉ změny očekávání (dřív dokumentovaly
  právě opravené mezery), po úpravě zelené:
  - `drawing-w15-review.test.ts` „osazená deska ze dvou kvádrů“: dřív „polohy 2/3 – chybí: poloha Kvádr 2 – X 10“
    (komentář přímo „Chytré kóty polohu osazení nekótují“) → teď 3/3 a „Poznámky a značky: osa souměrnosti“.
  - `engine/dims-fill-w24r3d.test.ts` K1-7 svařenec: stojina uprostřed pásnice má na výchozím listu osu souměrnosti →
    list úplný (ověřeno); výpis chybějící polohy stojiny + dokótovat → n/n se ověřuje na listu `kótovat nic`.
  - `w24r6/int4-souhra.test.ts` vd2 × šnek: pružina jako nové těleso vedle desky = „nezkontrolováno: těleso pružiny
    „Pružina“ (rozměry určuje pružina – tabulka pružiny)“ (celé těleso mimo obálku), díl jen z pružiny dál „konce drátu
    pružiny F…, F…“ (doplněno do testu).
  Parita (golden snapshoty `engine/parity.test.ts`, `parity-normalize.test.ts`) beze změny – nic se nepřegenerovávalo.
- tsc (heavy) čistý; `npm run lint` (heavy) 0 chyb (jen dřívější varování react-hooks); i18n `--check`: chybí 0.
- CLI (`npm run mncad -- run … --out <scratchpad>`): deska se sedlem ✓ (velikosti 4/4, polohy 3/3, přední 60), osazení
  souměrné / v X / v Y / nesouměrné ✓, výstupek ze skici ✓ (přední „(10) · 12 · 22“), kapsa L ✓ (↧8), průchozí L ✓,
  D s obloukem ✓ (R15), lichoběžník ✓, výstupek L ✓.
- e2e (heavy `npm run build` → `next start -p 3792`, Chromium ANGLE/SwiftShader): cad-w24r8-k9 14/14 (nové – výchozí
  list ✓ myší: karta Výkres → „Nový výkres“, panel „Kontrola kót – co chybí“), cad-drawing-springs 28 ok / 0 FAIL
  (celý zelený, „deska se sedlem + řez bez chyby“ ✓), cad-w24r7-z8 27/0, cad-w24r6-vk1 21/0, cad-w24r6-vd1 20/0,
  cad-w24r6-vd2 37/0, cad-w24r6-vk2 15/0, cad-w22-d 158/0. Server zastaven, `.next` smazán.

## Co zůstává (mimo tento úkol, poctivé ✗)
- Výstupek ze skici, který PŘESAHUJE desku (obdélník mimo obrys desky): kóty desky 100 / 60 se do horního pohledu
  nevejdou („Kvádr 1: nevešlo se čistě na list (horní)“), R8 ✗ jmenuje 100, 60 a polohy F1/F2; `výkres dokótovat`
  doplní (6/6, 5/5). Rozvržení, ne chybějící logika.
- Kvádr osazení zapuštěný do desky (`kvádr … v … 5 střed` – polovina výšky v desce): viditelná výška ≠ rozměr kvádru,
  Chytré kóty hlásí „rozměr 15 (Z) není v žádném pohledu vidět – kótujte ručně“ a R8 ✗ 15 (Kvádr). Modelovací
  zvláštnost, R8 by měl spíš chtít viditelnou výšku – kandidát na další kolo.
- R8 u obecného obrysu dál uvádí „nezkontrolováno: poloha obecného obrysu …“ (z8 – kontrola zná jen rozměry obrysu);
  Chytré kóty polohy vrcholů kreslí, ověření polohy obecného obrysu v R8 je samostatný krok.

## Souhra s xa / xb (rizika pro integraci)
- **xb – pružina (springs-kernel.ts, springs-exact.ts, přesné hrany broušených konců)**: `springFreeGeom` odebírá plochy
  těles pružiny podle VÝTAHU B-repu těchže těles (`buildShape(doc).bodies` → `brepOf` → `withoutFaces`). Když xb změní
  topologii vinutí (víc / jiné plochy konců), páruje se dál plocha na plochu ze stejného sestavení – riziko je jen, kdyby
  výkres sestavoval pružinu jinou cestou než `buildShape` (zjednodušení ISO 2162-1 v pohledech je jen kresba). Po sloučení
  pustit k9-sedlo.test.ts a e2e cad-drawing-springs (krok 8) + cad-w24r8-k9 (krok 4).
- **xb – jména těles**: `springOnlyBodies` jmenuje tělesa stejně jako `bodies.ts` (`nové těleso "Pružina"`, jinak
  „Těleso n“). Změní-li xb jmenování / přiřazení pružiny k tělesu, obálka bez pružiny se neuplatní (výsledek = stav před
  k9, ne pád – try/catch vrací původní výtah).
- **xa – zápis STEP (step-surfaces.ts, step-pcurves.ts, export.ts)**: k9 export nemění; výkres a R8 STEP nečtou. Riziko
  nulové kromě sdílených souborů slovníků.
- **xb – prodloužení plochy přes oblouk (surf-plane-strip.ts) a soukolí (agent-gears, pair-script)**: na Chytré kóty bez
  vlivu; obecný obrys se týká jen vysunutí ze skici.
- **Sdílené soubory**: `scripts/i18n/{en,de}/45-w24r8-k9.tsv` vs `45-w24r8-xb.tsv` (různé soubory); `src/cad/i18n/{en,de}.ts`
  jsou generované → při konfliktu přegenerovat `node scripts/cad-i18n-build.mjs`; `agent-guide.ts` + `schema-pro-ai.md`
  mění k9 i xb (různá místa) → sloučit obojí a pustit `npm run docs:text`.
- z8 e2e krok 3 (obecný obrys) používá `kótovat nic` → stále ✗ → dokótovat ✓ (platí i po k9).
