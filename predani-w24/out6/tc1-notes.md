# Vlna 24, kolo 6 – stopa tc1: poznámky

Worktree `.claude/worktrees/w24r6-tc1` (základ 4e4ec154). Commity: 883dedaf (sdílení v CLI), aaefbdc8 (značka svaru),
5725d36f (nastavení, jeden význam slova, JSON řádek, skript nezávislý na Nastavení, DIMLWD), 1c37589c (samotné
`prodloužit e1`, očekávání roundtrip testů), a0cd6004 (e2e) = HEAD.

## Záměrné změny chování (a upravené testy / snímky)

- **Export skript – první list výkresu** (R4O2-2, doc-script-sheet.ts, doc-script.ts): nový list (`výkres`, `výkres nový`) bere
  při čtení šablonu razítka, nepředepsané, drsnost, hrany, promítání a (bez kreslil v dokumentu) autora z Nastavení TOHO, KDO
  SKRIPT ČTE. Skript je proto píše vždy (dřív jen rozdíl proti Nastavení exportujícího):
  - řádek listu má vždy `promítání E|A` (list bez volby projection = E, kontrola řádku listu ji tak porovná – žádné „formát auto“),
  - řádek razítka prvního listu má vždy `šablona=…`, `kreslil=…` (bez kreslil v dokumentu), `drsnost=…`, `nepředepsané=…`, `hrany=…`,
  - revize bez autora: `výkres razítko kreslil="…"` stojí PŘED tabulkou revizí (řádek revize bez autora bere kreslil listu).
  Upravené testy (záměrně, jen očekávaný text): doc-script-export.test.ts (3 testy), doc-script.test.ts („listy, volby, razítko
  a kóty“), agent-gears.test.ts (2 řádky `výkres A3 tabulka ozubení ano|ne` + `promítání E`), doc-script-export.roundtrip.test.ts
  (kontrola 1 – řádek razítka listu 1 v případu „inherit“, kontrola 10 – řádek razítka s číslem / kreslil / revizí; tam a zpět
  sheetCanon / propsCanon beze změny a zelené). Další listy (`výkres list nový`)
  dál píší jen rozdíl proti předchozímu listu.
- **Import nastavení** (R4O2-7, agent-settings.ts `importSettingsChecked`, okno Nastavení ▸ Import): každá hodnota projde
  kontrolou `nastavení <klíč>` / `applySettingsPatch`, zkratky kontrolou `nastavení zkratka` (pevně obsazené, kolize v téže
  skupině, neznámá klávesa). Nález = ✗ s výčtem všech, nic se nezmění (dřív gridStep −5 → 0 tiše, Ctrl+Z na zaoblení přijato).
  Okno: hláška dialogem na stránce (askNotice), koncept okna beze změny.
- **`nastavení kreslil ""`** (R4O2-9): prázdná hodnota v uvozovkách vyprázdní textový klíč (dřív výpis).
- **CLI / HTTP bez okna** (R4O2-8, engine/ops/settings.ts + api.ts): `zobraz pravoúhlá|perspektiva|pozadí|myš …` a `uchopení
  mřížka|vazby [zap|vyp]` zapíší tentýž klíč jako `nastavení` (ortho, bg, mouse + leftDrag, snapGrid, autoConstraints; stejné ✓,
  ℹ `ui.no-view`, platí do konce běhu); `uchopení` bez hodnoty vypíše stav. V aplikaci (ui.api) beze změny.
- **`prodloužit e1 5`** (R4O2-1, agent-sketch-tools.ts): tvar prodloužení plochy (číslo, G0–G2, délka, další E/e) s malým `e`
  = ✗ s oběma zápisy (CS/EN/DE). `prodloužit e1`, `prodloužit e1 10 20`, `prodloužit e1 u x y` zůstávají nástrojem skici,
  `prodloužit E1 5` prodlužuje plochu. Samotné `prodloužit e1` (bez konce a bodu) = ✗ „chybí konec úsečky – prodloužit e1.b
  nebo prodloužit e1 u x y …; hrana plochy se píše velkým E – prodloužit E1 5 [G1|G2]“ (dřív jen nápověda nástroje skici).
