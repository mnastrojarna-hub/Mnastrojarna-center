# z7 – vlna 24, kolo 7 (zbytky RES6-R4O2-2, RES-INT3-B29, RES-INT3-U32)

Worktree `.claude/worktrees/w24r7-z`, základ 47fffc9e (stav po integraci 3), nepushnuto. Commity:
- **cdf3ab84** – Zobrazit vše ve skicáři: kóta nad vodorovnou úsečkou pohled nepřiblíží (RES-INT3-B29, RES-INT3-U32)
- **de52863f** – `výkres hlavička žádná`: skript nezdědí výchozí šablonu hlavičky čtenáře (RES6-R4O2-2)

Všechny tři položky: **opraveno** (S = scratchpad/w24).

## RES-INT3-B29 + RES-INT3-U32 – společná příčina
- Příčina: KEY-039 (a2, kolo 4, 06bd4aed) přidal body kót do obálky „Zobrazit vše“, ale sjednotil je s geometrií
  DŘÍV, než doplnil náhradních 50 mm u nulové výšky. Vodorovná úsečka [0,0]-[40,0] s kótou délky nad ní → výška obálky
  = odsazení kóty (~3 mm) → pohled přiblížen podle šířky. B29: klik pro konec tečného oblouku [-20,20] mimo plátno.
  U32: podklad se vloží do 80 % viditelné plochy (malý), bod fotografie [20;30] mimo plátno → vzdálenost NaN.
  Kód podkladu (a2 SK-BG) příčinou nebyl a zůstal beze změny.
- Oprava: `src/cad/sketch-fit.ts` `sketchFitView` (náhrada 50 mm se doplní obálce geometrie, pak sjednocení s kótami),
  `src/components/cad/sketcher.tsx` fit ji volá. KEY-039 platí dál (kóta mimo geometrii se zahrne).
- Test: `src/cad/w24r7/z7-sketch-fit.test.ts` 4/4, se starou logikou 2/4 padají; `src/cad/w24r4/a2-text.test.ts` zelený.
- e2e `website/e2e/cad-w24r2-s.e2e.cjs` CELÝ (heavy build → next start -p 3788 → skript → stop, .next smazáno):
  **28 ok / 0 FAIL** (int3 a základ 4e4ec154: 25 ok / 3 FAIL). Log `S/r7/z7-e2e.log`.
  Pozn.: „čekáno ≈“ u U32 počítá skript z pohledu (29.515 teď, 29.766 v int3) – není to změna očekávání.

## RES6-R4O2-2 – zbytek po tc1 (výchozí šablona hlavičky čtenáře)
- Příčina: první list každého výkresu při čtení skriptu zakládá `newSheet` → `withDefaultTitle` = pojmenovaná výchozí
  šablona hlavičky z Nastavení ČTENÁŘE (druh razítka, logo, firma, zákazník, kontroloval, kreslil, titleTpl). Skript ji
  nenesl ani neneutralizoval. Další listy (`výkres list nový`) dědí z aktivního listu (inheritTitle) → stačí první list.
- Oprava: nový příkaz **`výkres hlavička žádná`** (EN `drawing title-template none`, DE `zeichnung kopfvorlage keine`):
  agent-title-tpl.ts (act none, argument navíc = chyba), title-templates.ts `removeTemplate`, drawing-agent.ts
  `newSheetTitle` + case none (vrátí pole šablony, logo a druh razítka na stav nového listu bez šablony, smaže titleTpl,
  ruční pole nechá; list bez šablony = ℹ beze změny; smazaná šablona = ⚠ a odebere jen logo/druh/název).
  Export (doc-script-sheet.ts emitTitle, `how === "new"`) píše řádek hned po založení prvního listu výkresu – před
  revizemi (šablona může nést kreslil), poli razítka a `výkres hlavička použít`.
- **Záměrná změna skriptu**: +1 řádek `výkres hlavička žádná` u prvního listu každého výkresu. Upravena očekávání jen
  v `src/cad/doc-script.test.ts` (seznam příkazů +views, počty de/en 8→9). Roundtrip/parita korpusu (dávka 27 souborů
  s jádrem) prošly beze změny; golden korpus ani snímky NEMĚNĚNY.
- Test: `src/cad/w24r7/z7-title-tpl.test.ts` 4/4 – přehrání exportu přes applyDrawingCmd + fixtureCompute u čtenáře
  s výchozí šablonou (list bez šablony, list se šablonou dokumentu, revize bez autora, sémantika příkazu EN/DE);
  bez řádku žádná 3/4 padají.
- CLI doklad: `S/r7/z7cli/` – s1 export, s2 přehrání u čtenáře s jinou výchozí šablonou (meta listu out2 == out1,
  `výkres hlavička` → „list: —“), s3 bez řádku žádná (únik autora/firmy/druhu/titleTpl čtenáře). Verdikt HOTOVO všude.
  Sdílení se nepoužilo.
- Návod: agent-guide.ts (2 řádky), AGENT_COMMANDS (najde `help search hlavička žádná`), schema-pro-ai.md přegenerováno
  (`npm run docs:text`). Tahák beze změny (šablony hlavičky v taháku nejsou, limit 5120 B, golden 44 ho obsahuje).
- i18n: `scripts/i18n/en|de/45-w24r7-z7.tsv` (6 klíčů), en.ts/de.ts přestavěny; `--check` chybí 0/0.

### Souhra s tc1 (w24r6-tc1, NESLOUČENO)
- Moje změna v doc-script-sheet.ts je minimální (řádek v emitTitle za `titleBase`) a je s tc1 (FROM_SETTINGS v titleBase)
  slučitelná. Zkušební sloučení tc1 + z7 v dočasném worktree (odstraněn): moje soubory bez konfliktu, testy tc1 i z7
  zelené, souhra test zelený. doc-script.test.ts: můj hunk (příkazy/počty) je mimo hunky tc1 (~ř. 299–305).
- Konflikty ve zkušebním sloučení byly jen int3 × tc1 (nesouvisí se z7): drawing-agent.ts DrawingExtras,
  drawing-openpoints, engine/asm-status, cad-app.tsx, drawing-workspace.tsx – vyřešit sjednocením při int4.
- Test souhry (projde až po sloučení tc1): `S/out6/z7-souhra-tc1.test-snippet.ts` – integrátor ho může přidat
  do `src/cad/w24r7/`.

### Co zbývá / poznámky (nejde o otevřené části položek)
- Knihovna `doc.titleTemplates` čtenáře dostane při založení listu kopii jeho výchozí šablony (syncDocTemplates) – jde
  o knihovnu dokumentu, ne o list; list i verdikt jsou shodné (kritérium R4O2-2 splněno). Rozlišit od záměrně uložené
  šablony nejde, proto ponecháno.
- RES6-VD2-KAPSA (přidáno do residual.md později) není položka z7 – neřešeno.

## Kontroly
- tsc (heavy) exit 0 – `S/r7/z7-tsc.log`; eslint změněných souborů exit 0, bez varování – `S/r7/z7-eslint.log`
- vitest dotčené (8 souborů) 126/126 – `S/r7/z7-vitest-touched.log`; s jádrem (27 souborů vč. doc-script roundtrip,
  parity, drawing-d4, CLI, share-php, i18n/routes) 476/476 + 1 skip – `S/r7/z7-vitest-kernel.log`
- i18n `--check` exit 0, chybí 0 (en/de) – `S/r7/z7-i18n-check.log`
- next build exit 0 – `S/r7/z7-build.log`; e2e viz výše; website/mncad-out beze změny; .next smazáno.
