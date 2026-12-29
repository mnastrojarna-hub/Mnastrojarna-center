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
| A6 | hotovo jinak | geometrie po kouscích ≤ 12 ms, dávky po částech, mezipaměť čte worker, shadery předem. Řešič vazeb ani strom ve workeru nejsou potřeba: zdržovalo něco jiného a je to opravené (viz „První obraz a zásek okna“) | `slices.test.ts`, `asm-batch.test.ts`, `mate-geo.test.ts` | otevření z menu; `cad-perf-open`; `cad-perf-responsive` zelená (v CI) |
| A9 | hotovo pro sestavy | průběh otevření jako celek, odhad, „bez průběhu N s“, Zrušit ukončí i pomocná jádra a zbytek jde dočíst. CLI `--progress` chodí během výpočtu (dřív celý až na konci) a zhuštěně | `open-progress.test.ts`, `progress-thin.test.ts`, `lite-kernel.test.ts` | ukazatel dole → Zrušit; strom → „Načíst zbývající“; PC i 390×844; `cad-perf-reopen` |
| A8 | hotovo | export STEP, zpětná i přesná kontrola velké sestavy (≥ 300 výskytů, ≥ 100 různých dílů nebo ≥ 32 MB) po dílech ve více jádrech; kontroluje se hotový soubor: strom, umístění a každý díl v čerstvém jádře. Pád jádra na paměť → jeden pokus v novém jádře → hláška „Paměť: díl …“. Menší sestavy beze změny | `asm-jobs.test.ts` | Soubor → STEP, průběh „Exportuji díl k/n“, Zrušit; `w26vykon/cad-perf-export` PC i telefon |
| B4 | hotovo | formát sítí MNL2 (kvantizace, oktaedrické normály, rozdíly, deflate), stejný pro mezipaměť i přenos: 5,5–8,1 % velikosti STEP (cíl ≤ 30 %) | `lite.test.ts` | bez vlastního ovládání (mezipaměť v Nastavení → Soubory) |
| B2 | hotovo jinak | data dílů nejsou v paměti ani v OPFS: díl = úseky **původního souboru na disku** a čte se z něj. Kopie do OPFS by zabrala stejné místo podruhé a porušila slib, že web nic neukládá. Síť pustí skryté díly, když je paměť plná; díly jen mimo záběr si ji nechávají (kreslí se úsporně, A4) | `big-step.test.ts`, `view-budget.test.ts` | strom → Skrýt / Izolovat; `cad-perf-export` |
| B3 | hotovo | viditelné díly první, od největšího (velký soubor); rozpočet sítí podle paměti zařízení (850 / 350 / 120 / 12 MB). Co se nevejde, čeká a strom řekne kolik | `view-budget.test.ts` | nad stromem „Přidat paměť a načíst“; `cad-perf-export` PC i telefon |
| B5 | hotovo | CLI otevírá odlehčeně i bez mezipaměti, `--max-mem` řídí počet a výměnu jader; `export step podsestava "Název"` (i `#k`, i ostatní formáty) | `sub-export.test.ts` | místní nabídka komponenty → „Exportovat podsestavu / díl do STEP“; `cad-perf-export` |
| B1 | průzkum | viz níže, nic nenasazeno | – | – |
| A5 | hotovo | soubor nad 64 MB se čte po blocích, posuny 64bitové; STEP 2,32 GB se otevře v prohlížeči i v CLI | `big-step.test.ts` | Soubor → Otevřít, průběh „Čtu soubor STEP – N z M MB“, Zrušit; `w26vykon/cad-perf-huge` |
| kap. 5 | hotovo | `cad-perf-open` (první obraz, otevření, paměť, otáčení, druhé otevření, JSON, `E2E_PERF_BASE` = zhoršení > 20 % je chyba); „Změřit výkon“ | `w26vykon/cad-perf-sample` | Nastavení → Zobrazení → „Změřit výkon“ → Odeslat výsledek (jen čísla, `perf.sample`); PC i telefon |