- **JSON řádek `{"cmd": "…"}`** (R4O2-3, agent.ts `cmdJsonLine`): objekt s jediným klíčem `cmd` (text) = tentýž textový řádek se
  svým číslem řádku (i jako celý vstup); víc řádků v `cmd` = ✗; JSON objekt bez `type` dostane radu.
- **DIMLWD / DIMLWE** (RPL-2D-DIMLWD-NUM, nový draft/lineweight.ts): jedno pravidlo s tloušťkou entity / hladiny: 0–2,11 mm,
  ByLayer / ByBlock / Default, kódy DXF −1 / −2 / −3; jiné záporné = ✗ „DIMLWD: tloušťka čáry …“. Export DXF: uložený kód
  −1/−2/−3 se zapíše jako 372/371 = −1/−2 (cadLw), ne 0.
- **Značka svaru** (R4O2-4/5/6, commit aaefbdc8 + 5725d36f): `sestava svar` validuje metodu ISO 4063, velikost > 0, úhel < 180°
  stejným textem jako svar dílu; načtený dokument přepočte pravidla (⚠ `asm.weld-invalid` – nový kód, `welds.bad` v kontrole
  sestava); dotyk se hlídá i po přesunu komponenty. GUI: window.mncad.exportDrawing / stav výkresu dostane `weldClearance`
  (cad.clearance) přes extras (cad-app.tsx – jeden přidaný řádek), drawing-openpoints.ts ho použije.
- **Sdílení v CLI** (VER4-b-2DSH-012/017/018, REG4-3-1, commit 883dedaf): `odkaz kopírovat|zpráva|whatsapp|e-mail` = výpis
  `L<n> link act=…` s adresou, textem zprávy, wa.me / mailto v krátkém i plném protokolu a JSON (dřív jen e.console).
  V commitu 883dedaf je v agent-guide.ts upravený jeden existující řádek (slib „adresa i zpráva jsou v protokolu“ zpřesněn) –
  jediná nepřidávací změna sdíleného souboru.
- Zlaté snímky korpusu (engine/__corpus__): NEMĚNĚNY (git diff 4e4ec154 -- src/cad/engine/__corpus__ prázdný), parity.test.ts zelený.
- Návod (agent-guide.ts): jen přidané řádky / odstavce; přegenerováno public/cad/schema-pro-ai.md. i18n:
  scripts/i18n/{en,de}/45-w24r6-tc1.tsv, `cad-i18n-build.mjs --check` = chybí 0.

## Testy

- Nové: src/cad/w24r6/tc1-text.test.ts (7), tc1-settings.test.ts (9), tc1-script-settings.test.ts (5), tc1-weld.test.ts (7),
  src/cad/engine/share-cli-w24r6.test.ts (4), src/cad/draft/draft-w24r6-tc1.test.ts (4).
- Bez opravy padají (ověřeno na zdrojích 4e4ec154 s novými testy): tc1-text 5/6 (zbývající je strážní test „E1 dál prodlouží
  plochu“), tc1-settings 9/9, tc1-script-settings 5/5, draft-w24r6-tc1 3/3 (po vynechání importu nového modulu; jinak nenačte modul).
- Sousední testy jednotlivě (bez zámku): draft (8 souborů), agent / settings / help (15), výkres / razítko / svary / poznámky
  (46 souborů) – zelené po úpravě agent-gears.test.ts.
- Testy s jádrem přes heavy (14 souborů: parity, doc-script(-export).roundtrip, outputs-d2, bom-d1, dims-d3, drawing-d4,
  drawing-rules-w24r4vr, agent-gears-engine, agent-cheatsheet-kernel, drawing-sets, drawing-geartable, drawing-export,
  drawing-outgate): 13/14 zelených, 2 testy v doc-script-export.roundtrip (kontrola 1 a 10) padly jen na očekávaném textu
  razítka prvního listu (záměrná změna R4O2-2) – opraveno očekávání, oba znovu zelené.

