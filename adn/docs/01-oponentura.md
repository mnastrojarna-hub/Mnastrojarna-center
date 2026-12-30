# Oponentura návrhu ADN

> **Stav: UZAVŘENÁ VĚTEV.** Závěr oponentury platí: do ADN neinvestovat. Pokusy navržené
> v kap. 7 a 9 se neprovádějí. Platný směr: [08-zrcadlo-virtualni-laborator.md](08-zrcadlo-virtualni-laborator.md).

> **Žádný experiment neproběhl.** Tento dokument je rozbor návrhu
> „na papíře“ — tedy textů v [00-puvodni-zadani.md](00-puvodni-zadani.md). Tehdejší plán experimentu je
> v [02-plan.md](02-plan.md).

Každé podstatné tvrzení má značku, aby bylo jasné, o co se opírá:

- **[M]** matematický fakt — platí pro jakékoli hodnoty vah; dá se ověřit příkazem
  `python3 adn/tools/overeni_identit.py` (stačí numpy, nic se netrénuje),
- **[L]** opřeno o literaturu (seznam na konci),
- **[O]** můj odhad — experiment ho může vyvrátit.

---

## 1. Závěr předem

**Experiment má smysl udělat — jako levný test jedné úzké otázky, ne jako ověření „nové
architektury neuronové sítě“.** [O]

1. **Skoro přesně tahle konstrukce už vyšla.** V září 2026 ji publikoval tým z Alibaby pod názvem
   IntBMoE: každá vrstva má zásobu sdílených bází, z nich se přes naučenou tabulku koeficientů
   skládá 8 bloků, router pošle každý token do 2 z nich a k tomu běží jeden stále zapnutý
   základní blok. Tedy osm směrů, hlavní + vedlejší, sdílená báze i `W0` — včetně čísel. Starší
   stavební díly (směrování 2 z 8 jako v Mixtralu, míchání vah, sdílená báze, regularizace
   routeru) jsou známé roky. Rozdíl je v cíli: IntBMoE konstrukcí zlepšuje velký model se
   šestinásobkem parametrů, nezmenšuje ho. Tam, kde se směrování měřilo při stejném celkovém
   počtu parametrů, vychází proti obyčejnému modelu zhruba nastejno (kap. 4, otázka 2). [L]
2. **Vzorec sám nic nešetří.** `W0` je stejně velká jako celá původní matice; báze a koeficienty
   jsou navíc. Při stejné šířce má ADN ve feed-forward části 1,3× až 5× víc parametrů než
   Transformer a stojí stejně nebo dvakrát tolik výpočtu. Méně parametrů nebo výpočtu může mít
   jen s užším blokem (v příkladu 101–381 neuronů místo 512) — a jestli to model unese, je
   přesně to, co je třeba změřit. „Méně než osm nezávislých matic“ platí, jenže osm nezávislých
   matic nikdo jako protivníka nenavrhuje. [M]
3. **Řídký výběr směrů šetří jen proti počítání všech osmi, ne proti Transformeru.** Transformer
   počítá jeden blok; ADN s hlavní a vedlejší větví dva. Nejlevnější možná ADN (jediný směr)
   stojí stejně jako Transformer, nikdy méně. A úspora parametrů je jen na disku: při výpočtu
   musí být v paměti sestaveno všech osm matic. [M]
4. **Osm směrů je osm bodů v K-rozměrném prostoru.** Každý směr je plně určen K čísly; 8, 64
   i 400 směrů nad čtyřmi bázemi dává pořád jen čtyřrozměrnou rodinu matic. Síť stejné stavby,
   jejíž router vydá ta čísla rovnou a žádnou tabulku směrů nemá, pokryje všechno, co ADN.
   Tahle kontrola v zadání chybí a je ze všech nejdůležitější. [M]
5. **Výchozí premisa neplatí.** Standardní vrstva není „jedna univerzální transformace“. Běžný
   feed-forward blok použije pro každý vstup jinou lineární transformaci a jeho stovky neuronů
   jsou už teď naučené směry, které se zapínají podle vstupu. ADN k nim přidává osm hrubých
   režimů. [M]
6. **Syntetické úlohy neumí otestovat hlavní slib.** Slib zní „menší jazykový model se stejnými
   schopnostmi“. Algoritmické úlohy vyřeší malý model beze zbytku, takže na nich není co
   komprimovat. Ověří mechaniku routeru; o kompresi jazykových modelů neřeknou nic. [O]
7. **Komprese 100–400× je vyloučená, řádová velmi nepravděpodobná.** Měření ukazují, že jazykové
   modely ukládají nejvýš kolem 2 bitů znalostí na parametr, skoro nezávisle na architektuře —
   a že směrování na tom nic nemění. Stokrát menší model by potřeboval 200 bitů na parametr; do
   jednoho čísla se jich vejde 32. Reálně se hraje o procenta až desítky procent. [L] [O]
8. **Zadání experimentu nahrává ADN.** Stejné learning rate pro obě architektury, tři seedy,
   druhé optimalizační kolo jen pro ADN, chybějící kontrolní varianty a žádné předem dané
   kritérium úspěchu. S takovým nastavením vyjde „ADN je slibná“ skoro vždy. [O]

**Co je na zadání dobře.** Vyžaduje plnohodnotnou kontrolní skupinu, rozlišuje úsporu parametrů
od úspory výpočtu, předepisuje kategorie potvrzeno / nepotvrzeno / vyvráceno, zakazuje ladit na
testovacích datech, upozorňuje, že router musí být opravdu řídký, a samo si žádá experiment, který
může myšlenku shodit. To je lepší hygiena, než bývá zvykem. Slabé není to, co v zadání je, ale co
v něm chybí.

