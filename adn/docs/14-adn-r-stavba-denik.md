# ADN-R: stavba – deník a výsledky

> **Stav k 1. 1. 2027.** Měření dílů na hotových veřejných modelech. Platný plán výzkumu je [../README.md](../README.md).
> Autor: Claude Code.
> Skripty a tabulky: [`experiments/stavba/`](../experiments/stavba/). Obrázková verze s klikacím schématem:
> [`adn-r-stavba.html`](adn-r-stavba.html).
>
> **Opraveno po nezávislé oponentuře z 1. 1. 2027.** Titulky první verze slibovaly víc, než data dokazují. Co se
> změnilo a proč, je v souhrnu a v kap. 0. Kapitoly 2 až 9, 11 a 12 zůstaly, jak byly; kap. 5, 10, 13 až 18 jsou
> přepsané.

Značky: **[P]** změřeno tady a jde to přepočítat skriptem, **[L]** z literatury po paměti, **[O]** odhad.

## Souhrn (opravený po oponentuře z 1. 1. 2027)

**Cíl majitele:** velký jazykový model, který je stejně dobrý nebo jen o málo horší, a přitom běží na malé grafické
kartě nebo malém počítači.

**Dvě větve, které se nesmí míchat:**

- **Praktická větev** – úspory s hotovými veřejnými modely: zmenšení vah, paměť vedle modelu, pyramida. Všechno, co
  je v tomto deníku změřené, patří sem.
- **Výzkumná větev** – vlastní ADN-R: tabulka vah, výběr neuronů, paměť a pravidla učené společně se sítí od začátku.
  **Tu zatím žádný pokus v tomto deníku neověřil.** Výsledky praktické větve nejsou její potvrzení. Plán a první
  pokusy jsou v dokumentu [15 – výzkumná větev](15-adn-r-vyzkumna-vetev.md).

Nezávislá oponentura (1. 1. 2027) ukázala, že titulky první verze tohoto deníku slibovaly víc, než data dokazují.
Námitky jsem přijal, kontroly zopakoval a titulky opravil. Podrobně v kap. 0.

| Titulek první verze | Co platí po opravě |
|---|---|
| „Rutinní třídění 21× až 370× úsporněji“ | **Staženo jako výsledek ADN-R.** Na třídění zpráv není jazykový model potřeba vůbec: počítání slov s jednou lineární vrstvou, bez neuronové sítě, třídí stejně dobře (90 % / 98 % / 91 %) a stojí setiny milisekundy na zprávu. Srovnání s velkým modelem, který umí psát, bylo srovnání se špatně zvoleným nástrojem. |
| „Pyramida 7× až 11× při stejné kvalitě“ | **Neprokázáno.** Práh jistoty byl vybraný na zkušebních zprávách. S prahem vybraným předem a se stejnou zkušeností pro všechny splnily předem danou toleranci dvě pyramidy z osmi, obě u požadavků (7× méně výpočtu). U spamu je velký model se stejnou zkušeností o 2 až 4 body lepší. |
| „Psaní textu oboru 6× až 7× při stejné kvalitě“ | **Staženo.** Neměřilo se psaní, ale předpověď dalšího slova. Zisk z paměti byl hlavně tam, kde kus zkušebního textu stál v paměti doslova (390 z 600 zpráv). Na zbylých 210 zprávách pomáhá paměť o 1,4 až 4,1 % a menší sestava je o 7,7 % horší než velký model. Velký model se stejnou pamětí je lepší o 9 %. |
| „Znalosti 2,8× méně paměti při stejné známce“ | **Je to odhad, ne změřená rovnost.** Změřeno: model 3,9× menší a známka o 3 až 4 body nižší. Proti běžnému zmenšení na 4 bity je naše tabulka lepší jen málo (+2,5 bodu, nejistota ±3,1). |
| „Polovina neuronů stačí“ | Platí jen s dokonalým výběrem, který v provozu není. Je to strop, ne výsledek. |
| Účet výpočtu | **Opravena chyba:** výstupní vrstva se účtovala za každé slovo zprávy, ačkoli se počítá nejvýš jednou. Velký model tím vyšel o 11 % dražší. Tabulky jsou přepočítané; navíc je teď změřený i skutečný čas. |

**Co po opravě stojí** (změřeno na nezměněných veřejných modelech, jde přepočítat):

| Zjištění | Číslo | Kde |
|---|---|---|
| Zmenšení vah do tabulky 16 hodnot | model 3,9× menší za 3 až 4 body známky; zabalení adres beze ztráty dalších 1,2× | kap. 5, 11 |
| Větší síť s hrubými vahami poráží menší přesnou | Qwen 3,1 mld. s tabulkou: 1,6 GB a 67 %; přesný Qwen 1,5 mld.: 3,1 GB a 64 % | kap. 5 |
| Váhy se třemi hodnotami učené od začátku (cizí veřejný model) | drží čáru s 1,5× až 2,8× menší pamětí | kap. 9 |
| Vynechání posledních vrstev | 2 vrstvy z 28 beze ztráty (−0,3 bodu ±1,7); víc už ne | kap. 12 |
| Výběr části neuronů | dokonalý výběr poloviny je beze ztráty; žádný levný dodatečný výběr nefunguje | kap. 3 |
| Paměť jako text vložený před otázku | zkouškám škodí (−3,9 a −4,7 bodu) | kap. 7 |
| Paměť čtená adresou | pomáhá tolik, kolik se věc opakuje doslova: u nového textu 1,4 až 4 %, u textu zčásti uloženého 13 až 39 % | kap. 13 |
| Dva modely vedle sebe | chybují na stejných položkách, i když jsou z různých rodin; druhý názor přidá nanejvýš 1,6 bodu | kap. 8, 10 |
| Pyramida na zkouškových otázkách | nešetří (o 9 až 32 % dráž) | kap. 8 |

