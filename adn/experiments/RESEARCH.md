# ADN · 31. 12. 2026

## R19 · kontrola oponentury, krok 0

**Na krátkých zprávách pomohla paměť předpovídat text. Úsporu provozních nákladů ani obecnou kompresi modelu jsme neprokázali.** [Měření a omezení](r19/README.md) · [Karta ADN-R](ADN-R.md) · [Návrh testu](r19/PLAN.md)

Od R12 jsme pod společným označením smíchali predikci textu, ukládání klíčů, vyhledávání a ručně omezené zpracování příběhů. Úspěch v jedné disciplíně nedokládá pokrok v jiné. Dřívější odhady „ekvivalentu 140 miliard parametrů“ a obecného násobku komprese bereme zpět. Pro ně v měřeních nejsou podklady.

Při vyřazení shod od 32 bajtů mělo jádro 124 mil. s pamětí o 1,99 % nižší BPB než jádro 774 mil. bez paměti. Při vyřazení shod už od 24 bajtů mělo o 1,07 % vyšší BPB a rozdíl je nejistý. [Citlivost](r19/results/overlap.csv) ukazuje, proč je rozhodující kontrola s doučením na stejném textu. R18 v první úloze vybírá třináct nastavení ručně navrženého interpretu. Jeho výsledek nedokládá samostatné porozumění větám. Původní architekturu s naučenými pravidly a jádrem volaným jen pro neznámé případy zatím žádné z těchto měření neověřilo.

## Archiv rozhodnutí do R18

Následující pokyny zachycují stav jednotlivých kol v době běhu. Další postup se řídí [kartou výzkumu](ADN-R.md). Dříve otevřené možnosti zůstávají dohledatelné.

**Pracovní pravidlo od R07.** Všechny větve zůstávají otevřené. Dřívější doporučení zúžit výběr mají historickou platnost. Nové běhy přidáváme po jednotlivých otázkách. Otevřená větev nemusí mít v každém kole nový trénink. Rozdíl do jednoho procentního bodu sám o sobě nestačí k vyřazení.

## R18 · adresovatelný rastr jako výpočetní jádro

[Protokol a kontroly](r18/README.md). Učená pravidla v rastru vyřešila všech 6 000 strukturovaných otázek o pohybu, stejně jako ruční simulátor. Druhý pokus se naučil směry šíření z výsledných odpovědí. Omezením jsou ruční převod vět, knihovna operací a v druhém pokusu předem známý typ úlohy. Další krok je společné směrování podle otázky.

## R17 · kontrola přínosu pro otázky a odpovědi

[Audit a výsledky](r17/README.md). V R16 byl výsledek 6,53 % ze samostatného čteče bez pyramidy. Porovnání stejných 500 otázek zvedlo přesnost z 8,6 % na 46,8 % výměnou čteče za předtrénovaný DistilBERT s delší odpovědí. R16 v roli řadiče pro výběr odstavců zaostal za logistickou regresí. Úspora ceny běhu jazykového modelu dosud nebyla prokázána.

## R16 · růst ve spánku

[Experimenty a omezení](r16/README.md). Další patro pod přetíženými buňkami zlepšilo vybavení náhodných klíčů proti stejně velkému náhodnému větvení. Archivace nenavštěvovaných potomků snížila velikost aktivních polí o 21,3 %. Obnova bez tréninku zachovala všechny předchozí predikce. Při přeučování pouze na současné podmnožině se staré odpovědi zhoršují. Přesná tabulka zůstává pro toto ukládání menší a přesnější. Změny struktury směrovat do spánku nebo tréninku.

## R15 · opakování a meze paměti

[Protokol a reprodukce](r15/README.md). U zpráv vede 1 024 listů i po rozšíření textu. Ve zvláštním prototypu s pevnými enkodéry obnovilo promíchané opakování původní úlohy, ale zpětné vybavení 1 048 576 nových náhodných přiřazení zůstalo na 5,95 %. Nová kontrola s přesným klíčem dosáhla 100 % za cenu dalších 9 MiB pro uložené dvojice. Další test má učit výběr klíče ze skutečné otázky a měřit chybné shody i odmítnutí. Rozlišovat obnovení výkonu, uchování všech údajů a zachování parametrů. Plynulé psaní zůstává nevyřešené.

## Rozhodnutí po R14

[Všechny tři větve](r14/README.md) zůstávají otevřené. Doporučená kombinace A+C byla na krátkém textu při prakticky stejné kvalitě rychlejší než A+B, ale pomalejší než samotný Micro 8. B ponechat pro volitelnou aktivaci. C vyžaduje kontrolu s totožným množstvím dat a delší historií. Rozhodnutí o zúžení zůstává otevřené.

## Rozhodnutí po R13

[Společný rastr, pyramida a růst](r13/README.md). Primární směr je zrychlení společného základu s řídkými opravami. Vedlejší experimenty jsou selektivní aktivace 2×2 a konsolidace lokálních výjimek podle přínosu. Četnostní růst sám o sobě nepřinesl praktické zlepšení.

