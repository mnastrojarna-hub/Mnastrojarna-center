# MLab: zrcadlo pro AI nad MCADem

> **Stav: PLATÍ — platný směr projektu (rozhodnutí autora, 30. 12. 2026).**
> Nic z MLabu není postaveno a žádný experiment neproběhl. Značky: [L] doloženo abstraktem práce,
> kterou jsem otevřel; [H] uvádím z hlavy, neověřeno; [O] můj odhad nebo doporučení; [P] doplněno
> podle posudku oponenta ([10-oponent-gpt-k-mlabu.md](10-oponent-gpt-k-mlabu.md)).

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

- vyvrátit hypotézu, která odporuje měření nebo sama sobě, a v technickém výzkumu i tu, která
  odporuje zavedené teorii (kap. 3) — tím odfiltruje většinu balastu;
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

## 3. Co zrcadlo vrací

U každé hypotézy vrátí jeden ze čtyř výsledků:

| Výsledek | Význam | Co následuje |
| --- | --- | --- |
| odporuje | je v rozporu sama se sebou, s měřením, nebo se zavedenou teorií | podle větve výzkumu, viz níže |
| neodporuje | s ničím známým není v rozporu | může dál |
| smíšené | něco ji podporuje, něco jí odporuje | hodno dalšího zkoumání |
| nelze posoudit | MLab na to zatím nemá program nebo data | zakázka pro MLab |

**Dvě větve výzkumu** [P]. Kdyby zrcadlo vyřadilo všechno, co odporuje dnešní teorii, hájilo by
jen dnešní teorie. Rozpor s teorií je proto něco jiného než rozpor s měřením:

| Situace | Technický výzkum | Nová fundamentální fyzika |
| --- | --- | --- |
| vnitřní matematický rozpor | vyřadit | vyřadit |
| rozpor se zavedenou teorií | zamítnout v rozsahu, kde teorie platí | prozkoumat |
| prokazatelný rozpor s relevantním měřením | vyřadit | vyřadit tuto verzi |
| chybí ověřovací nástroj | pozastavit | pozastavit |
| nová měřitelná předpověď | ověřit | zvýšit prioritu |

U nové fyziky se žádá dvojí: vysvětlit dosavadní měření a předpovědět něco, v čem se od zavedené
teorie liší. Bez odlišné předpovědi není co zkoušet.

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

**Pojistky.** První tři jsou moje [O], ostatní a zpřísnění první doplnil oponent [P].

1. **Zrcadlo nestaví ani nenasazuje ten, kdo chce, aby hypotéza prošla.** Jinak se obejití jen
   přesune: AI si zrcadlo ohne. Agent nesmí nasadit vlastní změnu do ověřovacího systému; změnu
   schvaluje někdo nezávislý. Nový nástroj se přijme až poté, co reprodukuje úlohy se známým
   výsledkem, vybrané nezávisle na hypotéze, která ho vyvolala. Do zrcadla patří jen zavedená
   fyzika; nová a nezopakovaná práce se označí a dá nejvýš výsledek „smíšené“.
2. **„100 %“ neexistuje.** Každý výpočet má chybu a rozsah platnosti. Pravidlo průchodu proto zní:
   žádné příslušné zrcadlo neodporuje, každé v mezích své chyby, a zeptali jsme se všech
   příslušných. „Nelze posoudit“ od příslušného zrcadla průchod blokuje.
3. **Přepracovávání má strop a poslední zkouška je mimo smyčku.** [H] Nápad, který se mnohokrát
   upravuje proti stále stejným zkouškám, časem najde díru ve zkouškách, ne pravdu. Počet pokusů
   se proto zaznamenává a jedna kontrola se drží stranou a použije se jen jednou, na konci.
4. **Neměnná kritéria.** Tolerance a povinné kontroly se stanoví před začátkem přepracovávání
   a během něj se nemění.
5. **Nezávislé metody.** Dva programy, které berou stejná vstupní data, nejsou dvě nezávislá
   potvrzení.
6. **Podstrčené nesmysly.** Systému se pravidelně předkládají známé nepravdivé hypotézy a měří se,
   kolik jich projde.
7. **Zpětná kontrola archivu.** Každá oprava výpočetního jádra vyvolá přezkoumání dřívějších
   výsledků, kterých se týká.
8. **Sledování zdrojů.** Každý výsledek nese seznam prací, o které se opírá. Když je práce stažena
   nebo opravena, přezkoumá se všechno, co na ní stojí. Tento dokument sám se opíral o práci, která
   byla odvolána (kap. 9).

**Rozhodují chybně přijaté** [P, přepočítáno]. Zrcadlo se spolehlivostí 98 % v obou směrech
nestačí, když jsou správné hypotézy vzácné:

| Ukazatel | Hodnota |
| --- | --- |
| navržené hypotézy | 10 000 |
| z toho skutečně správné | 100 |
| správně přijaté | 98 |
| chybně přijaté | 198 |
| podíl správných mezi přijatými | 33 % |

Čím vzácnější je to, co se hledá, tím víc záleží na tom, kolik nesmyslů projde. Právě to měří
pojistka 6.

