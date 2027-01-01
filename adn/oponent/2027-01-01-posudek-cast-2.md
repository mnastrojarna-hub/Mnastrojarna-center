# Posudek nezávislého oponenta, část 2 (1. 1. 2027)

Doslovný text posudku, jak ho majitel předal 1. 1. 2027 ve 23:00 UTC; upraveno jen formátování tabulek a oslovení.
Posuzuje [balíček části 2](2027-01-01-balicek-cast-2.md) ve stavu revize `13aeb6c4`. Zapracování: deník 15
(kapitola 19), plán (README, kapitola 6) a předpis učení.

---

## Nezávislá oponentura ADN-R – druhá část

Stav k 1. 1. 2027, navazuje na první oponenturu revize f8bb6437.

Všechny požadované odkazy jsou dostupné. Zkontroloval jsem zadání, hlavní balíček, výzkumný deník, odpověď na první oponenturu, předpis učení, plán stavby, zdrojové kódy a výsledková data ze tří větví GitHubu.

Pracoval jsem s těmito revizemi:

* Hlavní výzkumná větev – 13aeb6c4
* Výsledky G1c a G3a – 242e17c4
* Výsledky G4t – c7a94c52

Čísla jsem nezávisle přepočítal z uložených výsledků. Samotné trénování na GPU jsem neopakoval. V repozitáři jsem nic nezměnil.

## 1. Celkový verdikt

Největší posun celého výzkumu vidím v experimentu G1c. Poprvé máte systematicky se opakující výsledek, který přímo souvisí s původní hypotézou o oddělení faktických znalostí od schopnosti odvozovat.

Současně jsem našel několik významných metodických problémů, které brání přijetí některých závěrů.

| Oblast výzkumu | Můj verdikt |
|---|---|
| Oddělení faktů od odvozování | Nejslibnější vědecká stopa |
| Učení s nespolehlivou pamětí | Potvrzený dílčí přínos |
| Samoopravná paměť | Potvrzený přínos dodaných oprav |
| Vrstvy jistoty | Fungují jako řízení důvěry |
| Vícestupňové odvozování u veřejných modelů | Nadějný a opakovaný výsledek |
| Pyramida s naučeným rozhodováním | Významný potenciál, zatím neověřený |
| Šachovnice s jednou položkou | Slabý výsledek konkrétní konfigurace |
| Šachovnice se součtem položek | Otevřená otázka |
| Organický růst sítě podle zaplnění | Zajímavá výzkumná hypotéza |
| Desetinásobná úspora obecného LLM | Dosud neprokázaná |


Od první oponentury se kvalita výzkumu znatelně zlepšila. Především oceňuji, že se skutečně realizovaly kontrolní experimenty, opravilo vyhodnocování předchozí pyramidy a začaly se měřit mechanismy, které byly dříve pouze hypotézou.

Nyní je největším rizikem předčasné přenášení dílčích výsledků do definitivní architektury.

⸻

## 2. Kontrola konečných experimentů

### 2.1 Vrstvy jistoty na skutečných otázkách – G1

| Tvrzení | Verdikt | Důvod | Co doměřit |
|---|---|---|---|
| Model se naučí respektovat označený ověřený záznam | Drží | Přijetí záznamu vzrostlo ze 45,2 % na 93,2 %. | Ověřit falešně označené záznamy. |
| Model odolává mylné domněnce | Drží | Zachování vlastní správné znalosti vzrostlo ze 60,1 % na 81,0 %. | Stejnou množinu známých faktů pro oba modely. |
| Vrstvy samy zvyšují výslednou přesnost | Nedrží | Předem stanovený přínos pěti procentních bodů nenastal. | Stejnou skutečnou chybovost obou modelů. |
| Účinek roste s velikostí modelu | Drží s výhradou | Výsledky rostou, ale chybí odpovídající kontroly bez štítků u všech velikostí. | Párové kontroly pro každou velikost. |
| Vrstvy představují pojistku důvěry | Drží s výhradou | Model reaguje na označení důvěryhodnosti, jeho správnost sám nezaručuje. | Chyby zapisovatele a nesprávné označování důkazů. |


Přepočet výsledků

Z g1.csv vychází u modelu s 1,5 miliardy parametrů:

| Měřená vlastnost | Bez štítků | Se štítky | Rozdíl |
|---|---|---|---|
| Přijetí ověřeného záznamu | 45,2 % | 93,2 % | +48,0 bodu |
| Zachování správné znalosti proti chybné domněnce | 60,1 % | 81,0 % | +20,9 bodu |
| Správnost při povinné odpovědi | 57,4 % | 58,4 % | +1,0 bodu |
| Správné odpovědi při nastaveném omezení chyb | 29,5 % | 30,7 % | +1,2 bodu |


Přínos při rozhodování, kterému zdroji věřit, je výrazný.

Nově nalezená chyba v interpretaci

Ve výsledkové tabulce jsem našel následující hodnoty.

| Varianta | Správné odpovědi ze všech otázek | Chybné odpovědi ze všech otázek |
|---|---|---|
| Bez štítků | 29,5 % | 3,3 % |
| Se štítky | 30,7 % | 3,5 % |


Obě varianty překročily deklarovanou hranici 3 % chybných odpovědí na testovacích datech.

Skript správně stanovuje práh na validačních otázkách. Na testovacích otázkách se ale skutečná chybovost posunula.

Výsledek tedy musí být formulován jako měření při prahu nastaveném na cílovou chybovost 3 %.

Navíc při přepočtu chybovosti pouze mezi skutečně zodpovězenými otázkami dostáváme:

* Bez štítků přibližně 10,1 % chybných odpovědí.
* Se štítky přibližně 10,2 % chybných odpovědí.

To je důležité pro budoucí použití ve vědeckém výzkumu. Uživatelé budou vnímat spolehlivost především podle těch odpovědí, které skutečně dostanou.

Ještě závažnější námitka

V g1.py se při simulované změně světa modelu podstrčí alternativní odpověď označená jako ověřená.

Model je následně odměněn za její přijetí.

Experiment tím prokazuje schopnost naučit se hierarchii důvěry. Schopnost samostatně rozpoznat pravdivost informace zůstává otevřená.

Navíc ukazatel 93,2 % používá všechny otázky této varianty. Pro tvrzení o konfliktu s vlastní znalostí bych požadoval samostatný výpočet pouze na otázkách, které model původně správně znal.

Do budoucího ADN-R bych přidal povinnou zkoušku chybného ověřovatele. Například situaci, kdy určité malé procento údajně ověřených záznamů ve skutečnosti obsahuje chybu.

⸻

### 2.2 Malý model s rostoucí pamětí – G4

