# Posudek oponenta, část 5 (doslovné znění)

Přijato od majitele 2. 1. 2027 v 08:47 UTC. Oponent vycházel z revize a2aba878 (stav před ranní opravou záznamů
o šachovnici a sadách adres). Text je uložen beze změn; vynechány jsou jen značky odkazů, které se při vložení
nepřenesly, a oslovení jménem v závěru je nahrazeno slovem „Majiteli“.
Co jsme z posudku ověřili v surových souborech a co se podle něj mění: deník 15, kap. 27, a dokument 19.

---

Nezávislá oponentura ADN-R – část 5

Stav k 2. 1. 2027, po celé noční sérii experimentů na GPU.

Přečetl jsem dodaný balíček, předchozí části 3 a 4, aktualizovaný výzkumný deník, soupis rozhodnutí, zdrojové kódy a dostupné výsledky jednotlivých experimentů. Kontroloval jsem také historii zápisu experimentálních mezí a související odborné práce.

Vycházím z revize a2aba878, která už obsahuje několik doplnění oproti zaslanému dokumentu.

Výsledky jsem přepočítal z dostupných dat. Trénování jsem neopakoval. V repozitáři jsem nic nezměnil.

⸻

1. Celkový verdikt

Za poslední noc jste se skutečně posunuli. Především jste našli podstatně zajímavější směr, než byla původní komprese vah pomocí šachovnice.

Nejdůležitějším výsledkem je podle mě G18, tedy přesunutí samotných pravidel a postupů do adresovatelné paměti. Druhým nejdůležitějším výsledkem je G12, přestože jeho hlavní hypotéza nevyšla.

Společně totiž otevírají otázku, kolik znalostí, pravidel a postupů musí vůbec neuronová síť držet ve vlastních vahách.

Našel jsem ale také několik závažných problémů.

* Deklarovaná sedminásobná komprese skutečného jazykového modelu se zatím počítá teoreticky. Spouštěný model má rozbalené váhy.
* U G18 je zaměněna schopnost správně následovat svědka za schopnost správně odpovědět.
* Jedna z mezí G18 je v souhrnu nesprávně označena jako splněná.
* U G12 se porovnávají některé sítě s rozdílným množstvím absolvovaného trénování. Po sjednocení rozpočtu se jeden zajímavý výsledek úplně obrací.
* Některé experimenty jsou v seznamu definitivně zavřené, přestože nesplnily vlastní podmínky pro vynesení závěru.
* Připravovaný G20 zatím nedokáže prokázat skutečnou ekonomickou úsporu celého systému.

Jak hodnotím jednotlivé směry

Výzkumná větev	Síla dosavadních důkazů	Potenciál dalšího výzkumu
G18 – pravidla a postupy v paměti	Silný v umělém světě	Velmi vysoký
G18 – naučená jistota	Dobrá v umělém světě	Vysoký
G12 – paměť a hrubé váhy	Smíšená	Velmi vysoký
G1c/G1d – oddělení faktů od odvozování	Hypotéza částečně podpořena	Vysoký
G19t – vlastní ověřená řešení	Čeká na hlavní výsledek	Velmi vysoký
G20 – kombinace na skutečném modelu	Návrh	Nejvyšší praktická priorita
G14–G16 – rostoucí odborná pyramida	Návrh	Vysoký
G17 – koeficient směru	Slabý	Omezený, kromě řízení pamětí
G3a/G3b – vlastní šachovnice	Nepříznivý	Nízký v testované konfiguraci
G13 – pyramida podle velikosti	Nepříznivý	Nízký v testované konfiguraci
G4t – paměť odpovědí učitele	Malý přínos	Střední pro specializaci

Potenciál je moje odborné hodnocení, nikoli naměřená pravděpodobnost úspěchu.

⸻

2. Nejdůležitější zjištění – sedminásobná komprese zatím neběží na kartě

Toto bych opravil ještě před vyhodnocením G20.

Zkontroloval jsem g20.py, run20.sh a g19t.py.

Používá se model:

prism-ml/Ternary-Bonsai-1.7B-unpacked

Výrobce ho výslovně označuje jako rozbalenou FP16 variantu určenou pro běžné nástroje Hugging Face. Pro skutečné využití paměťových a rychlostních výhod doporučuje nativně zabalené modely. 

Skript přitom velikost počítá následovně:

megabytes = base * (c["weight_bits"] or 16) / 8e6 + added * 16 / 8e6

Do konfigurace se předává 2,125 bitu na základní váhu.

Nezávislý přepočet

Z výsledkového JSON souboru první vlny G19t jsem získal přesné počty parametrů.

Položka	Hodnota
Počet základních parametrů	1 720 028 160
Počet parametrů přídavného adaptéru	17 432 576
Vypočtená velikost zabaleného základu	456,9 MB
Vypočtená velikost adaptéru v 16 bitech	34,9 MB
Celková vypočtená velikost	491,7 MB
Samotné základní váhy rozbalené do FP16	přibližně 3 440 MB
Rozbalené váhy včetně adaptéru v FP16	přibližně 3 475 MB

Aritmeticky je sedminásobná komprese správně.

\frac{3441,1}{491,7}=7,00

Experiment však zatím ověřuje kvalitu numericky omezených vah při rozbalené reprezentaci. Skutečné provozování celé upravené sestavy s přibližně 492 MB vah musí teprve předvést.

To není nepodstatný detail. Je to přímo hlavní ekonomický cíl ADN-R.

Co musí následovat

Po úspěšném G20 požaduji samostatný provozní experiment.

1. Skutečně zabalit základní váhy.
2. Připojit adaptér bez rozbalení celého základu.
3. Porovnat výstupy zabaleného a rozbaleného modelu.
4. Změřit skutečně obsazenou VRAM a RAM.
5. Změřit čas první odpovědi a rychlost generování.
6. Započítat model pro vyhledávání, indexy, paměť a vstupní kontext.
7. Porovnat výsledek s běžně dostupným čtyřbitovým modelem.

Dokud toto neproběhne, používal bych označení sedminásobná vypočtená úspora úložiště vah.

⸻

3. G18 – zákony a postupy v paměti

Nejslibnější výsledek noci

Tady podle mě skutečně vzniká něco, co stojí za intenzivní pokračování.

