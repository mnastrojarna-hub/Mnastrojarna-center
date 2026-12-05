# vk2 – vlna 24 kolo 6: výkres – stav HOTOVO, revize a přepočet

Worktree `.claude/worktrees/w24r6-vk2` (detached HEAD z 4e4ec154). Řádky: R4O1-7, R4O1-15, R4O1-17, R4O1-18, R4O1-19,
VER4-vp-R21, VER4-vp-R15b (+ duplicity VER4-vp-VER-R15b, VER4-vp-REG-2-1), REG4-2-1, REG4-2-4 – všechny „opraveno“.

## Nové příkazy

Žádné. Návod (`agent-guide.ts`) má novou odrážku **„Vydání, přepočet a vazba ručních kót (vlna 24 kolo 6)“** u výstupní
brány a rozšířené řádky R21 (otevřené body), asm-incomplete (po osách) a dim-detached (úhel bez vazby);
`public/cad/schema-pro-ai.md` přegenerován (`node --experimental-strip-types scripts/cad-docs-text.mjs`), diff jen v těchto oddílech.

## Nové moduly

- `src/cad/drawing-anchors.ts` – kotvy prvků (středy děr / válců / kuželů / trubek) v souřadnicích pohledu
  (`featureAnchors`, `withAnchors`), vazba bodu kóty na prvek `fref` (`bindAnchors`), dohledání po změně modelu
  (`followAnchors`, volá `resolveDim`). Čisté funkce, z `drawing.ts` jen typy.
- `src/cad/drawing-dim-points.ts` – `pointOn`, `undeterminedPoints` (přesunuto z drawing-dim-attach, re-export zůstal) –
  jedno místo pro vložení kóty (drawing-marks) i protokol 1 : 1 (reference/protocol.ts).

## Záměrné změny chování

1. **`výkres vydat A` po změně modelu, když list už nese rev. A z jiného modelu = ✗ op.failed** (dřív ⚠ a přepsání vydání).
   Hláška radí `výkres vydat B`. GUI tlačítka nabízejí nové písmeno (beze změny); kdyby přesto dostalo totéž písmeno,
   ukáže hlášku místo vydání. Testy `doc-outputs.test.ts` a `w24r4/vp-share-issue.test.ts` vědomě upraveny.
2. **Brána R21 – nové otevřené body**: neprostavené prvky historie (`feature.failed`), vyráběné díly sestavy bez výkresu /
   čísla / materiálu (`bom.make-incomplete`), ⚠ detail bez kót a ⚠ Ø na soustředných kružnicích (teď ve varováních listu
   z `renderSheet`). Výsledek PRACOVNÍ místo HOTOVO. `engine/outputs-kernel.test.ts` (sestava s díly bez čísla) vědomě
   upraven: `drawing.output-ready` → `drawing.output-working`.
3. **Kontrola listu sestavy – celkové rozměry po osách X/Y/Z** (`asmOverallCheck`): přední + iso = 2/3 a ✗
   `drawing.asm-incomplete` („šířka Y – žádný pravoúhlý pohled ji neukazuje“), přední + horní = 3/3. Dřív 0/0 resp. 2/2
   (zelené). `agent-cheatsheet-kernel.test.ts` – kontext ukázek sestavy vědomě změněn z `pohledy přední,iso` na
   `pohledy přední,horní,iso` (list sestavy jen s předním a iso je teď ✗ – tak to R4O1-15 požaduje); stejně vědomě
   `w24r4/ux2-weld.test.ts` a `w24r4/int2-live-souhra.test.ts` (list sestavy se značkou svaru).
4. **List s kótou jen v detailu**: kóty listu (view „sheet“) se už nepočítají jako „rozměry nese list X“ (sám sebe) →
   ✗ `drawing.dims-incomplete`, ne HOTOVO.