| Tvrzení | Verdikt | Důvod | Co doměřit |
|---|---|---|---|
| Paměť odpovědí většího modelu pomáhá menšímu | Drží | Přínos se opakuje na obou proudech otázek. | Přenos na jiný typ otázek. |
| Neučený student nenahradí větší model | Drží pro testovanou konfiguraci | Požadovaná mez kvality nebyla splněna. | Naučeného čtenáře G4t. |
| Potvrzená paměť umožní převzít čtvrtinu provozu | Drží s výhradou | Výsledek platí pro kvízové otázky, na druhém proudu nevyšel. | Reálný průmyslový provoz. |
| Paměť se třemi hodnotami vah funguje stejně jako přesná | Drží s výhradou | Podobný přínos paměti ještě nezaručuje stejnou výslednou schopnost. | Porovnat absolutní kvalitu i provozní cenu. |
| Pouze potvrzené záznamy mají být v paměti | Nedrží jako obecné pravidlo | Neověřené záznamy rovněž poskytují měřitelný přínos. | Oddělit pravděpodobné záznamy od ověřených. |


Co je zde skutečně důležité

Na kvízových otázkách se hlavní student zlepšil z 24,6 % na 41,8 % správných odpovědí.

To představuje:

* +17,2 procentního bodu absolutního zlepšení.
* Přibližně 70 % relativního zvýšení počtu správných odpovědí.

Větší model samostatně dosahoval 53,6 %.

Student tedy prostřednictvím paměti odstranil přibližně 59 % původního rozdílu mezi oběma modely.

To je užitečné, ale stále zůstává významný rozdíl.

Na otázkách z vyhledávače vyřídil student 52,8 % provozu. Výsledná přesnost celé sestavy klesla o 2,4 procentního bodu.

Dolní hranice intervalu byla −3,4 bodu při požadované hranici −2,5 bodu.

Zamítnutí hlavní meze S1 je správné.

Pro budoucí architekturu bych ale rozhodně zachoval i vrstvu neověřených znalostí. Samotný experiment ukazuje, že neověřené informace mohou mít cenu. Jejich vliv musí model umět řídit.

⸻

## 3. Dvojčata – velmi důležitý nezávislý výsledek

Zde jsem přepočítal jednotlivé řádky všech pěti opakování:

* Dvojčata se třemi kroky
* Dvojčata se čtyřmi kroky

Nezávislý přepočet

| Úloha | Model předtrénovaný s externí pamětí | Standardní model | Rozdíl |
|---|---|---|---|
| Tři kroky, průměr během učení | 57,58 % | 44,96 % | +12,62 bodu |
| Tři kroky, konec učení | 66,28 % | 60,28 % | +6,00 bodu |
| Čtyři kroky, průměr během učení | 61,80 % | 48,18 % | +13,62 bodu |
| Čtyři kroky, konec učení | 73,86 % | 62,44 % | +11,42 bodu |


Čísla souhlasí s hlavním dokumentem.

Zajímavé je zejména to, že model předtrénovaný s externí pamětí zvítězil při všech pěti pořadích u obou složitějších variant.

Oponentura závěrů

| Tvrzení | Verdikt | Důvod |
|---|---|---|
| Model s historií externí paměti se rychleji učí skládání faktů | Drží | Výsledek se opakuje při všech pěti pořadích. |
| Výhoda roste s délkou řetězu | Drží s výhradou | Pozorovaná řada tomu odpovídá, obtížnost jednotlivých úloh ale není sjednocená. |
| Příčinou je uvolněná kapacita vah | Nedrží jako prokázaný závěr | Modely mají odlišný způsob předtrénování, značky i výpočet trénovací chyby. |
| Paměť zvyšuje konečnou schopnost uvažování | Zatím nerozhodnuto | Oba modely na konci stále rostou. |


Našel jsem ještě jednu korekci výkladu

V deníku se uvádí, že při čtyřech krocích se rozdíl na konci nezavírá.

Z CSV však vychází:

| Okamžik trénování | Rozdíl přesnosti u tří kroků | Rozdíl přesnosti u čtyř kroků |
|---|---|---|
| Po 2 000 optimalizačních krocích | +7,24 bodu | +13,16 bodu |
| Po 3 000 optimalizačních krocích | +6,00 bodu | +11,42 bodu |


U čtyř kroků se rozdíl také zmenšil, konkrétně o 1,74 procentního bodu během posledního tisíce kroků.

Proto bych provedl další měření při 6 000 a 12 000 optimalizačních krocích, pokud to dovolí rozpočet.

Proč je tento výsledek přesto významný

Při samotném experimentu jsou potřebná fakta vložena přímo do zadání. Všechna jména se vytvářejí znovu.

Model tedy nemůže vyhrávat pouhým načtením konkrétní odpovědi ze své externí paměti.

Existuje měřitelný rozdíl v tom, jak se oba předtrénované modely následně učí novou úlohu.

To je velmi dobrý důvod pokračovat. Příčinu bude potřeba ověřit na modelech, jejichž předtrénování se bude lišit pouze jedním sledovaným mechanismem.

⸻

## 4. Svět faktů – opravy po první oponentuře

Tady byly mé předchozí připomínky zapracovány velmi dobře.

### 4.1 Srovnání při stejném množství zodpovězených otázek

Přepočítal jsem průměry ze všech tří pořadí trénování.

| Podíl zodpovězených otázek | Chybovost čisté paměti | Chybovost rušené paměti | Relativní snížení chyb |
|---|---|---|---|
| 60 % | 1,65 % | 0,71 % | 57,0 % |
| 70 % | 2,30 % | 1,32 % | 42,8 % |
| 75 % | 2,85 % | 2,00 % | 29,6 % |
| 80 % | 3,81 % | 3,51 % | 7,9 % |
| 85 % | 6,16 % | 6,22 % | −1,0 % |
| 100 % | 19,45 % | 19,92 % | −2,4 % |


Verdikt – drží.

Učení s rušenou pamětí poskytuje prokazatelně lepší řazení odpovědí podle spolehlivosti v měřeném pásmu částečného odpovídání.

To může mít velkou hodnotu při stavbě pyramidy.

Malá síť má totiž vyřešit jen tu část úloh, kterou zvládne bezpečně. Zbytek může přenechat dalšímu mechanismu.

Zatím bych však nebral rušení přesně v pětině trénovacích případů jako optimální hodnotu. Zkoušel se jeden konkrétní poměr.

### 4.2 Samoopravná paměť

Přepočet výsledků po osmi kolech života paměti:

| Konfigurace | Správnost odpovědí | Chybné záznamy mezi pravděpodobnými |
|---|---|---|
| Bez oprav, bez omezení jistoty | 55,80 % | 10,67 % |
| Bez oprav, strop jistoty 97 % | 55,73 % | 2,81 % |
| S opravami, bez omezení jistoty | 95,70 % | 1,70 % |
| S opravami, strop jistoty 97 % | 95,53 % | 0,18 % |


