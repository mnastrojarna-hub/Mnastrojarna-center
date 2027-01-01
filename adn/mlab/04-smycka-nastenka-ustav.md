# Smyčka, databáze, nástěnka — a výzkumný ústav

> **Stav: ZÁZNAM ÚVAH.** Kap. 5 a 6 platí (nové vzniká ve smyčce návrh → zkouška → výběr; kde
> ověřovat jde a kde ne) a navazuje na ně [08-zrcadlo-virtualni-laborator.md](08-zrcadlo-virtualni-laborator.md).
> Kap. 2–4 (malá síť) jsou odložené spolu s vlastním modelem. Kap. 7 a 8 nahradilo rozhodnutí
> v dokumentu 08.

> Pokračování [rozboru původní myšlenky](03-puvodni-myslenka.md). Zaznamenává, kam autor myšlenku
> 30. 12. 2026 posunul, co k tomu říká literatura a jaký je můj závěr.
> **Žádný experiment neproběhl.** Značky: [L] doloženo prací, kterou jsem otevřel; [O] můj odhad.

## 1. Kam se myšlenka posunula

Autorova slova, upravená jen do bodů:

1. **Smyčka.** Síť se pouští dokola — jednou, pětkrát, desetkrát. Poslední vrstva rozhoduje, jestli
   se pošle znovu, nebo se výsledek zapíše. První vrstva ví, kolikátý je to běh, a podle toho
   „trošičku koriguje“.
2. **Znalosti mimo síť.** „Znalosti lidstvo vyřešilo knihami už před tisíci lety a dnes to řeší
   internet.“ Síť nemusí všechno vědět; stačí, když si nadějné poznatky umí zapsat nebo dohledat.
3. **Nástěnka.** Z běhů vznikne 10–50 variant. Informace nemají nikdy jít celé z jednoho zdroje —
   ke každému tématu existuje padesát názorů. Nástěnka se pak použije pro finální zpracování.
4. **Klíčová otázka.** Jak zařídit, aby to, co vzniká, bylo nové a ne přečtené na internetu.
5. **Cíl.** Automatizovaný výzkumný ústav: pokročilé letecké technologie, antigravitace, kvantová
   fyzika, materiály. Role: někdo, kdo chrlí nápady; kvantový fyzik; teoretický fyzik; CAD jako
   nástroj rychlého ověřování — to je první fáze. Ústav má fungovat i po autorově smrti. Vzor:
   Honda Research Institute pro 21. století.

Body 1–3 jdou číst dvěma způsoby: jako **stavbu jedné malé sítě** (kap. 2–4), nebo jako **stavbu
celého systému** z více modelů a nástrojů (kap. 5–7). Bod 5 ukazuje, že autorovi jde o to druhé.

## 2. Jako malá síť: co je hotové [L]

| Díl | Stav | Co se ví |
| --- | --- | --- |
| Smyčka na hlavolamech | funguje | Síť s 13,6 mil. parametrů: Sudoku 98,4 %, ARC-AGI-1 59,5 % (Shakhvalieva 2026). Výhrada: u TRM vzniká většina přesnosti už v prvním průchodu, hlasování přes 1000 variant zadání přidává asi 11 bodů a bez identifikátoru úlohy je výsledek nula (Roye-Azar 2025). |
| Smyčka na jazyce, malý model | nefunguje | „Žádný spolehlivý přínos“ (Rauba 2026). Model s 28 mil. parametrů porazí stejně velký obyčejný, ale prohraje se stejně hlubokým, při zhruba 175× dražším kroku (Sirivella 2026). |
| Smyčka na jazyce, velký model | funguje | Od stovek milionů parametrů a stovek miliard tokenů: Ouro 1,4 a 2,6 mld. parametrů na 7,7 bil. tokenů dorovná modely do 12 mld. (Zhu 2025); 730 mil. na 336 mld. tokenů (Huang 2026); 770 mil. porazí obyčejný model s 1,3 mld. (Fein-Ashley 2026). |
| Poslední vrstva rozhoduje o dalším běhu | křehké, malý přínos | Většina tréninků uvázne v mělkém zastavování, pokud se nezmění počáteční nastavení (Sapunov 2026). Úspora výpočtu bývá nadhodnocená (Wu 2026). TRM zastavení používá jen při tréninku. |
| První vrstva zná číslo běhu | běžné | Universal Transformer (2018); kódování kroku zlepšuje smyčkové modely (Xu 2024). |
| Znalosti v databázi místo ve vahách | funguje i u malých | Model s 382 mil. parametrů a databází 54,6 mil. faktů dorovná ve faktické přesnosti LLaMA2-7B; trénink do 8 dnů na jedné kartě H100 (Zhao 2025). Model s 360 mil. má nižší perplexitu než modely trénované na 40× víc dat (Feldman 2026). Výhrada: malé modely získají hlavně v perplexitě, v přesnosti odpovědí víc získají velké (Singh 2026). |
| Nástěnka: prosté sloučení průchodů | skoro nic | Poslední stav 60,8 % → průměr průchodů 61,8 % → naučené váhy 62,3 % (LoopSight, Wang 2026). |
| Nástěnka: různé varianty a výběr | funguje | Šum v každém kroku, 20–100 souběžných běhů, výběr hlavou, která odhaduje správnost: Sudoku 87,4 → 98,75 % (PTRM, Sghaier 2026). Řízená paměť předpovědí: 60,8 → 67,4 % (LoopSight). |

