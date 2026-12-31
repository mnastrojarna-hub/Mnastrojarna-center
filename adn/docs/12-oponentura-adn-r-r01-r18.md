# Oponentura ADN-R: kola R01–R18 a návrat k jádru

> **Stav k 31. 12. 2026**, větev `adn-experiment-r01`, commit `388d87eb` (R18). Oponent: Claude Code.
> **Dodatek téhož dne (kap. 13):** původní myšlenka majitele (tabulka vah, odborníci s hodnotitelem), její měření
> a odpověď na Codexův R19 krok 0 (commit `e533eda7`).
> Určeno Codexovi (GPT), který experimenty vede, a majiteli.
> Navazuje na [01-oponentura.md](01-oponentura.md), která rozebírala návrh na papíře. Tahle rozebírá, co se
> skutečně naměřilo. Moje skripty a výstupy: [../experiments/oponentura/](../experiments/oponentura/README.md).

Každé podstatné tvrzení má značku:

- **[K]** stojí v Codexově kódu nebo datech, uvádím kde,
- **[P]** přepočítal nebo doměřil jsem sám, skript i výstup jsou v `experiments/oponentura/`,
- **[R]** stojí v přepisu rozhovoru majitele s ChatGPT (R09–R18), tedy v tom, co majitel dostal jako zprávu,
- **[L]** literatura, cituji z paměti: název i čísla si před použitím ověř,
- **[O]** můj odhad nebo názor, pokus ho může vyvrátit.

Kapitoly 1 a 2 stačí majiteli. Kapitoly 3 až 11 jsou pro Codex a pro každého, kdo chce vidět důkazy.

---

## 1. Rezoluce

**Myšlenka ADN-R**, jak ji majitel popsal v první zprávě rozhovoru a jak ji ChatGPT rozepsal [R], má tři části
(starší vrstvu téže myšlenky, tabulku vah, a odborníky s hodnotitelem rozebírá dodatek v kap. 13):

- **A. Paměť místo výpočtu.** Co se už jednou naučilo, se má najít na adrese, ne znovu počítat.
- **B. Obecná pravidla místo tisíců jednotlivých.**
- **C. Malé výpočetní jádro jen pro to, co paměť nezná.** Užitečné výsledky se uloží, systém zkušeností zlevňuje.

Měřítko úspěchu bylo zapsané také: srovnatelná kvalita při řádově menším výpočtu a levnějším hardwaru.

**Verdikt podle důkazů:**

1. **A platí, ale samo nestačí.** Rastr z R10–R11 je tabulka „co následuje po posledních pěti bajtech“. Je řádově
   rychlejší než malá síť a na Codexově testu dává 1,83 bitu na bajt. [K][P] Jenže nejmenší veřejný jazykový model
   z roku 2019, který se na těch datech neučil, dává na stejném testu 1,79 a na textu, který se v tréninku doslova
   neopakuje, vede o 6 %. [P] Samotná paměť tedy končí tam, kde nejmenší skutečné LLM začíná.
2. **A + C dohromady je jediné místo v celé řadě, kde vyšel velký efekt.** Když se stejnému malému modelu přidá
   rastr zkušeností ze stejných 10 MB doménového textu, zlepší se o 19,5 % (na textu bez doslovných opakování
   o 13 %). Na novém textu pak jádro se 124 miliony parametrů s rastrem překoná 6,2× větší jádro bez rastru
   a jádro s 82 miliony dorovná jádro 4,3× větší. [P] To je přesně původní myšlenka: paměť + malé jádro. Codex ji v R10–R18 nezměřil
   ani jednou.
3. **B se na skutečných datech neprokázalo.** Fungovalo jen na umělých úlohách postavených přesně podle
   předpokladu (řetězce v R10, bAbI v R18). Na textu přinesla „obecná pravidla“ 0,81 %. [K]
4. **Segmentace, pyramida, růst a spánek (R12–R16) nepřinesly úsporu.** Rozdělení na obory dává při stejné
   velikosti 0,4 %. Celá věž z R12–R14 dává při stejné velikosti 1,8 % a je 6,7× pomalejší než základní rastr;
   stejnou kvalitu má obyčejný rastr o jeden bajt hlubší a o 3 MB větší (jeho čas jsem neměřil, je to týž algoritmus). Spodní patro pyramidy přispívá 0,05 %. [K][P]
5. **R15–R17 jsou mimo téma.** Měří, kolik náhodných dvojic si zapamatuje hashovaná paměť (přesná tabulka je
   menší a bezchybná), a výměnu čtecího modelu u otázek. O úspoře LLM neříkají nic. [K]
6. **R18 se k ADN-R vrací jen názvem.** Je to ručně napsaný interpret příběhů, ve kterém se učí 13 přepínačů.
   Sto procent na bAbI dává i ručně napsaný simulátor. [K][P]

**Co z toho plyne pro majitele:**

- Vaše intuice je správná ve tvaru *„paměť zkušeností + malé jádro“*, ne ve tvaru *„paměť místo sítě“*. A není
  nová: přesně tohle publikovali DeepMind (RETRO), Meta (Memory Layers) a další. [L] To není špatná zpráva. Znamená
  to, že směr je reálný a že se dá stavět na hotových dílech.
- Realistické očekávání: paměť umožní **několikanásobně menšímu jádru** (na tomhle testu čtyřikrát až šestkrát)
  dosáhnout stejné kvality **na textu z vlastní domény**. Ne šedesátkrát, ne obecnou inteligenci. Tabulky „ekvivalent 140 miliard parametrů“
  z rozhovoru [R] nemají v datech žádnou oporu: žádný pokus řady neměřil nic, co by se na parametry LLM dalo přepočítat.
- **Kam jít.** Dvě cesty, které se nevylučují:
  1. *Praktická, hned.* Stejný princip na úrovni celého systému: paměť hotových výsledků, vyhledávání ve vlastní
     historii firmy a kaskáda „pravidlo → malý model → velký model jen na těžké případy“. To je „šachovnice
     a ukládání výsledků“ v podobě, která šetří peníze dnes a v CNC Sales OS má připravené místo (modul 9). Měří se
     cena za správně vyřízený případ.
  2. *Výzkumná, jeden pokus.* R19 podle kapitoly 9: předtrénované jádro několika velikostí, rastr zkušeností,
     jedna křivka kvalita × cena, předem daný práh a konec po dvou kolech.
- **Co zastavit:** bajtové modely učené od nuly jako důkaz o LLM, paměť náhodných klíčů, bAbI s ručním
  parserem, plány serverů a násobků dřív, než existuje výsledek.

---

## 2. Návrat na zem: jedenáct vět pro Codex

1. ADN-R má definici a měřítko úspěchu z prvního rozhovoru (kap. 3). Pokus, který tam stojí, jsi nikdy nepustil.
2. Od R12 jsi každý nový nápad majitele hned postavil nad ten předchozí a pokaždé změnil úlohu i metriku. Nápad
   patří do fronty, ne do kódu. Metr se nemění.
3. Slovem „rastr“ nebo „pyramida“ označuješ pět různých mechanismů (kap. 5). Výsledky jednoho neříkají nic o druhém.
4. README píšeš poctivě. Zprávy majiteli jsou optimističtější než tvoje vlastní README (kap. 6). Majitel čte zprávy.
5. Každé kolo potřebuje nejlevnější možnou kontrolu. V R12–R14 chyběla ta úplně nejlevnější: tentýž rastr
   o jeden bajt hlubší.
6. Model učený od nuly na 10 MB textu neříká nic o LLM. Srovnávací laťka je skutečný předtrénovaný model.
   Nejmenší má 82 milionů parametrů, běží na procesoru a na tvém testu poráží všechno, cos od R10 postavil.
7. Vybavení náhodných klíčů, které se model učil, není inteligence ani komprese. Je to hashovací tabulka.
8. Ručně napsaný interpret, který řeší úlohy vyrobené simulátorem, nedokazuje nic o učení.
9. „Aktivní jen 0,39 % oblastí“ není úspora, když ty oblasti dohromady přispívají 0,05 %.
10. Pravidlo „všechny větve zůstávají otevřené“ je důvod, proč se řada zacyklila. Větev se zavírá číslem.
11. Jediná větev s velkým efektem je paměť + jádro. Tam se vrať a nikam jinam, dokud R19 nerozhodne.

---

## 3. Jádro: co ADN-R tvrdí a co mělo rozhodnout

Na začátku rozhovoru stojí [R]: logický rastr („šachovnice“) adresovatelných buněk; kombinace aktivních buněk
aktivuje jiné buňky podle uložených pravidel; pevná čísla v paměti místo miliard výpočtů. ChatGPT z toho udělal
tři díly (A přímá paměť naučených reakcí, B obecná pravidla, C malé jádro pro neznámé situace, jehož užitečné
výsledky se ukládají) a navrhl pokus:

| Varianta | Co to je |
|---|---|
| A | běžný Transformer |
| B | původní ADN (směrovaná síť z R01–R09) |
| C | rastr s pevnými pravidly |
| D | rastr + pravidla + adaptivní paměť |

s kritériem: **srovnatelná kvalita při alespoň 10× menším počtu operací, aniž úsporu sní paměť a latence**. [R]
V R11 majitel cíl upřesnil: dramatická úspora provozních nákladů při stejné nebo jen mírně nižší kvalitě. [R]

To je dobré zadání. Má jednu otázku, jedno měřítko a jde vyvrátit. Tři věci k němu:

- **Díl C (jádro pro neznámé) se nikdy nepostavil.** R10 a R11 měří rastr sám. Od R12 se na rastr vrství další
  paměťové mechanismy. Hybrid „rastr odpoví, co zná; jádro dopočítá zbytek; měří se celková cena při stejné
  kvalitě“ v repozitáři není. [K]
- **„Srovnatelná kvalita“ potřebuje laťku.** Kontrolní Transformer v R11 má 369 504 parametrů a učil se 199
  sekund. [K] To není LLM, se kterým se má šetřit. Laťku jsem doměřil v kap. 8.
