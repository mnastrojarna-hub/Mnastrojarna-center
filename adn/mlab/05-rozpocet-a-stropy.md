# Co se dá pořídit za 100 000 Kč měsíčně

> **Stav: ODLOŽENO.** Podklad pro dobu, kdy přijde na řadu vlastní model. Ten se neřeší, dokud
> není zrcadlo ([08-zrcadlo-virtualni-laborator.md](08-zrcadlo-virtualni-laborator.md)).
> Kap. 6 a 7 (rozdělení rozpočtu, cyklus zdokonalování) nejsou platný plán.

> Orientační přepočet rozpočtu na výkon, velikost modelu, paměť a kvalitu. Stav k 30. 12. 2026.
> Ceny a rychlosti se mění; před jakoukoli platbou je potřeba je ověřit u poskytovatele.
> Značky: [Z] ze zdroje, [P] můj přepočet, [O] můj odhad.

## 1. Rozpočet na hodiny výkonu

- Kurz ČNB 30. 12. 2026: 1 USD = 23,108 Kč. [Z] 100 000 Kč = **4 330 USD měsíčně**. [P]
- Pronájem jedné karty NVIDIA H100 na hodinu [Z, srovnávací weby, ne ceníky poskytovatelů]:
  - spolehlivý pronájem na vyžádání: 3,25–4,89 USD;
  - levné nabídky (tržiště, sdílené stroje, přerušitelné): 1,49–2,78 USD;
  - novější karta B200 (180 GB paměti): 6,11–8,99 USD.

| Způsob pronájmu | Hodin H100 za měsíc [P] | To je |
| --- | --- | --- |
| spolehlivý | 900–1 300 | 1–2 karty nepřetržitě |
| levný, přerušitelný | 1 500–2 900 | 2–4 karty nepřetržitě |

Dál počítám se dvěma body: **1 000 a 2 000 hodin měsíčně**.

## 2. Kolik tréninku to je

Kotva z praxe [Z, druhotné zdroje]: projekt nanochat natrénoval model s 1,9 mld. parametrů na
38 mld. tokenů asi za 33 hodin na osmi H100; menší model s 561 mil. parametrů asi za 4 hodiny na
stejném stroji.

Z toho pravidlo [P]: **tokenů za hodinu na jedné H100 ≈ 250 000 000 000 000 000 ÷ počet parametrů.**
Platí pro dobře vyladěný trénink; běžný výzkumný kód bývá 2–5× pomalejší (model LMLM s 382 mil.
parametrů potřeboval až 8 dnů na jedné H100).

| Velikost modelu | Tokenů za hodinu | Tokenů za měsíc (1 000–2 000 h) |
| --- | --- | --- |
| 100 mil. | 2,5 mld. | 2,5–5 bil. |
| 500 mil. | 500 mil. | 0,5–1 bil. |
| 1 mld. | 250 mil. | 250–500 mld. |
| 2 mld. | 125 mil. | 125–250 mld. |
| 5 mld. | 50 mil. | 50–100 mld. |

Kolik tokenů model potřebuje, se liší podle ambice [Z pro kotvy, P pro přepočet]:

| Úroveň tréninku | Tokenů na parametr | Největší model za měsíc |
| --- | --- | --- |
| minimum (nanochat) | 20 | 3,5–5 mld. parametrů |
| poctivě vytrénovaný (jako Huginn: 730 mil. na 336 mld. tokenů), bez smyčky | asi 460 | 0,7–1 mld. parametrů |
| špička mezi malými (Ouro: 1,4 mld. na 7,7 bil. tokenů, 4 průchody smyčkou) | asi 5 500 | 1,4 mld. by trvalo 7–20 let rozpočtu |

**Shrnutí: měsíční rozpočet = jeden poctivě vytrénovaný model o 0,7–1 mld. parametrů bez smyčky.**
Model se 100 mil. parametrů se vytrénuje za den až dva a zbude na desítky pokusů.

**Smyčka výpočet násobí.** Model, který každý token pošle blokem k-krát, stojí při tréninku k-krát
víc. Při čtyřech průchodech vychází měsíční rozpočet na 0,35–0,5 mld. parametrů. [P]

## 3. Paměť