**Nejbližší práce k celku:** Frey a kol. 2026, *Think Harder or Know More?* — model s asi 200 mil.
parametrů, každá vrstva se točí až 3–7×, naučené zastavení, k tomu paměťové banky. Smyčky pomáhají
matematice, paměť úlohám na běžné znalosti. Banky jsou ale naučené parametry (asi 10 mil.), ne
vnější databáze, a nástěnka tam není.

## 3. Jako malá síť: co hotové není [O]

Rešerše nenašla:

- malou síť trénovanou od nuly, která mezi průchody čte z **vnější** databáze;
- nástěnku 10–50 kandidátů, kterou čte najednou naučený finální průchod;
- hlavu, která volí mezi „znovu“ a „zapsat kandidáta“;
- všech pět dílů dohromady.

Výhrada: hledal pomocný agent; já jsem ověřil, že 36 citovaných prací existuje a že klíčová čísla
sedí. Že se něco nenašlo, není důkaz, že to neexistuje.

## 4. Závěr k malé síti [O]

- **Mezera tu je, ale je to mezera na článek, ne na průlom.** Každý díl zvlášť dává jednotky bodů,
  nebo funguje až ve velkém měřítku.
- **Jazyk je mimo rozpočet výzkumu.** Jeden model velikosti LMLM se zaplatit dá (8 dnů na H100,
  při 2,50 USD za hodinu asi 480 USD — můj přepočet). Výzkum s kontrolními modely, laděním
  a opakováním je řádově víc.
- **Levně jde jen umělá úloha**, která chce zároveň víc kroků a dohledávání faktů. Nejlepší
  myslitelný výsledek je slušný odborný článek.
- **Pro autorův cíl tahle síť není potřeba** — viz dál.

## 5. Jako systém: totéž o patro výš

Stejné schéma funguje na úrovni celých modelů a nástrojů, a tam je prokázané [L]:

- **AlphaEvolve** (Novikov 2025): jazykový model navrhuje úpravy programu, automatický kontrolor
  je boduje, nejlepší se vracejí do zásoby a jede se dokola. Našel mimo jiné účinnější plánovací
  algoritmus pro datová centra.
- **Co-Scientist** (Gottweis 2025): agenti hypotézy generují, kritizují a zlepšují; vybírá se
  turnajem.
- **The AI Scientist** (Lu 2024): nápad → kód → pokus → článek → simulovaná recenze.

Žádný z nich netrénuje vlastní síť. Skládají hotové modely do smyčky s kontrolorem.

Autorovy role v tom schématu:

| Autorova role | Část systému |
| --- | --- |
| ten, kdo chrlí nápady | navrhovatel — hodně variant, i divokých, z různých zdrojů |
| teoretický a kvantový fyzik | kritici — rozměry, zákony zachování, soulad s provedenými měřeními, co už je v literatuře |
| CAD | ověřovač výpočtem — geometrie, pevnost, vyrobitelnost |
| nástěnka | archiv hypotéz se stavem (navrženo / vyvráceno / prošlo výpočtem / čeká na pokus) a s důvodem |
| — | **pokus v laboratoři: v autorově výčtu chybí** |

Odpověď na klíčovou otázku z bodu 4: nové nevzniká v síti, ale ve smyčce **návrh → zkouška →
výběr**. O tom, jestli je výsledek nový a pravdivý, rozhoduje zkouška, kterou nejde okecat.

## 6. Kde ústav ověřovat může a kde ne [O]

- **Konstrukce, aerodynamika, pevnost, materiály.** Ověřovač výpočtem existuje. Systém tu může
  navrhnout věc, kterou nikdo nenapsal, a spočítat, že funguje.
- **Antigravitace, jiné dimenze.** Ověřovač výpočtem neexistuje. Simulace obsahuje jen známou
  fyziku, a ta říká ne: gravitaci nejde odstínit, antihmota padá dolů stejně jako hmota (měření
  ALPHA-g v CERN, 2023) a pokusy s „gravitačním stíněním“ se nepodařilo zopakovat. *(Tato tři
  tvrzení uvádím z hlavy, dnes jsem je neověřoval.)* Novou fyziku může potvrdit jen pokus.
  Systém tu umí tři věci: hledat rozpory v teoriích, navrhovat levné rozhodující pokusy a třídit
  tvrzení podle toho, jestli se dají ověřit.
- **Svědectví a uniklé dokumenty.** Patří na nástěnku jako hypotézy, ne jako data. Příklad
  postupu: tvrzení o stabilním prvku 115 → ověřitelná předpověď → prvek 115 (moscovium) byl
  vyroben v roce 2003 a jeho známé izotopy se rozpadají do sekundy *(z hlavy)* → stav „v popsané
  podobě nepotvrzeno“.
