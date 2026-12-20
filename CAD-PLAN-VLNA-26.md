# Plán vlny 26 – rychlost a velké sestavy (200 MB až GB), dokončení kola 19, testy

Stav k 20. 12. 2026 (doplněno hlášením agenta 4 ke kolu 19). Nasazená cílová verze: kolo 18 + 19 (`153fc303`, npm `mncad@0.1.0-ed4bb94c`), prošla jen základními testy.
Navazuje na `CAD-VLNA25-KOLO18-19.md` (backlog a sekce 5 „Co Codex dotestuje“) a `PREDANI-CAD.md`.
Kdo pokračuje (Claude Code nebo Codex), jede podle pořadí v kapitole 7 a hotové body odškrtává přímo tady.

Pravidla: jako vždy (AGENTS.md, syntetická data v testech, nic zákaznického v repu). Hlášení ze zkoušek nikdy do skutečné Supabase (`MNCAD_REPORT_URL=http://127.0.0.1:9/` + netguard v každém příkazu, nejlépe přes `website/scripts/zkouska.sh`). Dokumentace je součást každého bodu.

---

## 1. Cíl majitele a měřitelné cíle

Majitel: práce s velkými sestavami (stovky MB až GB) bez sekání. Zobrazení, otáčení, výběr, kolize i výpočty musí být rychlé. Vždy musí být vidět průběh.

Cíle níže měří brána výkonu (kapitola 5). Bod je hotový, až cíl změří test.

| Měřítko | Dnes (kolo 17f, změřeno) | Cíl A (web, fáze A) | Cíl B (GB, fáze B) |
|---|---|---|---|
| Otevření vzorku 16,5 MB | 14,7 s (dříve 31 s) | ≤ 8 s do prvního obrazu, druhé otevření ≤ 2 s (mezipaměť) | – |
| Otevření syntetické sestavy 249 MB | 106 s | první obraz ≤ 15 s, plné načtení ≤ 60 s, druhé otevření ≤ 10 s | – |
| Otevření 1 GB / 2 GB STEP | nejde (strop 2 GB indexu, paměť ~3× soubor) | – | 1 GB první obraz ≤ 60 s, 2 GB+ se otevře v odlehčeném režimu, bez pádu |
| Otáčení (orbit) 300 dílů | 10,5 fps vzorek; perf gate 300 dílů **exit 1** | ≥ 30 fps (měřeno ve swiftshaderu relativně, na skutečné GPU ≥ 60) | 3 000 dílů ≥ 30 fps, 30 000 instancí ≥ 20 fps |
| Nejdelší zásek hlavního vlákna při otevírání | 1 369 ms | ≤ 200 ms | ≤ 200 ms |
| Kolize sestavy 422 těles (diskrétně) | 1 008 s | ≤ 300 s | ≤ 120 s |
| Přestavba R10 / kolize R10 | 120 s / 210 s | ≤ 60 s / ≤ 90 s | – |
| Export STEP velké sestavy + přesná kontrola | 513 s + 349 s + 389 s (kolo); 422 těles padá na paměti | jedno sestavení, kontrola z mezipaměti; 422 těles projde nebo pravdivá hláška | 422+ těles projde |
| Paměť jádra (WASM) | strop 4 GB, při 4 083 MB pád | víc jader po ≤ 4 GB, uvolňování | Memory64 nad 4 GB tam, kde to prohlížeč umí |

---

## 2. Kam s výpočty – web, Supabase, nebo vlastní server?

### 2.1 Možnosti

**A) Zůstat ve webu (prohlížeč + CLI v Node), jen zrychlit.** *Doporučeno jako hlavní cesta.*
- Výpočet běží u uživatele. Nic se neplatí za servery a data zákazníka neopouštějí jeho počítač.
- Hosting90 (PHP 5.6) zůstává jen pro statické soubory, nic se nemění.
- Většinu sekání nezpůsobuje nedostatek výkonu. Způsobuje ho práce na hlavním vlákně, opakované výpočty, kreslení každého dílu zvlášť a načítání celého souboru najednou. To se dá vyřešit ve webu (kapitola 3).
- Jediné tvrdé omezení: jedno jádro OCCT ve WASM má nejvýš 4 GB paměti. Řešení: víc jader (každé ≤ 4 GB) a Memory64 tam, kde to prohlížeč umí (kapitola 4).

