# Zrcadlo: virtuální laboratoř jako první krok

> Záznam autorova závěru z 30. 12. 2026 a toho, co k němu říká stav oboru.
> **Žádný experiment neproběhl.** Značky: [L] doloženo abstraktem práce, kterou jsem otevřel;
> [H] uvádím z hlavy, dnes neověřeno; [O] můj odhad.

## 1. Autorův závěr

Kvalitu výstupů ústavu neurčuje velikost modelu. Určuje ji to, čím se dá výstup ověřit. AI si
vymýšlí; potřebuje zrcadlo — program, něco jako CAD, který na základě matematiky, výpočtu
a simulací ověří hypotézu, včetně kvantových jevů nebo srážek pozitronů. Množství návrhů je
k ničemu, když je nejde ověřit přesným kódem. Dokud zrcadlo není, nemá smysl řešit model.

Je to stejný závěr, ke kterému došly dokumenty 04 (kap. 5–6), 06 a 07, jen dotažený do pořadí
prací: nejdřív zrcadlo, potom model.

## 2. Co zrcadlo umí a co ne

Zrcadlo má tři vrstvy a každá odpovídá na jinou otázku.

| Vrstva | Otázka | Čím |
| --- | --- | --- |
| Matematika | Drží hypotéza logicky a matematicky pohromadě? | symbolický výpočet, formální důkaz |
| Simulace | Co plyne ze známé fyziky? | ověřené simulační programy |
| Data z reality | Souhlasí to s tím, co už bylo naměřeno? | databáze měření, vlastní pokusy |

**Simulace obsahuje jen fyziku, kterou do ní někdo naprogramoval.** Srážka pozitronu s elektronem
v simulaci dopadne tak, jak říká dnešní teorie. Zrcadlo proto umí:

- vyvrátit hypotézu, která odporuje známé fyzice nebo sama sobě;
- spočítat důsledky známé fyziky pro věc, kterou ještě nikdo nespočítal — nový materiál, tvar,
  zařízení. To je skutečně nový a ověřený výsledek;
- u nové teorie zkontrolovat, že dává všechno, co už je naměřeno, a najít místo, kde se liší od
  dnešní teorie — tedy navrhnout rozhodující pokus.

Neumí potvrdit novou fyziku. To umí jen měření.

**Zrcadlo samo má chyby.** [H] Přesná simulace kvantové soustavy roste s počtem částic
exponenciálně; přesně jde počítat jen kolem padesáti kvantových bitů. Všechno větší jsou
přiblížení, každé platí jen někde. Laboratoř musí u každého výsledku říct, v jakém rozsahu platí
a s jakou chybou.

## 3. Co už existuje

**Simulační programy.** [H] Fyziku není potřeba programovat znovu. Na každou oblast existují
otevřené programy, za kterými jsou desítky let práce:

| Oblast | Programy |
| --- | --- |
| Symbolická matematika, formální důkazy | SymPy, SageMath; Lean |
| Materiály a molekuly z kvantové mechaniky | Quantum ESPRESSO, ABINIT, CP2K, GPAW, PySCF |
| Pohyb atomů | LAMMPS, GROMACS; naučené potenciály (MACE, CHGNet, MatterSim) |
| Srážky částic a průchod částic hmotou | MadGraph, Pythia, Sherpa, Whizard; Geant4 |
| Kvantové soustavy a obvody | QuTiP, Qiskit; tenzorové sítě (ITensor, TeNPy) |
| Pevnost, proudění, elektromagnetismus | CalculiX, FEniCS, Elmer; OpenFOAM; Meep, openEMS |
| Plazma, obecná relativita | WarpX, Smilei; Einstein Toolkit |

Licence a aktuální stav jednotlivých programů jsem dnes neověřoval.

**AI napojená na simulace.** [L]

| Práce | Co dělá | Co zjistila |
| --- | --- | --- |
| Yang 2026 (Judge Agent) | automatická kontrola simulačního kódu psaného AI: korektnost úlohy, konvergence, odhad chyby | bez kontroly kód tiše selže ve 42 % případů, s kontrolou v 1,5 % (134 úloh, 12 oborů) |
| Deng 2026 (PhysVEC) | víc agentů s ověřovačem kódu a ověřovačem fyziky pro kvantové mnohočásticové simulace | 100 úloh z odborných časopisů je těžkých i pro špičkové modely |
| Ryoo 2026 (GRACE) | agent pro návrh pokusů v částicové fyzice, simulace až po Geant4, se záznamem původu každého výpočtu | navrhuje kvalitativně odlišné sestavy pokusu |
| Nägele, Marquardt 2025 | agent zkoumá neznámé fyzikální soustavy jen pomocí spouštění kódu | funguje na mechanice, vlnách i kvantových soustavách |
| Wiemann 2026 (DiscoverPhysics) | 22 simulovaných světů se záměrně změněnou fyzikou; model má zákony odhalit pokusy | odděluje uvažování od pamatování známé vědy |
| Bran 2023 (ChemCrow) | jazykový model s chemickými nástroji | první rozšířený vzor „model + odborné nástroje“ |