**Závěr po opravě.** S hotovými modely bez vlastního tréninku jsem k cíli „stejně dobrý model na malém počítači“
došel takhle daleko: model 3,9× menší za cenu 3 až 4 bodů známky, což je o málo lepší než běžná praxe. Desetinásobek
při stejné kvalitě změřený není nikde. Kde vyšla velká čísla, bylo to proti špatně zvolenému soupeři nebo díky
opakování textu. Měření zároveň ukazují, kudy dál: všechno, co selhalo dodatečně na hotové síti (výběr neuronů,
hrubší tabulka, adresa), selhalo proto, že to síť při učení neznala. Cizí model učený s hrubými vahami od začátku
čáru drží. Proto další práce patří tréninku (dokument 15).

**Pravidlo pro příští tvrzení „N× úsporněji“** (převzato od oponenta): 1. dovolená ztráta kvality je určená předem;
2. horní mez 95% intervalu párového rozdílu se do ní vejde; 3. plná cena na správně vyřízený případ je nejvýš 1/N
ceny nejlevnější dostatečné kontroly, a tou kontrolou je i nejjednodušší nástroj bez neuronové sítě; 4. nic se
nevybírá na zkušebních datech; 5. zvlášť se uvede výsledek na položkách, které se v paměti neopakují.

## 0. Oponentura z 1. 1. 2027 a opravy [P]

Oponent prošel revizi `3b95fd5a`. Tady je, co namítl, co jsem ověřil a co se změnilo. Všechny kontroly jdou zopakovat.

| Námitka | Ověření tady | Výsledek |
|---|---|---|
| Chybí nejlevnější kontrola: třídění bez neuronové sítě | [`control.py`](../experiments/stavba/control.py), [`control.csv`](../experiments/stavba/results/control.csv) | Potvrzeno. Zprávy 84,7 % (1 000 případů) a 90,2 % (10 000); spam 97,9 %; požadavky 91,2 %. Oponent uvádí 83,1 % a 89,8 % (jiné nastavení téhož postupu). |
| Zkušební zprávy se zčásti doslova překrývají s pamětí | [`overlap.py`](../experiments/stavba/overlap.py), [`overlap_text.csv`](../experiments/stavba/results/overlap_text.csv), [`overlap_news.csv`](../experiments/stavba/results/overlap_news.csv) | Potvrzeno přesně: text 390 / 118 / 79 / 0 z 600, třídění 250 / 44 / 27 / 0 z 1 000. U třídění překryv výsledek nemění (91,1 % bez překryvu i s ním). U textu ho mění zásadně (kap. 13). |
| Chyba v účtu výpočtu: výstupní vrstva za každé slovo | [`rebill.py`](../experiments/stavba/rebill.py), [`bill_models.csv`](../experiments/stavba/results/bill_models.csv) | Potvrzeno. Velký model byl nadsazen 1,11×. Po opravě: nejmenší jádro proti velkému modelu 24× (bylo 21×), malý čtecí model 340× (bylo 370×). |
| Počet násobení není čas | [`speed.py`](../experiments/stavba/speed.py), [`speed.csv`](../experiments/stavba/results/speed.csv) | Změřeno na tomto stroji, zprávy po jedné: kontrola bez sítě 0,05 ms na zprávu, malý čtecí model 8 ms, nejmenší jádro 56 ms, Qwen 0,5 mld. 104 ms, Qwen 3,1 mld. 311 ms. Ve skutečném čase je tedy nejmenší jádro proti velkému modelu 5,5× rychlejší (počet násobení říkal 24×) a čtecí model 38× (počet násobení říkal 340×). Kontrola bez sítě je 7 000× rychlejší než velký model. |
| Nerovný počet případů (malé jádro 10 000, velký model 1 000) | stejné případy pro všechny: [`routine_news_taught.csv`](../experiments/stavba/results/routine_news_taught.csv), `pyramid_fair_*.csv` | Potvrzeno. Při stejných 3 000 případech u rubrik: velký model 89,6 %, nejmenší jádro 89,0 %, kontrola bez sítě 87,5 % (nejistota ±2). U spamu při stejných 800 případech je velký model lepší o 2 až 4 body. Doměření velkého modelu s 10 000 případy jsem zastavil: hodina výpočtu, která by závěr nezměnila. |
| Prahy pyramidy vybrané na zkušebních zprávách | [`pyramid_fair.py`](../experiments/stavba/pyramid_fair.py), `pyramid_fair_*.csv` | Potvrzeno. S prahem vybraným na odložených případech a stejnou zkušeností: viz kap. 10. Dřívější „11× při stejné kvalitě“ bylo 31 chyb proti 22 na 1 000 zpráv. |
| „Psaní textu“ je ve skutečnosti předpověď dalšího slova; soupeř bez stejné paměti | rozdělení podle překryvu, velký model se stejnou pamětí a tabulkou | Potvrzeno (kap. 13). Zkouška psaní odpovědí na otázky je v dokumentu 15. |
| „2,8× při stejné známce“ je dopočet z čáry | přepsáno v kap. 5 | Přijato. Doplněno i srovnání s běžným zmenšením na 4 bity. |
| „Vyrovnání“ odpovědí velkého modelu používá zkušební zprávy | – | Přijato, platí. Řádky „sám“ s vyrovnáním používají průměr přes zkušební zprávy (bez správných odpovědí). V provozu by se vyrovnání muselo nastavit předem na starších zprávách. |
| Test znalostí má 20 otázek na obor | – | Přijato. Celková známka (1 140 otázek, ±1,4 bodu) platí; jednotlivé obory z toho číst nejde. |
| Vše se jmenuje „ADN-R“, i když jde o známé postupy | rozděleno na dvě větve | Přijato. Zmenšení vah, třídění podle vektoru, hledání v paměti a pyramida jsou známé postupy. Původní myšlenka ADN-R (šachovnice, která se učí se sítí a známé situace řeší bez průchodu celou sítí) ověřená není. |

Co oponent uznal a co zůstává: čára obyčejných modelů a metr, měření tabulky vah, strop výběru neuronů, selhání
levných výběrů, selhání vloženého textu, shodné chyby dvou modelů, hloubka.

## 1. Co se dělalo

Díly ADN-R z dokumentu 13 se jeden po druhém nasadily na hotové veřejné modely a změřily proti obyčejným modelům.
To je praktická větev: říká, co jde získat dodatečně, bez vlastního tréninku. Neříká, co by dala síť, která se
s těmi díly učí od začátku.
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