5. **Ruční kóty vázané na prvek** (`fref` u kóty – nové volitelné pole v uloženém výkrese): bod na středu díry / válce
   (nebo na její kružnici) jde po posunu prvku s ním; přepočet uloží novou hodnotu („a5 20 ±0,05 → 35 ±0,05“), tolerance
   a styl zůstanou. Smazaný / potlačený prvek = kóta osiřelá jako dřív. Pohledy z jádra nesou `anchors` (kernel-ops).
6. **Bod kóty na ose díry / válce napříč směrem kóty je určený modelem** (R13): vložení i protokol shodně „přichyceno“ /
   SHODA; bod jinde na hraně ve směru kóty obojí hlásí „model neurčuje“.
7. **Úhlová kóta s ramenem, které neleží na hraně ani ose** (`arms` u kóty): nová hláška (klíč `DIM_UNBOUND_KEY`,
   mapováno na `drawing.dim-detached`) „rameno n neleží na hraně ani ose v pohledu – úhel nepochází z modelu (R13)“,
   export ✗ „kóty bez vazby na model“ místo „po změně modelu zanikla“. Legenda `výkres stav` má variantu bez „po změně
   modelu“. Úhel se vzdáleným vrcholem: oblouk se umístí přes úsečky ramen (bez překryvu s rámem).
8. GUI export aktivního listu bere varování z `renderSheet` (stejně jako text a export všech listů) – může přidat
   otevřené body, které dřív GUI neviděl.

## Zlaté snímky / parita

Zlaté snímky korpusu neměněny – `engine/parity.test.ts` prošel beze změny snímků. i18n: 15 nových klíčů v
`scripts/i18n/{en,de}/45-w24r6-vk2.tsv`, `--check` chybí 0.

## Riziko souhry (vk1, vd1, vd2)

- `drawing.ts` (`resolveDim` volá `followAnchors`, `dimFromPicks` obaleno `bindAnchors`) a `drawing-dim-attach.ts`
  (`why: "unbound"`, re-export z drawing-dim-points) – vd1/vd2 mění kóty a překryvy; konflikty jen textové v okolí.
- `drawing-sheetcheck.ts` – nový `asmOverallCheck` a oprava `if (ax !== null)`; vd1 (svar v sestavě REG4-3-5) může sahat
  na kontrolu listu sestavy – testy s listem sestavy jen `přední,iso` budou teď ✗ asm-incomplete.
- `drawing-openpoints.ts` / brána R21 – vk1 (R19 chybějící glyf, R10) přidává další body; obě sady se sčítají.
- `agent-guide.ts` – moje řádky: R21 otevřené body, nová odrážka kola 6, asm-incomplete, dim-detached.
- `dim-complete.ts` jsem neměnil.

## Známá omezení

- Kóty zapsané do JSON řádku dokumentu ručně (bez `fref`) se k posunutému prvku neváží – chovají se jako dřív (osiřelé);
  vazbu dostane kóta vložením (`výkres kóta …` nebo myší).
- Instance polí (pole děr, zrcadlení) nemají kotvy – kóta k instanci pole po posunu pole zůstane osiřelá.
- Body děr zadané odkazem (`points` jiného druhu než xyz) kotvu nedostanou.

## Závěrečné kontroly (HEAD 796e2185)

- tsc (heavy) – OK; eslint změněných souborů – 0 chyb (2 dřívější varování react-hooks v cad-app.tsx a drawing-workspace.tsx, ne moje řádky).
- vitest: `w24r6/vk2-vykres.test.ts` 15/15; dotčené testy 41 + 13 souborů zelené (po vědomých úpravách výše), `engine/parity.test.ts` zelený bez změny snímků.
- Ověření „bez opravy padá“: jádrové testy vk2-vykres puštěné nad zdrojem 4e4ec154 – všech 9 padá (R4O1-18 a A6 i samostatně).
- i18n `--check`: chybí 0.
- e2e `website/e2e/cad-w24r6-vk2.e2e.cjs` (next build → next start -p 3782): 15/15 ok, bez chyb stránky; .next smazán.