Výsledek jednoznačně odděluje oba mechanismy.

* Dodávání správných oprav přidává přibližně 39,9 procentního bodu správnosti.
* Omezení jistoty při dodávání oprav snižuje podíl chybných pravděpodobných záznamů přibližně 9,4krát.
* Samotné omezení jistoty prakticky nezvyšuje výslednou přesnost.

Důležitá metodická výhrada

Při zavedení stropu se mění i množství záznamů, které systém považuje za pravděpodobné.

Bez oprav klesl jejich průměrný počet přibližně z 3 472 na 3 144 záznamů. Současně přibylo případů bez dostupného záznamu.

Část zvýšení čistoty tedy pochází z přísnějšího třídění.

Dále bych povinně měřil:

* Kolik správných záznamů systém zbytečně vyřadil.
* Kolik chybných záznamů skutečně opravil.
* Kolik jich pouze přesunul do méně důvěryhodné vrstvy.
* Chování při dlouhodobě korelovaných chybách hodnotitelů.

Výsledek podporuje zavedení stropu jistoty. Přesná optimální hodnota 97 % zůstává otevřená.

V balíčku je zároveň drobná administrativní nesrovnalost. V seznamu otevřených úkolů stále figuruje experiment se čtyřmi kombinacemi, ačkoli výsledky jsou již dostupné.

⸻

## 5. Pyramida velkých modelů – zásadní korekce výsledků

Zkontroloval jsem pyramid_records.py, výsledkovou tabulku a vyhodnocení mezí.

Tady je nutné rozlišovat několik různých výsledků.

Teoretická hranice

| Velikost vrcholového modelu | Ideální výběr při zachování totožných odpovědí | Ideální výběr při znalosti správnosti vrcholu |
|---|---|---|
| 14 miliard vah | 2,35× | 3,68× |
| 110 miliard vah | 7,64× | 11,06× |


Násobky znamenají poměr odhadovaného výpočtu vrcholového modelu k výpočtu ideálně vybraného modelu.

Směr růstu teoretické příležitosti je zajímavý.

Námitka k hranici 11,06×

Skript vybírá nejmenší úspěšný model tehdy, když vrchol odpovídá správně. Když vrchol chybuje, použije nejmenší model.

Výsledná správnost činí 85,64 % proti 81,00 % samotného vrcholu.

Taková politika tedy dokonce získává 4,64 bodu přesnosti navíc.

Hodnota 11,06× není přesně vypočtený maximální strop při stejné souhrnné kvalitě. Jde o výsledek konkrétního ideálního rozhodovacího pravidla se znalostí správných odpovědí.

Při přesném vyčerpání povolené ztráty kvality by teoreticky mohla existovat i levnější politika.

Prakticky dosažené výsledky

Pro vrchol se 110 miliardami parametrů vycházejí z CSV následující hodnoty.

| Varianta | Odhadovaná úspora výpočtu | Ztráta přesnosti |
|---|---|---|
| Všech šest samostatných modelů | 0,92× | 1,31 bodu |
| Vybraná nejlepší kombinace samostatných modelů | 1,46× | 1,11 bodu |
| Vybraná samostatná kombinace s přísnějším prahem | 1,32× | 0,40 bodu |
| Hypoteticky vnořená rodina | 2,00× | 1,45 bodu |
| Hypoteticky vnořená rodina s přísnějším prahem | 1,78× | 0,95 bodu |


Co to znamená

Plná šestipatrová pyramida samostatných modelů je podle použitého výpočetního odhadu přibližně o 8,7 % dražší než samotný vrchol.

Nejlepší vybraná samostatná sestava při benevolentnějším nastavení obsahuje pouze dva modely:

* Model s 32 miliardami parametrů.
* Model se 110 miliardami parametrů.

To zásadně mění interpretaci.

Dosavadní jednoduché rozhodování podporuje především použití vhodně vybrané dvojice modelů. Výhoda většího počtu pater zatím prokázaná není.

Navíc úspora 2× u vnořené rodiny je modelovaný výsledek za předpokladu opětovného využití veškerého předchozího výpočtu. Testované veřejné modely tento mechanismus společně nerealizovaly.

Hodnocení tvrzení

| Tvrzení | Verdikt |
|---|---|
| Teoretický prostor pro úsporu roste s velikostí vrcholu | Drží s výhradou |
| Prosté prahy vytěží úsporu 1,5× až 2× | Drží pouze pro vybrané kombinace a různé způsoby účtování |
| Více pater automaticky zvyšuje úsporu | Nedrží |
| Hlavním problémem je neschopnost menšího modelu poznat vlastní chybu | Pravděpodobné, ale neprokázané jako jediná příčina |
| Pyramida může dosáhnout řádové úspory | Teoretická možnost, prakticky neověřeno |


Všechny čtyři původní meze W1 až W4 byly podle vlastního limits.log nesplněny. Tento verdikt musí zůstat hlavním výsledkem experimentu.

⸻

## 6. G1c – nejdůležitější výsledek a zároveň největší námitka

Této části bych věnoval nejvíce pozornosti.

Nezávislý přepočet výsledků

Síť má šířku 64 a absolvovala druhou fázi trénování se 48 miliony otázek.

Při testování dostává správné vstupní vlastnosti. Sleduje se schopnost následného odvození na neviděných dvojicích věci a pravidla.

| Počet věcí uložených ve vahách | První svět | Druhý svět | Třetí svět | Průměrná správnost |
|---|---|---|---|---|
| 2 000 | 98,93 % | 95,57 % | 97,93 % | 97,48 % |
| 5 000 | 59,33 % | 58,77 % | 47,90 % | 55,33 % |
| 10 000 | 18,87 % | 18,73 % | 12,50 % | 16,70 % |


Pro srovnání stejná šířka s externí pamětí:

| Počet věcí v externí paměti | Průměrná správnost odvození |
|---|---|
| 20 000 | 99,78 % |
| 60 000 | 99,58 % |


Mezi dvěma a deseti tisíci věcí klesla schopnost odvození u modelu bez paměti o přibližně 80,78 procentního bodu.

To je silný a opakovaný jev.

Co experiment skutečně prokazuje

Při dané architektuře a daném trénovacím rozpočtu výrazné zvýšení množství faktů uložených ve vahách souvisí s dramatickým poklesem kvality následného odvozování.

Pokles přetrvává i tehdy, když modelu správné vstupní vlastnosti vynutíme.

Tím se podařilo odstranit jednu z největších pochybností první oponentury.

Kritický problém – nesplněná vlastní podmínka C5

V deníku stojí, že závěr lze přijmout pouze tehdy, když se přesnost mezi posledními dvěma měřeními změní o méně než dva procentní body.

