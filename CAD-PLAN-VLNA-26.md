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

### 2.4 Pokyn majitele 25. 12. 2026: velké sestavy vyřešit i mimo prohlížeč

Majitel chce těžký výpočet přesunout ze stránky a web nechat jen zobrazovat. Rozhodnutí o podobě (C2 se tím posouvá dopředu, brána 2.3 už nerozhoduje „jestli“, ale „co všechno na server“):

- **Supabase sama nepočítá:** Edge Function má podle dokumentace (ověřeno 25. 12. 2026) nejvýš 256 MB paměti a 2 s procesoru. Slouží jako **fronta úloh, přihlášení a úložiště výsledků**. Soubor v úložišti: bezplatný tarif 50 MB, Pro až 500 GB.
- **MNCAD Výpočet (C2):** samostatný program s nativním OCCT (64 bitů, bez stropu 4 GB) v jednom balíčku. Běží na pronajatém serveru (rozhodnutí majitele níže). Vyzvedne úlohu z fronty, spočítá (rozklad STEP, odlehčené sítě po úrovních, kolize, přesný export STEP, výkres) a výsledek uloží.
- **Web:** malé a střední sestavy počítá dál u uživatele. Nad prahem (velikost souboru, počet dílů, odhad paměti) nabídne „Spočítat na výpočetní stanici“, zobrazí průběh a odlehčený model po částech, jak přibývá. Bez stanice jasně řekne, co nejde a proč.
- **Podmínky:** stejné výsledky jako web a CLI (paritní sada), data šifrovaná, mazání po dokončení nebo podle nastavení, žádná zákaznická data mimo firmu bez výslovného zapnutí, odchozí spojení ze stanice (žádné otevřené porty).
- **Rozhodnutí majitele 25. 12. 2026 (večer):** firemní počítač ne. **Krok 1:** odlehčit sestavu a dostat maximum z prohlížeče (A1–A9, B1–B5). **Krok 2, až potom:** placená Supabase (fronta, úložiště) + pronajatý výpočetní server se stejným programem. Před krokem 2 předložit majiteli změřené hranice prohlížeče (velikost, počet dílů, paměť, čas) a 2–3 nabídky serveru s cenou; objednat až po souhlasu. Data zákazníků na serveru: šifrovaně, server v EU, mazání po dokončení.
- **Ceny serverů zjištěné 26. 12. 2026** (bez DPH, měsíčně; kurz ČNB 24,47 Kč/EUR; před objednávkou ověřit): Webglobe (dříve Hosting90) fyzický server s rootem: 8 jader / 96 GB od 5 499 Kč, 16 / 192 GB od 7 999 Kč, 64 / 384 GB od 15 999 Kč, závazek 12–36 měsíců, grafickou kartu neuvádí. Hetzner (Německo/Finsko): AX102 16 jader / 128 GB 259 EUR + zřízení 129 EUR; GEX45 s kartou RTX PRO 4000 24 GB 214 EUR + 209 EUR; GEX63 s RTX PRO 6000 96 GB 999 EUR + 999 EUR; cloud CCX53 32 vCPU / 128 GB od 453 EUR nebo 0,73 EUR/h (stránka hlásila dočasnou nedostupnost). Server urychlí otevření, kolize, STEP a výkres; plynulost otáčení ne, tu řeší VS27. Nic neobjednáno. **Rozhodnutí majitele 26. 12. 2026: server zatím ne**, nejdřív dodělat vše ostatní.
- **Přejímka kroku 2:** syntetická sestava 1 GB se otevře ve webu, kolize a STEP doběhnou.

## 3. Fáze A – ve webu, bez sekání (cíl A)

| ID | Úkol | Odhad | Hotovo, když (test) |
|---|---|---|---|
| A0 | **[Stav 26. 12.: hotovo, viz `CAD-W26-VYKON.md`]** **Dokončit a sloučit větev `claude/w25-kolo17f-perf`** (BatchedMesh, adaptivní kvalita, BVH výběru, paralelní sítě, mezipaměť těles jádra, sweep-and-prune). Najít příčinu `exit 1` u otáčení 300 dílů a opravit ji. Sloučit s kolem 19, které teď čte plochy dílu celé (souhra se stopou vstup). Data pro gate generovat znovu přes `scripts/gen-perf-asm.mjs`, protože `/dev/shm` se po restartu maže. | 1–2 dny | `e2e/cad-perf-orbit` 300 dílů zeleně, `cad-perf-responsive` zeleně, plná brána |
| A1 | **[Stav 26. 12.: hotovo, viz `CAD-W26-VYKON.md` (na webu výchozí vypnuto)]** **Mezipaměť teselací dílů** v IndexedDB/OPFS (web) a ve složce (CLI). Klíč je otisk obsahu dílu + kvalita + verze jádra. Druhé otevření bez OCCT. | 3–4 dny | druhé otevření 249 MB ≤ 10 s; změna dílu zneplatní jen ten díl |
| A2 | **[Stav 26. 12.: hotovo, viz `CAD-W26-VYKON.md`]** **Odlehčený režim sestavy**: zobrazení, výběr, kusovník a měření obálek jen ze sítí. B-rep díl se načte do jádra až při úpravě, přesném měření, vazbě nebo exportu. Stav je vidět u dílu i v protokolu (`lightweight` / `exact`). | 3 dny | 249 MB první obraz ≤ 15 s; přesné operace u dílu fungují po dočtení |
| A3 | **[Stav 26. 12.: hotovo, viz `CAD-W26-VYKON.md`]** **Instance**: stejný díl vložený N× = jedna geometrie, N transformací (InstancedMesh / BatchedMesh). | 1–2 dny | 30 000 instancí šroubu bez nárůstu paměti × N |
| A4 | **[Stav 26. 12.: hotovo, viz `CAD-W26-VYKON.md`]** **LOD a priorita kreslení**: drobné a vzdálené díly hrubší síť nebo obálka; při otáčení jen viditelné (ořez pohledem); po zastavení se doplní plná kvalita. | 2 dny | orbit 300 dílů ≥ 30 fps (swiftshader relativně), 3 000 dílů ≥ 20 fps |
| A5 | **[Stav 26. 12.: hotovo, viz `CAD-W26-VYKON.md`]** **Streamované čtení STEP**: `File.stream()` po blocích do workeru (Transferable), index po blocích s 64bitovými posuny (dnes Int32 → strop 2 GB), díly jako řezy souboru. Paměť ≤ 1,5× soubor. | 4–5 dní | syntetický 2,5 GB STEP se otevře v odlehčeném režimu; paměť změřena |
| A6 | **[Stav 26. 12.: hotovo jinak, viz `CAD-W26-VYKON.md`: první obraz 249 MB 7,4 s; řešič vazeb a strom zrychlené na hlavním vlákně, worker není potřeba]** **Nic těžkého na hlavním vlákně**: řešič vazeb pohybu, přepočet kusovníku, stavba stromu a příprava sítí ve workerech. | 2–3 dny | nejdelší zásek ≤ 200 ms při otevírání, pohybu i výběru (Long Tasks API) |
| A7 | **[Stav 26. 12.: hotovo, viz `CAD-W26-POHYB.md`]** **Kolize – jemná fáze nad sítěmi**: trojúhelník–trojúhelník nad BVH s chord tolerancí; OCCT jen pro sporné dvojice s limitem; dvojice se rozdělí do víc jader. | 3 dny | kolize 422 těles ≤ 300 s, výsledek se shoduje s přesnou metodou na syntetické sadě |
| A8 | **[Stav 26. 12.: hotovo, viz `CAD-W26-VYKON.md`]** **Víc instancí jádra** (pool workerů, každé ≤ 4 GB): sítě, kolize, přesná kontrola po tělesech, zpětná kontrola exportu v čerstvém jádru (dokončení N19-02). | 3 dny | export + přesná kontrola 422 těles projde, nebo pravdivá hláška „paměť“ s nejmenší selhávající kombinací |
| A9 | **[Stav 26. 12.: hotovo, viz `CAD-W26-VYKON.md` (pro sestavy)]** **Průběh vždy**: fáze, číslo dílu/prvku, % a odhad, čas od posledního posunu, zrušit. Platí pro GUI i CLI (`--progress`). | 1 den | e2e: každá operace > 0,3 s ukáže průběh, Zrušit funguje |

---

## 4. Fáze B – gigabajtové sestavy (cíl B)

| ID | Úkol | Odhad | Hotovo, když |
|---|---|---|---|
| B1 | **[Stav 26. 12.: jen průzkum, nic nenasazeno]** **Memory64 build OCCT (wasm64)**: replicad-opencascadejs + embind znovu přeložit s `-sMEMORY64`. Měřit rychlost a velikost. Prohlížeče bez podpory (Safari) zůstanou na 32bitovém jádru s více instancemi. | 1–2 týdny průzkum + stavba | jádro > 4 GB v Chromiu a Firefoxu; ztráta výkonu ≤ 30 % změřena |
| B2 | **[Stav 26. 12.: hotovo, viz `CAD-W26-VYKON.md` (čte se z původního souboru, ne z OPFS)]** **Mimo paměť (out-of-core)**: díly sestavy v OPFS; do paměti jen viditelné nebo upravované; uvolňování podle LRU s ochranou běžící operace. | 4 dny | 1 GB sestava otevřená a otáčená s pamětí prohlížeče ≤ 4 GB |
| B3 | **[Stav 26. 12.: hotovo, viz `CAD-W26-VYKON.md`]** **Postupné načítání podle viditelnosti**: pořadí podle velikosti na obrazovce; vnitřní díly až na vyžádání (řez, průhlednost, výběr ve stromu). | 2–3 dny | 1 GB první obraz ≤ 60 s |
| B4 | **[Stav 26. 12.: hotovo, viz `CAD-W26-VYKON.md`]** **Komprese sítí** (meshopt / quantizace) v mezipaměti a pro přenos. | 2 dny | mezipaměť ≤ 30 % velikosti STEP |
| B5 | **[Stav 26. 12.: hotovo, viz `CAD-W26-VYKON.md`]** **CLI a agenti s velkou sestavou**: stejný odlehčený režim, `--max-mem`, export po podsestavách, kontrolní body (pokračování od posledního platného kroku – N19-22). | 3 dny | CLI otevře 1 GB syntetickou sestavu, export podsestavy projde přesnou kontrolou |

## 4b. Fáze C – volitelné rozšíření

| ID | Úkol | Odhad | Podmínka |
|---|---|---|---|
| C1 | **[Stav 26. 12.: server zapnutý a ověřený (obě migrace 20261226*), ✅ zapnuto a nasazeno (f6153165, verze 0.1.0-81935acf), živě vyzkoušeno uložení, odkaz na telefon, druhé otevření a smazání]** **Rychlé otevření z cloudu (Supabase Storage) – rozhodnutí majitele 25. 12. 2026**: odlehčené sítě dílů se zašifrují v prohlížeči (AES-GCM, klíč server nikdy nedostane; bez názvů a čísel výkresů, i otisk dílu jen klíčovaný). Volba v Nastavení → Soubory: nikam / jen tento počítač / cloud. Platnost **výchozí 10 dní**, nastavitelná; po vypršení se data smažou sama, tlačítko Smazat hned. **Pro návštěvníky výchozí vypnuto**, jakmile velká sestava vznikne (otevřením, importem i skládáním v CADu – práh podle změřené doby otevření, návrh > 30 s), **program se zákazníka sám zeptá**: „Uložit na 10 dní pro rychlé otevření?“ – Ano / Jen do tohoto počítače / Ne + „příště se neptat“; otázka neblokuje práci, bez odpovědi se nic neodešle, CLI a agenti se neptají a řídí se přepínačem; vlastník a jeho lidé si zapnou jedním kliknutím. Místní mezipaměť má přednost, cloud slouží pro jiný počítač a mobil (předání klíče odkazem / QR). Nejdřív změřit velikost dat na sestavu (po B4) a předložit cenu – placený tarif jen se souhlasem. | 3–4 dny | po A1 + A2 + B4; test: server vidí jen šifrovaný obsah, bez souhlasu žádný požadavek, po 10 dnech data nejsou, druhý počítač otevře 249 MB bez přepočtu, e2e PC + telefon |
| C2 | **[Stav 26. 12.: nezačato, jen se souhlasem majitele s cenou]** **Výpočetní server s nativním OCCT** pro CLI/agenty: fronta úloh, stejné výsledky jako web (parita), šifrovaný přenos, mazání po dokončení. | 2–4 týdny + provoz | jen podle brány 2.3 a se souhlasem majitele s náklady |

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
| N19-02 | **hotovo** (26. 12., `CAD-W26-M1.md`) – částečně: pravdivá hláška „paměť“, export po podsestavách, uvolnění modelu před zpětnou kontrolou | zpětná kontrola v čerstvém jádru / po tělesech, nejmenší selhávající kombinace, skutečný test vyčerpání 4 GB | A8, B1 |
| N19-04 | **hotovo** (26. 12., `CAD-W26-M1.md`) – částečně | A0 souhrnný list sestavy: paměťový rozpočet výkresu, průběžný zápis, žádné tiché zabití procesu; test na velké syntetické sestavě | po A8 |
| N19-16 | ✅ hotovo 26. 12. – odloženo (neutrálně nereprodukováno) | automatické kótování složitého rotačního dílu bez překryvů; seznam kolizí s ID objektů a návrhem přesunu; rozdělení do detailů; zachování schválených kót | vlastní stopa „výkres 26“ |
| N19-19a | ✅ hotovo 26. 12. (větev `claude/w27-vykresy`) | strukturované technické podmínky s vazbou na plochu / prvek a operaci, kontrolní tabulky; nově jedna podmínka na více plochách (`podmínka F3, F5 "…"`, nejvýš 12) s odkazem TP u každé | „výkres 26“ |
| N19-20 | ✅ hotovo 26. 12.: kontrola původu 2D (9abaaae4), panel Tisk v GUI; štítek i v binárním DXF, DWG, PNG a SVG, z příkazu i z tlačítek (větev `claude/w27-vykresy`). DWG R2000 štítek nést neumí (hláška to řekne), obsah PNG nejde zpětně porovnat (ověří se štítek a revize) | tisk 2D: prostor, formát, měřítko, varování nesouladu, původ | „výkres 26“ |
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
| N20-01 | Předloha z PDF: **čísla zón rámečku** (1–12 po okraji listu) rozpozná jako délkové kóty. Výsledek: 219 domnělých kót, 198 falešných rozporů. Agent by podle nich mohl měnit geometrii. | Před hledáním kót rozpoznat rámeček a zóny (poloha u okraje, opakování 1…n, pravidelná rozteč, písmena A…). Čísla zón nepočítat jako kóty a neblokovat jimi rekonstrukci. U nejisté vazby ukázat výřez. Test: syntetický list A0 s rámečkem a zónami → 0 rozporů ze zón. | P0 – **hotovo 25. 12.** |
| N20-02 | Předloha z **vlastního** PDF MNCADu: hodnotu z rámečku geometrické tolerance (házení 0,01 vůči A) porovná s délkou jako kótu. Import dal 24 položek z 29 kót. | Rámečky geometrických tolerancí zpracovat dřív než délkové kóty: uložit druh, hodnotu a základnu. Zpětné čtení vlastního listu musí dát všech 29 kót a žádný rozpor z tolerance. Test: list s kótami a rámečky tolerancí → tisk → předloha → 0 rozporů, počet sedí. | P0 – **hotovo 25. 12.** |
| N20-03 | Po tisku samostatného 2D dokumentu MNCAD doporučí `výkres ověřit výstup pdf`. Ten příkaz pak 2D dokument odmítne a nabídne jen DXF/DWG. Doporučení vede do slepé uličky. | Doporučení podle typu dokumentu. Doplnit ověření 2D PDF: počet listů, rozměr papíru, měřítko, české znaky, shoda s uloženým rozvržením. Navazuje na N19-20 (původ 2D). Test: 2D dokument → tisk → doporučený příkaz projde. | P1 – **hotovo 25. 12.** |
| N20-04 | **Uložení deníku shodí ověření**: ověřený STEP (`verified=1`) po přidání řádku s uložením deníku přejde na `verified=0` a MNCAD nabídne geometrickou kontrolu textového souboru. STEP má dál `check=ok`. | Oddělit tři stavy: geometrie, ověření souboru a přítomnost doprovodných souborů. Deník ověřit čtením a porovnáním revize, ne geometrickou kontrolou. Test: válec Ø40×20 s uložením deníku i bez něj → oba `verified=1`. | P1 – **hotovo 25. 12.** |
| N20-05 | **26. 12.: nezopakováno (max. 755 MB), přidán jen test.** **Web: pád karty**, když se celý model (22 prvků) vloží najednou. Rozdělený do 4 dávek projde. Softwarové zobrazení bez WebGL, souběh jiných výpočtů. | Patří do výkonu (A6 nic těžkého na hlavním vlákně, A8 paměť jader). Měřit paměť při dlouhé dávce, mezi operacemi uvolňovat, dlouhou dávku zpracovat po částech s průběhem. Test: e2e – syntetická dávka 22+ prvků (pole, šroubovice, pole zubů) najednou projde v swiftshaderu. | P1 |
| N20-06 | Po chybě nejde **pokračovat od poslední dokončené operace**. | Kontrolní body dávky (souvisí s N19-22 a B5): po chybě nabídnout „pokračovat od řádku N“ v GUI i CLI. Test: dávka s chybou na řádku 15 → oprava → pokračování bez přepočtu 1–14. | P2 – **hotovo 25. 12.** |
| N20-07 | **Falešné hlášení „běh ukončen“** (`run.killed`): dotaz na stav běžící kontroly z jiné relace ji prohlásil za ukončenou, i když doběhla. Ve frontě jsou 4 taková hlášení. | Před prohlášením za ukončené ověřit kromě PID i čerstvost časové značky (heartbeat) běhu. Test: dva procesy, jeden běží, druhý se ptá na stav → žádné `run.killed`. | P1 – **hotovo 25. 12.** |
| N20-08 | **Průběh přesné kontroly**: přes 3 minuty stojí „síť modelu“, nejde poznat výpočet od zaseknutí. | Ukazovat počet prověřených ploch / celkem a čas poslední dokončené dílčí kontroly (A9). Test: `--progress` u dílu s 400+ plochami hlásí rostoucí počet aspoň každých 5 s. | P1 – **hotovo 25. 12.** |
| N20-09 | Při souběhu výpočtů prostředí ukončilo 3 procesy kódem 137 (nedostatek paměti). Po opakování doběhly. | MNCAD při startu odhadne paměť a při blízkém limitu varuje. Po kódu 137 hlásit pravděpodobnou příčinu a doporučit `--max-mem` / postupný běh (souvisí s N19-02). Test: simulované ukončení → čitelná hláška a hlášení s kódem. | P2 – **hotovo 25. 12.** |
| N20-10 | Samostatné 2D listy se po změně modelu **neaktualizují**, musí se upravit ručně. | Zvážit asociativní výkres z modelu, nebo aspoň upozornění „list je starší než model“ s porovnáním revize. Rozhodnutí patří majiteli; zatím upozornění. | P2 – **hotovo 26. 12.** (upozornění a porovnání revize, `2d zdroj`; list se sám nemění) |
| N20-11 | Hmotnost v razítku převzatá z předlohy (38,66 kg) se liší od vypočtené (39,71 kg při předpokládané hustotě). | Při rozdílu nad 1 % ukázat upozornění a poznamenat, že hustota je předpokládaná (`material.density-assumed`). | P3 – **částečně 25. 12.** a **26. 12.** (sestavy: díl s předpokládanou hustotou nebo bez hmotnosti = nikdy SHODA) |