**Co na něm dobře není, a netýká se to techniky.** Ani jeden ze tří textů myšlenku nezpochybní.
Přibývají názvy (Adaptive Direction Scaling, Adaptive Direction Expansion), vlastnosti (osm)
a hypotézy (osm) — a změřená není žádná. Názvy dodávají myšlence váhu, kterou zatím nemá.

---

## 2. Co návrh vlastně tvrdí

Tři části zadání popisují tři různé věci:

| | Část A (zadání agentovi) | Část B (návrh architektury) | Část C (škálování) |
| --- | --- | --- | --- |
| Počet směrů | 8 | 16 / 64 / 128 / 400 | 4–64 podle šířky, výhledově 512–1000 |
| Aktivní větve | 1 hlavní + 1 vedlejší | 1 hlavní + 4 vedlejší | 1 hlavní + 3 vedlejší |
| Na čem se měří | syntetické úlohy | perplexita, jazykové benchmarky | — |
| Co se slibuje | „vyšší efektivita“ | méně parametrů i výpočtu při stejných schopnostech | zákon růstu počtu směrů |

Před experimentem musí existovat **jedna** definice. Návrh je v plánu, kap. 2.

**Slovo „směr“ má tři významy.** V části B je to „naučený vektor v latentním prostoru“, ve vzorci
je to transformační matice `W(d)` a v popisu chování „informační cesta“. V implementaci to jsou tři
různé objekty: klíč, podle kterého router vybírá (vektor délky d), řádek koeficientů (K čísel)
a matice z nich složená. „Směrová geometrie“ a „vzájemné naučené vztahy směrů“ nemají v návrhu
žádný mechanismus, kterým by do výpočtu vstupovaly — podobnost dvou klíčů ovlivní jen to, jak často
si je router plete.

**„Zachování směru“ a „změna směru“ nejsou definované.** Předpokládají, že token „je v nějakém
směru“ a další vrstva ho v něm buď nechá, nebo přesměruje. Generátory jsou ale podle zadání
lokální: směr č. 3 ve druhé vrstvě nemá se směrem č. 3 ve třetí vrstvě nic společného. Bez
společné identity směrů napříč vrstvami není co zachovávat. Buď to z návrhu vypadne, nebo se to
doplní (router dostane i informaci, který směr vybrala předchozí vrstva) a otestuje zvlášť.

Poznámka k původu: věta „směry nejsou pevně definované geometrickým útvarem“ naznačuje, že původní
představa byla prostorová a GPT ji přeložilo do „naučených vektorů“ a vzorce. Všechno níže je
kritika **toho překladu**. Původní představu autor následně popsal; její rozbor je
v [03-puvodni-myslenka.md](03-puvodni-myslenka.md).

---

## 3. Matematický rozbor

Značení (zadání používá `d` jednou pro směr a jednou pro šířku modelu a `K` jednou pro báze
a jednou pro aktivní směry; tady je každý symbol jen jeden):

| Symbol | Význam |
| --- | --- |
| d | šířka modelu (latentní dimenze) |
| h | šířka skryté vrstvy feed-forward bloku, obvykle 4·d |
| FFN | feed-forward blok jedné vrstvy: `y = W₂ · σ(W₁ · x)` |
| s | index směru, 1 … D |
| D | počet směrů |
| K | počet sdílených bází `B_k` |
| r | hodnost (rank) jedné báze, je-li nízkorozměrná: `B_k = U_k · V_kᵀ` |
| p(x) | váhy routeru přes směry pro vstup x: nezáporné, součet 1; při výběru „hlavní + vedlejší“ jsou nenulové jen dvě |
| α | tabulka koeficientů D × K; řádek `α_s` říká, jak je směr s namíchán z bází |

Vzorec ze zadání v tomto značení: `W(s) = W0 + Σ_k α[s,k] · B_k`.

### 3.1 Parametry a výpočet: záleží na tom, s čím se porovnává [M]

Feed-forward část jedné vrstvy, d = 128, h = 512, D = 8 směrů, K = 4 báze, r = 8. Nejdřív
**při stejné šířce** jako Transformer (ten má 131 712 parametrů a 131 072 násobení na token):

| Varianta | Parametry | Výpočet | Paměť na matice |
| --- | ---: | ---: | ---: |
| Standardní FFN (Transformer) | 1,00× | 1,00× | 1× |
| 8 nezávislých FFN, 2 aktivní (klasická MoE) | 8,01× | 2,01× | 8× |
| ADN, plné báze, hlavní + vedlejší větev | 4,99× | 2,02× | 8× |
| ADN, plné báze, jen jeden směr na token | 4,99× | 1,02× | 8× |
| ADN, plné báze, míchání vah zvlášť pro každý token | 4,99× | 5,01× | 5× |
| ADN, nízkorozměrné báze (K·r = 32), míchání vah | 1,32× | 1,32× | 1,3× |
| ADN, nízkorozměrné báze (K·r = 32), hlavní + vedlejší větev | 1,32× | 2,10× | 1,3× |

Výpočet = násobení na token. Matice směrů nezávisejí na vstupu, takže se u variant s větvemi
sestaví jednou na dávku a tokeny projdou jen vybranými; sestavení rozpočítané na token je
zanedbatelné. „Paměť“ říká, kolik matic o velikosti FFN musí být při výpočtu sestaveno.

- Zadání žádá „méně parametrů než osm nezávislých matic“. To je splněno (5× místo 8×).
- Hypotézy H1 a H5 ale slibují **menší model než Transformer**. Při stejné šířce je ADN větší
  (1,3–5×) a stojí stejně nebo víc (1–2×).
- U plných bází je úspora proti osmi maticím jen na disku. Při výpočtu musí být všech osm matic
  sestaveno v paměti.

