# k12 – vlna 24, kolo 12 – INT3-SETBACK-LIST (R8, R21)

Worktree `/home/user/Mnastrojarna-center/.claude/worktrees/w24r12-k`, základ 57f64b25 (k11), nepushováno.
Commity: 8328b83a (jádro + test), 321b9a9e (návod pro AI, i18n), __E2E_COMMIT__ (panel ⚠ + e2e).

## Stav: opraveno

**Příčina.** R8 (`dim-complete.ts` / `dim-brep.ts`) bral plochy rohových přechodů zaoblení se setbackem (Coonsova
záplata, BSPLINE) jen jako „nezkontrolováno: plochy volného tvaru“ – hodnota setbacku, která tvar přechodů určuje, se
na listu nevyžadovala a list byl ✓ HOTOVO bez ní. Obecně: plocha volného tvaru, kterou na listu nic neurčuje, nebyla
otevřeným bodem R21 (výstup HOTOVO). Výtah tělesa (`PartGeom`) měl jen součet `otherArea`, bez jednotlivých ploch.

**Oprava.**
- `drawing-dims-geom.ts`: `PartGeom.others` – plochy mimo roviny, válce, kužely a anuloidy (plocha, druh, obálka).
- `dim-freeform.ts` (nový): zaoblení se setbackem z historie (`setbackFeatures`), plochy přechodů ve výtahu
  (`setbackFaces`: volný tvar u vrcholu, obálka ≤ 2·(setback+R), dotyk ≥ 2 plochy zaoblení s poloměrem prvku),
  tabulka/označení (ozubení, pružina/šroubovice, modelovaný závit = celý díl jako dřív bez otevřeného bodu),
  texty listu (`sheetSetbackValues`, poznámka „tvar dle 3D modelu“ cs/en/de).
- `dim-complete.ts`: položka R8 `setback:<id>` „setback 6 (rohové přechody R3)“, zdroj „Zaoblení 1 · plochy přechodů
  F… – určeno parametrem setback“; splní ji text s hodnotou kdekoli na listu (popis zaoblení „12× R3, setback 6“,
  popis „setback 6“, poznámka). `freeform` ve výsledku = obecné plochy volného tvaru bez určení (+ `noted`).
- `dim-brep.ts`: plochy přechodů už nejsou v „nezkontrolováno: plochy volného tvaru“ (zbytek plochy ano).
- `drawing-dims.ts` (Chytré kóty): popis zaoblení se setbackem „12× R3, setback 6“ (setback = R → kulový roh, beze
  změny „12× R3“). `drawing-notes-rules.ts`: „setback“ v `CALLOUT_WORDS` (popis není volný text).
- `dim-complete.ts` `setbackSuggest` → `výkres dokótovat` / `výkres doplnit kóty` / GUI „Doplnit“, „Doplnit vše“ (sdílené
  `fillDims`) doplní popis „setback 6“ k viditelnému oblouku R3; bez viditelného oblouku důvod s příkazem poznámky.
- `drawing-dimcheck.ts`: `freeformTexts` → `dimExportWarnings` (otevřený bod R21 → PRACOVNÍ) a `dimCheckIssues`
  (`drawing.warning`, data `{faces, area, freeform:true}`).
- GUI `dim-check-panel.tsx`: řádek `[data-dim-freeform]` ⚠ v panelu Kontrola kót.

**Nové texty (i18n en/de, `scripts/i18n/{en,de}/45-w24r12-k12.tsv`, 7 klíčů):**
„{0} · plochy přechodů {1} – určeno parametrem setback“, „{0} (rohové přechody {1})“, „hodnota setbacku na listu není –
popis zaoblení „{0}, {1}“ nebo poznámka (výkres dokótovat ji doplní)“, „oblouk zaoblení {0} není v žádném pohledu vidět
– hodnotu setbacku doplňte poznámkou: výkres poznámka "Rohové přechody {1}"“, „označení závitu“, „pružina / šroubovice –
tabulka pružiny“, „plochy volného tvaru {0} ({1} mm²) na listu nic neurčuje (kóty, tabulka ani parametr) – tvar
okótujte, nebo doplňte poznámku „tvar dle 3D modelu“ (výkres poznámka "Tvar dle 3D modelu")“.
EN poznámka „Shape per 3D model“, DE „Form nach 3D-Modell“ – ověřeno CLI.

## Test