**Neotestováno agentem, doplnit do testů:** výběr plochy za 400. plochou v GUI, automatické kótování celé součásti (souvisí s N19-16), ověření původu 2D PDF.

### 6.6 Požadavky majitele, které se ztratily z plánu (audit 20. 12. 2026)

Kontrola všech dřívějších požadavků proti kódu a plánům. Hotové věci tu nejsou, jen co chybí nebo je rozdělané a nebylo v žádném plánu.

| ID | Požadavek | Stav a co chybí | Co udělat | Priorita |
|---|---|---|---|---|
| M26-01 | ✅ hotovo 26. 12. (živě i pevně, odkaz a QR oběma směry, QR i z obrázku) – **Živé sdílení s agentem:** agent kreslí a majitel to živě sleduje přes odkaz. | Funguje jen obráceně: majitel založí relaci v prohlížeči a pozvánku dá agentovi (`mncad run … --live`). Agent relaci sám nezaloží. `--live` chybí v MCP serveru i v kitu pro agenty (SKILL.md, AGENTS-mncad.md, `rezim-pro-agenty.md`). Každý `mncad run` se připojí a odpojí zvlášť. E2e `cad-w24r5-live*` nejsou v sadě testů. | `mncad live start` → agent založí relaci a vypíše odkaz s QR k nahlížení. Relace drží přes víc běhů (`--live` u `start`/zakázky). `--live` přidat do MCP a kitu. E2e: CLI založí relaci → prohlížeč se připojí → vidí operace živě. | P1 |
| M26-02 | **Nasazená verze vs. git/npm.** | GUI porovnává jen stránku s nasazeným `latest.json`, neukáže novější git ani npm. Krok noční úlohy „verze v gitu“ čte `website/public/cad/cli/latest.json`, který je v `.gitignore`, takže v čistém klonu chybí. | Verzi gitu počítat stejně jako build (otisk balíku) nebo ji commitovat do sledovaného souboru. V GUI ukázat i „novější verze existuje (npm)“. Opravit krok noční úlohy. | P1 |
| M26-03 | **U každého hlášení projít i cestu v GUI/UX.** | Pravidlo je jen v promptu noční úlohy, ne v repu (`website/docs/cad-report-operations.md`, `cad-report-repair-task.md`). | Zapsat do obou dokumentů a do AGENTS.md, aby se podle nich řídil i Codex. | P1 (jen dokumentace) |
| M26-04 | **[Stav 26. 12.: hotovo (`num-fields-guard.test.ts`, `cad-w26-gui-vzorce.e2e.cjs`)]** **Vzorce v každém číselném poli.** | Bez vzorce zůstávají: funkční rozměry v Chytrých kótách (`drawing-smart-extra.tsx`), číslo plochy v řezu (`section-panel.tsx`), číselná pole formuláře hlášení (`cad-issue-form.tsx`). Chybí test, který hlídá všechna pole. | Doplnit tři pole. Přidat test, který projde všechny `input type=number`/číselná pole a vyžaduje `NumField` nebo `formulaCommitProps`. | P2 |
| M26-05 | **Krátký odkaz vždy s QR.** | Do 200 MB ano. Nad 200 MB (velké sestavy) jde záloha přes Supabase nebo dlouhý odkaz a QR není zaručené. | Krátký odkaz na úložiště v Supabase (nebo po částech na hostingu) i nad 200 MB, vždy s QR. Navazuje na C1. | P2 |
| M26-06 | **M1 – 24 bodů z 19. 11.** | **Hotovo, 4 body s popsanou mezí** (26. 12., `CAD-W26-M1.md`). Podle `CAD-M1-OPRAVY.md` 14 bodů částečně (2, 3, 4, 6, 8, 10, 16, 17, 18, 19, 20, 22a, 22g, 22h). Od 4. 12. nikdo neotevřel. | Projít každý bod proti současnému kódu, uzavřené odškrtnout, zbytek převést do stop vlny 26. | P2 |
| M26-07 | **Agent nesmí nic obcházet.** | 13 cest uzavřeno (OB18). Obejití nástrojem mimo hák jde jen nahlásit, ne mu zabránit (záměrná mez prostředí). | Zapsat mez do AGENTS.md. Při každém novém hlášení obejití přidat detektor. Zkoušku obejití přidat do sady (P0–01…). | trvalé |
| M26-08 | **A15, A18, A21, A22 z vlny 25 a cíl R24 99 %.** | **Projito** (26. 12., `CAD-W26-M1.md`): A15 a A21 opraveno s mezí, A18 a A22 částečně, R24 99 % otevřené. Částečně (stav v `CAD-PLAN-VLNA-25.md`), plán 26 je nevypisoval. | Převzít otevřené podbody do stopy „ověření 26“. | P2 |
| M26-09 | **Automatická oprava hlášení (čtvrtek).** | Úloha běží. Celá cesta jednoho syntetického hlášení (odeslání → fronta → noční úloha → oprava → resolved) nebyla ověřena. | Jednou projít syntetické hlášení s kódem `test.synthetic` a ověřit každý krok. | P2 |

**Doplněk majitele 25. 12. 2026 (závazné pro celou vlnu):**
- **Odkaz a QR oběma směry, živý i statický:** agent → člověk (sleduje živě nebo otevře hotový výsledek z QR v telefonu) a člověk → agent (Sdílet v menu → krátký odkaz + QR → agent otevře přes CLI i MCP, i z obrázku QR). Hotovo, když projdou e2e všech čtyř kombinací (rozšiřuje M26-01, M26-05).
- **Co nefungovalo agentovi, musí fungovat i klikáním v menu** (PC i telefon), s e2e klikáním. Chybějící cesta v menu = chyba stejné priority.
- **Grafika tlačítek a ikon (6.13)** je plnohodnotná část vlny, ne doplněk na konec.
- **Úplný audit všech požadavků** od začátku: co není v plánu, se sem doplní.

### 6.7 Fronta Supabase: kolo 16 (391 hlášení, `e8fa747a`) proti kolu 19 (350 hlášení, `ed4bb94c`)

Rozbor 20. 12. 2026. Stará hlášení jsou označená `triaged`. Nová (20. 12. 23:08–23:41 UTC) čekají jako `new`, opraví je čtvrteční úloha podle tohoto seznamu. **Stav fronty 23. 12.: 434 hlášení `new` z `ed4bb94c` (431 z CLI do 21. 12. 00:12 UTC, 3 z prohlížeče 21. 12. večer – Q26-15). Od 21. 12. 22:40 UTC nic nového.**

**Zabralo (hlídat regresí):**
- `out.reload-invalid` 7 → 0 (N19-03);
- `material.density-assumed` 30 → 3;
- `op.failed` u vazby závěsu a pohybu zmizelo (N19-08/24);
- chyby u `2d text` zmizely;
- blok u názvu v kusovníku (N19-06), razítko (AG1-05);
- zmizely i drobné kódy (pružina, marker, check/solid.invalid, faces-truncated, video, out.empty, run.crash, timeout…).

**Přetrvává nebo přibylo (oprava nezabrala):**

| ID | Kód | staré → nové | Co a kde | Co udělat |
|---|---|---|---|---|
| Q26-01 | ✅ hotovo 26. 12. – drawing.warning (dokótovat: „navržená kóta položku nesplnila“, „bod mimo pohled“, úhel šikmé plochy / osy díry) | 13 → 23 | AG1-02/03 nezabralo. Stejné položky (skupina malých otvorů) v obou verzích. `drawing-dimcheck.ts:573-580` | Přesunout z „ověřit“ do „opravit“. Zkoušet další kandidáty kót u skupin otvorů a šikmých ploch. Reprodukce je na malých dílech. |
| Q26-02 | **[Stav 26. 12.: hotovo (`w26koty/auto-clear-kernel.test.ts`)]** drawing.overlap | 13 → 32 | Detektor z kola 18 (`drawing-overlaps.ts:239`, `text-ext`) teď najde překryvy, které vyrobí samo automatické kótování: text přes vlastní vynášecí čáru, úhlová kóta přes geometrii, i u dílů s 11–56 plochami. **Tím se reprodukuje N19-16.** | Po rozmístění kót překryvy odstranit (posun textu, otočení, jiná strana). Test: malé syntetické díly → 0 overlap. |
| Q26-03 | ◐ jen strážní test, na cvičných dílech se neopakuje – drawing.dia-concentric, drawing.arc-center | 12 → 15 | Stejné hodnoty u stejných dílů. | Opravit (AG1). |
| Q26-04 | drawing.note-title-data | 6 → 1 | Přetrvává u načtení JSON sestavy o 6 komponentách. Text je „*“ (Q26-05), příčina nejde dohledat. | Po Q26-05 dohledat z nového hlášení. |

**Nové chyby, nejsou jinde v plánu:**

| ID | Problém | Místo | Co udělat a test | Priorita |
|---|---|---|---|---|
| Q26-05 | **[Stav 26. 12.: hotovo (`w26hlaseni/q26-05-*.test.ts`)]** **Hlášení ztrácejí obsah:** asi polovina má místo textu „*“. Šablona doplňuje `{0}` regexem a vlastní text se jí nepodobá. | `w25g/report-template.ts:9-16`, `engine/codes.ts:409`, `engine/console.ts:58,61`, `meta.ts:35-40`, `drawing-cmd.ts:84`, `w25vykres19/plot-check.ts:27` | Když `codeArgs` selže, vzít jako `{0}` celý zamaskovaný text (u `msg.*` vždy). Varování tisku dostane vlastní kód (`draft.plot-space-mismatch`). Test: hlášení z `✗ něco` obsahuje „něco“. | **P0** (bez toho nejde opravovat) |
| Q26-06 | **[Stav 26. 12.: hotovo (`q26-06-dim-check.test.ts`)]** `výkres kontrola kót` vyrobí N falešných ✗ (30× `msg.error` vedle jednoho `drawing.dims-incomplete`). Řádky výpisu „  ✗ N. položka“ konzole bere jako chyby. | `dim-complete.ts:1694,1700`, `engine/console.ts:50-61` | Odsazené řádky výpisu nebrat jako chyby, nebo použít jinou značku. Test: list s chybějícími kótami → 0 `msg.error`, příkaz neselže. | P1 |
| Q26-07 | Rozpor stavu: PDF i CSV sestavy `drawing.output-verified` (HOTOVO), ale `J export=unchecked`. CSV kusovníku není mezi formáty výkresu a `e.doc` × `f.doc` nesedí u listů dílů v sestavě. Otevřené body dílů se nepřenesou do předání sestavy. | `engine/agent-state.ts:97-103` | Přidat CSV, porovnávat dokument správně, přenést otevřené body. Souvisí s N20-04. | P1 |
| Q26-08 | **[Stav 26. 12.: hotovo (`w26vystup/vystup.kernel.test.ts`)]** Vlastní PDF neprojde vlastním zpětným čtením (u kóty chybí 2 čáry a šipka). Už i ve staré verzi. | `drawing-outcheck.ts:330-360` + zapisovač PDF | Podezření: kótovací čára splývá s hranou pohledu, nebo leží mimo list. Test: syntetický díl s kótovací čárou na hraně → export → zpětné čtení 5/5. | P1 |
| Q26-09 | **[Stav 26. 12.: hotovo (`q26-09-*.test.ts`)]** **Šum ve frontě:** `handover.unsourced` (193, jedno na zakázku), `handover.blocked`, `job.active`, `drawing.asm-incomplete` jsou stavy verdiktu, ne závady. | `auto-report.ts:290` | Kódy verdiktu posílat jen jako souhrn za zakázku nebo den (typ `stat`), nebo je noční úloha rovnou zamítne. | P1 |
| Q26-10 | **[Stav 26. 12.: hotovo (`w26drobnosti/poznamky-2d.test.ts`)]** 2D překreslení předlohy: limit odkazů počítá i odkazy, které nesou jen kótu (R3, Ø…). Atributy rozvržení (NAZEV=, titulní řádek) dostanou falešný ✗ note-style a agent ho obchází. | `draft/agent-notes.ts:124-126` | Text tvaru kóty brát jako kótu, atributy nekontrolovat stylem poznámky. Volný text s číslem a jednotkou → rada „použij 2d kóta“. Režim „přepis předlohy“ dá ⚠, ne ✗. | P2 |
| Q26-11 | **[Stav 26. 12.: hotovo (`vazby-kod.test.ts`)]** `sestava vazby` dá ⚠ bez kódu a bez velikosti odchylky, takže `msg.warn` STOP. | `asm-agent.ts:619-622` | Kód a velikost posunu. | P2 |
| Q26-12 | **[Stav 26. 12.: hotovo (`uhel-2d.test.ts`)]** Úhel ve 2D se tiše zaokrouhlí (22,5° → 23°). | `draft/annot/dimstyle.ts:31` (`dimadec: 0`), `:180` | Varovat při změně hodnoty, nebo vzít výchozí z `dimdec`. | P2 |
| Q26-13 | **[Stav 26. 12.: hotovo (`early-text-check.test.ts`)]** U velké sestavy přišel STOP kvůli názvům a razítku až po 1 880 s výpočtu. | výkres sestavy | Názvy a razítko kontrolovat před výpočtem geometrie. | P2 |
| Q26-14 | **[Stav 26. 12.: hotovo (`w26drobnosti/`)]** Drobnosti: lícování m6 (kolíky) hlášeno jako nepřednostní, v přísném režimu STOP (`drawing-tolrules.ts:147`); `řez ano` nefunguje (`agent-drawing.ts:237`, má dát řez středem nebo osou); zápis `řez XZ Y=-7` (`drawing-agent.ts:920-935`, section-legacy); materiál HSS-E-PM chybí v databázi; razítko s materiálem „?“ dá ⚠ (`material-designation.ts:69`); bod mimo pohled → rada „myslel jste opačné znaménko Y?“; `job.active` → rada „jedna zakázka na `--out`“. | viz text | Každá je malá oprava s jedním testem. | P3 |
| Q26-15 | **[Stav 26. 12.: hotovo (`cad-w26-gui-datum.e2e.cjs`)]** **První hlášení z prohlížeče (21. 12. 22:31–22:39 UTC, 3×):** uživatel v GUI přidal pomocnou rovinu, pomocnou osu a pomocný bod (`prvek datum size=100`, `prvek datumAxis length=100`, `prvek datumPoint`) a každý prvek se hned nepostavil (`feature.failed`, 1–3 ms). Důvod v hlášení chybí („*“, viz Q26-05). Podezření: GUI vloží pomocný prvek s výchozími hodnotami bez vybraného odkazu a stavba selže, místo aby se prvek vložil až po výběru. | `ref-resolve.ts:244,264,348-355,529-547`, GUI vložení pomocných prvků | Reprodukovat v GUI (nový díl → Rovina / Osa / Bod bez výběru i s výběrem). Tlačítko má nejdřív otevřít panel s výběrem odkazu a náhledem; prvek vložit až po platném výběru, nebo nabídnout výchozí (základní rovina XY, osa Z, počátek). Chybu hlásit srozumitelně. E2e: každá varianta pomocné roviny, osy a bodu z GUI se postaví. | **P1** (běžný uživatel na webu) |