Opraveno cestou: Zrušit dřív, než naběhlo jádro, nechalo aplikaci na „CAD jádro se nepodařilo načíst“; na telefonu bylo tlačítko
Zrušit za okrajem obrazovky; střední sestava se na pomalé kartě dlouho nepřekreslila (rozestup 5 s).

## Před a po (26. 12. 2026)

Stejný stroj, sdílený s další stopou; syntetické sestavy.

| Co | Před | Po |
|---|---|---|
| mezipaměť sítí, 300 dílů / 25,4 MB | 17,4 MB (68 %) | 1,39 MB (5,5 %) |
| mezipaměť sítí, 3 060 dílů / 249 MB | – | 13,64 MB (5,5 %) |
| prohlížeč 249 MB: otevření / první obraz / špička | 127 s / 13,8 s / 4,2 GB | 62 s / 19,7 s / 4,0 GB |
| prohlížeč 249 MB: druhé otevření / špička | 8,3 s / 1,5 GB | 7,1 s / 1,3 GB |
| prohlížeč 2 320 MB | nešlo (strop 2 GB) | struktura a první obraz 214 s, 5 938 z 40 680 komponent za 641 s, špička 5,7 GB |
| CLI 249 MB: otevření / špička | 163,6 s / 4,1 GB | 80,6 s / 1,55 GB (`--max-mem 2048`) |
| CLI 2 320 MB: otevření / špička | nešlo | 716 s / 4,4 GB (`--max-mem 9000`), všech 27 540 dílů |
| CLI 249 MB: otevření + export STEP | pád na paměť po 208 s, žádný soubor | 230,7 s, soubor 257 MB, kontrola v pořádku, špička 5,6 GB (`--max-mem 8000`) |
| CLI 300 dílů: otevření + export STEP | 58,1 s, soubor nezkontrolován | 45,8 s, kontrola v pořádku |
| prohlížeč 300 dílů: export s kontrolou | – | 22 s (PC), 28 s (okno telefonu) |

- První obraz u 249 MB (19,7 s) je opravený ve vlně 27, viz další kapitola.
- U 2,3 GB prohlížeč ukáže jen největší díly. Zbytek čeká, protože by se na kartu ani do paměti stránky nevešel; příkaz „Přidat paměť
  a načíst“ rozpočet zvětší o polovinu. Měřeno před zvětšením vyrovnávací paměti čtení (512 stránek po 1 MB), první obraz by měl být dřív
  a špička při čtení až o 0,5 GB vyšší. Soubor byl po měření smazán.
- Soubor z exportu jedné komponenty má doklad původu „neověřeno“. Pro zakázku se komponenta otevře (`sestava otevřít`) a exportuje jako celek.

## První obraz a zásek okna (větev `claude/w27-obraz`, 26. 12. 2026)

Sestava 249 MB (3 060 dílů, 4 520 výskytů), před a po na stejném stroji, střídavě.

| Co | Před | Po | Běhů před / po |
|---|---|---|---|
| první obraz | 20,5 s (17,5–30,9) | **7,4 s (6,8–8,3)** | 9 / 11 |
| celé otevření | 93, 93, 78 s | 59, 61, 54 s | 3 / 3 |
| paměť prohlížeče: do prvního obrazu / špička | 1,2–1,6 / 4,0 GB | 1,0–1,2 / 4,0 GB | 3 / 3 |
| `cad-perf-responsive`: nejdelší úloha při otevření | 255, 321, 323 ms | 81–114 ms | 3 / 6 |
| otevření 300 dílů s 598 vazbami: nejdelší úloha | 1 298–1 975 ms | 222–272 ms | 3 / 3 |

- **Kde čas byl:** 11–14 s z 15–18 s dělení souboru bylo vyřezávání dílů. Úseky dílů se četly z disku po jednom, asi 10 000 malých čtení a každé
  v prohlížeči kolem milisekundy. V Node je čtení levné, proto to tam nebylo vidět.
- **Oprava:** soubor, který se vejde do povolených stránek (512 / 256 / 64 MB podle paměti zařízení), se přečte jednou (16 čtení)
  a hned po rozdělení se z paměti pustí. Větší soubor se dál čte po stránkách, krátké úseky se skládají z nich. Čísla bodů
  a typy entit se čtou bez převodu na text. Mezipaměť už před prvním otevřením nespouští zbytečný worker.
