# ADN R05 – co přesně proběhlo

## Zdroje a úlohy

Navazujeme na [R04](../r04/METHODS.md). Ze stejných dat se v R05 trénuje od nuly. Používáme trénovací standardizaci a slovník z R04. Z trénovacích tenzorů každé reálné úlohy odkládáme 1 024 příkladů pro validaci před optimalizací sítě. Předzpracování R04 tyto příklady při odhadu statistik vidělo. Testovací data se nepoužívají pro úpravu vah. Z testu písmen a zpráv odstraňujeme shodné vstupy z tréninku a duplicity. Pro každou úlohu vybíráme 2 048 testovacích příkladů, celkem 20 480 na vyhodnocení. Výběr je společný a data pocházejí z již použitých zdrojů. Nová semena ověřují stabilitu trénování. Nejde o nové nezávislé datové sady.

| Úloha | Co síť řeší | Aktualizace |
|---|---|---:|
| digits | číslice MNIST | 72 |
| fashion | kategorie oblečení Fashion-MNIST | 72 |
| letter | písmena UCI Letter Recognition ze 16 vlastností | 72 |
| motion | pohyb UCI HAR z atributů senzorů telefonu | 56 |
| news | téma anglické zprávy AG News z výběru slov | 120 |
| math | porovnání dvou součtů | 48 |
| geometry | porovnání čtverců vzdáleností dvou bodů od počátku | 48 |
| torque | porovnání dvojic kladných součinů, analogie momentů sil | 48 |
| combined | znaménko A + G + T | 64 |
| change | znaménko A − G + T | 64 |

A, G a T jsou rozdíly příslušných výrazů z předchozích tří úloh. Generátor má pro každý úkol 16 000 trénovacích a 1 024 validačních vektorů z nezávislých rovnoměrných souřadnic. Pro test používá další semeno. Přesná aritmetika by tyto úlohy vyřešila dokonale. Sledujeme, zda se naučená aproximace udrží při změnách. Kombinovaná úloha má vlastní vstup a dostává hodnoty přímo. Test neprokazuje, že síť spontánně použila řešení předchozích tří úloh. Neměříme skutečné fyzikální simulace ani jazykové uvažování.

Lichá semena používají pořadí tabulky. Sudá začínají písmeny, číslicemi, oblečením, zprávami a pohybem, dále následují součiny, geometrie, sčítání a nakonec obě kombinovaná pravidla. U obou pravidel je stejný vstupní modul i klasifikátor, přidává se jeden příznak verze. V ostatních úlohách má každá vlastní vstup a výstup. Úloha je při inferenci známá.

## Učení a opakování

Každý běh má 664 postupných aktualizací AdamW po 96 příkladech s vracením. Učicí rychlost vrcholí na 0,0016. Vstupní a výstupní moduly sdílejí prostřední tři reziduální bloky. Učení na poslední úloze může změnit jejich chování na všech dřívějších. Pro každou úlohu uchováváme indexy náhodného vzorku 256 různých předložených příkladů. S tímto rozpočtem dostávají všechny úlohy stejnou váhu bez ohledu na počet kategorií.

- Po každé etapě měříme novou dovednost na 1 024 validačních příkladech. Pro průběžnou matici v souborech s příponou _path.csv používáme prvních 256 z nich. Prázdné pole označuje úlohu, kterou se model ještě neučil.
- Po poslední etapě měříme pre_val a pre_test. V hlavní potvrzovací části ukládáme přesnou kopii vah a stavu optimalizátoru. Každá větev vychází ze stejného stavu.
- Recent opakuje 80 kroků nad poslední úlohou, tiny opakuje po osmi krocích z banky 32 příkladů na úlohu a balanced z banky 256 příkladů na úlohu. Každá větev má 7 680 předložení a učicí rychlost 0,00035. V této části se nemění maska spojení. Jde o opakování se známými odpověďmi, ne o autonomní spánek bez uložených dat.
- Zapomínání je průměr počáteční validační přesnosti minus aktuální validační přesnost na prvních devíti úlohách. Testovací průměry v tabulkách se počítají z deseti úloh. Záporné zapomínání znamená zlepšení.

## Architektury a větve

Každý identifikátor končí šířkou a počtem směrů. Označení 0 znamená vypnutý adaptér. Směrování standardně spojuje dvě větve. V top1 se pro gradient používá měkká aproximace. Volba směru nenahrazuje hlavní matice.

