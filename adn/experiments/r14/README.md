# ADN-R R14 | Srovnání tří směrů

[GitHub Actions](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52962774832) · [společný benchmark](summary.csv) · [škálování](scale.csv) · [průběžné učení](memory.csv) · [kontext](long.csv)

**Doporučení.** Přednost má A+C, společný rastr s oborovými a formátovými opravami, kopírováním a dodatečnou pamětí podle sedmi bajtů. B nechat jako volitelný výpočet. Pro nejnižší provozní čas stále vítězí základ. Neprokázali jsme úsporu za provoz plnohodnotného LLM.

## Srovnání na totožných výzvách

| Varianta | Tabulky MB | Špička MiB | Čas s | BPB ↓ | První volba % |
|---|---:|---:|---:|---:|---:|
| Micro 8 |8,41|10,40|0,078|1,76822|63,46|
| Pouze obor jednou + C |9,85|11,89|0,120|1,73456|64,60|
| A |9,55|11,65|0,208|1,72730|64,79|
| A+B |10,35|12,27|0,480|1,72156|64,96|
| A+C |10,07|12,14|0,227|1,72050|65,01|
| A+B+C |10,87|12,77|0,525|1,71521|65,17|

B je zde pyramida 64 × 16 se dvěma cestami v obou patrech. C má dodatečnou učební zkušenost. Rozdíl BPB mezi A+C a A+B činí 0,062 % relativně. Bereme je jako prakticky srovnatelné na tomto vzorku, nejde o prokázanou statistickou ekvivalenci. Čas klesl o 52,8 %. Proti Micro 8 je A+C 2,91× pomalejší a vyžaduje o 19,7 % více dat v procesu. A+B+C snižuje BPB proti A+C o dalších 0,31 %, generování trvá 2,32× déle.

AG News, stejných 110 000 oken po 97 bajtech pro učení základu, stejných 7 000 výzev po 32 bajtech, každá má 64 následných cílů. BPB je průměrná záporná logaritmická pravděpodobnost skutečného dalšího bajtu v bitech. Přesnost první volby odpovídá nejpravděpodobnějšímu bajtu. Čas odděleně měří losování 448 000 nových bajtů po zahřátí, jedno vlákno CPU, průměr dvou mediánů tří běhů v různém pořadí. Inicializace a trénink nejsou zahrnuty. MB zahrnují hlavní pole a indexy, u stromu velikost serializace. RSS zahrnuje režii procesu. Poplatky, energie, GPU ani kvalita odpovědí na uživatelské dotazy měřené nebyly. Testovací sada byla v projektu použita opakovaně, jde o průzkumné výsledky.

## A – rychlost směrování

Místo prohledávání seznamu má každá skupina 32 klíčů bitovou masku a počáteční index. Počet nastavených bitů před klíčem určí polohu dvoubajtové opravy. Obsazenost kontrolujeme ještě před výpočtem formátu. Řadič se aktualizuje jednou nebo po 8 či 32 bajtech. V prvním průzkumu má jednorázová volba oboru bez dalších oprav 1,74236 BPB proti 1,73399 při obnově po osmi. [Lokální hodnoty](bench.csv) a [GitHub](github.csv) se shodly v kontrolních součtech generování pro všech 18 společných konfigurací a v BPB s tolerancí 0,000001. Časy mezi stroji kolísají.

## B – velikost pyramidy

Při pevném tréninkovém rozpočtu a směrování 2×2 se s rostoucí velikostí BPB mírně zhoršovalo. Pravidla se učí ze stejných klíčů jako v R13. Visí na uzlu pouze tam, kde existuje dostatečná odchylka od základu. Prázdný uzel je uzel bez uložené opravy.

| Horní | Spodní | S pravidlem | Spodní pravidla | BPB |
|---:|---:|---:|---:|---:|
|64|1 024|1 000|25 630|1,72156|
|128|4 096|3 132|10 861|1,72248|
|256|16 384|3 198|5 400|1,72323|
|512|65 536|1 921|2 858|1,72443|

Největší varianta [XL](xl.csv) běžela lokálně. Číslo size v datech znamená počet dětí jednoho rodiče, počet rodičů je 4 × size. U XL se případné prázdné skupině při konstrukci přiřadí střed rodiče. Model se 64 rodiči měl na GitHubu při šířce 4×4 BPB 1,72128 za 0,510 s, při 2×2 BPB 1,72156 za 0,315 s. Při prodloužení intervalu obnovy na 32 bajtů dosáhl 2×2 BPB 1,72890 za 0,226 s. Výsledek platí pro tento rozsah tréninku.

