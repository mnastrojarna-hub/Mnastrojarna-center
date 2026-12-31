# R19 · Podmínky pro dlouhé dokumenty

**Stav k 31. 12. 2026** · [Krok 0](README.md) opakuje staré měření na AG News. Níže je návrh potvrzovacího pokusu. Žádné skóre z AG News se do něj nezapočítá.

## Otázka a mez úspěchu

Dokáže malé předtrénované jádro s tabulkou četností pokračovat v dosud neviděném textu tak dobře jako nejméně čtyřikrát větší jádro bez tabulky? Kolik z přínosu zbude, když má malé jádro příležitost naučit se stejný text do vah?

Podmínky vycházejí z [oponentury, § 9.2](https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/8ddab2980a205bed2ae44fb4af79b0637885012c/adn/docs/12-oponentura-adn-r-r01-r18.md). Protokol níže zpřesňuje význam „poloviny zisku“, výběr dvojice a rozhodování s nejistotou. Jde o návrh pro výzkum. O rozpočtu serverů rozhoduje až měření nákladů.

## Před spuštěním

1. Vybrat jednu rodinu se společným tokenizérem, alespoň čtyřmi předtrénovanými velikostmi a rozpětím alespoň 10×. Primární dvojici zvolit před čtením skóre podle počtu skutečných parametrů. Malé jádro bude druhé nejmenší, velké bude nejmenší z porovnávaných jader s alespoň 4× tolika parametry. Pokud žádné nevyhoví, zvolit jinou sestavu před měřením. Ostatní dvojice slouží jen k popisu.
2. Dvě samostatné domény s časem vydání, například technické zprávy a veřejné projevy. Nejstarší dokumenty do paměti, další na ladění, nejnovější na test. Dělit po celých dokumentech, oddělit verze a kopie téže předlohy. Do protokolu uložit časové hranice, kontrolní součty, počet dokumentů a zdroje před otevřením testu.
3. Pro hlavní metriku předem zvolit úseky 1 024 bajtů s přibližně 512 bajty kontextu. Hranice posunout dovnitř na celé znaky UTF-8. Kontext a pokračování kódovat odděleně, ověřit zpětný převod na stejné bajty. Skórovat pouze celé cílové tokeny. Kratší a delší úseky 512 a 2 048 bajtů vykázat zvlášť. Zabránit překrývání hodnocených úseků v dokumentu.
4. Nový úsek nemá s textem paměti společnou žádnou souvislou posloupnost 32 bajtů, včetně kontextu. Kontrola musí prohledat všechny pozice uvnitř dokumentů. Vyhodnotit i zbytek a zveřejnit velikost každé skupiny. Pro popis citlivosti zopakovat filtr na stejných predikcích také s mezemi 8, 16, 24, 48 a 64 bajtů. Rozhodnutí vychází pouze z hranice 32 bajtů. Pro každou doménu určit potřebný počet dokumentů podle rozptylu z validace. Při nedostatku nového textu se výsledek vede jako nerozhodnutý.
5. Před testem uložit do samostatného commitu revize modelů, dat i kódu, způsob výběru oken, počet tokenů, nastavení doučení, seedy, rozpočet ladění, přesnost výpočtů, stroj a měřicí skript. Porovnat všechny varianty v jediném uzamčeném běhu. Výsledky testu nesmějí změnit tato nastavení.

## Kontroly

Pro každou velikost měřit původní jádro, původní + tabulku, doučené jádro, doučené + tabulku. Přidat samotnou tabulku. Doučení vidí stejné dokumenty jako tabulka. Použít stejnou sadu seedů pro doučení a pro obě vyhodnocení téhož checkpointu. Velké jádro také dostane vlastní variantu s tabulkou i s doučením.

První tabulka počítá četnosti na 0–3 předchozích tokenech. Váhy směsi zvolit jen na validaci. U tokenizéru s více než 65 536 symboly změnit uložení klíčů, aby nedocházelo ke kolizím. Před testem ověřit shodu na malém slovníkovém příkladu. Při predikci se paměť nemění.

## Jedno rozhodnutí

Metrika BPB je součet záporných dvojkových logaritmů pravděpodobnosti správných pokračování dělený skutečným počtem hodnocených bajtů. Nižší hodnota je lepší. Označme na novém textu každé domény

| Symbol | BPB varianty |
|---|---|
| S | malé jádro |
| M | malé jádro s tabulkou |
| T | malé jádro doučené na datech tabulky |
| U | stejné doučené jádro s tabulkou |
| L | velké jádro bez tabulky |

Pokus uspěje, jen pokud v **každé** doméně současně platí

- `S − M > 0`. Přidání paměti pomáhá.
- `L − M ≥ 0`. Menší sestava dosahuje přinejmenším kvality velké bez přístupu k paměti. Toleranci volím konzervativně nulovou.
- `(T − M) − 0,5 × (S − M) ≥ 0`. I proti doučení musí zbýt aspoň polovina původního zisku. Při S = 1,50 a M = 1,30 je hranicí T = 1,40. Hodnota T = 1,35 už podmínku nesplní.

Doplňkově ukázat `T − U`, tedy kolik přidá tabulka k již doučenému jádru, a srovnání s velkým doučeným jádrem i s velkým jádrem s tabulkou. U každé konfigurace uvést také výsledek s přístupem obou stran ke stejným datům. Počet parametrů vždy vychází z reálných checkpointů. Mezi velikostmi se neinterpoluje.

Párový bootstrap po dokumentech, 10 000 výběrů, seed 1901. V každém výběru zachovat všechny metody a všechna okna dokumentu pohromadě, znovu spočítat poměry součtů a kontrasty. U doučení zprůměrovat předem určené seedy a zveřejnit výsledky jednotlivě. Pro úspěch musí spodní mez 95% intervalu každého kontrastu splnit svou nerovnost. Pokud horní mez některého kontrastu leží pod požadovanou hranicí, hypotéza v daném nastavení neobstála. Interval přes hranici znamená nedostatečný důkaz. Výsledek bez průkazu se nepočítá jako úspěch. Po dvou pokusech bez úspěchu doporučuji další investici pozastavit. Druhý pokus vyžaduje novou časovou část testu a dopředu popsanou změnu.

## Cena a původní cíl ADN-R

Měřit velikost vah, indexu, tabulky a mezipaměti na disku, klidovou i špičkovou RAM a VRAM. Na jednom stroji oddělit cenu stavby tabulky a doučení, první token, následné tokeny, p50 a p95, propustnost při dávce 1 i při zátěži a podíl pozic, na kterých šlo vynechat celé jádro. Zahrnout vyhledávání a slučování. Bez měřiče energie uvést „nezměřeno“. Stejná délka vstupu i výstupu, stejná přesnost a podmínky pro všechny.

Úspěch R19 otevře test kvality odpovědí a ceny za správnou odpověď. Pro původní požadavek 10× méně operací je nutné samostatné měření operací, přístupů do paměti a latence při stejné kvalitě. U trvale pronajatého stroje navíc vyčíslit, zda lze snížit počet nebo třídu strojů při požadované zátěži. Samotné zrychlení jedné odpovědi nemusí snížit měsíční fakturu.
