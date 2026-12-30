# MLab: zrcadlo pro AI nad MCADem

> **Stav: PLATÍ — platný směr projektu (rozhodnutí autora, 30. 12. 2026).**
> Nic z MLabu není postaveno a žádný experiment neproběhl. Značky: [L] doloženo abstraktem práce,
> kterou jsem otevřel; [H] uvádím z hlavy, neověřeno; [O] můj odhad nebo doporučení.

## 1. Směr a pořadí prací

Kvalitu výstupů ústavu neurčuje velikost modelu. Určuje ji to, čím se dá výstup ověřit. AI si
vymýšlí; potřebuje zrcadlo — přesný program, který hypotézu prověří výpočtem a simulací. Množství
návrhů je k ničemu, když je nejde ověřit.

Pořadí:

1. **Dokončit MCAD** (`website/`, postup v `PREDANI-CAD.md`).
2. **Nad MCAD postavit MLab** — nástavbu MCADu pod jednou střechou, ne tisíce samostatných
   nástrojů.
3. **V MLabu postupně přidávat obory** podle nejnovějších vědeckých prací (kap. 6).
4. **Nad hotovými přesnými programy nechat AI navrhovat** (smyčka v kap. 4).
5. **Vlastní model až potom.** Dokud zrcadlo není, model se neřeší (podklady:
   [05](05-rozpocet-a-stropy.md), [06](06-hodnotitel-data.md)).

## 2. Co zrcadlo umí a co ne

Zrcadlo má tři vrstvy a každá odpovídá na jinou otázku.

| Vrstva | Otázka | Čím |
| --- | --- | --- |
| Matematika | Drží hypotéza logicky a matematicky pohromadě? | symbolický výpočet, formální důkaz |
| Simulace | Co plyne ze známé fyziky? | ověřené simulační programy |
| Data z reality | Souhlasí to s tím, co už bylo naměřeno? | databáze měření, vlastní pokusy |

**Simulace obsahuje jen fyziku, kterou do ní někdo naprogramoval.** Srážka pozitronu s elektronem
v simulaci dopadne tak, jak říká dnešní teorie. Zrcadlo proto umí:

- vyvrátit hypotézu, která odporuje známé fyzice nebo sama sobě — tím odfiltruje většinu balastu;
- spočítat důsledky známé fyziky pro věc, kterou ještě nikdo nespočítal — nový materiál, tvar,
  zařízení. To je skutečně nový a ověřený výsledek;
- u nové teorie zkontrolovat, že dává všechno, co už je naměřeno, a najít místo, kde se liší od
  dnešní teorie — tedy navrhnout rozhodující pokus.

Novou fyziku potvrdit neumí a nemusí. To umí jen měření. Antigravitaci simulace neukáže, dokud ji
do ní někdo nenaprogramuje (podrobněji [04](04-smycka-nastenka-ustav.md), kap. 6).

**Zrcadlo samo má chyby.** [H] Přesná simulace kvantové soustavy roste s počtem částic
exponenciálně; přesně jde počítat jen kolem padesáti kvantových bitů. Všechno větší jsou
přiblížení, každé platí jen někde. Každý výsledek proto musí říct, v jakém rozsahu platí a s jakou
chybou.

## 3. Čtyři výsledky zrcadla

| Výsledek | Význam | Co následuje |
| --- | --- | --- |
| odporuje | je v rozporu se známou fyzikou nebo sama se sebou | vyřadit, důvod do archivu |
| neodporuje | s ničím známým není v rozporu | může dál |
| smíšené | něco ji podporuje, něco jí odporuje | hodno dalšího zkoumání |
| nelze posoudit | MLab na to zatím nemá program nebo data | zakázka pro MLab |

**„Nelze posoudit“ je zakázka pro MLab.** Zrcadlo pošle zprávu do fronty i s hypotézou. Agenti
chybějící nástroj doprogramují podle zavedené fyziky (kap. 7). Hypotéza čeká a po doplnění nástroje
se pustí znovu sama. Stejný mechanismus už MCAD má pro chyby (fronta hlášení, týdenní oprava).

## 4. Smyčka mezi zrcadly („laser“)

Autorova představa: model je dioda, nástroje jsou zrcadla. Nápad se mezi nimi odráží a při každém
odrazu se přepracuje. Ven projde jen to, co obstojí ze všech směrů.

**Postup.**

1. Model navrhne hypotézu a pošle ji do zrcadel, kterých se týká (MCAD, obory MLabu).
2. Každé zrcadlo vrátí jeden ze čtyř výsledků a důvod.
3. Model hypotézu přepracuje a pošle ji znovu.
4. Ven projde, až když jí žádné příslušné zrcadlo neodporuje.
5. Potom oponentura velkým jazykovým modelem.
6. Potom člověk.

Pořadí jde od nejlevnějšího a nejpřesnějšího posuzovatele k nejdražšímu.

**AI nesmí nástroj obejít.** Co nástroji chybí, to se nahlásí a doplní; nikdy se to nespočítá
bokem.