### 6.8 Hlášení agenta 5 – kontrolní výkresy 1:1 ke stejnému dílu (`0.1.0-ed4bb94c`, 20. 12. 2026)

Zdroj: ZIP od majitele (7 listů 2D, 176 kót porovnaných s modelem; zákaznická data jen lokálně). Agent ručně potvrdil 133 kót měřením a 11 výpočtem, 9 rozdílů, 21 otevřených. Vestavěná automatika ale selhala.

**Duplicity s plánem (nic nového, jen další doklad):**
- čísla zón rámečku jako kóty (P1–P44, 198 rozporů) = **N20-01**;
- tolerance z rámečku jako délka = **N20-02**;
- `export=unchecked` doporučí `výkres ověřit výstup pdf`, který 2D odmítne = **N20-03**;
- listy 2D se po změně modelu nepřepočítají = **N20-10**;
- popisek malého úhlu těsně mezi čarami = **Q26-02** (překryvy);
- místní poznámka s tolerancí odmítnutá jako údaj razítka = **Q26-04 / Q26-10**.

**Nové nálezy:**

| ID | Problém | Co udělat a test | Priorita |
|---|---|---|---|
| N21-01 | **Kontrolní výkres z předlohy nevznikne:** MNCAD nespáruje žádný pohled předlohy s modelem nad 50 %. Protokol pak má 0 shod a 341 „chybějících“ položek. Přední pohled pokrytí 11,9 %. Řezy a detaily mají vlastní měřítko a výběr, automatika je páruje jako celé pohledy. | Párovat pohledy po jednom: detekce rámečku pohledu, vlastní měřítko (z popisu „M 2:1“ nebo odhadem), řez proti řezu modelu, detail proti výřezu. Když spárování selže, protokol nesmí tvrdit „341 chybí“: výsledek „nespárováno“ s nabídkou ručního přiřazení pohledu (`předloha pohled 1.2 = řez A-A`). Test: syntetická předloha s pohledem, řezem a detailem 2:1 → všechny spárované nad 80 %. | **P0** – **hotovo 25. 12.** |
| N21-02 | **Skupiny otvorů nesedí:** kóta uvádí 16× Ø13, kontrola pracuje se skupinou 15× Ø13 a jednu plochu (F138) bez vysvětlení vynechá. Prvky neviditelné v pohledu se míchají s viditelnými. Navazuje na Q26-01. | U skupiny vypsat zahrnuté plochy a důvod vynechání každé. Neviditelné prvky oddělit. Počet v kótě = počet ve skupině. Test: 16 šikmých otvorů na kružnici → kóta i kontrola 16×. | P1 – **hotovo 25. 12.** |
| N21-03 | **Poznámky a odkazy se počítají za celý projekt**, ne po listech. Limit (5 poznámek, 8 popsaných odkazů) pak blokuje projekt se 7 listy. | Počítat po listech / rozvrženích. Do návodu příklad projektu s více formáty. Test: 7 rozvržení po 3 poznámkách → bez limitu. Souvisí s Q26-10. | P1 – ✅ **hotovo 26. 12.**: 2D limit na rozvržení, výkres dílu 8 odkazů na list. Pět řádků poznámek jen na hlavním listu je záměr (pravidlo R4: další listy vlastní poznámky nemají), ne mezera |
| N21-04 | **Popisek poloměru nesouhlasí se skutečným obloukem:** oblouk třemi body dal R6,1881, odkaz psal R6, MNCAD neupozornil. | Kontrola výkresu: text odkazu R/Ø porovnat se skutečnou geometrií oblouku a při rozdílu nad zaokrouhlení varovat. Návod: jak ověřit oblouk po rozložení kopie křivky. Test: oblouk R6,19 s odkazem „R6“ → varování. | P2 – ✅ **hotovo 26. 12.** (i bloky a odkazy z papíru na oblouk ve výřezu; `radius-label.test.ts`) |
| N21-05 | **Šrafa se ztratí po zrcadlení a přesunu:** u řezů na třech listech po přesunu zrcadlené šrafy do společného projektu zmizelo šrafování dolní poloviny. Opakovaný tisk chybu zopakoval (je tedy v datech, ne v tisku). | Zrcadlení a přesun šrafy musí přenést hranice i vzor (orientace smyček po zrcadlení!). Test: šrafa → zrcadlit → přesunout do jiného dokumentu → plocha šrafy stejná, tisk ji obsahuje. | **P1** – **hotovo 25. 12.** |

### 6.9 Hlášení agenta 6 – velká sestava nástroje, revize 11 (`0.1.0-ed4bb94c`, 20.–21. 12. 2026)

Zdroj: zpráva a dva reporty od majitele + fronta Supabase. Sestava 422 výskytů, 266 vazeb, 24 pohonů, 203 dílů, 210 stran výkresů. Zákaznická data jen lokálně. Agent potvrdil 412 ID hlášení; ve frontě je z této verze 431 hlášení `new` (350 z 6.7 + 81 nových do 21. 12. 00:12 UTC, stejné typy, navíc `motion.motor-limit` 4×).

**Závěr agenta (shodný s rozhodnutím majitele 2.4):** nejvíc práce dnes stojí (1) stabilita velkých sestav, (2) automatické dokončování výkresů, (3) pokračování po chybě od posledního ověřeného výsledku.

**Duplicity s plánem (další doklad, zvyšuje prioritu):**
- kód 137 u celé sestavy (pohyb, STEP, kolize, list A0) = **N19-02, N19-04, N20-09, A8, B5**. Nově potvrzeno i u **statického** exportu 422 výskytů (459 s, z toho 228 s převod do STEP); 14 podsestav zvlášť projde;
- `export=unchecked` po ověřených výstupech (382/382 kót, 105/105 řádků) = **Q26-07**;
- překryvy kót, soustředné průměry, střed oblouku, doplnění kót = **Q26-01, 02, 03**;
- `řez ano`, znaménko řezu XZ, m6 mimo přednostní uložení = **Q26-14**;
- limit poznámek na společném listu = **N21-03 / Q26-10**;
- pokračování po chybě = **N20-06**;
- označení pozice typu „C01“ spustí posouzení materiálu = pravděpodobná příčina **Q26-04** (klasifikátor má rozlišit pozici kusovníku a materiál).

**Nové nálezy:**

| ID | Problém | Co udělat a test | Priorita |
|---|---|---|---|
| N22-01 | **Pohybový řešič selže, když se motor otočí o víc než 180° za krok.** Stejná sestava (89 výskytů, 55 vazeb, 11 pohonů): 30–103 kroků dá 20–40 konfliktů vazeb a `motion.motor-limit`, od 104 kroků 0. Hranice přesně odpovídá 180°/krok. Hypotéza: volba větve úhlu / interpolace. | Úhel pohonu vést spojitě (rozbalený), ne modulo. Automatické mezikroky podle úhlové rychlosti (nejvýš např. 90°/krok). Test: syntetický motor 3 888°/s s vazbou souososti, 30 kroků → 0 konfliktů, stejné polohy jako u 240 kroků. | **P0** – **hotovo 25. 12.** |
| N22-02 | **Extrémy zdvihu se nevzorkují:** při 104 krocích vyjde zdvih 79,739 místo 80 mm. | Do časové osy vždy přidat okamžiky extrémů každého pohonu (maxima, minima, zlomy profilu). Test: zdvih 80 mm při libovolném počtu kroků → hlášeno 80. | P1 – **hotovo 25. 12.** |
| N22-03 | **Kolize velké sestavy bez výsledku:** běh skončí po ~410 s bez verdiktu; v částečném režimu 402 neprokázaných úseků; z 88 831 dvojic má doloženou kontrolu jen 29 342. | Výsledky ukládat průběžně. Export tabulky: dvojice, čas od–do, nejmenší mezera, důvod ukončení. Pokračovat jen v neurčených úsecích. Rozlišit technologický kontakt, kolizi a nevyhodnocenou dvojici. Vypsat nepokryté dvojice a pokrytí v %. Navazuje na A7 (kolize nad sítěmi) – cíl: všech 88 831 dvojic v jednom běhu. | **P0** (součást výkonu) – **hotovo 25. 12.** |
| N22-04 | **Výběr pohybové skupiny:** při rozdělení sestavy na skupiny se ztratí vazby působící opačným směrem (valení); díl pak stojí a kontrola je neplatná. | Výběr skupiny uzavřít obousměrně podle typu vazby. Před kontrolou porovnat trajektorii každého tělesa skupiny s celou sestavou a při rozdílu varovat. | P1 – **hotovo 25. 12.** |
| N22-05 | ✅ hotovo 26. 12. – **Kontrola tolerancí tvrdí „nemá funkční rozměry“**, i když kóta má ručně přidanou toleranci (h6). Prázdný rozsah vypadá jako úspěch. | Vypsat počty: tolerované, funkční, převzaté, skutečně kontrolované. Prázdný rozsah = varování. U dvojic (střižník × střižnice) min/max vůle včetně polohy. | P1 |
| N22-06 | ✅ hotovo 26. 12. – **Pravidlo R10 zamítá číselnou toleranci na průměru** (Ø5,4 ±0,005 u střižného otvoru, Ø6 +0,012/+0,004). Pro průstřih je číselná tolerance správně. | Rozlišit funkci otvoru: průstřih, vedení, uložení. Doložená výjimka u konkrétní kóty s viditelným stavem (platí i pro m6). | P1 |
| N22-07 | ✅ hotovo 26. 12. – **Poloha souosého vývrtu v řezu se hlásí jako duplicita** vnějšího průměru (stejné číslo, jiný význam). Naopak u jiného dílu vznikla skutečná duplicita řetězce po doplnění. | Odlišit souosost prvku od číselné rovnosti délky. Doplnění kót ověřit na kopii, než se nabídne. Test: díl se souosými dutinami → 0 falešných duplicit. | P1 |
| N22-08 | **Celkový list A0 sestavy:** po 586 s skončí na 28 nepřipojených výkresech a 21 překryvech (čára přes balónek 15×, přes kotvu pozice 6×). | Automaticky připojit aktuální listy dílů s kontrolou geometrické shody. Pozice rozdělit podle podsestav a pohledů před vykreslením. Balónky rozmístit bez křížení. Při `drawing.asm-incomplete` nabídnout označený náhled „jen pro kontrolu“ se seznamem chybějících dílů; výrobní vydání dál zakázat. | P1 – **hotovo 26. 12.** (viz CAD-W26-VYKRES.md) |
| N22-09 | **Stejný díl ve více polohách** (12 montážních poloh, zrcadlení): výkres v souřadnicích sestavy má vzdálený střed oblouku; chybí vazba všech pozic na jeden výkres. | Rozpoznat stejný díl při otočení, zrcadlený hlásit zvlášť, kreslit v lokální orientaci, všechny pozice navázat na jeden list. | P2 – **hotovo 26. 12.** (`sestava stejné díly [sjednotit]`; zrcadlený hlásí zvlášť) |
| N22-10 | ✅ hotovo 26. 12. – **Rezerva pro mezní úchylky:** tolerance se nevejdou, pomůže až větší formát (A1, A0). | Místo pro text tolerance počítat už při prvním rozmístění; formát navrhnout automaticky. | P2 |
| N22-11 | **Diagramy pohybu:** popis os a legenda se počítají do limitu poznámek. Chybí volba kanálů z pohybového CSV, rozbalení úhlu a společný kurzor. | Popisy grafu oddělit od poznámek. Příkaz `pohyb diagram kanály …`. | P2 – **hotovo 25. 12.** |
| N22-12 | **Porovnání s modelem dodavatele** funguje (odhalilo +25 % a −15 % objemu). Chybí jako povinná kontrola nakupovaných dílů. | Kontrola nakupovaného dílu: revize, kód, odkaz, orientace, rozdíl připojovacích ploch (objem sám nestačí). | P2 – **hotovo 25. 12.** |
| N22-13 | **Hlášení pádu 137:** proces je zabit dřív, než odešle frontu. | Samostatný hlásicí proces (hlídač), který po zmizení hlavního procesu odešle hlášení s poslední fází, výskytem a pamětí WASM i procesu. Souvisí s N20-07, N20-09. | P1 – **hotovo 25. 12.** |
| N22-14 | **Obnovitelný dávkový příkaz:** jedna dávka přes mnoho dílů; při chybě položku izoluje, pokračuje další a vrátí soupis vyrobených dokumentů, nesplněných podmínek a ID hlášení. Rozhodnutí o výrobě zůstává zvlášť. | `mncad davka` (nebo `run --each`) s kontrolními body. Rozšiřuje N20-06 a B5. | P1 – **hotovo 25. 12.** |
| N22-15 | **Návod na npm:** chybí malý příklad od sestavy přes výkresy po protokol; řez XZ s fyzickou souřadnicí; soustředné oblouky s poloměrem; pokračování po `--open` (agent zakládal už aktivní zakázku → `job.active`); připojení další poznámky (druhá nahradí první); rozdíl uložení × ověření exportu × kontrola tolerancí × výrobní schválení; otevření stromu podkladů bez přepisování cest. Poznámka o 61 znacích dostane ✗ `note-style` – zvážit limit délky řádku. | Doplnit návod a příklady (testované testem dokumentace). | P2 – **hotovo 25. 12.** |

### 6.10 Strojařský výkres „top gold“ (požadavek majitele 21. 12. 2026)

Majitel: výkresy se výrazně zlepšily, ale pořád nejsou dost strojařské. Když agent dostane pokyn „použij MNCAD“, musí být výstup **vždy** strojařský, bez ohledu na šikovnost agenta. Tedy správné výchozí chování, ne jen kontroly a varování.

