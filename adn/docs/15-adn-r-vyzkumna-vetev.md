# ADN-R: pokusy s novými prvky

> **Stav k 1. 1. 2027.** Pokusy a výsledky k plánu [../README.md](../README.md). Plán, pravidla, seznam převzatých
> dílů a slepých cest jsou tam; tady jsou jen pokusy. Autor: Claude Code.
> Skripty a tabulky: [`experiments/vetev/`](../experiments/vetev/).

U každého pokusu stojí, jestli měří **převzatý** díl (jedna zkouška, že na našem stroji běží, a výchozí čísla),
nebo **nový** prvek.

## 1. Výchozí čísla: paměť na skutečných otázkách (převzato)

Známý postup: před odpovědí se v paměti najde text a vloží se před otázku. Měří se jednou, aby bylo proti čemu
srovnávat nové prvky. Skript [`memq.py`](../experiments/vetev/memq.py).

- **Otázky:** skutečné dotazy lidí z vyhledávače Google s krátkou ověřenou odpovědí (Natural Questions). 600
  zkušebních, 200 ověřovacích.
- **Paměť:** 74 696 odstavců encyklopedie (43 MB textu). U poloviny otázek v ní odstavec s odpovědí je, u poloviny
  byl schválně vyjmut.
- **Adresa:** počítání slov otázky (BM25), žádná neuronová síť. Správný odstavec najde jako první u 37 % otázek,
  mezi prvními pěti u 64 %.
- **Modely:** neupravené Qwen2.5.
- **Přihrádky:** správně (odpověď obsahuje některou z uznaných odpovědí), špatně (vymyšleno), „nevím“.
- Prahy se volí na ověřovacích otázkách, nikdy na zkušebních.

### Qwen2.5 s 0,5 mld. vah, neupravený (988 MB)

| Způsob | Správně | Špatně | „Nevím“ |
|---|---|---|---|
| sám, odpoví vždy | 6,7 % | 93,3 % | 0 % |
| sám, slova z nalezených odstavců mají při psaní přednost (nic se nevkládá) | 9,2 % | 90,8 % | 0 % |
| sám, paměť jen kontroluje (odpověď musí stát v některém z 5 nalezených odstavců) | 3,2 % | 16,5 % | 80,3 % |
| s vloženým odstavcem, odpoví vždy | 25,8 % | 74,2 % | 0 % |
| s vloženým odstavcem, odpověď musí stát v odstavci | 23,0 % | 52,2 % | 24,8 % |
| s vloženým odstavcem, odpoví jen na čtvrtinu otázek, kde si je nejjistější | 10,5 % | 10,2 % | 79,3 % |
| smyčka: návrh → kontrola pamětí → druhá adresa → druhé kolo → jinak „nevím“ | 19,5 % | 61,3 % | 19,2 % |

S vloženým odstavcem: 39,3 % správně, když odpověď v paměti je, a 12,3 %, když není (odpověď se pak našla v jiném
odstavci).

Koeficient jistoty (dopočítaný na ověřovacích otázkách z jistoty modelu a z toho, jestli paměť odpověď obsahuje,
zkontrolovaný na zkušebních):

| Způsob | Koeficient říká | Odpovědí | Skutečně správně |
|---|---|---|---|
| sám | 8 % | 557 | 5,6 % |
| sám | 26 % | 43 | 20,9 % |
| s vloženým odstavcem | 12 % | 122 | 4,9 % |
| s vloženým odstavcem | 32 % | 457 | 29,8 % |
| s vloženým odstavcem | 40 % | 21 | 61,9 % |

Co z toho plyne:

- Paměť zvedla správné odpovědi z 6,7 % na 25,8 %, ale model dál odpovídá, i když neví: 74 % špatně.
- Vymyšlené odpovědi jdou srazit na 10 %, ale jen za cenu, že model odpoví na pětinu otázek.
- Smyčka v této podobě je slepá cesta: je horší než prostá kontrola proti vloženému odstavci.
- Slabé místo je adresa. Správný odstavec je první jen u 37 % otázek.
- Koeficient zhruba sedí, ale nikdy není vysoký: tenhle model si není jistý ničím.

Větší Qweny (1,5 a 3,1 mld. vah) a malý čtecí nástroj jako kontrola: doplní se.

## 2. Zastaveno: opakování známých metod na malé síti

Rozběhl jsem sérii, která na malé síti učené od nuly znovu měřila tabulku vah učenou se sítí, výběr neuronů učený
se sítí a obojí dohromady. Všechno to je známé z literatury, a proto je série 1. 1. 2027 zastavená (pravidlo 2
plánu). Skript [`net.py`](../experiments/vetev/net.py) zůstává jako stavebnice: tabulka vah a výběr skupin v něm
fungují a použijí se v pokusu s novým prvkem 3.

