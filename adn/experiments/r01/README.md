# ADN R01 – paměť, směry a opakované čtení

**Výsledek 674 krátkých tréninků na CPU.** Pro tuto úlohu vyhrává přesné vyhledávání v tabulce. Z neuronových variant stačí jeden opakovaně použitý blok s přímým přístupem ke všem záznamům. Při omezeném přímém čtení funguje i dočasná asociativní paměť. Její výpočet je zatím drahý.

[Archiv V0](../../v0/v0.py) řešil rozpory mezi zdroji a zápis na nástěnku. R01 izoluje čtení vztahů a dynamické směrování. Archiv jsme nespouštěli. [Původní oponentura](../../docs/01-oponentura.md) správně upozorňuje, že základní matice a směrové báze dohromady stojí víc než základní matice samotná.

## Úloha a omezení

Každý svět je nová náhodná permutace. Model dostane neuspořádané dvojice a pro čtyři nezávislé dotazy hledá následníka, následníka následníka a pak ještě jeden krok. Trénink hodnotí první dva kroky stejnou vahou. Třetí měří přenos na delší řetězec. Přesná tabulka řeší úlohu vždy. Náhodný výběr ze 64 symbolů má úspěšnost 1,56 %.

- Nástěnka B dovolí přímo číst prvních B dvojic po náhodném promíchání. Je pouze pro čtení. Chybí zapisovatelná vyšší nástěnka, oponent a více zdrojů.
- Dočasné váhy vznikají ze všech dvojic světa před dotazem, během kroků se nemění a pak zaniknou. Ponecháme největší absolutní hodnoty. Při B < 64 a vypnutí paměti část faktů úplně chybí. Tento rozdíl proto neměří čistý účinek plasticity.
- R01 používá matici d × d pro 24 faktů. Rozšíření pro 64 faktů využívá šest pevných funkcí klíče a matici 6d × d. I nulové položky zabírají místo. Nejde o dlouhodobou změnu topologie.
- ADN přidává ke sdílenému bloku čtyři báze hodnosti nejvýše čtyři. Top-k směry určují koeficienty. Počítají se všechny báze a skóre všech směrů. Počet vybraných směrů tedy neudává úsporu FLOPs.
- Kontroly shared a untied mají jeden sdílený nebo dva samostatné bloky. Untied při třetím kroku znovu použije druhý. Kontrolní kauzální Transformer v úvodním průzkumu má jiný vstupní formát a induktivní předpoklady. Jeho slabý výsledek po krátkém tréninku nedokládá převahu ADN nad jazykovými modely.

## Výsledky

Průměry pěti inicializací, 6 144 dotazů v 1 536 testovacích světech na běh. Testovací světy jsou společné pro všechny modely v sadě. Ve stable a control začínají trénovatelné transformace dotazu a hodnoty jednotkovou maticí. To výrazně usnadňuje vyhledávání podle shody symbolů. Při náhodné inicializaci byly některé běhy nestabilní, viz confirm.csv.

![Přenos do třetího kroku](results.svg)

### Kapacita paměti ve stable.csv

Šířka 48, osm směrů, dva aktivní, 22 320 parametrů. Procento vyjadřuje počet dočasných hodnot vůči počtu trvalých parametrů.

| B | Dočasné hodnoty | 2. krok | 3. krok |
|---:|---:|---:|---:|
| 32 | 0 % | 25,94 % | 14,11 % |
| 32 | 10 % | 94,79 % | 79,45 % |
| 32 | 30 % | 99,48 % | 92,34 % |
| 32 | 50 % | 99,72 % | 93,96 % |
| 0 | 30 % | 99,91 % | 90,92 % |
| 64 | 0 % | 100 % | 100 % |
| 64 | 30 % | 100 % | 99,98 % |

