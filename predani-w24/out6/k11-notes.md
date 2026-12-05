# Vlna 24 kolo 11 – stopa k11 (RES9-ZAPUSTENY, RES9-PRESAH)

Worktree `.claude/worktrees/w24r11-k` (základ 24931195 = k9, NEPUSHOVÁNO). Commity nad základem:

- e55af911 – hlavní oprava RES9-ZAPUSTENY a RES9-PRESAH: `dim-visible.ts` (nový, sdílený R8 i Chytrými kótami),
  `dim-complete.ts` (visibleBoxReqs), `drawing-dims.ts` (boxDims viditelná část, extrudeDims poloha obdélníku u vzdálené
  hrany obálky), regresní testy `src/cad/w24r11/k11-zapusteny.test.ts` (5) a `k11-presah.test.ts` (5), e2e
  `e2e/cad-w24r11-k.e2e.cjs`, návod pro AI + tahák, i18n `45-w24r11-k11.tsv` (en, de).
- 4d3152ba – rozhodnutí „(…)“ u rozměru prvního tělesa až ve flushLin nad celou frontou (queuedChain), původní pořadí prvků
  (jinak deduplikace významu nechala kótu polohy jiného osazení bez závorky a vznikl R18b u desky se dvěma osazeními).
- edb3f8ca – zápis v návodu/taháku jen přidanými řádky (sdílený soubor), vrácená omylem smazaná mezera v dim-complete.ts.
- e3a7d827 – vědomá změna očekávání `engine/dims-depth-w24int.test.ts` „tupý svar V“ (viz níže).
- 57f64b25 – e2e cad-w24r11-k: R18b se ověřuje počtem nálezů bloku „Řetězce a závorky kót“ (`data-dim-rules`); text
  „v pořádku (… žádný uzavřený řetězec)“ dával falešný FAIL.

HEAD 57f64b25, worktree čistý, `website/mncad-out` netknutý, `.next` smazaný, server 3797 zastavený.

## RES9-ZAPUSTENY – opraveno

Příčina: kvádr osazení zapuštěný do desky (`kvádr 100 60 10` + `kvádr 40 30 15 v 30 15 5`, dno kvádru Z 5 uvnitř desky)
– R8 (dim-complete checkSheet: položka `box:<id>:2`) i Chytré kóty (drawing-dims boxDims) braly rozměr NÁSTROJE 15.
Spodní stěna kvádru ve výsledném tělese není (leží v materiálu desky), takže: Chytré kóty ji v žádném pohledu nenašly
(„rozměr 15 (Z) není v žádném pohledu vidět – kótujte ručně“), výchozí list byl ✗ („15 (Kvádr 2)“) a `výkres dokótovat`
by doplnil kótu, kterou na díle nejde změřit.

Oprava: nový `src/cad/dim-visible.ts visibleBoxSpan(geom, lo, hi, k)` – z výtahu B-repu (roviny s obálkou hran) pozná, že
jedna stěna kvádru na ose k je zakrytá (na její souřadnici není rovina kolmá na osu, která by zasahovala do půdorysu
kvádru), a vrátí viditelnou část od nejbližší roviny uvnitř rozsahu kvádru, která se půdorysu dotýká a sahá za něj (plocha,
ze které kvádr vystupuje), k čelu. Použito na obou stranách:
- `dim-complete.ts visibleBoxReqs()` – položka velikosti = viditelná část („10 (viditelná část)“, span Z 10…20), poloha
  zakryté stěny se nepožaduje (polohu horní plochy desky žádá těleso jako „poloha plochy …“).
- `drawing-dims.ts boxDims` – přidaný (ne odebraný) kvádr se kótuje viditelnou částí (výška nad deskou 10).
Kvádr položený na desku (dno = horní plocha desky) se nemění (15), kvádr visící pod deskou → viditelná část Z −5…0,
kvádr zadaný středem → 7,5. Výchozí list zapuštěného kvádru ✓ (7/7, 3/3); bez výšky nad deskou R8 ✗ jmenuje
„10 (viditelná část)“ a ruční kóta 15 (Z 5→20) ji nesplní; `výkres dokótovat` doplní ✓.

## RES9-PRESAH – opraveno (výchozí list ✓)

Příčina: (1) boxDims dával rozměry prvního tělesa (základní deska) VŽDY jako pomocné „(100)“ – správně jen, když je ostatní
kóty spolu s celkovým rozměrem určují (osazení desku prodlužuje). U výstupku přesahujícího desku (skica XY odsazení 10:
obdélník 40 30 v 100 30, vysunout 12 → X 80…120 na desce X 0…100) tak délku desky nic neurčilo: R8 ✗ „100“ a poloha plochy
X 100, k9 to vedl jako „poctivé ✗“. (2) extrudeDims kótoval polohu obdélníku od základní hrany i tehdy, když obdélník leží
u vzdálené hrany obálky (výstupek zarovnaný s hranou / přesahující) – poloha + šířka + celkový rozměr uzavřely řetězec
(R18b „80 + 20 = 100“ u zářezu u hrany).

