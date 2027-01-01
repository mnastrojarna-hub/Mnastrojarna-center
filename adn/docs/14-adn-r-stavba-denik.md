# ADN-R: stavba – deník a výsledky

> **Stav k 1. 1. 2027.** Navazuje na [13 – směr a pokusy](13-adn-r-smer-a-pokusy.md). Autor: Claude Code.
> Skripty a tabulky: [`experiments/stavba/`](../experiments/stavba/). Obrázková verze s klikacím schématem:
> [`adn-r-stavba.html`](adn-r-stavba.html).

Značky: **[P]** změřeno tady a jde to přepočítat skriptem, **[L]** z literatury po paměti, **[O]** odhad.

## Souhrn

Otázka majitele: kolikrát úsporněji při stejné kvalitě, inteligenci a znalostech?

| Kde | Paměť | Výpočet | Při jaké kvalitě | Jak jisté |
|---|---:|---:|---|---|
| **Opakovaná práce** (třídění zpráv): nejmenší jádro + paměť vyřešených případů | **23× méně** (s tabulkou vah 82× až 112×) | **21× méně** (s mělkým čtením 32×) | 90 až 95 % správně; velký model sám 73 až 80 %, se stejnou zkušeností 88 až 98 % | změřeno na 3 úlohách |
| Totéž, adresu dělá malý čtecí model (vrátný) | 130× méně | 370× méně | 90 až 97 % | změřeno na 3 úlohách; známý postup |
| Pyramida na rutině: vrátný + velký model na výjimky | | 7× méně (s čtecím modelem 11×) | stejná jako velký model se zkušeností | změřeno na 2 úlohách |
| **Psaní textu oboru**: jádro s tabulkou vah + paměť zkušeností | **5,8× až 6,9× méně** | **2× méně** | stejná kvalita textu zpráv jako obyčejný model | změřeno na 2 velikostech, 1 druh textu |
| **Znalosti**: větší jádro s tabulkou vah | **2,8× méně** (na disku po zabalení adres 3,4×) | žádná úspora (1,4× víc) | stejná známka v testu z 57 oborů | změřeno na 3 velikostech |
| Znalosti: tabulka vah + polovina neuronů | 3,9× proti stejnému modelu | 1,6× méně | o 3 až 4 body méně | strop: jen s dokonalým výběrem |
| Znalosti: tabulka 8 hodnot doučená učitelem (100 kroků) | 5,1× proti stejnému modelu | | o 8 bodů méně; doučení opravilo 40 % škody na textu, známku ne | změřeno, malá dávka |
| Znalosti: hloubka podle potřeby | | 1,1× méně | stejná | změřeno |
| Znalosti: pyramida modelů | | žádná (o 9 až 32 % dráž) | stejná | změřeno |
| Znalosti: tři hodnoty vah učené od začátku (veřejný model) | 1,5× až 2,8× méně | 3× víc operací | stejná | změřeno, jiná rodina modelů |

**Závěr.** Zabývat se tím smysl má. Úspora přes 10× je změřená tam, kde se práce opakuje: malé jádro nic nepočítá
znovu, jen najde podle směru nejbližší vyřešený případ. U psaní textu oboru dává tabulka vah s pamětí zkušeností
6× až 7× v paměti a 2× ve výpočtu. U obecných znalostí a inteligence je změřeno 2,8× v paměti a nic ve výpočtu; víc
tam bez vlastního tréninku nevyšlo žádnou z vyzkoušených cest. **Jedno pravidlo za tím vším: paměť ušetří tolik,
kolik se práce opakuje.** Celková úspora stavby proto závisí na
tom, kolik práce je rutina: při 90 % asi 7×, při 97 % asi 13×, s malým čtecím modelem jako vrátným 10× a 30×.

Třídění z paměti není nový objev, je to známý postup. Nové je, že všechny díly jsou změřené jedním metrem, že se
skládají (tabulka vah × paměť × pyramida) a že je vidět, co nefunguje a proč.

## 1. Co se dělalo

Díly ADN-R z dokumentu 13 se jeden po druhém nasadily na hotové veřejné modely a změřily proti obyčejným modelům.
Sítě se neučily (výjimky: čtenář směru, což je jedna lineární vrstva, a krátká zkouška doučení hodnot tabulek):
stroj má 4 procesorová jádra, 15 GB paměti a žádnou grafickou kartu. Největší model, který se na něj
vejde a dá se na něm rozumně měřit, má 3,1 mld. vah.

Jeden metr pro všechno:

- **Známka** = podíl správných odpovědí v testu MMLU: 1 140 otázek s výběrem ze čtyř možností, 20 z každého z 57
  školních oborů. Hádání dává 25 %. Nejistota jednoho měření je asi ±1,4 bodu.
- **Text** = kolik bitů na bajt model potřebuje na předpověď 60 kusů encyklopedického textu (méně je lépe).
- **Dva účty**: paměť (megabajty, které model zabere) a výpočet (počet násobení na jedno vygenerované slovo).
- **Laťka** = čára obyčejných modelů rodiny Qwen 2.5. „Kolikrát levněji při stejné známce“ znamená: kolik paměti
  nebo výpočtu by potřeboval obyčejný model se stejnou známkou, děleno tím, co potřebuje upravený.

## 2. Čára obyčejných modelů [P]

| Model | Vah | Paměť (16 bitů na váhu) | Známka | Text (bity/bajt) |
|---|---:|---:|---:|---:|
| SmolLM2 135 mil. | 135 mil. | 269 MB | 24,4 % | 1,131 |
| SmolLM2 360 mil. | 362 mil. | 724 MB | 27,2 % | 1,018 |
| **Qwen 0,5 mld.** | 494 mil. | 988 MB | **49,8 %** | 1,043 |
| **Qwen 1,5 mld.** | 1 544 mil. | 3 087 MB | **63,8 %** | 0,934 |
| SmolLM2 1,7 mld. | 1 711 mil. | 3 423 MB | 51,2 % | 0,893 |
| **Qwen 3,1 mld.** | 3 086 mil. | 6 172 MB | **69,9 %** | 0,888 |
| Qwen3 0,6 mld. (novější generace) | 596 mil. | 1 192 MB | 40,9 % | 1,207 |
| Qwen3 1,7 mld. (novější generace) | 1 721 mil. | 3 441 MB | 58,5 % | 1,109 |

- Dva nejmenší modely na otázky jen hádají.
- SmolLM2 s 1,7 mld. vah má stejnou známku jako Qwen s 0,5 mld. **Stejná stavba, 3,5× rozdíl v ceně jen podle
  toho, jak je model naučený.**
- **Novější generace není automaticky lepší základ.** Qwen3 vychází na tomhle metru pod čárou Qwen2.5 (o 5 až 9
  bodů při podobné velikosti). Mez: Qwen3 existuje jen ve verzi laděné na rozhovor a tady je měřen stejně jako
  ostatní, bez rozhovorové šablony; se šablonou může dopadnout lépe. Pro stavbu, která čte směr a skóre přímo ze
  sítě, zůstává lepším základem Qwen2.5.
- Text a otázky se mezi rodinami neshodnou: SmolLM2 předpovídá text líp a na otázky odpovídá hůř. Inteligenci a
  znalosti měří otázky; text je pomocný teploměr.

## 3. Aktivní skupina: jen část neuronů u každého slova [P]

Model Qwen 0,5 mld. vah, 570 otázek. V každém bloku se u každého slova spočítá jen část neuronů široké střední
vrstvy. Ostatní dostanou svou průměrnou hodnotu. Sloupec „výpočet“ je podíl násobení celého modelu.