**B) Supabase jako sdílené úložiště a mezipaměť, ne jako výpočet.** *Doporučeno jako doplněk (fáze C1).*
- Supabase Storage uloží odlehčenou reprezentaci (sítě dílů ve formátu glTF/meshopt, kusovník, obálky). Klíčem je otisk obsahu dílu a kvalita sítě.
- Kolega, druhý počítač nebo druhé otevření pak sestavu zobrazí za sekundy, bez přepočtu v OCCT.
- RLS podle firmy a zakázky. Šifrování a GDPR jako u ostatních souborů. Upload je nepovinný a uživatel ho vidí.
- **Supabase nehodí na výpočty jádra.** Edge Functions běží v Deno s limity řádově sekund CPU a stovek MB paměti na požadavek. OCCT nad sestavou stovek MB do toho nevejde, i kdyby šlo přeložit. Postgres taky ne.

**C) Vlastní výpočetní server s nativním OCCT.** *Jen pokud fáze A + B nesplní cíle (rozhodovací brána 2.3).*
- Nativní OCCT (C++) běží bez stropu 4 GB a ve víc vláknech. Bývá několikrát rychlejší než WASM.
- Server musí být mimo Supabase i Hosting90: VPS / cloudový stroj s 32–64 GB RAM, řádově desítky až stovky EUR měsíčně.
- Přináší provoz: aktualizace, zabezpečení, fronta úloh, limity, zálohy. Navíc soubory zákazníků opouštějí počítač uživatele (souhlas, GDPR, smlouvy).
- Dvojí kód: výsledky serveru musí sedět s webem i CLI. Bez toho by se rozpadla parita, na které stojí kontrola agentů.
- Rozumné použití: volitelný „těžký režim“ pro CLI a agenty (přesná kontrola, export, kolize velké sestavy). Web dál zobrazuje lokálně.

### 2.2 Doporučení
1. **Teď:** fáze A a B ve webu. Pokrývají zobrazení a otáčení bez sekání, otevírání stovek MB i GB v odlehčeném režimu, kolize a export s jedním sestavením.
2. **Potom:** fáze C1. Supabase Storage jako sdílená mezipaměť odlehčených sítí. Málo práce, velký efekt na druhé otevření a týmovou práci.
3. **Server (C2) jen podle brány 2.3.** Neplánovat ho dopředu.

### 2.3 Rozhodovací brána pro vlastní server (vyhodnotit po fázi B)
Server připravit, jen když po fázi B platí aspoň jedno z následujícího (změřeno branou výkonu na syntetických sestavách):
- přesná kontrola nebo export STEP sestavy ≥ 1 GB v prohlížeči s Memory64 nedoběhne, nebo trvá > 30 min;
- kolize 422+ těles > 10 min i s jemnou fází nad sítěmi;
- Memory64 build OCCT je pomalejší o > 50 %, nebo nejde postavit, a víc jader po 4 GB nestačí.

Pak udělat C2 jako samostatnou službu pro CLI s frontou úloh. Web zůstává lokální a server je jen volitelný.

### 2.4 Rozhodnutí majitele (20. 12. 2026)

**Velké sestavy jsou hlavní cíl vlny 26.** Musí být snadno a produktivně použitelné, včetně gigabajtových. Postup podle majitele:
1. **Nejdřív kódem** (fáze A a B). Dokud se cíle dají splnit kódem, žádný přesun ani placený hosting.
2. **Až když kód nestačí** (brána 2.3), přejít na další stupeň: Supabase jako sdílená mezipaměť a úložiště velkých souborů (C1), potom vlastní výpočetní server (C2).
3. **Lepší hosting sám nepomůže.** Výpočet běží v prohlížeči a CLI uživatele, Hosting90 jen posílá soubory. Větší hosting by pomohl jen s úložištěm sdílených souborů nad 200 MB (M26-05). To vyřeší i Supabase Storage.