| Kde | Kolik | Poznámka |
| --- | --- | --- |
| Soubor s vahami | 2 GB na 1 mld. parametrů (16 bitů na váhu) [P] | 100 mil. = 0,2 GB |
| Znalosti ve vahách | asi 2 bity na parametr [Z, Allen-Zhu a Li] | 1 mld. parametrů ≈ 250 MB čistých faktů; 100 mil. ≈ 25 MB |
| Paměť karty | 80 GB (H100), 180 GB (B200) [Z] | stačí na trénink modelů do několika miliard parametrů |
| Vnější databáze | prakticky bez stropu [O] | 1 TB disku stojí zlomek rozpočtu a je to asi 4 000× víc než fakta v modelu s 1 mld. parametrů |

To je autorův argument v číslech: znalosti patří do databáze, ne do vah.

## 4. Výkon při provozu [P, hrubě]

- Hodnotitel s 500 mil. parametrů, 1 000 tokenů podkladů, 20 průchodů smyčkou: asi 20 hypotéz za
  sekundu na jedné H100, tedy **řádově milion denně**. Tisíc ohodnocených hypotéz vyjde na
  jednotky korun.
- Velký otevřený jazykový model (desítky miliard parametrů) na jedné kartě: řádově sto tisíc
  krátkých návrhů denně.
- Člověk ověří jeden pokus týdně. Úzké hrdlo tedy není výroba návrhů, ale výběr: jeden z milionů.

## 5. Jak dobré to může být

| Co | Strop | Podklad |
| --- | --- | --- |
| Vlastní obecný jazykový model, 0,7–1 mld. parametrů | úroveň malých otevřených modelů: plynulý text, slabé uvažování; špičkovým modelům se neblíží | špičkové modely vznikají s rozpočtem o čtyři až pět řádů větším [O] |
| Malý model s databází | faktická přesnost modelu 10–25× většího | LMLM: 382 mil. ≈ 7 mld.; RETRO: 25× méně parametrů [Z] |
| Malý model se smyčkou | uvažování nad svou váhovou kategorii | Ouro: 1,4 mld. dorovná modely do 12 mld., ale na 7,7 bil. tokenů; sítě se 7 mil. parametrů porážejí velké modely na hlavolamech [Z] |
| Všech pět dílů v jednom modelu, úzká oblast | možná úroveň obecného modelu 10× většího | nikdo to nepostavil [O] |
| Hypotézy nové fyziky s úspěšností 70–80 % | nedá se koupit výkonem | žádný model žádné velikosti to neukázal; závisí na datech a na zkoušce [O] |

## 6. Rozumné rozdělení rozpočtu [O]

> Neplatí jako plán. Rozdělení počítalo s tréninkem vlastního modelu, který je odložen.

- **Vlastní jádro, 0,3–1 mld. parametrů:** smyčka, databáze, nástěnka, práce ve vlastní řeči
  vektorů. Jeden plný trénink zabere 2–4 týdny rozpočtu; zkoušky na 100 mil. parametrů den.
- **Překladatel a navrhovatel:** hotový otevřený jazykový model, pronajatý na hodiny podle
  potřeby. Netrénuje se, takže nevzniká závislost na placeném rozhraní.
- **Databáze:** disk v řádu terabajtu.
- Orientačně 70 % trénink, 20 % provoz jazykového modelu, 10 % úložiště a rezerva.

## 7. Zdokonalování

> Neplatí jako plán. Týká se vlastního modelu, který je odložen.

Model se nepřepisuje sám. Zlepšuje ho opakovaný cyklus: nová data (literatura, výsledky vlastních
pokusů) → dotrénování → zkouška na pevné sadě z minulosti → nasazení jen tehdy, když nová verze
porazí starou. Při těchto velikostech se jeden cyklus vejde do měsíčního rozpočtu.

## 8. Výhled na pět let [P]

- 100–200 tisíc Kč měsíčně po dobu pěti let je 6–12 mil. Kč, tedy 260–520 tisíc USD.
- V dnešních cenách je to 60 000–240 000 hodin karty H100. Výkon za stejné peníze časem roste,
  takže skutečně to bude víc.
- Trénink úrovně Ouro (1,4 mld. parametrů, 7,7 bil. tokenů, 4 průchody smyčkou) vychází zhruba
  na 170–240 tisíc hodin. To je celý pětiletý rozpočet nebo víc. *(Oprava: původní odhad 43 000
  hodin nezapočítal opakované průchody. Na chybu upozornil druhý oponent,
  [dokument 07](07-oponent-gpt-a-odpoved.md).)*
