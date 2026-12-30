# ADN — Adaptive Directional Network

Výzkumný projekt: ověření nápadu na alternativní blok neuronové sítě („naučené směry“ skládané ze
sdílené báze, mezi kterými vybírá router) proti standardnímu Transformeru.

**Samostatný projekt.** Leží ve stejném repozitáři jako CRM (kořen) a web (`website/`), ale nic
z nich nepoužívá, nic se z něj nenasazuje a do jejich buildu nezasahuje. Později ho jde vyčlenit
do vlastního repozitáře i s historií: `git subtree split --prefix=adn`.

## Stav

**Fáze 0 — oponentura a plán. Žádný experiment zatím neproběhl a žádný model není naprogramovaný.**

Po oponentuře autor popsal původní představu (koule se stěnami) a cíl: něco nového s dramatickým
úspěchem, jinak nic. Rozbor původní představy je v `docs/03`; doporučení zní do ADN neinvestovat.

Autor pak myšlenku posunul ke smyčce, znalostem mimo síť a nástěnce a pojmenoval skutečný cíl:
automatizovaný výzkumný ústav. Rešerše a závěr jsou v `docs/04`. O dalším postupu není rozhodnuto.

## Co tu je

| Soubor | Obsah |
| --- | --- |
| [docs/00-puvodni-zadani.md](docs/00-puvodni-zadani.md) | původní texty z brainstormingu s GPT, beze změny znění |
| [docs/01-oponentura.md](docs/01-oponentura.md) | kritický rozbor návrhu: matematika, literatura, slabiny zadání, odpovědi na deset otázek pro oponenta |
| [docs/02-plan.md](docs/02-plan.md) | návrh experimentu k probrání: definice, varianty, úlohy, kritéria předem, etapy, otevřené otázky |
| [docs/03-puvodni-myslenka.md](docs/03-puvodni-myslenka.md) | rozbor původní představy autora (koule se stěnami), verdikt vzhledem k cíli, co by šlo levně ověřit |
| [docs/04-smycka-nastenka-ustav.md](docs/04-smycka-nastenka-ustav.md) | smyčka, databáze a nástěnka: co je hotové a co ne; totéž jako systém — výzkumný ústav; kde jde ověřovat a kde ne |
| [docs/05-rozpocet-a-stropy.md](docs/05-rozpocet-a-stropy.md) | co se dá pořídit za 100 000 Kč měsíčně: hodiny výkonu, velikost modelu, paměť, výkon, stropy kvality |
| [docs/06-hodnotitel-data.md](docs/06-hodnotitel-data.md) | hodnotitel hypotéz: co je změřeno, úskalí, data pro začátek, kde je náskok |
| [docs/07-oponent-gpt-a-odpoved.md](docs/07-oponent-gpt-a-odpoved.md) | posudek druhého oponenta (GPT) doslova a odpověď na něj |
| [docs/08-zrcadlo-virtualni-laborator.md](docs/08-zrcadlo-virtualni-laborator.md) | zrcadlo pro AI: virtuální laboratoř jako první krok, co umí a neumí, co už existuje, co by bylo vlastní |
| [v0/v0.py](v0/v0.py) | rozpracovaná verze 0: všech pět dílů na umělé úloze. **Netrénováno. Úlohu vyřeší jednoduchá pravidla (dokument 07), v této podobě nespouštět.** |
| [tools/overeni_identit.py](tools/overeni_identit.py) | numerické ověření matematických tvrzení z oponentury a tabulky parametrů |

## Závěr oponentury v pěti větách

1. Skoro přesně tahle konstrukce vyšla v září 2026 pod názvem IntBMoE — osm bloků skládaných ze
   sdílené báze, router 2 z 8. Funguje jako návrh velké MoE, s šestinásobkem parametrů proti
   obyčejnému modelu.
2. Vzorec `W0 + Σ α·B` sám nic nešetří: při stejné šířce má ADN 1,3–5× víc parametrů než
   Transformer a stojí stejně nebo dvakrát tolik výpočtu. Ušetřit může jen užším blokem.
3. „Osm směrů“ je matematicky osm bodů v K-rozměrném prostoru; síť stejné stavby se spojitým
   hradlem a bez směrů pokryje totéž — a v zadání jako kontrola chybí.
4. Komprese 100–400× je vyloučená kapacitou parametrů; reálně se hraje o procenta až desítky
   procent.
5. Levný experiment přesto smysl má, pokud míří na jedinou nezodpovězenou otázku: pomůže to při
   **stejném nebo menším** počtu parametrů než hustý Transformer, a pomůže v tom právě „směr“?

## Ověření matematiky

    python3 adn/tools/overeni_identit.py

Stačí numpy. Nic se netrénuje; skript ověřuje identity platné pro libovolné váhy a počítá tabulky
parametrů a výpočetní ceny z kap. 3 oponentury.

## Další krok

Rozhodnutí autora podle `docs/04`, kap. 8: uzavřít ADN jako projekt nové sítě a případně navrhnout
první fázi ústavu jako samostatný projekt. Plán v `docs/02` platí jen pro případ, že se ADN přesto
bude testovat.
