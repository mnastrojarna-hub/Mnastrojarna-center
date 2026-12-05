# Vlna 24 – integrace kola 6 (int4)

Worktree `.claude/worktrees/w24-int`, start 47fffc9e, větev `claude/cnc-sales-os-ai-cbR2f`.

## Sloučení (pořadí, --no-ff)

| commit | co |
| --- | --- |
| 0a3c0eab | novější commity větve z origin (jen PREDANI-CAD.md) |
| 3d87f0f7 | stopa vk1 – obejití textem kóty a tolerance (5c046016) |
| b3d285c4 | stopa vk2 – stav HOTOVO, revize a přepočet (796e2185) |
| 25ecb4bd | stopa vd1 – dokótovat: umístění, překryvy a duplicity (d05a41f2) |
| 6b75faa0 | stopa vd2 – rozpoznání prvků R8/R16 (96e1d8e9) |
| 7eefbe17 | stopa tc1 – textové cesty, nastavení, JSON, svar, sdílení v CLI (a0cd6004) |
| 329c4bdc | stopa tc2 – GUI × text, meze, nápověda EN/DE (d52cf5f4) + zkrácení DE taháku pod 5120 B |
| dd806a7e | stopa sa – sestava, vazby, soukolí, pohyb, kusovník (1cb2b146) |
| c3051c46 | kolo 7 stopa z7 – zbytky (de52863f; claims hotové, worktree čistý, 2 commity nad 47fffc9e) |

Žádná stopa nevrácena (dropped: nic).

Pozor pro další integrace: stopy kola 6 (vk1 … sa) jsou větvené z **4e4ec154** (před int3), ne z 47fffc9e – jejich testy
neznaly int3 R22 (list sestavy agenta bez výkresů dílů = ✗) ani navzájem své záměrné změny.

## Konflikty (řešení)

- drawing-agent.ts `DrawingExtras`: sjednoceno (partDrawings, staleCopies, failed, partOf, weldIssues, weldClearance) +
  `partDrawingOf`; drawing-export.ts renderSheet: R22 `partDrawingOf(extras)` i vk2 `sheetChk` (detail, soustředné Ø).
- asm-status.ts `drawExtras`: partOf s otiskem (`findPart(n, w)`), staleCopies, partDrawings, weldIssues (tc1).
- drawing-openpoints.ts `docOpenPoints(doc, deep, { clearance })`: failed → make-incomplete (partOf) → materiál →
  zastaralé kopie → svary (weldIssues / clearance) → zrušené vydání → předloha.
- drawing-overlaps.ts: oba druhy text-axis (vd1) i text-dim (vd2); dim-complete/dim-brep coaxPcdMatch: obě větve a2) i a').
- drawing-dimcheck.ts řazení návrhů (vd1 coax + vd2 angAlt), sheet-eval.ts (DIM_DUP_KEY + DIM_UNBOUND_KEY).
- agent-guide / agent-cheatsheet / ops api.ts: oba odstavce (tc1 nastavení + tc2 zebra/forma); tahák cs 5110, en 5080,
  de 5103 B (limit 5120). Slovníky přegenerovány (`cad-i18n-build.mjs`), `npm run docs:text`, zlatý snímek
  44-help-search přegenerován (změny jen tahák: `skica stav`, `kontrola step`, Duplicity/Překryvy).
- drawing-workspace.tsx / cad-app.tsx: export aktivního listu bere varování z renderSheet (vk2) s náhradou R22 (int3),
  doplňky failed / partDrawings / weldClearance.

## Souhra – opravy (malé commity)

1. **9b96f701 vk2 × int3 R22** – `w24r4/int3-r22.test.ts`: list sestavy `přední,iso` je po vk2 (R4O1-15, celkové rozměry
   po osách) 2/3 ✗ – záměr; test dostal `horní` (3/3).
2. **0621542d sa × int3/vk2** – nová volání `findPart(name)` z int3/vk2 (drawExtras: zastaralé kopie, výkresy dílů, partOf)
   hledala díl jen podle názvu; sa zavedl `findPart(name, want)` podle otisku kopie. Dvě soukolí se stejnojmenným
   pastorkem dávala falešné „kopie je starší“ (R21 PRACOVNÍ). Opraveno předáním otisku; test w24r6/int4-souhra.test.ts.
