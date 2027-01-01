# Hodnotitel hypotéz: co je změřeno a na čem ho trénovat

> **Stav: ODLOŽENO.** Vlastní hodnotitel se neřeší, dokud není zrcadlo. Prvním sítem je program,
> ne model ([08-zrcadlo-virtualni-laborator.md](08-zrcadlo-virtualni-laborator.md)).
> Dál platí kap. 4 a 6: štítky z vlastních výpočtů a pokusů jsou hlavní náskok. Archiv MLabu je
> sbírá od prvního dne.

> Podklad k vlastnímu hodnotiteli. Hodnotitel je model, který z mnoha navržených hypotéz vybere
> ty, které má smysl ověřit pokusem. **Žádný experiment neproběhl.**
> Značky: [L] doloženo abstraktem práce, kterou jsem otevřel; [R] tvrdí rešerše pomocného agenta,
> sám jsem neověřoval; [O] můj odhad.

## 1. Proč právě hodnotitel

Návrhů jde vyrobit statisíce denně, člověk ověří jeden pokus týdně
([05-rozpocet-a-stropy.md](05-rozpocet-a-stropy.md), kap. 4). O výsledku ústavu tedy rozhoduje
výběr. Je to zároveň díl, kde dává smysl vlastní trénink.

## 2. Co je změřeno [L]

| Úloha | Výsledek | Práce |
| --- | --- | --- |
| Předpovědět výsledek pokusu ve fyzice, chemii a biologii (405 úloh) | velké modely 14–26 %, odborníci asi 20 %; jistota modelu o správnosti nic neříká | Sehwag 2026 (SciPredict) |
| Která ze dvou výzkumných myšlenek dopadne líp (výzkum AI) | doladěný model s vyhledáváním 77 %; v jedné oblasti 64,4 % proti 48,9 % u odborníků; velký model bez doladění na úrovni hodu mincí | Wen 2025 |
| Totéž, malý model | model s 8 mld. parametrů: 30 % bez doladění, 77,1 % po doladění; velký obecný model 61,1 % | Mule 2026 |
| Předpovědět výsledky neurovědních pokusů modelem trénovaným od nuly | 124 mil. parametrů na 1,3 mld. tokenů oborové literatury dosáhne úrovně odborníků | Luo 2024 |
| Vybrat stabilní krystaly mezi navrženými | F1 0,57–0,82 | Riebesell 2023 (Matbench Discovery) |
| Předpovědět budoucí objevy z literatury | až o 400 % lépe, když model počítá i s tím, kde se pohybují vědci | Sourati, Evans 2023 |
| Předpovědět dopad vlastních nápadů na strojové učení | nejlepší velký model vysvětlí polovinu rozptylu výsledků | Bansal 2026 |
| Nápady velkého modelu po skutečném provedení | hodnocení klesne výrazně víc než u nápadů odborníků | Si 2025 |

## 3. Co z toho plyne [O]

- **Hodnotitel je reálný a malý model na něj stačí.** Doladění na skutečných výsledcích rozhoduje
  víc než velikost: malý doladěný model porazil velký obecný.
- **Reálný cíl je lepší výběr, ne věštec.** Dosažené výsledky jsou „výrazně lépe než náhoda nebo
  odborník“, ne „čtyři z pěti“.
- **Úspěšnost 70–80 % u průlomových hypotéz nepodporuje nic.** U výsledků pokusů v přírodních
  vědách jsou dnes velké modely na 14–26 % a neumějí poznat, kdy se mýlí.
- **Novost a pravděpodobnost je potřeba hodnotit zvlášť.** Nápady modelů vypadají nově, ale po
  provedení ztrácejí víc než lidské.

## 4. Úskalí

- **Únik budoucnosti.** Zkouška na minulosti platí jen tehdy, když žádný díl systému nezná data
  po dělicím roce — ani hotový model, který překládá text do vektorů. Existují modely trénované
  s datovým stropem pro každý rok (He 2025); obecná úskalí popisuje Paleka 2025. [R]