- **Soubor 2,32 GB** se strukturou a prvním obrazem: 201 s, 2,8 GB (jeden běh, stroj souběžně zatížený; dřív naměřeno 214 s).
  Větší část času je čtení stromu a dílů po stránkách. Celé dočtení se neopakovalo.
- **`cad-perf-responsive` byla červená kvůli aplikaci, ne kvůli zkoušce.** Shadery se po startu přeložily, ale strojový kód pro kartu
  vzniká až prvním kreslením. Čtyři první kreslení po 60–175 ms proto padla do otevírání sestavy (čekání `GLES2::ReadPixels`).
  Teď se každý druh po startu jednou nakreslí mimo záběr. Práh ani zkouška se nezmírnily; zkouška navíc hlídá úplný strom a běží v CI.
  Měří čas na hodinách, takže na přetíženém stroji (zátěž 15 na 4 jádrech) spadne: 340 a 572 ms, při uvolnění stroje zase 108 ms.
- **Řešič vazeb:** samotné řešení trvá 11 ms (300 dílů, 598 vazeb) a 41 ms (1 000 dílů, 1 998 vazeb). Okno stálo proto, že se kvůli každému
  dotazu na plochu znovu rozkládala celá sestava. Teď jednou na výpočet.
- **Strom:** obsah velkých podsestav se do stránky staví po kouscích; součiny matic a obálky pozic jsou rozepsané. Vlastní práce
  okna v nejdelší úloze do prvního obrazu: 258–319 ms → 168 a 195 ms (3 / 2 běhy, čas procesoru, zatížený stroj).
- Velké sestavy (miliony trojúhelníků) mají bez grafické karty dál úlohy i přes 1 s: je to čekání na softwarové vykreslení, práce stránky je v nich
  30–45 ms. Na počítači s kartou neověřeno.

## Velikost pro šifrované ukládání do cloudu (podklad pro C1, nic se nezakládalo)

| Sestava | STEP | sítě MNL2 šifrované | do 1 GB | do 100 GB |
|---|---|---|---|---|
| 3 060 různých dílů, deskové a rotační | 249 MB | 13,6 MB + struktura (stovky kB) | asi 75 | asi 7 500 |
| 176 výrobků, volné plochy | 47,5 MB | 3,9 MB | asi 260 | asi 26 000 |

Platí pro sítě k prohlížení. S původním STEP uvnitř by se do 1 GB vešly asi 4 sestavy po 249 MB (bez komprese STEP; ta měřena nebyla).

## C1 – šifrovaná cloudová mezipaměť (větev `claude/w26-cloud`, 26. 12. 2026)

Stav: **zapnuto 26. 12. 2026** (web f6153165, verze 0.1.0-81935acf). Živě: 316 dílů uloženo za 5,5 s (1,7 MB), odkaz na zařízení o velikosti telefonu 10,5 s,
druhé otevření 6,1 s místo 10,9 s, po smazání soubor hned nedostupný i v mezipaměti před serverem. S `CLOUD_READY = false`
aplikace na cloud neposílá žádný požadavek a nabízí jen „tento počítač“. Postup zapnutí: `supabase-cad/README.md`.