| ID | Požadavek | Co udělat | Hotovo, když (test) | Priorita |
|---|---|---|---|---|
| V26-01 | ✅ hotovo 26. 12. – **Formát a měřítko.** MNCAD volí velké formáty (A2, A0). Nejběžnější je A4. | Výchozí volba: nejmenší formát z řady A4 → A3 → A2…, na který se díl vejde v **normalizovaném měřítku** (ISO 5455: 1:1, 1:2, 1:5, 1:10, 2:1, 5:1, 10:1…) s čitelnými kótami. Přednost má A4 a A3. Velký formát jen když se jinak čitelně nevejde, s uvedeným důvodem v protokolu. Žádná nenormalizovaná měřítka (1:1,37). | Sada 30 syntetických dílů (hřídel, deska, příruba, pouzdro, drobný díl, dlouhý díl): ≥ 80 % na A4/A3, všechna měřítka z řady, 0 překryvů. | **P0** |
| V26-02 | ✅ hotovo 26. 12. – **Detaily.** Malé prvky mají být v detailu ve zvětšeném měřítku, ne zvětšením celého listu. | Automaticky navrhnout detail (kružnice s písmenem, „DETAIL A 5:1“) pro prvky, jejichž kóty se v hlavním měřítku nevejdou (zápichy, drážky, malé rádiusy, závity). Kóty prvku přesunout do detailu. | Hřídel se zápichem 1,1 mm na A4 1:1 → detail 5:1 s kótami zápichu, hlavní pohled bez nahuštěných kót. | **P0** |
| V26-03 | ✅ hotovo 26. 12. – **Měřítka pohledů na jednom listu.** Různé pohledy mohou mít různé měřítko. | Hlavní měřítko v razítku; pohled s jiným měřítkem má vlastní popis („A–A 2:1“, „DETAIL B 5:1“). **Izometrický náhled menší** (např. 1:2) v rohu listu s popisem měřítka, bez kót. | Popisy měřítek odpovídají skutečnému zobrazení (kontrola zpětným čtením). | P1 |
| V26-04 | ✅ hotovo 26. 12. – **Promítání – vždy správně.** | Evropské promítání (1. kvadrant, ISO 5456-2) jako výchozí, **značka promítání v razítku**. Pohledy přesně zarovnané v průmětu (půdorys pod nárysem, bokorys vedle). Hlavní pohled = pracovní / nejvíc vypovídající poloha (rotační díl osou vodorovně). Jen nutný počet pohledů. Řezy místo skrytých hran, čára řezu se šipkami a písmeny. Pohled mimo průmět (otočený, pootočený) jen s označením: šipka + písmeno, u pootočení značka otočení a úhel. | Kontrola `výkres kontrola` hlídá: zarovnání pohledů, značku promítání, popis každého řezu, detailu a otočeného pohledu. Test na sadě dílů: 0 porušení. | **P0** |
| V26-05 | ✅ hotovo 26. 12. (dosedací, těsnicí a základní roviny dostanou návrh, když je tak označuje model; ze samotného tvaru se nehádají) – **Povrch – na každém výkrese.** | Drsnost podle ISO 21920-1 / ISO 1302: **obecná drsnost u razítka** (např. Ra 3,2 v závorce se značkou „ostatní“) vždy; funkční plochy (lícované průměry, dosedací plochy, těsnicí plochy) vlastní značku na ploše nebo na vynášecí čáře. Výchozí návrh podle tolerance (H7/h6 → Ra 0,8–1,6; volné → Ra 3,2–6,3), agent může přepsat. Bez údaje o povrchu výkres není HOTOVO. Totéž povrchová úprava / tepelné zpracování, když je zadané. | Každý výkres dílu má obecnou drsnost; každá lícovaná plocha má značku. Kontrola to hlídá. | **P0** |
| V26-06 | ✅ hotovo 26. 12. – **Úplnost razítka a obecných údajů.** | Vždy: obecné tolerance (ISO 2768-mK nebo ISO 22081), materiál s normou, hmotnost, měřítko, formát, značka promítání, „hrany srazit / ISO 13715“, číslo výkresu, revize, list x/y. Chybějící údaj = „?“ a stav K POTVRZENÍ (R23), ne prázdné pole. | Zpětné čtení razítka: všechna pole vyplněná nebo „?“. | P1 |
| V26-07 | ✅ hotovo 26. 12. – **Strojařské kótování.** | Kóty od základen (funkční a technologické), ne nahodilé řetězce. Průměry kótovat v řezu nebo podélném pohledu, ne na kružnicích (mimo roztečné). Otvory tabulkou nebo „4× Ø6,6“ u jednoho. Závity, sražení („2×45°“), zápichy podle norem (DIN 509, DIN 76). Žádné kóty na skryté hrany. Tolerované rozměry s úchylkami. Navazuje na Q26-01, Q26-02, Q26-03, N22-07, N22-10. | Etalonová sada (viz V26-09). | P1 |
| V26-08 | ✅ hotovo 26. 12. – **Čáry, písmo, osy.** | Tloušťky čar podle ISO 128 (obrys tlustě, kóty/osy/šrafy tence, poměr 2:1), osy a středové kříže u všech rotačních prvků a děr, šrafy 45° s různým směrem u sousedních dílů v sestavě, písmo ISO 3098 jedné výšky (3,5 mm kóty, 5 mm popisy pohledů). | Kontrola stylu při zpětném čtení PDF. | P2 |
| V26-09 | ✅ hotovo 26. 12. – **Etalon a měřítko „gold“.** | Sada 10–15 vzorových výkresů typických dílů nástrojárny (syntetické: hřídel, pouzdro, příruba, deska s dírami, střižník, střižnice, vodicí sloupek, ozubené kolo, svařenec, sestava) nakreslených MNCADem **jedním příkazem** (`výkres auto`). Bodovací kontrola „strojařskost“ (formát, měřítko, promítání, povrch, razítko, detaily, překryvy, kótování od základen) → skóre 0–100. Majitel vzory jednou schválí; pak jsou to zlaté snímky. | `výkres auto` na etalonové sadě ≥ 95 bodů u každého dílu; pod 90 = test spadne. Agent bez znalostí kreslení dostane stejný výsledek. | **P0** |
| V26-10 | ✅ hotovo 26. 12. – **Výchozí chování pro agenta.** | `výkres auto` (a `předat`) provede vše výše bez dalších parametrů. Návod agentům: jeden příkaz, potom jen opravit, co kontrola vypíše. Kontrola vrací konkrétní příkaz opravy. | Zkouška: agent s pokynem „udělej výkres v MNCADu“ → skóre ≥ 95 bez ručních zásahů. | P1 |
| V26-11 | ✅ **Nasazeno 26. 12. (063906b0, verze 0.1.0-fd4e15da), ověřeno živě.** Zbytečně velký formát malé podsestavy opraven (A1 → A3) a pozice seřazené po směru hodin (větev `claude/w27-vykresy`). **Výkres sestavy po podsestavách** (majitel 26. 12.). Pozice, počty a hmotnosti plochého kusovníku na listu jsou ověřené správně, ale list neumí ukázat podsestavu jako jednu pozici a plán výkresů podsestavy vynechává. | `výkres kusovník podsestavy` i přepínač v okně výkresu: podsestava = jedna pozice s číslem výkresu a počtem; vlastní list každé podsestavy; `výkresy dílů` zahrne i podsestavy. | Zkušební nástroj ze dvou skupin: hlavní list se 2 pozicemi, dva listy podsestav, součet hmotností sedí. | P1 |

**Rodina souborů dílu a sestavy (majitel 26. 12. 2026) – větev `claude/w26-rodina`.** Z jednoho dílu vzniká MNCAD, STEP, výkres, PDF, DXF; uživatel mezi nimi musí na hlavní obrazovce na první pohled vidět vztah, stav a jedním klikem přejít.

| Kód | Co | Řešení | Pr. |
|---|---|---|---|
| R26-01 | ✅ hotovo a **nasazeno 26. 12. (6b828d38, verze 0.1.0-90df29b9), ověřeno živě na PC i v rozměru telefonu**. Karta = jeden díl nebo sestava, pod ní pruh Model → STEP → Výkres → PDF → DXF se stavem; díly stojí za svou sestavou; výkres už nemá vlastní kartu. Telefon: totéž v jednom řádku 45 px. **Zadání:** **Pruh rodiny pod záložkami** (PC i telefon) | Cesta `Sestava › Podsestava › Díl` a pod ní členové v pořadí Model (MNCAD) → STEP → Výkres (listy) → PDF → DXF / náčrt. U každého ikona, název, stav: aktuální / zastaralé / nevytvořeno. Klik = přejít; u nevytvořeného = vytvořit. Záložky téže rodiny jsou vizuálně seskupené. Ze sestavy na díl a zpět, z dílu na všechny sestavy, kde je použitý. | P0 |
| R26-02 | ✅ hotovo a **nasazeno 26. 12. (6b828d38, verze 0.1.0-90df29b9), ověřeno živě na PC i v rozměru telefonu**. Automatický přepis do stejného souboru (Chrome / Edge na PC s povolením), jinak „Aktualizovat vše (n)“. **Zadání:** **Změna modelu jde dolů** | Výkres se přepočítá hned (dnes ano), kóty bez opory se ohlásí. STEP, PDF a DXF zastarají a po uložení se samy přepíšou do stejného souboru, když to prohlížeč dovolí (Chrome / Edge na PC, udělené povolení); jinak jedno tlačítko „Aktualizovat vše (n)“. | P0 |
| R26-03 | ✅ hotovo a **nasazeno 26. 12. (6b828d38, verze 0.1.0-90df29b9), ověřeno živě na PC i v rozměru telefonu**. Zastará jen PDF/DXF; přepis modelové kóty se ptá „Změnit i model?“. **Zadání:** **Změna výkresu jde jen dolů** | Zastará a přepíše se jen PDF/DXF výkresu, model a STEP ne. Přepis rozměru modelové kóty na výkrese se zeptá: „Změnit i model?“ Tolerance, poznámky a umístění se neptají. | P0 |
| R26-04 | ✅ hotovo a **nasazeno 26. 12. (6b828d38, verze 0.1.0-90df29b9), ověřeno živě na PC i v rozměru telefonu**. Změna souboru zvenku se nabídne jako nový tvar, název a výkres zůstanou. **Zadání:** **Změna STEP** | STEP je výstup modelu. Když se soubor na disku změní jinde, program to pozná a nabídne načtení jako nový tvar dílu; výkres a další soubory se pak přepočítají. Díl vzniklý z importovaného STEP: výměna souboru zachová výkres. | P1 |
| R26-05 | ✅ hotovo a **nasazeno 26. 12. (6b828d38, verze 0.1.0-90df29b9), ověřeno živě na PC i v rozměru telefonu**. Díl otevřený ze sestavy je propojený (dřív kopie); „Převzít změny“ nebo samo podle nastavení. **Zadání:** **Sestava** | Změna dílu v záložce se nabídne / po zapnutí sama propíše do sestav, kde je použitý, a do jejich výkresu, kusovníku a exportů. | P1 |
| R26-06 | ✅ hotovo a **nasazeno 26. 12. (6b828d38, verze 0.1.0-90df29b9), ověřeno živě na PC i v rozměru telefonu**. Vydaný list = nabídka nové revize, cizí změna souboru = dotaz, neúspěšný export starý soubor nechá, automatika jde vypnout. **Zadání:** **Pojistky** | Vydaný výkres se nikdy nepřepíše potichu – nabídne se nová revize. Soubor změněný jiným programem se nepřepíše bez dotazu. Export s chybou nebo zamítnutý kontrolou starý soubor nezničí. Automatika jde vypnout. | P0 |
| R26-07 | ✅ hotovo a **nasazeno 26. 12. (6b828d38, verze 0.1.0-90df29b9), ověřeno živě na PC i v rozměru telefonu**. `rodina`, `rodina přejít`, `rodina aktualizovat`, `rodina automatika` (en `family`, de `familie`); CLI přepíše soubory ve složce výstupu; strojový řádek stavu. **Zadání:** **Totéž textem** | Příkazy pro přehled rodiny, přechod a aktualizaci (cs/en/de), CLI přepíše soubory ve složce výstupu; stav rodiny v protokolu. | P1 |

Stav R26 k 26. 12.: zkouška `cad-w26-rodina` (PC i telefon) je v bráně `e2e/ci-seznam.txt`. Meze prohlížeče: Safari, Firefox a telefon soubor na disku přepsat nedovolí – tam „Aktualizovat vše“ stáhne nové soubory. PDF/DXF samostatného 2D náčrtu se do stavu souborů nezapisují.

Souvisí: N19-16 (automatické kótování rotačního dílu), N19-19a (technické podmínky), N22-08 (list sestavy), N20-10 (asociativita listů).

### 6.11 Staré testy – co se musí znovu projet (majitel: „chybí tam ty staré testy“)

V rychlém režimu kola 19 běžela jen část testů. Od vlny 24 navíc několik závěrečných kroků stop nikdy nedoběhlo. Vše níže se pouští na **jednom buildu aktuální verze**, výsledky do tabulky v `PREDANI-CAD.md` (test → prošel / spadl / přeskočen + důvod). Nic se nesmí vypínat ani přeskakovat, aby bylo zeleno.

1. **Celý vitest 2×** (790 souborů, 8 822 testů) – druhý průchod kvůli nestálým testům.
2. **Všechna e2e** (`website/e2e/*.cjs`, 100+ skriptů), ne jen `cad-cli` a `cad-w25-gui`: `cad-w24*` (vlna 24 kola r3–r11, ux, live), `cad-w25*`, `cad-agent-drawing`, `cad-w12-parts`, `cad-w7-drawing`, `cad-w13-ui`, `cad-engine-parity`, sdílení (`share*`), živá relace `cad-w24r5-live*` (3 prohlížeče), mobil.
3. **Akceptace** `scripts/cad-acceptance.mjs` (GitHub `acceptance`) a test dokumentace (ukázky v návodu se opravdu spouštějí).
4. **Parita web × CLI** a zlaté snímky korpusu výkresů a exportů; přehrání sad `xv` (STEP koule/kužel/torus, pružina, šnekové soukolí).
5. **Rejstříky vlny 24** (QA3 293, W24 464, TEXT/GUI 261 řádků „uzavřeno“): namátkově 10 % přehrát, zda uzavření drží po kolech 16–19.
6. **Nedoběhlé závěry stop** (v seznamu úkolů zůstaly rozdělané): int4 a int5 (e2e všech skriptů + konečný vitest), k9 (sedlo/osazení/obrys/okna), k12, K13 (L9 klíče epochy, L3 panely, OPP-1…14 bezpečnost živé relace, live-opp store.php a prohlížeč), vr/vr2 (R8 šikmá díra/kužel, tolerance R9–R11, R18), x3a (Coonsova záplata, G0 výplň), ux2 (U1, U7, U12 značka svaru), o/p (R19 zpětné čtení, R18 závorky, R21/R20, panel Kontrola podle předlohy), qr7, závity M100 + vlastní, strukturovaná tolerance C8, audit R9–R11 + brána exportu, GUI nabídka uložení. U každého ověřit proti kódu: hotovo (odškrtnout) / zbývá (převést do stopy vlny 26).
7. **Přejímací testy agentů** P0–01 … P1–06 (kolo 19), M1 (24 bodů, M26-06), AG1-01…19.
8. **Syntetická A/B a regrese z balíků agentů 3–6** (STEP A/B/33/34, šikmé otvory R2, řešič 30/104 kroků, šrafa po zrcadlení, zóny rámečku) – převést na trvalé testy v repu se syntetickými daty.
9. **Brána výkonu** (kap. 5) včetně `cad-perf-orbit` 300 dílů.
10. **Ostrý web**: po každém nasazení kouřový test na `www.mnastrojarna.cz/cad` (verze, `?ping`, otevření ukázky, krátký odkaz + QR, živá relace, odeslání zkušebního hlášení `test.synthetic` → M26-09).

### 6.12 Pluginy MNCADu do Claude, ChatGPT a Gemini (požadavek majitele 21. 12. 2026)

Cíl: uživatel si MNCAD přidá do svého AI asistenta jedním klikem nebo jedním příkazem a pak jen napíše „nakresli v MNCADu…“. Žádné ruční stahování kitu, kopírování návodů ani zipů.

**Co už existuje:** balík `mncad` na npm (CLI + MCP server `mncad mcp`), kit pro agenty ve `website/public/cad/agent-kit/` (claude, chatgpt, codex: návody, háky, skill), `llms.txt`, `schema-pro-ai.md`. Chybí zabalení do podoby, kterou obchody a aplikace asistentů umějí nainstalovat.

**Zásadní rozdíl dvou cest:**
- **Místní plugin** (asistent běží na počítači uživatele nebo ve vlastním sandboxu a spustí `npx mncad`): výpočet běží u uživatele, nic nestojí, jde hned. Hodí se pro Claude Code, Claude Desktop, Codex, Gemini CLI.
- **Vzdálený plugin** (asistent v prohlížeči nebo mobilu volá náš server přes internet): potřebuje veřejný server MCP/HTTPS, který umí počítat geometrii. To Hosting90 ani Supabase Edge Functions neumějí → vyžaduje výpočetní server (C2) nebo lehkou variantu bez geometrie. Hodí se pro ChatGPT (aplikace/konektory), claude.ai v prohlížeči, Gemini v prohlížeči.