Proto stopy výkonu (A0–A9, B1–B5) běží **od začátku vlny souběžně** s dotestováním kola 19 a mají přednost před ostatními novými body. Kdo přebírá, nezačíná drobnostmi, dokud výkon nemá svého agenta.

---

## 3. Fáze A – ve webu, bez sekání (cíl A)

| ID | Úkol | Odhad | Hotovo, když (test) |
|---|---|---|---|
| A0 | **Dokončit a sloučit větev `claude/w25-kolo17f-perf`** (BatchedMesh, adaptivní kvalita, BVH výběru, paralelní sítě, mezipaměť těles jádra, sweep-and-prune). Najít příčinu `exit 1` u otáčení 300 dílů a opravit ji. Sloučit s kolem 19, které teď čte plochy dílu celé (souhra se stopou vstup). Data pro gate generovat znovu přes `scripts/gen-perf-asm.mjs`, protože `/dev/shm` se po restartu maže. | 1–2 dny | `e2e/cad-perf-orbit` 300 dílů zeleně, `cad-perf-responsive` zeleně, plná brána |
| A1 | **Mezipaměť teselací dílů** v IndexedDB/OPFS (web) a ve složce (CLI). Klíč je otisk obsahu dílu + kvalita + verze jádra. Druhé otevření bez OCCT. | 3–4 dny | druhé otevření 249 MB ≤ 10 s; změna dílu zneplatní jen ten díl |
| A2 | **Odlehčený režim sestavy**: zobrazení, výběr, kusovník a měření obálek jen ze sítí. B-rep díl se načte do jádra až při úpravě, přesném měření, vazbě nebo exportu. Stav je vidět u dílu i v protokolu (`lightweight` / `exact`). | 3 dny | 249 MB první obraz ≤ 15 s; přesné operace u dílu fungují po dočtení |
| A3 | **Instance**: stejný díl vložený N× = jedna geometrie, N transformací (InstancedMesh / BatchedMesh). | 1–2 dny | 30 000 instancí šroubu bez nárůstu paměti × N |
| A4 | **LOD a priorita kreslení**: drobné a vzdálené díly hrubší síť nebo obálka; při otáčení jen viditelné (ořez pohledem); po zastavení se doplní plná kvalita. | 2 dny | orbit 300 dílů ≥ 30 fps (swiftshader relativně), 3 000 dílů ≥ 20 fps |
| A5 | **Streamované čtení STEP**: `File.stream()` po blocích do workeru (Transferable), index po blocích s 64bitovými posuny (dnes Int32 → strop 2 GB), díly jako řezy souboru. Paměť ≤ 1,5× soubor. | 4–5 dní | syntetický 2,5 GB STEP se otevře v odlehčeném režimu; paměť změřena |
| A6 | **Nic těžkého na hlavním vlákně**: řešič vazeb pohybu, přepočet kusovníku, stavba stromu a příprava sítí ve workerech. | 2–3 dny | nejdelší zásek ≤ 200 ms při otevírání, pohybu i výběru (Long Tasks API) |
| A7 | **Kolize – jemná fáze nad sítěmi**: trojúhelník–trojúhelník nad BVH s chord tolerancí; OCCT jen pro sporné dvojice s limitem; dvojice se rozdělí do víc jader. | 3 dny | kolize 422 těles ≤ 300 s, výsledek se shoduje s přesnou metodou na syntetické sadě |
| A8 | **Víc instancí jádra** (pool workerů, každé ≤ 4 GB): sítě, kolize, přesná kontrola po tělesech, zpětná kontrola exportu v čerstvém jádru (dokončení N19-02). | 3 dny | export + přesná kontrola 422 těles projde, nebo pravdivá hláška „paměť“ s nejmenší selhávající kombinací |
| A9 | **Průběh vždy**: fáze, číslo dílu/prvku, % a odhad, čas od posledního posunu, zrušit. Platí pro GUI i CLI (`--progress`). | 1 den | e2e: každá operace > 0,3 s ukáže průběh, Zrušit funguje |