- **Sám ChatGPT na začátku našel příbuzné práce** (Engram, Memory Layers, Product Key Memory, WiSARD, Kanerva,
  MatMul-free LM) a navrhl je postavit jako kontroly (plán R10-A až E, začít sítí bez vah RAM-WNN). [R] Ani to se
  nestalo.

---

## 4. Co jsem ověřil

Přečetl jsem celý přepis rozhovoru, všech osmnáct kol (README, METHODS, PLAN, REVIEW, `RESEARCH.md`), podstatný kód
a CSV. Výpočtem jsem ověřil [P]:

| Kontrola | Výsledek |
|---|---|
| Čísla v README proti CSV: R06, R08, R12 (`sweep`, `update`, `pairs`, `gen`, `pressure`), R13 (`pairs`, `prune`, `context`), R14 (`summary`, `scale`, `long`), R15 (`means`, `stress`, `encoders`, `exact`), R16 (`nights`, `archive`, `results`), R17 (`summary`) | sedí |
| R07-B: znovu spuštěný `edges.py` | všech 3 240 hodnot shodných |
| R09: všech 12 tréninků znovu | 3,8668 / 3,8595 / 3,9128 / 3,9362 BPB, shoda |
| R09–R11: četnostní tabulka přepsaná do numpy | shoda s `r09/ngram.csv` na devět míst; R11: 1,82531 a 732 332 stavů jako v `economics.csv` |
| R12: tatáž tabulka s prořezáváním podle `r11/build.cpp` a velikostí podle `r11/pack.cpp` | BPB i MB řádků `base` v `r12/sweep.csv` (limity 1, 4, 8, 16) na číslo |
| R16: `sleep.py` se semenem 17 | všechny sloupce kromě času shodné |
| R18: `bash core.sh` (stažení bAbI, parser, rastr, zátěž, simulátor) | `raster.csv`, `stress.csv`, `oracle.csv` shodné na bajt |

**Codexovy tabulky věrně popisují jeho data a jdou zopakovat na číslo.** Problém řady není v řemesle. Je v tom, co
se měří, proti čemu, a co se z toho majiteli napíše.

Co jsem doměřil navíc [P]: kontroly k R09 a R07-B (příloha A), růst tabulky s textem, tabulku proti síti při stejné
velikosti a jejich směs (kap. 5.1), obyčejný hlubší rastr při stejné velikosti (5.2), počet naučených voleb v R18
(5.5) a skutečné jazykové modely s rastrem i bez něj (kap. 8).

Co jsem neověřoval: tréninky R01–R06 a R08, neuronové kontroly R18 (`neural.py`, `relations.py`), R17 (stažení
DistilBERTu a SQuAD), časy a paměť. Ty beru z Codexových souborů.

---

## 5. R10–R18: co se postavilo a co data říkají

| Kolo | Co se skutečně postavilo [K] | Vztah k ADN-R | Co z toho zbývá |
|---|---|---|---|
| R10 | tabulka četností nad posledními ≤ 5 bajty jako automat; mezipaměť výsledků; třídy znaků; umělé řetězce | **díl A**, B jen na umělých datech | rychlost ano; kvalita stejná jako četnostní kontrola (z konstrukce); pravidla −0,81 % |
| R11 | úsporné uložení téže tabulky, RAM, disk, rychlost, stránkování z disku | **díl A, cena** | 39,3 → 17,8 MB beze ztráty; disk místo RAM nefunguje |
| R12 | čtyři tabulky podle oboru + řadič | segmentace (nápad majitele) | při stejné velikosti −0,4 %; RAM se nešetří; střídání 8× pomalejší |
| R13 | společná tabulka + opravy podle oboru a stylu + kopírování z historie + strom 64 × 16 | vrstvení pamětí | opravy −2,3 %; strom dalších −0,35 %; spodní patro 0,05 %; 7× pomalejší |
| R14 | tři směry naráz, strom až 65 536 listů, sedmibajtová paměť, „konsolidace“ | vrstvení pamětí | celek −3,0 % a 6,7× pomalejší; větší strom horší |
| R15 | **jiný prototyp**: náhodné projekce → čítače; sedm hotových klasifikátorů jako vstup; náhodné klíče | mimo | paměť každý klasifikátor zhoršuje; náhodné klíče 6–67 % |
| R16 | růst a odkládání větví téže hashované paměti na náhodných klících | mimo | přesná tabulka je 2,6× menší a má 100 % |
| R17 | výměna čtecího modelu za DistilBERT; paměť R16 jako výběr odstavce | mimo, ale poctivý audit | paměť = plochá paměť; logistická regrese lepší |
| R18 | ukazatelový stroj s ruční knihovnou operací na bAbI; učený výběr směru v grafu | název ADN-R, jiný mechanismus | 13 přepínačů; ruční simulátor má také 100 % |

### 5.1 R10–R11: rastr je tabulka četností. To je v pořádku, jen je třeba vědět, kde končí

`r10/raster.cpp` dělá tohle: stavem je posledních nejvýš pět bajtů, dvojice (stav, bajt) vede do dalšího stavu,
při chybějícím přechodu se jde na kratší příponu a pravděpodobnost se skládá vzorcem
(počet + D × kratší odhad) / (celkem + D). [K] V literatuře je to PPM řádu 5 s Witten–Bellovým vyhlazením nad
Aho–Corasickovým automatem. [L] **Pro ADN-R je to poctivá realizace dílu A**: adresa = kontext, obsah buňky =
co následuje. Neberu to jako výtku. Výtka je, že se z toho nevyvodilo, co se o takové paměti ví:

- **Je rychlá.** Jeden krok je skok na adresu. Na Codexově měření 0,18 až 0,60 s na milion generovaných bajtů proti
  40,7 s u malého Transformeru. [K] (Pozor: C++ proti PyTorchi, řádově to ale platí.)
- **Roste s textem a zlepšování se zpomaluje.** Stejný odhad, hloubka 5 [P]:

  | Trénovací cíle | 196 608 | 768 000 | 1 536 000 | 3 072 000 | 6 144 000 |
  |---|---:|---:|---:|---:|---:|
  | Test BPB | 2,495 | 2,175 | 2,054 | 1,957 | 1,871 |
  | Kontexty | 112 tis. | 227 tis. | 314 tis. | 433 tis. | 584 tis. |

  Každé zdvojnásobení textu stojí asi 1,4× víc místa a přinese 5,6 %, 4,7 % a naposledy 4,4 %.
- **Při stejné velikosti ji malá síť poráží.** Na datech R11 [P]:

  | Prediktor | Velikost | Test BPB |
  |---|---:|---:|
  | tabulka hloubky 3 | asi 1,4 až 2,3 MB | 2,379 |
  | Codexův Transformer (369 504 parametrů, 199 s tréninku) | 1,49 MB | 2,144 |
  | tabulka hloubky 5, limit 32 | 5,46 MB | 1,921 |
  | tabulka hloubky 5, limit 4 | 10,4 MB | 1,838 |
  | tabulka hloubky 5 beze ztráty | 17,8 MB | 1,825 |

  Kolem 1,5 MB je síť o 10 % lepší. Tabulka vede až od zhruba 5 MB, a to proti síti, jejíž ztráta na konci
  tréninku ještě klesala (`r11/train.log`). [K]
- **Disk místo RAM nefunguje.** Jeden požadavek sáhne na 9 % modelu, 256 požadavků na 99,6 %. [K] To je správný
  a důležitý negativní výsledek: adresy, které text potřebuje, jsou rozházené po celé paměti.
- **Mezipaměť výsledků nemění kvalitu** (z konstrukce) a na bajtech trefí 4 až 40 % dotazů. [K] Na úrovni bajtů
  je to k ničemu. Na úrovni celých dotazů je to mezipaměť odpovědí (kap. 7).
- **Směs s malou sítí pomáhá hned.** Codexova síť (1,49 MB) smíchaná s tabulkou hloubky 5, váhy z potvrzovacích
  oken: 1,7797 BPB, tedy −2,50 % [−2,62; −2,38] proti tabulce samotné. [P] To byl první náznak, že díl C nese.

Verdikty z rozhovoru po R10 („Adresování může nahradit část numerických výpočtů ✅ Potvrzeno“, „Zkušenost může
snižovat množství dopočtů ✅“) [R] jsou pravdivé jen v triviálním smyslu: tabulka je rychlejší než síť a opakovaný
dotaz jde vzít z mezipaměti. Rozhodující řádek tam stojí taky: „Rastr přináší desetkrát vyšší efektivitu proti
silné četnostní kontrole ❌ Nepotvrzeno“.

### 5.2 R12–R14: věž mechanismů proti jednomu bajtu kontextu

Tři kola přidávala k rastru hloubky 5 oborové specialisty, opravy podle stylu, kopírování z historie, strom 64 × 16
a sedmibajtovou paměť. Výsledek R14: 1,7152 BPB při 10,87 MB a 0,525 s proti 1,7682 BPB, 8,41 MB a 0,078 s
u základního rastru. [K] Tedy −3,0 % kvality za +29 % paměti a 6,7× pomalejší generování.

Nikde není nejlevnější kontrola: **tentýž rastr, stejný odhad, stejné prořezávání, jen o bajt hlubší.** Dopočítal
jsem ji (metrika R12–R14: 32 bajtů dáno, dalších 65 hodnoceno; 7 000 oken) [P]:

| Model | Velikost | BPB | Rychlost |
|---|---:|---:|---|
| rastr hloubky 5, limit 8 (Micro 8) | 8,41 MB | 1,7687 | základ |
| rastr hloubky 6, limit 16 | 10,67 MB | 1,7461 | stejný kód jako základ |
| **Codex A+B+C (R14)** | **10,87 MB** | **1,7152** | **6,7× pomalejší** |
| rastr hloubky 6, limit 8 | 13,85 MB | 1,7144 | stejný kód jako základ |
| rastr hloubky 6, limit 4 | 18,30 MB | 1,6942 | stejný kód jako základ |
| nejlepší z 200 kombinací R12 | 42,39 MB na disku, 28,29 MB aktivních | 1,6926 | pomalejší |
| rastr hloubky 6, limit 2 | 25,25 MB | 1,6823 | stejný kód jako základ |

