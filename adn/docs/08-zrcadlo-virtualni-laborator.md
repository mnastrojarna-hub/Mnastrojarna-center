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