| Varianta | Bitů na váhu | Paměť | Známka | Změna (±95 %) | Text | Odhad z čáry: paměť při stejné známce / textu |
|---|---:|---:|---:|---:|---:|---:|
| tabulka 8 hodnot, s vyrovnáváním | 3,12 | 193 MB | 41,9 % | −7,9 (±3,1) | +16,9 % | 2,7× / 0,8× |
| **tabulka 16 hodnot, s vyrovnáváním** | 4,24 | 262 MB | 46,6 % | −3,3 (±2,1) | +5,0 % | **2,9× / 2,2×** |
| tabulka 32 hodnot, s vyrovnáváním | 5,47 | 338 MB | 48,3 % | −1,5 (±2,0) | +1,1 % | 2,6× / 2,6× |
| tabulka 64 hodnot, s vyrovnáváním | 6,95 | 429 MB | 49,1 % | −0,7 (±1,3) | +0,4 % | 2,2× / 2,2× |
| tabulka 16 hodnot, jednoduchá | 4,24 | 262 MB | 43,4 % | −6,4 (±3,0) | +11,7 % | 2,2× / 1,0× |
| běžná rovnoměrná mřížka 16 hodnot | 4,03 | 249 MB | 36,1 % | −13,7 (±3,5) | +22,7 % | 1,3× / 0,3× |
| běžná mřížka 16 hodnot, s vyrovnáváním (GPTQ [L]) | 4,03 | 249 MB | 44,0 % | −5,8 (±3,0) | +11,8 % | 2,5× / 1,1× |

Větší modely, tabulka 16 hodnot:

| Model | Paměť před → po | Známka před → po | Text | Odhad z čáry: paměť při stejné známce / textu |
|---|---|---|---:|---:|
| Qwen 1,5 mld., s vyrovnáváním | 3 087 → 798 MB | 63,8 → 59,8 % (−3,9 ±2,0) | +3,7 % | **2,8× / 2,7×** |
| Qwen 3,1 mld., vážená bez vyrovnávání | 6 172 → 1 581 MB | 69,9 → 67,1 % (−2,8 ±2,0) | +6,4 % | **2,8× / 1,7×** |

**Jak číst poslední sloupec (opraveno po oponentuře).** Není to změřená rovnost. Změřené je jen tohle: model je
3,9× menší a jeho známka je o 3 až 4 body nižší. „2,8×“ vznikne dopočtem: jak velký by asi byl obyčejný model, který
by měl tu nižší známku, kdyby ležel na spojnici mezi dvěma změřenými obyčejnými modely. Takový model nikdo nezměřil.
U modelu 0,5 mld. je to navíc prodloužení čáry pod její nejmenší bod. U modelu 3,1 mld. se vyrovnávání chyb nevešlo
do paměti stroje.

Co z toho plyne:

1. **Změřeno: 3,9× menší model za 3 až 4 body známky.** Dopočet z čáry z toho dělá asi 2,8× méně paměti při stejné
   známce, shodně na třech velikostech; je to odhad, ne změřená rovnost.
   **Proti běžné praxi je zisk malý.** Kdo dnes chce model zmenšit, vezme běžnou mřížku 16 hodnot s vyrovnáváním
   chyb (předposlední řádek první tabulky): 249 MB a 44,0 %. Naše tabulka: 262 MB a 46,6 %. Rozdíl 2,5 bodu je
   uvnitř nejistoty (±3,1); na textu je tabulka lepší o 6,1 % (±0,6). Poctivě tedy: proti modelu s 16bitovými
   vahami asi 2,8×, proti běžně zmenšenému modelu jen o málo víc než 1×.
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
Tabulky po řádcích s vyrovnáváním chyb jsou v literatuře popsané (SqueezeLLM [L]). Tenhle díl tedy není objev a není
to ani důkaz ADN-R: je to známé zmenšování hotového modelu, změřené naším metrem. Původní myšlenka – tabulka, která
vzniká při učení sítě – tu ověřená není.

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

## 10. Rutinní práce: třídění zpráv z paměti případů [P] (opraveno po oponentuře)

**Nejdřív to hlavní.** Na tyhle tři úlohy není jazykový model potřeba vůbec. Spočítat slova a dvojice slov ve zprávě
a dát nad to jednu lineární vrstvu (žádná neuronová síť, postup starý desítky let) třídí stejně dobře jako všechno
ostatní v této kapitole. Ukázal to oponent, tady je to zopakované na stejných případech a stejných zkušebních
zprávách.

| Kdo třídí (1 000 zkušebních zpráv) | Zprávy do 4 rubrik | Spam | Požadavky 77 druhů | Co se musí uložit | Čas na zprávu |
|---|---:|---:|---:|---:|---:|
| **bez neuronové sítě:** slova a dvojice slov + lineární vrstva | **90,2 %** | **97,9 %** | 89,5 % | 3 až 10 MB | 0,01 až 0,06 ms |
| bez neuronové sítě: skupiny 2 až 5 písmen + lineární vrstva | 89,2 % | 97,9 % | **91,2 %** | 2 až 5 MB | 0,06 až 0,41 ms |
| malý čtecí model 23 mil. vah (neupravený) + paměť případů nebo čtenář | 90,0 % | 96,7 % | 92,9 % | 47 MB | 8 ms |
| nejmenší jádro 135 mil. vah (neupravené, umí psát) + paměť nebo čtenář | 91,1 % | 95,1 % | 88,6 % | 270 MB | 56 ms |
| Qwen 3,1 mld. vah (neupravený) + stejná zkušenost | 89,6 % (měl jen 3 000 případů) | 97,8 % (měl jen 1 000 případů) | 90,8 % | 6 172 MB | 311 ms |
| Qwen 3,1 mld. sám, jen podle zadání, bez případů | 79,9 % | 72,8 % | – | 6 172 MB | 325 ms |

Případů je 10 000 (u spamu 5 000). Nejistota jednoho čísla je ±1 až ±2 body, takže první čtyři řádky jsou u rubrik
a požadavků nerozlišitelné. Čas je změřený na tomto stroji (4 procesorová jádra, bez grafické karty), zprávy po
jedné; u řádků bez sítě jedním vláknem.

