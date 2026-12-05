# Vlna 24, kolo 11 – stopa xe (RES10-XD-SPOJITE)

Worktree `.claude/worktrees/w24r11-xe`. Commit `7bf53b48` je nad `0346633f` a **není pushnutý**.

## Výsledek

Výchozí spojitá kontrola soukolí (`soukolí šnek m 2 q 8 z1 4 z2 28 uložení` + `pohyb motor rotační "Šnek m2 q8 z4" 0..90 kroky 12 kolize`):

| | před (HEAD) | po |
|---|---|---|
| clash.mode | partial | **continuous** |
| refined | 64 | 1308 |
| unproven | 67 | – |
| ⚠ clash.uncertain | ano | ne |
| real | 0 | 0 |
| řádek studie | 28,5 s (test) | 27,4 s (CLI), 24,7 s (prohlížeč) |

Skutečná kolize mezi kroky (neutrální klika × kolík) se dál najde: real=1, between=1, kroky 11–12.

## Co se změnilo

- **Mez posunu z tvaru dílu.**
  - `pointHull`/`pointsBound` počítají nad body obálky dílu: vrcholy sítí hrubé fáze, nebo rohy kvádrů listů.
  - Jádro dostalo požadavek `hull`; `meshHull` v pair-gap.ts má mezipaměť a mřížku nad 20 000 bodů.
  - Mez je vždy ≤ `moveBound` (opsaná koule); při otáčení kolem osy vyjde přesně θ·ρ.
- **Automatické zjemnění** platí pro studii bez platné pevné meze (`refineAuto`).
  - Meze `REFINE_AUTO`: hloubka 20, 20 000 mezipoloh, časový limit 40 s za studii.
  - Do hloubky 6 se půlí vždy, jako dřív, takže hledání kontaktu mezi kroky se nemění.
  - Hlouběji se zjemňuje jen úsek, kterému mez posunu může stačit. Díly téměř v dotyku dostanou hned poctivé „nepotvrzeno“.
  - k-dílné dělení (k ≥ 8) jen u dvojic s kolizemi. Pod 8 dílů se půlí jako dřív, takže hlášené místo prvního průniku zůstává stejné.
  - Sledovaná vůle bez kolizí zůstává na hloubce 6. Výsledky vůle i goldeny parity 7x (74b/74i/74n) jsou beze změny; ověřeno 35/35.
- **Hlášení.** ⚠ clash.uncertain má tři varianty:
  - pevná mez → rada „vyšší mez … (nyní hloubka N, mezipolohy M)“, jako dřív;
  - automaticky + časový limit → rada pevné meze bez časového limitu;
  - automaticky bez limitu → „díly jsou mezi polohami téměř v dotyku“.
  - Štítek partial navíc ukáže „časový limit zjemnění N s“. `SweepInfo.limits` má nově `auto` a `time`.
- **Vzdálenost sítí.**
  - `DistHint` startuje z posledního minima.
  - Rovinné oddělení trojúhelníků a značkované buffery.
  - L0-skip (fineFirst): dvojice, u kterých L0 dvakrát nestačila, jdou rovnou na L1.
  - Výsledky jsou stejné; test ověřuje shodu s hrubou silou.
- **Příkaz** `pohyb vůle zjemnit auto` (en „motion clearance refine auto“, de „bewegung spiel verfeinern automatisch“). Spolu s pevnou mezí vrací chybu.
- **GUI**: přepínač `data-refine-auto` v „Vůle a spojitost kontroly“. Pole pevné meze se ukážou až po odškrtnutí.
- **Dokumentace**: návod pro AI (jen přidané řádky), tahák, AGENT_COMMANDS a i18n `45-w24r11-xe.tsv` (en, de).

## Vědomé změny chování

1. **Nový výchozí stav je automatický.** Dřív se bez nastavení použila pevná mez 6/64.
   - `nq-motion-refine.test.ts`: repro test nastavuje `{depth: 6}` výslovně.
   - Neplatná mez v nastavení znamená výchozí automatické zjemnění (`{depth: 0.5}` → continuous).
   - `{depth: 0.5, budget: 64}` → pevná mez s hloubkou 6.
   - e2e `cad-w24r4-nq` napřed odškrtne „Zjemnění automaticky“ a pak pokračuje původním průchodem.
