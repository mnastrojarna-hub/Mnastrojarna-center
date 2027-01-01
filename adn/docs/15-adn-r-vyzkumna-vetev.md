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

## 3. Plán pokusů

Pravidla pro každý pokus (převzatá z oponentury): dovolená ztráta je určená předem; nic se nevybírá na zkušebních
datech; vždy je změřená nejlevnější dostatečná kontrola; rozdíly se uvádějí s 95% intervalem; u paměti zvlášť
položky, které v ní jsou, a které ne.

### Pokus A: tabulka vah učená se sítí

- **Otázka:** je síť s tabulkou učenou od začátku lepší než síť, které se tabulka přidala potom? A je větší síť
  s tabulkou lepší než malá přesná síť o stejných megabajtech?
- **Jak:** malý jazykový model učený od nuly na encyklopedickém textu. Stejná data, stejný počet kroků, stejný metr
  (bity na bajt zkušebního textu) pro všechny varianty.
- **Kontrola:** malá přesná síť o stejných megabajtech.

### Pokus B: výběr neuronů učený se sítí

- **Otázka:** když je střední vrstva 4× širší a u každého slova se počítá jen čtvrtina skupin, které vybere naučená
  adresa, je to lepší než hustá síť se stejným počtem násobení?
- **Kontrola:** hustá síť se stejným počtem násobení; a výběr přidaný dodatečně na hustou širokou síť (to, co na
  Qwenu selhalo).

### Pokus C: obojí dohromady

- **Otázka:** širší síť s tabulkou i výběrem proti malé přesné síti, **stejné megabajty i stejný výpočet**. To je
  šachovnice v malém.

### Pokus D: paměťová hemisféra na skutečných otázkách

- **Otázky:** skutečné dotazy lidí z vyhledávače s krátkou ověřenou odpovědí.
- **Paměť:** odstavce encyklopedie. U poloviny zkušebních otázek je odstavec s odpovědí v paměti, u poloviny schválně
  není.
- **Sestavy:** model sám; model s pamětí; druhé kolo přes model; kontrola návrhu proti paměti s možností „nevím“.
  Tři velikosti modelu Qwen (neupravené).
- **Co se počítá:** správně, špatně (vymyšleno), „nevím“; megabajty a výpočet.
- **Kontrola:** malý čtecí nástroj, který odpověď jen vybere z nalezeného odstavce (žádný velký model).

### Co jde na tomto stroji a co ne

Stroj má 4 procesorová jádra a žádnou grafickou kartu. Pokusy A až C proto běží na malé síti (jednotky milionů vah,
desítky minut na variantu). Říkají, jestli mechanismus funguje; neříkají, kolik dá u velkého modelu. Pokus D běží
na hotových modelech Qwen do 3,1 mld. vah. Přenesení A až C na Qwen (doučení s tabulkou a výběrem uvnitř) potřebuje
grafickou kartu.

## 4. Myšlenky majitele k této větvi

| Myšlenka | Co o ní zatím říkají měření | Jak ji ověřit |
|---|---|---|
| Jedna hemisféra model, druhá paměť; smyčka znovu přes model | Dva modely vedle sebe nepomáhají, protože chybují společně. Paměť má jinou informaci, takže jako druhá hemisféra dává smysl. Smyčka je druhé kolo přes síť s nalezeným faktem. | Pokus D. |
| Paměť, která se sama ukládá a archivuje | Neměřeno. Zápis má dělat zvláštní agent a do spodní vrstvy smí jen to, co ověří stroj. | Po pokusu D: změřit, kolik zapsaných faktů je správně a jestli starý záznam nepřebije nový. |
| Paměť s velkým množstvím tvrdých faktů sníží vymyšlené odpovědi | Neměřeno. Na otázkách se dosud měřil jen vložený text ve zkoušce s výběrem z možností, a ten škodil. | Pokus D počítá vymyšlené odpovědi přímo. |
| Obory: matematika, fyzika, algebra, prostorové úlohy | Mapa příbuznosti oborů v síti je; pevná skupina vah na obor nefunguje. | Spodní vrstvu paměti stavět po oborech, kde jde fakt ověřit strojem (matematika: Lean; fyzika a technika: výpočet, simulace). |
| Bez tréninku je to k ničemu; začít úzkým tématem a přidávat | Souhlasí s měřením: všechno přidané dodatečně selhalo. | Pokusy A až C jsou trénink v malém. Na kartě: nejdřív jeden obor, změřit, potom další. |
| Bohatší trénink z mnoha oborů, učení od velkých modelů | Jak je model naučený, dělá 3,5× (SmolLM2 1,7 mld. = Qwen 0,5 mld.). Malá zkouška učitele vyšla. | Na kartě; před tím ověřit podmínky poskytovatelů k učení na jejich výstupech. |

## 5. Výsledky

Doplňují se sem, jak pokusy dobíhají.
