# Stopa s – vlna 24, kolo 10 (worktree w24r10-s, základ 7a41db5e, NEPUSHNUTO)

Commity nad 7a41db5e (detached HEAD):

- 8d69f68e VER6-U6-TEXT
- d467673e VER6-SLOT-NACTENI
- 4f5ec1b7 VER6-VULE-MINIMUM
- 686f55c3 VER6-PRUZINA-MATERIAL + VER6-SVAR-UHEL
- d65518b9 VER6-RAM-VODITKA + e2e cad-w24r10-s + úklid (agent-guide jen přidané řádky, dialog Značka svaru vrácen)
- 05d45350 e2e cad-w24r10-s: čas minima vůle s tolerancí (HEAD)

## Řádky

| ID | stav | kde | test (bez opravy padá) |
| --- | --- | --- | --- |
| VER6-U6-TEXT | opraveno | pattern-spacing.ts (spacingModeEdit / spacingModePatch sdílené s formulářem), agent-edit.ts | w24r10/s-text.test.ts, s-kernel.test.ts (měřit díry 10/30/50/70/90 i po CZ/EN/DE/JSON) |
| VER6-SLOT-NACTENI | opraveno | engine/mate-conflicts.ts, asm-agent.ts storedMateConflicts, asm-status.ts, ops/status.ts, run.ts, check.ts, agent-asm.ts | s-kernel.test.ts (⚠ mate.in-conflict při načtení / stav / kontrola, EN) |
| VER6-VULE-MINIMUM | opraveno | motion-clearance.ts locateBetween + zarovnání v finish() na clash `between` | s-kernel.test.ts (t = 0,5 s s kolizemi, t = 0,4 s bez nich, Z = 0 / 10) |
| VER6-PRUZINA-MATERIAL | opraveno | springs/material-check.ts, engine/ops/feature.ts, codes.ts (spring.material-mismatch), průvodce create.ts, formulář register.tsx | w24r10/s-rules.test.ts (CZ/EN/DE ⚠, prázdný díl převezme) |
| VER6-SVAR-UHEL | opraveno | ext/weld-calc.ts grooveAngleMax (α 150 / β 75), asm-weld-check.ts, agent-welds.ts, asm-weld.ts, asm-weld-apply.ts, weld-ui.tsx (max pole) | s-rules.test.ts (všechny úpravy, text CZ/EN/DE, sestava ½V úhel 100 = ✗) |
| VER6-RAM-VODITKA | opraveno | assembly.ts moldGuides/moldGuidePlan/moldGuideIssue/moldPinLayout, MOLD_SIZES; agent-asm.ts (text), asm-panel.tsx (katalog sdílený) | w24r10/s-ram.test.ts (mřížka zadání + celý katalog nad jádrem, kontrola sestava real=0) |

## CLI (vše s --out do scratchpadu, S/w24/s10/final/*)

- e1: `Pole 1: spacingMode – → total, spacing 20 → 80 (převod na celkovou délku – polohy kusů beze změny, jako formulář)`.
- d2: ⚠ L2 mate.in-conflict s důvodem „oba konce drážky jsou tatáž plocha“; kontrola uvádí vazby 1/2.
  c1.txt samostatně (bez načteného d2) skončí „otevřený dokument není sestava“ – skript je pokračováním d2, ne regrese.
- v8: clash.real zjemněno t = 0,5 s, clearance „mezi kroky 0 a 1 (po přímé dráze: poloha 0,25, t = 0,5 s, motory -10)“, místo [40; 30; 0].
- v5: ⚠ L8 spring.material-mismatch s návrhem. Pozor, mimo stopu s:
  - L2 `pružina tažná … L0 40` = ✗ parse.error (tažná pružina L0 nezná, chyba repro skriptu).
  - ✗ out.reload-invalid u „P_s_prvkem“ (kvádr + pružina) = STEP po zpětném načtení neprojde úplnou kontrolou → doména xc (zápis STEP).