- Poslední trénink jednoho špičkového modelu z roku 2025 stál podle odhadu Epoch AI asi 490 mil.
  USD a náklady rostou 2–3× ročně [Z]. Celý pětiletý rozpočet je zhruba tisíckrát až dvoutisíckrát
  menší.

## 9. Velký model: parametry a cena provozu

- Firmy se špičkovými uzavřenými modely počty parametrů ani náklady na provoz nezveřejňují.
- Největší modely s volně dostupnými vahami mají podle druhotných zdrojů [Z, neověřeno proti
  kartám modelů] stovky miliard až jednotky bilionů parametrů: zhruba 400 mld., 1 bil., 1,6 bil.
  a nejvýše uváděných 2,4 bil. Při jednom kroku je z toho aktivních jen 13–95 mld.
- Cena jedné běžící kopie [P]: váhy zaberou 2 bajty na parametr, karta B200 má 180 GB a stojí
  6,11–8,99 USD za hodinu.

| Velikost modelu | Paměť | Karet B200 | Měsíčně za jednu kopii |
| --- | --- | --- | --- |
| 400 mld. | 0,8 TB | 5 | 0,5–0,75 mil. Kč |
| 1 bil. | 2 TB | 12 | 1,2–1,8 mil. Kč |
| 2,4 bil. | 4,8 TB | 27 | 2,8–4,1 mil. Kč |

  Úspornější uložení vah (4–8 bitů) cenu sníží na polovinu až čtvrtinu. Jedna kopie obslouží
  desítky souběžných dotazů; velcí provozovatelé jich mají tisíce.
- Natrénovat takový model stojí stovky milionů USD za poslední trénink a celý vývoj několikrát
  víc [Z, Epoch AI].

## 10. Napojení na placené rozhraní velkého modelu

Ceny rozhraní Gemini k prosinci 2026 [Z, srovnávací weby, navzájem si odporují]: levná řada asi
0,25–0,75 USD za milion vstupních a 1,50–3,75 USD za milion výstupních tokenů; vlajková řada
2–4 USD a 10–20 USD; dávkové zpracování za polovinu.

| Co | Objem | Cena [P] |
| --- | --- | --- |
| Jednorázově zpracovat milion článků (10 tisíc tokenů dovnitř, tisíc ven) | 10 mld. + 1 mld. tokenů | levná řada dávkově 2–6 tisíc USD; vlajková 15–60 tisíc USD |
| Provoz: 1 000 hypotéz denně přes vlajkovou řadu | 5 mil. + 1 mil. tokenů denně | asi 1 200 USD měsíčně |
| Provoz: 100 000 hypotéz denně přes vlajkovou řadu | 500 mil. + 100 mil. tokenů denně | asi 120 000 USD měsíčně |
| Volat rozhraní při každém kroku tréninku (300 mld. tokenů) | — | stovky tisíc USD; nepoužitelné |

Co z toho plyne pro návrh:

1. **Přes rozhraní nejde trénovat.** Učení skrz cizí model neprojde a cizí model neumí číst
   vektory našeho modelu. Na hranici proto musí být text nebo strukturovaný záznam. Vlastní řeč
   vektorů může žít jen uvnitř našeho modelu — nebo mezi ním a otevřeným modelem, který si
   provozujeme sami a můžeme ho na ni doladit.
2. **Zpracovat jednou a uložit.** Velký model připraví podklady předem; trénink běží nad uloženými
   daty.
3. **Verze se mění.** Placené modely se nahrazují. Uchovávat původní zdroje a textové rozhraní,
   ne jen vektory jedné verze.
4. **Zkouška na minulosti.** Velký model zná budoucnost vůči dělicímu roku. Poctivá zkouška musí
   stát na výsledcích výpočtů, vlastních pokusů, nebo na datech mladších než jeho znalosti.
5. **Objem patří na levnou řadu nebo na vlastní či otevřený model.** Vlajková řada se hodí na
   malé počty.

## 11. Vlastní stroj doma: pomalý, ale chytrý

Autorova úvaha (30. 12. 2026): dvě karty doma, které najednou spočítají třeba 100 mil. parametrů,
k tomu disk, ze kterého se parametry postupně vyměňují. Model by byl pomalý, ale velký a chytrý.
V jeho nastavení je důležitější inteligence než množství odpovědí.

