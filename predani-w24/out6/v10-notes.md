# Vlna 24 kolo 10 – stopa v (VER6-PROLIS-TEXT, VER6-DRAZKA-OSA, VER6-PATNI-KRUZNICE)

Worktree `.claude/worktrees/w24r10-v` (základ 7a41db5e, NEPUSHOVÁNO). Commit **d660017a** „Vlna 24 kolo 10 (v): umístění textů kót = kontrola listu, patní kružnice ozubení se nekótuje“ (nepushováno).

## Princip – jedna logika umístění = kontrola listu
Kontrola listu (`drawing-overlaps.ts sheetOverlaps`, druhy text×text, text×geometrie, text×osa, text×rám, text×kóta) je
měřítko. Obě místa, která texty kót umísťují, teď berou tytéž překážky:
- `drawing-dims-clear.ts clearDims` (dokótovat i GUI „Doplnit vše“ – obojí přes `fillDims` s `base`) už skóroval přes
  `OverlapProbe.textHits` (= kontrola listu); chyběl mu **kandidát** pro krátkou kótu.
- `drawing-dims-layout.ts DimLayout` (Chytré kóty v jádře) neznal **osy** listu (vrstva „center“) – doplněno týmž kritériem
  jako detektor (`segHitsBox` s tolerancí 0,2 mm jako ostatní úsečky).

## VER6-PROLIS-TEXT – opraveno
Příčina: tloušťka plechu 1,5 ve 2:1 = 3 mm mezi vynášecími čarami, text „1,5“ ~6 mm. Žádný kandidát `clearDims` s textem
uprostřed neměl 0 překryvů: v řadách mimo obrys text kříží vynášecí čáry sousedních kót (text × kóta), uvnitř přetíná obě
měřené hrany (text × geometrie). Zůstal nejlepší špatný → výstup PRACOVNÍ.
Oprava:
- `drawing.ts annotationGeometry` – délková kóta (vodorovná/svislá/šikmá, ne souřadnicová) umí `jog` = posun hodnoty podél
  kótovací čáry [mm listu, kladně a → b]; kótovací čára pokračuje pod text (ISO 129-1 – hodnota krátké kóty za šipkou).
  Bez `jog` (nebo |jog| < 0,05) je kresba beze změny – žádný golden se nemění. DXF def (linDef) dostává posunutý `mid`.
- `types.ts` – komentář pole `jog` rozšířen (pole už existovalo pro souřadnicové kóty).
- `drawing-dims-clear.ts candidates()` – když se hodnota nevejde mezi vynášecí čáry (rozpětí < šířka textu + 2), přidá ke
  každé poloze kótovací čáry i varianty s hodnotou za šipkou na obě strany; `spread()` je penalizuje +3 (dává se přednost
  textu uprostřed, pokud je bez překryvu); `pose()` (hlášení přesunu) nese `jog`.
Výsledek: e10 (neutrální plech) `Překryvy na listu: 0`, HOTOVO, „rozmístěno bez překryvů: … 1,5“; EN „READY“, overlaps=0.

## VER6-DRAZKA-OSA – opraveno
Příčina: drážka kružnicí se středem 31 mm od osy válce Ø60 → střed oblouku leží vně tělesa a jeho osový kříž (vrstva
„center“) vyčnívá z obrysu. `DimLayout.free()` kontroloval texty, rámy, kóty a vynášecí čáry, ale ne osy → Chytré kóty
položily celkovou výšku „40“ do řady 0 přes osu (text × osa); dokótovat ji pak nehýbal (kóta nebyla jeho).
Oprava: `DimLayout` sbírá úsečky vrstvy „center“ z výsledku listu a `free()` odmítne text, který osu protne → kóta jde do
další řady. Totéž platí pro osy, které Chytré kóty samy kreslí (`placeAxis` – osa souměrnosti, poznámka „centerline“ se
kreslí ve vrstvě „center“, tedy ji kontrola listu vidí) – po nakreslení se přidá mezi překážky. Riziko (vědomé): Chytré kóty jiných dílů, kde osa vyčnívá z obrysu přes řadu 0, se posunou o řadu dál – to je
přesně případ, kdy dřív kontrola listu hlásila text × osa.

