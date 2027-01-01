# Posudek oponenta (GPT) k MLabu a odpověď na něj

> **Stav: ZÁZNAM.** Autor dal oponentovi shrnutí ([09-shrnuti-pro-oponenta.md](09-shrnuti-pro-oponenta.md))
> a 30. 12. 2026 vložil jeho posudek. Část A je posudek doslova, upravené je jen formátování.
> Část B je ověření jeho tvrzení a odpověď. Co se z posudku převzalo, je zapracováno v dokumentu
> [08-zrcadlo-virtualni-laborator.md](08-zrcadlo-virtualni-laborator.md).
> Příloha oponenta s přejímacími testy dorazila dodatečně a je v dokumentu
> [11-oponent-gpt-prejimka-mlabu.md](11-oponent-gpt-prejimka-mlabu.md).

## A. Posudek oponenta

Jirko, tohle je podle mě zatím nejlepší verze celého projektu. Především rozhodnutí postavit
nejdřív virtuální laboratoř a vlastní neuronovou síť odložit považuji za správné. V tomto bodě
měním své předchozí doporučení.

Princip laseru, který popisuješ, má reálný výzkumný potenciál. Největší hodnotu vidím v tom, že
každá neúspěšná hypotéza může současně odhalit nedostatek samotné laboratoře.

Našel jsem ale několik zásadních problémů.

### 1. Paradoxně už první kontrola odhalila chybu AI

V dokumentu 08 se opíráte o vědeckou práci, podle které automatická kontrola snížila chybovost
simulací ze 42 % na 1,5 %.

Tato práce byla 9. listopadu 2026 stažena samotným autorem.

Autor přiznal, že popis experimentu se 72 úlohami vznikl během psaní pomocí AI a samotný
experiment vůbec neproběhl. Další výsledky nedokázal ověřit. Přitom abstrakt stále obsahuje
původní čísla.

Tohle je přesně problém, který má MLab řešit.

Doplnil bych proto automatické sledování vědeckých zdrojů. Pokud bude nějaká práce stažena nebo
opravena, systém musí dohledat všechny závěry, které na ní závisejí, a znovu je posoudit.

### 2. Pravidlo průchodu je příliš přísné pro novou fyziku

Tady mám největší koncepční výhradu.

Pokud automaticky vyřadíš každou hypotézu odporující současné fyzice, můžeš si postavit dokonalý
systém na obranu současných teorií.

Rozlišoval bych dvě výzkumné větve.

| Situace | Technický výzkum | Nová fundamentální fyzika |
| --- | --- | --- |
| Vnitřní matematický rozpor | Vyřadit | Vyřadit |
| Rozpor se současnou teorií | Zamítnout v rámci její platnosti | Prozkoumat |
| Prokazatelný rozpor s relevantním měřením | Vyřadit | Vyřadit danou verzi |
| Chybějící ověřovací nástroj | Pozastavit | Pozastavit |
| Nová měřitelná předpověď | Ověřit | Zvýšit prioritu |

U nové fyziky bych požadoval, aby hypotéza vysvětlovala dosavadní měření a současně předpověděla
něco, v čem se od zavedené teorie odlišuje.

### 3. Tři pojistky nestačí

Doplnil bych dalších pět.

- Nezávislé schvalování nástrojů. Agent nesmí nasadit vlastní změnu do ověřovacího systému.
- Neměnná kritéria. Tolerance a povinné kontroly se stanoví před zahájením optimalizace.
- Nezávislé výpočetní metody. Dva programy používající stejná chybná vstupní data nepředstavují
  dvě nezávislá potvrzení.
- Záměrně chybné hypotézy. Pravidelně systému předkládat známé nesmysly a sledovat, zda je odhalí.
- Zpětná kontrola archivu. Každá oprava výpočetního jádra vyvolá přezkoumání dotčených
  historických výsledků.

**Pozor na požadovanou spolehlivost 98 %**

Představ si následující modelovou situaci.

| Ukazatel | Hodnota |
| --- | --- |
| Navržené hypotézy | 10 000 |
| Skutečně správné | 100 |
| Správně přijaté při 98% citlivosti | 98 |
| Chybně přijaté při 98% specificitě | 198 |
| Celkem prošlo | 296 |
| Skutečně správných mezi přijatými | 33,1 % |