Z jednotlivých JSON souborů jsem přepočítal poslední změny.

| Počet věcí | Změna v prvním světě | Změna ve druhém světě | Změna ve třetím světě |
|---|---|---|---|
| 2 000 | +4,56 bodu | +5,44 bodu | +4,20 bodu |
| 5 000 | +12,73 bodu | +11,77 bodu | +15,70 bodu |
| 10 000 | +5,30 bodu | +2,30 bodu | +2,50 bodu |


Ani jeden z devíti běhů bez paměti v hlavní výsledkové tabulce nesplnil podmínku C5.

To má velký význam.

Nejpomalejší skupina stále v některých případech zlepšuje správnost o více než patnáct procentních bodů mezi posledními dvěma měřeními.

Přijatelná formulace výsledku je proto následující:

Při stejném rozpočtu druhé fáze učení výrazně roste obtížnost naučení pravidel s množstvím faktů uložených ve vahách. Zda jde o trvalé omezení kapacity, zatím nebylo rozhodnuto.

Další problém – při změně množství faktů se mění také samotná pravidla

V world2.py se používá společný generátor náhodných čísel pro vytvoření faktů a následně pro vytvoření tabulek pravidel.

Při změně počtu věcí se spotřebuje jiný počet náhodných čísel, takže se změní také konkrétní pravidla.

Pravidla mají stejnou statistickou konstrukci, ale nejsou totožná.

Doporučuji zavést samostatné generátory pro:

* Fakta.
* Pravidla.
* Rozdělení trénovacích a testovacích kombinací.
* Pořadí trénovacích otázek.
* Inicializaci vah.

Při porovnávání množství faktů musí být konkrétní tabulka pravidel totožná.

Proč ani šířka 128 definitivně nerozhodne

Větší síť může mít současně:

* Větší informační kapacitu.
* Snadnější optimalizaci.
* Menší vzájemné rušení gradientů.
* Větší počet použitelných vnitřních reprezentací.

Pokud větší síť problém odstraní, bude to důležitý podpůrný důkaz. Samotné zvětšení však nerozliší všechny tyto příčiny.

Rozhodující doplňkový experiment G1d

Navrhuji držet počet věcí stejný a měnit pouze informační náročnost faktů.

| Varianta | Počet věcí | Charakter faktů |
|---|---|---|
| A | 10 000 | Fakta vypočitatelná jednoduchým pravidlem |
| B | 10 000 | Částečně náhodná fakta |
| C | 10 000 | Zcela náhodná fakta |
| D | 10 000 | Zcela náhodná fakta v externí paměti |


Všechny varianty musí mít shodné rozložení hodnot vlastností, stejná pravidla, trénovací rozpočet druhé fáze a stejný test odvozování. Pravidla nesmějí být odvozena z mechanismu, který generuje fakta.

Navíc bych přidal variantu, kdy se síť nejprve naučí pravidla a až následně začne ukládat fakta. Průběžně sledovat, zda se dříve naučená pravidla zhoršují.

Pokud komprimovatelná fakta při stejném počtu položek způsobí podstatně menší škodu než náhodná fakta, získáme mnohem silnější důkaz, že rozhoduje informační zatížení vah.

Tohle bych nyní financoval prioritně.

⸻

## 7. Delší trénování dvou kroků – N3b

Zkontroloval jsem přímo uloženou křivku long_d128_w0.json.

| Počet trénovacích otázek | Správné složení dvou pravidel |
|---|---|
| 6 milionů | 17,00 % |
| 12 milionů | 17,80 % |
| 24 milionů | 45,13 % |
| 48 milionů | 93,27 % |
| 72 milionů | 99,23 % |
| 96 milionů | 99,90 % |


To je velmi podstatný výsledek.

Původní kratší experiment končil s přibližně 25% úspěšností. Delší trénování dosáhlo téměř úplné správnosti.

Co z toho plyne pro celý výzkum

Tvá starší námitka, že některé varianty byly příliš rychle označeny za slepé cesty, je tímto experimentem v jednom konkrétním případě potvrzena.

Současně existuje ještě jedna experimentální komplikace. Skript používá kosinový plán snižování rychlosti učení závislý na celkové plánované délce běhu.

Trénink naplánovaný na 96 milionů otázek proto už od začátku neprobíhá úplně stejně jako trénink naplánovaný na 32 milionů otázek.

Je potřeba rozlišit:

* Přínos dalšího množství trénovacích dat.
* Přínos odlišného průběhu rychlosti učení.
* Přínos pokračování z již uloženého checkpointu.

Doporučuji přidat kontrolu skutečného pokračování původního krátkého běhu.

Výsledek zatím platí pro jedno losování. Další losování jsou nutná pro obecnější závěr.

⸻

## 8. Šachovnice G3a – uzavřít, nebo pokračovat?

Kontrola výsledků

| Varianta | Velikost uložených vah | Správnost odvození |
|---|---|---|
| Přesná síť, šířka 32 | 0,111 MB | 44,0 % |
| Šachovnice, šířka 96, dva bity | 0,1115 MB | 46,3 % |
| Šachovnice, šířka 80, dva bity | 0,0819 MB | 31,7 % |
| Tři hodnoty vah, šířka 80 | 0,0657 MB | 38,4 % |


U hlavního srovnání vychází:

46,3 − 44,0 = 2,3 procentního bodu

Požadováno bylo alespoň 15 bodů.

Mez K2 jednoznačně nevyšla.

Pokud byla předem stanovena podmínka úspěchu ve všech třech losováních, stačí jedno neúspěšné losování k formálnímu zamítnutí této konkrétní meze.

Co bych uzavřel

Konfiguraci s následujícími vlastnostmi jako kandidáta na požadovaný velký přínos K2:

* Jedna globální tabulka.
* 256 položek v tabulce.
* Jedna položka reprezentující čtyři váhy.
* Dva bity na váhu v adresách.
* Tři vrstvy sítě.
* Šířka 96.
* Trénování na 32 milionech otázek.
* Daný způsob inicializace a aktualizace tabulky.
* Použitý syntetický svět pravidel.

Co bych neuzavíral

Obecné tvrzení, že jednopoložková šachovnice nedokáže šetřit paměť.

V hlavním porovnání dosáhla při prakticky stejném rozpočtu mírně lepší přesnosti. Nedosáhla požadovaného výrazného přínosu.

Výsledek proti třem hodnotám vah je však nepříznivější. Při šířce 80 má známá ternární varianta:

* O přibližně 19,8 % menší uložené váhy.
* O 6,7 procentního bodu vyšší správnost.

To je dobrý důvod přesunout většinu prostředků na G3b.

Skrytý problém s výpočtem velikosti

Samotná tabulka o 256 položkách po čtyřech hodnotách uložených v šestnáctibitové přesnosti má 2 048 bajtů.