Tvrzení	Verdikt	Důvod
Jednobitová síť dokáže použít pravidla uložená v paměti	Drží	Ve sledovaném umělém světě dosahuje téměř úplné správnosti.
Síť dokáže použít pravidla přidaná po trénování	Drží	Test nových pravidel vychází velmi dobře.
Pravidlo lze změnit bez přetrénování sítě	Drží	Síť respektuje novou podobu předloženého pravidla.
Desetinásobné množství pravidel nevyžaduje většího čtenáře	Drží pro testovaný rozsah	Velikost čtenáře zůstala stejná.
Všechny meze Z0 až Z4 vyšly	Nedrží	Přesná síť nesplnila jednu z podmínek Z4.
Pravidla obecně nepotřebují být ve vahách	Dosud neprokázáno	Část základních operací zůstává naučená ve vahách.
Byla dosažena 32násobná komprese inteligence	Nedrží	Jde o poměr velikosti čtenáře vůči informačnímu objemu pravidel.

Kontrola Z5 – dva tisíce zákonů

Z výsledků G18 jsem přepočítal následující hodnoty.

Metrika	Jednobitová síť šířky 64	Jednobitová síť šířky 16
Velikost čtenáře	0,0363 MB	0,0064 MB
Použití nového pravidla	100 %	98,7 %
Použití přepsaného pravidla	100 %	98,8 %
Dva kroky na neviděných dvojicích pravidel	100 %	96,5 %
Dva kroky na nových pravidlech	100 %	95,9 %
Bez pravidla v paměti	5,9 %	6,0 %

Mez Z5 je splněna.

Co přesně představuje vykázaná 32násobná komprese

Každé pravidlo představuje tabulku se 256 položkami po čtyřech bitech.

Celkem 1 600 pravidel použitých při učení tedy obsahuje:

1600\times256\times4=1\,638\,400\text{ bitů}

To odpovídá 204 800 bajtům.

Nejmenší čtenář má přibližně 6 400 bajtů.

204\,800/6\,400=32

Výpočet je správný jako srovnání velikosti čtenáře s nezkomprimovaným informačním objemem náhodných pravidel.

Úplná bilance vypadá následovně.

Součást	Velikost
Nejmenší čtenář	0,0064 MB
Všech 2 000 pravidel	0,2560 MB
Čtenář a pravidla dohromady	0,2624 MB
Další paměť faktů a adresování	Nutno připočítat

Celkový objem znalostí nezmizel. Přesunul se do levnější paměti.

Právě pro tvůj původní cíl, kdy mají většinu znalostí držet RAM a SSD a grafická karta má provozovat relativně malé jádro, je to relevantní výsledek.

Informační hranice navíc platí pro přesné uchování obecných nezávislých náhodných tabulek. Při tolerované chybě nebo komprimovatelných pravidlech může být potřebná kapacita nižší.

Další nalezená nepřesnost

V deníku se uvádí, že jednobitová síť o velikosti 0,0363 MB nemá kam uložit 204 800 bitů pravidel původního světa se 200 zákony.

Jenže:

0,0363\text{ MB}=290\,400\text{ bitů}

Čistě aritmeticky má takový soubor více bitů než samotná pravidla. Část samozřejmě spotřebuje vlastní řešicí mechanismus, měřítka a další parametry.

Nedostatek efektivní kapacity je možné vysvětlení, ale z tohoto výpočtu přímo neplyne.

Oprava meze Z4

V podrobném deníku je uvedeno:

* Požadovaná správnost dvoukrokového použití nových pravidel byla alespoň 85 % pro obě sítě.
* Jednobitová síť dosáhla 100 %.
* Přesná síť dosáhla 84,4 %.

Z4 jako společná podmínka nebyla splněna.

Souhrnný balíček musí být v tomto bodě opraven.

⸻

4. Jak daleko je G18 od skutečné inteligence?

Po přečtení laws.py je největším omezením způsob adresování.

U tabulkové varianty program zná číslo správného pravidla a podle aktuální hodnoty předkládá příslušný řádek tabulky.

Síť provádí podstatnou část zpracování. Samotné nalezení vhodného zákona pro obecně položený problém je však výrazně usnadněné konstrukcí experimentu.

U receptové varianty se zase skládají předem známé základní operace.

Co dnes ADN-R v G18 zvládá

Schopnost	Stav
Přečíst adresovaný záznam	Ověřeno
Použít novou tabulku	Ověřeno
Použít přepsané pravidlo	Ověřeno
Složit známé operace v novém pořadí	Ověřeno v omezeném rozsahu
Pracovat s psanými mezivýsledky	Ověřeno
Najít správný zákon podle významu běžného textu	Neověřeno
Rozpoznat, že zákon nelze na danou situaci použít	Neověřeno
Rozhodnout mezi několika podobnými matematickými modely	Neověřeno
Odvodit nový zákon z experimentálních dat	Neověřeno

Nejdůležitější další experiment – G18b

Navrhuji vytvořit několik úrovní postupného ztěžování stejného problému.

Úroveň	Co síť dostane
A	Správné pravidlo a jeho adresu
B	Správné pravidlo mezi několika podobnými pravidly
C	Pouze slovní popis problému a přístup ke katalogu pravidel
D	Slovní popis problému, podobná pravidla a část chybějících údajů
E	Úplně novou formulaci problému a nově zapsaný zákon

Použil bych například jednoduché geometrické, algebraické a mechanické úlohy s automaticky ověřitelným výsledkem.

Jedna otázka může znít:

Hřídel se za minutu otočí 1 200krát. Jakou úhlovou rychlostí se otáčí?

Paměť obsahuje několik desítek nebo stovek vztahů, přičemž síť musí sama:

1. Rozpoznat veličiny.
2. Najít správný vztah.
3. Vybrat potřebná vstupní data.
4. Zajistit převod jednotek.
5. Provést výpočet.
6. Zkontrolovat výsledek.

První experiment může používat synteticky generované formulace. Nepotřebujete zatím drahé předtrénování nového jazykového modelu.

Navrhovaná hlavní mez

Při rozšíření katalogu ze 100 na 1 000 pravidel musí systém bez zvětšení neuronového jádra zachovat:

* Alespoň 90 % úspěšnost nalezení správného pravidla.
* Alespoň 85 % správných konečných výsledků.
* Pokles konečné přesnosti nejvýše o tři procentní body.
* Funkčnost také u pravidel přidaných po trénování.

Tyto hodnoty navrhuji jako nové experimentální meze.

Pokud toto vyjde, bude G18 podstatně blíže prakticky použitelné architektuře.

⸻

5. G18 – jistota ze dvou svědků

Zde jsem našel jednu z nejdůležitějších interpretačních chyb celé noci.

Ve výsledkových souborech v64b.json a v64x.json existují dva odlišné ukazatele.

* follows_the_records – model správně následoval předepsaný záznam.
* right – model odpověděl správně vůči skutečnosti.

Skutečné výsledky na kombinacích mimo trénování