| Bod | Stav | Jak | Test | Cesta |
|---|---|---|---|---|
| Otázka u velké sestavy | hotovo | karta v rohu, 4 s po načtení; Ano / Jen do tohoto počítače / Ne + „příště se neptat“; práci neblokuje, bez odpovědi nic neodejde. Sestava postavená skriptem nebo agentem se neptá | `e2e/cad-w26-cloud` PC i 390×844 | sama; kdykoli Soubor → Rychlé znovuotevření sestavy… |
| Šifrování | hotovo | v prohlížeči AES-256-GCM, náhodný klíč pro každou sestavu; server má jen otisky dvou tokenů (čtení, smazání). Názvy, čísla výkresů, STEP ani otisky dílů se neposílají | `w26cloud/cloud.test.ts` | – |
| Druhé zařízení | hotovo | odkaz a QR `…/cad#c=<sada>.<klíč>`. Část za # prohlížeč serveru neposílá a stránka ji z adresy hned odstraní. Náhled má jména „Díl N“; přesná práce chce původní soubor. Mazat smí jen zařízení, které ukládalo | e2e | karta → Otevřít na jiném zařízení…; Soubor → Otevřít sdílený dokument… |
| Znovuotevření | hotovo | stejný soubor se pozná podle otisku všech dílů a verze programu; stahuje a rozšifruje worker. Pořadí: počítač → cloud → výpočet | e2e, `command.test.ts` | otevření souboru |
| Stropy | hotovo | server: 500 MB celkem, 40 MB sestava, 8 MB soubor, 300 sestav, 100 uložení za den, 2 GB stahování za měsíc. Pak pravdivá hláška a uložení jen v počítači | `supabase-cad/tests/cloud/test.mjs`, e2e | – |
| Vypršení a smazání | hotovo | výchozí 10 dní (1–30). Server maže soubory přes Storage API, řádek až když soubor opravdu zmizel; neběží-li úklid 6 h, nic nového nepřijme | `test.mjs` kontroluje soubory na disku úložiště | Nastavení → Soubory |
| Cizí přístup | hotovo | bez tokenu nejde stáhnout, vypsat, přepsat ani smazat; tabulky anonym nevidí | `test.mjs` | – |
| Textem | hotovo | `mezipaměť [stav]`, `uložit cloud [dní N]`, `uložit počítač`, `odkaz`, `smazat [vše]` | `command.test.ts`, soupis `w25a18` | konzole |
| CLI | hotovo | `--cloud[=dní]` / `MNCAD_CLOUD`; bez něj žádný požadavek; kopie z repozitáře na skutečný server nikdy | `command.test.ts` | – |

Zkoušky proti skutečnému Storage API, PostgREST a pg_cron v Dockeru (`supabase-cad/tests/cloud/stack.sh`), ne proti ostrému serveru.

Omezení: v cloudu je náhled, ne přesná tělesa. Změní-li se verze programu nebo jediný díl, uloží se sestava znovu. Klíč ztracený s daty
prohlížeče nejde obnovit. Odkaz do CLI (`otevřít "…#c=…"`) nejde, CLI poradí okno programu. Kdo má odkaz, sestavu vidí.

### Změřeno (prohlížeč, místní Storage API na tomtéž počítači; internet přidá dobu přenosu)

| | 316 dílů / 25 MB | 3 144 dílů / 268 MB |
|---|---|---|
| v cloudu | 1,7 MB | 16,8 MB |
| uložení do cloudu (šifrování i nahrání; práce běží dál, nejdelší úloha 51 / 308 ms) | 1,3 s | 31,5 s |
| první otevření (výpočet) | 12,2 s | 156 s |
| znovuotevření z tohoto počítače | 2,1 s | 7,7 s |
| týž soubor, díly z cloudu | 2,1 s (díly 0,9 s) | 31,4 s (díly 9,9 s, zbytek je čtení struktury STEP) |
| odkaz na čistém zařízení i s načtením stránky | 3,2 s | 12,0 s |

Přenos navíc při 20 Mb/s: 1,7 MB asi 1 s, 16,8 MB asi 7 s (výpočet, ne měření). Špička paměti cloudové cesty se neměřila.

## Změřené hranice prohlížeče (25. 12., před touto prací)

| Sestava | STEP | různých dílů / výskytů | první obraz | otevření | druhé otevření | špička paměti (1. / 2.) | otáčení |
|---|---|---|---|---|---|---|---|
| 300 dílů | 24 MB | 316 / 460 | 7,0 s | 24,6 s | 2,7 s | 1,3 / 0,6 GB | 11–13 snímků/s |
| 30 000 šroubů | 18 MB | 2 / 30 000 | 13,4 s | 13,4 s | 10,5 s | 1,2 / 0,9 GB | 1,7–1,8 snímků/s |
| 3 000 dílů | 249 MB | 3 060 / 4 520 | 13,8 s | 127 s (nejlepší běh 101 s) | 8,3 s | 4,2 / 1,5 GB | 4,6 snímků/s |
| 6 000 dílů | 500 MB | 6 120 / 9 040 | 28 s | 318 s | 10,9 s | 7,5 / 2,5 GB | 9,9–10 snímků/s |