**Co z toho plyne.** Titulek první verze „21× až 370× úsporněji“ srovnával malé modely s velkým modelem, který umí
psát a na třídění se nehodí. Proti nejlevnější dostatečné kontrole žádná úspora není: kontrola je levnější než
všechno ostatní a stejně dobrá. **Titulek je stažen.** Třídění podle vektoru textu je známý postup a není to důkaz
ADN-R.

Níže zůstávají původní měření, s opraveným účtem výpočtu, protože z nich plynou vzory pro další práci.

**Jak se měřilo.** Jádro se neučí. Zprávu přečte a směrový vektor, který má v okamžiku, kdy by začalo odpovídat, je
adresa do paměti vyřešených případů.

- *Paměť*: uložené případy (adresa zkrácená na 64 čísel + správná třída). Hlasuje 16 nejbližších.
- *Čtenář směru*: jedna lineární vrstva naučená na stejných případech.
- *Velký model*: Qwen 3,1 mld. vah, základní verze bez ladění na pokyny.

**Účet výpočtu (opravený):** násobení v blocích modelu × počet slov zprávy; výstupní vrstva jednou a jen tam, kde
model odpovídá slovem („sám“); k tomu hledání v paměti nebo čtenář. Nezapočítává se pozornost mezi slovy a řazení
sousedů. Je to počet násobení, ne čas; čas je v tabulce nahoře.

### Zprávy do 4 rubrik (AG News)

| Kdo třídí | Správně (±95 %) | Megabajty | Výpočet proti velkému modelu |
|---|---:|---:|---:|
| Qwen 3,1 mld. sám, jen podle zadání | 79,9 % (±2,5) | 6 172 | 1 |
| Qwen 3,1 mld. + paměť 1 000 případů | 87,9 % | 6 172 | 1 |
| Qwen 3,1 mld. + paměť 3 000 případů | 88,8 % | 6 172 | 1 |
| Qwen 3,1 mld. + čtenář, 3 000 případů | 89,6 % (±1,9) | 6 172 | 1 |
| jádro 135 mil. + paměť 3 000 případů | 89,0 % | 269 | 0,042 |
| Qwen 1,5 mld. sám | 70,5 % | 3 087 | 0,47 |
| jádro 135 mil. (SmolLM2) samo | 69,1 % | 269 | 0,042 |
| jádro 135 mil. + paměť 100 případů | 82,1 % | 269 | 0,042 |
| jádro 135 mil. + paměť 1 000 případů | 87,4 % | 269 | 0,042 |
| jádro 135 mil. + paměť 10 000 případů | 91,1 % (±1,8) | 270 | 0,042 (24× méně) |
| jádro 360 mil. + paměť 10 000 | 88,6 % | 725 | 0,123 |
| Qwen 0,5 mld. s tabulkou vah + paměť 10 000 | 83,9 % | 263 | 0,129 |
| bez neuronové sítě, 1 000 případů | 84,7 % | 2 | – |
| bez neuronové sítě, 3 000 případů | 87,5 % | 4 | – |
| bez neuronové sítě, 10 000 případů | 90,2 % (±1,8) | 10 | – |

Sto vyřešených případů stačí, aby nejmenší jádro předběhlo 23× větší model bez zkušenosti (82 % proti 80 %).
**Při stejné zkušenosti (3 000 případů) jsou si velký model, nejmenší jádro i kontrola bez sítě rovny** (89,6 %,
89,0 % a 87,5 %; nejistota ±2 body). Velký model nemá změřeno víc než 3 000 případů. Paměť 10 000 případů zabere
1,3 MB.

### Zákaznické požadavky, 77 druhů (Banking77)

| Kdo třídí (10 000 případů) | Správně (±95 %) | Megabajty | Výpočet proti velkému modelu |
|---|---:|---:|---:|
| Qwen 3,1 mld. + čtenář | 90,8 % (±1,8) | 6 172 | 1 |
| Qwen 3,1 mld., jen hlasování sousedů | 65,2 % | 6 213 | 1 |
| Qwen 0,5 mld. s tabulkou vah + čtenář | 90,6 % | 262 | 0,129 (7,8× méně) |
| jádro 360 mil. + čtenář | 89,7 % | 724 | 0,119 (8,4× méně) |
| jádro 135 mil. + čtenář | 88,6 % (±2,0) | 269 | 0,040 (25× méně) |
| jádro 135 mil., jen hlasování sousedů | 68,9 % | 281 | 0,040 |
| bez neuronové sítě (skupiny písmen) | 91,2 % (±1,8) | 5 | – |

Křivka učení čtenáře u jádra 135 mil.: 300 případů 50 %, 1 000 případů 72 %, 3 000 případů 83 %, 10 000 případů
89 %. Kontrola bez sítě: 1 000 případů 72 %, 10 000 případů 91 %.

### Spam v e-mailech (Enron)

| Kdo třídí | Správně (±95 %) | Megabajty | Výpočet proti velkému modelu |
|---|---:|---:|---:|
| Qwen 3,1 mld. sám, jen podle zadání | 72,8 % (±2,8) | 6 172 | 1 |
| Qwen 3,1 mld. + čtenář, 1 000 případů | 97,8 % (±0,9) | 6 172 | 1 |
| jádro 135 mil. + paměť 100 případů | 89,8 % | 269 | 0,041 |
| jádro 135 mil. + čtenář, 5 000 případů | 95,1 % (±1,3) | 269 | 0,041 (24× méně) |
| jádro 360 mil. + čtenář, 5 000 případů | 97,4 % | 724 | 0,121 (8,3× méně) |
| Qwen 0,5 mld. s tabulkou vah + čtenář, 5 000 případů | 95,4 % | 262 | 0,129 (7,8× méně) |
| bez neuronové sítě, 1 000 případů | 96,5 % (±1,1) | 1 | – |
| bez neuronové sítě, 5 000 případů | 97,9 % (±0,9) | 3 | – |

Bez příkladů modely spam skoro nepoznají (velký 73 %, malé kolem 50 %, tedy hádání). Zkušenost tu dělá všechno.
**Srovnání nahoře není rovné:** velký model měl 1 000 případů, malé 5 000. Se stejnými 800 případy pro všechny:
velký model 98,1 % (19 chyb na 1 000 zpráv), jádro 360 mil. 96,1 % (39 chyb), jádro 135 mil. 93,8 % (62 chyb), malý
čtecí model 94,1 % (59 chyb). Velký model je tedy při stejné zkušenosti na spamu lepší o 2 až 4 body.

