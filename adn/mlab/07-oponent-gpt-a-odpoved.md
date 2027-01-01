# Druhý oponent (GPT) a odpověď na něj

> **Stav: ZÁZNAM.** Co se od posudku rozhodlo: vlastní hodnoticí model a verze 0 jsou odložené,
> oponentovo rozdělení rozpočtu a jeho první zkouška nejsou platný plán. Prvním krokem je
> dokončení MCADu a nad ním MLab ([08-zrcadlo-virtualni-laborator.md](08-zrcadlo-virtualni-laborator.md)).

> Autor dal celý projekt (dokumenty 00–06 a skripty) k posouzení GPT a 30. 12. 2026 vložil jeho
> posudek. Část A je posudek doslova, upravené je jen formátování. Část B je moje odpověď.
> **Žádný experiment v tomto projektu neproběhl**; oponent uvádí vlastní kontrolní výpočet.

## A. Posudek oponenta

Jirko, po přečtení celého projektu bych ho rozhodně nezahazoval. Ale změnil bych těžiště výzkumu.

Podle mě ses během vymýšlení nové neuronové sítě dostal k mnohem zajímavější myšlence, kterou je
vlastní autonomní výzkumný systém.

### 1. Jak hodnotím jednotlivé části

| Myšlenka | Moje hodnocení | Potenciál |
| --- | --- | --- |
| Původní koule se směrovými vahami | 3/10 | Nízký |
| Dynamické směrování ADN | 5/10 | Omezený |
| Opakované průchody stejnou sítí | 8/10 | Vysoký |
| Znalosti uložené mimo neuronovou síť | 9/10 | Velmi vysoký |
| Nástěnka s různými hypotézami | 8/10 | Vysoký |
| Vlastní model hodnotící hypotézy | 9/10 | Velmi vysoký |
| Autonomní výzkumný ústav | 9/10 | Dlouhodobě mimořádný |

Hodnocení vyjadřuje můj názor na výzkumný potenciál, nikoliv pravděpodobnost úspěchu.

### 2. V čem nesouhlasím s oponenturou

Oponentura je celkově kvalitní. V několika závěrech je ale příliš kategorická.

**Komprese neuronové sítě**

Ověřil jsem přiložené matematické výpočty. Sedí. Také jsem dohledal zmiňovanou práci IntBMoE,
která skutečně používá velmi podobný mechanismus.

Nesouhlasím ovšem s definitivním závěrem o nemožnosti dramatického zmenšení modelu.

Citovaná studie o dvou bitech na parametr měří schopnost ukládat faktické znalosti. Nedokazuje
obecný limit schopnosti přemýšlet, odvozovat a řešit problémy.

A právě tady má tvoje myšlenka smysl. Pokud přesuneš znalosti mimo síť, můžeš větší část její
kapacity věnovat práci s informacemi.

Studie Ouro skutečně ukázala, že modely se smyčkou o velikosti 1,4 a 2,6 miliardy parametrů
dokážou v mnoha testech konkurovat modelům se 4 a 8 miliardami parametrů.

Stonásobné zmenšení obecného modelu bych neočekával. U specializovaných schopností bych ale žádný
univerzální strop předem nestanovoval.

### 3. Našel jsem zásadní problém v současném experimentu V0

Udělal jsem vlastní kontrolní experiment podle generátoru dat v přiloženém Pythonu.

Vygeneroval jsem 100 000 hypotéz, mezi kterými bylo přibližně 10 % pravdivých. Potom jsem vybíral
nejlepších 5 % podle jednoduchých pravidel.

Bez neuronové sítě a bez jakéhokoliv trénování.

| Metoda výběru | Podíl pravdivých ve výběru |
| --- | --- |
| Náhodný výběr – očekávání | 10 % |
| Prosté hlasování pěti zdrojů | 99,72 % |
| Hlasování po odstranění opisujícího zdroje | 99,88 % |
| Moje obtížnější varianta s věrohodnějšími chybnými odpověďmi | 97,48 % |

Z 5 000 vybraných hypotéz jich bylo v nejlepším případě 4 994 správných.

(Příloha oponenta: `ADN_kontrola_V0.py` — v tomto repozitáři není.)

Použil jsem nezávislou implementaci generátoru v NumPy. Samotnou síť V0 jsem netrénoval.

Současná úloha je příliš jednoduchá na to, aby prokázala výhodu tvého hodnotitele. I kdyby síť
dosáhla 99,9 %, prakticky nic by to nedokazovalo o schopnosti objevovat novou fyziku.

Navíc jsem v kódu našel dva další problémy.

- Zastavovací mechanismus nejprve provede všechny průchody a teprve následně vybere výsledek.
  Zatím tedy reálně nešetří výpočet.