Ukazatel	Přesná síť	Jednobitová síť
Správně postupuje podle určeného svědka	100 %	99,7 %
Věcně správná odpověď	62,9 %	62,9 %
Průměrná odchylka hlášené jistoty	1,7 bodu	9,7 bodu
Zvýšení jistoty při souhlasu slabších svědků	27,8 bodu	5,8 bodu
Skutečné zvýšení správnosti při jejich souhlasu	27,2 bodu	27,1 bodu
Snížení jistoty při rozporu	5,4 bodu	1,6 bodu

Měření zahrnuje 34 400 testovacích otázek s drženými kombinacemi jistot.

Věta, že jednobitová síť odpovídá správně v 99,7 % případů, musí být opravena.

Přesto je výsledek velmi zajímavý. Ukazuje, že dvě sítě mohou mít prakticky totožnou správnost odpovědí, ale výrazně odlišnou schopnost posoudit vlastní spolehlivost.

Další zajímavost, která v souhrnu skoro zanikla

Při odmítnutí odpovědí s jistotou pod 50 % vychází:

Metrika	Přesná síť	Jednobitová síť
Podíl ponechaných otázek	68,8 %	64,6 %
Správnost ponechaných odpovědí	77,6 %	77,4 %

Navzdory velké odchylce v absolutních hodnotách jistoty má jednobitová síť v tomto konkrétním rozhodovacím bodě velmi podobnou přesnost přijatých odpovědí.

Je možné, že část problému půjde opravit levnou kalibrací výstupu.

Co bych otestoval před dražším trénováním

* Jednobitový čtenář a přesná výstupní hlava.
* Jednobitový čtenář a malá dvouvrstvá síť posuzující jistotu.
* Jednobitový čtenář a dodatečná kalibrace pravděpodobnosti.
* Jednobitový čtenář a přímý matematický výpočet jistoty ze zdrojů.

Nejprve využít již uložené výstupy a zamknout hlavní síť.

Pokud postačí malá výstupní hlava, dostanete přesně tu kombinaci, kterou by bylo ekonomicky výhodné provozovat.

Jak ověřit závislé svědky

Doporučuji zachovat stejné jednotlivé pravděpodobnosti správnosti a měnit pouze společný původ informací.

Podíl společně převzatých informací	Význam
0 %	Nezávislé zdroje
25 %	Občasný společný zdroj
50 %	Polovina informací má společný původ
75 %	Silná závislost
100 %	Jeden zdroj plně opisuje druhý

Porovnat model, který původ zdrojů vidí, s modelem, který ho nevidí.

Při úplném opisování nesmí pouhý souhlas dvou zdrojů automaticky zvýšit jistotu.

Pro budoucí autonomní vědecký výzkum je to mimořádně důležitá vlastnost.

⸻

6. G12 – paměť a přesnost vah

Tady bych byl k negativnímu závěru opatrnější.

Hlavní mez Q1 nevyšla. Souhlasím.

Vedle ní však existuje jiná zajímavá otázka. O kolik externí paměť zmírňuje škodu způsobenou kompresí vah?

Nezávislý přepočet

Z výsledků prvního losování G12:

Přesnost vah	S pamětí	Bez paměti	Přínos paměti
16 bitů	99,5 %	90,9 %	+8,6 bodu
4 bity	87,3 %	55,8 %	+31,5 bodu
2 bity	40,0 %	13,4 %	+26,6 bodu
1 bit	23,0 %	6,4 %	+16,6 bodu

Hodnoty měří odvození při správně dosazených vlastnostech.

Cena komprese proti šestnáctibitové síti

Přesnost	Ztráta s pamětí	Ztráta bez paměti	Rozdíl ve ztrátě
4 bity	12,2 bodu	35,1 bodu	22,9 bodu
2 bity	59,5 bodu	77,5 bodu	18,0 bodu
1 bit	76,5 bodu	84,5 bodu	8,0 bodu

Na konečných dostupných bodech externí paměť zmírňuje část ztráty způsobené kvantizací.

V tomto srovnání však existují neustálené běhy a rozdílné délky učení.

Nalezený problém – čtyřbitová síť zdánlivě překonává přesnou

V souhrnu vychází pro složení dvou pravidel:

* Přesná síť s pamětí 48,7 %.
* Čtyřbitová síť s pamětí 71,2 %.

To by mohlo naznačovat, že hrubší reprezentace pomáhá složitějšímu odvozování.

Po sdílení stejného trénovacího rozpočtu ale vychází jiný obrázek.

Model s pamětí	Trénovací otázky	Jeden krok	Dva kroky
Přesná síť	64 milionů	99,5 %	48,7 %
Čtyřbitová síť	64 milionů	72,2 %	42,8 %
Čtyřbitová síť	128 milionů	87,3 %	71,2 %

Čtyřbitová síť tedy dostala dvojnásobný počet trénovacích otázek.

Při stejném rozpočtu je ve dvoukrokové úloze o 5,9 bodu horší. Při dvojnásobném rozpočtu je o 22,5 bodu lepší než dříve zastavená přesná síť.

Bez delšího běhu přesné sítě nelze výhodu přisoudit hrubým vahám.

Navíc současné ukončování podle ustálení jednokrokové úlohy nemusí znamenat ustálení ve dvoukrokové úloze.

To je důležité poučení pro všechny další série.

Kontrola předem zapsaných mezí

Mez	Oponentura
Q0 – platnost experimentu	Splněna
Q1 – hrubé váhy s pamětí do pěti bodů od přesných	Nesplněna
Q2 – poloviční paměť při alespoň 90% správnosti	Nesplněna
Q3 – rozdíl přínosu alespoň deset bodů	Nerozhodnuto kvůli neustáleným běhům
Q4 – dva bity stačí v toleranci pěti bodů	Nesplněna

U Q2 je navíc drobná účetní nekonzistence. Původní návrh započítává tři bajty na jednu věc, tedy 0,015 MB pro 5 000 věcí. Výsledková část používá 0,005 MB, protože počítá pouze hodnoty vlastností.

Při použití přímých číselných adres může být druhá hodnota technicky obhajitelná, ale změnu je potřeba uvést. Verdikt Q2 se tím nemění.

Můj závěr

Zavřít kombinaci konkrétní šířky, tří vrstev, daného trénování od prvního kroku a zkoušeného způsobu kvantizace jako cestu ke ztrátě nejvýše pěti bodů.

Obecnou synergii paměti a hrubých vah bych nadále zkoumal.

⸻

7. G1c a G1d – opravuji sílu svého předchozího závěru

V předchozí oponentuře jsem považoval výsledky G1c za nejslibnější stopu.

Nová data ukazují, že významnou část rozdílu skutečně vytváří obtížnost a délka trénování.

Výsledky G1d

