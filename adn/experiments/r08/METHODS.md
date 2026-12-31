# R08 | Protokol, reprodukce a význam dat

[Plán a dodatečné analýzy](PLAN.md) · [Kód](mix.py) · [Statistika](analysis.py)

## Data a párování

Stejný základ jako [R06](../r06/README.md). Linux CPU, Python 3.12 a PyTorch 2.8 CPU. Síť dostává identitu úlohy, pro dvě verze početního pravidla též příznak verze. Žádné generování textu. Osm úloh má v primárním průměru stejnou váhu.

- Průzkum používá šířku 96, validaci R06 po 1 024 příkladech a semena 1001, 1003, 1005, 1007. Prohlíží 18 konfigurací. Rozhodnutí, jak číst paměť pro známý typ úlohy, dělá podle nejvyšší průměrné validační přesnosti napříč všemi 18 modely, dvěma režimy opakování a čtyřmi semeny. Stejné rozhodnutí pak platí pro šířku 256 i jiné velikosti paměti.
- Větší síť používá osm semen 1101–1108. Každá úloha vystřídá každou pozici. Z původních veřejných testů vybíráme vstupy bez přesné shody s tréninkovou a validační množinou i s testem R06/R07 a bez opakované přesné kopie uvnitř výběru. Počty jsou 1 536 pro MNIST, Fashion-MNIST, UCI Letter a AG News, 899 pro UCI HAR. Pro tři generované úlohy používáme po 2 048 nových příkladech. Starší R04 mohla vidět část veřejných testů. Nejde o nové datové zdroje, otestování distribuce mimo trénink ani o odstranění blízkých duplicit.
- Všechny běhy mají 40 kroků po 80 příkladech na úlohu, AdamW s lr 0,0016. Společné váhy, pořadí a tréninkové dávky v rámci šířky jsou párované. Reziduální jádro má tři bloky, maska povoluje 25 % pozic obou velkých matic v každém bloku kromě dense. Všechny matice se počítají hustě. R07 měla odlišný počet aktualizací i test, takže přímé porovnání procent mezi koly by bylo zavádějící.

## Modely

Číslo je počet dostupných směrů D. Výchozí výběr jsou dva směry, x4 znamená výběr čtyř. U D0 směrová větev chybí. Směrování podle příkladu a změna konektivity během tréninku jsou odlišné zásahy.

| Kód | Zásah |
|---|---|
| fixed | Pevná náhodná maska. |
| dense | Plná základní matice bez nulování vah, vlastní standardní inicializace. |
| gelu0 | Pevná maska a paralelní běžná větev GELU s téměř stejným počtem vah jako fixed16. |
| adaptive | Výměna podle chyby z konce první poloviny úlohy stejně jako v R06. |
| low / random | Parametr r=0,1. Nové pozice podle gradientu nebo náhodně. |
| confirm | Kandidát patří mezi nejlepší v obou po sobě jdoucích desetidávkových oknech, gradient má stejné znaménko. V každém okně se bere nejvýše trojnásobek kvóty podle absolutní hodnoty EMA s koeficientem 0,85. Nejvyšší součiny gradientů nahradí nejslabší povolené pozice. Limit přibližně 9 % povolených spojů na řádek a úlohu. |
| early | Totéž jen v prvních dvou úlohách, pak fixace masky. |

Při výměně se nulují váhy a momenty AdamW na obou pozicích. Čítač writes sčítá výměny přes osm úloh, může započítat stejnou pozici opakovaně. Confirm nemá výjimku pro mimořádně silný signál z R07. Je to přenos principu dvojího potvrzení. Počet výměn se mezi pravidly liší. Z rozdílu proti adaptive nelze izolovat efekt potvrzení od efektu menšího počtu změn. Náklady hledání zahrnují gradienty i v zakázaných pozicích.

## Konsolidace a čtení

Po osmi úlohách rozvětvíme společný stav vah a AdamW. V průběhu konsolidace jsou masky pevné. Pro každou úlohu losujeme jen z unikátních tréninkových indexů skutečně použitých v tomto běhu. Výchozí rozpočet je 128 příkladů na úlohu. Počty 32, 128, 512 a vyšší jsou vnořené výběry z téhož permutovaného seznamu.