**Co je paprsek.** Není to dokázaná pravda ani objev. Je to kandidát: hypotéza, kterou nevyvrátilo
nic známého, a k ní návrh pokusu, který rozhodne. Pravdu dodá až pokus.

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
otázka z kap. 10.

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
| Vlastnosti materiálů a termomechanika | roztažnost, vodivost, pružnost a pevnost v závislosti na teplotě | platí jen v rozsahu, kde jsou naměřená data |
| Elektromagnetismus | pole cívek a magnetů, síly, indukce, vlny | přesnost určuje síť a údaje o materiálu; jen zavedená teorie |
| Atomy a molekuly („skládání atomů“) | stavba a energie molekul z kvantové mechaniky | přesně jen malé soustavy; větší jen přibližně |
| Prvky | hladiny a vlastnosti jednotlivých atomů | u těžkých prvků roste náročnost i chyba |
| Krystalová mřížka a materiály | stabilita, pružnost, tepelné a elektrické vlastnosti krystalu | běžná přiblížení selhávají u některých látek, například u části magnetických a supravodivých |
| Kompozity | tuhost a pevnost skladby vrstev a vláken | porušení a únava se předpovídají hůř než tuhost |
| Neutrony | průchod neutronů látkou, rozptyl na mřížce | přesnost určují tabulky jaderných dat |
| Částice | srážky a rozpady podle dnešní teorie, průchod částic hmotou | jen známá teorie; novou fyziku jde jen vyvracet |
| Kvantové jevy | malé kvantové soustavy přesně | náročnost roste exponenciálně s počtem částic |

Návrh pořadí po MCADu [P], souhlasím s ním; rozhoduje autor:

1. vlastnosti materiálů a termomechanika,
2. elektromagnetismus,
3. kompozity a vícevrstvé materiály,
4. krystalové mřížky,
5. atomy a molekuly,
6. kvantové jevy,
7. částice.

Neutrony oponent do pořadí nezařadil. První tři obory jsou nejblíž dílně: výsledek jde vyrobit
a změřit.

## 7. Jak vzniká nový obor

Autorův postup: stáhnout vědecké práce, naprogramovat, oponovat, znovu zkontrolovat. Rozepsáno
s pojistkami z kap. 4 [O]:

1. **Zadání.** Který jev, která zavedená teorie, v jakém rozsahu má výpočet platit.
2. **Úlohy se známým výsledkem.** Z učebnic a měření; vybrané před programováním.
3. **Program.** Vlastní, nebo převzatý (kap. 10).
4. **Kontroly výpočtu.** Zákony zachování, symetrie, konvergence, odhad chyby.
5. **Oponentura.** Jiný agent nebo model než ten, který program psal.
6. **Přijetí.** Až když program reprodukuje úlohy z bodu 2.
7. **Ovládání.** Vizuál pro člověka, textové příkazy pro agenty, návod.
8. **Zákaz obejití.** Stejná pravidla a překážky jako v MCADu, se zkouškami.

**Příklad úlohy se známým výsledkem** [P, ověřeno]. Hliníková tyč 6061-T6 dlouhá 500 mm se při
ochlazení z 293 K na 77 K zkrátí o 1,94 mm (rovnice roztažnosti z tabulek NIST; vlastní přepočet
1,9435 mm). Rovnice platí pro 4–300 K a proložení má chybu 4 %. Obor musí výsledek reprodukovat
a zároveň poznat, kdy se ptáme mimo rozsah platnosti.

**Spolehlivost.** Cíl podle autora je kolem 98 % s postupným dolaďováním. Sama o sobě nestačí;
rozhoduje, kolik nesmyslů projde (kap. 4).

## 8. Měřítko ústavu: světy se změněnou fyzikou

Návrh oponenta [P], souhlasím s ním. MLab má umět změřit i vlastní schopnost objevovat:

- vytvoří se simulované světy se záměrně pozměněnými zákony, například gravitace klesající se třetí
  mocninou vzdálenosti;
- AI pravidla předem nezná a musí je odhalit pokusy v simulaci;
- měří se, jestli odhalí nesoulad se známou fyzikou, navrhne vhodný pokus, odvodí vztah
  a předpoví chování, které ještě neviděla.

Fyzické pokusy k tomu nejsou potřeba a výsledek je číslo, které jde sledovat v čase. Je to zároveň
odpověď na obavu, že zrcadlo jen hájí dnešní teorie: tady se měří, jestli systém umí najít zákon,
který se od známé fyziky liší.

Stav oboru [L]: DiscoverPhysics (Wiemann 2026) takto zkouší třináct modelů na 22 světech.
Nejlepší agent zvládl 73 % světů a selhával tam, kde bylo potřeba odhalit skrytou strukturu.

## 9. Co už existuje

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

**Správa výpočtů a jejich historie** [P, ověřeno]. AiiDA: otevřený nástroj, který řídí vědecké
výpočty a ukládá původ každého vstupu a výsledku. Licence MIT, v registru 111 zásuvných modulů
pro různé výpočetní programy. Před stavbou vlastního archivu ho prozkoumat.