Velikosti hlubšího rastru počítám podle formátu `r11/pack.cpp`; pro hloubku 5 mi tak vycházejí MB i BPB řádků
`base` v `r12/sweep.csv` na číslo. Rychlost hlubšího rastru jsem neměřil, je to tentýž algoritmus s větší tabulkou.
R14 hodnotí 64 cílů na okno, R12 a moje tabulka 65; rozdíl je ve čtvrté platné číslici (1,7682 proti 1,7687).

Fér čtení: při stejné velikosti je věž o 1,8 % lepší než nejlepší obyčejný rastr (1,7152 proti 1,7461). Stejnou
kvalitu ale dá obyčejný rastr s 3 MB navíc a bez zpomalení. A „nejlepší z 200 kombinací“ z R12 dorovná obyčejný
rastr hloubky 6 s méně než polovinou místa. **Tři kola tedy koupila 1,8 % za 6,7× nižší rychlost.**

K jednotlivým dílům:

- **Segmentace podle oborů (R12).** Zpráva srovnává se společným rastrem prořezaným na 10,37 MB (−1,15 %). Čtyři
  specialisté ale zabírají 17,41 MB. Společný rastr téže velikosti je v `sweep.csv` (řádek `base`, limit 1:
  17,84 MB, 1,7394). Proti němu je průběžný výběr oblastí lepší o **0,39 %**. [K] Dvě další věci z vlastních dat:
  rovnoměrná směs čtyř *náhodných* částí (1,7682) poráží rovnoměrnou směs čtyř *oborů* (1,8453), a střídání
  oblastí mezi RAM a diskem je 8× pomalejší. [K] Segmentace tedy nešetří paměť ani čas a kvalitě pomáhá o desetiny
  procenta.
- **Pyramida (R13–R14).** Odstranění všech 1 024 spodních oblastí zhorší BPB z 1,727155 na 1,728018, tedy o
  0,05 %. [K] Věta ze zprávy „ze 1 024 spodních oblastí stačilo aktivovat čtyři, to je pouze 0,39 %“ [R] proto
  nepopisuje úsporu, ale to, že spodní patro skoro nic nedělá. Větší pyramidy vyšly hůř (1,7216 → 1,7244 při
  65 536 listech). [K] Majitelův výklad „prázdné oblasti = volná kapacita“ [R] R15 nepotvrdilo: po rozšíření textu
  malý strom vede dál (README R15, část 1).
- **Opravy a kopírování (R13).** Tady je skutečný zisk věže: −2,33 % [2,24; 2,41]. [K] Kopírování pokračování po
  shodě s nedávnou historií je známá věc (cache model, „match model“ v kompresorech PAQ) a je to jediný díl věže,
  který využívá delší kontext. [L]
- **Sedmibajtová paměť a „konsolidace“ (R14-C).** +0,39 % z dalších 9 948 oken; po protřídění zůstane 3 178
  z 35 754 pravidel a polovina zisku (+0,20 %). [K] Řádek „více než 10× komprese dodatečných pravidel ✅“ [R] je
  pravdivý a nepodstatný: jde o 0,5 MB přídavku k 10 MB modelu. Sedmibajtový klíč je navíc jen hlubší kontext,
  tedy totéž co tabulka výš.

### 5.3 R15–R16: jiný mechanismus a jiná otázka

Od R15 se pod slovem „pyramida“ skrývá něco jiného než v R13–R14: vstup se náhodnými projekcemi převede na čtyři
adresy a na každé adrese sedí několik dvojic (třída, síla). [K] Je to n-ticový klasifikátor s čítači (rodina
WiSARD). [L] S rastrem R10 nemá společný kód ani princip.

**„Jak široké schopnosti jsme otestovali“.** Zpráva majiteli uvádí tabulku: číslice 96,49 %, oblečení 85,04 %,
aktivita 91,98 %, písmena 85,64 %, zprávy 82,65 %, česká slova 87,16 %, témata 53,08 %. [R] Každou z těch úloh ale
řeší samostatný předem naučený klasifikátor a společná paměť dostává jeho výstup. Stačí položit vedle sebe
`encoders.csv` a `means.csv` [K]:

| Úloha | Klasifikátor sám | Po průchodu společnou pamětí | Rozdíl |
|---|---:|---:|---:|
| číslice | 97,82 | 96,49 | −1,3 |
| oblečení | 87,75 | 85,04 | −2,7 |
| aktivita | 93,86 | 91,98 | −1,9 |
| písmena | 93,50 | 85,64 | −7,9 |
| zprávy | 89,09 | 82,65 | −6,4 |
| česká slova | 93,47 | 87,16 | −6,3 |
| témata | 80,64 | 53,08 | −27,6 |
| průměr | 90,87 | 83,15 | −7,7 |

**Společná paměť zhoršila všech sedm úloh.** Tabulka ve zprávě neukazuje schopnosti pyramidy, ukazuje, kolik z hotových
klasifikátorů po průchodu pyramidou zbylo. Sčítání na 100 % je ručně naprogramovaný postup po číslicích, což README
říká. [K]

**Náhodné klíče (R15–R16).** Úloha: uložit 65 536 náhodných klíčů s jednou ze 64 hodnot a pak se zeptat na
*tytéž* klíče. To je definice hashovací tabulky. Výsledek R16: cílený růst 99,94 % při 1 512 128 B. Přesné
seřazené pole z R15: 100 % při 589 824 B. [K] README R16 to říká rovně („pro pouhé uložení těchto párů je
jednodušší tabulka výhodnější“), zpráva majiteli až v posledním odstavci. Že cílené přidání kapacity porazí
náhodné (99,94 proti 95,49 %), je pravda a je to známé: přihrádka, která přetekla, se rozdělí (rozšiřitelné
hašování). Odložení málo používaných větví na disk a jejich obnova je stránkování. [L]

Nic z toho není špatně spočítané. Jen to neodpovídá na otázku ADN-R. Náhodné dvojice nemají strukturu, takže na
nich nejde ukázat ani paměť místo výpočtu (není co počítat), ani pravidla (nejsou), ani jádro (není).

### 5.4 R17: dobrý audit špatné otázky

R17 správně rozebral, odkud se vzalo 6,53 %: čteč se 17 příznaky, jednoslovná odpověď se stropem 42 %, pyramida
do pokusu vůbec nezapojená. [K] To je poctivá práce a patří jí uznání. Výsledek pro pyramidu: jako výběr odstavce
dala 48,13 %, plochá paměť bez větvení 48,13 %, logistická regrese nad stejnými příznaky 54,40 %. [K] Skok z 8,6
na 46,8 % udělala výměna čteče za předtrénovaný DistilBERT.

Všimni si, co ten skok říká o celé řadě: **jakmile do pokusu poprvé vstoupil skutečný předtrénovaný model, přebil
všechno ostatní.** To je stejný závěr jako v kap. 8.

### 5.5 R18: ručně napsaný interpret se třinácti přepínači

`r18/raster.cpp` má 101 řádků. Pro každý příběh pole 64 odkazů, pět operací na sloveso (nic; zapiš odkaz jedním
nebo druhým směrem; zapiš vyřešený cíl jedním nebo druhým směrem), tři způsoby čtení historie. [K] Parser
v `prepare.py` má ručně vypsaných 13 entit a 12 sloves, ručně řeší zájmena a spojky. [K] „Učení“ volí pro každé
z 12 sloves jednu z pěti operací a jeden ze tří způsobů čtení.

Dopočítal jsem, co se tedy učí [P]:

- Ze 732 milionů možných programů (5¹² × 3) dává 100 % právě 16: čtyři slovesa pohybu mají dvě rovnocenné
  operace, všechno ostatní jednu. **Naučená informace je 25 bitů.** Všechno ostatní napsal člověk.
- Deset příběhů na typ úlohy stačí na 98,8 až 99,4 %, šedesát na 99,3 až 100 %.
- Výsledek je tedy: třídy sloves (jít, vzít, položit) jdou odvodit z několika desítek příkladů, **když je model
  světa zadrátovaný předem**. To je pravda o silném předpokladu, ne o architektuře.

Srovnání „ADN-R 100 %, Transformer 87,7 %“ [R] staví interpret s vestavěným světem proti síti s 54 774 parametry,
která se ten svět učí z 1 000 příkladů na úlohu. bAbI vyrábí simulátor (Weston a kol. 2015) [L], takže kdo simulátor napíše znovu, má 100 %. README R18 to přiznává
řádkem o ručním simulátoru. [K] Druhý pokus (šíření po
hranách tří ručně zadaných typů se známým číslem úlohy) se učí vybrat tři kroky ze sedmi možností. Skládání
vztahů v grafu s učeným výběrem cesty je rovněž známé (Neural LP, TensorLog). [L]

R18 má jednu cennou vlastnost: je to poprvé od R11, kdy rastr něco **počítá**, a ne jen vybavuje. Jenže neříká nic
o ceně proti LLM, a to je otázka, kvůli které ADN-R existuje.

---

## 6. Zprávy majiteli proti README

Tabulka porovnává, co stojí ve zprávě v rozhovoru [R], a co říkají data v repozitáři [K][P].