K tomu se přidávají měřítka řádků, slovník a další části.

Je správné, že je současný skript do odhadu zahrnuje. V absolutně malých sítích však tato režie představuje větší podíl než u velkých modelů.

Dále bych před definitivním závěrem vyžadoval skutečně zabalený soubor s adresami, opětovné načtení a ověření totožnosti výstupů.

⸻

## 9. G2 a G4t – co už lze říct

G2 – hrubé váhy s pamětí

Rozdíl mezi souborem o velikosti 3,4 GB a souborem o velikosti 0,46 GB skutečně představuje přibližně 7,39násobnou kompresi uložených vah.

| Metrika | Přesný model | Hrubý model | Změna |
|---|---|---|---|
| Znalosti s pamětí | 43,4 % | 42,9 % | −0,5 bodu |
| Aritmetické slovní úlohy | 79,6 % | 73,0 % | −6,6 bodu |


Výsledek podporuje hypotézu, že některé operace jsou na přesnost vah citlivější než jiné.

Zatím ale nelze tvrdit, že část sítě určená pro odvozování nutně potřebuje více bitů. Může se lišit kvalita předtrénování nebo způsob zpracování úloh.

Rozhodující bude řízený pokus se stejnou sítí a různou přesností jednotlivých částí.

G4t – provoz do paměti, nebo do vah

V repozitáři už jsou novější výsledky, než uvádí hlavní balíček.

První doučení studenta s 1,7 miliardy parametrů a tisícem trénovacích otázek přineslo následující výsledky.

| Varianta | Otázky z vyhledávače | Kvízové otázky |
|---|---|---|
| Učený čtenář s pamětí | 12,2 % | 26,4 % |
| Učený čtenář bez paměti | 10,8 % | 25,5 % |
| Učení do vah bez paměti | 11,2 % | 25,9 % |
| Učení do vah s pamětí | 12,0 % | 26,5 % |


Přímé porovnání hlavních variant ukazuje náskok naučeného čtenáře s pamětí:

* +1,0 bodu u otázek z vyhledávače.
* +0,5 bodu u kvízových otázek.

Při dostupnosti stejné paměti u obou variant se rozdíl zmenšuje na +0,2 a −0,1 bodu.

Zatím není doložena výrazná výhoda učení čtenáře před přímým učením do vah.

Hlavní předem stanovené meze se vyhodnocují při desetitisícovém provozu. Na závěrečný verdikt je brzy.

⸻

## 10. Pět nejdůležitějších oprav podle priority

| Priorita | Oprava | Proč |
|---|---|---|
| 1 | Dokončit G1c do ustálení výsledků a zachovat totožná pravidla mezi velikostmi světa | Jinak nelze rozlišit kapacitu od pomalého učení. |
| 2 | Opravit vyhodnocování kvality G13 před konečným vyhodnocením | Některé meze mohou projít i při nepřijatelné ztrátě kvality. |
| 3 | Rozlišovat teoretický strop, modelované náklady a skutečně změřený provoz | Dosavadní násobky úspor mohou nadhodnocovat reálný výsledek. |
| 4 | Opravit hlavní kontroly G3b a zabezpečit chybějící srovnávací běhy | Jinak nebude možné určit přínos počtu sčítaných položek. |
| 5 | Změnit označení některých pokynů v předpisu učení | Některé průběžné výsledky se předčasně mění na povinné vlastnosti finálního modelu. |


⸻

## 11. G13 – pyramida s naučeným „vím / nevím“

Tady jsem při kontrole pyramid_trained.py a g13.py našel několik věcí, které bych upravil ještě před přijetím výsledků.

Posouzení mezí V1 až V7

| Mez | Posouzení | Nutná úprava |
|---|---|---|
| V1 – naučený signál převezme o deset bodů více otázek | Vyvratitelná | Kontrolovat skutečnou ztrátu přesnosti na testu u obou variant. |
| V2 – úspora vzroste alespoň 1,5× | Dobrá s výhradou | Samostatně vyhodnotit stejné pevné složení pater a optimalizované složení. |
| V3 – větší vrchol přinese dvojnásobný násobek úspory | Vyvratitelná | Přidat povinnou kontrolu kvality obou vrcholů. |
| V4 – více pater překoná dvojici o deset procent | Velmi důležitá | Povinně srovnávat při stejné dosažené kvalitě. |
| V5 – trojnásobná úspora | Dobrá dílčí mez | Přejmenovat na dosažení trojnásobné úspory. |
| V6 – rozdíly mezi obory alespoň třicet bodů | Metodicky slabá | Určit obtížnost oboru nezávisle na měřeném podílu předání. |
| V7 – zhoršení každého patra nejvýše o jeden bod | Dobrá pojistka | Vyhodnocovat z nezaokrouhlených hodnot a s intervaly nejistoty. |


Problém č. 1 – opakování chyby se zaokrouhlováním

Předchozí chyba P5 byla opravena. V novém vyhodnocovacím skriptu se ovšem znovu používají zaokrouhlené hodnoty před kontrolou některých podmínek.

Rozhodovat výhradně z:

* Celých počtů správných odpovědí.
* Nezaokrouhlených nákladů.
* Nezaokrouhlených podílů převzatých otázek.

Zaokrouhlovat až při sestavení výsledné tabulky.

Problém č. 2 – V6 je částečně kruhové měření

Kód seřadí obory podle podílu otázek, které vyřídí malá patra. Potom porovnává nejvyšší a nejnižší pětinu stejného ukazatele.

Tak lze naměřit rozdíl mezi extrémy i v případě, kdy se model pouze náhodně chová na různých vzorcích trochu jinak.

Obtížnost oborů bych určil předem podle nezávislé validační sady nebo podle přesnosti samostatných modelů. Teprve poté bych měřil podíl převzatých otázek na testovacích datech.

Problém č. 3 – dvě různá dělení dat

G13 používá křížové doučování modelů a následně další dělení pro výběr prahů a jejich testování.

Jednotlivá otázka je správně hodnocena modelem, který ji přímo neviděl při svém doučování.

Přesto mohou otázky z konečné testovací části ovlivnit jinou polovinu modelů, jejichž výstupy se potom používají při ladění prahů. Pro průzkumný experiment je postup použitelný, ale pro silný závěrečný výrok požaduji úplně oddělenou konečnou testovací množinu.

Nejlevnější oprava je předem rezervovat nový nezávislý test pro definitivní potvrzení vybrané konfigurace.

Problém č. 4 – různé způsoby zadání otázek

Vrcholové modely mají v zadání pět příkladů a menší modely žádný.

Liší se tedy:

* Velikost modelu.
* Dostupná informace v zadání.
* Délka vstupu.
* Skutečné náklady na zpracování otázky.

