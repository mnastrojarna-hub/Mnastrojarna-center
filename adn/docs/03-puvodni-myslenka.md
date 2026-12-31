# Původní myšlenka: koule se stěnami

> **Stav: UZAVŘENÁ VĚTEV.** Verdikt z kap. 4 platí. Levná zkouška z kap. 5 se neprovádí. Z kap. 6
> se bod 1 (smyčka) rozvinul v dokumentu 04; bod 2 (model nad vlastními zakázkami) není součástí
> platného směru. Platný směr: [08-zrcadlo-virtualni-laborator.md](08-zrcadlo-virtualni-laborator.md).

> Doplněk k [oponentuře](01-oponentura.md). Ta rozebírá, co z myšlenky udělalo GPT; tady je rozbor
> původní představy, jak ji autor popsal 30. 12. 2026. **Žádný experiment neproběhl.**
> Značky [M], [L], [O] mají stejný význam jako v oponentuře; tvrzení [M] ověřuje poslední část
> skriptu `tools/overeni_identit.py`.

## 1. Jak myšlenka zněla

Autorův popis, upravený jen do vět:

- Klasická síť vede signál jedním směrem, „zleva doprava“ — jednoduché promítání tam a zpátky.
- Síť si lze představit jako kouli s x stěnami, například 64; počet podle velikosti modelu.
  Malému modelu stačí doprava–doleva, větší jich může mít víc.
- Stěn je sudý počet, takže každá má protilehlou. Signál jde od stěny k protilehlé, tam i zpátky.
  64 stěn je 32 os.
- Uvnitř jsou pořád **tytéž neurony**. Podle směru průchodu mají jiné váhy — „váha se přenastaví
  podle směru“.
- Jeden neuron tak slouží ve 32 kombinacích. Musí „zvládat víc vah současně“.
- Výsledek má být **komprese neuronů**.

## 2. Jak ji čtu

Jedna zásoba N neuronů a D směrů průchodu. Pro každý směr existuje sada vah mezi týmiž neurony.
Model pouští signál různými směry a úspora má plynout z toho, že neuronů je N, a ne D × N.

## 3. Rozbor

### 3.1 Neurony nic nestojí; platí se za váhy [M]

V softwarové síti není neuron součástka. Je to místo, kde se sečtou čísla. Paměť zabírají
**váhy** a výpočet je jedno násobení za každou použitou váhu. Neuron sám žádnou paměť nemá.

Neuron s 32 sadami vah proto stojí přesně tolik co 32 neuronů:

    256 neuronů × 256 vstupů × 32 směrů  =  2 097 152 vah
    8 192 neuronů × 256 vstupů × 1 směr  =  2 097 152 vah

„Komprese neuronů“ tedy šetří to, co je zadarmo. Úspora vznikne, jen když se mezi směry sdílejí
**váhy**.

Ta intuice přitom není hloupá. V mozku a ve fyzickém hardwaru je neuron skutečná, drahá věc
a použít ho vícekrát je úspora (kap. 3.4). V softwaru to neplatí.

### 3.2 Čtyři způsoby, jak váhy mezi směry sdílet — všechny známé [L]

| Jak se váhy sdílejí | Co to dá | Kde už to je |
| --- | --- | --- |
| **Tam a zpátky po stejných spojích** — jedním směrem `W`, opačným `Wᵀ` | dva směry za cenu jednoho | svázané váhy: vstupní a výstupní slovník jazykového modelu sdílejí jednu matici (Press a Wolf 2016) — dnes standard |
| **Stejné váhy, směr je pootočení** — `W(s) = Pₛᵀ·W·Pₛ`, pootočení dané geometrií | D směrů bez jediného parametru navíc | sdílení vah podle symetrie (Cohen a Welling 2016); doslova na mnohostěnu: ikosaedrická síť (Cohen a kol. 2019) |
| **Jedna sada čísel nese víc sad vah najednou**, vybírá se klíčem | „neuron zvládá víc vah současně“ | superpozice modelů (Cheung a kol. 2019); masky nad jednou pevnou sítí (Wortsman a kol. 2020) |
| **Váhy směru se namíchají ze společné zásoby** — `W(s) = W0 + Σ α·B` | D směrů za cenu K bází | překlad od GPT; IntBMoE 2026 — viz oponentura |