**Tři pojistky** [O]:

1. **Zrcadlo nestaví ten, kdo chce, aby hypotéza prošla.** Jinak se obejití jen přesune: AI si
   zrcadlo ohne. Nový nástroj se přijme až poté, co reprodukuje úlohy se známým výsledkem, vybrané
   nezávisle na hypotéze, která ho vyvolala. Navrhovatel hypotézy nástroj nestaví ani neschvaluje.
   Do zrcadla patří jen zavedená fyzika; nová a nezopakovaná práce se označí a dá nejvýš výsledek
   „smíšené“. Důvod: simulační kód psaný AI bez kontroly tiše selhává ve 42 % případů (kap. 8).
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

## 5. MLab jako nástavba MCADu

**Požadavky autora.**

- **Jedna střecha.** MLab je nástavba MCADu, ne další samostatné programy.
- **Srozumitelné pro každého.** Hezké ovládání a vizuál, kterému rozumí i člověk bez vzdělání
  v oboru.
- **Vždy i textový přístup pro agenty,** s návody.
- **Zákazy a překážky,** aby AI nástroj nikdy neobešla.
- **Obory podle nejnovějších vědeckých prací.**

**Co znamená jedna střecha** [O]: jedno ovládání, jedna řeč příkazů, jedna pravidla, jeden archiv
a jedny štítky původu. Jestli jsou výpočetní jádra pod střechou vlastní, nebo převzatá, je
otevřená otázka (kap. 9).

**Co už MCAD má a MLab převezme.** Podle `PREDANI-CAD.md`, `AGENTS.md` a hlaviček kódu ve
`website/src/cad/`; nic z toho jsem nespouštěl ani neověřoval.

| Co zrcadlo potřebuje | Co už MCAD má |
| --- | --- |
| přístup pro agenty | textové příkazy bez prohlížeče (CLI), MCP server, sada pro agenty |
| AI nesmí zrcadlo obejít | pravidlo „co začneš v MCADu, dokončíš v MCADu“, hák odmítá cizí nástroje, podezření na obejití se hlásí |
| žádný skrytý odhad | chybějící kóta: zeptat se, nebo označit „?“ (R23) |
| ověřuje program, ne AI | odpověď agenta = podepsaná předávací zpráva MCADu beze změny (R24) |
| původ výsledku | štítky NATIVNÍ / S IMPORTEM / NEOVĚŘENO |
| archiv chyb | každá chyba a zádrhel jde do fronty hlášení, týdenní oprava |
| kontrola výpočtu | výpočet pevnosti počítá na dvou sítích po sobě, aby bylo vidět, jestli se výsledek ještě mění |
| dlouhé výpočty | dlouhé úlohy pro agenty se stavem úlohy |
| první výpočetní obory | pevnost, vlastní kmity, únava, teplo, proudění v potrubí, dynamika pohybu; aerodynamický tunel rozpracovaný |

**Na co myslet už při dokončování MCADu** [O], aby šly obory připojit bez přestavby:

1. Každý výpočet vrací výsledek, odhad chyby a rozsah, ve kterém platí.
2. Každý výpočetní modul má sadu úloh se známým výsledkem a ta se spouští při každé změně.
3. Každý běh se ukládá v jednom společném tvaru, včetně neúspěšných.
4. Zápis hypotézy („co tvrdím, za jakých podmínek, jaké číslo má vyjít“) je společný pro všechny
   obory.

## 6. Obory MLabu

Autorův výčet: částicová fyzika, skládání atomů, simulace prvků, neutrony, mřížka, kompozity,
materiálové inženýrství, fyzikální jevy jednotlivých prvků. Co v kterém oboru jde spočítat a kde
je mez [H]:

| Obor | Co jde spočítat | Mez |
| --- | --- | --- |
| Mechanika, teplo, proudění (už v MCADu) | pevnost, kmity, únava, teplo, proudění | přesnost určuje síť a údaje o materiálu |
| Atomy a molekuly („skládání atomů“) | stavba a energie molekul z kvantové mechaniky | přesně jen malé soustavy; větší jen přibližně |
| Prvky | hladiny a vlastnosti jednotlivých atomů | u těžkých prvků roste náročnost i chyba |
| Krystalová mřížka a materiály | stabilita, pružnost, tepelné a elektrické vlastnosti krystalu | běžná přiblížení selhávají u některých látek, například u části magnetických a supravodivých |
| Kompozity | tuhost a pevnost skladby vrstev a vláken | porušení a únava se předpovídají hůř než tuhost |
| Neutrony | průchod neutronů látkou, rozptyl na mřížce | přesnost určují tabulky jaderných dat |
| Částice | srážky a rozpady podle dnešní teorie, průchod částic hmotou | jen známá teorie; novou fyziku jde jen vyvracet |
| Kvantové jevy | malé kvantové soustavy přesně | náročnost roste exponenciálně s počtem částic |

Návrh pořadí po MCADu [O]: materiály a mřížka, kompozity, atomy a molekuly, potom částice
a kvantové jevy. Důvod: první dva obory jsou nejblíž dílně, výsledek jde vyrobit a změřit.

