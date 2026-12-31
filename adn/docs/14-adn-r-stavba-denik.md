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