| Kdo vybírá, které neurony se spočítají | Počítá se ½: výpočet / známka | ¼ | ⅛ |
|---|---|---|---|
| všechno se počítá (základ) | 1,00 / 48,4 % | | |
| **dokonalý výběr** (ví se až po spočítání všech) | 0,68 / **50,0 %** | 0,52 / 41,6 % | 0,44 / 32,8 % |
| stejné neurony pro všechno (užší síť) | 0,68 / 25,4 % | 0,52 / 25,3 % | 0,44 / 25,4 % |
| naučený ukazatel ze směrového vektoru (čte 112 čísel z 896) | 0,71 / 31,6 % | 0,56 / 25,3 % | 0,48 / 24,7 % |
| jedna pevná skupina pro každý obor | 0,68 / 28,6 % | 0,52 / 24,7 % | 0,44 / 24,4 % |
| vypínače vrstvy jako adresa (spočítají se všechny vypínače, hodnoty jen u nejotevřenějších) | 0,79 / 42,3 % | 0,68 / 27,9 % | 0,63 / 21,4 % |
| totéž s dokonalým výběrem | 0,79 / 48,1 % | 0,68 / 40,7 % | 0,63 / 32,5 % |

Výstupní vrstva (skóre pro každé ze 152 tisíc slov slovníku, 27 % násobení tohoto modelu): slovník rozdělený do 512
skupin podle směru, směrový vektor vybere skupiny, které se spočítají.

| Spočítaných skupin | Slov na jeden krok | Správné slovo je uvnitř | Zhoršení textu |
|---:|---:|---:|---:|
| 4 | 1 456 | 59 % | +158 % |
| 16 | 4 180 | 71 % | +104 % |
| 64 | 15 256 | 84 % | +52 % |

Co z toho plyne:

1. **Polovina neuronů stačí.** S dokonalým výběrem je známka stejná (50,0 % proti 48,4 %, rozdíl je v nejistotě
   měření) a celý model dělá o třetinu méně násobení, tedy 1,5× méně. Čtvrtina už stojí 7 bodů.
2. **Levná adresa na hotové síti nefunguje žádná z pěti zkoušených.** Naučený ukazatel, pevná skupina pro obor,
   stejné neurony vždy i skupiny slov na výstupu končí u hádání nebo blízko něj. Vypínače jako adresa ztrácí 6 bodů
   za úsporu 1,27×.
3. **Proč.** Dobře naučená síť využívá svůj směrový vektor celý. Kdo z něj přečte osminu, neví, které neurony
   budou potřeba. Na starším modelu GPT-2 hrubé adresy částečně fungovaly (dokument 13), na současném ne.
4. **Směr dál:** adresu učit společně se sítí, ne ji dodatečně nasazovat. Síť se má při tréninku naučit, že u
   každého slova smí zapnout jen malou část neuronů. Pak je adresa součástí toho, co se naučila.

## 4. Obory vedle sebe [P]

Otázka majitele: mají být tabulky vah příbuzných oborů vedle sebe, aby se mohly prolínat a slučovat?

Měření na Qwen 0,5 mld.: pro každý z 57 oborů se zjistilo, které neurony používá víc než průměr. Podobnost dvou
oborů je shoda těchto profilů (1 = stejné, 0 = nesouvisí).

| Dvojice | Podobnost | Společná čtvrtina nejpoužívanějších neuronů |
|---|---:|---:|
| tentýž obor, dvě poloviny otázek | 0,64 | 80 % |
| obory se stejným slovem v názvu (fyzika SŠ a VŠ…) | 0,42 | 74 % |
| všechny ostatní dvojice | −0,02 | 68 % |
| náhoda | 0 | 25 % |

- **Mapa oborů v síti je.** Fyzika VŠ má nejblíž fyziku SŠ, chemii a elektrotechniku. Matematika VŠ má nejblíž
  algebru, matematiku SŠ, informatiku a logiku. Medicína anatomii, klinické znalosti a výživu. Filosofie morální
  spory a právní vědu. Když se obory seřadí do řady podle podobnosti, jde řada od fyziky, chemie a matematiky přes
  biologii a medicínu k právu, psychologii a managementu. Síť si tu mapu vytvořila sama, nikdo ji neřídil.
- **Společné jádro je větší než oborová část.** I nepříbuzné obory sdílejí 68 % nejpoužívanějších neuronů.
  Oborově zvláštní je menšina.
- **Samotné rozdělení podle oboru výpočet nešetří** (řádek „pevná skupina pro obor“ výše: 28,6 %).

Zpětná vazba k myšlence: sousedství oborů je skutečné a měřitelné, takže prolínání a slučování příbuzných center
dává smysl. Dvě opravy: centra se mají dělit podle mapy, kterou si síť vytvoří, ne podle lidských názvů oborů; a
vedle center musí zůstat velké společné jádro. Použití: plán pro odborná centra ve fázi B.

## 5. Tabulka vah [P]

**Co to je.** Obyčejně je každá váha uložená jako samostatné číslo (16 bitů). Tady má každý řádek vah malou tabulku
K hodnot a váha je jen adresa do ní (4 bity při K = 16). Počet vah se nemění. Mění se, kolik místa jedna váha
zabere. Hodnoty tabulky se spočítají z vah hotového modelu; chyba vzniklá na jedné váze se vyrovná na dalších
vahách téhož řádku. Nic se neučí.

**Co se tím šetří.** Paměť: velikost modelu na disku a místo v RAM nebo na grafické kartě. Výpočet se nešetří,
násobení je stejně. Megabajty jsou spočítané (adresy + tabulky), ne naměřené na běžícím programu; při měření se
váhy nahradily hodnotami z tabulky.

Model 0,5 mld. vah (obyčejný: 988 MB, 49,8 %, text 1,043):

| Varianta | Bitů na váhu | Paměť | Známka | Změna (±95 %) | Text | Paměť při stejné známce / textu |
|---|---:|---:|---:|---:|---:|---:|
| tabulka 8 hodnot, s vyrovnáváním | 3,12 | 193 MB | 41,9 % | −7,9 (±3,1) | +16,9 % | 2,7× / 0,8× |
| **tabulka 16 hodnot, s vyrovnáváním** | 4,24 | 262 MB | 46,6 % | −3,3 (±2,1) | +5,0 % | **2,9× / 2,2×** |
| tabulka 32 hodnot, s vyrovnáváním | 5,47 | 338 MB | 48,3 % | −1,5 (±2,0) | +1,1 % | 2,6× / 2,6× |
| tabulka 64 hodnot, s vyrovnáváním | 6,95 | 429 MB | 49,1 % | −0,7 (±1,3) | +0,4 % | 2,2× / 2,2× |
| tabulka 16 hodnot, jednoduchá | 4,24 | 262 MB | 43,4 % | −6,4 (±3,0) | +11,7 % | 2,2× / 1,0× |
| běžná rovnoměrná mřížka 16 hodnot | 4,03 | 249 MB | 36,1 % | −13,7 (±3,5) | +22,7 % | 1,3× / 0,3× |
| běžná mřížka 16 hodnot, s vyrovnáváním (GPTQ [L]) | 4,03 | 249 MB | 44,0 % | −5,8 (±3,0) | +11,8 % | 2,5× / 1,1× |

Větší modely, tabulka 16 hodnot:

| Model | Paměť před → po | Známka před → po | Text | Paměť při stejné známce / textu |
|---|---|---|---:|---:|
| Qwen 1,5 mld., s vyrovnáváním | 3 087 → 798 MB | 63,8 → 59,8 % (−3,9 ±2,0) | +3,7 % | **2,8× / 2,7×** |
| Qwen 3,1 mld., vážená bez vyrovnávání | 6 172 → 1 581 MB | 69,9 → 67,1 % (−2,8 ±2,0) | +6,4 % | **2,8× / 1,7×** |

Úspora u modelu 0,5 mld. je počítaná prodloužením čáry pod její nejmenší bod. U modelu 3,1 mld. se vyrovnávání
chyb nevešlo do paměti stroje.

Co z toho plyne:

1. **Při stejné známce 2,8× méně paměti**, shodně na třech velikostech modelu.
2. **Nejlepší je 16 až 32 hodnot.** Osm hodnot model bez učení poškodí moc. 64 hodnot ho skoro nepoškodí, ale
   zabere tolik místa navíc, že celkově vyjde hůř.
3. **Tabulka s vlastními hodnotami je lepší než běžná rovnoměrná mřížka.** Při skoro stejné paměti je na textu
   lepší o 6,1 % (±0,6); ve známce o 2,5 bodu (±3,1, tedy v mezích nejistoty). Rovnoměrná mřížka plýtvá adresami
   na okraje, kde skoro žádné váhy nejsou.
4. **Několik velkých vah nese většinu práce.** První verze tabulky, která je zanedbala, zhoršila nejmenší model o
   150 % místo 27 %.
5. **Větší síť s hrubou tabulkou poráží menší přesnou.** Qwen 3,1 mld. s tabulkou má 1,6 GB a 67 %. Přesný Qwen
   1,5 mld. má 3,1 GB a 64 %.
6. **Výpočet tabulka nešetří, při stejné známce ho stojí víc.** Upravený model je větší síť s hrubšími vahami;
   obyčejný model se stejnou známkou je menší síť. Vychází to asi 1,4× víc násobení. Paměť a výpočet jdou proti
   sobě.

Meze: volně stažitelné „4bitové“ soubory modelů používají jemnější mřížky po blocích vah; ty tu změřené nejsou.
Tabulky po řádcích s vyrovnáváním chyb jsou v literatuře popsané (SqueezeLLM [L]). Tenhle díl tedy není objev, je to
potvrzení, že první díl ADN-R funguje a kolik dává.

Směr dál: bez učení je mez u 16 hodnot. Dvě pokračování jsou změřená níž: veřejný model se třemi hodnotami na
váhu naučenými od začátku (kap. 9) a zabalení adres s doučením hodnot tabulek učitelem (kap. 11).

## 6. Složení: tabulka vah a poloviční skupina dohromady [P]

Qwen 1,5 mld. vah, 570 otázek. Nejdřív tabulka vah (16 hodnot), potom se u každého slova počítá jen polovina
neuronů středních vrstev s dokonalým výběrem.

| Stavba | Paměť | Výpočet | Známka | Text |
|---|---:|---:|---:|---:|
| jen tabulka vah | 798 MB | 1,00 | 60,7 % | 0,969 |
| tabulka vah + polovina neuronů | 798 MB | 0,63 | 60,5 % (−0,2 ±2,7) | +0,8 % |

**Díly se skládají beze ztráty navíc.** Paměť 3,9× menší a výpočet 1,6× menší než u přesného modelu, za 3 až 4 body
známky. Proti obyčejnému modelu se stejnou známkou je to 2,8× méně paměti a 1,1× méně výpočtu. Platí to s dokonalým
výběrem, tedy jako strop: ukazuje, co by dala adresa naučená se sítí.

## 7. Paměť faktů jako vložený text [P]

Malá encyklopedie (Simple English Wikipedia, 242 tisíc článků rozdělených na 540 tisíc pasáží). Ke každé otázce se
podle shody vzácných slov najdou dvě pasáže a vloží se před otázku. Model se neupravuje.

| Model | Bez paměti | S vloženými pasážemi | Změna (±95 %) | Výpočet |
|---|---:|---:|---:|---:|
| Qwen 0,5 mld. | 49,8 % | 46,0 % | −3,9 (±2,4) | 2,65× |
| Qwen 1,5 mld. | 63,8 % | 59,1 % | −4,7 (±2,1) | 2,65× |

**Tahle podoba paměti škodí a je drahá.** Pasáže vybrané podle slov většinou odpověď neobsahují, model se jimi
nechá splést a čtení textu navíc stojí výpočet. Poučení pro stavbu paměti:

1. Záznam musí být přesný a krátký (vzorec a odkaz, ne odstavec), jinak ruší.
2. Adresa nemá být shoda slov, ale směrový vektor.
3. Paměť se má číst bez výpočtu navíc, ne jako text přilepený před otázku.

## 8. Pyramida modelů na zkouškových otázkách [P]

Malý model odpoví, když si je dost jistý; jinak jde otázka k většímu. Účet otázky je součet výpočtu všech modelů,
které se jí zabývaly. Prahy jistoty se volí na polovině otázek a měří na druhé.

| Pyramida | Cíl | Známka | Výpočet proti největšímu samotnému | Kde otázky skončily |
|---|---|---:|---:|---|
| 0,5 → 1,5 mld. | stejná známka jako 1,5 mld. (63,8 %) | 63,7 % | **1,23× víc** | 9 % / 91 % |
| 0,5 → 3,1 mld. | stejná známka jako 3,1 mld. (69,9 %) | 70,0 % | 1,09× víc | 7 % / 93 % |
| 1,5 → 3,1 mld. | stejná | 69,4 % | 1,21× víc | 30 % / 70 % |
| 0,5 → 1,5 → 3,1 mld. | stejná | 69,5 % | 1,32× víc | 7 % / 23 % / 69 % |
| 0,5 → 3,1 mld. | o 2 body méně | 68,1 % | 0,93 | 23 % / 77 % |
| 1,5 → 3,1 mld. | o 2 body méně | 68,3 % | 0,84 | 66 % / 34 % |
| 0,5 → 3,1 mld., dokonalý rozhodčí | | 76,1 % | 0,66 | 50 % / 50 % |

Jistotu jsem zkusil číst i ze směrového vektoru malého modelu (naučený čtenář „bude moje odpověď správně?“). Vyšlo
to stejně jako prostá jistota odpovědi (1,12× víc při stejné známce).

**Na těžkých otázkách pyramida nešetří.** Malý model si je jistý a zároveň má pravdu jen u 7 až 9 % otázek. Ostatní
stejně musí nahoru a práce malého modelu se platí navíc. Pravidlo: pyramida šetří, jen když podíl otázek, které
skončí dole, je větší než poměr ceny malého a velkého modelu. U zkouškových otázek není, u rutinní práce je (kap. 10).

K pozdějším „hemisférám a kritikům“ [P] (`pairs.csv`): modely chybují na stejných otázkách. Nejlepší model sám má
69,9 %. S druhým názorem modelu 1,5 mld. a dokonalým rozhodčím by bylo 76,7 %. Kdyby druhý model jen hádal, bylo by
77,4 %. Platí to i mezi rodinami: SmolLM2 1,7 mld. a Qwen 0,5 mld. chybují společně stejně často jako dva Qweny. Druhý
názor má cenu jen od hodnotitele, který má jinou informaci (kap. 10, dva malé modely vedle sebe).

## 9. Tabulka naučená rovnou při tréninku: veřejný model se třemi hodnotami vah [P]