## 7. Jak vzniká nový obor

Autorův postup: stáhnout vědecké práce, naprogramovat, oponovat, znovu zkontrolovat. Rozepsáno
s pojistkami z kap. 4 [O]:

1. **Zadání.** Který jev, která zavedená teorie, v jakém rozsahu má výpočet platit.
2. **Úlohy se známým výsledkem.** Z učebnic a měření; vybrané před programováním.
3. **Program.** Vlastní, nebo převzatý (kap. 9).
4. **Kontroly výpočtu.** Zákony zachování, symetrie, konvergence, odhad chyby.
5. **Oponentura.** Jiný agent nebo model než ten, který program psal.
6. **Přijetí.** Až když program reprodukuje úlohy z bodu 2.
7. **Ovládání.** Vizuál pro člověka, textové příkazy pro agenty, návod.
8. **Zákaz obejití.** Stejná pravidla a překážky jako v MCADu, se zkouškami.

Cíl spolehlivosti podle autora je kolem 98 % s postupným dolaďováním. Jedna práce uvádí po
automatické kontrole 1,5 % tichých selhání (kap. 8); je to výsledek na jejích vlastních úlohách,
ne záruka.

## 8. Co už existuje

**Simulační programy.** [H] Na každou oblast existují otevřené programy, za kterými jsou desítky
let práce:

| Oblast | Programy |
| --- | --- |
| Symbolická matematika, formální důkazy | SymPy, SageMath; Lean |
| Materiály a molekuly z kvantové mechaniky | Quantum ESPRESSO, ABINIT, CP2K, GPAW, PySCF |
| Pohyb atomů | LAMMPS, GROMACS; naučené potenciály (MACE, CHGNet, MatterSim) |
| Srážky částic a průchod částic hmotou | MadGraph, Pythia, Sherpa, Whizard; Geant4 |
| Kvantové soustavy a obvody | QuTiP, Qiskit; tenzorové sítě (ITensor, TeNPy) |
| Pevnost, proudění, elektromagnetismus | CalculiX, FEniCS, Elmer; OpenFOAM; Meep, openEMS |
| Plazma, obecná relativita | WarpX, Smilei; Einstein Toolkit |

Licence a aktuální stav jednotlivých programů jsem neověřoval.

**AI napojená na simulace.** [L]

| Práce | Co dělá | Co zjistila |
| --- | --- | --- |
| Yang 2026 (Judge Agent) | automatická kontrola simulačního kódu psaného AI: korektnost úlohy, konvergence, odhad chyby | bez kontroly kód tiše selže ve 42 % případů, s kontrolou v 1,5 % (134 úloh, 12 oborů) |
| Deng 2026 (PhysVEC) | víc agentů s ověřovačem kódu a ověřovačem fyziky pro kvantové mnohočásticové simulace | 100 úloh z odborných časopisů je těžkých i pro špičkové modely |
| Ryoo 2026 (GRACE) | agent pro návrh pokusů v částicové fyzice, simulace až po Geant4, se záznamem původu každého výpočtu | navrhuje kvalitativně odlišné sestavy pokusu |
| Nägele, Marquardt 2025 | agent zkoumá neznámé fyzikální soustavy jen pomocí spouštění kódu | funguje na mechanice, vlnách i kvantových soustavách |
| Wiemann 2026 (DiscoverPhysics) | 22 simulovaných světů se záměrně změněnou fyzikou; model má zákony odhalit pokusy | odděluje uvažování od pamatování známé vědy |
| Bran 2023 (ChemCrow) | jazykový model s chemickými nástroji | první rozšířený vzor „model + odborné nástroje“ |

Jednotlivé kusy tedy existují. Jednotná laboratoř napříč obory pod jednou střechou, se sadou
ověřovacích úloh a s archivem, v tomto přehledu není; cíleně jsem ji nehledal.

## 9. Otevřené otázky

1. **Vlastní výpočetní jádra, nebo převzatá?** Mé doporučení [O]: střecha vlastní; pod ní převzít
   osvědčené programy tam, kde to licence dovolí, a vlastní psát tam, kde je jev jednoduchý nebo
   licence brání. Rozhoduje autor.
2. **Licence.** [H] Část otevřených vědeckých programů vyžaduje, aby odvozený kód zůstal otevřený.
   Volat cizí program jako samostatný nástroj je něco jiného než kopírovat jeho kód do vlastního
   produktu. Před převzetím ověřit u každého zvlášť.
3. **Kde poběží těžké výpočty.** MCAD běží v prohlížeči a z příkazové řádky. Výpočty materiálů
   z kvantové mechaniky jsou řádově náročnější než pevnost dílu [H]; budou potřebovat vlastní nebo
   pronajatý výpočetní stroj.
4. **Který obor první po MCADu.** Návrh v kap. 6.
5. **Kdo schvaluje nové zrcadlo** nezávisle na tom, kdo ho potřebuje (pojistka 1).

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