- c6: V 200 / 180 / 179 = ✗ při zápisu „úhel úpravy V (rozevření α) je větší než 0 a nejvýš 150°“.
- t4: `sestava svar … V a5 úhel 200` i `sestava svar 1 úhel 180/179` = ✗ při zápisu s mezí.
- v7: 140×110 clash=2 (thread=2, real=0), 300×250 real=0.
  - Dřív: ⚠ clash.real pouzdro #12 × #16 685,1 mm³ (S/w24/s10/o/v7-pred).
  - Nově ℹ „Vodicí sloupky přesazeny proti obrácené montáži v ose X …“.

## Změny chování, které mohou potkat jiné stopy

- Nové kódy protokolu: `mate.in-conflict` (⚠, stav / kontrola sestava / konec běhu nad načteným dokumentem) a
  `spring.material-mismatch` (⚠). Skript se starou konfliktní vazbou nebo s nerezovou pružinou v ocelovém dílu má nově warn > 0.
  - w24r6-sa.test.ts RPL-SPRING-01 upraveno záměrně: ⚠ L3 spring.material-mismatch + ℹ L3 feature.built.
  - Obecné pravidlo verify.ts: ⚠ na řádku sníží ✓ téhož řádku na ℹ feature.built („týž příkaz má ⚠/✗ jiného prvku“).
    Není nové, ale nová ⚠ ho spouští častěji.
- Svar: jedna mez úhlu.
  - Dřív text propustil 0 až < 180° a ✗ přišlo až při stavbě. Nově ✗ při zápisu: α (V, Y, X) ≤ 150°, β (½V, ½Y, K, U, 2U, J, 2J) ≤ 75°.
  - Znění hlášek se změnilo; očekávání upravena v w24r6/tc1-weld.test.ts.
  - Dva staré klíče TSV (dřívější hlášky úhlu) zůstaly nespárované (nespárováno 128, chybí 0).
  - Dialog Značka svaru v sestavě pole úhlu nemá (weld.symbol params), mez úhlu sestavy platí v textu
    (`sestava svar … úhel`) a při úpravě uložené značky. Pokus o validaci v dialogu byl mrtvý kód a je vrácen.
- Rám formy:
  - Katalog průvodce (196×196 … 796×996) i výchozí 296×346 mají polohy sloupků, šroubů i vyhazovačů beze změny,
    STEP i výkresy katalogových rámů zůstávají stejné.
  - Změna jen u krátkých / úzkých rámů: přesazení v X (např. 140×110, 150×110), posun vyhazovačů a nové ✗:
    - pouzdra se nevejdou → „vejdou se sloupky ØN nebo větší rám“;
    - pravidlo rozpěrek zpřísněno z `2·šířka + 20 ≥ W` na `2·šířka + 26 > W` (paket ≥ 22 mm, jinak hlavy vyhazovačů Ø10 do sebe).
  - Šrouby M12 u 140×110: Y -40 → -2 (moldScrewLayout počítá s novými polohami sloupků; jádro: šroub v závitu, real=0).
  - Dutina zasahující do vodicích pouzder (např. výchozí dutina 140×180 v rámu 196×196) kolizi komponent nedělá (řez v desce A),
    rám proto nehlídá – možné další pravidlo, mimo zadání.

## Souhra se souběžnými stopami

- **xd (výkon kolizí v pohybu)** – nejvyšší riziko.
  - motion-clearance.ts: nové `locateBetween` se volá jen v přímém úseku bez zlomku dráhy od jádra (`locate` vrací `s` jen pro d > 1e-9).
    Úsek tak má nejvýš 7 vzorků řešičem + ≤ 30 půlení. Každý vzorek je volání `measure` (vzdálenost v jádře) → víc dotazů na jádro u studií,
    kde se dvojice dotkne nebo pronikne mezi kroky.
  - `finish()` přepíše minimum s d ≤ 1e-9 na nejdřívější `between` hit téže dvojice (pos, t, motory, place, p).
  - Pokud xd mění tvar / pořadí `between` hitů, kešování, hrubou fázi nebo zastavení zjemnění, je nutné ověřit:
    - s-kernel.test.ts „VER6-VULE-MINIMUM“ (t = 0,5 s s kolizemi, 0,4 s bez nich);
    - e2e cad-w24r10-s „VULE“ (data-clearance-jump-mid = 0,4) a cad-w24r6-sa „AS-526“.
  - Při sloučení: `locateBetween` volat přes keš / hrubou fázi xd, a respektovat zrušení (`o.cancel`) – to už kontroluje na začátku.