| ID | Co | Jak | Hotovo, když | Priorita |
|---|---|---|---|---|
| PL26-01 | ✅ **27. 12.: zkouška instalace je v CI** (`mncad-pluginy-test.yml`, `website/scripts/cad-plugins-smoke.mjs`), přibyl druhý plugin `mncad-online`. Dřívější stav: ✅ hotovo 26. 12. (chybí test instalace v CI) – **Plugin pro Claude Code** | Zabalit kit jako plugin (manifest, skill „mncad“, háky Stop/zakázka, MCP server `npx -y mncad mcp`, příkazy `/mncad-start`, `/mncad-predat`). Vlastní marketplace v repu (`.claude-plugin/marketplace.json`), instalace jedním příkazem. | Čistý počítač: přidat marketplace → nainstalovat plugin → „nakresli desku 100×60×10 s dírou Ø8 a udělej výkres“ → HOTOVO s odkazem a QR, háky aktivní. E2e test instalace v CI. | **P1** |
| PL26-02 | 🟡 **27. 12.: rozbalení a manifest balíčku prošly nástrojem `mcpb`**; chybí podpis (certifikát majitele) a zkouška v aplikaci. Dřívější stav: 🟡 **Částečně nasazeno 26. 12. (18e9bed8)**: balíček ke stažení je na webu; chybí podpis a zkouška v Claude Desktop. **Rozšíření pro Claude Desktop** | Balíček rozšíření pro Desktop (místní MCP server z npm, bez ručního JSON). Podepsaný, s ikonou a popisem; později žádost o zařazení do adresáře rozšíření. | Dvojklik → nainstalováno → nástroje MNCADu v chatu, stejný příklad projde. | P1 |
| PL26-03 | ✅ **27. 12.: instalace ověřena v Codexu 0.180** (oba pluginy z tržiště); rozhovor s modelem ne. Dřívější stav: **[Stav 26. 12.: hotovo, v aplikaci Codex nezkoušeno]** **Codex a ChatGPT místně** | Codex: `AGENTS-mncad.md` + skill + MCP v konfiguraci, instalační příkaz `npx mncad kit install codex`. ChatGPT agent / sandbox: návod „nainstaluj `mncad` z npm“ + jeden soubor s pravidly (dnes to agenti dělají ručně ze zipu). | `npx mncad kit install <claude|codex|gemini>` nastaví vše a vypíše kontrolu. | P1 |
| PL26-04 | ✅ **27. 12.: rozšíření i spojení ověřeno v Gemini CLI 0.74**; rozhovor s modelem ne, Antigravity ne. Dřívější stav: **[Stav 26. 12.: hotovo, v aplikaci Gemini nezkoušeno]** **Gemini CLI** | Rozšíření pro Gemini CLI (manifest s MCP serverem `npx -y mncad mcp` + kontextový soubor s pravidly). Doplnit složku `agent-kit/gemini`. | Stejný příklad projde v Gemini CLI. | P2 |
| PL26-05 | **[Stav 26. 12.: hotovo (`mcp-extra.test.ts`)]** **Sjednocený MCP server** | Aby všechny pluginy dělaly totéž: MCP nástroje pokrývají celou zakázku (start, zadání, run, výkres auto, kontrola, předat, sdílet + QR, odpověď, report, **live** – M26-01). Popisy nástrojů krátké a jednoznačné, výstupy strukturované. Pravidla (R23, R24, zákaz obcházení) vynucuje server, ne text návodu. | Test: tentýž scénář přes MCP v Claude, Codexu a Gemini dá stejný protokol. | **P1** (základ pro vše ostatní) |
| PL26-06 | 🟢 **27. 12.: hotovo ve větvi `claude/w27-mcp`, čeká na sloučení a na zapnutí majitelem** (`supabase-cad/MCP-NASAZENI.md`). Nástrojů je 8, server pravdivě hlásí, že model nepočítá. Na ostré adrese nezkoušeno. Původní zadání: **[Pokyn majitele 26. 12.: DALŠÍ V POŘADÍ, hned jak bude rozdělaná práce hotová, nasazená a vyzkoušená.]** **Vzdálený MCP – lehká varianta** | Veřejný MCP server bez geometrie (např. Supabase Edge Function): dokumentace a tahák, kontrola zápisu skriptu, stav zakázky, sdílené odkazy, hlášení. Geometrii dál počítá uživatel v prohlížeči: server vrátí odkaz „otevřít a přepočítat v MNCADu“ se skriptem. | claude.ai i ChatGPT (konektor) umí připravit skript a vrátit odkaz, který se v prohlížeči sám přepočítá a zobrazí. | P2 |
| PL26-09 | **Texty o datech zpřesněné 27. 12.:** server skript čte při kontrole a ukládá jen zašifrovanou kopii na webhostingu (`cad/share/store.php`), ne v Supabase; odkaz platí 10 dní, výsledek platnost neprodlouží, soubory maže úklid při dalším použití úložiště (`php.test.ts`). Bucket `cad-share` z `supabase/migrations/20261103120000` web nepoužívá a jeho úklid přes `delete from storage.objects` soubory nesmaže: před případným zapnutím přepsat na Storage API jako `cad_cloud_private.sweep`. 🟢 **27. 12.: hotovo ve větvi, čeká na zapnutí.** `/mcp` předává `website/public/mcp-predani/index.php` (jen pevná adresa). Podklady pro katalog ChatGPT jsou v `agent-kit/online/plugin.json`; žádost se nepodává bez souhlasu majitele, chybí video a ověření firmy. Původní zadání: **Upřesnění PL26-06 (majitel 26. 12.)** | Adresa MCP je na vlastní doméně `www.mnastrojarna.cz` (např. `/mcp`); web požadavek jen předá do Supabase CADového projektu (`qoquknfrhhahlmwznvff`), nikdy do projektu firemního systému. Stejný server používá plugin pro Claude Code i pro ChatGPT; plugin do GPT chce majitel veřejně představit. Každá chyba nástroje, předání i serveru se sama zapíše do fronty hlášení v Supabase (`cad_agent_submit_report`, bez tajemství a kontaktů) a opraví ji čtvrteční úloha. Prověřit: průchod dlouhých odpovědí přes PHP 5.6 / nginx, limity Edge Function, požadavky adresářů OpenAI a Anthropic (ověření domény, zásady soukromí, přihlášení), ochrana proti zneužití. Podání žádosti do adresáře až po souhlasu majitele s textem a obrázky. | Z Claude Code i ChatGPT přes adresu na mnastrojarna.cz: dotaz → skript → odkaz, který se v prohlížeči přepočítá; uměle vyvolaná chyba je do minuty ve frontě. | **P1, další v pořadí** |
| PL26-07 | **Vzdálený MCP – plná varianta** | Server s nativním výpočtem (C2): asistent v prohlížeči nebo mobilu vymodeluje, udělá výkres a vrátí PDF/STEP a odkaz. Přihlášení (OAuth), limity, mazání dat. Až potom žádost o zařazení do adresáře aplikací ChatGPT a konektorů Claude; Gemini podle toho, co bude v té době nabízet. | Jen po rozhodnutí o serveru (brána 2.3) a souhlasu s náklady. | P3 (závisí na C2) |
| PL26-08 | ✅ **27. 12.: vzdálený server je na stránce, se stavem naživo; Codex a Gemini ověřené instalací.** Dřívější stav: ✅ **Nasazeno 26. 12. (18e9bed8)**, stav `CAD-W26-VZHLED.md`; v samotném Codexu a Gemini zatím nevyzkoušeno. **Viditelnost a údržba** | Stránka „MNCAD pro AI asistenty“ na webu (tlačítka instalace pro každý asistent, QR), odkazy v `llms.txt` a README na npm. Verze pluginů = verze `mncad` (vydává stejný krok jako npm). Test instalace každého pluginu v CI při vydání. | Po vydání nové verze se pluginy aktualizují samy nebo jedním příkazem; stránka ukazuje aktuální verzi. | P2 |

**Poznámka k ověření:** pravidla obchodů a formáty pluginů (Claude, ChatGPT, Gemini) se rychle mění. Před implementací každého bodu ověřit aktuální dokumentaci výrobce; podle ní upravit formát manifestu a postup zařazení do adresáře. Zveřejnění v cizím obchodě je krok navenek → vždy se souhlasem majitele (účet, název, popis, podmínky).

### 6.12a Rozviny složitých tvarů pro klempíře (požadavek majitele 26. 12. 2026)

Zadání majitele: „rozviny mega složitých tvarů, abych viděl, jak má vypadat plech“ – váza, koule, trychtýř, stáčení podle osy
a průměrů. Dnešní karta Plech rozvine jen díl z rovin a ohybů. Pracuje se na větvi `claude/w27-rozviny`, stav v `CAD-W27-ROZVINY.md`.

| ID | Co | Hotovo, když | Priorita |
|---|---|---|---|
| RZ27-01 | **[26. 12.: ✅ nasazeno (0.1.0-b68f093a), živě ověřeno PC i telefon]** **Přesné rozviny stáčených tvarů:** válec i šikmo seříznutý, kužel a komolý kužel, trychtýř (kužel + hrdlo), šikmý a výstředný kužel. | Rozvin se shoduje s výpočtem; po zpětném stočení sedí délky hran a výška. | P1 |
| RZ27-02 | **[26. 12.: ✅ nasazeno (0.1.0-b68f093a), živě ověřeno PC i telefon]** **Přechodové a potrubní kusy:** čtverec/obdélník na kruh (i výstředný), obecný přechod mezi dvěma profily, segmentové koleno, odbočka a průnik trubek (rozvin trubky i otvor v ní), kalhotový kus. | Každý kus má svůj rozvin; hrany, které se svařují, mají stejnou délku. | P1 |
| RZ27-03 | **[26. 12.: ✅ nasazeno (0.1.0-b68f093a), živě ověřeno PC i telefon]** **Tvary zakřivené dvěma směry (koule, váza, zvon, libovolný profil kolem osy):** nejdou rozvinout přesně, proto volba: svislé dílky (melounové), vodorovné pásy z kuželů, nebo kruhový přístřih na kovotlačení. Počet dílků zadá člověk nebo ho program navrhne z povolené odchylky. | Program vždy napíše největší odchylku od tvaru v mm; víc dílků = menší odchylka. | P1 |
| RZ27-04 | **[26. 12.: ✅ nasazeno (0.1.0-b68f093a), živě ověřeno PC i telefon]** **Rozvin libovolné plochy modelu** (i načtený STEP): klik na plochy → rozvin. Stočitelná plocha přesně, ostatní přibližně s barevnou mapou, kde se plech natáhne a kde zmáčkne, v %. | Válcová a kuželová plocha přesně; koule nikdy nevypadá jako přesná. | P1 |
| RZ27-05 | **[26. 12.: ✅ nasazeno (0.1.0-b68f093a), živě ověřeno PC i telefon]** **Zadání tvaru podle osy a průměrů:** tabulka výška × průměr (nebo profil ze skici), rovné nebo plynulé spojení → 3D tvar + rozvin. | Váza z pěti průměrů bez kreslení skici. | P1 |
| RZ27-06 | **[26. 12.: ✅ nasazeno (0.1.0-b68f093a), živě ověřeno PC i telefon]** **Podklad pro dílnu:** tloušťka a neutrální osa, rozměr vnější/vnitřní/střední, místo a druh švu (natupo, přeplátování, zámek) s přídavkem, čáry stáčení a ohybů s čísly, popis dílků, poloměry pro zakružovačku. Výstup DXF, SVG, PDF 1:1 (i na více listů se značkami) a výkres s kótami. | Vytištěné 1:1 a stočené z papíru sedí; DXF má správné hladiny. | P1 |
| RZ27-07 | **[26. 12.: ✅ nasazeno (0.1.0-b68f093a), živě ověřeno PC i telefon]** **Ovládání:** průvodce s obrázky tvarů v kartě Plech (PC i telefon), textové příkazy pro agenty, 3D náhled a rozvin vedle sebe, plynulé stočení posuvníkem. Upozornění, když se rozvin nevejde na tabuli, a návrh dělení. | Každý tvar zvládne klikáním člověk i textem agent; chyby se hlásí samy. | P1 |

### 6.12b Ukázkové modely, které ukážou, co CAD umí (požadavek majitele 26. 12. 2026)

Majitel: dnešní ukázky „vypadají, jako když se to učil kreslit prvák“. Větev `claude/w27-ukazky`, stav `CAD-W27-UKAZKY.md`.

| ID | Co | Hotovo, když | Priorita |
|---|---|---|---|
| UK27-01 | **[27. 12.: hotovo na větvi `claude/w27-ukazky-2`, zveřejnění čeká na souhlas majitele]** **Složitý postupový nástroj:** pás plechu a aspoň 10 skutečných kroků (hledáček, děrování, nástřih, tažení, kalibrace, lem a závit, ražení, ohyby, boční střih klínem, oddělení), stojánek, sloupky, pružiny, šrouby, kolíky. Pohyb zdvihu s kontrolou kolizí, kusovník, výkres sestavy s pozicemi. | Z pásu je vidět vznik dílu krok po kroku; nástroj se otevře a zavře bez skutečné kolize. | P1 |
| UK27-02 | **[27. 12.: hotovo na větvi `claude/w27-ukazky-2`, zveřejnění čeká na souhlas majitele]** **Svařenec** místo jednoduchého úhelníku: svary viditelné v modelu a značky na výkrese. | Housenky svarů jsou vidět na první pohled. | P1 |
| UK27-03 | **[27. 12.: hotovo na větvi `claude/w27-ukazky-2`, zveřejnění čeká na souhlas majitele]** **Hřídel jako z převodovky:** osazení, zápichy, drážky pro pera, závit, drážkování nebo ozubení, čepy s tolerancí a drsností, výkres. | Nástrojař v ní vidí skutečný díl. | P1 |
| UK27-04 | **[27. 12.: plechový díl hotový na větvi `claude/w27-ukazky-2`; chybí ukázka složitého rozvinu]** **Plechový díl** s ohyby, žaluziemi, prolisy, lemy a rozvinem; po dokončení RZ27 i ukázka složitého rozvinu (přechod čtverec na kruh, váza). | Model i rozvin na jeden klik. | P1 |
| UK27-05 | **[27. 12.: hotovo na větvi `claude/w27-ukazky-2`, zveřejnění čeká na souhlas majitele]** **Další složitá sestava** (převodovka s ozubením, ložisky a skříní, s pohybem). Slabé ukázky nahradit nebo vylepšit, přechodový kus zůstává. | Každá ukázka předvádí jinou schopnost. | P1 |
| UK27-06 | **[27. 12.: hotovo na větvi `claude/w27-ukazky-2`, zveřejnění čeká na souhlas majitele]** **Jednotný vzhled a rychlost:** stejný styl náhledů, u každé ukázky krátce, co předvádí; velké ukázky se stahují až po kliknutí a otevřou se rychle i na telefonu. | Úvodní stránka se nezpomalí; ukázky mají zkoušku otevření PC i telefon. | P1 |

### 6.12c Práce s 3D tvary, lišta a cesta do sestavy (požadavek majitele 26. 12. 2026, celé PŘED serverem MCP)

Majitel: „Chybí tam práce s 3D prvky. Dramaticky.“ Vzor chování: ZW3D. Tvary na větvi `claude/w27-tvary` (`CAD-W27-TVARY.md`),
lišta a sestava na větvi `claude/w27-lista`.

| ID | Co | Hotovo, když | Priorita |
|---|---|---|---|
| TV27-01 | **[26. 12.: ✅ nasazeno (0.1.0-bc80546a), živě ověřeno PC i telefon]** **Primitiva s N hranami:** N-boký hranol (rozměr přes plochy / přes rohy / strana), N-boký jehlan i komolý, případně klín a prstenec (torus). Šestihran jako výchozí (hlava šroubu). | Tvar vznikne na jeden klik z Primitiv, N jde změnit; textem, STEP i výkres v pořádku. | P1 |
| TV27-02 | **[26. 12.: ✅ nasazeno (0.1.0-bc80546a), živě ověřeno PC i telefon]** **Vložit další díl do otevřeného dílu jako těleso** (z otevřené karty, ze souboru, z knihovny), bez zakládání sestavy. | Dva díly v jednom souboru na pár kliknutí. | P1 |
| TV27-03 | **[26. 12.: ✅ nasazeno (0.1.0-bc80546a), živě ověřeno PC i telefon]** **Umístit těleso k tělesu jako vazbou:** plocha na plochu, osa do osy, odsazení, otočení, tažením i číslem. | Čep sedne do díry dvěma kliknutími; po změně rozměru sedí dál. | P1 |
| TV27-04 | **[26. 12.: ✅ nasazeno (0.1.0-bc80546a), živě ověřeno PC i telefon]** **Sloučit / odečíst / průnik** s živým náhledem, jasným označením „co zůstane“ a „čím“, volba ponechat nástroj, vůle. | Člověk bez návodu odečte jeden díl od druhého. | P1 |
| TV27-05 | **[26. 12.: ✅ nasazeno (0.1.0-bc80546a), živě ověřeno PC i telefon]** **Pole, zrcadlení, kopie, přesun, otočení, měřítko hotových těles i prvků** s táhly a počtem přímo v modelu, náhled před potvrzením, vynechání kusu klikem. | Klik na objekt → nabídka toho, co s ním jde dělat; vše i na telefonu. | P1 |
| TV27-06 | **[26. 12.: ✅ nasazeno (0.1.0-bc80546a), živě ověřeno PC i telefon]** **Viditelnost:** vlastní skupina nebo karta pro práci s tělesy a seznam těles, aby se funkce daly najít. | Porovnání se ZW3D: tabulka funkcí, chybějící doplněné nebo v plánu. | P1 |
| LI27-01 | **[26. 12.: ✅ nasazeno (0.1.0-3df1ba95), živě ověřeno PC i telefon]** **Lišta:** ikony stejně velké nebo větší, výrazně menší prázdné mezery, aby se na počítači nemuselo posouvat. | Karty Tvorba a Sestava se na běžné šířce vejdou, nebo je skryté minimum. | P1 |
| LI27-02 | **[26. 12.: ✅ nasazeno (0.1.0-3df1ba95), živě ověřeno PC i telefon]** **Nová sestava tam, kde ji člověk hledá:** nabídka Soubor, tlačítko „+“ u karet, horní lišta. | Všude vedle nového dílu a 2D výkresu. | P1 |
| LI27-03 | **[26. 12.: ✅ nasazeno (0.1.0-3df1ba95), živě ověřeno PC i telefon]** **„Vložit do sestavy“ z dílu:** jasné tlačítko v pásu, v nabídce Soubor a u karty dílu; nabídne novou sestavu nebo otevřenou. | Hotová kostka je v sestavě dvěma kliknutími, i na telefonu. | P1 |