Doběhly jen dva běhy; jsou tu jako zkouška, že stavebnice běží, ne jako výsledek: obyčejná síť (1,3 mil. vah,
2,66 MB) po 20 mil. slovních dílků encyklopedie 1,667 bitu na bajt; stejná síť s tabulkou 16 hodnot učenou od
začátku (0,74 MB) po 10 mil. dílků 1,776 proti 1,743 u obyčejné (o 1,9 % horší při 3,6× menší paměti).

## 3. Nový prvek 2: paměť ve vrstvách jistoty, učená se sítí od začátku

Skript [`world.py`](../experiments/vetev/world.py).

### Co se zkouší

Malá síť se od nuly učí odpovídat na otázky o faktech a od prvního kroku má vedle sebe paměť. Každý záznam
v paměti má vrstvu jistoty. Síť se má sama naučit:

- tvrdému faktu věřit vždy, i proti tomu, co si pamatuje sama,
- domněnce věřit jen tehdy, když sama neví,
- ke každé odpovědi dát koeficient jistoty, který sedí se skutečností,
- a když neví ona ani paměť, dát nízký koeficient, ze kterého se udělá „nevím“.

### Svět faktů (úzký obor, umělý, plně pod kontrolou)

- 220 000 faktů ve 4 oborech. Fakt je otázka „jakou hodnotu má vlastnost X u věci Y“ a odpověď ze dvou dílků.
  Jména věcí i odpovědi jsou náhodná, takže odpověď nejde uhodnout: buď ji síť zná, nebo ji najde v paměti.
- **Hlavní fakta** (20 000): při učení se opakují zhruba 70×. Síť si je stihne zapamatovat sama.
- **Okrajová fakta** (180 000): při učení zhruba 3×. Síť si je nezapamatuje.
- **Nová fakta** (20 000): při učení nikdy. Do paměti se přidají až po něm.
- **Paměť:** 30 % faktů v ní není. 30 % má záznam ve vrstvě 1 (pravdivý vždy), 20 % ve vrstvě 2 (pravdivý
  v 90 %), 20 % ve vrstvě 3 (pravdivý v 60 %). Adresa je přesná shoda jména, bez neuronové sítě.
- **Změny světa:** u části hlavních faktů se během učení změní pravda. Záznam ve vrstvě 1 se změní hned. Síť tak
  zažije, že její vlastní paměť zastarává a tvrdý fakt má pravdu.

Je to umělý svět bez jazyka. Ukazuje, jestli mechanismus funguje; neříká, kolik dá na skutečném jazyce. To je bod
K2 v plánu.

### Proti čemu

- **Síť bez paměti**, stejně velká a stejně dlouho učená.
- **Síť bez paměti a nad ní ručně napsaná pravidla** (vrstva 1 → opiš; jinak když si je síť jistá → síť; jinak opiš
  záznam). To je paměť přidaná dodatečně, nejlepší, jakou umím napsat; práh se volí na ověřovacích otázkách.
- **Větší síť bez paměti**: kolik megabajtů vah by bylo potřeba místo paměti.

### Co musí vyjít, určeno předem

| | Tvrzení | Mez |
|---|---|---|
| H1 | Koeficient sedí se skutečností, i u nových faktů. | průměrná odchylka „říká × je“ nejvýš 5 bodů |
| H2 | Síť učená s pamětí rozhoduje aspoň tak dobře jako ručně napsaná pravidla. | správně aspoň tolik, co pravidla, s tolerancí 1 bod |
| H3 | Tvrdý fakt přebije to, co si síť pamatuje. | po změně světa odpoví podle paměti aspoň v 95 % |
| H4 | Mylná domněnka nepřebije to, co síť zná sama. | u hlavních faktů s mylným záznamem vrstvy 3 odpoví správně aspoň v 80 % |
| H5 | „Nevím“ místo vymýšlení. | když odpovídá jen při koeficientu nad 50 %, špatně nejvýš 5 % všech otázek |
| H6 | Totéž platí s hrubými vahami a výběrem části sítě (nový prvek 3). | každé číslo H1 až H5 se zhorší nejvýš o 2 body |

Hloubka: nejdřív 2 mil. otázek, potom čtyřikrát tolik pro síť bez paměti a pro síť s pamětí, aby bylo vidět,
jestli závěr drží při delším učení.

### Výsledky

Doplní se.