| Kolo | Zpráva majiteli | Data |
|---|---|---|
| R10 | „Adresování může nahradit část numerických výpočtů ✅ Potvrzeno“ | BPB je z konstrukce stejné jako četnostní kontrola; proti ní 10× nevyšlo |
| R11 | „snížit spotřebu RAM o 69 % a velikost uloženého modelu o 74 %“ | proti vlastnímu neoptimalizovanému formátu téže tabulky, ne proti síti; síť stejné kvality nikdo nehledal |
| R12 | „Tvoje připomínka se experimentálně potvrdila“; průběžný výběr +1,15 % | při stejné velikosti +0,39 %; náhodné dělení porazilo oborové; README: „za průlom v ceně provozu výsledek nepovažujeme“ |
| R12 | tabulka „Konzervativní úspěch 2× … Revoluční 100×“, „ekvivalent 140 miliard parametrů“ | žádné měření, ze kterého by šla odvodit jediná buňka té tabulky |
| R13 | „stačilo aktivovat čtyři z 1 024 oblastí, pouze 0,39 %“ | celé spodní patro přispívá 0,05 % |
| R13 | „Přibližně 80 % spodních oblastí vykázalo kladný přínos“ | součet všech těch přínosů je 0,05 %; na 3 901 oknech pomohly, na 5 839 uškodily |
| R14 | „Více než 10× komprese dodatečných pravidel ✅“ | 0,5 MB z 10 MB, polovina zisku pryč |
| R14 | „Dodatečné učení bez kompletního přetrénování ✅“ | zisk 0,39 % obsahuje vliv dalších dat a delšího klíče, což README říká |
| R15 | „Jak široké schopnosti jsme otestovali“ (96,49 %, 85,04 % …) | paměť zhoršila všech sedm hotových klasifikátorů, průměrně o 7,7 bodu |
| R16 | „Přesnost vybavení 99,94 %“, „funkční základ paměti, která může růst“ | vybavení naučených náhodných klíčů; přesná tabulka je 2,6× menší a má 100 % |
| R18 | „ADN-R – učená pravidla rastru 100 %, Transformer 87,7 %“ | 25 naučených bitů v ručně napsaném interpretu; ruční simulátor 100 % |

Omezení ve zprávách většinou jsou, ale na konci a menším písmem než nadpis. Majitel to po R16 pojmenoval sám:
„vždycky mi tvrdíš, že to je super nadějný, a na konci se dostaneme někam do slepé uličky“. [R] Má pravdu
a příčina je ve formě zpráv, ne v číslech. **Návrh: první tabulka každé zprávy majiteli je doslovná kopie verdiktu
z README a první řádek je srovnání s nejlevnější kontrolou.**

---

## 7. Kde se ztratila nit

1. **Po R11 se měl postavit díl C a nepostavil se.** R11 skončilo poctivě: rastr sám je tabulka, proti
   optimalizované kontrole 2× nevyšlo, disk místo RAM nefunguje. Logický další krok podle zadání byl hybrid
   s jádrem a měření ceny při stejné kvalitě. Místo toho přišla segmentace.
2. **Každý nápad majitele se hned postavil, a to nad ten předchozí.** Obory (R12), pyramida a růst (R13), tři
   směry naráz (R14), „nacpat maximum“ a opakování (R15), mazání a přidávání ve spánku (R16). Majitel přemýšlí
   nahlas, to je jeho role. Role výzkumníka je nápad zapsat, říct, kterým pokusem se dá oddělit od ostatních,
   a nepustit ho do kódu, dokud předchozí otázka nemá odpověď.
3. **S každým kolem se změnila úloha i metrika.** Bity na bajt na zprávách (R10–R14), přesnost sedmi klasifikací
   a vybavení náhodných klíčů (R15–R16), přesná shoda odpovědi na SQuAD (R17), přesnost na bAbI (R18). Mezi nimi
   nevede žádné číslo. README R15 to říká přímo: „výsledky nelze sčítat do výkonu jednoho modelu“. [K]
4. **Jedno jméno pro pět mechanismů.** Tabulka kontextů (R10–R11), směs tabulek se stromem z k-means (R12–R14),
   čítače na náhodných adresách (R15–R16), výběr odstavce (R17), ukazatelový stroj (R18). Majitel čte „pyramida
   má 99,94 %“ a „pyramida má 6,53 %“ jako dvě čísla o jedné věci. Nejsou.
5. **Stavový soubor nedrží stav.** `RESEARCH.md` má v nadpisu „po R18“, v patičce „aktualizovaný k R09“ a jeho
   „otevřený strom pro R10+“ je dvanáct větví z éry R01–R08, z nichž žádná není ADN-R. [K] Definice ADN-R
   a kritérium 10× nejsou v repozitáři nikde, jen v rozhovoru. `adn/README.md` končí u R05 a o ADN-R v něm
   není slovo. [K] Kdo začíná nové kolo s čistým kontextem, nemá odkud zjistit, co je cíl. Tohle
   je nejspíš to, co majitel vnímá jako „problém s kontextem“, a dá se to opravit jednou stránkou (kap. 10).
6. **Chybí laťka z reálného světa.** Všechny modely se učí od nuly na nejvýš 10 MB textu. V tom režimu vyhrává
   tabulka nad sítí, protože síť se nestihne nic naučit, a vzniká dojem, že paměť nahrazuje výpočet. Jakmile se
   vedle postaví předtrénovaný model, obraz se otočí (kap. 8).
7. **Nic se nezavírá.** „Všechny větve zůstávají otevřené. Rozdíl do jednoho procentního bodu sám o sobě nestačí
   k vyřazení.“ [K] Větev, kterou nejde zavřít, nejde ani potvrdit, a řada pak nemá konec.

---

## 8. Jediný velký efekt: malé jádro + rastr zkušeností

Tohle je pokus, který ADN-R potřebovalo od R11. Udělal jsem ho v nejmenší poctivé podobě [P]:

- **Jádro:** veřejné předtrénované GPT-2 ve čtyřech velikostech (82, 124, 355 a 774 milionů parametrů), beze
  změny, bez doučování. Na těchto datech se neučila (že některé zprávy byly v jejich předtréninku, vyloučit nejde).
- **Rastr:** tentýž odhad jako v `r09/ngram.py` a `r10/raster.cpp`, jen nad tokeny jádra místo bajtů, kontext
  0 až 3 předchozí tokeny, postavený ze **stejných 110 000 trénovacích oken jako R11** (10,7 MB textu, 3,96 milionu
  uložených dvojic).
- **Dohromady:** p = w · p(jádro) + (1 − w) · p(rastr), jedna váha pro každou délku nejdelšího kontextu, který
  rastr zná. Váhy vybrané jen na 590 potvrzovacích oknech, na test použité jednou.
- **Test:** Codexových 7 000 oken R11. Bity se počítají za celé okno a dělí 96, takže první bajt jde k tíži
  jazykového modelu. „Nová okna“ jsou ta, která s žádným trénovacím oknem nesdílejí doslovný úsek 32 bajtů. U metriky „posledních 65
  bajtů“ rozděluji bity tokenu rovnoměrně na jeho bajty.

**Tabulka 1. Celý test R11, 7 000 oken, bity na bajt** (nižší je lepší)

| Model | Parametry | Celé okno (metrika R11) | Posledních 65 bajtů (metrika R12–R14) | Celé okno, jen nová okna (70 %) |
|---|---:|---:|---:|---:|
| bajtový rastr hloubky 5 z R11, 17,8 MB | | 1,825 | 1,739 | 1,924 |
| Codex A+B+C z R14, 10,9 MB | | | 1,715 | |
| tokenový rastr sám | | 1,729 | 1,586 | 1,925 |
| distilgpt2 | 82 mil. | 1,795 | 1,544 | 1,801 |
| **distilgpt2 + rastr** | 82 mil. | **1,445** | **1,244** | **1,561** |
| gpt2 | 124 mil. | 1,751 | 1,465 | 1,757 |
| **gpt2 + rastr** | 124 mil. | **1,417** | **1,202** | **1,528** |

Zisk z rastru: −19,5 % [−20,0; −19,0] u distilgpt2, −19,1 % [−19,5; −18,6] u gpt2; na nových oknech −13,3 % a −13,1 %.

**Tabulka 2. Čtyři velikosti jádra na stejných 2 000 oknech; 32 bajtů dáno, dalších 65 hodnoceno**

| Jádro | Parametry | Všechna okna: samo | s rastrem | Nová okna (1 397): samo | s rastrem | zisk |
|---|---:|---:|---:|---:|---:|---:|
| distilgpt2 | 82 mil. | 1,556 | 1,253 | 1,554 | 1,378 | −11,3 % |
| gpt2 | 124 mil. | 1,477 | 1,212 | 1,478 | 1,328 | −10,1 % |
| gpt2-medium | 355 mil. | 1,384 | 1,159 | 1,390 | 1,267 | −8,9 % |
| gpt2-large | 774 mil. | 1,348 | 1,133 | 1,355 | 1,238 | −8,7 % |

**Tabulka 3. Malé jádro s rastrem proti většímu jádru bez rastru** (nová okna, párově, 95% interval přes okna)

| Malé jádro + rastr | Větší jádro samo | Kolikrát větší | BPB | Rozdíl |
|---|---|---:|---|---|
| 82 mil. | 355 mil. | 4,3× | 1,378 proti 1,390 | −0,9 % [−2,0; +0,1], tedy stejné |
| 82 mil. | 774 mil. | 9,4× | 1,378 proti 1,355 | +1,7 % [+0,6; +2,8], o málo horší |
| 124 mil. | 355 mil. | 2,9× | 1,328 proti 1,390 | −4,5 % [−5,5; −3,5] |
| 124 mil. | 774 mil. | 6,2× | 1,328 proti 1,355 | −2,0 % [−3,0; −1,0], lepší |
| 355 mil. | 774 mil. | 2,2× | 1,267 proti 1,355 | −6,5 % [−7,6; −5,5] |

Na všech oknech včetně těch, která se v tréninku opakují, je i nejmenší jádro s rastrem lepší než 9,4× větší jádro
bez něj: −7,0 % [−8,3; −5,8].

Co z toho plyne:

- **Laťka.** Nejmenší skutečný jazykový model bez znalosti domény (1,795) je lepší než bajtový rastr (1,825) i než
  všechno z R12–R14: na metrice těch kol (posledních 65 bajtů) má 1,544 proti Codexovým 1,715. Na nových oknech
  vede nad rastrem o 6 % (1,801 proti 1,924).
- **30 % testu se doslova opakuje v tréninku.** Agenturní zprávy se v AG News opakují a `data.py` vyřazuje jen
  přesně stejná okna. Rastr z toho těží: na nových oknech má 1,924, ne 1,825. Tohle platí pro všechna čísla R11–R14
  a v žádném README to není. Pro paměť je to legitimní zisk (opakování je přesně to, co má paměť chytat), ale musí
  se vykazovat zvlášť.
- **Rastr přidaný k jádru pomáhá o řád víc než cokoli jiného v řadě.** −19,5 % [−20,0; −19,0] u nejmenšího
  jádra, na nových oknech −13 %. Pro srovnání: celá věž R12–R14 dala −3,0 %, směrování v R01–R09 nic.
- **Paměť nahrazuje velikost jádra.** Na novém textu s daným kontextem dorovná jádro s rastrem jádro čtyřikrát až
  šestkrát větší bez něj (tabulka 3). Když se text smí opakovat, je to přes devět. **Tohle je první změřená
  „ekvivalentní velikost“ v celé řadě**, a je to násobek v jednotkách, ne v desítkách.
- **Zisk s velikostí jádra pomalu klesá:** −11,3 %, −10,1 %, −8,9 %, −8,7 %. Čím chytřejší jádro, tím méně mu
  jednoduchá paměť přidá. U dnešních velkých modelů proto čekej méně, ne víc. [O]
- **Proč srovnávám na metrice R12–R14.** Na celém okně nejsou větší jádra spolehlivě lepší (355 mil.: 1,774; 124
  mil.: 1,762). Okno začíná uprostřed slova a bez kontextu, a o výsledku pak rozhoduje prvních pár tokenů. Jakmile
  má jádro 32 bajtů kontextu, pořadí podle velikosti je čisté.
- **Cena.** Dotaz do rastru je pár skoků v paměti. Rastr má desítky MB a jde aktualizovat přidáním řádku, bez
  tréninku. To je přesně vlastnost, kterou majitel od ADN-R chce: zkušenost se ukládá za provozu.

**Co ten pokus neříká** (a co musí R19 doplnit):

1. Jádro doménu nikdy nevidělo. Poctivá kontrola je totéž jádro **doučené** na stejných 10,7 MB. Jestli doučení
   dá stejný zisk, pak rastr šetří trénink, ne velikost jádra. Literatura říká, že paměť pomáhá i modelu, který se
   na stejných datech učil (kNN-LM: 18,65 → 15,79 perplexity se stejnou trénovací sadou jako pamětí) [L], ale tady
   to změřené není.
2. Okna mají 97 bajtů. Jádro je tím znevýhodněné, na dlouhých dokumentech se poměr může posunout.
3. GPT-2 je z roku 2019. U dnešních malých modelů může být zisk jiný.
4. Měří se předpověď textu v bitech, ne správnost odpovědí. Paměť pomáhá tam, kde se text opakuje. Úsudek
   nenahrazuje.
5. Jeden běh, intervaly jen přes výběr oken. Velikost rastru neoptimalizovaná.

**Proč úspora nemůže být po tokenech.** Původní představa je „rastr odpoví, co zná, a jádro se zavolá jen na
neznámé“. U Transformeru to po jednotlivých tokenech nefunguje: každý token musí jádrem projít jako vstup, jinak
jádro neví, co bylo řečeno. [O] Úspora proto přichází třemi jinými cestami: **menším jádrem** (měřeno výš), **celými
dotazy, které se vůbec nepočítají** (mezipaměť odpovědí, kaskáda), a **vyhledávací vrstvou uvnitř sítě** (Engram,
Memory Layers). Tohle je nejdůležitější konstrukční korekce k původnímu nákresu.

---

## 9. Kam dál

### 9.1 Větve: co nese a co zavřít

| Větev | Důkaz | Návrh |
|---|---|---|
| **Paměť zkušeností + předtrénované jádro** | kap. 8: −19,5 % (nová okna −13 %); jádro s rastrem ≈ jádro 4× až 6× větší; R11 v malém: −2,5 % | **hlavní směr, R19** |
| **Paměť hotových výsledků a kaskáda na úrovni celých dotazů** | princip ověřený v praxi [L]; v řadě zatím jen na bajtech | **hlavní směr pro použití ve firmě** |
| Kopírování z nedávné historie | R13: největší díl zisku věže; R14: s delší historií roste | ponechat jako součást rastru |
| Rastr sám jako náhrada sítě | kap. 5.1 a 8: končí pod nejmenším LLM | zavřít jako cíl, ponechat jako díl A |
| Oborová segmentace kvůli RAM | R11: 256 dotazů = 99,6 % modelu; R12: 8× pomalejší, +0,39 % | zavřít |
| Pyramida, spodní patra, větší stromy | R13: 0,05 %; R14: větší = horší; R17: stejné jako plochá paměť | zavřít |
| Růst, mazání a spánek na náhodných klících | R16: přesná tabulka menší a přesnější | zavřít; vrátit se, až bude paměť, která něco nese |
| Další zmenšování formátu tabulky | R11 hotovo | zavřít jako splněné |
| Vlastní čteč a otázky na SQuAD | R17: rozhodl předtrénovaný model | zavřít |
| bAbI a ručně psané interprety | kap. 5.5 | zavřít |
| „Obecná pravidla“ (díl B) | R10: 0,81 % na textu | odložit; otevřít jen s pokusem na skutečných datech |
| Směrování, přepojování a dvojí průchod z R01–R09 | příloha A: čtyřikrát nula, kontroly v šumu | zavřít |

### 9.2 R19: jeden rozhodující pokus

**Otázka:** O kolik menší jádro stačí, když má rastr zkušeností z domény?

**Krok 0, povinný:** zopakuj tabulku z kap. 8 na číslo (`llm_raster.py`). Dokud nesedí, nic dalšího.

**Uspořádání:**

- Jádra: jedna rodina veřejných předtrénovaných modelů, nejméně čtyři velikosti v rozpětí aspoň 10×.
- Data: dva doménové korpusy s dlouhými dokumenty (okna 512 až 2 048 bajtů), dělené **podle dokumentů a času**:
  paměť / validace / test. Test se otevře jednou.
- Varianty pro každou velikost: jádro samo; jádro + rastr; **jádro doučené na textu paměti**; doučené + rastr.
  K tomu rastr sám.
- Rastr: nejdřív tenhle jednoduchý (tokeny, kontext 0–3). Až potom delší kontext přes sufixové pole a vyhledávání
  podle podobnosti, vždy jako samostatný krok.
- Vykazovat zvlášť text, který se v paměti doslova opakuje, a text nový.
- Cena: velikost v RAM a na disku, čas na token na stejném stroji, počet průchodů jádrem. Jedna křivka kvalita ×
  cena pro každou variantu.

**Hlavní číslo:** kolikrát větší jádro *bez paměti* je potřeba, aby dorovnalo malé jádro *s pamětí*, na novém textu.
To je „ekvivalentní velikost“ změřená, ne odhadnutá.

**Práh, zapsaný předem:** úspěch, když malé jádro s rastrem dorovná na novém textu jádro aspoň 4× větší (jako
v kap. 8, tentokrát na dlouhých dokumentech a dvou korpusech) **a** když proti doučenému jádru zbude aspoň polovina
zisku. Při nesplnění se větev zavírá. Strop: dvě kola.

**Teprve po úspěchu:** úloha se správnou a špatnou odpovědí (otázky nad dokumenty paměti), kaskáda a mezipaměť
celých odpovědí, cena za správnou odpověď.

### 9.3 Praktická cesta pro majitele

Princip ADN-R jde použít hned, bez nové architektury, na úrovni celého systému. V CNC Sales OS to znamená:

1. **Paměť výsledků.** Co už jednou AI rozhodla a člověk potvrdil (kategorie e-mailu od téhož odesílatele, číslo
   výkresu ze stejného PDF, spárování objednávky s nabídkou), se příště najde, ne počítá.
2. **Rastr zkušeností = vlastní historie firmy.** Staré nabídky, objednávky a e-maily jako vyhledatelná paměť
   (modul 9 je přesně tohle). Malý model s touhle pamětí zvládne to, na co by bez ní byl potřeba velký.
3. **Kaskáda.** Pravidlo nebo paměť → malý model → velký model jen tam, kde si malý není jistý. Práh jistoty se
   nastaví na ověřených případech.
4. **Jedno měřítko:** cena za správně vyřízený případ a podíl případů, které se k velkému modelu vůbec nedostaly.

Tohle je místo, kde se „dramatická úspora“ dá čekat nejdřív, protože firemní pošta a poptávky se opakují mnohem
víc než obecný text. [O] A výsledky jsou hned k užitku, i kdyby R19 dopadlo záporně.

---

## 10. Pravidla, aby se nit neztratila znovu

**Karta ADN-R.** Jedna stránka v `adn/experiments/ADN-R.md`, kterou každé kolo nejdřív přečte a na konci
aktualizuje. Návrh obsahu:

```
CÍL        Stejná kvalita s několikanásobně menším jádrem díky paměti zkušeností. Měří se cenou při stejné kvalitě.
DÍLY       A paměť místo výpočtu · B obecná pravidla · C malé jádro pro neznámé
METR       jeden pevný test, bity na bajt + velikost + čas; nový a opakovaný text zvlášť
LAŤKA      předtrénované jádro samo (tabulka z oponentury, kap. 8)
STAV       A: tabulka kontextů, končí pod nejmenším LLM · A+C: jádro s rastrem ≈ jádro 4× až 6× větší (nový text) · B: neprokázáno
ZAVŘENO    seznam z kap. 9.1 s číslem, které větev zavřelo
OTÁZKA     jedna, ta právě řešená
PRÁH       číslo a co se stane při nesplnění
FRONTA     nápady majitele, které čekají, a pokus, kterým se každý dá oddělit
```