Konfigurace	První svět	Druhý svět
Fakta v externí paměti	99,9 %	99,8 %
Vlastnosti vypočitatelné ze jména	99,7 %	99,8 %
2 000 náhodných faktů ve vahách	98,9 %	98,5 %
Polovina z 10 000 faktů náhodná	98,5 %	93,6 %
5 000 náhodných faktů ve vahách	93,9 %	94,9 %
10 000 náhodných faktů ve vahách	90,4 %	27,3 %

Podíl správného odvozování u nejtěžší konfigurace bez paměti v prvním světě postupoval takto:

Počet trénovacích otázek druhé fáze	Správnost
48 milionů	24,4 %
96 milionů	72,1 %
144 milionů	85,2 %
192 milionů	90,4 %

To je významná korekce pochopení G1c.

Trvalé vytlačení odvozovací schopnosti množstvím faktů prokázané není.

Současně bych nesouhlasil s definitivním tvrzením, že o příčině bylo rozhodnuto. Ani jeden z nejtěžších běhů bez paměti nedosáhl podmínky ustálení.

Závěr o minimálně dvojnásobné pomalosti je nutné vztahovat ke konkrétním kontrolním bodům a zvolenému cíli přesnosti.

Co je zde skutečně hodnotné

Kdyby externí paměť pouze zkrátila učení na polovinu při stejné kvalitě, jednalo by se o významnou ekonomickou výhodu.

Takovou úsporu je ale potřeba měřit ve skutečných GPU hodinách včetně trénování faktů, budování paměti a vyhledávání.

Proto bych v dokumentu 18 upravil položku Z17. V současnosti nesprávně uvádí dvě losování do ustálení.

⸻

8. G19 a G19t – první skutečná zkouška vrácení inteligence

G19 – přiložení paměti bez učení

Zkontroloval jsem g19.csv.

Model	Bez paměti	S náhodnými ukázkami	S podobnými ukázkami
Přesný 1,7 mld. vah	79,6 %	79,6 %	78,4 %
Ternární 1,7 mld. vah	73,0 %	72,4 %	68,2 %
Přesný 4 mld. vah	91,2 %	90,4 %	90,0 %
Ternární 4 mld. vah	84,2 %	86,8 %	85,6 %

Výsledek podporuje zamítnutí konkrétního mechanismu přiložení čtyř řešených úloh.

Zároveň u většího ternárního modelu dochází k mírnému zlepšení, ale náhodné příklady dopadly dokonce lépe než podobné.

Velmi důležitá ekonomická informace

Průměrná délka vstupu na prvních sto otázkách byla:

* Bez paměti 97,2 tokenu.
* Se čtyřmi podobnými řešenými úlohami 737,7 tokenu.

To znamená 7,59krát delší vstup.

Nejde automaticky o 7,59krát dražší celou odpověď, protože záleží také na délce generování a způsobu zpracování kontextu.

Ukazuje to ale, jak snadno může paměť spolknout velkou část očekávaných výpočetních úspor.

G19t – nezávislá kontrola na jednotlivých odpovědích

Z obou uložených výsledkových souborů jsem spároval všech 500 testovacích úloh podle jejich identifikátorů.

Výcvik	Zkouška bez paměti	Zkouška s pamětí
Bez doučení	73,0 %	68,2 %
Doučení na samotných úlohách	61,2 %	57,6 %
Doučení se čtením paměti	57,8 %	59,2 %

Přepočet skutečných změn

Porovnání hlavních dvou doučených konfigurací:

* Bez paměti bylo správně 306 z 500 úloh.
* S naučeným čtením paměti bylo správně 296 z 500 úloh.
* Naučený čtenář opravil 44 úloh, které druhá varianta pokazila.
* Současně pokazil 54 úloh, které druhá varianta zvládla správně.

Celkový rozdíl činí deset správných odpovědí, tedy dva procentní body.

Zajímavější výsledek – vzájemné působení učení a paměti

Model doučený bez paměti se po jejím přidání zhorší o 3,6 bodu.

Model doučený s pamětí se při jejím použití zlepší o 1,4 bodu.

Rozdíl těchto změn je:

1,4-(-3,6)=5,0\text{ procentního bodu}

To naznačuje, že se síť skutečně učí přiloženou paměť využívat jiným způsobem.

Z párových výsledků mi vychází přibližný 95% interval tohoto vzájemného účinku od −0,9 do +10,9 bodu. Nula v intervalu stále leží.

Je to tedy zajímavá stopa k ověření, nikoliv potvrzený přínos.

Je správná interpretace, že škodí krátké vzorové postupy?

Je věrohodná a existuje pro ni velmi dobrý externí doklad.

V práci Know When You’re Wrong jsem v plném textu ověřil uváděný výsledek. Přesný Qwen3 se čtyřmi miliardami parametrů po doučení na původních řešeních GSM8K klesl z 92,5 % na 83,09 %. Použitím vlastních řešení se dostal na 94,62 %. 

To podporuje druhou vlnu G19t.

Vlastní první experiment však nedokáže sám vyloučit vliv příliš vysoké rychlosti učení, odlišného formátu odpovědi nebo nevhodného adaptéru.

⸻

9. G19t – druhá vlna s vlastními ověřenými řešeními

Tento experiment bych určitě dokončil.

Jeho přínos pro ADN-R může být velmi praktický. Systém by mohl postupně využívat vlastní úspěšné výpočty a nemusel by stále vycházet z cizích učebnicových řešení.

Posouzení mezí W0 až W4

Mez	Verdikt k návrhu	Doporučená změna
W0 – učitel a paměť splňují podmínky platnosti	Drží	Vykázat počet vyřazených dlouhých a nedokončených řešení.
W1 – samotná paměť dosáhne 75 %	Drží jako orientační mez	Porovnat s náhodnými a obsahově podobnými řešeními.
W2 – alespoň 78,6 % při 492 MB	Drží jako první technická meta	Doplnit statistickou rovnocennost a skutečné provozní měření.
W3 – paměť přidá alespoň dva body nad doučení	Drží s výhradou	Oddělit přínos učení a použití paměti.
W4 – samotné doučení nesníží původních 73 %	Dobrá pojistka	Přidat test jiných schopností.

Problém statistické přesnosti W2

Přesný model dosahuje 79,6 %, tedy 398 správných odpovědí z 500.

Stanovená mez 78,6 % znamená 393 správných odpovědí.

Rozhoduje rozdíl pouhých pěti testovacích úloh.

Při této velikosti testu je to vhodná bodová podmínka pro další experiment. Sama nestačí k tvrzení, že model spolehlivě zachovává kvalitu s tolerancí jednoho bodu.

Doporučuji:

* Zachovat W2 beze změny.
* Testovat na celé dostupné testovací části GSM8K.
* Přidat další nezávislou matematickou sadu.
* Počítat párový interval rozdílu vůči přesnému modelu.
* Opakovat doučení s několika různými inicializacemi.