- **xc (zápis STEP)**:
  - Stopa s STEP nemění. Rám formy krátkých rámů má nové polohy děr (jiný STEP 140×110), katalogové beze změny.
  - ✗ out.reload-invalid u dílu kvádr + pružina (v5 „P_s_prvkem“) je doména xc.
  - Spring material-mismatch ⚠ nemění geometrii.
- **k9 (R8 / Chytré kóty / obálka)**:
  - Výkresů se stopa s nedotkla.
  - Desky rámu formy u krátkých rámů mají nové polohy děr / zahloubení → jiné kóty na výkresech desek; katalog beze změny.
  - Nová ⚠ (mate.in-conflict / spring.material-mismatch) se může objevit v protokolech skriptů k9, pokud obsahují tyto situace.
- **Sdílené soubory**:
  - agent-guide.ts jen přidané řádky (ověřeno `git diff 7a41db5e`: žádný řádek „-“).
  - commands.ts, cad-app.tsx a nastavení nedotčeny.
  - agent.ts: 1 řádek – volání asmStatusLines s mateConflicts.

## Ověření (závěr)

- tsc (heavy) čistý; eslint na změněných souborech exit 0; `node scripts/cad-i18n-build.mjs --check` exit 0 (chybí 0, nespárováno 128).
- Související vitest přes heavy ve 3 dávkách (`--maxWorkers=2`, 111 souborů): 110 prošlo + 1 přeskočený, 818 testů zelených, 3 přeskočené, 0 FAIL.
- e2e (next build + next start, swiftshader):
  - cad-w24r6-sa 19 ok / 0 FAIL, cad-w24r6-tc2 21 ok / 0 FAIL, cad-w24r4-b 42 ok / 0 FAIL;
  - cad-w24r10-s: 22 ok, 2 FAIL jen ve VULE – e2e porovnávalo atribut času přesně (`=== 0.4`), atribut nese nezaokrouhlený
    čas z půlení 0.40000009…; text protokolu „t = 0,4 s“ prošel. Oprava e2e: tolerance 1e-3 (dřívější chyba = 1 s, střed úseku,
    tolerance ji dál rozliší). Opakovaný běh (nový build, port 3996): cad-w24r10-s 24 ok / 0 FAIL.
  - Server zastaven (ověřeno: žádný next-server s cwd w24r10-s), `.next` smazáno, `git status` čistý.
- Port 3796 držel zatuchlý next-server worktree w24r6-tc2 (pid 25107, od 4. 12. 22:42) – první běh e2e proto narazil na cizí
  server (EADDRINUSE + timeout coreReady). Cizího procesu jsem se nedotkl, e2e běželo na volném portu 3996.
  Příčina úniku serverů: `kill $SP` zastaví jen npx, potomek běží jako „next-server (v15.5.28)“ a `pkill -f "next start …"` ho
  nenajde – totéž se stalo i mně (osiřelý server z 1. běhu na 3996, zastaven). Skript nově zastaví každý next-server s cwd
  v tomto worktree. Doporučení pro orchestrátor: uklidit staré next-server procesy (stopy r3–r8 jich drží ~12).

## Proces

- Dřívější incident: `git stash` je sdílený mezi worktree a kolidoval se stopou v10.
  Od té doby žádný stash; důkaz „bez opravy padá“ = kopie do scratchpadu + `git show HEAD:… >` + test + vrácení kopie.
- Vitest přes heavy jen po dávkách (`--maxWorkers=2`); 90 souborů najednou skončilo OOM (Killed).