- Nástěnka zpracovává pět informačních zdrojů. Ještě nepracuje s konkurenčními hypotézami, které
  by sama vytvářela a postupně rozvíjela.

### 4. Největší nebezpečí celého projektu

Představ si, že systém dostane v roce 1900 za úkol vyhodnotit hypotézu speciální relativity.

Pokud hodnotitel upřednostňuje souhlas s existující literaturou, pravděpodobně bude zvýhodňovat
tehdejší zavedené představy.

A právě takový systém může systematicky vyřazovat vlastní nejzajímavější objevy.

Proto bych hodnotil každou hypotézu v šesti samostatných kategoriích.

| Kritérium | Co má hodnotitel posuzovat |
| --- | --- |
| Pravděpodobnost | Nakolik odpovídá dostupným důkazům |
| Novost | Nakolik se liší od známých řešení |
| Vnitřní konzistence | Zda matematicky a logicky drží pohromadě |
| Ověřitelnost | Zda existuje rozhodující experiment |
| Potenciální přínos | Co získáme, pokud se potvrdí |
| Informační hodnota | Co se naučíme, i když se vyvrátí |

Hypotéza s pravděpodobností 2 % může mít pro výzkumný ústav větší hodnotu než hypotéza
s pravděpodobností 95 %.

Tohle bych považoval za jeden z hlavních principů celého projektu.

### 5. Jak bych postavil tvůj výzkumný ústav

```mermaid
flowchart TD
    A["Vědecká literatura a vlastní měření"] --> B["Znalostní databáze"]
    B --> C["Generátor hypotéz"]
    C --> D["Nástěnka hypotéz"]
    D --> E["Nezávislí kritici"]
    E --> F["Vlastní hodnoticí model"]
    F --> G["Matematika a simulace"]
    F --> H["MNcad a konstrukce"]
    G --> I["Výběr experimentů"]
    H --> I
    I --> J["Fyzický experiment"]
    J --> K["Archiv výsledků a chyb"]
    K --> B
    K --> L["Zdokonalování hodnotitele"]
    L --> F
```

Velké existující modely bych využíval pro generování myšlenek, rešerše a oponenturu. Vlastní
neuronovou síť bych soustředil na hodnocení a výběr dalších experimentů.

Podobný princip iterativního hledání s automatickým ověřováním již přinesl skutečné objevy
v projektu AlphaEvolve od Googlu.

### 6. Pozor na rozpočet

V dokumentu 05 jsem našel poměrně zásadní podhodnocení výpočetní náročnosti.

U modelu Ouro autor odhaduje trénink na 43 000 hodin H100. Výpočet ale nezohledňuje opakované
průchody sítí. Původní studie uvádí při trénování nejprve osm a následně čtyři průchody.

Při jednoduchém přepočtu metodikou z dokumentu po započtení těchto průchodů vychází přibližně
240 000 hodin H100. Jde o hrubý odhad, skutečnou rychlost musí určit měření.

Rozpočet 100 000 Kč měsíčně bych proto rozdělil jinak.

| Oblast | Měsíční rozpočet |
| --- | --- |
| Trénování vlastního hodnotitele | 25 000 Kč |
| Provoz velkých modelů a API | 15 000 Kč |
| Databáze a zpracování literatury | 10 000 Kč |
| Simulace a výpočty | 15 000 Kč |
| Fyzické experimenty | 25 000 Kč |
| Rezerva | 10 000 Kč |
| Celkem | 100 000 Kč |

Tohle je můj návrh cílového rozpočtu. První měsíc bych utratil maximálně 10–20 tisíc za ověření
principu.

### 7. Jakou bych zvolil první výzkumnou oblast

Začal bych materiálovým výzkumem, mechanikou a elektromagnetismem.

Máš oproti běžnému člověku zabývajícímu se AI několik významných výhod.

- Vlastní strojírenské zázemí.
- Třináct let zkušeností s výrobou.
- Možnost nechat relativně levně vyrobit experimentální zařízení.
- Vlastní MNcad.
- Možnost financovat dlouhodobý výzkum nezávisle na grantech.

První konkrétní zkoušku bych postavil na optimalizaci geometrie obráběného dílu při zachování
tuhosti, pevnosti a vyrobitelnosti. Systém by musel při stejném počtu simulací překonat klasický
optimalizační algoritmus. Nejlepší návrhy bych následně fyzicky vyrobil a změřil.

Pokročilou fyziku včetně antigravitace bych ponechal jako samostatnou experimentální větev
s omezeným rozpočtem.

### 8. Co od toho realisticky očekávám za pět let

Při investici 6–12 milionů Kč můžeš podle mého názoru vybudovat velmi zajímavou soukromou
výzkumnou infrastrukturu.