S plným přístupem uspěly i obě jednoduché kontroly ve všech testech stable na obou šířkách. Při d=48 klesl počet parametrů z 34 528 na 20 368 (1,70×) díky sdílení. ADN s 22 320 parametry znamená 1,55× proti untied. Při d=32 je poměr untied/shared 16 896 / 10 528 = 1,60. Výpočet dvou kroků zůstává. Nelze převádět na ekvivalent počtu parametrů LLM.

### Kontrola směrování v control.csv

Nové inicializace a nové testovací světy. Přesně 3 552 dočasných hodnot při šířce 32 nebo 6 696 při šířce 48 bez ohledu na počet směrů. Sloupec pct zde značí referenční rozpočet varianty 8/2. Počty trvalých vah se mezi různými D mírně liší. Constant má stejný počet uložených vah jako 8/2, router je zmrazený a vybírá stále stejnou dvojici.

| Směry / aktivní | 3. krok, d=32 | 3. krok, d=48 |
|---|---:|---:|
| Bez adaptéru | 69,63 % | 92,17 % |
| Pevná dvojice | 69,50 % | 92,03 % |
| 4 / 2 | 70,59 % | 92,31 % |
| 8 / 1 | 70,35 % | 92,57 % |
| 8 / 2 | 70,75 % | 92,59 % |
| 8 / 4 | 71,20 % | 92,59 % |
| 16 / 2 | 71,17 % | 92,82 % |
| 32 / 2 | 71,76 % | 92,86 % |

Efektivní počet směrů z četností výběru je u 8/2 přibližně 7,9. To nevylučuje podobné funkce. Malé odchylky jsou popisné, vítěze jsme statisticky nepotvrdili. Dvě šířky neurčují zákon škálování.

### Čas

Medián 9 sérií po 30 průchodech s náhodnými vahami na jednom CPU vlákně Xeon 8573C, 24 světů × 4 dotazy, dva kroky včetně sestavení paměti. Shared s plnou tabulkou 0,41 ms na dávku, ADN s plnou tabulkou 0,66 ms, ADN 32/30 % 8,85 ms. Čísla závisí na stroji. Tréninkové časy sec z paralelních běhů nelze přímo porovnávat. FLOPs, GPU, VRAM, jazyk a dlouhé smyčky jsme neměřili.

## Opakování

Linux, Python 3.12. Spouštět z této složky v čistém prostředí. Každý příkaz přepíše příslušné CSV. Pořadí řádků a čas se mění. Skripty používají fork.

```bash
python -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements.txt
export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
python check.py
python experiment.py --workers 7
python experiment.py --stage confirm --workers 2 --seeds 5
python wide.py wide 6
python stable.py 6
python control.py 7
python timing.py
python stats.py screen confirm wide stable control
python plot.py
```

| CSV | Běhy | Fakta | Kroky optimalizace | Rozpočet paměti |
|---|---:|---:|---:|---|
| screen | 252 | 24 | 350 | % d² |
| confirm | 60 | 24 | 350 | % d² |
| wide | 132 | 64 | 350 | % parametrů |
| stable | 150 | 64 | 180 | % parametrů |
| control | 80 | 64 | 180 | fixní dle šířky |

AdamW, lr 0,004, ořez normy gradientu 1. Průzkum používá semena 0–2 a pouze validaci 70000. Confirm a stable používají semena 10–14, test 990001. Control používá 20–24, test 321789. Generátor trénovacích světů má semeno 1000 + seed. Sloupce v/t značí validaci/test, číslo krok, loss je křížová entropie ve druhém kroku, eff exponenciála entropie četností směrování a max nejvyšší podíl.

## Další pokus

Všem variantám zpřístupnit stejnou externí tabulku. Porovnat přesný index, opakovaný blok a ADN na rozporných zdrojích s kopiemi podle V0. Oddělit čtení faktů od zapisovatelné nástěnky pro 4, 8 či 16 hypotéz. Testovat 2, 4 a 8 kroků. Měřit i počet chybných schválení, paměť v bajtech a čas do výsledku při stejné přesnosti. Pokud adaptér opakovaně nepřekoná jednodušší kontrolu při stejné ceně, vypustit jej.
