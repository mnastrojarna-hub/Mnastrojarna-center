# Vlna 24, kolo 6 – stopa vd1 (dokótovat: umístění, překryvy a duplicity)

Worktree `.claude/worktrees/w24r6-vd1`, základ 4e4ec154. Řádky: VER4-vr-OPP1-23, R4O1-13, REG4-2-3, REG4-2-5, REG4-2-9,
REG4-3-5, RPL-QA-FULL-14-TAB-RAM, VER4-v-TXT-11 – vše opraveno (stav ověření níže).

## Co se změnilo (jádro)

- **Nový čistý modul `src/cad/drawing-dimdup.ts`** – duplicitní kóty z geometrie pohledů (ne z textu). Klíče významu:
  délková kóta (osa + interval, `linMeaning` – beze změny), kružnice v souřadnicích modelu (`O:` – Ø, R, popis díry s hrotem
  na kružnici nebo s `circle`, délková kóta přes celou kružnici / obrys kulatého dílu / osa → hlava zubu), průměr obrysu
  napříč pohledy (`D:` – jen interval přes celý obrys pohledu: kružnice v pohledu podél osy ani Ø z boku nenesou polohu na
  ose, týž Ø jinde na ose je jiná plocha), R rotační plochy souměrné podle osy (`T:`). Pomocná kóta v závorce se do nových
  klíčů nepočítá. `drawing-agent.ts` `dimDuplicates` je teď re-export odtud.
- **R18d ⚠ `drawing.dim-duplicate`** (drawing-dimrules.ts, drawing-issues.ts `DIM_DUP_KEY`, engine/codes.ts,
  engine/sheet-eval.ts) – výkres stav „Duplicity“, konec bloku, export → PRACOVNÍ; oprava v panelu: pomocná kóta / smazat.
- **R8 (dim-brep.ts)**: celkový rozměr napříč osou obalového Ø (i hlavy zubů, `isEnvelope`) splní kóta toho Ø; osy
  obalových válců jsou základnou (`envAx`) – kolo z30 splní polohu drážky v náboji bez 95,68.
- **dokótovat (dim-complete.ts `fillDims`)**: navržená kóta, jejíž rozměr list už kótuje, se nepřidá (důvod v hlášení);
  vygenerovanou/doplněnou prostou kótu nahradí informativnější (Ø / R / popis) jen když úplnost a určení středů neklesnou;
  odebrané vrací `removed` a klíče `off` → `smartOff` listu (Chytré kóty je znovu nevygenerují). Výpis „odebrány duplicitní
  kóty: …“ (CLI i GUI Doplnit vše).
- **Překryvy (drawing-overlaps.ts)**: nový druh `text-axis` (středová/osová čára přes text kóty – sheetOverlaps i sonda
  umístění), centrovací značky rámu (`frameMarks`) jako text × rám i v sondě umístění.
- **Automatické měřítko (drawing-dims.ts `frameOut`)**: text Chytré kóty přes rám = nevešlá kóta v pořadí pokusů.
- **drawing.ts**: písmena tabulky děr mimo kružnici díry (Occupancy), trimCentringMarks i u tabulky ozubení.
- **drawing-welds.ts**: značka svaru na listu – další pohledy, pak volné místo v rámu (mřížka), až pak původní poloha.
- **dokótovat × ruční Ø bez počtu (drawing-dimcheck.ts `countUpgrade`)**: ruční „Ø8“ u první díry skupiny a navržené
  „2× Ø8“ téže kružnice → počet se doplní do ruční kóty (id, poloha, tolerance zůstanou) – dřív vznikla druhá kóta téže
  kružnice (korpus 79-dims-complete); s kontrolou duplicit by jinak položka zůstala neúplná.
- **Detail (`výkres detail …`, drawing.ts `detailView`)**: výchozí místo vpravo od zdrojového pohledu, když koliduje s jiným
  pohledem (okraj 3 mm na osy), izometrií, razítkem nebo dřívějším detailem → nejbližší volné místo v rámu. Dřív ležel
  detail přes boční pohled a osa jeho díry vedla přes popis „A (2:1)“ (nový druh text × osa to odhalil v drawing-d4).