Nejhrubší tabulka, jaká jde, má tři hodnoty (−1, 0, +1). Dodatečně ji nasadit nejde, síť se s ní musí učit od
začátku. Jeden takový model je veřejný (`microsoft/bitnet-b1.58-2B-4T`, 2,08 mld. tříhodnotových vah a 0,33 mld.
přesných čísel tabulky slov). Nijak jsem ho neupravoval, jen změřil na našem metru.

| | Paměť | Operací na slovo | Známka | Text |
|---|---:|---:|---:|---:|
| model se třemi hodnotami, jak je | 1 070 MB | 2 412 mil. | 55,8 % | 1,039 |
| obyčejný model z čáry se stejnou známkou | 1 609 MB | 805 mil. | 55,8 % | |
| naše tabulka 16 hodnot, čára přepočtená na 585 MB | 585 MB | | 56,1 % | |

Paměť: 2,08 mld. vah po 1,58 bitu je 413 MB, tabulka slov po 16 bitech 657 MB. Kdyby se tabulka slov uložila naší
tabulkou 16 hodnot, měl by model asi 585 MB (kolik by to stálo známky, změřeno není).

- Na megabajty: 1,5× proti obyčejnému modelu stejné známky, s tabulkou slov v naší tabulce asi 2,8×.
- **To je stejně jako naše tabulka nasazená dodatečně** (při 585 MB dává naše řada 56,1 %, tento model 55,8 %).
- Operací na slovo je 3× víc. Jsou to ale sčítání bez násobení, na vhodném stroji levnější; to náš účet neumí ocenit.

Mez: model je z jiné rodiny než čára (jiná trénovací data, jiný slovník). Je to jeden veřejný příklad, ne důkaz
o celé metodě.

**Směr:** tři hodnoty od začátku nejsou zkratka k 10×. Za zkoušku stojí střed: tabulka 8 nebo 4 hodnot, jejíž
hodnoty se doučí učitelem (kap. 11).

## 10. Rutinní práce: zkušenost místo počítání [P]

Tady vyšla první úspora přes 10×. Úloha není zkouška ze znalostí, ale práce, kterou kancelář dělá celý den:
zatřídit zprávu. Jádro se vůbec neučí. Zprávu jen přečte a směrový vektor, který má v okamžiku, kdy by začalo
odpovídat, je **adresa do paměti vyřešených případů**.

- *Paměť*: uložené případy (adresa zkrácená na 64 čísel + správná třída). Hlasuje 16 nejbližších.
- *Čtenář směru*: jedna lineární vrstva naučená na stejných případech (třídy × šířka vektoru). Učí se jen ona, za
  minuty na procesoru.
- *Laťka*: největší model (Qwen 3,1 mld. vah) sám podle zadání, a také se stejnou pamětí.

Účet: výpočet jádra za každý token zprávy + hledání v paměti; megabajty jádra + paměti. 1 000 zkušebních zpráv.

### Zprávy do 4 rubrik (AG News)

| Kdo třídí | Správně (±95 %) | Paměť | Výpočet proti laťce |
|---|---:|---:|---:|
| Qwen 3,1 mld. sám, jen podle zadání | 79,9 % (±2,5) | 6 172 MB | 1 |
| Qwen 3,1 mld. + paměť 1 000 případů | 87,9 % | 6 172 MB | 1 |
| Qwen 1,5 mld. sám | 70,5 % | 3 087 MB | 0,50 |
| jádro 135 mil. (SmolLM2) samo | 69,1 % | 269 MB | 0,047 |
| jádro 135 mil. + paměť 100 případů | 82,1 % | 269 MB | 0,047 |
| jádro 135 mil. + paměť 1 000 případů | 87,4 % | 269 MB | 0,047 |
| **jádro 135 mil. + paměť 10 000 případů** | **91,1 % (±1,8)** | **270 MB (23× méně)** | **0,047 (21× méně)** |
| jádro 360 mil. + paměť 10 000 | 88,6 % | 725 MB | 0,128 |
| Qwen 0,5 mld. s tabulkou vah + paměť 10 000 | 83,9 % | 263 MB | 0,160 |

Sto vyřešených případů stačí, aby nejmenší jádro předběhlo 23× větší model bez zkušenosti. Paměť 10 000 případů
zabere 1,3 MB.

### Zákaznické požadavky, 77 druhů (Banking77)

| Kdo třídí (10 000 případů) | Správně (±95 %) | Paměť | Výpočet proti laťce |
|---|---:|---:|---:|
| Qwen 3,1 mld. + čtenář (laťka) | 90,8 % (±1,8) | 6 172 MB | 1 |
| Qwen 3,1 mld., jen hlasování sousedů | 65,2 % | 6 213 MB | 1 |
| Qwen 0,5 mld. s tabulkou vah + čtenář | 90,6 % | 262 MB (24× méně) | 0,16 (6× méně) |
| jádro 360 mil. + čtenář | 89,7 % | 724 MB | 0,12 (8× méně) |
| **jádro 135 mil. + čtenář** | **88,6 % (±2,0)** | **269 MB (23× méně)** | **0,046 (22× méně)** |
| jádro 135 mil., jen hlasování sousedů | 68,9 % | 281 MB | 0,046 |
| **pyramida: jádro 135 mil. + čtenář, nejisté zprávy k laťce** | **90,8 %** | | **0,137 (7× méně)** |

Pyramida: malé jádro odpoví, když dá své třídě aspoň 70 % (91 % zpráv), ostatní jdou k velkému modelu. Známka je
stejná jako u velkého modelu samotného a výpočet 7× menší. S prahem 50 % je to 89,6 % a 15× méně.

Křivka učení čtenáře u jádra 135 mil.: 300 případů 50 %, 1 000 případů 72 %, 3 000 případů 83 %, 10 000 případů
89 %. Ještě roste.

### Spam v e-mailech (Enron)

| Kdo třídí | Správně (±95 %) | Paměť | Výpočet proti laťce |
|---|---:|---:|---:|
| Qwen 3,1 mld. sám, jen podle zadání | 72,8 % (±2,8) | 6 172 MB | 1 |
| Qwen 3,1 mld. + čtenář, 1 000 případů | 97,8 % (±0,9) | 6 172 MB | 1 |
| jádro 135 mil. + paměť 100 případů | 89,8 % | 269 MB | 0,047 |
| jádro 135 mil. + paměť 5 000 případů | 94,6 % | 270 MB | 0,047 |
| **jádro 135 mil. + čtenář, 5 000 případů** | **95,1 % (±1,3)** | **269 MB (23× méně)** | **0,047 (21× méně)** |
| jádro 360 mil. + čtenář, 5 000 případů | 97,4 % | 724 MB | 0,125 (8× méně) |
| Qwen 0,5 mld. s tabulkou vah + čtenář, 5 000 případů | 95,4 % | 262 MB (24× méně) | 0,16 (6× méně) |

Bez příkladů modely spam skoro nepoznají (velký 73 %, malé kolem 50 %, tedy hádání). Zkušenost tu dělá všechno.

Pyramida (vrátný odpoví, když si je čtenář jistý aspoň na 97 %, jinak velký model se čtenářem):

| Vrátný | Vyřídí sám | Celkem správně | Výpočet proti velkému modelu |
|---|---:|---:|---:|
| jádro 135 mil. | 90,5 % zpráv | 97,5 % | 0,142 (7× méně) |
| jádro 360 mil. (jistota 70 %) | 98,9 % zpráv | 98,1 % | 0,136 (7× méně) |
| malý čtecí model 23 mil. vah | 91,4 % zpráv | 96,9 % | 0,089 (11× méně) |

