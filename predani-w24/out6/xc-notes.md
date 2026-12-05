# xc – vlna 24 kolo 9: zbytky zápisu STEP po kole 8 (RES8-XA-K1, RES8-XA-POL, RES8-XA-K9)

Worktree w24r9-xc, základ 8fa3004a (xa kolo 8), commit 439da439 (bez push). Všechny tři řádky „opraveno“: platný model →
STEP ✓ věrná kopie, po znovuotevření 0 vadných ploch (úplná přesná kontrola BRepCheck), týž objem; druhá čtečka
(occt-import-js) čte soubor také a objem sítě odpovídá. Brána ✗ out.reload-invalid zůstává pro skutečně vadné soubory
(syntetický step-damage, v_91_vadny_step).

Opravy jsou v jednom místě exportu – `writeStepFile` (formats/export.ts; text, CLI, HTTP, JSON, window.mncad, menu):
`exactStepSurfaces` (xa) → **`exactFilletTori`** → `refinePcurves` (+ **tečný dotyk**) → **`reseamSpheres`** → **`conditionCusps`** → zápis.
Každá úprava pracuje obecně podle geometrie, mění jen text BREP tvaru pro zapisovač a použije se, jen když výsledek
projde přesnou kontrolou a objem se nezmění (jinak null → zapíše se tvar bez ní). Díly bez dané situace se nemění.

## RES8-XA-POL – koule s otvorem přes šev (formats/step-seams.ts)

Příčina (zapisovač i čtečka, oprava na naší straně): šev koule (poledník u = 0) vede od pólu k pólu; otvor mimo osu ho
protne, šev se rozpadne na kusy a drát plochy jde od otvoru po švu k pólu a zpět („výběžek“). STEP degenerované hrany
v pólech nezná – zapisovač je vynechá podle normy a čtečka OCCT (STEPControl_Reader v replicadu i occt-import-js) je má
doplnit; u drátu s výběžky to nesvede, výběžky k pólům zahodí a z plochy zbude pruh mezi otvory.
Oprava: plocha koule s oběma póly a švem přerušeným jinými hranami dostane šev na volném poledníku (střed největší
mezery v u, žádná hrana ho neprotíná): nová koule téže geometrie s otočeným počátkem úhlu, p-křivky posunuté o −u0
(+2πk), staré kusy švu vypadnou, okraje otvorů jsou samostatné vnitřní dráty, vnější drát = celá koule (nový šev + dva
póly). Geometrie, 3D křivky, vrcholy ani hrany sdílené s jinými plochami se nemění.

Doklad: D2 (koule 30 + válec 6 40 v 5 0 -20 odebrat): soubor 0/2 vadných, V 13 347,10 mm³ (model 13 347,10, rel < 1e-6);
occt-import-js 13 345,79 (síť 0,001 mm). V6 (dva otvory): platný, 12 557,04 (occt 12 555,79). Bez úpravy: ⚠
out.check-failed – objem 790,06 mm³ (rozdíl 94 %), resp. 1 580. CLI: ✓ L5/L11 „věrná kopie modelu“, STEP otevřen
samostatně → kontrola přesně valid=1 vcheck=exact, 13,347 / 12,557 cm³.

## RES8-XA-K1 – kvádr + koule + zaoblit 1 (formats/step-tori.ts + tečný dotyk v step-pcurves.ts)

