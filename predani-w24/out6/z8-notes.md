# z8 (vlna 24, kolo 7) – RES6-VD2-KAPSA: R8 vyžaduje velikosti kapes a výřezů

Worktree `.claude/worktrees/w24r7-k`, základ 47fffc9e + sloučení vd2 (dd04a31b). Commity z8:
6674c10f (oprava R8 + korpus 79g + i18n), 47b54155 (regresní testy, návod, očekávání), fd9e32dc (e2e, schema-pro-ai.md).

## Co se změnilo (sdílené jádro – text, CLI, HTTP, JSON dokument, window.mncad i GUI)

- **dim-complete.ts `requirements()`** – kapsa / průchozí výřez ze skici (vysunout … odebrat, na osové rovině):
  - obdélník a zaoblený obdélník: nové položky velikosti `sksize:<f>:<e>:<osa>`, popisky
    „délka Vysunutí 1 – X 50“ a „šířka Vysunutí 1 – Y 30“. Delší strana je délka; při shodě je osa X délka.
    Položky mají `span` = obě stěny a `chain: true`.
  - drážka (ovál): „šířka drážky Vysunutí 1 – 10“ (`sksize`, pole `arcEnds`). Šířku splní i R nebo Ø koncového oblouku.
    Délka drážky (`sklen`) se nemění. Položka skpos podél drážky má v `at` navíc středy koncových oblouků.
  - obecný obrys (lomená čára, čáry, oblouky; `profileExtents`): `skext:<f>:<skupina>:<osa>`
    „délka/šířka obrysu Vysunutí 1 – X 50 / Y 35“. Vzniká jen pro osu, kde obě krajní souřadnice mají přímou stěnu
    kolmou k ose. Pole `ends` drží body pro návrh kóty.
  - kruh: beze změny (Ø z B-repu a poloha středu).
  - `floorLabels` (volá se v `checkSheet` po sloučení položek z B-repu): položka roviny dna slepé kapsy dostane příponu
    „(dno Vysunutí 1 – hloubka 8)“. Týká se jen blind/midPlane vysunutí bez from/dir/extent2 na osové rovině skici.
  - bez B-repu (jen historie) se položky `chain` vyřadí, takže výsledek je jako dřív.
- **dim-complete.ts `matchReq`**:
  - Položku velikosti s `chain` splní jen délková kóta stejné hodnoty, jejíž OBA konce leží na stěnách. Dřív stačil jeden
    konec. Kóta polohy 0 → 30 proto nesplní velikost 30.
  - Nová větev `arcEnds`: R nebo Ø kružnice v pohledu podél osy oblouku se středem v koncovém středu drážky.
  - Poloha dál vylučuje kótu přes kapsu (`isOwn`).
- **dim-complete.ts `suggestDim`**: velikost obecného obrysu se navrhne mezi body `ends`.
- **dim-brep.ts `brepRequirements`**: válce koncových oblouků drážky (`slotArc`) jsou kryté položkou šířky drážky.
  Samostatné „2× R5“ už nevzniká.
- **dim-brep.ts `brepMatch`**: hned po `base` je smyčka pro položky `chain` (size, missing, se span). Položka je
  splněná, když řetěz kót (union-find `L`) spojí obě stěny, nebo když jsou obě stěny spojené se základnou.
  Hlášení je „určeno řetězem kót“.

## Záměrné změny chování

- Holý list s kapsou nebo výřezem je nově ✗ s položkou velikosti (dřív ✓ jen s polohami).
  `výkres dokótovat` a GUI „Doplnit vše“ doplní právě chybějící kóty: velikost mezi stěnami, polohu od hrany dílu a dno.
- Drážka: místo „2× R5“ je položka „šířka drážky … – 10“.
  - Chytré kóty drážky jsou teď ✓; dřív byly falešně ✗ kvůli chybějícímu R5.
  - dokótovat okótuje šířku místo R. U drážky pro pero na hřídeli přidá „8“ místo „R4“, takže ruční kóta 8 by byla
    duplicitní.
- Obecný obrys: Chytré kóty ho nekótují, takže list zůstane ✗ s „délka/šířka obrysu“. Doplní ho dokótovat nebo GUI.
- Kapsa vytvořená jako kvádr nebo válec s `odebrat` (okno) zůstává na modelu rovin z B-repu. Pojmenované položky
  velikosti nedostala; řetěz rovin ji určuje jako dřív. Pokud to bude potřeba, je to možné rozšíření.

## Změněné zlaté snímky a očekávání

- Korpus `engine/__corpus__/golden/79g-functional-profile-refind.txt` (jediná změna; ostatní snímky beze změny):
  - funkční profil má nové položky „délka Vysunutí 1 – X 30“ a „šířka Vysunutí 1 – Y 20“;
  - velikosti 3/3 → 5/5 a 4/4 → 6/6;
  - tolerance 0/4 → 0/6 a 0/3 → 0/5;
  - dno má popisek „(dno Vysunutí 1 – hloubka 5)“;
  - položky jsou přečíslované.