Stejný výsledek jako u požadavků: **přesně na úrovni velkého modelu se zkušeností (97,8 %) vychází pyramida na 7×
menší výpočet**, s malým čtecím modelem jako vrátným na 11× při 96,9 %.

### Kombinace: tabulka vah × paměť případů, a velký model jako učitel

Zprávy do 4 rubrik, jádro 135 mil. vah:

| Jádro | Paměť celkem | Samo | + paměť 10 000 případů | + 3 000 případů popsaných velkým modelem |
|---|---:|---:|---:|---:|
| přesné | 270 MB | 69,1 % | 91,1 % | 79,8 % |
| s tabulkou 16 hodnot | 75 MB (82× méně než velký model) | 67,3 % | 88,9 % | 81,1 % |
| s tabulkou 8 hodnot | 55 MB (112× méně) | 65,0 % | 87,2 % | 79,2 % |
| Qwen 3,1 mld. sám (laťka a učitel) | 6 172 MB | 79,9 % | | |

- **Tabulka vah a paměť případů se skládají.** Tabulka 16 hodnot stojí 2 body, tabulka 8 hodnot 4 body; obě jádra
  jsou pořád o 7 až 9 bodů lepší než velký model sám a zabírají 82× až 112× méně.
- **Velký model jako učitel, bez popisků od člověka.** Velký model zatřídil 3 000 uložených zpráv (správně má
  82 % z nich) a jeho odpovědi šly do paměti. Nejmenší jádro s touto pamětí třídí na 79,8 %, tedy stejně jako
  učitel (79,9 %), a počítá 21× méně. U spamu žák učitele předčil: 83 až 87 % proti 73 % (učitel má správně 74 %
  uložených případů). Hlasování 16 sousedů průměruje učitelovy chyby. U jádra Qwen 0,5 mld., které má horší adresu,
  to neplatí (61 až 67 %).
- **Pyramida u rubrik:** paměť odpoví, když se shodne aspoň 10 ze 16 sousedů (93 % zpráv), ostatní jdou k velkému
  modelu: 90,1 % při 8,7× menším výpočtu (velký model sám 79,9 %).

- **Mělké čtení × paměť případů:** adresa se dá přečíst už po 25. vrstvě ze 30 (90,0 % místo 91,1 %) a výstupní
  vrstva se u třídění nepočítá vůbec. Výpočet je pak 32× menší než u velkého modelu. Po 22. vrstvě je to 83,7 %,
  po 20. a 15. vrstvě 77 %: adresa zraje až v posledních vrstvách.

### Dva malé modely vedle sebe („dvě hemisféry“ v malém)

Požadavky 77 druhů. Zprávu přečtou dva různé malé modely, každý má svého čtenáře nad stejnými 10 000 případy.

| Dvojice | První sám | Druhý sám | Oba dohromady | Oba špatně | Kdyby chybovali nezávisle |
|---|---:|---:|---:|---:|---:|
| jádro 135 mil. + čtecí model 23 mil. (různé rodiny) | 88,7 % | 92,8 % | 92,6 % | 4,9 % zpráv | 0,8 % |
| jádro 135 mil. + jádro 360 mil. (stejná rodina) | 88,7 % | 89,7 % | 91,3 % | 6,2 % | 1,2 % |
| dva čtecí modely (23 mil. + 118 mil.) | 92,8 % | 92,0 % | 93,2 % | 5,1 % | 0,6 % |

- **Dva modely chybují na stejných zprávách, i když jsou z různých rodin.** Těžká zpráva je těžká pro všechny.
  Druhý model proto přidá nanejvýš 0,4 až 1,6 bodu.
- **Shoda dvou je dobrý ukazatel jistoty:** když se shodnou (89 až 93 % zpráv), mají pravdu v 96,5 %. Pyramida
  „shodnou se → odpověď, neshodnou → velký model“ dá se dvěma čtecími modely 93,4 % při 13× menším výpočtu než
  velký model (ten má 90,8 %). Jeden čtecí model sám má ale 92,8 % při 373× menším výpočtu, takže druhý názor se
  tu nevyplatí.
- **Směr:** nezávislý druhý názor musí mít jinou informaci, ne jen jiné váhy: jiná data, nástroj, výpočet, člověk.
  To je důvod pro strojovou kontrolu (Lean, simulace) jako hodnotitele místo dalšího modelu.

### Poctivá laťka: malý model, který jen čte

Třídit zprávy velkým modelem, který umí psát, není běžné uspořádání. Běžný nástroj je malý model, který text jen
čte a dává mu vektor (neumí psát). Změřil jsem ho stejně jako naše jádra, aby úspora nebyla proti slabému soupeři.
Oba modely jsou veřejné a neupravené.

| Kdo dělá adresu | Zprávy do 4 rubrik | Požadavky 77 druhů | Spam | Paměť | Výpočet proti Qwen 3,1 mld. |
|---|---:|---:|---:|---:|---:|
| Qwen 3,1 mld. (umí psát) | 79,9 % sám, 87,9 % s pamětí 1 000 | 90,8 % | 72,8 % sám, 97,8 % se čtenářem | 6 172 MB | 1 |
| jádro 135 mil. (umí psát) | 91,1 % | 88,6 % | 95,1 % | 270 MB | 21× menší |
| čtecí model 23 mil. (`all-MiniLM-L6-v2`) | 90,0 % | 92,9 % | 96,7 % | 47 MB | **370× menší** |
| čtecí model 118 mil., vícejazyčný včetně češtiny (`multilingual-e5-small`) | | 92,1 % | | 235 MB | 150× menší |

Případů v paměti je 10 000 (u spamu 5 000). U rubrik a spamu hlasuje paměť, u požadavků čte čtenář (u čtecího modelu
dá samo hlasování 90,5 %); u jádra 135 mil. je u spamu uveden čtenář.

**Co z toho plyne.**

1. Princip „směr je adresa do paměti zkušeností“ funguje a šetří 20× až 370× proti velkému modelu při stejné nebo
   lepší úspěšnosti. Není to nový objev: je to známý postup (vektor textu + klasifikátor). Cenné je, že přesně sedí
   do stavby ADN-R a že je teď změřený stejným metrem jako ostatní díly.
2. Na adresu je nejlepší model učený přímo na čtení, ne velké jádro. Velikost nerozhoduje: model 23 mil. vah dělá
   lepší adresu než model 3,1 mld. Stejný vzor jako u aktivní skupiny: adresa se musí učit.
3. Jádro, které umí psát, adresu udělá také (o 2 až 4 body hůř u mnoha tříd, stejně u čtyř). Kde stačí jeden
   model na čtení i psaní, poslouží; kde jde o cenu, patří před něj vrátný.
4. Úspora platí pro práci, která se opakuje. Na zkouškových otázkách (kap. 8) malý model jistě zvládne jen 7 až 9 %.
   Celková úspora stavby tedy závisí na podílu rutiny: při 90 % rutiny je účet celku asi 7× menší, při 97 % asi 13×.

## 11. Tabulka vah: zabalení adres a doučení hodnot učitelem [P]

Dva pokusy, jak z tabulky vah dostat víc než 2,8×.

### Zabalení adres (beze ztráty)

Adresy v tabulce nejsou využité rovnoměrně: prostřední hodnoty se berou mnohem častěji než krajní. Častým adresám
jde dát kratší zápis (stejný princip jako ZIP). Model se tím nemění vůbec, známka zůstává.