- **Co selže první: paměť při prvním otevření**, zhruba 15× velikost STEP. Před úpravou paměti stránka s 500 MB na tomto stroji
  dvakrát spadla. Soubor 1 GB nebyl zkoušen (paměť sdílely ostatní stopy); odhadem by chtěl kolem 15 GB.
- Druhé otevření potřebuje třetinu paměti a sekundy. Server, který by předem vyrobil soubory MNL1, by tedy odstranil právě to
  nejdražší: první výpočet sítí.
- Cíl prvního otevření 249 MB do 60 s **splněn není** (naposledy 62 s). Zbytek času jsou sítě dílů v OCCT na čtyřech sdílených jádrech.
- CLI, 300 dílů: poprvé 16,1 s / 900 MB, s mezipamětí 2,1 s / 477 MB, stejný objem.
- **Sloupec otáčení je opravený 26. 12. (VS27-05).** Dřívějších 38 / 6 / 21 / 17 snímků/s platilo pro rozlišení snížené za pohybu, které
  bylo zrušeno. Nová čísla jsou v plném rozlišení na čistém stroji GitHubu (4 jádra, 3 běhy) a kreslí je **procesor místo grafické
  karty** (testovací prohlížeč ji nemá). Na počítači s grafickou kartou budou vyšší, to ale změřené není. Podíl samotné stránky na snímku
  je 1 / 4 / 6 / 10 ms (300 / 3 000 / 6 000 dílů / 30 000 šroubů). Řádky mezi sebou neporovnávat, stroje se liší rychlostí.

## Velká sestava z disku a pomoc při sekání (větev `claude/w27-velke`, 26. 12. 2026, VS27-01 až 05)

Otáčení v plném rozlišení, snímky za sekundu, 3 běhy, tentýž stroj pro celý řádek:

| Sestava | všechny díly | „Při otáčení jen velké díly“ |
|---|---|---|
| 300 dílů | 11,2–13,0 | 14,7–15,8 |
| 3 000 dílů | 4,6 | 10,8 |
| 6 000 dílů | 9,9–10,0 | 38–58 |
| 30 000 šroubů | 1,7–1,8 (nejhorší snímek 817 ms) | 24–25 (nejhorší 67 ms) |

Po zastavení se vždy dokreslí všechny díly. Rozlišení se nemění.

Uložení na disk (první otevření → otevření z disku):

| Sestava | otevření | první obraz | špička paměti prohlížeče | paměť v klidu | na disku |
|---|---|---|---|---|---|
| 3 000 dílů | 63–66 s → 11,1–11,3 s | 7,0–7,5 → 2,7 s | 3,8–4,0 → 1,25–1,35 GB | 1,2–1,6 → 1,0 GB | 17,1 MB |
| 30 000 šroubů | 10,2–11,9 s → 11,7–11,8 s | stejné | 1,03–1,07 → 0,84–0,86 GB | 0,83 → 0,83 GB | 0,1 MB |

- **30 000 šroubů uložení nezrychlí**: má jen 2 různé díly, není co ušetřit. Program ho proto u takové sestavy sám nenabízí a v kartě
  to řekne (`src/cad/w26vykon/disk-helps.ts`: aspoň 20 různých dílů nebo 200 000 trojúhelníků).
- **Otáčení disk nezrychlí nikdy.** Když brzdí grafika, program nabízí odlehčení, uložení ne.
- Díly se z disku čtou při otevření všechny (kreslí se všechny). Z paměti se po 10 s klidu pustí kopie vrcholů, které už má grafika
  (u 3 000 dílů 222–227 MB); samotné sítě v paměti zůstávají, chtějí je výběr, měření a řez.