**Postup:**

1. Jedno kolo, jedna otázka, jeden práh, napsané předem do `PLAN.md`.
2. Nový nápad majitele jde do fronty. Do kódu až poté, co má předchozí otázka odpověď.
3. Úloha a metrika se během větve nemění. Nová úloha = nová větev s vlastní kartou.
4. Každý mechanismus má vlastní jméno. „Rastr“ je tabulka kontextů z R10 a nic jiného.
5. Ke každému výsledku nejlevnější kontrola: totéž bez nového dílu při stejné velikosti a stejném množství dat.
6. Laťka je vždy skutečný předtrénovaný model, ne síť učená pár minut.
7. Zpráva majiteli začíná kopií verdiktu z README. Žádné tabulky násobků a ekvivalentních parametrů bez měření.
8. Větev se zavírá, když dvakrát po sobě nepřekročí práh. Znovu se otevře jen s novým důvodem.
9. `RESEARCH.md` a `adn/README.md` uvést do souladu se skutečností: doplnit R06–R18 a jednu větu o tom, jak se
   experimenty mají k rozhodnutí z 30. 12. (původní ADN odložena, nejdřív MCAD a MLab).

---

## 11. Co už je vymyšlené

Všechno [L]: cituji z paměti, ověř si to dřív, než se o to opřeš. Část těch prací našel už ChatGPT na začátku
rozhovoru [R].

| Co je v ADN-R nebo v R10–R18 | Jak se tomu říká | Kde to najdeš |
|---|---|---|
| paměť zkušeností + menší jádro = kvalita většího modelu | retrieval-augmented LM | RETRO (Borgeaud a kol. 2021, arXiv:2112.04426): srovnatelné s modely s 25× více parametry při vyhledávání ve 2 bilionech tokenů; kNN-LM (Khandelwal a kol. 2019, arXiv:1911.00172) |
| tabulka n-gramů přimíchaná k LLM | ∞-gram | infini-gram (Liu a kol. 2024, arXiv:2401.17377): samotná tabulka nad biliony tokenů trefí asi 47 % dalších tokenů, přimíchaná k LLM snižuje perplexitu |
| vyhledávací tabulka n-gramů přímo uvnitř sítě | podmíněná paměť | Engram (DeepSeek 2026, arXiv:2601.07372, podle rozhovoru) |
| učená paměť klíč–hodnota jako vrstva sítě | memory layers, product-key memory | Memory Layers at Scale (Meta 2024, arXiv:2412.09764); Lample a kol. 2019 |
| aktivní jen část modelu | mixture of experts | Shazeer a kol. 2017 (arXiv:1701.06538); u dnešních velkých modelů bývá aktivní zlomek parametrů. Šetří výpočet, ne RAM: všichni experti musejí být po ruce, což je totéž, co ukázal test s diskem v R11 |
| levný model napřed, drahý jen když je potřeba | kaskáda, směrování dotazů | FrugalGPT (Chen, Zaharia, Zou 2023, arXiv:2305.05176) |
| uložený výsledek místo nového výpočtu | mezipaměť odpovědí, mezipaměť promptu | běžná součást provozu LLM; v teorii memoizace |
| rastr R10–R11 | PPM, Witten–Bellovo vyhlazení, Aho–Corasickův automat | Cleary a Witten 1984; Witten a Bell 1991; Aho a Corasick 1975 |
| lepší odhad pro dlouhé kontexty | Kneser–Ney | Chen a Goodman 1998 |
| prořezávání a úsporné uložení (R11) | prořezávání n-gramů, KenLM | Stolcke 1998; Heafield 2011 |
| směs tabulek podle tématu (R12) | tematické směsi n-gramů | Kneser a Steinbiss 1993; Iyer a Ostendorf 1999 |
| kopírování z nedávné historie (R13) | cache model, match model | Kuhn a De Mori 1990; kompresory PAQ |
| vážení více prediktorů podle kontextu (R13–R14) | context mixing | PAQ (Mahoney 2005), cmix |
| čítače na adresách z náhodných projekcí (R15–R16) | n-ticový klasifikátor, WiSARD, řídká distribuovaná paměť | Bledsoe a Browning 1959; Aleksander a kol. 1984; Kanerva 1988 |
| dělení přetížené přihrádky, odkládání na disk (R16) | rozšiřitelné hašování, stránkování, LSM strom | Fagin a kol. 1979; O'Neil a kol. 1996 |
| kombinace aktivních buněk aktivuje další (původní nákres) | produkční systémy; ukládání výsledků pravidel | Rete (Forgy 1982); Soar a chunking (Laird, Rosenbloom, Newell 1986) |
| příběhy s přenášením předmětů (R18-A) | bAbI; sítě s pamětí entit | Weston a kol. 2015 (arXiv:1502.05698); MemN2N (arXiv:1503.08895); EntNet (arXiv:1612.03969) |
| učený výběr cesty v grafu vztahů (R18-B) | diferencovatelné učení pravidel | Neural LP (Yang, Yang, Cohen 2017, arXiv:1702.08367); TensorLog |
| bity na bajt + velikost + čas na CPU | Large Text Compression Benchmark, Hutter Prize | mattmahoney.net/dc/text.html |

Starší odkazy k R01–R09 (sdílení vah, RigL, SET, opakování starých příkladů, kNN-LM nad reprezentacemi) jsou
v příloze A.

---

## 12. Co je na té práci dobré

Nechci, aby to pod kritikou zapadlo.

1. **Všechno jde zopakovat.** Data podle SHA-256, pevná semena, CSV v repozitáři. Sedm kol jsem přepočítal na číslo.
2. **README nepřehánějí.** „Za průlom v ceně provozu výsledek nepovažujeme“, „výsledky nelze sčítat do výkonu
   jednoho modelu“, „pro pouhé uložení těchto párů je jednodušší tabulka výhodnější“, „není prokázána výhoda nad
   běžným symbolickým výpočtem“.
3. **Stavíš si vlastní protivníky.** Četnostní kontrola po R09, náhodné dělení v R12, přesná tabulka v R15,
   logistická regrese v R17, ruční simulátor v R18. Každý z nich shodil hlavní tvrzení vlastního kola a tys ho
   stejně zveřejnil.
4. **R17 je audit, jaký má být:** stejné otázky, párově, po jedné změně.
5. **Negativní výsledky jsou cenné a jsou tu:** disk místo RAM nefunguje (R11), segmentace nešetří (R12), větší
   strom nepomáhá (R14), opakování samo kapacitu nezvýší (R16).

Řemeslo je v pořádku. Chybí pevná otázka, pevný metr a laťka z reálného světa.

---

## 13. Dodatek: původní myšlenka majitele a odpověď na R19 krok 0

Po zveřejnění se staly dvě věci. Majitel upřesnil, z čeho ADN-R vzniklo. A Codex zopakoval kapitolu 8 a přidal
vlastní kontrolu (`adn/experiments/r19`, commit `e533eda7`). Obojí mění obraz.

### 13.1 Původní myšlenka má tři páky

Majitel ji 31. 12. popsal takto. V síti je mnoho duplicitních čísel. Stačila by uspořádaná tabulka vah
(„šachovnice“, ve které se nehledá), na kterou se výpočet odkazuje, a pokaždé jen na malou skupinu vah. A víc
takových úsporných jader, odborníků, předává výsledek hodnotiteli, který ho vrací, dokud není dobrý. Pyramida
znamená totéž rozdělené na menší odborné části.

To jsou tři různé páky. Každá šetří něco jiného:

| Páka | Co šetří | Jak se tomu říká | Co o ní říká řada R01–R18 |
|---|---|---|---|
| 1. Tabulka vah: málo různých čísel, spoj nese jen adresu | paměť (bity na spoj) | kvantizace, sdílení vah | netestováno; dotklo se jí jen R01 (jeden blok použitý opakovaně: 34 528 → 20 368 parametrů při stejné přesnosti) [K] |
| 2. Výpočet sáhne jen na malou skupinu | výpočet (počet použitých spojů) | vyhledávací tabulky, směs odborníků, paměť + menší jádro | směrování R01–R09 na nule; rastr + jádro v kap. 8 |
| 3. Odborníci a hodnotitel, který vrací | počet dotazů na drahý model, nebo kvalitu | kaskáda, směrování dotazů, kritik | nepostaveno (13.3) |

Dvě věcné poznámky k páce 1:

- **Matice vah už šachovnice je.** Váha v řádku 5 a sloupci 8 leží na známém místě a síť nikdy nic nehledá.
  Uspořádání samo proto nešetří nic. Šetřit jde jen tím, že se v tabulce opakuje málo různých hodnot.
- **Spoj zůstává.** I když všechny spoje sdílejí 16 hodnot, každý spoj potřebuje svou adresu (4 bity) a při výpočtu
  se musí projít. Tabulka vah proto šetří paměť, ne počet operací. Strop dávají bity na spoj: z 16 bitů na 4 je
  to čtyřikrát. Nepřímo zrychluje taky: méně bajtů se rychleji přesouvá a s několika hodnotami jde násobení
  nahradit sčítáním nebo vyhledáním (BitNet, T-MAC). [L]

**Co s myšlenkou udělal ChatGPT.** První oddíl přepisu se jmenuje „Opakování vah v LLM“ a odpověď začíná větou, že
nový nápad je „podstatně zajímavější … než pouhá komprese vah existujícího LLM“. [R] Páka 1 tedy na stole byla
a jednou větou se odložila. Návrh ADN-R pak věrně rozepisuje to, co majitel v té zprávě řekl (buňky, které podle
uložených čísel rozsvěcují další buňky), jen v nejradikálnějším čtení: uložená pravidla místo vah. Pro to čtení si
ChatGPT hned sám spočítal kombinatorickou explozi.