| Model s tabulkou 16 hodnot | Bitů na váhu | Megabajty | Po zabalení | Megabajty | Zmenšení |
|---|---:|---:|---:|---:|---:|
| Qwen 0,5 mld. | 4,24 | 261,7 | 3,53 | 217,9 | 1,20× |
| Qwen 1,5 mld. | 4,13 | 797,6 | 3,44 | 663,2 | 1,20× |

Spočítáno jako nejmenší možná délka zápisu adres po řádcích (entropie), tedy mez; skutečný balicí program se k ní
blíží na 1 až 2 %. **Na disku a při přenosu tak tabulka dává 2,8 × 1,2 = 3,4× proti stejně chytrému obyčejnému
modelu.** V paměti počítače při běhu zůstává 2,8×, protože tam se adresy čtou rozbalené.

### Doučení hodnot tabulky učitelem

Tabulka s 8 hodnotami na řádek je o čtvrtinu menší než se 16, ale bez učení model poškodí moc (41,9 % místo 49,8 %).
Zkouška: adresy nechat, jak jsou, a hýbat jen samotnými hodnotami v tabulkách (3,6 mil. čísel, 0,7 % modelu) tak,
aby se upravený model choval jako původní přesný model (učitel). 100 kroků, každý krok 8 kousků textu a 16
otázek z cvičné části testu (jiné než zkušební). Na procesoru to trvá 39 minut.

| Qwen 0,5 mld. | Megabajty | Známka | Pravděpodobnost správné odpovědi | Text: zhoršení proti přesnému |
|---|---:|---:|---:|---:|
| přesný (učitel) | 988 | 49,8 % | 0,425 | 0 |
| tabulka 8 hodnot | 192,7 | 41,9 % | 0,338 | +16,9 % (±1,1) |
| tabulka 8 hodnot, doučená | 192,7 | 41,9 % (beze změny, ±2,7) | 0,359 | +10,0 % (±1,0) |
| pro srovnání: tabulka 16 hodnot bez učení | 261,7 | 46,6 % | 0,396 | +5,0 % |

**Doučení pomáhá, ale v téhle dávce málo.** Škoda na textu klesla ze 17 % na 10 % (opraveno 40 % škody) a jistota
správných odpovědí trochu stoupla, známka se ale nepohnula. Osm doučených hodnot je pořád horší než 16 hodnot bez
učení. Vzdálenost od učitele klesala až do konce (z 0,52 na 0,29), učení tedy nebylo u konce: sto kroků je asi
350 tisíc slov, tisíckrát méně, než se na takové doučení běžně používá.

**Směr:** stejný skript pustit na grafické kartě s tisíci kroků a učit i adresy (přehazovat váhy mezi hodnotami).
Tady změřeno jen to, že i pouhé hodnoty tabulek (0,7 % čísel modelu) nesou čtyřicet procent opravy textu.

## 12. Hloubka podle potřeby [P]

Model 1,5 mld. vah má 28 vrstev. Zkoušel jsem tři způsoby, jak jich počítat méně (1 140 otázek):

| Co | Výpočet | Známka |
|---|---:|---:|
| celý model | 1,00 | 63,8 % |
| odpověď přečtená po 24. vrstvě | 0,88 | 63,1 % (−0,7) |
| odpověď přečtená po 23. vrstvě | 0,85 | 57,5 % |
| odpověď přečtená po 22. vrstvě | 0,82 | 34,6 % |
| odpověď přečtená po 21. vrstvě a dřív | 0,79 a méně | 23 % (hádání) |
| vynechané 2 vrstvy (24. a 25.) | 0,94 | 63,5 % (−0,3 ±1,7) |
| vynechané 4 vrstvy (22. až 25.) | 0,88 | 53,3 % (−10,5) |
| vynechaných 8 vrstev (7. až 14.) | 0,76 | 24,0 % (hádání) |
| zastavení, když si je model jistý | 1,00 | žádný práh neušetří nic beze ztráty |
| dokonalý rozhodčí, kdy zastavit (strop) | 0,85 | 63,8 % |

U modelu 0,5 mld. (24 vrstev) je to stejné: odpověď přečtená po 21. vrstvě má stejnou známku jako celý model
(49,8 %) při výpočtu 0,91; vynechání dvou vrstev stojí 10 bodů.

Vynechávané vrstvy se vybíraly podle toho, které nejméně otočí směrový vektor (na jiných otázkách než zkušebních).

**Odpověď vzniká skokem ve 22. až 24. vrstvě.** Do 21. vrstvy z vektoru odpověď přečíst nejde vůbec. Úspora hloubkou
je tedy asi 9 až 12 % výpočtu a ani dokonalý rozhodčí by nedal víc než 15 %. Stejný vzor jako u třídění:
adresa i odpověď zrají až v posledních vrstvách.

**Směr:** hloubka není cesta k velké úspoře na hotovém modelu. U vlastního tréninku stojí za zkoušku učit síť
odpovídat dřív (výstup z více vrstev při učení).

## 13. Paměť textu čtená adresou [P]

Myšlenka majitele: když encyklopedie jako vložený text nepomohla (kap. 7), uložit paměť jinak, se zvláštním
vektorem jako adresou. Zkouška na nezměněném modelu Qwen 0,5 mld., nic se neučí:

- **Zápis:** model přečte text oboru. U každého slova se uloží směrový vektor, který měl těsně před ním, a to slovo.
- **Čtení:** při psaní se aktuální směrový vektor použije jako adresa. 16 nejbližších záznamů hlasuje, jaké slovo
  má přijít, a hlas se smíchá s tím, co říká model. Čtení nestojí žádný průchod modelem, jen hledání.
- Pro srovnání stejný text uložený jako tabulka „co následovalo po posledních třech slovech“ (adresa = poslední
  slova).

Měří se, o kolik líp model s pamětí předpovídá nový text stejného druhu (méně je líp; celý krok z modelu 0,5 mld.
na 1,5 mld. je 10 %).

| Adresa do paměti | Záznamů | Velikost paměti | Text zpráv | Text encyklopedie |
|---|---:|---:|---:|---:|
| celý směrový vektor (896 čísel) | 60 tisíc | 108 MB | −2,1 % | −2,0 % |
| | 150 tisíc | 269 MB | −3,1 % | −2,3 % |
| | 240 tisíc | 431 MB | −3,9 % | −2,5 % |
| | 600 tisíc | 1 077 MB | −6,1 % | −3,1 % |
| směrový vektor zkrácený na 64 čísel | 240 tisíc | 31 MB | −3,2 % | −2,6 % |
| | 600 tisíc | 79 MB | −5,2 % | −3,0 % |
| směrový vektor zkrácený na 16 čísel | 240 tisíc | 8 MB | −2,1 % | −2,1 % |
| poslední tři slova (pro srovnání) | 240 tisíc | 6 MB | −2,6 % | −2,9 % |
| | 600 tisíc | 14 MB | −4,0 % | −3,3 % |

Nejistota jednotlivých čísel je ±0,4 až ±1,0.

1. **Paměť čtená adresou pomáhá; vložený text škodil.** Stejná myšlenka, jiné uložení: −2 až −6 % místo zhoršení.
2. **Zisk roste s počtem záznamů a s tím, jak moc se text opakuje.** U zpráv z −2,1 % na −6,1 % při desetinásobku
   záznamů, u encyklopedie jen z −2,0 % na −3,1 %.
