# Vlna 24, kolo 6 – stopa tc2: poznámky

## Záměrné změny chování (a upravené testy / snímky)

- **Jméno zrcadlového dílu** (R4O2-16): díl ze `sestava zrcadlit … tvar` se jmenuje „X (zrcadlový díl)“ (dřív „X (zrcadlový)“) – stejně jako komponenta. Upraven `w24r4/nq-asm-mirror.test.ts` (očekává „Pouzdro (zrcadlový díl)“).
- **Hlavní díl jen se skicou** (RPL-SK_01 / REG4-1-3): už ne ✗ `build.failed` „model nemá těleso“. CLI zapíše `.mncad`, objemové výstupy dají ⚠ `out.no-body` (✗ při výslovném `--formats step…`, ℹ u vedlejších dokumentů). Nový kód `out.no-body` v engine/codes.ts. Upraven `engine/runs.test.ts` („recenze (nález 8)“ – hlavní dokument jen se skicou už bez build.failed). `build.failed` zůstává pro díl, kterému těleso chybí z jiného důvodu.
- **Hrany B-spline mají střed a směr** (kernel-ops.ts, RPL-05_telesa c): pravidla hran (`horní`, `rovné`, `svislé` …) teď vidí i hrany B-spline (zkrut, šablony, plochy). Výběry pravidlem u dílů s takovými hranami mohou vybrat víc hran než dřív (dřív je tiše vynechaly). Korpus parity beze změny.
- **⚠ u zrcadlení celého tělesa, které zaplní díru** (build.ts): nové varování feature.warning přímo na řádku `zrcadlit` s radou `prvek adv.mirrorFeatures features="…" plane=…`.
- **Těleso číslem** (bodies.ts bodyRef, run-doc.ts, ops/body.ts): `těleso 2`, `kopie těleso 2`, `sloučit 1 2` = N. těleso v pořadí vzniku, ℹ `body.by-number` (nový kód). Hláška „těleso v dílu není“ má seznam s čísly – **zlatý snímek korpusu `06-bodies` upraven** (řádek 9: „tělesa: 1 „Těleso 1“, 2 „Těleso 2““).
- **`skica stav`** (RPL-N-SKICA-STAV): nový příkaz (výpis stavu, nic nezakládá); jiné neznámé slovo za „skica“ = ✗ parse.error (dřív tiše prázdná skica). Základní rovina slovem `skica rovina XZ` dál funguje. Tahák cs/en/de má `skica stav` – **zlatý snímek korpusu `44-help-search` upraven** (cheat=cs bytes 5062 → 5078, řádek „Kontrola dílu“). Tahák: cs 5078 B, en 5048 B, de 5085 B (< 5120).
- **Sražení s referenční plochou pravidlem** (RPL-68): `srazit 2 úhel 30 plocha horní hrany horní`; op `select` má nové volitelné pole `faceRule`.
- **Formařské nástroje v CLI** (R4O2-14): `dělicí rovina`, `vyhazovače [díry|sestava]`, `chlazení [díl|sestava]` počítá engine i bez aplikace (sdílený src/cad/mold-step.ts); `analýza zebra|vyp` (a EN/DE) = ℹ `ui.no-view` místo ✗ `host.app-only`. `partingReport(r, dir, view)` má nový parametr (bez 3D okna text bez „– řez zobrazen“). Upraven `engine/run.test.ts` „bez aplikace“ – skript už nepoužívá dělicí rovinu jako příklad příkazu jen pro aplikaci (zebra + barva plochy).
- **Živá relace** (R4O2-13): závěrečné `opEnd(null, "build")` předává `cur` (engine/run.ts); `cli/live-run.ts` dává ⚠ `live.local-only` (nový kód) se jmény záložek změněných mimo sdílenou.
- **Skicář** (R4O2-10/11): AskBox má volitelné `check` (chyba u pole, dialog zůstává, `data-ask-error`); pole skici 2–500 v jednom směru, nejvýš 5000 celkem (text i GUI); Změnit měřítko s k ≤ 0 = hláška. Zmizela hláška „Kruhové pole potřebuje aspoň 2 kusy“ (nahrazena společnou).
- **Formulář lineárního pole** (VER4-ux-U6 / REG4-3-4): přepnutí Krok mezi kusy ↔ Celková délka převede `spacing` (a `spacing2` mřížky) – src/cad/pattern-spacing.ts.
- **`2d export svg|png|pdf`** (R4O2-15): ✗ s radou `2d tisk svg|png` / `2d tisk`.
- **Nápověda** (R4O2-12): skupina synonym režim ↔ mode/modes ↔ Modus/Modi v help/glossary.ts.
- **Gramatika** (RPL-PA_08): celé věty podle rodu entity („Odkazovaný vrchol … vyberte ho znovu“).
- Návod (agent-guide.ts) a vygenerované public/cad/schema-pro-ai.md, tahak*.md doplněny jen o nové řádky / odstavce; i18n v scripts/i18n/{en,de}/47-w24r6-tc2.tsv.