---

## 4. Fáze B – gigabajtové sestavy (cíl B)

| ID | Úkol | Odhad | Hotovo, když |
|---|---|---|---|
| B1 | **Memory64 build OCCT (wasm64)**: replicad-opencascadejs + embind znovu přeložit s `-sMEMORY64`. Měřit rychlost a velikost. Prohlížeče bez podpory (Safari) zůstanou na 32bitovém jádru s více instancemi. | 1–2 týdny průzkum + stavba | jádro > 4 GB v Chromiu a Firefoxu; ztráta výkonu ≤ 30 % změřena |
| B2 | **Mimo paměť (out-of-core)**: díly sestavy v OPFS; do paměti jen viditelné nebo upravované; uvolňování podle LRU s ochranou běžící operace. | 4 dny | 1 GB sestava otevřená a otáčená s pamětí prohlížeče ≤ 4 GB |
| B3 | **Postupné načítání podle viditelnosti**: pořadí podle velikosti na obrazovce; vnitřní díly až na vyžádání (řez, průhlednost, výběr ve stromu). | 2–3 dny | 1 GB první obraz ≤ 60 s |
| B4 | **Komprese sítí** (meshopt / quantizace) v mezipaměti a pro přenos. | 2 dny | mezipaměť ≤ 30 % velikosti STEP |
| B5 | **CLI a agenti s velkou sestavou**: stejný odlehčený režim, `--max-mem`, export po podsestavách, kontrolní body (pokračování od posledního platného kroku – N19-22). | 3 dny | CLI otevře 1 GB syntetickou sestavu, export podsestavy projde přesnou kontrolou |

## 4b. Fáze C – volitelné rozšíření

| ID | Úkol | Odhad | Podmínka |
|---|---|---|---|
| C1 | **Supabase Storage – sdílená mezipaměť odlehčených sítí**: tabulka otisků (hash dílu, kvalita, verze jádra), bucket se sítěmi, RLS podle firmy, upload jen se souhlasem. | 3–4 dny | po A1 + A2 |
| C2 | **Výpočetní server s nativním OCCT** pro CLI/agenty: fronta úloh, stejné výsledky jako web (parita), šifrovaný přenos, mazání po dokončení. | 2–4 týdny + provoz | jen podle brány 2.3 a se souhlasem majitele s náklady |

---

## 5. Brána výkonu (testy, které měří cíle)

1. **Generátory syntetických sestav** (`scripts/gen-perf-asm.mjs` rozšířit): 300 / 3 000 / 30 000 dílů (včetně instancí), STEP 16 MB / 250 MB / 1 GB / 2,5 GB, díly s 5 000+ plochami. Data se generují na začátku běhu, nikdy z `/dev/shm` z minula. Zákaznické vzorky jen lokálně a nepovinně (test je přeskočí, když chybí).
2. **E2E výkonu** v Chromiu (swiftshader) na produkčním buildu:
   - `cad-perf-open`: první obraz, plné načtení, druhé otevření;
   - `cad-perf-orbit`: fps a nejdelší snímek;
   - `cad-perf-responsive`: Long Tasks;
   - `cad-perf-collide`: kolize;
   - `cad-perf-mem`: maximum haldy JS a WASM.
   Výsledky do JSON. Porovnání s minulým během: zhoršení > 20 % = chyba.
3. **CLI výkon**: otevření, přestavba, export + přesná kontrola, kolize na stejných syntetických sestavách, `--progress` ověřený.
4. **Správnost se nesmí zhoršit**: parita web × CLI, zlaté snímky korpusu, přesná kontrola exportu (A/B testy N19-03), kolize v odlehčeném režimu vs. přesné.
5. **Na skutečném stroji majitele** (GPU): krátký návod „změř 3 čísla“ (otevření, otáčení, kolize) přes tlačítko v GUI → výsledek odejde jako hlášení `perf.sample` (bez dat zákazníka). Kontejner nemá GPU, takže fps ze swiftshaderu jsou jen relativní.

