# ADN R07 | Velikost sítě, změny vazeb a stáří paměti

[Průběžný plán všech větví](../RESEARCH.md) · [Párové rozdíly a 95% intervaly](intervals.csv) · [R06](../r06/README.md)

**Všechny dřívější varianty zůstávají otevřené.** Ve společné síti osmi úloh nevedla větší šířka k lepšímu výsledku přepojování vůči pevné masce. U samostatného modelu s měnícími se relevantními vstupy bylo přepojování nejúčinnější při malém povoleném počtu vazeb. V paměti záleželo na pořadí opakování a spolehlivosti záznamů.

![Čtyři testy R07](results.svg)

## A. Zvětšení sítě

[Nové běhy](scale.csv) · [Souhrn](scale_summary.csv) · [Úlohy](tasks.csv)

Pět režimů, D16, výběr dvou směrů. Stejná sekvenční procedura, rozdělení dat, osm úloh, šest semen 401–406 a počet kroků jako v R06. Pro šířky 96 a 256 používáme existující měření. Přidali jsme 30 tréninků při šířce 448. Měníme šířku při 25% hustotě matic v blocích. Počet měněných spojů roste, každý směr adaptéru stále používá 32 koeficientů. Aktivní maska, váhy na disku a cena výpočtu jsou odlišné veličiny.

| Šířka | Parametry | Pevná před → po (%) | Adaptivní před → po (%) | Rozdíl po v bodech |
|---|---:|---:|---:|---:|
|96|881 486|77,49 → 80,92|76,52 → 80,63|−0,28|
|256|1 965 486|74,34 → 81,53|73,11 → 81,06|−0,46|
|448|4 077 294|70,81 → 81,28|65,03 → 80,65|−0,63|

Rozdíly jsou počítány před zaokrouhlením. Změna efektu adaptivního přepojování mezi šířkami 448 a 96 činí −0,35 bodu [−1,14 až +0,45]. Větší síť s přepojováním získala během opakování o 5,15 bodu víc než pevná [1,60 až 8,69], začínala ale o 5,78 bodu níž. Na písmenech skončila na 67,29 % proti 69,57 %. U šířky 448 mělo mírné přepojování 80,89 %, náhodný růst 80,91 % a běžný růst 80,61 %. Pro všechny šířky byly stejné hyperparametry i délka tréninku. Nedokládáme optimum pro velkou síť.

## B. Kdy průběžně měnit spoje

[Mechanismus](edges.py) · [Data](edges.csv) · [Souhrn](edge_summary.csv)

Samostatná syntetická lineární úloha se 12 výstupy a osmi skutečně důležitými vstupy na každý výstup. Vždy 24 dávek po 96 příkladech, 12 semen, 512 nových testovacích vzorků po každých osmi dávkách. U změn se po 8. a 16. dávce vymění čtyři důležité vstupy. Síť dostává zašuměný binární štítek. Devět pravidel na každém ze 120 vygenerovaných proudů. Počty kandidátů závisí na povoleném počtu spojů. Nejvýše dvě výměny na řádek a krok. Kandidáty hodnotíme podle gradientu včetně zakázaných pozic, takže hledání využívá hustý výpočet. Adaptivní politika vyžaduje dvě po sobě jdoucí nominace nebo silný signál nad 0,32. Nahrazuje jen dostatečně slabé spoje. Přijaté vazby mohou být později odstraněny. Freeze8 používá stejnou politiku prvních osm dávek a dále učí jen váhy v pevné masce. Přesnost obou politik v okamžiku zmrazení se shoduje.

| Vstupy | Povolené spoje na výstup | Změny vztahů, adaptivní % | Změny vztahů, zmrazené % | Rozdíl v bodech |
|---:|---:|---:|---:|---:|
|32|8|87,36|69,10|+18,26|
|128|8|86,09|66,51|+19,58|
|512|8|85,66|64,94|+20,72|
|128|32|91,46|70,02|+21,44|
|512|128|85,72|67,59|+18,13|

Mezi 32 a 512 vstupy stoupl přínos při osmi spojích o 2,46 bodu [0,93 až 3,99]. Při zachované hustotě 25 % činila změna −0,13 [−1,46 až 1,19]. Vstupní rozměr mění i náhodná data. Silnější kontrolou je stejné zadání při 512 vstupech s 8 oproti 128 spojům. Přínos výměny proti zmrazení je u užšího rozpočtu o 2,59 bodu vyšší, absolutní přesnosti přitom vycházejí téměř stejné. Pro stabilní vztahy při 512 vstupech a 8 spojích dosáhla adaptivní politika 98,17 %, jednorázová volba po čtyřech dávkách 96,62 %, zmrazení 93,27 %. Hustá kontrola při změnách na 32 vstupech porazila adaptivní variantu 92,45 % proti 87,36 %. Změna úlohy právě v okamžiku zmrazení zvýhodňuje možnost další adaptace. Výsledek platí pro tento typ řídkého cíle.

## C. Co opakovat ve spánku

[Data](sleep.csv) · [Souhrn](sleep_summary.csv) · [Stáří úloh](age.csv) · [Četnost](frequency_summary.csv)