**AI napojená na simulace.** [L]

| Práce | Co dělá | Co zjistila |
| --- | --- | --- |
| Deng 2026 (PhysVEC) | víc agentů s ověřovačem kódu a ověřovačem fyziky pro kvantové mnohočásticové simulace | 100 úloh z odborných časopisů je těžkých i pro špičkové modely |
| Ryoo 2026 (GRACE) | agent pro návrh pokusů v částicové fyzice, simulace až po Geant4, se záznamem původu každého výpočtu | navrhuje kvalitativně odlišné sestavy pokusu |
| Nägele, Marquardt 2025 | agent zkoumá neznámé fyzikální soustavy jen pomocí spouštění kódu | funguje na mechanice, vlnách i kvantových soustavách |
| Wiemann 2026 (DiscoverPhysics) | 22 simulovaných světů se záměrně změněnou fyzikou; model má zákony odhalit pokusy | nejlepší agent zvládl 73 % světů |
| Bran 2023 (ChemCrow) | jazykový model s chemickými nástroji | první rozšířený vzor „model + odborné nástroje“ |

**Odvolaná práce.** Tento dokument dřív uváděl, že automatická kontrola snižuje tichá selhání
simulačního kódu psaného AI ze 42 % na 1,5 % (Yang 2026, arXiv:2603.25780). Autor práci
9. 11. 2026 odvolal: hlavní zkouška neproběhla a její popis vznikl při psaní s AI. Čísla neplatí
a nic se o ně neopírá. Na odvolání upozornil oponent; já jsem četl jen abstrakt.

Jednotlivé kusy tedy existují. Jednotná laboratoř napříč obory pod jednou střechou, se sadou
ověřovacích úloh a s archivem, v tomto přehledu není; cíleně jsem ji nehledal.

## 10. Otevřené otázky

1. **Vlastní výpočetní jádra, nebo převzatá?** Pracovní odpověď, na které se shoduje oponent
   i já; rozhoduje autor:

   | Součást | Vlastní, nebo převzatá |
   | --- | --- |
   | ovládání a vizuál | vlastní |
   | přístup pro agenty | vlastní |
   | rozhodovací pravidla | vlastní |
   | archiv hypotéz | vlastní; nejdřív prozkoumat AiiDA |
   | kontrola správnosti | vlastní |
   | specializované fyzikální výpočty | převzít ověřená jádra |
   | nové metody, které nikde nejsou | vlastní |

2. **Licence.** Vést evidenci licencí všech převzatých programů. [H, P] Licence GPL dovoluje
   vnitřní provoz bez předávání kopií; AGPL může u upraveného programu žádat zdrojový kód i pro
   vzdálené uživatele. Spouštět cizí program odděleně samo všechny otázky neřeší. Ověřit u každého
   zvlášť.
3. **Kde poběží těžké výpočty.** MCAD běží v prohlížeči a z příkazové řádky. Výpočty materiálů
   z kvantové mechaniky jsou řádově náročnější než pevnost dílu [H]; budou potřebovat vlastní nebo
   pronajatý výpočetní stroj.
4. **Databáze měření.** Větev nové fyziky porovnává hypotézu s dosavadními měřeními (kap. 3).
   Odkud se měření vezmou a kdo je udržuje, zatím v plánu není.
5. **Kdo schvaluje změny zrcadla** (pojistka 1): člověk, nebo jiný agent s jiným zadáním?
6. **Pořadí oborů** — návrh v kap. 6.

## Literatura

Existence, názvy a autoři ověřeny 30. 12. 2026 proti arXivu; téhož dne zkontrolovány poznámky
o stažení a opravách u všech prací citovaných v projektu.

- Yang 2026 — *A Judge Agent Closes the Reliability Gap in AI-Generated Scientific Simulation.*
  arXiv:2603.25780 — **odvolána autorem 9. 11. 2026; necitovat jako doklad.**
- Deng a kol. 2026 — *Towards Verifiable and Self-Correcting AI Physicists for Quantum Many-Body
  Simulations.* arXiv:2604.00149
- Ryoo a kol. 2026 — *GRACE: an Agentic AI for Particle Physics Experiment Design and Simulation.*
  arXiv:2602.15039
- Nägele, Marquardt 2025 — *Agentic Exploration of Physics Models.* arXiv:2509.24978
- Wiemann a kol. 2026 — *DiscoverPhysics: Benchmarking LLMs for Out-of-the-Box Scientific
  Thinking.* arXiv:2605.26087
- Pizzi a kol. 2015 — *AiiDA: Automated Interactive Infrastructure and Database for Computational
  Science.* arXiv:1504.01163
- NIST — *Material Properties: 6061-T6 Aluminum*, kryogenní tabulky (trc.nist.gov/cryogenics).
- Bran a kol. 2023 — *ChemCrow: Augmenting large-language models with chemistry tools.*
  arXiv:2304.05376
- Yang a kol. 2024 — *MatterSim: A Deep Learning Atomistic Model Across Elements, Temperatures and
  Pressures.* arXiv:2405.04967