---

## 6. Co zůstává z kola 19 a dřívějška

### 6.1 Neopravené nebo částečně opravené (kolo 19)
| ID | Stav | Co zbývá | Kam |
|---|---|---|---|
| N19-02 | částečně: pravdivá hláška „paměť“, export po podsestavách, uvolnění modelu před zpětnou kontrolou | zpětná kontrola v čerstvém jádru / po tělesech, nejmenší selhávající kombinace, skutečný test vyčerpání 4 GB | A8, B1 |
| N19-04 | částečně | A0 souhrnný list sestavy: paměťový rozpočet výkresu, průběžný zápis, žádné tiché zabití procesu; test na velké syntetické sestavě | po A8 |
| N19-16 | odloženo (neutrálně nereprodukováno) | automatické kótování složitého rotačního dílu bez překryvů; seznam kolizí s ID objektů a návrhem přesunu; rozdělení do detailů; zachování schválených kót | vlastní stopa „výkres 26“ |
| N19-19a | částečně | strukturované technické podmínky s vazbou na plochu/operaci, víc položek, kontrolní tabulky | „výkres 26“ |
| N19-20 | částečně | panel Tisk v GUI: aktivní prostor, formát, měřítko, varování nesouladu (dnes jen CLI); kontrola původu čistě 2D dokumentu | „výkres 26“ |
| N19-10 | nereprodukováno | jen sledovat frontu (vada importovaného souboru, hláška to říká) | – |

### 6.2 Kolo 18 – „už v plánu“, v rychlém režimu neověřeno
AG1-01 … AG1-19, 2d text msg.error, op.failed bod mimo pohled, drawing.note-title-data, drawing.arc-center, dia-concentric. Ověřit přejímacím testem a co neprojde, opravit (stopa „ověření 26“).

### 6.3 Testy nasazené verze (sekce 5 v `CAD-VLNA25-KOLO18-19.md`)
1. Druhý celý průchod vitest.
2. Všechna e2e na jednom buildu.
3. Nezávislé ověření každého N19 přejímacím testem (P0–01 … P1–06).
4. Body, které stopy neotestovaly.
5. Perf větev (A0).
6. AG1.

**Tohle je první krok vlny 26.** Případné chyby se opraví a vydají jako opravná verze.

### 6.4 Trvalé věci
- Noční úloha ve čtvrtek 23:17 (Praha) vyzvedává hlášení ze Supabase a opravuje je.
- npm trusted publisher (majitel nastaví na npmjs.com) a pak smazat NPM_TOKEN.

---

### 6.5 Hlášení agenta 4 – zkouška verze kola 19 (`0.1.0-ed4bb94c`, 20. 12. 2026)

Zdroj: ZIP od majitele (rekonstrukce rotačního dílu s lopatkami z poptávkového PDF; zákaznická data zůstávají jen lokálně, sem jde neutrální popis). Agent pracoval přes CLI i web, 22 prvků, 427 ploch, 7 listů 2D, 172 kót.

**Potvrzeno, že funguje (zachovat, hlídat regresními testy):**
- šikmé průchozí otvory už STEP nepoškodí: 16 vadných ploch → 0 (oprava kola 18/19 zabrala);
- web, CLI i znovu otevřený STEP dávají stejnou obálku, objem, plochy a hrany, otisk revize sedí;
- zkoušky směru řezu A, B, 33, 34 prošly oběma směry;
- ověření původu z projektu i z deníku: nativní, 24/24 řádků, bez rozdílu;
- 7 dvojic tisku PDF z uložených rozvržení je bajtově shodných; čeština v razítku OK; varování při tisku z prostoru modelu (A3) funguje;
- souosost našla plochu F185, pohyb vytvořil 60 snímků APNG;
- hlášení: 7 potvrzených ID, nic nečeká ve frontě.

**Nové nálezy:**