Oprava: `drawing-dims.ts` – položka fronty dostala `ref` (rozměr prvního tělesa); `flushLin` před umístěním rozhodne
`queuedChain()` (union-find souřadnic na ose modelu přes délkové kóty fronty + konce obálky), zda konce rozměru spojují
ostatní kóty – jen pak „(…)“. `positionDims(..., skip)` – obdélník u vzdálené hrany obálky polohu v té ose nedostane (jako
kvádr u hrany v boxDims). Výchozí list přesahu ✓: přední (10) · 12 · 100 · 120 · 22, horní 30 · 40 · 60, R8 6/6, 4/4,
„HOTOVO pro výrobu“, bez R18b, bez „nevešlo se“. Přesah v X i Y (výchozí pohledy A3) ✓. Žádná falešná zelená: deska bez
délky 100 → R8 ✗ „X 100“, dokótovat ✓.

## Vědomé změny chování (výchozí listy)

- Rozměr prvního tělesa je pomocný „(…)“ jen, když ho kóty ostatních prvků fronty s celkovým rozměrem určují. Deska
  s osazeními uvnitř (k9 lEdge, twoBoss, stepPlate…) beze změny proti základu (sondy shodné, včetně twoBoss).
- Obdélník ze skici u vzdálené hrany obálky nemá kótu polohy (zářez u hrany: dřív R18b „80 + 20 = 100“, teď bez něj).
- Kvádr zapuštěný do jiného materiálu se kótuje viditelnou částí; R8 text položky „{0} (viditelná část)“ (nový klíč i18n,
  en „{0} (visible part)“, de „{0} (sichtbarer Teil)“).
- Tupý spoj dvou desek (`engine/dims-depth-w24int.test.ts` „tupý svar V“): dřív „(10)“, „(100)“ a dokótovat je převedl
  („doplněno kót: 2“); teď výchozí list rovnou 10 a 100 bez závorky (nic je neurčuje), dokótovat nic nedoplní, ✓ 6/6, 3/3,
  mezera 2 nekótovaná (plyne z 202 − 100 − 100), bez R18b. Očekávání upraveno (e3a7d827), ostatní tvrzení testu beze změny.

## Ověření

- Regresní testy: k11-zapusteny 5/5, k11-presah 5/5; bez opravy (drawing-dims.ts + dim-complete.ts ze základu 24931195)
  7 z 10 padá (zbylé 3 jsou kontrolní: kvádr položený na desku, výstupek uvnitř desky, žádná falešná zelená).
- Testy výkresu + parita (106 souborů vč. engine/parity a parity-normalize, heavy): 104 zelených + 1 přeskočený, 1 pád
  = vědomá změna „tupý svar V“ (dims-depth-w24int) → očekávání upraveno, soubor 12/12. Dalších 27 souborů s výkresem mimo
  seznam (agent-*, doc-script*, engine/run*, outputs-*, w22–w24r6…): 582 zelených, 0 pádů.
- tsc 0 (2× – i po úpravě testu), `npm run lint` 0 (jen staré varování react-hooks), eslint změněných souborů 0,
  i18n --check: chybí 0, `docs:text` beze změny, tahák (agent-cheatsheet) 12/12.
- CLI (heavy, `--out` do scratchpadu, mncad-out netknuté): zapuštěný kvádr 7/7, 3/3 (přední (10) · 10 · 40 · 100 · 20);
  středem 7,5 ✓; přesah (pohledy přední, horní i výchozí A3) 6/6, 4/4, „HOTOVO pro výrobu“.
- e2e (heavy `npm run build` → `next start -p 3797`, swiftshader): cad-w24r11-k 13/0 (výchozí list myší: karta Výkres →
  „Výkres“, panel „Kontrola kót – co chybí“ klikem; zapuštěný kvádr 7/7, 3/3, výška nad deskou 10 určující, žádné 15;
  přesah 6/6, 4/4, 100 určující, 0 nálezů R18a/R18b), cad-w24r8-k9 14/0, cad-w24r7-z8 27/0, cad-drawing-springs 28/0.
  Snímky: scratchpad w24/k11/e2e2/cad-w24r11-k/{zapusteny,presah}.png.

## Rizika / souhra

- v10 (umístění textů kót, drawing-dims-clear.ts, drawing-dims-layout.ts): nesahal jsem na ně. Moje změna mění jen to, KTERÉ
  kóty vzniknou (viditelná část, „(…)“ podle fronty, poloha obdélníku u hrany), ne jejich umístění.
- flushLin: rozhodnutí o závorce se dělá nad celou frontou; kóty umístěné mimo frontu (přímé `lin`) queuedChain nevidí –
  celkový rozměr obálky se bere vždy (prismaticDims ho dává vždy). Kdyby jiný prvek kótoval přímo mimo frontu, rozměr
  desky zůstane určující (bezpečná strana: nanejvýš R18b varování, ne falešná zelená R8).
- visibleBoxSpan pracuje s osovými kvádry (dirDef / positionRef se dál hlásí „kótujte ručně“) a jen s rovinami kolmými na
  osu; zakrytí válcem nebo šikmou plochou nerozpozná → zůstává rozměr nástroje (chování jako dřív).