3. **Adresu jde zkrátit.** Z 896 čísel na 64: paměť 14× menší a zisk skoro stejný (−5,2 % místo −6,1 %).
4. **Adresa ze směrového vektoru je na jeden záznam účinnější než adresa z posledních slov** (u zpráv −5,2 až −6,1 %
   proti −4,0 %). Záznam je ale 5× větší a čtení stojí hledání. Na megabajt vyhrává jednoduchá adresa z posledních
   slov, proto je použitá v kombinaci níž.

### Kombinace: tabulka vah × paměť zkušeností při stejné kvalitě textu oboru

Paměť je tabulka „co následovalo po posledních třech slovech“ ze 110 000 zpráv (5,8 mil. slov, 95 MB). Zkouška na
600 jiných zprávách. Nic se neučí; čtení paměti nestojí žádný průchod modelem.

| Sestava | Paměť celkem | Výpočet | Text zpráv (bity na bajt, méně je líp) |
|---|---:|---:|---:|
| Qwen 0,5 mld. sám (obyčejný) | 988 MB | 1 | 1,064 |
| Qwen 1,5 mld. sám (obyčejný) | 3 087 MB | 3,1 | 0,928 |
| Qwen 3,1 mld. sám (obyčejný) | 6 172 MB | 6,2 | 0,877 |
| Qwen 0,5 mld. + paměť | 1 083 MB | 1 | 0,930 |
| **Qwen 0,5 mld. s tabulkou vah + paměť** | **356 MB** | 1 | 0,976 |
| Qwen 1,5 mld. + paměť | 3 182 MB | 3,1 | 0,837 |
| **Qwen 1,5 mld. s tabulkou vah + paměť** | **892 MB** | 3,1 | **0,873** |
| Qwen 3,1 mld. + paměť | 6 267 MB | 6,2 | 0,800 |

- **Qwen 1,5 mld. s tabulkou vah a pamětí píše text zpráv stejně dobře jako obyčejný Qwen 3,1 mld.** (0,873 proti
  0,877): **6,9× méně paměti a 2,0× méně výpočtu.**
- O patro níž totéž: Qwen 0,5 mld. s tabulkou a pamětí (356 MB, 0,976) odpovídá obyčejnému modelu o velikosti asi
  2 070 MB (dopočteno z čáry): 5,8× méně paměti, 2,1× méně výpočtu.
- Bez tabulky vah: Qwen 0,5 mld. s pamětí (0,930) = obyčejný Qwen 1,5 mld. (0,928): 2,9× méně paměti, 3,1× méně
  výpočtu.
- Paměť pomáhá každé velikosti modelu zhruba stejně (−9 až −15 %), zisk se tedy s růstem modelu neztrácí.

**Meze.** Měří se předpovídání textu stejného druhu, jaký je v paměti (zprávy téže agentury, jiné kusy). Je to
kvalita psaní v oboru, ne obecné znalosti: na zkouškové otázky tahle paměť vliv nemá. Pro firemní poštu, nabídky a
objednávky, kde se text hodně opakuje, je to ten správný případ.

## 14. Vzory a tendence k dalšímu bádání

Seřazeno podle toho, jak moc mění další postup.

1. **Zkušenost poráží velikost, a to tolik, kolik se práce opakuje.** Třídění (zpráva se opakuje celá): nejmenší
   jádro se stovkou vyřešených případů třídí líp než 23× větší model bez nich, úspora 21× až 370×. Psaní textu oboru
   (opakují se obraty): 6× až 7× v paměti, 2× ve výpočtu. Text encyklopedie: 3 %. Zkouškové otázky: nic.
   *Dál:* u každé nové úlohy nejdřív změřit, kolik se v ní opakuje; skutečná pošta, čeština, psaní odpovědí.
2. **Adresa se musí učit.** Hlasování sousedů stačí u 4 tříd, u 77 ne; naučený čtenář směru přidá 20 bodů. Model
   učený na čtení (23 mil. vah) dělá lepší adresu než jádro 3,1 mld. Uvnitř sítě totéž: všechny levné neučené adresy
   skupin vah selhaly. *Dál:* adresu skupin vah učit společně se sítí.
3. **Pyramida šetří jen tam, kde většina práce končí dole.** Rutina: první patro vyřídí 91 % zpráv. Zkouškové
   otázky: 7 až 9 %. Hranice je poměr ceny malého a velkého modelu. *Dál:* u každé nové úlohy nejdřív změřit, kolik
   skončí dole.
4. **Žák může předčít učitele.** Paměť popsaná velkým modelem místo člověka dovede nejmenší jádro na úroveň učitele (rubriky: 79,8 % proti
   79,9 %) nebo nad ni (spam: 83 až 87 % proti 73 %). Hlasování sousedů průměruje učitelovy chyby. *Dál:* velký model
   jako zdroj případů do vrstvy domněnek, člověk jen potvrzuje.
5. **Modely chybují na stejných otázkách, i když jsou z různých rodin.** U zkouškových otázek přidá druhý názor
   menšího modelu tolik co model, který hádá. U třídění chybují dva různé malé modely společně u 5 % zpráv; kdyby
   chybovali nezávisle, bylo by to 0,8 %. *Dál:* hodnotitele a hemisféry stavět tak, aby měly jinou informaci (jiná
   data, nástroj, výpočet, simulace), ne jen jiné váhy.
6. **Vložený text ruší, paměť čtená adresou pomáhá.** Pasáže z encyklopedie před otázkou zhoršily oba modely.
   Stejný druh paměti čtený adresou (směrový vektor nebo poslední slova) text zlepšuje a nestojí průchod modelem.
   *Dál:* fakta krátká, přesná, čtená adresou; změřit ji na otázkách, ne jen na textu.
7. **Jak je model naučený, dělá 3,5×.** SmolLM2 s 1,7 mld. vah má stejnou známku jako Qwen s 0,5 mld. Trénink je
   páka stejně velká jako všechny úpravy znalostního jádra dohromady.
8. **Větší síť s hrubou tabulkou poráží menší přesnou.** Na starých i současných modelech. Tři hodnoty naučené od
   začátku vycházejí na megabajty stejně jako 16 hodnot nasazených dodatečně.
9. **Několik velkých vah nese většinu práce.** Proto je tabulka hodnot lepší než rovnoměrná mřížka a proto
   vyrovnávání chyb tolik pomáhá.
10. **Polovina neuronů stačí, jen se neví která.** Dokonalý výběr poloviny je beze ztráty na GPT-2 i na Qwenu,
    i s tabulkou vah.
11. **Čím lépe naučená síť, tím méně volného místa.** Na starém GPT-2 hrubé adresy zčásti fungovaly, na Qwenu ne.
    Malý současný model snese hrubší tabulku hůř než velký.
12. **Obory mají v síti mapu, ale společné jádro je větší.** 68 % nejpoužívanějších neuronů sdílejí i nepříbuzné
    obory.
13. **Dva teploměry se mezi rodinami neshodnou.** SmolLM2 360 mil. předpovídá text líp než Qwen 0,5 mld., ale na
    otázky jen hádá. Inteligenci měří otázky.
14. **Adresa i odpověď zrají v posledních vrstvách.** U třídění je adresa skoro hotová po 25. vrstvě ze 30, u znalostí
    vzniká odpověď skokem ve 22. až 24. vrstvě z 28. Hloubkou se na hotovém modelu ušetří nanejvýš 9 až 12 %.

## 15. Tři nejslibnější sestavy

Klikací schémata jsou na stránce [`adn-r-stavba.html`](adn-r-stavba.html).