### 3.3 Co který způsob umí a kde končí [M]

- **Tam a zpátky.** Skutečná úspora, ale jen dvojnásobná, a už se používá.
- **Pootočení.** 32 pootočených matic má stejná singulární čísla: je to pokaždé *totéž zobrazení
  viděné z jiného úhlu*. Novou informaci nenese žádnou. Pomáhá jen tam, kde data tu symetrii
  opravdu mají — obraz (posun, otočení), molekuly, data na kouli. Jazyk žádnou symetrii
  „32 směrů“ nemá, takže by to bylo omezení bez důvodu.
- **Víc sad vah v jedné.** N čísel neunese 2N nezávislých čísel. Ve zkoušce: při dvou sadách
  je šum při čtení stejně velký jako signál, při 32 sadách 5,6× větší. Funguje to jen tehdy, když
  sady nezávislé nejsou — a pak má model kapacitu toho, co mají společné, ne 32× větší.
- **Společná zásoba.** Rozebráno v oponentuře, kap. 3.

Společný jmenovatel: **sdílení vah je zadarmo jen tehdy, když odpovídá skutečné pravidelnosti
úlohy.** Konvoluce funguje, protože obraz vypadá všude podobně; rekurence, protože čas běží
pořád stejně. Kde taková pravidelnost není, je sdílení jen jiný název pro menší model.
Kapacitu sdílení nevytváří (oponentura, kap. 3.6).

### 3.4 Kde je ta představa doslova pravdivá

Ve fyzice. Holografická paměť ukládá do jednoho krystalu mnoho obrazů a každý se čte paprskem
z jiného úhlu: stejný materiál, jiný směr, jiný obsah. I tam ovšem platí strop — čím víc obrazů,
tím slabší každý z nich. Je to cesta pro hardware, ne pro architekturu softwarového modelu.

### 3.5 Co s myšlenkou udělalo GPT

Vybralo čtvrtý řádek tabulky. Zachovalo „směry“, ale „tytéž neurony“ se v překladu ztratily —
směr je tam už jen matice. Překlad je v jednom poctivý: je to jediná z cest, kde se o úspoře dá
vůbec mluvit. Ta je rozebraná v oponentuře.

## 4. Verdikt vzhledem k cíli

Cíl autora: něco nového s dramatickým úspěchem, jinak nic.

- **Nové to není** v žádné ze čtyř podob.
- **Dramatický úspěch** — řádově menší jazykový model — vylučuje kapacita parametrů.
- Nejlepší reálný výsledek je remíza nebo jednotky procent proti obyčejnému modelu. [O]
- **Doporučení: do ADN ani do původní podoby myšlenky těch 100 000 nedávat.**

## 5. Co by šlo levně ověřit

Jediná podoba, která je věrná původní představě a přitom nic nesměňuje:

**ADN-geo** — jeden obyčejný feed-forward blok, D pevných pootočení daných předem, router vybere
pro každý token směr; blok se použije v pootočené soustavě, `y = Pₛᵀ · FFN(Pₛ · x)`. Žádné
parametry navíc kromě klíčů routeru, stejný výpočet jako Transformer, blok se nezužuje.

- Očekávám remízu. [O]
- Stojí to hodiny na procesoru v tomto prostředí a nic z rozpočtu.
- Smysl: jistota místo mého odhadu. Ne naděje na průlom.
- O práci, která by dělala přesně tohle (naučený výběr směru pro každý token nad pevnými
  pootočeními jednoho bloku), nevím; systematicky jsem ji nehledal.

## 6. Kde by ambice šanci měla [O]

Dvě místa. Obojí je můj názor, ne výsledek rozboru.

1. **Opakované použití týchž vah v čase místo ve směru.** Tady intuice „tytéž neurony použít
   víckrát“ funguje: opakováním nepřibývá znalostí, ale přibývá *výpočtu* na parametr. Malá síť,
   která se pouští dokola, řeší hlavolamy, na kterých velké jazykové modely selhávají — Tiny
   Recursive Model (2025) má 7 milionů parametrů a dvě vrstvy a na ARC-AGI-1 dosáhl 45 %, víc
   než většina velkých modelů. To je skutečný případ „dramaticky malého modelu“. Dvě výhrady:
   platí to pro hlavolamy, ne pro jazyk, a od roku 2025 je to pole plné lidí.