### 6.12d Okna, kostka pohledů, vizuální lišta a výběr (požadavek majitele 26. 12. 2026, PŘED serverem MCP)

Majitel: „Horní menu jsi vylepšil. Teď potřebuju UI a UX všech ostatních oken. Zaměř se na to.“ Větev `claude/w27-okna`, stav `CAD-W27-OKNA.md`.

| ID | Co | Hotovo, když | Priorita |
|---|---|---|---|
| OK27-01 | **[27. 12.: ✅ nasazeno (0.1.0-172e0e12), brána 20/20]** **Okno příkazu vlevo:** Vysunout, Tažení a všechny další se otevřou vlevo hned vedle stromu historie (dnes vpravo). Jde přesunout, místo si pamatuje. | Všechny příkazy stejně, nezakrývá strom ani kostku. | P1 |
| OK27-02 | **[27. 12.: ✅ nasazeno (0.1.0-172e0e12), brána 20/20]** **Nový vzhled všech oken:** formuláře příkazů, měření, údaje o ploše, hmotnost, kolize, řez, proměnné, nastavení, export, knihovna, dotazy. Jednotné, přehledné, velké ikony, málo textu, hlavní volby nahoře, zbytek rozbalit. | Seznam všech oken se snímkem před a po; stejné na PC i telefonu. | P1 |
| OK27-03 | **[27. 12.: ✅ nasazeno (0.1.0-172e0e12), brána 20/20]** **Kostka pohledů:** klik i na hrany, rohy a sousední strany; i při pohledu shora jde jedním klikem na pravý, levý, přední; šipky pro otočení o 90° a pootočení v rovině. | Z každého pohledu se jde na sousední jedním klikem. | P1 |
| OK27-04 | **[27. 12.: ✅ nasazeno (0.1.0-172e0e12), brána 20/20]** **Vizuální lišta uprostřed nahoře pod pásem:** barva dílu a plochy, styl zobrazení, řez, průhlednost, skrýt/ukázat, přizpůsobit, filtr výběru. | Na jeden klik, nezakrývá model, na telefonu se sbalí. | P1 |
| OK27-05 | **[27. 12.: ✅ nasazeno (0.1.0-172e0e12), brána 20/20]** **Výběr polem:** tažením vybrat vše, co odpovídá filtru (plochy, hrany, prvky, tělesa, komponenty), s počtem vybraných. | Klik do prázdna a tažení funguje pro každý filtr; ověřeno, ne předpoklad. | P1 |
| OK27-06 | **[27. 12.: ✅ nasazeno (0.1.0-172e0e12), brána 20/20]** **Měření nemění filtr natrvalo:** volba hrany platí jen pro měření, po něm se filtr vrátí na výchozí podle druhu dokumentu (díl → díl, sestava → komponenta, výkres a skica → bod/hrana). Zámek „držet trvale“ pro toho, kdo chce. | Po každém příkazu je filtr tam, kde byl; se zámkem zůstane. | P1 |
| OK27-07 | **[27. 12.: hotovo ve větvi claude/w27-oznameni, čeká na sloučení]** **Jeden zásobník průběhů a oznámení** ve 3D, výkresu i 2D: export, uložení, cloud, otevírání, výpočet, hlášky a otázky pod sebou vpravo dole. Víc než tři úlohy se sbalí do „Běží 5 úloh“. | Nikdy přes sebe, přes kostku, okna ani přiblížení; na telefonu nejvýš třetina výšky. Zkouška `cad-w27-oznameni`. | P1 |
| OK27-08 | **[27. 12.: hotovo ve větvi claude/w27-oznameni, čeká na sloučení]** **Víc exportů najednou:** druhý a třetí export počká ve frontě, žádný jiného nezruší ani nepřepíše. Každý řádek má procenta, čas, Zrušit a po konci Otevřít / Uložit znovu; chyba zůstane do zavření. | Tři exporty za sebou ve 3D, výkresu i 2D zapíšou tři soubory. | P1 |
| OK27-09 | **[27. 12.: hotovo ve větvi claude/w27-oznameni, čeká na sloučení]** **Otázky do téhož zásobníku** (uložení sestavy, odlehčení), nejvýš jedna najednou; odpovědi i průběh pod ní jsou vidět bez posouvání. | Otázka nezakryje běžící export na PC ani na telefonu. | P1 |
| OK27-10 | **[27. 12.: hotovo ve větvi claude/w27-oznameni, čeká na sloučení]** **Pruh sdíleného dokumentu** je jeden nízký řádek s „Podrobnosti“; dlouhý seznam importů se v nich zalamuje. | Kostka, pás ani strom nejsou pod pruhem, nic nepřetéká. | P1 |

### 6.12e Ostrý obraz a práce s 2D výkresem DWG/DXF (požadavek majitele 26. 12. 2026, PŘED serverem MCP)

Majitel: „Když otáčím dílem, díl se rozostřuje. Díl musí zůstat ostrý.“ „2D výkres, DWG nebo DXF, nemám možnost jednoduše změřit nebo okótovat, chybí tlačítka přiblížit, oddálit. Když nesedí kóty (měřítko), nejde to upravit, ani když je jiné měřítko v jedné a druhé ose. Nejde to pořádně vyexportovat jako PDF. Dostatečně UI, UX tomu chybí tlačítka.“ Větev `claude/w27-2d`, stav `CAD-W27-2D.md`.

| ID | Co | Hotovo, když | Priorita |
|---|---|---|---|
| DD27-01 | **[26. 12.: ✅ nasazeno (0.1.0-3df1ba95), živě ověřeno PC i telefon]** **Díl při otáčení nikdy neztratí ostrost:** plné rozlišení za každého pohybu, i u velkých sestav a na telefonu. | Měřeno: rozlišení při pohybu = v klidu; zapsané snímky/s. | P1 |
| DD27-02 | **[27. 12.: ✅ nasazeno (0.1.0-db4289f8), živě ověřeno PC i telefon]** **2D výkres ostrý vždy:** překreslí se sám při přiblížení, posunu i změně okna, čáry i texty. | Snímky při 1×, 10× a 100× přiblížení, i při pohybu. | P1 |
| DD27-03 | **[27. 12.: ✅ nasazeno (0.1.0-db4289f8), živě ověřeno PC i telefon]** **Viditelná tlačítka v 2D:** přiblížit, oddálit, přizpůsobit, lupa oknem, posun; na PC i telefonu. | Bez kolečka myši jde celý výkres prohlédnout. | P1 |
| DD27-04 | **[27. 12.: ✅ nasazeno (0.1.0-db4289f8), živě ověřeno PC i telefon]** **Změřit a okótovat jedním klikem:** velká tlačítka Změřit a Kóta; přichytávání na konec, střed, průsečík, kružnici; délka, vodorovně, svisle, úhel, Ø, R, plocha. | Nováček okótuje obdélník s dírou bez návodu. | P1 |
| DD27-05 | **[27. 12.: ✅ nasazeno (0.1.0-db4289f8), živě ověřeno PC i telefon]** **Měřítko podle známé míry:** klik na dva body nebo kótu, napíšu správnou míru a výkres se srovná; zvlášť osa X a Y; volba celý výkres / výběr; kóty ukazují správně. | Výkres s chybným měřítkem v jedné i ve dvou osách sedí po dvou krocích; jde vrátit. | P1 |
| DD27-06 | **[27. 12.: ✅ nasazeno (0.1.0-db4289f8), živě ověřeno PC i telefon]** **PDF a další výstupy ze souboru DWG/DXF:** viditelné tlačítko PDF s náhledem, formát, měřítko, na výšku/šířku, celé nebo oknem; soubor je v kartách a v pruhu jako u dílu. | Import → PDF do tří kliků, správné měřítko ověřené zpětným čtením. | P1 |
| DD27-07 | **[27. 12.: ✅ nasazeno (0.1.0-db4289f8), živě ověřeno PC i telefon]** **Pás 2D jako u dílu:** velké ikony stylu B, skupiny Zobrazit, Změřit, Kóty, Kreslit, Upravit, Měřítko, Vrstvy, Výstup. | Praktické úlohy z dílny projité klikáním na PC i telefonu. | P1 |
| DD27-08 | **[27. 12.: ✅ nasazeno (0.1.0-db4289f8), živě ověřeno PC i telefon]** **Analýza, co ve 2D chybí:** porovnat s běžnými 2D programy (AutoCAD LT, DraftSight, LibreCAD, 2D část ZW3D) prvek po prvku: umíme a je vidět / umíme a je schované / neumíme. Výsledek jde rovnou do seznamu prací, ne do šuplíku. | Úplná tabulka v `CAD-W27-2D-ANALYZA.md` s prioritou a stavem každé řádky. | P1 |
| DD27-09 | **[27. 12.: ✅ nasazeno (0.1.0-db4289f8), živě ověřeno PC i telefon]** **DWG stejně dobře jako DXF** (majitel: „práce s DWG taky nefunguje“): otevření, měření, úpravy, uložení. **Soubor a převody na jednom místě:** nabídka Soubor pro 2D: Otevřít, Uložit, Uložit jako, **Převést** DWG ↔ DXF, do PDF, SVG, PNG; více souborů najednou; volba verze DWG/DXF. | Každý směr ověřen zpětným čtením (počty prvků, rozměry, vrstvy, texty); co formát neunese, program řekne předem. | P1 |
| DD27-10 | **[27. 12.: ✅ nasazeno (0.1.0-db4289f8), živě ověřeno PC i telefon]** **Výkres jako skica do 3D:** „Použít jako skicu“ z celého výkresu nebo výběru: výběr pohledu, vynechat rámeček, kóty a texty, spojit volné konce, zavřít obrysy, měřítko a počátek, rovina; pak rovnou Vysunout / Rotovat. Do nového i otevřeného dílu. | DXF desky s dírami → 3D díl klikáním do minuty, rozměry sedí. | P1 |
| DD27-11 | **[27. 12.: ✅ nasazeno (0.1.0-db4289f8), živě ověřeno PC i telefon]** **Doplnění chybějících prvků podle analýzy** (všechno P1 a P2 z DD27-08): kreslení, úpravy, bloky, šrafy, vrstvy, tabulky, texty, značky, výběr podle vlastností, čištění výkresu, tisk. | V analýze nezůstane otevřená řádka P1/P2 bez důvodu. | P1 |
| DD27-12 | **[27. 12.: ✅ nasazeno (0.1.0-db4289f8), živě ověřeno PC i telefon]** **Stejně pro lidi i agenty:** co jde klikem, jde i textem a z příkazové řádky (a potom přes server MCP). Dokumentace, tahák a nápověda cs/en/de vždy ve stejném kroku. | Test: každé tlačítko 2D má příkaz a řádek v návodu. | P1 |
| DD27-13 | **[27. 12.: HOTOVO na větvi, čeká na sloučení]** **Tolerance u kóty ve 2D stejně jako ve výkresu z modelu (VM27-06):** ±, +/−, −/−, +/+, 0/−, +/0, uložení H7 i H7/g6 a meze; čárka, tečka i vzorec v poli. Okno z tlačítka, z nabídky i dvojklikem na kótu, stejně textem a z příkazové řádky (`2d tolerance-kóty`, čtení `vypsat`). Platí pro nakreslenou kótu i pro kótu z otevřeného DXF a DWG, i když má toleranci napsanou jen v textu. | Všechny tvary klikem na počítači i telefonu; po uložení do DXF (R12 až R2018) a DWG a znovu otevření stejná hodnota i znaménka; v PDF jako text. Dvouřádkové úchylky a meze stojí celé nad čarou ve všech polohách kóty (test průniku), minus je na výkresu typografické „−“; na telefonu jsou obě pole vidět bez posouvání a okno otevře i dvojí klepnutí. | P1 |
| DD27-14 | **[27. 12.: HOTOVO na větvi, čeká na sloučení]** **DWG a DXF bez okna programu:** `--open vykres.dwg`, `otevřít "vykres.dwg"` ze složky `--files`, `2d import "vykres.dwg"` bez base64, `mncad start --open` a MCP `start` / `run` otevřou DWG i DXF jako 2D výkres. Obrys do dílu na výslovné přání: `otevřít "obrys.dxf" jako skicu`; `skica import` beze změny. | Skutečné CLI: zápis DWG a DXF, otevření všemi cestami, stejná tolerance; původ zůstává import. | P1 |

### 6.12g Výkres z 3D modelu: všechno nastavitelné a po ruce (požadavek majitele 26. 12. 2026, PŘED serverem MCP)

Majitel: „Zaměř se i na tvorbu výkresu z modelu: promítnout šikovný pohled pod úhlem, měřítko, ISO, nárys, bokorys, půdorys, promítnutí, řez, detail, dokótovat detail, vše zpětně označovat automaticky. ISO pohled: z jaké strany, jak ho otočit. Tolerance ± i − − a + +, znaménka, háčky, drsnosti. Strašně moc věcí se tam nastavuje a je potřeba, aby to všechno šlo. Znovu to analyzuj.“ Větev `claude/w27-vykresy`, analýza `CAD-W27-VYKRES-ANALYZA.md`.