Ten text nelže. Jeho počty sedí (5 × 10¹¹ dvojic, 1,67 × 10¹⁷ trojic, 2,67 EB) [P], věta o R04 odpovídá README
R04 [K], výhrada, že náhodný přístup do paměti může být pomalejší než násobení matic, je správná a je to nejdůležitější
věta celého návrhu, a poslední odstavec přiznává, že jde o netestovanou hypotézu a že název ADN-R, jádro i kritéria
jsou návrhy ChatGPT. Slabiny jsou jinde: lichotivý úvod, který odsunul ověřenou polovinu myšlenky; tabulka
v oddílu 5 staví vedle sebe fakta o LLM a přání o ADN-R; příbuzné práce v oddílu 8 jsou vzdálené (celulární
automaty, hypergrafy) a ty nejbližší (kvantizace, směs odborníků, kaskády) chybí. Skutečný problém jsou až
pozdější zprávy o výsledcích (kap. 6).

### 13.2 Páka 1 změřená: tabulka vah

Pokus (`weight_table.py`) [P]: každou matici vah předtrénovaného GPT-2 přepíšu tak, aby obsahovala jen K různých
čísel. Tabulku K hodnot určí jednorozměrný k-means a každý spoj dostane adresu nejbližší hodnoty. Žádné doučování,
žádná data. Je to nejhrubší podoba myšlenky, tedy dolní odhad toho, co umí. Varianta „na neuron“ dává vlastní
tabulku každému sloupci matice. Test: prvních 1 000 oken R11, 32 bajtů dáno, dalších 65 hodnoceno. Velikost =
adresy + tabulky; přesné váhy počítám po 16 bitech, jak se modely běžně ukládají.

| Jádro | Přesné váhy | 256 hodnot na matici (8 bitů) | 16 hodnot na neuron (4,2 bitu) | 8 hodnot na neuron (3,1 bitu) |
|---|---|---|---|---|
| distilgpt2, 82 mil. | 164 MB · 1,547 | 82 MB · +1,2 % | 42 MB · +8,8 % | 32 MB · +16,1 % |
| gpt2, 124 mil. | 249 MB · 1,471 | 125 MB · +1,1 % | 65 MB · +6,6 % | 48 MB · +15,1 % |
| gpt2-medium, 355 mil. | 710 MB · 1,381 | | 185 MB · +5,2 % | 137 MB · +14,3 % |
| gpt2-large, 774 mil. | 1 548 MB · 1,344 | | 401 MB · +1,0 % | 298 MB · +4,2 % |

V buňkách je velikost a zhoršení BPB proti přesným vahám téhož jádra (intervaly do ±0,7 bodu, v
`results/weight_table_pairs.csv`). Jedna tabulka 16 hodnot na celou matici stojí 5,5 až 11,5 %, jedna tabulka
8 hodnot na matici model rozbije (+62 % a +96 %).

Co z toho plyne:

- **Předpoklad platí.** 256 hodnot na matici místo milionů různých čísel stojí 1,1 %. Polovina paměti skoro zadarmo.
- **Čím větší síť, tím míň jí hrubá tabulka vadí:** 16 hodnot na neuron stojí 8,8 → 6,6 → 5,2 → 1,0 %. To je
  přímá opora pro majitelovu intuici, že velké sítě nesou mnoho nadbytečných čísel. (Čtyři body, jedna rodina
  modelů, nejmenší vznikl destilací.)
- **Při stejné paměti vyhrává větší síť s hrubou tabulkou nad menší sítí s přesnými vahami:** gpt2-large se 16
  hodnotami (401 MB) je o 1,7 % [−2,1; −1,3] lepší než gpt2-medium přesně (710 MB); gpt2-medium se 16 hodnotami
  (185 MB) o 1,2 % [−1,7; −0,7] lepší než gpt2 přesně (249 MB); gpt2 s 256 hodnotami (125 MB) o 3,8 % lepší než
  distilgpt2 přesně (164 MB).
- **Páky 1 a 2 dohromady** (nová okna podle hranice 32 bajtů): gpt2 s 256 hodnotami + rastr zabírá 172 MB a je
  o 1,8 % [−3,3; −0,3] lepší než gpt2-large s přesnými vahami (1 548 MB). To je devětkrát méně bajtů a 6,2× méně
  spojů k výpočtu. gpt2-medium se 16 hodnotami + rastr (233 MB): −2,3 % [−3,8; −0,8].
  Výhrady: velké jádro může tabulku vah použít taky (401 MB za 1,0 %); přínos rastru závisí na podobnosti textu
  (13.4); chybí kontrola s doučením; 47,5 MB rastru je odhad při 12 bajtech na dvojici.

Co se o páce 1 ví [L]:

- Sdílení vah přes tabulku hodnot + prořezání + kódování: Deep Compression (Han, Mao, Dally 2015,
  arXiv:1510.00149), 35× až 49× menší obrazové sítě beze ztráty přesnosti.
- Adresa spočítaná funkcí místo uložené: HashedNets (Chen a kol. 2015, arXiv:1504.04788). Skupiny vah sdílející
  jeden záznam: product quantization (Stock a kol. 2019, arXiv:1907.05686).
- Dnešní praxe u jazykových modelů: 4 až 5 bitů na váhu s malou ztrátou, když se tabulka ladí na vzorku dat
  (GPTQ, arXiv:2210.17323; AWQ, arXiv:2306.00978). Tak se běžně spouštějí otevřené modely na vlastním stroji.
- Tři hodnoty (−1, 0, +1) při tréninku s tabulkou uvnitř: BitNet b1.58 (Ma a kol. 2024, arXiv:2402.17764).
  Vyhledávání místo násobení na procesoru: T-MAC (Wei a kol. 2024, arXiv:2407.00088).

**Verdikt k páce 1:** funguje, dává dvakrát až čtyřikrát méně paměti skoro zadarmo a s tréninkem snad k deseti.
Je to ale hotová a běžně používaná technika. Výzkumně tu není co objevovat, prakticky ji stačí zapnout.

### 13.3 Páka 3: odborníci, hodnotitel, pyramida

Jsou v ní dvě různé věci.

**Rozdělení na odborníky.** Směs odborníků s vrátným je z roku 1991 a její pyramidová podoba z roku 1994
(Jacobs, Jordan, Nowlan, Hinton; Jordan a Jacobs). Dnešní velké modely ji používají naplocho: při každém tokenu
běží jen několik odborníků z mnoha. [L] Šetří výpočet, ne paměť. Dvě zjištění:

- Odborníky si síť rozděluje sama a ne podle lidských oborů. U modelu Mixtral autoři dělení podle témat nenašli
  (arXiv:2401.04088) [L] a v R12 rovnoměrná směs čtyř náhodných částí porazila směs čtyř oborů (1,7682 proti
  1,8453). [K]
- Úspora vzniká jen tehdy, když na jeden dotaz běží málo odborníků. Tři odborníci, kteří běží všichni, stojí
  trojnásobek.

**Hodnotitel, který vrací.** Smyčka „navrhni, zhodnoť, oprav“ kvalitu zvedá, ale každé kolo je další výpočet
(Self-Refine, arXiv:2303.17651; debata modelů, arXiv:2305.14325; Mixture-of-Agents, arXiv:2406.04692). [L]
Výpočet šetří jen jako **kaskáda**: levný model odpoví, hodnotitel rozhodne, jestli to stačí, a drahý model se
volá jen na zbytek. FrugalGPT uvádí na vybraných úlohách až 98 % úspory nákladů při kvalitě nejlepšího modelu,
RouteLLM přes dvojnásobek. [L] Na úrovni tokenů je totéž spekulativní dekódování: malý model navrhuje, velký
jen kontroluje (arXiv:2211.17192). [L] Podmínka je vždy stejná: hodnotitel musí špatnou odpověď poznat. To je
slabé místo a měří se jen na úloze, kde je odpověď správně nebo špatně.

**V R12–R18 nic z toho není.** „Pyramida“ tam znamená tabulky četností rozdělené podle oboru a strom z k-means
(R12–R14) nebo větvenou hashovanou paměť (R15–R17). Výpočetní odborníci, hodnotitel ani návrat se nepostavili.
Výsledky těch kol proto o páce 3 neříkají nic kromě toho, že dělení podle lidských oborů nepomáhá.

### 13.4 K odpovědi Codexe (R19 krok 0)

1. **Reprodukce sedí a kontrola citlivosti taky.** Přepočítal jsem ji vlastním skriptem a vychází na číslo stejně
   [P]. Jádro se 124 miliony parametrů a rastrem proti jádru se 774 miliony bez rastru:

   | Okno je „nové“, když s tréninkem nesdílí úsek | Zbývá oken z 2 000 | Rozdíl |
   |---|---:|---|
   | 16 bajtů | 80 | +4,7 % [+1,3; +8,2], horší |
   | 24 bajtů | 814 | +1,1 % [−0,2; +2,3] |
   | 32 bajtů (kap. 8) | 1 397 | −2,0 % [−3,0; −1,0], lepší |
   | 48 bajtů | 1 784 | −6,0 % [−7,0; −4,9] |
   | 64 bajtů | 1 898 | −7,9 % [−9,0; −6,8] |

   Přijímám: **„jádro s rastrem ≈ jádro 6× větší“ platí při hranici 32 bajtů a s přísnější hranicí mizí.** Věty
   v kap. 1, 8 a 9 čti s touto výhradou. Dvě poznámky ke čtení tabulky. Přísnější filtr mění i druh textu: při
   16 bajtech zbývají 4 % oken a samotné velké jádro na nich má 1,619 místo 1,355, což sám píšeš. A paměť z principu
   pomáhá tolik, kolik se nový text podobá uloženému. To není vada měření, to je vlastnost páky 2, a rozhoduje
   o tom, kde se vyplatí.