## VER6-PATNI-KRUZNICE – opraveno
Příčina: `drawing-dims.ts turnedDims` bral patní válec ozubení (r = d_f/2) jako vnější válec obrysu a kótoval Ø82,5
(m3 z30) / Ø37,5 (m3 z15 polotovar + zuby). R8 (`dim-brep brepRequirements`) patní válce v pásmu zubů už vynechával.
Oprava: `turnedDims` vynechá válce s poloměrem patní kružnice z `featureNames(doc).teeth` (týž zdroj jako R8, tolerance
0,02 mm) – jedna mez pro Chytré kóty, dokótovat i kontrolu. Ruční kóta patní kružnice se neodmítá a není chyba (R8 ji
nepožaduje, ale ani nezakazuje; dimDuplicates ji nepovažuje za duplicitu – Ø82,5 ≠ Ø96). Návod (agent-guide →
schema-pro-ai.md přes `npm run docs:text`): „Chytré kóty patní Ø také ne, ruční kóta patní kružnice chybou není“.

## Testy
- `src/cad/w24r10/v-placement.test.ts` (6): PROLIS dokótovat (0 překryvů, úplnost, |jog| > 3, hlášení přesunu, text 1,5),
  kresba `jog` (jednotkově), EN/DE; DRAZKA kružnice 6 a 8 (Chytré kóty i dokótovat 0 překryvů, text 40 bez osy), DimLayout
  jednotkově (osa vně obrysu → řada > 0; sheetOverlaps text×osa 1 v řadě 0, 0 ve zvolené).
- `src/cad/w24r10/v-gears.test.ts` (4): m3 z30 s nábojem (bez 82,5, s 96 a 60, R8 bez 82,5, bez duplicit, 0 překryvů),
  m3 z15 polotovar+zuby (bez 37,5, s 51), ruční kóta patní (bez error/warn, Duplicity: žádné, kontrola úplná), EN/DE.
- Bez opravy (soubory vráceny `git show HEAD:…` kopií, NE stash): v-placement 6/6 FAIL, v-gears 3/4 FAIL (ruční kóta
  prošla i předtím – to je očekávané: kritérium „ruční kóta není chyba“ platilo).

## Ověření
- tsc (heavy) čistý; eslint změněných souborů (vč. e2e a w24r4vr testu) čistý; `cad-i18n-build --check` 0 chybí (nové
  klíče tr nepřibyly); `npm run docs:text` přegeneroval schema-pro-ai.md (1 řádek).
- vitest (heavy) – 160 souborů testů výkresu, kót, ozubení a parity korpusu (engine/parity.test.ts, parity-normalize):
  **158 passed / 2 skipped, 2400 testů zelených** (po přidání placeAxis znovu celé).
  První běh odhalil `engine/drawing-rules-w24r4vr.test.ts` OPP1-20: test zamykal dřívější poctivý zbytek
  „Překryvy na listu: 1 (text × geometrie 1)“ (svislá „4,5“ v pohledu plechu 6,5 – stejná krátká kóta jako PROLIS).
  Teď 0 překryvů a HOTOVO → očekávání **záměrně** změněno na `Překryvy na listu: 0` + „rozmístěno bez překryvů: … 4,5“.
- CLI (`npm run mncad -- run … --out scratchpad`): e10 plech s prolisem 0 překryvů HOTOVO (cs) / READY (en); drážka
  kružnicí 8 i 6 HOTOVO (cs) / FERTIG (de) 0 překryvů; kolo m3 z30 s nábojem bez Ø82,5 HOTOVO (cs, en – „Root diameter
  d_f = 82.500“ jen v tabulce ozubení); m3 z15 polotovar+zuby bez Ø37,5 HOTOVO; ruční kóta patní kružnice HOTOVO bez ✗/⚠.