## Rozhodnutí po R12

[Tematické rastry a jejich kombinace](r12/README.md). Ověřeno zlepšení BPB při průběžném výběru více oblastí. Menší paměť procesu vykoupena přesuny dat a zpomalením. Dalším cílem je držet společné stavy jen jednou a ukládat oborové odchylky. Kontrolou musí být i společný model s delší historií.

## Rozhodnutí po R11

[Hardware a náklady ADN-R](r11/README.md). Pro rychlost serve 4, pro minimum RAM micro 4, pro bezeztrátové uložení micro 1. Dvojnásobná úspora RAM vůči původnímu rastru potvrzena. Dvojnásobná rychlost proti optimalizované četnostní kontrole nepotvrzena. Měřit cenu za správně dokončenou úlohu včetně případů předaných většímu modelu.

## Rozhodnutí po R10

[ADN-R a naměřená data](r10/README.md). Přenos stavu urychlil četnostní model. Zlepšení BPB o 0,81 % s třídami znaků nedosáhlo prahu 1 %. V syntetických cestách pomohla odvozená pravidla, přepis paměti ale ničil platné výjimky. Další test má rozlišit šum od opakovaných výjimek při pevném paměťovém limitu. Dřívější větve zůstávají otevřené.

## Rozhodnutí po R09

[První autoregresivní jazykové srovnání](r09/README.md) nesplnilo kritérium přínosu směrování ani komprese. V tomto rozpočtu dále nezvětšovat ADN. Nejdříve ověřit na více textu a delším tréninku běžný Transformer proti četnostní kontrole a proti menšímu Transformeru. Další srovnání ADN dává smysl po průkazu skutečného přínosu větší kontrolní sítě. Přenos jednoduchých paměťových korekcí z klasifikace zhoršil BPB. Předchozí větve zůstávají zaznamenány.

## Změna po R08

Výběr se týká priorit dalšího měření. Varianty, které dělí desetiny bodu, zůstávají dostupné. [Výsledky R08](r08/README.md) · [Plán porovnání](r08/PLAN.md) · [Metoda](r08/METHODS.md).

- Při velké paměti se pět variant vešlo do rozpětí 0,094 bodu. [Párové srovnání](r08/selection_pairs.csv). Pro stálé úlohy začít bez směrového adaptéru, D16 jako referenci. D64, náhodný růst a čtyři aktivní směry ponechat v kontrolní sadě. Vedle větší externí paměti zachovat rychlou korekci pro nízkou latenci.
- Hlavní společný experiment pro R09 má porovnat pevné spoje, potvrzení kandidátů jen na začátku a průběžné potvrzování při skutečné změně vztahů. Udržet stejný počet výměn při porovnání dvou různých pravidel výběru. Zachovat kontrolu bez směrování a běžnou paralelní větev.
- Paměť rozdělit na velikost vzorku pro konsolidaci a velikost banky při odpovědi. Měřit i samotné vyhledávání, rychlou korekci, obě části a volbu podle úlohy. Prověřit přínos pod stejným limitem bajtů a při omezené latenci. Zahrnout režim bez ID úlohy i cenu získání ID.
- Nezávislé ověření musí oddělit výběr na validaci od testování na novém zdroji. U rychlých změn přidat skóre mezi spánky, vzácné návraty starých pravidel a chybné vzpomínky. Cíl je zjistit, kdy má cenu adaptovat samotné spoje vedle externí paměti.
- Další specializace směrování, dlouhé vnitřní průchody, jazyk a hardware zůstávají otevřené. R08 je klasifikace se známou úlohou. Nepoužívat skóre jako důkaz obecné komprese jazykového modelu.

## Historické pokyny po R07

1. [Předchozí experiment R07](r07/README.md) a [párové intervaly](r07/intervals.csv). Odlišit výkon před konsolidací, zlepšení během ní a konečnou přesnost.
2. [Rejstřík 44 konfigurací R05](r05/BRANCHES.md), [R06 včetně všech ramen](r06/summary.csv), [kontroly specialistů](r06/letter_summary.csv). V R07 zachovány také varianty bez adaptéru, malé, husté, sdílené, lokální, náhodné, s různým počtem směrů a s přepojováním podle četnosti nebo přínosu.
3. Pro další sérii založit vlastní složku, zachovat předchozí CSV. Zapsat předem primární dvojice, semena, dělení dat, délku tréninku a rozpočty. Dodatečné kontroly označit. Po běhu doplnit odkazy, stav hypotéz, výjimky a další krok v tomto souboru.

## Historie

