# ADN-R: výzkumná větev – trénink a paměťová hemisféra

> **Stav k 1. 1. 2027.** Navazuje na [14 – stavba, deník a výsledky](14-adn-r-stavba-denik.md) a na nezávislou
> oponenturu z téhož dne. Autor: Claude Code. Skripty a tabulky: [`experiments/vetev/`](../experiments/vetev/).

Značky: **[P]** změřeno tady a jde to přepočítat skriptem, **[L]** z literatury po paměti, **[O]** odhad.

## Cíl

Velký jazykový model, který je stejně dobrý nebo jen o málo horší, a běží na malé grafické kartě nebo malém
počítači. Firemní pošta a třídění zpráv se dál nesledují (rozhodnutí majitele).

## 1. Kde jsme: co je ověřené a co ne

Všechno níže je z dokumentu 14, po opravě podle oponentury. Měřilo se na hotových veřejných modelech, bez vlastního
tréninku.

| Díl | Ověřeno? | Nejlepší změřená podoba | Je to nové? | Jak velký efekt |
|---|---|---|---|---|
| Váhy v tabulce (zmenšení modelu) | ano | 16 hodnot na řádek, s vyrovnáváním chyb; raději větší model s hrubými vahami než menší přesný | ne, známý postup | model 3,9× menší za 3 až 4 body známky; proti běžné praxi jen o málo lepší |
| Hrubé váhy učené od začátku | ano, na cizím veřejném modelu | tři hodnoty na váhu | ne (cizí práce) | drží čáru s 1,5× až 2,8× menší pamětí; **nejsilnější stopa** |
| Výběr části neuronů | jen strop | polovina neuronů s dokonalým výběrem | známé | beze ztráty, ale dokonalý výběr v provozu není; levné dodatečné výběry selhaly všechny |
| Paměť vyřešených případů (třídění) | ano | 10 000 případů, adresa zkrácená na 64 čísel | ne | 90 až 97 %, ale totéž zvládne počítání slov bez neuronové sítě |
| Paměť textu čtená adresou | ano | adresa = poslední tři slova nebo směrový vektor; hodně záznamů | ne | u nového textu 1,4 až 4 %; 13 až 39 % tam, kde se text doslova opakuje |
| Paměť jako text vložený před otázku | ano, škodí | – | – | −3,9 a −4,7 bodu ve zkoušce |
| Paměť faktů na otázkách | **ne, neměřeno** | – | – | pokus D |
| Dva modely vedle sebe (hemisféry jako dva modely) | ano, nepomáhá | – | – | chybují na stejných položkách; druhý přidá nanejvýš 1,6 bodu |
| Paměť jako druhá hemisféra | **ne, neměřeno** | – | – | pokus D |
| Pyramida modelů | ano | – | ne | na těžkých otázkách prodělá; u třídění poctivě jen 2 sestavy z 8 |
| Vynechání vrstev | ano | poslední 2 z 28 | ne | 6 až 9 % výpočtu |
| Tabulka vah učená se sítí | **ne, neměřeno** | – | – | pokus A |
| Výběr neuronů učený se sítí | **ne, neměřeno** | – | – | pokus B |
| Obojí dohromady (šachovnice) | **ne, neměřeno** | – | – | pokus C |

**Je to průlom?** Zatím ne. Nic z toho, co je změřené, není nové a nic nedává desetinásobek při stejné kvalitě.
Posunuli jsme se ve třech věcech:

1. Je jeden metr a ví se přesně, co nefunguje a proč.
2. Všechna selhání mají stejnou příčinu: díl byl přidaný na hotovou síť, která ho při učení neznala. Kde se hrubé
   váhy učily od začátku (cizí model), funguje to.
3. Původní myšlenka majitele – síť, která se s tabulkou a výběrem učí od začátku, a vedle ní paměť – není potvrzená
   ani vyvrácená. Nikdo ji tady ještě nezkusil. To je obsah této větve.

Jednotlivé díly jsou v literatuře známé: učení s hrubými vahami, sítě, které počítají jen vybranou část, hledání
v paměti [L]. Nové může být až to, jestli se dají složit do jedné stavby tak, aby při stejných megabajtech a stejném
výpočtu byla lepší než obyčejná síť, a jestli paměť ověřených faktů sníží vymyšlené odpovědi. Obojí jde změřit.

## 2. Nejnadějnější zapojení