- shuffle střídá celé dávky, šest na každou úlohu. mix skládá každou dávku z deseti příkladů každé z osmi úloh. Oba režimy mají 48 kroků s lr 0,00045 a stejné výskyty všech 3 840 příkladů při dané velikosti banky. Mění se rovněž počet kroků aktualizace jednotlivých vstupů a hlav AdamW. Časy, FLOPs ani počet aktualizací každé hlavy nejsou vyrovnány.
- plain je výstup sítě po konsolidaci. bank je hlasování osmi nejbližších uložených reprezentací s váhami softmax(20 × kosinová podobnost). knn kombinuje 75 % výstupu sítě a 25 % hlasování.
- fast používá po konsolidaci rychlou lineární korekci. Z normalizovaných stavů tréninkové banky A a reziduí E mezi správnými třídami a pravděpodobnostmi sítě vypočteme W = (AᵀA + 0,3 I)⁻¹ Aᵀ E. Do 512 vzorků používáme ekvivalentní duální soustavu. Ke skóre dotazu přičteme polovinu korekce. both aplikuje tutéž korekci na směs knn. Vyhodnocujeme argmax, korigovaná skóre nejsou kalibrované pravděpodobnosti.
- policy vybírá podle validace šířky 96 pro číslice, oblečení a pohyb both, jinak fast. Je to pevné pravidlo pro známé typy úloh. Čtení používá jen dříve pozorované vstupy a štítky. Rychlé váhy nejsou nové trvalé synapse v jádře.

## Zdroje a statistika

Parametry zahrnují celé uložené matice. Active odečítá zakázané váhy v maskách a zahrnuje i nevyužité hlavy. Externí paměť je navíc. Pouhé uložení všech normalizovaných vektorů osmi úloh v FP32 při šířce 256 vyžaduje 1 MiB pro 128 příkladů na úlohu, 4 MiB pro 512 a 16 MiB pro 2 048. Je nutné připočíst štítky a případné původní vzorky. Samotné rychlé korekce lze po odvození uchovat ve 256 × 62 hodnotách FP32 (62 KiB). Kód měří kvalitu, nikoli nasazenou cache. Sloupce seconds a replay_sec jsou orientační časy při souběhu procesů. Měření propustnosti, energie a skutečné spotřeby paměti chybí.

V surových CSV jsou přesnosti ve zlomcích, v odvozených tabulkách procenta a rozdíly v bodech. Forget je průměrný rozdíl validace po naučení a po opakování, forget_pre je před opakováním. Poslední úlohu vynecháváme. Záporná hodnota značí zlepšení proti okamžiku naučení. Sloupec loss v comparisons vyjadřuje nejnižší rozdíl přesností na jednotlivé úloze oproti fixed16/shuffle/plain. Own_delta porovnává způsob čtení s plain u stejného modelu a opakování.

Intervaly jsou 95% párové t-intervaly přes semena, každé semeno má jeden hlas i při průměrování více modelů. Zachycují variabilitu tréninku při daných datech. Pořadí úloh a semeno se mění spolu. Multiplicita není zohledněna. Silné závěry vyžadují nezávislé opakování. Stupně sizes a large používají opět stejná semena jako test a nelze je sčítat jako nezávislá potvrzení.

## Reprodukce

Pracovní složka r08 vedle r04 až r07. Vstupy připravit podle [R04](../r04/README.md) po prepare.py, závislosti dle R06. Skripty přepíšou stejnojmenné soubory s běhy. Číslo za názvem série je počet procesů. K přepočtu hotových CSV stačí poslední dva příkazy.

~~~bash
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
python check.py
python mix.py screen 7
python mix.py main 3 256 fixed0 fixed16 adaptive16 confirm16 early16 confirm0 gelu0 dense0
python mix.py extra 3 256 fixed4 fixed64 fixed16x4 adaptive0 confirm4 confirm64 confirm16x4 low16 random16 dense16
python mix.py sizes 4 256 fixed16 confirm16 gelu0 early16
python mix.py large 4 256 fixed16 confirm16
python choose.py 4
python choose.py 6 extend
python speed.py
python analysis.py
python plot.py
~~~

## Doplňkové kontroly

V choice.csv sloupce pěti metod obsahují výhradně validaci. Teprve po výběru ukládáme test vítězné možnosti a kontrolní test both. Jde o výběr pro konkrétní úlohu a konkrétní model, bez dodatečného učení routeru. Vyžaduje další označené validační příklady.

Speed.py replikuje fixed16 na semeni 1101 a měří dopředný průchod jedním vláknem na CPU s připravenou pamětí. V každém z 20 měřených kol po čtyřech zahřívacích měří průměr přes osm dávek, po jedné z každé úlohy. Uvádí medián a odhad 90. percentilu těchto průměrů. Pořadí metod náhodně střídá. Předem uložené vektory, štítky a rychlé korekce jsou v RAM. Započtena je projekce vstupu, síť, čtení dle metody i výběr třídy. Příprava banky, trénink, tokenizace a načítání z disku v měření nejsou. Jde o orientační CPU měření jednoho stroje.

Extended.csv používá stejný formát jako choice.csv. Tři dodatečné varianty zkoušejí přenos výsledků z malé banky. Final_pairs.csv se týká původní dvojice, selection_pairs.csv porovnává všech pět variant při 2 048 vzorcích na úlohu proti fixed16. V grafu vychází panel vpravo dole jen z původní dvojice s oběma korekcemi současně.
