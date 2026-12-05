# sa – vlna 24 kolo 6: vazby sestavy, soukolí, kusovník, rám formy, pohyb, paměť CLI, živá relace

Worktree `.claude/worktrees/w24r6-sa` (detached HEAD z 4e4ec154, nepushováno). 19 řádků: VER4-s-VAZ-universal,
VER4-s-VER-VAZ-universal, VER4-s-REG-3-1, REG4-1-1, RPL-VAZ-universal (kritérium Kardanu – „není chyba“ s doložením),
RPL-VAZ-slot, REG4-1-2, RPL-PAIR-02, RPL-TG2-SOUKOLI-PRUVODCE, RPL-SPRING-01, RPL-N-BOM-STRUKT, RPL-28_ram,
VER4-b-AS-526, REG4-3-2 (duplicita AS-526), RPL-POH-media, RPL-G_06_11, REG4-3-6, VER4-live-L10, REG4-3-3 (duplicita L10)
– „opraveno“.

Testy: `src/cad/w24r6-sa.test.ts` (11), `src/cad/kernel-inprocess-w24r6.test.ts` (2), `src/cad/live/store-w24r6.test.ts` (2);
e2e `e2e/cad-w24r6-sa.e2e.cjs` (next start, Chromium SwiftShader). Vědomě upravené testy: `w24/w24r4-b-motion.test.ts`
(graf vůle „4 hodnot“ se zjemněným bodem), `w24/w24r4-v.test.ts` (CSV kusovníku se sloupci Úroveň / Nadřazená pozice),
`agent-asm.test.ts` (1 řádek – hláška kopie).

## Nové příkazy / parametry

Žádný nový příkaz. Syntaxe `soukolí čelní …` v návodu/CLI nápovědě nově vypisuje existující volbu `[auto ano|ne]`
(`agent-gears.ts`); zadané `x1`/`x2` bez `auto` = `auto ne`.
Návod (`agent-guide.ts`, jen přidané řádky), `public/cad/schema-pro-ai.md` přegenerován (`npm run docs:text`).
i18n: 14 klíčů v `scripts/i18n/{en,de}/47-w24r6-sa.tsv`, `--check` chybí 0.

## Záměrné změny chování

1. **Vazby – ⚠ „polohy neodpovídají vazbám“** přidá „v uložených polohách nesplněno: „Kardan A → B“ odchylka 11,447°“.
   Kritérium Kardanu M_05 L8–14: falešné ⚠ tam není (perioda vidlice 180°), skutečně pootočený vstup ⚠ jmenuje.
   Soukolí šnek beze změny.
2. **Vazba v konfliktu** má ve výpisu `sestava vazby` i v panelu (`data-mate-conflict-why`) důvod – i u načteného staršího
   modelu (drážka F9+F9: „oba konce drážky jsou tatáž plocha“). Zlatý snímek `66-motion-conflict` vědomě přegenerován
   (nový řádek ⚠ vazba 1 ZDVIH … v konfliktu …).
3. **Stejnojmenné díly** (dvě soukolí „Pastorek m2 z20“): `findPart(name, want)` / `staleCopies` / `refreshPlan` berou
   díl, jehož otisk odpovídá kopii → žádné falešné ⚠ asm.stale-copy. Callback `partOf`/`findPart` má druhý argument –
   proto 3 upravené řádky v `cad-app.tsx` (sdílený soubor; jen signatura lambdy).
4. **Soukolí x1/x2**: zadané posunutí bez `auto` vypne automatické rozdělení Σx (ℹ), `auto ano` + nenulové x ⚠;
   ℹ vysvětlí šířku pastorku b₁ = b + 0,5·m.
5. **Pružina do prázdného dílu** nastaví materiál dílu (EN 10270-…); zlatý snímek `43-springs` vědomě přegenerován
   (✓ materiál + řádek Dokument „materiál EN 10270-1-SH (hustota podle: Ocel)“).
6. **Kusovník CSV** má sloupce „Úroveň“ a „Nadřazená pozice“ (strukturovaný, 1;0;;Pod1 / 2;1;1;VA); díl podsestavy nemá
   vlastní součet hmotnosti (je v řádku podsestavy). Kdo parsuje CSV podle pořadí sloupců, musí se posunout o 2.
7. **Rám formy**: šrouby M12 ve čtvrtinách délky, které by padly do díry vodicího sloupku, se posunou (196×196 → Y ±37);
   malý rám dostane jen 2 šrouby s ℹ radou („všechny 4 umožní sloupky 22“). Průvodce totéž ukáže (`data-mold-notes`).