- `engine/drawing-rules-w24r4vr.test.ts`: `KEY_TOL` už nepřidává ruční kótu 8. Šířku okótuje dokótovat a
  „výkres tolerance 8 P9“ jinak hlásila nejednoznačnost.
- `engine/dims-depth-w24int.test.ts`: regex položky dna obsahuje „(dno Vysunutí 1 – hloubka 8)“.
- `public/cad/schema-pro-ai.md` je přegenerovaný (`npm run docs:text`) z `agent-guide.ts`, +8 řádků odstavce o kapsách.

## i18n

`scripts/i18n/{en,de}/45-w24r7-z8.tsv` má 7 klíčů (délka/šířka, šířka drážky, délka/šířka obrysu,
„určeno řetězem kót“, „(dno {0} – hloubka {1})“). Výsledné `src/cad/i18n/en.ts` a `de.ts` jsou přegenerované
a `--check` hlásí chybí 0.

## Rizika souhry s vk1 a vd1 (mění stejné soubory R8)

- **vk1 (R4O1-1)** mění `checkSheet` (`splitAux`: určující a pomocné kóty), `matchReq`, `brepMatch` a `coaxPcdMatch`.
  Přidává pole `anns` v `DimReq`, vlastní řetěz (`chained`, „určeno řetězem kót“) a `auxOnly`.
  - Konflikty při slučování čekám ve větvi size/span v `matchReq` (z8 tam přidává `onEdge` pro `chain` a větev
    `arcEnds`), v `checkSheet` (z8 tam volá `floorLabels` a filtruje `chain` bez B-repu) a hned za `base` v `brepMatch`
    (smyčka chain).
  - Po sloučení musí z8 položky `chain` párovat jen s URČUJÍCÍMI kótami. Pomocná kóta v závorce nesmí splnit šířku
    kapsy, takže smyčka chain musí stavět `L` jen z určujících kót. Pokud vk1 staví `L` ze všech kót, je potřeba ho
    omezit.
  - vk1 `chained()` a z8 smyčka v `brepMatch` dělají podobnou věc. Stačí jedna z nich; ověřit, že se nezapisují
    dvě různá `why`.
  - z8 položky mají pole `span`, takže na ně platí i vk1 „konce = interval položky“.
  - Klíč i18n „určeno řetězem kót“ mají obě stopy (z8 v 45-w24r7-z8.tsv). Překlad je stejný; při sloučení řádek
    jedné stopy odebrat, pokud by `cad-i18n-build` hlásil duplicitu.
- **vd1** mění `fillDims` (navržená kóta, jejíž rozměr list už kótuje, se nepřidá; prostá kóta se nahradí
  informativnější; `removed` a `smartOff`) a `dim-brep.ts` (`envAx`, `isEnvelope`, `coaxPcdMatch`).
  - z8 testy počítají kóty přidané dokótovat. U kapsy 8/8/7/9/10/7 a 7 s ruční délkou. Kdyby vd1 nahradil například
    délku 50 jinou kótou, počty se mohou změnit. Pak ověřit, že úplnost zůstane n/n a počet sedí s chybějícími položkami.
  - Konflikty čekám v `fillDims` a `suggestDim` (z8 tam čte `q.ends`) a v `brepRequirements` (z8 `slotArc` v `covered`).
- **Kontrola po sloučení**: `npx vitest run src/cad/w24r7/z8-kapsy.test.ts src/cad/engine/drawing-rules-w24r4vr.test.ts
  src/cad/engine/dims-depth-w24int.test.ts src/cad/engine/parity.test.ts` plus vk1/vd1 testy. Pak e2e
  `cad-w24r7-z8` a `cad-w24r6-vd2`.

## Předem existující selhání (ne z8)

`e2e/cad-drawing-springs.e2e.cjs` má 2 FAIL, které jsou stejné i se starým R8 z dd04a31b (ověřeno v Node):
- „deska se sedlem“: R8 polohy 2/4, chybí F6 Z 60 a F11 Z 45 v pohledu přední;
- „šnek: Volby pružiny neuvádí“: výpis obsahuje „nezkontrolováno: konce drátu pružiny …“.

cad-w24r6-vd2 e2e prošel celý.

## Ověření

- `src/cad/w24r7/z8-kapsy.test.ts`: 13/13 s opravou; bez opravy R8 padá 12/13.
- Testy výkresu a R8 přes heavy: 81 souborů, 1389 passed / 4 skipped (včetně parity korpusu).
- tsc 0, eslint 0 na změněných souborech, i18n `--check` chybí 0.
- e2e cad-w24r7-z8 27/27 ok (build + `next start -p 3789`, swiftshader); cad-w24r6-vd2 ok.
- Server je zastavený a `.next` smazaný.