- **Štítek „později publikováno nebo citováno“ měří pozornost, ne pravdu.** Výsledky, které se
  nepodařilo zopakovat, bývají citované víc. [R]
- **Záporné výsledky se nepublikují.** Štítků „vyvráceno“ je v literatuře málo. Otevřená sada
  potvrzených a vyvrácených tvrzení pro fyziku nebo materiály se nenašla. [R]

## 5. Data pro začátek [R]

| Zdroj | K čemu | Poznámka |
| --- | --- | --- |
| arXiv, metadata a abstrakty | literatura s přesnými daty pro dělení v čase | metadata volně; plné texty mají licenci podle článku |
| OpenAlex | citace a propojení prací | asi 450 mil. záznamů |
| Matbench Discovery, OQMD | tvrdý štítek: stabilita materiálu z výpočtu | OQMD asi 1,4 mil. materiálů |
| Sada supravodičů odvozená ze SuperCon | první tvrdý štítek fyzikální vlastnosti | 7 935 sloučenin (Ramasamy 2026) |

Nejpraktičtější začátek: materiály, protože tam existuje štítek, který není názor. K tomu
literatura z fyziky pevných látek a kvantové fyziky s dělením v čase.

## 6. Kde je náskok [O]

Největší práce nejsou parametry, ale štítky. Každý vlastní pokus dá jeden štítek „potvrzeno“ nebo
„vyvráceno“, který nikdo jiný nemá — včetně záporných, které se jinak nepublikují. To je obsah
cyklu zdokonalování z dokumentu 05: model se zlepšuje tím, že se učí z výsledků vlastních pokusů.

## 7. Existuje to už? [R]

Systém, který by spojil malý model trénovaný od nuly, vyhledávání v literatuře ve více průchodech,
kalibrovanou pravděpodobnost a trénink s dělením v čase ve fyzice nebo materiálech, rešerše
nenašla. Nejbližší kusy: předpovědi událostí s vyhledáváním nad velkým modelem (Halawi 2024),
předpověď výsledků výzkumu AI (Wen 2025), malý model od nuly bez vyhledávání (Luo 2024).

## Literatura

Existence, názvy a autoři ověřeny 30. 12. 2026 proti arXivu.

- Sehwag a kol. 2026 — *SciPredict: Can LLMs Predict the Outcomes of Scientific Experiments in
  Natural Sciences?* arXiv:2604.10718
- Wen a kol. 2025 — *Predicting Empirical AI Research Outcomes with Language Models.*
  arXiv:2506.00794
- Mule a kol. 2026 — *Teaching Language Models to Forecast Research Success Through Comparative
  Idea Evaluation.* arXiv:2605.21491
- Luo a kol. 2024 — *Matching domain experts by training from scratch on domain knowledge.*
  arXiv:2405.09395
- Luo a kol. 2024 — *Large language models surpass human experts in predicting neuroscience
  results.* arXiv:2403.03230
- Riebesell a kol. 2023 — *Matbench Discovery.* arXiv:2308.14920
- Sourati, Evans 2023 — *Accelerating science with human-aware artificial intelligence.*
  arXiv:2306.01495
- Bansal a kol. 2026 — *Can LLMs predict the outcomes of machine learning experiments?*
  arXiv:2610.22599
- Si a kol. 2025 — *The Ideation-Execution Gap.* arXiv:2506.20803
- Halawi a kol. 2024 — *Approaching Human-Level Forecasting with Language Models.*
  arXiv:2402.18563
- Krenn, Zeilinger 2019 — *Predicting Research Trends with Semantic and Neural Networks with an
  application in Quantum Physics.* arXiv:1906.06843
- He a kol. 2025 — *Chronologically Consistent Large Language Models.* arXiv:2502.21206
- Paleka a kol. 2025 — *Pitfalls in Evaluating Language Model Forecasters.* arXiv:2506.00723
- Ramasamy a kol. 2026 — *How Training Labels and Physical Descriptors Shape Predictions of
  Superconducting Transition Temperatures.* arXiv:2612.47067
- Ajith a kol. 2026 — *PreScience: A Dataset and Benchmark for Scientific Forecasting.*
  arXiv:2602.20459