8. **Graf vůle** (text i panel): navíc zjemněné minimum mezi kroky jako bod („4 hodnot“, `0 (t = 0,5 s, zjemněno …)`),
   min grafu = min souhrnu; panel kroužek `data-clearance-chart-mid`.
9. **CLI/HTTP export snímků/videa pohybu** přidá ℹ `motion.export` (bajty, počet snímků, SHA-256) jako aplikace.
10. **Ukázka podruhé** = „Příruba DN50 (2)“ – text `ukázka` (engine/runs.ts `uniqueTabTitle`) i menu Ukázky
    (`cad-app.tsx` – 1 upravený řádek `loadExample`).
11. **In-process jádro (CLI, serve, Node testy) doručuje odpovědi v makroúloze** (setImmediate) místo mikroúlohy.
    Příčina G_06_11: celý běh skriptu byl jeden řetěz mikroúloh, takže FinalizationRegistry (replicad uvolňuje OCCT
    objekty) nikdy nedostal příležitost → JS heap 1,5 GB + WASM 0,8 GB → ✗ run.memory. Teď úklid běží mezi požadavky.
12. **Živá relace**: příchozí bez stavu znovu požádá o snímek (každých ~2,4 s, dokud není synchronní); odešlý účastník
    (přítomnost ho ohlásí jako odešlého) se do seznamu nevrátí opožděným „hi“ po dobu 15 s (`leftAt`), dokud se znovu
    neobjeví v přítomnosti.

## Riziko souhry

- `kernel-inprocess.ts` – o jeden obrat smyčky událostí na odpověď déle; testy s falešnými časovači (vi.useFakeTimers
  bez setImmediate) nad in-process jádrem by se zasekly – v sadě sousedů nic takového není (viz neigh.log).
- `live/session.ts` – vk/K13 stopy na relaci: opakovaná žádost „nd“ a `leftAt`; účastník, jehož přítomnost vypadne, ale
  žije, je skrytý až 15 s.
- `assembly.ts` (rám formy, `findPart` s otiskem), `asm-agent.ts` (conflictNotes), `bom-model.ts` (sloupce CSV),
  `motion-clearance.ts` – vd1 (svar v sestavě, kusovník na listu) může číst CSV kusovníku podle indexu sloupců.
- Zlaté snímky `43-springs`, `66-motion-conflict` – při slučování s jinou stopou, která je také mění, přegenerovat.
- WASM heap se nikdy nezmenšuje (G_06_11 vrchol ~0,8 GB WASM) – limit 2048 MB drží, ale ne s velkou rezervou.

## Ověření (HEAD 1cb2b146)

- `tsc --noEmit` (heavy) exit 0; `next build` (heavy) exit 0 – první build odhalil chybu typu v `asm-agent-motion-ui.ts`
  (sjednocení typů bodů grafu), opraveno v posledním commitu.
- eslint změněných souborů: 0 chyb (1 starší varování exhaustive-deps v cad-app.tsx ř. 1405, mimo moje změny).
- vitest: `w24r6-sa.test.ts` 11/11, `kernel-inprocess-w24r6.test.ts` 2/2, `live/store-w24r6.test.ts` 2/2; sousedé
  (assembly, agent-asm, asm-groups, m-mold, w24r4-b-motion, w24r4-v, w24r4-s, w24r2-s, engine run*, cli job/main/watchdog/
  serve/serve-runs, kernel-client/check, engine-port, celé src/cad/live/) 37 souborů, 370 testů zelených (1 soubor skip).
- L10: 20 běhů po sobě každého souboru zvlášť – store.test.ts 20/20 (8/8, 41–43 s), store-w24r6.test.ts 20/20 (2/2).
- Parita korpusu v Node: 130/130 (po přegenerování 43-springs a 66-motion-conflict z prohlížeče, capture jen pro ty dva;
  před tím 128/130 – rozdíly jen záměrné řádky výše).
- i18n `--check`: en/de chybí 0. `npm run docs:text` přegenerován.
- CLI repro (`--out` ve scratchpadu, `website/mncad-out` čisté): G_06_11 exit 0, bez ✗, mem 1330 MB (WASM 811 MB), dřív
  ✗ run.memory (sonda před opravou RSS 2,57 GB); G_G_01_G_05 exit 0, mem 1705 MB.
- e2e `e2e/cad-w24r6-sa.e2e.cjs` (next start -p 3787, Chromium SwiftShader): 19/19 ok, žádné chyby stránky; server
  zastaven, `.next` smazán.