2. **Pevná mez 6/64 u soukolí** dává unproven 24 místo 67: lepší mez posunu dokáže víc úseků. Výsledek je dál poctivě partial s ⚠.
3. **Ukončení zjemnění.** Studie může skončit na časovém limitu 40 s. Pak je partial s ⚠ a radou pevné meze; nikdy nehlásí „spojitě“ bez důkazu.

## D_pair08_mot

Zadání předpokládalo, že bude vědomě pomalejší. Skript ale padá na L3, stejně jako v r9xd: rotační motor bez uložení (`komponenta „Šnek m2 q8 z4“ nemá vazbu Závěs…`). Pohybová studie se tedy vůbec nespustí a zpomalení se neprojeví.

A/B prokládaně (HEAD × nový, 2×): 31,55 s → 31,85 s (+1 %), statická kolize L2 6,5–7,3 s v obou.

## Přehrání tmp7-xv proti r9xd

- **Úrovně a objemy:** nic horšího.
  - Rozdíly jen v F_pl015a a H_pl020: slučování řádků ℹ podle času BRepCheck („0,00 s“ / „0,01 s“ → ×2). Jde o šum a byl i v dřívějších porovnáních.
  - A_exact, B_txt01, C_da008 a E_tv049a: první běh padl na přechodném stavu sestavení. Po opravě jsem je přehrál znovu (+ reopenb) a všechny jsou `==`.
- **Časy:** plný běh běžel souběžně se sadou vitest (104 souborů, víc workerů). Vlajky POMALEJI proto vyšly i u položek mimo tento kód (pružina v_19, v_20). Ověření:

| položka | HEAD | nový | rozdíl |
|---|---|---|---|
| D_pair08_aud | 34,9 / 34,1 | 36,5 / 34,3 | +2,6 % |
| D_gear09 | 24,3 / 23,7 | 24,1 / 24,3 | +0,8 % |
| A_pair08 | 39,3 / 40,3 | 40,7 / 38,9 | 0 % |
| D_pair08_mot | 32,4 / 30,7 | 31,6 / 32,1 | +1 % |

  - Pružiny přehrané znovu samostatně: v_19 4,4 a 4,7 s (r9xd 4,4 s), v_20 4,4 a 4,5 s (r9xd 4,3 s).
  - Žádná položka není horší o víc než 10 %.

## Kontroly

- **tsc** (heavy) čisté. Druhý běh našel typ `Sample | null` v `inner`; opraveno přidaným `if (!m) return;` bez vlivu na běh.
- **eslint** změněných souborů čistý.
- **`node scripts/cad-i18n-build.mjs --check`**: exit 0, chybí 0.
- **vitest** sady motion/clash/clearance/kin/asm + export + parita (heavy): 104 souborů, 1025/1026.
  - Jediný pád je `ext/gears-perf` (řetězka 6,0 s > 5 s pod zátěží); samostatně prošel 6/6.
- **Testy této stopy:** xe-spojite-kernel 7/7 (66 s), nq-motion-refine 5/5.
- **e2e** (`next build` přes heavy, `next start -p 3798`, swiftshader):

| skript | ok / chyb |
|---|---|
| cad-w24r11-xe | 13/0 |
| cad-w24r9-xd | 13/0 |
| cad-w24r8-xb | 11/0 |
| cad-w24r4-x3b | 8/0 |
| cad-w24r4-b | 42/0 |
| cad-w24r4-nq | 84/0 |

  Server jsem ukončil podle PID a `.next` smazal.
- `website/mncad-out` je beze změny. CLI vždy s `--out` ve scratchpadu.

## Pro integraci (int)

- `motion-clearance.ts` souběžně mění s10 (`locateBetween`). Moje hunky jsou:
  - hlavička a typy;
  - `pointHull`/`pointsBound` za `moveBound`;
  - `REFINE_AUTO`/`refineAuto`;
  - začátek `clearanceTracker` (auto, časový limit, hulls);
  - `midOf`;
  - blok zastavení a k-dílného dělení v `interval`.

  Při sloučení může dojít ke konfliktu v `interval`. `locateBetween` jsem nemodifikoval.
- Sdílené soubory mají jen přidané řádky: `agent-guide.ts` +13/−0, `agent.ts` +1/−0.