Nově nalezený problém v přípravě dat

V g19u.py je kromě kontroly správného výsledného čísla také omezení délky uchovávaného postupu na 1 200 znaků ve výchozí konfiguraci.

Je to pochopitelné kvůli nákladům. Může to však systematicky vyřadit složitější úlohy a delší správné postupy.

Navíc správný konečný výsledek nezaručuje správnost všech mezikroků.

Povinně bych vykazoval:

* Podíl správných řešení učitele.
* Podíl řešení odstraněných kvůli délce.
* Rozložení obtížnosti ponechaných a vyřazených úloh.
* Podíl řešení s ověřitelnými správnými mezikroky.

Nejlepší rozšíření druhé vlny

Oddělil bych dvě věci, které se nyní mění společně.

Zdroj trénovacích cílů	Zdroj paměťových ukázek
Původní vzorová řešení	Původní vzorová řešení
Vlastní řešení	Původní vzorová řešení
Původní vzorová řešení	Vlastní řešení
Vlastní řešení	Vlastní řešení

Na všech variantách použít stejnou množinu trénovacích otázek.

Potom bude možné rozlišit přínos vlastního stylu uvažování od přínosu externí paměti.

Bez tohoto rozlišení může W2 vyjít pouze díky lepšímu doučení a paměť přitom nemusí poskytovat téměř žádnou přidanou hodnotu.

⸻

10. G20 – nejdůležitější praktický experiment

G20 je podle mě správný následující krok.

V poslední dostupné revizi byl již po dobití kreditu zadán na kartu. V této oponentuře hodnotím návrh a podmínky, nikoli dosud nedostupný konečný výsledek.

Posouzení mezí H0 až H4

Mez	Posouzení
H0 – reprodukce předchozích výsledků	Dobrá kontrola správnosti, pokud tolerance odpovídá způsobu generování.
H1 – všechny tři oblasti nejvýše bod pod přesným modelem	Dobrá první technická meta.
H2 – žádná sledovaná schopnost bez paměti neklesne více než o dva body	Nutná, ale příliš úzká kontrola zapomínání.
H3 – přesný model po stejném výcviku má náskok nejvýše 3,3 bodu	Velmi důležitá hlavní kontrola.
H4 – alespoň v jedné oblasti náskok pěti bodů	Dobrá průzkumná mez, ověřit na nezávislé sadě.

Je správné tvrzení „sedmkrát menší model při stejné kvalitě“?

Pokud vyjdou H1 a H2, bude možné říci:

Ternární model s adaptérem a pamětí dosáhl na třech zvolených úlohách bodové přesnosti do jednoho procentního bodu od neupraveného přesného modelu, při přibližně sedminásobně menším vypočteném objemu uložených vah.

To by byl velmi dobrý technický výsledek.

Pro tvrzení o stejně schopném obecném modelu bude potřeba doplnit další oblasti.

Oblast	Co musí ověřit
Obecné znalosti bez paměti	Zda se nezhoršily původní znalosti
Neznámé matematické úlohy	Přenos mimo trénovací sadu
Logické odvozování	Schopnost kombinovat informace
Programování	Přesnost postupů a symbolického zpracování
Český a anglický jazyk	Přenos mezi jazyky
Dodržování instrukcí	Použitelnost v reálném systému
Neúplná nebo chybná paměť	Odolnost proti chybným informacím
Dlouhý kontext	Dopady množství dohledaných záznamů

Výhrada ke G20, kterou bych řešil okamžitě

Při vytváření učicí množiny Natural Questions skript vybírá příklady, u nichž je správná odpověď nalezená v předložených odstavcích.

Tím se model učí převážně situaci, ve které správná informace přítomná je.

Přitom z předchozího výzkumu ADN-R plyne právě přínos trénování s neúplnou a nespolehlivou pamětí.

Po původním G20 bych proto provedl samostatný pokus G20b se stejnou sestavou, kde bude předem definovaná část trénovacích případů obsahovat:

* Chybějící správný odstavec.
* Věrohodný chybný odstavec.
* Konflikt dvou zdrojů.
* Nesouvisející postup.
* Správnou odpověď při nesprávně dohledaném kontextu.

Doplnil bych i jednoduchý mechanismus, který umožní modelu paměť ignorovat.

⸻

11. G12b – paměť a hrubé váhy na skutečném textu

Návrh jsem zkontroloval v předchozí části balíčku i v programu memtext.py.

Hlavní myšlenku měřit rozdíl ceny kvantizace s pamětí a bez ní považuji za správnou.

Mez	Můj názor
L0 – samotná paměť musí snížit počet bitů na token alespoň o 2 %	Správná podmínka funkčnosti paměti.
L1 – paměť sníží škodu kvantizace alespoň o 30 %	Velmi dobrá hlavní hypotéza.
L2 – ternární síť s pamětí dorovná přesnou bez paměti	Dobrá praktická kontrola.
L3 – účinek zůstane i bez textových překryvů	Zásadní kontrola.
L4 – vyšší přínos u vzácných tokenů	Užitečná diagnostika.
L5 – zápis čerstvého textu pomůže bez trénování	Důležitý test skutečného přínosu paměti.
L6 – dorovnání alespoň dvojnásobně většího modelu	Nejsilnější praktický výsledek této série.

Metodický problém se změnou testovací množiny

Původní návrh používal nové články. Po vývojové zkoušce se hlavní vyhodnocení přesunulo na vynechané bloky článků, jejichž ostatní části jsou v paměti.

Změna byla přiznaná a proběhla před hlavním během.

Je legitimní pro zkoumání dlouhodobé paměti známých dokumentů, ale tím vznikla jiná výzkumná otázka.

Požaduji proto vyhodnotit oba výsledky jako dvě samostatné metriky:

* Výhoda na nových částech již známého dokumentu.
* Výhoda na úplně novém dokumentu.

Dále bych kontroloval, zda paměť neobsahuje i pozdější části téhož článku, ke kterým by online model v daném okamžiku ještě neměl přístup.

Pro vyhledávání v dokončeném dokumentu je to legitimní. Pro simulaci postupného živého učení je zapotřebí časově kauzální varianta.

⸻

12. G17 – směrové koeficienty a adaptivní váhy

Tento experiment se vrací k původní myšlence ADN.

Dosavadní výsledky

Varianta	Velikost	Správné odvození
Běžná síť šířky 32	0,1107 MB	73,5 %
Koeficient podle vrstvy, čtyři sady	0,1153 MB	75,3 %
Koeficient podle paměťové buňky	0,1184 MB	80,0 %
Běžná síť šířky 40	0,1614 MB	95,4 %
Řízení podle paměťové buňky, šířka 40	0,1710 MB	98,1 %

