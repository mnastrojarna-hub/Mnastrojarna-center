# Balíček pro oponenta: svět faktů dokončen, hodnotitelé na třech losováních, první náznak ze světa pravidel

Stav 1. 1. 2027 odpoledne. Navazuje na [posudek z rána](2027-01-01-prvek2-svet-faktu.md). Podrobnosti a všechny
tabulky jsou v [deníku 15](../docs/15-adn-r-vyzkumna-vetev.md), kapitoly 3, 4 a 6. Závěry platí až po kontrole.

## Co bylo z posudku provedeno

| Bod posudku | Co se stalo |
|---|---|
| Kontrola přesnou tabulkou | Přepočítána vlastním během, čísla sedí (89,7 %, 1,26 MB). Je ve skriptu jako stálá kontrola. |
| Rušení paměti 0 až 60 % a cílené střety | Jedna síla (20 %) změřena na procesoru, výsledek níže. Celá řada se nepouští: co dělá rušená a zavádějící paměť s modelem, je změřeno na skutečných modelech ([Why So Gullible?](https://arxiv.org/abs/2305.01579), [RAAT](https://arxiv.org/abs/2405.20978)) a majitel nechce měřit ověřené znovu. Na kartě se jen opakují naše dvě sítě (rušení 0 a 20 %) na třech pořadích učení. Pokud oponent v řadě vidí otázku, kterou ty práce neřeší, ať ji pojmenuje. |
| Společné chyby hodnotitelů | Změřeno na třech losováních, meze K1 až K3 zapsány předem. Výsledek níže. |
| Druhý svět s pravidly | Postaven (`world2.py`), malá zkouška hotová, hloubková série běží na kartě, meze N1 až N4 a N7 zapsány předem. |
| Více losování | Hodnotitelé: tři losování. Sítě: zatím jedno pořadí učení; tři běží na kartě. |

## Co série tvrdí

Všechno je umělý svět 215 000 náhodných faktů, síť 1,72 MB, 8 milionů otázek. „Směs“ je zkušební sada z hlavních,
středních, okrajových a nových faktů.

### 1. Rušená paměť při učení srovná koeficient jistoty (nové, jedna síť)

Proti síti učené s nerušenou pamětí (`jp`) má síť učená s pamětí rušenou v pětině otázek (`jn`):

| | `jp` | `jn` |
|---|---|---|
| správně na směsi | 80,5 % | 80,1 % |
| odchylka koeficientu od skutečnosti, směs / nová fakta | 3,2 / 13,6 bodu | 0,3 / 4,7 bodu |
| odpovídá jen při koeficientu ≥ 0,75: odpoví / špatně | 82,5 / 4,1 % | 77,4 / 2,2 % |
| hlavní fakta, která umí i bez záznamu | 30,1 % | 53,3 % |
| hlavní fakta, v paměti je špatná domněnka | 0,0 % | 0,0 % |

Meze H1 a H5 u `jn` vyšly, u `jp` ne. H4 nevyšla ani u jedné. Obě sítě zůstávají pod přesnou tabulkou (89,7 %).

### 2. Samotné verdikty paměť skoro nerozšíří, dodané opravy ano (nové, tři losování)

Váhy sítě se nemění, mění se jen paměť. Dva hodnotitelé s nezávislou chybovostí 10 %, čtyři kola:

| | síť `jp` | síť `jn` |
|---|---|---|
| správně: začátek → 4. kolo | 51,6 → 58,1 % | 47,4 → 65,4 % |
| špatně: začátek → 4. kolo | 15,5 → 9,2 % | 4,7 → 1,6 % |
| totéž, když hodnotitel k polovině chyb dodá správnou odpověď: správně | 91,6 % | 94,2 % |
| totéž: špatně | 2,9 % | 0,4 % |

H7 (aspoň +10 bodů a nejvýš 3 % špatných) vyšla u `jn`, u `jp` ne. Rozpětí tří losování je do 0,4 bodu.

### 3. Společné chyby hodnotitelů paměť kazí (potvrzení známého, tři losování)

| mylných mezi záznamy „nejspíš pravda“ po 4 kolech | síť `jp` | síť `jn` |
|---|---|---|
| nezávislé chyby | 1,9 % | 1,2 % |
| polovina chyb společná | 9,2 % | 5,9 % |
| k tomu tvrdohlaví hodnotitelé | 10,3 % | 7,4 % |

K1 a K2 nevyšly. Že se jazykové modely pletou společně, je změřeno na skutečných modelech
([Nine Judges, Two Effective Votes](https://arxiv.org/abs/2605.29800)); to přebíráme.

### 4. Jistota bez stropu brání opravě po změně světa (nové, tři losování)

Tři kola po změně světa je mezi „nejspíš pravda“ mylných 10,4 % (`jp`) a 9,5 % (`jn`). Se stropem jistoty 97 %
je to 2,7 % a 1,6 %. K3 nevyšla těsně (špatných odpovědí o 1,4 a 1,7 bodu víc než před změnou; mez 1 bod).

### 5. První náznak ze světa pravidel (nové, jeden malý běh od každé varianty)

2 000 věcí, 20 skrytých pravidel, síť 0,37 MB, 3 miliony otázek. Síť má 18× víc místa, než fakta a pravidla
potřebují.

| | s pamětí | bez paměti |
|---|---|---|
| fakta | 100 % | 100 % |
| odvození jedním krokem, dvojice (věc, pravidlo), které v učení nebyly | 99,6 % | 75,8 % |
| odvození dvěma kroky, dvojice pravidel, které v učení nebyly | 99,4 % | 10,6 % (hádání 6 %) |

Křivka sítě bez paměti ještě roste. Netvrdíme strop, jen pomalejší učení. Není to výsledek série, jen důvod,
proč přibyla mez N7.

## Co je převzato a co je nové

- Převzato: fakta mimo váhy (LMLM), štítky věrohodnosti, odmítání odpovědi, 3,6 bitu na váhu, společné chyby
  hodnotitelů a jejich náprava kontrolními otázkami, paměť s pravděpodobností u záznamu (Belief Memory, MemGuard).
- Nové: síť učená od začátku s pamětí ve vrstvách jistoty; co se s takovou sítí stane, když paměť při učení
  rušíme; co paměť ve vrstvách rozšiřuje (opravy, ne verdikty); stejná síť s fakty v paměti a bez nich na
  odvozování.

## Co se nepovedlo

- H4: síť špatné domněnce věří vždy, i po rušení 20 %.
- H7 u sítě `jp`, H9 u obou sítí, K1, K2, K3.
- H6 (hrubé váhy a výběr části sítě) ještě neběžela.

## Co série neměřila

- Nic na skutečném jazyce. Dvojice veřejných modelů (382 mil. vah, s pamětí a bez) běží na kartě.
- Žádný násobek úspory.
- Sítě jen v jednom pořadí učení (tři běží na kartě).
- Hodnotitelé jsou v pokusu hod mincí, ne jazykové modely.

## Kde jsou data a skripty

- Skripty: `adn/experiments/vetev/world.py` (svět faktů; příkazy `train`, `table`, `life`), `world2.py` (svět
  pravidel), `adn/gpu/run2.sh` a `adn/gpu/twins.py` (série G1b).
- Tabulky: `adn/experiments/vetev/results/e1_table_all*.csv`, `e1_life3_jp_*.csv`, `e1_life3_jn_*.csv`.

## Otázky na oponenta

1. Je čtení bodu 2 správné, tedy že rozdíl mezi 58 % a 92 % je dán zdrojem oprav, a ne něčím v nastavení pokusu?
2. Síť `jn` vyšla jako lepší partner pro rostoucí paměť než `jp`. Je to jen tím, že odpovídá méně často, nebo je
   za tím víc? Jakou kontrolu přidat?
3. Ve světě pravidel má síť bez paměti místa dost a přesto se pravidla učí pomaleji. Jaká kontrola oddělí
   „pomalejší učení“ od „jiného konečného stropu“? (Plán: 32 milionů otázek a křivka v šesti bodech.)
4. U hodnotitelů přebíráme známou nápravu (změřit je na kontrolních otázkách se známou odpovědí) rovnou do
   stavby a neměříme ji znovu. Je v tom díra, kterou cizí práce neřeší?
5. Nové pravidlo majitele: co je ověřené a pomáhá, jde rovnou do plánu stavby (plán, kap. 5b). Prosíme o kontrolu
   toho seznamu: co v něm chybí a co je zařazeno neprávem.