Aby ADN měla **stejně parametrů**, nebo **stejný výpočet** jako Transformer, musí mít užší
feed-forward blok. Kolik neuronů si může dovolit (Transformer má 512):

| Varianta | Při stejných parametrech | Při stejném výpočtu |
| --- | --- | --- |
| ADN, plné báze, hlavní + vedlejší větev | 101 neuronů, výpočet 0,40× | 253 neuronů, parametry 2,47× |
| ADN, plné báze, jen jeden směr | 101 neuronů, výpočet 0,21× | 504 neuronů, parametry 4,91× |
| ADN, nízkorozměrné báze, míchání vah | 381 neuronů, výpočet 1,00× | 380 neuronů, parametry 1,00× |
| ADN, nízkorozměrné báze, hlavní + vedlejší větev | 381 neuronů, výpočet 1,59× | 230 neuronů, parametry 0,63× |

Je to obchod, ne úspora: šířka se mění za směry. S plnými bázemi má ADN při stejném počtu
parametrů blok pětkrát užší. **Vzorec sám nic nešetří; šetřit může jen zúžení.**

Tím je daná skutečná otázka experimentu: *je užší feed-forward blok se směry lepší než širší
blok bez nich — při stejných parametrech i při stejném výpočtu?* Všechno ostatní je doprovod.

### 3.2 Osm směrů je osm bodů v K-rozměrném prostoru [M]

Každý směr je plně určen svým řádkem `α_s`, tedy K čísly. Platí to bez ohledu na to, jak se
směry slučují:

1. **Počet směrů je shora omezen počtem bází.** Množina `{W(s) − W0}` má hodnost nejvýš K. Skript
   to ukazuje pro D = 8, 16, 64 i 400 nad čtyřmi bázemi: hodnost je pokaždé 4. Čtyři sta směrů je
   čtyři sta bodů ve čtyřrozměrném prostoru.
2. **Když se směry slučují ve vahách, zhroutí se sloučení přesně na K čísel:**

       Σ_s p_s · W(s)  =  W0 + Σ_k c_k · B_k,      kde   c = αᵀ · p

   Router pak nevybírá „jednu z osmi matic“, ale bod `c` v K-rozměrném prostoru. Výběr „hlavní
   + vedlejší“ ho omezuje na úsečky mezi dvojicemi směrů, měkké váhy na jejich konvexní obal.
3. **Když jde hlavní a vedlejší větev každá zvlášť přes nelinearitu** a slučují se až výstupy
   (doslovné čtení zadání: „vážené sloučení výsledků“), sloučení se nezhroutí — obě větve jsou
   ale pořád jen dva body z téže K-rozměrné rodiny.
4. **„Směry“ jsou tedy omezení, ne rozšíření.** Síť stejné stavby (stejný počet větví), jejíž
   router místo výběru z tabulky vydá koeficienty přímo, pokrývá vše, co lze ze směrů složit;
   směry jsou její zvláštní případ s výstupem přichyceným na D bodů. Omezení může pomáhat —
   diskrétní režimy se mohou učit snáz —, ale to je třeba ukázat, ne předpokládat. Odtud
   nejdůležitější kontrola celého experimentu: **varianta se spojitým hradlem a bez směrů.**
5. **Pro škálování (H6–H8) není podstatná veličina D, ale K·r** — tedy kolik rozměrů směrová část
   vůbec má.

### 3.3 Nízkorozměrné báze: z ADN zbude hradlovaná boční větev [M]

Pro `B_k = U_k · V_kᵀ` platí:

    W(x) · x  =  W0 · x  +  U · [ (c ⊗ 1_r) ⊙ (Vᵀ · x) ]

Slovy: vstup se promítne do úzkého prostoru šířky K·r, tam se K skupin souřadnic vynásobí K čísly
z routeru a výsledek se promítne zpět. ADN v této podobě je **obyčejný feed-forward blok plus úzká
boční větev s hradlem**.

- Dobrá zpráva: je to levné a pro žádný token se nemusí stavět matice. (Při dvou větvích se
  boční větev počítá pro každou zvlášť; společná část jen jednou.)
- Střízlivá zpráva: v této podobě je ADN blízký příbuzný běžných věcí — adaptérů LoRA s routerem
  (HydraLoRA, směsi LoRA expertů) a hradlovaných feed-forward bloků. Dnešní modely (rodina Llama)
  používají FFN typu SwiGLU, kde má **každý neuron** vlastní hradlo řízené vstupem. ADN má K
  hradel společných pro skupiny. Férová kontrolní skupina proto musí obsahovat i Transformer se
  SwiGLU. [L]

### 3.4 Výpočet: řídký výběr šetří jen proti osmi směrům, ne proti Transformeru [M]

V klasické MoE router šetří proti tomu, kdyby se počítalo všech osm expertů. Totéž platí pro ADN:
matice směrů se sestaví jednou na dávku a token projde dvěma z osmi. Jenže Transformer nepočítá
osm bloků, ale jeden. Proti němu, při stejné šířce (čísla z 3.1):

| Způsob výpočtu | Výpočet proti Transformeru |
| --- | --- |
| Hlavní a vedlejší větev = dva průchody blokem | 2× |
| Jediný směr na token | 1× — nejlevnější možná ADN stojí stejně jako Transformer |
| Míchání vah zvlášť pro každý token, plné báze | 5× (pro každý token se počítají všechny báze) |
| Míchání vah, nízkorozměrné báze | 1,3× |

**ADN při stejné šířce není nikdy levnější než Transformer.** Výpočetní úspora může vzniknout jen
nepřímo, zúžením (3.1). Proto má smysl jediné srovnání — celé křivky kvalita × parametry
a kvalita × výpočet, ne jeden bod.