Některé pozdější hodnoty z dodaného balíčku ještě nebyly v dostupných JSON souborech hlavní větve, proto je považuji za průběžně hlášené.

Verdikt

Samotné přidávání sad směrových koeficientů vykazuje slabou návratnost.

Při porovnání s běžným rozšířením sítě jsou výsledky většinou nevýhodné.

Varianta řízená adresou paměti je však jediná, kterou bych přenesl dál do G14 a G16.

Důvodem je možnost, že adresa paměti současně nese užitečnou informaci o tom, jaký druh výpočtu bude potřeba.

Povinná kontrola

Ke stávající variantě přidat:

* Správnou adresu paměťové buňky.
* Náhodně přeházenou adresu při zachování četnosti jednotlivých buněk.
* Samostatný naučený výběr bez adresy.
* Stejný počet parametrů vložený do běžné širší vrstvy.
* Adresu předanou jako běžný vstupní příznak bez změny vah.

Poslední kontrola je obzvlášť důležitá.

Pokud samotné dodání informace o adrese způsobí stejné zlepšení jako dynamické přepínání vah, bude jednodušší mechanismus výhodnější.

Mez S4 požadující zlepšení o deset bodů zatím dosažená není.

⸻

13. G3a, G3b, G13 a G4t – které slepé cesty bych skutečně zavřel

G3a – jedna položka šachovnice

Souhlasím se zastavením konkrétní série.

Hlavní mez měla vyjít ve všech třech světech. V prvním již nevyšla.

Přínos 2,3 bodu proti požadovaným 15 bodům nestačí k přidělení dalšího velkého rozpočtu.

G3b – součet několika položek

Tady souhlasím s ekonomickým zastavením. Nesouhlasím s definitivním vědeckým uzavřením.

Varianta šachovnice	Úspěšnost po prvním bloku
Součet dvou položek	22,0 %
Součet čtyř položek	34,9 %
Součet šesti položek	32,1 %
Součet osmi položek	11,3 %
Běžný čtyřbitový převod s doučením	87,4 %

Výsledky jsou nepříznivé. Další prostředky mohou být lépe využité jinde.

Podmínka P7 však výslovně vyžaduje ustálení před závěrečným rozhodnutím. Část variant nedoběhla a některé doplňkové kontroly nebyly provedeny.

Správná kategorie proto je:

Zastaveno pro nízkou očekávanou návratnost dalšího trénování. Hypotéza nebyla definitivně vyvrácena.

Do G16 bych zatím převzal běžnou kvantizaci jako hlavní kontrolu. Aditivní tabulky ponechal jako jednu vedlejší variantu.

G13 – pyramida podle velikosti

Prohodnocení v předchozí oponentuře bylo potvrzeno.

* Úspora s běžnými prahy 1,354×.
* Úspora s naučeným znamením 1,398×.

Přínos naučeného mechanismu odpovídá pouze přibližně 3,25% zvýšení násobku úspory.

Navíc poslední konfigurace vykazuje ztrátu 1,07 procentního bodu při požadované toleranci jednoho bodu.

Více pater dopadlo hůře než vhodně vybraná dvojice.

Souhlasím s přesunutím priorit na odbornou pyramidu G14 až G16.

Nesouhlasím s tvrzením, že mezi teoretickými osminásobnými úsporami a praktickými 1,4násobnými úsporami leží pouze kvalita odhadu jistoty. Část rozdílu může způsobovat také cena samotného směrování, rozdílné kontexty, způsob účtování a informace nedostupné reálnému rozhodovacímu mechanismu.

G4t – provoz do vah versus do paměti

Předem stanovené společné meze na obou proudech skutečně nevyšly.

Přesto naučený čtenář s pamětí přinesl proti studentovi učenému přímo do vah měřitelný přínos:

* Přibližně 1,45 bodu na otázkách z vyhledávače.
* Přibližně 3,35 bodu na kvízových otázkách.

Závěr, že přínos nedosáhl stanovené velikosti, je správný.

Zavřel bych konkrétní pokus o nahrazení většího modelu pamětí jeho nekontrolovaných odpovědí. Možnost specializované paměti ověřených postupů zůstává otevřená.

⸻

14. Kontrola poctivosti předem stanovených mezí

Porovnal jsem aktuální znění mezí také s historickými verzemi deníku.

Série	Původní zápis	Oponentura
G18 – desetkrát více pravidel	be2937f	Základní podmínka Z5 doložená před výsledkem.
G18 – dva svědci	282081c	Hlavní podmínky odpovídají současnému znění.
G19t – první vlna	8c27e00	Hlavní podmínky zachované.
G19t – druhá vlna	8f1a198	W0 až W4 zachovány.
G20	56094f2	Hlavní číselné meze zachované, upraven zdroj trénovacích řešení.
G12b	Původní a upravený návrh	Změněna hlavní testovací situace po malé vývojové zkoušce.
G3b	Původní a doplňkové meze	Doplňkové kontroly byly přiznané, konečné závěry překračují podmínku P7.

U kontrolovaných historických verzí jsem nenašel důkaz účelového dodatečného snižování hlavních číselných požadavků.

To je dobrá zpráva.

Nelze ale z historie commitů samotné potvrdit přesný okamžik spuštění každého vzdáleného procesu. U některých sérií jsem mohl ověřit pouze časový sled dostupné dokumentace a výsledků.

Jedna správně provedená oprava

U G20 byl původně ve skriptu omylem použit slabší limit pro matematiku, protože se porovnával s přesným modelem používajícím krátké vzorové ukázky.

Podle deníku byla chyba odhalena a opravena před hlavním během.

Současný kód skutečně používá požadovaných 78,6 %. Tuto opravu považuji za správnou.

⸻

15. Co je předčasně zařazeno mezi rozhodnuté části

Prošel jsem dokument 18 – soupis pokusů a rozhodnutí.

Především bych oddělil rozhodnutí použít určitý stavební díl v prototypu od tvrzení, že jeho přínos je již prokázaný v celé výsledné architektuře.