```
                    OTÁZKA
                       │
          ┌────────────▼─────────────┐
          │ ADRESA: kam se podívat   │  malá naučená část
          └──────┬────────────┬──────┘
                 │            │
   ┌─────────────▼───┐   ┌────▼──────────────────────────┐
   │ HEMISFÉRA A: SÍŤ│   │ HEMISFÉRA B: PAMĚŤ            │
   │ váhy = adresy   │   │ 1 tvrdá fakta (ověřil stroj)  │
   │ do tabulek      │◄──┤ 2 znalosti se zdrojem a datem │
   │ počítá se jen   │   │ 3 domněnky                    │
   │ vybraná část    │   │ čte se adresou                │
   └─────────┬───────┘   └────▲──────────────────────────┘
             │ návrh odpovědi │ zapisuje jen zvláštní agent
             ▼                │ a strojová kontrola
   ┌──────────────────────────┴───┐
   │ KONTROLA NÁVRHU PROTI PAMĚTI │
   └───┬──────────┬───────────┬───┘
   souhlasí   nesouhlasí   nic v paměti a síť si není jistá
       │          │           │
       ▼          ▼           ▼
   ODPOVĚĎ   druhé kolo     „NEVÍM“
             přes síť
             s nalezeným faktem
```

Klikací verze je na stránce [`adn-r-stavba.html`](adn-r-stavba.html).

Proč zrovna takhle:

- **Síť je širší, ale levná.** Váhy jsou 4bitové adresy do tabulek (4× méně megabajtů na váhu) a u každého slova se
  počítá jen vybraná část (méně násobení). Za stejné megabajty a stejný výpočet jako malá přesná síť se tak vejde síť
  několikrát širší. Jestli je taky chytřejší, to je pokus C.
- **Druhá hemisféra je paměť, ne další model.** Dva modely chybují na stejných otázkách. Paměť má jinou informaci
  než síť, a proto ji může opravit.
- **Paměť má tři vrstvy podle jistoty** a síť do té nejspodnější nezapisuje nikdy.
- **„Nevím“ je platná odpověď.** Vymyšlená odpověď vzniká, když síť odpoví, i když neví. Kontrola proti paměti dává
  síti důvod mlčet.

## 3. Plán pokusů a pravidla určená předem

Pravidla pro každý pokus (převzatá z oponentury): dovolená ztráta a pravidlo výběru jsou určené předem; nic se
nevybírá na zkušebních datech; vždy je změřená nejlevnější dostatečná kontrola; rozdíly se uvádějí s 95% intervalem;
u paměti zvlášť položky, které v ní jsou, a které ne.

### Pokusy A až C: malá síť učená od nuly ([`net.py`](../experiments/vetev/net.py))

- **Síť:** jazykový model se 4 bloky, šířka 128, slovník 4 096 slovních dílků, okno 128 dílků. Obyčejná podoba má
  1,3 mil. vah a 2,66 MB.
- **Text:** anglická encyklopedie WikiText-103, 153 mil. dílků (539 MB textu). Metr: bity na bajt zkušebního textu.
- **Hloubka učení.** Dvě etapy. *Mapa:* každá varianta přečte 20 mil. dílků. *Hluboký běh:* rozhodující varianty
  přečtou celý text jednou (150 mil. dílků, 115 dílků na jednu váhu). Po 1, 2,5, 5, 10, 20, 40 a 80 mil. dílků se
  měří ověřovací text, takže je vidět, jestli rozdíl mezi variantami s hloubkou učení roste, nebo mizí.
- **Rychlost učení** se vybere jednou, pro obyčejnou síť, na ověřovacím textu ze tří hodnot; pak je pro všechny
  stejná. To je výhoda pro obyčejnou síť, ne pro naše varianty.
- **Co se počítá jako rozdíl.** Obyčejná síť se učí třikrát s jiným náhodným začátkem. Rozdíl mezi dvěma variantami
  menší než rozpětí těchto tří běhů není výsledek.
- **Pokus A, tabulka vah:** tabulka 16 (a 4) hodnot od prvního kroku; zapnutá až na poslední čtvrtinu učení; přidaná
  na hotovou síť; přidaná a doladěná. Kontrola při stejných megabajtech: menší přesná síť (šířka 64).
- **Pokus B, výběr neuronů:** střední vrstva 4× širší v 16 skupinách, u každého dílku se počítají 4 (stejně
  násobení jako obyčejná síť). Kontroly: obyčejná síť; široká síť počítaná celá (strop); široká síť, na které se
  výběr dělá až dodatečně (dokonalý a naučený).
- **Pokus C, obojí dohromady:** střední vrstva 8× širší ve 32 skupinách, počítají se 4, váhy v tabulce 16 hodnot:
  2,70 MB a 1,46 mil. násobení na dílek proti 2,66 MB a 1,44 mil. u obyčejné sítě. Stejná paměť, stejný výpočet.
- **O velikost výš:** síť šířky 256 (4,2 mil. vah) přesná a s tabulkou (2,2 MB) proti obyčejné malé (2,66 MB).

### Pokus D: paměťová hemisféra na skutečných otázkách ([`memq.py`](../experiments/vetev/memq.py))

- **Otázky:** skutečné dotazy lidí z vyhledávače Google s krátkou ověřenou odpovědí (Natural Questions). 600
  zkušebních, 200 ověřovacích.