| Kolo | Co uchovat |
|---|---|
| [R01](r01/README.md) | Opakovaně použitelný blok, tabulková kontrola a přístup ke stejným faktům. |
| [R02](r02/README.md) | Převod dočasných vazeb na trvalé, četnost a přínos. Jednorázový výběr je silná kontrola. |
| [R03](r03/README.md) | Výběr kandidátů při velkém počtu možných hran. Rozlišovat strukturovaná a rozptýlená data. |
| [R04](r04/README.md) | Společný trénink pěti úloh, přenos, měření po vyřazení nových spojů. |
| [R05](r05/README.md) | Postupné učení, konfliktní pravidla, opakování a oddělené výstupy pro známý kontext. |
| [R06](r06/README.md) | D a k, kontrola běžnou větví, samostatní specialisté a limity komprese. |
| [R07](r07/README.md) | Šířka a přepojování, stáří a četnost opakování, krátké a dlouhé uložení, automatická volba paměti. |
| [R08](r08/README.md) | Kombinace konektivity, směrování, konsolidace, rychlých vah, vyhledávání a výběru podle úlohy. |
| [R09](r09/README.md) | Predikce bajtů a četnostní kontrola. |
| [R10](r10/README.md) | Tabulka kontextů, syntetická pravidla a jejich výjimky. |
| [R11](r11/README.md) | Formáty bajtové tabulky, cena vyhledání a generování. |
| [R12](r12/README.md) | Tematické rozdělení a výběr více oblastí. |
| [R13](r13/README.md) | Kopírování, pyramida a růst. |
| [R14](r14/README.md) | Latence a kvalita tří rozšíření. [Sjednocení na 64 pozicích](r19/results/aligned.csv). |
| [R15](r15/README.md) | Opakování, počet přiřazení a přesná kontrola. |
| [R16](r16/README.md) | Změny stromu mimo vyřizování dotazu a samostatný čteč. |
| [R17](r17/README.md) | Oddělení čtení od vyhledání odstavce. |
| [R18](r18/README.md) | Symbolický interpret a šíření po grafu s předem zvolenými operacemi. |
| [R19, krok 0](r19/README.md) | Reprodukce tabulek oponentury a kontrola vlivu překryvu. |

## Archiv otázek pro R10+

| ID | Větev a dosavadní zjištění | Další test |
|---|---|---|
| 01 | Směrování. U malého specialisty na písmena pomáhá proti konstantnímu výběru. | D 0, 4, 8, 16, 32, 64, k 1, 2, 4, kontrola stejně velkou GELU větví, šířky 32 až 448. Měřit obsazenost i funkční odlišnost. |
| 02 | Automatický růst a slučování směrů. Optimální poměr D k počtu vah není znám. | Dělit jen přetížené směry, slučovat podle podobnosti výstupů, srovnat se stejnou konečnou kapacitou od začátku. |
| 03 | Pevná, rostoucí, lokální a náhodná maska. | Křížit šířku, hustotu, počet relevantních vstupů a tréninkový čas. Přidat stejně drahou jednorázovou volbu masky. |
| 04 | Kandidáti na hranách a trvalé spoje. R07 testuje opakované nominace. | Přenést potvrzování do reziduální sítě. Měřit dobu přežití, užitek, návrat vzácných znalostí, odstranění nových spojů a cenu hledání. |
| 05 | Paměť podle stáří. Prospěšné je míšení více stáří. | Nezávisle měnit stáří, frekvenci, zapomínání, počty unikátních vzorků i délku konsolidace. Prověřit dlouhé proudy bez ID úlohy. |
| 06 | Nástěnka 1–3 cykly, rychlé váhy a potvrzované zápisy. | Společně při stejném počtu bajtů a čtení, měřit i TTL 4, 8, 16. Oddělit dočasný pracovní stav od externích faktů. |
| 07 | Výběr paměti podle čerstvé chyby. | Zopakovat na nezávislém proudu, volit zvlášť pro každý klíč, porovnat s jednou dobře vyladěnou strategií. |
| 08 | Opakovaný latentní výpočet. Počet opakování učení jej nenahrazuje. | 1, 2, 4, 8, 16, 32 průchodů, adaptivní zastavení, kontrola stejně drahou hlubší sítí, detekce cyklů. |
| 09 | Komprese specialistů. Velký poměr dvou modelů nevypovídá o minimální nutné velikosti. | Hledat nejmenší běžný model pro pevný práh kvality na nových datech. Započítat masky, slovník, RAM a veškeré moduly. |
| 10 | Jazykové rozhraní a latentní jádro zůstávají neověřené. | Porovnat totožné problémy jako strukturovaný vstup a volný text. Započítat obě jazyková rozhraní. Přidat malý autoregresivní Transformer. |
| 11 | Provoz na CPU, GPU, RAM, SSD. | Měřit latenci, propustnost, přesuny dat, špičku paměti a energii. Samotné nulové váhy výkon nezaručují. |
| 12 | Sdílené a oddělené hlavy, kompaktní slovník, specialisté a společný model. | Konfliktní pravidla s ID, bez ID a s chybným ID, stejný slovník a zdroje, porovnání na nejhorší úloze. |

## Jak číst důkazy

Nesčítat přesnosti z odlišných úloh, nenásobit poměry komprese. Rozlišit naměřenou shodu, jednostranné splnění cíle a nerozhodnutý výsledek. Vedle průměru uvádět dílčí propady. Před potvrzovacím testem uzamknout nová data. Znovupoužitá testovací sada je průzkumná. Po každém kole doplnit záznam i kartu ADN-R.