### Pyramida: malý model odpoví, když si je jistý, jinak velký (opraveno)

Cena pyramidy proti velkému modelu je **c + (1 − p)**: c je cena malého modelu děleno cenou velkého, p je podíl
zpráv, které malý vyřídí sám. Malý model se platí u každé zprávy, velký jen u zbytku. Megabajty se sčítají: musí být
uložené oba modely, paměť pyramida nešetří.

V první verzi byl práh jistoty vybraný podle výsledku na zkušebních zprávách, což se nesmí. Tady je to změřené znovu:
všichni mají stejné případy, pětina je odložená, práh se vybere na ní podle pravidla určeného předem (nejnižší práh,
při kterém pyramida na odložených případech ztrácí nejvýš 1 bod proti velkému modelu) a jednou se použije na
zkušební zprávy. Dovolená ztráta je 2 body; splněno je, jen když se do 2 bodů vejde i horní mez 95% intervalu.

| Úloha | Sestava | Správně | Ztráta proti velkému modelu (95% interval) | Do 2 bodů? | Výpočet |
|---|---|---:|---:|---|---:|
| Požadavky (8 000 případů) | velký model se čtenářem | 89,8 % | – | – | 1 |
| | jádro 135 mil. samo | 88,4 % | 1,4 (−0,5 až 3,3) | ne | 25× méně |
| | pyramida 135 mil. → velký | 88,6 % | 1,2 (−0,6 až 3,0) | ne | 13× méně |
| | jádro 360 mil. samo | 89,5 % | 0,3 (−1,5 až 2,1) | těsně ne | 8,4× méně |
| | **pyramida 360 mil. → velký** | 90,1 % | −0,3 (−2,1 až 1,5) | **ano** | **7,1× méně** |
| | malý čtecí model sám | 91,9 % | −2,1 (−3,8 až −0,3), je lepší | ano | 336× méně |
| Spam (800 případů) | velký model se čtenářem | 98,1 % | – | – | 1 |
| | jádro 135 mil. samo i v pyramidě | 93,8 % | 4,3 (2,9 až 5,8) | ne | 24× méně |
| | jádro 360 mil. samo i v pyramidě | 96,1 % | 2,0 (1,0 až 3,1) | ne | 8,3× méně |
| | malý čtecí model v pyramidě | 94,5 % | 3,6 (2,3 až 5,0) | ne | 63× méně |
| Rubriky (2 400 případů) | velký model se čtenářem | 89,5 % | – | – | 1 |
| | jádro 135 mil. samo | 87,9 % | 1,6 (−0,2 až 3,4) | ne | 24× méně |
| | pyramida 135 mil. → velký | 88,4 % | 1,1 (−0,5 až 2,7) | ne | 12× méně |
| | malý čtecí model v pyramidě | 88,2 % | 1,3 (0,1 až 2,5) | ne | 3,3× méně |

- **Dřívější „7× až 11× při stejné kvalitě“ neplatí.** U spamu to bylo 25 a 31 chyb proti 22 na 1 000 zpráv a práh
  byl vybraný na zkušebních zprávách. S poctivým výběrem vyšlo pravidlo u spamu na práh, při kterém malý model
  odpovídá skoro vždy, a toleranci nesplnil. 200 odložených případů na výběr prahu nestačí.
- Splněná tolerance: jen u požadavků, a to pyramida 360 mil. → velký (7× méně výpočtu) a malý čtecí model (336× méně;
  je sám lepší než velký model, který se na třídění nehodí). Z osmi změřených pyramid tedy dvě.
- Protože kontrola bez sítě třídí stejně dobře a je ještě levnější, nemá pyramida jazykových modelů u třídění
  praktický význam. Vzorec c + (1 − p) ale platí obecně a hodí se pro úlohy, kde levná kontrola nestačí.

### Tabulka vah × paměť případů, a velký model jako učitel

Zprávy do 4 rubrik, jádro 135 mil. vah:

| Jádro | Megabajty celkem | Samo | + paměť 10 000 případů | + 3 000 případů popsaných velkým modelem |
|---|---:|---:|---:|---:|
| přesné | 270 | 69,1 % | 91,1 % | 79,8 % |
| s tabulkou 16 hodnot | 75 | 67,3 % | 88,9 % | 81,1 % |
| s tabulkou 8 hodnot | 55 | 65,0 % | 87,2 % | 79,2 % |
| Qwen 3,1 mld. sám (učitel) | 6 172 | 79,9 % | | |
| bez neuronové sítě, 10 000 případů | 10 | | 90,2 % | |

- **Tabulka vah a paměť případů se skládají:** tabulka 16 hodnot stojí 2 body, tabulka 8 hodnot 4 body.
- **Velký model jako učitel, bez popisků od člověka.** Velký model zatřídil 3 000 uložených zpráv (správně má 82 %
  z nich) a jeho odpovědi šly do paměti. Nejmenší jádro s touto pamětí třídí na 79,8 %, tedy stejně jako učitel
  (79,9 %). U spamu žák učitele předčil: 83 až 87 % proti 73 %, protože hlasování 16 sousedů průměruje učitelovy
  chyby. Je to známý postup (malý model se učí z odpovědí velkého) a s popisky od člověka je výsledek o 10 bodů
  lepší.
- **Mělké čtení:** adresa se dá přečíst už po 25. vrstvě ze 30 (90,0 % místo 91,1 %), to je 17 % výpočtu jádra
  méně. Po 22. vrstvě je to 83,7 %, po 20. a 15. vrstvě 77 %: adresa zraje až v posledních vrstvách.

### Dva malé modely vedle sebe („dvě hemisféry“ v malém)

Požadavky 77 druhů. Zprávu přečtou dva různé malé modely, každý má svého čtenáře nad stejnými 10 000 případy.