`website/src/cad/w24r12/k12-setback.test.ts` – 8 testů, bez opravy 6 z 8 padá (zbylé 2 = „beze změny“ pojistky):
holý list ✗ jen s položkou setbacku + export odmítnut, ruční poznámka → ✓ HOTOVO; dokótovat → 5/5, popis „setback 6“,
PDF zpětné čtení popisy 1/1, HOTOVO; Chytré kóty „12× R3, setback 6“ ✓; zdroj „určeno parametrem setback“ (8 ploch),
bez „nezkontrolováno: volného tvaru“; `zaoblit 3` a `zaoblit 3 setback 3` beze změny (4/4, 113 mm² nezkontrolováno,
HOTOVO); šablonování kruh → obdélník ⚠ „nic neurčuje“ → PRACOVNÍ; s poznámkou „Tvar dle 3D modelu“ → HOTOVO; ozubení
a pružina beze změny (HOTOVO, bez otevřeného bodu).

## Ověření

- CLI cs (`$W/k12/cli/k12-cs.log`): „Blok SB“ – `výkres stav` ✗ chybí 12× R3 [pohled horní] + setback 6 (…určeno
  parametrem setback); `výkres dokótovat` doplní `a5 setback 6`; HOTOVO. „Prechod“ (loft) ⚠ … nic neurčuje → PRACOVNÍ,
  po poznámce HOTOVO.
- CLI `--lang en` / `--lang de`: setback stejně (EN „setback 6 (corner transitions R3) … defined by the setback
  parameter“, DE „Eckübergänge … durch den Setback-Parameter bestimmt“). Loft spuštěn zvlášť s lokalizovanými názvy skic
  (Sketch / Skizze – v cs skriptu „Skica 1“ v en/de neexistuje, to je vlastnost skriptu, ne chyba):
  EN „free-form faces … are not defined by anything on the sheet“ → WORKING, po „Shape per 3D model“ READY;
  DE „Freiformflächen … durch nichts bestimmt“ → ARBEITSSTAND, po „Form nach 3D-Modell“ FERTIG.
  `website/mncad-out` beze změny (vše s `--out`).
- vitest (heavy): testy výkresu + parita 106 + 30 souborů (1439 + 600 testů) zelené; souvisejících 23 souborů
  (setback x3a/x2/g1, fillet-shapes, k1, tahák, návody, cli/job…) 290 testů zelené.
- Parita: `parity.test.ts` zelený; PARITY_OUT vs. zlaté snímky – rozdíly jen v 11 známých řádcích prostředí Node
  (sestava „objem Σ / Kolize“, „bez 3D okna“), žádný řádek výkresu → **zlaté snímky beze změny** (korpus nemá díl se
  setbackem ani volným tvarem na listu; nic k přegenerování).
- tsc, `npm run lint` (heavy) bez chyb (jen staré varování settings-dialog), `cad-i18n-build --check` chybí 0.
- e2e: __E2E__

## Tahák

Beze změny (žádný nový příkaz; `výkres dokótovat`, `výkres ověřit výstup` HOTOVO/PRACOVNÍ v něm jsou). Velikosti cs
5110 B, en 5080 B, de 5103 B (limit 5120). Návod pro AI: jen 7 přidaných řádků (agent-guide.ts → schema-pro-ai.md).

## Souhra / rizika pro integraci

- `PartGeom.others` chybí (starší keš výtahu) → `splitFreeform` vrátí null: chování jako dřív (bez položky setbacku
  z výtahu, bez otevřeného bodu); Chytré kóty pak rozhodnou podle prvku (`setbackPatches`: setback > R).
- Nově ⚠ otevřený bod (PRACOVNÍ, ne ✗) u listů s plochou volného tvaru bez určení: šablonování, tažení po spline,
  plochy, import, **nápis (text)** a **eliptické / kuželosečkové zaoblení**. Sonda: nápis byl už dřív ✗ (úhel šikmé
  plochy glyfu, předchozí stav), eliptické zaoblení už dřív PRACOVNÍ („vynecháno: 4× R3: oblouk zaoblení v pohledu
  nenalezen“) – žádný dřív HOTOVO list neklesl. Poznámka „Tvar dle 3D modelu“ bod uzavře. Návrh na další kolo: eliptické
  zaoblení by mohl splnit popis D1 × D2 (rho) stejně jako setback.
- Ozubení / pružina / modelovaný závit: určení tabulkou platí pro celý díl (jako dosud) – loft na stejném dílu
  s ozubením otevřený bod neukáže.
- Předchozí mezera mimo rozsah (stejně na 57f64b25): na výchozím listu Chytrých kót kvádru se zaoblením R8 hlásí
  „12× R3 [pohled horní]“ chybí, i když popis R3 je v pohledu přední; `výkres dokótovat` doplní R3 v horním pohledu → ✓.
- Hodnoty setbacku u vrcholů (`setbacks[{at,d}]`) – položka chce všechny hodnoty („setback 6 / 8“); popis z Chytrých kót
  i dokótovat je píše.