| ID | Problém | Co udělat a čím to otestovat | Priorita |
|---|---|---|---|
| N20-01 | Předloha z PDF: **čísla zón rámečku** (1–12 po okraji listu) rozpozná jako délkové kóty. Výsledek: 219 domnělých kót, 198 falešných rozporů. Agent by podle nich mohl měnit geometrii. | Před hledáním kót rozpoznat rámeček a zóny (poloha u okraje, opakování 1…n, pravidelná rozteč, písmena A…). Čísla zón nepočítat jako kóty a neblokovat jimi rekonstrukci. U nejisté vazby ukázat výřez. Test: syntetický list A0 s rámečkem a zónami → 0 rozporů ze zón. | P0 |
| N20-02 | Předloha z **vlastního** PDF MNCADu: hodnotu z rámečku geometrické tolerance (házení 0,01 vůči A) porovná s délkou jako kótu. Import dal 24 položek z 29 kót. | Rámečky geometrických tolerancí zpracovat dřív než délkové kóty: uložit druh, hodnotu a základnu. Zpětné čtení vlastního listu musí dát všech 29 kót a žádný rozpor z tolerance. Test: list s kótami a rámečky tolerancí → tisk → předloha → 0 rozporů, počet sedí. | P0 |
| N20-03 | Po tisku samostatného 2D dokumentu MNCAD doporučí `výkres ověřit výstup pdf`. Ten příkaz pak 2D dokument odmítne a nabídne jen DXF/DWG. Doporučení vede do slepé uličky. | Doporučení podle typu dokumentu. Doplnit ověření 2D PDF: počet listů, rozměr papíru, měřítko, české znaky, shoda s uloženým rozvržením. Navazuje na N19-20 (původ 2D). Test: 2D dokument → tisk → doporučený příkaz projde. | P1 |
| N20-04 | **Uložení deníku shodí ověření**: ověřený STEP (`verified=1`) po přidání řádku s uložením deníku přejde na `verified=0` a MNCAD nabídne geometrickou kontrolu textového souboru. STEP má dál `check=ok`. | Oddělit tři stavy: geometrie, ověření souboru a přítomnost doprovodných souborů. Deník ověřit čtením a porovnáním revize, ne geometrickou kontrolou. Test: válec Ø40×20 s uložením deníku i bez něj → oba `verified=1`. | P1 |
| N20-05 | **Web: pád karty**, když se celý model (22 prvků) vloží najednou. Rozdělený do 4 dávek projde. Softwarové zobrazení bez WebGL, souběh jiných výpočtů. | Patří do výkonu (A6 nic těžkého na hlavním vlákně, A8 paměť jader). Měřit paměť při dlouhé dávce, mezi operacemi uvolňovat, dlouhou dávku zpracovat po částech s průběhem. Test: e2e – syntetická dávka 22+ prvků (pole, šroubovice, pole zubů) najednou projde v swiftshaderu. | P1 |
| N20-06 | Po chybě nejde **pokračovat od poslední dokončené operace**. | Kontrolní body dávky (souvisí s N19-22 a B5): po chybě nabídnout „pokračovat od řádku N“ v GUI i CLI. Test: dávka s chybou na řádku 15 → oprava → pokračování bez přepočtu 1–14. | P2 |
| N20-07 | **Falešné hlášení „běh ukončen“** (`run.killed`): dotaz na stav běžící kontroly z jiné relace ji prohlásil za ukončenou, i když doběhla. Ve frontě jsou 4 taková hlášení. | Před prohlášením za ukončené ověřit kromě PID i čerstvost časové značky (heartbeat) běhu. Test: dva procesy, jeden běží, druhý se ptá na stav → žádné `run.killed`. | P1 |
| N20-08 | **Průběh přesné kontroly**: přes 3 minuty stojí „síť modelu“, nejde poznat výpočet od zaseknutí. | Ukazovat počet prověřených ploch / celkem a čas poslední dokončené dílčí kontroly (A9). Test: `--progress` u dílu s 400+ plochami hlásí rostoucí počet aspoň každých 5 s. | P1 |
| N20-09 | Při souběhu výpočtů prostředí ukončilo 3 procesy kódem 137 (nedostatek paměti). Po opakování doběhly. | MNCAD při startu odhadne paměť a při blízkém limitu varuje. Po kódu 137 hlásit pravděpodobnou příčinu a doporučit `--max-mem` / postupný běh (souvisí s N19-02). Test: simulované ukončení → čitelná hláška a hlášení s kódem. | P2 |
| N20-10 | Samostatné 2D listy se po změně modelu **neaktualizují**, musí se upravit ručně. | Zvážit asociativní výkres z modelu, nebo aspoň upozornění „list je starší než model“ s porovnáním revize. Rozhodnutí patří majiteli; zatím upozornění. | P2 |
| N20-11 | Hmotnost v razítku převzatá z předlohy (38,66 kg) se liší od vypočtené (39,71 kg při předpokládané hustotě). | Při rozdílu nad 1 % ukázat upozornění a poznamenat, že hustota je předpokládaná (`material.density-assumed`). | P3 |