| Dvojice | První sám | Druhý sám | Oba dohromady | Oba špatně | Kdyby chybovali nezávisle |
|---|---:|---:|---:|---:|---:|
| jádro 135 mil. + čtecí model 23 mil. (různé rodiny) | 88,7 % | 92,8 % | 92,6 % | 4,9 % zpráv | 0,8 % |
| jádro 135 mil. + jádro 360 mil. (stejná rodina) | 88,7 % | 89,7 % | 91,3 % | 6,2 % | 1,2 % |
| dva čtecí modely (23 mil. + 118 mil.) | 92,8 % | 92,0 % | 93,2 % | 5,1 % | 0,6 % |

- **Dva modely chybují na stejných zprávách, i když jsou z různých rodin.** Těžká zpráva je těžká pro všechny.
  Druhý model proto přidá nanejvýš 0,4 až 1,6 bodu.
- **Shoda dvou je dobrý ukazatel jistoty:** když se shodnou (89 až 93 % zpráv), mají pravdu v 96,5 %.
- **Směr:** nezávislý druhý názor musí mít jinou informaci, ne jen jiné váhy: jiná data, nástroj, výpočet, ověřená
  paměť faktů. To je důvod, proč má být druhá hemisféra paměť a strojová kontrola, a ne další model stejného druhu.

### Co z kapitoly platí po opravě

1. Třídění podle směrového vektoru s pamětí případů funguje, ale není to objev ani úspora ADN-R: nejjednodušší
   postup bez sítě ho dorovná. Před každým dalším pokusem se nejdřív změří nejlevnější kontrola.
2. Na adresu je lepší model učený přímo na čtení než velké jádro: 23 mil. vah dělá lepší adresu než 3,1 mld. Stejný
   vzor jako u výběru neuronů: adresa se musí učit.
3. Zkušenost (uložené případy) dělá u těchto úloh víc než velikost modelu: sto případů zvedne nejmenší jádro z 69 na
   82 %.
4. Při stejné zkušenosti je větší model stejný nebo lepší (spam o 2 až 4 body). Menší model tedy není zadarmo.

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

Nejistota jednotlivých čísel je ±0,4 až ±1,0. **Pozor na sloupec „Text zpráv“:** zkušební zprávy se s uloženými
zčásti doslova překrývají (viz níž), takže jeho čísla jsou nadsazená opakováním. Pro nový text platí spíš sloupec
encyklopedie: −2 až −3 %.

1. **Paměť čtená adresou text nezhoršuje; vložený text škodil.** Stejná myšlenka, jiné uložení: −2 až −3 % u nového
   textu místo zhoršení (u zpráv až −6 %, ale tam se text opakuje).
2. **Zisk roste s počtem záznamů a s tím, jak moc se text opakuje.** U zpráv z −2,1 % na −6,1 % při desetinásobku
   záznamů, u encyklopedie jen z −2,0 % na −3,1 %.
3. **Adresu jde zkrátit.** Z 896 čísel na 64: paměť 14× menší a zisk skoro stejný (−5,2 % místo −6,1 %).
4. **Adresa ze směrového vektoru je na jeden záznam účinnější než adresa z posledních slov** (u zpráv −5,2 až −6,1 %
   proti −4,0 %). Záznam je ale 5× větší a čtení stojí hledání. Na megabajt vyhrává jednoduchá adresa z posledních
   slov, proto je použitá v kombinaci níž.

### Kombinace: tabulka vah × paměť zkušeností na textu zpráv (opraveno po oponentuře)

Paměť je tabulka „co následovalo po posledních třech slovech“ ze 110 000 zpráv (5,8 mil. slov, 95 MB). Zkouška na
600 jiných zprávách. Nic se neučí; čtení paměti nestojí žádný průchod modelem. **Měří se, jak dobře sestava
předpovídá další slovo hotového textu** (bity na bajt, méně je líp). Není to zkouška psaní: žádný text se negeneruje.

| Sestava | Megabajty celkem | Všech 600 zpráv | 210 zpráv bez doslovné shody s pamětí | 390 zpráv s doslovnou shodou |
|---|---:|---:|---:|---:|
| Qwen 0,5 mld. sám (obyčejný) | 988 | 1,064 | 1,152 | 1,018 |
| Qwen 0,5 mld. + paměť | 1 083 | 0,930 | 1,122 (−2,6 %) | 0,829 (−18,5 %) |
| Qwen 0,5 mld. s tabulkou vah + paměť | 356 | 0,976 | 1,182 (−4,1 %) | 0,868 (−21,8 %) |
| Qwen 1,5 mld. sám (obyčejný) | 3 087 | 0,928 | 1,024 | 0,878 |
| Qwen 1,5 mld. + paměť | 3 182 | 0,837 | 1,005 (−1,8 %) | 0,748 (−14,8 %) |
| Qwen 1,5 mld. s tabulkou vah + paměť | 892 | 0,873 | 1,050 (−2,4 %) | 0,781 (−16,9 %) |
| Qwen 3,1 mld. sám (obyčejný) | 6 172 | 0,877 | 0,975 | 0,825 |
| Qwen 3,1 mld. + paměť | 6 267 | 0,800 | 0,961 (−1,4 %) | 0,715 (−13,3 %) |

V závorce je zisk z paměti proti téže sestavě bez paměti. „Doslovná shoda“ = aspoň 32 bajtů zkušební zprávy stojí
někde v uložených zprávách znak po znaku (spočítal oponent, tady zopakováno: 390 z 600; aspoň 64 bajtů 118; aspoň
96 bajtů 79; celá stejná zpráva žádná). Skript [`overlap.py`](../experiments/stavba/overlap.py), tabulka
[`overlap_text.csv`](../experiments/stavba/results/overlap_text.csv).

**Co platí:**

- **Paměť pomáhá skoro jen tam, kde se text opakuje doslova.** U zpráv, které mají kus textu v paměti, je zisk 13 až
  22 % (u shody 64 bajtů a víc 27 až 39 %). U zpráv bez doslovné shody jen 1,4 až 4,1 %.