Příčina: zaoblení mezi rovinou kvádru a koulí je v jádře racionální B-splajn (2×10, póly 3×20) a ke kouli má skutečnou
mezeru až 3,3e-6 mm, kmitající po obvodu (aproximace). STEP tolerance hran nenese – čtečka je odhadne z 23 vzorků
(×1,00001, min. 1e-7) a mezeru mezi vzorky podcení; přesná kontrola najde maximum → 1/28 vadná (koule). Zpřesnění hran
před zápisem to neopraví (mezera je v plochách – tečný průnik B-splajnu s koulí neexistuje přesně).
Oprava: valivé zaoblení mezi souosými rotačními plochami (rovina / válec / koule) je přesně anuloid: střed trubice =
průsečík ekvidistant profilů sousedů v meridiánové rovině (ρ, z), malý poloměr = poloměr zaoblení – anuloid se pak
dotýká obou sousedů přesně pro jakékoli r. `exactFilletTori` najde B-splajnovou plochu, jejíž sousedé jsou souosé
rotační plochy, ověří meridiánový profil (síť 25×25, odchylka < 1e-5 mm), přichytí střed na průsečík ekvidistant,
zapíše TOROIDAL_SURFACE a nové p-křivky (kubický B-splajn přes Grevillovy body), pak `refinePcurves` přepočte hrany jako
průsečnice. Pro hrany, kde se plochy jen dotýkají (zaoblení × koule, Jacobián singulární), přibyl v `interFits` režim
tečného dotyku: bod hrany = průmět 3D křivky na bližší plochu, p-křivka na druhé ploše = průmět tohoto bodu (derivace
řetězově). Pojistka: všechny hrany anuloidu odchylka < 9,5e-8 mm (400 bodů), přesná kontrola platná, objem do 1e-6.

Doklad: TOROIDAL_SURFACE R = 8,944271900479 (√80: střed trubice = rovina z = 11 ∩ koule R 9), r = 0,99999998936; soubor
0/28 vadných, V 5 040,005 mm³ = model (rel < 1e-6); occt-import-js 5 039,81. Bez anuloidu ✗ out.reload-invalid 1/28.

## RES8-XA-K9 – kužel 30 10 30 + válec 6 40 v 8 0 -5 odebrat (formats/step-cusps.ts)

Příčina: okraj otvoru je tečný k horní kružnici kužele → na ploše kužele odcházejí dvě p-křivky z vrcholu stejným směrem
(hrot). Zapisovač tiskne reálná čísla na 12 desetinných míst: polovrcholový úhel 0,321750554397 se liší o 3,58e-13;
čtečka p-křivky ze souboru přeškáluje 1/cos α, některé (přímky/kružnice) přepočte průmětem → posun v o 3,77e-12. U hrotu
roste vzdálenost průsečíku jako √(2δ/κ): 3,77e-12 → p-křivky se překříží 2,1e-6 mm od vrcholu (tolerance vrcholu 1e-7)
→ drát sám sebe protíná, plocha kužele vadná, ač všechny hrany v toleranci (přesně to, co hlásil xa).
Oprava: `conditionCusps` najde v každé ploše dvojice konců hran v témže vrcholu a místě (u, v) se 3D úhlem < 1e-3 rad
a B-splajnovou p-křivku těsně u vrcholu odkloní na úhel 2e-3 rad od druhé (vložený uzel, posun pólu podél normály
k tečně v ploše; posun křivky ≤ 2e-8 mm, ověřeno), stranou od druhé p-křivky. Zaokrouhlení souboru už průsečík
nevytvoří. Pojistka: kontrola nesmí zhoršit, objem do 1e-9.

Doklad: 2 hroty odkloněny; soubor 0/4 vadných, V 9 628,42 mm³ = model; occt-import-js 9 627,61. Bez odklonu ⚠
out.check-failed (po načtení neplatné, 2/4).

## Testy

- `src/cad/w24r9/xc-step-zbytky.test.ts` 8/8 ✓: POL D2 + V6, K1, K9 (oprava použita, soubor 0 vadných, objem rel < 1e-6,
  occt-import-js rel < 1e-3, ablace bez dané úpravy vadná / jiný objem), „úpravy se netýkají“ (kvádr, koule, válec +
  zaoblit, kužel s osovou dírou → všechny tři null), doklad otevřením D2/K1/K9 (export step → otevřít → kontrola přesně
  valid=1 vcheck=exact → export step ✓ věrná kopie, týž objem).
- Bez opravy (vi.mock všech tří úprav na null, xc9/bez-opravy.txt): 7 z 8 padá; protokol: D2 ⚠ out.check-failed V 790,
  K1 ✗ out.reload-invalid, K9 ⚠ out.check-failed. Projde jen „úpravy se netýkají“.
