# Vlna 26 – stopa výkon (větev `claude/w26-vykon`)

Měřeno 25. 12. 2026 na sdíleném stroji (4 jádra, 16 GB, zátěž 10–20 od ostatních stop, bez grafické karty – vykreslování SwiftShader).
Časy proto kolísají i o desítky procent; platí hlavně poměry před / po. Sestavy jsou syntetické (`website/scripts/gen-perf-asm.mjs`).

## Body

| Bod | Stav | Co se změnilo | Test | GUI: cesta v menu + e2e |
|---|---|---|---|---|
| A0 | hotovo | sloučena `claude/w25-kolo17f-perf`; exit 1 = zkouška nepočkala na úvodní obrazovku (ta zakryla 3D okno) | `e2e/cad-perf-orbit` | otevření souboru + otáčení myší |
| A3 | hotovo | opakovaný díl = jedna geometrie; 30 000 výskytů | `asm-batch.test.ts`, `draw.test.ts` | Soubor → Otevřít; `cad-perf-orbit`, `cad-perf-open` |
| A1 | hotovo | sítě dílů v mezipaměti, formát MNL1 (verze, otisk dílu, úrovně detailu hrubá → plná, díly nezávislé na pořadí). Web: IndexedDB, **výchozí vypnuto** (web slibuje, že nic neukládá). CLI: `--cache DIR` / `MNCAD_CACHE` | `lite.test.ts`, `lite-kernel.test.ts` | Nastavení → Soubory → „Rychlé znovuotevření velkých sestav“; `w26vykon/cad-perf-reopen` |
| A2 | hotovo | odlehčený díl: zobrazení, výběr, kusovník a obálka ze sítě; přesné těleso samo při měření, vazbě, kolizi, exportu; stav `[lightweight=N exact=M]` | `lite-kernel.test.ts` | značka ve stromu, souhrn nad stromem, vlastnosti → „Načíst přesně“, místní nabídka „Načíst přesné těleso“; `cad-perf-reopen` |
| A4 | hotovo | ořez pohledem, hrubá síť, obálka pro drobné díly, řízení plynulosti | `draw.test.ts` | otáčení; `cad-perf-orbit` |
| A6 | částečně | geometrie po kouscích ≤ 12 ms, dávky po částech, mezipaměť čte worker, shadery předem. Zbývá: řešič vazeb a stavba stromu ve workeru (v měřeních nevyčnívaly) | `slices.test.ts`, `asm-batch.test.ts` | otevření z menu; `cad-perf-open`; `cad-perf-responsive` **červená** – viz níže |
| A9 | hotovo pro sestavy | průběh otevření jako celek, odhad, „bez průběhu N s“, Zrušit ukončí i pomocná jádra a zbytek jde dočíst. CLI `--progress` chodí během výpočtu (dřív celý až na konci) a zhuštěně | `open-progress.test.ts`, `progress-thin.test.ts`, `lite-kernel.test.ts` | ukazatel dole → Zrušit; strom → „Načíst zbývající“; PC i 390×844; `cad-perf-reopen` |
| A8 | částečně | pomocné jádro díl po odeslání sítě zahodí. Zbývá: export a přesná kontrola 422 těles ve více jádrech | `lite-kernel.test.ts` | bez vlastního ovládání (uvnitř otevření) |
| B2 | částečně | data velkého STEP drží jen stránka, ne i jádro. Zbývá OPFS a uvolňování podle viditelnosti | `lite-kernel.test.ts` | bez vlastního ovládání |
| B1 | průzkum | viz níže, nic nenasazeno | – | – |
| A5 | nezačato | index má 32bitové posuny (strop 2 GB); soubor se čte celý do paměti | – | – |
| kap. 5 | hotovo | `cad-perf-open` (první obraz, otevření, paměť, otáčení, druhé otevření, JSON, `E2E_PERF_BASE` = zhoršení > 20 % je chyba); „Změřit výkon“ | `w26vykon/cad-perf-sample` | Nastavení → Zobrazení → „Změřit výkon“ → Odeslat výsledek (jen čísla, `perf.sample`); PC i telefon |

Opraveno cestou: Zrušit dřív, než naběhlo jádro, nechalo aplikaci na „CAD jádro se nepodařilo načíst“; na telefonu bylo tlačítko
Zrušit za okrajem obrazovky; střední sestava se na pomalé kartě dlouho nepřekreslila (rozestup 5 s).

## Změřené hranice prohlížeče

| Sestava | STEP | různých dílů / výskytů | první obraz | otevření | druhé otevření | špička paměti (1. / 2.) | otáčení |
|---|---|---|---|---|---|---|---|
| 300 dílů | 24 MB | 316 / 460 | 7,0 s | 24,6 s | 2,7 s | 1,3 / 0,6 GB | 38 snímků/s |
| 30 000 šroubů | 18 MB | 2 / 30 000 | 13,4 s | 13,4 s | 10,5 s | 1,2 / 0,9 GB | 6 snímků/s |
| 3 000 dílů | 249 MB | 3 060 / 4 520 | 13,8 s | 127 s (nejlepší běh 101 s) | 8,3 s | 4,2 / 1,5 GB | 21 snímků/s |
| 6 000 dílů | 500 MB | 6 120 / 9 040 | 28 s | 318 s | 10,9 s | 7,5 / 2,5 GB | 17 snímků/s |

- **Co selže první: paměť při prvním otevření**, zhruba 15× velikost STEP. Před úpravou paměti stránka s 500 MB na tomto stroji
  dvakrát spadla. Soubor 1 GB nebyl zkoušen (paměť sdílely ostatní stopy); odhadem by chtěl kolem 15 GB.
- Druhé otevření potřebuje třetinu paměti a sekundy. Server, který by předem vyrobil soubory MNL1, by tedy odstranil právě to
  nejdražší: první výpočet sítí.
- Cíl prvního otevření 249 MB do 60 s **splněn není**. Zbytek času jsou sítě dílů v OCCT na čtyřech sdílených jádrech.
- CLI, 300 dílů: poprvé 16,1 s / 900 MB, s mezipamětí 2,1 s / 477 MB, stejný objem.

## Červené zkoušky

- `cad-perf-responsive`: otevření má úlohu 1,1–2,5 s, mez je 200 ms. Záznam prohlížeče u úlohy 2 524 ms ukázal 9 ms práce hlavního
  vlákna; zbytek čeká na softwarové vykreslení (`GLES2::ReadPixels`). Mez jsem neměnil. Vlastní práci hlídá `cad-perf-open`
  (naměřeno 105–121 ms ≤ 200 ms). Rozhodne měření na počítači s grafickou kartou („Změřit výkon“).
- `cad-perf-orbit` s prahy kolem meze 250 ms kolísá podle zátěže stroje.

## B1 – Memory64, průzkum

- Chromium 158 zde spustí wasm64 modul, zvětší paměť na 5 GB a zapíše za hranici 4 GB.
- Malá zkouška (ne OCCT): skoky po odkazech přibližně +8 %, průchod polem +25 až +280 % (velký rozptyl). Skutečnou ztrátu ukáže až OCCT.
- Podle caniuse umí Memory64 Chrome od 133 a Firefox od 134, Safari ne. Safari by zůstalo na 32bitovém jádru.
- Balíček `replicad-opencascadejs` má jen 32bitové sestavení. Vlastní wasm64 = přeložit OCCT i vazby; zde není emscripten.
- Doporučení: před stavbou dokončit A5 a A8. Na 500 MB strop 4 GB jednoho jádra nenarazil, narazila paměť celé stránky.