| Co | Jde to pomalu na malém stroji? | Proč |
| --- | --- | --- |
| Spouštět velký hotový model | ano | paměť karty nahradí disk nebo operační paměť; platí se časem |
| Nechat model déle přemýšlet | ano | víc kol smyčky, víc variant, víc ověřování |
| Natrénovat velký model | ne | trénink stojí výpočet úměrný parametrům × datům; výměna vah z disku obejde paměť, ne výpočet |

**Provoz velkého hotového modelu.** Pravidlo [Z]: sekund na token ≈ velikost modelu na disku ÷
rychlost čtení. Model se 400 mld. parametrů v úsporném uložení (4 bity) má asi 200 GB; z rychlého
disku je to 30–40 s na token, z operační paměti několikrát méně. [P] Jeden průchod ale může
zpracovat mnoho dotazů najednou. Uváděné zkušenosti [Z, neověřeno]: model se 70 mld. parametrů
na kartě se 4 GB paměti 0,5–2 tokeny za sekundu; modely kolem bilionu parametrů minuty na token.

**Trénink velkého modelu.** Model se 100 mld. parametrů potřebuje i při minimu dat (20 tokenů na
parametr) 2 bil. tokenů. Stroj s výkonem jedné H100 zvládne u takového modelu 2,5 mil. tokenů za
hodinu. Vychází to na **zhruba 90 let**. [P]

**Co dvě domácí karty vytrénují.** Při výkonu zhruba jedné H100 [O] a nepřetržitém běhu: poctivě
vytrénovaný model o 0,5–1 mld. parametrů za měsíc, asi 2 mld. za rok. [P]

**Koupit, nebo pronajmout** [Z, srovnávací weby]:

- Karta RTX 5090 (32 GB) stojí v prosinci 2026 asi 6 500–7 500 USD, tedy 3,3–3,6× víc než
  ceníková cena. Dvě karty jsou 300–350 tisíc Kč bez zbytku počítače. [P]
- Pronájem téže karty: 0,70–1,39 USD za hodinu. Koupě se vrátí po 7–14 měsících nepřetržitého
  běhu, bez započtení elektřiny. [P]
- Za 100 000 Kč měsíčně jde pronajmout 4–8 takových karet nepřetržitě. [P]

**Co z toho plyne** [O]:

- „Pomalý, ale chytrý“ jde postavit ze staženého velkého otevřeného modelu, který běží doma
  pomalu a nestojí nic za dotaz. Hodí se jako čtenář, hledač a pisatel místo placeného rozhraní.
- Vlastní trénovaný model zůstává malý (do jednotek miliard parametrů). Jeho inteligenci zvedá
  čas na otázku, databáze a učení z vlastních výsledků, ne velikost.
- Nejvíc inteligence za korunu dává doladění hotového otevřeného modelu na vlastních datech:
  v rešerši doladěný model s 8 mld. parametrů porazil velký obecný model
  ([06-hodnotitel-data.md](06-hodnotitel-data.md)).
- Kupovat hardware má smysl, až bude jisté, že poběží nepřetržitě déle než rok. Do té doby je
  výhodnější pronájem.

## 12. Hotový otevřený model jako základ

Autorova úvaha (30. 12. 2026): netrénovat od nuly, ale stáhnout největší otevřený model, pronajmout
si výkon na víkend, model doladit a pak ho zkopírovat na vlastní železo. Druhý velký model jako
kritik. Odpověď klidně za čtyři hodiny. Na špičky si krátce pronajmout hodně karet.

**Největší otevřený DeepSeek** [Z, druhotné zdroje]: V4-Pro, asi 1,6 bil. parametrů, z toho asi
49 mld. aktivních na jeden token, licence MIT, váhy volně ke stažení. Velikost vah: 2,98 TB
(16 bitů), 1,49 TB (8 bitů), 745 GB (4 bity). Novější a menší je V4.1-Flash: 552 mld. parametrů,
8 mld. aktivních.

**Provoz V4-Pro** [P z cen v kap. 1 a 9]:

| Jak | Co je potřeba | Cena a rychlost |
| --- | --- | --- |
| pronajaté karty, úsporné uložení (4 bity) | 5–6 karet B200 | 31–54 USD za hodinu; víkend (48 h) 34–60 tisíc Kč |
| pronajaté karty, plná přesnost | 17–18 karet B200 | 104–162 USD za hodinu; víkend 115–180 tisíc Kč |
| doma z operační paměti, bez karet | server s asi 1 TB paměti | jednotky tokenů za sekundu [O]; čtyři hodiny = řádově 40 000 tokenů přemýšlení |

Podklad k poslednímu řádku [Z, zpráva z komunity]: starší model se 671 mld. parametrů (37 mld.
aktivních) běžel na serveru s 512 GB paměti rychlostí 4,2 tokenu za sekundu. Rychlost určuje počet
aktivních parametrů a propustnost paměti, ne počet jader.

**Doladění V4-Pro** [P]:

- Výpočet se řídí aktivními parametry: asi 5 mil. tokenů za hodinu na výkon jedné H100.
- Uzel s osmi kartami B200 (odhadem výkon 16 karet H100 [O]): miliarda tokenů asi za 12 hodin,
  víkend asi 4 mld. tokenů, cena 54–80 tisíc Kč.
- V praxi počítat s 2–5× nižší rychlostí. Doladění na desítkách tisíc označených příkladů je
  otázka hodin.
- Neověřeno: jestli běžné nástroje doladění takto velkého modelu na osmi kartách zvládnou bez
  vlastních úprav. S menším modelem je to výrazně jednodušší.

**Špičky výkonu.** Pronájem se účtuje po vteřinách, takže krátké nasazení deseti a více karet jde.
Váhy je potřeba držet na cloudovém disku, jinak se pokaždé přenášejí stovky gigabajtů. Velké
sestavy nebývají vždy hned volné. [O]

**Co otevřený model umožní navíc** [O]:

- Vlastní řeč vektorů může přejít hranici: otevřený model jde doladit, aby četl vektory malého
  modelu. Přes placené rozhraní to nejde.
- Žádná platba za dotaz a žádná závislost na cizí službě.
- Dva různé velké modely jako kritici dávají částečně nezávislé názory.

**Meze** [L, dokument 06]:

- Velké modely jako hodnotitelé odfiltrují nesmysly, ale výsledky pokusů v přírodních vědách
  předpovídají slabě (14–26 %) a nepoznají, kdy se mýlí. Pravdu dodá výpočet nebo pokus.
- Hodnotitel, který se učí jen z názoru jiných modelů, se nezlepšuje; jen se s nimi shoduje.
  Zdokonalování potřebuje výsledky z reality.
- Doladěný otevřený model může v úzké úloze porazit obecné špičkové modely. Obecně za nimi zůstává.

## Zdroje

- Kurz: ČNB, kurzovní lístek 30. 12. 2026.
- Ceny karet: srovnávací přehledy z roku 2026 (computingforgeeks.com, aliteq.com, shattered.io,
  runpod.io). Přehledy si navzájem odporují až o desítky procent.
- nanochat: github.com/karpathy/nanochat a odvozené kopie; počty tokenů jsou z druhotných zdrojů.
- Náklady na trénink špičkových modelů: Epoch AI (epoch.ai), *The rising costs of training frontier
  AI models* (arXiv:2405.21015).
- Velikosti otevřených modelů: přehledy z roku 2026 (sebastianraschka.com, rits.shanghai.nyu.edu),
  Arcee Trinity Large Technical Report (arXiv:2602.17004).
- Ceny rozhraní Gemini: ai.google.dev/gemini-api/docs/pricing a srovnávací weby.
- Ceny RTX 5090: přehledy z prosince 2026 (thundercompute.com, freakyjolly.com, shattered.io).
- Spouštění velkých modelů po vrstvách z disku: popis projektu AirLLM (dev.to), *Layer-wise CPU-GPU
  Scheduling for LLM Inference on Memory-Limited Consumer GPUs* (arXiv:2611.01393).
- DeepSeek V4-Pro: přehledy z roku 2026 (ai-tldr.dev, inferbase.ai, cryptobriefing.com).
- Provoz velkých modelů z operační paměti: openclawdc.com; návod k llama.cpp na huggingface.co.
- Huginn (arXiv:2610.23036), Ouro (arXiv:2510.25741), LMLM (arXiv:2505.15962), RETRO
  (arXiv:2112.04426), kapacita vah: Allen-Zhu a Li (arXiv:2404.05405).