- **Paměť:** 74 696 odstavců encyklopedie (43 MB textu). U poloviny otázek v ní odstavec s odpovědí je, u poloviny
  byl schválně vyjmut.
- **Adresa:** počítání slov otázky (BM25), žádná neuronová síť. Správný odstavec najde jako první u 37 % otázek,
  mezi prvními pěti u 64 %.
- **Modely:** neupravené Qwen2.5 s 0,5, 1,5 a 3,1 mld. vah.
- **Způsoby:** model sám; odstavec vložený před otázku; paměť jen kontroluje odpověď; smyčka (návrh → kontrola
  pamětí → druhá adresa z otázky a návrhu → druhé kolo → jinak „nevím“); slova z nalezených odstavců mají při psaní
  přednost (nic se nevkládá).
- **Tři přihrádky:** správně (odpověď obsahuje některou z uznaných odpovědí), špatně (vymyšleno), „nevím“.
- **Prahy** se volí na ověřovacích otázkách pravidlem určeným předem: co nejvíc „správně minus špatně“.
- **Nejlevnější kontrola:** malý čtecí nástroj (33 mil. vah), který odpověď jen vybere z nalezeného odstavce.

### Co jde na tomto stroji a co ne

Stroj má 4 procesorová jádra a žádnou grafickou kartu.

| | Jde tady | Nejde bez grafické karty |
|---|---|---|
| Pokus D (paměť na otázkách) | naplno, model se jen používá | – |
| Pokusy A až C (tabulka a výběr učené se sítí) | v malém: síť s 1 až 5 mil. vah, hodiny učení | totéž na velikosti Qwenu |
| Význam výsledku | síto: co neprojde v malém, nemá cenu platit na kartě | potvrzení pro velký model |

Výsledek v malém je náznak, ne důkaz pro velký model. Výstupem této větve je proto seznam, co pustit na kartě
(kapitola 6).

## 4. Myšlenky majitele k této větvi

| Myšlenka | Co o ní zatím říkají měření | Jak ji ověřit |
|---|---|---|
| Jedna hemisféra model, druhá paměť; smyčka znovu přes model | Dva modely vedle sebe nepomáhají, protože chybují společně. Paměť má jinou informaci, takže jako druhá hemisféra dává smysl. Smyčka je druhé kolo přes síť s nalezeným faktem. | Pokus D. |
| Paměť, která se sama ukládá a archivuje | Neměřeno. Zápis má dělat zvláštní agent a do spodní vrstvy smí jen to, co ověří stroj. | Po pokusu D: změřit, kolik zapsaných faktů je správně a jestli starý záznam nepřebije nový. |
| Paměť s velkým množstvím tvrdých faktů sníží vymyšlené odpovědi | Neměřeno. Na otázkách se dosud měřil jen vložený text ve zkoušce s výběrem z možností, a ten škodil. | Pokus D počítá vymyšlené odpovědi přímo. |
| Obory: matematika, fyzika, algebra, prostorové úlohy | Mapa příbuznosti oborů v síti je; pevná skupina vah na obor nefunguje. | Spodní vrstvu paměti stavět po oborech, kde jde fakt ověřit strojem (matematika: Lean; fyzika a technika: výpočet, simulace). |
| Bez tréninku je to k ničemu; začít úzkým tématem a přidávat | Souhlasí s měřením: všechno přidané dodatečně selhalo. | Pokusy A až C jsou trénink v malém. Na kartě: nejdřív jeden obor, změřit, potom další. |
| Fakta v paměti s koeficientem pravděpodobnosti (E = mc² téměř 100 %, datum 100 %, domněnka třeba 97 %) | Sedí na tři vrstvy: dělá z nich plynulou stupnici. Koeficient musí být kalibrovaný: z tvrzení označených 90 % má být pravda zhruba 90 %. (Riemannova hypotéza dokázaná není; je to příklad domněnky s vysokým koeficientem.) | Pokus D měří první verzi: míru jistoty u každé odpovědi a jestli sedí se skutečností. |
| Trénink musí být hluboký, ne rychlé zkoušky | Oprávněná výhrada. Krátký běh může dát závěr, který při delším učení neplatí. | Křivka učení u každé varianty a hluboké běhy přes celý text; na kartě řádově víc. |
| Bohatší trénink z mnoha oborů, učení od velkých modelů | Jak je model naučený, dělá 3,5× (SmolLM2 1,7 mld. = Qwen 0,5 mld.). Malá zkouška učitele vyšla. | Na kartě; před tím ověřit podmínky poskytovatelů k učení na jejich výstupech. |

## 5. Výsledky

Doplňují se sem, jak pokusy dobíhají.

## 6. Co pustit na grafické kartě

Doplní se po výsledcích: pro každý bod co přesně pustit, jak dlouho poběží a kolik zhruba stojí.