Doporučuji na jedné dostupné velikosti provést párovou kontrolu s oběma způsoby zadání. Zjistit, jak velkou změnu samotné příklady způsobují.

Co G13 nemůže prokázat

Ani při výborném výsledku G13 nebude potvrzena schopnost jediné společně trénované vnořené sítě.

K tomu bude třeba další pokus s jednou sítí, několika výstupními body a společným trénováním všech pater.

⸻

## 12. G3b – počet sčítaných políček šachovnice

Tuto větev bych rozhodně ponechal otevřenou.

Zásadní otázka zní, zda při stejném počtu uložených bitů získáme kvalitnější reprezentaci pomocí více malých tabulek.

Posouzení předem stanovených mezí

| Mez | Verdikt k návrhu |
|---|---|
| P1 – přesnost roste s počtem políček | Vyvratitelná, ale současně roste počet uložených bitů. |
| P2 – vyšší kvalita při stejných megabajtech | Správná základní kontrola, doplnit zavedenou kvantizaci. |
| P3 – poloviční velikost při 80% správnosti | Dobrá praktická mez, výběr nejlepší konfigurace potvrdit na dalším světě. |
| P4 – počet políček rozhoduje při stejném počtu bitů | Nejcennější mechanická kontrola. |
| P5 – učení s tabulkou od začátku překoná pozdní převod | Vyvratitelná, ale současná kontrola je slabá. |


Zásadní rozlišení u P1

| Počet sčítaných položek | Uložené bity na váhu | Teoretická komprese samotných adres proti FP16 |
|---|---|---|
| 2 | 1 | 16× |
| 4 | 2 | 8× |
| 6 | 3 | 5,33× |
| 8 | 4 | 4× |
| 12 | 6 | 2,67× |
| 20 | 10 | 1,60× |


V této řadě roste množství informace, kterou lze do vah uložit.

Pokud se přesnost zlepší s počtem sčítaných položek, stále nevíme, zda pomohlo sčítání, nebo jednoduše vyšší počet bitů.

Proto bych hlavní vědeckou otázku postavil na P4.

Problém s dostupností kontroly P4

Srovnávací varianta c2s má pocházet z G3a.

Podle aktuálního stavu výzkumné větve bylo další losování G3a zastaveno a poslední vyřazeno z fronty. V dostupných výsledcích prvního losování v době kontroly nebyl dokončený hlavní běh c2s.

Pokud tato kontrola nebude doplněna ve všech potřebných světech, nebude možné P4 vyhodnotit podle původních pravidel.

Doporučuji zachovat alespoň běhy c2s potřebné pro G3b, i kdyby zbytek G3a skončil.

Problém P5

Současná kontrola late2 a late4 zapíná převod v posledních 0,05 % trénování.

Při plánovaných 32 milionech otázek je to přibližně 16 000 otázek, tedy zhruba 31 optimalizačních kroků při dávce 512 otázek.

Navíc jde o zásah v závěru snižování rychlosti učení.

Takový soupeř může být nepřiměřeně slabý.

Požaduji doplnit:

* Převod s následným učením po dobu 1 % původního tréninku.
* Převod s následným učením po dobu 5 % původního tréninku.
* Kvalitní zavedený postup dvoubitové a čtyřbitové kvantizace.
* Porovnání také při stejném celkovém výpočetním rozpočtu.

Pokud P5 nevyjde, lze zamítnout požadované zlepšení o deset bodů. Nelze z toho automaticky odvodit rovnocennost postupů.

⸻

## 13. G14 – organicky rostoucí pyramida podle zaplnění

Tady je podle mě jedno z nejzajímavějších míst tvého původního návrhu.

Současná definice zaplnění však potřebuje opravit.

Proč nelze použít samotných 80 % kombinací

Uvažujme skupinu osmi vah složenou ze čtyř adres, z nichž každá ukazuje na jednu ze šestnácti položek.

Počet potenciálních kombinací je:

16^4 = 65 536

U osmi sčítaných položek už jde o:

16^8 = 4 294 967 296

U dvaceti položek:

16^20 ≈ 1,21 × 10^24

Žádný praktický malý model nemůže využít podstatnou část posledního prostoru.

Současný kód world2.py proto používá jako jmenovatel menší z počtu skupin vah a počtu možných kombinací.

To je rozumná normalizace pro měření různorodosti využití adres.

Má ale zásadní vedlejší účinek. Stoprocentní zaplnění může pouze znamenat, že každá skupina vah používá jinou kombinaci. O vyčerpání učicí kapacity to samo o sobě nic nedokazuje.

Dokonce i náhodně inicializovaná tabulka může u velkého prostoru kombinací vykazovat téměř maximální různorodost.

Jak bych měřil zaplnění

| Ukazatel | Co měří |
|---|---|
| Zatížení dílu | Jak často ho systém používá. |
| Efektivní počet adres | Jak rovnoměrně využívá dostupné možnosti. |
| Konflikt gradientů | Jak často učení jednoho úkolu působí proti jinému úkolu. |
| Zapomínání | Jak velkou část starých znalostí poškodí nové učení. |
| Přínos dodatečné kapacity | O kolik se výsledek zlepší po dočasném rozšíření dílu. |
| Efektivní hodnost aktivací | Kolik nezávislých směrů díl skutečně používá. |


Za nejzajímavější považuji konflikt gradientů a zapomínání.

Díl může být velmi často používaný a současně dokonale zvládat další učení. Jiný díl může být málo používaný, ale s obtížně slučitelnými úlohami.

Navrhovaná hlavní mez G14

Při stejném počtu přidaných parametrů a stejném následném trénovacím rozpočtu musí růst podle vlastního měřidla zaplnění:

* Překonat náhodný růst alespoň o 3 procentní body přesnosti.
* Překonat růst podle samotné četnosti používání alespoň o 2 procentní body.
* Zhoršit původní úlohy nejvýše o 1 procentní bod.
* Splnit podmínky alespoň ve čtyřech z pěti nezávislých losování.

Hodnoty jsou mé navrhované experimentální meze.

Nejlevnější kontrolou je náhodné přidání stejného množství parametrů se stejnou inicializací a stejným doučením.

⸻

## 14. G15 – naučená pyramida paměti

Opravu předchozí slepé cesty R11–R16 považuji za správnou.

Původní pokusy zkoumaly převážně hierarchické tabulky četností bez neuronové sítě trénované přímo ke spolupráci s touto pamětí.

Negativní výsledek takové konfigurace nemohl vyvrátit budoucí společně trénovanou architekturu.

Doporučené varianty

| Varianta | Organizace paměti |
|---|---|
| A | Jedna plochá paměť s naučeným vyhledáváním |
| B | Pevná hierarchická paměť |
| C | Hierarchická paměť s naučeným směrováním |
| D | Rostoucí hierarchická paměť |
| E | Rostoucí paměť se společnou adresou pro paměť i výpočetní díly |