- **OPFS proti IndexedDB**, tytéž záznamy (3 061 kusů, 17,1 MB): zápis 215–234 ms IndexedDB, 1,85–2,0 s OPFS; čtení po dílech 118–121 ms
  proti 1,27–1,31 s; OPFS přečtené jako jeden celek 93–159 ms. Zůstává IndexedDB, druhé úložiště se nezakládá.
- Chromium si volné místo pamatuje asi 30 s, zápis na právě zaplněný disk proto může krátce ještě projít.

### Odezva okna při otevření (`cad-perf-responsive`, mez 200 ms na jednu úlohu)

Nejdelší úloha stránky, 4 stroje GitHubu po 5 kolech, obě sestavení střídavě na témže stroji:

| | výchozí větev 97336907 | tahle větev |
|---|---|---|
| otevření: medián (rozptyl) | 274 ms (148–421) | 103 ms (0–215) |
| otevření: přes 200 ms | 15 z 20 | 1 z 20 |
| kontrola kolizí: medián (rozptyl) | 146 ms (74–305) | 50 ms (0–90) |
| délka otevření, medián | 5,4 s | 4,9 s |

- Totéž sestavení základu vyšlo ve třech měřeních 193, 241 a 274 ms: kolísá rychlost přidělených strojů, proto se srovnává jen
  v rámci téhož stroje. Zbylé úlohy kolem 100 ms jsou čekání na procesor, který při otevření plně zaměstnávají pomocná jádra.
- **Co byla ta úloha:** z 90 % čekání stránky na vykreslení celé sestavy (převzetí obrazu z plátna), vlastní práce stránky 5–15 ms. Bez
  grafické karty kreslí procesor, o který se ve stejnou chvíli dělí s jádrem CADu. Podle vytížení stroje vyšlo 90 až 400 ms.
- **Úprava:** velká sestava se bez grafické karty v klidu kreslí stranou a do okna se překopíruje až hotová
  (`src/components/cad/w27velke/async-paint.ts`). Obraz je do posledního bodu stejný (porovnáno, 0 rozdílů). S grafickou kartou a při
  otáčení se nic nemění.
- Ozdobné animace tlačítka Sdílet nutily stránku kreslit 60× za sekundu i během výpočtu; za výpočtu teď stojí.
- Kontrola kolizí navíc překreslovala nezměněnou sestavu, to odpadlo (`w27velke/same-views.ts`).
- Protokol brány vypisuje naměřené hodnoty i u zeleného běhu (`scripts/e2e-ci.sh`).

## Červené zkoušky

- `cad-perf-orbit` s prahy kolem meze 250 ms kolísá podle zátěže stroje.

## B1 – Memory64, průzkum

- Chromium 158 zde spustí wasm64 modul, zvětší paměť na 5 GB a zapíše za hranici 4 GB.
- Malá zkouška (ne OCCT): skoky po odkazech přibližně +8 %, průchod polem +25 až +280 % (velký rozptyl). Skutečnou ztrátu ukáže až OCCT.
- Podle caniuse umí Memory64 Chrome od 133 a Firefox od 134, Safari ne. Safari by zůstalo na 32bitovém jádru.
- Balíček `replicad-opencascadejs` má jen 32bitové sestavení. Vlastní wasm64 = přeložit OCCT i vazby; zde není emscripten.
- Doporučení: A5 a A8 jsou hotové, wasm64 zatím nic neodblokuje. Na 500 MB strop 4 GB jednoho jádra nenarazil, narazila paměť celé stránky.

### Obraz kreslený stranou, čas procesoru a příčina sekání (oprava před nasazením)

- **Obraz:** `e2e/cad-w27-obraz-stranou.e2e.cjs` porovnává bod po bodu obraz stranou s přímým (3 sestavy × 7 stavů, dvojí přímé
  kreslení jako kontrola rozptylu). Meze není: jediný jiný bod = chyba. Porovnává se až po ustálení (`data-settled` u plátna).