| ID | Co | Hotovo, když | Priorita |
|---|---|---|---|
| VM27-01 | **Analýza:** co všechno se na dílenském výkresu nastavuje (ISO 128, 129, 1101, 21920/1302, 286, 2553, 13715, 7200; proti ZW3D, SolidWorks, Inventor): umíme a je vidět / umíme a je schované / neumíme. | Úplná tabulka, každá řádka P1/P2 má výsledek. **HOTOVO:** [CAD-W27-VYKRES-ANALYZA.md](CAD-W27-VYKRES-ANALYZA.md) | P1 |
| VM27-02 | **Pohledy:** nárys, bokorys zleva i zprava, půdorys, zespodu, zezadu, ISO; promítnutý tažením z jiného pohledu; pomocný pohled kolmo na šikmou plochu; částečný, přerušený; metoda 1 / 3. | Každý klikem i textem, na PC i telefonu. **HOTOVO** | P1 |
| VM27-03 | **ISO pohled:** výběr ze čtyř a více natočení, vlastní natočení podle 3D okna, otočení na listu, styl (hrany, stínovaný, skryté hrany), vlastní měřítko. | Náhled před vložením. **HOTOVO:** náhled je obrázek natočení a hned vložený pohled na listu | P1 |
| VM27-04 | **Řez a detail:** celý, poloviční, lomený, rotovaný, částečný (vytržení); detail kruhem i oknem s vlastním měřítkem; **okótovat detail i řez**. Označení (A–A, B 2:1, šipky, písmena) se dělá samo a drží při každé změně, bez kolize písmen. | Přidání, smazání i přesun pohledu označení opraví. **HOTOVO** | P1 |
| VM27-05 | **Měřítko:** listu i pohledu, normalizovaná řada, vlastní, automatické; zapsané v razítku a u pohledu. | Změna přepočte vzhled, míry ne. **HOTOVO** | P1 |
| VM27-06 | **Tolerance kóty se znaménky:** ±, horní/dolní (+/−, +/+, −/−, 0/−), uložení H7/g6 s úchylkami, meze, teoretický, pomocný, kontrolní rozměr, počet míst. Znaménko přepínačem, ne psaním. | Všechny kombinace klikem, kontrola horní > dolní, správně v PDF, DXF a DWG. **HOTOVO:** zpětné čtení PDF, DXF i DWG ve zkoušce | P1 |
| VM27-07 | **Drsnost (háčky), geometrické tolerance, základny, svary, stav hran, texty s odkazem:** vkládání klikem na čáru nebo kótu, paleta s obrázky, souhrnná drsnost nad razítkem. | Každá značka podle normy, drží se modelu. **HOTOVO** | P1 |
| VM27-08 | **Zpětná vazba s modelem:** kóta, značka i označení ukáže své místo ve 3D a naopak; změna modelu výkres opraví a změněné označí. | Ověřeno na změně rozměru, přidání díry, smazání prvku. **HOTOVO** | P1 |
| VM27-09 | **Ovládání:** pás výkresu s velkými ikonami, klik na pohled/kótu/značku otevře přehledné nastavení, běžné volby na jeden klik. | Výkres hřídele, frézovaného dílu a svařence celý jen klikáním; počty kliků před a po. **HOTOVO:** 12, 20 a 13 kliků; „před“ jen spočítáno z rozložení. Druhé kolo: pás stejný jako u modelu, nic na listu přes nic (`výkres uspořádat`), měřítko 1:1 přednostně | P1 |
| VM27-10 | **Doplňky 1–3 (27. 12., větev `claude/w27-vykres-doplnky`):** skryté a tečné hrany po pohledech; kóty šikmých ploch v novém výkresu; vynesený a sklopený průřez (ISO 128-3); firemní styl kót (písmo, šipky, vynášecí čáry, tloušťka, desetinná místa, oddělovač) – uložit, výchozí pro nové listy, soubor ven a zpět. | Klik na PC i telefonu, text cs/en/de, návod, PDF/DXF/DWG zpětně přečtené. **HOTOVO na větvi, čeká na nasazení** | P1 |
| VM27-11 | **Doplňky 4–6 (27. 12., větev `claude/w27-vykres-doplnky`):** délka oblouku, zalomený poloměr, hromadné zarovnání kót, úhel a hustota šraf, revizní obláček, složený rámec tolerance; rozložená sestava na listu s pozicemi; kolize písmene řezu, poloprázdný list A3, pájený spoj. | Stejné podmínky jako VM27-10. **4 až 6 HOTOVO na větvi, čeká na nasazení** (6: revize × nadpis řezu, vyvážené rozmístění nového listu, pájený spoj, jedna kóta na rozměr, řady kót mezi pohledy, hodnota mimo osu a obrys, osy rozložené sestavy jen mezi díly) | P2 |

### 6.12h Velká sestava z disku počítače a pomoc při sekání (požadavek majitele 26. 12. 2026, před verzí do počítače)

Majitel: „Když systém zaznamená sekání, nabídl by stažení modelu do počítače a pracovalo by se dál ve stejném prohlížeči, jen by se model nenačítal, bral by se z počítače.“

Skutečnost: model se už dnes počítá a kreslí v počítači uživatele; ze sítě se při otáčení nic netahá. Sekání dělá grafika, procesor nebo plná paměť. Uložení na disk proto pomůže otevření a paměti, otáčení pomůže odlehčené kreslení. Program musí poznat příčinu a nabídnout to, co na ni opravdu platí.

| ID | Co | Hotovo, když | Priorita |
|---|---|---|---|
| VS27-01 | **[27. 12.: ✅ nasazeno (0.1.0-172e0e12), brána 20/20; měřeno bez skutečné grafické karty a telefonu]** **Rozpoznání příčiny:** z doby snímků, dlouhých úloh a paměti pozná, zda brzdí grafika, výpočet, nebo paměť. Bez planých poplachů. | Uměle vyvolaná každá příčina správně určena. | P1 |
| VS27-02 | **[27. 12.: ✅ nasazeno (0.1.0-172e0e12), brána 20/20; měřeno bez skutečné grafické karty a telefonu]** **Nabídka „Uložit do počítače“:** připravená sestava (sítě, strom, vazby, náhled) se uloží do prostoru prohlížeče na disku; díly se čtou z disku až podle potřeby a z paměti se pouštějí. Ukáže velikost a volné místo, jde smazat, funguje i bez internetu po načtení stránky. | Změřené druhé otevření a špička paměti před/po u 3 000 a 30 000 dílů. | P1 |
| VS27-03 | **[27. 12.: ✅ nasazeno (0.1.0-172e0e12), brána 20/20; měřeno bez skutečné grafické karty a telefonu]** **Nabídka „Odlehčit zobrazení“**, když brzdí grafika: v pohybu jen velké díly, zbytek po zastavení; skrýt normálie; pracovat jen s vybranou podsestavou. Ostrost zůstává plná. | Otáčení 30 000 dílů měřitelně plynulejší, číslo v plánu. | P1 |
| VS27-04 | **[27. 12.: ✅ nasazeno (0.1.0-172e0e12), brána 20/20; měřeno bez skutečné grafické karty a telefonu]** Nabídka přijde jednou, česky a stručně, s odpovědí „Už se neptat“; stejné volby v Zobrazení. | PC i telefon klikáním. | P1 |
| VS27-05 | **[27. 12.: ✅ nasazeno (0.1.0-172e0e12), brána 20/20; měřeno bez skutečné grafické karty a telefonu]** **Přeměřit otáčení v plném rozlišení** (po DD27-01) a opravit čísla v `CAD-W26-VYKON.md`. | 300 / 3 000 / 6 000 / 30 000 dílů. | P1 |
| VS27-06 | **[27. 12.: v kódu, nenasazeno; ověřeno v Chromiu 109 bez karty, na skutečném počítači ne]** **Počítač bez grafické karty: otáčení bez WebGL.** Pohyb, výběr i změny kreslí rasterizér v pomocných vláknech. | Sestava ~2 450 výskytů při 1536 × 730 aspoň 30 snímků/s; při pohybu žádné volání WebGL (`cad-w27-bez-karty`). | P0 |
| VS27-07 | **[27. 12.: v kódu, nenasazeno]** Spojená geometrie pro všechna zařízení (stará karta bez `WEBGL_multi_draw`). | Volání ≤ 10 a kusů ≤ 20 na snímek, hlídá `cad-w27-spojena` (49 podsestav, 2 450 výskytů, 747 dílů), i s vybranou podsestavou a po skrytí. | P0 |
| VS27-08 | **[27. 12.: v kódu, nenasazeno]** Klik na díl velké sestavy: díl se vybarví hned, strom a panely se dopočítají potom. | ≤ 100 ms od kliku po obraz s vybarveným dílem. | P1 |

Stav 26. 12. 2026 (větev `claude/w27-velke`, podrobná čísla v `CAD-W26-VYKON.md`):

- **VS27-01 hotovo:** uměle vyvolaná pomalá grafika, výpočet i plná paměť určeny správně, PC i telefon.
- **VS27-02 hotovo, s jednou výjimkou:** 3 000 dílů z disku 63–66 → 11 s, špička paměti 3,8–4,0 → 1,3 GB. 30 000 šroubů (2 různé díly) to nezrychlí, program to tam nenabízí. Díly se čtou z disku při otevření všechny, ne až podle potřeby (kreslí se všechny); z paměti se pouštějí jen kopie vrcholů (3 000 dílů 0,22 GB).
- **VS27-03 hotovo:** otáčení 30 000 dílů 1,7–1,8 → 24–25 snímků/s v plném rozlišení (kreslí procesor, bez grafické karty).
- **VS27-04 hotovo:** jednou, „Už se neptat“, Zobrazení → Odlehčit; PC i telefon klikáním (`e2e/cad-w27-velke.e2e.cjs`).
- **VS27-05 hotovo:** 300 / 3 000 / 6 000 / 30 000 dílů přeměřeno, čísla opravena.

### 6.12i MG27 – nálezy z velké sestavy kreslené agentem (26. 12. 2026)

Zdroj: zkouška agenta GPT ve verzi 0.1.0-6d361579 (sestava 19 podsestav, 48 vložení, 1 895 výskytů, 10 391 ploch, 20 listů). Data jsou jen lokálně, do repozitáře nesmí. Přehráno 26. 12. na živé 0.1.0-3df1ba95.

| Č. | Nález | Stav na 0.1.0-3df1ba95 / úkol |
|---|---|---|
| MG27-01 | **[27. 12.: ✅ nasazeno (0.1.0-8ebf42a4), ověřeno testy a místním měřením]** Propad výkonu v dlouhé relaci (146 dokumentů, 486 s) | Už neplatí: 1 700 řádků, 242 dokumentů za 13,4 s (bez exportu); rozvaděč sám 6,4 s místo 25 s. Zbývá: běh přes `--resume` s přibývajícími dokumenty (1/50/100/150) a hlídací test |
| MG27-02 | **[27. 12.: ✅ nasazeno (0.1.0-8ebf42a4), ověřeno testy a místním měřením]** Přísná kontrola STEP nad 5 000 ploch nic neověřila (`check=unchecked`, `verified=0`) | Už neplatí při `run --strict`: `check=ok`, `verified=1`. Zbývá ověřit `--resume` + `kontrola sestava přesně step` a rady, které posílají do přísného režimu, i když už běží |
| MG27-03 | **[27. 12.: ✅ nasazeno (0.1.0-8ebf42a4), ověřeno testy a místním měřením]** Sestava z vlastních `.mncad` má `origin=imported` | **Platí.** `otevřít "x.mncad"` se v deníku počítá jako import (`provenance.ts` replayLine/lineImports). Rozlišit: vlastní dokument s ověřeným deníkem = nativní řetězec; vlastní bez důkazu = neověřeno; cizí STEP/BREP = s importem. Nesmí jít podvrhnout |
| MG27-04 | **[27. 12.: ✅ nasazeno (0.1.0-8ebf42a4), živě ověřeno PC i telefon]** Sklo, OSB, smrk, překližka s hustotou oceli; vlastní hustotu nejde zadat | **Platí.** Doplnit materiály (dřevo, desky, sklo, beton, pryž, izolace…), vlastní hustotu a ruční hmotnost kusu (i nakupované díly) textem i v okně; neznámý materiál = hmotnost neznámá, ne tichá ocel; součet označit jako neúplný |
| MG27-05 | **[27. 12.: ✅ nasazeno (0.1.0-8ebf42a4), živě ověřeno PC i telefon]** Změna podsestavy se nepromítne do sestavy | Částečně: `sestava obnovit vše` a tlačítko Obnovit z dílů existují, agent je nenašel. Ověřit podsestavy ze souborů a vnořené, upozornit na novější verzi, volitelně obnovovat samo |
| MG27-06 | **[27. 12.: ✅ nasazeno (0.1.0-b144f973), klikací zkouška živě 10/10 na PC i v zobrazení pro telefon (syntetická sestava); skutečná sestava 1 895 těles místně: první list 31 s PC / 24 s telefon, CLI 58 s. Zbývá: rozmístění pohledů na A0, řez neukazuje 4 díry Ø64]** Výkresy počítané mimo program, bez vazby na model | Souvisí s VM27: na sestavě vyzkoušet `výkres auto` a listy podsestav; rada agentovi při ručním 2D kreslení, že existuje model |
| MG27-07 | **[27. 12.: ✅ nasazeno (0.1.0-8ebf42a4), ověřeno testy a místním měřením]** Počty dílů (48 / 262 / 221 / 1 895) bez vysvětlení, co se počítá | U každého součtu uvést jednotku: vložení, různé díly, výskyty, tělesa |
| MG27-08 | **[27. 12.: nasazeno (0.1.0-8ebf42a4), ověřeno testy a místně; skutečné uložení odkazu živě nezkoušeno]** Agent nemá výsledek ve webovém MNCADu | Po dokončení nabídnout uložení k odkazu a QR; k ověření otevření výsledku na webu (PC i telefon) |
| MG27-09 | **[26. 12.: ✅ nasazeno (0.1.0-bc80546a), živě ověřeno PC i telefon]** Hlášení ze Supabase 26. 12.: `prvek box` z okna nezměnil těleso | Nový kvádr se nabídne ve stejné poloze jako první, takže se nic nestane. Předat k 3D tvarům: rozumná výchozí poloha nebo jasné vysvětlení před OK |
| MG27-10 | **[27. 12.: opraveno na větvi `claude/w27-motogo2`, nenasazeno]** STEP bez barev: barva dílu, tělesa, plochy ani komponenty se do souboru nezapsala | Export (okno, CLI, `předat`, podsestavy) barvy nese i ve vnořené sestavě a import je čte; geometrie a revize beze změny. Velká sestava 2 584 těles: +0,9 % velikosti, čas 52 → 54 s |
| MG27-11 | **[27. 12.: opraveno na větvi `claude/w27-motogo2`, nenasazeno]** `text "L" … YZ`: slovo v uvozovkách se bralo jako klíčové slovo | Text v uvozovkách je vždy text (`w27slova/quoted-text.ts`), u všech příkazů a tří jazyků |
| MG27-12 | **[27. 12.: opraveno na větvi `claude/w27-motogo2`, nenasazeno]** List sestavy bez výkresů všech dílů nešel vydat → agent kreslil ručně | **Přehledový list** (`výkres auto přehled`, `výkres přehled ano`, zaškrtávátko v Kontrole kót): vydá PDF i DXF, v patičce „nenahrazuje výkresy dílů“, stav PRACOVNÍ |
| MG27-13 | **[27. 12.: opraveno na větvi `claude/w27-motogo2`, nenasazeno]** Ruční kreslení výkresu modelu po souřadnicích prošlo; cizí skript upravil hotový STEP | `draft.manual-drawing` ✗ (model po ruce od 10 příkazů, bez předlohy a zakázky od 40), výjimka `2d účel …` se tiskne na list a hlásí; `out.edited` ⚠ na soubor změněný mimo MNCAD |
| MG27-14 | **[27. 12.: opraveno na větvi `claude/w27-motogo2`, nenasazeno]** Popisky pohledů a razítka 2D listu se počítaly do limitu poznámek | Oddělené od volného textu (`w27rucne/sheet-labels.ts`) |
| MG27-15 | **[27. 12.: opraveno na větvi `claude/w27-motogo2`, nenasazeno]** Stejná výstupní složka z jiné pracovní složky: `kit.marker-missing`, jiné id zakázky v L1 a J | Běh patří k zakázce složky (ℹ s cestou k `--resume`), id sjednoceno, zbylý rozdíl vysvětlí P |
| MG27-16 | **[27. 12.: opraveno na větvi `claude/w27-motogo2`, nenasazeno]** Předpokládaná hustota dílů nebyla vidět u kořenové sestavy | `m.assumed`, `mass_assumed`, „Z PŘEDPOKLADŮ“ v protokolu, okně Hmotnost i Kusovníku |
| MG27-17 | **[27. 12.: opraveno na větvi `claude/w27-motogo2`, nenasazeno]** Po změně podsestavy bylo nutné obnovovat kopie a výkresy zvlášť | `přepočítat vše` a tlačítko obnoví podsestavy, jejich výkresy i hlavní list; změněné pohledy a kóty jsou označené do „Vzít na vědomí“ |

### 6.12f Verze do počítače bez internetu (požadavek majitele 26. 12. 2026, ODLOŽENO)

Majitel: „Líbila by se mi desktopová verze pro Windows a Linux (Apple asi ne), stáhnout zdarma a pracovat bez internetu. Ale uděláme to, až bude odladěno: třeba až měsíc nebude žádná chyba, protože pak by se to těžko aktualizovalo.“

**Nezačínat dřív, než platí:** (1) server MCP hotový a nasazený, (2) 30 dní po sobě bez nové vážné chyby (pád, ztráta dat, špatná geometrie nebo výkres) ve frontě hlášení, (3) dva čtvrteční běhy po sobě bez takové opravy, (4) souhlas majitele. Páteční přehled uvádí, kolikátý den bez vážné chyby běží.

| ID | Co | Hotovo, když | Priorita |
|---|---|---|---|
| PC27-01 | Instalace pro Windows a Linux ze stejného kódu jako web, vše uvnitř (jádro, písma, knihovna, návod). | Čistý počítač s odpojenou sítí: díl, sestava, výkres, PDF, DXF, DWG, STEP. | P3 |
| PC27-02 | Otevírání souborů dvojklikem, ukládání přímo na disk. | .mncad, STEP, DXF, DWG. | P3 |
| PC27-03 | Aktualizace: po připojení nabídne novou verzi, stahuje jen změny, jde se vrátit. | Přechod přes dvě verze bez ztráty nastavení a souborů. | P3 |
| PC27-04 | Hlášení chyb bez internetu se uloží a odejde až po připojení (stejná pravidla ochrany dat). | Ověřeno odpojením a připojením. | P3 |
| PC27-05 | Podpis instalace pro Windows (jinak systém varuje); placený certifikát jen po schválení ceny majitelem. | Rozhodnutí majitele. | P3 |