- **Dřívější titulek „6,9× méně paměti při stejné kvalitě“ neplatí a je stažen.** Qwen 1,5 mld. s tabulkou a pamětí
  vycházel stejně jako obyčejný Qwen 3,1 mld. (0,873 proti 0,877) jen proto, že dvě třetiny zkušebních zpráv mají
  kus textu v paměti. Na zprávách bez shody je ta sestava **o 7,7 % horší** než obyčejný velký model (rozdíl 0,075
  bitu na bajt, 95% interval 0,066 až 0,085). Na zprávách se shodou je o 5,4 % lepší.
- **Soupeř nebyl vybavený stejně.** Když velký model dostane stejnou paměť, je o 9 % lepší než menší sestava
  (0,800 proti 0,873), na obou částech zkoušky stejně.
- Paměť pomáhá každé velikosti modelu podobně; větším o něco méně.

**Co si z toho vzít.** Paměť zkušeností nahradí počítání tam, kde se věc skutečně opakuje, a skoro nikde jinde. To
není vada paměti, to je její povaha. Pro cíl „velký model na malém počítači“ z toho plyne: paměť nenahradí to, co
velký model umí navíc u nového textu. Co přesně paměť dá u otázek, se musí změřit na otázkách (dokument 15).

## 14. Vzory a tendence k dalšímu bádání (opraveno po oponentuře)

Seřazeno podle toho, jak moc mění další postup.

1. **Co síť při učení neznala, to na ní dodatečně nefunguje.** Výběr části neuronů, hrubší tabulka vah, adresa do
   skupin vah, dřívější výstup: všechno dodatečně nasazené na hotovou síť selhalo nebo stálo body. Přitom dokonalý
   výběr poloviny neuronů je beze ztráty a cizí model učený se třemi hodnotami vah od začátku čáru drží.
   *Dál:* tabulku vah i výběr neuronů učit společně se sítí. To je jádro výzkumné větve.
2. **Paměť ušetří tolik, kolik se věc opakuje doslova.** Text, jehož kus v paměti stojí: zisk 13 až 39 %. Nový text
   stejného druhu: 1,4 až 4 %. Zkouškové otázky s pasážemi vloženými jako text: zhoršení.
   *Dál:* paměť faktů čtenou adresou měřit na otázkách a vždy zvlášť na položkách, které se v paměti neopakují.
3. **Výsledek bez nejlevnější kontroly nic neříká.** U třídění dorovnalo všechno počítání slov bez sítě.
   *Dál:* každý pokus má předem danou nejlevnější kontrolu, dovolenou ztrátu a nic nevybírá na zkušebních datech.
4. **Adresa se musí učit.** Hlasování sousedů stačí u 4 tříd, u 77 ne; naučený čtenář směru přidá 20 bodů. Model
   učený na čtení (23 mil. vah) dělá lepší adresu než jádro 3,1 mld.
5. **Pyramida stojí c + (1 − p).** Šetří jen tam, kde většinu práce vyřídí levné patro a kde je levné patro opravdu
   levné. Na zkouškových otázkách malý model jistě zvládne 7 až 9 % a pyramida prodělá. Paměť pyramida nešetří.
6. **Modely chybují na stejných položkách, i když jsou z různých rodin.** U zkouškových otázek přidá druhý názor
   menšího modelu tolik co model, který hádá. U třídění chybují dva různé malé modely společně u 5 % zpráv; kdyby
   chybovali nezávisle, bylo by to 0,8 %. *Dál:* druhá hemisféra má mít jinou informaci než první: ověřenou paměť
   faktů, nástroj, výpočet, simulaci. Ne jen jiné váhy.
7. **Vložený text ruší, paměť čtená adresou neruší.** Pasáže z encyklopedie před otázkou zhoršily oba modely.
   Paměť čtená adresou text nezhoršuje a nestojí průchod modelem. Na otázkách zatím změřená není.
8. **Jak je model naučený, dělá 3,5×.** SmolLM2 s 1,7 mld. vah má stejnou známku jako Qwen s 0,5 mld. Trénink je
   páka větší než všechny úpravy hotového modelu dohromady.
9. **Větší síť s hrubou tabulkou poráží menší přesnou.** Na starých i současných modelech. Tři hodnoty naučené od
   začátku vycházejí na megabajty stejně jako 16 hodnot nasazených dodatečně.
10. **Několik velkých vah nese většinu práce.** Proto je tabulka hodnot lepší než rovnoměrná mřížka a proto
    vyrovnávání chyb tolik pomáhá.
11. **Čím lépe naučená síť, tím méně volného místa.** Na starém GPT-2 hrubé adresy zčásti fungovaly, na Qwenu ne.
    Malý současný model snese hrubší tabulku hůř než velký.
12. **Obory mají v síti mapu, ale společné jádro je větší.** 68 % nejpoužívanějších neuronů sdílejí i nepříbuzné
    obory. (Test má 20 otázek na obor, takže o jednotlivých oborech víc říct nejde.)
13. **Dva teploměry se mezi rodinami neshodnou.** SmolLM2 360 mil. předpovídá text líp než Qwen 0,5 mld., ale na
    otázky jen hádá. Inteligenci měří otázky, ne předpověď textu.
14. **Adresa i odpověď zrají v posledních vrstvách.** U třídění je adresa skoro hotová po 25. vrstvě ze 30, u znalostí
    vzniká odpověď skokem ve 22. až 24. vrstvě z 28. Hloubkou se na hotovém modelu ušetří nanejvýš 9 až 12 %.
15. **Učitel:** paměť popsaná velkým modelem místo člověka dovede nejmenší jádro na úroveň učitele. Známý postup;
    hodí se jako levný zdroj případů, které potom potvrzuje člověk nebo strojová kontrola.

## 15. Tři sestavy: co je změřené a co je zatím jen plán

Klikací schémata jsou na stránce [`adn-r-stavba.html`](adn-r-stavba.html).

**Sestava 1: Rutina z paměti (praktická větev; známý postup).** Malý model přečte zprávu, směr vektoru je adresa do
paměti vyřešených případů. Třídí na 90 až 97 %. Totéž ale zvládne počítání slov bez neuronové sítě, a levněji. Není
to důkaz ADN-R a do cíle „velký model na malém počítači“ nepřispívá.