## MAPA_ROZHRANI (nezměněna – zastaralé řádky)

- SETS-001, SETV-010, SETG-013, SETF-001, SETD-012: textová cesta existuje (`nastavení přichytávat k mřížce ne`, `nastavení kvalita sítě jemná`, `nastavení potvrzovat mazání ne`, `nastavení ptát se ne`, `nastavení razítko kompaktní`) – mapa ji neuvádí (R4O2-17, „není chyba“ v kódu; návod to teď říká výslovně).
- 2DV-006: textová cesta SVG výkresu je `2d tisk svg`, ne `2d export` (R4O2-15).
- NFU-07, NFC-03, NFE-02: formařské nástroje teď mají textovou cestu i v CLI / HTTP / JSON (R4O2-14), 3D účinky ℹ ui.no-view.

## Rizika souhry

- tc1 sdílí agent.ts, agent-guide.ts, agent-cheatsheet.ts, settings a i18n – v těchto souborech jsou jen přidané řádky (AGENT_COMMANDS `skica stav`, odstavce návodu, řádek taháku). Při sloučení s tc1 přegenerovat `node --experimental-strip-types scripts/cad-docs-text.mjs` a `node scripts/cad-i18n-build.mjs`; hlídat limit taháku 5120 B na jazyk a shodný počet příkazů (agent-cheatsheet.test.ts) a zlatý snímek 44-help-search (bytes=).
- Kontrola neznámého slova v hlavičce `skica …`: když tc1 nebo jiná stopa přidá nové slovo do hlavičky skici, musí ho přidat i do výjimek (agent.ts, blok RPL-N-SKICA-STAV), jinak ✗ parse.error.
- Hrany B-spline se středem/směrem mohou změnit výběr pravidlem u modelů s plochami třídy A / zkrutem / tažením (víc nalezených hran).
- Sketch-only díl už není ✗: skripty / e2e jiných stop, které čekaly ✗ build.failed u dílu jen se skicou, dostanou ⚠ out.no-body (s výchozími formáty) nebo nic (`--formats none`).
- Nepoužité klíče překladů ponechány: „Odkazovaná {0} už v modelu není – vyberte ji znovu.“, „Kruhové pole potřebuje aspoň 2 kusy“ (nespárované v i18n, neškodí).
- Předexistující geometrie (ne regrese, beze změny): `chlazení … díl` u nízkého dílu může dát kanály pod dílem → „Prvek těleso nezměnil“; v aplikaci stejně (výchozí hloubka kanálů z defaultCooling).

## Ověření (commit d52cf5f4)

- tsc (heavy) rc=0; eslint 38 změněných souborů rc=0; `node scripts/cad-i18n-build.mjs --check` rc=0.
- vitest: w24r6/* (24 testů: tc2 11, tc2-kernel 7, tc2-live 3, tc2-help 3) + sousední testy ve dvou bězích heavy (42 souborů / 753 testů – 4 pády ze záměrných změn opraveny / snímky upraveny – a 37 souborů / 686 testů, vše zeleně), vč. engine/parity.test.ts (korpus) a runs.test, run.test, codes.test, cli/job.test, live/agent-live, live/live-command, help/*, agent-cheatsheet*, n-settings, nq-asm-mirror, agent-sketch-text, agent-gaps, agent-select.
- Bez oprav padá 15 testů tc2 / tc2-kernel a všechny 3 tc2-live.
- e2e cad-w24r6-tc2.e2e.cjs na produkčním sestavení: 21 ok, 0 FAIL. Port 3786 držel `php -S 127.0.0.1:3786` stopy tc1 (store.php) – e2e běželo na `next start -p 3796`; server zastaven, .next smazán.
- CLI přehrání vstupů auditorů vždy s `--out` ve scratchpadu; website/mncad-out beze změny.