**Neotestováno agentem, doplnit do testů:** výběr plochy za 400. plochou v GUI, automatické kótování celé součásti (souvisí s N19-16), ověření původu 2D PDF.

### 6.6 Požadavky majitele, které se ztratily z plánu (audit 20. 12. 2026)

Kontrola všech dřívějších požadavků proti kódu a plánům. Hotové věci tu nejsou, jen co chybí nebo je rozdělané a nebylo v žádném plánu.

| ID | Požadavek | Stav a co chybí | Co udělat | Priorita |
|---|---|---|---|---|
| M26-01 | **Živé sdílení s agentem:** agent kreslí a majitel to živě sleduje přes odkaz. | Funguje jen obráceně: majitel založí relaci v prohlížeči a pozvánku dá agentovi (`mncad run … --live`). Agent relaci sám nezaloží. `--live` chybí v MCP serveru i v kitu pro agenty (SKILL.md, AGENTS-mncad.md, `rezim-pro-agenty.md`). Každý `mncad run` se připojí a odpojí zvlášť. E2e `cad-w24r5-live*` nejsou v sadě testů. | `mncad live start` → agent založí relaci a vypíše odkaz s QR k nahlížení. Relace drží přes víc běhů (`--live` u `start`/zakázky). `--live` přidat do MCP a kitu. E2e: CLI založí relaci → prohlížeč se připojí → vidí operace živě. | P1 |
| M26-02 | **Nasazená verze vs. git/npm.** | GUI porovnává jen stránku s nasazeným `latest.json`, neukáže novější git ani npm. Krok noční úlohy „verze v gitu“ čte `website/public/cad/cli/latest.json`, který je v `.gitignore`, takže v čistém klonu chybí. | Verzi gitu počítat stejně jako build (otisk balíku) nebo ji commitovat do sledovaného souboru. V GUI ukázat i „novější verze existuje (npm)“. Opravit krok noční úlohy. | P1 |
| M26-03 | **U každého hlášení projít i cestu v GUI/UX.** | Pravidlo je jen v promptu noční úlohy, ne v repu (`website/docs/cad-report-operations.md`, `cad-report-repair-task.md`). | Zapsat do obou dokumentů a do AGENTS.md, aby se podle nich řídil i Codex. | P1 (jen dokumentace) |
| M26-04 | **Vzorce v každém číselném poli.** | Bez vzorce zůstávají: funkční rozměry v Chytrých kótách (`drawing-smart-extra.tsx`), číslo plochy v řezu (`section-panel.tsx`), číselná pole formuláře hlášení (`cad-issue-form.tsx`). Chybí test, který hlídá všechna pole. | Doplnit tři pole. Přidat test, který projde všechny `input type=number`/číselná pole a vyžaduje `NumField` nebo `formulaCommitProps`. | P2 |
| M26-05 | **Krátký odkaz vždy s QR.** | Do 200 MB ano. Nad 200 MB (velké sestavy) jde záloha přes Supabase nebo dlouhý odkaz a QR není zaručené. | Krátký odkaz na úložiště v Supabase (nebo po částech na hostingu) i nad 200 MB, vždy s QR. Navazuje na C1. | P2 |
| M26-06 | **M1 – 24 bodů z 19. 11.** | Podle `CAD-M1-OPRAVY.md` 14 bodů částečně (2, 3, 4, 6, 8, 10, 16, 17, 18, 19, 20, 22a, 22g, 22h). Od 4. 12. nikdo neotevřel. | Projít každý bod proti současnému kódu, uzavřené odškrtnout, zbytek převést do stop vlny 26. | P2 |
| M26-07 | **Agent nesmí nic obcházet.** | 13 cest uzavřeno (OB18). Obejití nástrojem mimo hák jde jen nahlásit, ne mu zabránit (záměrná mez prostředí). | Zapsat mez do AGENTS.md. Při každém novém hlášení obejití přidat detektor. Zkoušku obejití přidat do sady (P0–01…). | trvalé |
| M26-08 | **A15, A18, A21, A22 z vlny 25 a cíl R24 99 %.** | Částečně (stav v `CAD-PLAN-VLNA-25.md`), plán 26 je nevypisoval. | Převzít otevřené podbody do stopy „ověření 26“. | P2 |
| M26-09 | **Automatická oprava hlášení (čtvrtek).** | Úloha běží. Celá cesta jednoho syntetického hlášení (odeslání → fronta → noční úloha → oprava → resolved) nebyla ověřena. | Jednou projít syntetické hlášení s kódem `test.synthetic` a ověřit každý krok. | P2 |