- **Dojezd pohledu:** zbytek setrvačnosti se po zastavení doráží najednou; dřív posouval pohled o tisíciny bez překreslení.
- **Zastaralý obraz:** změní-li se scéna během kreslení stranou, rozdělaný výsledek se zahodí (nejvýš jednou za sebou, mimo načítání).
- **Hustota bodů:** plátno sleduje i její změnu (přiblížení stránky, přetažení na jiný monitor); dřív zůstal obraz hrubý.
- **Odezva při otevření:** `cad-perf-responsive` hlídá čas procesoru v jedné úloze hlavního vlákna, mez 120 ms. Naměřeno 62 až 82 ms
  (4 jádra až 1 jádro), s vloženým výpočtem 250 ms v otevření 251 až 326 ms a zkouška padá. Skutečný čas (119 až 190 ms) se vypisuje.
- **Příčina sekání:** hlášení o práci stránky chodí o několik snímků později; přiřazuje se podle času (`ScriptClock`). Grafika se
  hlásí jen do 35 % vlastní práce, výpočet nad 50 %, mezi tím je příčina nejistá a nic se nenabízí.

### Dojezd pohledu na čas, předpočítané vrcholy, příčina bez měření (navazuje na VS27)

- **Dojezd:** tlumení se počítalo na snímky, takže bez grafické karty pohled dojížděl 7 až 16 s. Teď je na čas (`w27velke/cam-inertia.ts`):
  nejdéle 280 ms, při snímku přes 100 ms skočí rovnou na cíl. Kostka u snímků přes 50 ms také skočí. `e2e/cad-w27-dojezd.e2e.cjs`
  (PC a telefon) měří tažení, kostku, kolečko / dva prsty a Přizpůsobit; mez 300 ms + nejvýš jeden snímek.
- **Otáčení bez grafické karty:** asi tři čtvrtiny času zabírají vrcholy, ne body obrazu. `w27velke/asm-bake.ts` je v klidu předpočítá do
  souřadnic sestavy (jen softwarové kreslení, do 1,5 mil. vrcholů). Díly ani rozlišení se nemění.
- **Zkoušeno a nezavedeno:** slučování sousedních kreslení (79 → 75 až 78 ms na snímek, v rozptylu měření). Vynechání zcela zakrytých dílů:
  výsledek dotazu grafiky přijde až po snímku, takže by nově odkryté díly o snímek chyběly.
- **Příčina sekání:** úsek posouzení má nejméně 3 s i 6 snímků (dřív jen čas; při snímcích přes půl sekundy nešlo nikdy rozhodnout). Kde prohlížeč
  práci stránky neměří (Safari, Firefox), grafika se netvrdí. Podklady: `ui.slow.window` v záznamu výkonu.

### Velká sestava bez grafické karty (VS27-06, 27. 12.)

- **Proč nepomohly předpočítané vrcholy:** ubraly práci s vrcholy, ale dál se kreslilo přes tisíc kusů přes softwarové WebGL a každý obraz
  se kopíroval do stránky. Chromium 109 se SwiftShaderem a softwarovým skládáním stránky dá na sestavě s ~2 450 výskyty 0,4 až 1,1 snímku/s,
  klidový obraz trvá kolem 3 s. „Změřit výkon“ navíc měřilo klidové obrazy v plné kvalitě, ne otáčení.
- **Řešení:** `src/cad/w27cpu/raster.ts` kreslí sestavu procesorem ve 1 až 3 vláknech (jedno jádro zůstává stránce), každé vlákno pruh
  obrazu. Řídí ho `w27velke/cpu-paint.ts`. Platí jen bez karty a od 20 dílů; vypnutí pro porovnání: `localStorage["mncad.cpu3d"]="off"`.
- **Klid:** obraz se vyhladí ze čtyř vzorků ve vláknech. WebGL kreslí v klidu jen řez (šrafy čel); jinak by zabral všechna jádra na vteřiny.
- **V pohybu** se podle času vláken ubírají drobné díly a hrany malých dílů, rozlišení až nakonec a nejvýš na 0,6. Hrany větších dílů zůstávají.
- **Naměřeno** (Chromium 109, SwiftShader, softwarové skládání, 1536 × 730, 4 jádra sdílená s jinou prací): 0,4 až 1,1 → 19 až 39 snímků/s podle
  zátěže stroje. Na skutečném počítači bez karty neměřeno.