Jednotlivé kusy tedy existují. Jednotná laboratoř napříč obory, se sadou ověřovacích úloh
a s archivem, v tomto přehledu není; cíleně jsem ji nehledal.

## 4. Co by bylo vlastní [O]

Ne fyzikální výpočty, ale to kolem nich:

1. **Jednotný vstup.** Hypotéza zapsaná tak, aby šla spustit: co se tvrdí, za jakých podmínek,
   jaké číslo má vyjít.
2. **Směrování.** Která vrstva a který program hypotézu ověří.
3. **Kontroly výpočtu.** Zákony zachování, symetrie, konvergence, odhad chyby. Bez nich si AI
   vymýšlí i v simulaci — viz 42 % tichých selhání.
4. **Ověřovací sada.** Pro každý program úlohy se známým výsledkem. Dokud je program nereprodukuje,
   jeho výstupu se nevěří.
5. **Rozsah platnosti.** Každý výsledek nese údaj, kde platí a s jakou chybou.
6. **Archiv.** Každá hypotéza, výpočet a výsledek včetně neúspěchů — nástěnka z dokumentu 04
   a zdroj štítků pro hodnotitele z dokumentu 06.

Fyzikální programy se volají hotové. Kód, který rozhoduje o pravdě, nemá psát AI bez kontroly.

## 5. Kde začít [O]

Laboratoř pro celou fyziku nevznikne jako jeden program; roste po oborech. První modul má být
tam, kde je zrcadlo nejostřejší a kde má autor vlastní zázemí:

| Modul | Zrcadlo | Proč |
| --- | --- | --- |
| Mechanika a konstrukce | vlastní CAD + výpočet pevnosti | nejblíž autorovu zázemí; výsledek jde vyrobit a změřit |
| Materiály | kvantově-mechanický výpočet + naučené potenciály | tvrdý štítek, otevřená data, obor autorova zájmu |
| Kvantové jevy a částice | QuTiP, generátory srážek | ověří jen známou teorii; hodí se na vyvracení a návrh pokusů |

## 6. Rozhodnutí autora a pořadí prací (30. 12. 2026)

**Rozhodnutí.** Nejdřív dokončit CAD. Potom přidávat další moduly laboratoře (pracovní název
MLab): materiály, kompozity, kvantové jevy a částice, fyzika. Růst postupně; nad hotovými
přesnými programy pak nechat AI spekulovat. Vlastní model se neřeší, dokud zrcadlo není.

**Co má zrcadlo dělat.** Vyvracet balast a dávat okamžitou zpětnou vazbu. Novou fyziku potvrzovat
nemusí. U každé hypotézy vrátí jeden ze čtyř výsledků:

| Výsledek | Význam |
| --- | --- |
| odporuje | je v rozporu se známou fyzikou nebo sama se sebou — vyřadit |
| neodporuje | s ničím známým není v rozporu — může dál |
| smíšené | něco ji podporuje, něco jí odporuje — hodno dalšího zkoumání |
| nelze posoudit | laboratoř na to zatím nemá program nebo data |

Čtvrtý řádek je můj doplněk [O]: bez něj by zrcadlo muselo hádat tam, kde nic neumí.

**Co už má CAD.** Podle `PREDANI-CAD.md`, `AGENTS.md` a hlaviček kódu ve `website/src/cad/`;
nic z toho jsem nespouštěl ani neověřoval.

| Co laboratoř potřebuje (kap. 4) | Co už CAD má |
| --- | --- |
| přístup pro agenty | textové příkazy bez prohlížeče (CLI), MCP server, sada pro agenty |
| AI nesmí zrcadlo obejít | pravidlo „co začneš v MCADu, dokončíš v MCADu“, hák odmítá cizí nástroje, podezření na obejití se hlásí |
| žádný skrytý odhad | chybějící kóta: zeptat se, nebo označit „?“ (R23) |
| ověřuje program, ne AI | odpověď agenta = podepsaná předávací zpráva CADu beze změny (R24) |
| původ výsledku | štítky NATIVNÍ / S IMPORTEM / NEOVĚŘENO |
| archiv chyb | každá chyba a zádrhel jde do fronty hlášení, týdenní oprava |
| kontrola výpočtu | výpočet pevnosti počítá na dvou sítích po sobě, aby bylo vidět, jestli se výsledek ještě mění |
| výpočetní moduly | pevnost, vlastní kmity, únava (`w28pevnost`), teplo (`w28teplo`), proudění v potrubí, dynamika pohybu; aerodynamický tunel rozpracovaný |

CAD se tedy už staví jako zrcadlo. Další moduly nemusí vymýšlet rámec znovu; převezmou ho.

**Na co myslet už při dokončování CADu** [O], aby šly další moduly připojit bez přestavby:

1. Každý výpočet vrací výsledek, odhad chyby a rozsah, ve kterém platí.
2. Každý výpočetní modul má sadu úloh se známým výsledkem a ta se spouští při každé změně.
3. Každý běh se ukládá v jednom společném tvaru, včetně neúspěšných.
4. Zápis hypotézy („co tvrdím, za jakých podmínek, jaké číslo má vyjít“) je společný pro všechny
   moduly.
5. Před převzetím cizího programu ověřit licenci. [H] Část otevřených vědeckých programů má
   licenci, která vyžaduje, aby odvozený kód zůstal otevřený; volat cizí program jako samostatný
   nástroj je něco jiného než kopírovat jeho kód do vlastního produktu.

## 7. Smyčka mezi zrcadly („laser“)

Autorova představa (30. 12. 2026): model je dioda, nástroje jsou zrcadla. Nápad se mezi nimi
odráží a při každém odrazu se přepracuje. Ven projde jen to, co obstojí ze všech směrů.

**Postup.**

1. Model navrhne hypotézu a pošle ji do zrcadel, kterých se týká (CAD, laboratoř, tunel a další).
2. Každé zrcadlo vrátí jeden ze čtyř výsledků z kap. 6 a důvod.
3. Model hypotézu přepracuje a pošle ji znovu.
4. Ven projde, až když jí žádné příslušné zrcadlo neodporuje.
5. Potom oponentura velkým jazykovým modelem.
6. Potom člověk.

Pořadí jde od nejlevnějšího a nejpřesnějšího posuzovatele k nejdražšímu.

**„Nelze posoudit“ je zakázka pro laboratoř.** Zrcadlo pošle zprávu do fronty i s hypotézou.
Agenti chybějící nástroj doprogramují podle zavedené fyziky. Hypotéza čeká a po doplnění nástroje
se pustí znovu sama. Stejný mechanismus už CAD má pro chyby (fronta hlášení, týdenní oprava).

**AI nesmí nástroj obejít.** Platí beze změny pravidlo z CADu: co nástroji chybí, to se nahlásí
a doplní; nikdy se to nespočítá bokem.

**Tři pojistky** [O]:

1. **Zrcadlo nestaví ten, kdo chce, aby hypotéza prošla.** Jinak se obejití jen přesune: AI si
   zrcadlo ohne. Nový nástroj se přijme až poté, co reprodukuje úlohy se známým výsledkem, vybrané
   nezávisle na hypotéze, která ho vyvolala. Navrhovatel hypotézy nástroj nestaví ani neschvaluje.
   Do zrcadla patří jen zavedená fyzika; nová a nezopakovaná práce se označí a dá nejvýš výsledek
   „smíšené“. Důvod: simulační kód psaný AI bez kontroly tiše selhává ve 42 % případů (kap. 3).
2. **„100 %“ neexistuje.** Každý výpočet má chybu a rozsah platnosti. Pravidlo průchodu proto zní:
   žádné příslušné zrcadlo neodporuje, každé v mezích své chyby, a zeptali jsme se všech
   příslušných. „Nelze posoudit“ od příslušného zrcadla průchod blokuje.
3. **Přepracovávání má strop a poslední zkouška je mimo smyčku.** [H] Nápad, který se mnohokrát
   upravuje proti stále stejným zkouškám, časem najde díru ve zkouškách, ne pravdu. Počet pokusů
   se proto zaznamenává a jedna kontrola se drží stranou a použije se jen jednou, na konci.

**Co je paprsek.** Není to dokázaná pravda. Je to hypotéza, kterou nevyvrátilo nic známého,
a k ní návrh pokusu, který rozhodne. Pravdu dodá až pokus.

**Kde analogie sedí a kde ne** [H].

- Sedí: v laseru se světlo mezi zrcadly při každém průchodu zesiluje a přežije jen to, co je
  se zrcadly v souladu; ven jde úzký a silný paprsek.
- Nesedí: v laseru se zrcadla nemění. Tady se průběžně dostavují — a to je místo, které hlídá
  pojistka 1.

## Literatura

Existence, názvy a autoři ověřeny 30. 12. 2026 proti arXivu.

- Yang 2026 — *A Judge Agent Closes the Reliability Gap in AI-Generated Scientific Simulation.*
  arXiv:2603.25780
- Deng a kol. 2026 — *Towards Verifiable and Self-Correcting AI Physicists for Quantum Many-Body
  Simulations.* arXiv:2604.00149
- Ryoo a kol. 2026 — *GRACE: an Agentic AI for Particle Physics Experiment Design and Simulation.*
  arXiv:2602.15039
- Nägele, Marquardt 2025 — *Agentic Exploration of Physics Models.* arXiv:2509.24978
- Wiemann a kol. 2026 — *DiscoverPhysics: Benchmarking LLMs for Out-of-the-Box Scientific
  Thinking.* arXiv:2605.26087
- Bran a kol. 2023 — *ChemCrow: Augmenting large-language models with chemistry tools.*
  arXiv:2304.05376
- Yang a kol. 2024 — *MatterSim: A Deep Learning Atomistic Model Across Elements, Temperatures and
  Pressures.* arXiv:2405.04967