- vitest (heavy) 53 souborů – seznam xa (step*/export*/kernel*/x*/w24r*, testy s writeStepFile / refinePcurves /
  out.reload-invalid / export step) + xc-step-zbytky, formats, compare, shape-health, motion, motion-clash, agent-motion,
  korpus parity.test.ts a parity-normalize: 52 ✓ + 1 přeskočený soubor (check-959 bez zdrojového dokumentu), 686 testů ✓,
  3 přeskočené (xc9/vitest-affected.txt).
- tsc (heavy) 0; eslint změněných souborů (heavy) 0; `node scripts/cad-i18n-build.mjs --check` 0 (chybí 0, nové tr() žádné).
- e2e (heavy: `npm run build` → `next start -p 3793`, Chromium swiftshader; skript xc9/e2e.sh, výstupy xc9/e2e/):
  cad-w24r9-xc 26/26 ✓ (D2, V6, K1, K9 – Soubor → STEP AP214 myší, úloha „ok“, ✓ věrná kopie, soubor nese
  SPHERICAL/TOROIDAL/CONICAL_SURFACE; stažený soubor znovu otevřen → kontrola přesně valid=1 vcheck=exact, V 13,347 /
  12,557 / 5,04 / 9,628 cm³ = model; brána: syntetický step-damage → valid=0 bad=2, Soubor → STEP úloha „fail“ ✗ 2/6,
  nikdy věrná kopie; bez chyb stránky), cad-w24r8-xa 16/16 ✓. Server zastaven, .next smazán.

## Přehrání sady xv (S/w24/tmp9-xc, kopie skriptů tmp8-xa, W = tento worktree, vždy --out)

- Proti tmp8-xa/o (compare.py → tmp9-xc/compare.txt): 73 běhů / znovuotevření beze změny (✓ zůstala ✓, ✗/⚠ kódy, objemy,
  platnost); jediný rozdíl H_pl020 – táž asynchronní ℹ „těleso: přesná kontrola platnosti – platné, ploch 9“ sloučená do
  řádku „L9,L12,L15 ×3“ místo samostatné u L15 (počty err/warn/note shodné, s exportem nesouvisí; xa popisuje totéž).
- Proti tmp7-xv/o (compare-xv.txt): stejné rozdíly jako xa (jen ✗→✓ exportů STEP: kužel, TV-034, přísný TV-034,
  pružiny, sestavy s pružinou), nic nového horšího.
- Časy (t= z hlavičky MNCAD, times.py → tmp9-xc/times.txt): 74 běhů, součet 620,3 s (xa) → 586,2 s (−5,5 %), žádný běh
  pomalejší o > 10 % a > 0,5 s. První běh ukázal u šnekového kola +0,6 s na export (šev: zápis textu BREP bez koule,
  hrot: čtvercové hledání vrcholů) – opraveno předběžným sítem (koule) a rozptylovými tabulkami; šnekové kolo teď
  +~0,1 s na export (xc9/cas2.txt), zbytek je zápis xa (exactStepSurfaces ~0,3 s).
- v_91_vadny_step (skutečně vadný soubor) a E_tv049b/c, F_pl015a/b, H_pl020, A_pair08 znovuotevření (FAIL, předexistující)
  beze změny – brána dál hlásí.
- website/mncad-out nezměněno.

## Navíc (mimo řádky xc)

- VER6-PERO-STEP („K dořešení po xc“): na hlavě xc hřídel s drážkou pro pero (rotovat profil + drážka 30 8 v 58 0
  vysunout 4 odebrat obráceně) → export STEP ✓ věrná kopie („p-křivky zpřesněny: hran 4“), samostatně otevřený soubor
  valid=1, 84,048 cm³ (xc9/cli/X_pero_new.txt). Opravuje to už zpřesnění p-křivek (x2/xa) – xc se toho dílu netýká.