- **Shoda s WebGL:** osvětlení je dopočítané z koule kreslené přes WebGL. `cad-w27-bez-karty` hlídá tvar (rozdíl do 3 % bodů), jas a výběr.
- **Šetření v tomto režimu:** nejvýš jedno pomocné jádro, práce na pozadí čeká na konec otáčení, rozostření nad plátnem je vypnuté.
- **Strom sestavy:** `content-visibility` je po blocích 24 řádků. Po řádcích stálo zjišťování viditelnosti starý Chrome asi 9 ms na snímek.

### Spojená geometrie pro všechna zařízení a klik na díl (VS27-07, VS27-08, 27. 12.)

- **Proč:** `BatchedMesh` kreslí každý výskyt zvlášť. Bez rozšíření `WEBGL_multi_draw` je to jedno volání karty na výskyt: sestava s ~2 450
  výskyty jich měla 1 169 na snímek.
- **Řešení:** `w27velke/asm-pack.ts` v klidu (po 8 ms na snímek) spojí vrcholy výskytů jednoho druhu do jednoho pole seřazeného podle hrubší
  sítě a velikosti, takže stejně podrobné díly tvoří pár souvislých rozsahů. Nad 6 rozsahů na druh (3 bez multi_draw) se spojí přes
  nejlevnější mezery.
- **Naměřeno na stejné sestavě** (karta jen napodobená názvem, kreslí SwiftShader): bez multi_draw 1 169 → 8 volání, s ním 1 170 až 1 230 →
  12 kusů. Trojúhelníků je stejně. Zrychlení na skutečné staré kartě neměřeno.
- **Změny bez nové stavby:** skrytí, izolace a barva se zapíšou do textury barev; výběr a najetí svítí tamtéž (vybraná podsestava o 50 dílech
  dřív přidala 100 volání). Posunutý nebo přidaný díl kreslí dávka, nová stavba začne až nad 6 takových.
- **Paměť:** strop vrcholů na druh 6 mil. (počítač s 8 GB), 3 mil. (menší), telefon 0,8 až 2 mil. Co se nevejde (největší sítě), kreslí dávka.
- **Průhledné díly** se dál řadí odzadu po dílech, takže jich spojení ubere jen málo.
- **Klik:** od 200 dílů se díl vybarví hned a překreslení stromu, karet a panelů čeká na zobrazení toho obrazu (nejdéle 200 ms); klávesa
  nebo další stisk ho dokončí okamžitě. Od kliku po obraz 61 ms, celý program doběhne za 420 ms (dřív 690 až 840 ms). Třída materiálu
  se nově počítá jednou pro každé označení (byla 95 ms z kliku).
- **Chrome 109:** v sestaveném CSS není nic, co neumí. Čtečka PDF tam nefungovala: sestavení „legacy“ nedoplňuje `Promise.withResolvers`,
  `AbortSignal.any` a `ArrayBuffer.transferToFixedLength`; doplní je `scripts/vendor-pdfjs.mjs`. Náhradní dekodér JPEG je nově také „legacy“.
  Přímo v Chromiu 109 prošly `cad-w27-bez-karty`, `cad-sketch-fixes`, `cad-w7-drawing`, `cad-w7-asm` a `cad-w9-2d`. Bez WebGL jede náhradní zobrazení.
- **Zamrznutí po otevření:** náhled do nedávných souborů asi 10 s po otevření kreslil celou sestavu softwarovým WebGL na hlavním vlákně. Teď
  se vezme z obrazu, který už vlákna nakreslila.
- **Start bez karty:** odlesky okolí a zahřívání shaderů se nepřipravují, dokud je WebGL nepotřebuje. Chromium 109 při otevření: nejdelší
  zásek 2 409 → 419 ms, součet dlouhých úloh 5,9 → 3,1 s.
- **Celkem bez karty** (tatáž sestava, stroj při zátěži 3): otáčení 52 až 58 snímků/s, telefon 412 px 48, klik po obraz 24 až 40 ms. Při
  zátěži 10 až 14 to bylo 19 až 26. Kolečko dá jeden obraz na událost.