| Výsledek | Můj odhad dosažitelnosti |
| --- | --- |
| Autonomní systém zpracovávající vědeckou literaturu | Velmi vysoká |
| Vlastní specializovaná neuronová síť | Velmi vysoká |
| Automatické navrhování a vyhodnocování simulací | Vysoká |
| Vlastní databáze unikátních experimentálních výsledků | Vysoká |
| Nové průmyslově využitelné technické řešení | Reálná |
| Patentovatelný objev | Reálná, nejistá |
| Překonání špičkových obecných AI modelů | Velmi nízká |
| Objev nové fundamentální fyziky | Extrémně nízká |

### Můj konečný verdikt

Do tohoto projektu bych na tvém místě šel.

Původní ADN bych ponechal jako vedlejší výzkumnou větev. Hlavní investici bych směřoval do
vlastního hodnotitele, experimentální infrastruktury a dlouhodobé paměti systému.

Za mimořádně zajímavou považuji tvoji představu, že by takový výzkumný ústav mohl fungovat i po
tvé smrti.

Každý rok by mohl získávat další znalosti, uchovávat i neúspěšné experimenty, zdokonalovat
metodiku a využívat novější generace AI.

Za dvacet let mohou mít největší hodnotu právě desetitisíce ověřených vlastních výsledků, které
nikdo jiný nemá. Samotné dnešní neuronové sítě budou tou dobou pravděpodobně dávno zastaralé.

Budoval bych instituci, která se umí učit z reality. To je podle mě nejsilnější myšlenka celého
projektu.

## B. Odpověď

S posudkem ve většině souhlasím. Ve dvou věcech má oponent pravdu proti mně, v jedné bych ho
upřesnil.

| Bod oponenta | Stanovisko | Poznámka |
| --- | --- | --- |
| Těžiště přesunout z nové sítě na výzkumný systém a hodnotitele | souhlasím | stejný závěr jako v dokumentech 04 a 06 |
| Dva bity na parametr jsou strop znalostí, ne uvažování | souhlasím | oponentura (01) vylučuje řádové zmenšení obecného jazykového modelu; u úzké schopnosti strop nestanovuji ani já (03, 04) |
| Ouro konkuruje modelům se 4 a 8 mld. parametrů | neověřeno | abstrakt uvádí „až 12 mld.“; čísla 4 a 8 jsem v práci nehledal |
| Úloha V0 je příliš lehká | souhlasím, přepočítáno | vlastní kontrola bez sítě: 99,5 % při pěti zdrojích, 99,9 % bez opisujícího zdroje |
| Zastavení ve V0 výpočet nešetří, jen měří | souhlasím | kód spočítá všechny průchody a zpětně určí, kde by se zastavilo |
| Nástěnka ve V0 drží zdroje, ne soupeřící hypotézy | souhlasím | |
| Hodnotit v šesti samostatných kritériích | souhlasím | viz upřesnění níže |
| Stavba ústavu | souhlasím | shoduje se s dokumentem 04, kap. 5–7 |
| Odhad výpočtu pro Ouro je podhodnocený | souhlasím, moje chyba | ověřeno: Ouro používá 4 průchody; opraveno v dokumentu 05 |
| Rozpočet má zahrnout simulace a fyzické pokusy | souhlasím | moje rozdělení (05, kap. 6) dělilo jen výpočetní výkon |
| První oblast: materiály a mechanika; první zkouška na obráběném dílu | souhlasím | porazit klasický optimalizační algoritmus při stejném počtu simulací je tvrdé a poctivé měřítko |
| Výhled na pět let | souhlasím | shoduje se s mými odhady |

**Důsledek pro V0.** V této podobě ji nemá smysl spouštět: úlohu vyřeší několik řádků pravidel.
Autor poté rozhodl, že vlastní model je odložen, dokud není zrcadlo; verze 0 se proto nespouští
ani neupravuje.

**Upřesnění k relativitě.** [z hlavy] Speciální relativita v roce 1905 nebyla hypotéza proti
důkazům. Seděla na existující měření a rovnice lépe než tehdejší převládající výklad. Poučení
proto není „dávat šanci nepravděpodobnému“, ale: hodnotitel má vážit důkazy a vnitřní konzistenci,
ne shodu s převládajícím názorem. To je i důvod, proč štítek „později citováno“ nestačí
(dokument 06, kap. 4).

**K hodnotě hypotéz s malou pravděpodobností.** Platí jako pravidlo pro sestavení celého balíku
pokusů. Při jednom pokusu týdně ale balík samých dvouprocentních hypotéz dá zhruba jeden zásah
ročně; rozumné je míchat jisté a odvážné. [O]