Část C zadání správně říká, že „router musí být skutečně řídký“. K tomu dvě upřesnění. Řídkost
se týká počtu *průchodů*, ne počtu bází: každý směr používá všechny báze, ale to se zaplatí
jednou na dávku. A platí se pamětí — sestavenými D plnými maticemi.

Cena samotného routeru proti FFN je `D / (8·d)`:

| šířka d | D = 8 | D = 16 | D = 64 | D = 128 | D = 400 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 128 | 0,8 % | 1,6 % | 6,2 % | 12,5 % | 39,1 % |
| 512 | 0,2 % | 0,4 % | 1,6 % | 3,1 % | 9,8 % |
| 4096 | 0,0 % | 0,0 % | 0,2 % | 0,4 % | 1,2 % |

Osm směrů je zadarmo. Čtyři sta směrů stojí u malého modelu 39 % feed-forward bloku a dává
smysl až od šířek v tisících.

### 3.5 „Jedna univerzální transformace“ — premisa, která neplatí [M] [L]

Zadání staví na tom, že standardní vrstva zpracovává vše „jednou univerzální transformací“.
Neplatí to:

- Feed-forward blok s ReLU je `FFN(x) = W₂ · diag(m(x)) · W₁ · x`, kde maska `m(x)` říká, které
  neurony se pro daný vstup zapnuly. Pro každou masku je to **jiná lineární transformace**. Ve
  zkoušce s náhodnými vahami použil blok se 128 neurony pro 10 000 vstupů 10 000 různých
  transformací.
- Každý neuron FFN je už teď „naučený směr“: jeho vstupní váhy rozpoznávají vzor, výstupní váhy
  zapisují odpověď, a zapíná se podle vstupu (Geva a kol.). Blok šířky 512 jich má 512.
- Dynamické směrování informace *mezi pozicemi* dělá attention. To je jádro Transformeru.

Správná otázka tedy není „jedna transformace, nebo víc směrů“, ale: **přidá hrubé hradlo o osmi
polohách něco k jemnému hradlování, které tam už je?**

**Kde může být skutečný přínos** (nejsilnější verze argumentu pro ADN): hradlo v ADN *násobí* —
číslo z routeru krát projekce vstupu. Násobení dvou veličin umí sčítací vrstvy napodobit jen za
cenu dalších neuronů (Jayakumar a kol.). U úloh, kde na kontextu závisí samotné *pravidlo*, které
se má použít, může být násobící hradlo na parametr úspornější. Tohle je legitimní jádro myšlenky
a experiment má mířit přesně sem. Násobí ovšem i attention a SwiGLU, takže se musí porovnávat
s nimi.

### 3.6 Kapacitní strop: proč ne 100× [L] [O]

Kolik si síť zapamatuje, je omezeno počtem bitů v jejích parametrech. Sdílení parametrů kapacitu
nevytváří; jen ji jinak rozděluje.

Nejpřímější měření je studie Allen-Zhu a Li (řízené pokusy na umělých znalostních datech):

- jazykové modely ukládají nejvýš kolem **2 bitů znalostí na parametr**, když každý fakt vidí
  tisíckrát; u vzácnějších faktů (sto výskytů) kolem 1 bitu;
- platí to napříč architekturami, dokonce i pro modely bez feed-forward vrstev;
- **směrování kapacitu nezvyšuje:** MoE s 32 experty má kapacitu 1,3× *nižší* než základní
  model se stejným celkovým počtem parametrů. Kapacita jde za tím, kolik parametrů model má,
  ne za tím, jak mezi nimi vybírá;
- kvantizace na 8 bitů kapacitu nesníží; na 4 bity ji sníží na 0,7 bitu na parametr;
- hradlovaný feed-forward blok (typ z modelů Llama a Mistral) ukládal při kratším tréninku
  1,3× méně než obyčejný. Hradlo tedy není výhra zadarmo.

Když se vyjde ze 2 bitů na parametr:

| Komprese počtu parametrů | Potřebných bitů na parametr | |
| ---: | ---: | --- |
| 2× | 4 | principiálně možné — dvojnásobek naměřeného |
| 4× | 8 | strop osmibitových parametrů, do kterých se dnešní modely vejdou beze ztráty |
| 10× | 20 | nad hranicí 16bitových čísel |
| 16× | 32 | absolutní strop čísla float32 |
| 100× | 200 | nemožné |
| 400× | 800 | nemožné |

Výhrady k tomuto argumentu: čísla pocházejí z umělých dat a měří *uložené znalosti*. Na
dovednosti, které se jako uložená fakta počítat nedají (úsudek, gramatika, algoritmy), takový
strop změřený není — a přesně tam je rezerva, na kterou myšlenka sází. I tak je z tabulky vidět
řád: jednotky násobků jsou strop, ne start.

O zmenšování modelů se navíc už soutěží: osmibitová kvantizace zmenší model proti float32
čtyřikrát a podle téže studie beze ztráty kapacity; k tomu destilace, prořezávání a sdílení vah
mezi vrstvami (ALBERT). „Velikost modelu“ se proto má měřit **v bitech**, ne v počtu parametrů,
a ADN musí porazit „menší obyčejný Transformer s osmibitovou kvantizací“. [L]

---

## 4. Odpovědi na deset otázek pro oponenta

**1. Které části už existují v literatuře?** Všechny — jednotlivě i jako celek. [L]