- **Výpis chybějících kót (dim-brep.ts `coaxPcdMatch`)**: položka celkového rozměru napříč osou obalového Ø, dokud Ø na
  listu chybí, říká „– splní ji kóta Ø165“ (`výkres kontrola kót`, panel Kontrola kót, hláška `drawing.dims-incomplete`).
  Dřív výpis u příruby bez kót nabízel „165 (délka X)“, „165 (šířka Y)“ i „Ø165“ jako tři kóty (REG4-2-3); počty i stav
  beze změny.
- Návod (agent-guide: odstavec text × osa, R18d řádek, bullet Duplicitní kóta, kód v tabulce), tahák, CLI nápověda
  (`výkres smazat <id> (duplicitní kóta)`), i18n `45-w24r6-vd1.tsv` (en/de), schema-pro-ai.md, tahak*.md.

## Testy a ověření

- `src/cad/w24r6/vd1.test.ts` – 16 testů; 12 původních padá na kopii 4e4ec154 (ověřeno na kopii základu); kotouč
  (osazení Ø100 dole, zápich Ø100 ↧5 nahoře) hlídá falešnou duplicitu – bez omezení na obrys dílu dokótovat Ø100 neprávem
  odebral; „2× Ø8“ v ruční kótě, detail mimo boční pohled a výpis „splní ji kóta Ø150“ padají bez svých oprav (ověřeno vypnutím
  opravy).
- Zlaté snímky korpusu (záměrná změna): 44-help-search (tahák `výkres stav vše` – Duplicity), 79-dims-complete (počet
  2× doplněn do ruční Ø – id o jedno níž), 79d-dim-detached (⚠ drawing.dim-duplicate: Chytré 60 + ruční 60, popis Ø8 skrz +
  ruční Ø8 – dřív „✓ bez nálezů“ i s „Duplicity (1)“ ve stavu). Parita 130/130.
- Test jiné stopy upraven podle R18d: `w22/greens-d.test.ts` bod 20 – místo „✓ bez nálezů“ je jediný nález
  ⚠ drawing.dim-duplicate (ruční 60 vedle vygenerované 60).
- `src/cad/drawing-dims.test.ts` (22) – oběžné kolo z fixtures: Ø100 v předním (osazení) a „Ø100 ↧5“ v horním (zápich) –
  odhalilo falešnou duplicitu, opraveno omezením klíče `D:` na obrys dílu.
- CLI repro (scratch r6vd1/s, výstupy o/): viz sekce Výsledky.
- e2e `website/e2e/cad-w24r6-vd1.e2e.cjs` (build → next start 3783 → skript → stop, .next smazán).

## Rizika souhry s ostatními stopami

- **Repro auditorů s pevnými id** (k1: `výkres tolerance a3 H7`, `a7 JS9`) po změně míří jinam – dokótovat už nedá „52“,
  takže Ø20 je a2 a šířka drážky a6; ověřeno variantou s odkazem hodnotou (`výkres tolerance Ø20 H7`, `6 JS9`, jako návod).
- **Id kót se mohou posunout**: dokótovat odebírá vygenerované duplicitní kóty (52, 165 × 165, 50,629 …) a přidává jejich
  klíče do `smartOff` – testy/e2e jiných stop, které čekají konkrétní `aN` nebo „52“ v horním pohledu, se změní.
- **`text-axis` je nový druh překryvu** – listy, kde osa vede přes text kóty, už nemají „Překryvy 0“ (dřív falešná zelená);
  testy jiných stop s `overlaps.total === 0` mohou padnout, i když jejich kód nezměnily.
- **`frameOut` mění volbu automatického měřítka** (např. 2:1 → 1,5:1 / větší list), když by text kóty vyjel za rám.
- **R8 `envAx`** (osa obalového válce jako základna) a celkový rozměr splněný Ø – stopa vd2 mění dim-brep.ts / dim-complete.ts
  souběžně (featureNames, úkosy, šikmé díry); při slučování zkontrolovat `brepMatch` a `coaxPcdMatch`.
- **Značka svaru** se nově může umístit do jiného pohledu / volného místa rámu – snímky a testy, které čekaly polohu u hrotu
  v prvním pohledu, se změní.
- **Tahák**: DE má 5098/5120 B – každý další řádek jiné stopy v `výkres stav vše` hrozí překročením limitu.
- `drawing-agent.ts` `dimDuplicates` je re-export z drawing-dimdup.ts (stejná signatura, širší význam) – volající z jiných
  stop dostanou i mezi-pohledové skupiny.

