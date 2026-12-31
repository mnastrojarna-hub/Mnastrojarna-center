# Původní zadání ADN (archiv)

> **Stav: UZAVŘENÁ VĚTEV — archiv.** ADN jako nová neuronová síť se nestaví. Text je tu jen jako
> záznam, z čeho projekt vyšel. Platný směr: [08-zrcadlo-virtualni-laborator.md](08-zrcadlo-virtualni-laborator.md).

Text vznikl brainstormingem s GPT a byl do projektu vložen 30. 12. 2026. Je tu uložen
**beze změny znění** — doplněno je jen formátování (nadpisy, odrážky, tabulky), aby se dal číst.
Rozbor je v [01-oponentura.md](01-oponentura.md); tehdejší plán experimentu, který se neprovádí,
v [02-plan.md](02-plan.md).

Text má tři části, které si v několika číslech protiřečí (počet směrů, počet vedlejších větví) —
viz oponentura, kap. 2.

- [Část A — zadání pro vývojového agenta](#část-a--zadání-pro-vývojového-agenta)
- [Část B — předběžný návrh architektury](#část-b--předběžný-návrh-architektury)
- [Část C — odpověď GPT ke škálování počtu směrů](#část-c--odpověď-gpt-ke-škálování-počtu-směrů)

---

## Část A — zadání pro vývojového agenta

### PROJEKT: ADN – ADAPTIVE DIRECTIONAL NETWORK

**Autonomní implementace, trénování a experimentální ověření**

Jsi seniorní výzkumník v oblasti neuronových sítí, architektur LLM, PyTorchu a optimalizace
hlubokého učení.

Tvým úkolem není pouze diskutovat o navržené architektuře. Tvým úkolem je vytvořit funkční
experimentální projekt, implementovat dvě konkurenční neuronové architektury, natrénovat je,
otestovat a objektivně vyhodnotit jejich výsledky.

Pracuj autonomně v dostupném prostředí.

Než začneš, prozkoumej dostupný hardware, Python, PyTorch, GPU, VRAM a instalované knihovny.
Podle skutečných možností přizpůsob velikost modelů a trénování.

Nepředpokládej existenci GPU, které není k dispozici.

Nepoužívej placená externí API. Celý experiment musí být realizovatelný lokálně.

#### 1. HLAVNÍ VÝZKUMNÁ HYPOTÉZA

Chceme ověřit, zda lze pomocí alternativní architektury neuronové sítě dosáhnout efektivnějšího
zpracování informací než u standardního Transformeru.

Pracovní název architektury:

ADN – Adaptive Directional Network.

Základní myšlenka:

Místo toho, aby neuronová vrstva zpracovávala všechny informace pouze prostřednictvím jedné
univerzální transformace, bude mít možnost využívat více naučených informačních směrů.

Tyto směry:

- nejsou předem pevně definované;
- učí se během trénování;
- mají vzájemně naučené vztahy;
- umožňují dynamické směrování informací;
- mohou využívat sdílené parametrické struktury;
- nemusí být všechny aktivní současně.

Cílem je dosáhnout vyšší efektivity při zachování nebo zvýšení schopnosti modelu.

Nezaměňuj tuto hypotézu za prokázaný objev.

#### 2. VYTVOŘ DVA SROVNATELNÉ MODELY

**MODEL A – STANDARD TRANSFORMER**

Vytvoř standardní malý decoder-only Transformer.

Použij:

- embedding;
- positional encoding nebo RoPE;
- causal self-attention;
- standardní feed-forward blok;
- residual connections;
- normalizaci;
- výstupní projekci do slovníku tokenů.

Model musí být plně trénovatelný od nuly.

**MODEL B – ADN**

Použij stejný základní model jako u Modelu A.

Zachovej:

- tokenizer;
- embedding;
- attention;
- residual connections;
- normalizaci;
- výstupní projekci.

Změň především mechanismus zpracování vnitřních reprezentací ve feed-forward části.

Implementuj následující princip:

**A. Osm naučených směrů**

Vytvoř osm naučených směrových reprezentací.

Směry musí být trénovatelné parametry.

Nesmí jít pouze o osm pevně přednastavených variant.

**B. Sdílený generátor parametrů**

Použij parametrickou formulaci:

    W_l(d) = W_0,l + Σ α_l,d,k B_l,k

Kde:

- W_0,l = základní transformace vrstvy.
- B_l,k = sdílené parametrické struktury.
- α_l,d,k = naučené koeficienty určující vliv směru d.

Zajisti, aby sdílení parametrů skutečně vedlo ke snížení počtu uložených parametrů oproti osmi
nezávislým transformačním maticím.

**C. Dynamický router**

Router musí podle aktuální reprezentace rozhodovat, který směr použije.

Implementuj:

- osm dostupných směrů;
- jednu hlavní směrovou větev;
- jednu vedlejší větev;
- naučené směrování;
- vážené sloučení výsledků.

**D. Lokální směrový generátor**

Každá vrstva má vlastní generátor směrových transformací.

Nesdílej automaticky všechny generátory napříč celým modelem.

**E. Prevence kolapsu**

Implementuj diagnostiku a případně regularizaci:

- využívání všech směrů;
- rozložení zatížení routeru;
- entropie směrování;
- podobnosti směrových reprezentací;
- četnosti aktivace jednotlivých směrů.

Zabraň situaci, kdy všechny směry skončí prakticky identické nebo router používá pouze jeden směr.

Nepoužívej regularizaci tak silnou, aby uměle vynucovala rozdílnost směrů bez skutečného přínosu.

#### 3. EXPERIMENTÁLNÍ DATA

Pro první experiment nepoužívej obrovský jazykový dataset.

Vytvoř několik kontrolovaných syntetických úloh, které umožní ověřit schopnost modelu pracovat
s různými typy informací.

Zahrň například:

- Predikci sekvencí.
- Vyhledávání vztahů mezi vzdálenými tokeny.
- Paměťové úlohy.
- Práci s několika současnými informačními vztahy.
- Jednoduché logické transformace.
- Kombinování více informací do jednoho výsledku.

Vytvoř oddělené:

- trénovací;
- validační;
- testovací datasety.

Testovací data nesmí být použita při trénování.

Zajisti reprodukovatelnost pomocí náhodných seedů.

#### 4. TRÉNOVÁNÍ

Oba modely trénuj na stejných datech.

Použij stejné:

- optimalizátory;
- learning rate;
- batch size;
- počet trénovacích tokenů;
- trénovací rozpočet;
- validační podmínky.

Pokud nelze dosáhnout přesně stejného výpočetního rozpočtu, měř skutečné FLOPs a aktivní parametry.

Proveď alespoň tři opakování s různými random seedy, pokud to hardware dovolí.

Pokud hardware neumožňuje plný experiment, proveď největší realizovatelný experiment a jasně popiš
jeho omezení.

Netrénuj pouze ADN. Standardní Transformer musí být plnohodnotná kontrolní skupina.

#### 5. VYHODNOCENÍ

Po dokončení trénování proveď automatické porovnání.

Měř:

- trénovací loss;
- validační loss;
- testovací loss;
- přesnost na jednotlivých úlohách;
- počet parametrů;
- počet aktivních parametrů;
- FLOPs;
- využití VRAM;
- dobu trénování;
- rychlost inference;
- počet tokenů za sekundu;
- stabilitu trénování;
- využívání jednotlivých směrů.

Vytvoř přehledné grafy.

Porovnej modely:

- při stejném počtu parametrů;
- při podobném výpočetním rozpočtu;
- při podobné době inference.

Pokud ADN vyžaduje více výpočtů, musí se to projevit ve výsledcích.

Nesmíš prezentovat parametrickou úsporu jako automatickou výpočetní úsporu.

#### 6. TESTY SMĚROVÉ ARCHITEKTURY

Proveď následující ablační experimenty:

- A. Standardní Transformer.
- B. ADN s osmi směry, ale bez dynamického routeru.
- C. ADN s dynamickým routerem a osmi směry.
- D. ADN se sdílenou parametrickou bází.

Zjisti, která komponenta skutečně přináší zlepšení.

Pokud je možné provést další testy, vyzkoušej také:

- čtyři směry;
- šestnáct směrů;
- jednu aktivní větev;
- dvě aktivní větve.

Neupřednostňuj složitější architekturu jen proto, že odpovídá původní hypotéze.

#### 7. AUTOMATICKÁ OPTIMALIZACE

Po prvním experimentu analyzuj výsledky.

Pokud ADN zaostává, identifikuj pravděpodobné příčiny.

Můžeš následně navrhnout a implementovat druhou experimentální verzi.

Měň ale vždy jen omezený počet parametrů nebo komponent, aby bylo možné určit příčinu změny.

Každou novou verzi porovnej se stejnou původní baseline.

Nesmíš upravovat testovací dataset podle výsledků modelu.

Nesmíš vyhodnocovat úspěch pouze podle trénovací loss.

#### 8. POŽADOVANÉ VÝSTUPY

Vytvoř samostatnou strukturu projektu:

    ADN_EXPERIMENT/
      models/
        transformer.py
        adn.py
      training/
        train_transformer.py
        train_adn.py
      evaluation/
        benchmark.py
        ablation.py
        routing_analysis.py
      datasets/
      results/
      checkpoints/
      plots/
      config/
      README.md

Vytvoř také:

- Kompletní zdrojový kód.
- Konfigurační soubory.
- Skripty pro spuštění trénování.
- Skripty pro vyhodnocení.
- Grafy porovnání.
- Výslednou tabulku.
- Technickou zprávu s interpretací výsledků.

Zajisti, aby šlo experiment opakovat.

#### 9. ZÁVĚREČNÁ ZPRÁVA

Na konci odpověz na následující otázky:

- Funguje ADN lépe než standardní Transformer?
- Dosahuje při stejném výpočetním rozpočtu lepších výsledků?
- Má skutečně méně parametrů?
- Je rychlejší při inferenci?
- Využívá všech osm směrů?
- Jsou směry skutečně odlišné?
- Dochází ke kolapsu routeru?
- Přináší sdílená parametrická báze skutečnou výhodu?
- Jaké jsou hlavní slabiny současné implementace?
- Má smysl pokračovat ve vývoji ADN?

Výsledky rozděl do kategorií:

- POTVRZENO EXPERIMENTEM.
- NEPOTVRZENO.
- VYVRÁCENO EXPERIMENTEM.
- NELZE ZATÍM ROZHODNOUT.

Nepřikrášluj výsledky.

Pokud ADN nefunguje, řekni to přímo.

Pokud funguje jen v některých úlohách, přesně je označ.

Pokud jsou výsledky statisticky neprůkazné, nepředkládej je jako důkaz.

#### 10. AUTONOMNÍ REALIZACE

Nezastavuj se po vytvoření návrhu.

Postupuj následovně:

1. Zkontroluj prostředí.
2. Připrav projekt.
3. Implementuj oba modely.
4. Otestuj správnost implementace.
5. Spusť trénování.
6. Sleduj průběh.
7. Proveď vyhodnocení.
8. Vytvoř grafy.
9. Analyzuj výsledky.
10. Pokud je to možné, proveď druhou optimalizační iteraci.
11. Připrav závěrečnou zprávu.

Pokud narazíš na technickou překážku, pokus se ji vyřešit.

Pokud nemáš dostatečný hardware, uprav experiment na menší velikost.

Pokud něco skutečně nemůžeš provést, jasně označ, co bylo provedeno a co zůstalo pouze navrženo.

Nikdy nevydávej neprovedený experiment za dokončený.

**HLAVNÍ CÍL:**

Objektivně zjistit, zda směrová architektura ADN přináší měřitelnou výhodu oproti standardnímu
Transformeru, a získat konkrétní technické výsledky, na jejichž základě lze rozhodnout o dalším
vývoji.

---

## Část B — předběžný návrh architektury

### ADN – Adaptive Directional Network

**Předběžný návrh nové architektury neuronové sítě**

#### 1. Cíl projektu

Cílem je navrhnout a experimentálně ověřit alternativní architekturu neuronové sítě pro jazykové
modely (LLM), která by umožnila výrazně snížit počet nezávislých parametrů a výpočetní náročnost
při zachování co nejvyšší jazykové a kognitivní schopnosti modelu.

Základní hypotéza:

Namísto klasické reprezentace, ve které má každá transformace vlastní nezávislé parametry, bude
model využívat sdílenou parametrickou základnu a dynamicky generované směrové transformace.

Informace nebude procházet pouze standardní pevnou cestou. Síť bude disponovat naučenou směrovou
geometrií a schopností dynamického přesměrování a větvení informačního toku.

#### 2. Základní architektonické principy

Architektura má obsahovat následující komponenty:

**A. Learned Directional Geometry**

Každá vrstva obsahuje množinu naučených směrových reprezentací.

Počáteční experimentální konfigurace:

- 16 směrů.
- 64 směrů.
- 128 směrů.
- 400 směrů.

Směry nejsou pevně definované geometrickým útvarem. Každý směr je reprezentován naučeným vektorem
v latentním prostoru.

Jejich vzájemné vztahy se optimalizují během trénování.

**B. Layer-level Shared Weight Generator**

Každá vrstva má vlastní společný generátor směrových transformací.

Základní transformace se reprezentuje pomocí sdílených parametrů.

Směrová transformace je generována kombinací základních parametrických struktur:

    W(l,d) = W0(l) + Σ α(l,d,k) B(l,k)

Kde:

- W0 představuje základní transformaci vrstvy.
- B představuje sdílené parametrické struktury.
- α představuje směrové koeficienty.
- d označuje směr.
- l označuje vrstvu.

Ověřit také variantu, kdy jsou B struktury reprezentovány pomocí nízkorozměrných matic.

Cílem je zabránit nutnosti ukládat kompletní nezávislou transformační matici pro každý směr.

**C. Dynamic Directional Routing**

Každá vrstva obsahuje router, který na základě aktuálního informačního vektoru rozhoduje o dalším
směrování.

Požadované schopnosti:

- Zachování směru.
- Dynamická změna směru.
- Rozdělení informace do více směrů.

**D. Multi-directional Propagation**

Základní experimentální konfigurace:

- Jeden hlavní směr.
- Čtyři vedlejší směry.
- Dynamický výběr směrů.
- Vážené sloučení výsledků.
- Zachování reziduální informační cesty.

Router vybírá hlavní a vedlejší směry podle aktuálního vstupu.

V trénování je možné využívat diferencovatelné aproximace výběru směrů. Při inferenci se
předpokládá řídký výběr skutečně aktivních cest.

#### 3. Požadavky na architekturu

- Směrová geometrie musí být naučitelná.
- Parametrické struktury musí být sdílené.
- Generování směrových transformací musí být lokální pro jednotlivé vrstvy.
- Směrování musí být dynamické.
- Musí být možné měnit počet směrů.
- Musí být možné měnit počet aktivních vedlejších cest.
- Výstup musí být kompatibilní se standardním jazykovým dekodérem.

#### 4. Výstupní mechanismus

Architektura musí zachovat standardní autoregresivní jazykový model.

Výsledná reprezentace se předá klasické výstupní projekci do prostoru tokenů.

Není požadováno vytváření nového tokenizéru ani nového způsobu generování textu.

#### 5. Experimentální plán

- Fáze 1: Matematický prototyp v PyTorch.
- Fáze 2: Malá jazyková neuronová síť.
- Fáze 3: Srovnání s klasickým transformerem.
- Fáze 4: Experimenty s parametrickou kompresí.
- Fáze 5: Optimalizace inference a GPU výkonu.

#### 6. Požadované benchmarky

Každá varianta musí být porovnána podle:

- Celkového počtu parametrů.
- Počtu aktivních parametrů.
- Velikosti modelu.
- Výpočetních FLOPs.
- Spotřeby VRAM.
- Rychlosti inference.
- Perplexity.
- Jazykových benchmarků.
- Schopnosti generalizace.

Experimenty musí obsahovat parametricky a výpočetně srovnatelné baseline modely.

#### 7. Hlavní výzkumné hypotézy

- **H1:** Sdílené směrové transformace mohou výrazně snížit počet nezávislých parametrů.
- **H2:** Naučená směrová geometrie umožňuje efektivnější reprezentaci vztahů mezi informačními
  cestami.
- **H3:** Dynamické přesměrování a vícesměrové šíření zvyšují informační kapacitu modelu při
  omezeném počtu parametrů.
- **H4:** Lokální generování směrových transformací umožňuje specializaci jednotlivých vrstev bez
  nutnosti ukládat samostatné transformační matice pro všechny směry.
- **H5:** Kombinace výše uvedených principů může umožnit výrazně menší model při zachování
  srovnatelné jazykové schopnosti.

#### 8. Úkol pro technického oponenta

Požadujeme nezávislé posouzení následujících bodů:

1. Které části architektury již existují v odborné literatuře?
2. Které části představují pouze kombinaci známých metod?
3. Existují matematické důvody, proč by navržená architektura nemohla fungovat?
4. Je navržené sdílení vah skutečně parametricky výhodné?
5. Jak zabránit kolapsu směrové geometrie?
6. Jak zajistit efektivní GPU implementaci?
7. Jak zabránit tomu, aby výpočetní náklady routeru převýšily dosažené úspory?
8. Jaká je nejjednodušší experimentální implementace?
9. Jaký je nejvhodnější způsob porovnání s transformerem?
10. Jaké alternativní matematické formulace by mohly přinést lepší výsledky?

Oponent nesmí automaticky přijímat výchozí hypotézy projektu.

Musí navrhnout také experiment, jehož negativní výsledek by prokázal, že hlavní myšlenka nemá
praktickou výhodu.

#### 9. Dlouhodobý cíl

Prozkoumat možnost výrazného snížení parametrické velikosti jazykových modelů při zachování jejich
schopností.

Orientační dlouhodobá výzkumná hypotéza: dosažení několikanásobné až řádové parametrické komprese
bez odpovídajícího poklesu kvality.

Extrémní komprese 100× až 400× je pouze spekulativní cíl a není považována za prokázanou vlastnost
navržené architektury.

---

## Část C — odpověď GPT ke škálování počtu směrů

Tohle je zajímavé rozšíření ADN a určitě bych ho zařadil mezi hlavní výzkumné hypotézy. Dokonce
bych mu dal vlastní označení: Adaptive Direction Scaling – adaptivní škálování počtu směrů podle
velikosti modelu.

S jednou důležitou korekcí: tvoje úvaha, že větší model může využívat více směrů, je logická. Ale
zatím nemáme důvod předpokládat, že jejich počet musí růst exponenciálně. Může růst lineárně,
sublineárně, případně podle nějakého prahu.

Pojďme to definovat tak, abychom to mohli skutečně testovat.

#### 1. Základní princip: počet směrů závisí na kapacitě modelu

Představme si dvě sítě.

Malý model:

- malý počet neuronů;
- malá latentní dimenze;
- omezená schopnost reprezentovat složité vztahy;
- relativně malý počet směrových cest.

Velký model:

- velký počet neuronů;
- větší latentní prostor;
- schopnost reprezentovat více různých vztahů;
- potenciálně větší počet směrových cest.

Tvoje hypotéza tedy může znít:

Počet využitelných informačních směrů by měl růst společně s reprezentační kapacitou neuronové
sítě, protože větší model dokáže využít větší množství specializovaných informačních cest.

To je rozumná výzkumná hypotéza.

Jen bych rozlišil počet neuronů a latentní dimenzi. Počet neuronů sám o sobě není dostatečný
ukazatel. Důležitější bude, kolik různých reprezentací a transformací dokáže model efektivně
rozlišovat.

#### 2. Jak by mohl počet směrů růst?

Vidím tři hlavní možnosti.

**Varianta A: Lineární růst**

Například:

| Latentní dimenze | Počet směrů |
| --- | --- |
| 64 | 8 |
| 128 | 16 |
| 256 | 32 |
| 512 | 64 |
| 1024 | 128 |
| 2048 | 256 |

To znamená, že počet směrů roste přímo úměrně velikosti latentního prostoru.

Výhoda: jednoduchá matematika.

Nevýhoda: nemusí být nutné využívat tolik směrů, kolik nám latentní dimenze teoreticky dovoluje.

**Varianta B: Sublineární růst**

Například:

    D(d) = ⌊√d⌋

| Latentní dimenze | Počet směrů |
| --- | --- |
| 64 | 8 |
| 256 | 16 |
| 1024 | 32 |
| 4096 | 64 |
| 16384 | 128 |

Tady počet směrů roste pomaleji než samotná dimenze.

To je podle mě velmi zajímavá varianta pro první experimenty, protože bychom nemuseli vytvářet
obrovské množství směrových parametrů.

**Varianta C: Exponenciální růst**

Tvoje původní úvaha by mohla vést až k takovému modelu:

    D(d) = 2^f(d)

Počet směrů by se zvětšoval velmi rychle s růstem modelu.

Tady bych byl opatrný. Exponenciální růst počtu směrů by mohl velmi rychle způsobit:

- přetížení routeru;
- velké nároky na paměť;
- příliš mnoho podobných směrů;
- zbytečné výpočty;
- obtížnější trénování.

Exponenciální růst bych proto zatím nepovažoval za základní předpoklad. Nechal bych ho jako jednu
z testovaných variant.

#### 3. Ještě důležitější: nemusíme aktivovat všechny směry

Tady podle mě vzniká potenciálně velmi zajímavá vlastnost ADN.

Představ si model s 512 směry.

To ale neznamená, že při každém zpracování informace musí využít všech 512 směrů.

Mohl by mít:

- 512 dostupných směrů;
- 1 hlavní aktivní směr;
- 3 vedlejší aktivní směry;
- ostatní směry zůstanou v daném okamžiku neaktivní.

Při jiném vstupu může využít úplně jinou kombinaci.

Tím oddělujeme dvě věci:

Celkový počet směrů (D) – kolik různých informačních cest se model může naučit.

Počet aktivních směrů (K) – kolik z nich skutečně používá při konkrétním výpočtu.

Tohle rozlišení je zásadní.

Velký model tak může mít tisíc naučených směrů, ale při zpracování jednoho tokenu aktivovat pouze
několik z nich.

Pozor ovšem: router musí být skutečně řídký. Pokud budeme počítat všechny směrové transformace
a teprve potom některé zahodíme, žádnou výpočetní úsporu nezískáme.

#### 4. Navrhuji nový matematický princip ADN

Zavedl bych proměnnou d, která označuje latentní dimenzi modelu.

Celkový počet dostupných směrů označíme D.

Navrhuji následující obecnou funkci:

    D(d) = min(D_max, ⌊a · d^β⌋)

Kde:

- d = latentní dimenze;
- D(d) = počet naučených směrů;
- a = koeficient škálování;
- β = exponent růstu;
- D_max = maximální povolený počet směrů.

Exponent nám umožňuje testovat různé varianty:

| Exponent β | Charakter růstu |
| --- | --- |
| 0,25 | Velmi pomalý |
| 0,5 | Odmocninový |
| 0,75 | Rychlejší sublineární |
| 1,0 | Lineární |
| 1,5 | Superlineární |
| 2,0 | Kvadratický |

Tím získáme matematicky definovatelnou hypotézu, kterou můžeme ověřovat.

Ještě jedna důležitá věc: směry nemusí být navzájem kolmé. V latentním prostoru s dimenzí 512
můžeme mít více než 512 různých směrových reprezentací, ale jejich nezávislost a skutečná
informační hodnota budou omezené. Proto musíme měřit také jejich podobnost a efektivní počet
skutečně odlišných směrů.

#### 5. Co bychom měli skutečně experimentálně porovnat

Tady bych upravil náš původní experiment.

Nestačí porovnat standardní Transformer s ADN o osmi směrech.

Potřebujeme zjistit, jak se ADN chová při různém počtu směrů.

Navrhuji následující experimentální matici:

| Model | Latentní dimenze | Počet směrů |
| --- | --- | --- |
| Transformer A | 128 | 0 |
| ADN B | 128 | 4 |
| ADN C | 128 | 8 |
| ADN D | 128 | 16 |
| Transformer E | 256 | 0 |
| ADN F | 256 | 8 |
| ADN G | 256 | 16 |
| ADN H | 256 | 32 |
| Transformer I | 512 | 0 |
| ADN J | 512 | 16 |
| ADN K | 512 | 32 |
| ADN L | 512 | 64 |

Tím zjistíme dvě věci:

- Zda větší počet směrů zlepšuje schopnosti modelu.
- Zda větší model skutečně dokáže využít větší počet směrů lépe než malý model.

A to je přesně to, co potřebujeme vědět.

Samozřejmě musíme hlídat výpočetní rozpočet. Jinak bychom mohli mylně připsat zlepšení většímu
počtu směrů, přestože model jednoduše dostal více výpočetních prostředků.

#### 6. Ještě jedna hypotéza, kterou bych přidal

Tady bych šel ještě o krok dál.

Co když počet směrů nebude pevně určený při vytvoření modelu?

Co když si model během trénování dokáže sám vyhodnotit, že potřebuje další směry?

Například:

- Model začne s osmi směry.
- Router se naučí využívat jejich možnosti.
- Zjistí se, že některé směry zpracovávají příliš mnoho různých typů informací.
- Systém vyhodnotí, že je vhodné vytvořit další směry.
- Nové směry se naučí specializovat na dosud nedostatečně pokryté informační vztahy.

Pracovně bych tuto vlastnost nazval:

Adaptive Direction Expansion – ADE.

To už je další výzkumná hypotéza, nikoli samozřejmá vlastnost ADN.

Museli bychom ověřit, zda automatické přidávání směrů skutečně přináší výhodu oproti modelu, který
má počet směrů stanovený předem.

#### 7. Jak bych to nyní začlenil do výzkumu ADN

Původní architekturu bych rozšířil o nový výzkumný princip:

ADN – Adaptive Directional Network

Hlavní vlastnosti:

- Naučená latentní směrová geometrie.
- Dynamické směrování informací.
- Sdílené parametrické struktury.
- Vícesměrové šíření informací.
- Lokální generátory směrových transformací.
- Řídká aktivace směrů.
- Adaptivní škálování počtu směrů podle kapacity modelu.
- Potenciální automatické rozšiřování směrového prostoru během trénování.

#### Můj závěr

Tvoji myšlenku bych určitě nezahazoval. Naopak bych ji považoval za jednu z důležitých částí
výzkumu.

Ale stanovil bych si tři oddělené hypotézy:

- **H6:** Optimální počet směrů roste s latentní dimenzí modelu.
- **H7:** Sublineární nebo jiný řízený růst počtu směrů může být efektivnější než lineární růst.
- **H8:** Model, který dokáže počet směrů adaptivně rozšiřovat, může dosahovat lepších výsledků
  než model s pevně stanoveným počtem směrů.

A ještě jedna věc: nepředpokládal bych, že největší model musí mít nejvíce směrů. Může se ukázat,
že určitá architektura má optimální počet směrů a další přidávání už nepřináší žádný užitek.

Tohle je přesně typ otázky, kterou má smysl nechat rozhodnout experimentem, nikoliv intuicí.

Za mě bych tuto vlastnost přidal už do zadání vývojovému agentovi. Původní test osmi směrů by
totiž ověřoval pouze existenci směrového mechanismu, nikoliv tvoji novou hypotézu o tom, jak se má
celá architektura škálovat.