### 6.13 Grafika tlačítek a vzhled aplikace (požadavek majitele 21. 12. 2026)

Majitel: tlačítka vypadají jako starší „béčková“ grafika z roku 2000. Každé tlačítko má mít špičkovou 3D ikonu, která ukazuje, co funkce dělá, s barvami.

| ID | Co | Jak | Hotovo, když | Priorita |
|---|---|---|---|---|
| UI26-01 | **Inventura a návrh stylu** | Soupis všech tlačítek a ikon CADu (pásy nástrojů, panely, kontextová menu, mobil; odhad 300–500). Návrh jednotného stylu ve 3 variantách na 12 vzorových ikonách (vysunutí, rotace, díra, zaoblení, pole, skica-úsečka, kóta, řez, vazba souosost, měření, export, výkres): izometrické 3D těleso s jemným stínem a přechodem, **výsledek operace zvýrazněný barvou** (přidaný materiál zeleně, odebraný červeně – korporátní `#E03930`, reference modře, základ šedě/antracit `#272425`). Čitelné v 20, 24, 32 a 48 px, ve světlém i tmavém režimu. | Majitel vybere jednu variantu z náhledu (stránka se všemi 12 ikonami ve všech velikostech a režimech). | **P1** (rozhodnutí majitele) |
| UI26-02 | ✅ hotovo 26. 12. (styl B, 674 ikon) – **Sada ikon** | Všechny ikony ve vybraném stylu jako SVG (vektor, ostré na každém displeji, malá velikost, bez licenčních omezení – vlastní tvorba). Jednotná mřížka, úhel pohledu, směr světla a paleta. Ikona ukazuje „před → po“ tam, kde to pomáhá (zaoblení hrany, skořepina, zrcadlení). Barevné rodiny podle skupin: modelování, skica, sestava, výkres, měření a kontrola, soubory. | 100 % tlačítek má novou ikonu; žádná stará ani obecná náhradní ikona. Test v CI: každý příkaz v registru má ikonu ze sady. | P1 |
| UI26-03 | ✅ hotovo 26. 12. (posuvný pás, ikony 48/32 px) – **Tlačítka a pásy** | Nový vzhled tlačítek: velká ikona + popisek u hlavních funkcí, malé u vedlejších; stavy (najetí, stisk, aktivní nástroj, nedostupné) s jemnou animací; skupiny s nadpisy; rozbalovací varianty funkce. Bohatá nápověda po najetí: název, zkratka, jedna věta a **malý animovaný náhled** toho, co funkce udělá. | Pás nástrojů vypadá jako současný profesionální CAD; e2e snímky světlý/tmavý, PC/mobil. | P1 |
| UI26-07 | ✅ hotovo 26. 12. – **Seskupení podobných tlačítek (požadavek majitele)** – lišta co nejkratší | Podobné funkce pod **jedno tlačítko s rozbalením** (šipka / podržení): tlačítko ukazuje naposledy použitou variantu a klik ji rovnou spustí; rozbalení nabídne ostatní s ikonou a popisem. Navržené skupiny: **Sražení / Zaoblení** (+ proměnné zaoblení, zaoblení plochy); **Mnohoúhelník** (obdélník, čtverec, trojúhelník, šestiúhelník, n-úhelník); **Kružnice / Oblouk / Elipsa** (středem, 3 body, tečně); **Úsečka / Osa / Konstrukční čára**; **Drážka** (rovná, oblouková); **Vysunout / Vyříznout**; **Rotovat / Rotací vyříznout**; **Tažení / Spojení profilů / Šroubovice**; **Díra / Závit / Zahloubení**; **Pole** (lineární, kruhové, po křivce) + **Zrcadlení**; **Skořepina / Úkos / Žebro**; **Roviny / Osy / Body** (reference); **Vazby sestavy** (souosost, dotyk, vzdálenost, úhel…); **Kóty** (délková, průměr, poloměr, úhel, řetězec); **Pohledy výkresu** (základní, řez, detail, přerušení); **Měření** (vzdálenost, úhel, hmotnost, kontrola); **Export** (STEP, PDF, DXF…). Rozbalení i textem v příkazové řádce a vyhledání funkce (Ctrl+K) najde každou variantu. Na mobilu rozbalení dlouhým stiskem / spodním panelem. | Lišta každého režimu se vejde na jeden řádek při šířce 1366 px bez posouvání; počet tlačítek na liště ≤ 50 % dnešního; každá funkce dosažitelná nejvýš 2 kliky; e2e: varianta ze skupiny jde spustit myší, klávesnicí i na mobilu; naposledy použitá varianta se pamatuje. | **P1** |
| UI26-08 | ✅ hotovo 26. 12. – **Vysvětlivka u každého tlačítka** – vždy | Po najetí myší (na mobilu dlouhý stisk) vyskočí popis: název, klávesová zkratka, 1–2 věty co funkce umí, malý obrázek nebo animace „před → po“, odkaz „víc v návodu“. Platí pro tlačítka, položky rozbalení, ikony ve stromu i pole dialogů. Texty cs/en/de ze stejného zdroje jako návod. | Test v CI: 100 % ovládacích prvků má popis ve všech jazycích; žádný prvek bez vysvětlivky. E2e: popis se zobrazí do 0,5 s a nepřekrývá rozbalení. | **P1** |
| UI26-04 | ✅ **Nasazeno 26. 12. (18e9bed8, verze 0.1.0-5cc44665)**, stav `CAD-W26-VZHLED.md`. **Celkový vzhled** | Sjednotit barvy, zaoblení, stíny, písmo (Roboto), odstupy podle logomanuálu a designu SaaS (Linear, Raycast). Strom prvků, panely vlastností, dialogy, stavový řádek, pohledová kostka a 3D scéna (pozadí s přechodem, kvalitní stínování modelu, hrany, okolní stín). | Kontrola kontrastu (WCAG AA), jednotné komponenty; snímky před/po schválí majitel. | P2 |
| UI26-05 | ✅ **Nasazeno 26. 12. (18e9bed8, verze 0.1.0-5cc44665)**, stav `CAD-W26-VZHLED.md`. **Výkon a přístupnost** | Ikony v jednom sprite / komponentách, žádné zpomalení načtení (cíl: sada ≤ 300 kB komprimovaně). Popisky pro čtečky, ovládání klávesnicí beze změny. Dotykové cíle ≥ 44 px na mobilu. | Čas načtení se nezhorší (brána výkonu), testy přístupnosti zelené. | P2 |
| UI26-06 | ✅ **Nasazeno 26. 12. (18e9bed8, verze 0.1.0-5cc44665)**, stav `CAD-W26-VZHLED.md`. **Dokumentace** | Ikony použít i v návodu, taháku a na stránce pro asistenty (PL26-08), aby uživatel funkci poznal. | Návod generuje ikony ze stejné sady. | P3 |

**Postup:** nejdřív UI26-01 (pár dní, 3 varianty na 12 ikonách) → majitel vybere → teprve pak celá sada. Tím se nevyrobí 400 ikon ve stylu, který se nelíbí. Funkce a rozložení se nemění, mění se jen vzhled; e2e testy hledají prvky podle popisků, ne podle obrázků.

**Rozhodnutí majitele 25. 12. 2026 (ikony):** styl **B – Ilustrace**. Ikony musí být velké (hlavní 48 px, vedlejší nejméně 32 px, na telefonu dotyk nejméně 48 px), protože mnoho lidí špatně vidí; raději lišta posuvná zleva doprava než nahuštěné malé ikony. Obrázek musí přesně odpovídat funkci (úhlová × šikmá × vodorovná kóta zvlášť), nesmí zavádět; různé příkazy nesdílejí kresbu.

**Doplněk majitele 25. 12. 2026 večer (UI26-09, P1, stopa `start`):** úvodní stránka CADu není hezká: hodně textu, málo ikon a malé. Přepracovat na „top gold“: velké ikony stylu B, výrazná grafika, minimum textu, náhledy ukázkových modelů, jasné hlavní akce, PC i telefon, světlý i tmavý režim.

**Rozhodnutí majitele:** repozitář zatím zůstává veřejný.

### 6.14 Úplný audit požadavků majitele (25. 12. 2026)

319 řádků (požadavky majitele, body plánů, hlášení agentů): 124 hotovo s testem, 82 částečně, 76 chybí, 37 nešlo ověřit. „Hotovo“ = kód ve výchozí větvi a existující test; testy se při auditu znovu nepouštěly.

**Uzavřeno noční opravou 24. 12.:** M26-04, Q26-02, 04, 05, 06, 08–15. **Částečně:** Q26-01, 03, 07. `CAD-M1-OPRAVY.md` bod 19 je hotový (tlačítko Výrobní dokumentace).

**Nově zařazeno (nebylo v žádném plánu):**

| ID | Co | Priorita | Stopa |
|---|---|---|---|
| AU26-01 | Brána testů před automatickým nasazením (typy, lint, překlady, celý vitest); později i hlavní e2e | P0 | hlavní |
| AU26-02 | Čárka místo středníku ve skice tiše zahodí zbytek řádku → díl bez díry a výsledek OK | P0 | pohyb – **hotovo 25. 12.** |
| AU26-03 | „HOTOVO pro výrobu“ na listu, který má ✗ | P0 | menu – **hotovo 25. 12.** |
| AU26-04 | Datum razítka `1.1.2027` čtené jako číslo materiálu | P1 | pohyb – **hotovo 25. 12.** |
| AU26-05 | Pět selhání akceptace CLI na GitHubu (řádek D, řádek pohybové studie, falešný překryv, z něj přísný běh, paměť nad 80 %) | P1 | menu – **hotovo 25. 12.** |
| AU26-06 | Funkce, které jdou jen textem (seznam níže), do menu + test, který hlídá, že každý příkaz má cestu v menu nebo zdůvodněnou výjimku | P1 | menu – **hotovo 25. 12.** |
| AU26-07 | Hlášky v aplikaci citují textový příkaz místo tlačítka nebo cesty v menu | P2 | menu – **hotovo 25. 12.** |
| AU26-08 | Klávesnice telefonu bez + − × pro vzorce | P2 | pohyb – **hotovo 25. 12.** |
| AU26-09 | `--formats csv --all-docs` ✗ u dílů bez kusovníku | P2 | pohyb – **hotovo 25. 12.** |
| AU26-10 | ✅ **Nasazeno 26. 12. (9abaaae4, verze 0.1.0-48c7cb2d)**, stav `CAD-W26-VYROBA.md`; v Codexu nezkoušeno. Vzorový prompt pro Codex a startovní prompt závěrečného testu | P2 | hlavní |
| AU26-11 | ✅ **Nasazeno 26. 12. (9abaaae4, verze 0.1.0-48c7cb2d)**, stav `CAD-W26-VYROBA.md`. Kontrola vyrobitelnosti dílu (původní požadavek 34) | P2 | další kolo |
| AU26-12 | ✅ hotovo 26. 12. – Automatické otočení dlouhého dílu, menší 3D náhled na výkresu | P1 | výkres |
| AU26-13 | ✅ **Nasazeno 26. 12. (9abaaae4, verze 0.1.0-48c7cb2d)**, stav `CAD-W26-KLIK.md`; mimo živou spolupráci. Klikací ovladače bez e2e: část skici, export STL/3MF/OBJ/GLB/WRL z menu, plochy, plech, svařence, pohyb, vydání výkresu | P2 | další kolo |
| AU26-14 | Srovnání nástrojů se ZW3D (původní požadavek 30), export JT a 3D PDF | P3 | další kolo |
| AU26-15 | Každé pole na desetinné číslo přijme čárku i tečku se stejným výsledkem (CAD i zbytek webu), strážní test + e2e | P1 | pohyb – **hotovo 25. 12.** |

**Jen textem, chybí v menu (AU26-06):** zakázka (začít, stav, konec, deník); zadání a jeho doplnění; předat + předávací zpráva; předat blokováno / odblokovat; přísný režim; zdroje kót; ověřit výstup zpětným čtením; ověřit odkaz; přesná kontrola tělesa nebo STEP; kontrola sestavy; překreslit předlohu jedním krokem; vymodelovat podle výkresu; měřit díry / válce / pomocné najednou; díry na roztečné kružnici jedním zadáním; varování při tisku 2D (N19-20); pokračovat od chyby (N20-06); připojení agenta do živé relace (M26-01).

## 7. Pořadí a odhad (jeden agent ≈ den práce; stopy běží souběžně)

| Krok | Obsah | Souběžně | Odhad |
|---|---|---|---|
| 1 | Testy nasazené verze (6.3) a **všechny staré testy (6.11)** + opravná verze | ověření 26 | 2–4 dny |
| 1a | Rychlé dokumentační body M26-03, M26-07 a oprava kroku verze M26-02 | dokumentace | 0,5 dne |
| 1b | Nové nálezy z fronty a agenta 4 (6.5, 6.7): P0 Q26-05, N20-01, N20-02, N21-01, N22-01; P1 Q26-01, 02 (+N19-16), 06, 07, 08, 09, 15, N20-03, 04, 07, 08, N21-02, 03, 05; P2 N21-04 (N20-05 jde do výkonu A6/A8); P2–P3 Q26-10..14 | předloha + výkres + hlášení | 5–7 dní |
| 2 | **HNED, souběžně s krokem 1:** A0 sloučit perf větev + brána výkonu (kap. 5, generátory, e2e měření) | výkon-a | 2–3 dny |
| 3 | A1 + A2 + A3 (mezipaměť, odlehčený režim, instance) | výkon-b | 1 týden |
| 4 | A4 + A6 + A9 (LOD, nic na hlavním vlákně, průběh) | výkon-c | 1 týden |
| 5 | A5 + A7 + A8 (stream STEP, kolize nad sítěmi, víc jader; dokončí N19-02/04) + N22-03 (kolize všech dvojic, průběžné výsledky), N22-13, N22-14 (hlídač pádu, obnovitelná dávka). **Přejímka: syntetická sestava 422 výskytů / 266 vazeb / 24 pohonů projde pohybem, kolizemi, jedním STEP i listem A0 bez kódu 137.** | výkon-d | 1,5–2 týdny |
| 6 | výkres 26 (N19-16, 19a, 20) + AG1 zbytky | výkres | souběžně s 3–5 |
| 6 | **Strojařský výkres „top gold“ (6.10):** P0 V26-01, 02, 04, 05, 09; P1 V26-03, 06, 07, 10; P2 V26-08. Spojit s Q26-01..03 a N19-16. | výkres-gold | souběžně s výkonem, 1,5–2 týdny |
| 6c | **Pluginy do asistentů (6.12):** P1 PL26-05 (sjednocený MCP), PL26-01 (Claude Code), PL26-02 (Claude Desktop), PL26-03 (Codex/ChatGPT místně); P2 PL26-04 (Gemini CLI), PL26-06, 08; P3 PL26-07 po C2 | pluginy | souběžně, 1 týden (P1), další týden (P2) |
| 6d | **Grafika tlačítek (6.13):** UI26-01 návrh 3 variant → výběr majitele → UI26-02, 03, 07, 08 celá sada, seskupení tlačítek a vysvětlivky; P2 UI26-04, 05 | grafika | návrh 2–3 dny, po výběru 1,5–2 týdny souběžně |
| 6a | Pohyb a tolerance z 6.9: N22-02, 04, 05, 06, 07, 08; P2 N22-09..12, 15 | pohyb + výkres sestavy | souběžně, 1 týden |
| 6b | M26-01 živé sdílení s agentem, M26-04 vzorce, M26-05 QR nad 200 MB, M26-06 M1, M26-08, M26-09 | agent-live + drobnosti | souběžně s 3–5, 1 týden |
| 7 | B1 Memory64 průzkum → stavba | jádro | souběžně od kroku 3, 1–2 týdny |
| 8 | B2–B5 GB sestavy | výkon-e | 1,5 týdne po kroku 5 |
| 9 | C1 sdílená mezipaměť v Supabase | supabase | 3–4 dny po A1+A2 |
| 10 | Vyhodnotit bránu 2.3 → rozhodnutí o C2 | – | po kroku 8 |

Cíl A (web bez sekání do ~250 MB, druhé otevření za sekundy) je reálný zhruba za **2–3 týdny** práce agentů. Cíl B (GB sestavy) za další **2–3 týdny**, podle výsledku Memory64. Každý krok se nasazuje hned, jak projde svou bránou. Hlášení z webu se sbírají průběžně a ve čtvrtek se opravují.