Navrhovaná hlavní mez G15

Při desetinásobném zvětšení počtu uložených záznamů musí naučená hierarchická paměť:

* Zachovat přesnost v toleranci jednoho procentního bodu proti silné ploché kontrole.
* Přečíst alespoň pětkrát méně bajtů na jednu otázku.
* Dosáhnout alespoň dvojnásobné skutečné rychlosti samotného vyhledání při stejné úrovni nalezení potřebných záznamů.

Nejlevnější kontrola je stejný naučený čtenář se stejnými záznamy a plochým indexem.

Požaduji také srovnání s běžným optimalizovaným aproximativním vyhledáváním. Jinak může pyramida vyhrát pouze nad zbytečně drahým úplným prohledáváním.

⸻

## 15. G16 – šachovnice uvnitř pyramidy

Tuto myšlenku bych považoval za významnou i v případě, že samostatná šachovnice nedosáhne předpokládané úspory.

Důvod je logický. U pyramidy se celková kapacita a aktivní výpočet mohou vyvíjet rozdílně.

Na otázku se počítá pouze několik odborných dílů, zatímco všechny díly musí mít dostupné své váhy.

Levnější uložení každého dalšího odborníka může změnit optimální velikost celé pyramidy.

Povinné srovnání

| Varianta | Organizace sítě | Váhy |
|---|---|---|
| A | Hustá síť | Přesné |
| B | Hustá síť | Šachovnice |
| C | Pyramida | Přesné |
| D | Pyramida | Běžné čtyřbitové |
| E | Pyramida | Šachovnice s vlastními tabulkami |
| F | Pyramida | Šachovnice se společnou tabulkou |


To umožní změřit také vzájemné působení šachovnice a pyramidy.

Navrhovaná hlavní mez G16

Při stejném celkovém rozpočtu uložených megabajtů a stejném průměrném množství výpočtu na otázku musí pyramida se společnou šachovnicí:

* Překonat nejlepší běžně kvantizovanou pyramidu alespoň o 3 procentní body správnosti.
* Zachovat přesnost na dříve naučených oborech v toleranci jednoho bodu.
* Splnit hlavní podmínku alespoň ve čtyřech z pěti losování.

Nejlevnější kontrola je identická pyramida se standardní čtyřbitovou kvantizací.

Současně bych nepoužíval součin úspory paměti a výpočtu jako důkaz celkové ekonomické úspory.

Například čtyřnásobná úspora paměti a trojnásobná úspora výpočetních operací automaticky nevytvářejí dvanáctinásobnou úsporu ceny serverů.

⸻

## 16. Kontrola předpisu učení – které pokyny jsou příliš silné

Prošel jsem předpis se 35 pokyny.

Doporučuji rozlišovat tři druhy pravidel:

* Experimentálně ověřený výsledek.
* Převzatý vhodný výchozí postup.
* Rozhodnutí o organizaci výzkumu.

Současné označení „platí“ je někdy směšuje dohromady.

| Pokyn | Současný problém | Doporučený stav |
|---|---|---|
| U1 – fakta se do vah neučí | Úplné oddělení dosud nebylo prokázáno jako optimální. | Předběžně |
| U2 – rušit přesně pětinu příkladů | Přínos rušení doložen, optimální podíl neznámý. | Princip platí, poměr otevřený |
| U3 – oddělené měření s pamětí a bez | Správná kontrola experimentu. | Platí |
| U11 – vždy nejprve doučit a potom zhrubit | Příliš obecné pravidlo pro různé modely a postupy. | Předběžně |
| U13 – nikdy nepřidávat tabulku bez učení | Neúspěch konkrétního převodu nevyvrací všechny postupy. | Předběžně |
| U17 – všechny části se musí učit společně | Známý perspektivní postup, jeho nadřazenost pro celé ADN-R neověřena. | Předběžně |
| U21 – staré díly vždy zamknout | Zamčení může omezit pozitivní přenos nových znalostí. | Předběžně |
| U23 – nová fakta zásadně neukládat do vah | Čeká se na výsledek G4t a dlouhodobé měření. | Otevřené |
| U28 – měření skutečné spotřeby | Správný požadavek, zatím není plně realizovaný. | Platí jako pravidlo |
| U29 – nekončit, dokud křivka roste | Potřebuje předem daný maximální rozpočet a minimální významný přínos. | Platí s doplněním |
| U31 – posuzování relevance záznamů | Převzaté výsledky podporují princip. | Platí jako výchozí postup |


Zvláštní upozornění na U27 – matematiku jistoty

Tento pokyn je zatím správně veden jako otevřený. Přesto doporučuji jeho formulaci opravit už nyní.

Pokud dvě potřebná fakta mají jistotu 80 % a 90 %, společná jistota činí:

0,8 × 0,9 = 0,72

Výsledek 72 % platí za předpokladu nezávislosti obou událostí.

Pokud oba záznamy pocházejí ze stejného původního zdroje, tento předpoklad může být zcela chybný.

Stejně tak vzorec:

1-(1-p_1)(1-p_2)

počítá za nezávislosti pravděpodobnost, že nastane alespoň jedna z událostí. Nepředstavuje obecný výpočet pravděpodobnosti pravdivosti tvrzení potvrzeného dvěma zdroji.

Do ADN-R bych proto od začátku ukládal původ informací a jejich vzájemné závislosti.

Deset článků opisujících jeden původní chybný zdroj nesmí představovat deset nezávislých potvrzení.

Pro tvoji budoucí vědeckou AI je to podstatná vlastnost.

⸻

## 17. Co už existuje ve světě

Ověřil jsem také relevantní odborné práce. V některých případech již literatura pokrývá významnou část navrhovaného mechanismu.

| Oblast ADN-R | Existující práce | Co převzít |
|---|---|---|
| Oddělení interních a externích znalostí | LMLM – Pre-training Limited Memory Language Models | Předtrénování s externí faktickou pamětí a základní srovnávací modely. |
| Naučené „vím / nevím“ | Self-REF – Learning to Route LLMs with Confidence Tokens | Naučené znaky jistoty a předávání většímu modelu. |
| Růst podle příchodu nových znalostí | Lifelong Language Pretraining with Distribution-Specialized Experts | Přidávání odborníků a zachování dříve naučených schopností. |
| Stromová paměť dokumentů | RAPTOR | Víceúrovňové vyhledávání a hierarchické souhrny. |
| Dynamicky rostoucí stromová paměť | MemTree | Průběžné začleňování nových záznamů do hierarchie. |
| Váhy jako součet položek | AQLM | Aditivní vektorovou kvantizaci a optimalizaci tabulek. |
| Komprese odborných částí sítě | KBVQ-MoE | Vektorovou kvantizaci odborníků a silnější srovnávací základ. |
| Sdílené kvantizační tabulky | LO-BCQ | Blokovou kvantizaci s tabulkami a hardwarové srovnání. |


