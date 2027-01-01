# ADN-R: stavba – deník a výsledky

> **Stav k 31. 12. 2026.** Navazuje na [13 – směr a pokusy](13-adn-r-smer-a-pokusy.md). Autor: Claude Code.
> Skripty a tabulky: [`experiments/stavba/`](../experiments/stavba/). Obrázková verze s klikacím schématem:
> [`adn-r-stavba.html`](adn-r-stavba.html).

Značky: **[P]** změřeno tady a jde to přepočítat skriptem, **[L]** z literatury po paměti, **[O]** odhad.

## 1. Co se dělalo

Díly ADN-R z dokumentu 13 se jeden po druhém nasadily na hotové veřejné modely a změřily proti obyčejným modelům.
Nic se neučilo: stroj má 4 procesorová jádra, 15 GB paměti a žádnou grafickou kartu. Největší model, který se na něj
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

- Dva nejmenší modely na otázky jen hádají.
- SmolLM2 s 1,7 mld. vah má stejnou známku jako Qwen s 0,5 mld. **Stejná stavba, 3,5× rozdíl v ceně jen podle
  toho, jak je model naučený.**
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

Směr dál: tabulku učit uvnitř sítě při tréninku. Bez učení je mez u 16 hodnot. S učením jsou v literatuře modely
se třemi hodnotami na váhu (BitNet [L], 1,6 bitu), tedy paměť asi 10× menší. To je cíl pro vlastní trénink.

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
77,4 %. Druhý názor má cenu jen od modelu, který chybuje jinde, tedy jinak naučeného.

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
tabulkou 16 hodnot, měl by model asi 585 MB (měření, kolik to stojí známky, je ve frontě).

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

### Poctivá laťka: malý model, který jen čte

Třídit zprávy velkým modelem, který umí psát, není běžné uspořádání. Běžný nástroj je malý model, který text jen
čte a dává mu vektor (neumí psát). Změřil jsem ho stejně jako naše jádra, aby úspora nebyla proti slabému soupeři.
Oba modely jsou veřejné a neupravené.

| Kdo dělá adresu (10 000 případů) | Zprávy do 4 rubrik | Požadavky 77 druhů | Paměť | Výpočet proti Qwen 3,1 mld. |
|---|---:|---:|---:|---:|
| Qwen 3,1 mld. (umí psát) | 79,9 % sám, 87,9 % s pamětí 1 000 | 90,8 % | 6 172 MB | 1 |
| jádro 135 mil. (umí psát) | 91,1 % | 88,6 % | 270 MB | 21× menší |
| čtecí model 23 mil. (`all-MiniLM-L6-v2`) | 90,0 % | 92,9 % | 47 MB | **370× menší** |
| čtecí model 118 mil., vícejazyčný včetně češtiny (`multilingual-e5-small`) | | 92,1 % | 235 MB | 150× menší |

U rubrik hlasuje paměť, u požadavků čte čtenář (u čtecího modelu dá samo hlasování 90,5 %).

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