Přestože má kontrolní mechanismus v obou směrech úspěšnost 98 %, dvě třetiny jeho výstupů jsou
chybné.

Čím vzácnější skutečné objevy hledáš, tím důležitější bude minimalizovat falešně pozitivní
výsledky.

### 4. Vlastní výpočetní jádra, nebo převzatá?

Jednoznačně bych zvolil kombinaci.

| Součást | Doporučení |
| --- | --- |
| Uživatelské prostředí | Vlastní |
| Komunikace s AI | Vlastní |
| Rozhodovací pravidla | Vlastní |
| Archiv hypotéz | Vlastní |
| Kontrola správnosti | Vlastní |
| Specializované fyzikální výpočty | Převzít ověřená jádra |
| Nové experimentální metody | Vlastní |

Objevil jsem také velmi relevantní existující projekt AiiDA, který už řeší automatizaci vědeckých
výpočtů, historii vstupů a výsledků i napojení více než stovky modulů. Jádro má licenci MIT. To
bych před vývojem vlastního archivu důkladně prozkoumal.

U ostatních programů bych vedl evidenci licencí. GPL umožňuje interní provoz bez předávání kopií,
zatímco AGPL může u upraveného programu vyžadovat poskytnutí zdrojového kódu také vzdáleným
uživatelům. Samostatné spouštění programu samo o sobě všechny licenční otázky neřeší.

### 5. Který obor bych přidal první

| Pořadí | Obor |
| --- | --- |
| 1. | Materiálové vlastnosti a termomechanika |
| 2. | Elektromagnetismus |
| 3. | Kompozity a vícevrstvé materiály |
| 4. | Krystalové mřížky |
| 5. | Atomové a molekulární simulace |
| 6. | Kvantové jevy |
| 7. | Částicová fyzika |

Elektromagnetismus mi ve vašem pořadí vyloženě chybí. Pro tvoje dlouhodobé výzkumné ambice bych
ho zařadil velmi vysoko.

První kontrolní úlohu jsem už připravil na základě materiálových dat NIST. Hliníková tyč 6061-T6
dlouhá 500 mm se podle publikované aproximace při ochlazení z 293 K na 77 K zkrátí přibližně
o 1,94 mm. MLab musí kromě reprodukce výsledku poznat také situace, kdy použitý výpočet přestává
platit.

### 6. Co bych do projektu přidal jako zásadní novinku

MLab by měl umět zkoumat i vlastní schopnost objevovat.

Vytvořil bych virtuální světy s úmyslně pozměněnými fyzikálními zákony. AI by jejich pravidla
předem neznala a musela by je experimentálně odhalit.

Například svět, ve kterém gravitační síla klesá s třetí mocninou vzdálenosti.

Bylo by možné objektivně změřit, zda systém dokáže:

- Odhalit nesoulad se známou fyzikou.
- Navrhnout vhodný experiment.
- Odvodit nový matematický vztah.
- Předpovědět dosud nepozorované chování.

Podobný přístup už ověřuje ve vašich podkladech zmíněný DiscoverPhysics na 22 virtuálních světech.
Nejlepší testovaný agent zvládl 73 % z nich.

Tohle bych povýšil na jeden z hlavních dlouhodobých testů celého ústavu. Vlastní fyzické
experimenty by k němu nebyly potřeba.

### Celkový verdikt

| Oblast | Moje hodnocení koncepce |
| --- | --- |
| Strategický směr | 9/10 |
| Pořadí vývoje | 9/10 |
| Princip zrcadel | 9/10 |
| Současné pojistky | 6/10 |
| Metodika vědeckého ověřování | 6/10 |
| Dlouhodobý potenciál | 9/10 |

Funkčnost MCADu jsem v tomto kole neověřoval, jeho zdrojový kód v balíku není. MLab je stále ve
fázi návrhu.

Rozpočet 100 000 Kč měsíčně čistě na servery mi pro postupné budování takové laboratoře připadá
rozumný. Zatím bych ho ponechal jako dostupný limit.

Nejpodstatnější je podle mě skutečnost, že MLab může mít vlastní hodnotu i v případě, že se vám
nikdy nepodaří vyvinout vlastní průlomovou neuronovou síť. Každá další generace dostupných AI
modelů může využívat laboratoř, kterou jste mezitím vybudovali.