Poslední odkaz byl v dokumentaci G3b označen jako dosud neověřený. Skutečně vede na práci o blokové kvantizaci pro čtyřbitovou inferenci.

Co bych považoval za potenciálně vlastní výzkumný přínos

| Výzkumná otázka | Potenciál originality |
|---|---|
| Jak množství náhodných faktů uložených ve vahách ovlivňuje následnou schopnost odvozovat při vynuceně správných vstupech | Velmi vysoký |
| Jak externí paměť mění minimální potřebnou přesnost vah výpočetního jádra | Velmi vysoký |
| Společná naučená adresa pro výpočetního odborníka a příslušnou paměťovou buňku, které společně rostou | Vysoký |
| Organické rozhodování mezi růstem do hloubky a do šířky podle měřeného zaplnění | Vysoký |
| Globální aditivní tabulka učená od prvního kroku společně s pamětí a odborníky | Vysoký |
| Naučená jistota použitá současně pro počet aktivních odborníků a hloubku paměťového vyhledávání | Vysoký |
| Samotné používání paměti, kvantizace či pyramidy | Nízký |


Jedná se o kandidáty originality podle provedené rešerše. Světové prvenství tím potvrzené není.

⸻

## 18. Odpovědi na osm otázek oponentního balíčku

### 1. Stačí G1c k rozlišení kapacity a obtížnosti učení?

Nestačí. Je to významné zlepšení původního experimentu. Potřebuje ustálení výsledků podle C5, totožná pravidla, obrácené pořadí učení a kontrolu informační složitosti faktů při stejném počtu věcí.

### 2. Je správné zavřít jednopoložkovou šachovnici po jednom losování?

Ano pro původní konkrétní mez K2, která měla platit ve všech losováních.

Obecná hypotéza jednopoložkové kvantizace zůstává otevřená. Zachoval bych potřebné kontroly pro G3b a G16.

### 3. Jsou meze P1 až P5 dobře postavené?

Jsou vyvratitelné. Nejcennější je P4 při stejném počtu bitů. P5 má slabou kontrolu a potřebuje kvalitnější pozdní převod s dostatečným následným učením.

### 4. Jsou meze V1 až V7 dobře postavené?

Z velké části ano. Opravit zaokrouhlování, doplnit skutečné kontroly ztráty kvality, odstranit kruhovou definici lehkých a těžkých oborů a oddělit definitivní testovací data.

Výsledek společně trénované pyramidy bude nutné změřit na skutečně vnořené síti.

### 5. Lze z výsledků dvojčat dovodit příčinu?

Nelze. Lze ale potvrdit konzistentní náskok modelu s odlišným předtrénováním při učení složitějších syntetických úloh.

### 6. Lze zaplnění dílu měřit jinak než chybou?

Ano. Především konfliktem gradientů, efektivní hodností aktivací, zapomínáním a experimentálně změřeným přínosem malé dodatečné kapacity. Počet využitých kombinací tabulky sám nestačí.

### 7. Je správná oprava slepé cesty pyramidy paměti?

Ano. Původní výsledek zůstává platný pro nenaučené hierarchické tabulky. Společně trénovaná hierarchická paměť představuje jinou experimentální konfiguraci.

### 8. Jsou některé pokyny označené „platí“ příliš silně?

Ano. Především U1, U11, U13, U17, U21 a U23. U2 má potvrzený princip, nikoli optimální intenzitu rušení.

⸻

## 19. Moje doporučení pro další směr ADN-R

Po této druhé sérii bych změnil rozdělení výzkumných priorit.

| Výzkumná větev | Doporučený podíl dalšího experimentálního rozpočtu |
|---|---|
| G1c, G1d – oddělení faktů a odvozování | 30 % |
| G12 – přesnost vah × externí paměť | 25 % |
| G14, G15, G16 – společně rostoucí síť a paměť | 20 % |
| G13 – naučená pyramida | 15 % |
| G3b – aditivní šachovnice | 10 % |


Jde o moje doporučení pro rozdělení výzkumného rozpočtu, nikoli o odhad pravděpodobnosti úspěchu jednotlivých větví.

Jak bych nyní chápal cílovou architekturu

```mermaid
flowchart TD
    A["Vstupní otázka"] --> B["Naučená společná adresa"]
    B --> C["Výpočetní odborníci"]
    B --> D["Hierarchická paměť"]
    C --> E["Odvození výsledku"]
    D --> E
    E --> F{"Je výsledek dostatečně spolehlivý?"}
    F -->|Ano| G["Odpověď"]
    F -->|Chybí fakta| H["Hlubší vyhledávání"]
    H --> D
    F -->|Chybí schopnost| I["Další odborníci"]
    I --> C
    F -->|Konflikt| J["Nezávislé ověření"]
    J --> K["Ověřená oprava"]
    K --> D
    G --> L["Statistiky učení a zaplnění"]
    L --> M["Spánek a konsolidace"]
    M --> N["Růst, dělení a slučování"]
    N --> C
    N --> D
```

Toto je doporučená cílová hypotéza. Jednotlivé části mají různou úroveň experimentálního ověření.

⸻

## 20. Konečný závěr pro majitele

Máme už něco, co stojí za další peníze? Ano.

Máme průlom? Zatím ne.

Je současný stav nadějnější než při první oponentuře? Ano, především díky G1c a výsledkům dvojčat.

Nejzajímavější čísla celého dosavadního výzkumu jsou pro mě tato:

| Množství faktických objektů ve vahách | Správnost následného odvozování |
|---|---|
| 2 000 | 97,48 % |
| 5 000 | 55,33 % |
| 10 000 | 16,70 % |
| 60 000 v externí paměti | 99,58 % |


Všechna tato čísla měří konkrétní syntetický experiment při šířce sítě 64. Trénování ještě nebylo prokazatelně dokončeno.

Pokud bude tento rozdíl přetrvávat po odstranění metodických nedostatků, dostaneme se k velmi zajímavé otázce.

Kolik dnešní neuronové sítě ztrácejí ze své schopnosti učit se a odvozovat tím, že současně slouží jako rozsáhlý sklad faktických znalostí?

A pokud se následně potvrdí, že po přesunutí faktů do externí paměti lze výpočetní jádro ještě výrazněji kvantizovat, může vzniknout skutečně významná kombinovaná úspora.

Právě tuto hypotézu bych nyní postavil do centra celého ADN-R. Zbytek architektury bych rozvíjel souběžně, ale její úspěch bych měřil podle toho, jak účinně této hlavní myšlence pomáhá.