| Prvek ADN | Kde už je |
| --- | --- |
| **Celek:** bloky skládané ze sdílené zásoby bází přes tabulku koeficientů, router 2 z 8, stále zapnutý základ | **IntBMoE 2026** |
| Router pro každý token, výběr 2 nejlepších, vážené sloučení | Shazeer 2017; GShard 2020; Mixtral 2024 (8 expertů, 2 aktivní) |
| Regularizace vytížení routeru, entropie, kolaps | Shazeer 2017; Switch Transformer 2021; Chi 2022 |
| Matice = vstupem vážená směs matic (míchání ve vahách) | CondConv 2019; Dynamic Convolution 2019; SMEAR 2023; Lory 2024 |
| `W = W0 + Σ α · B` se sdílenou bází | Savarese a Maire 2019 (přes vrstvy); Polytropon 2022 (přes úlohy); μMoE 2024 (přes experty) |
| Experti = společný základ + malé rozdíly | MPOE 2022; DeRS 2025 |
| Nízkorozměrné báze, router nad nimi | LoRA 2021; HydraLoRA 2024 |
| Váhy generované jinou sítí | HyperNetworks 2016 |
| Stovky až miliony „směrů“ s řídkým výběrem | Product-key memory 2019; μMoE 2024; PEER 2024 |
| Počet expertů a aktivních expertů se mění během tréninku (ADE) | DynMoE 2024; obecně Net2Net 2015, GradMax 2022 |
| Sdílení vah jako komprese | Universal Transformer 2018; ALBERT 2019; Basis Sharing 2024 (komprese hotového modelu) |

**2. Co je jen kombinace známých metod?** Celý návrh — a od září 2026 je publikovaná i ta
kombinace: **IntBMoE** (Cheng a kol.).

| | ADN (část A zadání) | IntBMoE |
| --- | --- | --- |
| Kde v modelu | místo FFN v Transformeru | místo FFN v Transformeru |
| „Směry“ | 8 naučených směrů | 8 položek naučené tabulky (codebook) |
| Sdílená báze | K bází v každé vrstvě | zásoba 16 bází v každé vrstvě |
| Jak vznikne matice směru | `W0 + Σ α · B`, koeficienty α naučené | kombinace všech bází; koeficienty počítá malá hypersíť z tabulky |
| Závisí matice směru na vstupu? | ne | ne |
| Router | hlavní + vedlejší směr, vážené sloučení | 2 z 8 pro každý token, vážené sloučení |
| Základní cesta | `W0` | stále zapnutý sdílený blok |
| Generátor lokální pro vrstvu | ano | ano |

Co IntBMoE naměřila (ImageNet, trénink od nuly, tři seedy): přesnost 73,8 % proti 66,4 %
u obyčejného modelu — ovšem s 24,3 mil. parametrů proti 3,9 mil. a s 2,4–2,8× výpočtu. Proti
jiným MoE se stejnými zhruba 24 mil. parametry je nejlepší. Zlepšení uvádí i na jazykovém
modelování a běží v produkčním doporučovacím systému.

Plynou z toho dvě věci:

- Konstrukce se dá natrénovat a jako návrh MoE obstojí. To je dobrá zpráva pro mechaniku ADN.
- O tom, co ADN slibuje — *menší* model než Transformer —, to neříká nic. Srovnává se při
  šestinásobku parametrů; obyčejný model se stejným počtem parametrů v tabulce není.

Co o srovnání **při stejném celkovém počtu parametrů** říkají jiné práce:

- μMoE (faktorizovaní experti, GPT-2 trénovaný od nuly, vyrovnané parametry): „srovnatelná
  přesnost“ — ne lepší.
- Csordás a kol. (výslovně srovnání při stejných parametrech, dvě velikosti): MoE drží krok
  s hustým modelem; zisk je ve výpočtu.
- Wael (pod 25 mil. parametrů, tři seedy): MoE porazí hustý model se stejným počtem *aktivních*
  parametrů, ale prohraje s hustým modelem se stejným *celkovým* počtem (1,579 proti 1,561).
- Li a kol. (jazykové modely): MoE může hustý model při stejných parametrech, výpočtu i datech
  překonat, ale jen v určitém pásmu podílu aktivních parametrů.
- SMEAR už v úvodu konstatuje, že modely s naučeným směrováním často zaostávají za hustými
  modely se stejným počtem parametrů i za směrováním, které se neučí.

Souhrn: při stejném celkovém počtu parametrů vychází směrování proti hustému modelu zhruba
nastejno; vyhrává se na výpočtu, ne na velikosti. ADN slibuje výhru právě na velikosti.

Zbývá tedy jedna nezodpovězená otázka, a jen v ní může být experiment přínosem: *pomůže tahle
konstrukce při stejném nebo menším počtu parametrů, než má hustý Transformer — a pomůže v ní
něco právě „směr“?*

**3. Existují matematické důvody, proč by nemohla fungovat?** Ne. Trénovat se bude: při α = 0 je
totožná s Transformerem, takže při stejné šířce nemůže mít menší vyjadřovací schopnost.
Matematické důvody jsou proti slibovaným *výhodám* — kap. 3.2 (směry se hroutí na K čísel), 3.4
(žádná výpočetní úspora), 3.5 (hradlování už tam je) a 3.6 (kapacitní strop).

**4. Je sdílení vah parametricky výhodné?** Proti osmi nezávislým maticím ano, proti Transformeru
ne (3.1). Výhodné by bylo teprve sdílení bází **mezi vrstvami** — to ale zadání výslovně vylučuje
(bod D, hypotéza H4). Viz kap. 9.

**5. Jak zabránit kolapsu?**

- Řádky α inicializovat různě. Když jsou na začátku všechny směry stejné, je routeru jedno, který
  vybere, a jeho gradient je přesně nula. [M]
- Router přes kosinovou podobnost s teplotou (normalizovaný vstup i klíče), aby jeden klíč
  nepřerostl ostatní. [L]