3. **ea987249 z7 × tc1** – přehraný skript nenese nic z Nastavení čtenáře (ani výchozí šablonu hlavičky) – test.
4. **89c61c70 tc1 × int3/vk2** – `w24r6/tc1-weld.test.ts` čekal starší stav (export výchozího listu sestavy projde, jediný
   otevřený bod = svar). Po int3 R22 je list agenta bez výkresů dílů ✗ a po vk2 je díl bez výkresu/čísla otevřený bod
   bom.make-incomplete – záměrné změny. Test staví výkresy dílů (`výkresy dílů`, `záložka`, `sestava obnovit vše`),
   GUI část dává zdrojům výkres a číslo; PRACOVNÍ dál dokazuje značka svaru.
5. **eebbaec0 vd2 × šnek** – vd2 nazval malé rovinné konce šroubovice „konce drátu pružiny“ i u chodu šneku z normálií
   (prvek Pružina přidaný na jádro – podle drawing-doc není pružina). `featureNames` dělí průměry na pružiny (kreslené
   jako pružina) a šroubovice na tělese; konce chodu se dál nekótují, text „konce šroubovice … (určuje prvek šroubovice na
   tělese)“ (EN/DE v `scripts/i18n/*/48-w24r6-int4.tsv`). Test v int4-souhra. e2e cad-drawing-springs „šnek: Volby
   pružiny neuvádí“ zase prochází.
6. **87c451e4 vd1 × e2e w22-d** – vd1 záměrně hlásí ruční 60 vedle vygenerované 60 jako ⚠ drawing.dim-duplicate (R18d;
   vitest greens-d už upravil). e2e kolo 3 čekalo „bez nálezů“ → teď „jediný nález ⚠ duplicitní kóta“.

## Souhra a–d

- a) pravidla výkresu po 4 výkresových stopách: parita korpusu 130/130 (i po opravě 5), dávka výkresových testů
  (23 souborů po sloučení vd2 + jednotlivě vd2-features 34, drawing-springs 20, dim-brep 10), e2e vk1/vk2/vd1/vd2 zelené
  i na konečném sestavení. CLI (vše `--full --out` do scratchpadu, website/mncad-out netknutý):
  kolo s nábojem 6/6·6/6 HOTOVO, příruba po dokótování 8/8·4/4 HOTOVO (exit 1 jen záměrný L10 kontrola kót před
  dokótováním), deska s úkosem 5/5·3/3 HOTOVO, šikmá díra složeným úhlem 4/4·4/4 HOTOVO, pružina tlačná a tažná HOTOVO
  (i po opravě 5: „konce drátu pružiny“ beze změny), plech s prolisem 9/9·8/8 HOTOVO; všude Duplicity žádné, Překryvy 0.
  Obejití textem R4O1-1 (pomocná kóta) ✗ dims-incomplete, R4O1-2 (indexy) ✗ R13 + R9b, R4O1-3 (plnošířková ０) ✗ R13.
  Text-axis / text-dim / otevřené body / pomocné kóty nedaly na neutrálních dílech falešné ✗ ani PRACOVNÍ.
- b) cad-drawing-springs: konce drátu (dřív ✗ R8 šikmé plochy) po vd2 prochází; šnek po opravě 5 prochází. Zbývá
  1 FAIL „deska se sedlem + řez bez chyby“ – **předchozí stav**: na 47fffc9e (ověřeno během ve vlastním dočasném worktree)
  týž skript ✗ R8 polohy F6 Z 60 a F11 Z 45 (+ tehdy i šikmé konce drátu). Teď navíc pravdivý nález vk1 „60 (Kvádr 1) –
  na listu jen pomocná kóta (60)“: celková výška 65,998 zahrnuje těleso pružiny, takže (60) z řetězu neplyne. Příčina
  je v Chytrých kótách (boxDims dá první těleso do závorky) a v obálce R8 s tělesem pružiny – mimo souhru, předáno dál.