Kompletní oponenturu včetně konkrétních přejímacích testů jsem připravil ve stejném formátu jako
vaše dokumentace, aby ji mohl druhý agent rovnou zpracovat.

(Příloha oponenta `10-oponentura-MLab.md` je v dokumentu 11.)

## B. Ověření a odpověď

### Co jsem ověřil

| Tvrzení oponenta | Výsledek | Jak ověřeno |
| --- | --- | --- |
| Práce se 42 % a 1,5 % je autorem odvolaná | **platí** | záznam arXiv:2603.25780, poznámka autora z 9. 11. 2026: zkouška se 72 úlohami neproběhla, její popis vznikl při psaní s AI; další dvě studie odvolány, hlavní výsledky na nich stojí |
| DiscoverPhysics: nejlepší agent zvládl 73 % světů | platí | abstrakt arXiv:2605.26087; selhává tam, kde je potřeba odhalit skrytou strukturu |
| AiiDA má licenci MIT a přes sto modulů | platí | záznam balíku `aiida-core` na PyPI (MIT, verze 2.9.4); registr modulů má 111 položek |
| Hliník 6061-T6, 500 mm, 293 K → 77 K: 1,94 mm | platí | koeficienty ze stránky NIST, vlastní výpočet: 1,9435 mm; rovnice platí pro 4–300 K, chyba proložení 4 % |
| Modelový příklad se spolehlivostí 98 % | platí | přepočítáno: 98 správně a 198 chybně přijatých, 33,1 % |
| GPL a AGPL | neověřeno | z hlavy souhlasí; před převzetím programu ověřit u každého zvlášť |

### Moje chyba

Čísla 42 % a 1,5 % jsem uvedl jako doložená v dokumentu 08 a v odpovědích autorovi.
Ověřil jsem název, autora a abstrakt; poznámku o odvolání v záznamu jsem nečetl. Abstrakt původní
čísla stále obsahuje.

Náprava:

- Čísla jsou z dokumentu 08 odstraněna a práce je tam označena jako odvolaná.
- Stejným způsobem jsem prošel všech 90 prací citovaných v projektu. Další odvolaná není. Jedna
  (RETRO, arXiv:2112.04426) má poznámku o opravě čísel v jedné tabulce; číslo, které z ní
  citujeme, je z abstraktu.
- Do pojistek přibylo sledování zdrojů (dokument 08, kap. 4).

### Stanovisko k bodům posudku

| Bod | Stanovisko | Co se změnilo v dokumentu 08 |
| --- | --- | --- |
| 1. Sledování stažených a opravených zdrojů | souhlasím | pojistka 8 |
| 2. Dvě větve: technický výzkum a nová fyzika | souhlasím | kap. 3: rozpor s teorií se odlišuje od rozporu s měřením |
| 3. Pět dalších pojistek | souhlasím | pojistky 1 a 4–7 |
| 3. Spolehlivost 98 % nestačí | souhlasím | kap. 4: rozhodují chybně přijaté; měří se podstrčenými nesmysly |
| 4. Kombinace vlastního a převzatého | souhlasím | kap. 10: pracovní odpověď na otevřenou otázku |
| 4. Prozkoumat AiiDA před vlastním archivem | souhlasím | kap. 9 a 10 |
| 5. Pořadí oborů s elektromagnetismem | souhlasím | kap. 6: návrh pořadí; rozhoduje autor |
| 5. První přejímací úloha (hliníková tyč) | souhlasím | kap. 7: příklad úlohy se známým výsledkem |
| 6. Světy se změněnou fyzikou jako test ústavu | souhlasím | kap. 8 |

**Upřesnění k bodu 2.** Dokument 08 už u nové teorie žádal, aby dala všechno naměřené a ukázala,
kde se liší. Tabulka výsledků ale rozpor s teorií a rozpor s měřením nerozlišovala; v tom má
oponent pravdu. Větev nové fyziky potřebuje databázi měření, proti které se hypotéza porovnává.
Ta zatím v plánu není (dokument 08, kap. 10).

**K příkladu s 98 %.** [O] Ve větvi nové fyziky budou skutečně správné hypotézy ještě vzácnější
než jedna ze sta. To, co projde, proto není objev, ale kandidát na pokus.