## Delší historie

Stejný konec článku, 32 cílů po osmi, posledních 5 bajtů pro základ, až 32 pro lokální charakteristiky, širší historie pro obor a kopii. Porovnávat uvnitř jedné skupiny délky, nikoli mezi skupinami. U 2 465 dostatečně dlouhých článků BPB plné pyramidy kleslo z 1,95400 při 32 bajtech na 1,92844 při 256 bajtech. Samotné spodní patro v poslední variantě pomohlo proti 1,92923 jen o 0,041 %. Pro 512 bajtů máme jen 69 dostatečně dlouhých samostatných článků.

[Zátěžová simulace](stream.csv) připojila před článek předešlé zprávy v deterministicky promíchaném pořadí, se stejnou sadou 512 cílů pro oba režimy. Seskupení podle skutečného štítku je zvýhodněná diagnostika. Smíšený proud při 256 bajtech dosáhl 1,86941, při 8 192 bajtech 1,97083. Omezení příliš vzdálených kopií na posledních 128 bajtů po vyhledání snížilo druhý výsledek na 1,92600. Výsledek není testem souvislé knihy ani kontextu o 8 192 tokenech.

## C – přidávání a konsolidace

Dodatečných 9 948 oken z trénovací části, disjunktních s tréninkem základu. U každého oboru je každé čtvrté okno pro ověření oprav, ostatní pro vznik pravidel. Systém po řadě dostane svět, sport, obchod a vědu/techniku. Přepisuje většinové pokračování při nejméně dvou výskytech a nadpoloviční shodě. Váha opravy je 12,5 %. Hledá podle posledních 4–7 bajtů buď společně, nebo s předpovězeným oborem. Volitelná konsolidace propustí jen pravidla s nasčítaným ziskem nad 0,1 bitu na validačních příkladech. Před nasazením ani při učení se nečtou skutečné testové štítky pro směrování.

[160 řádků](memory.csv) zahrnuje 5 stavů a opakované počáteční kontroly. Zde se výjimečně hodnotí 7 590 článků × 65 cílů. Základ A má 1,72523, společná čtyřbajtová paměť zhoršila na 1,73961, sedmibajtová zlepšila na 1,71849, sedmibajtová podle oboru na 1,71999. Ověření zmenšilo společnou sedmibajtovou tabulku z 35 754 na 3 178 položek při BPB 1,72173. U A+B společná sedmibajtová paměť zlepšila skóre z 1,71943 na 1,71313. Po naučení světa jeho vlastní BPB kleslo z 1,66649 na 1,66008 a po všech oborech lehce vzrostlo na 1,66117. Část zisku se tedy ztratila. Jeden sled oborů neověřuje dlouhodobou stabilitu.

[Lokální vyhledávání](joint.csv) používá seřazené pole. [Společná paměť](compact.csv) používá otevřenou hashovací tabulku s porovnáním celého sedmibajtového klíče, 8 B na slot. [Opakování](repeat.csv) v opačném pořadí. Memory −1 vypíná paměť, 0 zahrnuje všechny většinové opravy, 1 jen ověřené. V provozním testu jsou ověřená pravidla vybrána proti A. Mask 0 označuje Micro, 1 samotné obory, 3 obory a styl, 7 navíc kopírování. K je šířka na obou patrech a step perioda aktualizace. V memory.csv se validace provádí samostatně pro každý základ. Výsledek C zahrnuje vliv dodatečných dat a delšího klíče, nepřisuzujeme ho čistě architektuře.

## Reprodukce

Z adresáře r14, Linux x86-64, Python 3, g++, vstupní soubory dle [workflow](../../../.github/workflows/adn-r14.yml). Druhý skript je pro lokální rozšíření. Používá lokální CPU a vyžaduje dostupný rozsah zásobníku pro největší strom. Surové texty ani binární modely nejsou publikovány. GitHub spustil první skript, jeho 18 řádků z logu je v github.csv. Druhý skript vytváří rozšířené lokální výsledky včetně přehledů.

```bash
bash run.sh ../r04/data
bash local.sh
```