| Název | Varianta |
|---|---|
| dense | dvě plné matice na blok s vnitřní šířkou 2d |
| small | užší plná síť s vnitřní šířkou d/2 |
| fixed | pevná náhodná maska, čtvrtina spojů v obou maticích bloku |
| random | slabé vazby pravidelně nahrazeny náhodnými |
| grow | slabé vazby nahrazeny podle velikosti průměrovaného gradientu |
| local | dva pilotní řádky z 16 zúží výběr na polovinu bloků |
| shared | jeden úzký blok použitý třikrát se stejnými vahami |
| compact | sdílený blok, šířka 64, redukce slovníku na 2 048 košů a menší textové vektory |
| top1, top4 | aktivní jedna nebo čtyři směrové větve v úzké síti |
| count30 | výměna podle četnosti kladného příspěvku v aproximaci prvního řádu |
| benefit10, benefit30, benefit50 | výměna podle síly váhy a historie jejího odhadovaného přínosu |

U grow, local a random probíhá výměna každých 80 kroků nejdéle do 75 % první fáze. U count a benefit je v každém řádku rozpočet živých vah rozdělen na zachované a obměňované. Poměr obměny vůči zachovaným je přibližně 10, 30 nebo 50 %, tedy podíl r/(1+r) ze všech živých. Nové váhy při další výměně soutěží se starými. Přínos se odhaduje z −w × gradient, průměrování má koeficient 0,97. Jde o přenos principu R02 na jinou úlohu. Není to doslovný R02 s nezávislým ověřením každého kandidáta. Velikost výměny se zároveň mění. Matice se fyzicky ukládají hustě. Výpočet plných gradientů zůstává, proto počty nezamaskovaných vah nejsou údajem o zrychlení nebo spotřebě.

## Oddělení výběru a ověření

[Plán](PLAN.md) byl uložen v průběhu úvodní série před výběrem modelů. Vybírá se podle post_val. Screen, alternatives a plastic obsahují 16 + 16 + 8 konfigurací po třech semenech 101–103. První série má dva běhy v prvním pořadí a jeden v druhém. Potvrzovací část má šest semen 201–206, tři na každé pořadí. Předkládané trénovací indexy jsou v rámci semene párovány, inicializace různých architektur se mohou lišit.

Předem plánované potvrzení vybralo pět konfigurací, celkem 30 tréninků. Pro každou jsou tři pokračování. Přidali jsme průzkumné ověření dalších 22 konfigurací po šesti semenech. Extra_main vrací nejbližší konkurenty, extra_alt kompresi, sdílení a varianty počtu směrů, extra_plastic nejslibnější z obou rodin změn masky. Isolate dodatečně rozlišuje efekt šířky, masky a routeru. Near doplnilo každou dosud nepřezkoušenou variantu do jednoho bodu od nejlepší validace a také benefit30 při šířce 256. Tyto kontroly nejsou nezávislé potvrzení dodatečně vzniklých hypotéz. Celkem 282 jednotlivých tréninků, rozvětvené konce se znovu nepočítají.

Intervaly vycházejí ze šesti párových rozdílů a Studentova rozdělení s pěti stupni volnosti. Nejsou zárukou zobecnitelnosti. Shodné zdroje, dvě pevná pořadí a mnoho porovnání omezují závěry. V souborech reference, challengers a fixed_comparison jsou veličiny v procentech a rozdíly v procentních bodech. Referencí je postupně dense-256-0, grow-256-16 a fixed-256-16. U ostatních surových výsledků jde o podíly od nuly do jedné. Čas v seconds měří první fázi s validačními kontrolami v souběhu několika procesů, není samostatným benchmarkem rychlosti.

## Dodatečné kontroly

[Paměť](memory.py) po konsolidaci kombinuje 75 % predikce klasifikátoru s 25 % hlasování sedmi sousedů podle kosinové podobnosti. Uchovává předložené příklady zvlášť pro každou úlohu. [USPS](../r04/transfer.py) používá 1, 8 nebo 32 dalších označených příkladů na číslici z trénovací sady USPS, bez úpravy vah. V USPS má kombinace poměr 1 ku 1 a kontrolou je přímá podobnost pixelů.

[Konflikt](conflict.py) je následný průzkumný zásah. Po balanced zmrazí jádro, vezme původní banku 256 příkladů na verzi a provede dalších 80 kroků AdamW s rychlostí 0,004, po 48 příkladech z každého pravidla na krok. Obě varianty dostanou stejné příklady a stejný počet kroků. Split zkopíruje klasifikátor a odděleně aktualizuje obě hlavy. Přidává 514 parametrů při šířce 256. Výběr hlavy provádí program dle známé verze. Druhé ověření používá 8 192 nových vstupů stejného rozdělení společných pro obě verze. Sloupce disagree měří pouze místa, kde se správná rozhodnutí liší. Wrongcue hodnotí předpověď s uvedenou verzí proti štítku opačné verze. Při chybném přiřazení proto výkon výrazně klesá.