**Sestava 2: Větší jádro s hrubými vahami a pamětí vedle (praktická větev; změřeno).** Váhy jako 4bitové adresy do
tabulek: model 3,9× menší za 3 až 4 body známky, o málo lepší než běžné zmenšení. Paměť vedle modelu přidá jen tam,
kde se text opakuje. Výpočet se nešetří.

**Sestava 3: Cílová stavba (výzkumná větev; neověřeno).** Síť, která se od začátku učí s tabulkou vah uvnitř a
s výběrem neuronů, a vedle ní paměťová hemisféra s ověřenými fakty čtenými adresou. Plán, první pokusy a co z toho
jde na tomto stroji a co až na grafické kartě: [dokument 15](15-adn-r-vyzkumna-vetev.md).

## 16. Zpětná vazba na myšlenky majitele (opraveno po oponentuře)

| Myšlenka | Co řeklo měření | Co s ní dál |
|---|---|---|
| Tabulka vah („šachovnice“) | Dodatečně na hotovém modelu: 3,9× menší za 3 až 4 body; nejlíp 16 až 32 hodnot na řádek. Proti běžné praxi malý zisk. Výpočet nešetří. Doučení hodnot učitelem v malé dávce opravilo 40 % škody na textu, známku ne (kap. 11). Šachovnice, která vzniká při učení a spouští naučené operace, změřená není. | Tabulku učit uvnitř sítě od začátku; to je první pokus výzkumné větve. |
| Směrový vektor jako adresa | Do paměti případů funguje. Uvnitř sítě pro skupiny vah dodatečně ne. | Adresu učit společně se sítí. |
| Počítat jen aktivní skupinu | Polovina neuronů stačí beze ztráty, ale jen s dokonalým výběrem; levné dodatečné výběry selhaly. | Výběr učit se sítí; druhý pokus výzkumné větve. |
| Obory vedle sebe | Mapa příbuznosti v síti je. Pevná skupina vah na obor nefunguje; většina neuronů je společná. | Centra dělit podle naučené mapy, ne podle názvů oborů. |
| Paměť ve třech vrstvách, zapisuje zvláštní agent | Encyklopedie jako vložený text škodí. Paměť čtená adresou pomáhá tam, kde se věc opakuje (13 až 39 %), u nového textu málo (1,4 až 4 %). Na otázkách neměřeno. | Měřit na skutečných otázkách: kolik odpovědí paměť opraví a kolik vymyšlených odpovědí zastaví. |
| Paměťová hemisféra | Dva modely stejného druhu chybují společně, takže druhá hemisféra jako další model nepomáhá. Paměť má jinou informaci než model, proto je jako druhá hemisféra správná volba. | Třetí pokus výzkumné větve: model + paměť ověřených faktů + smyčka zpět přes model. |
| Pyramida | Cena c + (1 − p). Na těžkých otázkách prodělá. U třídění ji poctivé měření potvrdilo u dvou sestav z osmi. | Použít tam, kde levné patro opravdu stačí na většinu práce; práh vybírat předem. |
| Odborníci a hodnotitelé | Shoda dvou modelů je dobrý ukazatel jistoty (96,5 % správně, když se shodnou), ale druhý model přidá nanejvýš 1,6 bodu. | Hodnotitel má mít jinou informaci než řešitel: nástroj, výpočet, simulace, Lean, ověřená paměť. |
| Učení od velkých modelů (Qwen jako základ) | Malá zkouška: nejmenší jádro s pamětí případů popsaných velkým modelem dosáhne jeho úspěšnosti. | Velký model jako učitel při tréninku malého; před tím ověřit podmínky poskytovatelů k učení na jejich výstupech. |
| Psycholog jako hodnotitel | Neměřeno. | Hodí se jako hodnotitel tónu odpovědí. Zkouška: shoda s lidským hodnocením na stovce odpovědí. |
| Fyzikální zpětná vazba (MLab, MCAT) | Neměřeno. | Je to pro techniku totéž co Lean pro matematiku: strojová kontrola, která rozhoduje, co smí do spodní vrstvy paměti. |

## 17. Co dál

Firemní pošta a třídění zpráv se dál nesledují (rozhodnutí majitele). Další práce je **trénink**: viz
[dokument 15 – výzkumná větev](15-adn-r-vyzkumna-vetev.md). Pořadí:

1. Tabulka vah učená uvnitř sítě od začátku, proti stejně velké síti s obyčejnými vahami při stejných megabajtech.
2. Výběr neuronů učený společně se sítí, proti husté síti při stejném počtu násobení.
3. Paměť faktů čtená adresou, měřená na skutečných otázkách z internetu; paměťová hemisféra a smyčka přes model;
   kolik sníží vymyšlené odpovědi.
4. Totéž pro psaní odpovědí (ne jen výběr z možností).
5. Přenést na velký model (Qwen) na grafické kartě; tento stroj grafickou kartu nemá.

## 18. Meze

- Všechno je na hotových veřejných modelech bez tréninku. Výjimka: čtenář směru (jedna lineární vrstva) a doučení
  hodnot tabulek (kap. 11). Původní myšlenku ADN-R tedy nic z toho neověřuje.
- Megabajty jsou spočítané z počtu bitů, ne změřené v běžícím programu. Výpočet je počet násobení v blocích modelu;
  nezapočítává pozornost mezi slovy. Skutečný čas je změřený jen u třídění (kap. 10).
- Známka je z 1 140 otázek, nejistota jednoho měření ±1,4 bodu; rozdíly proti přesnému modelu jsou párové. Na obor
  připadá 20 otázek, jednotlivé obory z toho číst nejde.
- „Při stejné známce“ u tabulky vah je dopočet z čáry mezi změřenými obyčejnými modely, ne změřená rovnost.
- Třídění je měřeno na anglických veřejných sadách, 1 000 zpráv na úlohu. Velký model je základní verze bez ladění
  na pokyny. Řádky „sám“ s vyrovnáním používají průměr přes zkušební zprávy.
- Paměť textu je měřena na předpovědi dalšího slova, ne na psaní; dvě třetiny zkušebních zpráv mají kus textu
  v paměti doslova.
- Model se třemi hodnotami vah je z jiné rodiny než čára.
- Jak zopakovat: [`experiments/stavba/README.md`](../experiments/stavba/README.md), použití každého skriptu je
  v jeho hlavičce.