2. **Tam, kde má autor náskok, který nejde okopírovat:** data a zkušenost nástrojárny a vlastní
   CAD a kniha zakázek v tomto repozitáři. Model, který z výkresu nebo 3D modelu odhadne
   vyrobitelnost, čas a cenu, natrénovaný na vlastních zakázkách. Není to nová architektura. Je
   to nová schopnost, kterou nikdo jiný nemá z čeho postavit.

## 7. Dodatek: tisíc nastavení vah po sobě a málo uživatelů

Autorova další úvaha (30. 12. 2026): velké modely obsluhují miliardy dotazů denně; šlo by ušetřit
tím, že model obslouží jen sto lidí? Malá síť by měla pro každou váhu třeba tisíc nastavení,
signál by jí prošel tisíckrát, pokaždé s jiným nastavením, a přepínala by první nebo poslední
vrstva. „Stejný počet parametrů, jen delší přemýšlení.“

**Tisíc různých nastavení je tisíckrát víc parametrů.** [M] Parametr je každé číslo, které se
musí uložit a naučit. 1 000 nastavení × 100 mil. vah je 100 mld. čísel, tedy 200 GB. Síť, kterou
signál projde tisíckrát a pokaždé s jinými vahami, je obyčejná síť s tisícem vrstev. Výpočet na
token je stejný jako u modelu se 100 mld. parametrů a k naučení potřebuje stejně dat.

Tři podoby téže myšlenky:

| Podoba | Parametry | Výpočet | Znalosti |
| --- | --- | --- | --- |
| tisíc různých nastavení | 1 000× víc | 1 000× víc | jako velký model |
| tytéž váhy tisíckrát (smyčka) | stejně | 1 000× víc | jako malý model |
| tytéž váhy a malá oprava pro každé kolo | o málo víc | 1 000× víc | o málo víc než malý model |

Třetí podoba je známá: sdílené vrstvy s malou opravou pro každé kolo (Bae a kol. 2024).

**Co na úvaze platí.** [O]

- *Málo uživatelů šetří provoz, ne model.* Velikost modelu určuje to, co má umět, ne počet lidí.
  Pro sto lidí stačí jedna běžící kopie místo tisíců; pod jednu kopii se jít nedá a cena tréninku
  se nemění.
- *Kdo nespěchá, může vyměnit čas za levnější stroj.* Když je aktivní vždy jen jedno nastavení,
  stačí mít v paměti karty jen to jedno a ostatní načítat z disku. Je to pomalé, ale pro pár
  uživatelů použitelné.
- *Hlavní výhoda je čas na jednu otázku.* Služba pro miliony lidí musí odpovědět za vteřiny.
  Ústav, který ověří jeden pokus týdně, může nad jednou otázkou počítat hodinu. Hodina karty H100
  stojí 75–115 Kč a model s 1 mld. parametrů za ni zpracuje řádově 750 mil. průchodů tokenů —
  například tisíc tokenů podkladů × tisíc kol smyčky × 750 variant na nástěnku. [P]

Úspora tedy existuje, ale leží v čase na odpověď, ne v počtu parametrů.

> Pokračování: [04-smycka-nastenka-ustav.md](04-smycka-nastenka-ustav.md).

## Literatura k tomuto doplňku

Názvy a identifikátory ověřeny 30. 12. 2026 proti arXivu.

- Press, Wolf 2016 — *Using the Output Embedding to Improve Language Models.* arXiv:1608.05859
- Cohen, Welling 2016 — *Group Equivariant Convolutional Networks.* arXiv:1602.07576
- Cohen a kol. 2019 — *Gauge Equivariant Convolutional Networks and the Icosahedral CNN.*
  arXiv:1902.04615
- Cheung a kol. 2019 — *Superposition of many models into one.* arXiv:1902.05522
- Wortsman a kol. 2020 — *Supermasks in Superposition.* arXiv:2006.14769
- Wang a kol. 2025 — *Hierarchical Reasoning Model.* arXiv:2506.21734
- Jolicoeur-Martineau 2025 — *Less is More: Recursive Reasoning with Tiny Networks.*
  arXiv:2510.04871
- Bae a kol. 2024 — *Relaxed Recursive Transformers: Effective Parameter Sharing with Layer-wise
  LoRA.* arXiv:2410.20672