Položka	Moje doporučení
R1 – běžné čtyřbitové modely	Ponechat jako praktický základ.
R2 – směs odborníků	Ponechat jako převzatý mechanismus.
R3 – optimalizace obsluhy	Ponechat, výsledky ověřit na cílovém hardwaru.
R4 – fakta v externí paměti	Ponechat, úplné odstranění faktů z vah otevřené.
R5 – naučené čtení paměti	Ponechat.
R6 – rušení paměti	Ponechat pro kalibraci, optimální podíl otevřený.
R7 – vrstvy důvěry	Ponechat jako řízení důvěry.
R8 – opravy a omezení jistoty	Ponechat princip, hodnotu 97 % chápat jako předběžnou.
R9 – jistota ze dvou svědků	Přesunout mezi předběžně ověřené.
R10 – pravidla a postupy mimo síť	Přesunout mezi ověřené v umělém světě.
R11 – psané mezikroky	Ponechat jako dostupný mechanismus, nikoliv povinný pro všechny úlohy.
R12 – více faktů ve vstupu	Ponechat, účinnost závisí na kvalitě vyhledání.
R13 – ternární model jako čtenář	Kvalita předběžně ověřená, skutečné provozní náklady otevřené.
R14 – vložení adaptéru bez dalších megabajtů	Ověřit na cílové ternární implementaci.
R15 – vlastní úvahy učitele	Silně podložený výchozí postup, výsledek ADN-R zatím otevřený.
R16 – společně učená vnořená rodina	Převzatá možnost, její nadřazenost v ADN-R neověřená.
R17 – paměť odpovědí většího modelu	Omezit na potvrzené specializované použití.
R18 – pojistky samozdokonalování	Ponechat jako návrhové pravidlo.
R19 – paměť vlastních vyřešených úloh	Čeká na G19t a G20.
R20 – kalibrace zdrojů	Ponechat princip, vlastní implementace otevřená.

Zvlášť upozorňuji na R14.

Pokud se běžný nízkorozměrný adaptér přičte k ternární matici, výsledná matice obecně přestane mít pouze tři možné hodnoty vah.

Musí se buď:

* Provozovat odděleně.
* Znovu kvantizovat.
* Nebo učit přímo s omezením výsledné reprezentace.

Každá varianta má jiný dopad na kvalitu a výkon.

⸻

16. Co už existuje ve světě

Ověřil jsem také důležité odborné práce, na kterých stojí novější část návrhu.

Oblast	Existující práce	Co převzít
Učení na vlastních správných úvahách	STaR	Generování, kontrolu a opakované učení úspěšných postupů. 
Paměť vlastních řešených úloh	Memory-of-Thought	Vyhledávání dříve vytvořených úvah při novém dotazu. 
Externí paměť odůvodnění	ARM-RAG	Ukládání a vyhledávání řešicích postupů. 
Učení s dohledanými i rušivými dokumenty	RAFT	Trénování správného výběru informací z dodaného kontextu. 
Psaní mezivýsledků při výpočtu	Show Your Work	Oddělené měření odpovědi s mezikroky a bez nich. 
Kalibrace ternárních vah pomocí vlastních úvah	Attend to Your Own Thoughts	Výběr kalibračních dat odpovídajících vlastnímu procesu řešení modelu. 
Jistota odpovědí a vlastní trénovací postupy	Know When You’re Wrong	Ověřené vlastní úvahy a současné trénování odhadu správnosti. 

U práce Attend to Your Own Thoughts jsem ověřil hlavní myšlenku z dostupného shrnutí. Plný text se mi nepodařilo načíst, takže její konkrétní číselné výsledky nepovažuji v této oponentuře za nezávisle přepočítané.

Co může být skutečně vlastní přínos ADN-R

Výzkumná hypotéza	Odhad potenciálu originality
Minimální přesnost neuronového jádra při postupném přesouvání faktů, pravidel i postupů do paměti	Velmi vysoký
Společné měření schopnosti číst a schopnosti kalibrovat důvěru při extrémně hrubých vahách	Vysoký
Oddělená přesnost vah podle druhu prováděného výpočtu	Vysoký v konkrétní kombinaci
Paměť vlastních ověřených postupů společně trénovaná s ternárním čtenářem	Vysoký v konkrétní kombinaci
Společná adresa odborné části neuronové sítě a související paměti	Velmi vysoký
Společný růst výpočetních a paměťových částí podle zkušeností	Velmi vysoký
Samotné externí ukládání postupů a používání mezikroků	Nízký

Hodnocení originality je předběžné. Samotná rešerše nedokazuje světové prvenství.

⸻

17. Pět nejdůležitějších oprav pro další vývoj

Priorita 1 – Provozovat skutečně komprimovaný model

Bez toho zatím výzkum neměří svůj hlavní ekonomický cíl.

Navrhuji zavést sérii G21 – skutečný provozní benchmark.

Výsledná tabulka musí obsahovat:

* Skutečné bajty uložených vah.
* Velikost adaptéru.
* Velikost externí paměti.
* Velikost vyhledávacího modelu.
* Špičkovou VRAM.
* Špičkovou RAM.
* Počet přečtených bajtů z SSD.
* Spotřebu energie.
* Čas odpovědi.
* Cena za tisíc správně vyřešených otázek.

Priorita 2 – Spojit G12 a G18 jediným kontrolovaným experimentem

Tohle bych označil jako G22 – co musí zůstat ve vahách.

Varianta	Fakta v paměti	Pravidla v paměti	Postupy v paměti
A	Ne	Ne	Ne
B	Ano	Ne	Ne
C	Ano	Ano	Ne
D	Ano	Ano	Ano

Každou variantu testovat při 16, 4, 2 a 1 bitu na adresovanou váhu.

Zachovat stejnou síť, stejné zákony, stejné rozdělení dat, stejné otázky i odpovídající výpočetní rozpočty. Neaktivní části vstupu vyplnit neutrálními hodnotami, aby se nesrovnávaly odlišné délky kontextu.

Tím konečně zjistíme, zda při přesunu znalostí mimo síť systematicky klesá požadovaná přesnost vah.

Priorita 3 – Nahradit dokonalé adresování naučeným vyhledáním

Stávající G18 řeší především provedení dostupného zákona.

Další otázkou je, zda dokáže malé jádro správný zákon samo vybrat z textového zadání.

Priorita 4 – Změřit skutečnou přidanou hodnotu paměti postupů

Oddělit přínos vlastních trénovacích řešení od přínosu jejich pozdějšího vyhledávání.

Kontrolovat také délku kontextu, čas odpovědi a přenos na odlišné typy úloh.

Priorita 5 – Zavést oddělené kategorie pro ukončené hypotézy

Doporučuji rozšířit dnešní čtyři koše.

Kategorie	Význam
Prokázáno v cílovém systému	Funkční na skutečném modelu v požadovaném použití
Prokázáno v omezeném experimentu	Funguje pouze ve vymezené konfiguraci
Převzatý stavební díl	Existence a přínos doložené jinou prací
Výzkumná hypotéza	Čeká na výsledek
Vyvráceno v konfiguraci	Doběhl platný experiment a podmínka nevyšla
Odloženo z ekonomických důvodů	Výzkum se nevyplatí momentálně dokončit

Zejména poslední dvě kategorie nyní splývají.

⸻

