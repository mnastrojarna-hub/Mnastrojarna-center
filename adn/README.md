# ADN a MLab

## Výzkum ADN-R · 31. 12. 2026

**Na krátkých zprávách pomohla paměť předpovídat text. Úsporu provozních nákladů ani obecnou kompresi modelu jsme neprokázali.**

[R19 · kontrola oponentury](experiments/r19/README.md) · [Karta výzkumu](experiments/ADN-R.md) · [Podmínky dalšího pokusu](experiments/r19/PLAN.md) · [Přehled R01–R19](experiments/RESEARCH.md)

| Oblast | Kola |
|---|---|
| Směrování a predikce jazyka | [R06](experiments/r06/README.md) · [R07](experiments/r07/README.md) · [R08](experiments/r08/README.md) · [R09](experiments/r09/README.md) |
| Tabulky kontextů a jejich rozšíření | [R10](experiments/r10/README.md) · [R11](experiments/r11/README.md) · [R12](experiments/r12/README.md) · [R13](experiments/r13/README.md) · [R14](experiments/r14/README.md) |
| Vybavení, čtení a symbolický interpret | [R15](experiments/r15/README.md) · [R16](experiments/r16/README.md) · [R17](experiments/r17/README.md) · [R18](experiments/r18/README.md) |

Tato experimentální větev je oddělená od rozhodnutí z 30. 12. o odložení původní sítě a prioritě MCAD a MLabu. Žádná z těchto změn nezasahuje do CRM, webu ani nasazení.

## První pokusy

**[R05 – postupné učení, zapomínání a rozhodnutí o dalším vývoji](experiments/r05/README.md)**

[44 konfigurací a stav důkazů](experiments/r05/BRANCHES.md) · [Konsolidace a změny pravidel](experiments/r05/replay.svg) · [Metoda](experiments/r05/METHODS.md) · [Kontrola](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52941414041)


**[R04 – společné učení na pěti datových sadách a přenos na šestou](experiments/r04/README.md)**

[Graf výsledků](experiments/r04/results.svg) · [Data a metodika](experiments/r04/METHODS.md) · [Kontrola kódu](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52937533491)

**[R03 – hledání nových synapsí v 67 milionech možností](experiments/r03/README.md)**

Syntetický test sleduje, jak závisí zrychlení na struktuře vazeb. Časy výběru spojů nelze přenést na celý trénink v R04.

**[Experiment R02 – výběr dočasných a trvalých spojů, 430 běhů](experiments/r02/README.md)**

R02 porovnává obnovu spojů se stabilní topologií, jednorázovým výběrem a adaptivní pamětí. [Výsledný graf](experiments/r02/results.svg) · [Kontrola kódu R02](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52935833846)

**[Experiment R01 – výsledky, graf a zdrojové kódy](experiments/r01/README.md)**

První pilot zkoumá paměť, směrování a opakované čtení na syntetických datech. [Kontrola na GitHub Actions](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52932611834) ověřila základní funkčnost. Plné tréninky proběhly samostatně na CPU.