- Slabý pomocný člen na rovnoměrné vytížení **v průměru přes dávku**, ne pro jednotlivý token;
  na začátku vyšší teplota nebo šum. Musí jít vypnout. [L]
- Hlavně **měřit funkčně, ne jen staticky**. Rovnoměrné vytížení neznamená užitečné směrování:
  regularizace umí vyrobit hezký histogram nad směry, které nic neznamenají. Rozhodující je
  *test záměnou* — při vyhodnocení routeru podstrčit náhodný směr a změřit, o kolik se zhorší
  výsledek. Když se nezhorší, je směrování dekorace.

**6. Jak zajistit efektivní implementaci na GPU?** Nikdy nestavět matici pro každý token. Jsou
dvě rozumné cesty. S nízkorozměrnými bázemi tvar z 3.3: dvě malá maticová násobení a jedno
násobení po složkách, bez třídění tokenů. S plnými bázemi sestavit matice všech D směrů jednou na
dávku (na vstupu nezávisejí; při inferenci jednou provždy) a tokeny seskupit podle vybraného
směru jako v MoE. Cenou je paměť na D matic a u malých modelů režie seskupování.

**7. Jak zabránit tomu, aby router stál víc, než ušetří?** Router je levný, dokud D ≤ d/2
(pod zhruba 6 % feed-forward bloku; tabulka v 3.4). Otázka je ale položená na špatném základě: při
stejné šířce proti Transformeru žádné úspory nejsou (3.4), takže není co převýšit.

**8. Jaká je nejjednodušší experimentální implementace?** Malý GPT, ve kterém se FFN nahradí
blokem s nízkorozměrnými bázemi (3.3), D = 8, K = 4, r = 8 — řádově čtyřicet řádků PyTorche.
Přesná definice včetně obou způsobů sloučení je v plánu, kap. 2.

**9. Jak nejlépe porovnat s Transformerem?** Křivkami, ne jedním bodem: každou variantu natrénovat
v několika velikostech a kreslit kvalitu proti parametrům a kvalitu proti výpočtu. Stejný rozpočet
ladění pro každou variantu, aspoň pět seedů, výpočet počítaný analyticky. Kontrolní skupina:
Transformer s GELU, Transformer se SwiGLU a klasická MoE 8 / 2.

**10. Jaké alternativní formulace by mohly být lepší?**

- spojité hradlo místo tabulky směrů (router vydá přímo K čísel);
- báze sdílené mezi vrstvami (kap. 9) — jediná cesta ke skutečné úspoře parametrů;
- hradlo na každý neuron (SwiGLU) jako měřítko, které je třeba překonat;
- pro velké D vyhledávání přes dvě menší tabulky (product keys), aby router nestál D·d;
- měřit velikost v bitech a kombinovat s kvantizací.

---

## 5. Slabiny experimentálního zadání (část A)

1. **„Stejné learning rate“ není férové srovnání.** Každá architektura má optimum jinde. Férový
   je stejný *rozpočet ladění*: stejná malá mřížka hodnot pro každou variantu, výběr na validaci.
2. **Tři seedy stačí jen na velké rozdíly.** Malé modely jsou levné: aspoň pět seedů, párově
   (stejná data a pořadí dávek pro všechny varianty), uvádět průměr a směrodatnou chybu.
3. **Druhé optimalizační kolo dostane jen ADN.** Kolik verzí ADN se vyzkouší, tolikrát se hází
   kostkou; kontrolní skupina hází jednou. Náprava: ladit jen na validační sadě, testovací sadu
   použít jednou na konci a kontrolní skupině dát stejný počet pokusů.
4. **Chybí předem dané kritérium.** „Lepší“ bez prahu a bez statistiky znamená, že se výsledek
   vyloží až podle toho, jak dopadne. Kritéria patří do repozitáře před prvním během.
5. **Ablace A–D nejsou definované.** „ADN bez dynamického routeru“ — co tedy určuje směr? Když
   nic, osm směrů se sečte do jedné matice a vznikne obyčejný FFN v jiném zápisu. „ADN se
   sdílenou bází“ — varianta C ji tedy nemá? Správně je to mřížka 2 × 2: (nezávislé matice /
   sdílená báze) × (bez routeru / s routerem), plus kontroly.
6. **Chybí kontroly, které řeknou *proč*.** Transformer se stejným počtem parametrů, klasická MoE,
   spojité hradlo, náhodné (hashované) směrování, boční větev bez routeru.
7. **Dva tréninkové skripty** (`train_transformer.py`, `train_adn.py`) jsou dvě místa, kde se
   obě větve mohou nepozorovaně rozejít. Má být jeden skript a varianta volená konfigurací.
8. **Stropový efekt.** Na snadných úlohách dosáhnou oba modely 100 % a není co porovnávat.
   Obtížnost je třeba nastavit — jen podle kontrolní skupiny — tak, aby končila mezi 60 a 90 %,
   a k tomu měřit rychlost učení a zobecnění na delší sekvence.
9. **VRAM a tokeny za sekundu** v prostředí bez GPU nic neříkají. Směrodatné jsou analyticky
   spočtené operace a přesné počty parametrů.
10. **Hlavní hypotéza se netestuje vůbec.** H5 je o jazykových modelech; syntetické úlohy na ni
    nedosáhnou (kap. 1, bod 6).

---

## 6. Škálování počtu směrů a ADE (část C)

- **Kde má intuice reálný základ.** Do d-rozměrného prostoru se vejde exponenciálně mnoho *téměř*
  kolmých vektorů a sítě toho využívají: ukládají víc rysů, než mají rozměrů („superpozice“,
  Elhage a kol.). Že „větší prostor unese mnohem víc směrů“, tedy platí — pro *rysy
  v reprezentaci*. Jenže tohle dělá obyčejná síť sama. Neplyne z toho, že potřebuje víc
  *transformačních matic*. [L]