## Kontroly

- tsc (heavy, `npx tsc --noEmit -p .` na HEAD): exit 0. První běh našel 2 chyby typů v mých testech (opraveno v 1c37589c).
- Jednotlivě znovu na HEAD: tc1-text 7, tc1-settings 9, tc1-script-settings 5, tc1-weld 7, share-cli-w24r6 4,
  draft-w24r6-tc1 4, doc-script.review 32, help/search 27, doc-script-export 17, doc-script 17 – vše zelené.
- eslint změněných souborů (diff proti 4e4ec154 vč. e2e): 0 chyb, 3 varování existující už na základu (cad-app 1404,
  drawing-workspace 212, settings-dialog 418).
- i18n `node scripts/cad-i18n-build.mjs --check`: en / de chybí 0.
- e2e `website/e2e/cad-w24r6-tc1.e2e.cjs` (build → next start -p 3785 → skript → stop → rm .next): 16 ok, 0 FAIL.
  První běh 12 ok / 2 FAIL byly chyby skriptu e2e, ne aplikace: Import hledal poslední `input[type=file]` (na stránce je
  za ním vstup obrázků) a hlášku v `[data-ask-body]` (askNotice ji má v `[data-ask-title]`); holé `výkres` v aplikaci jen
  otevře záložku výkresu (list založí plocha výkresu), e2e proto zakládá list `výkres A3 pohledy přední`.
- CLI (vše s --out ve scratchpadu): s2 (R4O2-1), s3 + přehrání s3r (R4O2-2, R4O2-9), s4 (R4O2-3), s5 / s7 / s8 (svary),
  s11 (R4O2-8), s12 (R4O2-7), f_2d2 (DIMLWD: DXF ISO-25 371=-2, 372=-1), sdílení s-share.txt --full / --json.
- Sdílení v CLI jen proti místní kopii (php -S 127.0.0.1:3786 -t <scratchpad>/php s kopií public/cad/share). Pozor:
  `--share-store …/cad/share/store.php` vrátí 404 (store.php sám o sobě je jen logika, zavaděč je index.php) – CLI pak
  použije dlouhý odkaz (⚠ share.fallback-link); s `--share-store http://127.0.0.1:3786/cad/share/` vznikne krátký odkaz
  `http://127.0.0.1:3786/s#…` v místním úložišti. Výpisy act=copy/message/whatsapp/email s textem, wa.me a mailto jsou v obou.
  Na produkci se nic nenahrávalo.

## Rizika souhry

- tc2 mění agent.ts (AGENT_COMMANDS `skica stav`, kontrola slova v hlavičce `skica …`) – tc1 mění v agent.ts smyčku řádků
  (`{"cmd"}` řádek) a parseJson (rada u JSON bez type). Při sloučení zkontrolovat, že řádek `{"cmd": "skica stav"}` projde
  stejně jako text (náhrada řádku je před rozborem hlavičky).
- agent-guide.ts / schema-pro-ai.md: obě stopy přidávají odstavce – po sloučení přegenerovat `node --experimental-strip-types
  scripts/cad-docs-text.mjs`.
- vd1 (výkres sestavy se svarem): drawing-openpoints.ts / drawing-agent.ts `DrawingExtras.weldClearance` – přidané pole.
- Skripty exportované dřív (bez řádků šablony / tolerancí) se čtou jako dřív – pole doplní Nastavení čtenáře.

## Zbytek (vědomě neřešeno)

- Výchozí POJMENOVANÁ šablona hlavičky z Nastavení čtenáře (`titleTemplateDefault`: firma, logo, další pole) se na nový list
  při čtení skriptu použije dál – skript ji neneutralizuje (zapsání všech polí šablony prázdně by zahltilo každý řádek
  razítka). Týká se jen čtenáře, který si výchozí šablonu hlavičky nastavil.