## 7. Pořadí a odhad (jeden agent ≈ den práce; stopy běží souběžně)

| Krok | Obsah | Souběžně | Odhad |
|---|---|---|---|
| 1 | Testy nasazené verze (6.3) + opravná verze | ověření 26 | 1–2 dny |
| 1a | Rychlé dokumentační body M26-03, M26-07 a oprava kroku verze M26-02 | dokumentace | 0,5 dne |
| 1b | Nové nálezy z fronty a agenta 4 (6.5): P0 N20-01, N20-02; P1 N20-03, 04, 07, 08 (N20-05 jde do výkonu A6/A8) | předloha + hlášení | 2–3 dny |
| 2 | **HNED, souběžně s krokem 1:** A0 sloučit perf větev + brána výkonu (kap. 5, generátory, e2e měření) | výkon-a | 2–3 dny |
| 3 | A1 + A2 + A3 (mezipaměť, odlehčený režim, instance) | výkon-b | 1 týden |
| 4 | A4 + A6 + A9 (LOD, nic na hlavním vlákně, průběh) | výkon-c | 1 týden |
| 5 | A5 + A7 + A8 (stream STEP, kolize nad sítěmi, víc jader; dokončí N19-02/04) | výkon-d | 1–1,5 týdne |
| 6 | výkres 26 (N19-16, 19a, 20) + AG1 zbytky | výkres | souběžně s 3–5 |
| 6b | M26-01 živé sdílení s agentem, M26-04 vzorce, M26-05 QR nad 200 MB, M26-06 M1, M26-08, M26-09 | agent-live + drobnosti | souběžně s 3–5, 1 týden |
| 7 | B1 Memory64 průzkum → stavba | jádro | souběžně od kroku 3, 1–2 týdny |
| 8 | B2–B5 GB sestavy | výkon-e | 1,5 týdne po kroku 5 |
| 9 | C1 sdílená mezipaměť v Supabase | supabase | 3–4 dny po A1+A2 |
| 10 | Vyhodnotit bránu 2.3 → rozhodnutí o C2 | – | po kroku 8 |

Cíl A (web bez sekání do ~250 MB, druhé otevření za sekundy) je reálný zhruba za **2–3 týdny** práce agentů. Cíl B (GB sestavy) za další **2–3 týdny**, podle výsledku Memory64. Každý krok se nasazuje hned, jak projde svou bránou. Hlášení z webu se sbírají průběžně a ve čtvrtek se opravují.