- **V ADN je počet rozlišitelných směrů omezen počtem bází** (3.2). Zákon `D(d) = a · d^β` nad
  pevným K neměří nic. Smysl by měla otázka, jak má s šířkou růst K·r.
- **Na dostupné škále se exponent β odhadnout nedá.** Tři šířky × tři počty směrů je devět bodů
  a rozdíly mezi nimi budou menší než rozptyl mezi seedy. [O]
- **Navržená matice dvanácti modelů nehlídá parametry ani výpočet** (text to sám přiznává).
  „Víc směrů = lepší“ by vyšlo už jen proto, že větší model je lepší.
- **ADE** — přidávání kapacity za běhu — je známý a obtížný směr; pro MoE existuje i hotová
  metoda, která počet expertů během tréninku přidává a ubírá (DynMoE). Řešit to dřív, než je
  jasné, že směry vůbec něco dělají, je stavba třetího patra bez základů. [L]

Doporučení: **H6–H8 odložit.** Vrátit se k nim jen tehdy, když se ukáže, že směrování je funkční
a ADN drží krok s kontrolní skupinou.

---

## 7. Experiment, který může myšlenku vyvrátit

Zadání (část B, bod 8) žádá experiment, jehož negativní výsledek ukáže, že myšlenka nemá
praktickou výhodu. Navrhuji čtyři testy; každý míří na jeden slib.

| Test | Co se porovná | Slib padá, když… |
| --- | --- | --- |
| **T1 Směry** | ADN proti téže síti se spojitým hradlem (router vydá rovnou K čísel) | spojité hradlo je stejně dobré nebo lepší — „směry“ jako pojem nic nepřidávají |
| **T2 Směrování** | ADN proti ADN s náhodně zaměněným směrováním při vyhodnocení; a proti boční větvi bez routeru | výsledek se nezhorší — router je dekorace |
| **T3 Efektivita** | ADN proti Transformeru (GELU i SwiGLU) na křivkách kvalita × parametry a kvalita × výpočet | křivka ADN neleží pod lepší z kontrolních křivek o předem daný práh |
| **T4 Kapacita** | kolik bitů náhodné tabulky si model zapamatuje na jeden parametr | ADN ≈ Transformer — hypotéza H3 neplatí |

Když padnou T1 až T3, nezbývá z ADN nic, čím by se lišila od známých věcí. Konkrétní prahy jsou
v plánu, kap. 6; mají být zapsané a commitnuté před prvním během.

---

## 8. Odhad šancí [O]

Subjektivní odhady před experimentem — proto, aby bylo po experimentu vidět, jestli překvapil:

| Výsledek | Odhad |
| --- | ---: |
| Router se naučí netriviální, funkční směrování (T2 projde) | 70–80 % |
| ADN porazí Transformer se stejným počtem parametrů na části syntetických úloh | 40–50 % |
| ADN porazí i Transformer se SwiGLU, a to i na křivce výpočtu (T3 projde celé) | 15–25 % |
| „Směry“ porazí spojité hradlo (T1 projde) | 10–20 % |
| Aspoň 2× méně parametrů při stejné kvalitě na reálném textu | kolem 5 % |
| Aspoň 10× | pod 1 % |
| 100–400× | prakticky 0 |

První řádek jsem po dohledání literatury zvedl (IntBMoE ukazuje, že se konstrukce trénuje
a směruje). Ostatní sedí s tím, co literatura při stejném počtu parametrů opakovaně nachází:
zhruba remízu.

**Proč to přesto udělat.** Je to levné (hodiny výpočtu na obyčejném procesoru), odpověď bude
jednoznačná a i záporný výsledek má cenu: ušetří měsíce stavění na neověřeném základu. A vznikne
u toho zkušební stolice — kontrolní model, úlohy, měření —, na které se dá stejně poctivě
vyzkoušet jakýkoli další nápad.

---

## 9. Protinávrh: co bych změnil

1. **Jde-li o méně parametrů, největší rezerva je mezi vrstvami, ne uvnitř vrstvy.** Zadání chce
   lokální generátor v každé vrstvě, takže každá vrstva má vlastní plnou `W0` a parametrů je
   přinejmenším tolik co v Transformeru. Obrácený návrh (pracovně **ADN-G**): jedna sada bází
   společná všem vrstvám, každá vrstva a každý směr mají jen své koeficienty,
   `W(l, s) = Σ_k α[l,s,k] · B_k`. Bází je K místo L (počet vrstev), a když K < L, je úspora
   skutečná. Je to známá rodina metod (Savarese–Maire, Basis Sharing, ALBERT), ale router by tu
   měl smysluplnou roli: vybrat pro token a vrstvu kombinaci ze společné zásoby. Netvrdím, že to
   vyjde; tvrdím, že je to jediná varianta ADN, která na deklarovaný cíl vůbec míří. [O]
2. **Velikost měřit v bitech** a srovnávat i s kvantizovaným Transformerem (3.6).
3. **Zúžit tvrzení.** Místo „nová architektura neuronové sítě“: *„pomůže hrubé, vstupem řízené
   hradlo nad sdílenou bází kvalitě na parametr?“* Na to jde odpovědět.
4. **Zmrazit seznam hypotéz.** H1–H5 přepsat do měřitelné podoby (plán, kap. 1), H6–H8 odložit,
   nové nepřidávat, dokud není první měření.

---

## Literatura