18. Odpovědi na sedm hlavních otázek

1. Je hlavní poučení o hrubých vahách a externích pravidlech oprávněné?

Jako výzkumná hypotéza ano. Jako obecný experimentální závěr zatím ne.

G18 obsahuje užitečnou kontrolu stejné sítě bez zákonů v paměti, takže určitou přímou evidenci máte. Definitivní odpověď by měl dát společný experiment G22.

2. Jak daleko je G18 od hledání pravidla ve skutečném textu?

Ještě poměrně daleko. Ověřeno je především vykonávání předloženého pravidla. Nejlevnější další pokus je slovní zadání s katalogem podobných pravidel a automaticky ověřitelným výsledkem.

3. Je W2 správná hlavní mez?

Ano jako první demonstrace možné parametrické úspory na jedné úloze. Pro ekonomický cíl potřebujete navíc G21.

Termín „dvakrát až třikrát lepší“ bych definoval jako dvakrát až třikrát více správných vyřešených případů za stejnou cenu při stanovené minimální kvalitě.

4. Stačí G20 pro sedminásobnou kompresi?

Pro tvrzení o vypočteném objemu vah a třech konkrétních výsledcích ano, pokud splní meze.

Pro obecnou inteligenci a skutečnou sedminásobnou úsporu hardwaru nikoliv.

5. Co je již známé?

Učení na vlastních úvahách, paměť řešených případů, psané mezikroky, ternární kvantizace, vyhledávání znalostí a naučené odhadování jistoty.

Vlastní přínos může vzniknout při hledání minimální výpočetní kapacity nutné k práci s externí hierarchickou pamětí obsahující i ověřené postupy.

6. Jsou slepé cesty zavřené správně?

* G12 – ano pro konkrétní požadavek bezeztrátové komprese.
* G19 – ano pro testovanou podobu bez učení.
* G3a – ano pro neúspěšnou konfiguraci K2.
* G3b – ekonomicky odložit, formálně nedokončeno.
* G13 – ano pro rodinu samostatně doučených modelů a konkrétní rozhodovací mechanismus.
* G17 – předčasné definitivní uzavření, zachovat řízení podle paměťové buňky.

7. Je správné pořadí G19t → G20 → G12b?

Částečně. Doporučuji rychleji zařadit skutečný provozní benchmark a společný experiment s pravidly v paměti.

⸻

19. Moje doporučené pořadí dalšího výzkumu

Pořadí	Série	Účel	Doporučený podíl výzkumného rozpočtu
1	G19t a G20	Ověření možnosti zachovat schopnosti skutečného modelu	20 %
2	G21	Skutečná cena a hardware	15 %
3	G22	Co může opustit neuronové váhy	20 %
4	G18b	Vyhledávání a provádění zákonů podle významu	15 %
5	G12b	Přenos komprese na skutečný jazyk	10 %
6	G14–G16	Rostoucí odborná síť a paměť	15 %
7	Doplňkové kontroly	Kalibrace, závislí svědci, opakování výsledků	5 %

Jde o doporučené rozdělení experimentálního rozpočtu. V této fázi bych nepovažoval za nutné automaticky utratit celý dostupný měsíční limit 100 000 Kč na pronájem serverů.

⸻

20. Kam bych nyní směřoval samotnou architekturu ADN-R

Na základě výsledků bych začal rozlišovat části systému i podle potřebné numerické přesnosti.

flowchart TD
    A["Vstupní otázka"] --> B["Naučené adresování"]
    B --> C["Paměť faktů"]
    B --> D["Paměť zákonů"]
    B --> E["Paměť ověřených postupů"]
    C --> F["Úsporný čtenář"]
    D --> F
    E --> F
    F --> G["Specializované výpočetní jádro"]
    G --> H["Kontrola výsledku a jistoty"]
    H -->|Dostatečná jistota| I["Odpověď"]
    H -->|Chybějící informace| B
    H -->|Obtížný výpočet| J["Přesnější odborník nebo nástroj"]
    J --> H
    I --> K["Záznam ověřené zkušenosti"]
    K --> L["Spánek a konsolidace"]
    L --> C
    L --> D
    L --> E

První experimentální konfigurace

Část	Navrhovaná přesnost nebo úložiště
Adresování	4–8 bitů
Čtení strukturované paměti	1–2 bity
Jazyková reprezentace	3–4 bity
Složitější odvozování	4–8 bitů
Odhad jistoty	8–16 bitů
Přesné matematické operace	Specializovaný výpočet
Faktická paměť	RAM a SSD
Pravidla a ověřené postupy	RAM a SSD
Konsolidace zkušeností	Samostatná fáze mimo odpovídání

Toto jsou navržené výchozí hodnoty pro experimenty. Optimální přesnosti jednotlivých částí zatím změřené nejsou.

⸻

21. Konečný závěr pro tebe

Majiteli, kdybych měl po celé téhle noci rozhodnout, jestli do výzkumu ADN-R dál investovat, pokračoval bych.

Změnil bych ale těžiště výzkumu.

Původně jsme hledali způsob, jak extrémně zkomprimovat miliony a miliardy neuronových vah. Výsledky vlastní šachovnice zatím ukazují, že zavedené metody komprese jsou v testovaných konfiguracích lepší.

G18 však otevírá podstatně jinou možnost.

Může existovat relativně malé univerzální výpočetní jádro, které se naučí správně používat rozsáhlou externí knihovnu znalostí, pravidel a postupů, aniž by ji celé muselo mít ve vahách.

V omezeném umělém světě už část této myšlenky skutečně funguje.

Její přenos na obecný jazykový model je zatím nevyřešený.

Co máme dnes	Stav
Čtenář o velikosti přibližně 6,4 kB používající tisíce externích pravidel	Experimentálně doloženo v umělém světě
Přepis pravidel bez přetrénování	Doloženo v umělém světě
Využití extrémně hrubých vah při čtení	Doloženo v omezené konfiguraci
Odhadování důvěryhodnosti kombinovaných informací	Doloženo v umělém světě s omezeními
Udržení schopností skutečného 1,7miliardového modelu při 492 MB	Čeká na výsledky a skutečné zabalení
Dvojnásobná až trojnásobná celková provozní efektivita	Otevřeno
Desetinásobná efektivita obecného LLM	Otevřeno
Šedesátinásobná komprese při stejné obecné inteligenci	Bez experimentální opory

Nejdůležitější otázkou dalšího výzkumu už podle mě není, jak stlačit každou jednotlivou váhu. Je jí otázka, kolik vah vůbec potřebujeme, když dokážeme z neuronové sítě vyčlenit nejen fakta, ale i pravidla, postupy a opakované výpočty.

Tam bych dnes hledal největší potenciál ADN-R.