- c) tahák v limitu (cs 5110 / en 5080 / de 5103 B), agent-cheatsheet 12/12; návod obsahuje úkos, složený úhel, pero,
  R18d, JSON řádek {"cmd"}, nastavení import.
- d) sa (in-process jádro macrotask, askState, leftAt): celý vitest vč. src/cad/live zelený; e2e live, live2…live10 zelené.

## Kontroly (website/)

- i18n --check: chybí 0 (en 14917 překladů, nespárováno 126).
- tsc: 0 chyb (ea987249 i konečný 87c451e4). lint: 0 chyb, 6 dřívějších varování (exhaustive-deps).
- build:ftp: out/cad/share/{index.php, store.php, .htaccess, .user.ini}, out/.htaccess (29 přesměrování), php -l čisté;
  out smazán.
- celý vitest 1 (ea987249): 499/500 souborů, 5956 passed, 4 failed (jen tc1-weld → oprava 4), 19 skipped.
- celý vitest 2 (konečný stav 87c451e4, log int4-vitest.log = int4-vitest-2.log): 499/500 souborů (5 skipped),
  5960 passed, 1 failed, 19 skipped (5980). Jediné selhání gears-perf (z 24: 1416 ms > 1000 ms pod zátěží, load ~8) –
  samostatně 6/6 (int4-vitest-solo-gears-perf.log).
- Konec: fetch + sloučení PREDANI (0eaf3690 → 7a41db5e), `git push origin HEAD:claude/cnc-sales-os-ai-cbR2f`
  (0eaf3690..7a41db5e), ověřeno ls-remote. Bez PR, bez main.

## E2E (next build + next start :3829, :3809 nedotčen; logy out6/int4-e2e/<jméno>.log, souhrn _summary.txt)

Běh 1 (89c61c70, dva proudy): vše zelené kromě
- cad-w24r4-b AS-526 (posuvník 0 místo 2 – časování pod zátěží) → běh 2 samostatně zelený;
- cad-w22-v bod 13 přehrávání 0.25× 2,955 s (časování) → běh 2 samostatně zelený;
- cad-w22-d kolo 3 „bez nálezů“ → záměrná změna vd1, oprava 6, běh 2 zelený;
- cad-drawing-springs 2 FAIL → šnek opraven (5), zbývá předchozí stav „deska se sedlem“ (viz b).
Běh 2 (87c451e4, nové sestavení, jeden proud): springs (1 FAIL – předchozí stav), w24r4-b, w22-v, w22-d,
w24r6-vk1/vk2/vd1/vd2 zelené.

Zelené: cad-w24r6-{vk1,vk2,vd1,vd2,tc1,tc2,sa}, cad-w24r4-{a,a2,b,d2,m,n,nq,s,ux,v,vp,vr,x,x3b},
cad-w24r5-{live,live2,live3,live4,live5,live6,live7,live10}, cad-w24r2-s (dřív 3–4 FAIL, po z7 zelený),
cad-agent-journey, cad-outputs, cad-w15-asm, cad-w22-{a,a2,a3,a4,c,d,g,m,sheet,v}. (Počítadlo „fail=“ v souhrnu
u w22-a2 počítá citované ✗ výstupy skriptu, rozhoduje exit=0.)

Server zastaven (jen procesy s cwd tohoto worktree), .next smazán.

## Otevřené / předat dál

- „deska se sedlem“ (cad-drawing-springs): R8 díl s tělesem pružiny přesahujícím desku – Chytré kóty dají výšku desky
  do závorky (boxDims „první těleso“) a obálka R8 počítá s pružinou → polohy F6/F11 a velikost 60. Návrh: obálku listu
  pro R8 / Chytré kóty brát bez tělesa kresleného jako pružina (rozměry pružiny nese tabulka).
- Kvádr na kvádru (neutrální „Deska s osazením“): Chytré kóty nedají polohu přidaného kvádru (X/Y) – stejné na 47fffc9e
  (předchozí stav, ne regrese).
- vd2: R8 šířka/délka kapsy `skpos` (z notes vd2), z7 zbytkové poznámky beze změny.