Práce, o které se opírají tvrzení se značkou [L]. Názvy, autoři a identifikátory byly
30. 12. 2026 ověřeny proti arXivu. U IntBMoE a u studie o kapacitě jsem četl i text článku;
u ostatních vycházím z abstraktu.

**Nejbližší práce — sdílená báze, míchání vah, experti se společným základem**

- Cheng a kol. 2026 — *IntBMoE: Integrating Block-Level Conditioning into Expert Composition for
  Full-Participation Mixture-of-Experts.* arXiv:2609.21346. **Prakticky táž konstrukce jako ADN.**
- Oldfield a kol. 2024 — *Multilinear Mixture of Experts: Scalable Expert Specialization through
  Factorization* (μMoE). arXiv:2402.12550
- Huang a kol. 2025 — *DeRS: Towards Extremely Efficient Upcycled Mixture-of-Experts Models.*
  arXiv:2503.01359
- Gao a kol. 2022 — *Parameter-Efficient Mixture-of-Experts Architecture for Pre-trained Language
  Models* (MPOE). arXiv:2203.01104
- Muqeeth, Liu, Raffel 2023 — *Soft Merging of Experts with Adaptive Routing* (SMEAR).
  arXiv:2306.03745
- Zhong a kol. 2024 — *Lory: Fully Differentiable Mixture-of-Experts for Autoregressive Language
  Model Pre-training.* arXiv:2405.03133
- Tian a kol. 2024 — *HydraLoRA: An Asymmetric LoRA Architecture for Efficient Fine-Tuning.*
  arXiv:2404.19245
- Ponti a kol. 2022 — *Combining Modular Skills in Multitask Learning* (Polytropon).
  arXiv:2202.13914
- Savarese, Maire 2019 — *Learning Implicitly Recurrent CNNs Through Parameter Sharing.*
  arXiv:1902.09701
- Yang a kol. 2019 — *CondConv: Conditionally Parameterized Convolutions for Efficient Inference.*
  arXiv:1904.04971
- Chen a kol. 2019 — *Dynamic Convolution: Attention over Convolution Kernels.* arXiv:1912.03458
- Wang a kol. 2024 — *Basis Sharing: Cross-Layer Parameter Sharing for Large Language Model
  Compression.* arXiv:2410.03765
- Ha, Dai, Le 2016 — *HyperNetworks.* arXiv:1609.09106
- Hu a kol. 2021 — *LoRA: Low-Rank Adaptation of Large Language Models.* arXiv:2106.09685

**Směrování (mixture of experts)**

- Shazeer a kol. 2017 — *Outrageously Large Neural Networks: The Sparsely-Gated
  Mixture-of-Experts Layer.* arXiv:1701.06538
- Lepikhin a kol. 2020 — *GShard: Scaling Giant Models with Conditional Computation and Automatic
  Sharding.* arXiv:2006.16668
- Fedus, Zoph, Shazeer 2021 — *Switch Transformers: Scaling to Trillion Parameter Models with
  Simple and Efficient Sparsity.* arXiv:2101.03961
- Jiang a kol. 2024 — *Mixtral of Experts.* arXiv:2401.04088
- Chi a kol. 2022 — *On the Representation Collapse of Sparse Mixture of Experts.*
  arXiv:2204.09179
- Roller a kol. 2021 — *Hash Layers For Large Sparse Models.* arXiv:2106.04426 (směrování pevným
  hashem tokenu, bez učení — odtud kontrolní varianta s hashem)
- Guo a kol. 2024 — *Dynamic Mixture of Experts: An Auto-Tuning Approach for Efficient
  Transformer Models* (DynMoE). arXiv:2405.14297
- Lample a kol. 2019 — *Large Memory Layers with Product Keys.* arXiv:1907.05242
- He 2024 — *Mixture of A Million Experts* (PEER). arXiv:2407.04153

**Směrování proti hustému modelu při stejném počtu parametrů**

- Csordás, Irie, Schmidhuber 2023 — *Approximating Two-Layer Feedforward Networks for Efficient
  Transformers.* arXiv:2310.10837
- Wael 2026 — *Dense vs Sparse Pretraining at Tiny Scale: Active-Parameter vs Total-Parameter
  Matching.* arXiv:2605.13769 (preprint jednoho autora)
- Li a kol. 2025 — *Mixture-of-Experts Can Surpass Dense LLMs Under Strictly Equal Resource.*
  arXiv:2506.12119
- Elango a kol. 2026 — *LatentMoE: Toward Optimal Accuracy per FLOP and Parameter in Mixture of
  Experts.* arXiv:2601.18089

**Kapacita, role feed-forward bloku, hradlování**

- Allen-Zhu, Li 2024 — *Physics of Language Models: Part 3.3, Knowledge Capacity Scaling Laws.*
  arXiv:2404.05405
- Geva a kol. 2020 — *Transformer Feed-Forward Layers Are Key-Value Memories.* arXiv:2012.14913
- Elhage a kol. 2022 — *Toy Models of Superposition.* arXiv:2209.10652
- Jayakumar a kol. 2020 — *Multiplicative Interactions and Where to Find Them.* ICLR 2020
- Shazeer 2020 — *GLU Variants Improve Transformer* (SwiGLU). arXiv:2002.05202

**Sdílení vah a růst sítě**

- Dehghani a kol. 2018 — *Universal Transformers.* arXiv:1807.03819
- Lan a kol. 2019 — *ALBERT: A Lite BERT for Self-supervised Learning of Language
  Representations.* arXiv:1909.11942
- Chen, Goodfellow, Shlens 2015 — *Net2Net: Accelerating Learning via Knowledge Transfer.*
  arXiv:1511.05641
- Evci a kol. 2022 — *GradMax: Growing Neural Networks using Gradient Information.*
  arXiv:2201.05125
