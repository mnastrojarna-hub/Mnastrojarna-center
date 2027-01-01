# Shrnutí pro oponenta: kam jsme došli

> **Stav: SNÍMEK k 30. 12. 2026.** Navazuje na posudek oponenta
> ([07-oponent-gpt-a-odpoved.md](07-oponent-gpt-a-odpoved.md)). Průběžně udržovaný popis směru je
> [08-zrcadlo-virtualni-laborator.md](08-zrcadlo-virtualni-laborator.md).
> Po posudku ([10-oponent-gpt-k-mlabu.md](10-oponent-gpt-k-mlabu.md)) se změnily pojistky, výsledky
> zrcadla a pořadí oborů; tento snímek je už nezachycuje.

## Výsledná myšlenka

Kvalitu výstupů výzkumného ústavu neurčuje velikost modelu, ale to, čím se dá výstup ověřit. AI si
vymýšlí, a proto potřebuje zrcadlo: přesné programy, které hypotézu prověří matematikou, výpočtem
a simulací. Nejdřív se staví zrcadlo, nad ním AI navrhuje, vlastní model přijde až potom.

## Plán

1. **Dokončit MCAD** — vlastní CAD s textovým přístupem pro agenty.
2. **Nad MCAD postavit MLab** — nástavbu pod jednou střechou: jedno ovládání, jedna řeč příkazů,
   jedna pravidla, jeden archiv. Srozumitelný vizuál pro lidi, textový přístup pro agenty,
   překážky proti obejití.
3. **V MLabu postupně přidávat obory:** materiály a mřížka, kompozity, atomy a prvky, neutrony,
   částice, kvantové jevy. Každý podle zavedené fyziky a nejnovějších prací.
4. **Nad tím smyčka:** AI navrhne hypotézu, zrcadla vrátí výsledek, AI ji přepracuje. Co projde,
   jde na oponenturu velkému jazykovému modelu a potom člověku.
5. **Vlastní model až potom.**

## Jak zrcadlo funguje

Zrcadlo nemá potvrzovat novou fyziku. Má vyvracet balast a dávat okamžitou zpětnou vazbu.
U každé hypotézy vrátí jeden ze čtyř výsledků:

| Výsledek | Význam | Co následuje |
| --- | --- | --- |
| odporuje | je v rozporu se známou fyzikou nebo sama se sebou | vyřadit, důvod do archivu |
| neodporuje | s ničím známým není v rozporu | může dál |
| smíšené | něco ji podporuje, něco jí odporuje | hodno dalšího zkoumání |
| nelze posoudit | MLab na to zatím nemá program nebo data | zakázka pro MLab |

- **„Nelze posoudit“ je zakázka.** Zpráva jde do fronty, agenti nástroj doprogramují podle
  zavedené fyziky a hypotéza se potom pustí znovu sama.
- **AI nesmí nástroj nikdy obejít.** Co nástroji chybí, to se nahlásí a doplní; nikdy se to
  nespočítá bokem.
- **Analogie s laserem.** Model je dioda, nástroje jsou zrcadla. Nápad se mezi nimi odráží a při
  každém odrazu se přepracuje; ven projde jen to, co obstojí ze všech směrů.
- **Co projde, není dokázaná pravda.** Je to hypotéza, kterou nevyvrátilo nic známého, a k ní
  návrh pokusu, který rozhodne.

## Pojistky

1. **Zrcadlo nestaví ten, kdo chce, aby hypotéza prošla.** Nový nástroj se přijme, až když
   reprodukuje úlohy se známým výsledkem, vybrané nezávisle na hypotéze. Do zrcadla patří jen
   zavedená fyzika; nová, nezopakovaná práce dá nejvýš výsledek „smíšené“.
2. **Sto procent neexistuje.** Pravidlo průchodu: žádné příslušné zrcadlo neodporuje, každé
   v mezích své chyby, a zeptali jsme se všech příslušných. „Nelze posoudit“ průchod blokuje.
3. **Přepracovávání má strop a poslední zkouška je mimo smyčku.** Počet pokusů se zaznamenává
   a jedna kontrola se použije jen jednou, na konci.

## Co jsme z posudku převzali a co ne

**Převzato:**

- Těžiště se přesunulo z nové neuronové sítě na výzkumný systém.
- Verze 0 se nespouští. Kontrolu jsme přepočítali: jednoduchá pravidla bez sítě dají 99,5–99,9 %.
- Odhad výpočtu pro Ouro je opravený: čtyři průchody smyčkou, zhruba 170–240 tisíc hodin H100.
- Instituce, která se učí z reality: archiv MLabu ukládá každý výpočet a výsledek včetně neúspěchů.
- Šest kritérií hodnocení hypotézy platí pro krok oponentury a výběru pokusů. Zrcadlo samo vrací
  jen čtyři výsledky.

**Nepřevzato jako plán:**

- Vlastní hodnoticí model jako střed systému. Je odložen; prvním sítem je program, ne model.
- Navržené rozdělení rozpočtu. Neřeší se, dokud není zrcadlo.
- První zkouška na optimalizaci obráběného dílu. Zatím nezařazena; prvním krokem je dokončení
  MCADu.

## Autorovy myšlenky a jejich stav

| Myšlenka | Stav |
| --- | --- |
| Koule se stěnami: tytéž neurony s jinými vahami podle směru | uzavřeno — parametry nešetří |
| ADN: směry ze sdílené báze a router | uzavřeno — už publikováno (IntBMoE), samo nic nešetří |
| Smyčka: síť se pouští víckrát a sama rozhodne kdy skončit | odloženo s vlastním modelem; princip přešel do smyčky mezi zrcadly |
| Znalosti mimo síť | odloženo s vlastním modelem; princip přešel do archivu MLabu |
| Nástěnka: víc názorů, nikdy jeden zdroj | přešlo do archivu a do pravidla „zeptat se všech příslušných zrcadel“ |
| Vlastní model, 100–200 tisíc Kč měsíčně na výkon | odloženo; podklady v dokumentu 05 |
| Hotový otevřený model jako základ, pomalé odpovědi, krátkodobý pronájem výkonu | odloženo; podklady v dokumentu 05 |
| Automatizovaný výzkumný ústav | cíl trvá |
| Zrcadlo: virtuální laboratoř nad MCADem | platný směr |
| Laser: nápad se odráží mezi zrcadly | platný směr |

## Aktuální stav

- Z MLabu není postaveno nic. Žádný experiment neproběhl a žádný model nebyl trénován.
- MCAD se dokončuje. Podle jeho dokumentace a kódu (neověřeno spuštěním) už má přístup pro
  agenty, pravidla a překážky proti obejití, štítky původu výsledku, frontu hlášení chyb a výpočty
  pevnosti, kmitů, únavy, tepla, proudění a dynamiky pohybu.

## Otázky pro oponenta

1. Je pravidlo průchodu z pojistky 2 správně, nebo je moc měkké či moc tvrdé?
2. Stačí tři pojistky k tomu, aby si AI zrcadlo neohnula, když ho sama dostavuje?
3. Vlastní výpočetní jádra, nebo převzaté otevřené programy pod jednou střechou? Jak naložit
   s licencemi?
4. Který obor má přijít první po MCADu?
5. Co v plánu chybí nebo je slabé?