**Sestava 1: Rutina z paměti (změřeno, funguje).** Vrátný (malý čtecí model nebo nejmenší jádro) přečte zprávu.
Směr vektoru je adresa do paměti vyřešených případů. Jistou odpověď dá hned, nejistou pošle velkému modelu nebo
člověku a jejich odpověď si uloží. Úspora 21× až 370× ve výpočtu a 23× až 130× v paměti při 90 až 97 % úspěšnosti.
Jádro se neučí.

**Sestava 2: Jádro s tabulkou vah a pamětí zkušeností (změřeno, funguje).** Místo malého přesného modelu větší
model, jehož váhy jsou 4bitové adresy do tabulek, a vedle něj paměť textů oboru čtená adresou. Znalosti: 2,8× méně
paměti při stejné známce, výpočet nešetří. Psaní textu oboru: 6× až 7× méně paměti a 2× méně výpočtu při stejné
kvalitě.

**Sestava 3: Cílová stavba (zčásti změřeno).** Pyramida o třech patrech: vrátný s pamětí případů → jádro s tabulkou
vah a pamětí faktů → velký model na výjimky a jako učitel. K tomu, co dnes chybí, vede trénink: adresa skupin vah
učená se sítí (strop dnešní sítě je 1,6× ve výpočtu), tabulka učená uvnitř (cíl 5× v paměti).

## 16. Zpětná vazba na myšlenky majitele

| Myšlenka | Co řeklo měření | Co s ní dál |
|---|---|---|
| Tabulka vah („šachovnice“) | Funguje: 2,8× méně paměti při stejné známce (na disku 3,4×). Nejlíp 16 až 32 hodnot na řádek. Výpočet nešetří. Doučení hodnot učitelem v malé dávce opravilo 40 % škody na textu, známku ne (kap. 11). | Doučení na grafické kartě s tisíci kroků; tabulku učit uvnitř sítě od začátku. |
| Směrový vektor jako adresa | Pro paměť případů funguje výborně. Uvnitř sítě pro skupiny vah zatím ne. | Adresu učit. Pro paměť zvlášť (minuty), pro skupiny vah se sítí. |
| Počítat jen aktivní skupinu | Polovina neuronů stačí beze ztráty, ale jen s dokonalým výběrem. | Síť učit řídkosti při tréninku. |
| Obory vedle sebe | Mapa příbuznosti v síti je. Pevná skupina vah na obor nefunguje; většina neuronů je společná. | Centra dělit podle naučené mapy, ne podle názvů oborů. |
| Paměť ve třech vrstvách, zapisuje zvláštní agent | Paměť případů funguje. Encyklopedie jako vložený text škodí. Paměť čtená adresou (i „zvláštním vektorem“) pomáhá: s tabulkou vah dá při psaní textu oboru 6× až 7× méně paměti a 2× méně výpočtu. | Úsporný zápis (vzorec + odkaz) a čtení adresou je správně. První vrstvu (Lean, konstanty) postavit a změřit na otázkách. |
| Pyramida | Na rutině funguje (7× při přesně stejné známce). Na těžkých otázkách ne. | Stavět ji pro opakovanou práci; u těžkých úloh rovnou větší model. |
| Odborníci, hodnotitelé, hemisféry | Změřeno v malém: dva modely chybují na stejných otázkách a zprávách, i když jsou z různých rodin. Shoda dvou je dobrý ukazatel jistoty (96,5 % správně, když se shodnou), ale druhý model přidá nanejvýš 1,6 bodu. | Hodnotitel má mít jinou informaci než řešitel: nástroj, výpočet, simulace, Lean, člověk. U tří velkých učitelů počítat s tím, že se budou mýlit společně; rozhodovat má kontrola, ne hlasování. |
| Učení od velkých modelů (Qwen jako základ) | Malá zkouška vyšla: nejmenší jádro s pamětí případů popsaných velkým modelem dosáhne jeho úspěšnosti (rubriky) nebo ji překoná (spam), při 21× menším výpočtu. | Před tréninkem ověřit podmínky poskytovatelů k učení na jejich výstupech. |
| Psycholog jako hodnotitel | Neměřeno. | Hodí se jako hodnotitel tónu odpovědí. Zkouška: shoda s lidským hodnocením na stovce odpovědí. |
| Fyzikální zpětná vazba (MLab, MCAT) | Neměřeno. | Je to pro techniku totéž co Lean pro matematiku: strojová kontrola. Výsledek simulace může rozhodovat, co smí do první vrstvy paměti. |

## 17. Cesta k 10× a co dál

**Kde 10× je (změřeno):** opakovaná práce vyřizovaná z paměti případů, sestava 1.

**Kde je 6× až 7× (změřeno):** psaní textu oboru, jádro s tabulkou vah a pamětí zkušeností, sestava 2. K 10× tu
vedou dva kroky, které jdou zkusit bez tréninku: zabalení adres (na disku 8×) a větší paměť (zisk roste s počtem
záznamů).

**Kde 10× zatím není:**

- *Paměť znalostního jádra:* 2,8×, na disku po zabalení adres 3,4× (kap. 11). Doučení hodnot tabulky učitelem
  v malé dávce známku nezvedlo; potřebuje grafickou kartu. Realistický cíl s doučením 4 až 5×. [O]
- *Výpočet znalostního jádra:* skutečná úspora žádná, strop 1,6×. Víc jen se sítí naučenou řídkosti.
- *Celek:* závisí na podílu rutiny. Při 90 % rutiny asi 7×, při 97 % asi 13× (s naším nejmenším jádrem jako
  vrátným); s čtecím modelem 10× a 30×.

**Pořadí dalších kroků:**

1. Sestavu 1 zkusit na skutečné poště firmy: vícejazyčný čtecí model, paměť ze schválených e-mailů, 9 kategorií
   z e-mailového centra. Měřit podíl zpráv vyřízených bez velkého modelu a počet oprav člověkem.
2. Totéž pro psaní: nejbližší vyřešený případ jako předloha odpovědi, malé jádro jen doplní. Měřit, kolik slov
   musí jádro skutečně vygenerovat.
3. Paměť faktů čtená adresou (vzorec + odkaz), nejdřív vrstva 2, potom vrstva 1 s kontrolou Leanem.
4. Trénink jádra na grafické kartě: tabulka vah uvnitř, řídké neurony, zpětná vazba od velkých modelů. Před tím
   malý pokus na modelu 0,5 mld.
5. Fáze B (centra, hemisféry) až potom. Hodnotitel má mít jinou informaci než řešitel (nástroj, výpočet, simulace,
   Lean), ne jen jiné váhy.

## 18. Meze

- Všechno je na hotových veřejných modelech bez tréninku. Výjimka: čtenář směru (jedna lineární vrstva) a doučení
  hodnot tabulek (kap. 11).
- Megabajty jsou spočítané z počtu bitů, ne změřené v běžícím programu. Výpočet je počet násobení, ne čas.
- Známka je z 1 140 otázek, nejistota jednoho měření ±1,4 bodu; rozdíly proti přesnému modelu jsou párové.
- Třídění je měřeno na anglických veřejných sadách, 1 000 zpráv na úlohu. Velký model v laťce je základní model
  bez ladění na pokyny; laděný model by bez příkladů dopadl lépe. Proto je v tabulkách i velký model se zkušeností
  a malý čtecí model.
- Model se třemi hodnotami vah je z jiné rodiny než čára.
- Jak zopakovat: [`experiments/stavba/README.md`](../experiments/stavba/README.md), použití každého skriptu je
  v jeho hlavičce.