## Výsledky (konečný stav, commit d05a41f2)

- `tsc --noEmit` (heavy): exit 0. `eslint` na 21 změněných souborech: 0 chyb, 1 varování – `drawing-workspace.tsx:212`
  react-hooks/exhaustive-deps, starší (3b440a57), mimo tuto stopu.
- vitest (heavy) na d05a41f2: dotčená sada 48 souborů (affected.txt) 47 prošlo + 1 přeskočen, 836 testů prošlo, 3 přeskočeny;
  samostatně po poslední změně: vd1 16/16, dim-complete 27/27,
  dims-r8-w24r3 12/12, drawing-dims-review 16/16, w24r4-v 16/16, dims-fill-w24r3d 15/15, dims-d3 10/10.
- Parita korpusu 130/130 (zlaté snímky 44-help-search, 79-dims-complete, 79d-dim-detached změněny záměrně).
- `node scripts/cad-i18n-build.mjs --check`: chybí 0 (en/de), `cad-docs-text.mjs --check` exit 0.
- e2e `cad-w24r6-vd1.e2e.cjs` na buildu z d05a41f2: 20 × ok, 0 × FAIL, bez chyb stránky; server zastaven, `.next`
  smazán. (Mezikolo e2e spadlo na EADDRINUSE – na portu 3783 visel vlastní `next-server` z prvního běhu, `pkill -f 'next
  start'` ho nechytí, protože se proces přejmenuje; úklid teď ukončuje `next-server` podle cwd worktree.)
- CLI repro na svazku 0.1.0-21c79fbe (kopie, scratch r6vd1/of):
  - k1v (kolo s nábojem, tolerance odkazem hodnotou Ø20 H7 / 6 JS9): bez 52, Duplicity žádné, Překryvy 0, HOTOVO.
  - k1 (původní repro s pevnými a3/a7): Duplicity žádné, Překryvy 0; ✗ R10/R9c jen proto, že a3 je teď Ø40 (dřív 52) –
    viz Rizika.
  - x-opp1-23g / x-opp1-23 / x-tab2x: Duplicity žádné, Překryvy 0, HOTOVO (bez 52, 95,68, 50,629 × 50,889, 25,444).
  - x-vyk48: před dokótováním výpis „165 (délka X) … – splní ji kóta Ø165“; po dokótování horní „4× Ø18 · Ø61 · 145“,
    pravý „48 · Ø165 · Ø88 · 6× 1,5×45° · 18“, 8/8 · 4/4, Duplicity žádné, Překryvy 0, HOTOVO (✗ jen z L10 `výkres
    kontrola kót` před dokótováním – záměr skriptu).
  - op1-b-gear: Duplicity žádné, Překryvy 0; ✗ R9c drážka pro pero bez tolerance (správně, skript ji nezadává).
  - x-txt11a: ⚠ drawing.dim-duplicate a1 Ø16 = a2 R8; text × text 1 (dvě ruční kóty bez polohy na sobě – nahlášeno);
    ✗ R8 (skript nedokótuje). x-txt11b, x-txt11c, op1-T1: ⚠ duplicita, výstup PRACOVNÍ.
  - x-opp1-2: měřítko 1:1 (základ 2:1 s „text × rám 1“), Překryvy 0, HOTOVO; ✗ ř. 8 `výkres upravit a1 přípona` – a1 je
    osa i na základu 4e4ec154 (ověřeno sondou na kopii základu), chyba skriptu, ne této stopy.
  - x-txt07: Překryvy 0 na všech listech (✗ R8 – skript nedokótuje tloušťku 6; na základu 4e4ec154 totéž, ověřeno sondou).
  - x-opp1-20: Překryvy 0, HOTOVO. x-nab71: Překryvy 0, HOTOVO.
  - s8-svar / s8d-nosvar: Překryvy 0; s8-svar zpětné čtení PDF „svary 1/1“ (značka a5 na listu) (✗ asm-incomplete – skript
    nemá výkresy dílů, R22).
  - tab2y (`--open` QA soubor z auditu, jen spuštěn, nekopírován): Překryvy 0, HOTOVO.