Šestnáct výchozích tréninků, šířky 96 a 256, pevná D16. Semena 701–708 rotují pořadí úloh, každá je jednou na každé pozici. Pro druhou šířku je pořadí obrácené. Věk nula je poslední úloha. Devět pokračování ze stejných vah a stavu AdamW. Všechna mají 64 kroků po 80 příkladech a banku 128 dříve trénovaných příkladů na úlohu. Věk znamená počet mezilehlých tréninkových úloh. Ve všech případech se měří výsledek na konci.

| Opakování | 96 (%) | 256 (%) |
|---|---:|---:|
| Před opakováním |76,49|75,09|
| Poslední jedna / dvě / tři |76,27 / 76,88 / 77,56|75,26 / 76,33 / 77,26|
| Tři nejstarší |78,17|77,92|
| Větší podíl pro staré / nové |80,51 / 80,16|81,06 / 80,92|
| Všech osm v blocích od poslední |78,29|77,35|
| Vše promíchané, recyklace tří dávek na úlohu |80,57|81,23|
| Vše promíchané, osm dávek na úlohu |80,86|81,43|

Při stejných dávkách přineslo promíchání proti konkrétnímu blokovému pořadí +4,08 bodu [3,16 až 5,00] u šířky 256. Nelze vyloučit vliv pořadí bloků. Z věkových průměrů přes obě šířky je patrná malá ztráta u nejnovější úlohy a velká obnova nejstarší ze 73,37 na 80,65 %.

Ve [32 trénincích četnosti](frequency.csv) při šířce 96 má každá úloha stejných osm dodatečných dávek. Po skupinách 1, 2, 4 a 8 úloh se promíchají jen dávky dané skupiny. Výsledek 75,06 / 77,15 / 79,61 / 80,86 %. Poslední varianta přesně zopakovala všech 64 hodnot z první série. Četnost, šířka míšení a odstup od závěrečného testu se mění společně.

V [24 doplňkových bězích](hybrid.csv) připadla čtvrtina kroků na okamžité opakování a zbytek na společný závěr (80,52 %, rozdíl proti závěrečné konsolidaci −0,35 [−0,72 až +0,02]). Polovina okamžitě dala 79,47 %, průběžné cyklické opakování všech dosud známých úloh 79,79 %. U poslední varianty se liší počty dávek na úlohu. Průběžnou dostupnost znalostí mezi cykly jsme neměřili.

## D. Nástěnka, rychlé váhy a dlouhodobý záznam

[Simulace](board.py) · [Data](board.csv) · [Souhrn](board_summary.csv)

V každém z 96 cyklů se nejprve předpoví všech 128 faktů a teprve poté přijde 24 pozorování. Osm možných odpovědí, při chybějícím záznamu očekávaná úspěšnost 1/8. Hodnotíme posledních 64 cyklů, 24 proudů, 19 strategií, čtyři režimy změn a dvě úrovně šumu. Rychlé váhy používají náhodné vektory a korekci podle chyby. Zápis do trvalejší tabulky probíhá každé čtyři cykly po 1–3 shodných pozorováních daného klíče za sebou. Dual dává poslední tři cykly přednost nástěnce. Auto volí pro celý proud mezi poslední hodnotou, hlasováním, hlasováním s útlumem a dvojím potvrzením. Řídí se jen dosud pozorovanými štítky s útlumem skóre 0,8. Varianta auto a střídání režimů vznikly dodatečně. Metody nemají stejnou paměťovou režii.

- Bez šumu a změn dosáhla samotná nástěnka s životností 1 / 2 / 3 cykly přesnosti 28,91 / 42,24 / 53,08 %. Vyšší kapacita znamená více dostupných záznamů. Rychlé váhy dimenze 32 získaly s třícyklovou nástěnkou 55,63 % oproti 38,20 % bez ní. U dimenze 512 rozdíl prakticky zmizel.
- Při 20 % chybných pozorování a stálých faktech mělo dvojí potvrzení 97,13 %, poslední hodnota 79,78 %, hlasování 99,57 %. Při změně každého faktu s pravděpodobností 8 % za cyklus kleslo dvojí potvrzení na 37,78 %, poslední hodnota na 56,53 % a hlasování na 28,47 %.
- Střídavý režim (drift −1) mění fakta s pravděpodobností 8 % v cyklech 49 až 80, jinak jsou stálá. Při 20 % šumu dosáhl automatický výběr 73,77 %, hlasování s útlumem 70,68 %, poslední hodnota 67,67 %. Rozdíl proti útlumu +3,09 [2,80 až 3,38]. Automatická politika udržuje více pamětí současně. Čistý přínos za stejný počet bajtů zůstává otevřený.

## Reprodukce a omezení

Příprava prostředí a dat dle [R06](../r06/README.md). Python 3.12 na Linuxu, PyTorch 2.8 CPU. Příkazy ze složky r07 přepíší lokální výsledky. Pro samotný přepočet stačí poslední dva skripty, CSV z R07 a core.csv z R06. Surové přesnosti jsou zlomky, souhrny procenta. Intervaly jsou párové t-intervaly přes semena nebo proudy, bez korekce na počet porovnání. U nástěnky sdílejí proudy stejné kódování klíčů. Využíváme již známá testovací data, výsledky jsou průzkumné. Samostatné mechanistické simulace nejsou integrovány do společné sítě. Žádný důkaz komprese jazykového modelu, ceny inference ani úspory energie.

~~~bash
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
python scale.py 6
python sleep.py 3
python frequency.py 3
python hybrid.py 5
python edges.py 2
python board.py
python report.py
python plot.py
~~~