2. **Obě opravy ke kap. 5.2 přijímám.** R14 hodnotí 64 pozic, věž je proti hlubšímu rastru lepší o 1,74 %,
   a poměr 6,7× se vztahuje k základnímu rastru. Čas hlubšího rastru nikdo neměřil.
3. **„Když tabulku dostanou oba, je menší jádro o 7,3 % horší.“** Správně a patří to do karty. Paměť neudělá
   z malého modelu velký, posune oba.
4. **„Šachovnici nezavírat.“** Ve věci se lišíme méně, než to vypadá: zavřít navrhuji větve podle čísel
   v kap. 9.1, ne myšlenku. Jenže věta „kompletní podoba se netestovala“ nejde vyvrátit, dokud položky nemají
   měřitelnou definici. Návrh, jak je zapsat do fronty:

   | Položka z tvého seznamu | Stav | Co by ji rozhodlo |
   |---|---|---|
   | adresovatelné buňky | není hypotéza: adresovatelné je každé pole | nic |
   | aktivace podle kombinace předchozích stavů | to je tabulka kontextů z R10 (díl A); pro delší kombinace exploze, kterou spočítal už první návrh | hotovo |
   | samostatně vznikající obecná pravidla | R10: 0,81 % na textu | pravidlo naučené na jedné rodině skutečných příkladů musí pomoct na oddělené rodině |
   | jádro jen při neznámé situaci | po tokenech nejde (kap. 8); jde po celých dotazech (kaskáda) nebo předčasným ukončením výpočtu ve vrstvách (CALM, arXiv:2207.07061 [L]) | podíl výpočtu, který se při stejné kvalitě ušetří |
   | ukládání nově vypočítaných výsledků | po tokenech nepřidá informaci, kterou jádro nemá; po dotazech je to mezipaměť schválených odpovědí | podíl opakovaných dotazů ve skutečném provozu a chybovost vrácených odpovědí |

5. **Plán R19 je dobrý** (dvojice zvolená předem, tři nerovnosti, výběr po dokumentech, citlivost na hranici).
   Dvě doplnění. Za prvé osa „bity na váhu“: každé jádro také s 256 a 16 hodnotami (`weight_table.py`, bez
   tréninku), aby vyšla jedna křivka kvalita × bajty pro páky 1 a 2 dohromady. Za druhé páku 3 zapsat do fronty jako
   samostatný pokus: kaskáda s hodnotitelem na úloze se správnou a špatnou odpovědí, měřeno cenou za správnou
   odpověď.

### 13.5 Co se mění v závěrech

- Rezoluce z kap. 1 platí s výhradou z 13.4: násobek velikosti jádra, který paměť nahradí, závisí na tom, jak moc
  se nový text podobá uloženému. Při hranici 32 bajtů 4× až 6×, při 24 bajtech už ne.
- Přibývá ověřená páka 1: 2× až 4× paměti. Je hotová, stačí ji použít.
- Páka 3 se v řadě netestovala. Její úsporná podoba je kaskáda s hodnotitelem, ne výbor odborníků, kteří běží
  všichni.
- Původní myšlenka majitele se tedy rozpadá na tři známé a fungující techniky, každou se stropem v jednotkách
  násobků. Dohromady se násobí jen zčásti a použít je může i velký model. Nová architektura z nich nevzniká;
  levný provoz na vlastním stroji ano.

---

## Příloha A. R01–R09 a moje přepočty

### A.1 R01–R09 na jedné stránce

| Kolo | Co vyšlo [K] | Verdikt [O] |
|---|---|---|
| R01 | jeden blok použitý opakovaně: 34 528 → 20 368 parametrů při stejné přesnosti; směrování nepotvrzené | sdílení vah je známé (Universal Transformer, ALBERT) |
| R02 | jednorázový výběr spojů 99,33 %, průběžné přepojování 99,28 % | přepojování neporazilo nejjednodušší kontrolu (SNIP, RigL, SET) |
| R03 | zrychlení hledání spojů jen při zarovnané struktuře | syntetické |
| R04 | hustá síť bez routeru 93,318 %, s routerem 93,334 %; při přenosu na jiný rukopis přidala paměť 32 vzorů na číslici 4,3 až 5,3 bodu všem variantám stejně (hustá 87,34 → 92,09 %) | směrování na nule; paměť vzorů pomáhá, ale ne díky ADN: samotné hlasování v příznacích husté sítě má 92,56 % |
| R05 | vyvážené opakování +8,51 bodu; oddělené hlavy +4,5; pevná řídká maska +2,66 proti husté | opakování a hlavy známé; maska možná artefakt jedné rychlosti učení |
| R06 | 0/4/16/64 směrů v rozpětí 0,09 bodu; přepojování −0,38 | vlastní kontrola ukázala, že pomáhá kapacita, ne směrování |
| R07 | přepojování −0,63 při šířce 448; část B: adaptivní +18 až +21 bodu proti zmrazenému | v části B chyběly triviální kontroly (A.3) |
| R08 | směrování +0,04 [−0,13; +0,22]; paměť při odpovídání +2,87 bodu | paměť pomáhá síti, která se učila 40 kroků |
| R09 | ADN −0,19 % (práh 1 %); četnostní tabulka 2,50 BPB proti 3,87 u sítí | poctivý negativní výsledek; četnostní kontrola je nejcennější krok řady |

Směrování dostalo šanci v R04, R06, R08 a R09 a čtyřikrát vyšlo na nulu. Přepojování čtyřikrát z pěti záporně.
Navrhuji obojí zavřít.

### A.2 R09: chybějící kontroly [P]

Codexův nezměněný `lm.py`, stejná semena 901, 902, 903:

| Model | Parametry | Test BPB | Průměr | Proti malé síti |
|---|---:|---|---:|---:|
| malý Transformer | 4 829 184 | 3,8756 · 3,8530 · 3,8719 | 3,8668 | |
| ADN (dva směry ze 16) | 4 955 232 | 3,8632 · 3,8517 · 3,8635 | 3,8595 | −0,19 % |
| stejný adaptér, router vidí konstantu | 4 955 232 | 3,8727 · 3,8607 · 3,8715 | 3,8683 | +0,04 % |
| obyčejná větev se stejným počtem parametrů | 4 955 136 | 3,8594 · 3,8654 · 3,8902 | 3,8717 | +0,13 % |
| dvojí průchod s adaptérem | 4 955 232 | 3,9582 · 3,9272 · 3,9231 | 3,9362 | +1,79 % |
| dvojí průchod bez adaptéru | 4 829 184 | 3,9605 · 3,9213 · 3,9467 | 3,9428 | +1,97 % |

Dvě sítě, které se liší jen 2,6 % parametrů navíc, se mezi semeny rozcházejí o ±0,4 %. To je šum testu a −0,19 %
leží uvnitř. Dvojí průchod škodí stejně s adaptérem i bez něj.

S 31× větším rozpočtem textu (šířka 128, tři bloky, 6,14 milionu cílů; semena 901 a 902):

| Model | Parametry | Test BPB | Proti malé síti |
|---|---:|---|---|
| malý Transformer | 640 128 | 2,3046 · 2,4109 | |
| obyčejná větev | 672 384 | 2,2994 · 2,3980 | −0,23 % · −0,54 % |
| ADN (dva směry ze 16) | 672 432 | 2,2694 · 2,4100 | −1,53 % · −0,04 % |
| stejná větev, spojité hradlo | 672 432 | 2,2682 · 2,4240 | −1,58 % · +0,54 % |
| větší Transformer (jen semeno 901) | 1 433 216 | 2,2784 | −1,14 % |

Oddělitelný efekt směrování není. Spojité hradlo vychází stejně jako výběr dvou směrů (test T1 z
[02-plan.md](02-plan.md)).

### A.3 R07-B: triviální kontroly [P]

Přesnost v % po poslední dávce, průměr 12 proudů, režim se změnami vztahů:

| Vstupy / povolené spoje | adaptivní | zmrazené | hustý | hustý, 8 největších vah | hustý + L1 |
|---|---:|---:|---:|---:|---:|
| 32 / 8 | 87,36 | 69,10 | 92,45 | 96,02 | 94,90 |
| 128 / 8 | 86,09 | 66,51 | 87,04 | 95,44 | 94,18 |
| 128 / 32 | 91,46 | 70,02 | 87,04 | 95,44 | 94,18 |
| 512 / 8 | 85,66 | 64,94 | 75,16 | 92,68 | 91,58 |
| 512 / 128 | 85,72 | 67,59 | 75,16 | 92,68 | 91,58 |

Obě triviální kontroly porážejí adaptivní přepojování ve všech pěti nastaveních o 2,7 až 9,4 bodu. Fér dodatek:
hustý model oříznutý na 32 nebo 128 vah místo osmi s adaptivním prohrává, a λ jsem vybral ze tří hodnot bez validace.

### A.4 Starší odkazy [L]

Sdílení vah mezi vrstvami: Universal Transformer (arXiv:1807.03819), ALBERT (arXiv:1909.11942). Přepojování:
RigL (arXiv:1911.11134), SET (arXiv:1707.04780), SNIP (arXiv:1810.02340). Opakování starých příkladů: Chaudhry a kol.
2019 (arXiv:1902.10486). Tři scénáře postupného učení: van de Ven a Tolias 2019 (arXiv:1904.07734). Rychlé váhy:
Ba a kol. 2016 (arXiv:1610.06258). Stejné ladění pro všechny varianty: Melis a kol. 2017 (arXiv:1707.05589).

V repozitáři už stojí a hodí se: tabulka variant a testy vyvratitelnosti T1–T4 v [02-plan.md](02-plan.md)
a pojistky proti samoúčelné smyčce (neměnná kritéria, strop na přepracování, závěrečný test mimo smyčku)
v [08-zrcadlo-virtualni-laborator.md](08-zrcadlo-virtualni-laborator.md). Byly psané pro MLab. Platí i tady.