- e2e (heavy build → next start -p 3795, Chromium swiftshader): **cad-w24r10-v 22/0** (myš: Kontrola kót › Doplnit vše na
  plechu, drážce i kole; nástroj Kóta klávesou D, „Ø průměr“, najetí na oblouk patní kružnice mezi zuby, Tab na kandidáta
  „Oblouk: Ø82,5“, klik, umístění, Enter), **cad-w24r6-vd1 20/0**, **cad-w24r6-vd2 37/0**, **cad-drawing-springs 26/1** –
  jediný FAIL „deska se sedlem + řez bez chyby“ je známý předchozí stav (RES-INT4-SEDLO, opravuje k9). Server zastaven,
  .next smazán.

## Incident – git stash (sdílený zásobník)
Během práce `git stash` v tomto worktree a souběžně ve w24r10-s prohodil změny (zásobník stash je společný pro všechny
worktree). Obnoveno bez ztrát: diff s10 uložen do patche ve scratchpadu, mé 4 soubory obnoveny `git apply`, s10 informována
(zpráva „main“); s10 pak commitla d467673e se svými soubory. Od té doby žádný stash – „bez opravy“ se ověřuje kopií souborů.

## Souhra s jinými stopami
- **k9** (w24r8-k9, 24931195, základ 7a41db5e): mění `drawing-dims.ts` (partExt, boxDims, `c.lay.placeAxis` osa
  souměrnosti, bossHeight), `dim-brep.ts`, `agent-guide.ts`/`schema-pro-ai.md`. Moje změna v drawing-dims je jen v
  `turnedDims` (filtr cyls) + import `featureNames`. `git merge-tree d660017a 24931195` = **bez konfliktu**. Věcné
  riziko: (1) k9 RES-INT4-OSAZENI kreslí osy souměrnosti přes `c.lay.placeAxis` – ty jsou teď pro DimLayout překážkou
  textu (moje změna v placeAxis); kóty k9 umístěné PO ose se tedy mohou posunout o řadu, pokud by text osu protínal
  (osa přesahuje obrys jen o 3 mm, řada 0 je 8 mm od obrysu → v praxi zřídka). Po sloučení pustit k9 testy osazení
  (w24r8/k9-*.test.ts) a e2e cad-w24r8-k9. (2) Obálka bez pružiny (springFree) mění rozsah pohledu – na patní kružnici nemá vliv (teeth z doc, ne z obálky).
  (3) R8 i Chytré kóty berou teď patní mez z `featureNames().teeth` – k9 změny `dim-brep.ts` je třeba zkontrolovat, že
  `teeth` nemění.
- **xc** (w24r9-xc, STEP): mění jen `agent-guide.ts` (+3 řádky) mimo můj odstavec – `git merge-tree d660017a 8fa3004a` **bez konfliktu**; výkres
  nesdílí (STEP zápis), riziko jen textové v návodu (`docs:text` po sloučení přegenerovat).
- **xd** (w24r9-xd, výkon kolizí): jen `agent-guide.ts` (+8). `git merge-tree` s a0a6eb8d hlásí konflikt v
  agent-guide.ts / schema-pro-ai.md / agent-gears.ts – **týž konflikt je i proti základu 7a41db5e** (xd stojí na starším
  47fffc9e); hunk agent-guide (ř. ~1654) neleží na mém řádku (~1695), moje změna konflikt nepřidává. Výkonově: DimLayout teď navíc
  prochází úsečky os (desítky až stovky na list) u každého kandidáta textu – zanedbatelné proti kolizím; `clearDims`
  přidává kandidáty s `jog` jen u kót, jejichž text se nevejde (×2 počet poloh) a jen u kót, které dokótovat přidal a mají
  překryv.
- **s10** (w24r10-s, 686f55c3): `git merge-tree d660017a 686f55c3` **bez konfliktu**.

## Golden / korpus
Žádný golden snímek se nezměnil (parita korpusu zelená beze změny souborů). Kresba bez `jog` je bitově stejná. Záměrně
změněné očekávání jen v `engine/drawing-rules-w24r4vr.test.ts` (OPP1-20 se řezem: 1 → 0 překryvů), viz výše.