- **Hlavní riziko.** Jazykové modely umějí psát fyziku, která zní přesvědčivě. Bez tvrdého
  ověřovače bude ústav vyrábět přesvědčivý text. Jeho hodnota je v tom, že umí říct „tohle
  neplatí“ a pamatuje si proč.

## 7. Co by byla první fáze [O]

> Nahrazeno dokumentem 08: první fází je dokončení MCADu a nad ním MLab.

- Jedna smyčka: navrhovatel → kritici → výpočet → nástěnka.
- Jedna úzká oblast, kde je ověřovač hotový — autorův CAD.
- Měřítko úspěchu: systém najde návrh, který projde výpočtem a odborník potvrdí, že je nový
  a užitečný.
- Náklady: hlavně provoz pronajatých modelů; žádný trénink na grafických kartách.
- Co je na tom vlastní: smyčka, ověřovače, archiv a výsledky. Model ne. Malé vlastní sítě mohou
  přijít později jako úzké nástroje, které si velký model volá (tak rekurzivní sítě vidí
  i Shakhvalieva 2026).
- Trvání po autorově smrti je otázka právní formy, peněz a lidí, ne techniky. Tento dokument ji
  neřeší.

## 8. Jak autor rozhodl (30. 12. 2026)

1. ADN jako nová síť se nestaví; vlastní model je odložen, dokud není zrcadlo.
2. Ústav začíná zrcadlem: dokončit MCAD a nad ním postavit MLab jako jeho nástavbu.
3. První oblast je ta, kde ověřovač už je — MCAD. Další obory přibývají v MLabu.

Podrobnosti: [08-zrcadlo-virtualni-laborator.md](08-zrcadlo-virtualni-laborator.md).

## Literatura

Existence, názvy a autoři ověřeny 30. 12. 2026 proti arXivu; čísla v textu jsou z abstraktů nebo
z plného textu, který jsem otevřel.

**Smyčkové sítě a jejich kritika**

- Roye-Azar a kol. 2025 — *Tiny Recursive Models on ARC-AGI-1: Inductive Biases, Identity
  Conditioning, and Test-Time Compute.* arXiv:2512.11847
- Shakhvalieva a kol. 2026 — *What Limits Recursive Reasoning Models.* arXiv:2609.39967
- Rauba a kol. 2026 — *Tiny Autoregressive Recursive Models.* arXiv:2603.08082
- Sirivella a kol. 2026 — *Evaluating Tiny Recursive Models Across Training for Code Generation.*
  arXiv:2608.29376
- Zhu a kol. 2025 — *Scaling Latent Reasoning via Looped Language Models* (Ouro). arXiv:2510.25741
- Huang a kol. 2026 — *Towards Looped Models Done Right, Part I.* arXiv:2610.23036
- Fein-Ashley a kol. 2026 — *Solve the Loop: Attractor Models for Language and Reasoning.*
  arXiv:2605.12466
- Sapunov 2026 — *Universal Transformers Need Memory.* arXiv:2604.21999
- Wu a kol. 2026 — *Do Halting Heads Really Save Compute in Looped Language Models?*
  arXiv:2610.32246
- Xu, Sato 2024 — *On Expressive Power of Looped Transformers.* arXiv:2410.01405
- Graves 2016 — *Adaptive Computation Time for Recurrent Neural Networks.* arXiv:1603.08983
- Banino a kol. 2021 — *PonderNet: Learning to Ponder.* arXiv:2107.05407

**Znalosti mimo síť**

- Borgeaud a kol. 2021 — *Improving language models by retrieving from trillions of tokens*
  (RETRO). arXiv:2112.04426
- Zhao a kol. 2025 — *Pre-training Limited Memory Language Models with Internal and External
  Knowledge* (LMLM). arXiv:2505.15962
- Feldman a kol. 2026 — *Co-LMLM: Continuous-Query Limited Memory Language Models.*
  arXiv:2607.07707
- Singh a kol. 2026 — *To Memorize or to Retrieve.* arXiv:2604.00715
- Graves a kol. 2014 — *Neural Turing Machines.* arXiv:1410.5401

**Nástěnka a spojení dílů**

- Wang a kol. 2026 — *LoopSight: Looped Vision Transformers with Gated Prediction Memory.*
  arXiv:2611.28575
- Sghaier a kol. 2026 — *Probabilistic Tiny Recursive Model.* arXiv:2605.19943
- Frey a kol. 2026 — *Adaptive Loops and Memory in Transformers: Think Harder or Know More?*
  arXiv:2603.08391

**Systémy, které hledají nové výsledky**

- Novikov a kol. 2025 — *AlphaEvolve: A coding agent for scientific and algorithmic discovery.*
  arXiv:2506.13131
- Gottweis a kol. 2025 — *Accelerating scientific discovery with Co-Scientist.* arXiv:2502.18864
- Lu a kol. 2024 — *The AI Scientist: Towards Fully Automated Open-Ended Scientific Discovery.*
  arXiv:2408.06292