Níže je zachován původní stav z [větve s V0 a MLabem](https://github.com/mnastrojarna-hub/Mnastrojarna-center/tree/d82e80c0b6e17cb2344551743d64d3aa87236ab2/adn). Rozhodnutí o odložení sítě se vztahuje k původnímu návrhu. MLab má dál vlastní plán.

---

# MLab — zrcadlo pro AI nad MCADem (složka `adn/`)

Podklady k soukromému výzkumnému ústavu řízenému AI. Projekt začal jako ADN — návrh nové
neuronové sítě. Ta větev je uzavřená; složka si jen ponechala její název.

**Samostatný projekt.** Leží ve stejném repozitáři jako CRM (kořen) a web s MCADem (`website/`).
Jsou tu jen dokumenty a dva pomocné skripty; nic se odtud nenasazuje a do buildu to nezasahuje.
Složku jde vyčlenit do vlastního repozitáře i s historií: `git subtree split --prefix=adn`.

## Platný směr (rozhodnutí autora, 30. 12. 2026)

1. **Dokončit MCAD** (`website/`, postup v `PREDANI-CAD.md`).
2. **Nad MCAD postavit MLab** — nástavbu MCADu pod jednou střechou: virtuální laboratoř, která
   výpočtem a simulací prověřuje hypotézy. Pro lidi srozumitelný vizuál, pro agenty textový
   přístup, a překážky, aby AI nástroj nikdy neobešla.
3. **V MLabu postupně přidávat obory:** materiály, kompozity, atomy a prvky, mřížka, neutrony,
   částice, kvantové jevy.
4. **AI nad tím navrhuje hypotézy.** Ven projde jen to, co žádné zrcadlo nevyvrátí; potom
   oponentura velkým modelem, potom člověk.
5. **Vlastní model až potom.** Dokud zrcadlo není, model se neřeší.

Celé je to v [docs/08-zrcadlo-virtualni-laborator.md](docs/08-zrcadlo-virtualni-laborator.md).

## Stav

**Nic z MLabu není postaveno. Žádný experiment neproběhl a žádný model nebyl trénován.**

## Dokumenty

**Platí**

| Soubor | Obsah |
| --- | --- |
| [docs/08-zrcadlo-virtualni-laborator.md](docs/08-zrcadlo-virtualni-laborator.md) | směr a pořadí prací, co zrcadlo umí a neumí, co vrací a jak se rozhoduje, smyčka mezi zrcadly, role a osm pojistek, MLab jako nástavba MCADu, obory a jejich pořadí, jak vzniká nový obor a přejímka první verze, měřítko ústavu, otevřené otázky |

**Odloženo — podklady pro dobu, kdy přijde na řadu vlastní model**

| Soubor | Obsah |
| --- | --- |
| [docs/05-rozpocet-a-stropy.md](docs/05-rozpocet-a-stropy.md) | co se dá pořídit za 100 000 Kč měsíčně: hodiny výkonu, velikost modelu, paměť, stropy kvality, hotový otevřený model jako základ; ceny k 30. 12. 2026 |
| [docs/06-hodnotitel-data.md](docs/06-hodnotitel-data.md) | vlastní hodnotitel hypotéz: co je změřeno, úskalí, data, kde je náskok |

**Záznam úvah — z čeho směr vznikl**

| Soubor | Obsah |
| --- | --- |
| [docs/04-smycka-nastenka-ustav.md](docs/04-smycka-nastenka-ustav.md) | smyčka, databáze, nástěnka a výzkumný ústav; kde jde ověřovat výpočtem a kde ne |
| [docs/07-oponent-gpt-a-odpoved.md](docs/07-oponent-gpt-a-odpoved.md) | posudek druhého oponenta (GPT) doslova a odpověď na něj |
| [docs/09-shrnuti-pro-oponenta.md](docs/09-shrnuti-pro-oponenta.md) | snímek k 30. 12. 2026: výsledná myšlenka, plán, pojistky, co se z posudku převzalo, stav autorových myšlenek, otázky pro oponenta |
| [docs/10-oponent-gpt-k-mlabu.md](docs/10-oponent-gpt-k-mlabu.md) | posudek oponenta k MLabu doslova, ověření jeho tvrzení a odpověď; co se převzalo, je v dokumentu 08 |
| [docs/11-oponent-gpt-prejimka-mlabu.md](docs/11-oponent-gpt-prejimka-mlabu.md) | podmínky přejímky MLabu od oponenta doslova, ověření, tři rozhodnutí autora a odpověď |

**Uzavřená větev — ADN jako nová neuronová síť**

Verdikt: konstrukce už byla publikována (IntBMoE, 2026), sama nic nešetří a řádové zmenšení
jazykového modelu vylučuje kapacita parametrů. Do této větve se neinvestuje a nic z ní se nestaví.

| Soubor | Obsah |
| --- | --- |
| [docs/00-puvodni-zadani.md](docs/00-puvodni-zadani.md) | původní texty z brainstormingu s GPT, beze změny znění |
| [docs/01-oponentura.md](docs/01-oponentura.md) | kritický rozbor návrhu: matematika, literatura, slabiny zadání |
| [docs/02-plan.md](docs/02-plan.md) | plán experimentu, který se neprovádí |
| [docs/03-puvodni-myslenka.md](docs/03-puvodni-myslenka.md) | rozbor původní představy autora (koule se stěnami) |
| [v0/v0.py](v0/v0.py) | nespuštěný návrh malého modelu; úlohu vyřeší jednoduchá pravidla, nespouštět |
| [tools/overeni_identit.py](tools/overeni_identit.py) | numerické ověření matematických tvrzení z oponentury: `python3 adn/tools/overeni_identit.py` (stačí numpy) |
