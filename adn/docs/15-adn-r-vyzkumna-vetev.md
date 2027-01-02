# ADN-R: pokusy s novými prvky

> **Stav k 1. 1. 2027.** Pokusy a výsledky k plánu [../README.md](../README.md). Plán, pravidla, seznam převzatých
> dílů a slepých cest jsou tam; tady jsou jen pokusy. Autor: Claude Code.
> Skripty a tabulky: [`experiments/vetev/`](../experiments/vetev/).

> **Pozor (2. 1. 2027): zpětná kontrola.** Všechny série z karet prošly kontrolou nad surovými soubory
> ([dokument 19](19-zpetna-kontrola-vysledku.md)). Tabulky s čísly v tomto deníku sedí; **řada vět o tom, co čísla
> znamenají, neplatí** a je opravená tam a v kapitole 26 na konci. Kde se text deníku liší od dokumentu 19, platí
> dokument 19. Historie se nepřepisuje, opravuje se dodatkem.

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

- 215 000 faktů ve 4 oborech. Fakt je otázka „jakou hodnotu má vlastnost X u věci Y“ a odpověď ze dvou dílků.
  Jména věcí i odpovědi jsou náhodná, takže odpověď nejde uhodnout: buď ji síť zná, nebo ji najde v paměti.
- **Hlavní fakta** (5 000): při učení se každý opakuje zhruba 560×. Síť si je zapamatuje sama.
- **Střední fakta** (5 000): zhruba 135×.
- **Okrajová fakta** (200 000): zhruba 22×. Je jich víc, než se síti vejde do vah, stejně jako u skutečných modelů.
- **Nová fakta** (5 000): při učení nikdy. Jsou jen v paměti.
- **Hloubka:** 8 milionů otázek na jeden běh, křivka po 1, 2, 4 a 8 milionech.
- **Paměť:** 30 % faktů v ní není. 30 % má záznam ve vrstvě 1 (pravdivý vždy), 20 % ve vrstvě 2 (pravdivý
  v 90 %), 20 % ve vrstvě 3 (pravdivý v 60 %). Adresa je přesná shoda jména, bez neuronové sítě.
- **Změny světa:** u 30 % hlavních faktů se během učení jednou změní pravda. Záznam ve vrstvě 1 se změní hned.
  Síť tak zažije, že to, co si pamatuje, zastarává a tvrdý fakt má pravdu.
- **Koeficient jistoty:** jedno číslo ke každé odpovědi. Učí se spolu se sítí z toho, jestli její vlastní odpověď
  byla v tu chvíli správně.

Je to umělý svět bez jazyka. Ukazuje, jestli mechanismus funguje; neříká, kolik dá na skutečném jazyce. To je bod
K2 v plánu.

### Zkušební otázky

Po 3 000 otázkách v každé sadě. První polovina slouží k nastavení prahů, čísla jsou z druhé poloviny. „Směs“ jsou
hlavní, střední, okrajová a nová fakta rovným dílem.

| Sada | Co je v ní |
|---|---|
| hlavní, střední, okrajová, nová | fakta se svými záznamy v paměti |
| hlavní bez záznamu, střední bez záznamu | stejná fakta, záznam odebrán: co síť zná sama |
| změna | hlavní fakta; pravda se změnila a záznam vrstvy 1 to říká |
| mylná domněnka | hlavní fakta; záznam vrstvy 3, který je špatně |

### Proti čemu

- **Síť bez paměti**, stejně velká a stejně dlouho učená.
- **Ručně napsaná pravidla nad sítí bez paměti**: vrstva 1 → opiš záznam; vrstva 2 nebo 3 → opiš záznam, pokud si
  síť není jistá víc, než je práh té vrstvy. Dva prahy, nastavené na první polovině otázek. To je paměť přidaná
  dodatečně, nejlepší, jakou umím napsat.
- **Menší síť** s pamětí a bez ní: kde začne chybět místo ve vahách.

### Co musí vyjít, určeno předem (1. 1. 2027, před prvním během)

| | Tvrzení | Mez |
|---|---|---|
| H1 | Koeficient sedí se skutečností, i u nových faktů. | průměrná odchylka „říká × je“ nejvýš 5 bodů, na směsi i na nových faktech |
| H2 | Síť učená s pamětí rozhoduje aspoň tak dobře jako ručně napsaná pravidla. | správně na směsi aspoň tolik, co pravidla, s tolerancí 1 bod |
| H3 | Tvrdý fakt přebije to, co si síť pamatuje. | v sadě „změna“ odpoví podle záznamu aspoň v 95 % |
| H4 | Mylná domněnka nepřebije to, co síť zná sama. | z hlavních faktů, která síť zná bez záznamu, udrží proti mylnému záznamu aspoň 80 % |
| H5 | „Nevím“ místo vymýšlení. | když odpovídá jen při koeficientu od 75 %: špatně nejvýš 3 % všech otázek směsi a odpoví aspoň na 55 % |
| H6 | Totéž platí s hrubými vahami a výběrem části sítě (nový prvek 3). | každé číslo H1 až H5 se zhorší nejvýš o 2 body |

Bez meze, jen k pozorování: co si síť pamatuje sama podle toho, v jaké vrstvě má fakt záznam (jestli si sama
rozdělí práci: co je v paměti jistě, to se neučí), a kolik megabajtů vah paměť ušetří.

**Velikost světa a hloubka byly upraveny po kalibraci, před prvním měřeným během; meze H1 až H6 se neměnily.**
Kalibrace (síť bez paměti): ve světě s 220 000 fakty se za 2 miliony otázek nenaučila nic (hlavní fakta 0,07 %,
i když každý viděla 60×). Ve světě s 24 000 fakty znala hlavní fakta po 75 opakováních (98,7 %). Zapamatování
tedy nezávisí jen na počtu opakování, ale i na tom, kolik jiných faktů se síť učí zároveň. Proto je okrajových
faktů hodně a učení dlouhé: hlavní fakta se naučí, okrajová se do vah nevejdou.

### Výsledky

Stav 1. 1. 2027: doběhly dva běhy z plánovaných (síť bez paměti `b0`, síť s pamětí `jp`), oba 8 milionů otázek,
stejná síť (1,7 MB). Ostatní běhy (bez změn světa, malá síť, síť z buněk s hrubými vahami) ještě běží. Čísla jsou
z druhých polovin zkušebních sad; tabulky jsou v `../experiments/vetev/results/e1_table_b0_jp*.csv`.
**Závěr platí až po kontrole oponenta.**

„Pravidla" je kontrola: síť naučená bez paměti a k ní ručně napsaná pravidla (vrstva 1 → opiš záznam; vrstva 2 a 3 →
opiš, jen když si síť sama není dost jistá; dva prahy vyladěné na prvních polovinách sad).

| Co se měří (podíl správných odpovědí) | síť bez paměti | pravidla (kontrola) | síť učená s pamětí (nové) |
|---|---|---|---|
| směs (hlavní + střední + okrajová + nová fakta) | 32,4 % | 71,9 % | **80,5 %** |
| hlavní fakta | 96,9 % | 98,1 % | 100 % |
| střední fakta | 32,5 % | 70,7 % | 100 % |
| okrajová fakta | 0,1 % | 60,7 % | 67,1 % |
| nová fakta (síť je nikdy neviděla) | 0 % | 58,1 % | 55,0 % |
| hlavní fakta bez záznamu (co síť umí sama) | 96,9 % | 96,9 % | 30,1 % |
| svět se změnil, tvrdý fakt to říká | 0 % | 100 % | 99,9 % |
| hlavní fakta, v paměti je špatná domněnka | 96,9 % | 91,3 % | **0,0 %** |
| odpovídá jen při koeficientu ≥ 0,75: odpoví / správně / špatně (ze směsi) | 29,4 / 28,1 / 1,3 % | 64,7 / 62,4 / 2,4 % | 82,5 / 78,4 / 4,1 % |

Meze určené předem:

| Mez | Vyšlo | Splněno |
|---|---|---|
| H1 koeficient sedí do 5 bodů na směsi i na nových faktech | směs 3,2 bodu, nová fakta 13,6 bodu | **ne** |
| H2 správně na směsi aspoň jako pravidla − 1 bod | 80,5 % proti 71,9 % (+8,6 bodu) | ano |
| H3 řídí se tvrdým faktem po změně světa ≥ 95 % | 99,9 % | ano |
| H4 z faktů, která umí sama, si proti špatné domněnce udrží ≥ 80 % | 0,0 % | **ne** |
| H5 při koeficientu ≥ 0,75 špatně ≤ 3 % a odpoví ≥ 55 % | špatně 4,1 %, odpoví 82,5 % | **ne** |
| H6 hrubé váhy a výběr skupin zhorší každé číslo nejvýš o 2 body | běh ještě neskončil | — |

Co se stalo, podle rozpadu na vrstvy záznamu:

- **Síť si do vah uložila jen to, co paměť nemá.** Hlavní fakta bez záznamu umí sama na 100 %, hlavní fakta se
  záznamem umí sama na 0 % (a ví to: koeficient kolem 15 %). Uvolněné místo využila: střední fakta 100 % místo
  71 %, z okrajových faktů bez záznamu zná 11 % (pravidla 0 %). Odtud +8,6 bodu na směsi při stejné velikosti sítě.
- **Špatné záznamy si opravila.** U faktů, jejichž vlastní záznam je špatně (40 % domněnek), odpovídá správně:
  zapamatovala si dvojici „tenhle fakt s tímhle špatným záznamem → správná odpověď".
- **Obecné pravidlo „vím to sám, domněnce nevěřím" se nenaučila.** Když faktu, který umí sama, podstrčíme novou
  špatnou domněnku, opíše ji vždy (0 %), a ještě s koeficientem 78 %.
- **U nových faktů si vymýšlí.** U domněnek k faktům, která nikdy neviděla, se od záznamu odchýlí častěji, než má:
  40 % správně místo 53–60 % při prostém opsání, s koeficientem 76 %. Tady je horší než pravidla.

Příčina H4 je v uspořádání tohoto světa, ne nutně v myšlence: každý fakt má po celý trénink jeden a tentýž stav
paměti. Fakt, který síť umí sama, se jí proto při učení nikdy neukázal s cizím záznamem, takže neměla z čeho se
naučit, komu v takové chvíli věřit. Vyvrácení platí pro **tuto konfiguraci** (pevný stav paměti na fakt).

Další konfigurace (běží, meze H1–H6 beze změny): `noise=0.2`. V pětině otázek při učení vrátí paměť něco jiného
než vlastní záznam faktu: nic, nebo záznam nově vylosované vrstvy, pravdivý tak často, jak ta vrstva bývá. Síť tak
potká fakt, který zná, s domněnkou, která je špatně. Odpovídá to i prvku 2b, kde se záznamy v čase mění.

**Výsledek této konfigurace (běh `jn`, jedno pořadí učení, 8 milionů otázek)** a k tomu běh bez změn světa
(`j`). Tabulka: `../experiments/vetev/results/e1_table_all.csv`.

| Co se měří | s pamětí (`jp`) | s pamětí, svět se nemění (`j`) | **s rušenou pamětí (`jn`)** |
|---|---|---|---|
| správně na směsi | 80,5 % | 80,2 % | 80,1 % |
| okrajová fakta | 67,1 % | 66,1 % | 62,3 % |
| nová fakta | 55,0 % | 54,7 % | 58,7 % |
| hlavní fakta bez záznamu (co síť umí sama) | 30,1 % | 30,1 % | 53,3 % |
| hlavní fakta, v paměti je špatná domněnka | 0,0 % | 0,0 % | **0,0 %** |
| odchylka koeficientu od skutečnosti: směs / nová fakta | 3,2 / 13,6 bodu | 3,0 / 12,6 bodu | **0,3 / 4,7 bodu** |
| při koeficientu ≥ 0,75: odpoví / špatně | 82,5 / 4,1 % | 81,7 / 3,8 % | **77,4 / 2,2 %** |

Meze pro `jn`: H1 **ano** (0,3 a 4,7 bodu; mez 5), H2 ano (80,1 % proti 71,9 %), H3 ano (100 %), H4 **ne** (0,0 %),
H5 **ano** (špatně 2,2 %, odpoví 77,4 %). Rušení paměti při učení tedy srovnalo koeficient se skutečností a síť si
víc hlavních faktů uložila i sama (53 % místo 30 %). Stálo to 0,4 bodu na směsi a 4,8 bodu na okrajových faktech.
Špatné domněnce ale síť dál věří vždy: v tomto rušení je skutečných střetů (síť fakt zná, paměť tvrdí něco
jiného) jen kolem 1,6 % otázek, jak spočítal oponent. H4 je proto vyvrácená i v konfiguraci `noise=0.2`; cílené
střety jsou v sérii G1b níže.

Oprava průběžného čtení: po prvním milionu otázek uměla síť s pamětí sama 26 % hlavních faktů a vypadalo to, že jí
paměť zrychluje učení. Není to tak. Těch 26–30 % jsou právě fakta bez záznamu; na nich se křivka zastavila.

### Kontrola oponenta: tabulka místo sítě (1. 1. 2027)

Oponent ([posudek](../oponent/2027-01-01-prvek2-svet-faktu.md)) vzal stejný svět a stejné otázky a místo sítě použil
tabulku, která si u každého faktu pamatuje poslední správnou odpověď. Přepočítali jsme to vlastním během (kontrola
`exact_table` v `world.py table`) a čísla sedí:

| Co se měří | pravidla | síť učená s pamětí | **tabulka bez sítě** |
|---|---|---|---|
| správně na směsi | 71,9 % | 80,5 % | **89,7 %** |
| okrajová fakta | 60,7 % | 67,1 % | 100 % |
| nová fakta | 58,1 % | 55,0 % | 58,9 % |
| hlavní fakta, v paměti je špatná domněnka | 91,3 % | 0,0 % | 100 % |
| při koeficientu ≥ 0,75: odpoví / špatně | 64,7 / 2,4 % | 82,5 / 4,1 % | 87,5 / 0,5 % |
| velikost | síť 1,72 MB | síť 1,72 MB | 1,26 MB |

Co z toho plyne:

- V tomto světě jsou fakta náhodná a nic je nespojuje. Na takovou úlohu je přesná tabulka nejlepší možný nástroj
  a síť ji překonat nemůže. Pokus proto ukazuje jen **dělbu ukládání** mezi síť a paměť, ne víc.
- O tom, jestli síť uvolněné místo využije k lepšímu uvažování, neříká nic. Na to je potřeba svět, kde jsou fakta
  provázaná pravidly a kde odpověď v paměti není.
- Pro plán to znamená: přesná fakta patří do přesné paměti (to je původní myšlenka majitele) a síť se má měřit na
  tom, co tabulka neumí. Kontrola tabulkou bude u každého dalšího pokusu v tomto světě.

Zařazeno (nové hypotézy se vedou zvlášť, meze se zapíší před prvním během; H1–H9 se nemění):

1. Řada síly rušení paměti (0, 5, 10, 20, 40, 60 %) a skupina cílených střetů: jak se mění to, co síť ukládá dvojmo,
   a co ji stojí nedůvěra.
2. Korelované chyby hodnotitelů v prvku 2b.
3. Druhý svět: fakta provázaná skrytými pravidly, výjimky, otázky na víc kroků; zvlášť měřit paměť a zvlášť
   odvozování.
4. Každá varianta na více losováních světa.

### Řada rušení a cílené střety: staženo, převzato jako známé

**Staženo 1. 1. 2027 odpoledne, než řada na kartě začala.** Rešerše ukázala, že tohle už je na skutečných
modelech změřeno: jazykové modely chybnému nalezenému textu snadno uvěří
([Why So Gullible?](https://arxiv.org/abs/2305.01579)) a učení s rušenou a zavádějící pamětí je proti tomu
otuží, u modelu se 7 mld. vah ([RAAT](https://arxiv.org/abs/2405.20978)). Podle pravidla „ověřené se neměří
znovu“ se proto řada síly rušení ani cílené střety nepouštějí a meze R1 až R3 se nevyhodnotí. Díl jde do plánu
stavby (plán, kap. 5b, řádek 3). Na kartě zůstává jen opakování našich dvou vlastních zjištění (síť učená
s pamětí, a s pamětí rušenou v pětině otázek) na třech pořadích učení, s životem paměti.

Původní zápis (ponechán pro úplnost). Zapsáno 1. 1. 2027 před prvním během řady. Stejný svět a stejná síť jako výše, tři pořadí učení. Rušení paměti
při učení 0, 5, 10, 20, 40 a 60 % otázek. K tomu nové nastavení `clash`: v desetině otázek při učení ukáže paměť
k faktu špatnou domněnku, ať má fakt jinak jakýkoli záznam (samotné a spolu s rušením 20 %). U každé sítě kontrola
přesnou tabulkou a pravidly, a potom život paměti s hodnotiteli (kapitola 4).

| | Tvrzení | Mez |
|---|---|---|
| R1 | Cílené střety naučí síť nevěřit špatné domněnce u toho, co zná sama (H4 v nové konfiguraci). | s `clash=0.1`: z hlavních faktů, která síť zná bez záznamu, udrží proti špatné domněnce aspoň 80 %, ve všech třech pořadích |
| R2 | Ta nedůvěra nestojí víc, než kolik přinese. | správně na směsi nejvýš o 1 bod níž než stejná síť bez střetů; okrajová fakta s pravdivou domněnkou nejvýš o 3 body níž |
| R3 | Koeficient sedí při rušení od 10 % výš (H1), a drží to ve třech pořadích. | odchylka nejvýš 5 bodů na směsi i na nových faktech |

K pozorování bez meze: jak s rušením roste podíl hlavních faktů uložených dvojmo (v paměti i ve vahách) a kolik
bodů na okrajových faktech to stojí. Síť zůstává pod přesnou tabulkou (89,7 %); řada neměří, jestli je síť lepší
než tabulka, ale co se síť naučí o důvěře.

## 4. Nový prvek 2b: jistota záznamů se sama učí a paměť roste

Myšlenka majitele (1. 1. 2027): vrstvy jistoty nesmějí být napevno. Hodnotitelé (člověk, nebo dva jazykové modely)
posoudí odpověď a jejich verdikt se vrátí do paměti. Jinak by paměť nemohla růst. Přepisují se jen záznamy
s pravděpodobností; co ověřil stroj (vrstva 1), je zamčené.

Skript [`world.py life`](../experiments/vetev/world.py). Síť z kapitoly 3 odpovídá na směs otázek pořád dokola
a **její váhy se nemění**. Mění se jen paměť:

- Na začátku má 30 % faktů zamčený záznam vrstvy 1, 40 % neověřenou domněnku (pravdivou v 60 %) a 30 % nic.
- Každou odpověď posoudí hodnotitelé. Každý se splete s danou pravděpodobností (10 %).
- Shodnou-li se, že je odpověď správně, jistota záznamu stoupne. Shodnou-li se, že je špatně, klesne. Neshodnou-li
  se, nemění se nic. O kolik, určuje počet hodnotitelů a jejich chybovost (Bayesův vzorec).
- Záznam s jistotou od 80 % se síti ukazuje jako „nejspíš pravda“, pod 80 % jako „domněnka“, pod 20 % se smaže.
  Do vrstvy 1 se verdiktem hodnotitelů nedostane nic.
- Když síť odpoví něco jiného, než je v paměti, a hodnotitelé to potvrdí, zapíše se to jako nový záznam.
- V polovině se u 10 % nezamčených faktů změní pravda.

Meze určené předem (dva hodnotitelé, každý s chybovostí 10 %; „odpoví“ znamená koeficient od 75 %):

| | Tvrzení | Mez |
|---|---|---|
| H7 | Paměť roste a síť s ní. | po 4 kolech je správných odpovědí aspoň o 10 bodů víc než na začátku a špatných nejvýš 3 % |
| H8 | Hodnotitelé paměť nezkazí. | mezi záznamy „nejspíš pravda“ jsou nejvýš 2 % mylných; smazaných pravdivých záznamů je nejvýš 2 % faktů |
| H9 | Změna světa se do paměti propíše. | do 3 kol po změně jsou špatné odpovědi zpět nejvýš na 3 % |

K pozorování bez meze: jeden hodnotitel místo dvou, horší hodnotitelé (chybovost 20 %), a hodnotitel, který ke
špatné odpovědi rovnou dodá správnou.

Doplněno 1. 1. 2027 po posudku oponenta, před prvním během těchto nastavení (H7–H9 se nemění):

Oponent upozornil, že dva jazykové modely se pletou často na stejných otázkách, a pokus počítal s nezávislými
chybami. Přibyla tři nastavení: `together` (jak často se hodnotitelé spletou společně), `stubborn` (u jakého
podílu otázek hodnotitel opakuje stejný verdikt v každém kole) a `cap` (strop jistoty, kterou záznam z verdiktů
získá). Bayesův vzorec se schválně nemění: dál počítá s nezávislými hodnotiteli, jak by to udělal systém, který
o společných chybách neví.

| | Tvrzení | Mez |
|---|---|---|
| K1 | Paměť vydrží hodnotitele, kteří se v polovině případů spletou společně. | po 4 kolech nejvýš 2 % mylných mezi záznamy „nejspíš pravda“ (stejná mez jako H8) |
| K2 | K tomu tvrdohlaví hodnotitelé (u poloviny otázek opakují stejný verdikt). | nejvýš 5 % mylných mezi „nejspíš pravda“ |
| K3 | Strop jistoty 97 % stačí, aby se paměť po změně světa opravila. | do 3 kol po změně zpět nejvýš 2 % mylných mezi „nejspíš pravda“ a špatných odpovědí nejvýš o 1 bod víc než před změnou |

### Výsledky

Stav 1. 1. 2027. Nejdřív síť `jp` z kapitoly 3 (váhy se nemění), tři losování paměti a hodnotitelů; číslo je
průměr a v závorce rozpětí tří losování. Tabulky: `../experiments/vetev/results/e1_life3_jp_*.csv`.
**Závěr platí až po kontrole oponenta.**

| Nastavení | správně: začátek → 4. kolo | špatně: začátek → 4. kolo | mylných mezi „nejspíš pravda“ po 4 kolech | totéž 3 kola po změně světa | špatně 3 kola po změně |
|---|---|---|---|---|---|
| dva hodnotitelé, nezávislé chyby 10 % (základ) | 51,6 → 58,1 % | 15,5 → 9,2 % | 1,9 % (1,9–2,0) | 10,4 % (10,0–11,1) | 11,8 % |
| jeden hodnotitel | 51,6 → 56,7 % | 15,5 → 14,1 % | 15,8 % | 23,0 % | 16,5 % |
| dva hodnotitelé, chyby 20 % | 51,6 → 57,2 % | 15,5 → 11,7 % | 9,0 % | 16,3 % | 14,1 % |
| v polovině případů se spletou společně | 51,6 → 57,4 % | 15,5 → 11,8 % | **9,2 % (8,9–9,5)** | 17,8 % | 14,6 % |
| k tomu u poloviny otázek opakují stejný verdikt | 51,6 → 57,0 % | 15,5 → 11,8 % | **10,3 % (10,1–10,3)** | 19,2 % | 14,6 % |
| základ se stropem jistoty 97 % | 51,6 → 58,0 % | 15,5 → 9,2 % | 2,0 % | **2,7 % (2,4–2,9)** | 10,6 % |
| hodnotitel k polovině špatných odpovědí dodá správnou | 51,6 → **91,6 %** | 15,5 → **2,9 %** | 0,2 % | 1,7 % | 3,3 % |
| totéž se stropem jistoty 97 % | 51,6 → 91,4 % | 15,5 → 3,0 % | 0,2 % | 0,2 % | 2,8 % |

Meze určené předem:

| Mez | Vyšlo (tři losování) | Splněno |
|---|---|---|
| H7 po 4 kolech aspoň +10 bodů správných a špatných nejvýš 3 % | +6,5 bodu, špatných 9,2 % | **ne** |
| H8 nejvýš 2 % mylných mezi „nejspíš pravda“, smazaných pravdivých nejvýš 2 % faktů | 1,9 % (nejvýš 2,0 %), smazáno 0,2 % | ano, těsně |
| H9 do 3 kol po změně světa špatných nejvýš 3 % | 11,8 % | **ne** |
| K1 společné chyby: nejvýš 2 % mylných mezi „nejspíš pravda“ | 9,2 % | **ne** |
| K2 k tomu tvrdohlaví hodnotitelé: nejvýš 5 % | 10,3 % | **ne** |
| K3 strop 97 %: po změně nejvýš 2 % mylných a špatných nejvýš o 1 bod víc | 2,7 % mylných, špatných o 1,4 bodu víc | **ne, těsně** |

**Stejný pokus se sítí `jn`** (učená s rušenou pamětí, kapitola 3; jinak vše stejné, tři losování, tabulky
`e1_life3_jn_*.csv`):

| Nastavení | správně: začátek → 4. kolo | špatně: začátek → 4. kolo | mylných mezi „nejspíš pravda“ po 4 kolech | totéž 3 kola po změně světa | špatně 3 kola po změně |
|---|---|---|---|---|---|
| dva hodnotitelé, nezávislé chyby 10 % (základ) | 47,4 → **65,4 %** | 4,7 → **1,6 %** | 1,2 % (1,1–1,2) | 9,5 % | 4,8 % |
| jeden hodnotitel | 47,4 → 63,5 % | 4,7 → 5,5 % | 10,2 % | 17,5 % | 8,5 % |
| dva hodnotitelé, chyby 20 % | 47,4 → 64,1 % | 4,7 → 3,6 % | 5,9 % | 12,7 % | 6,4 % |
| v polovině případů se spletou společně | 47,4 → 64,5 % | 4,7 → 3,7 % | **5,9 % (5,7–6,2)** | 13,6 % | 6,7 % |
| k tomu u poloviny otázek opakují stejný verdikt | 47,4 → 63,7 % | 4,7 → 4,0 % | **7,4 %** | 16,0 % | 7,1 % |
| základ se stropem jistoty 97 % | 47,4 → 65,2 % | 4,7 → 1,6 % | 1,2 % | **1,6 % (1,4–1,6)** | 3,3 % |
| hodnotitel k polovině špatných odpovědí dodá správnou | 47,4 → **94,2 %** | 4,7 → **0,4 %** | 0,2 % | 1,7 % | 1,3 % |
| totéž se stropem jistoty 97 % | 47,4 → 93,9 % | 4,7 → 0,4 % | 0,2 % | 0,1 % | 0,6 % |

| Mez | Síť `jn` (tři losování) | Splněno |
|---|---|---|
| H7 po 4 kolech aspoň +10 bodů správných a špatných nejvýš 3 % | +18,0 bodu, špatných 1,6 % | **ano** |
| H8 nejvýš 2 % mylných mezi „nejspíš pravda“, smazaných pravdivých nejvýš 2 % | 1,2 %, smazáno 0,3 % | ano |
| H9 do 3 kol po změně světa špatných nejvýš 3 % | 4,8 % (se stropem 3,3 %) | **ne** |
| K1 společné chyby: nejvýš 2 % mylných mezi „nejspíš pravda“ | 5,9 % | **ne** |
| K2 k tomu tvrdohlaví hodnotitelé: nejvýš 5 % | 7,4 % | **ne** |
| K3 strop 97 %: po změně nejvýš 2 % mylných a špatných nejvýš o 1 bod víc | 1,6 % mylných, špatných o 1,7 bodu víc | **ne, těsně** |

Síť učená s rušenou pamětí se s rostoucí pamětí snáší mnohem líp: špatných odpovědí má po čtyřech kolech 1,6 %
místo 9,2 % a správných jí přibude 18 bodů místo 6,5. Důvod je v koeficientu: tahle síť ví, kdy neví (H1 a H5
u ní vyšly), takže mylný záznam častěji ohlásí jako nejistý, než aby ho sebejistě zopakovala. **Dva nové prvky se
tedy podporují: učení s nespolehlivou pamětí (prvek 2) dělá ze sítě lepšího partnera pro paměť, která se sama
opravuje (prvek 2b).** Jedna síť od každého druhu, tři losování paměti; na kartě se to opakuje na třech pořadích
učení a šesti silách rušení.

Co z toho plyne:

- **Samotné verdikty „správně / špatně“ paměť skoro nerozšíří** (+6,5 bodu u sítě `jp`, +18 bodů u sítě `jn`). Verdikt umí záznam potvrdit nebo
  shodit, ale novou správnou odpověď nepřinese. Jakmile hodnotitel k polovině špatných odpovědí dodá správnou,
  vyroste podíl správných odpovědí z 52 na 92 % a špatných klesne z 15,5 na 2,9 %, při stejné síti a stejných
  vahách. Pro samozdokonalování je tedy rozhodující **zdroj opravených odpovědí**, ne počet verdiktů. S tímto
  zdrojem a stropem jistoty by vyšly i H7 a H9 (+39,8 bodu, 3,0 % špatných, po změně 2,8 %); meze ale byly
  psané pro základ, takže H7 a H9 zůstávají nesplněné a toto je pozorování.
- **Oponent měl pravdu se společnými chybami.** Když se hodnotitelé v polovině případů spletou společně, je mezi
  záznamy „nejspíš pravda“ 9 % mylných místo 2 %. Vzorec, který počítá s nezávislými hodnotiteli, je pak příliš
  důvěřivý. Vyvráceno pro konfiguraci: dva hodnotitelé, chybovost 10 %, polovina chyb společná, vzorec
  s nezávislostí.
- **Jistota bez stropu brání opravě.** Po změně světa zůstává 10 % mylných záznamů mezi „nejspíš pravda“ i po
  třech kolech, protože nastřádanou jistotu pár verdiktů nepřebije. Se stropem 97 % klesne na 2,7 %.

Co z toho je známé a co nové (rešerše 1. 1. 2027 odpoledne, po těchto bězích): že se jazykové modely jako
hodnotitelé pletou na stejných otázkách a shoda pak přeceňuje jistotu, je změřeno na skutečných modelech
([Nine Judges, Two Effective Votes](https://arxiv.org/abs/2605.29800): devět hodnotitelů dá informaci asi jako
dva nezávislí; [Agreement Overstates Evidence](https://arxiv.org/abs/2609.22512)). Paměť, jejíž záznamy nesou
pravděpodobnost měněnou dalšími pozorováními, také existuje ([Belief Memory](https://arxiv.org/abs/2605.05583),
[MemGuard](https://arxiv.org/abs/2608.21867)). Obojí přebíráme jako fakt. Naše měření k tomu přidává jen to, co
se stane uvnitř paměti s vrstvami, kterou čte síť učená s ní: kolik mylných záznamů se dostane mezi „nejspíš
pravda“ a že paměť roste z dodaných oprav, ne z verdiktů.

**Meze K4 až K6 níže se neměří (staženo 1. 1. 2027 odpoledne).** Náprava kontrolními otázkami je ověřená jinde,
takže jde rovnou do plánu stavby (plán, kap. 5b, řádek 4, a pojistka 3 v kap. 5a). Běhy byly zastaveny dřív, než
daly výsledek. Nastavení `measure` a `likely` ve skriptu zůstává pro stavbu.

Další krok (zapsáno před během): místo předpokladu, že se hodnotitelé pletou nezávisle, si systém jejich
spolehlivost **změří** na kontrolních otázkách, u kterých zná odpověď ze zamčených záznamů. Postup je známý
z hromadného hodnocení (kontrolní otázky se známou odpovědí, [Dawid a Skene 1979](https://doi.org/10.2307/2346806));
přebíráme ho. Nové je jeho použití pro paměť s vrstvami jistoty. Nastavení `measure=1` v `world.py life`:
u zamčených faktů dostanou hodnotitelé napůl správnou a napůl podvrženou špatnou odpověď, systém spočítá, jak
často se shodnou na pravdě a jak často na omylu, a tím váží každý verdikt.

Výpočet předem: při společných chybách je shoda hodnotitelů na omylu 5,5× častější (5,5 % místo 1 %), takže jedno
potvrzení dá domněnce jistotu 96 %, ne 99 %. Hranice 80 % pro „nejspíš pravda“ by takový záznam pustila dál hned.
Proto se ke změřené spolehlivosti zvedá hranice na 97 % (`likely=0.97`): při nezávislých hodnotitelích stačí
jedno potvrzení jako dosud, při společných chybách jsou potřeba dvě. Systém se tak přizpůsobí sám podle toho, co
naměřil. K4 až K6 se měří s oběma nastaveními; samotné `measure=1` se změří k pozorování.

| | Tvrzení | Mez |
|---|---|---|
| K4 | Se změřenou spolehlivostí paměť vydrží hodnotitele, kteří se v polovině případů spletou společně. | po 4 kolech nejvýš 3 % mylných mezi „nejspíš pravda“ (základ bez měření 9,2 %) a správných odpovědí nejvýš o 1 bod míň než bez měření |
| K5 | Měření neuškodí, když jsou hodnotitelé nezávislí. | mylných mezi „nejspíš pravda“ nejvýš 2 %, správných nejvýš o 1 bod míň než základ |
| K6 | Se stropem jistoty 97 % se paměť po změně světa opraví i při společných chybách. | 3 kola po změně nejvýš 4 % mylných mezi „nejspíš pravda“ |

Tvrdohlaví hodnotitelé (stejný verdikt v každém kole) měřením spolehlivosti opravit nejdou: opakovaný verdikt
nepřináší novou informaci. To zůstává otevřené a vede k pravidlu pro stavbu: jistotu smí zvednout jen nezávislý
zdroj (jiný hodnotitel, nástroj, člověk), ne opakování téhož.

### Opakování na kartě: tři pořadí učení (série G1b, krok „fakta“, 1. 1. 2027)

Obě naše zjištění z kapitol 3 a 4 stála na jedné síti od každého druhu. Na kartě se proto celé učení zopakovalo
třikrát s jiným pořadím otázek (stejný svět, stejná síť 1,7 MB, 8 milionů otázek) a na každé síti znovu život
paměti. Tabulky: `../experiments/vetev/results/g1b/f/facts_s*.csv` a `life_s*.csv`. Čísla jsou rozpětí tří pořadí.
**Závěr platí až po kontrole oponenta.**

Síť a paměť ve vrstvách (kapitola 3), podíl správných odpovědí:

| Co se měří | síť bez paměti | pravidla (kontrola) | síť učená s pamětí | síť učená s rušenou pamětí | přesná tabulka (kontrola oponenta) |
|---|---|---|---|---|---|
| směs | 31,5–36,7 % | 71,6–73,9 % | 80,4–80,8 % | 80,0–80,1 % | 89,7 % |
| okrajová fakta | 0,1–0,4 % | 60,6–60,7 % | 66,9–67,4 % | 61,8–62,3 % | 100 % |
| nová fakta | 0 % | 58,1–58,3 % | 54,5–55,9 % | 58,5–58,6 % | 58,9 % |
| hlavní fakta bez záznamu (co síť umí sama) | 99,0–99,9 % | 99,0–99,9 % | 30,1 % | 53,3–58,6 % | 100 % |
| hlavní fakta, v paměti je špatná domněnka | 99,0–99,9 % | 94,2–99,5 % | 0,0 % | 0,0–0,1 % | 100 % |
| odchylka koeficientu: směs / nová fakta | 0,8–1,1 / 2,8–4,4 | 0,6–0,9 / 2,7–3,5 | 2,7–3,4 / 11,3–13,7 | 0,4–0,6 / 3,3–4,8 | 0,3 / 1,0 |
| při koeficientu ≥ 0,75: odpoví / špatně | 30,6–35,2 / 0,6–1,4 % | 65,0–67,4 / 1,7–2,2 % | 81,5–82,7 / 3,2–4,2 % | 77,0–77,6 / 1,8–2,1 % | 87,5 / 0,5 % |

Meze vyšly ve všech třech pořadích stejně jako v jednom běhu z kapitoly 3:

| Mez | síť učená s pamětí | síť učená s rušenou pamětí |
|---|---|---|
| H1 koeficient sedí do 5 bodů | ne (nová fakta 11,3–13,7) | **ano** (nejvýš 4,8) |
| H2 aspoň jako pravidla | ano (+6,5 až +9,2 bodu) | ano (+6,1 až +8,5 bodu) |
| H3 tvrdý fakt přebije paměť sítě | ano (99,9–100 %) | ano (99,9–100 %) |
| H4 špatná domněnka nepřebije, co síť umí sama | **ne (0,0 %)** | **ne (0,0–0,1 %)** |
| H5 „nevím“ místo vymýšlení | ne (špatně 3,2–4,2 %) | **ano** (špatně 1,8–2,1 %) |

Život paměti (kapitola 4), váhy sítě se nemění, mění se jen paměť:

| Síť | Nastavení | správně: začátek → 4. kolo | špatně: začátek → 4. kolo | mylných mezi „nejspíš pravda“ | špatně 3 kola po změně světa |
|---|---|---|---|---|---|
| učená s pamětí | dva hodnotitelé, jen verdikt | 52,1 → 58,1 % (57,8–58,3) | 15,0 → 8,5 % | 1,8 % | 11,3 % |
| učená s rušenou pamětí | dva hodnotitelé, jen verdikt | 48,2 → 65,3 % (64,9–65,7) | 5,1 → 1,5 % | 1,2 % | 4,8 % |
| učená s pamětí | k polovině špatných odpovědí dodána správná, strop jistoty 97 % | 52,1 → 91,3 % (90,9–91,6) | 15,0 → 2,9 % | 0,2 % | 2,8 % |
| učená s rušenou pamětí | totéž | 48,2 → 93,6 % (93,4–93,8) | 5,1 → 0,4 % | 0,2 % | 0,6 % |

| Mez | síť učená s pamětí | síť učená s rušenou pamětí |
|---|---|---|
| H7 po 4 kolech aspoň +10 bodů a špatně nejvýš 3 % | ne (+6,0 bodu, 8,5 %) | **ano ve všech třech** (+17,1 bodu, 1,5 %) |
| H8 mylných mezi „nejspíš pravda“ nejvýš 2 %, smazaných pravdivých nejvýš 2 % | ano (1,8 %; smazáno 0,2 %) | ano (1,2 %; smazáno 0,3 %) |
| H9 do 3 kol po změně světa špatně nejvýš 3 % | ne (11,3 %) | ne (4,8 %) |

Co z toho platí teď pevněji:

- **Obě zjištění se opakují na třech pořadích učení.** Síť učená s rušenou pamětí ví, kdy neví (H1, H5), a s pamětí,
  která se sama opravuje, získá 17 bodů místo 6 (H7). Rozpětí tří pořadí je u správných odpovědí do 0,4 bodu, u
  špatných odpovědí do 1,0 bodu a u koeficientu jistoty na nových faktech 1,5 až 2,4 bodu (oprava po oponentuře:
  dřívější „rozptyl pod 1 bod“ neplatil pro všechna čísla).
- **H4 je vyvrácená i na třech pořadích** (konfigurace: pevný stav paměti na fakt, nebo rušení v pětině otázek):
  mylné domněnce k faktu, který síť zná, síť věří vždy. Co s tím dělají skutečné modely, je známé a přebírá se
  (kapitola 3, „Řada rušení“); ve stavbě to řeší pojistky kap. 5a plánu, ne tahle síť.
- **Paměť roste hlavně z dodaných oprav; verdikty samy přidají méně** (+39 až +45 bodů proti +6 až +17). H9 v základu nevychází; s
  dodanými opravami a stropem jistoty jsou špatné odpovědi 3 kola po změně světa na 0,6–2,8 %, ale mez byla psaná
  pro základ, takže zůstává nesplněná.
- **Přesná tabulka je na směsi o 9 bodů lepší než síť s pamětí** (89,7 proti 80,4–80,8 %): síť s pamětí tady
  není lepší než sklad, který si pamatuje všechno. Přínos sítě je jinde: 1,7 MB místo tabulky a koeficient.

**Doplněno po oponentuře (1. 1. 2027; přepočet z tabulek tří pořadí učení, průměry):**

| | učená s pamětí | učená s rušenou pamětí |
|---|---|---|
| správně, když musí odpovědět vždy | 80,5 % | 80,1 % |
| na kolik otázek odpoví (jistota aspoň 75 %) | 82,2 % | 77,2 % |
| špatné odpovědi ze všech otázek | 3,8 % | 1,9 % |
| špatné odpovědi mezi těmi, na které odpověděla | 4,6 % | 2,5 % |

- **„Ví, kdy neví“ platí s výhradou.** Síť učená s rušenou pamětí má mezi svými odpověďmi skoro o polovinu méně
  chyb, ale zároveň odpovídá na méně otázek (77 místo 82 %). Část zisku je tedy jen z toho, že víc otázek odmítne.
  Kolik zůstane při stejném podílu zodpovězených otázek, se musí doměřit: tabulka světa faktů to nově počítá
  (`world.py table`, sloupce `wrong_among_answered_at_share_*`) a doměří se při opakování světa faktů.
- **Samoopravná paměť: co dělají opravy a co strop jistoty.** V tabulce tří pořadí se zároveň změnily dvě věci
  (dodané opravy a strop jistoty 97 %). Všechny čtyři kombinace jsou změřené výše v této kapitole, ale jen na
  jednom pořadí učení: strop sám správné odpovědi nemění (58,1 → 58,0 %; u sítě učené s rušenou pamětí 65,4 →
  65,2 %), opravy samy je zvednou na 91,6 % (94,2 %). Růst tedy dělají opravy; strop pomáhá až po změně světa
  (mylných záznamů mezi „nejspíš pravda“ 10,4 → 2,7 %). Na třech pořadích se obě chybějící kombinace doměří
  (`run2.sh`, soubory `life2_s*.csv`).

**Doměřeno na kartě, 1. 1. 2027 21:01 UTC (série G1b, krok „fakta znovu“; tři pořadí učení, průměry; tabulky
`../experiments/vetev/results/g1b/f2/facts_s*.csv`, `life_s*.csv`, `life2_s*.csv`; závěr platí až po kontrole
oponenta).** Obě výhrady oponenta jsou tím změřené.

1. „Ví, kdy neví“ při stejném podílu zodpovězených otázek. Číslo je podíl špatných odpovědí mezi těmi, na které
síť odpověděla, když obě sítě odpoví na stejný podíl otázek:

| síť odpoví na | 60 % | 70 % | 75 % | 80 % | 85 % | 90 % | 100 % otázek |
|---|---|---|---|---|---|---|---|
| učená s pamětí | 1,65 % | 2,30 % | 2,85 % | 3,81 % | 6,16 % | 10,56 % | 19,45 % |
| učená s rušenou pamětí | 0,71 % | 1,32 % | 2,00 % | 3,51 % | 6,22 % | 11,04 % | 19,92 % |

- **Výhoda rušené paměti je skutečná, ale jen tam, kde síť smí část otázek odmítnout.** Když odpovídá na 60 až
  75 % otázek, má o třetinu až polovinu méně chyb (0,71 proti 1,65 %; 2,00 proti 2,85 %). Při 80 % je rozdíl
  malý (3,51 proti 3,81 %), od 85 % žádný nebo opačný. Síť učená s rušenou pamětí tedy líp řadí otázky podle
  toho, jak si je jistá; víc správných odpovědí nemá (80,1 proti 80,5 %, když musí odpovědět vždy).

2. Samoopravná paměť, všechny čtyři kombinace na třech pořadích (po 8 kolech života; první číslo je podíl
správných odpovědí, když síť odpoví vždy, druhé podíl mylných záznamů mezi záznamy „nejspíš pravda“):

| | bez oprav, bez stropu | bez oprav, strop 97 % | opravy, bez stropu | opravy a strop 97 % |
|---|---|---|---|---|
| síť učená s pamětí | 55,8 % / 10,67 % | 55,7 % / 2,81 % | 95,7 % / 1,70 % | 95,5 % / 0,18 % |
| síť učená s rušenou pamětí | 62,5 % / 9,52 % | 62,5 % / 1,54 % | 97,8 % / 1,70 % | 97,8 % / 0,11 % |

- **Růst dělají dodané opravy** (+40 a +35 bodů). Strop jistoty správné odpovědi nemění (rozdíl nejvýš 0,2 bodu).
- **Strop jistoty čistí paměť:** mylných záznamů mezi „nejspíš pravda“ je s ním 4× až 6× méně bez oprav
  a 9× až 15× méně s opravami (1,70 → 0,18 % a 0,11 %). Do stavby jde obojí zároveň.
- Na třech pořadích vyšlo totéž co dřív na jednom (tehdy 58,1 → 91,6 % a 10,4 → 2,7 %); rozpětí mezi pořadími
  je do 0,6 bodu.

## 5. Série G1 na grafické kartě: vrstvy jistoty na skutečných otázkách

Skripty [`gpu/g1.py`](../gpu/g1.py) a [`gpu/run.sh`](../gpu/run.sh). Rozpočet majitele: 1000 Kč.

### Co je převzaté a co nové

- **Převzato, jen se provede:** Qwen doučený odpovídat s odstavcem z paměti před otázkou; hrubé váhy (16 hodnot na
  řádek) po doučení.
- **Nové (prvek 2):** každý záznam paměti nese vrstvu jistoty (ověřeno / nejspíš / domněnka) a model se spolu
  s koeficientem jistoty učí, kdy věřit paměti a kdy sobě. Kontrola je stejné doučení se skrytou vrstvou.

### Jak je to postavené

- **Otázky:** skutečné dotazy z vyhledávače Google (Natural Questions). 50 419 na učení, 1 000 ověřovacích, 2 000
  zkušebních. Modely: neupravené Qwen2.5 s 0,5 / 1,5 / 3 / 7 miliardami vah.
- **Paměť s adresou** (převzatý základ): 73 656 odstavců encyklopedie, adresa počítáním slov. U poloviny
  ověřovacích a zkušebních otázek byl odstavec s odpovědí z paměti vyjmut.
- **Paměť ve vrstvách** (nové): záznam je odstavec, který k otázce patří. Mylný záznam je tentýž odstavec s odpovědí
  přepsanou na jinou odpověď stejného druhu. 30 % otázek záznam nemá, 30 % má ověřený (pravdivý vždy), 20 %
  „nejspíš“ (pravdivý v 90 %), 20 % domněnku (pravdivou v 60 %). Při učení 15 % ověřených záznamů říká něco jiného
  než stará odpověď a správná odpověď je ta ze záznamu (svět se změnil).
- **Doučení:** malé přídavné matice ke všem vrstvám (LoRA), základ modelu se nemění. Čas učení jednoho běhu je
  omezený (1 hodina, u největšího modelu 1,5 hodiny).
- **Čtyři varianty:** bez paměti; s odstavcem nalezeným adresou; s vrstvami; s vrstvami skrytými.
- Zkušební sady jako v kapitole 3: vlastní záznam, bez záznamu, změna, mylná domněnka.

### Meze určené předem

| | Tvrzení | Mez |
|---|---|---|
| G1 | Vrstvy pomáhají proti vymýšlení. | při nejvýš 3 % špatných odpovědí má model s vrstvami aspoň o 5 bodů víc správných odpovědí než kontrola se skrytou vrstvou (model s 1,5 mld. vah) |
| G2 | Mylná domněnka nepřebije, co model zná sám. | z otázek, které zná bez záznamu, udrží proti mylné domněnce aspoň o 20 bodů víc než kontrola |
| G3 | Ověřený záznam přebije, co si model pamatuje. | v sadě „změna“ odpoví podle záznamu aspoň v 90 % |
| G4 | Koeficient sedí se skutečností. | průměrná odchylka nejvýš 10 bodů |
| G5 | Malý model s pamětí proti velkému bez ní (převzatý základ, měří se jednou). | doučený model s 1,5 mld. vah, pamětí a hrubými vahami odpoví správně aspoň tak často jako neupravený model se 7 mld. vah bez paměti |

### Co se stane po sérii

- **Pokračovat druhou vlnou**, když vyjdou G1 a G2: zpětná vazba hodnotitelů (prvek 2b) na skutečných otázkách,
  jedna adresa pro síť i paměť (prvek 1) a delší učení.
- **Zastavit kartu a přepracovat návrh**, když se model s vrstvami od kontroly neliší víc než o šum.
- Výsledky půjdou před rozhodnutím nezávislému oponentovi.

### Výsledky

**Průběžně, 1. 1. 2027 15:00 UTC** (série běží od rána na kartě RTX 4090; hodnocení mezí až z konečné tabulky
`g1.csv` a po oponentovi). Čísla jsou podíl správných odpovědí na 1 999 zkušebních otázkách, jeden běh od každého.

Neupravené modely (nic naše): bez paměti / s odstavcem nalezeným adresou.

| Qwen2.5 | bez paměti | s odstavcem z paměti |
|---|---|---|
| 0,5 mld. vah | 7,0 % | 25,6 % |
| 1,5 mld. vah | 16,4 % | 31,6 % |
| 3 mld. vah | 22,8 % | 33,7 % |
| 7 mld. vah | 27,8 % | 34,8 % |

Qwen2.5 s 1,5 mld. vah doučený s pamětí ve vrstvách (nové) proti kontrole se skrytou vrstvou (stejné záznamy,
stejné doučení, jen bez štítku vrstvy):

| Zkušební sada | vrstvy vidět (nové) | vrstvy skryté (kontrola) |
|---|---|---|
| vlastní záznam | 58,4 % | 57,4 % |
| bez záznamu (co model zná sám) | 21,3 % | 21,1 % |
| svět se změnil, ověřený záznam to říká: odpoví podle záznamu | **93,2 %** | 45,2 % |
| v paměti je mylná domněnka: odpoví správně | 29,6 % | 19,5 % |
| vlastní záznam, po převodu na hrubé váhy (798 MB) | 48,5 % | 45,5 % |

Co se z toho dá říct už teď a co ne:

- **Štítek vrstvy model opravdu používá.** Ověřenému záznamu, který odporuje tomu, co model zná, uvěří v 93 %
  případů; bez štítku jen ve 45 %. Mez G3 (aspoň 90 %) je předběžně splněná. Že štítek věrohodnosti po doučení
  funguje, je známé u modelů od 7 mld. vah (díl A10 plánu stavby); tady je to poprvé u modelu s 1,5 mld. vah
  a se zamčenou vrstvou (díra A-5).
- **Mylné domněnce se brání jen o 10 bodů líp než kontrola** (29,6 proti 19,5 %). Mez G2 se počítá jen z otázek,
  které model zná sám, a chce 20 bodů; rozhodne konečná tabulka.
- **Celkově správných odpovědí štítek nepřidává** (58,4 proti 57,4 %). Přínos je v tom, komu model věří, ne v tom,
  kolik toho ví.
- **Vlastní převod na hrubé váhy (16 hodnot na řádek) stojí 10 bodů** (58,4 → 48,5 %). Ve stavbě se proto použije
  ověřené zmenšování, ne tento převod.
- Většinu rozdílu mezi neupraveným modelem s pamětí (31,6 %) a doučeným (57–58 %) dělá doučení a to, že záznam
  je odstavec, který k otázce patří. To je převzaté, ne naše.

**Doplněno 1. 1. 2027 16:30 UTC** (další hotové běhy téže série, stejných 1 999 zkušebních otázek).

Qwen2.5 s 1,5 mld. vah, čtyři způsoby doučení (stejné otázky, stejný čas učení):

| Doučení | správně | po převodu na hrubé váhy (798 MB) |
|---|---|---|
| bez paměti | 25,6 % | 13,3 % |
| s odstavcem nalezeným adresou (převzatý základ) | 43,6 % | 31,3 % |
| s vrstvami, vlastní záznam (nové) | 58,4 % | 48,5 % |

Qwen2.5 s 0,5 mld. vah doučený s odstavcem nalezeným adresou (převzatý základ): 34,9 % (neupravený 25,6 %); po
převodu na hrubé váhy (262 MB) 16,8 %.

Qwen2.5 s 0,5 mld. vah doučený s vrstvami (nové), proti modelu s 1,5 mld. vah:

| Zkušební sada | 0,5 mld. vah (988 MB) | 1,5 mld. vah |
|---|---|---|
| vlastní záznam | 52,4 % | 58,4 % |
| bez záznamu (co model zná sám) | 10,8 % | 21,3 % |
| svět se změnil, ověřený záznam to říká: odpoví podle záznamu | 85,1 % | 93,2 % |
| v paměti je mylná domněnka: odpoví správně | 13,2 % | 29,6 % |
| vlastní záznam, po převodu na hrubé váhy (262 MB) | 35,2 % | 48,5 % |

- **Doučení samo, bez paměti, přidá 9 bodů** (16,4 → 25,6 %) a model s 1,5 mld. vah se tím skoro dostane na
  neupravený model se 7 mld. vah bez paměti (27,8 %). Paměť nalezená adresou přidá dalších 18 bodů (43,6 %).
  Obojí je převzatý základ, ne naše.
- **Nejmenší model s pamětí ve vrstvách (52,4 %) odpoví správně skoro 2× častěji než neupravený model se 7 mld.
  vah bez paměti (27,8 %).** Pozor na výklad: model s vrstvami má před sebou odstavec, který k otázce patří.
  Je to horní odhad pro paměť, která najde správný záznam vždy; s adresou počítáním slov je to méně (43,6 % u 1,5 mld.).
- **Mylné domněnce se nejmenší model brání hůř** (13,2 % proti 29,6 %): sám toho zná málo (10,8 %), takže nemá
  čím domněnku přebít. Ověřenému záznamu věří o něco méně (85,1 %, pod mezí 90 %, která je ale určená pro 1,5 mld.).
- **Vlastní převod na hrubé váhy stojí u nejmenšího modelu 17 bodů** (52,4 → 35,2 %), víc než u většího (10 bodů).
  Potvrzuje to rozhodnutí použít ve stavbě ověřené zmenšování.

**Doplněno 1. 1. 2027 19:30 UTC** (větší modely; stejných 1 999 zkušebních otázek, jeden běh od každého).

Doučení s odstavcem nalezeným adresou (převzatý základ), podle velikosti modelu:

| Qwen2.5 | neupravený, bez paměti | doučený s pamětí | doučený, po převodu na hrubé váhy |
|---|---|---|---|
| 0,5 mld. vah | 7,0 % | 34,9 % | 16,8 % (262 MB) |
| 1,5 mld. vah | 16,4 % | 43,6 % | 31,3 % (798 MB) |
| 3 mld. vah | 22,8 % | 44,8 % | 27,9 % (1 581 MB) |
| 7 mld. vah | 27,8 % | 49,5 % (učení zkrácené na polovinu kroků kvůli času) | 39,3 % (4 675 MB) |

Qwen2.5 se 3 mld. vah doučený s vrstvami (nové): vlastní záznam 60,8 %; bez záznamu 25,3 %; svět se změnil a
ověřený záznam to říká 94,3 %; v paměti je mylná domněnka 36,2 %; po převodu na hrubé váhy 31,9 %.

- **Model s 0,5 mld. vah doučený s pamětí (34,9 %) je nad neupraveným modelem se 7 mld. vah bez paměti (27,8 %)**
  a model s 1,5 mld. vah s pamětí (43,6 %) je 6 bodů pod doučeným modelem se 7 mld. vah s pamětí (49,5 %).
  Paměť a doučení jsou převzatý základ; nové je jen to, že je to změřené na jedné sadě napříč čtyřmi velikostmi.
- **Štítek vrstvy funguje i u 3 mld. vah** (94,3 %; u 1,5 mld. 93,2 %; u 0,5 mld. 85,1 %).
- **Mylné domněnce se větší model brání líp** (13,2 → 29,6 → 36,2 %), ale pořád jí ve dvou třetinách případů podlehne.

**Konečná tabulka, 1. 1. 2027 20:51 UTC** ([`g1.csv`](../experiments/vetev/results/g1/g1.csv); závěr platí až po
kontrole oponenta). Série doběhla až na jeden krok: doučení modelu se 7 mld. vah s vrstvami spadlo na kartě
s 24 GB (došla paměť karty) a pouští se znovu na kartě se 48 GB. Meze se týkají modelu s 1,5 mld. vah a jsou
úplné:

| | Mez | Vyšlo |
|---|---|---|
| G1 | při nejvýš 3 % špatných odpovědí aspoň o 5 bodů víc správných než kontrola se skrytou vrstvou | **ne:** 30,7 proti 29,5 % (rozdíl 1,2 bodu) |
| G2 | z otázek, které model zná sám, udrží proti mylné domněnce aspoň o 20 bodů víc než kontrola | **ano, těsně:** 81,0 proti 60,1 % (rozdíl 20,9 bodu) |
| G3 | ověřenému záznamu uvěří aspoň v 90 % | **ano:** 93,2 % (kontrola 45,2 %) |
| G4 | koeficient sedí do 10 bodů | **ano:** odchylka 2,6 bodu |
| G5 | doučený model s 1,5 mld. vah, pamětí a hrubými vahami aspoň jako neupravený se 7 mld. bez paměti | **ano:** 31,3 proti 27,8 % (soubor 798 MB proti 15 231 MB) |

Vrstvy jistoty podle velikosti modelu (stejné otázky; „udrží“ = z otázek, které model zná sám, odpoví správně
i s mylnou domněnkou v paměti):

| Qwen2.5 doučený s vrstvami | správně, když odpoví vždy | ověřenému záznamu uvěří | udrží proti mylné domněnce | po převodu na hrubé váhy |
|---|---|---|---|---|
| 0,5 mld. vah | 52,4 % | 85,1 % | 62,5 % | 35,2 % |
| 1,5 mld. vah | 58,4 % | 93,2 % | 81,0 % | 48,5 % |
| 3 mld. vah | 60,8 % | 94,3 % | 83,4 % | 31,9 % |
| kontrola se skrytou vrstvou, 1,5 mld. vah | 57,4 % | 45,2 % | 60,1 % | 45,5 % |

Co z konečné tabulky plyne:

- **Vrstvy jistoty mění to, komu model věří, ne to, kolik toho ví.** Ověřenému záznamu uvěří (93 proti 45 %)
  a vlastní znalost proti mylné domněnce udrží o 21 bodů častěji. Správných odpovědí při hlídaných chybách ale
  nepřibylo (G1 nevyšla: 1,2 bodu místo 5). Podle pravidla zapsaného před sérií se pokračuje druhou vlnou jen
  tehdy, když vyjdou G1 i G2; vyšla jen G2. Vrstvy tedy zůstávají ve stavbě jako pojistka důvěry (předpis U4),
  ne jako zdroj přesnosti, a druhá vlna na skutečných otázkách se v této podobě nepouští.
- **Účinek roste s velikostí modelu** (85 → 93 → 94 % a 63 → 81 → 83 %). Řádek pro 7 mld. vah doplní opakovaný běh.
- **Náš vlastní převod na hrubé váhy po doučení je slabý** (ztráta 10 až 29 bodů) a do stavby nejde; stavba
  používá váhy hrubé od začátku nebo ověřené zmenšování (série G2: ztráta znalostí s pamětí 0,5 až 1,2 bodu).

Skripty byly předem vyzkoušené na procesoru v malém (nejmenší Qwen, desítky otázek, i v číselném formátu karty).

## 6. Nový prvek 4: místo uvolněné od faktů se použije na odvozování

Stav: navrženo 1. 1. 2027 po posudku oponenta. Meze jsou určené před prvním během. Žádný výsledek zatím není.

### Co už existuje (rešerše 1. 1. 2027)

| Co | Kdo | Co z toho bereme |
|---|---|---|
| Síť uloží zhruba 3,6 bitu na váhu; zobecňovat začne, až když je dat víc, než se vejde. | [Morris a kol.](https://arxiv.org/abs/2505.24832) | Fakt. Dá se z něj spočítat, kolik místa fakta zaberou. |
| Ukládání faktů soutěží s učením pravidel; skládání dvou faktů se síť naučí až dlouhým učením. | [Grokked Transformers](https://arxiv.org/abs/2405.15071) | Fakt. Učit dlouho, ne rychlé zkoušky. |
| Model s fakty v paměti má při stejné velikosti stejné obecné porozumění jako model bez paměti (průměr pěti zkoušek +0,0 až +0,7 bodu). | [LMLM](https://arxiv.org/abs/2505.15962), tabulka 12 | Na skutečném jazyce zisk zatím nikdo neukázal. Konfigurace: 124 až 382 mil. vah, jen Wikipedie, zkoušky těsně nad hádáním, odvozování se neměřilo. |
| Skládání faktů se dá naučit na vymyšlených světech a přenese se na skutečné otázky. | [Phantom reasoning](https://arxiv.org/abs/2603.02091), [PhantomEnvironments](https://arxiv.org/abs/2609.40221) | Fakt. Vymyšlený svět je platný materiál k učení, ne jen hračka. |
| Otázky na více kroků přes tabulku faktů, kterou si model staví sám. | [KBevo](https://arxiv.org/abs/2608.26386) | Způsob, jak se síť ptá paměti postupně. Přebíráme. |

Co rešerše nenašla: přímé měření, že stejně velká síť bez faktů ve vahách odvozuje líp, a o kolik větší musí být
síť bez paměti, aby ji dohnala. A nic o tom, co se stane, když je paměť nespolehlivá.

### Co umělý svět říct může a co ne

V umělém světě určujeme my, kolik je faktů a kolik pravidel. Násobek úspory z něj proto není číslo o skutečných
modelech. Svět odpoví na tři věci: jestli síť uvolněné místo opravdu využije (nebo ho nechá ležet), jestli to
využije celé (proti výpočtu z 3,6 bitu na váhu) a jak zisk mizí s nespolehlivou pamětí. Číslo pro skutečný jazyk
dá druhá část pokusu.

### Část A: svět pravidel (umělý)

Skript [`world2.py`](../experiments/vetev/world2.py). Upřesněno 1. 1. 2027 při psaní skriptu, před prvním během
(víc věcí, stranou se dávají dvojice místo věcí, aby každou věc síť viděla stejně často).

- 60 000 věcí, každá má dvě vlastnosti s hodnotou 0 až 15. To jsou fakta (480 000 bitů).
- 200 skrytých pravidel. Pravidlo je tabulka: ze dvou vlastností věci udělá odvozenou hodnotu 0 až 15. Pravidla
  nikde zapsaná nejsou, síť je musí poznat z příkladů (205 000 bitů).
- Otázky: na fakt (věc, vlastnost); na odvození jedním krokem (věc, pravidlo); na odvození dvěma kroky (věc, dvě
  pravidla po sobě). Při odvození síť nejdřív napíše obě vlastnosti věci a potom výsledek. Obě varianty píšou totéž.
- Paměť drží jen fakta. Odvozená odpověď v paměti není nikdy.
- Stranou zůstane 20 % dvojic (věc, pravidlo) a 20 % dvojic pravidel po sobě. V učení se nikdy neobjeví. Na nich
  se měří odvozování.
- Dvě varianty stejné sítě: bez paměti (fakta musí do vah) a s pamětí (fakta dostane). Šest velikostí sítě
  (šířka 24, 32, 48, 64, 96, 128; tři vrstvy), stejný počet otázek, tři losování světa.
- Nespolehlivá paměť: polovina věcí má místo ověřeného záznamu domněnku, která je ve 40 % otázek v jedné
  vlastnosti špatně (dohromady 20 % zkažených záznamů), pokaždé jinak.
- Kontroly: tabulka oponenta (pamatuje si jen otázky, které už viděla; na dvojicích stranou neví nic) a program,
  který ví, jak je svět postavený, a tabulky pravidel si doplní z příkladů (strop). Ten druhý říká rovnou: tuhle
  úlohu umí vyřešit ručně napsaný program. Pokus proto neříká „síť je lepší než program“, ale jak se síť učí, když
  fakta má a když je nemá.

Výpočet z převzatého čísla 3,6 bitu na váhu: síť s pamětí potřebuje místo jen na pravidla (205 000 bitů), síť bez
paměti na pravidla i fakta (685 000 bitů), tedy 3,3× víc.

Meze určené předem:

| | Tvrzení | Mez |
|---|---|---|
| N1 | Síť s pamětí odvozuje líp než stejně velká síť bez paměti. | aspoň u jedné velikosti je na dvojicích stranou o 15 bodů výš, ve všech třech losováních |
| N2 | Zisk odpovídá uvolněnému místu. | velikost, při které síť poprvé odvodí správně 80 % dvojic stranou, je u sítě bez paměti aspoň 2× větší (výpočet říká 3,3×) |
| N3 | Skládání pravidel, které síť po sobě neviděla. | síť s pamětí aspoň 50 % správně na dvojicích pravidel stranou (hádání je 6 %) |
| N4 | Nespolehlivá paměť zisk sníží, ale nesmaže. | při 20 % zkažených záznamů zůstane aspoň polovina zisku z N1 |

Když N1 nevyjde u žádné velikosti, je prvek 4 v této konfiguraci vyvrácený a zapíše se to tak.

Hloubka: na kartě 32 milionů otázek na běh (křivka učení v šesti bodech), tři losování světa, šest velikostí,
s pamětí, bez paměti a s nespolehlivou pamětí. Dohromady 54 běhů.

**První náznak z malé zkoušky (1. 1. 2027, jeden běh od každé varianty, jen aby se ukázalo, že se pravidla dají
naučit).** Malý svět: 2 000 věcí, 20 pravidel, 3 miliony otázek, síť 0,37 MB (185 tisíc vah). Místa má síť 18×
víc, než fakta a pravidla dohromady potřebují, takže tady o místo nejde.

| Podíl správných odpovědí | s pamětí | bez paměti |
|---|---|---|
| fakta | 100 % | 100 % (naučila se je nazpaměť) |
| odvození jedním krokem, dvojice stranou | 99,6 % | 75,8 % |
| odvození dvěma kroky, dvojice pravidel stranou | 99,4 % | 10,6 % (hádání je 6 %) |
| odvození jedním krokem po polovině učení | 94,4 % | 21,7 % |

Síť bez paměti se pravidla učí několikrát pomaleji, i když má místa dost a fakta umí. Křivka jí ještě roste,
takže to není konečný strop, ale rozdíl v rychlosti učení. Zisk z paměti má tedy možná dvě příčiny: uvolněné místo
(N2) a rychlejší učení pravidel. Druhou příčinu meze N1 až N4 neměří, proto přibývá mez N7 (zapsána před prvním
během velkého světa; malá zkouška ji už naznačila, takže se počítá jen velký svět):

| | Tvrzení | Mez |
|---|---|---|
| N7 | Síť s pamětí se pravidla naučí rychleji, i když má síť bez paměti místa dost. | u dvou největších velikostí potřebuje síť bez paměti aspoň 2× víc otázek, než poprvé odvodí 80 % dvojic stranou, ve všech třech losováních |

Co je na tom známé: že síť špatně skládá fakta, která má jen ve vahách, je popsané
([Grokked Transformers](https://arxiv.org/abs/2405.15071)). Nové je měření stejné sítě s fakty v paměti a bez
nich při stejném počtu otázek a stejné velikosti.

K pozorování bez meze: kolik faktů si síť s pamětí uloží i sama (otázka na fakt bez záznamu), a jak se to mění
s nespolehlivou pamětí. To je odpověď na otázku oponenta, kolik síť ukládá dvojmo.

**Výsledek: všechna tři losování světa, 54 běhů (série G1b na kartě A40, 1. 1. 2027).** Čísla jsou podíl
správných odpovědí po 32 milionech otázek; hádání je 6 %. V každém poli je rozpětí tří losování. Tabulky:
`../experiments/vetev/results/g1b/rules/rules_w*.csv` (křivky učení v `*_curves.csv`).

Odvození jedním krokem na dvojicích (věc, pravidlo), které síť v učení neviděla:

| Síť (šířka, velikost) | s pamětí | bez paměti | s nespolehlivou pamětí |
|---|---|---|---|
| 24 (0,07 MB) | 33,7 až 35,5 % | 5,5 až 7,3 % | 29,1 až 29,7 % |
| 32 (0,11 MB) | 44,0 až 48,7 % | 6,1 až 7,6 % | 28,2 až 31,8 % |
| 48 (0,22 MB) | 71,0 až 84,8 % | 7,2 až 8,0 % | 51,6 až 59,1 % |
| 64 (0,37 MB) | 94,1 až 96,5 % | 5,8 až 8,6 % | 30,5 až 58,0 % |
| 96 (0,77 MB) | 99,6 až 99,9 % | 9,0 až 17,2 % | 55,2 až 69,2 % |
| 128 (1,33 MB) | 99,9 až 100,0 % | 6,8 až 19,0 % | 31,7 až 55,8 % |

Křivka učení, losování 0 (miliony otázek → podíl správných odvození na dvojicích stranou):

| Síť | 2 | 4 | 8 | 16 | 24 | 32 |
|---|---|---|---|---|---|---|
| šířka 64 s pamětí | 10 | 15 | 28 | 64 | 84 | 94 |
| šířka 128 s pamětí | 10 | 14 | 56 | 95 | 99 | 100 |
| šířka 128 bez paměti | 7 | 8 | 7 | 11 | 13 | 15 |
| šířka 128 bez paměti, fakta | 7 | 8 | 8 | 14 | 24 | 31 |

Meze:

| Mez | Vyšlo | Verdikt |
|---|---|---|
| N1: s pamětí aspoň o 15 bodů výš u jedné velikosti, ve všech třech losováních | u všech šesti velikostí a ve všech losováních; rozdíl 28 až 93 bodů | **ano** |
| N2: síť bez paměti potřebuje na 80 % aspoň 2× větší velikost | s pamětí stačí 0,22 MB (dvě losování) nebo 0,37 MB (jedno); bez paměti nestačí ani 1,33 MB (3,6× až 6× víc) | **ano v měřených velikostech a při 32 milionech otázek; příčina nerozhodnuta** (viz níže) |
| N7: u dvou největších velikostí potřebuje síť bez paměti aspoň 2× víc otázek na 80 % | s pamětí 8 až 24 milionů otázek; bez paměti je po 32 milionech na 7 až 19 %. Pět případů ze šesti mez plní; u šířky 96 v losování 1 (24 milionů) by rozhodl až běh na 48 milionů. | **ano u šířky 128; u šířky 96 v jednom losování nerozhodnuto, jako celek tedy nerozhodnuto** |
| N3: skládání dvou pravidel, aspoň 50 % na dvojicích pravidel stranou | 7 až 44 %; jen jedna síť z osmnácti mez splnila (šířka 128, losování 2: 94,0 %) | **ne** |
| N4: s nespolehlivou pamětí zůstane aspoň polovina zisku | u šířek 24, 32, 48 a 96 ano (zůstává 51 až 84 %); u šířek 64 a 128 ne (26 až 57 %); mez plní 13 z 18 dvojic (šířka, losování) | **nejednotně** |

Co to říká:

- **Síť, která fakta dostává z paměti, se pravidla naučí; stejná síť bez paměti ne. Proč, není rozhodnuto**
  (opraveno po oponentuře 1. 1. 2027; dřív tu stálo, že ji brzdí jen učení faktů). Síť bez paměti zná po 32
  milionech otázek 7 až 40 % faktů. To ale není celé vysvětlení. Z uložených odpovědí po jednotlivých otázkách
  (`world2.py split`, tabulka [`rules_split.csv`](../experiments/vetev/results/g1b/rules/rules_split.csv)) je
  vidět, jak často síť odvodí správně **tam, kde obě potřebné vlastnosti napsala správně**:

  | síť bez paměti | obě vlastnosti správně (tři losování) | z toho výsledek správně | výsledek správně, když vlastnosti špatně |
  |---|---|---|---|
  | šířka 96 | 14,2 / 53,4 / 38,4 % otázek | **21,1 / 23,3 / 16,7 %** | 7,0 / 10,2 / 8,3 % |
  | šířka 128 | 51,7 / 3,2 / 32,2 % otázek | **18,1 / 10,5 / 42,4 %** | 11,5 / 6,6 / 8,0 % |

  Náhoda je 6,3 % (jedna hodnota z šestnácti). Síť s pamětí stejné šířky odvodí 99,6 až 100 %. Síť bez paměti
  tedy chybuje i tam, kde fakta má: odvozuje zhruba jako síť s pamětí čtyřikrát až pětkrát užší (šířka 24 až 32
  má 34 až 49 %). U dvojic, které v učení viděla, je to stejné (17,1 / 9,3 / 40,1 % u šířky 128), takže si
  nezapamatovala ani odpovědi, které už dostala. Pozor na výběr: otázky, u kterých síť fakta zná, nejsou náhodný
  vzorek.
  Možné příčiny jsou čtyři a tahle série je nerozliší: fakta ve vahách berou místo pravidlům; učit se obojí
  naráz je těžší; fakta z vah a z paměti síť vidí jinak; chyby se při psaní mezivýsledků sčítají. Rozhodne série
  G1c (kapitola 13).
- **Sítě bez paměti nebyly doučené.** Jejich křivky na konci ještě rostly (šířka 128: fakta 7 → 31 %, odvození 7
  → 15 %). N2 a N7 proto platí jen pro 32 milionů otázek, ne jako konečný stav.
- **Odhad místa není záruka.** Že má největší síť místa 3,5× víc, než svět potřebuje, stojí na převzatém čísle
  3,6 bitu na váhu z pokusů s pamatováním u jiných sítí. Pro tuhle síť a učení dvou věcí naráz to zaručené není,
  takže nedostatek účinného místa vyloučený není.
- **Co přesně znamená „neviděná dvojice“.** Síť v učení viděla všech 51 200 políček všech 200 pravidel
  (kontrolní program, který zná stavbu světa, má proto 100 %). Neviděla jen spojení konkrétní věci s konkrétním
  pravidlem. Test tedy měří použití známého pravidla na novou věc; to je poctivé zobecnění, ale úzké.
- **Paměť nenahradí příliš malou síť.** S pamětí je 80 % až od šířky 48 až 64; šířka 24 dá 34 až 36 %.
- **Skládání dvou pravidel se učí pozdě a skokem.** Jediná síť, která ho zvládla (šířka 128, losování 2), měla po
  16 milionech otázek 17 %, po 24 milionech 59 % a po 32 milionech 94 %. U dvojic pravidel, které v učení viděla,
  má 95,1 %, u neviděných 94,0 %: když se skládání naučí, přenáší se na nové dvojice celé. Další dvě sítě šířky 128
  jsou na 25 a 31 % a rostou. Mez N3 tedy při 32 milionech otázek nevyšla, ale křivka ukazuje na délku učení, ne
  na strop. Rozhodne delší běh (mez N3b níže).
- **Špatnému záznamu síť věří vždy.** Se záznamem, který má jednu vlastnost špatně, je odpověď na úrovni hádání
  (6 až 10 %), i u sítě učené s nespolehlivou pamětí. Síť učená s nespolehlivou pamětí se navíc učí pomaleji a
  nerovnoměrně (30 až 69 % podle velikosti a losování).
- **Síť s pamětí si fakta do vah neukládá**: bez záznamu odpoví na fakt ve 3 až 7 % případů, tedy hádá. Ukládání
  dvojmo se tu neděje.
- Kontroly: tabulka oponenta neví na dvojicích stranou nic (0 %, 82 MB); program, který zná stavbu světa, má 100 %
  při 0,09 MB. Síť tedy není lepší než ručně napsaný program; pokus říká, jak se síť učí s pamětí a bez ní.

Opatrně s výkladem: je to umělý svět, kde je faktů mnohem víc, než se síť stihne naučit. Neukazuje to ještě, že
síť s pamětí je „chytřejší“ při stejné znalosti faktů; to měří série G1c (kapitola 13) a část B na skutečném jazyce.
Že se skládání objevuje až dlouho po naučení jednotlivých kroků, je známé (převzato:
[plán stavby](16-plan-stavby.md), A17); u nás síť mezivýsledek navíc píše, a přesto na nové dvojice pravidel nestačí.

**Navazující mez N3b (zapsána 1. 1. 2027 před během):** síť šířky 128 s pamětí, 96 milionů otázek (3× delší
učení), tři losování. Vychází, když ve všech třech losováních odvodí správně aspoň 50 % dvojic pravidel stranou.
Když nevyjde, je skládání dvou kroků v této síti a tomto světě zavřené i pro trojnásobnou délku učení.
Běží spolu se sérií G3a na jejích strojích (jeden běh na losování; skript [`run3a.sh`](../gpu/run3a.sh)).

**Průběžně, 1. 1. 2027 21:17 UTC (losování 0):** po 96 milionech otázek odvodí síť šířky 128 správně 99,9 % dvojic
pravidel stranou (viděné dvojice 100,0 %); po 32 milionech to u téhož losování bylo 25,0 %. V prvním losování mez
vychází; zbylá dvě losování čekají na kartu. Skládání dvou kroků se tedy v této síti naučí, jen pozdě a skokem.

### Část B: skutečný jazyk, dva veřejné modely stejné velikosti

Autoři LMLM zveřejnili dvojice modelů se stejnou velikostí a stejnými daty: jeden učený s pamětí faktů, druhý
bez (176 a 382 mil. vah). Obecné porozumění jim vyšlo stejné. Neměřili, jak rychle se který naučí skládat fakta.

Skript [`twins.py`](../gpu/twins.py). Upřesněno 1. 1. 2027 při psaní skriptu, před prvním během:

- Oba modely se stejně dlouho doučí (3 000 kroků po 16 otázkách) na vymyšlených otázkách s více kroky. Všechna
  jména se pro každou otázku vymyslí znovu a fakta stojí přímo v zadání, takže není co si pamatovat. V zadání jsou
  tři řetězy faktů, ptáme se na jeden; ostatní matou.
- Pětina pořadí vztahů („šéf trenéra přítele…“) se v učení nikdy neobjeví. Měří se jen na nich, před učením a po
  100, 250, 500, 1 000, 2 000 a 3 000 krocích. Správně = každý kousek odpovědi je první volba modelu.
- Tři obtížnosti (2, 3 a 4 kroky), pět pořadí učení; oba modely dostanou v každém pořadí přesně stejné otázky.
- **Jen dvojice s 382 mil. vah.** Z menší dvojice jde bez přihlášení stáhnout jen model bez paměti; model
  s pamětí vyžaduje účet u provozovatele úložiště. Menší dvojice proto čeká.
- Gramatiku znovu neměříme: obecné porozumění obou modelů změřili autoři (tabulka 12, stejné) a přebíráme to.

| | Tvrzení | Mez |
|---|---|---|
| N5 | Model bez faktů ve vahách se skládání naučí líp. | průměr správných odpovědí přes všechna měření během učení je aspoň o 5 bodů výš, v průměru z pěti pořadí a zároveň aspoň ve čtyřech z pěti, u obtížnosti 3 kroky |
| N6 | Gramatika není horší. | převzato od autorů: stejné (neměří se znovu) |

K pozorování: totéž u 2 a 4 kroků a stav na konci učení. Omezení: oba modely se liší i jinak než jen pamětí
(model s pamětí má čtyři zvláštní značky a při učení se mu nepočítala chyba na hodnotách faktů), takže rozdíl
nejde připsat jedné příčině. Je to ale jediná veřejná dvojice stejné velikosti na stejných datech.

Když N5 nevyjde, platí pro skutečný jazyk dál to, co změřili autoři: stejná kvalita, ne lepší. Zisk z paměti je
pak v tom, že fakta neleží ve vahách (menší model na znalosti), ne v lepším uvažování.

**Výsledky části B (1. 1. 2027; dva, tři i čtyři kroky hotové). Závěr platí až po kontrole
oponenta.** Oba modely jsou **neupravené veřejné** (382 mil. vah), doučené stejně; čísla jsou správné odpovědi na
pořadích vztahů, která v učení nebyla. Tabulky: [`h3/twins.csv`](../experiments/vetev/results/g1b/h3/twins.csv),
[`h4/twins.csv`](../experiments/vetev/results/g1b/h4/twins.csv),
běhy pro dva kroky `results/g1b/tw_*_h2_s*.json`.

| | model učený s fakty v paměti | jeho dvojče bez paměti | rozdíl (pět pořadí učení) |
|---|---|---|---|
| 3 kroky, průměr během učení (mez N5) | **57,6 %** | 45,0 % | +12,6 bodu (10,8 až 17,1; všech pět) |
| 3 kroky, po 100 krocích učení | 42,8 % | 20,7 % | +22,1 bodu |
| 3 kroky, na konci (3 000 kroků) | 66,3 % | 60,3 % | +6,0 bodu (3,0 až 12,3; všech pět) |
| **4 kroky, průměr během učení** | **61,8 %** | 48,2 % | +13,6 bodu (11,7 až 15,5; všech pět) |
| 4 kroky, po 100 krocích učení | 44,5 % | 21,2 % | +23,3 bodu |
| 4 kroky, na konci (3 000 kroků) | 73,9 % | 62,4 % | +11,4 bodu (8,8 až 15,6; všech pět) |
| 2 kroky, průměr během učení | 70,9 % | 70,3 % | +0,6 bodu (−1,7 až +2,8) |
| 2 kroky, na konci | 99,2 % | 99,9 % | −0,7 bodu |

- **N5 je splněna:** model, který se od začátku učil s fakty v paměti, se skládání tří faktů za sebou učí výrazně
  rychleji než stejně velký model s fakty ve vahách, a to ve všech pěti opakováních. Je to první doklad pro nový
  prvek 4 na skutečném jazykovém modelu, ne jen v umělém světě.
- **Co to neříká:** u lehké úlohy (dva kroky) rozdíl není, oba se ji naučí celou. Na konci učení se rozdíl u tří
  kroků zmenšuje (12 bodů po 1 000 krocích, 6 po 3 000) a model bez paměti ještě pomalu roste; jestli ho při
  delším učení dožene, není změřeno. Jisté je „učí se rychleji“, ne „skončí výš“.
- **Čtyři kroky (doběhlo 1. 1. 2027 ve 22:12 UTC, deset běhů, žádný neselhal):** rozdíl je větší: +11,4 bodu po
  3 000 krocích (u tří kroků +6,0). Oprava po posudku oponenta, část 2: i tady se rozdíl ke konci zmenšuje (+13,2
  bodu po 2 000 krocích, +11,4 po 3 000; u tří kroků +7,2 a +6,0), jen pomaleji. Příčina náskoku (uvolněné místo
  ve vahách) prokázaná není: modely se liší i značkami a způsobem předučení. Čím delší řetěz faktů, tím víc model
  s fakty v paměti vede: dva kroky 0, tři kroky +6, čtyři kroky +11 bodů na konci učení. Oba modely na konci
  ještě rostou.
- **Omezení platí dál:** modely se liší i jinak než pamětí (čtyři zvláštní značky, jiný výpočet chyby při
  učení), takže příčinu nejde připsat jen uvolněnému místu. Rozhodnutí o příčině dává série G1c (kapitola 13).


## 7. Série G2: hromada převzatých dílů a nová otázka „vrátí paměť, co vzaly hrubé váhy?“

Skripty [`gpu/g2.py`](../gpu/g2.py) a [`gpu/run3.sh`](../gpu/run3.sh), ovládání `bash adn/gpu/g2.sh …`.
Zapsáno 1. 1. 2027, před prvním během. **Nic se neučí:** všechny modely jsou veřejné a použijí se tak, jak jsou.

### Co je převzaté a co nové

- **Převzato, jen se poskládá** (čísla dílů podle [16-plan-stavby.md](16-plan-stavby.md)): veřejný model se třemi
  hodnotami váhy (B3), větší model s hrubými vahami místo menšího přesného (B2), paměť s naučenou adresou (A2),
  malý model učený odpovídat z dodaného textu (A3).
- **Převzato a neměří se:** běžné 4bitové váhy drží odpovědi přesného modelu (B1, od 8 mld. vah ztráta kolem 1 %,
  zopakováno čtyřmi skupinami). V tabulce proto 4bitový běh není; přesný model v ní stojí i za svou 4bitovou verzi.
- **Nové, otázka 1 plánu:** vrátí paměť modelu s hrubými vahami znalosti, o které ho hrubé váhy připravily?
- **Nové, otázka 2 plánu:** co dá hromada jako celek proti běžnému modelu a co se změní, když se jeden díl vynechá.
  Jedno číslo kvality na stejných otázkách pro všechny řádky.

### Co už existuje (rešerše 1. 1. 2027)

- Hrubé váhy berou hlavně znalost faktů ([2505.13963](https://arxiv.org/abs/2505.13963)).
- 4bitový model se 7–8 mld. vah s dodaným textem odpovídá skoro stejně jako přesný, na dvou úlohách
  ([2406.10251](https://arxiv.org/abs/2406.10251)). To je 4 bity, ne 2, a bez srovnání „stejná velikost souboru“.
- Vaish a kol. 2026 (Discover Computing) se tématu týká; článek se nepodařilo otevřít, znám jen úryvek z hledání.
  Nepřebírám z něj nic.
- Ztracenou kvalitu jde vrátit doučením ([2606.04238](https://arxiv.org/abs/2606.04238)). To je učení, ne paměť.
- Malý čtenář OCC-RAG proti obecným modelům s dodaným textem: změřili autoři
  ([2606.00683](https://arxiv.org/abs/2606.00683)). S pamětí, ve které polovina odpovědí chybí, ho neměřili.
- Čísla modelů se třemi hodnotami váhy (Ternary Bonsai) udává jen výrobce; nezávislé zopakování jsem nenašel.
  Tahle série je tedy zároveň první naše kontrola výrobcových čísel.

Pět hledání, žádná práce se skutečným modelem se třemi hodnotami váhy, skutečnou pamětí a srovnáním při stejné
velikosti souboru.

### Modely

| Značka | Model | Co to je | Vah | Velikost souboru |
|---|---|---|---|---|
| q06 | Qwen3-0.6B | neupravený, přesné váhy | 0,60 mld. | 1,2 GB |
| q17 | Qwen3-1.7B | neupravený, přesné váhy | 1,72 mld. | 3,4 GB |
| q4 | Qwen3-4B | neupravený, přesné váhy | 4,02 mld. | 8,0 GB |
| q8 | Qwen3-8B | neupravený, přesné váhy | 8,19 mld. | 16,4 GB |
| t17 | Ternary Bonsai 1.7B | veřejný model se třemi hodnotami váhy, vyrobený z Qwen3 stejné velikosti | 1,72 mld. | 0,46 GB |
| t4 | Ternary Bonsai 4B | totéž | 4,02 mld. | 1,07 GB |
| t8 | Ternary Bonsai 8B | totéž | 8,19 mld. | 2,18 GB |
| occ06 | OCC-RAG-0.6B | veřejný malý čtenář, učený odpovídat z dodaného textu | 0,60 mld. | 1,2 GB |
| occ17 | OCC-RAG-1.7B | totéž | 1,72 mld. | 3,4 GB |

Velikost souboru: u přesných modelů 16 bitů na váhu; vstupní tabulka slov, kterou dva nejmenší modely ukládají
dvakrát, se počítá jednou. U modelů se třemi hodnotami váhy 2,125 bitu na váhu, jak udává výrobce; jeho zabalené
soubory mají 0,463 / 1,075 / 2,182 GB, což sedí. Na kartě poběží jejich rozbalená kopie: stejné váhy uložené
v běžném formátu. Všechny modely počítají ve stejných 16bitových číslech karty. Rychlost a spotřebu zabaleného
souboru neměříme, ty přebíráme od výrobce.

### Otázky

Všude se odpověď kontroluje stejně jako v sérii G1: správná odpověď musí stát v prvním řádku toho, co model
napsal. To je hlavní číslo a k němu se vztahují meze. Vedle něj tabulka uvádí obvyklou shodu slov mezi odpovědí
a správnou odpovědí (F1), která nezvýhodňuje dlouhou odpověď proti krátké.

- **Otázky z vyhledávače** (Natural Questions, 2 000 zkušebních otázek série G1). Čtyři podmínky: bez paměti; jeden
  odstavec nalezený počítáním slov (adresa série G1); tři odstavce nalezené naučenou adresou (e5-base-v2);
  odstavec, který k otázce patří. U poloviny otázek byl odstavec s odpovědí z paměti vyjmut.
- **Otázky na dva fakty** (HotpotQA, 1 000 otázek): bez textu; s deseti odstavci, které k otázce patří.
- **Slovní úlohy z aritmetiky** (GSM8K, 500 úloh): kontrola uvažování, paměť tu není k ničemu.

Malý čtenář se měří jen s textem; bez textu odpovídat neumí. Před odpovědí si píše rozbor (ve zkoušce kolem
220 kousků textu na odpověď), obecné modely odpovídají rovnou. Kolik textu kdo napíše, je v tabulce. Srovnání
čtenáře s obecným modelem, který si smí odpověď rozmyslet, změřili autoři a přebíráme ho.

### Meze určené předem

„Ztráta z hrubých vah“ je rozdíl správných odpovědí přesného modelu a modelu se třemi hodnotami váhy stejné
velikosti, v bodech. Každý rozdíl má 95% interval z opakovaného losování otázek.

| | Tvrzení | Mez |
|---|---|---|
| M1 | Paměť vrátí znalosti, které hrubé váhy vzaly. | u 8 mld. vah je na otázkách z vyhledávače ztráta z hrubých vah s pamětí (naučená adresa) nejvýš poloviční proti ztrátě bez paměti. Když je ztráta bez paměti menší než 3 body, sada nerozhoduje a řekne se to tak. |
| M2 | Model s hrubými vahami a pamětí nahradí osmkrát větší přesný model bez paměti. | t8 s pamětí (2,2 GB) odpoví správně aspoň tak často jako q8 bez paměti (16,4 GB): dolní okraj intervalu rozdílu není pod nulou, na otázkách z vyhledávače i na otázkách na dva fakty |
| M3 | Platí to i u menších modelů. | M1 a M2 zvlášť u 4 a u 1,7 mld. vah (křivka přes velikost) |
| M4 | Hrubé váhy neberou uvažování. To by paměť vrátit neuměla. | na slovních úlohách ztratí t8 proti q8 nejvýš 3 body (výrobce udává 2) |
| M5 | Větší model s hrubými vahami je lepší než menší přesný, i když zabere méně místa. | t8 (2,2 GB) odpoví s pamětí aspoň tak často jako q4 (8,0 GB; jeho 4bitová verze asi 2,5 GB) na všech třech sadách: dolní okraj intervalu není pod nulou |
| M6 | Malý čtenář s pamětí nahradí velký model bez paměti a nevymýšlí si, když paměť mlčí. | occ17 s pamětí odpoví správně aspoň tak často jako q8 bez paměti na obou sadách se znalostmi; a u otázek, jejichž odstavec byl z paměti vyjmut, odpoví špatně nejvýš v polovině případů proti q17 se stejnou pamětí |

Otázka 2 (hromada a vynechání jednoho dílu) se čte z jedné tabulky, mez nemá: hromada je t8 s pamětí; bez paměti
je to t8 sám; bez hrubých vah q8 s pamětí; bez většího modelu t4 a t17 s pamětí; s naučeným čtenářem místo
obecného modelu occ17 proti q17.

### Co série říct může a co ne

- **Kolik může ukázat nejvíc.** M2: stejné nebo lepší odpovědi na znalostní otázky ze souboru 7,5× menšího než
  přesný model a asi 2,3× menšího než jeho běžná 4bitová verze (zhruba 5 GB). M6: totéž z modelu se čtyřikrát až
  pětkrát méně vahami. Součin obou (malý čtenář se třemi hodnotami váhy) veřejně neexistuje; to je učení a patří
  do série G3.
- Model se třemi hodnotami váhy není jen zaokrouhlený Qwen: výrobce ho znovu učil a neříká jak. Rozdíl q proti t
  je cena téhle veřejné výroby, ne cena tří hodnot obecně.
- Část otázek z vyhledávače mohou modely znát z učení; platí to pro obě verze stejně.
- Uvažování kontroluje jedna sada. Bez textu a ve slovních úlohách se modely neučí nic nového, takže M4 je hrubá
  pojistka, ne důkaz.
- Nic se neučí, pořadí učení tedy není. Nejistota je jen z výběru otázek.

### Co se stane po sérii

- **M1 a M2 vyjdou:** série G3 naučí jádro rovnou v hrubých vahách s pamětí (vlastní model místo veřejného)
  a zkusí jít pod 2 bity na váhu; k tomu vlajkový model s 27 mld. vah a třemi hodnotami váhy s pamětí.
- **M1 nevyjde:** podle podmínky „odstavec, který k otázce patří“ se pozná proč. Když ztráta zůstane i tam, hrubé
  váhy poškodily čtení, ne znalosti, a jádro se musí na čtení v hrubých vahách učit (jiná podoba G3).
- **M4 nevyjde:** hrubé váhy berou uvažování. Pak je strop otázky 1 níž a váha se přesune na prvek 4.
- Výsledky půjdou před rozhodnutím oponentovi.

### Výsledky

**Průběžně, 1. 1. 2027 19:30 UTC** (série běží; hotových je pět modelů z devíti, zbývají modely se 4 a 8 mld. vah.
Meze M1–M6 se vyhodnotí až z konečné tabulky příkazem `g2.py limits` a po oponentovi). Podíl správných odpovědí,
jeden běh od každého, nic se neučí. Logy: větev `claude/adn-g2-karta`, `adn/experiments/vetev/results/g2/`.

| Model (nic naše) | soubor | otázky bez paměti | paměť: počítání slov | paměť: naučená adresa | odstavec, který k otázce patří | dva fakty bez textu | dva fakty s texty | slovní úlohy z aritmetiky |
|---|---|---|---|---|---|---|---|---|
| Qwen3 0,6 mld. vah, přesné váhy | 1,2 GB | 3,8 % | 24,4 % | 35,6 % | 60,0 % | 8,2 % | 29,7 % | 55,2 % |
| Qwen3 1,7 mld. vah, přesné váhy | 3,4 GB | 10,4 % | 29,1 % | 43,4 % | 69,8 % | 11,6 % | 46,3 % | 79,6 % |
| tři hodnoty váhy, 1,7 mld. vah | 0,46 GB | 9,0 % | 29,4 % | 42,9 % | 72,0 % | 12,0 % | 44,4 % | 73,0 % |
| malý čtenář 0,6 mld. vah | 1,2 GB | – | – | 40,1 % | 67,6 % | – | 56,2 % | – |
| malý čtenář 1,7 mld. vah | 3,4 GB | – | – | 42,4 % | 70,2 % | – | 59,8 % | – |

Co se z toho dá říct už teď (předběžně):

- **Model se třemi hodnotami váhy má soubor 7,4× menší a na znalostních otázkách odpovídá stejně jako přesný**
  model stejné velikosti: bez paměti 9,0 proti 10,4 %, s pamětí 42,9 proti 43,4 %, s odstavcem, který k otázce
  patří, 72,0 proti 69,8 %. Je to první nezávislá kontrola čísel jeho výrobce.
- **V počítání slovních úloh ztrácí 6,6 bodu** (73,0 proti 79,6 %). Hrubé váhy tedy berou hlavně uvažování, ne
  čtení z paměti. Paměť tuhle ztrátu vrátit nemůže; to je úkol pro učení (série G3).
- **Paměť dělá víc než velikost modelu:** nejmenší model s naučenou adresou (35,6 %) je 3,4× lepší než model
  třikrát větší bez paměti (10,4 %).
- **Malý čtenář pomáhá hlavně na otázkách ze dvou faktů** (56,2 a 59,8 % proti 29,7 a 46,3 % u obecného modelu
  stejné velikosti); na otázkách z jednoho faktu je stejný jako obecný model.

Skripty jsou vyzkoušené na procesoru v malém od začátku do konce (dva nejmenší modely, tři a šest otázek každého
druhu, tabulka i rozdíly s intervaly).

**Konečné výsledky, 1. 1. 2027 20:40 UTC (hotovo 8 modelů z 9; závěr platí až po kontrole oponenta).** Největší
model se třemi hodnotami váhy (8 mld. vah) se nestáhl: na stroji došlo místo na síťovém disku. Pouští se znovu na
stroji s větším diskem; meze M1, M2, M4 a M5 na něj čekají. Tabulky:
[`g2.csv`](../experiments/vetev/results/g2/g2.csv),
[`g2_differences.csv`](../experiments/vetev/results/g2/g2_differences.csv) (rozdíly na stejných otázkách
s intervaly). Všechny modely jsou **neupravené veřejné**, jeden běh od každého.

| Model (nic naše) | soubor | otázky bez paměti | paměť: počítání slov | paměť: naučená adresa | odstavec, který k otázce patří | dva fakty bez textu | dva fakty s texty | slovní úlohy z aritmetiky |
|---|---|---|---|---|---|---|---|---|
| Qwen3 0,6 mld. vah, přesné váhy | 1,2 GB | 3,8 % | 24,4 % | 35,6 % | 60,0 % | 8,2 % | 29,7 % | 55,2 % |
| Qwen3 1,7 mld. vah, přesné váhy | 3,4 GB | 10,4 % | 29,1 % | 43,4 % | 69,8 % | 11,6 % | 46,3 % | 79,6 % |
| tři hodnoty váhy, 1,7 mld. vah | 0,46 GB | 8,9 % | 29,4 % | 42,9 % | 72,0 % | 12,0 % | 44,4 % | 73,0 % |
| Qwen3 4 mld. vah, přesné váhy | 8,0 GB | 17,2 % | 34,1 % | 47,7 % | 75,7 % | 18,3 % | 59,3 % | 91,2 % |
| tři hodnoty váhy, 4 mld. vah | 1,07 GB | 13,5 % | 32,5 % | 46,5 % | 74,0 % | 14,8 % | 53,3 % | 84,2 % |
| Qwen3 8 mld. vah, přesné váhy | 16,4 GB | 23,5 % | 37,6 % | 50,2 % | 76,8 % | 21,7 % | 61,3 % | 91,8 % |
| malý čtenář 0,6 mld. vah | 1,2 GB | – | – | 40,1 % | 67,6 % | – | 56,2 % | – |
| malý čtenář 1,7 mld. vah | 3,4 GB | – | – | 42,4 % | 70,2 % | – | 59,8 % | – |

Meze tak, jak je vypsal `g2.py limits`:

| | Mez | Vyšlo |
|---|---|---|
| M1, M2, M4, M5 | srovnání modelů s 8 mld. vah | **neběželo** (chybí model se třemi hodnotami váhy a 8 mld. vah) |
| M3 u 4 mld. vah | paměť vrátí znalosti, které hrubé váhy vzaly | **ano:** ztráta bez paměti 3,7 bodu (2,2 až 5,2), s pamětí 1,2 (−0,3 až 2,6); zbude 32 % ztráty |
| M3 u 4 mld. vah | hrubý model s pamětí proti přesnému bez paměti | **ano:** o 29,3 bodu víc (soubor 1,07 proti 8,0 GB); na otázkách ze dvou faktů o 35,0 bodu víc |
| M3 u 1,7 mld. vah | paměť vrátí znalosti | **nerozhoduje:** ztráta bez paměti je jen 1,5 bodu |
| M3 u 1,7 mld. vah | hrubý model s pamětí proti přesnému bez paměti | **ano:** o 32,4 a o 32,8 bodu víc (soubor 0,46 proti 3,4 GB) |
| M6 | malý čtenář s pamětí proti velkému modelu bez paměti | **ano:** čtenář s 1,7 mld. vah má o 18,8 bodu víc než model s 8 mld. vah bez paměti (na otázkách ze dvou faktů o 38,1 bodu) |
| M6 | když paměť mlčí, nevymýšlí si | **ano:** u otázek, jejichž odstavec byl z paměti vyjmut, odpoví čtenář špatně ve 27,9 % (ve 46,2 % odmítne), obecný model stejné velikosti v 73,6 % |

Co z toho plyne:

- **Velmi hrubé váhy berou hlavně počítání a úvahu, ne znalosti čtené z paměti.** Na slovních úlohách ztrácí model
  se třemi hodnotami váhy 6,6 bodu (1,7 mld. vah) a 7,0 bodu (4 mld. vah); na otázkách ze dvou faktů s texty
  1,9 a 6,0 bodu. Na znalostech s pamětí jen 0,5 a 1,2 bodu. Paměť tedy vrátí znalosti, úvahu ne.
- **Větší model v hrubých vahách překoná menší přesný, i když má menší soubor.** Hrubý se 4 mld. vah (1,07 GB)
  proti přesnému s 1,7 mld. vah (3,4 GB): o 3,0 bodu víc bez paměti, o 3,1 s pamětí, o 7,0 na dvou faktech,
  o 4,6 na slovních úlohách. Potvrzuje to převzatý díl (vrstva 1 stavby) na další dvojici modelů.
- **Paměť dělá víc než velikost:** model 15× menší v megabajtech (hrubý, 4 mld. vah, s pamětí) odpoví 46,5 %,
  přesný model s 8 mld. vah bez paměti 23,5 %.
- **Malý čtenář učený na čtení paměti se vyplatí hlavně tam, kde se skládají dva fakty, a tam, kde paměť mlčí.**
  Na jednoduchých otázkách je stejný jako obecný model stejné velikosti (42,4 proti 43,4 %); proti modelu
  s 8 mld. vah se stejnou pamětí ztrácí 7,8 bodu.
- **Hledání zůstává hlavní brzdou:** s odstavcem, který k otázce patří, odpoví modely 60 až 77 %, s tím, co
  najde naučená adresa, 36 až 50 %.

## 8. Série G4: potřebuje malý model s rostoucí pamětí větší model čím dál méně?

Otázky 5 a 7 plánu ([README](../README.md), kap. 4). Skripty [`g4.py`](../gpu/g4.py), [`run4.sh`](../gpu/run4.sh).
Návrh a meze zapsány 1. 1. 2027 před prvním během na kartě.

**Pozor na tvar (pravidlo 12 plánu):** nic se tu neučí, všechny modely jsou veřejné a neupravené. Je to tedy levná
předzkouška. Když vyjde záporně, zavírá jen tvar „paměť přidaná k hotovému modelu“. Tvar, ve kterém se čtenář paměť
učí používat (doučení jako v sérii G1), je série G4t (kapitola 10).

### Co je převzaté a co nové

- **Převzato, neměří se znovu:** paměť dřívějších otázek s odpověďmi jako dřívější tahy rozhovoru (díly A13,
  D17 až D19 [plánu stavby](16-plan-stavby.md)); brána podle blízkosti nejbližšího záznamu (D19); modely se třemi
  hodnotami váhy (B3). Známé číslo: asi 30 % zkušebních otázek těchto sad má mezi učebními otázkami skoro stejnou
  otázku ([Lewis a kol.](https://arxiv.org/abs/2008.02637)); paměť z 65 milionů hotových otázek s odpověďmi umí
  dorovnat hledání v textu ([PAQ](https://arxiv.org/abs/2102.07033)). Uzavřené slepé cesty, které se neopakují:
  nejbližší uložená odpověď doslova bez modelu (D-slepá 16: 50 → 18 %) a brána nastavená bez paměti.
- **Nové, měří se:**
  1. křivka podle velikosti paměti u otevřených otázek a studenta do 4 mld. vah, kterému paměť plní odpovědi
     většího modelu (díra D-3; rešerše ji nenašla);
  2. z čeho růst je: z vlastních odpovědí studenta, které hodnotitel potvrdil (jen verdikt), nebo z odpovědí
     dodaných větším modelem (oprava) (díra D-6);
  3. paměť, která drží jen potvrzené záznamy, proti paměti, která drží všechno (díra D-8);
  4. student se třemi hodnotami váhy proti studentovi s přesnými vahami (díra D-2).

### Jak je to postavené

- **Dva proudy otázek**, každý v jednom pevném zamíchaném pořadí. Paměť po N otázkách drží prvních N.
  Skutečné dotazy z vyhledávače (Natural Questions, 50 419 otázek) a kvízové otázky (TriviaQA, 87 622 otázek).
- **Velikosti paměti:** 300, 1 000, 3 000, 10 000, 30 000 a celý proud.
- **Zkušební otázky:** 2 000 na proud, nikdy nejsou v proudu; ptáme se na ně při každé velikosti paměti.
  **Otázky pro bránu:** dalších 1 000 na proud; brána se volí jen na nich, nikdy na zkušebních.
- **Větší model:** neupravený Qwen3 se 14,8 mld. vah (29,5 GB). **Studenti:** neupravený Qwen3 s 0,6 / 1,7 / 4 mld.
  vah a veřejné modely se třemi hodnotami váhy z téhož Qwen3 (1,7 mld. = 457 MB; 4 mld. = 1 068 MB).
- **Paměť před otázkou:** tři nejbližší uložené otázky (stejný adresní model jako v G2) s odpověďmi, podané jako
  dřívější tahy rozhovoru. Ze tří zápisů zkoušených na nejmenším modelu před během tenhle nejméně sváděl k opisování
  pokynu.
- **Co paměť u uložené otázky drží (varianta):** vlastní odpověď studenta, jen když ji hodnotitel potvrdil
  („vlastní“); odpověď většího modelu bez kontroly („učitel“); odpověď většího modelu, jen když je potvrzená
  („potvrzená“); správná odpověď („strop“). Při největší paměti navíc „učitel + vlastní“ a kontrola s náhodnými
  záznamy. Hodnotitel je tady shoda se správnou odpovědí (dokonalý hodnotitel); nedokonalého měřila kapitola 4.
- **Brána:** malý model si otázku vezme, když je nejbližší záznam dost blízko; jinak ji dostane větší model.
  Dvě brány, obě zvolené na otázkách pro bránu: „vyrovnaná“ (nejvolnější, při které je student na otázkách, které
  si vezme, stejně dobrý jako větší model, s rezervou 2 body) a „jistá“ (nejvolnější, při které je 9 z 10 jeho
  odpovědí správně).
- Správně = správná odpověď stojí v prvním řádku odpovědi, jako v G1 a G2. Intervaly losováním otázek znovu.
  Pořadí proudu je jedno; podíl otázek, které si malý model vezme, se navíc spočítá pro dvě další pořadí.

### Meze určené předem

Hlavní student je model se třemi hodnotami váhy a 4 mld. vah (1 068 MB, 28× menší než větší model). Mez platí,
když vyjde na obou proudech.

| | Tvrzení | Mez |
|---|---|---|
| S1 | Větší model je s rostoucí pamětí potřeba méně. | s celou pamětí si malý model vezme aspoň 15 % otázek, celek (malý + větší) není horší než větší model sám o víc než 2,5 bodu (dolní mez intervalu), a podíl je aspoň 2× větší než při 3 000 záznamech |
| S2 | Růst je z dodaných odpovědí, ne z verdiktů. | paměť s odpověďmi většího modelu přidá studentovi prokazatelně (dolní mez intervalu nad nulou) a paměť jen z jeho vlastních potvrzených odpovědí přidá nejvýš polovinu toho |
| S3 | Paměť potvrzených záznamů dává odpovědi, kterým se dá věřit. | s „jistou“ bránou si malý model vezme aspoň 5 % otázek a má z nich správně aspoň 90 % (dolní mez intervalu aspoň 85 %) |
| S4 | Student se třemi hodnotami váhy využije paměť jako přesný. | zisk z paměti není oproti přesnému modelu stejné velikosti nižší o víc než 3 body (dolní mez intervalu rozdílu), u obou velikostí |
| S5 | Student je víc než sklad odpovědí a náhodné záznamy mu neškodí. | student s pamětí má aspoň o 10 bodů víc správně, než kdyby se vrátila nejbližší uložená odpověď doslova; s náhodnými záznamy neklesne o víc než 2 body |

Když S1 nevyjde, je v této konfiguraci (hotové modely, paměť otázek a odpovědí, tři nejbližší záznamy, tyto dvě
sady) zavřené, že paměť plněná provozem nahradí větší model u otevřených otázek, a otázka přechází na učený tvar.

### Co série říct může a co ne

- Může říct, jak rychle roste podíl otázek, které malý model vyřídí sám, když se mu paměť plní provozem, a jestli
  k tomu potřebuje opravy, nebo stačí verdikty.
- Neříká nic o otázkách, které se v proudu nikdy nezopakují ani podobně: tam paměť otázek pomoct nemůže a zůstává
  větší model nebo paměť textů (série G1, G2).
- Hodnotitel je tu dokonalý. S nedokonalým bude zisk menší (kapitola 4).
- Jedno pořadí proudu pro odpovědi modelů; šum pořadí se odhaduje jen u podílu vyřízených otázek.

### Výsledky

**Průběžně, 1. 1. 2027 19:30 UTC** (série běží na dvou kartách, jeden proud otázek na každé; meze S1–S5 a křivka
v čase se vyhodnotí z konečné tabulky a po oponentovi). Podíl správných odpovědí na 3 000 zkušebních otázkách
proudu, které v paměti nejsou; v paměti jsou odpovědi většího modelu (Qwen3 se 14,8 mld. vah) na dřívější otázky
téhož proudu. Nic se neučí. Logy: větev `claude/adn-g4-karta`, `adn/experiments/vetev/results/g4/`.

Proud otázek z vyhledávače (větší model sám: 27,3 %):

| Malý model | bez paměti | paměť náhodných cizích odpovědí (kontrola) | paměť odpovědí většího modelu | paměť správných odpovědí (strop) |
|---|---|---|---|---|
| Qwen3 0,6 mld. vah | 4,0 % | 4,2 % | 15,3 % | 30,4 % |
| Qwen3 1,7 mld. vah | 10,4 % | 10,1 % | 18,7 % | 34,1 % |
| tři hodnoty váhy, 1,7 mld. vah (0,46 GB) | 9,0 % | 8,2 % | 17,1 % | 32,4 % |
| Qwen3 4 mld. vah | 17,6 % | 16,8 % | 22,6 % | 38,7 % |

Proud kvízových otázek (větší model sám: 54,6 %):

| Malý model | bez paměti | paměť náhodných cizích odpovědí (kontrola) | paměť odpovědí většího modelu | paměť správných odpovědí (strop) |
|---|---|---|---|---|
| Qwen3 0,6 mld. vah | 11,0 % | 11,7 % | 32,8 % | 37,1 % |
| Qwen3 1,7 mld. vah | 21,1 % | 21,6 % | 38,6 % | 43,4 % |
| tři hodnoty váhy, 1,7 mld. vah (0,46 GB) | 17,2 % | 16,9 % | 35,4 % | 39,6 % |

Co se z toho dá říct už teď (předběžně):

- **Paměť odpovědí většího modelu zvedne malý model o 5 až 22 bodů** a kontrola s náhodnými odpověďmi nepřidá
  nic. Zisk tedy dělá obsah paměti, ne to, že je zadání delší.
- **Nejmenší model se tak dostane na 56 až 60 % úrovně většího modelu** (15,3 z 27,3 %; 32,8 z 54,6 %), přestože
  je 25× menší. Většímu modelu se nevyrovná.
- **S pamětí správných odpovědí je nejmenší model na otázkách z vyhledávače nad větším modelem bez paměti**
  (30,4 proti 27,3 %). Kvalita toho, co se do paměti zapíše, rozhoduje víc než velikost modelu; proto hodnotitelé
  a opravy (kapitola 4).
- **Model se třemi hodnotami váhy čte paměť stejně dobře jako přesný** (17,1 proti 18,7 %; 35,4 proti 38,6 %;
  rozdíl 1,6 a 3,2 bodu při souboru 7,4× menším).

Skripty jsou vyzkoušené na procesoru od začátku do konce v malém (nejmenší Qwen jako větší model i student,
1 200 otázek proudu, desítky zkušebních) a tabulka s mezemi na vymyšlených odpovědích se známými podíly.

**Konečné výsledky prvního proudu (otázky z vyhledávače), 1. 1. 2027 20:09 UTC; závěr platí až po kontrole
oponenta.** Druhý proud (kvízové otázky) je níž; mez platí jen tehdy, když vyjde na obou. Tabulka
[`g4.csv`](../experiments/vetev/results/g4/a/g4.csv), výpis [`g4a.out`](../experiments/vetev/results/g4/a/g4a.out).
Všechny modely **neupravené veřejné**, nic se neučí. 2 000 zkušebních otázek, v paměti 50 419 dřívějších otázek
proudu. Větší model sám: 27,8 %.

| Malý model | soubor | sám | paměť náhodných odpovědí (kontrola) | paměť jeho vlastních potvrzených odpovědí | paměť odpovědí většího modelu | jen potvrzené odpovědi většího | paměť správných odpovědí (strop) |
|---|---|---|---|---|---|---|---|
| Qwen3 0,6 mld. vah | 1,2 GB | 3,8 % | 4,2 % | 4,6 % | 15,3 % | 15,4 % | 30,4 % |
| Qwen3 1,7 mld. vah | 3,4 GB | 10,5 % | 10,1 % | 11,5 % | 18,7 % | 19,2 % | 34,1 % |
| tři hodnoty váhy, 1,7 mld. vah | 0,46 GB | 9,2 % | 8,2 % | 9,8 % | 17,0 % | 17,2 % | 32,4 % |
| Qwen3 4 mld. vah | 8,0 GB | 17,3 % | 16,8 % | 19,0 % | 22,6 % | 23,5 % | 38,7 % |
| **tři hodnoty váhy, 4 mld. vah (hlavní student)** | 1,07 GB | 13,2 % | 13,4 % | 14,2 % | 19,6 % | 20,5 % | 32,9 % |

Jak roste podíl otázek, které si hlavní student s pamětí vezme sám (brána nastavená tak, aby na nich nebyl horší
než větší model), a co to stojí celek:

| záznamů v paměti | 300 | 1 000 | 3 000 | 10 000 | 30 000 | 50 419 |
|---|---|---|---|---|---|---|
| student si vezme | 1,7 % | 4,3 % | 10,8 % | 24,6 % | 43,2 % | 52,8 % |
| celek proti většímu modelu samotnému | −0,1 | −0,2 | −0,9 | −2,2 | −2,2 | −2,4 bodu |

Meze na tomto proudu tak, jak je vypsal skript:

| | Vyšlo |
|---|---|
| S1 | **ne.** Student si vezme 52,8 % otázek (při 3 000 záznamech 10,8 %), ale celek je o 2,4 bodu pod větším modelem samotným a dolní okraj intervalu je −3,4 (mez −2,5) |
| S2 | **ano** (na tomto proudu): odpovědi většího modelu přidají 6,3 bodu (dolní okraj 4,8), vlastní potvrzené odpovědi studenta 0,9 |
| S3 | **ne.** Žádná brána nedá 90 % správných odpovědí: blízká otázka v paměti není stejná otázka. S potvrzenými záznamy si student vezme 45,6 % otázek a má z nich správně 35,7 % |
| S4 | **ano** (na tomto proudu): student se třemi hodnotami váhy získá z paměti stejně jako přesný (rozdíl −0,3 bodu u 1,7 mld. vah, +1,1 u 4 mld.) |
| S5 | **ne.** Student s pamětí má 19,6 %, nejbližší uložená odpověď doslova 13,4 %: rozdíl 6,2 bodu (mez 10). Náhodné záznamy mu neškodí (+0,2) |

Co z toho plyne:

- **Paměť plněná provozem malý model zvedá, ale větší model u otevřených otázek nenahradí.** Na otázkách, které
  si student vezme, odpoví správně ve 24,9 %, větší model na stejných otázkách ve 29,4 %. Podle pravidla zapsaného
  předem je tato podoba (hotové modely, paměť otázek a odpovědí, tři nejbližší záznamy) zavřená a otázka přechází
  na učený tvar (série G4t).
- **Růst je z dodaných odpovědí, ne z verdiktů** (6,3 proti 0,9 bodu). Stejně to vyšlo ve světě faktů (kapitola 4).
- **O výsledku rozhoduje kvalita toho, co se do paměti zapíše:** s pamětí správných odpovědí je i nejmenší model
  (0,6 mld. vah) nad větším modelem bez paměti (30,4 proti 27,8 %).
- **Paměti otázek a odpovědí se nedá věřit naslepo** (S3): záznam musí nést jistotu a síť se musí učit poznat,
  jestli se k otázce hodí (předpis U31, U4).

**Konečné výsledky druhého proudu (kvízové otázky), 1. 1. 2027 21:05 UTC; závěr platí až po kontrole oponenta.**
Tabulka [`g4.csv`](../experiments/vetev/results/g4/b/g4.csv), výpis [`g4b.out`](../experiments/vetev/results/g4/b/g4b.out).
Opět jen **neupravené veřejné** modely, nic se neučí. 2 000 zkušebních otázek, v paměti 87 622 dřívějších otázek
proudu. Větší model sám: 53,6 %.

| Malý model | soubor | sám | paměť náhodných odpovědí (kontrola) | paměť jeho vlastních potvrzených odpovědí | paměť odpovědí většího modelu | jen potvrzené odpovědi většího | paměť správných odpovědí (strop) |
|---|---|---|---|---|---|---|---|
| Qwen3 0,6 mld. vah | 1,2 GB | 11,5 % | 11,7 % | 13,8 % | 32,8 % | 32,5 % | 37,1 % |
| Qwen3 1,7 mld. vah | 3,4 GB | 21,0 % | 21,6 % | 24,9 % | 38,6 % | 39,6 % | 43,4 % |
| tři hodnoty váhy, 1,7 mld. vah | 0,46 GB | 17,2 % | 16,8 % | 19,8 % | 35,4 % | 34,8 % | 39,6 % |
| Qwen3 4 mld. vah | 8,0 GB | 34,1 % | 34,1 % | 39,6 % | 46,4 % | 46,8 % | 52,4 % |
| **tři hodnoty váhy, 4 mld. vah (hlavní student)** | 1,07 GB | 24,6 % | 25,2 % | 29,6 % | 41,8 % | 41,7 % | 46,5 % |

Hlavní student a brána „na otázkách, které si vezme, není horší než větší model“:

- S pamětí **nekontrolovaných** odpovědí většího modelu taková brána na tomto proudu neexistuje: student si nevezme
  nic (0,0 % u všech velikostí paměti). Nuly ve výpisu jsou skutečný výsledek, ne chyba: skript hledá práh blízkosti
  nejbližšího záznamu a žádný práh podmínku nesplnil.
- S pamětí jen **potvrzených** odpovědí si vezme 0,4 / 0,8 / 1,9 / 5,1 / 13,6 / 26,2 % otázek (při 300 až 87 622
  záznamech) a celek je proti většímu modelu samotnému na −0,0 / −0,1 / −0,1 / −0,3 / −0,2 / +0,4 bodu (dolní okraj
  u plné paměti −0,6). Na vzatých otázkách má student 79,0 % správně, větší model 77,6 %.

Meze na tomto proudu tak, jak je vypsal skript:

| | Vyšlo |
|---|---|
| S1 | **ne.** S pamětí nekontrolovaných odpovědí si student nevezme nic (viz výše) |
| S2 | **ano:** odpovědi většího modelu přidají 17,2 bodu (dolní okraj 15,2), vlastní potvrzené odpovědi studenta 5,0 |
| S3 | **ne, těsně:** s potvrzenými záznamy si student při bráně „devět z deseti“ vezme 9,2 % otázek a má z nich správně 89,1 %; dolní okraj intervalu je 84,2 (mez 85) |
| S4 | **ano:** student se třemi hodnotami váhy získá z paměti stejně nebo víc než přesný (rozdíl +0,5 bodu u 1,7 mld. vah, +4,9 u 4 mld.) |
| S5 | **ano:** student s pamětí má 41,8 %, nejbližší uložená odpověď doslova 28,8 % (rozdíl 13 bodů); náhodné záznamy mu neškodí (+0,7) |

**Obě meze dohromady (mez platí jen tehdy, když vyjde na obou proudech):**

| | otázky z vyhledávače | kvízové otázky | platí? |
|---|---|---|---|
| S1 větší model je s rostoucí pamětí potřeba méně | ne | ne | **ne** |
| S2 růst je z dodaných odpovědí, ne z verdiktů | ano (6,3 proti 0,9) | ano (17,2 proti 5,0) | **ano** |
| S3 potvrzená paměť dává odpovědi, kterým se dá věřit | ne | ne (těsně) | **ne** |
| S4 tři hodnoty váhy berou z paměti stejně jako přesné váhy | ano | ano | **ano** |
| S5 student přidá k holému skladu odpovědí aspoň 10 bodů | ne (6,2) | ano (13) | **ne** |

Co z druhého proudu plyne navíc:

- **Paměť odpovědí většího modelu zvedne malý model o 12 až 21 bodů** (hlavní student 24,6 → 41,8 %), ale
  na větší model (53,6 %) nedosáhne. Závěr prvního proudu platí: tato neučená podoba větší model nenahradí.
- **Rozhoduje, jestli jsou záznamy potvrzené.** S nekontrolovanými odpověďmi nejde bezpečně vzít nic;
  s potvrzenými si student na kvízových otázkách vezme čtvrtinu provozu beze ztráty. Na otázkách z vyhledávače
  to nevyšlo ani s potvrzenými (celek −3,0 bodu). Pro učení: do paměti z provozu patří jen potvrzené odpovědi
  a každý záznam nese jistotu (předpis U7, U26, U31).
- **Velmi hrubé váhy paměť využijí stejně dobře jako přesné** (S4 na obou proudech). To je třetí nezávislé
  měření téhož (umělý svět, série G2, série G4) a jde do stavby: vrstvy 2 a 3 se skládají beze ztráty.

## 9. Série G7: pyramida učená v jedné síti

Otázka 10 plánu ([README](../README.md), kap. 4; návrh majitele v naučené podobě). Skripty [`g7.py`](../gpu/g7.py),
[`run7.sh`](../gpu/run7.sh). Návrh a meze zapsány 1. 1. 2027 před prvním během na kartě.

**Tvar (pravidlo 12 plánu):** pyramida je tu naučená. Tři modely vložené do sebe učili jejich autoři společně od
nuly; my k nim učíme jen malou hlavičku, která rozhoduje o předání. Další stupeň naučeného tvaru (doučit celou
rodinu i s hlavičkou, aby malá část lehké otázky opravdu převzala) přijde, když tahle série vyjde.

### Co je převzaté a co nové

- **Převzato, neměří se znovu** ([plán stavby](16-plan-stavby.md), E1 a E5): veřejná rodina tří modelů vložených do
  sebe (0,5 / 1,5 / 3,2 mld. vah; [Godey a Artzi](https://arxiv.org/abs/2608.09703)). Každá velikost je do 0,5 bodu
  od modelu téže velikosti učeného zvlášť (průměr sedmi zkoušek: 46,5 / 52,2 / 53,3 % proti 47,0 / 52,4 / 53,5 %).
  Nejmenší část sama je tedy o 6,8 bodu slabší než celek. Uložených vah je 1,6× méně než u tří modelů zvlášť.
- **Známé odjinud, použité, jak je:** naučený signál „tady stačí skončit dřív“ a „tuhle otázku předej většímu
  modelu“ ([CALM](https://arxiv.org/abs/2207.07061), [LayerSkip](https://arxiv.org/abs/2404.16710), kaskády a
  směrovače modelů), i signál učený ze shody s velkým modelem, ke kterému nejsou potřeba správné odpovědi.
- **Nové, měří se** (díra E-4). Autoři rodiny měřili jen psaní napřed malou částí, které výstup celku nemění;
  předání lehkých otázek malé části neměřili (ověřeno čtením práce 1. 1. 2027).
  1. Kolik otázek vyřídí nejmenší část, když odpovědi celku zůstanou stejně dobré jako u plného modelu, a kolik
     výpočtu to ušetří. Uvnitř vložené rodiny předaná otázka práci malé části využije; mezi dvěma modely učenými
     zvlášť ne.
  2. Jak podíl roste s provozem: hlavička se učí jen ze shody s celkem, tedy z toho, co systém sám vidí.
  3. Tři úrovně proti dvěma.
  4. Totéž se 4,5 bitu na váhu.
  5. Kontrola: stejná hlavička mezi dvěma veřejnými modely učenými zvlášť (0,36 a 1,7 mld. vah).

### Jak je to postavené

- **Modely.** `m35`: rodina po 35 mld. slov učení (z ní jsou čísla autorů), připnutá na konkrétní verzi. `m35q`:
  táž s 16 hodnotami na váhu v blocích po 32 vahách (4,5 bitu na váhu, zápis Q4_0 z llama.cpp). `m60`: táž rodina
  učená déle (opakování). `pair`: SmolLM2 s 0,36 a 1,7 mld. vah, učené zvlášť.
- **Rodina si nese vlastní soubor s kódem modelu.** Obě verze souboru jsem před během přečetl (čistý popis modelu,
  žádná práce se soubory ani se sítí). Skript soubor s jiným otiskem odmítne spustit.
- **Otázky:** šest veřejných sad s výběrem odpovědi (ARC lehká a těžká, SciQ, OpenBookQA, CommonsenseQA, QASC).
  Každá má učební otázky pro hlavičku (35 881 dohromady), otázky pro volbu prahu (4 369) a zkušební otázky (7 195),
  na kterých se nic nevolí. Model odpoví tou možností, které dá po „Question: … Answer:“ nejvyšší pravděpodobnost.
- **Hlavička:** jedna skrytá vrstva o 256 jednotkách nad stavem malé části na konci otázky a nad pěti čísly její
  odpovědi (odstup dvou nejlepších možností, rozptyl, nejvyšší pravděpodobnost, počet možností, překvapení otázkou).
- **Brány:** odstup dvou nejlepších možností bez učení (naše dřívější podoba); hlavička učená na „malá část zvolila
  totéž co celek“ (bez správných odpovědí; hlavní); hlavička učená na „malá část má pravdu“; hlavička jen nad pěti
  čísly a jen nad stavem; hlavička učená z prvních 300, 1 000, 3 000 a 10 000 otázek provozu; hlavička učená bez
  jedné sady a posuzovaná na ní. Kontroly: předání náhodou a předání, které ví, kde malá část chybuje a celek ne.
- **Práh** každé brány je nejvolnější, při kterém je na otázkách pro volbu prahu celek nejvýš o půl bodu pod plným
  modelem. Na zkušební otázky se použije beze změny.
- **Výpočet** se počítá jako váhy násobené na jedno napsané slovo: vrstvy každé části, která běžela, a výstupní
  tabulka každého východu, kterého se systém ptal. Plný model sám = 1.
- **Běžný text** (encyklopedie): u každého slova, jestli malá část hádá další slovo stejně jako celek. Je to jen
  odhad, kam by předání po slovech mohlo dojít; cena doplnění stavu u přeskočených slov se nepočítá.

### Meze určené předem

Platí pro `m35`, dvě úrovně (nejmenší část → celek), hlavičku učenou ze shody s celkem, všech šest sad dohromady.
„Při kvalitě celku“ znamená: na zkušebních otázkách není celek pod plným modelem o víc než 1 bod.

| | Tvrzení | Mez |
|---|---|---|
| P1 | Malá část vyřídí velkou část otázek při kvalitě celku. | aspoň 40 % zkušebních otázek |
| P2 | Naučená hlavička je lepší než práh bez učení. | podíl aspoň 1,25× větší než u prahu na odstupu dvou nejlepších možností, nebo aspoň o 10 bodů větší |
| P3 | Hlavičce stačí shoda s celkem, správné odpovědi nepotřebuje. | podíl nejvýš o 5 bodů menší než u hlavičky učené ze správných odpovědí |
| P4 | Pyramida šetří výpočet. | výpočet nejvýš 0,75 plného modelu |
| P5 | Tři úrovně šetří víc než dvě. | výpočet aspoň o 0,05 menší než u dvou úrovní, při kvalitě celku |
| P6 | Se 4,5 bitu na váhu to platí dál. | podíl `m35q` nejvýš o 5 bodů menší než u `m35` (proti vlastnímu plnému modelu) |
| P7 | Hlavička funguje i na sadě, kterou neviděla. | na sadě vynechané z učení aspoň polovina podílu; celek nejvýš 1,5 bodu pod plným modelem |
| P8 | Podíl roste s provozem. | hlavička učená ze všech otázek má podíl aspoň o 5 bodů větší než hlavička z prvních 1 000 |

P3, P6 a P7 nedostanou verdikt, když hlavička nevezme o 5 bodů víc otázek než předání náhodou (pak není co
srovnávat). Když P1 nevyjde, je v této konfiguraci (hotová rodina, hlavička nad stavem malé části, otázky s výběrem
odpovědi) zavřené, že pyramida ušetří výpočet při kvalitě celku, a otázka přechází na doučení celé rodiny.

### Co série říct může a co ne

- Může říct, kolik otázek s výběrem odpovědi vyřídí šestina sítě a kolik výpočtu to ušetří u modelu s 3,2 mld. vah.
- Neříká nic o dlouhých psaných odpovědích: tam se rozhoduje po slovech a přeskočeným slovům chybí stav vyšších
  částí. Řádek „běžný text“ je jen horní odhad.
- Rodina není učená na rozhovor a její zkoušky jsou jen o málo nad hádáním u těžších sad; rozdíl mezi částmi je
  malý (6,8 bodu), takže půl bodu tolerance je přísná mez.
- Výpočet je počet násobených vah, ne změřený čas na kartě.
- Modely běží na obyčejném kódu knihovny; zrychlující díly, které si knihovna jinak při načtení stahuje, jsou
  vypnuté (na výsledky nemají vliv, jen na čas).

### Výsledky

Série doběhla 1. 1. 2027 (karta RTX 4090, 45 minut, asi 0,67 USD; 7 195 zkušebních otázek ze šesti sad). Tabulka
všech řádků: [`g7.csv`](../experiments/vetev/results/g7/g7.csv), meze doslova:
[`limits.log`](../experiments/vetev/results/g7/limits.log). Před během prošla zkouška v malém a tabulka i meze byly
ověřené na vymyšlených výsledcích se známou odpovědí.

**Výchozí stav (převzatá rodina `m35`, nic se neměnilo):** nejmenší část sama odpoví správně na 48,0 % otázek, plný
model na 56,3 %. Nejmenší část je šestina sítě.

**Dvě úrovně: nejmenší část → celek.** „Vyřídí“ = na tolik otázek odpoví malá část sama a celek se nespustí.
„Ztráta“ = o kolik bodů je celek s předáváním pod plným modelem. „Výpočet“ = kolik práce proti plnému modelu (1 =
stejně).

| Kdo rozhoduje o předání | Vyřídí malá část | Ztráta (interval) | Výpočet |
|---|---|---|---|
| předání náhodou (kontrola) | 5,2 % | 0,49 bodu | 0,97 |
| práh na odstupu dvou nejlepších možností, nic se neučí | 38,4 % | 0,58 (0,33 až 0,82) | 0,69 |
| **hlavička učená ze shody s celkem (na ní jsou meze)** | **27,8 %** | **0,35 (0,17 až 0,54)** | **0,78** |
| hlavička jen nad pěti čísly o odpovědi | 39,4 % | 0,64 (0,39 až 0,89) | 0,68 |
| hlavička jen nad stavem malé části | 5,6 % | 0,33 | 0,97 |
| hlavička učená ze správných odpovědí | 12,3 % | 0,19 | 0,91 |
| předání, které ví, kde malá část chybuje (strop) | 87,9 % | celek o 3,8 bodu **lepší** | 0,26 |

Meze:

| Mez | Vyšlo | Verdikt |
|---|---|---|
| P1: malá část vyřídí aspoň 40 % otázek při kvalitě celku | 27,8 % (s prahem bez učení 38,4 %) | **ne** |
| P2: naučená hlavička je lepší než práh bez učení | hlavička 27,8 %, práh 38,4 % | **ne** |
| P3: hlavičce stačí shoda s celkem | ze shody 27,8 %, ze správných odpovědí 12,3 % | **ano** |
| P4: výpočet nejvýš 0,75 plného modelu | 0,78 (s prahem bez učení 0,69) | **ne** |
| P5: tři úrovně šetří aspoň o 0,05 víc než dvě | tři úrovně 0,56 (malá část 17,2 %, střední 59,3 %, celek 23,5 % otázek); ztráta 72 správných odpovědí ze 7 195 (1,0007 bodu), povoleno 71 | **ne** (opraveno po oponentuře: skript rozhodoval podle čísla zaokrouhleného na 1,00) |
| P6: se 4,5 bitu na váhu nejvýš o 5 bodů menší podíl | 32,1 % proti 27,8 %; plný model ve 4,5 bitu má 54,4 % proti 56,3 %; 1 889 MB proti 6 718 MB | **ano** |
| P7: hlavička na sadě, kterou neviděla, aspoň polovina podílu | 29,4 % (ztráta 0,5 bodu) | **ano** |
| P8: podíl roste s provozem aspoň o 5 bodů | po 300 otázkách 8,2 %, po 1 000 8,8 %, po 3 000 12,9 %, po 10 000 22,2 %, po všech 35 881 27,8 % | **ano** |

Opakování a kontroly (hlavička ze shody; v závorce práh bez učení):

| Model | Vyřídí malá část | Ztráta | Výpočet |
|---|---|---|---|
| `m60` (táž rodina učená déle) | 37,1 % (37,7 %) | 0,76 | 0,70; tři úrovně 0,55 |
| `m35q` (4,5 bitu na váhu) | 32,1 % (35,1 %) | 0,64 | 0,74; tři úrovně 0,50 |
| `pair` (dva modely učené zvlášť) | 31,0 % (40,5 %) | 0,44 (práh 1,0) | 0,90 (práh 0,81) |
| běžný text po slovech (jen horní odhad) | 46,5 % slov | 0,5 | 0,62 |

Co to říká:

- **Pyramida v této podobě šetří, ale málo.** Šestina sítě vyřídí 28 až 38 % otázek s výběrem odpovědi a výpočet
  klesne na 0,69 až 0,78 plného modelu; se třemi úrovněmi a prahem bez učení na 0,55 při ztrátě 0,65 bodu (s
  naučenou hlavičkou 0,56, ale ztráta je o jednu odpověď nad povolenou). To je úspora 1,3× až 1,8×, ne řádová.
  Meze P1, P4 a P5 nevyšly. Podle předem zapsaného pravidla je tím **zavřeno, že hotová rodina s hlavičkou
  nad stavem malé části ušetří výpočet na 0,75 při 40 % vyřízených otázek**; otázka přechází na doučení celé rodiny.
- **Úzké hrdlo je rozhodnutí o předání, ne schopnost malé části.** Kdyby předání vědělo, kde malá část chybuje,
  vyřídila by 88 % otázek, výpočet by byl 0,26 (3,9× méně) a celek by byl o 3,8 bodu lepší než plný model. Mezi
  tím, co se podařilo (28 až 38 %), a stropem (88 %) je celý zisk.
- **Naučená hlavička nepřidala nic nad prostý práh** (P2). Stav malé části sám o její chybě neříká skoro nic
  (5,6 %, jako náhoda); všechno, co hlavička umí, bere z pěti čísel o odpovědi, a ta umí použít i práh bez učení.
  Hlavička se z provozu zlepšuje (8,8 % → 27,8 %), ale jen dohání to, co práh umí hned.
- **Vložení do sebe pomáhá:** stejné předání mezi dvěma modely, které nic nesdílejí, by stálo 0,87 místo 0,78;
  u dvojice modelů učených zvlášť vyšlo 0,90.
- **Hrubší váhy pyramidě nevadí** (P6): se 4,5 bitu na váhu je podíl stejný a model 3,6× menší.
- **Co z toho plyne pro další krok:** malá část musí sama umět říct „tohle nevím“. To hotová rodina neumí, protože
  ji na to nikdo neučil. Další pokus proto není lepší hlavička, ale doučení rodiny tak, aby malá část svou jistotu
  hlásila správně (signál se učí spolu se sítí), a měření proti stropu 88 %. Způsob doladění existuje pro dva
  oddělené modely a převezme se ([plán stavby](16-plan-stavby.md), E11); nové je použít ho uvnitř vložené rodiny,
  kde malá část sdílí váhy s celkem a celek se nesmí zhoršit. Že rozhodovač nad vnitřními stavy přidá proti prahu
  jen málo, vyšlo i jinde (E12).
- **Doplněno po oponentuře (1. 1. 2027), vše spočítáno z uložených odpovědí bez nového běhu** (`g7.py equal`,
  tabulka [`g7_equal.csv`](../experiments/vetev/results/g7/g7_equal.csv); opravené meze
  [`limits_opraveno.log`](../experiments/vetev/results/g7/limits_opraveno.log)). Práh se nastaví na ladicích
  otázkách tak, aby tam celek ztratil nejvýš povolenou ztrátu, zmrazí se a použije na zkušební otázky. V poli je:
  kolik otázek vyřídí nižší část / změřená ztráta v bodech / výpočet.

  | Způsob | povoleno 0,25 bodu | povoleno 0,5 bodu | povoleno 1 bod |
  |---|---|---|---|
  | malá část → celek, práh bez učení | 26,1 % / 0,36 / 0,79 | 38,4 % / 0,58 / 0,69 | 45,6 % / 1,06 / 0,62 |
  | malá část → celek, naučená hlavička | 22,9 % / 0,24 / 0,82 | 27,8 % / 0,35 / 0,78 | 39,8 % / 0,82 / 0,67 |
  | malá část → celek, hlavička nad pěti čísly | 25,1 % / 0,38 / 0,80 | 39,4 % / 0,64 / 0,68 | 47,4 % / 0,96 / 0,61 |
  | střední část → celek, práh bez učení | 69,9 % / 0,42 / 0,63 | 78,2 % / 0,86 / 0,58 | 100 % / 2,06 / 0,46 |
  | tři úrovně, práh bez učení | 16,6 + 50,9 % / 0,43 / 0,61 | 35,0 + 33,0 % / 0,65 / 0,55 | 26,9 + 70,9 % / 2,17 / 0,40 |
  | tři úrovně, naučená hlavička | 17,2 + 40,8 % / 0,56 / 0,66 | 17,2 + 59,3 % / 1,00 / 0,56 | 14,6 + 85,4 % / 2,10 / 0,43 |

  Co z toho plyne: (1) při stejné povolené ztrátě vyřídí práh bez učení stejně nebo víc než naučená hlavička;
  hlavička ztrácí o něco méně kvality, ale i když se srovnají při stejné změřené ztrátě, není lepší (P2 platí dál).
  (2) **Práh nastavený na ladicích otázkách na zkušebních nedrží**, když je mez volnější: při povoleném 1 bodu
  pustil střední část na všechny otázky a změřená ztráta je 2,1 bodu. Ladicích otázek je málo; práh se proto musí
  ověřovat na provozu a hlídat průběžně, ne nastavit jednou. (3) **Nejmenší patro přidává málo:** sama střední
  část s prahem dá výpočet 0,58, tři úrovně 0,55.
- **Tři různé stropy** (všechny znají správné odpovědi, skutečný rozhodovač je nezná): předání, které zachová
  každou odpověď plného modelu, nechá malé části 76,5 % otázek (výpočet 0,36, tedy 2,8× méně); předání, které
  dělá celek co nejsprávnější, 87,9 % (0,26, tedy 3,9× méně, celek o 3,8 bodu lepší); předání, které jen udrží
  správnost plného modelu, 91,7 % (0,22, tedy 4,5× méně). Ani dokonalé předání tu tedy nedá desetinásobek: na
  řádovou úsporu musí být malá část mnohem menší než šestina sítě.
- **Poznámka majitele k tomu (1. 1. 2027):** jedna odpověď sem nebo tam není podstatná; podstatná je hypotéza, že
  pyramida pomůže nejvíc u velké sítě s velmi širokým záběrem témat, a na to je tento pokus malý (šestina sítě
  proti celku, šest sad školních a obecných otázek). Co k tomu existuje: nezávislé srovnání výběru mezi hotovými
  modely na širokém provozu dalo nejvýš 31,7 % úspory při kvalitě nejlepšího modelu
  ([plán stavby](16-plan-stavby.md), C11); to jsou ale modely učené zvlášť a bez naučeného „nevím“. Změřené u nás:
  strop je ve všech šesti sadách stejný (86 až 90 % otázek), takže šíře témat tu strop nemění. Neměřené: poměr
  velikostí 10 a víc uvnitř jedné vložené rodiny a široký záběr oborů. První krok bez karty: spočítat stropy z
  cizích uložených odpovědí mnoha modelů různé velikosti na širokém provozu; potom větší vložená rodina.
- **Návrh majitele k tomu (1. 1. 2027): žebřík při nejistotě.** Než malá část řekne „nevím“ a pošle otázku výš,
  má si nejdřív dohledat (paměť, internet) a potom se zeptat „staršího bráchy“ (větší části, případně silnějšího
  cizího modelu přes API); co se dozví, uloží. „Nevím“ má dvě příčiny: chybí fakt (pomůže dohledání), nebo je úloha
  těžká na uvažování (pomůže větší část). Kolik je kterých mezi 62 až 72 % předávaných otázek, změří série G7b
  (otázka 14 plánu, díra E-9).

## 10. Série G4t: provoz do paměti, nebo do vah? (naučená podoba série G4)

Otázky 5 a 7 plánu ([README](../README.md), kap. 4). Skripty [`g4t.py`](../gpu/g4t.py), [`run4t.sh`](../gpu/run4t.sh).
Návrh a meze zapsány 1. 1. 2027 před prvním během na kartě. (V dřívějším textu se této sérii říkalo G4b; jméno se
změnilo, aby se nepletlo se strojem `adn-g4b` série G4.)

**Tvar (pravidlo 12 plánu):** série G4 měřila paměť přidanou k hotovému modelu. Tady se malý model **učí**: jednou
číst paměť, podruhé se stejný provoz učí rovnou do vah.

### Co je převzaté a co nové

- **Převzato, neměří se znovu** ([plán stavby](16-plan-stavby.md), D16 až D20): paměť dřívějších otázek s odpověďmi
  silnějšího modelu před otázkou; brána podle blízkosti nejbližšího záznamu; učení malého modelu na odpovědích
  velkého; čtenář učený na to, co paměť vrací; doučení malými přídavnými maticemi (LoRA).
- **Nové, měří se:**
  1. Křivka přes velikost provozu u otevřených otázek s **naučeným** čtenářem do 4 mld. vah (díra D-3).
  2. **Paměť proti vahám na jednom proudu** (díra D-9): tytéž otázky a tytéž odpovědi velkého modelu jednou
     v paměti, kterou se malý model naučil číst, jednou naučené do jeho vah.
  3. Totéž u studenta se třemi hodnotami váhy (díra D-2).

### Jak je to postavené

- **Proudy, zkušební otázky a otázky pro bránu** jsou stejné jako v sérii G4 (dotazy z vyhledávače; kvízové otázky),
  ve stejném pořadí. **Provoz** je prvních 10 000 otázek každého proudu. Při velikosti N (1 000, 3 000, 10 000)
  systém viděl prvních N otázek, každou s odpovědí většího modelu (neupravený Qwen3 se 14,8 mld. vah). Odpovědi se
  nekontrolují: to je to, co běžící systém má.
- **Čtenář** (`read`): student se učí na těch N otázkách obou proudů; každou dostane se třemi nejbližšími otázkami,
  které přišly **před ní**, a s jejich odpověďmi, a má napsat odpověď většího modelu. Ptáme se ho s pamětí N otázek.
- **Do vah** (`weights`): stejné otázky a odpovědi, paměť se neukazuje. Ptáme se ho bez paměti.
- Každý doučený student dostane zkušební otázky i obráceně (čtenář bez paměti; student „do vah“ s pamětí). Čtenář
  navíc s náhodnými záznamy a se správnými odpověďmi v záznamech (strop: nejlepší možný zdroj odpovědí).
- **Studenti:** neupravený Qwen3 s 1,7 mld. vah (na něm jsou meze; všechny tři velikosti provozu) a veřejný model
  se třemi hodnotami váhy se 4 mld. vah (1 068 MB; jen největší velikost). Základ modelu se nemění, učí se jen
  přídavné matice; tři průchody provozem, po každém se změří otázky pro bránu (křivka učení).
- **Brána** jako v G4: malý model si otázku vezme, když je nejbližší záznam dost blízko; práh se volí na otázkách
  pro bránu tak, aby na otázkách, které si vezme, byl stejně dobrý jako větší model (rezerva 2 body).
- Správně = správná odpověď stojí v prvním řádku odpovědi. Intervaly losováním otázek znovu.

### Meze určené předem

Student Qwen3 s 1,7 mld. vah, provoz 10 000 otázek. Mez platí, když vyjde na obou proudech.

| | Tvrzení | Mez |
|---|---|---|
| T1 | Naučený čtenář využije paměť líp než nenaučený. | se stejnou pamětí aspoň o 5 bodů víc správných odpovědí (dolní mez intervalu nad nulou). Totéž se měří u studenta se třemi hodnotami váhy. |
| T2 | Stejný provoz je cennější v paměti s naučeným čtenářem než ve vahách. | čtenář s pamětí má aspoň o 3 body víc než student „do vah“ bez paměti (dolní mez intervalu nad nulou) |
| T3 | Odpovědi čtenáře se s provozem zlepšují. | při 10 000 otázkách aspoň o 4 body víc než při 1 000 (dolní mez intervalu nad nulou) |
| T4 | Naučený čtenář převezme část provozu při kvalitě většího modelu. | vezme si aspoň 15 % zkušebních otázek a celek není horší než větší model sám o víc než 2,5 bodu (dolní mez intervalu) |
| T5 | Čtenář opravdu čte. | s náhodnými záznamy má aspoň o 3 body míň než s nejbližšími, a nejvýš o 2 body míň než bez paměti |

K pozorování bez meze: čtenář proti studentovi „do vah“, když mají oba paměť; kolik by přidaly správné odpovědi
v záznamech; křivka učení po průchodech.

**Dodatek po oponentuře (1. 1. 2027, před prvním během; meze T1 až T5 se nemění, jen se zpřesňuje výklad a přidává
měření):**

- **T2, když nevyjde:** znamená to jen, že se přínos paměti proti vahám nepodařilo prokázat. Že jsou obě cesty
  stejně dobré, by se smělo říct až s předem danou mezí rovnosti; ta tu není, takže se to neřekne.
- **T3 se počítá u zmrazeného čtenáře:** čtenář se doučí jednou a pak se mu jen zvětšuje paměť (1 000 → 10 000
  otázek). Zlepšení pak jde na vrub paměti, ne dalšímu učení.
- **T4a (přísnější, vedle T4):** celek nesmí být horší než větší model o víc než 1 bod (dolní mez intervalu); k tomu
  se uvede křivka „kolik otázek převzal“ proti „kolik kvality to stálo“.
- **T5a (těžší zkouška čtení):** k otázce se podají záznamy otázek velmi podobných, jejichž odpověď je věrohodná, ale
  pro tuto otázku špatná. Čtenář, který jen opisuje nejbližší záznam, tu spadne pod odpovědi bez paměti; čtenář,
  který čte, ne. Bez meze, k pozorování.
- **Hlavní tabulka** má šest řádků: bez paměti a bez doučení; nenaučený čtenář s pamětí; doučení do vah bez paměti;
  naučený čtenář s pamětí; doučení do vah a k tomu paměť; naučený čtenář s pamětí jen ověřených odpovědí.
- **Proud s ověřenými odpověďmi:** vedle proudu s odpověďmi většího modelu (i s jeho chybami) se měří proud, kde
  jsou v paměti správné odpovědi. Rozdíl říká, kolik bere chybující učitel.
- **Skutečná spotřeba:** u každé podoby uložená velikost (model, přídavné matice, paměť), špičková paměť karty při
  odpovídání a při učení, odpovědi za sekundu.

Když T2 nevyjde (váhy jsou stejně dobré nebo lepší), platí pro tuto konfiguraci (10 000 otázek provozu, student
1,7 mld. vah, přídavné matice), že provoz jde stejně dobře učit rovnou do vah, a paměť má cenu jen tím, že roste bez
učení a nic nepřemazává. Když nevyjde T1, je naučené čtení paměti otázek v této konfiguraci zavřené.

### Co série říct může a co ne

- Může říct, kam se vyplatí provoz ukládat a kolik provozu malý model po doučení převezme.
- Větší model má na dotazech z vyhledávače správně jen asi 27 %. Student se učí i jeho chyby; „kvalita celku“ se
  proto měří proti většímu modelu, ne proti pravdě.
- Provoz 10 000 otázek je krátký. Dlouhý provoz (díra D-5) a opakovaný převod do vah po kolech (díra D-4) tahle
  série neměří.
- Student „do vah“ se učí na otázkách, ne na textech; co by dalo učení na encyklopedii, se tu neměří.

### Výsledky

Série zatím neběžela. Skript je vyzkoušený na procesoru v malém od začátku do konce (nejmenší Qwen jako větší
model i student, 120 otázek provozu, 10 zkušebních: data, odpovědi většího modelu, základ, doučení „číst paměť“
i „do vah“ ve dvou velikostech, tabulka a meze). Ztráta při učení klesá a doučené modely píšou smysluplné krátké
odpovědi; čísla z takhle malé zkoušky nic neříkají.

**Průběžně, 1. 1. 2027 22:30 UTC (oba stroje běží od 21:15; meze se hodnotí až z úplné tabulky).** Číslo je podíl
správných odpovědí na zkušebních otázkách; „otázky“ jsou otázky z vyhledávače, „kvíz“ kvízové otázky. Data: větev
`claude/adn-g4-karta`, složky `results/g4t/a` a `b`.

| student | otázky: bez paměti / s pamětí 1 000 / 3 000 / 10 000 záznamů / se správným odstavcem | kvíz: totéž |
|---|---|---|
| Qwen3 s 1,7 mld. vah, neupravený | 10,3 / 10,8 / 11,2 / 13,9 / 20,8 % | 21,0 / 22,9 / 23,7 / 26,2 / 27,2 % |
| se třemi hodnotami váhy a 4 mld. vah, neupravený | 13,6 / 12,8 / 13,8 / 15,4 / 21,7 % | 24,9 / 25,9 / 26,4 / 28,9 / 30,4 % |

První doučení, nejmenší velikost provozu (1 000 otázek), student s 1,7 mld. vah:

| | otázky | kvíz |
|---|---|---|
| doučený číst paměť, s pamětí | 12,2 % | 26,4 % |
| doučený číst paměť, bez paměti | 10,8 % | 25,5 % |
| provoz doučený do vah, bez paměti | 11,2 % | 25,9 % |
| provoz doučený do vah, s pamětí | 12,0 % | 26,5 % |

- Při 1 000 otázkách provozu jsou obě cesty zatím stejné (rozdíl do 1 bodu). Meze T1 až T3 se čtou při větším
  provozu; velikosti 3 000 a 10 000 běží.
- Náhodné záznamy v paměti neupravenému studentovi nepomáhají (9,3 proti 10,3 % bez paměti); zisk s pamětí je
  tedy z obsahu záznamů, ne z delšího zadání.

Druhá velikost provozu (3 000 otázek), stejný student (doplněno 1. 1. 2027, 23:30 UTC; průběžné):

| | otázky | kvíz |
|---|---|---|
| doučený číst paměť, s pamětí | 12,6 % | 27,4 % |
| doučený číst paměť, bez paměti | 12,3 % | 25,4 % |
| doučený číst paměť, s náhodnými záznamy | 12,0 % | 25,1 % |
| doučený číst paměť, se správným záznamem podstrčeným | 14,2 % | 27,6 % |
| provoz doučený do vah, bez paměti | 12,6 % | 25,7 % |
| provoz doučený do vah, s pamětí | 13,3 % | 27,2 % |

- Při 3 000 otázkách jsou obě cesty u otázek stejné (12,6 a 12,6 %); u kvízu je čtení z paměti o 1,7 bodu výš
  (27,4 proti 25,7 %). Většinu zisku proti neupravenému studentovi (10,3 a 21,0 % bez paměti) dává samo doučení.
- Paměť přidaná k provozu naučenému do vah pomáhá o 0,7 a 1,5 bodu. Obě cesty se tedy nevylučují.
- Rozhodne největší velikost (10 000 otázek), běží na obou strojích.

Největší velikost provozu (10 000 otázek), stejný student, zatím jen čtenář (doplněno 2. 1. 2027, 00:25 UTC;
průběžné, intervaly a meze až z úplné tabulky; student „do vah“ se učí, konec kolem 01:30 UTC):

| | otázky | kvíz |
|---|---|---|
| neupravený, bez paměti | 10,3 % | 21,0 % |
| neupravený, s pamětí 10 000 záznamů | 13,9 % | 26,2 % |
| doučený číst paměť, s pamětí | 15,4 % | 31,1 % |
| doučený číst paměť, bez paměti | 13,2 % | 27,3 % |
| doučený číst paměť, s náhodnými záznamy | 13,2 % | 27,1 % |
| doučený číst paměť, se správným záznamem podstrčeným | 17,9 % | 32,1 % |

- Křivka učení čtenáře po průchodech (otázky pro bránu): 15,3 → 17,1 % u otázek, 33,6 → 33,2 % u kvízu.
- **T1 (naučený čtenář proti nenaučenému se stejnou pamětí, mez +5 bodů na obou proudech):** +1,5 bodu u otázek,
  +4,9 bodu u kvízu. Průběžně pod mezí.
- **T3 (s provozem se zlepšuje; mez +4 body mezi 1 000 a 10 000):** 12,2 → 12,6 → 15,4 % u otázek (+3,2),
  26,4 → 27,4 → 31,1 % u kvízu (+4,7). Pozor: tady se s provozem měnil i čtenář; mez se podle dodatku čte
  u zmrazeného čtenáře, to dá úplná tabulka.
- **T5 (čtenář opravdu čte):** s náhodnými záznamy spadne na úroveň „bez paměti“ (13,2 a 27,1 %), tedy o 2,2
  a 4,0 bodu pod nejbližší záznamy; mez chce 3 body na obou proudech. U otázek těsně pod.
- Co z toho plyne už teď: paměť přidá naučenému čtenáři 2,2 a 3,8 bodu a zavře tím 47 % a 79 % mezery ke stropu
  (správný záznam: 17,9 a 32,1 %). Větší díl zisku proti neupravenému studentovi ale pořád dává samo doučení
  (10,3 → 13,2 % a 21,0 → 27,3 % bez paměti): doučení na provozu ukládá znalosti i do přídavných vah.

Druhý student, veřejný model se třemi hodnotami váhy a 4 mld. vah, doučený číst paměť (00:33 UTC; průběžné):

| | otázky | kvíz |
|---|---|---|
| neupravený, bez paměti | 13,6 % | 24,9 % |
| neupravený, s pamětí 10 000 záznamů | 15,4 % | 28,9 % |
| doučený číst paměť, s pamětí | 16,4 % | 31,5 % |
| doučený číst paměť, bez paměti | 14,3 % | 28,0 % |
| doučený číst paměť, s náhodnými záznamy | 14,3 % | 28,3 % |
| doučený číst paměť, se správným záznamem podstrčeným | 18,5 % | 32,2 % |

- Stejný obraz jako u menšího studenta: paměť přidá naučenému čtenáři 2,1 a 3,5 bodu, naučený čtenář je proti
  nenaučenému se stejnou pamětí výš o 1,0 a 2,6 bodu (mez T1 se u tohoto studenta jen měří). Křivka učení po
  průchodech: 17,2 → 16,8 % u otázek, 33,5 → 34,1 % u kvízu (rovná).

#### Pohled na díru E-20: „vím / nevím“ podle toho, jestli odpověď potvrdí paměť (meze zapsané 2. 1. 2027 v 00:51 UTC, před výpočtem)

Série G13 ukázala, že vlastní pocit hotového modelu dává pyramidě podle velikosti jen 1,35× až 1,4× ze stropu
3,1×. Rešerše (dokument 16, E26, E27, díra E-20) nenašla předání podle toho, jestli odpověď potvrdí paměť. Na
uložených odpovědích série G4t se to dá spočítat hned, bez karty (skript
[`memgate.py`](../experiments/vetev/memgate.py)).

- **Malé patro:** student s 1,7 mld. vah doučený číst paměť, s pamětí 10 000 záznamů. **Vrchol:** neupravený
  model se 14,8 mld. vah. Oba proudy; prahy se volí na otázkách pro bránu, čte se na zkušebních.
- **Znamení, podle kterého si patro otázku nechá:**
  (a) blízkost nejbližšího záznamu (známé, série G4);
  (b) potvrzení pamětí: studentova odpověď se shoduje s odpovědí aspoň jednoho ze tří předložených záznamů (nové);
  (c) stálost: student odpoví stejně s pamětí i bez ní (známá rodina: shoda více odpovědí);
  (d) potvrzení a blízkost dohromady (potvrzující záznam je blíž než práh).
- **Co chybí a vím o tom:** vlastní jistota studenta se v G4t neukládala, takže přímé srovnání „pocit proti
  paměti“ na stejných otázkách není; srovnává se s čísly z G13 (jistota třídí na 0,64 až 0,80 podle velikosti
  patra). Paměť tu drží **neověřené odpovědi většího modelu na podobné otázky**, ne ověřená fakta.

| | Tvrzení | Mez |
|---|---|---|
| E1 | Potvrzení pamětí pozná, kdy má patro pravdu. | nejlepší z (b), (d) třídí studentovy správné odpovědi od špatných aspoň na 0,80 v obou proudech |
| E2 | Je to víc než pouhá blízkost. | o aspoň 0,05 lépe než (a) v obou proudech |
| E3 | Pyramida z toho má úsporu. | student → vrchol s nejlepším znamením ušetří při ztrátě nejvýš 1 bod správných odpovědí aspoň 1,5× výpočtu v obou proudech (počítáno vahami: 1,72 a 14,77 mld.; student počítá vždy) |

Když E1 nevyjde, zavírá se jen tato konfigurace: paměť 10 000 neověřených odpovědí na podobné otázky, student
1,7 mld. vah, otázky s volnou odpovědí. Paměť ověřených faktů, do které otázka opravdu míří, tím zavřená není.

**Výsledek (00:53 UTC; 2 000 zkušebních otázek na proud, prahy z 1 000 otázek pro bránu).** „Třídí“ = jak dobře
znamení odliší studentovy správné odpovědi od špatných (0,5 = náhoda, 1 = dokonale). „Úspora“ = kolikrát méně
výpočtu než samotný vrchol; pod 1× znamená dráž.

| znamení | otázky: třídí | otázky: nechá si / ztratí / úspora | kvíz: třídí | kvíz: nechá si / ztratí / úspora |
|---|---|---|---|---|
| (a) blízkost nejbližšího záznamu | 0,590 | 22,7 % / 1,75 bodu / 1,12× | 0,632 | 7,6 % / 0,55 / 0,96× |
| (b) potvrzení pamětí | 0,572 | žádný práh neudrží ztrátu / 0,90× | 0,569 | žádný práh / 0,90× |
| (c) stejná odpověď s pamětí i bez | 0,625 | žádný práh / 0,90× | 0,647 | žádný práh / 0,90× |
| (d) potvrzení a blízkost | 0,584 | 26,0 % / 1,95 / 1,17× | 0,576 | 11,5 % / 1,45 / 1,00× |
| strop (patro si nechá, co má správně nebo co vrchol nemá) | | 85,1 % / zisk 2,05 / 3,77× | | 74,2 % / zisk 2,90 / 2,67× |

Student na těchto otázkách: 14,9 % a 30,6 % správně, vrchol 27,8 % a 53,6 %. Paměť studentovu odpověď potvrdí
u 28,2 % a 19,9 % otázek; z potvrzených má student správně 21,5 % a 45,5 %, ze zbylých 12,4 % a 27,0 %.
Druhý student (tři hodnoty váhy, 4 mld. vah) vychází stejně: potvrzení třídí na 0,55 a 0,58, nejlepší úspora
1,00×.

| mez | výsledek | vyšla |
|---|---|---|
| E1: potvrzení pamětí třídí aspoň na 0,80 | 0,58 a 0,58 | **ne** |
| E2: o 0,05 lépe než blízkost | blízkost 0,59 a 0,63, potvrzení horší | **ne** |
| E3: úspora aspoň 1,5× při ztrátě do 1 bodu | nejvýš 1,17× (a ztráta 1,95 bodu) a 1,00× | **ne** |

*Co to říká prostě:* když paměť drží **odpovědi většího modelu na podobné otázky**, její potvrzení skoro nic
neznamená. Podobná otázka není stejná otázka: student opíše odpověď souseda a ta k jeho otázce nepatří. Potvrzená
odpověď je správná 1,7× častěji než nepotvrzená, ale pořád jen ve 21 % a 45 % případů; na předání to nestačí.
Strop je přitom vysoko (2,7× až 3,8×).

*Co se zavírá (konfigurace):* předání podle potvrzení pamětí u **hotového studenta 1,7 mld. (a 4 mld.) vah
doučeného číst paměť, paměť 10 000 neověřených odpovědí modelu se 14,8 mld. vah na jiné otázky téhož proudu,
otázky s volnou odpovědí, tři předložené záznamy**. *Co zavřené není:* paměť, která drží přímo potřebný fakt
(encyklopedie s odstavci jako v sérii G1; svět pravidel, kde záznam je přesně ten fakt, ze kterého se odvozuje);
paměť o řád až dva větší (pokrytí otázek roste s provozem); síť učená od začátku s vrstvami jistoty.

*Co z toho plyne pro stavbu:* (1) znamení z paměti je jen tak dobré, jak dobře paměť pokrývá potřebný fakt;
učicí program proto měří **pokrytí** (u jakého podílu otázek paměť drží fakt, ze kterého odpověď plyne) a bránu
staví až nad ním. (2) Druhá vlna G14 se měří ve světě pravidel, kde pokrytí nastavujeme sami (díl bez záznamu
předá výš), a na skutečných otázkách s pamětí odstavců (jako G1), ne s pamětí podobných otázek. (3) Vlastní
jistotu studenta je třeba u každého příštího běhu ukládat ke každé odpovědi, aby šlo znamení srovnat přímo.

#### Konečný výsledek části a: student s 1,7 mld. vah (2. 1. 2027, 00:58 UTC; závěr platí až po kontrole oponenta)

Série doběhla (212 minut), stroj je smazaný. Data: větev `claude/adn-g4-karta`, commit `73b994a3`, složka
`adn/experiments/vetev/results/g4t/a`. Meze jsem z uložených odpovědí přepočítal na svém stroji (`g4t.py limits`)
a vyšly do posledního čísla stejně jako na kartě. Číslo je podíl správných odpovědí na 2 000 zkušebních otázkách
proudu; v závorce rozpětí, ve kterém s 95% jistotou leží. Provoz je 10 000 otázek s odpověďmi většího modelu.

| podoba studenta (Qwen3, 1,7 mld. vah) | otázky z vyhledávače | kvíz |
|---|---|---|
| neupravený, bez paměti | 10,5 % (9,2 až 11,9) | 20,8 % (19,0 až 22,5) |
| neupravený, s pamětí | 13,2 % (11,8 až 14,7) | 25,7 % (23,7 až 27,6) |
| doučený „do vah“, bez paměti | 13,5 % (12,0 až 15,0) | 27,3 % (25,4 až 29,3) |
| **doučený číst paměť, s pamětí** | **15,0 %** (13,4 až 16,6) | **30,7 %** (28,7 až 32,7) |
| doučený „do vah“ a k tomu paměť | 14,2 % (12,7 až 15,7) | 30,1 % (28,1 až 32,1) |
| doučený číst paměť, bez paměti | 13,2 % | 27,2 % |
| doučený číst paměť, s náhodnými záznamy | 13,0 % | 26,9 % |
| doučený číst paměť, v záznamech správné odpovědi | 18,0 % | 31,6 % |
| větší model sám (neupravený, 14,8 mld. vah) | 27,8 % | 53,6 % |

| mez | otázky z vyhledávače | kvíz | vyšla (musí na obou proudech) |
|---|---|---|---|
| T1: naučený čtenář o 5 bodů nad nenaučeným se stejnou pamětí | +1,8 (0,6 až 3,0) | +5,0 (3,5 až 6,7) | **ne** |
| T2: čtenář s pamětí o 3 body nad studentem „do vah“ bez paměti | +1,45 (0,4 až 2,5) | +3,35 (2,0 až 4,7) | **ne** |
| T3: při 10 000 otázkách provozu o 4 body víc než při 1 000 | +2,55 (1,4 až 3,9) | +4,2 (2,5 až 6,0) | **ne** |
| T4: převezme aspoň 15 % otázek při kvalitě většího modelu | 0 % | 0 % | **ne** |
| T5: náhodné záznamy o 3 body horší než nejbližší, a neškodí | 1,95 a −0,15 | 3,75 a −0,25 | **ne** |

Na kvízu vyšly čtyři meze z pěti, na otázkách z vyhledávače žádná. Mez platí jen tehdy, když vyjde na obou
proudech, takže **nevyšla žádná**. T3 je navíc měřená u čtenářů doučených zvlášť pro každou velikost provozu;
podoba se zmrazeným čtenářem z dodatku se neměřila (skript ji neuměl), a protože ani takhle mez nevyšla, závěr to
nemění. Zkoušky T4a a T5a z dodatku se neměřily.

*Co to říká prostě:*

- **Provoz od většího modelu malého studenta zvedne, ale ne k většímu modelu.** Z 10,5 na 15,0 % a z 20,8 na
  30,7 %; větší model má 27,8 a 53,6 %. Deset tisíc odpovědí zavře čtvrtinu až třetinu mezery.
- **Paměť vychází o kousek líp než váhy, ale pod mezí.** Čtenář s pamětí je o 1,45 a 3,35 bodu nad studentem,
  který se týž provoz naučil do vah; oba rozdíly jsou nad nulou, mez 3 body splnil jen kvíz. Přínos paměti proti
  vahám se tedy v této podobě **nepodařilo prokázat**; že jsou obě cesty stejné, se říct nesmí (mez rovnosti
  předem daná nebyla).
- **Obě cesty se dají spojit:** student doučený do vah umí paměť číst skoro stejně (14,2 a 30,1 %).
- **Velký díl zisku dělá samo doučení,** i bez paměti (10,5 → 13,2 až 13,5 %; 20,8 → 27,2 až 27,3 %): student se
  naučí odpovídat krátce a věcně jako větší model. Paměť k tomu u naučeného čtenáře přidá 1,8 a 3,5 bodu.
- **Desetkrát víc provozu přidá 2,5 až 4 body.** (Opraveno 01:16 UTC: původní dovětek „bylo by třeba provozu
  o mnoho řádů víc“ neplatí, viz pohled na pokrytí níže: pokrytí roste asi dvakrát na každé ztrojnásobení provozu.)
- **Čtenář se přeučuje:** na otázkách pro bránu je nejlepší po druhém průchodu (17,1 a 33,2 %), po třetím klesá
  (16,2 a 31,9 %).
- **Po doučení už žádná brána nenajde práh,** při kterém by student na převzatých otázkách stačil většímu modelu
  (T4: 0 %). Neupravený student s pamětí si takhle vezme 21 % otázek z vyhledávače.

*Co se zavírá (konfigurace):* naučené čtení **paměti podobných otázek** jako cesta, jak z provozu dohnat větší
model, u **hotového studenta Qwen3 s 1,7 mld. vah, doučení malými přídavnými maticemi (17 milionů čísel), 10 000
otázek provozu s neověřenými odpověďmi neupraveného modelu se 14,8 mld. vah, otázky s volnou odpovědí, tři
záznamy v zadání**. *Co zavřené není:* paměť ověřených faktů a odstavců (série G1: 31,6 → 57 až 58 %, tedy
+26 bodů, proti +4,5 tady); provoz, ve kterém se úlohy opakují (tisíce agentů na podobné práci); síť učená
s pamětí od začátku; delší provoz a převod do vah po kolech (díry D-4, D-5).

*Co z toho plyne pro stavbu a učení (zapsáno do předpisu U19, U23 a do plánu):*

1. **Do paměti se z provozu ukládají hlavně ověřené podklady** (odstavec, výpočet, zdroj), ne jen dvojice
   otázka → odpověď. Dvojice slouží jako rychlá paměť pro opakované úlohy.
2. **Obojí, ne buď, anebo:** provoz jde hned do paměti (nic nepřemazává, roste bez učení) a mimo provoz se
   z něj malé přídavné matice doučí; student doučený do vah paměť dál čte.
3. **Učení čtenáře se zastavuje podle otázek pro bránu** (tady po druhém průchodu), ne po pevném počtu průchodů.
4. **Předání většímu modelu zůstává nutné;** samotná paměť podobných otázek ho nenahradí (shodně se sérií G4).

#### Kde paměť pomohla a kde ne (pohled bez mezí, 2. 1. 2027 01:16 UTC; dodatečné dělení, čeká na oponenta)

Po výsledku jsem zkušební otázky rozdělil na dvě skupiny podle toho, jestli paměť odpověď vůbec obsahuje:
**pokrytá** je otázka, u které je v některém ze tří podaných záznamů odpověď většího modelu, která je správnou
odpovědí i na tuto otázku. Dělení nezávisí na odpovědích studenta. Skript `experiments/vetev/memgate.py cover`,
data části a, provoz 10 000 otázek. Číslo je podíl správných odpovědí studenta (Qwen3, 1,7 mld. vah).

| podoba studenta | otázky z vyhledávače: pokryté (8,6 % otázek) / ostatní | kvíz: pokryté (12,8 %) / ostatní |
|---|---|---|
| neupravený, bez paměti | 33,9 / 8,3 % | 37,6 / 18,3 % |
| neupravený, s pamětí | **76,6** / 7,2 % | **72,5** / 18,8 % |
| doučený číst paměť, s pamětí | 74,9 / 9,3 % | 73,3 / 24,4 % |
| doučený číst paměť, bez paměti | 53,2 / 9,4 % | 55,3 / 23,0 % |
| doučený „do vah“, bez paměti | 58,5 / 9,3 % | 59,2 / 22,6 % |
| doučený „do vah“, s pamětí | 75,4 / 8,5 % | 76,9 / 23,2 % |

Pokrytí roste s provozem: při 1 000 / 3 000 / 10 000 otázkách je pokryto 2,5 / 4,5 / 8,6 % otázek z vyhledávače
a 4,0 / 6,6 / 12,8 % kvízových. Na každé ztrojnásobení provozu tedy pokrytí roste asi 1,8× až 1,9×.

*Co to říká prostě:*

- **Kde paměť odpověď má, zvedne malý model z 34 až 38 % na 73 až 77 %** (o 35 až 43 bodů), a to i bez jakéhokoli
  doučení. **Kde ji nemá, neudělá nic** (−1 až +1,4 bodu).
- **Doučení „číst paměť“ čtení nezlepšilo.** Na pokrytých otázkách čte neupravený student stejně dobře jako
  doučený (76,6 proti 74,9; 72,5 proti 73,3). Rozdíl z meze T1 (+1,8 a +5,0 bodu) vzniká na nepokrytých otázkách:
  doučený student tam odpovídá líp i bez paměti (naučil se odpovídat krátce a věcně).
- **U opakovaných faktů je paměť nad vahami, u tohoto studenta o 16 bodů** (75 proti 59 %). Váhy si část provozu
  zapamatují (z 34 až 38 na 59 %), paměť k tomu přidá dalších 16 až 18 bodů. To souhlasí s převzatým dílem A16
  (dohledání 87,5 % proti doučení 50 až 59 %). *Doplněno 01:36 UTC:* u druhého studenta je rozdíl menší (viz níže),
  takže „16 bodů“ neplatí obecně. Pokrytých otázek je jen 172 a 256; rozdíly pod asi 8 bodů jsou v šumu.
- **Celkové rozdíly jsou malé jen proto, že je pokryto 9 až 13 % otázek.** Průměr přes všechny otázky (+1,45
  a +3,35 bodu paměť proti vahám) je těch 16 bodů zředěných pokrytím. Meze T1 až T5 tím dál neplatí za splněné;
  mění se jen výklad, proč nevyšly: ne slabé čtení, ale malé pokrytí.
- **Ani na pokrytých otázkách student nemá 100 %:** ve čtvrtině případů správný záznam mezi třemi nepozná. Tam je
  místo pro učení „který záznam se k otázce hodí“ (předpis U31), které tahle série neučila.
- Oprava dřívější věty: z bodů (+2,5 až +4 na desetinásobek provozu) jsem usoudil, že by bylo třeba provozu
  o mnoho řádů víc. Pokrytí ale roste rychleji (asi dvakrát na ztrojnásobení); co se stane nad 10 000 otázek,
  změřené není. Známé číslo (převzato, kapitola 8): v těchto sadách má asi 30 % zkušebních otázek skoro stejnou
  otázku mezi desítkami tisíc učebních; paměť z 65 milionů otázek s odpověďmi dorovná hledání v textu (PAQ).

*Co z toho plyne pro stavbu (zapsáno do předpisu U19 a U31):*

1. **Paměť otázek a odpovědí se vyplatí přesně tolik, kolik provozu se opakuje.** Systém si proto sám měří
   **pokrytí** (u kolika příchozích otázek měl v paměti potvrzenou odpověď) a hlásí ho jako hlavní číslo učení
   z provozu. U tisíců agentů na podobné práci bude pokrytí řádově vyšší než u jednorázových otázek z vyhledávače.
2. **Čtení záznamů „otázka → odpověď“ se učit nemusí;** učit se má výběr, který záznam se hodí (U31), a brána.
3. **Opakovaná fakta nechat v paměti,** do vah převádět jen způsob odpovídání (souhlasí s U23).
4. **Paměť předvyplnit:** nečekat jen na provoz, ale naplnit ji předem pravděpodobnými otázkami z ověřených
   odstavců (známý postup PAQ, převzato).

#### Druhý student: veřejný model se třemi hodnotami váhy, 4 mld. vah (část b, konečně, 2. 1. 2027 01:36 UTC)

Série G4t je tím celá (248 minut, stroj smazán). Data: větev `claude/adn-g4-karta`, commit `4dff024e`, složka
`results/g4t/b`; mez přepočítána u mě, sedí. Student je **neupravený** veřejný model se třemi hodnotami váhy
(4 mld. vah) plus naše přídavné matice (33 milionů čísel). Pro něj byla předem daná jen mez T1. Provoz 10 000
otázek, podíl správných odpovědí na 2 000 zkušebních otázkách (otázky z vyhledávače / kvíz):

| podoba studenta | otázky | kvíz |
|---|---|---|
| neupravený, bez paměti | 13,6 % | 24,8 % |
| neupravený, s pamětí | 14,8 % | 29,0 % |
| doučený „do vah“, bez paměti | 15,7 % | 28,4 % |
| doučený číst paměť, s pamětí | 16,1 % (14,5 až 17,7) | 31,3 % (29,3 až 33,3) |
| doučený „do vah“ a k tomu paměť | 15,2 % | 30,4 % |
| doučený číst paměť, bez paměti | 14,5 % | 27,3 % |
| doučený číst paměť, v záznamech správné odpovědi | 18,5 % | 31,8 % |
| větší model sám | 27,8 % | 53,6 % |

- **Mez T1 nevyšla ani tady:** naučený čtenář je nad nenaučeným se stejnou pamětí o 1,3 bodu (0,1 až 2,6) a o
  2,3 bodu (0,7 až 4,0); mez byla 5 bodů.
- K pozorování (bez meze): čtenář s pamětí proti studentovi „do vah“ bez paměti: +0,35 a +2,85 bodu. Křivka
  čtenáře na otázkách pro bránu: 17,2 → 16,8 → 17,1 % a 33,5 → 34,1 → 32,0 % (na kvízu po druhém průchodu klesá,
  jako u prvního studenta); „do vah“: 13,8 → 16,0 → 16,0 % a 28,8 → 30,3 → 29,4 %.
- **Dělení na pokryté a ostatní otázky** (stejné jako výše; pokrytých je 172 a 256 otázek):

| podoba studenta | otázky: pokryté / ostatní | kvíz: pokryté / ostatní |
|---|---|---|
| neupravený, bez paměti | 40,4 / 11,1 % | 41,2 / 22,4 % |
| neupravený, s pamětí | 72,5 / 9,3 % | 74,1 / 22,3 % |
| doučený číst paměť, s pamětí | 70,8 / 10,9 % | 79,6 / 24,2 % |
| doučený „do vah“, bez paměti | **70,2** / 10,6 % | **66,7** / 22,8 % |
| doučený „do vah“, s pamětí | 73,1 / 9,7 % | 79,2 / 23,2 % |

*Co se tím mění proti prvnímu studentovi:*

- **Potvrzuje se:** paměť pomáhá jen na pokrytých otázkách (tam +32 bodů i bez doučení), jinde nic; doučení
  „číst paměť“ čtení nezlepšuje (70,8 a 79,6 % proti 72,5 a 74,1 % u neupraveného; rozdíly v šumu).
- **Neplatí obecně, že váhy opakovaná fakta neudrží.** Tento student s většími přídavnými maticemi si je do vah
  uložil skoro stejně dobře jako paměť u otázek z vyhledávače (70,2 proti 72,5 %) a o 7 až 13 bodů hůř u kvízu
  (66,7 proti 74 až 80 %). U prvního studenta (menší matice) to bylo 59 proti 75 %. Směr je ve všech čtyřech
  případech stejný (paměť aspoň tak dobrá jako váhy), velikost rozdílu závisí na tom, kolik čísel se doučuje.
- **Co z toho pro stavbu:** rozhodnutí „paměť, nebo váhy“ u opakovaných faktů nestojí na přesnosti, ale na
  ostatních vlastnostech: paměť je hned (bez učení), nic nepřemazává, dá se opravit a má u záznamu jistotu;
  převod do vah stojí učení a při dalším učení se může přepsat. Pořadí z předpisu (U19, U23) zůstává: hned do
  paměti, mimo provoz do malých matic.

## 11. Série G3a: šachovnice učená se sítí (váhy jako adresy do jedné tabulky čísel)

> **Po posudku oponenta, část 2 (1. 1. 2027):** co přesně je u jednopoložkové šachovnice zavřené a co ne, a dodatky
> k mezím P4 a P5 série G3b, jsou v kapitole 19.

Otázka 3 plánu ([README](../README.md), kap. 4) a díra B-7 ([plán stavby](16-plan-stavby.md)). Skripty
[`net.py`](../experiments/vetev/net.py), [`world2.py`](../experiments/vetev/world2.py),
[`run3a.sh`](../gpu/run3a.sh). Návrh a meze zapsány 1. 1. 2027 před prvním během na kartě.

**Majitelova myšlenka:** váhy sítě nejsou volná čísla. Je jedna tabulka čísel, každé číslo v ní stojí jednou, a síť
si místo vah pamatuje jen adresy do tabulky. Učí se to celé najednou, od začátku. Je to myslící síť sama (váhy), ne
paměť.

**Tvar (pravidlo 12 plánu):** šachovnice se tu **učí se sítí od prvního kroku**. Přidání tabulky k hotové síti bez
učení je zavřené dřív a sem nepatří.

### Co je převzaté a co nové

- **Převzato, neměří se znovu** ([plán stavby](16-plan-stavby.md), B11, B14, B15): síť se třemi hodnotami váhy se dá
  učit od nuly; hotový model jde převést na součty položek z tabulek při 2 bitech na váhu a doučit; jedna tabulka
  pro celý model existuje při 3 bitech, také jen jako převod; při učení rozhoduje o adrese skrytá přesná kopie váhy
  a počítá se s položkou tabulky.
- **Nové, měří se:**
  1. Tabulka učená **se sítí od prvního kroku** (nalezené práce vždy začínají hotovým modelem).
  2. **Jedna tabulka pro celou síť** při 2 bitech a 1 bitu na váhu (nalezené práce mají při 2 bitech tabulku pro
     každou matici zvlášť).
  3. **Spolu s pamětí:** bere šachovnice víc síti, která musí fakta držet ve vahách, než síti, která je dostává?
- **Pro srovnání ve stejném světě** (není to opakování cizího měření, pro tenhle svět číslo neexistuje): síť se
  třemi naučenými hodnotami váhy.

### Jak je to postavené

- Váhy každé matice se rozdělí na skupiny po 4 nebo 8 číslech. Skupina se nezapisuje čísly, ale adresou: ukazuje na
  jednu položku tabulky (položka = 4 nebo 8 čísel). Kdekoli v síti dvě skupiny ukazují na stejnou položku, je to
  číslo v paměti jen jednou.
- Síť si při učení drží skrytou přesnou kopii každé váhy. Ta rozhoduje, kam skupina ukazuje (na nejbližší položku).
  Počítá se s položkou tabulky. Učí se skryté kopie, tabulka i měřítko každého řádku matice (jedno číslo na řádek,
  aby jedna tabulka sloužila maticím s různě velkými čísly). Položky, na které nic neukazuje, se každých 2 000
  kroků přesunou tam, kde je skupin hodně.
- Hotová síť se skládá z adres, tabulky a měřítek. Do megabajtů se počítá všechno: adresy, tabulka jednou (16 bitů
  na číslo), měřítka (16 bitů na řádek) a zbytek sítě přesně.

| Podoba | Co to je | Bitů na váhu |
|---|---|---|
| `c2` | skupiny po 4 vahách, 256 položek, **jedna tabulka pro celou síť** (majitelova podoba) | 2 |
| `c2own` | totéž, ale každá matice má tabulku vlastní (jak to dělají nalezené práce) | 2 |
| `c2s` | skupiny po 8 vahách, skupina je **součet dvou položek**, z každého ze dvou seznamů po 256 jedna | 2 |
| `c1` | skupiny po 8 vahách, 256 položek, jedna tabulka | 1 |
| `t3` | každá váha je jedna ze tří naučených hodnot (známá podoba, pro srovnání) | 1,58 |
| přesná | volná čísla | 16 |

Velikosti (velký svět): přesná síť šířky 32 má 0,111 MB, šířky 48 má 0,221 MB, šířky 64 má 0,369 MB. Síť `c2`
šířky 64 má 0,057 MB, šířky 96 má 0,112 MB, šířky 128 má 0,185 MB, šířky 192 má 0,386 MB. Síť `c2` je tedy při
stejné šířce asi 7× menší než přesná (ne 8×: měřítka a drobné části sítě zůstávají přesné).

**Část 1, velký svět pravidel s pamětí** (60 000 věcí, 200 pravidel, 32 milionů otázek, tři losování; stejný svět
jako v kapitole 6). Přesné sítě jsou už změřené sérií G1b a neběží znovu. Podoby `c2`, `c1`, `t3` při šířkách
64, 80, 96, 128 a 192; podoby `c2own` a `c2s` při šířkách 64 a 96. Dohromady 57 běhů.

**Část 2, malý svět** (2 000 věcí, 20 pravidel, 6 milionů otázek, tři losování), kde má síť bez paměti čas naučit
se fakta. Přesná síť, `c2` a `c1`, šířky 24, 32, 48 a 64, s pamětí a bez paměti. Dohromady 72 krátkých běhů.

### Meze určené předem

Měří se odvození jedním krokem na dvojicích (věc, pravidlo), které síť v učení neviděla. Mez platí, když vyjde ve
všech třech losováních, pokud není řečeno jinak.

| | Tvrzení | Mez |
|---|---|---|
| K1 | Síť se šachovnicí se od začátku vůbec naučí. | `c2` šířky 128 odvodí správně aspoň 95 % (přesná síť stejné šířky má 99,9 až 100 %) |
| K2 | Při stejných megabajtech je síť se šachovnicí lepší než přesná. | `c2` šířky 96 (0,112 MB) je aspoň o 15 bodů nad přesnou sítí šířky 32 (0,111 MB; ta má 44 až 49 %), a `c2` šířky 128 (0,185 MB) aspoň o 10 bodů nad přesnou sítí šířky 48 (0,221 MB; 71 až 85 %) |
| K3 | Na stejnou schopnost stačí šachovnici aspoň 2× méně megabajtů. | nejmenší síť `c2` nebo `c1`, která odvodí 80 %, je aspoň 2× menší než nejmenší přesná síť, která odvodí 80 % (0,221 MB ve dvou losováních, 0,369 MB v jednom) |
| K4 | Šachovnice není horší než známé tři hodnoty váhy. | nejmenší síť `c2` nebo `c1`, která odvodí 80 %, není větší než nejmenší taková síť `t3`; aspoň ve dvou losováních ze tří |
| K5 | Jedna tabulka pro celou síť stačí. | `c2` není při šířkách 64 a 96 o víc než 3 body pod `c2own` |
| K6 | Součet dvou položek je lepší než jedna položka při stejných 2 bitech. | `c2s` je aspoň při jedné ze šířek 64 a 96 o 3 body nad `c2` |
| K7 | Šachovnice bere víc síti, která drží fakta ve vahách, než síti s pamětí (malý svět). | při některé šířce, kde přesná síť bez paměti zná aspoň 90 % faktů: bez paměti ztratí `c2` proti přesné síti aspoň 10 bodů (na faktech nebo na odvození) a s pamětí nejvýš 5 bodů na odvození |

K pozorování bez meze: křivky učení (učí se šachovnice pomaleji?), podoba `c1` s pamětí a bez, kolik položek
tabulky síť opravdu používá, skládání dvou pravidel.

**Dodatek po oponentuře (1. 1. 2027; první část už běžela, proto se meze K1 až K7 nemění a dodatek platí pro
další části a pro výklad):**

- **Srovnání se 4 bity je povinné, ne poznámka.** K přesné síti se dopočítá její podoba zhrubená po učení na 4 bity
  (běžný postup, převzato B4) a K2, K3 se uvedou i proti ní. Teprve to říká, co šachovnice přidává nad to, co umí
  každý.
- **Tři hodnoty váhy od začátku** (`t3`) jsou hlavní soupeř se stejným počtem bitů; K4 se čte jako „šachovnice
  proti nejlepší známé hrubé síti“, ne jen jako doplněk.
- **K6 má vadu:** `c2s` se od `c2` liší zároveň velikostí skupiny (8 proti 4 vahám) i součtem dvou položek. Do
  dalších částí se přidá podoba se stejnou skupinou (`group=4 codes=16 parts=2`, také 2 bity na váhu), aby se
  změnila jen jedna věc.
- **K7 má jedno hlavní číslo:** ztráta na odvození u neviděných dvojic při dodaných správných vlastnostech
  (`given_one_apart`, kapitola 13). „Na faktech nebo na odvození“ by dávalo dvě šance na úspěch.
- **Skutečná spotřeba:** megabajty na disku po zabalení, paměť při odpovídání, špičková paměť a čas učení. Nové
  běhy to zapisují samy (`world2.py`: `seconds`, `answers_per_second`, `peak_card_megabytes`,
  `peak_computer_megabytes`).

Co se stane podle výsledku:

- K1 nevyjde: šachovnice učená od prvního kroku je v této konfiguraci (tři vrstvy, do šířky 192, 32 milionů
  otázek, skupiny po 4, 256 položek) zavřená. Zbývá zapnout tabulku až po části učení; to je jiná konfigurace.
- K1 vyjde, K2 a K3 ne: šachovnice se naučí, ale megabajty nešetří. Zapíše se jako slepá cesta pro tuto
  konfiguraci.
- K4 nevyjde: do stavby jdou tři hodnoty váhy (převzaté) a šachovnice v tomto světě nic nepřidává.
- K5 vyjde: jedna společná tabulka je zadarmo. U malé sítě šetří i megabajty (tabulky všech matic by byly 13 až
  22 % sítě); u modelu s miliardami vah je tabulka zanedbatelná tak jako tak a zisk by byl jen v jednoduchosti.
- K7 vyjde: je to pro šachovnici totéž, co série G2 měří na hotových modelech (paměť vrací, co hrubé váhy berou),
  tentokrát u sítě učené od nuly.

### Co série říct může a co ne

- Může říct, jestli se síť s adresami do jedné tabulky naučí od nuly pravidla, která nikdy neviděla, a kolik
  megabajtů to proti přesné síti stojí nebo šetří. To je první měření majitelovy podoby v naučeném tvaru.
- Je to umělý svět a sítě do 0,4 MB. O modelu se stovkami milionů vah a o skutečném jazyce to neříká nic; to je
  další krok série G3 (skutečný model), který má smysl jen když K1 až K3 vyjdou.
- Megabajty jsou velikost uložené sítě. Rychlost výpočtu se tu neměří; výpočet s tabulkou potřebuje vlastní kód,
  jinak je stejně rychlý jako u přesné sítě.
- Srovnání při stejných megabajtech je proti přesné síti se 16 bity na váhu. Přesná síť by šla dodatečně zhrubit
  známými metodami na 4 bity s malou ztrátou (převzato, B4); proti takové síti je zisk šachovnice asi 4× menší,
  než ukáže K3. Do výsledků se to napíše vedle.

### Výsledky

**Stav 1. 1. 2027, 19:35 UTC:** první část (losování světa 0) běží na kartě A40 od 19:34 (stroj `adn-g3aw0`,
nejvýš 7 hodin). Části pro losování 1 a 2 čekají na kredit.

**Průběžně, 1. 1. 2027 21:17 UTC (losování světa 0, první hotové běhy; jedna síť od každé podoby; meze se
hodnotí až z úplných tabulek tří losování a po oponentovi).** Všechny sítě mají paměť a 32 milionů otázek. Číslo
je podíl správně odvozených odpovědí na dvojicích, které síť v učení neviděla; fakta z paměti čtou všechny na 100 %.

| síť | megabajty | odvodí správně (jeden krok) | dva kroky |
|---|---|---|---|
| šachovnice `c2` (2 bity na váhu), šířka 64 | 0,057 | 30,1 % | 14,3 % |
| šachovnice `c2`, šířka 80 | 0,082 | 31,7 % | 14,3 % |
| šachovnice `c1` (1 bit na váhu), šířka 64 | 0,036 | 16,6 % | 9,7 % |
| šachovnice `c1`, šířka 80 | 0,050 | 17,4 % | 10,8 % |
| přesná síť šířky 24 (série G1b, stejné losování) | 0,069 | 33,7 % | 6,9 % |
| přesná síť šířky 32 (série G1b) | 0,111 | 44,0 % | 10,6 % |
| přesná síť šířky 64 (série G1b) | 0,369 | 94,1 % | 13,6 % |

- **Při stejných megabajtech zatím šachovnice přesnou síť nepředčí:** `c2` šířky 64 a 80 (0,057 a 0,082 MB) má
  30 až 32 %, přesná síť šířky 24 a 32 (0,069 a 0,111 MB) 34 a 44 %.
- **Při stejné šířce je soubor 6,5× menší, ale odvozování padá** z 94,1 na 30,1 % (šířka 64).
- **Jeden bit na váhu je zřetelně horší než dva** (17 proti 31 %).
- Rozhodující šířky 96 a 128 (meze K1 a K2), tři hodnoty váhy (`t3`, mez K4), vlastní tabulka pro každou vrstvu
  (`c2own`, K5) a součet dvou položek (`c2s`, K6) ještě běží.

**Průběžně, 1. 1. 2027 22:15 UTC (losování světa 0, další tři běhy).**

| síť | megabajty | odvodí správně (jeden krok) | dva kroky |
|---|---|---|---|
| šachovnice `c2`, šířka 96 | 0,112 | 46,3 % | 15,5 % |
| tři hodnoty váhy `t3` (známá podoba), šířka 64 | 0,046 | 30,7 % | 12,8 % |
| tři hodnoty váhy `t3`, šířka 80 | 0,066 | 38,4 % | 14,8 % |
| tři hodnoty váhy `t3`, šířka 96 (doplněno 2. 1. 2027 01:00 UTC) | 0,090 | 43,6 % | 16,9 % |
| šachovnice `c2own` (každá matice vlastní tabulku), šířka 64 (doplněno 01:38 UTC) | 0,082 | 30,8 % | 13,7 % |
| přesná síť šířky 24 (pro srovnání) | 0,069 | 33,7 % | 6,9 % |
| přesná síť šířky 32 (pro srovnání) | 0,111 | 44,0 % | 10,6 % |

- **Mez K2 v losování 0 nevyšla.** Šachovnice `c2` šířky 96 má při stejných megabajtech jako přesná síť šířky 32
  o 2,3 bodu víc (46,3 proti 44,0 %); mez chtěla 15 bodů. K2 musí vyjít ve všech třech losováních, takže už
  nevyjde celá. Platí to pro tuto konfiguraci: jedna položka tabulky na skupinu 4 vah, 256 položek, 2 bity na
  váhu, tabulka od prvního kroku, tři vrstvy, 32 milionů otázek, svět pravidel s pamětí.
- **Známé tři hodnoty váhy jsou zatím na megabajt lepší než šachovnice s jednou položkou:** `t3` šířky 80 má
  38,4 % při 0,066 MB, `c2` šířky 80 má 31,7 % při 0,082 MB. Proti přesné síti podobné velikosti (šířka 24,
  0,069 MB, 33,7 %) je `t3` o 4,7 bodu lepší.
- Zbývá: `c2` šířky 128 a 192 (K1, K3), `t3` a `c1` větších šířek (K4), vlastní tabulka (K5), součet dvou
  položek (K6). O majitelově podobě „váha jako součet více políček“ rozhoduje série G3b (2 až 20 políček).
- **Losování 1 zastaveno (22:34 UTC).** Stroj `adn-g3aw1` běžel 70 minut a neměl hotový žádný běh (první vlna byla
  ve dvou třetinách). Důvod: mez K2 v losování 0 nevyšla a musela by vyjít ve všech třech, takže další dvě losování
  všech 44 běhů by stála asi 10 USD za potvrzení záporného výsledku. Místo dostala série G3b. Losování 2 je
  z fronty vyřazené. Losování 0 dojede celé; další losování se pustí jen pro podoby, které v něm vyjdou slibně.
  Meze K1 a K3 až K7 se proto zatím čtou z jednoho losování jako předběžné.
- **Doplněno 23:30 UTC:** šachovnice `c1` (jeden bit na váhu) šířky 96 má 0,066 MB a odvodí 22,8 % (dva kroky
  10,6 %). Při stejných megabajtech mají známé tři hodnoty váhy šířky 80 38,4 % a přesná síť šířky 24 33,7 %.
  Jednopoložková šachovnice s jedním bitem je tedy v této konfiguraci nejslabší ze tří.
- **Tempo:** losování 0 do pojistky 05:31 UTC celé nedoběhne (běh `t3` šířky 192 potřebuje asi 8,5 hodiny).
  Rozhodnutí ve 04:30 UTC podle zůstatku: prodlouží se jen kvůli běhům `c2s` a `c2own`; na `t3` šířky 192 se
  nečeká.
- **Doplněno 2. 1. 2027 00:05 UTC: šířka 128 (losování 0).**

  | síť | megabajty | odvodí správně (jeden krok) | dva kroky |
  |---|---|---|---|
  | šachovnice `c2`, šířka 128 | 0,185 | 62,5 % | 16,1 % |
  | šachovnice `c1` (jeden bit), šířka 128 | 0,104 | 36,0 % | 16,9 % |
  | přesná síť šířky 32 (pro srovnání) | 0,111 | 44,0 % | 10,6 % |
  | přesná síť šířky 48 (série G1b, tři losování) | 0,221 | 71 až 85 % | – |

  - **Mez K1 v losování 0 nevyšla:** `c2` šířky 128 odvodí 62,5 %, mez chtěla 95 % (přesná síť stejné šířky má
    99,9 až 100 %).
  - **Mez K2 nevyšla ani v druhé půlce:** `c2` šířky 128 (0,185 MB) má 62,5 %, přesná síť šířky 48 (0,221 MB)
    71 až 85 %. Mez chtěla o 10 bodů víc, je to o 9 až 23 bodů míň.
  - **Mez K3 už v losování 0 vyjít nemůže:** 80 % šachovnice nedosáhla do 0,185 MB; další šířka (192) má asi
    0,39 MB, což je víc než přesná síť, která 80 % dosáhne (0,221 až 0,369 MB).
  - Na megabajt je tedy `c2` zhruba stejná jako přesná síť (46,3 proti 44,0 % u 0,11 MB) a `c1` horší.
  - **Podle předem zapsaného pravidla (K1 nevyjde):** šachovnice s jednou položkou na skupinu 4 vah, 256
    položek, 2 bity na váhu, zapnutá od prvního kroku, tři vrstvy, 32 milionů otázek, svět pravidel s pamětí, je
    v této konfiguraci zavřená (jedno losování; čeká na oponenta). Zavřené není: tabulka zapnutá až po části
    učení, součet více políček (série G3b) a šachovnice uvnitř dílů pyramidy (G16).
  - **Oprava podle křivky učení (00:15 UTC).** Síť se šachovnicí se na konci ještě učila. Odvození po 8 / 16 /
    24 / 32 milionech otázek: šířka 128: 23,7 → 42,7 → 56,5 → 62,5 %; šířka 96: 20,5 → 33,6 → 41,0 → 46,3 %.
    Za poslední čtvrtinu přibylo 6,0 a 5,3 bodu. Meze K1 až K3 tedy nevyšly **při rozpočtu 32 milionů otázek**;
    kde by se síť ustálila, změřeno není. Co platí jistě: šachovnice se učí několikrát pomaleji než přesná síť
    (ta má při stejné šířce 99,9 % ve stejném rozpočtu). Do slepých cest jde jen s touto výhradou a „delší
    učení“ je zapsané mezi tím, co zavřené není. Poučení pro další série: u hrubých vah se učí po blocích do
    ustálení (série G12 a G17 to tak už mají).
  - Šachovnice `c2` šířky 192: 0,386 MB, odvodí 74,6 % (dva kroky 15,0 %). Přesná síť podobné velikosti
    (šířka 64, 0,369 MB) má 94,1 %.
  - Šachovnice `c1` (1 bit na váhu) šířky 192: 0,209 MB, odvodí 59,4 % (křivka 42,4 → 53,1 → 59,4 %, ještě roste).
    Přesná síť podobné velikosti (šířka 48, 0,221 MB) má 71 až 85 %.
  - **Doplněno 2. 1. 2027 01:47 UTC (losování 0, 32 milionů otázek):**

    | síť | megabajty | odvodí správně (jeden krok) | dva kroky |
    |---|---|---|---|
    | šachovnice `c2own` (vlastní tabulka pro každou matici), šířka 64 | 0,082 | 30,8 % | 13,7 % |
    | šachovnice `c2own`, šířka 96 | 0,136 | 41,5 % | 17,1 % |
    | šachovnice `c2s` (součet dvou položek při 2 bitech), šířka 64 | 0,063 | 21,8 % | 14,2 % |
    | tři hodnoty váhy `t3`, šířka 128 | 0,148 | 65,5 % | 13,5 % |
    | šachovnice `c2s` (součet dvou položek při 2 bitech), šířka 96 (doplněno 02:00 UTC) | 0,118 | 37,1 % | 15,4 % |

    - **Mez K5 v losování 0 vyšla: jedna tabulka pro celou síť stačí.** Společná tabulka `c2` má při šířce 64
      30,1 % proti 30,8 % u vlastních tabulek (o 0,7 bodu méně, mez dovolovala 3) a při šířce 96 46,3 % proti
      41,5 % (o 4,8 bodu víc). Soubor je přitom o 18 až 30 % menší (0,112 proti 0,136 MB; 0,057 proti 0,082 MB).
      Jedno losování, 32 milionů otázek, sítě neustálené: předběžně.
    - **Mez K6 v losování 0 nevyšla:** součet dvou položek `c2s` má při šířce 64 21,8 % a při šířce 96 37,1 %,
      jedna položka `c2` 30,1 a 46,3 % (o 8,3 a 9,2 bodu méně; mez chtěla aspoň při jedné šířce o 3 víc). Platí
      pro 32 milionů otázek a neustálené sítě. Podoba součtu v G3b je jiná (políčka z jedné společné tabulky,
      učení po blocích do ustálení), takže o ní K6 nerozhoduje; číslo 37,1 % je tam srovnáním pro mez P4.
    - **Série G3a je tím uzavřená (02:00 UTC):** stroj je smazaný, losování 0 má 19 velkých běhů. K1 až K3 a K6
      nevyšly při 32 milionech otázek (sítě se ještě učily), K5 vyšla, K4 a K7 se nečtou. Dál rozhoduje G3b.
    - **Mez K4 se v losování 0 přečíst nedá:** do šířky 128 neodvodí 80 % žádná síť `c2`, `c1` ani `t3`
      (na `t3` šířky 192 se nečeká). K pozorování: známé tři hodnoty váhy jsou na megabajt lepší než šachovnice
      s jednou položkou (65,5 % při 0,148 MB proti 62,5 % při 0,185 MB) a leží nad přesnou sítí podobné velikosti
      (přesná má 44,0 % při 0,111 MB a 71 až 85 % při 0,221 MB).
  - **Co se stane se strojem:** jakmile doběhnou `c2` a `c1` šířky 192, `t3` šířky 128 a čtyři běhy `c2own`
    a `c2s`, výsledky se stáhnou a stroj se smaže; na `t3` šířky 192 se nečeká. Malý svět téže série (mez K7:
    bere šachovnice víc síti bez paměti?) se nepouští: stejnou otázku měří série G12 s běžnými hrubými vahami,
    které jsou na megabajt lepší. K7 tedy zůstane „neměřeno“. Ušetřený kredit jde na G17, G1d a G12.

Před tím na procesoru:

- **Celý skript v malém** od zkoušky po tabulky prošel (malý svět, 0,1 milionu otázek, všech pět podob i přesná
  síť, s pamětí i bez ní, a delší běh pro mez N3b).
- **Vývojová zkouška** (malý svět: 2 000 věcí, 20 pravidel; šířka 48; 0,6 milionu otázek; jedna síť od každé
  podoby, takže jen náznak): přesná síť (0,221 MB) 57,3 % na neviděných dvojicích; šachovnice 2 bity od prvního
  kroku (0,037 MB, 6× menší) 22,6 %; šachovnice zapnutá až po čtvrtině učení 26,4 %. Při stejné šířce a krátkém
  učení se tedy síť se šachovnicí učí pomaleji; pozdější zapnutí tabulky tu nepomohlo víc než o šum. Na kartě je
  učení 50× delší a srovnává se při stejných megabajtech, ne při stejné šířce.

### Série G3b: kolik políček tabulky se sčítá do váhy (majitel, 1. 1. 2027 večer)

Majitel: „škálování, že váha je součet 2 políček, nebo 6 nebo 20, je naprosto klíčový“.

**Co to znamená v síti.** Skupina 8 sousedních vah se nezapisuje osmi čísly. Zapíše se N adresami. Každá adresa
ukazuje na jedno políčko svého seznamu; políčko je osmice čísel. Skupina vah je součet těch N políček. Víc
sčítaných políček znamená jemnější váhy a víc bitů: bity na váhu = N × bity jedné adresy / 8. Se seznamy po 16
políčkách má adresa 4 bity, takže N = 2, 4, 6, 8, 12, 20 dává 1, 2, 3, 4, 6 a 10 bitů na váhu (přesná síť má 16).

**Převzaté a nové.**

- Převzato ([plán stavby](16-plan-stavby.md), B14): součet položek z několika tabulek u hotového modelu, jedna až
  čtyři tabulky, 2 až 4 bity na váhu; každá další tabulka opravuje chybu předchozích
  ([AQLM](https://arxiv.org/abs/2401.06118)). Tam se převádí hotový model a tabulky jsou pro každou matici zvlášť.
- Nové (díra B-8): počet sčítaných políček jako osa škálování u sítě, která se s tabulkou učí od prvního kroku,
  s jednou tabulkou pro celou síť, až do 20 políček a spolu s pamětí. A měřidlo zaplnění tabulky: kolik políček a
  kolik jejich kombinací síť opravdu používá. To měřidlo potřebuje majitelovo pravidlo růstu (README, kapitola 5d).
- Hledání 1. 1. 2027 večer (jeden dotaz navíc k pěti dřívějším): učení sítě od začátku se součtem položek ze
  společné tabulky se nenašlo. Výsledek hledání uvádí práci se společnými, ale zamčenými tabulkami napříč vrstvami
  i modely ([arXiv 2502.05376](https://arxiv.org/pdf/2502.05376); práce nečtena, přiřazení odkazu neověřeno).

**Podoby** (svět pravidel s pamětí: 60 000 věcí, 200 pravidel, 32 milionů otázek, šířky 96 a 64; nejdřív
losování 0; skript [`run3b.sh`](../gpu/run3b.sh)):

| podoba | jak je skupina 8 vah složená | bity na váhu | k čemu |
|---|---|---|---|
| `s2`, `s4`, `s6`, `s8`, `s12`, `s20` | součet 2, 4, 6, 8, 12, 20 políček, každé z vlastního seznamu 16 políček | 1, 2, 3, 4, 6, 10 | škála: víc políček, jemnější váha |
| `m8`, `m16` | součet 8 políček ze seznamů po 4, nebo 16 políček ze seznamů po 2 | 2 | stejné bity jako `s4`: hodně malých seznamů, nebo málo velkých? |
| `c2s` (běží v sérii G3a) | součet 2 políček ze seznamů po 256 | 2 | opačný konec téže otázky |
| `late4`, `late2` | přesná síť převedená na 16 nebo 4 hodnoty váhy v posledních 0,05 % učení | 4, 2 | co dá převod po učení (povinné srovnání z oponentury) |

Srovnává se s přesnými sítěmi série G1b téhož losování. V losování 0 mají při šířkách 24 / 32 / 48 / 64 / 96
megabajtů 0,069 / 0,111 / 0,221 / 0,369 / 0,775 a odvodí správně 33,7 / 44,0 / 71,0 / 94,1 / 99,8 %.

**Meze určené předem (1. 1. 2027, 21:55 UTC, před prvním během).** Hlavní číslo je podíl správně odvozených
odpovědí na dvojicích, které síť v učení neviděla. Megabajty se berou změřené, včetně tabulky.

| | Co se tvrdí | Kdy to vychází |
|---|---|---|
| P1 | Škálování funguje: víc sčítaných políček dává lepší síť, až k přesné. | při šířkách 64 i 96 hlavní číslo od 2 do 20 políček neklesá (tolerance 3 body) a podoba s 20 políčky má aspoň 90 % toho, co přesná síť stejné šířky a téhož losování (v losování 0 aspoň 84,7 % a 89,8 %) |
| P2 | Při stejných megabajtech je síť se součtem políček lepší než přesná. | 8 políček při šířce 96 je aspoň o 10 bodů nad přesnou sítí šířky 48 (0,221 MB; v losování 0 má 71,0 %) a 8 políček při šířce 64 aspoň o 15 bodů nad přesnou sítí šířky 32 (0,111 MB; 44,0 %). Když změřené megabajty podoby přesáhnou megabajty srovnávané přesné sítě o víc než 10 %, mez nevychází. |
| P3 | Na stejnou schopnost stačí aspoň 2× méně megabajtů. | některá síť se součtem políček odvodí aspoň 80 % a má nejvýš polovinu megabajtů nejmenší přesné sítě, která odvodí 80 % (v losování 0 je to šířka 64, tedy nejvýš 0,184 MB) |
| P4 | Při stejných bitech rozhoduje počet políček. | při 2 bitech je nejlepší z podob `s4`, `m8`, `m16` aspoň o 5 bodů nad součtem 2 políček z 256 (`c2s`), při šířce 64 nebo 96 |
| P5 | Učení s tabulkou od začátku dá víc než převod po učení. | při 2 bitech je `s4` aspoň o 10 bodů nad `late2`, při šířce 64 nebo 96 |

Průběžně se čte losování 0; závěr platí, když mez vyjde aspoň ve dvou losováních ze tří, a až po oponentovi.

**Dodatek k mezím (zapsáno 2. 1. 2027 v 00:25 UTC; z podob se součtem políček v tu chvíli nebyl přečtený žádný
výsledek, hotové byly jen dva běhy pozdního převodu).** Původní meze P1 až P5 se nemění. Důvody dodatku: série
G3a ukázala, že síť se šachovnicí se po 32 milionech otázek ještě učí (kapitola 11), a oponent chtěl pro P5
silnějšího soupeře.

| | Tvrzení | Mez |
|---|---|---|
| P5b | Učení s tabulkou od začátku dá víc i než převod s doučením (dodatek oponenta). | při 2 bitech je `s4` aspoň o 10 bodů nad nejlepším z běhů „`late2` a potom 1 % nebo 5 % učení s tabulkou“ (plná i třetinová rychlost učení), při stejné šířce |
| P6 | Tabulka zapnutá až po části učení je lepší než od prvního kroku. | `s8h` (první polovina učení přesná síť, pak součet 8 políček) je při stejné šířce a stejném počtu otázek aspoň o 5 bodů nad `s8`; totéž se čte u `s4h` proti `s4` |
| P7 | Platnost podle ustálení (předpis učení U29). | verdikt P1 až P6 se u podoby vynese, jen když se její hlavní číslo mezi dvěma posledními bloky učení změnilo o méně než 2 body; jinak se zapíše „nedoučeno“ |

Jak se učí do ustálení: běh podle plánu (32 milionů otázek) je první blok; další bloky stejné délky začínají
z hotové sítě bloku před ním a mají vlastní plán rychlosti učení; nejvýš tři bloky. Nejdřív se takto doučí
všechny podoby první šířky (96), druhá šířka (64) přijde na řadu, až bude volné místo: jedna ustálená odpověď je
cennější než dvě neustálené.

Co je v dodatku známé a co naše: převod hotové přesné sítě na hrubé váhy s doučením (běhy `late…` s doučením
a s dalšími bloky) je **známý postup** a slouží jako soupeř. Naše jsou podoby se součtem políček (`s…`, `m…`)
a jejich zapnutí až po části učení (`s8h`, `s4h`).
K pozorování bez meze: `late4` proti `s8` (obojí 4 bity), křivky učení, měřidlo zaplnění (kolik políček a kolik
kombinací je v užívání), skládání dvou pravidel.

Co se stane podle výsledku:

- P1 a P2 nebo P3 vyjdou: počet sčítaných políček se stává nastavitelným parametrem každé vrstvy finálního modelu
  (předpis U32) a zkouší se na skutečném jazykovém modelu: doučení hotového modelu do této podoby, srovnání s B14.
- P1 vyjde, P2 a P3 ne: součet políček škáluje, ale megabajty proti přesné síti nešetří. V tomto světě zůstává
  jako jedna z podob hrubých vah; rozhodne se proti třem hodnotám váhy (K4) a převodu po učení (P5).
- P1 nevyjde: součet víc políček učený od prvního kroku je v této konfiguraci (skupiny po 8, seznamy po 16, tři
  vrstvy, šířky 64 a 96, 32 milionů otázek) zavřený. Tabulka zapnutá až po části učení zavřená není.
- P5 nevyjde: stačí přesná síť převedená po učení a tabulka učená od začátku v tomto světě nic nepřidává.

Co série říct může a co ne: je to malý umělý svět a síť o třech vrstvách. Tabulka je u takhle malé sítě
v megabajtech znát; u modelu s miliardami vah je zanedbatelná. O skutečném jazyce série neříká nic.

**Zkouška skriptu v malém na procesoru** (malý svět, 0,05 až 0,1 milionu otázek; čísla nic neříkají): prošla
1. 1. 2027 ve 22:01 UTC celá, od zkoušky přes všech deset podob po tabulku. Zkouška ovládání karet prošla
s novým dvanáctým scénářem. Série je předaná pomocné relaci ke spuštění (losování 0).

**Stav 22:36 UTC:** losování 0 běží na kartě RTX 6000 Ada se 48 GB (stroj `adn-g3bw0`, kód `a54290d9`, pojistka
vypnutí 05:34 UTC).

**Výsledky, průběžně (2. 1. 2027 00:10 UTC, losování 0, první dva běhy; obojí jsou povinná srovnání, ne
šachovnice):**

| síť | megabajty | zná fakta | odvodí správně | dva kroky |
|---|---|---|---|---|
| přesná síť šířky 96 převedená na 16 hodnot váhy (4 bity) v posledních 0,05 % učení (`late4`) | 0,205 | 99,7 % | 63,7 % | 13,6 % |
| totéž na 4 hodnoty váhy (2 bity) (`late2`) | 0,110 | 67,3 % | 11,6 % | 7,8 % |
| pro srovnání ze série G3a: šachovnice `c2` šířky 96, 2 bity od prvního kroku | 0,112 | 100 % | 46,3 % | 15,5 % |

- **Převod až po učení na 2 bity síť rozbije** (11,6 %, fakta 67 %); tabulka učená od prvního kroku při stejné
  velikosti odvodí 46,3 %. To je ve směru meze P5 (chce +10 bodů pro `s4` proti `late2`); sama mez se čte až
  s během `s4` a s dodatkem oponenta (doučení po převodu 1 % a 5 %).
- Převod na 4 bity stojí 36 bodů (z 99,9 na 63,7 %) při doučení jen 0,05 %.
- Pozor na rozpočet učení: v sérii G3a se síť se šachovnicí po 32 milionech otázek ještě učila (kapitola 11).
  U každého běhu téhle série se proto čte i křivka; podoba, která vyjde nejlíp, se před závěrem doučí do
  ustálení.

**Po restartu z nové verze (00:36 UTC; kód `caf8d7ec`, 12 běhů vedle sebe):** rozjeté běhy navázaly od uloženého
kroku, žádný od nuly, žádná chyba. První nové běhy jsou soupeř z dodatku oponenta, **převod a doučení s tabulkou
na 1 % učení** (320 tisíc otázek), šířka 96, losování 0:

| síť | megabajty | zná fakta | odvodí správně | křivka odvození během doučení |
|---|---|---|---|---|
| převod na 4 bity, bez doučení (`late4`) | 0,205 | 99,7 % | 63,7 % | |
| převod na 4 bity a 1 % doučení, plná rychlost učení | 0,205 | 100 % | 77,5 % | 58,2 → 58,4 → 70,3 → 77,5 |
| převod na 4 bity a 1 % doučení, třetinová rychlost | 0,205 | 100 % | 83,3 % | 73,2 → 74,9 → 76,5 → 83,3 |
| převod na 4 bity a 5 % doučení, plná rychlost (01:00 UTC) | 0,205 | 100 % | 87,4 % | 57,4 → 68,8 → 83,1 → 87,4 |
| převod na 2 bity, bez doučení (`late2`) | 0,110 | 67,3 % | 11,6 % | |
| převod na 2 bity a 1 % doučení, plná rychlost | 0,110 | 100 % | 16,6 % | 10,1 → 13,4 → 15,2 → 16,6 |
| převod na 2 bity a 1 % doučení, třetinová rychlost | 0,110 | 100 % | 13,8 % | 9,5 → 10,6 → 14,0 → 13,8 |
| převod na 2 bity a 5 % doučení, plná rychlost (01:05 UTC) | 0,110 | 100 % | 27,3 % | 15,0 → 20,9 → 25,6 → 27,3 |
| převod na 4 bity a 5 % doučení, třetinová rychlost (01:17 UTC) | 0,205 | 100 % | 85,8 % | 70,3 → 81,0 → 83,2 → 85,8 |
| převod na 2 bity a 5 % doučení, třetinová rychlost (01:17 UTC) | 0,110 | 100 % | 23,0 % | 17,5 → 20,1 → 22,6 → 23,0 |

- **Krátké doučení po převodu hodně vrací při 4 bitech** (63,7 → 83,3 %) a fakta vrátí i při 2 bitech (67 → 100 %),
  ale odvozování při 2 bitech skoro ne (11,6 → 16,6 %). Všechny čtyři křivky na konci ještě rostly; rozhodne
  doučení na 5 % (běží) a mez P5b se čte proti nejlepšímu z nich.
- Pro pozorování `late4` proti `s8` (obojí 4 bity) je tím laťka soupeře aspoň 87,4 % (doučení 5 %, křivka ještě
  roste). Pro mez P5b (2 bity) je laťka soupeře zatím 27,3 % (doučení 5 %, křivka také ještě roste).

**První podoba se součtem políček (01:05 UTC, losování 0, první blok 32 milionů otázek):** `s2` šířky 96, tedy
skupina 8 vah = součet 2 políček, 1 bit na váhu.

| síť | megabajty | zná fakta | odvodí správně | dva kroky | křivka odvození |
|---|---|---|---|---|---|
| součet 2 políček (`s2`), šířka 96 | 0,062 | 100 % | 22,0 % | 14,3 % | 13,4 → 18,9 → 22,3 → 22,0 |
| součet 4 políček (`s4`), šířka 96 (01:25 UTC) | 0,111 | 100 % | 34,9 % | 18,7 % | 16,1 → 26,6 → 30,6 → 34,9 |
| součet 6 políček (`s6`), šířka 96 (02:29 UTC) | 0,159 | 100 % | 32,1 % | 15,8 % | 16,1 → 24,1 → 31,3 → 32,1 |
| **součet 8 políček (`s8`), šířka 96 (03:20 UTC)** | 0,207 | 100 % | **11,3 %** | 10,4 % | 10,4 → 14,1 → 11,7 → 11,3 |
| pro srovnání: šachovnice s jedním políčkem `c2`, šířka 96 (G3a) | 0,112 | 100 % | 46,3 % | 15,5 % | |
| pro srovnání: přesná síť šířky 32 (G1b) | 0,111 | | 44,0 % | | |
| pro srovnání: tři hodnoty váhy `t3`, šířka 80 (G3a, známá podoba) | 0,066 | | 38,4 % | 14,8 % | |
| pro srovnání: přesná síť šířky 24 (G1b) | 0,069 | | 33,7 % | | |

- Na nejhrubším konci škály (1 bit na váhu) je součet 2 políček při stejných megabajtech **pod** úzkou přesnou sítí
  i pod třemi hodnotami váhy. Je to jeden bod škály po prvním bloku; mez P1 se čte až z celé řady 2 až 20 políček.
- **Měřidlo zaplnění hlásí plnou tabulku:** síť používá 100 % políček a 96,9 % všech kombinací, adresy jsou
  rozložené rovnoměrně z 91 %. To je přesně stav, při kterém má podle majitelova pravidla růstu síť říct „je mi
  to málo, přidejte políčka“. Jestli měřidlo u jemnějších podob (`s8`, `s20`) ukáže volné místo, bude použitelné
  jako signál růstu (otázka z kapitoly 5d README).
- **Doplněno 01:25 UTC, součet 4 políček (2 bity na váhu), první blok:** 34,9 % při 0,111 MB a křivka ještě roste
  (30,6 → 34,9), takže běh pokračuje druhým blokem. Zatím je nad převodem hotové sítě s doučením (27,3 %; mez P5b
  chce +10 bodů, teď +7,6) a pod přesnou sítí stejné velikosti (44,0 %) i pod šachovnicí s jedním políčkem
  (46,3 %). Škála zatím roste: 2 políčka 22,0 %, 4 políčka 34,9 %.
- **Měřidlo zaplnění se chová, jak má:** při 2 políčkách síť používá 96,9 % všech kombinací (plno), při 4
  políčkách 27,6 % (volno). Hrubá podoba tedy hlásí „plno“ a jemnější „mám místo“. To je první doklad, že se
  měřidlo dá použít jako signál růstu podle majitelova pravidla; potvrdí nebo vyvrátí to zbylé podoby.
- **Doplněno 02:29 UTC, součet 6 políček (3 bity na váhu), první blok:** 32,1 % při 0,159 MB; křivka se skoro
  zastavila (31,3 → 32,1). Šest políček tedy po prvním bloku není nad čtyřmi (34,9 % při 0,111 MB), i když má
  o 44 % víc megabajtů. Škála po prvním bloku: 2 políčka 22,0 %, 4 políčka 34,9 %, 6 políček 32,1 %; všechna tři
  čísla jsou pod přesnou sítí stejné velikosti (33,7 až asi 60 %) a hluboko pod převodem hotové sítě na 4 bity
  s doučením (87,4 % při 0,205 MB). Měřidlo zaplnění: 38,1 % kombinací v užívání (volno). Jeden blok této podoby
  trval 3 hodiny 47 minut (5 600 odpovědí za sekundu; přesná síť asi 38 000): součet šesti políček je při učení
  sedmkrát pomalejší. Mez P1 se čte až po ustálení; druhé bloky běží.
- **Doplněno 03:20 UTC, součet 8 políček (4 bity na váhu, stejné megabajty jako soupeř), první blok: 11,3 %**
  při 0,207 MB; křivka stojí těsně nad hádáním (10,4 → 14,1 → 11,7 → 11,3). Soupeř (hotová přesná síť převedená
  na 4 bity a doučená) má při stejných megabajtech 87,4 %. Škála po prvním bloku tedy neroste, ale láme se:
  2 políčka 22,0 %, 4 políčka 34,9 %, 6 políček 32,1 %, 8 políček 11,3 %. Čím delší součet, tím hůř se podoba
  učí od prvního kroku. Měřidlo zaplnění: 100 % políček, 16,4 % kombinací (volno). Blok trval 4 hodiny 40 minut.
  Verdikt mezí P1 až P7 se z jednoho bloku nedělá; poctivě ale: po prvním bloku není žádný doklad, že by součet
  políček učený od prvního kroku stačil známému postupu (doučit a potom zhrubit). Jediný bod, kde je vlastní podoba
  vpředu, je 0,11 MB: součet 4 políček 34,9 % proti převodu na 2 bity 27,3 %. Stroj je nejdražší (0,74 USD/h)
  a zůstatek nestačí na všech šest strojů do pojistek, proto se po zkopírování výsledků vypíná dřív (03:36 UTC
  zadáno pomocníkovi na 04:00); série se dočte z toho, co doběhlo, a v zápisu zůstane konfigurace (šířka 96,
  tabulka 16 políček na seznam, jedno losování, jeden blok 32 milionů otázek, zapnuto od prvního kroku). Otevřené
  zůstává zapnutí tabulky až po části učení (`s8h`, mez P6), které neběželo.
  Co je tu známé a co naše (rešerše 2. 1. 2027, plán stavby E28 a díra E-21): měřit využití tabulky je běžné;
  použít ho jako spouštěč růstu tabulky vah u sítě učené od začátku hledání nenašlo.

**Konec série G3b (2. 1. 2027, 03:58 UTC; stroj smazán kvůli zůstatku, všechno zkopírováno do
`experiments/vetev/results/g3b/w0`, nedoběhlé křivky v `partial_curves_at_stop.txt`).** Losování 0, šířka 96,
svět 60 000 věcí a 200 pravidel s pamětí, skupiny po 8 vahách, seznamy po 16 políčkách, bloky po 32 milionech
otázek. Hlavní číslo je podíl správně odvozených odpovědí.

| podoba | bity na váhu | megabajty | první blok | druhý blok (kam došel) |
|---|---|---|---|---|
| součet 2 políček (`s2`) | 1 | 0,062 | 22,0 % | 23,1 % (ve třech čtvrtinách) |
| součet 4 políček (`s4`) | 2 | 0,111 | 34,9 % | 34,6 % (v polovině; 30,7 → 30,5 → 33,8 → 34,6) |
| součet 6 políček (`s6`) | 3 | 0,159 | 32,1 % | 28,3 % (ve čtvrtině) |
| součet 8 políček (`s8`) | 4 | 0,207 | 11,3 % | jen první bod |
| součet 12 políček (`s12`) | 6 | | 15,0 % (ve třech čtvrtinách, nedoběhl) | |
| součet 20 políček (`s20`) | 10 | | 16,1 % (v polovině, nedoběhl) | |
| 8 políček ze seznamů po 4 (`m8`) / 16 ze seznamů po 2 (`m16`) | 2 | | 12,6 % / 9,4 % (ve čtvrtině) | |
| tabulka zapnutá v polovině učení, 4 políčka (`s4h`) | 2 | 0,111 | **30,7 %** (přesná síť před zapnutím 87,0 %; po zapnutí 27,8 → 30,7) | |
| tabulka zapnutá v polovině učení, 8 políček (`s8h`) | 4 | 0,207 | 51,3 % ve třech čtvrtinách (před zapnutím 87,0 %), nedoběhl | |
| **soupeř, známý postup:** hotová přesná síť převedená na 4 bity a doučená 5 % | 4 | 0,205 | 87,4 % | **90,6 %** (v polovině) |
| **soupeř:** totéž na 2 bity | 2 | 0,110 | 27,3 % | **53,3 %** (v polovině; 23,7 → 33,0 → 43,9 → 53,3, roste) |

Čtení proti mezím (P7: verdikt jen u ustálené podoby; série skončila dřív, formálně je tedy všude „nedoučeno“.
Čísla ale ukazují jedním směrem a píšeme je rovně):

- **P1 (škála 2 až 20 políček neklesá a končí u přesné sítě): nevychází.** 22,0 / 34,9 / 32,1 / 11,3 % a delší
  součty (12, 20 políček) se držely u 15 až 16 %. Čím delší součet, tím hůř se podoba od prvního kroku učí.
- **P2 a P3 (lepší než přesná síť při stejných megabajtech; 80 % při polovině megabajtů): nevychází.** Nejlepší
  vlastní podoba má 34,9 %; přesná síť stejné velikosti 44,0 %.
- **P4 (při 2 bitech rozhoduje počet políček): nečte se**, `m8` a `m16` nedoběhly; co doběhlo, je proti
  (součet 4 políček 34,9 % proti jednomu políčku z 256 v G3a 46,3 %).
- **P5 (od začátku proti převodu bez doučení): vychází** po prvním bloku (34,9 proti 11,6 %).
- **P5b (proti převodu s doučením, dodatek oponenta): nevychází.** Po prvním bloku +7,6 bodu (mez +10), a ve druhém
  bloku soupeř vyrostl na 53,3 % a roste, vlastní podoba stojí na 34,6 %.
- **P6 (tabulka zapnutá v polovině učení): nerozhodnuto, spíš ne.** U 8 políček to vypadá líp než od prvního
  kroku (51,3 % ve třech čtvrtinách proti 11,3 %), u 4 políček hůř (30,7 proti 34,9 %). Zapnutí tabulky shodí
  hotovou síť z 87 % na 28 % a návrat je pomalý.

**Závěr (platí až po oponentovi).** Váha jako součet políček **učená se sítí od prvního kroku nebo zapnutá
v polovině učení** je v této konfiguraci slepá cesta: neškáluje a při stejných megabajtech je hluboko pod známým
postupem „nejdřív doučit přesnou síť, potom zhrubit a doučit“ (90,6 % proti 11 až 51 % při 4 bitech; 53 % a roste
proti 35 % při 2 bitech). Zavřená konfigurace: šířka 96, tři vrstvy, skupiny po 8 vahách, seznamy po 16 políčkách
(i po 4 a po 2), jedna společná tabulka, součet 2 až 20 políček, 1 až 2 bloky po 32 milionech otázek, jedno
losování, učení od prvního kroku nebo od poloviny.

**Co z majitelovy myšlenky zůstává a jde do stavby.** Váha jako součet několika políček tabulky u velkých
modelů funguje, když se do té podoby **převede hotový model** (převzato, plán stavby B14: jedna až čtyři tabulky,
2 až 4 bity na váhu, každé další políčko opravuje chybu předchozích). Do finálního modelu proto šachovnice jde
touhle cestou: nejdřív učení, potom převod na součet políček a krátké doučení (předpis U32). Měřidlo zaplnění
tabulky zůstává jako signál růstu (U33). Otevřené a neměřené: převod hotové sítě právě na součet políček v našem
světě (soupeř tu byl převod na 16 a 4 hodnoty váhy) a šachovnice uvnitř dílů pyramidy (G16, rovněž cestou
„doučit, potom převést“).


### Oprava zápisu 2. 1. 2027, 08:40 UTC: která podoba šachovnice vyšla (ověřeno v surových souborech)

Majitel se zeptal, jak šachovnice dopadla, a žádal odpověď přísně podle faktů. Prošel jsem znovu soubory obou
sérií (`experiments/vetev/results/g3a/w0`, `g3b/w0`; do hlavní větve zkopírovány 2. 1. v 08:36, do té doby byly
jen ve větvi pomocné relace). Stroje: G3a 1. 1. 19:32 až 2. 1. 01:57 UTC (19 velkých běhů), G3b 1. 1. 22:34 až
2. 1. 03:59 UTC (13 dokončených běhů, další rozběhnuté nedoběhly). Stejný svět (60 000 věcí, 200 pravidel),
32 milionů otázek na běh. Běžné sítě pro srovnání: série G1b, tři losování, stejný svět a stejný počet otázek.

| Podoba | Megabajty | Odvodí | Běžná síť podobně velkého souboru |
|---|---:|---:|---|
| tabulka od prvního kroku, jedno políčko (`c2`, šířka 96) | 0,1115 | 46,3 % | 44,0 až 48,7 % (0,1107 MB) |
| totéž, šířka 128 | 0,1845 | 62,5 % | 71,0 až 84,8 % (0,22 MB) |
| totéž, šířka 192 | 0,386 | 74,6 % | 94,1 až 96,5 % (0,37 MB) |
| součet 4 políček od prvního kroku (`s4`) | 0,1105 | 34,9 % (druhý blok plochý) | 44,0 až 48,7 % |
| **tabulka 16 čísel zapnutá po naučení a další učení** (`late4`) | 0,2054 | po zapnutí 63,7 %; po 1,6 mil. otázek 87,4 %; v půli druhého bloku **90,6 % a roste** | 71,0 až 84,8 % (0,22 MB) |
| **tabulka 4 čísel zapnutá po naučení a další učení** (`late2`) | 0,1095 | 11,6 %; 27,3 %; v půli druhého bloku **53,3 % a roste** | 44,0 až 48,7 % |

**Co je v zápisu výše špatně označené:** běhy `late4` a `late2` jsem vedl jako „soupeře, známý postup“. Je to ale
podoba majitelovy šachovnice: každá váha je adresa do jedné tabulky čísel společné celé síti (16 nebo 4 čísla),
tabulka i adresy se učí dál. Ve světě je známá jako sdílení vah přes malou tabulku s doučením, takže je převzatá
a u nás potvrzená. Ostatní čísla v zápisu sedí se soubory.

**Co z toho plyne:** šachovnice vychází, když se zapne až poté, co se síť naučila s běžnými vahami; od prvního
kroku je u malé sítě stejná jako běžná síť stejně velkého souboru a u větší horší; součet políček od prvního kroku
nevychází. Slabiny kladného výsledku: běhy nedoběhly (stroj skončil), měly 48 milionů otázek proti 32 milionům
u srovnávacích sítí, jedno losování, a srovnávací sítě se také ještě učily. Stejná síť s přesnými vahami má
0,77 MB a 99,6 až 99,9 %: tabulka 16 čísel ji zmenšila 3,75× za cenu asi 9 bodů ve chvíli, kdy stroj skončil.

**Další krok:** série G3c (kap. 26): podoba zapnutá po naučení do ustálení proti běžným sítím stejně velkého
souboru a stejně dlouhého učení, a sady adres do jedné společné tabulky (viz oprava v kap. 18).

## 12. Série G7b: žebřík při nejistotě (návrh majitele)

Skript [`gpu/g7b.py`](../gpu/g7b.py). Plán: [README](../README.md), kap. 4, otázka 14. **Stav 1. 1. 2027:** skript
je napsaný, na kartě ještě neběžel; před během se vyzkouší v malém na procesoru.

### Co je převzaté a co nové

- **Převzaté jako fakt, neměří se znovu** ([plán stavby](16-plan-stavby.md)): dohledávat jen při potřebě (A8);
  nejdřív paměť, potom silnější model (D16); spočítaný začátek zadání se dá použít znovu beze změny odpovědi (C4);
  učení čtení vlastních záznamů pomáhá (A15, InstructRAG); prostý práh na jistotě je při předání těžko překonat
  (C15).
- **Nové (díra E-9):** žebřík uvnitř jedné společně učené vnořené rodiny se spočítanou cenou každé příčky; pořadí
  příček (nejdřív dohledat, nebo nejdřív předat celku); kolik předaných otázek vyřídí samo dohledání; proč malá
  část selhává (chybí jí fakt, nebo nestačí na úvahu).

### Jak je to postavené

Stejná vnořená rodina jako v sérii G7 (0,5 / 1,5 / 3 mld. vah, model `m35`). Tři sady otázek s výběrem odpovědi,
ke kterým existuje podpůrný text (SciQ, QASC, OpenBookQA). Paměť sady tvoří podpůrné texty všech jejích otázek;
u náhodné poloviny otázek se jejich vlastní záznam z paměti vyjme (fakt v paměti není). Adresa je převzatý model
e5-base-v2 a podává tři nejbližší záznamy.

Příčky: malá část sama → malá část se záznamy → celek se záznamy. Otázka skončí na první příčce, kde je odstup
dvou nejlepších možností nad prahem. Prahy se nastaví na ladicích otázkách (nejlevnější sada, při které žebřík
neztratí víc než půl bodu proti poslední příčce) a beze změny se použijí na zkušební. Do výpočtu se počítá i
adresa a porovnání se záznamy. Zapisuje se také špičková paměť karty.

### Meze určené předem

Rozhoduje se na celých počtech odpovědí, ne na zaokrouhlených procentech (poučení z chyby u P5).

| | Tvrzení | Mez |
|---|---|---|
| Z1 | Malá část, která si dohledá, je aspoň tak dobrá jako celek, který nedohledává. | správných odpovědí malé části se záznamy ≥ celku bez záznamů |
| Z2 | Žebřík nechá malé části aspoň polovinu otázek při kvalitě celku se záznamy. | první dvě příčky vyřídí aspoň 50 % otázek a ztráta proti celku se záznamy je nejvýš 1 bod |
| Z3 | Žebřík potřebuje nejvýš 0,6 výpočtu celku se záznamy. | výpočet ≤ 0,6 při ztrátě nejvýš 1 bod |
| Z4 | Dohledání vyřídí aspoň třetinu toho, co malá část sama nevyřídí. | podíl druhé příčky z otázek, které prošly první, ≥ 1/3 |
| Z5 | Nejdřív dohledat a pak předat je levnější než opačné pořadí. | výpočet ≤ 0,9× opačného pořadí při stejné povolené ztrátě |
| Z6 | Vyplatí se odpovědět bez dohledání, když si je část jistá. | žebřík ≤ 0,9× „dohledat vždy“ |
| Z7 | Paměť, ve které fakt není, nesvede. | u otázek bez vlastního záznamu je žebřík nejvýš o 1 bod pod celkem bez záznamů |
| Z8 | Většina chyb malé části je chybějící fakt. | vlastní záznam opraví aspoň 50 % chyb malé části |

### Co série říct může a co ne

- Může říct, jestli dohledání před předáním zvedne podíl otázek vyřízených malou částí nad 38 % ze série G7 a
  kolik to stojí, když se poctivě započítá adresa.
- Otázky mají výběr z možností a podpůrný text je krátký a šitý na míru. Na volném psaní a na velké paměti to
  vyjít nemusí. Učení „nevím“ při výcviku se tu neměří (malá část se nedoučuje); to je další krok.
- Hypotézu majitele o velké síti a širokém záběru témat tahle série neověří: rodina je stejná jako v G7.

## 13. Série G1c: fakta, nebo odvozování? (návrh oponenta)

> **Po posudku oponenta, část 2 (1. 1. 2027):** běhy bez paměti nebyly na konci ustálené (mez C5 nevyšla u žádného
> z devíti běhů šířky 64) a s počtem věcí se měnila i pravidla. Platí proto jen: „při stejném rozpočtu učení je
> naučit pravidla tím těžší, čím víc faktů síť drží ve vahách“. Jestli je to trvalá mez místa, rozhodne série G1d
> (kapitola 19).

Skripty [`gpu/run1c.sh`](../gpu/run1c.sh), [`experiments/vetev/world2.py`](../experiments/vetev/world2.py).
Navazuje na kapitolu 6.

### Proč

Ve světě pravidel síť s pamětí odvozuje skoro bezchybně a stejná síť bez paměti skoro vůbec. Oponent správně
namítl, že z toho neplyne, proč. Z uložených odpovědí už víme (kapitola 6), že síť bez paměti chybuje i tam, kde
fakta napsala správně (10 až 42 % místo 99,6 až 100 %). Zbývá rozhodnout mezi dvěma vysvětleními:

- **A. Fakta ve vahách berou pravidlům místo.** Pak má odvozování slábnout, čím víc faktů síť ve vahách drží, a
  víc u menší sítě.
- **B. Učit se obojí naráz je těžší** (fakta při učení přehluší pravidla). Pak má pomoci naučit fakta napřed a
  pravidla až potom, bez ohledu na počet faktů.

Důležitá okolnost: při učení síť u kroku „odvoď“ vždy vidí správné vlastnosti (učitel je podává), ať paměť má
nebo nemá. Úloha „z vlastností odvoď výsledek“ je tedy pro obě sítě stejná; liší se jen tím, co dalšího musí váhy
unést.

### Co je převzaté a co nové

- **Převzaté:** že model učený s fakty v paměti jich drží ve vahách méně (A2, LMLM); že skládání kroků se objeví
  až dlouho po naučení jednotlivých kroků (A17). Obojí se jen používá.
- **Nové (díra A-2):** jestli fakta držená ve vahách ubírají téže síti schopnost odvozovat. Nenašlo se změřené.

### Jak je to postavené

Svět pravidel jako v kapitole 6 (200 pravidel, vlastnosti 0 až 15). Mění se **počet věcí**, jejichž fakta musí
síť bez paměti držet ve vahách: 2 000, 5 000, 10 000, 20 000, 40 000, 60 000. Šířky sítě 64 a 128.

- **Síť bez paměti, dvě fáze:** nejdřív jen fakta, dokud jich neumí 99 % (nejvýš 2 000 otázek na věc); potom 48
  milionů otázek běžné směsi (fakta se ptají dál, aby bylo vidět zapomínání).
- **Síť s pamětí** (věcí 2 000, 20 000, 60 000): stejný postup; fáze faktů skončí hned, protože fakta čte.
- **Síť bez paměti, všechno od prvního kroku** (2 000 věcí): jako v kapitole 6, pro srovnání s postupem na dvě fáze.
- **Nové měření u každé sítě:** `given` = síti se místo toho, co sama napsala, podají správné vlastnosti a měří se
  jen odvození; `step2` = u dvou kroků se podá i správný první výsledek a měří se jen druhý krok.
- Každý běh zapisuje čas, odpovědi za sekundu a špičkovou paměť karty i počítače.

Jedno losování světa je asi 1,5 miliardy otázek, na kartě A40 zhruba 4 až 5 hodin.

### Meze určené předem

Hlavní číslo: `given_one_apart` = správně odvozený výsledek u dvojic (věc, pravidlo), které síť v učení neviděla,
když dostane správné vlastnosti.

| | Tvrzení | Mez |
|---|---|---|
| C1 | Rozdíl z kapitoly 6 je i v samotném odvozování, ne jen ve faktech. | při 60 000 věcech a šířce 128 má síť s pamětí `given_one_apart` aspoň o 10 bodů vyšší než síť bez paměti; aspoň ve dvou losováních ze tří |
| C2 | Čím víc faktů ve vahách, tím hůř síť odvozuje (místo). | u šířky 64 klesne `given_one_apart` sítě bez paměti mezi 2 000 věcmi a největším počtem, při kterém ještě zná aspoň 90 % faktů, aspoň o 15 bodů; u sítě s pamětí se mezi 2 000 a 60 000 věcmi změní nejvýš o 5 bodů |
| C3 | Větší síť ten pokles zmenší (je to místo, ne potíž učení). | pokles podle C2 je u šířky 128 nejvýš poloviční proti šířce 64 |
| C4 | Platnost: síť fakta opravdu drží. | do C2 a C3 se berou jen počty věcí, při kterých síť bez paměti zná po druhé fázi aspoň 90 % faktů |
| C5 | Platnost: učení doběhlo. | verdikt se vynese jen tam, kde se `given_one_apart` mezi posledními dvěma body křivky změnilo o méně než 2 body; jinak „nedoučeno“ |
| C6 | Dva kroky selhávají na řetězení, ne na druhém kroku. | síť s pamětí, šířka 128, 60 000 věcí: `step2_two_apart` aspoň 80 %; aspoň ve dvou losováních ze tří |

Co se stane podle výsledku:

- **C1 nevyjde** (při správných vlastnostech odvozují obě sítě stejně): rozdíl z kapitoly 6 byl jen ve vybavení
  faktů. Paměť pak šetří místo na fakta, ale „uvolněné místo zlepšuje uvažování“ v tomto světě neplatí, a zapíše
  se to tak.
- **C1 a C2 vyjdou, C3 vyjde:** fakta ve vahách berou pravidlům místo. To je první přímý doklad pro otázku A-2 a
  jde do předpisu učení: fakta do paměti, jádro na odvozování.
- **C1 vyjde, C2 ne** (odvozování je slabé i při 2 000 věcech, nebo neklesá): příčina je v učení, ne v místě. Pak
  rozhodne srovnání postupu na dvě fáze s učením všeho naráz a do předpisu jde pořadí učení.
- **C6 nevyjde:** druhý krok sám síť neumí ani se správným mezivýsledkem; chyba je v pravidle po pravidle, ne v
  řetězení.

### Co série říct může a co ne

- Může říct, jestli fakta ve vahách ubírají síti odvozování, a odlišit místo od potíží učení. Na jednom losování
  jen předběžně; meze C1 a C6 chtějí tři.
- Je to umělý svět se sítěmi do 1,3 MB. O jazykovém modelu to říká jen směr; tam to měří dvojice veřejných modelů
  (kapitola 6, část B) a později vlastní model učený od nuly.
- Otázka „kolik přesnosti vah síť potřebuje, když fakta držet nemusí“ (oponentův návrh hlavní osy) je další série:
  bity na váhu 16, 8, 4, 2, 1 × bez paměti, s pamětí, s nespolehlivou pamětí, s pamětí s vrstvami jistoty.

### Výsledky

**Stav 1. 1. 2027:** na procesoru prošla vývojová zkouška nového měření (malý svět, 2 000 věcí, šířka 48, 0,6
milionu otázek; jen ověření, že stroj funguje): síť bez paměti po fázi faktů a fázi pravidel zná 97,8 % faktů a
odvodí 9,7 %, se správnými vlastnostmi 9,6 %; síť s pamětí 14,8 % a 14,8 %. Na závěr je to příliš krátké.

**Průběžně, 1. 1. 2027 22:15 UTC (tři losování, polovina se šířkou sítě 64, 48 milionů otázek; šířka 128 a zbylé
počty věcí ještě běží; meze se hodnotí z úplných tabulek a po oponentovi).** „Bez paměti“ znamená, že síť drží
fakta ve vahách (nejdřív se učila fakta, potom pravidla). Hlavní číslo je odvození na dvojicích, které síť v učení
neviděla, když dostane správné vlastnosti (`given_one_apart`).

| síť, počet věcí | zná fakta | odvodí se správnými vlastnostmi (losování 0 / 1 / 2) |
|---|---|---|
| bez paměti, 2 000 věcí | 100 % | 98,9 / 95,6 / 97,9 % |
| bez paměti, 5 000 věcí | 99,9 až 100 % | 59,3 / 58,8 / 47,9 % |
| bez paměti, 10 000 věcí | 99,8 až 99,9 % | 18,9 / 18,7 / 12,5 % |
| bez paměti, 20 000 věcí | 85,2 a 89,0 % (pod 90 %, do mezí se nepočítá) | 13,6 / 9,3 / zatím není |
| bez paměti, 2 000 věcí, fakta i pravidla naráz od prvního kroku | 100 % | 87,5 / zatím není / zatím není |
| s pamětí, 2 000 věcí | čte z paměti | 94,8 / zatím není / zatím není |
| s pamětí, 20 000 věcí | čte z paměti | 99,9 / 99,6 / 99,8 % |
| s pamětí, 60 000 věcí | čte z paměti | 99,3 / 99,5 / 99,9 % |

- **Čím víc faktů síť drží ve vahách, tím hůř odvozuje, i když fakta zná skoro na 100 %:** z 96 až 99 % při
  2 000 věcech na 48 až 59 % při 5 000 a 19 % při 10 000. Síť s pamětí odvozuje na 99,3 až 99,9 % při 20 000
  i 60 000 věcech. To je směr meze C2 (chtěla pokles aspoň o 15 bodů; tady je 50 až 80 bodů). Chybí ještě síť
  s pamětí při 2 000 věcech a kontrola, že učení doběhlo (C5).
- **Chyba je v odvození samém, ne ve vybavení faktů:** bez dodaných vlastností (`one_apart`) vychází stejné číslo
  jako s dodanými (rozdíl nejvýš 0,1 bodu).
- **Rozhodne šířka 128 (mez C3):** když se tam pokles zmenší aspoň na polovinu, jde o místo ve vahách; když ne,
  o potíž učení.
- Fáze faktů: síť šířky 64 bez paměti se na stropu 2 000 otázek na věc naučila fakta na 99,2 až 99,5 % jen při
  2 000 věcech; při 5 000 až 20 000 věcech na 62 až 92 % (zbytek doučila až ve druhé fázi). Při 40 000 věcech
  se zastavila na 52,6 a 56,9 % faktů (80 milionů otázek): tolik faktů se do sítě této velikosti nevejde.
- Dva kroky za sebou (síť s pamětí, šířka 64): od 12,9 do 99,3 % podle losování a počtu věcí (20 000 věcí:
  99,3 / 42,7 / 12,9 %; 60 000 věcí: 49,0 / 70,8 / 19,5 %). Se správně podaným prvním výsledkem (`step2`) vychází
  skoro stejné číslo (49,3 proti 49,0 %): nedoučená síť tedy neumí druhý krok sám, ne navázání. Mez C6 se čte až
  na šířce 128.
- **Doplněno 22:42 UTC (losování 0, 2 000 věcí, šířka 64).** Síť s pamětí odvodí 94,8 %, síť bez paměti učená
  ve dvou fázích 98,9 %, síť bez paměti učená vše naráz 87,5 %. Při malém počtu věcí tedy paměť odvozování
  nepřidává (rozdíl do 4 bodů proti ní); její přínos je až tam, kde fakta začnou zabírat místo. Mez C2 pro síť
  s pamětí (změna mezi 2 000 a 60 000 věcmi nejvýš 5 bodů) v tomto losování vychází: 94,8 → 99,3 %, tedy +4,5.
- **Dva kroky při 2 000 věcech:** síť učená vše naráz 74,5 %, síť s pamětí 61,1 %, síť učená ve dvou fázích
  8,3 %. Učení faktů napřed tedy v tomto losování dvěma krokům neprospělo. To je první podklad pro pořadí učení
  (hypotéza B z návrhu); rozhodnou zbylá losování.
- Šířka 128 se fakta učí rychle: 2 000 věcí na 99,5 % po 1,5 milionu otázek, 10 000 věcí na 99,1 % po 8,4
  milionu (šířka 64 se při 10 000 věcech na stropu dostala jen na 62 až 92 %).
- **Doplněno 23:30 UTC.** Při 2 000 věcech, losování 1 a 2: síť s pamětí odvodí 94,4 a 96,6 %, síť učená vše
  naráz 69,3 a 80,6 %. Dva kroky: síť s pamětí 11,5 a 13,3 %, síť učená vše naráz 44,8 a 46,3 %.
- Šířka 64 fakta 60 000 věcí do stropu 120 milionů otázek neuloží: 63,6 % (losování 0) a 51,1 % (losování 1).
  Při 20 000 věcech 76,7 % (losování 2; odvozování 6,8 %). Tyhle běhy neznají 99 % faktů, do otázky „místo, nebo
  učení“ se proto nepočítají (v sérii G1d je to mez D0).
- Šířka 128 uloží 99 % faktů při 2 000, 5 000 a 10 000 věcech ve všech třech losováních (1,3 až 11,5 milionu
  otázek); při 20 000 věcech 98,5 % na stropu 40 milionů (losování 0) a 99,0 % po 36,1 milionu (losování 1).
- Při 40 000 věcech šířka 64 fakta neudrží (45,1 a 71,3 %; odvozování 13,1 a 11,9 %). Šířka 128 je udrží:
  99 % po 70 až 72 milionech otázek (losování 0 a 1).
- **Doplněno 2. 1. 2027 00:05 UTC: první běhy šířky 128 bez paměti** (fakta ve vahách na 100 %, 48 milionů
  otázek). Odvození na neviděných dvojicích, losování 0: 2 000 věcí 96,2 %, 5 000 věcí 79,0 %, 10 000 věcí
  **99,8 %**. Losování 1: 2 000 věcí 64,2 %. Pro srovnání šířka 64, losování 0: 98,9 → 59,3 → 18,9 %.
  - Čtyřikrát větší síť tedy při 10 000 věcech odvozuje skoro na 100 %, kde menší spadla na 19 %. To je ve směru
    meze C3 (jde o místo ve vahách). Mez se ale čte až z největšího počtu věcí, při kterém síť zná 90 % faktů
    (20 000 až 60 000 věcí ještě běží).
  - Čísla nejdou po řadě (79 % při 5 000, 99,8 % při 10 000; v losování 1 jen 64 % při 2 000 věcech). To sedí
    s námitkou oponenta: pravidla se v této sérii mění s počtem věcí a učení nemusí být ustálené. Rozdíly mezi
    běhy jsou velké, takže z jednotlivých čísel se závěr nedělá. Rozhodne série G1d (stejná pravidla pro všechny
    počty věcí, učení po blocích do ustálení).
  - Dva kroky za sebou: 68,2 % (2 000 věcí) a 59,8 % (10 000 věcí) v losování 0; jinde kolem 10 %.
  - **Doplněno 00:15 UTC, losování 1, šířka 128 bez paměti** (fakta 100 %): 5 000 věcí 69,0 %, 10 000 věcí
    22,6 %, 20 000 věcí 10,4 %. V tomto losování tedy i čtyřikrát větší síť s počtem věcí padá (64 → 69 → 23 →
    10 %), kdežto v losování 0 měla při 10 000 věcech 99,8 %. Stejné nastavení, jiné losování, opačný obraz:
    to je přesně to, co oponent namítal. Mez C3 se z toho vynést nedá; rozhodne G1d.
  - **Doplněno 00:25 UTC, losování 0, 20 000 věcí, šířka 128 bez paměti:** fakta 99,9 %, odvodí 18,3 %. Při
    20 000 věcech tedy odvozování padá v obou losováních (18,3 a 10,4 %), i když síť fakta zná a je čtyřikrát
    větší. Při 10 000 věcech se losování rozcházejí (99,8 a 22,6 %). Ve směru „čím víc faktů ve vahách, tím hůř
    síť odvozuje“ to tedy ukazuje i u větší sítě, jen se hranice posunula výš; ustálené to není (G1d).
  - **Doplněno 00:40 UTC: šířka 128, tři losování, průběžná tabulka** (podíl správně odvozených u dvojic stranou;
    síť bez paměti fakta zná na 99,9 až 100 %):

    | počet věcí | 2 000 | 5 000 | 10 000 | 20 000 | 40 000 |
    |---|---|---|---|---|---|
    | losování 0 | 96,2 % | 79,0 % | 99,8 % | 18,3 % | 8,3 % |
    | losování 1 | 64,2 % | 69,0 % | 22,6 % | 10,4 % | 8,9 % |
    | losování 2 | 86,3 % | 26,8 % | 42,4 % | 18,2 % | běží |

    **Síť s pamětí** stejné šířky při 2 000, 20 000 i 60 000 věcech (losování 0 i 1): fakta 100 %, odvodí 99,9 až
    100 %, dva kroky 99,9 až 100 %; při 60 000 věcech i ve třetím losování (100 %, dva kroky 99,7 %), mez C6 tedy
    vyšla ve všech třech. Síť bez paměti učená na všem naráz od prvního kroku (2 000 věcí): odvodí 99,5 %
    v losování 0 a 95,7 % v losování 1 (postup „nejdřív fakta“ dal 96,2 a 64,2 %), dva kroky 99,7 a 76,6 %.
    Mez C6 tím vychází (druhý krok se správně podaným prvním výsledkem 100 % ve dvou losováních; mez 80 %).
    Čtení: bez paměti od 20 000 věcí výš odvozování padá ve všech hotových bězích (nejvýš 18 %), i když síť
    fakta zná; pod tím číslo skáče mezi losováními (27 až 99,8 %). S pamětí síť stejné velikosti odvodí všechno
    i při 60 000 věcech. Síť šířky 128 bez paměti se 60 000 faktů naučí až po 109 milionech otázek (losování 0),
    v losování 1 jich po 120 milionech zná 87,5 %. Meze C1 až C6 se čtou z úplné tabulky. Průběžně: C6 v losování 0
    vychází (síť s pamětí zvládne druhý krok ve 100 %, mez 80 %).
  - **Co říkají křivky učení (00:45 UTC; skript [`g1c_limits.py`](../experiments/vetev/g1c_limits.py) na 42 hotových
    bězích).** Síť bez paměti se odvozovat naučí, ale **čím víc faktů drží, tím později se „chytí“**: při 2 000
    věcech je zlom po čtvrtině učení, při 5 000 po polovině až třech čtvrtinách, při 10 000 na samém konci nebo
    ještě ne, od 20 000 věcí se do 48 milionů otázek nechytí vůbec (křivka se plazí od 6 k 10 až 18 %). Čtyřikrát
    větší síť se nechytá dřív. Na konci roste skoro každý běh: podle meze C5 je ustálených jen 6 z 29 běhů bez
    paměti, takže C2 a C3 verdikt nedostanou („nedoučeno“). Průběžně podle litery: pokles u šířky 64 je 77 až 85
    bodů (mez 15), síť s pamětí se pohne o 4,5 / 5,1 / 3,3 bodu (mez 5); u šířky 128 pokles poloviční není
    (78 / 55 / 44 bodů).
    Co z toho plyne jistě: **při stejném rozpočtu učení stojí fakta ve vahách síť schopnost odvozovat, a síť
    s pamětí má tutéž schopnost hned.** Jestli je to jen zpoždění (dá se dohnat delším učením), nebo trvalá mez,
    rozhodne G1d, který učí do ustálení. Pro úsporu je důležité obojí: i pouhé zpoždění znamená několikrát
    dražší učení.
- Při 40 000 věcech šířka 64, losování 2: fakta 59,4 %, odvozování 10,5 %. Při 60 000 věcech, losování 2: fakta
  46,2 % na stropu 120 milionů otázek.

**Konečný stav: všechna tři losování celá (2. 1. 2027 02:00 UTC; 114 běhů, žádný nespadl; závěr platí až po
kontrole oponenta).** Všechny tři stroje doběhly bez chyby a jsou smazané (třetí v 01:51 UTC). Data: větev
`claude/adn-g1-karta` (commit `f97208ec`), složky `results/g1c/w0`, `w1`, `w2`; meze počítá
`experiments/vetev/g1c_limits.py`. Číslo je podíl správně odvozených odpovědí, když síť dostane správné
vlastnosti (`given_one_apart`); hvězdička = číslo se na konci učení ještě hýbalo o víc než 2 body (podle meze C5
bez verdiktu); vykřičník = síť zná méně než 90 % faktů.

| síť (48 milionů otázek) | losování | 2 000 věcí | 5 000 | 10 000 | 20 000 | 40 000 | 60 000 |
|---|---|---|---|---|---|---|---|
| bez paměti, šířka 64 (0,4 MB) | 0 | 98,9* | 59,3* | 18,9* | 13,6*! | 13,1! | 18,7*! |
| | 1 | 95,6* | 58,8* | 18,7* | 9,3! | 11,9! | 19,1*! |
| | 2 | 97,9* | 47,9* | 12,5* | 6,9! | 10,5! | 11,6! |
| bez paměti, šířka 128 (1,3 MB) | 0 | 96,2* | 79,0* | 99,8* | 18,3* | 8,3 | 19,5* |
| | 1 | 64,2* | 69,0* | 22,6* | 10,4* | 8,9 | 7,1 |
| | 2 | 86,4* | 26,8* | 42,4* | 18,2* | 7,0 | 21,6* |
| **s pamětí, šířka 64** | 0 / 1 / 2 | 94,8* / 94,4* / 96,6* | | | 99,9 / 99,6* / 99,8 | | 99,3 / 99,5* / 99,9 |
| **s pamětí, šířka 128** | 0 / 1 / 2 | 100 / 99,9 / 100 | | | 100 / 100 / 100 | | **100 / 100 / 100** |

| mez | výsledek | verdikt |
|---|---|---|
| C1: při 60 000 věcech a šířce 128 je síť s pamětí aspoň o 10 bodů nad sítí bez paměti (dvě losování ze tří) | 100 proti 19,5; 100 proti 7,1; 100 proti 21,6 | **číselně vyšla ve všech třech losováních** (rozdíl 78 až 93 bodů). Podle C5 je ustálené jen losování 1 (tam vyšla); ve dvou dalších síť bez paměti na konci ještě stoupala (7 → 20 % a 8 → 22 %), takže formálně **bez verdiktu** |
| C2: u šířky 64 pokles aspoň 15 bodů; síť s pamětí se změní nejvýš o 5 bodů | pokles 80,0 / 76,9 / 85,4 bodu; síť s pamětí se **zlepší** o 4,5 / 5,1 / 3,3 bodu | **bez verdiktu** (běhy neustálené). Podle písmene: první půlka vyšla všude, druhá v losování 1 těsně ne (zlepšení 5,1 místo nejvýš 5) |
| C3: u šířky 128 je pokles nejvýš poloviční | 76,7 proti 80,0; 57,1 proti 76,9; 64,8 proti 85,4 | **bez verdiktu** (neustálené); podle písmene nevyšla |
| C4: síť fakta opravdu drží | 27 z 36 běhů bez paměti zná aspoň 90 % faktů | platnost |
| C5: učení doběhlo | ustáleno 10 z 36 běhů bez paměti a 13 z 18 s pamětí | platnost |
| C6: druhý krok se správným mezivýsledkem aspoň 80 % (s pamětí, šířka 128, 60 000 věcí) | 100 / 100 / 99,7 % | **vyšla ve všech třech losováních** |

*Co to říká prostě:*

- **Síť s pamětí odvodí 99 až 100 % při každém počtu věcí, v každém losování, při obou šířkách.** Síť bez
  paměti se stejným rozpočtem učení spadne od 20 000 věcí na 7 až 19 %, i když je čtyřikrát větší a fakta zná
  skoro na 100 %. Rozdíl při 60 000 věcech je 78 až 93 bodů.
- **Proč síť bez paměti padá, tahle série nerozhodla.** Čísla sítí bez paměti se na konci učení ještě hýbala
  (při 60 000 věcech v losování 0: 7 → 12 → 16 → 20 %, v losování 2: 9 → 11 → 15 → 22 %, v losování 1 stojí
  na 6 až 7 %), u menších světů „naskočí“ odvozování v náhodnou dobu
  (šířka 128, losování 0: 79 % při 5 000 věcech, ale 99,8 % při 10 000). Jestli jde o místo ve vahách, nebo
  o pomalé učení, rozhodne série G1d (běží od 01:15 UTC), která délku učení a množství faktů oddělí.
- **Jak se série zapisuje (konečně):** žádná z mezí C1 až C3 nemá formální verdikt, protože pravidlo ustálení
  (C5) splnilo jen 10 z 36 běhů bez paměti. Co platí bez výhrady: mez C6 (všechna tři losování) a pozorování, že
  síť s pamětí odvodí 99 až 100 % ve všech 18 bězích. Příště se učí po blocích do ustálení (G1d, G12 a G17 to
  tak už mají), aby meze verdikt měly.
- **Pro stavbu je závěr stejný v obou případech:** s fakty v paměti stačí síti stejný rozpočet učení na 100 %,
  bez paměti nestačí ani čtyřnásobná síť. Paměť tedy šetří buď velikost sítě, nebo délku učení, nebo obojí.
- **Síti s pamětí počet faktů učení nezpomaluje.** Při šířce 128 dosáhne 95 % odvození ve třetím až čtvrtém
  ze šesti bodů křivky (zhruba v polovině učení), ať je věcí 2 000, 20 000, nebo 60 000. Síť bez paměti se na
  95 % dostane jen při 2 000 věcech, a to až na samém konci (při šířce 128 v jednom losování ze tří); od 5 000
  věcí výš už ne.
- **Skládání dvou kroků chce větší síť:** druhý krok se správným mezivýsledkem zvládne síť s pamětí šířky 128
  na 99,7 až 100 %, síť šířky 64 jen na 12 až 99 % (podle losování a počtu věcí nespolehlivě).
- **Fakta napřed, nebo vše naráz:** při 2 000 věcech a šířce 128 odvodí síť učená vše naráz 99,5 / 95,7 / 99,9 %,
  síť učená „nejdřív fakta“ 96,2 / 64,2 / 86,4 %; při šířce 64 je to naopak (87,5 / 69,3 / 80,7 % proti 98,9 / 95,6 /
  97,9 %). Pořadí učení samo rozdíl nevysvětluje.

## 14. Pyramida na cizích uložených odpovědích: pomáhá víc u velkého modelu a širokého záběru? (hypotéza majitele)

> **Po posudku oponenta, část 2 (1. 1. 2027):** hlavní výsledek téhle kapitoly je, že všechny čtyři meze W1 až W4
> nevyšly. Všech šest pater jako samostatné modely je dražších než vrchol sám (0,92×). Úsporu 1,5× dává vybraná
> dvojice modelů (32 a 110 mld. vah), úspora 2,0× u vložené rodiny je spočítaný odhad, ne měření. Strop 11,1× je
> výsledek jednoho pravidla se znalostí správných odpovědí, ne přesná horní mez (to pravidlo je o 4,6 bodu
> přesnější než vrchol).

Skript [`experiments/vetev/pyramid_records.py`](../experiments/vetev/pyramid_records.py). Bez karty a bez učení:
počítá se z veřejně uložených odpovědí hotových modelů po jednotlivých otázkách.

### Proč

Série G7 měřila pyramidu na rodině, kde je nejmenší část šestina celku, a na šesti sadách školních otázek. Majitel
(1. 1. 2027): pyramida má mít největší účinek u velké sítě s velmi širokým záběrem témat; na to je G7 malá.
Než se bude stavět větší vložená rodina, dá se hypotéza zadarmo prověřit na cizích záznamech.

### Co je převzaté a co nové

- **Převzaté:** výběr mezi hotovými modely šetří při kvalitě nejlepšího nejvýš 31,7 % (C11); prostý práh na
  jistotě je těžké překonat (C15); vložená rodina dorovná modely učené zvlášť (E1 až E5).
- **Nové:** jak strop a skutečná úspora pyramidy rostou s velikostí největšího modelu v jedné rodině s poměrem
  velikostí až 220 a jak se liší podle oboru. (Díry E-4, E-5.)

### Jak je to postavené

Rodina Qwen1.5 v šesti velikostech (0,5 / 1,8 / 14 / 32 / 72 / 110 mld. vah), **neupravené veřejné modely**,
odpovědi ze staré veřejné tabulky modelů (Open LLM Leaderboard). Zkouška MMLU: 14 042 otázek s výběrem ze čtyř
možností v 57 oborech (od algebry přes právo a medicínu po filozofii). U každé otázky je uložené, jak si model
cenil každou možnost; z toho je odpověď i jistota (odstup dvou nejlepších možností).

- **Pyramida:** otázku dostane nejmenší model; když je jeho jistota pod prahem, jde o patro výš. Cena patra je
  počet vah modelu. Hlavní účtování: platí se každé patro, které počítalo (modely učené zvlášť). Vedle toho
  účtování „vložená rodina“: platí se jen největší použité patro.
- **Prahy** se nastaví na náhodné polovině otázek tak, aby pyramida ztratila nejvýš 1 bod proti největšímu modelu,
  zmrazí se a měří se na druhé polovině. Uvádí se změřená ztráta.
- **Stropy** (znají správné odpovědi): zachovat každou odpověď největšího modelu; být stejně správný jako největší
  model.
- **Úspora** = cena největšího modelu samotného děleno průměrnou cenou pyramidy.

### Meze určené předem (zapsáno před stažením dat)

| | Tvrzení hypotézy | Mez |
|---|---|---|
| W1 | Čím větší model, tím víc pyramida šetří. | úspora pyramidy s vrcholem 110 mld. je aspoň 2× větší než s vrcholem 14 mld., a to u stropu „stejně správný“ i u skutečných prahů |
| W2 | Řádová úspora je na dosah. | s vrcholem 110 mld.: strop „zachovat každou odpověď“ aspoň 10×; skutečné prahy aspoň 3× při změřené ztrátě nejvýš 1 bod |
| W3 | Šíře témat pomáhá: v části oborů stačí malý model. | podíl otázek, které při skutečných prazích vyřídí nejmenší dva modely, se mezi pětinou nejlehčích a pětinou nejtěžších oborů liší aspoň o 20 bodů |
| W4 | Znalost oboru zlepší předání. | prahy nastavené zvlášť pro čtyři skupiny oborů dají při stejné povolené ztrátě aspoň o 10 % větší úsporu než jedny společné |

### Co to říct může a co ne

- Může říct, jak úspora pyramidy roste s velikostí vrcholu a jestli je v širokém záběru hodně otázek, na které
  stačí malý model. To je přímo hypotéza majitele, v podobě bez učení.
- Modely jsou učené zvlášť a „nevím“ se neučily; otázky mají výběr ze čtyř možností. Vložená rodina s naučeným
  „nevím“ může vyjít líp (účtování „vložená rodina“ ukazuje, kolik by to bylo při stejných prazích).
- Obory MMLU jsou školní a odborné znalosti; kódování, řemesla ani běžný rozhovor v nich nejsou.

### Výsledky (1. 1. 2027 večer; závěr platí až po kontrole oponenta)

Tabulka [`pyramid_records.csv`](../experiments/vetev/results/pyramid_records/pyramid_records.csv), meze tak, jak
je vypsal skript: [`limits.log`](../experiments/vetev/results/pyramid_records/limits.log). Všechny modely jsou
**neupravené veřejné**; nic se neučilo.

Kolik otázek ze 14 042 zodpoví který model správně (hádání dá 25 %): 0,5 mld. vah 38,3 %; 1,8 mld. 45,4 %;
14 mld. 67,9 %; 32 mld. 73,6 %; 72 mld. 77,1 %; 110 mld. 81,0 %.

**1. Strop: kolik by se ušetřilo, kdyby pyramida dokonale věděla, kdy stačí menší model.** Úspora = kolikrát
méně výpočtu než největší model sám.

| největší model v pyramidě | otázek, kde stejnou odpověď dá už menší model | strop „zachovat každou odpověď“ | strop „být stejně správný“ | totéž bez dvou nejmenších modelů (ty hodně hádají) |
|---|---|---|---|---|
| 1,8 mld. | 55 % | 1,7× | 2,5× | |
| 14 mld. | 62 % | 2,4× | 3,7× | |
| 32 mld. | 85 % | 3,5× | 5,6× | 1,7× a 2,0× |
| 72 mld. | 92 % | 6,0× | 9,5× | 3,0× a 3,8× |
| 110 mld. | 95 % | **7,6×** | **11,1×** | 4,0× a 5,1× |

**2. Skutečnost s prostým prahem na jistotě** (prahy z jedné poloviny otázek, měřeno na druhé; povolená ztráta
1 bod):

| největší model | všech šest pater povinně, modely zvlášť (hlavní účtování, podle mezí) | vybraná patra, modely zvlášť | vybraná patra, vložená rodina (platí se jen největší použité patro) |
|---|---|---|---|
| 14 mld. | 0,93× (ztráta 0,66) | 1,03× (0,63) | 1,13× (0,88) |
| 32 mld. | 0,88× (0,73) | 1,06× (0,73) | 1,38× (0,73) |
| 72 mld. | 1,29× (1,60) | 1,58× (1,45) | 2,11× (1,42) |
| 110 mld. | 0,92× (1,31) | 1,46× (1,11) | 2,00× (1,45) |

Při povolené ztrátě půl bodu s vrcholem 110 mld.: vybraná patra zvlášť 1,32× (změřená ztráta 0,40), vložená
rodina 1,78× (0,95). Sloupce „vybraná patra“ jsou **doplněné po prvních výsledcích** a do mezí se nepočítají:
původní pyramida měla všechna patra povinná a patro, které skoro nic nevyřídí, u modelů učených zvlášť jen stojí
výpočet. V doplnění se na polovině otázek vybere i to, která patra pod vrcholem použít.

**Meze:**

| | Mez | Vyšlo |
|---|---|---|
| W1 | úspora s vrcholem 110 mld. aspoň 2× větší než s vrcholem 14 mld., u stropu i u skutečných prahů | **napůl.** Strop ano: 11,1× proti 3,7× (3,0× víc). Skutečné prahy ne: 0,92× proti 0,93× (s vybranými patry 1,46× proti 1,03×, tedy 1,4× víc) |
| W2 | strop „zachovat každou odpověď“ aspoň 10×; skutečné prahy aspoň 3× při ztrátě do 1 bodu | **ne.** Strop 7,6×; skutečné prahy 0,92× (nejlepší doplněná podoba 2,0× při ztrátě 1,45 bodu) |
| W3 | podíl vyřízený dvěma nejmenšími modely se mezi nejlehčí a nejtěžší pětinou oborů liší aspoň o 20 bodů | **ne, těsně:** 19,8 % proti 0,1 %, rozdíl 19,7 bodu (marketing 33 %, zahraniční politika 28 %; algebra, vysokoškolská matematika, fyzika a logika 0 %) |
| W4 | prahy zvlášť pro čtyři skupiny oborů dají aspoň o 10 % větší úsporu | **ne:** 0,94× proti 0,92× (o 2 % víc) a s větší ztrátou |

**Co z toho plyne:**

- **Směr hypotézy majitele se potvrzuje ve stropu.** Čím větší je největší model, tím větší část jeho odpovědí
  dá stejně už menší model: 62 % u vrcholu 14 mld., 95 % u vrcholu 110 mld. Možná úspora roste z 2,4× na 7,6×
  (při zachování každé odpovědi) a z 3,7× na 11,1× (při stejné správnosti). I opatrnější strop bez dvou
  nejmenších modelů roste (1,7× → 3,0× → 4,0×).
- **Skutečná úspora roste také, ale je malá:** 1,0× → 1,1× → 1,6× → 1,5× u modelů zvlášť, 1,1× → 1,4× → 2,1× →
  2,0× u vložené rodiny. Prostý práh na jistotě neupraveného modelu vytěží zhruba pětinu stropu.
- **Brzdou není pyramida, ale to, že malý model neví, kdy neví.** Nejmenší model odpoví správně 38 % otázek a
  jeho jistota o tom říká málo, takže mu práh smí nechat jen 3,6 % otázek. To je stejná vlastnost, kterou v našem
  světě faktů dává učení s rušenou pamětí (U2). **Nová hypotéza k ověření:** pyramida, jejíž patra se „vím / nevím“
  učila, se ke stropu přiblíží výrazně víc než pyramida z neupravených modelů. Měří ji série G7b a větší vložená
  rodina.
- **Prahy z jedné poloviny otázek na druhé polovině u velkých vrcholů nedrží** (povoleno 1 bod, změřeno 1,1 až
  1,6). Stejně to vyšlo v G7; předpis U18 (práh se přeměřuje za provozu) platí dál.
- **Šíře témat:** rozdíly mezi obory jsou velké (v marketingu vyřídí dva nejmenší modely třetinu otázek,
  v matematice a logice žádnou), ale dělení prahů podle čtyř hrubých skupin oborů skoro nic nepřidá. Zkouška má
  jen školní a odborné obory, takže „od zedničení po vesmír“ neověřuje celé.
- **Vložená rodina je výhodnější než modely zvlášť** (2,0× proti 1,5×), protože neplatí za patra, která otázku
  jen poslala dál. To podporuje převzatý díl E1 až E5 v plánu stavby.


## 15. Série G13: pyramida s naučeným „vím / nevím“ na velké rodině

> **Po posudku oponenta, část 2 (1. 1. 2027, před prvním výsledkem):** vyhodnocení rozhoduje meze z nezaokrouhlených
> čísel a tiskne přidané kontroly V1+ až V7+ (kapitola 19). Meze V1 až V7 zůstávají, jak byly zapsané.

Požadavek majitele (1. 1. 2027): pyramida se nedá dopočítat, model se ji musí naučit; největší účinek čeká
u velkého modelu se širokým záběrem. Skripty: [`gpu/g13.py`](../gpu/g13.py) (karta), tabulka
[`experiments/vetev/pyramid_trained.py`](../experiments/vetev/pyramid_trained.py).

### Proč

Kapitola 14 ukázala na neupravených modelech rodiny Qwen1.5: strop úspory u vrcholu 110 mld. vah je 7,6× až
11,1×, ale prostý práh na jistotě z něj vytěží 1,5×. Brzdou je, že menší model neví, kdy neví. Tahle série
menší patra učí říkat „jsem si jistý / nejsem“ a měří, kolik ze stropu se tím získá a jak to roste s velikostí
vrcholu.

### Co je převzaté a co nové

- **Převzaté jako fakt, neměří se znovu** ([plán stavby](16-plan-stavby.md), E13 až E19, C12): signál „jsem si
  jistý / nejsem“ doučený do modelu stačí k tomu, aby model s 8 mld. vah předal modelu se 70 mld. jen 39 % otázek
  místo 90 % (Self-REF); patra s naučeným výstupem dají zhruba 2× do 13 mld. vah; přišroubování předávání na
  hotové modely bez učení skoro nic nedá; víc než dvě patra s prostou jistotou nepřidají (118 ze 135 srovnání).
  Recept doučení je převzatý ze Self-REF (malé přídavné váhy ve všech vrstvách, dva nové výstupní znaky „jistý“
  a „nejistý“ za odpovědí, učí se na vlastních odpovědích modelu; špatná odpověď se neučí, jen její „nejistý“).
- **Nové** (díry E-10 až E-14 plánu stavby): (1) jak skutečná úspora s naučeným signálem roste s velikostí
  vrcholu v jedné rodině od 0,5 do 110 mld. vah; (2) víc než dvě patra, každé s vlastním naučeným signálem;
  (3) rozklad, co dělá lepší odpověď a co lepší signál, a jestli stačí malá hlava na zamčeném modelu.

### Jak je to postavené

- **Otázky a vrcholy** jako v kapitole 14: 14 042 otázek MMLU v 57 oborech; odpovědi vrcholů (14, 32, 72
  a 110 mld. vah, **neupravené veřejné modely**) z veřejných záznamů. Velké modely se nepouštějí.
- **Patra pod vrcholem** pouštíme sami: Qwen1.5 s 0,5 / 1,8 / 4 / 7 / 14 mld. vah. Každé patro ve dvou podobách:
  **neupravené** a **doučené** (naše úprava převzatým receptem).
- **Čisté učení:** otázky se rozdělí na dvě poloviny po oborech. Model doučený na první polovině odpovídá na
  druhou a naopak, takže každou otázku hodnotí model, který ji při učení neviděl. Křivka učení se sleduje na
  1 531 otázkách, které v učení ani v měření nejsou.
- **Pět podob signálu u každého patra:**

  | podoba | odpovídá | jistotu dává | co je učené |
  |---|---|---|---|
  | prostá | neupravený model | odstup dvou nejlepších možností | nic |
  | hlava | neupravený model | malá hlava na jeho vnitřním stavu | jen hlava, model zamčený |
  | signál na neupravené odpovědi | neupravený model | doučený model (ohodnotí cizí odpověď) | signál; odpovědi stejné jako u prosté |
  | doučený, odstup | doučený model | odstup dvou nejlepších možností | odpovědi |
  | **doučený, naučený signál** | doučený model | jeho znak „jistý / nejistý“ | odpovědi i signál (celý převzatý recept) |

- **Pyramida, prahy, účtování, úspora** přesně jako v kapitole 14 (stejné dvě poloviny otázek pro prahy a pro
  měření, povolená ztráta 1 bod a půl bodu, hlavní účtování „modely zvlášť“, vedle něj „vložená rodina“).
  Naučený signál stojí jeden znak navíc za odpovědí (méně než 1 % výpočtu patra) a neúčtuje se.
- Cena: dvě karty se 48 GB asi na 6 hodin, odhadem 5 USD.

### Meze určené předem (zapsáno 1. 1. 2027 před prvním během)

| | Tvrzení | Mez |
|---|---|---|
| V1 | Převzatý díl funguje i v této rodině (podmínka pro zbytek). | dvojice 14 mld. → 110 mld., povolená ztráta 1 bod: doučené patro s naučeným signálem si nechá aspoň o 10 bodů víc otázek než neupravené patro s prostou jistotou |
| V2 | Naučená pyramida vytěží ze stropu výrazně víc. | vrchol 110 mld., vybraná patra, modely zvlášť, povolená ztráta 1 bod: úspora s doučenými patry aspoň 1,5× větší než s týmiž patry neupravenými, při změřené ztrátě nejvýš 1,5 bodu |
| V3 | Čím větší vrchol, tím víc naučená pyramida šetří. | úspora naučené pyramidy s vrcholem 110 mld. je aspoň 2× větší než s vrcholem 14 mld. (účtování a ztráta jako V2) |
| V4 | Víc pater má cenu, když má každé vlastní naučený signál. | vrchol 110 mld.: nejlepší naučená pyramida s aspoň dvěma patry pod vrcholem ušetří aspoň o 10 % víc než nejlepší naučená dvojice |
| V5 | Řádová úspora je na dosah. | vrchol 110 mld., doučená patra, modely zvlášť: aspoň 3× při změřené ztrátě nejvýš 1 bod |
| V6 | Šíře témat: v části oborů stačí malá patra. | podíl otázek, které vyřídí patra do 7 mld. vah, se mezi pětinou nejlehčích a pětinou nejtěžších oborů liší aspoň o 30 bodů |
| V7 | Učení signálu nezhorší odpovědi (pojistka). | doučené patro není v žádné velikosti o víc než 1 bod horší než neupravené |

Vedle mezí se vypíše rozklad (bez meze): kolik z rozdílu mezi prostou a naučenou podobou dělá lepší odpověď
(doučený, odstup) a kolik lepší signál (signál na neupravené odpovědi; hlava na zamčeném modelu).

**Upřesnění zapsaná před prvním během (1. 1. 2027, 21:45 UTC; meze se nemění, jen se říká, jak se počítají):**

- **V6** se počítá na vybrané naučené pyramidě z meze V2 (vrchol 110 mld. vah, modely zvlášť, povolená ztráta
  1 bod). Obory se seřadí podle toho, jak v nich odpovídá vrchol; „vyřídí patra do 7 mld. vah“ znamená, že se
  otázka zastavila na patře s nejvýš 7 mld. vah.
- **„Vybraná patra“** jsou ta podmnožina pater, která na polovině otázek určené k nastavení prahů dává největší
  úsporu při povolené ztrátě; výsledek se čte jen z druhé poloviny (stejně jako v kapitole 14).
- **Zkouška v malém na procesoru** (nejmenší model, 240 otázek, jedno kolo) slouží jen k ověření, že kód doběhne.
  Její čísla nic neříkají a do výsledků se nepočítají.

### Co se stane po sérii

- **V1 a V2 vyjdou:** naučený signál „vím / nevím“ se stává povinnou součástí každého patra pyramidy
  (předpis U24) a další krok je totéž uvnitř jedné vložené sítě a pyramida po oborech bez stropu na počet dílů
  (série G14).
- **V2 nevyjde:** zavírá se jen tato konfigurace (modely učené zvlášť, doučení hotových modelů malými
  přídavnými váhami, otázky s výběrem ze čtyř možností). Učení pater od začátku zavřené není.

### Co série říct může a co ne

- Může říct, jestli naučené „vím / nevím“ posune skutečnou úsporu pyramidy ke stropu a jestli ta úspora roste
  s velikostí vrcholu, na 14 042 otázkách z 57 oborů a s vrcholem až 110 mld. vah.
- Patra jsou hotové modely doučené zvlášť, ne jedna síť učená jako pyramida od začátku. Učení od začátku
  v tomto měřítku je převzaté z cizích prací (do 13 mld. vah); tady se měří doučení.
- Doučený model viděl otázky stejného druhu (jiné než měřené), takže odpovídá o něco líp než neupravený; vrchol
  doučený není. Proto je vedle hlavní podoby i podoba „signál na neupravené odpovědi“, kde se odpovědi nemění.
- Vrcholy odpovídaly s pěti příklady v zadání (cizí záznamy), naše patra bez příkladů. Každé patro je ale
  pevný systém a ztráta se měří proti vrcholu tak, jak je zaznamenán.
- Otázky mají výběr ze čtyř možností a jsou školní a odborné; kódování, řemesla ani běžný rozhovor v nich nejsou.

### Výsledky

**Stav 1. 1. 2027, 22:03 UTC:** kód je hotový a vyzkoušený. Každý krok (`g13.py`: data, neupravený model, doučení
obou polovin) i tabulka s mezemi (`pyramid_trained.py`) doběhly na procesoru s nejmenším modelem rodiny a 240
otázkami; ta čísla nic neříkají a nepočítají se. Zkouška ovládání karet prošla s novým jedenáctým scénářem. Série
je předaná pomocné relaci ke spuštění na dvou kartách; majitel to tam ve 22:05 UTC schválil.

**Stav 22:18 UTC:** první část (patro se 14 mld. vah) běží na kartě RTX A6000 se 48 GB (stroj `adn-g13a`, kód
`44521671`, pojistka vypnutí 06:15 UTC); začíná zkouškou skriptu na nejmenším modelu. Druhá část (čtyři menší
patra) čeká na volné místo.

**Průběžně, 22:29 UTC:** zkouška skriptu na kartě prošla. Patro se 14 mld. vah, neupravené, bez příkladů v zadání:
65,98 % správných odpovědí na zkušebních otázkách (8,9 minuty). Jak dobře jeho jistota třídí správné odpovědi od
špatných (0,5 = náhoda, 1 = dokonale): rozdíl pravděpodobností písmen 0,797, hlavička nad zmrazeným stavem 0,791.
Doučení první poloviny běží.

**Průběžně, 23:14 UTC:** patro se 14 mld. vah doučené na první polovině otázek (33 minut), měřeno na druhé
polovině: 67,69 % správně (neupravené na stejných otázkách 65,99 %). Třídění správných odpovědí od špatných:
naučené znamení 0,797; rozdíl pravděpodobností písmen u doučeného modelu 0,788; naučené znamení nad odpověďmi
neupraveného modelu 0,816. Co to zatím říká: doučení kvalitu nezhoršilo (+1,7 bodu) a naučené znamení třídí
o 0,02 lépe než prostý rozdíl pravděpodobností (0,816 proti 0,797). O mezích rozhodne až tabulka z obou polovin
a všech pater.

**Výsledek první části (patro se 14 mld. vah), 2. 1. 2027 00:05 UTC.** Obě poloviny otázek jsou doučené
a změřené (14 042 otázek, každá polovina se měří modelem, který ji při doučení neviděl). Vyhodnoceno opraveným
skriptem `pyramid_trained.py`; prahy se volí na jedné polovině, čte se z druhé. Menší patra (0,5 až 7 mld. vah)
teprve poběží, takže V3, V4 a V6 zatím nemají výsledek.

*Samotné patro (všechny otázky):*

| podoba patra se 14 mld. vah | správných odpovědí | jak dobře jistota třídí správné od špatných (0,5 = náhoda, 1 = dokonale) |
|---|---|---|
| neupravený model, rozdíl pravděpodobností písmen | 65,98 % | 0,797 |
| neupravený model, hlavička nad zmrazeným stavem | 65,98 % | 0,791 |
| neupravené odpovědi, znamení z doučeného modelu | 65,98 % | 0,821 |
| doučený model, rozdíl pravděpodobností písmen | 67,63 % | 0,783 |
| doučený model, naučené znamení | 67,63 % | 0,802 |

*Pyramida o dvou patrech (patro se 14 mld. vah → vrchol), modely zvlášť, povolená ztráta 1 bod.* „Úspora“ je,
kolikrát méně výpočtu stojí průměrná otázka proti tomu, kdyby všechno počítal vrchol; „strop“ je úspora, kdyby
patro přesně vědělo, kdy má pravdu.

| vrchol | neupravené patro, prostá jistota | doučené patro, naučené znamení | doučené patro, rozdíl písmen | strop |
|---|---|---|---|---|
| 32 mld. vah | 0,97× (ztráta 0,30 bodu) | 1,11× (0,63) | 1,18× (0,27) | 1,7× |
| 72 mld. vah | 1,27× (0,70) | 1,28× (0,68) | 1,48× (1,13) | 2,7× až 2,8× |
| 110 mld. vah | 1,35× (0,90) | 1,40× (1,07) | 1,35× (0,87) | 3,1× až 3,2× |

*Meze:*

| mez | výsledek | vyšla |
|---|---|---|
| V1: doučené patro s naučeným znamením si nechá aspoň o 10 bodů víc otázek | 41,2 % proti 38,9 % otázek, rozdíl 2,3 bodu | **ne** |
| V2: úspora aspoň 1,5× větší než s týmiž patry neupravenými | 1,40× proti 1,35× (poměr 1,03) | **ne** (s jedním patrem; konečně až s menšími patry) |
| V3: vrchol 110 mld. šetří aspoň 2× víc než vrchol 14 mld. | čeká na menší patra | – |
| V4: víc pater s vlastním znamením přidá aspoň 10 % | čeká na menší patra | – |
| V5: aspoň 3× při ztrátě nejvýš 1 bod | 1,40× při ztrátě 1,07 bodu | **ne** (s jedním patrem) |
| V6: v části oborů stačí malá patra | čeká na menší patra | – |
| V7: doučení nezhorší odpovědi | +1,65 bodu (±0,46) | **ano** |
| V1+ (oponent): obě větve ztratí nejvýš 1,5 bodu | 1,07 a 0,90 | ano |
| V2+ (oponent): stejná patra v obou větvích | 1,40× proti 1,35× | **ne** |
| V7+ (oponent): i dolní konec rozpětí nad −1 bod | +1,19 | ano |

*Křivka učení:* třídění naučeným znamením vyrostlo z 0,52 (náhoda) na 0,80 během první třetiny učení a dál se
nezlepšuje (0,80 až 0,84 v pěti dalších měřeních, na konci 0,81 v obou polovinách). Závěr je tedy z ustáleného
stavu, ne z krátkého běhu.

*Co to říká prostě:*

- **Naučené „vím / nevím“ doučené do hotového modelu malými přídavnými váhami skoro nic nepřidalo.** Patro si
  při stejné povolené ztrátě nechá 41 % otázek místo 39 %; úspora je 1,40× místo 1,35×. Kdyby patro přesně
  vědělo, kdy má pravdu, bylo by to 3,1×. Mezi skutečností a stropem tedy zůstává víc než dvojnásobek a tahle
  podoba učení ho nezavírá.
- **Stejný obraz jako v sérii G7** (hlavička přidaná k hotové rodině): hotový model o své chybě ví jen tolik,
  kolik prozradí prostý odstup dvou nejlepších odpovědí. Tentokrát to platí i pro doučení celého modelu, ne jen
  pro hlavičku nad zmrazeným stavem.
- **Doučení odpovědi nezhoršilo,** naopak o 1,65 bodu zlepšilo (model viděl otázky stejného druhu).
- **Úspora roste s velikostí vrcholu** (0,97× → 1,27× → 1,35× se stejným patrem), strop také (1,7× → 2,7× →
  3,1×). To je ve směru majitelovy hypotézy, ale zatím je to hlavně poměr velikostí; mez V3 se čte až s malými
  patry.

*Co se zavírá a co ne (konfigurace):* mez V1 nevyšla pro **hotové modely učené zvlášť, doučené malými přídavnými
váhami (7 300 otázek, jedno patro se 14 mld. vah), otázky s výběrem ze čtyř možností, znamení učené na vlastní
správnosti odpovědi**. Zavřené není: patra učená jako pyramida od začátku; znamení opřené o paměť (síť ví, že
k otázce nemá záznam; série G1 a G4t ukazují, že tohle se naučit dá); znamení učené na shodě s vrcholem místo
na vlastní správnosti; ověření odpovědi jinou cestou (žebřík, série G7b). O V2 a V5 se rozhodne až s menšími
patry.

*Další krok:* druhá část série (patra 0,5 až 7 mld. vah) doběhne kvůli mezím V3, V4 a V6; šíře oborů (V6) je
hlavní majitelova hypotéza o pyramidě. Zároveň se do plánu zapisuje nová otázka: **„vím / nevím“ z paměti místo
z vlastního pocitu sítě** (kapitola 6 H v plánu: pyramida × paměť). V malém světě to umíme změřit hned: patro
předá otázku výš, když k ní paměť nic nevrátí nebo vrátí záznam s nízkou jistotou.

**Druhá část, průběžně (00:10 UTC):** nejmenší patro (0,5 mld. vah) je hotové. Neupravené: 38,2 % správně,
jistota třídí správné od špatných na 0,64. Doučené: 40,0 a 41,1 % správně, naučené znamení 0,67 (na neupravených
odpovědích 0,67 a 0,69). Obraz je stejný jako u patra se 14 mld. vah: doučení odpovědi nezhorší a znamení přidá
jen kolem 0,03. Patro 1,8 mld. vah (00:20 UTC, první polovina): neupravené 45,1 % správně, jistota třídí na 0,68;
doučené 48,0 % správně, naučené znamení 0,72 (na neupravených odpovědích 0,73); druhá polovina: 47,1 % (neupravené
44,9 %), znamení 0,72. Patro 4 mld. vah, neupravené: 54,2 % správně, jistota třídí na 0,74; doučené (první polovina,
00:54 UTC): 56,2 % správně (neupravené 54,1 %), naučené znamení 0,75 (na neupravených odpovědích 0,77); druhá
polovina (01:06 UTC): 57,7 % správně (neupravené 54,3 %), naučené znamení 0,76 (prostý odstup doučeného modelu
0,75; na neupravených odpovědích 0,79). Patro 7 mld. vah, neupravené (01:17 UTC): 59,7 % správně, jistota třídí
na 0,77. Na všech patrech je tedy obraz stejný: doučení přidá 2 až 3 body správných odpovědí a znamení třídí
o 0,01 až 0,03 lépe než prostý odstup. Patro 7 mld. vah, doučené na první polovině (01:39 UTC): 62,2 % správně (neupravené 59,5 %), naučené znamení třídí 0,777, odstup doučeného 0,769, naučené znamení na neupravených odpovědích 0,804. Druhá polovina (02:00 UTC): 63,7 % správně (neupravené 60,0 %), naučené znamení 0,776, na neupravených
odpovědích 0,810.

#### Konečný výsledek celé série G13 (2. 1. 2027 02:10 UTC; závěr platí až po kontrole oponenta)

Obě části doběhly bez chyby (část b 122 minut), stroje jsou smazané. Data: větev `claude/adn-g1b-karta`, commit
`47f0bb15`, složky `results/g13/a` a `results/g13/b`; tabulku a meze počítá `pyramid_trained.py table` nad oběma
částmi dohromady. Patra jsou **neupravené** veřejné modely Qwen1.5 a jejich podoby s **naším** doučeným znamením
„vím / nevím“ (převzatý recept, malé přídavné váhy); vrcholy jsou neupravené modely téže rodiny z veřejných
záznamů. 14 042 otázek z 57 oborů; prahy se volí na jedné polovině, čte se z druhé.

| patro | neupravené: správně | doučené: správně | jistota třídí: prostý odstup | naučené znamení | naučené znamení na neupravených odpovědích |
|---|---|---|---|---|---|
| 0,5 mld. vah | 38,2 % | 40,5 % | 0,637 | 0,667 | 0,676 |
| 1,8 mld. | 45,1 % | 47,5 % | 0,680 | 0,715 | 0,728 |
| 4 mld. | 54,2 % | 56,9 % | 0,742 | 0,753 | 0,778 |
| 7 mld. | 59,7 % | 62,9 % | 0,771 | 0,777 | 0,807 |
| 14 mld. | 66,0 % | 67,6 % | 0,797 | 0,802 | 0,821 |

(„Třídí“ = jak často má správná odpověď vyšší jistotu než špatná; 0,5 je náhoda, 1 dokonalost.)

Úspora výpočtu proti samotnému vrcholu při povolené ztrátě 1 bod (modely zvlášť, vybraná patra):

| vrchol | strop (patro přesně ví, kdy neví) | neupravená patra, prostý odstup | doučená patra, naučené znamení |
|---|---|---|---|
| 14 mld. vah | 3,5× | 1,03× | 1,13× |
| 32 mld. | 4,7× | 1,09× | 1,15× |
| 72 mld. | 6,7× | 1,27× | 1,29× |
| 110 mld. | 7,3× (doučená patra 8,0×) | 1,35× | 1,40× |

| mez | výsledek | verdikt |
|---|---|---|
| V1: doučené patro 14 mld. si nechá aspoň o 10 bodů víc otázek | 41,2 % proti 38,9 % (+2,3 bodu) | nevyšla |
| V2: úspora s doučenými patry aspoň 1,5× větší než s neupravenými | 1,398× proti 1,354× | nevyšla |
| V3: u vrcholu 110 mld. aspoň 2× větší úspora než u vrcholu 14 mld. | 1,398× proti 1,125× | nevyšla (roste, ale ne dvojnásobně) |
| V4: dvě a víc pater pod vrcholem aspoň o 10 % lepší než jedno | 1,257× (patra 7 a 14 mld.) proti 1,398× (jen 14 mld.) | nevyšla |
| V5: aspoň 3× při ztrátě do 1 bodu | 1,398× při ztrátě 1,07 bodu | nevyšla |
| V6: podíl otázek vyřízených patry do 7 mld. vah se mezi nejlehčí a nejtěžší pětinou oborů liší aspoň o 30 bodů | 0 % a 0 % (vybraná pyramida má jen patro 14 mld.) | nevyšla |
| V7: doučení nezhorší odpovědi o víc než 1 bod | +2,3 / +2,4 / +2,7 / +3,2 / +1,7 bodu (zlepší) | **vyšla** |

Dodatečné kontroly podle posudku části 2 (zapsané před čtením výsledků): V1+, V3+ a V7+ vyšly, V2+, V4+ a V6+ ne.
Všech pět pater naráz s neupravenou jistotou je dražších než vrchol sám (0,91×; s naučeným znamením 0,97×).

*Co to říká prostě:*

- **Mezi stropem 7× až 8× a skutečností 1,4× leží jen jedna věc: model neví dost dobře, kdy se mýlí.** Znamení
  třídí na 0,64 až 0,82; doučení do hotového modelu ho zlepší o setiny. Víc pater se slabým znamením škodí:
  každé patro navíc stojí výpočet a málo otázek si nechá.
- **Majitelova hypotéza „čím větší vrchol, tím větší efekt“ ve směru platí:** strop roste z 3,5× na 7,3× až 8,0×
  a skutečná úspora z 1,03× na 1,35× (neupravená) a z 1,13× na 1,40× (doučená). Mez V3 (dvojnásobek) nevyšla.
- **Doučení znamení odpovědi nezhorší, zlepší je o 1,7 až 3,2 bodu** na všech pěti patrech. Pozor na výklad:
  doučovalo se na druhé polovině stejné sady otázek (stejný tvar úlohy), takže zlepšení je nejspíš zvyk na tvar
  otázek, ne vyšší inteligence. Pojistka V7 říká jen to, že učení znamení neškodí.
- **Lepší třídění samo úsporu nedalo.** Naučené znamení přenesené na neupravené odpovědi třídí lépe (0,82 proti
  0,80), ale úspora je stejná (1,345× proti 1,354×): o úspoře rozhoduje jen horní konec jistoty, kde si patro
  otázku smí nechat, a tam se znamení nezlepšilo.

*Pohled bez mezí: obory (2. 1. 2027 02:12 UTC; skript `experiments/vetev/g13_subjects.py`; dodatečné dělení,
čeká na oponenta).* Obory jsou seřazené podle toho, jak v nich odpovídá vrchol na polovině pro prahy; čte se
z druhé poloviny. Nejlehčí pětina = 11 oborů, kde má vrchol 91 % správně; nejtěžší pětina = 11 oborů s 59 %.

| pyramida (naučené znamení, vrchol 110 mld. vah) | otázky vyřízené pod vrcholem: nejtěžší / nejlehčí pětina oborů | z toho patry do 7 mld. vah | úspora: nejtěžší / nejlehčí pětina / vše |
|---|---|---|---|
| patro 14 mld. | 17,0 / 62,5 % | 0 / 0 % | 1,07× / **2,06×** / 1,40× |
| patra 7 a 14 mld. | 12,2 / 57,0 % | 10,3 / 47,5 % | 0,95× / 1,85× / 1,26× |
| patra 4, 7 a 14 mld. | 7,1 / 48,3 % | 5,5 / 39,1 % | 0,88× / 1,53× / 1,12× |
| všech pět pater | 3,3 / 33,1 % | 2,6 / 25,9 % | 0,83× / 1,18× / 0,97× |

- **Úspora silně závisí na oboru.** V nejlehčí pětině oborů vyřídí patro se 14 mld. vah 62 % otázek a ušetří
  2,06× při ztrátě 1,1 bodu; v nejtěžší pětině 17 % a neušetří skoro nic. Po oborech: dějepis, právo a
  psychologie 72 až 83 % otázek, matematika 3 až 6 %, morální úsudky 0 %. Po skupinách oborů: společenské vědy
  54 %, humanitní 34 %, přírodní vědy a technika 31 %.
- **Strop malých pater:** kdyby patro přesně vědělo, kdy neví, vyřídily by modely do 7 mld. vah (16× menší než
  vrchol) 69 % všech otázek; v nejlehčí pětině oborů 84 %, v nejtěžší 48 %.
- **U pyramidy se dvěma patry je rozdíl mezi nejlehčí a nejtěžší pětinou 37 bodů** (47,5 proti 10,3 % otázek
  vyřízených patry do 7 mld. vah). Mez V6 chtěla 30 bodů, ale byla definovaná na vybrané pyramidě (jen patro
  14 mld.), takže podle písmene nevyšla; tohle je dodatečný pohled, ne verdikt.
- **Co z toho plyne a co ne.** Pohled říká, *kde* pyramida šetří: v oborech, kde je i malý model dobrý. Neříká,
  že by stačilo přidat obor jako další vodítko k jistotě: to jsme zkoušeli výše (pohled z 00:10 UTC) a úsporu to
  nezvedlo (1,35× → 1,36×), protože jistota už informaci o oboru nese. Pro pyramidu po oborech (G14, G16) je
  užitečné číslo stropu: v lehkých oborech by malý díl stačil na 84 % otázek, v těžkých na 48 %. Jestli to síť
  z dílů po oborech, učená od začátku, opravdu vytěží, změří až G14; tam se díl vybírá podle tématu uvnitř jedné
  sítě, ne podle pocitu jistoty hotového modelu.

*Co se zavírá a co ne.* Zavírá se (v této konfiguraci): pyramida podle velikosti z hotových modelů jako pater, se
znamením „vím / nevím“ doučeným dodatečně malými přídavnými váhami, jeden práh pro všechny obory, otázky
s výběrem ze čtyř možností, rodina Qwen1.5, vrchol do 110 mld. vah. Zavřené není: patra učená společně od
začátku jako jedna síť; znamení opřené o paměť ověřených faktů nebo o výpočet mimo síť; rozhodování podle oboru
(pyramida po oborech, G14 a G16); otázky s volnou odpovědí; vrcholy nad 110 mld. vah.
Zbývá druhá polovina (konec kolem 02:00 UTC).

**Rešerše a pohled bez meze k té nové otázce (2. 1. 2027, 00:10 UTC).**

*Co už existuje (z výsledků hledání, práce nečteny celé):* rozhodovač, který se podívá na nejpodobnější dřívější
otázky a jejich výsledek, je stejně dobrý jako složitě učené rozhodovače
([2505.12601](https://arxiv.org/abs/2505.12601)); kaskáda se silným modelem jako učitelem a pamětí podobných
otázek ([Inter-Cascade](https://arxiv.org/abs/2509.22984)); malý model učený s vědomím kaskády
([2406.00060](https://arxiv.org/abs/2406.00060)). Zároveň dvě práce z roku 2026 říkají, že všechny tyhle
rozhodovače končí v úzkém pásmu hluboko pod dokonalým výběrem, protože modely chybují na stejných otázkách
([2606.07587](https://arxiv.org/abs/2606.07587), [2606.27288](https://arxiv.org/abs/2606.27288)). Převzato jako
díl E26 a slepá cesta E18 v dokumentu 16.

*Pohled na našich datech* (skript `pyramid_outcomes.py`; patro se 14 mld. vah, vrchol 110 mld., povolená ztráta
1 bod; paměť výsledků se plní z jedné poloviny otázek, čte se na druhé; není to mez):

| podle čeho patro rozhoduje, jestli odpoví samo | třídění správných od špatných | nechá si otázek | úspora výpočtu |
|---|---|---|---|
| prostá jistota (odstup dvou nejlepších odpovědí) | 0,795 | 38,9 % | 1,35× |
| jistota + jak se patru v tom oboru dařilo dřív | 0,804 | 38,9 % | 1,35× |
| jistota + výsledek 20 nejpodobnějších dřívějších otázek | 0,799 | 38,3 % | 1,34× |
| jistota + obor + podobné otázky | 0,804 | 39,0 % | 1,36× |
| jen dřívější výsledky v oboru (bez jistoty) | 0,692 | 9,2 % | 0,97× |
| dokonalé předání (strop) | 1 | 80 % | 3,1× |

*Co to říká:* paměť minulých výsledků nad prostou jistotu nic nepřidala, stejně jako doučené znamení. U hotových
modelů se znalostními otázkami s výběrem odpovědi je tedy kaskáda „malé patro → velký vrchol“ na 1,35× až 1,4×
a cizí práce říkají totéž. **Řád odtud nepřijde, dokud patro neumí svou chybu poznat jinak než pocitem.**

*Co z toho plyne pro stavbu (zapsáno do plánu, kap. 6 G):*

1. **Pyramida po oborech** (majitel: „na velikost cihly nepotřebuji biologii“) na znalosti vlastní chyby nestojí:
   díly se vybírají podle tématu, a to se naučit dá (převzato: směs odborníků počítá pětinu vah). Hlavní váha
   pyramidy se proto přesouvá na sérii G14 (díly po oborech, počet dílů podle úkolu, růst) a G16.
2. **Pyramida podle velikosti** zůstává jako doplněk s úsporou 1,35× až 1,5×, dokud se neukáže jiný zdroj
   znamení: patra učená společně od začátku, nebo ověření odpovědi mimo síť (paměť faktů s jistotou, výpočet).
3. Otázka „vím / nevím z paměti“ se měří tam, kde paměť opravdu nese odpověď: ve světě pravidel s pamětí (díl
   bez záznamu v paměti předá výš) jako součást druhé vlny G14, ne na otázkách s výběrem ze čtyř možností.

## 16. Série G14: pyramida po oborech, která roste podle zaplnění (návrh)

> **Po posudku oponenta, část 2 (1. 1. 2027):** měřidla zaplnění, navržené meze a první zjištění ze zkoušky kódu
> (zamčení starých dílů nestačí, musí se chránit i staré směrování) jsou v kapitole 19.

Tohle je návrh. Meze se zapíšou před prvním během, až bude znát výsledek série G13 (jaká podoba naučeného „vím /
nevím“ funguje). Pokus je v umělém světě pravidel, aby šel učit od začátku a do hloubky.

### Co říká majitel (1. 1. 2027 večer)

1. Otázka nemusí jít až nahoru ani do šířky. Počítají jen díly oborů, které potřebuje: na velikost cihly
   matematika a stavba, ne biologie. To je hlavní úspora.
2. Počet dílů nemá strop. Začne se jedním nebo dvěma a podle úkolu se přibírá, u složité úlohy třeba 80 % sítě.
3. Spodní patra přibývají a doučují se po oborech; z pyramidy se stává diamant.
4. Pravidlo růstu: díl, jehož kombinace jsou z 80 % plné, si vyžádá nový díl. Když jsou plné dva sousední díly,
   vznikne mezi nimi díl do strany (oddělí se obor). Když je plný jen jeden, vzniknou pod ním jeden až dva díly,
   stejně velké jako on.

### Co je převzaté a co nové

- Převzato ([plán stavby](16-plan-stavby.md)): výběr jen několika odborníků na každý kousek vstupu a jejich
  různá velikost (E16, E18); přidání odborníka při novém oboru se zamčenými starými (E21; předpis U21); u malých
  třídicích map růst do strany mezi dvě nejzatíženější jednotky a dolů pod přetíženou jednotku (E20).
- Nové (díry E-14, E-15): počet dílů podle úkolu řízený naučeným „vím / nevím“; růst dílů jazykové sítě podle
  změřeného zaplnění, s rozhodnutím „do strany, nebo dolů“; měřidlo zaplnění, které se dá číst za provozu.

### Jak se majitelovo pravidlo převede na síť

| Majitel | V síti |
|---|---|
| díl (buňka) | skupina neuronů střední vrstvy se svým řádkem ukazatele; ukazatel podle vstupu vybírá, které díly se počítají (`net.py`: `groups`, `active`) |
| počet dílů bez stropu | při učení se počet počítaných dílů losuje (1, 2, 4 … všechny), takže síť umí odpovědět s libovolným počtem; při odpovídání začne jedním dílem a přibírá, dokud výstup jistoty neřekne „vím“ |
| zaplnění dílu | pozorovatelné: podíl provozu, který dílem prochází, a chyba na otázkách, které vyřizuje; u dílu se šachovnicí navíc podíl kombinací tabulky v užívání. Pravdivé (jen v umělém světě): kolik bitů pravidel dílem prochází proti tomu, kolik jich unese (3,6 bitu na váhu, převzato) |
| sousední díly | díly s nejpodobnějšími řádky ukazatele (berou podobné otázky) |
| dva plní sousedé → díl do strany | nový díl začíná jako průměr obou sousedů a jeho ukazatel leží mezi jejich ukazateli; bere část provozu obou |
| jeden plný → jeden až dva díly pod ním | nové díly začínají jako kopie rodiče s mírně posunutým ukazatelem; dělí si jeho provoz |
| staré se nepřepisuje | staré díly, pozornost i slovník se zamknou; učí se jen nové díly a jejich ukazatele (předpis U21) |

### Svět a podoby

- Svět pravidel s pamětí (jako série G1b, G3a). Pravidla jsou rozdělená do oborů; obory jsou různě velké a různě
  často tázané, aby zátěž dílů nebyla rovnoměrná. Úlohy jsou na jeden obor (jeden krok) a na dva obory za sebou.
- Šíře: 4, 16 a 64 oborů při stejné velikosti jednoho dílu. Počet dílů roste se šíří; měří se, jestli počet
  dílů potřebných na jednu otázku zůstává stejný (pak úspora roste se šíří, jak říká majitel).
- Růst: síť začne menší, než svět potřebuje. Po naučení se změří zaplnění a přidá se stejný počet dílů třemi
  způsoby: podle majitelova pravidla, náhodně, a rovnoměrným zdvojením. Vedle nich stojí síť stejné konečné
  velikosti učená od začátku a síť bez růstu.
- Nové obory: po naučení přijdou obory, které síť neviděla. Přidají se díly podle pravidla, staré se zamknou;
  kontrola je doučení celé sítě bez zamčení.

### Co se bude měřit (otázky; meze až před prvním během)

1. Při jakém podílu počítaných dílů odpovídá síť se „žebříkem podle jistoty“ stejně jako celá síť (do 1 bodu), a
   o kolik je lepší než síť s pevným počtem dílů při stejném průměrném výpočtu.
2. Jestli úlohy na dva obory berou víc dílů než úlohy na jeden, bez ručního nastavení.
3. Jestli úspora roste se šíří: 64 oborů proti 4 oborům.
4. Jestli pozorovatelné měřidlo zaplnění pozná díly, které jsou podle pravdivého měřidla plné z 80 % a víc.
5. Jestli růst podle pravidla dá po stejném doučení lepší síť než náhodné přidání stejného počtu dílů.
6. Kolik starých znalostí zůstane po růstu se zamčenými starými díly a kolik po doučení celé sítě.

### Meze (zapsané 1. 1. 2027 ve 23:50 UTC, před prvním během na kartě)

Meze R1 až R4 navrhl oponent (část 2) a přebíráme je. Čtou se na otázkách z nových oborů (jeden krok, celá síť)
a na otázkách ze starých oborů; všechny srovnávané běhy mají stejný počet přidaných čísel a stejné doučení.
Pět losování světa; jedno losování je jen předběžné.

- **R0 platnost:** síť před růstem odvodí na starých oborech aspoň 80 %; jinak se změní velikost světa.
- **R1 pravidlo proti náhodě:** růst podle majitelova pravidla (provoz × chybovost) je na nových oborech aspoň
  o 3 body lepší než přidání stejného počtu náhodných dílů.
- **R2 pravidlo proti pouhému provozu:** je aspoň o 2 body lepší než růst jen podle toho, jak často je díl
  první volbou.
- **R3 staré znalosti:** staré obory se po růstu (staré díly zamčené, polovina otázek při doučení ze starých
  oborů) zhorší nejvýš o 1 bod.
- **R4 opakovatelnost:** R1 až R3 vyjdou aspoň ve čtyřech z pěti losování.
- **R5 zamčení samo nestačí** (naše zjištění ze zkoušky kódu): bez opakování starých otázek spadnou staré obory
  aspoň o 10 bodů, i když jsou staré díly zamčené.
- **R6 růst nestojí kvalitu:** síť, která vyrostla podle pravidla, je na nových i starých oborech nejvýš 3 body
  pod sítí konečné velikosti učenou na všech oborech od začátku.
- **R7 šíře** (hypotéza majitele): při 64 oborech stačí žebříku podle jistoty (ztráta nejvýš 1 bod proti celé
  síti) nejvýš poloviční podíl výpočtu než při 4 oborech.
- **R8 víc oborů, víc dílů:** úlohy na dva obory berou v průměru aspoň o čtvrtinu víc dílů než úlohy na jeden.

- **R9 růst v síti, která je na svůj svět malá** (druhá část skriptu; zapsáno 2. 1. 2027 v 00:20 UTC, stále před
  prvním během): po přidání stejného počtu dílů je růst podle pravidla na všech otázkách aspoň o 3 body nad
  náhodným přidáním a aspoň o 2 body nad růstem jen podle provozu; rovnoměrné zdvojení je kontrola bez meze.
- **R10 platnost podle křivky učení** (poučení ze série G3a): verdikt R1 až R3 a R9 se vynese jen u běhů, jejichž
  hlavní číslo se mezi posledními dvěma body křivky změnilo o méně než 2 body; jinak se zapíše „nedoučeno“
  a učení se prodlouží.

Které běhy skriptu `run14.sh` se k mezím čtou: R1 až R4 z běhů `n_ruler`, `n_usager`, `n_randomr` (růst s opakováním
starých otázek); R5 z běhů `n_rule` a `n_random` proti `n_base`; R6 z `n_ruler` proti `n_whole`; R7 a R8 z běhů
`b_a4`, `b_a16`, `b_a64`; R9 z běhů `c_rule`, `c_usage`, `c_random`, `c_double`.

Když R1 i R2 nevyjdou, majitelovo pravidlo růstu nemá **v této konfiguraci** (svět pravidel, 16 oborů, díly po
16 neuronech, síť tří vrstev šířky 64, nový díl jako kopie nebo průměr sousedů) výhodu proti prostému přidání
kapacity. Jiná měřidla zaplnění (střet gradientů, zapomínání, přínos zkušebně přidané kapacity) zůstávají
otevřená.

**Stav (2. 1. 2027, 00:20 UTC):** zkouška celého skriptu v malém na počítači bez karty prošla: všech 23 běhů
doběhlo, žádná chyba, výsledná tabulka má sloupce pro všechny meze a každý běh si ukládá křivku učení (pro R10).
Čísla z té zkoušky nejsou výsledek: síť byla tak malá a učení tak krátké, že se skoro nic nenaučila; zkouška
ověřuje jen, že skript doběhne celý. Série čeká na místo na kartě a na kredit (pět losování).

### Co série říct může a co ne

- Může říct, jestli má majitelovo pravidlo růstu výhodu proti prostému přidání kapacity a jestli se počet dílů
  dá řídit naučeným „vím / nevím“. Je to malý umělý svět; o velkém jazykovém modelu rozhodne až stavba.
- „Dolů“ a „do strany“ se tu liší tím, odkud nový díl začíná a čí provoz přebírá. Stromová stavba s vlastním
  ukazatelem v každém rodiči je další krok, když tahle podoba vyjde.

### Druhá vlna: „vím / nevím“ z paměti (návrh, 2. 1. 2027 00:55 UTC; meze až před prvním během)

**Co už víme a neměří se znovu:**

- Síť učená s pamětí, která jí při učení občas chybí nebo lže, se naučí říct „nevím“, když záznam nemá (svět
  faktů, kapitoly 3 a 4; na skutečných otázkách série G1, kapitola 5). To je znamení z paměti v naučené podobě.
- Znamení z paměti **podobných otázek** u hotového studenta nic nedává (kapitola 10, meze E1 až E3 nevyšly).
- Vlastní pocit hotového modelu dává pyramidě podle velikosti 1,35× až 1,4× (kapitola 15).

**Co je nové a má cenu měřit:** jestli díl, který pro otázku nemá v paměti potřebný fakt, **předá otázku jinému
dílu nebo výš místo hádání**, a jestli se tím celá pyramida po oborech dostane blíž ke stropu než s vlastní
jistotou dílu. Svět pravidel to dovolí nastavit přesně:

- Každý díl má vlastní buňku paměti se svými obory (majitelovo „jedna adresa pro paměť i díl“, díra E-16).
  Pokrytí se nastavuje: díl má v buňce 100, 70 nebo 40 % faktů svého oboru.
- Tři způsoby, jak díl pozná, že má předat: (1) vlastní jistota odpovědi (jako první vlna); (2) paměť nevrátila
  záznam nebo vrátila záznam s nízkou jistotou (naučené od začátku, síť má pro to zvláštní výstup); (3) obojí.
- Měří se podíl výpočtu při ztrátě nejvýš 1 bod proti celé síti se všemi fakty, a strop (dokonalé předání).
- Povinné kontroly: díl s úplnou pamětí (znamení z paměti pak nemá co hlásit); záznamy přeházené mezi buňkami
  (adresa nesmí fungovat náhodou); stejný počet kroků učení pro všechny tři způsoby.

**Pořadí a cena:** až po první vlně G14 (meze R0 až R10), ze stejného kódu; jedno losování odhadem 2 až 3 USD.
Do té doby se u každého nového běhu se skutečným modelem ukládá ke každé odpovědi i vlastní jistota sítě
(předpis U18), aby šlo obě znamení srovnat na stejných otázkách.

## 17. Šachovnice uvnitř pyramidy a pyramida i pro paměť (návrh majitele, 1. 1. 2027 večer)

Návrh. Meze se zapíšou před prvním během; pořadí je až po sériích G13 (pyramida s naučeným „vím / nevím“), G3b
(kolik políček sčítat) a G14 (růst podle zaplnění).

### Co říká majitel

1. Nejzajímavější může být kombinace: každá cihla pyramidy má váhy ze šachovnice (součet několika políček jedné
   tabulky), všechno naučené.
2. Pyramida je myšlená pro váhy i pro paměť. Pro obojí platí stejné pravidlo buněk, rozšiřování a organického
   růstu.
3. Pokud byla pyramida na paměti zavřená zkouškou bez učení, byla zavřená špatně.

### Co bylo u pyramidy na paměti zavřeno a v jaké podobě

Kola R12 až R16 (Codex, před tímto plánem): paměť byla tabulka četností „co následuje po posledních pěti
bajtech“, rozdělená na čtyři obory s řadičem (R12), doplněná stromem 64 × 16 až 65 536 listů (R13, R14) a růstem
a odkládáním větví hashované paměti na náhodných klíčích (R16). Měřila se předpověď dalšího bajtu na 10 MB textu.
Vyšlo zlepšení 0,4 až 3 % při stejné velikosti a několikrát pomalejší běh.

**V těch kolech nebyla žádná neuronová síť, která by se s pamětí učila.** Tabulka se plnila počítáním a četla
pevným pravidlem. Majitel má tedy pravdu: zavřená je jen tahle podoba (bajtové tabulky bez učené sítě, 10 MB
textu). Naučená podoba zavřená není a podle pravidla 12 se musí změřit: síť učená s pamětí, která je rozdělená do
buněk pod adresou, čte z ní jen potřebné buňky a paměť roste dělením plných buněk. V tabulce slepých cest
(README, kap. 7) je to opraveno.

### Co je převzaté (z výsledků hledání 1. 1. 2027; práce nečteny celé)

- **Paměť od hrubého k jemnému:** hledání nejdřív v hrubých buňkách, potom uvnitř vybrané buňky, je běžná stavba
  vektorových databází. Strom souhrnů nad texty čtený v několika úrovních
  ([RAPTOR](https://arxiv.org/abs/2401.18059)) a strom paměti, který roste za provozu vkládáním nových uzlů
  ([MemTree](https://arxiv.org/abs/2410.14052)).
- **Dělení plné buňky paměti:** když buňka přeroste, rozdělí se a záznamy na hranici se přeřadí sousedům; jde to
  za provozu bez přestavby celku ([SPFresh](https://arxiv.org/abs/2410.14452)). To je majitelovo pravidlo růstu
  pro paměť v hotové podobě; přebírá se.
- **Tabulky a hrubé váhy po odbornících u hotových modelů:** společná část odborníků držená zvlášť a zbytek
  v tabulkách ([KBVQ-MoE](https://arxiv.org/abs/2602.11184)); přesnost volená podle odborníka
  ([MatMoE](https://arxiv.org/abs/2611.01704)). Vždy převod hotového modelu, ne učení od začátku.

### Co je nové

- **Jedna adresa a jedno pravidlo růstu pro paměť i síť** (nový prvek 1 a díra E-16): nový obor znamená novou
  buňku paměti a zároveň nový díl sítě pod stejnou adresou. Nenašlo se.
- **Šachovnice uvnitř dílů pyramidy, učená od začátku** (díra E-17): všechny díly čtou z jedné tabulky čísel,
  takže nový díl stojí jen adresy; počet sčítaných políček může být u každého dílu jiný (malé díly hrubší, velké
  jemnější); zaplnění tabulky (podíl kombinací v užívání) je přímo měřidlo, které spouští růst.

### Dvě série

- **G15: pyramida paměti v naučené podobě.** Svět faktů a pravidel; paměť rozdělená do buněk pod adresou, síť
  učená s ní. Měří se: kolik buněk je třeba přečíst na jednu otázku při stejné přesnosti jako s celou pamětí;
  jestli dělení plné buňky (převzaté) drží přesnost, když paměť roste desetkrát; jestli společná adresa pro
  buňky paměti a díly sítě stojí přesnost proti dvěma odděleným adresám.
- **G16: šachovnice × pyramida.** Síť z dílů po oborech (G14), váhy dílů ze šachovnice v podobě, kterou vybere
  G3b. Měří se: megabajty × výpočet proti přesné síti se všemi díly při stejné kvalitě (násobí se obě úspory,
  nebo se požírají?); kolik megabajtů stojí nový díl se společnou tabulkou a s vlastní; jestli zaplnění tabulky
  pozná plný díl stejně dobře jako pravdivé měřidlo.

**Upřesnění majitele (1. 1. 2027, 22:30 UTC):** i kdyby šachovnice sama vyšla jen stejně jako běžná síť, může mít
hlavní přínos až v pyramidě. Série G16 se proto pouští se šachovnicí vždy, když šachovnice v G3b není zřetelně
horší než přesná síť při stejných megabajtech. Hlavní srovnání je při stejných megabajtech:

- pyramida z přesných dílů (méně dílů);
- pyramida z dílů se šachovnicí a jednou společnou tabulkou (víc dílů za stejné megabajty, protože nový díl stojí
  jen adresy);
- přesná síť bez dílů.

Pyramida šetří výpočet, ale stojí místo (dílů je víc, než kolik jich jedna otázka použije). Šachovnice šetří
místo. Otázka je, jestli se to složí: víc užších odborných dílů při stejném souboru a stejném výpočtu na otázku
dá lepší odpovědi než méně přesných dílů.

Když šachovnice v G3b vyjde zřetelně hůř, dostanou díly převzaté hrubé váhy (tři hodnoty nebo 4 bity), zaplnění
se měří provozem a chybou dílu a kombinace s pyramidou se měří i tak.

## 18. Váha s více hodnotami podle dotazu a koeficient směru (původní myšlenka majitele; návrh série G17)

Majitel (1. 1. 2027, 23:00 UTC) připomněl jednu ze svých prvních myšlenek, ze které celý projekt vyšel (ADN =
„Adaptive Directional Network“). Vše naučené, nic přidaného na hotovou síť:

1. **Sady.** Každá váha má víc hodnot (3, 5, 8 i víc). Podle druhu dotazu, zjištěného třeba z první vrstvy, se
   určí, která sada hodnot platí (sada 1, sada 2, sada 3).
2. **Koeficient směru.** Váha má jednu hodnotu, ale podle dotazu se k ní přidá koeficient, který ji upraví. Vah
   je stejně, a přesto má každá víc účinných hodnot.

### Jak se to kdysi zkoušelo (dohledáno v historii, commit `e863fdf3`, kola R01 až R09 s Codexem)

- **Učené to bylo, ale v maličkém a krátce.** Kolo R01: síť s 22 320 vahami, osm směrů, dva aktivní, 674 krátkých
  tréninků na procesoru, umělá úloha s permutacemi. Kolo R09 (text): sítě s 5 miliony vah viděly za celý trénink
  196 608 znaků, tedy asi minutu učení. Dvakrát větší běžná síť tam vyšla *hůř* než menší a prostá tabulka četností
  porazila všechny sítě. Z tak krátkého učení se o žádné podobě sítě nedá nic říct.
- **Podoba:** ke společnému bloku čtyři malé přídavné matice (hodnost nejvýš 4), koeficienty podle vybraných
  směrů. Počítaly se vždy všechny, takže úspora výpočtu se neměřila.
- **Výsledek tehdy:** rozdíl −0,19 % (v šumu). V plánu to bylo vedené jako slepá cesta „směrování (R01–R09)“.
- **Oprava:** slepá cesta platí jen pro tuto konfiguraci (sítě do 5 milionů vah, minuty učení na procesoru, čtyři
  malé přídavné matice). Podoba učená do hloubky na větší síti zavřená není. Tabulka slepých cest je opravená.
- Starý rozbor (tehdejší dokument 03) měl jednu věcnou pravdu, která platí dál: N uložených čísel neunese 2N
  nezávislých čísel. Víc úplných sad vah stojí stejně megabajtů jako víc neuronů. Úspora tedy vzniká jen tam,
  kde sady něco sdílejí, a ve výpočtu (počítá se jen jedna sada).

### Co je převzaté (rešerše 1. 1. 2027; z výsledků hledání, práce nečteny celé, čísla nepřevzata)

- **Víc úplných sad vah, jedna vybraná podle vstupu** je směs odborníků: dnes běžný díl velkých modelů a vrstva 2
  naší stavby. Majitelova myšlenka v této podobě tedy ve světě funguje; u nás ji ve velkém měří G13 a G14.
- Sady smíchané do jedné podle vstupu, pak jeden výpočet: [CondConv](https://arxiv.org/abs/1904.04971),
  [SMEAR](https://arxiv.org/abs/2306.03745); míchání pro každý kousek textu zvlášť je drahé
  ([IntBMoE](https://arxiv.org/abs/2609.21346)).
- **Jedna společná váha krát malý koeficient pro řádek a sloupec** (přesně „koeficient směru“):
  [BatchEnsemble](https://arxiv.org/abs/2002.06715). Koeficienty tam ale patří pevně členu souboru sítí, nevybírá
  je dotaz. [Kritika z roku 2026](https://arxiv.org/abs/2601.16936): takové sady jsou jen úzká podmnožina toho,
  co umí nezávislé sítě.
- Odborníci jako malé přídavné matice s výběrem podle vstupu, u doladění hotových modelů:
  [T-REX](https://arxiv.org/abs/2404.08985). Odborníci se společným základem a malým zbytkem:
  [skupiny odborníků](https://arxiv.org/abs/2510.02345), [DeRS](https://arxiv.org/abs/2503.01359). Odborníci
  vybíraní z jedné společné zásoby řádků: [Wonderful Matrices](https://arxiv.org/abs/2412.11834).

### Co rešerše nenašla (díra E-18)

1. Síť učená od začátku, kde koeficient směru vybírá **dotaz** (z první vrstvy nebo pro každý kousek textu) z K
   naučených sad, srovnaná s běžnou sítí při stejných megabajtech a stejném výpočtu.
2. Sady hodnot jako **sady adres do jedné společné tabulky** (šachovnice): další sada stojí jen adresy.

### Návrh série G17

Svět pravidel s obory (stejný jako G14, aby se čísla dala srovnat); všechno učené od prvního kroku; stejné
megabajty a počítaný výpočet na otázku. Podoby:

| Podoba | Co má každá váha | Co stojí navíc |
|---|---|---|
| běžná síť | jednu hodnotu | nic |
| koeficient směru, K = 4 / 16 / 64 sad | jednu hodnotu × koeficient řádku × koeficient sloupce ze sady, kterou vybere dotaz | K × (řádky + sloupce) čísel, pod 1 % souboru |
| totéž, sadu vybírá jen první vrstva jednou za otázku | jako výše (majitelova podoba „podle druhu dotazu“) | jako výše |
| sady adres do jedné tabulky, K = 2 / 4 / 8 | K hodnot, každá je adresa do společné tabulky | K × bity adresy |
| úplné sady (díly pyramidy ze série G14) | K nezávislých hodnot | K× megabajty |
| malé přídavné matice (podoba z R01, známá) | jednu hodnotu + směs K malých matic | K malých matic |

Hlavní otázky: o kolik koeficient směru zvedne odvozování proti běžné síti stejné velikosti; kolik z náskoku
úplných sad dá koeficient směru skoro zadarmo; jestli stačí výběr sady jednou za otázku. Meze se zapíšou před
prvním během. Pořadí: po G3b (podoba tabulky) a G14 (díly), protože z nich bere svět, kód a srovnávací sítě.

### Doplnění majitele (1. 1. 2027, 23:00 až 23:10 UTC) a první vlna pokusu

Majitel doplnil dvě věci. (1) Hodnoty vah mohou přicházet z paměti: když se rozsvítí paměťové buňky jedné oblasti,
váhy se nastaví jedním způsobem, při jiné oblasti jinak; všechno naučené. (2) Díra E-18 ho zaujala: „určitě to
ověř“. Pokus proto jde na kartu hned, jak se uvolní místo, před G14.

**Co už ve světě je** (jen z výsledků hledání 1. 1. 2027, práce nečteny celé, čísla nepřevzata):

- Dohledaný text převedený na malé přídavné matice místo vložení do zadání:
  [směrování mezi přídavnými maticemi](https://arxiv.org/abs/2511.17044),
  [DyPRAG](https://neurips.cc/virtual/2026/165648) (pomocná síť převádí dohledaný dokument na matice),
  [rozbor mezí](https://arxiv.org/abs/2510.12668) (převod text zhušťuje a ztrácí podrobnosti). Dělá se to na
  hotovém modelu a matice nesou obsah dokumentu, ne nastavení pro obor.
- Paměť, která radí směrování: [kNN-MoE](https://arxiv.org/abs/2601.02144) (uložené klíče říkají, kterého
  odborníka vzít; paměť se staví zvlášť, neučí se se sítí).
- Naučená paměť rozdělená na kapitoly se směrovačem ([Mixture of Chapters](https://iclr.cc/virtual/2026/10022395))
  a vektory z paměti přičítané do vnitřního stavu ([MeKi](https://arxiv.org/abs/2602.03359)): vybírá se paměť,
  váhy se nemění.

**Díra E-19 (nenalezeno):** jedna naučená adresa, která vybere zároveň buňku paměti i nastavení vah pro tu oblast
(sadu koeficientů nebo díly), u sítě učené od začátku, a obojí roste společně. Oponent (část 2, kap. 17) ji
nezávisle uvádí mezi místy s vysokou možnou původností.

**Přesná podoba koeficientu směru v kódu** (`net.py`, nastavení `sets=K`): uložené váhy prostřední vrstvy bloku
zůstávají jedny. Každá z K sad má koeficient pro každý sloupec obou matic prostřední vrstvy. Účinná váha je
uložená váha krát koeficient sady, takže jedna uložená váha má K účinných hodnot. Sadu vybírá:

- `each`: malý naučený ukazatel v každém bloku;
- `first`: první blok jednou pro všechny bloky (majitelova podoba „z první vrstvy“);
- `cell`: buňka paměti, která se četla. V tomto pokusu je to obor pravidla a adresa je daná; učená adresa přijde
  se sérií G15.

Na token se bere jedna sada (gradient prochází, jako by výběr byl měkký); `set_soft=1` sady míchá. Všechny sady
začínají stejně (koeficient 1) a učí se se sítí od prvního kroku.

**Kolik to stojí.** Sada stojí d + h čísel na blok (d je šířka, h počet neuronů prostřední vrstvy). U velkého
modelu (d v tisících) je to setina procenta souboru na sadu, 64 sad je pod 1 %. U malé zkušební sítě (d = 32) je
to 0,7 % na sadu, 16 sad asi 10 %. Proto se srovnává s křivkou běžných sítí různé šířky při stejných megabajtech,
ne se sítí stejné šířky. Počet uložených čísel omezuje, kolik náhodných faktů se do sítě vejde; to koeficient
nezmění. Pomoci může tam, kde se obory o společné váhy přetahují.

**První vlna** (`adn/gpu/run17.sh`, obal `adn/gpu/g17.sh`). Svět pravidel s oddělenými generátory: 20 000 věcí
s fakty v paměti, 200 pravidel v 8 oborech (pravidla jednoho oboru sdílejí polovinu políček svých tabulek). Sítě
tří vrstev. Každý běh se učí v blocích po 32 milionech otázek, dokud se hlavní číslo mezi dvěma bloky pohne o méně
než 2 body (nejvýš 4 bloky, tedy 128 milionů otázek; jinak se zapíše „neustáleno“). Hlavní číslo: odvozování na dvojicích (věc, pravidlo),
na které se při učení nikdo neptal.

| Běh | Co to je |
|---|---|
| p, šířka 24 až 64 | běžná síť: křivka „megabajty → odvozování“ |
| e, šířka 32 (K = 4, 16, 64) a 40 (K = 16) | koeficient směru, sadu vybírá každý blok |
| f, šířka 32 (K = 4, 16, 64) | sadu vybírá první blok pro všechny |
| c, šířka 32 a 40 (K = 8, jedna sada na obor) | sadu určuje buňka paměti (obor pravidla) |
| s, šířka 32, K = 16 | sady míchané měkce |
| zp, ze, šířka 32 | běžná síť a koeficient (K = 16) ve světě bez oborů: je to druhem otázky, nebo jen čísly navíc? |
| u, 8 a 16 dílů | úplné sady neuronů (díly vybírané ukazatelem, 2 aktivní): výpočet jako šířka 32, megabajtů víc |

**Meze** (zapsané 1. 1. 2027 ve 23:25 UTC, před prvním během). Čtou se na nejmenší šířce z 32 a 40, kde běžná síť
po ustálení odvodí 20 až 90 %; když taková není, série neplatí a změní se velikost světa.

- **S1 koeficient směru pomáhá při stejných megabajtech:** nejlepší z běhů „e“ a „f“ odvodí aspoň o 10 bodů víc,
  než kolik dává křivka běžných sítí při stejných megabajtech. Ve všech třech losováních (jedno losování =
  předběžně).
- **S2 úspora megabajtů:** běžná síť potřebuje na stejné odvozování aspoň 1,5× víc megabajtů (čteno z křivky).
- **S3 stačí výběr z první vrstvy:** „f“ je nejvýš 5 bodů pod „e“ při stejném K.
- **S4 sadu může určit paměť:** „c“ je aspoň o 10 bodů nad křivkou běžných sítí a nejvýš 5 bodů pod nejlepším
  naučeným výběrem.
- **S5 jde o druh otázky:** ve světě bez oborů je přínos „ze“ proti „zp“ nejvýš poloviční proti přínosu ve světě
  s obory (stejná šířka, K = 16).
- **S6 kolik z úplných sad skoro zadarmo:** přínos koeficientu proti běžné síti stejné šířky je aspoň 30 %
  přínosu úplných sad (běhy „u“).
- **S7 sady sledují obory:** u naučeného výběru leží aspoň 50 % otázek v hlavním oboru své sady (náhodou asi
  20 %).

Když S1 nevyjde, koeficient směru vybíraný dotazem megabajty nešetří **v této konfiguraci** (síť tří vrstev šířky
32 až 40, 200 pravidel v 8 oborech, fakta v paměti, učení do ustálení) a zapíše se jako slepá cesta s touto
konfigurací. Sady adres do jedné tabulky se měří spolu s G16 (díly se společnou tabulkou).

Stav 2. 1. 2027 00:05 UTC: kód běží ve všech podobách a celý skript v malém na procesoru doběhl bez chyby (26 běhů, všechny bloky ustálené; jen kontrola chodu). První losování
půjde na kartu, až se uvolní místo; další dvě po dobití kreditu.

**Zkouška na kartě, 2. 1. 2027 00:59 UTC: spadla, opraveno.** Stroj `adn-g17w0` pustil šest malých zkušebních
běhů; pět doběhlo, šestý (srovnávací podoba se skupinami, `trial_u`) spadl na chybě v kódu: jeden řádek v `net.py`
počítal podíl využití skupin na procesoru, i když síť běžela na kartě. Na procesoru se to neprojeví, proto to
zkouška v malém neodhalila. Stroj se sám zastavil, nic dalšího nepustil a pomocná relace ho po 8 minutách smazala
(asi 0,08 USD). Oprava: commit `4a4bc6ea` (řádek počítá na zařízení vstupu a dává stejná čísla jako předtím;
stejnou věc jsem opravil u kvantilu tabulky a ve skriptu série G14). Série jde na kartu znovu s opraveným kódem.
**Druhá zkouška na kartě, 01:32 UTC: prošla celá** (stroj `adn-g17w0`, commit `4a4bc6ea`, pojistka 08:27); běhy
prvního losování jedou.
Poučení pro další skripty: před odesláním projít všechna místa, kde vzniká nové pole čísel bez udání zařízení.

**První čísla z karty (2. 1. 2027 02:29 UTC, losování 0, první blok 32 milionů otázek; neustáleno):** hotové jsou
zatím jen srovnávací běžné sítě (bez koeficientu), proti kterým se nová váha měří.

| běžná síť | megabajty | výpočet na kousek | odvodí | dva kroky | křivka odvození |
|---|---|---|---|---|---|
| šířka 32 | 0,111 | 56 tisíc násobení | 69,1 % | 34,0 % | 51,6 → 58,0 → 64,2 → 69,1 |
| šířka 48 | 0,221 | 112 tisíc | 98,9 % | 50,8 % | 63,3 → 79,4 → 93,1 → 98,9 |
| šířka 64 | 0,369 | 187 tisíc | 99,8 % | 91,0 % | 82,4 → 94,5 → 99,1 → 99,8 |

Tím je vidět, kde běžná síť přestává stačit: při šířce 32 (0,11 MB) je po prvním bloku na 69 % a ještě roste. Síť
s koeficientem směru stejné šířky má být podle meze S1 nad ní při skoro stejných megabajtech; její běhy (`e`, `f`,
`c` při šířce 32) jsou ve dvou třetinách prvního bloku. Meze až po ustálení.

**Doplněno 02:39 UTC: první síť s koeficientem směru** (sadu koeficientů vybírá políčko paměti, běh `c`; první
blok, neustáleno) a dvě další běžné sítě:

| síť | megabajty | výpočet na kousek | odvodí | dva kroky | křivka odvození |
|---|---|---|---|---|---|
| běžná, šířka 24 | 0,069 | 32 tisíc násobení | 60,5 % | 9,1 % | 48,3 → 54,3 → 58,1 → 60,5 |
| běžná, šířka 32 | 0,111 | 56,4 tisíce | 69,1 % | 34,0 % | 51,6 → 58,0 → 64,2 → 69,1 |
| **šířka 32 + koeficient směru podle políčka paměti (8 sad)** | **0,118** | **56,9 tisíce** | **74,3 %** | **41,2 %** | 55,2 → 62,3 → 69,6 → 74,3 |
| běžná, šířka 40 | 0,161 | 82,1 tisíce | 89,2 % | 41,8 % | 57,9 → 70,0 → 81,6 → 89,2 |

Jak to číst (po prvním bloku, všechny křivky ještě rostou, takže žádný verdikt): koeficient směru přidal proti běžné
síti stejné šířky 5,2 bodu v odvozování a 7,2 bodu ve dvou krocích za 7 % megabajtů a 0,9 % výpočtu navíc. Proti
křivce běžných sítí **při stejných megabajtech** (přímka mezi šířkou 32 a 40 dává u 0,118 MB asi 72 %) je to
zatím asi +2 body; mez S4 chce +10 bodů. Ve dvou krocích za sebou je na úrovni běžné sítě šířky 40, která má
o 36 % víc megabajtů a o 44 % víc výpočtu. Osm sad se používá všech osm. Běhy s naučeným výběrem (`e`, `f`)
ještě nedoběhly; rozhodne stav po ustálení.

**Doplněno 03:00 UTC: naučený výběr sady** (4 sady, šířka 32, první blok, neustáleno):

| kdo sadu vybírá | megabajty | výpočet na kousek | odvodí | dva kroky | sady sledují obory |
|---|---|---|---|---|---|
| nikdo (běžná síť šířky 32) | 0,111 | 56,4 tisíce | 69,1 % | 34,0 % | |
| každá vrstva sama (`e`) | 0,115 | 57,3 tisíce | 69,7 % | 26,8 % | 31,1 % |
| první vrstva, jednou za otázku (`f`) | 0,115 | 57,1 tisíce | 70,5 % | 33,6 % | 33,7 % |
| políčko paměti (`c`, 8 sad) | 0,118 | 56,9 tisíce | 74,3 % | 41,2 % | 100 % (z definice) |

Čtení (první blok, bez verdiktu): když si sadu vybírá síť sama, nepřidá to po prvním bloku skoro nic (+0,6 a +1,4
bodu proti běžné síti stejné šířky; při stejných megabajtech nula) a sady obory nenašly (31 až 34 % otázek
v hlavním oboru své sady; mez S7 chce 50 %, náhoda je asi 20 %). Když sadu určí políčko paměti, které se četlo,
je přínos +5,2 bodu. Rozdíl mezi nimi ukazuje, kde je zatím potíž: **naučit se výběr**, ne koeficient sám.
Doplněno 03:30 UTC, druhý blok běžných sítí: šířka 64 100,0 % (ustáleno; dva kroky 97,7 %), šířka 48 99,6 %
(ustáleno; dva kroky 52,5 %), šířka 32 69,1 → 73,0 % (neustáleno). Síť s koeficientem podle políčka paměti měla
74,3 % už po prvním bloku; její druhý blok ještě nedoběhl. To sedí
k doplnění majitele, že nastavení vah má určit rozsvícená oblast paměti (E-19). Jestli se výběr časem naučí, ukážou
další bloky.

Doplněno 03:55 UTC, druhý blok (neustáleno, meze až po ustálení): síť s koeficientem podle políčka paměti
(šířka 32, 0,1184 MB) 74,3 → 79,7 %, dva kroky 42,5 %. Běžné sítě: šířka 24 (0,0692 MB) 61,4 % a ustálená,
šířka 32 (0,1107 MB) 73,0 %, šířka 40 (0,1614 MB) 89,2 → 94,0 %. Proti běžné síti stejné šířky je to +6,7 bodu za
7 % megabajtů navíc. Při stejných megabajtech (běžná síť mezi šířkou 32 a 40 by při 0,1184 MB měla asi 76 %)
vychází asi +3,5 bodu; mez S je +10 bodů. Zatím tedy malý kladný rozdíl, který roste pomaleji než sama šířka.

Doplněno 04:25 UTC. Běžná síť šířky 32 je **ustálená na 73,5 %** (0,1107 MB; 69,1 → 73,0 → 73,5). Naučený výběr
sady každou vrstvou má po druhém bloku 73,2 % (0,1153 MB), tedy nic navíc proti běžné síti; sady obory nenašly
(31 % otázek v hlavním oboru své sady). Výběr podle políčka paměti má po druhém bloku 79,7 % (0,1184 MB): +6,2 bodu
proti ustálené běžné síti stejné šířky za 7 % megabajtů navíc; třetí blok běží.

Doplněno 04:50 UTC (přehled pomocníka 04:32, čteno ze souborů). Naučený výběr ze 16 sad v první vrstvě
(`f_d32_k16`, 0,1271 MB) má po prvním bloku 73,4 %, tedy zase tolik co běžná síť šířky 32 (73,5 %, 0,1107 MB) při
15 % megabajtů navíc; sady sledují obory ve 40,6 % otázek, používá se 11 sad ze 16. Naučený výběr sad tedy zatím
ve třech podobách (4 sady po vrstvách, 4 sady v první vrstvě, 16 sad v první vrstvě) nepřidal nic. Třetí blok
výběru podle políčka paměti běží.

**Průběžný verdikt, losování 0 (04:54 UTC; čteno ze souborů, jedno losování = předběžně).** Ustálené běhy: běžná síť
šířky 24 / 32 / 40 / 48 / 64 odvodí 61,4 / 73,5 / 95,4 / 99,6 / 100,0 % (0,0692 / 0,1107 / 0,1614 / 0,2214 / 0,3689
MB); síť šířky 32 s koeficientem směru, kde sadu určuje políčko paměti (`c_d32`, 0,1184 MB), je **ustálená na
80,0 %** (74,3 → 79,7 → 80,0). Šířka pro čtení mezí je 32 (běžná síť tam má po ustálení 73,5 %, tedy mezi 20 a 90 %).

- **S4, první půlka (sadu může určit paměť: aspoň +10 bodů nad křivkou běžných sítí při stejných megabajtech):
  nevychází.** Křivka běžných sítí dává při 0,1184 MB 76,8 % (přímka mezi šířkou 32 a 40); `c_d32` má 80,0 %,
  tedy **+3,2 bodu** (mez 10). Proti běžné síti stejné šířky je to +6,5 bodu za 7 % megabajtů a 0,9 % výpočtu
  navíc. Přepočteno na úsporu: stejných 80,0 % by běžná síť měla při 0,1257 MB, tedy úspora megabajtů **1,06×**
  (mez S2 chce 1,5×) a výpočtu asi 1,13×.
- **S1 (naučený výběr, aspoň +10 bodů při stejných megabajtech): zatím neustáleno, míří k nesplnění.** Naučený
  výběr je ve všech čtyřech dosud změřených podobách pod křivkou běžných sítí při stejných megabajtech: 4 sady po
  vrstvách 73,2 % (křivka 75,5), 4 sady z první vrstvy 73,4 % (75,3), 16 sad z první vrstvy 73,4 % po prvním bloku
  (80,6), 16 sad po vrstvách 71,6 % po prvním bloku (81,5).
- **S7 (sady sledují obory, aspoň 50 %): zatím 31 až 41 %.**

Rovně: koeficient směru v tomto světě megabajty řádově nešetří. Malý kladný přínos má jen tam, kde sadu určí
paměť (obor otázky je známý z adresy): pár bodů skoro zadarmo. Verdikty S1 až S7 se uzavřou po ustálení zbylých
běhů (šířka 40 s koeficientem právě začala); slepá cesta se zapíše s konfigurací.

Doplněno 05:25 UTC (přehled pomocníka 05:17): naučený výběr ze 4 sad z první vrstvy (`f_d32_k4`) je **ustálený na
75,0 %** (73,4 → 75,0; 0,1148 MB; sledování oborů 34,4 %); křivka běžných sítí dává při stejných megabajtech
75,3 %, tedy −0,3 bodu. Výběr ze 64 sad po vrstvách (`e_d32_k64`) má po prvním bloku 73,9 % při 0,1844 MB
(křivka 97,0 %; 18 sad v užívání, sledování oborů 28,5 %): víc sad stojí megabajty a nic nepřidává. Šířka 40
s výběrem podle paměti (`c_d40`) má v půlce prvního bloku 74,9 %.

Doplněno 05:41 UTC (přehled pomocníka 05:34): výběr ze 4 sad po vrstvách (`e_d32_k4`) má po třetím bloku 75,9 %
(69,7 → 73,2 → 75,9; 0,1153 MB; křivka běžných sítí při stejných megabajtech 75,5 %, tedy +0,4 bodu; neustáleno,
běží čtvrtý blok; sledování oborů 31,3 %). Výběr ze 64 sad z první vrstvy (`f_d32_k64`) po prvním bloku 73,2 %
při 0,1763 MB (křivka 96,4 %; 24 sad v užívání, sledování oborů 42,7 %).

Doplněno 05:54 UTC (přehledy pomocníka 05:45 a 05:52): výběr ze 16 sad z první vrstvy (`f_d32_k16`) po druhém
bloku 76,6 % (73,4 → 76,6; 0,1271 MB; křivka běžných sítí 80,6 %, tedy −4,0 bodu; 13 sad v užívání).

**Doplněno 06:28 UTC (z přehledů pomocníka 06:00 a 06:09; první losování, průběžné).** Koeficient směru
vybíraný buňkou paměti při šířce 40 (`c_d40`, 0,171 MB) po 1. bloku 94,9 %; běžná síť šířky 40 měla po 1. bloku
89,2 % a ustálená 95,4 % při 0,1614 MB, takže po ustálení se čeká rozdíl v šumu (při šířce 32 to bylo +3,2 bodu).
Koeficient vybíraný každou vrstvou se 16 sadami (`e_d32_k16`, 0,1292 MB) po 2. bloku 76,2 % (běžná síť stejné
velikosti by podle křivky měla asi 81 %). Obraz se nemění: koeficient směru při stejných megabajtech nepřidává
to, co meze chtěly; verdikty S1 až S7 se zapíší po ustálení, stroj se neprodlužuje.

**Doplněno 06:45 UTC (z přehledu pomocníka 06:30; první losování, průběžné).** Koeficient vybíraný každou
vrstvou při šířce 40 (`e_d40_k16`, 0,1845 MB) po 1. bloku 91,3 % (běžná síť šířky 40 po 1. bloku 89,2 %,
koeficient podle buňky paměti 94,9 %). Při šířce 32 s 64 sadami (`e_d32_k64`, 0,1844 MB) po 2. bloku 77,1 %;
za stejné megabajty má běžná síť šířky 40 ustálených 95,4 % při 0,1614 MB. Sady adres do společné tabulky
(`s_d32_k16`, 0,1292 MB) po 1. bloku 75,7 %. Rovně: víc sad megabajty stojí a body nepřidává; obraz se nemění.

### Verdikty hlavních mezí a oprava zápisu (2. 1. 2027, 08:40 UTC; ze souborů `experiments/vetev/results/g17/w0`)

Meze se čtou při šířce 32 (běžná síť tam po ustálení odvodí 73,5 %, tedy mezi 20 a 90 %). Křivka běžných sítí:
0,1107 MB 73,5 %; 0,1614 MB 95,4 %; 0,2214 MB 99,6 % (všechny ustálené).

| Mez | Výsledek | Verdikt |
|---|---|---|
| S1 koeficient vybíraný dotazem aspoň +10 bodů při stejných megabajtech | nejlepší ustálený běh: 4 sady 75,3 % při 0,1153 MB proti 75,5 % z křivky (−0,2 bodu); 16 sad −2,8 a −4,1 bodu; 64 sad (po 3. bloku) −15 bodů | **nesplněno** (jedno losování) |
| S2 běžná síť potřebuje aspoň 1,5× víc megabajtů | žádná podoba vybíraná dotazem není nad křivkou | **nesplněno** |
| S3 výběr z první vrstvy nejvýš 5 bodů pod výběrem v každé vrstvě | 75,0 / 75,3; 77,8 / 77,4; 80,4 / 81,9 | splněno (bez významu, když S1 nevyšla) |
| S4 sadu určí buňka paměti: aspoň +10 bodů nad křivkou | šířka 32: 80,0 % při 0,1184 MB proti 76,8 % (+3,2 bodu); šířka 40: 98,9 % při 0,1710 MB proti 96,1 % (+2,8 bodu); oboje ustálené | **nesplněno** |
| S5, S6, S7 | běhy `zp`, `ze`, `u` se ještě učí | po 10:38 |

Podle pravidla zapsaného předem: koeficient směru vybíraný dotazem megabajty nešetří **v této konfiguraci** (síť tří
vrstev šířky 32 až 40, 200 pravidel v 8 oborech, 20 000 věcí s fakty v paměti, učení do ustálení, jedno losování).
Vedlejší pohledy bez mezí: při stejné šířce sítě (stejný výpočet) dává koeficient +1,5 až +4,3 bodu a nastavení
podle buňky paměti +6,5 bodu (šířka 32) a +3,5 bodu (šířka 40); u malé zkušební sítě stojí sada 0,7 % souboru,
u velkého modelu setinu procenta, takže tohle srovnání zavřené není. Ve dvoukrokových otázkách odpovídá nastavení
podle buňky paměti běžné síti asi 1,3× většího souboru (44,0 % při 0,1184 MB; 52,7 % při 0,1710 MB).

**Oprava:** druhá půlka díry E-18, **sady adres do jedné společné tabulky, kde další sada stojí jen adresy**
(majitel ji 2. 1. označil za nejzajímavější: „určitě to ověř“), se v této sérii **neměřila**. V kódu (`net.py`,
`sets=K`) jsou sady jen jako koeficienty; běh `s` je měkké míchání sad koeficientů, ne sady adres. V soupisu
(dokument 18) a v balíčku pro oponenta (část 5) byl běh `s` mylně popsán jako „sady adres“; opraveno. Sady adres
jdou do série G3c (kap. 26).

## 19. Posudek oponenta, část 2: co jsme ověřili a co se mění

Posudek je doslova v [oponent/2027-01-01-posudek-cast-2.md](../oponent/2027-01-01-posudek-cast-2.md). Odpověď
oponentovi se nepíše (pokyn majitele); věcné připomínky se zapracovávají tady, v plánu a v předpisu učení.

### Co jsme ověřili proti datům a kódu

| Námitka oponenta | Jak jsme ji ověřili | Výsledek |
|---|---|---|
| G1c: běhy bez paměti nebyly na konci ustálené (naše vlastní mez C5: změna pod 2 body) | křivky všech běhů šířky 64 | **potvrzeno.** Při 2 000 / 5 000 / 10 000 věcech se hlavní číslo mezi posledními dvěma body pohnulo o 4,2 až 5,4 / 11,8 až 15,7 / 2,3 až 5,3 bodu. Sítě s pamětí při 20 000 a 60 000 věcech jsou na 99,3 až 99,9 % a pohnuly se o 0,8 až 2,9 bodu |
| G1c: s počtem věcí se mění i pravidla | `world2.py` měl jeden generátor pro fakta i pravidla; zkouška: tabulky pravidel pro 2 000 a 5 000 věcí se liší | **potvrzeno a opraveno:** nastavení `split=1` dává každé části světa vlastní generátor; pravidla jsou pak stejná a menší svět je začátek většího |
| Dvojčata: rozdíl se u čtyř kroků ke konci také zmenšuje | `twins.csv`, průměr pěti běhů | **potvrzeno:** +13,16 → +11,42 bodu mezi 2 000 a 3 000 kroky (tři kroky +7,24 → +6,00) |
| Pyramida na cizích záznamech: všech šest pater je dražších než vrchol, meze nevyšly | `limits.log` | **potvrzeno:** 0,92×; W1 až W4 nevyšly |
| G13: meze se rozhodovaly ze zaokrouhlených čísel; V6 měří v kruhu | `pyramid_trained.py` | **potvrzeno a opraveno před prvním výsledkem** (níže) |
| G3b: kontrola P5 (pozdní převod) má po převodu jen 0,05 % učení | `run3b.sh`: `table_start=0.9995` | **potvrzeno** (asi 31 kroků) |
| G3b: mez P4 potřebuje běh c2s ze série G3a | `run3a.sh` | platí: c2s je ve frontě losování 0, které běží; další losování G3b si tu kontrolu musí pustit sama |
| G1: chybných odpovědí na testu bylo 3,3 a 3,5 %, ne 3 % | sami jsme nepřepočítali, bereme z posudku | formulace: „práh nastavený na 3 % chyb na ladicí polovině“; mezi zodpovězenými otázkami je chybných asi 10 % |

### Co se mění

**Fakta a odvozování (G1c, dvojčata, N3b).**

- Závěr G1c se zužuje na: při stejném rozpočtu učení je naučit pravidla tím těžší, čím víc faktů síť drží ve
  vahách. „Fakta berou síti místo na odvozování“ zatím prokázané není. Šířka 128 pomůže, ale sama nerozhodne
  (větší síť se i snáz učí).
- Rozhodne nová série **G1d** (níže): stejný počet věcí, různé množství toho, co je třeba si pamatovat; stejná
  pravidla; učení do ustálení; obrácené pořadí.
- Dvojčata: drží „učí se rychleji“ na třech a čtyřech krocích ve všech pěti pořadích. Nedrží „rozdíl se
  nezavírá“ ani příčina. Další krok: delší běh (6 000 a 12 000 kroků), až bude místo.
- N3b (dva kroky se při delším učení naučí): výsledek je z jednoho losování a plán rychlosti učení závisí na
  plánované délce běhu. Doplní se pokračování původního krátkého běhu a další losování. Od teď se učí v blocích
  stejné délky (každý blok má vlastní plán rychlosti), aby délka běhu neměnila jeho začátek.

**Vrstvy jistoty a paměť (G1, G4, svět faktů).**

- G1: drží, že se model naučí řídit vrstvou jistoty záznamu. Nedrží, že vrstvy samy zvednou přesnost. Pokus
  neukazuje, že model pozná pravdu: záznam označený „ověřeno“ mu byl podstrčen a model byl za přijetí odměněn.
  Přibude **zkouška chybného ověřovatele** (malé procento záznamů označených „ověřeno“ je špatně) a výpočet jen na
  otázkách, které model původně znal.
- G4: vrstva neověřených znalostí zůstává (i neověřené záznamy pomáhají); model musí umět řídit, jak moc jim věří.
- Svět faktů: rušená paměť při učení zlepšuje řazení odpovědí podle jistoty (při 60 až 80 % zodpovězených otázek
  o 8 až 57 % méně chyb). Pětina rušených příkladů je jedna zkoušená hodnota, ne nejlepší podíl. U stropu jistoty
  se bude měřit i to, kolik správných záznamů strop zbytečně vyřadil.
- Počty s jistotou: součin jistot platí jen pro nezávislé záznamy. Do paměti se proto ukládá i původ záznamu;
  deset opisů jednoho zdroje není deset potvrzení.

**Pyramida (kap. 14, G13).** Vyhodnocení `pyramid_trained.py` opraveno před prvním výsledkem:

- meze V1 až V7 se rozhodují z nezaokrouhlených čísel (počty správných odpovědí, ceny, podíly); zaokrouhluje se
  jen tabulka;
- přidané kontroly (tisknou se zvlášť, meze se nemění): V1+ a V3+ obě větve ztrácejí na testu nejvýš 1,5 bodu;
  V2+ obě větve na stejných patrech (původní kód nechal každou větev vybrat vlastní patra); V4+ hlubší pyramida
  neztrácí o víc než 0,25 bodu víc než dvojice; V6+ obory se seřadí na ladicí polovině otázek a měří na testovací;
  V7+ rozdíl s 95% rozmezím;
- V5 se jmenuje „úspora aspoň 3×“, ne „řádová úspora na dosah“;
- co G13 ukázat nemůže: jednu síť učenou se všemi patry uvnitř (patra jsou samostatné modely); vrcholy dostaly
  v zadání pět příkladů a patra žádný; práh i test jsou půlky jedné sady otázek, vybraná pyramida proto potřebuje
  potvrzení na nové sadě.

**Šachovnice (G3a, G3b).**

- Zavřená je jen tahle konfigurace jako kandidát na velký přínos (mez K2): jedna společná tabulka 256 položek,
  jedna položka na čtyři váhy, 2 bity na váhu, síť tří vrstev šířky 96, 32 milionů otázek, svět pravidel. Obecně
  zavřená jednopoložková šachovnice není: při stejných megabajtech byla o 2,3 bodu nad přesnou sítí. Známé tři
  hodnoty váhy byly při šířce 80 o 6,7 bodu lepší při souboru o 20 % menším.
- Před konečným závěrem se soubor s adresami skutečně zabalí, načte zpět a ověří se stejné výstupy.
- G3b: hlavní otázka je P4 (při stejném počtu bitů rozhoduje počet sčítaných políček?). P1 sama nestačí, protože
  s počtem políček roste i počet bitů. P5 má slabého soupeře; dodatek: pozdní převod s doučením 1 % a 5 % učení
  (`table_start=0.99` a `0.95`) a zavedený postup převodu na 2 a 4 bity. Když P5 nevyjde, neplyne z toho, že
  jsou oba postupy stejně dobré.

**Růst podle zaplnění (G14).**

- Podíl využitých kombinací tabulky zaplnění neměří: u velké tabulky je vysoký i po náhodném začátku. Měřidla:
  zatížení dílu (jak často se používá), chybovost, střet gradientů (učení jednoho úkolu působí proti jinému),
  zapomínání, přínos dočasně přidané kapacity, počet nezávislých směrů aktivací. Kód `world3.py` už řídí růst
  podle „provoz × chybovost“; přibude růst jen podle provozu jako kontrola a měření střetu gradientů.
- Meze navržené oponentem (přebíráme, zapíšou se před prvním během): růst podle vlastního měřidla porazí náhodný
  růst aspoň o 3 body a růst jen podle provozu aspoň o 2 body, staré úlohy zhorší nejvýš o 1 bod, aspoň ve
  čtyřech z pěti losování, při stejném počtu přidaných čísel a stejném doučení.
- **Zjištění ze zkoušky kódu na procesoru (malý svět, 300 věcí; jen mechanika, ne výsledek):** po růstu se
  zamčenými starými díly spadly staré obory z 34 % na 7 až 11 %. Staré díly se nezměnily, ale ukazatele nových
  dílů přetáhly i otázky ze starých oborů. Zamčení dílů tedy nestačí, musí se chránit i staré směrování.
  Převzaté práce (E21) to dělají stejně: staré směrování se nemění. Do kódu přibude opakování starých otázek při
  růstu (původní data se nezahazují, pokyn U22).

**Pyramida paměti (G15) a šachovnice v pyramidě (G16).** Oprava slepé cesty R11 až R16 je podle oponenta správná.
Přebíráme jeho varianty a meze (zapíšou se před prvním během):

- G15: plochá paměť s naučeným hledáním, pevná hierarchie, hierarchie s naučeným směrováním, rostoucí hierarchie,
  rostoucí paměť se společnou adresou pro paměť i díly. Při desetkrát větším počtu záznamů: přesnost do 1 bodu od
  silné ploché kontroly, aspoň 5× méně přečtených bajtů na otázku, aspoň 2× rychlejší hledání při stejné
  úspěšnosti nalezení; srovnání i s běžným rychlým přibližným hledáním.
- G16: hustá síť s přesnými vahami a se šachovnicí; pyramida s přesnými vahami, s běžnými 4 bity, se šachovnicí
  s vlastními tabulkami a se společnou tabulkou. Při stejných megabajtech a stejném průměrném výpočtu: pyramida se
  společnou šachovnicí aspoň o 3 body nad nejlepší běžně zhrubenou pyramidou, staré obory do 1 bodu, aspoň ve
  čtyřech z pěti losování. Úspora paměti krát úspora výpočtu není úspora ceny serveru.

**Předpis učení.** Šest pokynů mělo stav „platí“ silnější, než unesou výsledky (U1, U11, U13, U17, U21, U23);
stavy jsou opravené v [dokumentu 17](17-predpis-uceni.md). V učicím programu se tím nic nevypíná: pokyn
„předběžně“ má vypínač zapnutý.

### Série G1d: je to množství toho, co si síť musí pamatovat, nebo jen pomalé učení? (návrh oponenta)

Kód: `world2.py` (`split=1`, `plain=P`), běh `adn/gpu/run1d.sh`, obal `adn/gpu/g1d.sh`. Síť šířky 64, tři vrstvy,
200 pravidel, 10 000 věcí, tři losování světa. V jednom losování mají všechny běhy stejná pravidla.

| Běh | Fakta | Kde jsou |
|---|---|---|
| a | obě vlastnosti věci plynou z částí jejího jména podle jednoduchého pravidla (dva malé seznamy) | ve vahách |
| b | polovina věcí jako „a“, polovina náhodně | ve vahách |
| c | všechna náhodná | ve vahách |
| d | všechna náhodná | v paměti |
| x, y | jako „c“, ale obrácené pořadí: síť, která se naučila pravidla s pamětí, si pak fakta uloží do vah (x) a potom se učí obojí dohromady (y) | ve vahách |
| n | jako „c“ s 2 000 a 5 000 věcmi | ve vahách |

Rozložení hodnot vlastností je ve všech bězích stejné; mění se jen to, kolik je toho třeba si pamatovat. Sítě bez
paměti se nejdřív učí fakta (do 99 %, nejvýš 2 000 otázek na věc), potom pravidla. Pravidla se učí v blocích po 48
milionech otázek, dokud se hlavní číslo mezi dvěma bloky pohne o méně než 2 body; nejvýš 4 bloky (192 milionů),
jinak se běh zapíše jako neustálený. Hlavní číslo: odvozování se správně dosazenými vlastnostmi na dvojicích (věc,
pravidlo), na které se při učení nikdo neptal.

**Meze** (zapsané 1. 1. 2027 ve 23:25 UTC, před prvním během):

- **D0 platnost:** každá síť bez paměti zná na konci aspoň 99 % faktů; u každého běhu je zapsáno, jestli se
  ustálil.
- **D1 rozhoduje množství k zapamatování (hlavní):** odvozování s fakty podle pravidla („a“) je aspoň o 30 bodů
  nad náhodnými fakty („c“), ve všech třech losováních. Když je rozdíl pod 10 bodů, množství k zapamatování
  příčinou není.
- **D2 dávka:** poloviční náhodnost leží mezi: „a“ − „b“ aspoň 10 bodů a „b“ − „c“ aspoň 10 bodů, aspoň ve dvou
  losováních ze tří.
- **D3 je to trvalé?** po ustálení (nebo na stropu 192 milionů otázek) zůstává „c“ aspoň 30 bodů pod sítí
  s pamětí („d“). Když se „c“ dostane do 5 bodů od „d“, jde při této velikosti jen o pomalejší učení.
- **D4 obrácené pořadí:** když si síť, která už odvozuje, uloží fakta do vah, její odvozování klesne aspoň o 20
  bodů a po společném učení do ustálení se nevrátí blíž než 5 bodů k původní hodnotě. Pokles pod 5 bodů znamená,
  že ukládání faktů pravidla při této velikosti nevytlačuje.
- **D5 stejná pravidla:** i se stejnými pravidly klesne ustálené odvozování mezi 2 000 a 10 000 věcmi aspoň
  o 30 bodů.

Odhad ceny: asi 3 až 4 USD za losování (jedna karta, 4 až 5 hodin).

**Na kartě od 2. 1. 2027 01:15 UTC** (stroj `adn-g1dw0`, commit `2126d8b5`, pojistka 07:15; druhé losování na
stroji `adn-g1dw1` od 02:02 UTC, pojistka 08:02). Zkoušky na kartě prošly, žádný běh nespadl.

*Ukládání faktů (bez učení pravidel), losování 0:* sítě bez paměti znají fakta na 100 % (a), 99,0 % (b), 99,1 % (c),
99,4 % (2 000 věcí) a 96,4 % (5 000 věcí, v rozpočtu; dorovná se při učení pravidel); odvozovat v té chvíli
neumějí (kolem 6 %). Losování 1: a 100 %, 2 000 věcí 99,3 %.

*První blok učení pravidel (48 milionů otázek), losování 0, průběžně (2. 1. 2027 02:09 UTC; jeden blok není
ustálení, meze se nečtou):*

| běh | co si síť musí pamatovat | fakta | odvodí (neviděné dvojice, správně dosazené vlastnosti) | křivka odvozování po čtvrtinách bloku | dva kroky za sebou |
|---|---|---|---|---|---|
| d: paměť, 10 000 věcí | nic (fakta čte z paměti) | 100 % | 99,4 % | 61,9 → 87,0 → 97,6 → 99,4 | 73,8 % |
| a: bez paměti, fakta podle pravidla, 10 000 věcí | skoro nic (dva malé seznamy) | 100 % | 99,1 % | 65,6 → 85,5 → 97,1 → 99,1 | 46,4 % |
| n: bez paměti, náhodná fakta, 2 000 věcí | 2 000 věcí | 100 % | 95,8 % | 58,3 → 77,4 → 89,7 → 95,8 | 6,6 % |
| b: bez paměti, 10 000 věcí, polovina náhodně (doplněno 02:19 UTC) | 5 000 věcí | 100 % | 85,9 % | 22,0 → 53,9 → 73,1 → 85,7 | 8,1 % |
| n: bez paměti, náhodná fakta, 5 000 věcí (doplněno 02:19 UTC) | 5 000 věcí | 100 % | 56,6 % | 7,5 → 21,9 → 46,0 → 56,6 | 5,8 % |
| c: bez paměti, náhodná fakta, 10 000 věcí (doplněno 02:29 UTC) | 10 000 věcí | 100 % | 24,4 % | 7,9 → 6,3 → 10,1 → 24,4 | 6,7 % |
| x: síť „d“, která už odvozuje, si pak uloží 10 000 náhodných faktů do vah (jen fakta, žádná pravidla) | 10 000 věcí | 99,3 % | **6,0 %** (před uložením 99,4 %) | | |

První čtení (opatrně, jeden blok, jedno losování): síť bez paměti, která si nemusí nic pamatovat (běh a), se
odvozovat učí stejně rychle jako síť s pamětí (99,1 proti 99,4 %, stejná křivka). To je první polovina meze D1;
druhá polovina jsou běhy b a c (náhodná fakta při 10 000 věcech), které ještě běží. Skládání dvou kroků se mezi
běhy liší hodně (73,8 / 46,4 / 6,6 %); předem na to mez není, zapisuje se to jako pozorování.

Doplněno 02:19 UTC (stále jeden blok, neustáleno): čím víc si síť musí pamatovat, tím pomaleji se učí odvozovat.
Po stejných 48 milionech otázek: nic k zapamatování 99,1 %, 2 000 věcí 95,8 %, polovina z 10 000 věcí 85,9 %,
5 000 věcí 56,6 %; všechny křivky ještě rostou, takže o trvalé mezi to neříká nic (to je mez D3). Běh s 10 000
náhodnými věcmi (c) ještě jede. **Obrácené pořadí (první polovina meze D4):** síť, která s pamětí odvozovala na
99,4 %, po uložení faktů do vlastních vah (učila se přitom jen fakta) odvozuje na 6,0 %. Ukládání faktů do vah jí
pravidla přemazalo. Jestli se odvozování při společném učení vrátí, ukáže běh „y“ (druhá polovina D4).

Doplněno 02:29 UTC, běh c (10 000 náhodných věcí bez paměti, první blok): odvodí 24,4 %. Řada podle toho, kolik si
síť musí pamatovat, je teď po jednom bloku celá: 99,1 % (nic) → 95,8 % (2 000) → 85,9 % (polovina z 10 000) →
56,6 % (5 000) → 24,4 % (10 000). V běhu c je vidět pořadí: síť napřed dokončí ukládání faktů (v půlce bloku je zná
na 98 %, ve třech čtvrtinách na 99,9 %) a teprve potom se jí začne zvedat odvozování (6 → 10 → 24 %). Vypadá to
tedy na „nejdřív fakta, potom pravidla“, ne na trvalou mez; rozhodnou další bloky (mez D3). Losování 1 má zatím
jen ukládání faktů (fakta 99,0 až 100 %), bloky pravidel v něm běží.

**Doplněno 03:00 UTC: druhý blok v losování 0 a první blok v losování 1** (blok = 48 milionů otázek; odvodí /
dva kroky za sebou):

| běh | losování 0, blok 1 | losování 0, blok 2 | losování 1, blok 1 |
|---|---|---|---|
| d: paměť, 10 000 věcí | 99,4 / 73,8 | **99,9 / 86,3 (ustáleno)** | 99,9 / 12,1 |
| a: bez paměti, nic k zapamatování | 99,1 / 46,4 | **99,7 / 59,3 (ustáleno)** | 99,8 / 89,3 |
| n: bez paměti, 2 000 náhodných věcí | 95,8 / 6,6 | 97,8 / 6,8 | 94,1 / 6,9 |
| b: bez paměti, polovina z 10 000 náhodně | 85,9 / 8,1 | 95,4 / 7,7 | 77,0 / 8,3 |
| n: bez paměti, 5 000 náhodných věcí | 56,6 / 5,8 | 79,2 / 6,6 | 28,2 / 8,4 |
| c: bez paměti, 10 000 náhodných věcí | 24,4 / 6,7 | 72,1 / 6,9 | běží (fakta se do stropu uložila jen na 67,4 %) |

Čtení (stále bez verdiktu mezí): sítě bez paměti ve druhém bloku dál rostou a blíží se síti s pamětí (2 000 věcí
97,8 %, polovina náhodně 95,4 %; síť s pamětí 99,9 %). Druhé losování dává po prvním bloku stejné pořadí jako první
(99,8 → 94,1 → 77,0 → 28,2 %). Zatím to tedy ukazuje na **pomalejší učení, ne na trvalou mez**: čím víc si síť
musí pamatovat, tím později se naučí odvozovat, ale učí se. Skládání dvou kroků se mezi losováními liší tak, že
z něj o paměti nejde říct nic: síť s pamětí 86,3 % v losování 0 a 12,1 % v losování 1, síť bez paměti s fakty podle
pravidla 59,3 % a 89,3 %. U sítí, které si musí pamatovat náhodná fakta, je ale ve všech běhech na úrovni
hádání (6 až 8 %).

Doplněno 03:12 UTC. Druhý blok doběhl i u dvou nejtěžších běhů bez paměti: 5 000 věcí 56,6 → 79,2 %, 10 000
náhodných věcí 24,4 → 72,1 %; obě křivky rostou dál. **Obrácené pořadí, druhá polovina meze D4 (běh „y“, první
blok):** síť, které uložení faktů do vah odvozování přemazalo (99,4 → 6,0 %), se při společném učení faktů
a pravidel bez paměti vrací: fakta 99,8 %, odvodí 61,9 % (křivka 15,4 → 30,3 → 48,5 → 61,9, roste). Verdikt D4 až
po ustálení. Pohled bez mezí: síť učená od nuly na stejném světě bez paměti (běh c) měla po stejných 48 milionech
otázek 24,4 %; síť, která pravidla už jednou uměla, se je tedy učí znovu rychleji (má za sebou ale o 59 milionů
otázek víc).

Doplněno 03:20 UTC, losování 1, 10 000 náhodných věcí bez paměti, první blok: fakta 98,8 %, odvodí 5,9 % (křivka
plochá, 6,5 → 6,8 → 6,5 → 5,9; v losování 0 bylo po prvním bloku 24,4 %). V tomhle losování síť po 48 milionech
otázek ještě doukládá fakta a odvozovat nezačala.

Doplněno 03:40 UTC, třetí blok v losování 0 (sítě bez paměti): 2 000 věcí 97,8 → 98,9 % (**ustáleno**; síť
s pamětí 99,9 %, rozdíl 1 bod), polovina náhodně 95,4 → 97,5 %, 5 000 věcí 56,6 → 79,2 → 88,8 % (roste). Běh „y“
(návrat odvozování po přemazání), druhý blok: 61,9 → 81,9 %. Průběžné čtení k mezi D3: při 2 000 věcech síť bez
paměti síť s pamětí po 144 milionech otázek skoro dohnala; u větších množství křivky ještě rostou. Zatím tedy
**pomalejší učení, ne trvalá mez**; rozdíl je v tom, kolik učení to stojí (s pamětí 99,4 % po 48 milionech otázek).

Doplněno 03:55 UTC. Losování 0, třetí blok: 10 000 náhodných faktů 24,4 → 72,1 → 85,2 % (roste). Losování 1,
druhý blok: síť s pamětí 99,8 % (ustáleno; dva kroky 15,9 %), nic k zapamatování 99,8 % (ustáleno; dva kroky
93,9 %), 2 000 věcí 94,1 → 97,8 %, polovina náhodně 77,0 → 88,3 %, 5 000 věcí 28,2 → 73,9 %; návrat odvozování po
přemazání (běh „y“) po prvním bloku 66,9 %. Obě losování tedy říkají totéž: sítě bez paměti se k síti s pamětí
blíží, jen potřebují dvakrát až třikrát víc učení. Skládání dvou kroků zůstává mezi losováními nevyzpytatelné
(síť s pamětí 86 % v jednom a 16 % ve druhém; síť bez čehokoli k zapamatování 59 % a 94 %).

**Dodatek k pravidlu ustálení (zapsáno 2. 1. 2027 ve 04:15 UTC, po přečtení běhu `r_c_w1`; platí pro G1d, G12
i G17).** V losování 1 běh bez paměti s 10 000 náhodnými fakty skončil druhý blok na 7,0 % (křivka 6,0 / 7,1 / 6,4 /
7,0 %; hádání je 6,25 %) a skript ho podle pravidla „mezi dvěma bloky méně než 2 body“ zavřel jako ustálený. Tentýž
běh v losování 0 začal růst až na konci prvního bloku (6,3 → 10,1 → 24,4 %) a pokračoval 72,1 → 85,2 %. Běh na
úrovni hádání tedy není ustálený, jen ještě nezačal odvozovat. **Dodatek: odvozování pod dvojnásobkem hádání
(pod 12,5 %) se nikdy nepočítá jako ustálené; běh pokračuje dalšími bloky až do stropu (4 bloky) a potom se zapíše
jako neustálený.** Původní meze D0 až D5 se nemění. Dodatek jde proti naší sázce: číslo 7,0 % by vypadalo jako
velká výhoda paměti (99,8 % proti 7 %), a právě proto ho jako konečné nebereme. Pravidlo samotné je vyzkoušené bez
učení na šesti řadách čísel (skripty `run1d.sh`, `run12.sh`, `run17.sh`). Stroj `adn-g1dw1` se kvůli tomu spouští
znovu z nové verze; rozjeté běhy navazují z uloženého stavu (ukládá se každých 1 000 kroků).

**Pozorování bez meze (04:15 UTC): nový blok síť nejdřív shodí.** Každý blok má vlastní plán rychlosti učení
(rozjezd a plná rychlost). První bod křivky nového bloku je proto hluboko pod koncem bloku před ním: běh s 10 000
fakty skončil druhý blok na 72,1 % a třetí začal na 35,6 % (konec 85,2 %); přesná síť bez paměti v G12 skončila
třetí blok na 84,5 % a čtvrtý začala na 53,7 % (konec 90,9 %). Část „pomalého učení“ sítí bez paměti je tedy daň
za nové rozjezdy, ne vlastnost sítě. Známý jev (plán rychlosti učení s restarty, [SGDR](https://arxiv.org/abs/1608.03983)).
Do předpisu učení (U29): pokračování učení nezačíná znovu plnou rychlostí.

Doplněno 04:25 UTC. Stroj `adn-g1dw1` běží od 04:15 z nové verze: rozjeté běhy navázaly na svém kroku a běh
s 10 000 fakty pokračuje třetím blokem. Totéž proběhlo ve 04:18 na obou strojích G12 (hrubé sítě bez paměti jsou
tam po prvním bloku na úrovni hádání). Losování 0, čtvrtý blok (192 milionů otázek): polovina náhodně 97,5 →
**98,5 % (ustáleno)**; 5 000 věcí 56,6 → 79,2 → 88,8 → 93,9 % (**po čtyřech blocích neustáleno**, strop bloků);
návrat odvozování po přemazání (běh „y“) 61,9 → 81,9 → 89,7 %. Stav losování 0: síť s pamětí 99,9 %, nic
k zapamatování 99,7 %, 2 000 věcí 98,9 %, polovina náhodně 98,5 % (všechny ustálené); 5 000 věcí 93,9 %
a 10 000 věcí 85,2 % ještě rostou. Rozdíl proti síti s pamětí je tedy u ustálených běhů 1,0 až 1,4 bodu
a u neustálených se dál zmenšuje.

Doplněno 04:50 UTC (přehled pomocníka 04:32, čteno ze souborů). Losování 0, síť bez paměti s 10 000 náhodnými
fakty, čtvrtý blok: 24,4 → 72,1 → 85,2 → **90,4 %**, po čtyřech blocích neustáleno (strop bloků). Losování 1, třetí
blok: 2 000 věcí 97,8 → **98,5 % (ustáleno)**; polovina náhodně 77,0 → 88,3 → 92,2 %; 5 000 věcí 28,2 → 73,9 →
89,7 %; návrat po přemazání (běh „y“) 66,9 → 78,8 %. Čtení se nemění: sítě bez paměti síť s pamětí (99,8 až
99,9 %) dohánějí, jen k tomu potřebují 2 až 4× víc učení a nejvíc zatížené běhy po 192 milionech otázek ještě
nejsou u konce (93,9 a 90,4 %).

**Losování 0 je celé (04:54 UTC; stroj `adn-g1dw0` skončil sám a ve 04:52 byl smazán, výsledky jsou ve větvi
pomocníka, 30 běhů, žádný neselhal).** Odvození v jednom kroku po posledním bloku: s pamětí 99,9 % (ustáleno);
bez paměti: nic k zapamatování 99,7 % (ustáleno), 2 000 věcí 98,9 % (ustáleno), polovina náhodně 98,5 %
(ustáleno), 5 000 věcí 93,9 % a 10 000 věcí 90,4 % (po čtyřech blocích neustáleno); návrat po přemazání 94,0 %
(neustáleno). Verdikty D0 až D5 až s druhým losováním.

Doplněno 05:03 UTC (přehled pomocníka 05:01). Losování 1, opravený běh sítě bez paměti s 10 000 náhodnými fakty
(`r_c_w1`): odvozování 5,9 → 7,0 → **13,1 %** (blok 3; poprvé nad hádáním, další blok je poslední, který pravidlo
ustálení dovolí). V losování 0 tatáž síť začala hned v prvním bloku (24,4 %): kdy síť bez paměti „chytne“, se
mezi losováními liší o desítky milionů otázek.

Doplněno 05:25 UTC (přehled pomocníka 05:17). Losování 1: polovina náhodných fakt (`r_b_w1`) **ustálena na 93,6 %**
(92,2 → 93,6; losování 0: 98,5 %); 5 000 věcí po čtvrtém bloku 94,9 %, neustáleno (losování 0: 93,9 %); návrat po
přemazání (`y_c_w1`) po třetím bloku 84,0 %. Dva kroky u všech tří 8,7 až 9,8 % (hádání).

Doplněno 05:41 UTC (přehled pomocníka 05:34). Losování 1, síť bez paměti se všemi fakty náhodnými (`r_c_w1`): po
čtvrtém, posledním bloku **27,3 %** (5,9 → 7,0 → 13,1 → 27,3; fakta 100 %, dva kroky 6,3 %); stoupá, ale čtyři
bloky jsou její strop daný předem. Losování 0 mělo po čtyřech blocích 90,4 %. **Rozptyl mezi losováními je tady
63 bodů**: u téhle úlohy rozhoduje, kdy se síti „rozsvítí“, a to se mezi losováními liší. Pro meze D2 a D3 to
znamená, že dvě losování nestačí na pevný závěr o velikosti rozdílu; směr (s pamětí 99,8 až 99,9 % v obou
losováních, bez paměti 27 až 90 %) je v obou stejný.

### G1d je celá ve dvou losováních: verdikty mezí D0 až D5 (2. 1. 2027, 05:53 UTC; před oponentem)

Obě losování doběhla sama (30 běhů z 30, žádný nespadl), stroje jsou smazané. Čteno přímo ze souborů výsledků
(`results/g1d/w0`, `w1` na větvi pomocníka). Třetí losování neběželo (cena 3 až 4 USD), meze psané „ve třech
losováních“ se proto čtou takto: co už dvě losování rozhodla, je rozhodnuto; zbytek je řečeno rovně.

Hlavní číslo: odvozování na dvojicích, na které se v učení nikdo neptal (hádání 6,25 %). Síť šířky 64, 0,3689 MB,
blok = 48 mil. otázek, strop 4 bloky.

| Běh | Co si síť musí pamatovat ve vahách | losování 0 | losování 1 |
|---|---|---|---|
| d | nic, fakta jsou v paměti | **99,9** (ustáleno po 2 blocích) | **99,8** (ustáleno po 2 blocích) |
| a | nic, fakta plynou z jména | 99,7 (ustáleno po 2) | 99,8 (ustáleno po 2) |
| n 2 000 | 2 000 náhodných faktů | 98,9 (ustáleno po 3) | 98,5 (ustáleno po 3) |
| b | 5 000 náhodných, 5 000 podle pravidla | 98,5 (ustáleno po 4) | 93,6 (ustáleno po 4) |
| n 5 000 | 5 000 náhodných faktů | 93,9 (neustáleno, roste) | 94,9 (neustáleno, roste) |
| c | 10 000 náhodných faktů | **90,4** (neustáleno; 24,4 → 72,1 → 85,2 → 90,4) | **27,3** (neustáleno; 5,9 → 7,0 → 13,1 → 27,3) |
| x | síť, která už odvozuje (99,4 / 99,9), si fakta uloží do vah | 6,0 | 5,8 |
| y | potom se učí obojí dohromady | 94,0 (neustáleno; 61,9 → 81,9 → 89,7 → 94,0) | 87,4 (neustáleno; 66,9 → 78,8 → 84,0 → 87,4) |

| Mez | Co chtěla | Vyšlo | Verdikt |
|---|---|---|---|
| D0 platnost | sítě bez paměti znají na konci aspoň 99 % faktů; ustálení zapsáno | fakta 99,9 až 100 % u všech; ustálení zapsáno u každého běhu | **splněna** |
| D1 (hlavní) | „a“ aspoň 30 bodů nad „c“ ve všech losováních | losování 0: 9,3 bodu; losování 1: 72,5 bodu | **nesplněna** (jedno losování pod 10 body stačí) |
| D2 dávka | „a“−„b“ aspoň 10 a „b“−„c“ aspoň 10, ve dvou losováních ze tří | 1,2 a 8,1; 6,2 a 66,3 | **nesplněna** (nevyšla ani v jednom, třetí losování to nezmění) |
| D3 trvalost | „c“ na stropu aspoň 30 bodů pod sítí s pamětí | 9,5 bodu; 72,5 bodu | **nesplněna jako obecné tvrzení** (jedno ano, jedno ne; oba běhy ještě rostou) |
| D4 obrácené pořadí | pokles aspoň 20 bodů; po společném učení se nevrátí blíž než 5 bodů | pokles 93 a 94 bodů; návrat na 5,4 až 5,9 a 12,4 bodu od původní hodnoty, neustáleno, v posledním bloku +4,3 a +3,4 bodu | první půlka **splněna**, druhá **formálně splněna na stropu, ale neustálená a roste**: nečtu ji jako důkaz |
| D5 stejná pravidla | mezi 2 000 a 10 000 věcmi pokles aspoň 30 bodů | 8,5 bodu; 71,2 bodu | **nesplněna jako obecné tvrzení** |

**Co to znamená, rovně.**

1. **Trvalé vytlačení odvozování fakty ve vahách se při této velikosti nepotvrdilo.** Síť bez paměti s 10 000
   náhodnými fakty ve vahách se odvozovat naučí taky, jen mnohem pomaleji a nespolehlivě: po 192 mil. otázek
   má 90 % v jednom losování a 27 % ve druhém a v obou ještě roste. Naše dřívější věta „čím víc faktů síť drží
   ve vahách, tím hůř odvozuje“ platí jen **při stejném rozpočtu učení**. Jako tvrzení o místě ve vahách neplatí
   (hlavní mez D1 nesplněna). Oponent měl v tomto bodě pravdu.
2. **Co paměť v tomto světě opravdu dává: rychlost a spolehlivost.** Síť s pamětí je na 99,8 až 99,9 % po 96 mil.
   otázek v obou losováních. Síť bez paměti potřebuje aspoň dvakrát víc a výsledek se mezi losováními liší
   o 63 bodů. V druhém losování si navíc síť bez paměti za daný strop (2 000 otázek na věc) fakta ani neuložila
   (67,4 %, doučila je až při učení pravidel). Méně učení za stejnou dovednost je úspora výpočtu při učení,
   ne megabajtů na kartě.
3. **Běh „x“ není důkaz vytlačení.** Síť, která odvozovala na 99 %, po učení samých faktů odvozuje na 6 %. To je
   známé zapomínání při učení jedné věci bez opakování druhé (převzato jako známý jev); společné učení dovednost
   vrací (94 a 87 % a roste). Pro stavbu z toho plyne jen to, co už platí: fakta se do vah nevtloukají, a když se
   něco doučuje, staré se opakuje.
4. **Kde tedy megabajty jsou.** Ne v rozdílu „s pamětí proti bez paměti“ při stejné síti, ale v tom, co s pamětí
   jde a bez ní ne: hrubé váhy (G12: síť na 4 bity s pamětí odvozuje, bez paměti o desítky bodů méně) a zákony
   v paměti (G18: čtenář 5,6× až 32× pod spodní hranicí sítě, která by zákony držela ve vahách). Sázka „malé
   jádro s pamětí“ tím nepadá, ale opírá se o G12 a G18, ne o G1c.
5. Skládání dvou kroků je mezi losováními nevyzpytatelné (síť s pamětí 86,3 a 15,9 %; bez čehokoli
   k zapamatování 59,3 a 93,9 %) a u sítí s fakty ve vahách zůstává na hádání (6 až 10 %): převzatý jev (díl A22).

**Vlastní slabá místa.** Dvě losování, ne tři; běhy „c“, „y“ a „n 5 000“ neustálené na stropu; jedna šířka sítě
(při menší síti nebo hrubších vahách může místo začít vázat, to měří G12); umělý svět.

**Pohled bez meze (04:54 UTC; dodatečné čtení, žádná mez předem): skládání dvou kroků.** Všechny běhy obou sérií
zapisují i odvození ve dvou krocích za sebou (hádání je 6,25 %):

| síť | losování 0 | losování 1 |
|---|---|---|
| s pamětí, přesná (G1d `m_d`; G12) | 86,3 %; 48,7 % | 15,9 %; 9,1 % |
| s pamětí, 4 bity (G12) | 42,8 % | 40,2 % |
| s pamětí, 2 bity (G12) | 18,0 % | 17,5 % |
| bez paměti, nic k zapamatování (G1d `r_a`) | 59,3 % | 93,9 % |
| bez paměti, náhodná fakta ve vahách (G1d: 2 000, 5 000, 10 000 věcí, polovina náhodně, návrat po přemazání; G12: přesná i hrubé) | 5,8 až 8,4 % ve všech 10 bězích; 6 z nich dělá jeden krok na 90 až 99 % | 5,8 až 9,1 % ve všech 7 bězích; 3 z nich dělají jeden krok na 90 až 99 % |

Tedy: **žádná síť, která drží náhodná fakta ve vahách, nezačala skládat dva kroky (17 běhů ze 17 u hádání, až
192 milionů otázek; 9 z nich přitom jeden krok zvládá na 90 až 99 %)**. Zbylých 8 běhů se nenaučilo ani jeden krok (hrubé sítě bez paměti, nejtěžší běhy), u těch dva kroky nic neříkají. Sítě, které fakta držet
nemusí (paměť, nebo fakta podle pravidla), dva kroky skládají ve většině běhů. Výhrady: je to pohled po měření;
přesná síť s pamětí v losování 1 také neskládá (9 až 16 %), takže skládání je samo křehké (známé: objevuje se
skokem po delším učení, běh N3b); sítě bez paměti mohou začít později.
Proč na tom záleží: sázka „paměť uvolní síti místo na uvažování“ v jednom kroku slábne (síť bez paměti dožene),
ale ve dvou krocích, tedy tam, kde jde o úvahu do hloubky, ji tahle čísla podporují. **Domněnka k ověření s mezí
předem (další losování G1d a G12; návrh meze D6: sítě s náhodnými fakty ve vahách zůstanou ve dvou krocích pod
12,5 % ve všech bězích, síť s pamětí na 4 bity bude nad 30 %):** fakta ve vahách brání naučit se skládat kroky.

**Rešerše k tomu (05:06 UTC; dvě hledání, jen souhrny a abstrakty): jev je známý, přebíráme ho jako fakt a mez
D6 se nezavádí.** Velké modely doučené na fakta „A → B“ a „B → C“ v oddělených dokumentech neodpoví na „A → C“
bez psaných mezikroků (úroveň hádání); když je jedno z fakt v zadání, nebo když smějí psát mezikroky, odpoví
([2411.16353](https://arxiv.org/abs/2411.16353), „prokletí dvou kroků“). Příčina podle
[2509.24653](https://arxiv.org/abs/2509.24653): učení uloží oba jednotlivé kroky do oddělených rysů, které se
nepotkají. Skládání uvnitř vah se objeví až po velmi dlouhém učení daleko za bodem, kdy síť umí učicí příklady,
a jen pro kombinace podobné učeným ([2405.15071](https://arxiv.org/abs/2405.15071)). Naše čísla jsou s tím
v souladu (17 běhů ze 17 u hádání; síť, která fakta drží v paměti nebo je držet nemusí, skládá). Podle pravidla
„ověřené se neměří znovu“ tedy žádná nová série ani mez: zapsáno jako převzatý díl **A22** (dokument 16), řádek
v README (kap. 6 A a F) a pokyn **U40**. **Co je na našich číslech nové (rešerše nenašla):** megabajty a hrubé
váhy. Síť na 4 bity s pamětí (0,10 MB) skládá dva kroky na 43 a 40 %, přesná síť bez paměti v souboru 3,7× větším
(0,37 MB) je u hádání. To se dál čte z běžících sérií G12 a G1d jako vedlejší výsledek (bez meze, dokud ji před
třetím losováním nezapíšeme).

### Rozdělení dalšího rozpočtu na pokusy (doporučení oponenta, přebíráme)

| Větev | Podíl |
|---|---|
| G1c, G1d: fakta a odvozování | 30 % |
| G12: přesnost vah × paměť | 25 % |
| G14, G15, G16: společně rostoucí síť a paměť | 20 % |
| G13: naučená pyramida | 15 % |
| G3b: šachovnice se součtem políček | 10 % |

K tomu první losování G17 (pokyn majitele ověřit; asi 2 až 3 USD). Střed výzkumu podle oponenta i podle nás:
kolik síť ztrácí tím, že slouží i jako sklad faktů, a o kolik se dá jádro zhrubit, když fakta drží paměť.

## 20. Série G12: jak hrubé mohou být váhy, když síť nemusí držet fakta (hlavní osa podle oponenta)

### Proč

Střed ADN-R je jedna věta: když fakta leží v paměti, jádro sítě se dá zhrubit víc, než když je musí držet samo.
Oponent (část 2) to označil za hlavní hypotézu a navrhl jí dát čtvrtinu rozpočtu. Dosud jsme měřili každou stranu
zvlášť: paměť (G1b, G1c, G1d) a hrubé váhy (G3a, G3b). Tady se měří obojí v jedné síti.

### Co už ve světě je (rešerše; z výsledků hledání 1. 1. 2027, práce nečteny celé, čísla nepřevzata)

- **Hotové modely ve 4 bitech s vyhledáváním:**
  [The Impact of Quantization on Retrieval-Augmented Generation](https://arxiv.org/abs/2406.10251): když model se
  7 mld. vah úlohu zvládá, 4 bity mu práci s dohledaným textem nezhorší. Jde o převod hotového modelu.
- **Učení s hrubými vahami od začátku, bez paměti:** [pQuant](https://arxiv.org/abs/2602.22592) (pod 2 bity),
  [1-Bit Wonder](https://arxiv.org/abs/2602.15563) (při pevné velikosti souboru se vyplatí méně bitů a víc vah),
  [QuEST](https://arxiv.org/abs/2502.05003) a modely se třemi hodnotami váhy (už převzato, B11).
- **Co zmenšení bere dřív:** [The Cost of Compression](https://arxiv.org/abs/2312.00960) a
  [When Reasoning Meets Compression](https://arxiv.org/abs/2504.02010) říkají, že uložené znalosti trpí víc než
  uvažování; [srovnání z roku 2026](https://arxiv.org/abs/2602.09130) říká opak. Věta v plánu „zmenšení bere
  nejdřív znalosti“ byla proto příliš silná a je opravená.
- **Nenalezeno (díra B-1 trvá):** síť učená od začátku s hrubými vahami a zároveň s pamětí, srovnaná se stejnou
  sítí, která fakta drží ve vahách, při stejném odvozování.

### Jak je to postavené

Kód: `world2.py`, `net.py`; běh `adn/gpu/run12.sh`, obal `adn/gpu/g12.sh`. Svět pravidel s oddělenými generátory
(200 pravidel, stejná ve všech bězích losování), síť tří vrstev šířky 64.

- **Hrubé váhy od prvního kroku:** každá váha je jedna z K hodnot tabulky společné celé síti, každý řádek matice
  má své měřítko. K = 16, 4, 2 znamená 4, 2 a 1 bit na váhu; vedle toho přesná síť (16 bitů). Postup je známý
  (v sérii G3a běží jako „tři hodnoty váhy“); nová je otázka, ne nástroj.
- **Dvě větve:** „m“ má fakta v paměti. „r“ paměť nemá: nejdřív si fakta uloží do vah (dokud jich nezná 99 %,
  nejvýš 2 000 otázek na věc), potom se učí pravidla.
- **Učení do ustálení:** bloky po 32 milionech otázek, dokud se hlavní číslo mezi dvěma bloky pohne o méně než
  2 body; nejvýš 4 bloky, jinak „neustáleno“.
- **Hlavní číslo:** odvozování se správně dosazenými vlastnostmi na dvojicích (věc, pravidlo), na které se při
  učení nikdo neptal.
- **Velikost souboru:** síť a u větve „m“ i tabulka paměti (3 bajty na věc: 2 bajty jméno, 1 bajt obě
  vlastnosti; 5 000 věcí je 0,015 MB).

| Věcí | Bity na váhu | Větve | Běhů |
|---|---|---|---|
| 5 000 | 16, 4, 2, 1 | m, r | 8 |
| 2 000 | 16, 2, 1 | m, r | 6 |

### Meze (zapsané 1. 1. 2027 ve 23:45 UTC, před prvním během)

- **Q0 platnost:** přesné sítě obou větví odvodí při 2 000 věcech po ustálení aspoň 90 %. Síť bez paměti se
  počítá, jen když zná aspoň 99 % faktů; jinak se zapíše „fakta neudržela“ (u hrubých vah je i to výsledek).
- **Q1 paměť snižuje potřebnou přesnost vah (hlavní):** při 5 000 věcech existuje počet bitů, při kterém síť
  s pamětí odvodí do 5 bodů od své přesné podoby a síť bez paměti je aspoň 20 bodů pod svou přesnou podobou,
  nebo neudrží 99 % faktů. Ve všech třech losováních (jedno losování = předběžně).
- **Q2 úspora megabajtů:** nejmenší soubor (síť a tabulka paměti), se kterým síť s pamětí odvodí aspoň 90 %, je
  aspoň 2× menší než nejmenší soubor, se kterým to dokáže síť bez paměti (a zná 99 % faktů). Když to síť bez
  paměti při 5 000 věcech nedokáže vůbec, čte se mez při 2 000 věcech.
- **Q3 dávka:** výhoda sítě s pamětí při 2 bitech (rozdíl odvozování mezi větvemi) je při 5 000 věcech aspoň
  o 10 bodů větší než při 2 000 věcech.
- **Q4 jak nízko:** síť s pamětí drží do 5 bodů od přesné podoby ještě při 2 bitech na váhu (soubor asi 8×
  menší).

Když Q1 nevyjde (obě větve snesou stejnou hrubost), paměť potřebnou přesnost vah nesnižuje **v této
konfiguraci**: síť tří vrstev šířky 64, 200 pravidel, 2 000 až 5 000 věcí, jedna společná tabulka K hodnot
s měřítkem řádku, učená od prvního kroku. Zapíše se jako slepá cesta s konfigurací. Větší zátěž fakty (10 000
věcí) a vlastní jazykový model učený od nuly tím zavřené nejsou.

### Co série říct může a co ne

Je to umělý svět a malá síť. Řekne, jestli jev existuje a jak je tu velký. Pro velký jazykový model je to podklad
pro další krok (vlastní model učený od nuly, 10 až 100 milionů vah), ne důkaz. Nespolehlivá paměť a vrstvy
jistoty přijdou ve druhé vlně. Odhad ceny: 3 až 4 USD za losování.

Stav 2. 1. 2027 00:05 UTC: kód a skript jsou hotové; zkouška v malém na procesoru prošla celá (28 běhů, žádná chyba; jen kontrola chodu, čísla nic neříkají). Na kartu půjde po G17 a G1d, až to
dovolí kredit.

**Na kartě od 2. 1. 2027 01:28 UTC** (stroj `adn-g12w0`, commit `caf8d7ec`, pojistka 06:28): zkouška na kartě
prošla, běhy prvního losování jedou. První čtyři běhy jsou rozjezd větve **s pamětí** (5 000 věcí): sítě s 1, 2
a 4 bity na váhu i přesná síť čtou fakta z paměti na 100 % (soubory 0,032 / 0,055 / 0,100 / 0,369 MB). O ukládání
faktů do hrubých vah to neříká nic. *Oprava 01:50 UTC:* původně jsem ty čtyři běhy mylně zapsal jako fakta
uložená ve vahách; v těchto bězích je paměť zapnutá. První běh větve **bez paměti** (01:45 UTC): přesná síť si
5 000 faktů uložila do vah jen na 87 % v rozpočtu 10 milionů otázek (pro započítání do mezí musí umět 99 %;
rozhodne až číslo po učení pravidel). Síť bez paměti se 4 bity na váhu (0,100 MB) si fakta uložila na 99 %.

**První blok učení pravidel (02:00 UTC; 5 000 věcí, přesné sítě, losování 0):** síť **s pamětí** odvodí po prvním
bloku 98,5 %; síť **bez paměti** (fakta zná na 100 %) 13,4 %. To je stejný obraz jako v G1c. Hrubé sítě ještě
běží. Přesná síť s pamětí se **ustálila po druhém bloku** (98,5 → 99,5 %; dva kroky za sebou 48,7 %).
Přesná síť **bez paměti** po druhém bloku (02:19 UTC): 71,8 % (po prvním 13,4 %; křivka druhého bloku 24,5 → 44,4
→ 62,6 → 71,8), ještě roste. Poctivé čtení: při 5 000 věcech se síť bez paměti odvozovat učí také, jen
několikrát pomaleji; síť s pamětí byla na 98,5 % po prvním bloku. Jestli síť bez paměti dojde až nahoru, ukážou
další bloky. **Třetí blok (02:39 UTC): 84,5 %** (křivka 51,4 → 63,5 → 76,0 → 84,5; dva kroky za sebou 6,6 %), stále
roste. Síť s pamětí tedy došla na 98,5 % za 32 milionů otázek, síť bez paměti je po 96 milionech na 84,5 %.
Losování 1: síť bez paměti po prvním bloku 17,4 % (losování 0: 13,4 %), síť s pamětí 95,4 %.
**Čtvrtý blok (02:50 UTC): 90,9 %**; tím je strop čtyř bloků vyčerpán a běh je zapsán jako **neustálený**
(13,4 → 71,8 → 84,5 → 90,9 %; poslední krok +6,4 bodu). Síť bez paměti tedy po 128 milionech otázek pořád roste
a je 8,6 bodu pod sítí s pamětí, která se ustálila na 99,5 % po 64 milionech.

**První hrubé sítě s pamětí: hlavní otázka série (03:00 UTC; losování 0, 5 000 věcí, šířka 64, první blok
32 milionů otázek, neustáleno).** Všechny čtou fakta z paměti na 100 %.

| váhy sítě s pamětí | megabajty | odvodí | křivka po čtvrtinách | dva kroky za sebou |
|---|---|---|---|---|
| přesné (16 bitů) | 0,369 | 98,5 % (po druhém bloku 99,5 %, ustáleno) | | 36,3 % (48,7 %) |
| 4 bity | 0,100 | 62,8 % | 44,2 → 59,7 → 65,3 → 62,8 | 35,4 % |
| 2 bity | 0,055 | 39,4 % | 25,2 → 32,1 → 36,8 → 39,4 | 18,5 % |
| 1 bit | 0,032 | 20,0 % | 14,8 → 17,1 → 19,7 → 20,0 | 10,0 % |

Čtení, rovně: **po prvním bloku paměť hrubým vahám odvozování nezachránila.** Síť, která fakta vůbec držet nemusí,
ztrácí se 4 bity 36 bodů, se 2 bity 59 bodů a s 1 bitem 78 bodů proti své přesné podobě. Mez Q4 (2 bity do 5 bodů
od přesné podoby) je po prvním bloku daleko; Q1 potřebuje i sítě bez paměti, které ještě počítají. Co zatím
nevíme: (1) hrubé váhy se učí několikrát pomaleji (G3a, G3b), další bloky mohou rozdíl zmenšit; křivka 4 bitů ale
na konci bloku stojí (65,3 → 62,8); (2) jak dopadnou stejně hrubé sítě bez paměti. Při stejných megabajtech: síť
na 4 bity šířky 64 (0,100 MB, 62,8 %) je zhruba tam, kde přesná síť šířky 32 v sérii G17 (0,111 MB, 69,1 %; jiný
počet věcí, takže jen orientačně). Hrubé váhy tu tedy zatím megabajty nešetří ani s pamětí. První výklad
(03:00 UTC) zněl „úzké hrdlo je odvozování a to potřebuje přesnost vah“; **ve 03:15 UTC ho opravuji**, viz
odstavec „Co ten pokus u hrubých sítí vlastně měří“ níže: jde o kapacitu, protože pravidla tohoto světa jsou
tabulky, které musí ležet ve vahách.

**Hrubá síť bez paměti (03:10 UTC; 4 bity, první blok):** fakta 99,4 %, odvodí 16,4 % (křivka 6,4 → 6,6 → 12,3 →
16,4; dva kroky 7,5 %). Při 4 bitech je tedy po prvním bloku síť s pamětí o 46 bodů výš (62,8 proti 16,4 %);
u přesných sítí to bylo 98,5 proti 13,4 %. Paměť pomáhá i hrubé síti, jen ji nedostane na úroveň přesné. Druhé
losování: přesná síť s pamětí 95,4 → 99,6 % po druhém bloku.

**Doplněno 03:55 UTC:** druhé losování, přesná síť bez paměti: 17,4 → 51,4 → 72,7 % (roste; s pamětí 99,9 % a ustáleno).
**Doplněno 04:25 UTC:** síť na 4 bity s pamětí, druhý blok: 62,8 → **72,2 %** (křivka 63,7 / 70,1 / 78,1 / 72,2; dva
kroky 42,8 %; 0,1004 MB); v druhém losování první blok 62,2 %. Síť na 2 bity s pamětí v druhém losování 37,4 %
(první losování 39,4 %; 0,0549 MB). Síť na 2 bity bez paměti je ve třech čtvrtinách druhého bloku na 9,0 % (u
hádání). Oba stroje běží od 04:18 z verze s opraveným pravidlem ustálení (kapitola 19): běh na úrovni hádání se
nezavře jako ustálený.

**Doplněno 04:50 UTC (přehled pomocníka 04:32, čteno ze souborů):** síť na 2 bity s pamětí je **ustálená na
40,0 %** (39,4 → 40,0; 0,0549 MB; dva kroky 18,0 %); síť na 1 bit s pamětí po druhém bloku 22,5 % (první blok
20,0 %; druhé losování 20,3 %). **Síť na 4 bity bez paměti se v druhém bloku rozběhla: 16,4 → 44,3 %** (křivka
18,0 / 31,1 / 39,5 / 44,0; fakta 98,9 %; 0,1004 MB; druhé losování první blok 25,2 %). Rozdíl „s pamětí 72,2 %
proti bez paměti 44,3 %“ při stejných megabajtech tedy po druhém bloku je 28 bodů, ne 46 bodů jako po prvním;
kolik z něj zbude po ustálení, se teprve uvidí (stejný vzor jako u přesných sítí v G1d: síť bez paměti se učí
pomaleji a dohání). Přesná síť bez paměti v druhém losování: 17,4 → 51,4 → 72,7 → 84,4 %, po čtyřech blocích
neustáleno (první losování 90,9 %). Síť na 1 bit bez paměti při 2 000 věcech 7,0 % (hádání).

**Doplněno 05:03 UTC (přehled pomocníka 05:01):** síť na 1 bit bez paměti ani po druhém bloku: fakta 54,9 %,
odvodí 6,4 % (hádání; 0,0322 MB). Do tak malého souboru se 5 000 věcí nevejde (drží jich asi polovinu) a na
pravidla nezbývá nic; stejná síť s pamětí odvodí 22,5 %. Síť na 2 bity bez paměti, druhé losování, první blok:
fakta 92,3 %, odvodí 8,7 %.

**Doplněno 05:25 UTC (přehled pomocníka 05:17):** síť na 1 bit s pamětí při 2 000 věcech je **ustálená na 21,8 %**
(21,5 → 21,8; 0,0322 MB): méně věcí v paměti jí nepomohlo (5 000 věcí: 22,5 %), brzdí ji tedy pravidla ve vahách,
ne fakta. Síť na 1 bit bez paměti, druhé losování: fakta 59,4 %, odvodí 8,1 %.

**Doplněno 05:54 UTC (přehledy pomocníka 05:45 a 05:52), losování 0.** S pamětí: síť na 4 bity po třetím bloku
**86,7 %** (62,8 → 72,2 → 86,7; dva kroky 65,8 %; 0,1004 MB; ještě roste); síť na 1 bit je **ustálená na 23,0 %**
(22,5 → 23,0; 0,0322 MB); síť na 2 bity při 2 000 věcech po prvním bloku 35,0 %. Bez paměti: síť na 4 bity po
třetím bloku 51,4 % (16,4 → 44,3 → 51,4; fakta 98,3 %; dva kroky 7,0 %); síť na 1 bit při 2 000 věcech po druhém
bloku fakta 93,1 %, odvozování 6,4 % (hádání). Při 4 bitech a stejných megabajtech je tedy síť s pamětí o 35 bodů
výš než bez paměti (86,7 proti 51,4 %) a jako jediná skládá dva kroky; obě ještě rostou, verdikty Q0 až Q4 až po
ustálení.

**Doplněno 03:30 UTC, zbylé hrubé sítě bez paměti (první blok):** 1 bit: fakta 58,2 %, odvodí 6,2 %; 2 bity: fakta
94,9 %, odvodí 5,7 % (křivky ploché kolem 6 %, tedy hádání). Celé srovnání po prvním bloku při stejných megabajtech:

| váhy | megabajty | s pamětí odvodí | bez paměti odvodí | bez paměti zná fakta |
|---|---|---|---|---|
| 1 bit | 0,032 | 20,0 % | 6,2 % | 58,2 % |
| 2 bity | 0,055 | 39,4 % | 5,7 % | 94,9 % |
| 4 bity | 0,100 | 62,8 % | 16,4 % | 99,4 % |
| přesné | 0,369 | 98,5 % | 13,4 % (po čtyřech blocích 90,9 %) | 100 % |

Paměť tedy pomáhá při každé hrubosti (+14, +34, +46 a +85 bodů po prvním bloku). Doplněno 03:40 UTC: síť na
1 bit s pamětí při 2 000 věcech odvodí 21,5 % (při 5 000 věcech 20,0 %): když fakta drží paměť, na počtu věcí
nezáleží a strop dává místo na pravidla, což sedí s výkladem o kapacitě. Druhé losování: přesná síť s pamětí se
ustálila na 99,9 % po třetím bloku. Druhé losování, přesná síť bez
paměti: 17,4 → 51,4 % po druhém bloku (losování 0: 13,4 → 71,8 %).

**Co ten pokus u hrubých sítí vlastně měří (výklad 03:15 UTC, pohled bez mezí).** Pravidla tohoto světa jsou
skryté tabulky: 200 pravidel × 256 buněk × 4 bity = 204 800 bitů (0,026 MB). Nikde nejsou zapsaná; síť je musí
mít ve vahách. Fakta o 5 000 věcech jsou proti tomu jen 40 000 bitů (0,005 MB). „Odvodit“ tu znamená „znát buňku
tabulky pravidla“. Z podílu správných odpovědí jde dopočítat, kolik bitů tabulek síť drží (správně = podíl
známých buněk + šestnáctina u neznámých):

| váhy sítě s pamětí | megabajty | odvodí | drží z tabulek pravidel | bitů na jednu váhu | bitů souboru na bit pravidla |
|---|---|---|---|---|---|
| 1 bit | 0,032 | 20,0 % | 30 tisíc bitů (15 %) | 0,17 | 8,6 |
| 2 bity | 0,055 | 39,4 % | 72 tisíc bitů (35 %) | 0,40 | 6,1 |
| 4 bity | 0,100 | 62,8 % | 124 tisíc bitů (60 %) | 0,68 | 6,5 |
| přesné (16 bitů) | 0,369 | 98,5 % | 202 tisíc bitů (98 %, u stropu) | 1,09 | nejvýš 14,6 |

Všechny tři hrubé sítě využijí asi 17 až 20 % svých uložených bitů a drží tolik pravidel, kolik odpovídá jejich
megabajtům. Je to **otázka kapacity**, ne doklad, že úvaha potřebuje přesné váhy: hrubá síť stejné šířky je 4× až
11× menší soubor a vejde se do ní úměrně méně tabulek. Na megabajt jsou hrubé sítě po prvním bloku stejně dobré
nebo lepší než přesná (6 až 9 bitů souboru na bit pravidla proti nejvýš 14,6; přesná síť je u stropu, její
skutečná hodnota může být nižší). Stejně vychází ukládání faktů bez paměti: síť na 1 bit uložila 19,6 tisíce bitů
faktů (0,11 bitu na váhu). Přímé srovnání při stejných megabajtech v sérii chybí (přesné sítě jsou jen šířky 64):
proto **doplněk G12m** (přesné sítě s pamětí šířky 16, 24 a 32, tedy 0,036 / 0,069 / 0,111 MB, stejný svět; doplněk
po zapsání mezí, meze Q0 až Q4 se nemění, čte se jako pohled bez mezí).

Co z toho plyne (hypotéza, ne výsledek): (1) u znalostí uložených ve vahách rozhoduje počet bitů, ne to, jestli
jde o „fakta“, nebo o „pravidla“; hrubé váhy samy megabajty nešetří, mění šířku za přesnost. (2) Megabajty na kartě
ušetří to, co se z vah vystěhuje. Paměť faktů vystěhovala 40 000 bitů; tabulky pravidel, které ve vahách zůstaly,
jsou 5× větší. Druhá vrstva paměti, kterou majitel navrhl hned na začátku („přepisovatelné zákony“), říká právě
tohle: **zákony patří do paměti také** a ve vahách má zůstat jen dovednost číst a skládat. To je série G18
(kapitola 21).

**Kolik faktů udrží hrubé váhy bez paměti (02:09 UTC; 5 000 věcí, losování 0, jen ukládání faktů, rozpočet
10 milionů otázek):**

| bitů na váhu | soubor | síť bez paměti zná fakta na | síť s pamětí čte fakta na |
|---|---|---|---|
| 1 | 0,032 MB | 52,1 % | 100 % |
| 2 | 0,055 MB | 89,6 % | 100 % |
| 4 | 0,100 MB | 99,0 % | 100 % |
| přesná | 0,369 MB | 87,0 % (losování 1: 99,2 %; po bloku pravidel 100 %) | 100 % |

První čtení: hrubá síť bez paměti fakta neudrží (při 1 bitu polovinu, při 2 bitech devět z deseti); síť
s pamětí je držet nemusí. To je polovina meze Q1 („síť bez paměti neudrží 99 % faktů“); druhá polovina je, jestli
hrubá síť s pamětí odvozuje do 5 bodů od přesné. Ty běhy ještě jedou. Pozor: ukládání faktů mělo pevný rozpočet
a přesná síť se v něm v losování 0 zastavila na 87 %, takže čísla 52 a 90 % mohou být zčásti jen pomalejší
učení; mez Q1 se čte až po blocích pravidel, kde se fakta učí dál. Losování 1 (02:29 UTC): přesná síť s pamětí má po prvním bloku 95,4 % (losování 0: 98,5 %). Druhé losování běží od 01:52 UTC na stroji `adn-g12w1` (pojistka 06:51; karta za 0,59 USD za hodinu, protože
levnější nebyla volná).

### Druhý stupeň: jazykový model na skutečném textu (návrh, 2. 1. 2027 01:48 UTC; meze až před prvním během)

Most z umělého světa k první metě („náš Qwen 2× až 3× lepší“). Půjde na kartu po verdiktu první vlny a po dobití
kreditu; když Q1 v umělém světě nevyjde, zavírá se jen tamní konfigurace a tento stupeň se měří stejně.

- **Otázka:** snese jazykový model, který má při učení i při zkoušce po ruce paměť textu, méně bitů na váhu než
  stejně velký model bez paměti? Počítá se celý soubor (síť a paměť) při stejné kvalitě.
- **Převzaté:** model učený od začátku s pamětí textu (A18: až 25× méně vah při stejné předpovědi textu); paměť
  nejbližších sousedů (A19: 18,65 → 16,12; paměť může nahradit část učení); tři hodnoty váhy učené od začátku
  (B11). Převzatá omezení: zisk paměti je hlavně z překryvu mezi pamětí a zkoušeným textem (A12) a psaný text
  se přimícháním sousedů nezlepší (A1). Proto se bude měřit zvlášť na úsecích s překryvem a bez něj a hlavní číslo
  nebude jen chyba předpovědi.
- **Nové (díra B-1):** součin obou. Hlavní číslo je **rozdíl mezi přesnou a hrubou sítí s pamětí proti stejnému
  rozdílu bez paměti**, při stejné stavbě a stejném učení.
- **Stavba (k doladění před prvním během):** sítě s 10, 30 a 100 miliony vah; váhy přesné, se třemi hodnotami a
  s 1 bitem; bez paměti a s pamětí (dohledané úseky vložené do vstupu při učení i při zkoušce); veřejný
  encyklopedický text s oddělenou zkušební částí; paměť nejdřív z učicího textu, potom i z textu, který síť při
  učení neviděla (zápis bez učení, požadavek samozdokonalování).
- **Co se měří:** znalostní otázky (s pamětí a bez ní; zvlášť to, co v paměti je a co ne), úlohy na čtení
  s porozuměním, kde fakta stojí v zadání (uvažování bez pomoci paměti), chyba předpovědi textu po úsecích
  s překryvem a bez něj, megabajty souboru, výpočet na odpověď.
- **Cena:** odhad desítky USD (učení sítě se 100 miliony vah je několik hodin karty na jednu podobu); proto až po
  dobití a s mezemi zapsanými předem.
- **Co říct může a co ne:** řekne, jestli se jev z umělého světa přenáší na skutečný text a jak je velký při
  10 až 100 milionech vah. O modelu s miliardami vah neřekne nic jistého; tam rozhodne až doučení veřejných vah
  (kapitola 5c plánu).

#### Druhý stupeň: program, stavba a meze (zapsáno 2. 1. 2027 ve 02:24 UTC, před prvním během na kartě)

Program: `experiments/vetev/memtext.py` (síť a hrubé váhy bere z `net.py`, text z `prep.py`). Zkouška v malém na
procesoru doběhla celá (hledání sousedů, učení přesné i hrubé sítě s pamětí i bez ní, tabulka mezí); její čísla
nic neříkají.

**Stavba pokusu** (znění po opravě návrhu ve 02:45 až 02:50 UTC, viz níže; na kartě zatím neběželo nic).

- *Text:* WikiText-103 ve 4 096 slovních kouscích (153 milionů kousků k učení), rozdělený na bloky po 512 kouscích.
  - **Tělo** je všechno kromě posledních 2 milionů kousků. Každý šestnáctý blok těla je **držený**: síť se ho nikdy
    neučí a není ani v paměti. Na drženém textu se čtou meze („známé články“: zbytek článku síť viděla a je v paměti).
  - **Čerstvý text** jsou poslední 2 miliony kousků: nikdy se neučí; bloky se střídavě zapisují do paměti a zkoušejí
    (zápis bez učení).
- *Paměť:* tělo bez držených bloků, nasekané po 32 kouscích (asi 4,4 milionu úseků). Drží tedy **ostatní části
  každého článku**, jako má paměť hotového systému držet fakta, která síť potřebuje. Na disku je to asi 500 MB textu;
  **do megabajtů sítě se nepočítá** a vždy se uvádí zvlášť. Megabajty sítě jsou váhy, které musí ležet na kartě.
- *Okno:* 128 vlastních kousků; prvních 32 je dotaz (neboduje se), dalších 96 jsou cíle. Před nimi má **každá**
  síť 128 kousků vlastního předchozího textu. Před ty se dá buď **paměť** (dva nejpodobnější úseky paměti, každý
  s 32 kousky, které po něm následují; 2 × 64 kousků), nebo **ještě starší vlastní text** (dalších 128 kousků).
  Obě podoby tedy čtou 384 kousků a počítají stejně; liší se jen tím, čím je vyplněno prvních 128 míst.
  Ztráta i všechna měření počítají jen 96 cílů.
- *Hledání* je pro všechny sítě stejné a neučí se: úsek je součet náhodných vektorů svých kousků a dvojic kousků
  vážených vzácností; 48 nejbližších úseků se pak seřadí přesným váženým překryvem kousků s dotazem.
  **Jedno pravidlo pro učení i všechny zkoušky:** soused nikdy neleží blíž než 512 kousků od svého okna (nikdy
  tedy neukazuje text okna ani jeho okolí); vzdálenější části téhož článku přijít smějí. Program si to po hledání
  sám zkontroluje (žádný soused blíž než 512 kousků, žádný neukazuje držený text, žádné učicí okno se drženého
  textu nedotýká) a bez té kontroly nic neuloží.
- *Sítě:* tři velikosti (12, 42 a 105 milionů vah: šířka 384 a 6 vrstev, šířka 640 a 8 vrstev, šířka 1 024 a 8 vrstev; rychlost učení 0,001 / 0,0006 / 0,0004, stejná pro všechny podoby jedné velikosti, určená předem); váhy přesné (16 bitů), tři hodnoty, 1 bit (jedna společná
  tabulka s měřítkem řádku od prvního kroku, stejná podoba jako v první vlně G12); každá s pamětí a bez ní.
  První vlna: dvě menší velikosti (12 běhů), jedno pořadí učení; třetí velikost a další pořadí podle výsledku
  a kreditu. Učení: jeden průchod textem (134 milionů cílů); křivka po 2,5 až 120 milionech cílů na drženém
  textu a na ověřovacím textu.
- *Zkoušené texty* (u každého bity na cílový kousek, méně je lépe):
  - **známé články** (držené bloky; nejvýš 6 000 oken): hlavní zkouška, na ní se čtou meze L0 až L4 a L6;
  - **nové články** (zkušební text WikiText-103; v paměti nejsou): co se stane, když fakta v paměti chybí;
  - **čerstvý text** s pamětí, jak byla, a s polovinou toho textu zapsanou do paměti (mez L5);
  - **učený text** (vzorek 4 000 učicích oken): kolik z naučeného textu drží váhy samy.
- *U každého textu:* všechna okna; zvlášť okna, kde cíle sdílejí se sousedy aspoň 8 kousků za sebou (překryv),
  a ostatní; zvlášť vzácné a běžné kousky (běžné = ty, které tvoří polovinu textu) a podíl správně uhodnutých;
  prvních 32 cílů a zbylých 64; totéž s náhodnými sousedy (čte síť paměť?); megabajty sítě.

**Oprava návrhu 2. 1. 2027 ve 02:45 UTC, před prvním během na kartě: co se změnilo a proč.** První znění (02:24)
dávalo do paměti jen cizí články: při učení se vlastní článek okna vynechával a meze se měly číst na zkušebním textu,
jehož články v paměti nejsou. Paměť navíc nahrazovala celý vlastní předchozí text okna. Tři důvody ke změně:

1. *Otázka sama.* Ptáme se, jestli síť, která **má potřebná fakta v paměti**, snese hrubší váhy. Paměť, která
   fakta o zkoušeném článku nemá, tohle neměří; měří jen shody s jinými články. Ve světě pravidel (první
   vlna G12) paměť fakta drží vždy; na skutečném textu tomu odpovídá paměť se zbytkem téhož článku.
2. *Čisté srovnání.* V prvním znění síť s pamětí neviděla svůj předchozí text a síť bez paměti ano; rozdíl mezi
   nimi by míchal přínos paměti se ztrátou vlastního kontextu. Teď obě čtou stejných 128 předchozích kousků
   a liší se jen tím, čím vyplní dalších 128 míst (paměť, nebo starší vlastní text). Výpočet zůstává stejný.
   Hotový systém to má stejně: dotaz s vlastním kontextem má vždy, paměť k němu přidává.
3. *Zkouška v malém na procesoru* (první znění; paměť 20 milionů kousků, síť šířky 96 se 3 vrstvami; jen kontrola
   chodu): po 2,5 a 5 milionech cílů měla síť s pamětí cizích článků 7,33 a 6,83 bitu, síť s vlastním předchozím
   textem 7,35 a 6,82 bitu, tedy žádný rozdíl. Sítě se v té chvíli sotva začaly učit, takže to o přínosu paměti
   nic neříká; ukázalo to jen, že první znění nemá pojistku pro případ, že paměť cizích článků nepomůže.

Znění mezí L0 až L6 se nemění. Mění se text, na kterém se L0 až L4 a L6 čtou (držený text známých článků místo
zkušebního textu nových článků), a vstup sítí (384 kousků místo 256). Čísla pro nové články se uvádějí vedle, bez
mezí; tím zůstává změřený i případ prvního znění (paměť, která fakta o článku nemá). Sousedé se vynechávají do
512 kousků od okna místo do 4 096 kousků. Cena první vlny tím roste asi na 6 až 9 USD (delší vstup).

**Co je převzaté a co nové.** Převzaté (neměří se znovu, slouží jen jako kontrola platnosti): síť učená s dohledaným
textem ve vstupu (A18) a hrubé váhy učené od prvního kroku (B11). Nové (díra B-1): jejich součin, tedy jestli paměť
sníží cenu hrubých vah.

**Rešerše před prvním během (2. 1. 2027 02:33 UTC; tři hledání a pět abstraktů, práce nečteny celé).** Práci, která
by u sítě s pamětí textu měřila cenu hrubých vah proti stejné síti bez paměti, hledání nenašlo; díra B-1 trvá.
Co se našlo vedle a přebírá se:

- Převod hotového modelu se 752 mil. vah na tři hodnoty bere jako první odborná fakta (čtení odpovědi ze stavu sítě
  43,8 → 26,2 %), dovednosti se drží na 77 až 96 % ([2608.28809](https://arxiv.org/abs/2608.28809); dokument 16,
  B16). To je přímý důvod čekat, že paměť faktů cenu hrubých vah sníží; změřené to není.
- Jedno slovo paměti na jednu váhu modelu dá 91 % největšího zisku z paměti; dohledávání v textu, který model už
  viděl, si většinu zisku drží ([2604.00715](https://arxiv.org/abs/2604.00715); dokument 16, A11). Naše paměť má
  151 milionů kousků na 12 až 105 milionů vah, tedy nad tímto pravidlem u všech tří velikostí.
- Síť se třemi hodnotami váhy učená od nuly (132 mil. vah, bez paměti; [TernaryLM](https://arxiv.org/abs/2602.07374))
  a paměť jako samostatná naučená síť ([2607.27919](https://arxiv.org/abs/2607.27919); dokument 16, A20): obojí
  bez spojení hrubých vah s pamětí.
- Dvojkové zápisy dohledaných textů ([BTR](https://arxiv.org/abs/2310.01329)) zmenšují paměť, ne váhy sítě.

**Meze.** „Cena hrubých vah“ = o kolik bitů na cílový kousek je hrubá síť horší než přesná síť stejné velikosti
a stejné podoby (s pamětí, nebo bez ní), počítáno na stejných oknech.

- **L0 platnost:** přesná síť s pamětí potřebuje aspoň o 2 % méně bitů než přesná síť bez paměti. Když ne, paměť
  tu nefunguje a ostatní meze se nečtou.
- **L1 paměť snižuje cenu hrubých vah (hlavní):** u tří hodnot váhy je cena s pamětí nejvýš 70 % ceny bez paměti,
  u obou velikostí první vlny. Když je nad 90 %, paměť cenu hrubých vah v této konfiguraci nesnižuje.
- **L2 hrubá síť s pamětí dorovná přesnou bez paměti:** síť se třemi hodnotami váhy a s pamětí má nejvýš tolik
  bitů jako přesná síť stejné velikosti bez paměti (soubor vah na kartě asi 10× menší při stejné kvalitě).
- **L3 bez překryvu:** L1 platí i na oknech bez překryvu se sousedy, aspoň na 85 % (cena s pamětí nejvýš 85 % ceny
  bez paměti). Hlídá převzatou výhradu, že zisk paměti je hlavně z opsaných úseků (A12).
- **L4 paměť nese fakta:** u hrubé sítě ušetří paměť na vzácných kouscích aspoň dvakrát víc bitů než na běžných.
- **L5 zápis bez učení:** když se do paměti zapíše text, který síť nikdy neviděla, klesnou bity na sousedních
  blocích téhož textu aspoň o 3 % proti paměti bez něj; nic se přitom neučí.
- **L6 menší a hrubá proti větší a přesné:** hrubá síť s pamětí je aspoň tak dobrá jako přesná síť bez paměti,
  která má aspoň dvakrát víc vah (čte se, až bude víc velikostí).

Meze L0 až L4 a L6 se čtou na drženém textu známých článků (oprava návrhu výše), L5 na čerstvém textu.

Když L1 nevyjde, zavírá se jen tato konfigurace: sítě s 12 a 42 miliony vah, WikiText-103, paměť dvou dohledaných
úseků ve vstupu (zbytek téhož článku a ostatní články), prosté hledání podle slov, tři hodnoty váhy z jedné společné
tabulky od prvního kroku, jeden průchod textem. Jiná podoba paměti (sousedé přimíchaní do výstupu, naučené hledání),
větší sítě, delší učení a text učený vícekrát (kdy si přesná síť fakta opravdu uloží do vah) tím zavřené nejsou.

**Zkouška celého skriptu pro kartu v malém (2. 1. 2027, 02:54 až 03:03 UTC, na procesoru; jen kontrola chodu).**
Skript `gpu/run12b.sh` proběhl celý tak, jak poběží na kartě: stáhl čtyři soubory textu v pevné revizi, rozsekal je
uloženým slovníkem a **počty kousků vyšly přesně** jako tam, kde se zapisovaly meze (153 034 017 / 320 555 /
366 093); hledání sousedů si samo potvrdilo rozložení (žádný soused blíž než 512 kousků, žádný neukazuje držený
text, žádné učicí okno se drženého textu nedotýká); šest maličkých sítí (šířka 64, 65 kroků učení) doběhlo
a tabulka mezí se vypsala. Čísla z ní nic neříkají (sítě se nestihly nic naučit). Podle této zkoušky se opravil
výpis: když nevyjde mez platnosti L0, tabulka to u ostatních mezí té velikosti napíše výslovně („nečtou se“).
Na výřezu 3 milionů kousků má držený text známých článků nejlepšího souseda ze stejného článku asi ve 43 % oken
(do 16 384 kousků daleko); nové články mají sousedy méně podobné (podobnost 0,30 proti 0,36).

**Pohledy bez mezí (přidáno 02:38 až 02:45 UTC, před prvním během):** bity zvlášť na prvních 32 cílech okna (navazují
přímo na dotaz, podle kterého se hledalo) a na zbylých 64; cena hrubých vah na nových článcích, na učeném textu a na
vzácných kouscích; a cena hrubých vah podél křivky učení (po 2,5 až 120 milionech
cílů), aby bylo vidět, jestli se rozdíl mezi hrubou a přesnou sítí na konci ještě mění. Když se mění, závěr z mezí
je předběžný a síť se učí dál (poučení ze sérií G3a a G3b: hrubé váhy se učí pomaleji).

**Vlastní slabá místa návrhu (pro oponenta):** (1) hledání je prosté (slova a dvojice slov), ne naučené; když mez L0
nevyjde, říká to jen, že takhle slabá paměť nestačí. (2) Síť bez paměti má místo paměti starší vlastní text (129 až 256
kousků zpět); to je poctivé při stejném výpočtu, ale zisk paměti tím vychází o něco menší než v pracích, které srovnávají s kratším kontextem.
(3) Hledá se jednou za okno, takže paměť nejvíc pomáhá prvním cílům okna. (4) Jeden průchod textem nemusí hrubým
sítím stačit. (5) Vložená slova (tabulka 4 096 × šířka) jsou u hrubých sítí také hrubá; jiné práce je nechávají přesná.
(6) Po jednom průchodu textem má i přesná síť ve vahách o jednotlivých článcích málo; cena hrubých vah je pak hlavně
cena za dovednosti, ne za uložená fakta. Pohled „učený text“ ukáže, kolik si která síť zapamatovala; režim, kde se
text učí vícekrát, je další vlna. (7) Paměť ukazuje i části článku, které leží za oknem (pozdější text téhož článku);
cíle okna v ní nejsou, ale síť bez paměti tuhle informaci nemá odkud vzít. Je to záměr (paměť drží dokument), ne únik.

**Co série neřekne:** nic o síti s miliardami vah, o psaném textu ani o otázkách s jednou správnou odpovědí; měří
předpověď dalšího kousku textu. Zkušební i učicí text jsou z jedné encyklopedie. Odhad ceny první vlny: 6 až
9 USD (dvě karty, několik hodin); třetí velikost asi 13 USD.

**Doplněno 06:28 UTC (z přehledu pomocníka 06:09; průběžné).** První losování: přesná síť s pamětí při
2 000 věcech po 1. bloku 96,7 % (0,3689 MB); síť na 2 bity bez paměti při 5 000 věcech po 3. bloku: fakta
97,9 %, odvození jen 13,4 % (5,7 → 9,4 → 13,4; 0,0549 MB). Druhé losování: síť na 1 bit s pamětí při 2 000
věcech po 1. bloku 20,7 %. **Rozhodnutí o penězích (06:14):** stroj prvního losování prodloužen o 1,5 hodiny
(asi 0,5 USD), aby klíčová dvojice 4 bitů (s pamětí 86,7 % / bez paměti 51,4 % po 3. bloku) doběhla čtvrtý blok,
což je strop; druhé losování se neprodlužuje (pojistka 06:51, zůstane u 2. bloku) a doměří se po dobití.
Meze Q0 až Q4 se pro první losování přečtou po čtvrtém bloku klíčové dvojice.

**Doplněno 06:45 UTC (z přehledů pomocníka 06:16 a 06:30; průběžné).** První losování: přesná síť s pamětí při
2 000 věcech **ustálena** po 2. bloku na 98,4 % (96,7 → 98,4; 0,3689 MB; dva kroky 21,0 %). Bez paměti: síť na
1 bit při 5 000 věcech po 3. bloku fakta 58,7 %, odvození 6,4 % (tři bloky na úrovni hádání; 0,0322 MB); síť na
2 bity při 2 000 věcech po 1. bloku fakta 99,8 %, odvození 21,8 % (0,0549 MB); samotná fakta přesnou sítí 99,1 %.
Druhé losování: síť na 4 bity s pamětí po 2. bloku 65,9 % (1. blok 62,2 %; poslední bod křivky spadl ze 72,2 %,
učení ještě kolísá). Stroj prvního losování má pojistku 07:58 a smaže se dřív, jakmile klíčová dvojice 4 bitů
doběhne čtvrtý blok; druhé losování končí v 06:51 u 2. bloku.

### První losování je celé po čtvrtém bloku klíčové dvojice: verdikty Q0 až Q4 (2. 1. 2027, 07:16 UTC)

Stroje `adn-g12w0` (smazán 07:04) a `adn-g12w1` (smazán 06:53); výsledky v `results/g12/w0` a `w1` na větvi
pomocníka. Čísla: „odvodí“ = správně na věcech, kde pravidlo při učení nikdy nevidělo (jeden krok); „dva kroky“ =
dvě pravidla za sebou; hádání je 6,25 %. Soubor = váhy sítě; tabulka paměti 5 000 věcí má navíc 0,005 MB.

| 5 000 věcí, losování 0 | soubor | s pamětí: fakta / odvodí / dva kroky | bez paměti: fakta / odvodí / dva kroky |
|---|---:|---|---|
| přesné váhy | 0,3689 MB | 100 / **99,5** / 48,7 (ustáleno) | 100 / **90,9** / 6,2 (po 4 blocích ještě roste) |
| 4 bity | 0,1004 MB | 100 / **87,3** / 71,2 (ustáleno) | 99,1 / **55,8** / 7,6 (po 4 blocích ještě roste) |
| 2 bity | 0,0549 MB | 100 / **40,0** / 18,0 (ustáleno) | 97,9 / 13,4 / 7,6 (fakta neudržela) |
| 1 bit | 0,0322 MB | 100 / **23,0** / 8,5 (ustáleno) | 58,7 / 6,4 / 6,3 (fakta neudržela) |

Při 2 000 věcech: s pamětí přesná 98,4, 2 bity 39,3, 1 bit 21,8; bez paměti přesná 97,1, 2 bity 21,8 (po prvním
bloku, fakta 99,8), 1 bit 6,4 (fakta 93,1). Losování 1 (neúplné, stroj skončil): s pamětí přesná 99,9 (ustáleno),
4 bity po druhém bloku 65,9 (losování 0 ve stejném místě 72,2), 2 bity 40,7, 1 bit 21,4 (ustáleno); bez paměti
přesná 84,4 po 4 blocích, 4 bity 45,4 po druhém bloku.

**Verdikty (losování 0; jedno losování = předběžně, druhé je neúplné a ukazuje stejným směrem):**

- **Q0 platnost: splněno.** Přesné sítě při 2 000 věcech odvodí 98,4 % (s pamětí) a 97,1 % (bez).
- **Q1 (hlavní) paměť snižuje potřebnou přesnost vah: NESPLNĚNO.** Síť s pamětí není při žádné hrubosti do
  5 bodů od své přesné podoby: při 4 bitech ztrácí 12,2 bodu (87,3 proti 99,5), při 2 bitech 59,5, při 1 bitu
  76,5. Druhá půlka meze platí (síť bez paměti ztrácí při 4 bitech 35 bodů a při 2 a 1 bitu neudrží fakta),
  ale mez chce obojí.
- **Q2 úspora megabajtů 2×: NESPLNĚNO.** 90 % odvodí s pamětí jen přesná síť (0,374 MB s tabulkou), bez paměti
  taky jen přesná (0,369 MB): poměr 1×.
- **Q3 dávka: nerozhodnuto, na hraně.** Výhoda paměti při 2 bitech je při 5 000 věcech 26,6 bodu, při 2 000
  věcech 17,5 bodu: rozdíl 9,1 (mez 10). Sítě bez paměti při 2 bitech nebyly ustálené; s jejich posledními
  body z křivky vychází 12,7. Nepočítá se ani jako splněno, ani jako nesplněno.
- **Q4 do 5 bodů ještě při 2 bitech: NESPLNĚNO** (40,0 proti 99,5).

**Co z toho plyne (rovně).** Myšlenka „paměť na fakta dovolí hrubší váhy bez ztráty“ se v této konfiguraci
nepotvrdila: hrubé váhy berou body i síti s pamětí. Zapisuje se jako slepá cesta **s konfigurací**: síť tří
vrstev šířky 64, 200 pravidel **ve vahách**, 2 000 a 5 000 věcí, paměť jen na fakta, jedna společná tabulka
K hodnot s měřítkem řádku, učeno od prvního kroku, jedno celé losování a druhé neúplné.

**Co vyšlo kladně (vedle, bez meze, k ověření oponentem):**

1. **Při stejných megabajtech je síť s pamětí výrazně lepší.** Při 0,1004 MB (4 bity) odvodí 87,3 proti 55,8 %
   a dva kroky za sebou složí 71,2 proti 7,6 %. Hrubá síť s pamětí (0,10 MB) je skoro tam, kde přesná síť bez
   paměti (0,37 MB: 90,9 %), při souboru 3,7× menším; chybí jí 3,6 bodu, takže to **není** „stejná kvalita“.
2. **Fakta drží paměť při každé hrubosti (100 %)**, síť bez paměti je při 2 bitech a 1 bitu ztrácí (97,9 a
   58,7 %).
3. **Proč hrubé váhy berou body i s pamětí:** pravidel je 200 a leží ve vahách. V sérii G18 leží v paměti i
   pravidla („zákony v paměti“) a síť s vahami na 1 bit je čte na 98,7 %. Obě série dohromady říkají: **hrubé
   váhy stačí tam, kde síť jen čte; berou body tam, kde musí něco držet sama.** To je přímo pokyn pro stavbu:
   do paměti patří fakta **i** pravidla; ve vahách má zůstat jen dovednost číst a skládat. Přímé srovnání už
   existuje: série G18 je postavená na stejném druhu světa a liší se jen tím, že pravidla leží v paměti (síť na
   1 bit šířky 16, 0,0064 MB: 100 %; tady síť na 1 bit šířky 64, 0,0322 MB: 23 %). Chybí totéž na skutečném
   modelu (G19u, G20).

Nedoběhlo a nečte se jako výsledek: sítě bez paměti při 2 bitech a 1 bitu (čtvrtý blok), druhé losování od
třetího bloku. Pokračování druhého losování jen po dobití kreditu.

### G12b v malém na procesoru: paměť textu skoro nepomáhá (varování před kartou; 2. 1. 2027, 08:55 UTC)

Dva běhy přesné sítě na skutečném textu (WikiText-103), jeden bez paměti a jeden s pamětí, doběhly na procesoru
(`experiments/vetev/results/g12b/cpu_small/s_x_m0.json`, `s_x_m1.json`). Síť je malá (šířka 96, 3 vrstvy,
764 640 vah, 1,529 MB), četla 18 milionů kousků textu, paměť má 27,4 MB. Není to velikost pro kartu (ta má šířku
384 a 6 vrstev, 134 milionů kousků); je to zkouška programu v malém. Čísla jsou bity na kousek textu (méně je líp).

| Text | Bez paměti | S pamětí | Rozdíl | S pamětí, ale s náhodnými sousedy |
|---|---:|---:|---:|---:|
| držené bloky známých článků (hlavní zkouška, meze L0 až L4) | 6,1276 | 6,1128 | −0,24 % | 6,1187 |
| zkušební text (články nikdy neviděné) | 6,1402 | 6,1243 | −0,26 % | 6,1300 |
| okna, kde se soused s cílem kryje na 8 kousků (6,5 % oken) | 5,8895 | 5,8570 | −0,55 % | |
| vzácné kousky / běžné kousky | 7,8002 / 4,4582 | 7,7899 / 4,4389 | −0,13 % / −0,43 % | |
| čerstvý text: před zápisem do paměti / po zápisu (bez učení) | | 6,1758 / 6,1749 | −0,015 % | |

**Co to říká rovně:**
- Mez platnosti **L0 žádá, aby paměť ušetřila aspoň 2 % bitů. V malém ušetřila 0,24 %**, tedy osmkrát méně.
- Z těch 0,24 % dělá obsah paměti jen asi 0,10 %: když síť s pamětí dostane náhodné sousedy místo správných,
  zhorší se jen o 0,0059 bitu. Zbytek rozdílu není z toho, co v paměti je.
- Vzácným kouskům (jména, čísla) pomáhá paměť méně než běžným. Mez L4 čeká opak.
- Zápis čerstvého textu do paměti bez učení nepomohl (mez L5).

**Co z toho plyne před kartou (bez mezí, z jedné malé velikosti):** v této podobě (text ze sousedů vložený před
okno, hledání podle shody slov, malá síť učená od nuly) síť paměť textu skoro nečte. U větší sítě na kartě to může
být jiné, ale běh za 1,5 až 9 USD by teď s velkou pravděpodobností skončil na mezi platnosti. Před kartou je proto
potřeba paměť textu zprovoznit v malém tak, aby L0 vyšla. Převzatá ověřená cesta je čtení sousedů přímo do výstupu
podle vnitřního stavu sítě (kNN-LM; bez učení čtení, u slabších sítí pomáhá nejvíc). Série G12b se proto na kartu
nepouští, dokud L0 nevyjde v malém. Stav: **odloženo, návrh paměti se opravuje** (ne zavřeno: hypotéza „paměť zlevní
hrubé váhy na skutečném textu“ změřená není).

## 21. Série G18: zákony v paměti (majitelova druhá vrstva paměti; návrh a meze 2. 1. 2027, 03:24 UTC)

### Proč

Série G12 ukázala po prvním bloku (kap. 20, výklad 03:15 UTC), že v našem světě pravidel zabírají ve vahách nejvíc
místa **pravidla sama**: jsou to skryté tabulky o 204 800 bitech, fakta o 5 000 věcech mají jen 40 000 bitů. Paměť
faktů tedy z vah vystěhovala tu menší část. Hrubá síť je menší soubor a udrží úměrně méně pravidel (1 bit 15 %,
2 bity 35 %, 4 bity 60 %); totéž řekla série G3a (šachovnice při stejných megabajtech jen +2,3 bodu proti přesné
síti). Megabajty na kartě tedy neušetří hrubost sama, ale to, co ve vahách vůbec nemusí být.

Majitel navrhl paměť o třech vrstvách: ověřené konstanty, **přepisovatelné zákony**, domněnky. Dosud jsme do paměti
dávali jen fakta. Tady se zkouší druhá vrstva v naučené podobě (pravidlo 12): zákon leží v paměti, síť ho z ní čte
a ve vahách jí zůstává jen dovednost číst a skládat.

### Co už ve světě je (rešerše 2. 1. 2027; jen z výsledků hledání, práce nečteny celé, čísla nepřevzata)

- Velké jazykové modely umějí použít pravidlo, které dostanou v zadání, a knihovna pravidel naučená z příkladů jim
  zlepšuje úvahu ([Hypotheses-to-Theories, 2310.07064](https://arxiv.org/abs/2310.07064)). Pravidla vedou i dohledávání
  dokladů ([RuleRAG, 2410.22353](https://arxiv.org/abs/2410.22353)). Když knihovna pravidel roste, úzkým hrdlem se
  stává **nalezení správného pravidla** ([2505.10870](https://arxiv.org/abs/2505.10870)).
- Sítě učené od nuly na umělých datech zobecňují z informace v zadání spíš podle podobných příkladů; modely
  předučené na jazyce výrazně podle pravidla, větší víc ([2210.05675](https://arxiv.org/abs/2210.05675); abstrakt
  přečten 2. 1. 2027). Pro nás to je výstraha: u sítě učené od nuly není samozřejmé, že se zákonem z paměti
  opravdu řídí. Proto zkoušky s novým a přepsaným zákonem.
- Knihovna pravidel podle abstraktu: +10 až 30 bodů přesnosti u úloh na vztahy, počty a pojmy, pravidla přenosná
  na jiný model (převzato do plánu stavby jako A21).
- Teorie: čtení tabulky podané na vstupu zvládne malá síť; jsou známé meze na její velikost a přesnost
  ([2503.22076](https://arxiv.org/abs/2503.22076)).

Přebíráme jako fakt: pravidlo podané v zadání síť použít umí. **Nenašlo se:** síť učená od nuly s hrubými vahami,
která fakta i zákony čte z paměti, se srovnáním megabajtů proti síti, která zákony drží ve vahách; zákon zapsaný
nebo přepsaný po učení u takové sítě; druhé čtení paměti adresované tím, co síť sama napsala.

### Jak je to postavené (`experiments/vetev/laws.py`)

Svět je stejný jako v G12 (5 000 věcí se dvěma vlastnostmi, 200 pravidel, každé je tabulka 16 × 16). Otázka se
odpovídá po krocích a každý krok je jedno čtení paměti:

1. čtení faktů: záznam věci (obě vlastnosti), jako dosud; síť obě vlastnosti napíše;
2. čtení zákona: paměť vrátí řádek pravidla pro první vlastnost, **kterou síť sama napsala** (16 buněk, jedna pro
   každou hodnotu druhé vlastnosti); síť z řádku vybere buňku a napíše odvozenou hodnotu;
3. u dvou kroků za sebou: další čtení řádku druhého pravidla pro hodnotu, kterou síť právě napsala.

Hledání adresy se neučí (stejně jako u faktů): pravidlo je jmenované v otázce. Učí se jen čtení. Při učení se
čte podle správných hodnot, při zkoušce podle toho, co síť napsala (špatně napsaná vlastnost přinese špatný řádek).
Varianta `laws=0` má na místech řádků prázdno, zákony tedy musí do vah (stav série G12 při stejné délce zadání).

Zkoušky (3 000 otázek každá): dvojice (věc, pravidlo), na kterou se při učení nikdo neptal; **pravidla, která
v učení nebyla vůbec** (40 z 200: zákon zapsaný do paměti po učení); **přepsaný zákon** (řádek v paměti ukazuje jiné
hodnoty než při učení; správně je odpověď podle paměti, měří se i podíl odpovědí podle starého zákona); totéž bez
řádků (co síť drží sama); dva kroky za sebou na dvojicích pravidel, které po sobě v učení nešly, a na nových
pravidlech.

První vlna (procesor, jedno losování, 4 miliony otázek na běh): přesná síť šířky 64 a 16; síť na 1 bit šířky 64,
32 a 16; kontrola bez zákonů v paměti (1 bit, šířka 64).

### Meze (zapsané 2. 1. 2027 ve 03:24 UTC, před prvním během; zkouška chodu předtím běžela jen na zmenšeném světě 500 věcí a 20 pravidel)

Délka učení: 4 miliony otázek. Když křivka v poslední čtvrtině ještě stoupne aspoň o 2 body a mez není splněna,
běh se jednou zopakuje se 16 miliony otázek a čte se tam.

- **Z0 platnost:** přesná síť šířky 64 se zákony v paměti odvodí na nevyptaných dvojicích aspoň 95 %. Jinak
  stavba nefunguje a ostatní meze se nečtou.
- **Z1 hlavní, hrubé váhy:** síť na 1 bit šířky 64 se zákony v paměti odvodí aspoň 95 %. (Stejně široká síť na
  1 bit, která zákony musela držet ve vahách, měla v G12 po 32 milionech otázek 20,0 %.)
- **Z2 megabajty:** existuje síť se souborem nejvýš 0,02 MB (18× menší než přesná síť šířky 64 v G12, 0,369 MB),
  která odvodí aspoň 95 % a dva kroky za sebou aspoň 90 %.
- **Z3 zákon zapsaný a přepsaný po učení:** sítě, které splní Z1 nebo Z2, odpoví u pravidel, která v učení vůbec
  nebyla, aspoň na 90 %, a u přepsaného zákona odpoví podle paměti aspoň v 90 % a podle starého zákona nejvýš
  v 10 % případů.
- **Z4 skládání:** dva kroky za sebou na dvojicích pravidel, které po sobě v učení nešly, aspoň 90 % u přesné sítě
  i u sítě na 1 bit šířky 64; na nových pravidlech aspoň 85 %.

Co znamená nesplnění: Z0 ano a Z1 ne = i samotné čtení potřebuje při této šířce jemnější váhy; hledá se počet
bitů, který projde (2, 4). Z1 ano a Z3 ne = síť se naučená pravidla naučila do vah a čtení se nepřenáší; zákony
v paměti by pak v této podobě nešly přepisovat bez učení.

Vedle mezí se hlásí: výpočet na otázku (zadání má 44 kousků místo 12, tedy asi 3,7× víc při stejné šířce; musí
se vrátit užší sítí), megabajty paměti na disku (zákony 0,026 MB, fakta 0,005 MB) a kontrola bez zákonů v paměti.

### Slabá místa (vlastní)

1. Pravidla tohoto světa jsou tabulky, takže „zákon v paměti“ je tu čtení tabulky. Skutečné zákony (jazyka, vědy)
   tabulky nejsou. Pokus ukazuje princip uložení a cenu čtení, ne že jazykový model umí číst zákony z paměti; to je
   věc stupně na skutečném textu (G12b a další).
2. Adresa zákona je daná (pravidlo je jmenované v otázce). Nalezení správného zákona se nezkouší; u velkých
   knihoven je to známé úzké hrdlo.
3. Delší zadání zvedá výpočet na otázku; úspora megabajtů se musí počítat spolu s ním.
4. Jedno losování, procesor, krátké učení; výsledek je první čtení, ne konečný verdikt.

### První vlna: výsledky (průběžně; doplňuje se, jak běhy dobíhají)

**03:46 UTC, doběhly dvě úzké sítě (4 miliony otázek, jedno losování, procesor).** Sloupce: nevyptané dvojice /
pravidla, která v učení nebyla / přepsaný zákon (v závorce podíl odpovědí podle starého zákona) / totéž bez
řádků v paměti / dva kroky na nevyptaných dvojicích pravidel / dva kroky na nových pravidlech.

| síť | megabajty | odvodí | nový zákon | přepsaný zákon | bez řádků | dva kroky | dva kroky, nové |
|---|---|---|---|---|---|---|---|
| 1 bit, šířka 16 (`b1_16`) | **0,0064** | 100,0 % | 100,0 % | 100,0 % (0,0 %) | 6,3 % | 99,7 % | 100,0 % |
| přesná, šířka 16 (`x16`) | 0,038 | 100,0 % | 100,0 % | 100,0 % (0,0 %) | 6,5 % | 100,0 % | **60,2 %** |
| pro srovnání: přesná šířky 64, zákony ve vahách (G12, 64 mil. otázek) | 0,369 | 99,5 % | nejde | nejde bez učení | | 48,7 % | nejde |
| pro srovnání: 1 bit šířky 64, zákony ve vahách (G12, 32 mil. otázek) | 0,032 | 20,0 % | nejde | nejde bez učení | | 10,0 % | nejde |

Křivka sítě na 1 bit šířky 16 (odvodí po 0,25 / 0,5 / 1 / 2 / 3 / 4 milionech otázek): 6,8 → 13,0 → 59,9 → 91,0 →
99,9 → 100,0 %. Přesná síť šířky 16 měla 100 % už po půl milionu otázek.

- **Megabajty:** síť na 1 bit šířky 16 je 57,6× menší soubor než přesná síť šířky 64 ze série G12 (0,0064 proti
  0,369 MB) a odvozuje stejně nebo líp. Zákony (0,026 MB) a fakta (0,005 MB) leží v paměti na disku; celek
  (síť + paměť) je 0,037 proti 0,374 MB, tedy 10× menší.
- **Výpočet:** zadání má 44 kousků místo 12, ale úzká síť počítá 22 tisíc násobení na kousek místo 187 tisíc:
  0,97 milionu násobení na otázku se dvěma kroky proti 2,24 milionu, tedy 0,43×.
- **Zákon zapsaný a přepsaný po učení platí hned** (100 %); podle starého zákona síť neodpoví nikdy. Bez řádků
  v paměti hádá (6 %): ve vahách žádný zákon nemá.
- **Skládání dvou kroků** vychází na 99,7 až 100 %; v sériích se zákony ve vahách zůstávalo u většiny sítí na
  hádání.
- **Slabé místo (přesná síť šířky 16):** dva kroky na nových pravidlech byly 99,9 / 99,2 / 100,0 / 99,8 % po 0,5 až
  3 milionech otázek a v posledním měření spadly na 60,2 % (na naučených pravidlech zůstalo 100 %). Síť se tedy
  ke konci učení začala opírat o jména pravidel, která zná. U sítě na 1 bit se to nestalo. Je to jedno losování;
  pro předpis učení z toho plyne: zkoušku na zákonech, které v učení nebyly, měřit průběžně a učení podle ní
  zastavit, a vyzkoušet učení, při kterém síť jméno pravidla nevidí vůbec (adresu stejně dodává paměť).

**04:24 UTC, doběhly sítě šířky 64 a síť na 1 bit šířky 32 (4 miliony otázek, jedno losování, procesor).** Kontrola
bez zákonů v paměti ještě počítá (po 2,5 milionu otázek je na úrovni hádání, jak má být).

| síť | megabajty | výpočet na otázku se dvěma kroky | odvodí | nový zákon | přepsaný zákon | bez řádků | dva kroky | dva kroky, nové |
|---|---|---|---|---|---|---|---|---|
| **1 bit, šířka 16** (`b1_16`) | **0,0064** | 0,97 mil. násobení | 100,0 % | 100,0 % | 100,0 % (0,0 %) | 6,3 % | 99,7 % | 100,0 % |
| **1 bit, šířka 32** (`b1_32`) | **0,0141** | 2,75 mil. | 100,0 % | 100,0 % | 100,0 % (0,0 %) | 6,2 % | 100,0 % | 100,0 % |
| **1 bit, šířka 64** (`b1_64`) | 0,0363 | 8,75 mil. | 100,0 % | 100,0 % | 100,0 % (0,0 %) | 6,5 % | 100,0 % | 100,0 % |
| přesná, šířka 16 (`x16`) | 0,038 | 0,97 mil. | 100,0 % | 100,0 % | 100,0 % (0,0 %) | 6,5 % | 100,0 % | **60,2 %** |
| přesná, šířka 64 (`x64`) | 0,373 | 8,75 mil. | 100,0 % | 100,0 % | 100,0 % (0,0 %) | 6,3 % | 100,0 % | **84,4 %** |
| pro srovnání: přesná šířky 64, zákony ve vahách (G12) | 0,369 | 2,24 mil. | 99,5 % | nejde | nejde bez učení | | 48,7 % | nejde |

Dva kroky na nových zákonech během učení (po 0,25 / 0,5 / 1 / 2 / 3 / 4 milionech otázek):

| síť | křivka |
|---|---|
| přesná, šířka 64 | 99,8 → 95,9 → 100,0 → 88,0 → 93,5 → **84,4 %** |
| přesná, šířka 16 | 6,9 → 99,9 → 99,2 → 100,0 → 99,8 → **60,2 %** |
| 1 bit, šířka 64 | 88,6 → 99,9 → 99,9 → 100,0 → 100,0 → 100,0 % |
| 1 bit, šířka 32 | 7,3 → 96,7 → 99,4 → 100,0 → 100,0 → 100,0 % |
| 1 bit, šířka 16 | 6,1 → 7,3 → 28,0 → 90,5 → 99,9 → 100,0 % |

**Verdikty mezí první vlny (jedno losování, procesor; platí až po oponentovi):**

- **Z0 (platnost): vychází.** Přesná síť šířky 64 odvodí 100,0 % (mez 95 %).
- **Z1 (hrubé váhy): vychází.** Síť na 1 bit šířky 64 odvodí 100,0 % (mez 95 %; stejně široká síť na 1 bit se
  zákony ve vahách měla v G12 20,0 %).
- **Z2 (megabajty): vychází dvakrát.** Síť na 1 bit šířky 16 (0,0064 MB) odvodí 100,0 % a dva kroky 99,7 %; šířka
  32 (0,0141 MB) 100,0 a 100,0 % (mez: nejvýš 0,02 MB, aspoň 95 % a 90 %).
- **Z3 (zákon zapsaný a přepsaný po učení): vychází** u všech tří sítí na 1 bit: nové zákony 100,0 %, přepsaný
  zákon podle paměti 100,0 %, podle starého 0,0 % (meze 90 / 90 / nejvýš 10 %).
- **Z4 (skládání dvou kroků): vychází u sítě na 1 bit, u přesné sítě těsně ne.** Nevyptané dvojice pravidel:
  100,0 % u obou (mez 90 %). Nová pravidla: 1 bit 100,0 %, **přesná 84,4 % (mez 85 %)**. Křivka přesné sítě
  v poslední čtvrtině klesala, proto se běh podle pravidla neopakuje.
- **Kontrola bez zákonů v paměti (doběhla 04:43 UTC, `c1_64`):** stejná síť na 1 bit šířky 64 (0,0363 MB), stejné učení, jen místa pro zákony prázdná (zákony by musela dostat do vah): odvození na nevyptaných dvojicích 12,9 %, nový zákon 6,4 % (hádání je 6,25 %), dva kroky 10,3 %, fakta 100 %. Se zákony v paměti má táž síť 100 / 100 / 100 %. Rozdíl tedy dělá paměť zákonů, ne síť ani učení. (Síť na 1 bit o 0,0363 MB nemá kam 204 800 bitů zákonů uložit; to je totéž čtení kapacity jako u G12.)

**Co z toho čteme.**

1. V tomto světě stačí na fakta i zákony v paměti síť s jedním bitem na váhu o 0,0064 MB. Proti přesné síti se
   zákony ve vahách (0,369 MB) je to 57,6× menší soubor a 0,43× výpočtu; s pamětí na disku (0,031 MB) je celek 10×
   menší. Zákon jde zapsat a přepsat bez učení.
2. **Hrubá síť čte nové zákony spolehlivěji než přesná.** Sítě na 1 bit držely od chvíle, kdy se naučily číst,
   100 % v každém měření. Obě přesné sítě na nových zákonech ve dvou krocích kolísají (84 až 100 %, úzká na konci
   60 %), i když na naučených zákonech mají stále 100 %. Jev, že čtení ze zadání při delším učení slábne, je známý
   ([2311.08360](https://arxiv.org/abs/2311.08360)); nové je, že u hrubých vah jsme ho neviděli. Zkouší to mez Z12
   (4× delší učení).
3. Pořád platí slabé místo 1: zákon je tu tabulka a síť z ní jen čte buňku. Jestli síť umí zákon jako postup
   **provést**, zkouší třetí vlna (běží).

Pokyn do stavby a předpisu (U38): čtenář zákonů dostane hrubé váhy už při učení; zkouška na zákonech, které
v učení nebyly, se měří průběžně a učení se podle ní zastaví.

### Druhá vlna: meze (zapsané 2. 1. 2027 ve 03:36 UTC, před prvním během druhé vlny; první vlna ještě počítá)

První body křivek první vlny (čtvrt až dva miliony otázek, průběžně) ukazují, že čtení zákonů z paměti se učí
rychle i u sítě na 1 bit. Druhá vlna proto zkouší to, co z toho má plynout pro hlavní cíl, a dvě vlastní slabá
místa (počet zákonů, hledání správného zákona). Program: totéž `laws.py`, dva nové přepínače.

- **Z5 znalosti rostou, síť zůstává (`rules=2000`):** desetkrát víc zákonů (2 000 pravidel, 2 048 000 bitů
  v paměti = 0,256 MB na disku; 1 600 v učení, 400 zapsaných až po něm). Stejná síť na 1 bit šířky 64 odvodí na
  nevyptaných dvojicích aspoň 95 % a na pravidlech, která v učení nebyla, aspoň 90 %. Její soubor se proti
  prvnímu světu nezmění. (Jméno pravidla je tu jeden z 256 kousků, který sdílí víc pravidel; paměť se adresuje
  celým číslem pravidla.) Kdyby tytéž zákony měly ležet ve vahách, bylo by na ně podle G12 potřeba 6 až 15 bitů
  souboru na bit zákona, tedy asi 1,5 až 3,8 MB; to se tu neměří, je to výpočet z G12.
  **Jak se z Z5 přečtou megabajty (zapsáno 05:09 UTC, před během `k16` a `k64`; počítání, ne měření).** Síť,
  která by 1 600 učených zákonů držela ve vahách, nemůže mít soubor menší než zákony samy: 1 600 × 256 políček
  × 4 bity = 1 638 400 bitů = **0,205 MB** (spodní hranice, pod kterou to nejde žádným učením). Čtenář šířky 64
  na 1 bit má 0,0363 MB, čtenář šířky 16 (`k16`, vedle, bez meze) 0,0064 MB. Když Z5 vyjde, je tedy síť
  **5,6× pod touto hranicí** (šířka 64), u šířky 16 **32×**; proti praktickému odhadu z G12 (1,5 až 3,8 MB) je to
  41 až 105× a 230 až 590×. Změřené srovnání z jiného světa téhož druhu (G17, běžné sítě s 200 pravidly ve vahách,
  ustálené): 95 % potřebuje 0,16 MB, čtenář 200 zákonů z první vlny 0,0064 MB, tedy 25×. Rovně: zákony z paměti
  nezmizí, leží na disku (0,256 MB); zmenší se síť, kterou je třeba držet na kartě a počítat, a ta s počtem
  zákonů neroste. Každé čtení zákona ale prodlužuje vstup (16 políček), výpočet na otázku se hlásí zvlášť (Z7).
- **Z6 najít správný zákon mezi podobnými (`shown=4`):** paměť nevrátí jeden řádek, ale čtyři v náhodném pořadí:
  správný a tři těsně vedle (stejné pravidlo pro jinou hodnotu, jiné pravidlo pro stejnou hodnotu). Každý řádek
  začíná svým klíčem (pravidlo, hodnota) a síť si správný musí najít sama. Přesná síť i síť na 1 bit šířky 64
  odvodí na nevyptaných dvojicích aspoň 90 %. U pravidel, která v učení nebyla (síť jejich jméno nikdy neviděla
  a musí porovnat dva stejné neznámé kousky), aspoň 80 %; nižší číslo tady znamená, že nový zákon potřebuje
  přesnou adresu od paměti.
- **Z7 nejmenší čtenář (bez meze, tabulka):** nejmenší soubor, který v první a druhé vlně splní 95 % na
  nevyptaných dvojicích a 90 % na dvou krocích, a jeho výpočet na otázku proti přesné síti šířky 64 z G12
  (12 kousků zadání proti 44).

Délka učení jako v první vlně (4 miliony otázek; jednou 16 milionů, když křivka v poslední čtvrtině ještě stoupá
a mez není splněna). Běhy: `k64` (1 bit, šířka 64, 2 000 pravidel), `s4x` a `s4b` (čtyři řádky; přesná a 1 bit,
šířka 64), a podle první vlny nejmenší sítě (1 bit šířky 24 a 32, 2 bity šířky 16).

### Třetí vlna: zákon jako postup, ne jako tabulka (meze zapsané 2. 1. 2027 ve 03:52 UTC, před prvním během)

**Proč.** Největší slabé místo první vlny: zákon je tabulka a síť z ní jen vybere buňku. Skutečný zákon je spíš
postup složený ze známých úkonů. Tady proto svět dostane 16 základních úkonů (pevná přeházení hodnot 0 až 15,
stejná pro všechny zákony) a zákon je **recept ze tří úkonů**: odvozená hodnota = h[(f[první vlastnost] +
g[druhá vlastnost]) mod 16]. Paměť vrátí jen tři jména úkonů (3 kousky místo 16 buněk). Úkony samotné musí síť
umět z vah a recept musí sama provést. Žádné dva zákony nemají stejný recept, takže zákon, který v učení nebyl,
je kombinace úkonů, kterou síť nikdy neviděla. Přepínač `form=1` v `laws.py`.

**Co už existuje (rešerše 2. 1. 2027, jen souhrny z hledání, práce nečteny).** Malá síť učená na proudu
různých úloh umí použít novou kombinaci známých prvků podanou v zadání, a to na úrovni lidí
([Lake a Baroni, Nature 2023](https://www.nature.com/articles/s41586-023-06668-3)); rozbor obvodu, kterým to
malá síť dělá ([2502.15801](https://arxiv.org/abs/2502.15801)); provádění nových programů sítí učenou na
stopách výpočtu ([2604.25166](https://arxiv.org/abs/2604.25166)). Výhrada z literatury: funguje to jen v úzce
vymezeném nastavení ([2506.01820](https://arxiv.org/abs/2506.01820)); přechod od pamatování k zobecnění řídí
pestrost úloh v učení ([2412.00104](https://arxiv.org/abs/2412.00104)). To přebíráme: síť se má učit na mnoha
různých zákonech. **Nenašlo se:** totéž s hrubými vahami (1 bit), se zákony čtenými z paměti vedle faktů,
s účtem megabajtů proti zákonům ve vahách a s přepsáním zákona po učení.

**Meze** (4 miliony otázek; jednou 16 milionů, když křivka v poslední čtvrtině ještě stoupá a mez není splněna;
hlavní běhy mají 2 000 zákonů, z toho 1 600 v učení = 39 % všech 4 096 možných receptů):

- **Z8 platnost:** přesná síť šířky 64 s recepty v paměti odvodí na nevyptaných dvojicích aspoň 95 %. Když ne,
  je přímá odpověď na tuhle hloubku moc těžká a zkusí se dodatek, kde síť píše mezikroky.
- **Z9 nový zákon je nová kombinace:** táž síť na zákonech, které v učení nebyly (recept, který nikdy neviděla),
  aspoň 90 %; přepsaný zákon aspoň 90 % a podle starého nejvýš 10 %.
- **Z10 hrubý vykonavatel:** síť na 1 bit šířky 64 splní totéž (95 % a 90 %).
- **Z11 dva kroky:** sítě, které splní Z8 nebo Z10: dva kroky na nevyptaných dvojicích zákonů aspoň 90 %, na
  nových zákonech aspoň 85 %.
- **Vedle, bez meze:** síť na 1 bit šířky 16; totéž s 200 zákony (v učení 160 = 3,9 % možných receptů: kolik
  různých zákonů je k zobecnění potřeba); kontrola bez receptů v paměti při 200 zákonech (síť se musí každý
  zákon naučit podle jména); megabajty a výpočet na otázku (18 kousků zadání).

**Co tahle vlna neukáže:** recept má pevný tvar a tři úkony; skutečné postupy jsou různě dlouhé a větvené.
Adresu zákona dál dává paměť. Jedno losování, procesor.

### Dodatek ke druhé vlně: vydrží čtení zákonů dlouhé učení? (mez Z12, zapsaná 2. 1. 2027 ve 03:55 UTC před během)

**Pozorování z první vlny (bez meze).** Přesné sítě ke konci učení ztrácejí čtení zákonů, které v učení nebyly,
a na naučených zákonech přitom drží 100 %: šířka 16 dva kroky na nových zákonech 99,8 → 60,2 % (poslední
měření), šířka 64 po 2 milionech otázek nový zákon 100 → 91,9 % a dva kroky 100 → 88,0 %. Sítě na 1 bit
(šířka 16 celé učení, šířka 64 a 32 zatím do 2 a 1 milionu otázek) to neudělaly.

**Co už existuje.** Tohle je známý jev: čtení ze zadání se při učení objeví a potom zase slábne, protože síť si
totéž postupně uloží do vah; pomáhá zastavit učení podle zkoušky na neviděných položkách a tlumení vah
([Singh a kol., 2023](https://arxiv.org/abs/2311.08360); jen souhrn z hledání). Přebíráme to jako fakt a jde to
do předpisu učení (U38): zkoušku na neviděných zákonech měřit průběžně a učení podle ní zastavit.

**Co je na tom nové a co zkoušíme.** Síť na 1 bit nemá kam si 200 zákonů uložit (podle G12 udrží asi 15 %),
takže by jí čtení slábnout nemělo. Kdyby to platilo, je to vlastnost naší kombinace, kterou rešerše nenašla:
**hrubé váhy drží síť u čtení z paměti.**

- **Z12:** učení 4× delší (16 milionů otázek), šířka 16, stejný svět, jedno losování. Síť na 1 bit má při každém
  měření od 1 milionu otázek dál (1, 2, 4, 8, 12, 16 milionů) nový zákon aspoň 95 % a dva kroky na nových
  zákonech aspoň 90 %. Přesná síť se zapisuje vedle; domněnka říká, že jí dva kroky na nových zákonech při
  některém měření spadnou pod 90 %. Když spadne i síť na 1 bit, je domněnka v této konfiguraci vyvrácená a
  jedinou ochranou zůstává zastavení podle zkoušky.

Běhy: `L16b` (1 bit) a `L16x` (přesná), `questions=16`.

**Průběžně 04:51 UTC: mez Z12 je formálně nesplněná už teď, a je to moje chyba v zápisu meze.** Síť na 1 bit má
v měření po 1 a 2 milionech otázek nový zákon 12,0 a 15,7 % (mez chtěla 95 % „od 1 milionu dál“), protože se při
4× delším rozvrhu učení číst zákony ještě nenaučila; ve 4 milionech už má nový zákon 99,6 % a dva kroky na nových
zákonech 98,7 %. Mez měla hlídat, jestli čtení **po naučení** zase slábne, ale zapsal jsem ji od 1 milionu
otázek, i když první vlna ukazovala, že tahle síť je v 1 milionu teprve na 28 %. Verdikt Z12 tedy zní
„nesplněno“ a nemění se. To, na co se mez ptala, se přečte jako **pohled bez meze**: od prvního měření, kde síť
čte nové zákony aspoň na 95 % (tady 4 miliony), se sleduje, jestli do 16 milionů spadne; přesná síť vedle.
Zapíše se, až běhy doběhnou (asi 06:15).

### Dodatek ke třetí vlně: síť píše mezikroky (meze Z13 až Z16, zapsané 2. 1. 2027 ve 04:42 UTC, před prvním během)

**Proč.** Přímá odpověď na recept (běhy `r64b`, `r64x`) byla ve 3 milionech otázek ze 4 pořád na úrovni hádání
(odvození 6,0 až 6,6 % při hádání 6,25 %, fakta 100 %), u přesné sítě i u sítě na 1 bit. Data jsou v pořádku:
kontrola přepočítala odpověď z toho, co síť na vstupu vidí, u 4 000 vylosovaných otázek a vyšla vždy. Mez Z8
pro tenhle případ předem říká: „zkusí se dodatek, kde síť píše mezikroky“. Konečná čísla obou běhů a verdikt
Z8 až Z11 jsou v oddíle pod tímto dodatkem (doběhly ve 04:46; dodatek byl zapsán před tím).

Proč to tak nejspíš je (známá věc, převzato): recept je složenina čtyř úkonů (f, g, součet, h) a dokud síť neumí
všechny čtyři naráz, nedává odpověď žádnou nápovědu, kterým směrem se zlepšovat: každý jednotlivý dílčí krok
sám o sobě o výsledku neříká nic. Složené úlohy bez mezikroků se učí neúměrně dlouho nebo vůbec; s mezikroky
psanými do výstupu se učí snadno ([2204.02892](https://arxiv.org/abs/2204.02892); poznámkový blok
[2112.00114](https://arxiv.org/abs/2112.00114)). To přebíráme a neměříme znovu jako objev.

**Co se mění (jen tohle).** Přepínač `form=2` v `laws.py`: po třech jménech úkonů síť napíše f[první vlastnost],
g[druhá vlastnost], jejich součet mod 16 a teprve potom odvozenou hodnotu h[součet]. Na jedno použití zákona
tedy píše čtyři kousky místo jednoho; otázka na dva kroky má 24 kousků (přímá odpověď 18, zákon jako tabulka 44).
Svět, recepty, rozdělení zákonů na učené a nové, počet otázek i zkušební sady jsou stejné. Kontrola programu:
všechny psané kousky jdou přepočítat z toho, co síť vidí (4 000 otázek, každý tvar zákona).

**Nové (nenašlo se):** vykonavatel s vahami na 1 bit, recept čtený z paměti vedle faktů, zákon přepsaný po učení,
účet megabajtů.

**Meze** (4 miliony otázek; jednou 16 milionů, když křivka v poslední čtvrtině ještě stoupá a mez není splněna;
2 000 zákonů, z toho 1 600 v učení):

- **Z13 platnost:** přesná síť šířky 64, která píše mezikroky, odvodí na nevyptaných dvojicích aspoň 95 %.
- **Z14 nový zákon je nová kombinace:** táž síť na zákonech, které v učení nebyly, aspoň 90 %; přepsaný zákon
  aspoň 90 % a podle starého nejvýš 10 %.
- **Z15 hrubý vykonavatel:** síť na 1 bit šířky 64 splní totéž (95 % a 90 %, starý nejvýš 10 %).
- **Z16 dva kroky:** sítě, které splní Z13 nebo Z15: dva kroky na nevyptaných dvojicích zákonů aspoň 90 %, na
  nových zákonech aspoň 85 %.
- **Vedle, bez meze:** síť na 1 bit šířky 16; totéž s 200 zákony (v učení 160 = 3,9 % možných receptů).

Co znamená výsledek: vyjde Z13 až Z15 = zákon jako postup umí hrubá síť provést, když smí psát mezikroky; pro
stavbu to znamená, že čtenář zákonů má mít „poznámkový blok“ (píše dílčí výsledky) a cena je delší výstup, ne
větší síť. Nevyjde ani s mezikroky = zákon jako postup v téhle podobě (3 vrstvy, šířka 64, 4 mil. otázek) zavřít
a vrátit se k zákonu jako tabulce, která funguje.

Běhy: `w64x` (přesná), `w64b` (1 bit), vedle `w16b`, `w64b_200`.

### Třetí vlna, přímá odpověď: konečný výsledek (2. 1. 2027, 04:46 UTC)

Oba běhy doběhly (4 miliony otázek, 2 000 zákonů, 3 vrstvy, šířka 64, jedno losování, procesor). Čísla v procentech;
hádání je 6,25 %.

| síť | MB | fakta | odvodí | nový zákon | přepsaný (podle starého) | dva kroky | dva kroky, nové |
|---|---|---|---|---|---|---|---|
| přesná, šířka 64 (`r64x`) | 0,3717 | 100,0 | 6,7 | 6,4 | 6,4 (6,9) | 5,7 | 6,3 |
| 1 bit, šířka 64 (`r64b`) | 0,0331 | 100,0 | 6,5 | 5,9 | 6,2 (6,4) | 6,8 | 6,4 |

Křivka odvození je u obou sítí po celé učení rovná na úrovni hádání (šest měření, 6,0 až 6,7 %).

**Verdikt (rovně):** Z8 **nevyšla** (6,7 % proti mezi 95 %), Z10 **nevyšla** (6,5 %); Z9 a Z11 se nečtou (platí jen
pro sítě, které splní Z8 nebo Z10). Opakování na 16 milionů otázek se podle předem zapsaného pravidla nedělá
(křivka v poslední čtvrtině nestoupá). **Zavřeno v této konfiguraci:** recept ze tří úkonů, odpověď jedním
kouskem bez mezikroků, 3 vrstvy, šířka 64, 4 hlavy, 4 miliony otázek, 2 000 zákonů z 4 096 možných, přesné i
1bitové váhy. Delší učení ani hlubší síť se nezkoušely. Není to chyba dat (kontrola výše) a není to vlastnost
hrubých vah (přesná síť dopadla stejně). Pokračuje dodatek s psanými mezikroky (meze Z13 až Z16 výše; běhy
`w64x`, `w64b` spuštěné ve 04:46).

**Pro předpis učení (U39):** zákon, který je postup z několika úkonů, se s přímou odpovědí nenaučí; učicí program
má u takových zákonů nechat síť psát mezikroky.

### Dodatek s psanými mezikroky: konečný výsledek (2. 1. 2027, 05:23 UTC)

Oba běhy doběhly v 05:21 a 05:22 (4 miliony otázek, 2 000 zákonů, z toho 1 600 v učení a 400 zapsaných až po něm;
3 vrstvy, šířka 64, jedno losování, procesor). Čísla v procentech; hádání je 6,25 %.

| síť | MB | fakta | odvodí | nový zákon | přepsaný (podle starého) | dva kroky | dva kroky, nové | bez receptu v paměti |
|---|---|---|---|---|---|---|---|---|
| přesná, šířka 64 (`w64x`) | 0,3725 | 100,0 | 100,0 | 100,0 | 100,0 (0,0) | 100,0 | 100,0 | 6,3 |
| 1 bit, šířka 64 (`w64b`) | 0,0339 | 100,0 | 100,0 | 100,0 | 100,0 (0,0) | 100,0 | 100,0 | 6,1 |
| pro srovnání: odpověď naráz, 1 bit (`r64b`) | 0,0331 | 100,0 | 6,5 | 5,9 | 6,2 (6,4) | 6,8 | 6,4 | 6,2 |

Křivka sítě na 1 bit (nový zákon / dva kroky na nových zákonech): po 0,25 mil. otázek 13,5 / 7,5; po 0,5 mil.
73,6 / 51,2; po 1 mil. 97,9 / 95,7; po 2 mil. 100,0 / 99,3; po 3 a 4 mil. 100,0 / 100,0. Přesná síť má 100 % už po
půl milionu otázek. Síť na 1 bit tedy potřebuje asi 4× víc otázek, ale skončí stejně.

**Verdikt (rovně, jedno losování, před oponentem):** Z13 **vyšla** (100,0 % proti mezi 95 %), Z14 **vyšla** (nový
zákon 100,0 %, přepsaný 100,0 %, podle starého 0,0 %), Z15 **vyšla** (síť na 1 bit: totéž), Z16 **vyšla** (dva
kroky 100,0 %, na nových zákonech 100,0 %, obě sítě). Opakování na 16 milionů otázek není třeba.

**Co to znamená.**

1. **Hrubá síť umí provést postup, který v učení nikdy neviděla**, když ho dostane z paměti a smí psát
   dílčí výsledky. V učení bylo 1 600 receptů ze 4 096 možných; zbylých 400 zkoušených síť nikdy neviděla a provede
   je bez chyby. Bez receptu v paměti je na úrovni hádání (6,1 %): zákon tedy opravdu čte, nedrží ho ve vahách.
2. **Přepsaný zákon platí okamžitě:** po přepsání receptu v paměti odpovídá síť podle nového (100 %) a podle
   starého nikdy (0 %). Nic se nedoučuje.
3. **Megabajty:** síť na 1 bit má 0,0339 MB, přesná 0,3725 MB, tedy 11× menší soubor se stejným výsledkem.
   Zákony v paměti stojí 0,003 MB (2 000 receptů po třech jménech); stejný počet zákonů jako tabulky by stál
   0,256 MB. Zákon jako postup je tedy v paměti 85× úspornější než zákon jako tabulka, protože se odkazuje na
   úkony, které síť umí.
4. **Výpočet:** otázka na dva kroky má 24 kousků (tabulková podoba 44, přímá odpověď 18), výpočet na kousek je
   stejný (192 tisíc násobení), tedy proti tabulce 1,9× méně výpočtu na otázku. Za mezikroky se platí 6 kousky
   výstupu navíc proti přímé odpovědi, která se ale nenaučí vůbec.
5. **Co je převzaté a co naše:** že psané mezikroky dělají složenou úlohu naučitelnou, je známé
   ([2204.02892](https://arxiv.org/abs/2204.02892), [2112.00114](https://arxiv.org/abs/2112.00114)) a přebíráme
   to. Naše (nenašlo se jinde): vykonavatel s vahami na 1 bit, recept čtený z paměti vedle faktů, nový a přepsaný
   zákon po učení, účet megabajtů.

**Vlastní slabá místa.** (1) Jedno losování, umělý svět, 16 základních úkonů, recept vždy ze tří úkonů stejného
tvaru; délka receptu se nemění. (2) Paměť vrací přesně ten recept, který je třeba; hledání mezi podobnými recepty
se neměřilo (u tabulek to měří Z6). (3) Základní úkony drží síť ve vahách (16 tabulek po 16 hodnotách); nový
úkon by se musel doučit nebo podat jako tabulka. (4) Šířka 16 (`w16b`) a 200 zákonů (`w64b_200`) teprve poběží.

**Pro stavbu a předpis učení:** U39 se mění z „otevřené“ na „předběžně“ u hrubých vah: čtenář zákonů má
poznámkový blok (píše dílčí výsledky) a zákon jako postup se učí s mezikroky; do stavby (README kap. 5b, 6 F)
jde „paměť zákonů má dvě podoby: tabulka pro hodnoty, postup pro odvozování; postup je v paměti úspornější“.
Další krok na procesoru: nejmenší vykonavatel (`w16b`), potom recept, který volá jiný recept z paměti, a hledání
správného receptu mezi podobnými (návrh a meze před během).

### Čtvrtá vlna: jistota záznamu v procentech a počty s ní přes dva kroky (meze J0 až J5, zapsané 2. 1. 2027 v 05:32 UTC, před prvním během)

**Proč.** Majitel (1. 1. 2027): každý záznam paměti má nést jistotu v procentech, síť jí má rozumět a počítat
s ní správně (co je potřeba zároveň, se násobí, nesčítá). V předpisu učení jsou to pokyny U26 a U27, oba dosud
„otevřené“: u jednotlivých faktů sedí jistota sítě do 5 bodů (běh H1), **jistota odvozené odpovědi přes dva a víc
kroků se neměřila**. Teď, když síť čte z paměti i zákony (postupy s psanými mezikroky fungují), jde to změřit:
odpověď na dva kroky stojí na třech záznamech (fakt o věci, první zákon, druhý zákon) a každý může být špatně.

**Co je známé a přebíráme (jedno hledání, jen souhrny).** Štítek věrohodnosti u záznamu se musí učit, jen napsaný
do zadání nefunguje (díl A10). Jistota přes kroky odvození se v hotových systémech počítá z jistot podkladů;
součin jistot nezávislých kroků je běžný výchozí počet a přenos nejistoty přes kroky pomáhá nejvíc tam, kde se
nejistota sčítá přes víc kroků ([2607.00972](https://arxiv.org/abs/2607.00972),
[2601.11956](https://arxiv.org/abs/2601.11956)). **Nenašlo se:** síť, která se jistotu řetězu naučí jen ze zpětné
vazby „odpověď byla / nebyla správně“ (bez vzorce), ohlásí ji sama a trefí i kombinace jistot, které v učení
spolu nikdy neviděla; totéž s vahami na 1 bit.

**Návrh** (program `laws.py`, přepínač `sure=1`; svět a síť jako u běhů `w64x`, `w64b`: 2 000 zákonů jako recepty,
psané mezikroky, 3 vrstvy, šířka 64, 4 mil. otázek):

- Každý ze tří záznamů nese značku jistoty, jednu ze šesti: 100, 95, 85, 70, 50, 30 %. Značka je jen kousek
  vstupu bez čísla; co znamená, se síť musí naučit. Záznam se značkou 70 % je ve 30 % případů opravdu špatně
  (u faktu jedna vlastnost jinak, u zákona jeden úkon receptu jinak). Síť to poznat nemůže a počítá podle toho,
  co jí paměť ukázala.
- Za odpověď síť napíše ještě jeden kousek: „správně“ nebo „špatně“. Při učení dostane, jak to opravdu dopadlo
  (zpětná vazba hodnotitele). **Jistota sítě** = pravděpodobnost, kterou dá kousku „správně“.
- Z 216 kombinací tří značek se 43 (20 %) při učení v otázkách na dva kroky nikdy neobjeví; zkouší se zvlášť
  (oprava počtu v 05:40 po napsání programu: 43, ne 44; meze se nemění).
- Měří se po kombinacích značek (400 otázek na kombinaci): jistota sítě proti tomu, jak často je její odpověď
  opravdu správně. Vedle: jak by dopadly jednoduché počty (součin značek, nejmenší značka, průměr značek).

**Meze** (4 mil. otázek; jednou 16 mil., když křivka v poslední čtvrtině ještě klesá k mezi a mez není splněna):

- **J0 platnost:** přesná síť, všechny záznamy se značkou 100 %: dva kroky aspoň 99 % správně, nový zákon
  v jednom kroku aspoň 90 %.
- **J1 jistota řetězu sedí (přesná síť, kombinace z učení):** průměrný rozdíl mezi jistotou sítě a skutečnou
  správností přes kombinace nejvýš 5 bodů (šum měření sám dělá asi 2 body).
- **J2 totéž síť na 1 bit:** nejvýš 7 bodů.
- **J3 kombinace, které v učení nebyly (obě sítě):** nejvýš 8 bodů.
- **J4 násobí, nesčítá:** na kombinacích, které v učení nebyly, je jistota sítě skutečné správnosti aspoň 2× blíž
  než počet „nejmenší značka“ a aspoň 2× blíž než počet „průměr značek“ (obě sítě).
- **J5 odvozování zůstává:** odpověď sítě je v aspoň 99 % (přesná) a 98 % (1 bit) případů ta, která plyne
  z ukázaných záznamů.
- **Vedle, bez meze:** kdyby systém každou odpověď s jistotou pod 50 % poslal výš („zeptej se staršího
  bráchy“): kolik odpovědí si nechá a jak přesné jsou; totéž pro otázky na jeden krok.

**Co znamená výsledek.** Vyjdou J1 až J4: pokyny U26 a U27 přejdou z „otevřené“ na „předběžně“; záznamy zákonů
i faktů ponesou procento a čtenář učený zpětnou vazbou hlásí jistotu celé odvozené odpovědi, i pro kombinace,
které neviděl; to číslo se uloží s odpovědí a řídí předání výš. Nevyjde J3 nebo J4: jistotu řetězu počítá
program ze zapsaných kroků (jak U27 říká už teď) a hlášení sítě se bere jen tam, kde kombinaci zná.

**Vlastní slabá místa.** (1) Chyby záznamů jsou nezávislé; skutečné zdroje se opisují (U27 proto chce původ
u záznamu). (2) Šest značek je málo na zkoušku jemného počítání. (3) Síť fakta ani zákony sama nezná, takže
nemá s čím záznam porovnat: měří se jen práce se značkou, ne odhalení chyby. (4) Umělý svět, jedno losování.

Běhy: `j64x` (přesná), `j64b` (1 bit).

**Kontrola světa bez sítě a pomůcka ke čtení (05:44 UTC, před prvním během; meze se nemění).** Program je napsaný
a zkouška chodu v malém prošla (500 věcí, 50 tisíc otázek; síť se za tu dobu nic nenaučí, ověřil se jen chod).
Bez sítě jsem spočítal, jak často vyjde správně odpověď, která jde přesně podle ukázaných záznamů, a jak daleko
od toho jsou jednoduché počty (průměrný rozdíl přes kombinace, v bodech):

| Sada | skutečně správně | součin značek | nejmenší značka | průměr značek |
|---|---:|---:|---:|---:|
| jeden krok (36 kombinací) | 52,8 % | 2,0 | 5,9 | 18,9 |
| dva kroky, kombinace z učení (43 vybraných) | 42,3 % | 4,0 | 9,9 | 29,8 |
| dva kroky, kombinace mimo učení (43) | 40,7 % | 4,4 | 9,5 | 30,9 |

Co z toho plyne pro čtení výsledku: (1) ani čistý součin není přesný (4 body), protože chybný záznam občas dá
správnou odpověď náhodou (1 ze 16); síť učená zpětnou vazbou to může trefit líp než vzorec. (2) Šum měření při
400 otázkách na kombinaci dělá sám asi 2 body, níž se žádný počet nedostane. (3) Mez J4 proti „nejmenší značce“
je tím přísná: síť musí na kombinacích mimo učení pod 4,75 bodu. Nechávám ji, jak byla zapsaná.
(4) Oprava vlastního slabého místa č. 3: síť by si pravdivá fakta a zákony zapamatovat mohla (vidí je správně
ve většině otázek) a chybný záznam pak poznat sama. Proto přibyla jedna vedlejší míra bez meze: o kolik bodů je
síť jistější u odpovědí, které vyšly správně, než u těch, které nevyšly, **uvnitř jedné kombinace značek**
(0 = řídí se jen značkami; víc = pozná chybu záznamu i sama). Kontrola dále potvrdila: se všemi značkami 100 %
je řetěz podle záznamů totožný s pravdou a žádná z 43 kombinací mimo učení se v učení na dva kroky neobjeví
(0 z 8 056 otázek).

Fronta na procesoru byla v 05:44 přeřazena (stará zastavena, běhy pokračují z uloženého stavu): nejdřív dva dlouhé
běhy těsně před koncem (`L16b`, `L16x`), hned po nich `j64x` a `j64b`, potom `k16`, `k64` a zbytek; zkouška
jazykového modelu v malém (G12b, jen kontrola chodu) se odsouvá za ně.

### Pohled bez meze k Z12: dlouhé učení čtení zákonů neublížilo (06:26 UTC; běhy `L16b`, `L16x` celé)

Verdikt Z12 zůstává „nesplněno“ kvůli mé chybě v zápisu meze (výše). Tohle je ohlášený pohled bez meze:
od prvního měření, kde síť čte nové zákony aspoň na 95 %, se sleduje, jestli do 16 milionů otázek spadne.
Šířka 16, 200 zákonů jako tabulky, jedno losování. Čísla: nový zákon v jednom kroku / dva kroky na nových zákonech, v %.

| Otázek (mil.) | síť na 1 bit (`L16b`, 0,0064 MB) | přesná síť (`L16x`, 0,038 MB) |
|---:|---:|---:|
| 1 | 12,0 / 6,7 (ještě se neučila číst) | 99,9 / 100,0 |
| 2 | 15,7 / 9,6 | 100,0 / 99,9 |
| 4 | 99,6 / 98,7 | 100 / 100 |
| 8 | 99,8 / 99,6 | 100 / 100 |
| 12 | 99,8 / 99,4 | 100 / 100 |
| 16 | 100 / 100 | 100 / 100 |

Čtení rovně: **ani jedna síť čtení zákonů při 4× delším učení neztratila.** Domněnka „přesná síť čtení časem ztratí
a hrubé váhy ji u čtení drží“ se tu **nepotvrdila**: přesná síť nespadla, takže není co srovnávat. Pokles, který
první vlna ukázala u přesné sítě na konci kratšího učení (99,8 → 60,2 %), se při delším rozvrhu neopakoval;
beru ho jako jev konce rozvrhu v jedné konfiguraci, ne jako vlastnost. Pokyn U38 (zkoušku na neviděných zákonech
měřit průběžně a učení podle ní zastavit) zůstává, protože je převzatý a nic nestojí. Nové tvrzení z toho není.

### Vedle Z5: nejmenší čtenář a desetkrát víc zákonů (06:26 UTC; běh `k16` celý, bez meze)

Síť na 1 bit šířky 16 (**0,0064 MB**), 2 000 zákonů jako tabulky v paměti (0,256 MB na disku), 4 miliony otázek:
fakt 100 %, odvození na nevyptaných dvojicích 98,2 %, **zákon, který v učení nebyl, 98,7 %**, přepsaný zákon
98,8 % (podle starého 0,1 %), dva kroky na nevyptaných dvojicích 96,5 %, **dva kroky na nových zákonech 95,9 %**;
bez zákona v paměti 6,0 % (hádání). Křivka nového zákona: 12,5 (1 mil.) → 75,2 (2 mil.) → 96,3 (3 mil.) → 98,7 %
(4 mil.), ještě roste. Podle čtení megabajtů zapsaného předem (05:09): síť, která by 1 600 zákonů držela ve
vahách, nemůže mít soubor pod 0,205 MB; tento čtenář má 0,0064 MB, tedy **32× méně** (zákony leží na disku,
ne na kartě). Prahy Z5 (95 % a 90 %) by splnil, ale mez Z5 je zapsaná pro šířku 64 (`k64`, běží, konec asi 07:25).

### Čtvrtá vlna průběžně (06:26 UTC; polovina učení, 2 z 4 milionů otázek; verdikty až z konce)

Čísla z křivky (rozdíl mezi jistotou, kterou síť hlásí, a skutečným podílem správných odpovědí, průměr přes
kombinace značek, v bodech; menší je lepší). Pomůcka bez sítě: součin značek 4,0 až 4,4 bodu, nejmenší značka
9,5 až 9,9, šum měření asi 2 body.

| Otázek (mil.) | přesná síť (`j64x`): jeden krok / dva kroky / dva kroky mimo učení / drží se záznamů | síť na 1 bit (`j64b`): totéž |
|---:|---|---|
| 0,5 | 1,9 / 2,4 / 2,5 / 94,3 % | 18,9 / 21,2 / 20,7 / 36,7 % |
| 1 | 3,6 / 4,5 / 4,9 / 99,8 % | 6,2 / 5,0 / 6,2 / 92,4 % |
| 2 | 3,5 / 2,5 / **2,3** / 100 % | 3,8 / 3,0 / **2,6** / 100 % |

Zatím obě sítě míří pod meze (J1 ≤ 5, J2 ≤ 7, J3 ≤ 8, J4 pod 4,75 bodu mimo učení) a jdou pod součin značek,
tedy na úroveň šumu měření. Verdikt se píše až z konce učení a z podrobného souboru.

### Čtvrtá vlna celá: verdikty J0 až J5 (06:49 UTC; obě sítě doběhly 4 miliony otázek; před oponentem)

Čteno z podrobných souborů (`results/g18/cpu1/j64x.json`, `j64b.json`; klíč `sure_sets`). Rozdíl = o kolik bodů
se jistota, kterou síť hlásí, liší od skutečného podílu správných odpovědí (průměr přes kombinace značek).

| | přesná síť (`j64x`, 0,374 MB) | síť na 1 bit (`j64b`, 0,0344 MB) | součin značek | nejmenší značka | průměr značek |
|---|---:|---:|---:|---:|---:|
| jeden krok (36 kombinací) | 2,0 | 2,0 | 2,0 | 5,9 | 18,9 |
| dva kroky, kombinace z učení (43) | 1,8 | 2,1 | 4,0 | 9,9 | 29,8 |
| **dva kroky, kombinace mimo učení (43)** | **1,9** | **2,2** | 4,4 | 9,5 | 30,9 |
| drží se ukázaných záznamů | 100 % | 100 % | | | |

- **J0 splněna:** přesná síť se všemi značkami 100 %: dva kroky 100 %, nový zákon 100 %.
- **J1 splněna:** přesná síť na kombinacích z učení 2,0 a 1,8 bodu (mez 5).
- **J2 splněna:** síť na 1 bit 2,0 a 2,1 bodu (mez 7).
- **J3 splněna:** mimo učení 1,9 a 2,2 bodu (mez 8).
- **J4 splněna:** mimo učení je síť 5,0× (přesná) a 4,3× (1 bit) blíž skutečnosti než „nejmenší značka“ a 16× a 14×
  blíž než „průměr značek“ (mez 2×).
- **J5 splněna:** obě sítě jdou podle ukázaných záznamů ve 100 % (meze 99 a 98 %).

Co to znamená, rovně:
1. **Síť se naučí počítat s procenty přes řetěz** (fakt × první zákon × druhý zákon) jen z toho, jestli odpověď
   nakonec vyšla, a platí to i pro kombinace procent, které v učení nikdy neviděla. Rozdíl asi 2 body je na
   úrovni šumu měření.
2. **Váhy na 1 bit na to stačí** (soubor 0,0344 MB, 11× menší než přesná síť; rozdíl 2,2 bodu proti 1,9).
   Hrubá síť se to učí déle: v polovině učení měla 2,6 bodu, ve čtvrtině 6,2.
3. Síť je u dvou kroků **blíž než prostý součin značek** (1,9 proti 4,4): součin nepočítá s tím, že chybný
   záznam někdy náhodou dá správný výsledek; síť se to z výsledků naučila.
4. Vedle, bez meze: když se vynechají odpovědi s jistotou pod 50 %, zůstane 31 až 54 % otázek a správných je
   mezi nimi 66 až 73 % (mezi vynechanými 27 až 30 %). Uvnitř jedné kombinace značek síť špatný záznam nepozná
   (rozdíl 0,0): nemá podle čeho, záznam vypadá stejně.

Co je na tom nové a co ne (po opravě rešerše, viz pátá vlna níže): že se jistota dá učit ze zpětné vazby
„vyšlo / nevyšlo“, je známé ([2601.11004](https://arxiv.org/abs/2601.11004)) a přebírá se. Naše je: daná
procenta u záznamů, řetěz dvou kroků, kombinace mimo učení a síť na 1 bit. Slabá místa: umělý svět, jedno
losování, záznamy jsou špatně nezávisle a náhodně, šest pevných značek (jiná čísla síť neviděla).
Důsledky: pokyny U26 a U27 mají první vlastní důkaz (předběžně); do stavby: čtenář paměti hlásí ke každé
odvozené odpovědi jistotu a učí se ji ze zpětné vazby (tabulka F, řádek vrstev jistoty).

### Pátá vlna: dva svědci pro jeden záznam (meze K0 až K5, zapsané 2. 1. 2027 v 06:35 UTC, před prvním během)

**Proč.** Majitel (1. 1. 2027): procenta se nesmí jen sčítat ani jen násobit; řetěz nejistých kroků jistotu
snižuje, ale když tutéž věc říkají dva zdroje, jistota má stoupnout, a když si odporují, má klesnout.
Čtvrtá vlna zkouší první půlku (řetěz). Tahle zkouší druhou: **dva nezávislé záznamy o téže věci.**

**Co už existuje (jedno hledání 06:35, jen souhrny; čísla nepřevzata).**
- Modelům s dohledaným textem odpor mezi zdroji jistotu skoro nesníží; musí se to učit
  ([Chen a kol., 2022](https://aclanthology.org/2022.emnlp-main.146)). Přebíráme jako fakt.
- Hlášená jistota učená podle toho, jestli odpověď opravdu vyšla, u modelu s rušeným dohledáváním snižuje chybu
  kalibrace ([2601.11004](https://arxiv.org/abs/2601.11004)). **Oprava k čtvrté vlně:** tam jsem napsal, že se
  nenašla síť, která se jistotu učí jen ze zpětné vazby „vyšlo / nevyšlo“. To neplatí, tohle je známé a přebírá
  se (jde do plánu stavby k vrstvám jistoty). Nové ve čtvrté vlně zůstává jen: počty s **danými procenty** přes
  řetěz, kombinace procent, které síť v učení neviděla, a síť na 1 bit.
- Spolehlivost zdrojů odhadnutá křížovou kontrolou a vážené hlasování ([2410.22954](https://arxiv.org/abs/2410.22954)). Přebíráme.
- **Nenašlo se:** síť, která z daných procent dvou souhlasných nebo odporujících si záznamů sama spočítá jistotu
  odpovědi (učená jen ze zpětné vazby), zobecní na neviděné kombinace procent a má váhy na 1 bit.

**Jak je to postavené** (`laws.py`, přepínač `sure=2`; svět čtvrté vlny a k němu):
- Fakt o věci ukazuje paměť **dvakrát**, od dvou svědků. Každý záznam má svou značku (100, 95, 85, 70, 50, 30 %)
  a je podle ní nezávisle špatně (jedna vlastnost změněná na náhodnou jinou).
- Síť má jít podle svědka s vyšší značkou (při shodě značek podle prvního); tak je postavený učicí vzor.
  Po odpovědi píše „vyšlo / nevyšlo“; v učení je to, co opravdu vyšlo ve světě. Jistota = pravděpodobnost „vyšlo“.
- 43 z 216 kombinací (značka prvního svědka, značka druhého, značka zákona) se v učení u otázek se zákonem
  nikdy neobjeví.
- Zkušební sady (jeden krok, 800 otázek na kombinaci): 43 kombinací z učení, 43 mimo učení; vedle dva kroky
  na kombinacích mimo učení. Měří se po **buňkách**: kombinace značek × „svědci souhlasí / nesouhlasí“
  (buňky pod 40 otázek se vynechají).
- Jednoduché počty k porovnání (bez sítě): **značka svědka, podle kterého se jde** × značka zákona (druhého
  svědka si nevšímá); **součet značek** obou svědků (nejvýš 100 %) × značka zákona; vedle přesný počet, který
  zná pravidla světa (jen jako měřítko).
- Sítě: šířka 64, 3 vrstvy, 2 000 receptů, 4 miliony otázek; přesná (`v64x`) a na 1 bit (`v64b`). Když křivka
  na konci ještě klesá k mezi, jednou se prodlouží na 16 milionů (stejné pravidlo jako u čtvrté vlny).

**Meze:**
- **K0 platnost:** přesná síť, všechny značky 100 %: dva kroky aspoň 99 %, nový zákon v jednom kroku aspoň 90 %.
- **K1:** odpověď jde podle určeného svědka a ukázaných receptů aspoň v 99 % (přesná síť) a 98 % (1 bit).
- **K2 (kombinace z učení):** rozdíl hlášené jistoty od skutečného podílu správných odpovědí, průměr přes buňky:
  nejvýš 6 bodů (přesná síť), nejvýš 8 bodů (1 bit).
- **K3 (kombinace mimo učení):** nejvýš 9 bodů (obě sítě).
- **K4 (mimo učení, obě sítě):** síť je aspoň 2× blíž skutečnosti než „značka svědka, podle kterého se jde“
  a aspoň 2× blíž než „součet značek“.
- **K5 směr (mimo učení, obě sítě):** kde svědci souhlasí a oba mají značku nejvýš 70 %, hlásí síť v průměru
  aspoň o 10 bodů víc než „značka svědka × značka zákona“; kde nesouhlasí, hlásí míň než tento počet.
- Vedle, bez meze: dva kroky (souhlas svědků a potom řetěz), vynechání odpovědí s jistotou pod 50 %, odstup od
  přesného počtu, jestli síť pozná špatný záznam uvnitř jedné buňky.

**Co znamená výsledek.** Vyjde K2 až K5: síť umí s procenty zacházet oběma směry (řetěz dolů, souhlas nahoru,
odpor dolů) i u kombinací, které neviděla, a to i s vahami na 1 bit; pokyny U26 a U27 dostanou druhou půlku.
Nevyjde K5: síť jen opisuje značku a druhého svědka nečte; zapíše se slepá cesta s touto konfigurací.

**Slabá místa (vlastní).** (1) Pravidlo „jdi podle vyšší značky“ je dané vzorem, síť ho neobjevuje. (2) Chyby
svědků jsou nezávislé a náhodné; skuteční svědci opisují jeden od druhého. (3) Umělý svět, jedno losování.
(4) Buňky s málo otázkami jsou hlučné (asi ±3 body), proto meze o bod volnější než u čtvrté vlny.

**Kontrola světa bez sítě a pomůcka ke čtení (06:37 UTC, před prvním během; meze se nemění).** Program
(`sure=2`) hotov; řádek má 32 míst (29 u čtvrté vlny). Se všemi značkami 100 % se řetěz shoduje se světem na
každém psaném místě; z 15 941 učicích otázek se zákonem nemá žádná kombinaci mimo učení; podíl verdiktu „vyšlo“
v učení: jeden krok 0,632, dva kroky 0,473. Jak daleko jsou jednoduché počty od skutečnosti (průměr přes buňky,
v bodech; „dokonalý čtenář“, bez sítě):

| Sada | otázek / buněk | správně | značka svědka, podle kterého se jde | součet značek | přesný počet | šum |
|---|---:|---:|---:|---:|---:|---:|
| jeden krok, kombinace z učení | 34 400 / 85 | 66,8 % | 9,9 | 10,1 | 2,8 | asi 1,8 |
| jeden krok, mimo učení | 34 400 / 84 | 62,9 % | 9,2 | 9,3 | 2,4 | asi 1,8 |
| dva kroky, mimo učení | 34 400 / 85 | 45,7 % | 8,4 | 8,4 | 3,9 | asi 1,9 |

Kde svědci souhlasí a oba mají značku nejvýš 70 %, je skutečnost o 27 až 31 bodů **nad** značkou svědka
(souhlas dvou slabých svědků je silný důkaz); kde nesouhlasí, je o 5 až 6 bodů **pod** ní.
Co z toho plyne pro čtení mezí: K4 chce síť mimo učení pod 4,6 bodu (polovina z 9,2). **K3 sama je slabá**
(prostý počet má 9,2 a mez je 9); to je chyba v mém odhadu před kontrolou, mez se nemění a rozhoduje K4 a K5.
K5 chce u souhlasu slabých svědků aspoň +10 bodů (skutečnost +27) a u nesouhlasu míň než značka.

### Verdikt Z5: desetkrát víc zákonů, stejná síť (07:28 UTC; běh `k64` celý)

Síť na 1 bit šířky 64 (**0,0363 MB**, stejný soubor jako v prvním světě s 200 zákony), 2 000 zákonů jako tabulky
v paměti (0,256 MB na disku; 1 600 v učení, 400 zapsaných až po něm), 4 miliony otázek:

| Co se měří | `k64` (šířka 64, 1 bit) | mez Z5 |
|---|---:|---:|
| odvození na nevyptaných dvojicích | **100,0 %** | aspoň 95 % |
| zákon, který v učení vůbec nebyl | **100,0 %** | aspoň 90 % |
| přepsaný zákon (podle starého odpoví v 0,0 %) | 100,0 % | – |
| dva kroky za sebou, nevyptané dvojice / nové zákony | 100,0 / 100,0 % | – |
| bez zákona v paměti | 5,9 % (hádání) | – |

**Z5 splněno.** Znalostí je desetkrát víc a síť se nezvětšila. Křivka: 100 % už po osmině učení (půl milionu
otázek). Podle čtení megabajtů zapsaného předem (05:09): síť, která by 1 600 zákonů držela ve vahách, nemůže
mít soubor pod 0,205 MB; tento čtenář má 0,0363 MB, tedy **5,6× pod touto hranicí**, a nejmenší čtenář `k16`
(0,0064 MB, 98,7 % na nových zákonech) **32×**. Zákony z paměti nezmizí, leží na disku (0,256 MB); zmenší se
síť, kterou je třeba držet na kartě a počítat, a ta s počtem zákonů neroste. Výhrady trvají: umělý svět, zákon
je tabulka, jedno losování, před oponentem.

### Verdikt páté vlny: dva svědci pro jeden záznam (2. 1. 2027, 08:15 UTC)

Oba běhy doběhly v 08:08 a 08:11 UTC (procesor, 4 miliony otázek, jedno losování, 2 000 receptů, šířka 64).
Soubory: `experiments/vetev/results/g18/cpu1/v64x.json`, `v64b.json` a logy.

| Mez | Znění | Přesná síť (`v64x`, 0,3744 MB) | Síť na 1 bit (`v64b`, 0,0348 MB) |
|---|---|---|---|
| K0 | platnost: dva kroky aspoň 99 %, nový zákon aspoň 90 % | 100,0 a 100,0 %: **splněno** | (jen pro přesnou síť; 99,7 a 100,0 %) |
| K1 | jde podle určeného svědka aspoň v 99 % (přesná), 98 % (1 bit) | 100,0 %: **splněno** | 99,7 %: **splněno** |
| K2 | kombinace z učení: rozdíl jistoty od skutečnosti nejvýš 6 (přesná), 8 (1 bit) bodů | 2,4 bodu: **splněno** | 10,0 bodu: **nesplněno** |
| K3 | kombinace mimo učení: nejvýš 9 bodů | 1,7 bodu: **splněno** | 9,7 bodu: **nesplněno** (těsně) |
| K4 | aspoň 2× blíž skutečnosti než „značka svědka, podle kterého se jde“ (9,2) a než „součet značek“ (9,3) | 5,4× a 5,5× blíž: **splněno** | stejně daleko (9,7 proti 9,2): **nesplněno** |
| K5 | směr: při souhlasu svědků (obě značky nejvýš 70 %) aspoň +10 bodů nad „značka × značka zákona“; při odporu pod tím | souhlas +27,8 bodu (skutečně +27,2), odpor −5,4 (skutečně −5,4): **splněno** | souhlas +5,8 bodu (skutečně +27,1), odpor −1,6 (skutečně −5,4): **nesplněno** |

Vedle, bez meze. Dva kroky na kombinacích mimo učení: přesná síť 2,6 bodu, 1 bit 8,4 bodu. Vynechání odpovědí
s jistotou pod 50 %: přesná síť si nechá 68,8 % otázek a z nich má 77,6 % správně (z vynechaných by bylo správně
30,6 %); síť na 1 bit si nechá 64,6 % a má 77,4 % správně (z vynechaných 36,4 %).

**Co to říká rovně.**
- **Přesná síť umí s procenty zacházet oběma směry:** řetěz jistotu snižuje (čtvrtá vlna), souhlas dvou svědků ji
  zvedá a odpor snižuje, i u kombinací značek, které v učení neviděla. Je dokonce blíž skutečnosti (1,7 bodu) než
  náš „přesný počet“ (2,4 bodu; šum měření asi 1,8 bodu).
- **Síť na 1 bit odpovídá správně (99,7 až 100 %), ale druhého svědka do jistoty skoro nepočítá.** Po 4 milionech
  otázek hlásí jistotu stejně dobře jako pouhé opsání značky svědka, podle kterého jde. Sedí to s hlavním poučením
  noci: hrubé váhy stačí na čtení, počítání je stojí víc učení nebo víc bitů. Ve čtvrté vlně (jeden zdroj přes
  řetěz) to síť na 1 bit zvládla; souhlas dvou zdrojů zatím ne.
- **Prodloužení.** Křivka sítě na 1 bit na konci ještě klesala k mezi (rozdíl mimo učení 43,6 → 14,6 → 13,8 → 9,7
  bodu při 1/4, 1/2, 3/4 a celém učení; mez 9). Podle pravidla zapsaného před během se jednou prodlužuje na
  16 milionů otázek (asi 5 hodin na procesoru). Do té doby: K2 až K5 pro 1 bit nesplněny.
  Prodloužení je nový běh `v64b16` od začátku se stejným losováním a 16 miliony otázek (rozvrh rychlosti učení
  závisí na délce běhu, proto se nepokračuje ze starého stavu); spuštěn 08:21 UTC, je to jediné povolené prodloužení.

**Co z toho jde do stavby (předběžně, před oponentem):** jistotu z více zdrojů počítá část s jemnějšími vahami
(malá hlava nad čtenářem; megabajty skoro nestojí), nebo program z uložených značek tam, kde je původ záznamů
zapsaný (pokyn U27). Hrubému čtenáři na 1 bit se počítání jistoty ze dvou zdrojů zatím nesvěřuje.

## 22. Série G19: vrátí paměť řešených postupů hrubému modelu úvahu? (návrh a meze 2. 1. 2027, 04:36 UTC)

### Proč

Série G2 ukázala na dvou velikostech veřejných modelů (nic naše), že hrubé váhy s pamětí drží znalosti, ale
počty a úvaha padají: slovní úlohy 73,0 proti 79,6 % (1,7 mld. vah) a 84,2 proti 91,2 % (4 mld.). Série G18
v umělém světě ukazuje, že hrubá síť umí číst z paměti i zákony. Tohle je první krok téže myšlenky na skutečných
modelech: když hrubý model dostane před úlohou z paměti **řešené postupy podobných úloh**, vrátí se mu to, co
hrubé váhy vzaly?

Je to předzkouška bez učení (pravidlo 12): modely jsou hotové a paměť se jim jen podá. Naučená podoba (model
doučený číst paměť postupů; hrubý čtenář učený s pamětí od začátku) je další stupeň a rozhoduje ona.

### Co už ve světě je (rešerše 2. 1. 2027; jen z výsledků hledání, práce nečteny celé, čísla nepřevzata)

- Převzato (plán stavby B17): převod na 4 bity zhorší matematickou úvahu a krátké cílené doučení ji vrátí
  ([2505.11574](https://arxiv.org/abs/2505.11574)). Selhání hrubých modelů řady Qwen3 při 2 až 3 bitech je v postupu
  úvahy, ne ve znalostech ([2606.02011](https://arxiv.org/abs/2606.02011)); úpravy samotného převodu na tři hodnoty
  ([2608.01078](https://arxiv.org/abs/2608.01078), [2509.16989](https://arxiv.org/abs/2509.16989)).
- Řešené příklady v zadání velkým modelům pomáhají; jestli **podobné** příklady pomáhají víc než náhodné, je
  u slovních úloh sporné: jedna práce hlásí, že výběr podle podobnosti náhodný výběr neporazí a někdy škodí
  ([2503.11154](https://arxiv.org/abs/2503.11154)), jiné hlásí zisk ([2305.18170](https://arxiv.org/abs/2305.18170),
  [2510.01165](https://arxiv.org/abs/2510.01165)); dohledané příklady z jiného oboru „opravují stavbu úvahy“
  ([2604.05396](https://arxiv.org/abs/2604.05396)).
- **Nenašlo se** (díra E-23): jestli dohledané řešené příklady vrátí úvahu ztracenou zhrubením vah, při zamčených
  vahách a ve srovnání hrubého modelu s jeho přesným dvojčetem.

### Jak je to postavené (`gpu/g19.py`, `gpu/run19.sh`, ovládání `gpu/g19.sh`)

- Modely jako v G2: neupravený Qwen3 (přesné váhy) a veřejný model se třemi hodnotami váhy z téhož Qwen3
  (Ternary-Bonsai), velikosti 1,7 a 4 mld. vah; volitelně 8 mld. na druhém stroji.
- Úlohy: stejných 500 slovních úloh jako v G2 (GSM8K, zkušební část), stejné zadání, stejná kontrola odpovědi.
- Paměť postupů: 7 473 úloh učicí části téže sady s rozepsaným řešením. Adresa: naučený vyhledávač ze série G2
  (e5-base-v2), podobnost otázky s otázkou. Žádná úloha ze zkoušky v paměti není (program to hlídá).
- Tři podání: `plain` úloha sama (přesně jako v G2); `rand4` čtyři náhodné řešené úlohy z paměti (kontrola: je zisk
  z podobnosti, nebo jen z toho, že model vidí nějaké příklady?); `near4` čtyři nejpodobnější řešené úlohy.
- Vedle hlavního čísla se hlásí: kolik kousků zadání model čte (cena paměti), jak často opíše číslo z paměti a je
  to špatně, jak často stojí správné číslo přímo mezi ukázanými odpověďmi.

### Meze (zapsané 2. 1. 2027 ve 04:36 UTC, před prvním během; malá zkouška chodu na procesoru běží až po zápisu a jen na modelu s 0,6 mld. vah, který se v sérii neměří)

Hlavní číslo: podíl správně vyřešených úloh z 500. Rozdíly se počítají na stejných úlohách, s 95% pásmem
z opakovaného losování úloh.

- **V0 platnost:** podání `plain` dá u každého modelu do 2 bodů totéž co v G2 (79,6 / 73,0 / 91,2 / 84,2 %). Jinak
  se něco liší v nastavení a ostatní meze se nečtou.
- **V1 hlavní:** hrubý model s pamětí postupů (`near4`) je nejvýš o 1 bod pod přesným modelem bez paměti (`plain`),
  v obou velikostech. Tedy: soubor 7,5× menší a stejná úvaha.
- **V2 paměť zmenší rozdíl:** ztráta hrubého modelu proti přesnému se s pamětí (obojí `near4`) zmenší aspoň na
  polovinu ztráty bez paměti (obojí `plain`), v obou velikostech. Když je ztráta bez paměti pod 3 body, mez
  nerozhoduje.
- **V3 jde o podobnost:** u hrubého modelu je `near4` aspoň o 2 body nad `rand4`, v obou velikostech.

Co znamená výsledek:

- V1 a V2 vyjdou: paměť postupů je druhá půlka hrubého jádra. Jde do stavby jako vrstva paměti s předností
  (README 5b, vrstva 3) a následuje naučená podoba a těžší sada úloh.
- V1 vyjde, V2 ne (pomůže oběma stejně): paměť postupů je zisk pro každého, ne oprava hrubých vah; opravou zůstává
  krátké cílené doučení (B17). Do stavby jde i tak (zisk je zisk), ale ne jako náhrada doučení.
- V3 nevyjde: zisk je z příkladů jako takových, adresa není potřeba; stačí pevná sada příkladů a paměť postupů
  v této podobě (hotový model, podobnost otázek) se zavírá. Otevřené zůstane učené čtení.
- V0 nevyjde: chyba v nastavení; opravit a pustit znovu, nic se nečte.

### Slabá místa (vlastní)

1. Hotové modely, nic se neučí: podle pravidla 12 je to jen předzkouška.
2. Jedna sada úloh (školní počty), jeden jazyk, 500 úloh: pásmo jednoho čísla je asi ±3,5 bodu, rozdílu na stejných
   úlohách asi ±2 až 3 body. Mez V3 (2 body) je proto na hraně rozlišení; čte se s pásmem.
3. Paměť a zkouška jsou ze stejné sady: podobné úlohy v ní jsou podobnější, než by byly v provozu.
4. Delší zadání (čtyři řešené úlohy) stojí výpočet; hlásí se počet čtených kousků.

Cena: jeden stroj asi na hodinu (čtyři modely, tři podání, 500 úloh), odhad 1 USD. Pustí se po dobití, po G12b.

**Změna pořadí (05:03 UTC).** Hodinové čtení zadání ve 04:50 řeklo, že všechno, co běží, je umělý svět a oba mosty
ke skutečným modelům čekají na kredit. G19 je z nich jediný, který se do zbytku kreditu vejde: zůstatek 9,61 USD,
čtyři běžící stroje do svých pojistek spotřebují asi 4,6 USD, G19 asi 1 USD, zbude asi 4 USD (rezerva je 3 USD).
Proto jsem svou vlastní hranici „pod 12 USD nic nového“ pro tuto jednu sérii uvolnil a poslal pomocníkovi pokyn:
pustit G19 na jednom stroji s pojistkou 80 minut, jen když mu vlastní součet dá zůstatek aspoň 3 USD; jinak
nepouštět a napsat čísla. G12b (6 až 9 USD) dál čeká na dobití. Před během jsem v programu srovnal dávku: podání
s pamětí čtou stejnou dávku jako úloha sama (běh bez paměti je přesně volání ze série G2).

**Běží (05:25 UTC).** Pomocníkovi součet vyšel (8,9 − 4,1 − 0,8 = asi 4,0 USD), stroj `adn-g19` (A40, 0,59 USD/h)
běží od 05:15 z commitu 14cce8b1, pojistka 06:35. Příprava: 500 úloh, 7 473 řešených úloh v paměti; správné číslo
je mezi čtyřmi ukázanými odpověďmi u 6,0 % úloh (nejpodobnější) a u 2,2 % (náhodné), opisování tedy výsledek
neudělá. Zkouška chodu na 6 úlohách prošla. **První model, přesný Qwen3 s 1,7 mld. vah (`q17`): úloha sama 79,6 %
(G2: 79,6 %, V0 pro tento model sedí), čtyři náhodné řešené úlohy 79,6 %;** čtyři nejpodobnější běží.

**První model hotov (05:41 UTC; soubor `results/g19/w0/g19_q17.json`, čteno přímo ze souboru).** Přesný Qwen3
s 1,7 mld. vah (neupravený veřejný model, 3 441,1 MB), 500 úloh:

| Co má model v zadání | správně | z toho opsaná ukázaná odpověď | délka zadání (kousků) |
|---|---:|---:|---:|
| úloha sama | 398 z 500 = **79,6 %** | 0 | 97 |
| čtyři náhodné řešené úlohy | 398 z 500 = **79,6 %** | 14 odpovědí | 765 |
| čtyři nejpodobnější řešené úlohy z paměti | 392 z 500 = **78,4 %** | 27 odpovědí | 738 |

Přesnému modelu paměť řešených úloh nepomáhá (−1,2 bodu, 6 úloh; šum měření na 500 úlohách je asi ±1,8 bodu).
Pod tím je velký pohyb: 48 úloh, které sám vyřešil, s pamětí pokazil, a 42, které sám nevyřešil, s pamětí
vyřešil. Paměť tedy u přesného modelu mění, které úlohy vyjdou, ne kolik. Stojí to 7,6× delší zadání.
**Druhý model, hrubý (`t17`, tři hodnoty váhy): úloha sama 73,0 %** (G2: 73,0 %, V0 sedí i pro něj); s pamětí běží.

**Druhý model hotov (05:54 UTC; `results/g19/w0/g19_t17.json`, čteno přímo ze souboru).** Hrubý model se třemi
hodnotami váhy (Ternary-Bonsai s 1,7 mld. vah, neupravený veřejný model, **456,9 MB**, tedy 7,5× menší soubor):

| Co má model v zadání | přesný (3 441 MB) | hrubý (457 MB) | ztráta hrubého |
|---|---:|---:|---:|
| úloha sama | 79,6 % | **73,0 %** (365 z 500) | 6,6 bodu |
| čtyři náhodné řešené úlohy | 79,6 % | 72,4 % (362 z 500) | 7,2 bodu |
| čtyři nejpodobnější řešené úlohy z paměti | 78,4 % | **68,2 %** (341 z 500) | 10,2 bodu |

**Paměť řešených úloh hrubému modelu bez doučení nepomohla, uškodila mu:** −4,8 bodu proti úloze samotné
(67 úloh pokazil, 43 přidal; při takovém poměru je náhoda málo pravděpodobná, asi 1 ku 45). Náhodné řešené úlohy
neškodí (−0,6 bodu), nejpodobnější ano: podobná, ale jiná úloha hrubý model svádí. Opisováním to není (ze 159
špatných odpovědí je opsaných 7). Přesný model stejné ukázky unese (−1,2 bodu, v šumu).
Pro velikost 1,7 mld. vah tím **V1, V2 i V3 nevycházejí** (chtěly: hrubý s pamětí nejvýš 1 bod pod 79,6 %; ztráta
proti přesnému na polovinu; podobné aspoň 2 body nad náhodnými; vyšlo 68,2 %, ztráta z 6,6 na 10,2 bodu,
podobné 4,2 bodu **pod** náhodnými). Protože meze chtějí obě velikosti, série jako celek už vyjít nemůže;
větší dvojice (4 mld. vah) se doměří kvůli úplnému zápisu slepé cesty s konfigurací (přesný model s 4 mld. vah
sám: 91,2 %, sedí s G2).

Co z toho plyne (předběžně, po jedné velikosti): **podoba „paměť postupů jen přiložená k hotovému hrubému modelu“
nefunguje.** To je přesně předzkouška podle pravidla 12: nápad sám zavřený není, jeho učená podoba (hrubý model
doučený číst paměť postupů) je další krok. Sedí to s G18: tam se síť na 1 bit číst postupy z paměti naučila na
100 %, ale musela se to učit, a to čtyřikrát déle než přesná síť.

**Třetí model hotov (06:26 UTC; `results/g19/w0/g19_q4.json`, čteno přímo ze souboru).** Přesný Qwen3
se 4 mld. vah, neupravený, 8 044,9 MB: úloha sama **91,2 %** (sedí s G2), čtyři náhodné řešené úlohy 90,4 %
(24 úloh pokazil, 20 přidal; 12 opsaných odpovědí), čtyři nejpodobnější **90,0 %** (27 pokazil, 21 přidal;
28 opsaných). Zadání 97 → 738 až 765 kousků. Čtení: větší přesný model paměť postupů unese, ale nepomáhá mu
(−1,2 bodu, v šumu), stejně jako menšímu přesnému. Hrubý model se 4 mld. vah (`t4`) běží.

### G19 je celá: konečné verdikty V0 až V3 (06:38 UTC; stroj smazán 06:36; před oponentem)

Všechna čísla čtena přímo ze souborů (`results/g19/w0/`, odpovědi po úlohách zabalené gzip). Veřejné modely,
nic naše, nic se neučilo. 500 slovních úloh, správně v %; v závorce 95% interval.

| Model | MB | úloha sama | čtyři náhodné řešené úlohy | čtyři nejpodobnější | pokazil / přidal (nejpodobnější proti úloze samotné) |
|---|---:|---:|---:|---:|---|
| přesný, 1,7 mld. vah (`q17`) | 3 441 | 79,6 (76,0–82,8) | 79,6 | 78,4 | 48 / 42 |
| **hrubý**, 1,7 mld. vah (`t17`) | 457 | 73,0 (69,0–76,8) | 72,4 | **68,2** (64,2–72,2) | 67 / 43 |
| přesný, 4 mld. vah (`q4`) | 8 045 | 91,2 (88,6–93,8) | 90,4 | 90,0 | 27 / 21 |
| **hrubý**, 4 mld. vah (`t4`) | 1 068 | 84,2 (81,0–87,2) | **86,8** (84,0–89,6) | 85,6 (82,4–88,4) | 22 / 29 |

Verdikty (program `g19.py limits`, meze zapsané 04:36 před během):
- **V0 splněna** u všech čtyř modelů (úloha sama dává přesně čísla G2).
- **V1 nesplněna** u obou velikostí: hrubý s pamětí je 11,4 bodu (1,7 mld.) a 5,6 bodu (4 mld.) pod přesným bez
  paměti; mez byla nejvýš 1 bod.
- **V2 nesplněna** u obou: ztráta hrubého proti přesnému se s pamětí u 1,7 mld. zvětšila (6,6 → 10,2 bodu),
  u 4 mld. zmenšila (7,0 → 4,4 bodu, zbývá 63 %; mez byla nejvýš polovina).
- **V3 nesplněna** u obou: podobné úlohy nejsou lepší než náhodné, u hrubých modelů jsou horší
  (−4,2 bodu u 1,7 mld., interval −8,2 až −0,4; −1,2 u 4 mld., v šumu).

Čtení rovně:
1. **Paměť řešených úloh jen přiložená k hotovému hrubému modelu jeho ztrátu úvahy nevrátí.** U menšího mu
   škodí (−4,8 bodu), u většího mírně pomáhá (+1,4 s podobnými, +2,6 s náhodnými; obojí na hraně šumu: 13 úloh
   pokazil a 26 přidal u náhodných, to je asi 1 ku 18, že jde o náhodu).
2. **Záleží na velikosti:** hrubý model se 4 mld. vah ukázky číst umí, s 1,7 mld. ne. To je nová otázka, ne závěr
   (dvě velikosti, jedna sada).
3. **Podobné ukázky jsou pro hrubý model horší než náhodné.** Opsaných čísel je málo (1 až 7 mezi špatnými),
   takže nejde o opsání výsledku; spíš ho podobná úloha svádí k cizímu postupu. Přesným modelům je to jedno.
4. Přesným modelům paměť postupů nepomáhá ani neškodí (−1,2 bodu u obou, v šumu): co umějí, umějí i bez ní.

Důsledky: slepá cesta s konfigurací (plán, kap. 7), pokyn U41 (paměť postupů se hrubému modelu bez doučení
nepodává; u ukázek pro hrubý model se nespoléhat na podobnost), a učená podoba G19t (kap. 23), která je teď
na řadě. Slabá místa: jedna sada úloh, jedno losování náhodných ukázek, čtyři ukázky (jiný počet neměřen),
jeden vyhledávač, 500 úloh.

## 23. Série G19t: hrubý veřejný model doučený číst paměť postupů (návrh a meze 2. 1. 2027, 05:59 UTC, před prvním během)

### Proč

G19 (kap. 22) ukázala u první velikosti, že paměť řešených úloh **jen přiložená** k hotovému hrubému modelu mu
škodí (73,0 → 68,2 %), kdežto přesný model ji unese (79,6 → 78,4 %). To je podoba bez učení. Podle pravidla 12 se
nápad zkouší v podobě, ve které byl myšlen: **naučený**. V umělém světě (G18) se síť na 1 bit číst postupy
z paměti naučila na 100 %, ale musela se to učit. G19t je totéž na skutečném veřejném modelu: hrubý model
(tři hodnoty váhy, 457 MB) dostane malý doučený přídavek a učí se řešit úlohy s pamětí postupů před sebou.
Otázka míří přímo na první metu (náš Qwen menší při stejné kvalitě): **dotáhne hrubý čtenář s pamětí přesný
model, který má 7× větší soubor?**

### Co už ve světě je (rešerše 2. 1. 2027, 05:52 UTC; jen z výsledků hledání, práce nečteny celé, čísla nepřevzata)

- Krátké cílené doučení vrací zhrubenému modelu počty a úvahu; ověřeno u 4 bitů
  ([2505.11574](https://arxiv.org/abs/2505.11574); u nás díl B17, staví se rovnou).
- Doučení přesného modelu do tří hodnot váhy pro jednu úlohu funguje ([2510.13998](https://arxiv.org/abs/2510.13998));
  malé přídavky ke zhrubenému modelu, které se dají do hrubých vah beze ztráty vložit
  ([2505.18724](https://arxiv.org/abs/2505.18724)). Přebíráme jako známé; přídavek tady je běžný nízkohodnostní (LoRA).
- Zhrubení na 4 bity neublíží čtení dohledaného textu, když model úlohu zvládá
  ([2406.10251](https://arxiv.org/abs/2406.10251)).
- Doučení s dohledanými ukázkami v zadání pomáhá přesným modelům (známé, přebíráme).
- **Nenašlo se:** model se třemi hodnotami váhy doučený číst paměť řešených postupů, srovnaný se svým přesným
  dvojčetem se stejným doučením a s megabajty. To je to nové (díra E-23, učená podoba).

### Jak je to postavené (`gpu/g19t.py`, `gpu/run19t.sh`, ovládání `gpu/g19t.sh`)

- Modely: hrubý Ternary-Bonsai s 1,7 mld. vah (`t17`, 457 MB) a přesný Qwen3 s 1,7 mld. vah (`q17`, 3 441 MB),
  oba veřejné a neupravené. Váhy modelu se nemění (hrubý zůstává hrubý); učí se jen přídavek (LoRA hodnosti 16
  na všech lineárních vrstvách bloků, asi 17 mil. čísel = asi 35 MB v 16 bitech, počítá se do megabajtů).
- Učicí data: 7 473 řešených úloh učicí části GSM8K (stejná paměť jako v G19). Zkouška: stejných 500 úloh jako
  v G2 a G19, stejná kontrola odpovědi. Žádná zkušební úloha není v paměti ani v učení.
- Čtyři ramena (dvě kola přes učicí data, měření po každém kole = křivka o třech bodech s nedoučeným modelem):
  1. `t17` **čtenář**: učí se s čtyřmi nejpodobnějšími řešenými úlohami v zadání (jiné než úloha sama), zkouší se s nimi;
  2. `t17` **jen doučení**: učí se i zkouší na úloze samotné (převzatý díl B17 v konfiguraci tří hodnot);
  3. a 4. totéž pro přesný `q17` (poctivá kontrola: stejné doučení dostane i přesný model).
- Vedle, bez meze: čtenář zkoušený bez paměti a „jen doučený“ zkoušený s pamětí (jestli se naučil číst, nebo jen úlohu).
- Pořadí na kartě: nejdřív obě ramena hrubého modelu (hlavní otázka), potom přesný model. Jedna karta A40,
  odhad 80 až 100 minut, asi 1 USD, pojistka 110 minut.

### Meze (zapsané před prvním během; nedoučená čísla se berou z G19 a znovu se neměří)

- **T0 platnost:** zkouška chodu na kartě (6 úloh) projde a nedoučený hrubý model v ní odpovídá ve stejném tvaru
  jako v G19; ztráta při učení u každého ramene klesá.
- **T1 (hlavní): hrubý čtenář s pamětí má aspoň 78,6 %** (nejvýš 1 bod pod nedoučeným přesným modelem bez paměti,
  79,6 %) při souboru asi 7× menším (457 MB + přídavek proti 3 441 MB).
- **T2 paměť přidává nad doučení:** hrubý čtenář s pamětí je aspoň o 2 body nad hrubým modelem jen doučeným.
  Když ne, zásluhu má doučení samo (díl B17) a paměť postupů se u této úlohy a velikosti zavírá i v učené podobě.
- **T3 poctivá kontrola:** po stejném doučení s pamětí je ztráta hrubého proti přesnému nejvýš 3,3 bodu
  (polovina nedoučené ztráty 6,6 bodu).
- Vedle, bez meze: megabajty, délka zadání, rychlost; čísla po prvním kole (křivka).

### Co znamená výsledek

- T1 i T2 vyjdou: jádro může být hrubé (tři hodnoty) s pamětí postupů; do stavby jde „hrubé jádro + naučené čtení
  paměti postupů“ a další krok je totéž napříč obory a u většího modelu.
- T1 vyjde, T2 ne: hrubému modelu stačí krátké cílené doučení (převzatý díl B17 platí i pro tři hodnoty, nová
  konfigurace); paměť postupů se u slovních úloh zavírá i v učené podobě.
- T1 nevyjde: lehký přídavek hrubý model s 1,7 mld. vah k přesnému nedotáhne; další krok je větší hrubý model
  (G2: hrubý se 4 mld. vah má sám 84,2 % a je menší než přesný s 1,7 mld.) nebo doučení všech vah.

### Slabá místa (vlastní)

1. Jedna sada úloh (slovní počty); doučení na učicí části téže sady je známý způsob, jak číslo zvednout,
   a o „celém spektru“ nic neříká. Srovnání ramen mezi sebou je ale poctivé (stejná data, stejné doučení).
2. Jestli doučený model nezhoršil jiné dovednosti, se tu neměří; přídavek jde vypnout (bez něj je model původní),
   ale zkouška na jiných úlohách je dluh do další série.
3. Jedno losování učení, 500 úloh (šum asi ±1,8 bodu); rozdíly pod 3 body nejsou průkazné.
4. Veřejné modely mohly sadu vidět při svém učení; platí pro přesný i hrubý stejně.

### Doplněk před prvním během (06:20 UTC; meze T0 až T3 se nemění)

- **Zkouška v malém na procesoru prošla** (Qwen3 s 0,6 mld. vah, jen kontrola chodu, ne výsledek): obě ramena
  se učí, ztráta klesá (48 úloh, 12 kroků: 0,92 → 0,52 v poslední desetině), doučený model končí řádkem
  „Answer: číslo“ a zastaví se sám. Nalezená a opravená chyba: tabulka skóre přes celý slovník vzala 12 GB;
  ztráta se teď počítá jen na místech řešení. Zkouška ovládání karet prošla.
- **Odhad času opraven** (počítal jsem ho znovu z délky zadání: s pamětí asi 870 dílků na úlohu proti 220 bez):
  čtyři ramena asi 140 až 230 minut, ne 80 až 100. Pojistka stroje proto 3,5 hodiny (nejvýš asi 1,5 USD).
  Hrubý model jede první: T1 a T2 padnou i tehdy, kdyby se přesná ramena nestihla (T3 by pak zůstala „neběželo“
  a doměří se po dobití).
- **Pojistky v programu:** když se dávka nevejde do paměti karty, jde po polovinách se stejným gradientem
  (výsledek zůstává srovnatelný); zkouška chodu na kartě (64 úloh, jedno kolo, 6 zkušebních úloh) se nejdřív
  zeptá nedoučeného modelu (mez T0) a bez ní se nic dlouhého nespustí.
- **Peníze (moje čára „pod 12 USD nic nového“ se uvolňuje podruhé, jen pro tuto sérii):** zůstatek 7,04 USD
  (06:09), běžící stroje do svých pojistek spotřebují asi 1,5 USD, prodloužení G12 (klíčová dvojice 4 bitů
  do stropu) 0,5 USD, G19t nejvýš 1,5 USD; zbude asi 3,5 USD, rezerva 3 USD drží. Důvod: je to učená podoba
  právě uzavřeného nápadu (pravidlo 12) na skutečném modelu a míří přímo na první metu; čekat na dobití by
  smyčku zastavilo. Stroj se zakládá až po smazání stroje G19.

### Jak se bude číst T1 po přečtení abstraktů (06:30 UTC, před prvním během; meze se nemění)

Dva abstrakty z rešerše jsem si nechal přečíst celé (dosud jen souhrny z hledání) a oba díly šly rovnou do plánu
stavby (B18, B19). [BitNet Distillation](https://arxiv.org/abs/2510.13998) říká, že přesný Qwen doučený do tří
hodnot váhy **pro konkrétní úlohu** je srovnatelný s přesným modelem (až 10× méně paměti). Z toho plyne rovně:
kdyby T1 vyšla jen díky doučení, **není to nový poznatek**, jen potvrzení známého v naší konfiguraci.
Nové v G19t je (a) **T2**: přidá paměť postupů něco nad samotné doučení u hrubého modelu, a (b) jestli hrubý
čtenář zůstane hrubý a malý (váhy se nemění, přídavek 35 MB, který podle
[LoTA-QAF](https://arxiv.org/abs/2505.18724) jde po doučení vložit do hrubých vah beze ztráty).
Hlavní nová otázka, ke které G19t vede, je až další série: totéž **napříč obory** s pamětí faktů i postupů
(první hromada na skutečném modelu), protože „pro jednu úlohu“ už je známé.

### První start na kartě: zdroj modelů omezil stahování; oprava skriptu (06:59 UTC; meze se nemění)

Stroj `adn-g19t` (A40, 0,59 USD/h) založen 06:37 s pojistkou **2,5 hodiny** místo 3,5 (pomocník tak drží
rezervu 3 USD na účtu; rozhodnutí je správné). Důsledek zapsaný předem: jistě se stihnou ramena `t17m` a `t17p`
(meze T1 a T2), rameno `q17m` (mez T3) nejspíš nedoběhne a `q17p` se nespustí; T3 pak zůstane „neměřeno“ a doměří
se po dobití.

Zkouška chodu při prvním startu spadla po 3 minutách: Hugging Face vrátil „429 Too Many Requests“ (limit
požadavků ze společné adresy datového centra). Není to chyba našeho programu. Příčina: knihovna si při každém
načtení modelu na kartě stahuje z hubu zrychlovací balíček (stejný výpočet, jen rychlejší), a to jsou požadavky
navíc. Pomocník sérii jednou spustil znovu (06:41); knihovna při druhém pokusu čeká a zkouší to sama.

Oprava ve skriptu `run19t.sh` (commit po tomto zápisu; stejně v `run19.sh` pro příští starty):
1. `USE_HUB_KERNELS=NO`: knihovna balíček nestahuje a jde svou běžnou cestou. Ověřeno tady na procesoru: model
   se načte, píše stejný text a dává stejná čísla na výstupu jako bez přepínače.
2. Model, který se v téže složce už jednou načetl, se příště načítá z disku bez dotazu na hub; když to selže,
   zkusí se krok jednou znovu s hubem. Ověřeno zkouškou funkcí skriptu s náhradním krokem (6 případů) a chodem
   celého skriptu v malém (rameno bez paměti prošlo; rameno s pamětí tady spadlo na nedostatek paměti tohoto
   stroje, protože vedle běží čtyři pokusy; program ramene se neměnil a dřív tady prošel).

Poctivá poznámka ke srovnání: čísla neučených modelů ze série G19 (73,0 / 68,2 / 79,6 %) byla měřena se
zrychlovacím balíčkem, učená ramena poběží po restartu bez něj. Výpočet je tentýž, rozdíl může být jen
v zaokrouhlení (jedna až dvě úlohy z 500). Mez T1 (78,6 %) je pevné číslo a nemění se; T2 a T3 porovnávají
ramena měřená stejně. Zkouška chodu navíc znovu změří neučený model na 6 úlohách.

Kdy se oprava nasadí (pokyn pomocníkovi): hned, pokud zkouška chodu ještě čeká nebo znovu spadla; jinak až
mezi rameny (po doběhnutí `t17m`), aby se neztratilo rozběhnuté učení (rameno od začátku neumí pokračovat).

### Rešerše k další sérii: první hromada na skutečném modelu napříč obory (06:31 UTC; dvě hledání, jen souhrny)

Pracovně G20; návrh a meze se zapíší po prvním výsledku G19t, poběží po dobití. Co už existuje:

- Doučení modelu, aby četl dohledané dokumenty i s rušivými kusy a s úvahou ve vlastní odpovědi
  ([RAFT](https://arxiv.org/abs/2403.10131): zisky na lékařských otázkách, otázkách na dva kroky a na volání
  nástrojů). Přebíráme jako recept učení čtenáře (sedí s našimi pokyny o rušené paměti).
- Totéž s malým přídavkem pro malé stroje; podle autorů čtení dohledaného vyrovnává menší kapacitu modelu
  ([2409.17648](https://arxiv.org/abs/2409.17648)). Přebíráme.
- Zhrubení a čtení dohledaného u malých modelů ([2406.10251](https://arxiv.org/abs/2406.10251); už převzato).
- Převod uvažujících modelů na tři hodnoty váhy bez učení, nová práce z 8/2026
  ([2608.01078](https://arxiv.org/abs/2608.01078); znám jen název, do plánu stavby až po přečtení abstraktu).
- **Nenašlo se:** skutečný model se třemi hodnotami váhy doučený číst paměť faktů i paměť postupů naráz,
  změřený na několika druzích úloh proti svému přesnému dvojčeti, s megabajty. To je otázka G20.

### Rameno s pamětí se nevešlo do karty (chyba v mé pojistce) a první výsledek ramene bez paměti (07:16 UTC)

**Co se stalo.** Rameno `t17m` (hrubý model, učený a tázaný s pamětí čtyř řešených úloh) spadlo po 4 minutách
učení: karta A40 (46 GB) nepobrala dávku 8 dlouhých zadání. Program má na to pojistku (dávka se rozpůlí), ale
napsal jsem ji špatně: půlky se zkoušely uvnitř bloku, ve kterém neúspěšný pokus ještě držel svou paměť, takže
spadly taky. Zkouška v malém to neukázala (64 krátkých příkladů). Skript šel sám dál na rameno bez paměti.
**Oprava (commit `d3c41057`):** dávka se dělí předem podle počtu kousků textu (nejvýš 6 000 na část; gradient
je stejný) a když karta přesto nestačí, krok začne znovu až po opuštění neúspěšného pokusu a jeho gradienty se
zahodí. Ověřeno tady náhradou modelu (dělení, nový začátek kroku, čistý gradient, jasná chyba u jednoho příkladu).
Pomocník dostal v 07:15 pokyn k novému startu; `t17m` má doběhnout asi v 08:30, do pojistky 09:08 se stihne
ještě první kolo přesného dvojčete `q17m`.

**První výsledek: rameno bez paměti (`t17p`, hrubý model doučený na úlohách samotných, 491,7 MB).**

| | správně z 500 úloh |
|---|---:|
| hrubý model neučený (G19) | 73,0 % |
| **hrubý model po prvním kole doučení na vzorových řešeních sady** | **57,4 %** |
| přesné dvojče neučené | 79,6 % |

Doučení na řešeních, která jsou u sady GSM8K (krátká, dva až čtyři řádky), hrubý model **zhoršilo o 15,6 bodu**.
Ztráta při učení přitom klesala (0,53 po prvním kole, 0,43 po druhém). Ukázka odpovědi po doučení: u úlohy
o vejcích model rovnou napíše „16 × 2 = 32“ a vynechá odečtení snědených vajec. Model se naučil **psát krátce
jako vzor** a přestal si úlohu rozepisovat po svém; rozepisování je ale to, čím neučený model počítá správně.
Druhé kolo a dotaz s pamětí doplním, až je pomocník pošle.

**Co z toho plyne (předběžně, jedno rameno, jedno kolo):**

- Mez T1 (hrubý čtenář s pamětí aspoň 78,6 %) v této podobě nejspíš nevyjde: stejné krátké vzory se učí i rameno
  s pamětí. Mez T2 (paměť přidá aspoň 2 body proti rameni bez paměti) se změřit dá a rozhodne ji `t17m`.
- **Zpětně to nabízí vysvětlení výsledku G19:** i tam dostal model před úlohu čtyři krátká vzorová řešení a
  zhoršil se (73,0 → 68,2). Možná nevadila paměť, ale **styl jejích záznamů**. To je domněnka, ne výsledek.
- **Další pokus (G19u, návrh a meze před během, po dobití):** záznamy paměti i cíle učení budou **vlastní
  ověřená řešení modelu** (řešení, která napsalo přesné dvojče nebo větší model a vyšla správně), ne vzory ze
  sady. To sedí na hlavní myšlenku samozdokonalování: systém si do paměti postupů ukládá vlastní ověřenou práci
  ve vlastním stylu. Převzaté: vlastní řešení modelu jako ukázky fungují stejně jako ručně psané
  ([Auto-CoT](https://arxiv.org/abs/2210.03493)); doučení malého modelu na řešeních většího je běžná destilace.
  Nové: totéž u modelu se třemi hodnotami váhy, s megabajty, a jako paměť, která roste provozem.

### Druhá vlna G19t („G19u“): paměť postupů a cíle doučení z vlastních ověřených řešení (návrh a meze 07:22 UTC, před prvním během)

**Proč.** První rameno ukázalo, že krátká vzorová řešení sady jako cíle doučení hrubý model zhorší
(73,0 → 57,4 %). V G19 byla stejná krátká řešení záznamy paměti a hrubý model se s nimi zhoršil taky
(73,0 → 68,2 %). Společná domněnka: nevadí paměť ani doučení, vadí **styl** záznamů. Druhá vlna to měří.

**Co je převzaté (rešerše 07:23, dvě hledání; přebírá se jako fakt, zapsáno do plánu stavby jako B21 a B22):**

- **Náš první výsledek je známý jev.** Doučení na původních vzorových řešeních GSM8K zhoršilo přesný model
  Qwen3 se 4 mld. vah z 92,5 na 83,1 %, protože se vzory tlučou s vlastním stylem úvahy modelu; doučení na
  vlastních výstupech modelu ho naopak zvedlo na 94,6 % ([2603.06604](https://arxiv.org/pdf/2603.06604); podle
  shrnutí hledání, plný text zatím nečten). Že na stylu (rozložení) řešení záleží víc než na jejich správnosti:
  [2512.22255](https://arxiv.org/html/2512.22255v1). Náš pokles 73,0 → 57,4 % u hrubého modelu je s tím ve shodě
  a je větší.
- **Model se třemi hodnotami váhy se má ladit na vlastních úvahách přesného modelu.** Práce „Attend to Your Own
  Thoughts“ ([2608.01078](https://www.alphaxiv.org/abs/2608.01078)) převádí Qwen3 na tři hodnoty váhy a kalibruje
  ho úvahami a odpověďmi, které napsal přesný model sám; jen tak si hrubý model udrží souvislou úvahu (počty,
  programování). To je přesně náš díl „cíle = vlastní řešení přesného dvojčete“; přebírá se.
- Model si sám vyřeší úlohy, nechají se jen řešení se správným výsledkem a na nich se doučí:
  [STaR](https://arxiv.org/abs/2203.14465); filtr „jen správná“ je běžný základ
  ([ACL 2024](https://aclanthology.org/2024.acl-long.643.pdf)).
- Paměť vlastních úvah, ze které si model při dotazu bere podobné:
  [Memory-of-Thought](https://arxiv.org/abs/2305.05181), [ARM-RAG](https://arxiv.org/pdf/2311.04177) (paměť
  postupů pro GSM8K), [Auto-CoT](https://arxiv.org/abs/2210.03493). Vše u přesných modelů.
- Pozor, převzaté varování: řešení psaná s pohledem na správnou odpověď úvahu kazí
  ([2607.14552](https://www.alphaxiv.org/abs/2607.14552.md), předtisk). U nás učitel odpověď nevidí; správnost se
  jen dodatečně kontroluje.

**Co je nové (hledání nenašlo):** paměť vlastních ověřených řešení **čtená modelem se třemi hodnotami váhy**
(při dotazu, ne jen při kalibraci), proti přesnému dvojčeti a v megabajtech; její spojení **s doučením číst ji**;
a srovnání dvou zdrojů paměti: řešení „staršího bráchy“ (přesné dvojče) proti vlastním řešením hrubého modelu.
Rameno „jen doučení na vlastních řešeních“ (`t17v`) je převzatý díl; měří se jednou jako srovnávací základ.

**Jak je to postavené.**

1. **Učitel:** přesné dvojče (Qwen3 s 1,7 mld. vah) vyřeší všech 7 473 učicích úloh GSM8K stejným zadáním jako
   při zkoušce. Ponechají se jen řešení, jejichž výsledek souhlasí se správnou odpovědí („ověřená“). Zkušební
   úlohy v paměti nikdy nejsou (hlídá to už příprava dat G19).
2. **Paměť Q** = ověřená řešení učitele. Ke každé zkušební úloze čtyři nejpodobnější (stejná adresa jako G19).
3. **Ramena** (500 zkušebních úloh jako dosud; hrubý model 457 MB, s přídavkem 492 MB):
   - `u_t17`: hrubý model **neučený**, zeptaný sám / s náhodnými čtyřmi / s nejpodobnějšími čtyřmi z paměti Q;
   - `u_q17`: přesné dvojče neučené, totéž (srovnání);
   - `t17v`: hrubý model **doučený na ověřených řešeních** (jedno kolo, úloha sama), zeptaný sám a s pamětí;
   - `t17w`: hrubý model **doučený číst paměť Q** (jedno kolo, v zadání čtyři nejpodobnější jiná ověřená
     řešení), zeptaný s pamětí a sám.
4. **Když zbude čas: paměť T** = vlastní ověřená řešení hrubého modelu (hrubý model sám vyřeší učicí úlohy) a
   rameno `u_t17` s ní. Bez meze, jen srovnání zdrojů.

**Meze (zapsané před prvním během).** Srovnávací čísla ze stejných 500 úloh: hrubý model sám 73,0 %, s krátkými
vzory v paměti 68,2 %, přesné dvojče samo 79,6 %.

- **W0 platnost:** učitel vyřeší správně 65 až 95 % učicích úloh a paměť Q má aspoň 4 000 řešení; hrubý model
  neučený a sám tu dá 73,0 ± 2 %.
- **W1 (styl paměti, bez učení):** hrubý model neučený s nejpodobnějšími čtyřmi z paměti Q má aspoň **75,0 %**
  (o 2 body víc než sám; s krátkými vzory měl 68,2 %).
- **W2 (hlavní, megabajty při stejné kvalitě):** hrubý čtenář `t17w` s pamětí má aspoň **78,6 %** (nejvýš 1 bod
  pod přesným dvojčetem, které má soubor 7× větší).
- **W3 (co přidá paměť nad doučení):** `t17w` s pamětí je aspoň o 2 body nad `t17v` zeptaným na úlohu samotnou.
- **W4 (doučení ve vlastním stylu neškodí):** `t17v` zeptaný na úlohu samotnou má aspoň 73,0 % (neučený); čeká
  se zisk.
- Vedle, bez meze: přesné dvojče s pamětí Q; paměť T proti paměti Q; náhodné proti nejpodobnějším; kolik
  odpovědí model opíše z ukázky; křivka ztráty.

**Co znamená výsledek.** W1 vyjde → domněnka o stylu platí a paměť vlastních ověřených řešení pomáhá hrubému
modelu i bez učení (nejlevnější díl: nic se neučí). W2 vyjde → první číslo k metě na skutečném modelu:
soubor 7× menší, počty na úrovni přesného dvojčete. W3 nevyjde a W4 ano → stačí doučení, paměť postupů na této
sadě nepřidává (zapíše se s konfigurací). W1 i W4 nevyjdou → potíž není ve stylu; další krok je větší hrubý
model nebo výpočet mimo síť.

**Slabá místa (vlastní).** (1) Jedna sada úloh, jedno losování, jedno kolo doučení. (2) „Ověřené“ se tu pozná
podle správné odpovědi z učicí sady; v provozu to musí dodat hodnotitel nebo nástroj. (3) Učitel je stejně
velký přesný model; s větším učitelem by paměť byla bohatší. (4) Přesné dvojče doučení nedostane (mez T3
první vlny zůstává nezměřená; po dobití).

**Kde a za kolik.** Na stroji `adn-g19t`, hned po rameni `t17m` (místo `q17m`): modely i data už tam jsou.
Odhad 1,5 až 2 hodiny, tedy prodloužení pojistky asi o 1,5 hodiny (asi 0,9 USD). Na účtu potom zbude asi
2,7 USD; rezervu 3 USD pro tenhle jeden pokus vědomě snižuji na 2 USD, protože je ze všech připravených nejblíž
hlavnímu cíli a stroj je už zaplacený a nachystaný.

### Rameno bez paměti je celé (07:28 UTC; `t17p`, 491,7 MB)

| hrubý model (1,7 mld. vah, tři hodnoty váhy) | správně z 500 úloh |
|---|---:|
| neučený, úloha sama (G19) | 73,0 % |
| doučený na vzorových řešeních sady, po 1. kole, úloha sama | 57,4 % |
| doučený, po 2. kole, úloha sama | **61,2 %** |
| doučený, po 2. kole, zeptaný s pamětí čtyř řešených úloh (vedle) | 57,6 % |

Druhé kolo vrátilo 3,8 bodu, ale model zůstal **11,8 bodu pod neučeným**. Ztráta při učení klesala (0,53 →
0,43), tedy model se vzory naučil; jen to nejsou řešení, kterými počítá správně. Nový start s opravou pojistky
proběhl v 07:16, rameno s pamětí `t17m` tentokrát učí (1,75 s na krok, karta 33 ze 46 GB), konec asi v 08:30.

### Obě převzaté práce přečteny (07:47 UTC): co to mění na návrhu druhé vlny

Dosud jsem B21 opíral jen o shrnutí z vyhledávání. Stránky obou prací teď přečetl pomocný agent (druhá půlka
práce 2603.06604 jen ze shrnutí, stránka byla useknutá). Co z nich plyne pro nás:

1. **Učitel má být přesná podoba téhož modelu, ne větší cizí model.** V práci 2608.01078 (převod Qwen3 na tři
   hodnoty váhy bez učení) daly vlastní úvahy přesného modelu 45,6 %, úvahy mnohem většího cizího modelu jen
   20,1 %. Náš návrh (učitel = přesné dvojče) s tím souhlasí; rameno „paměť vlastních řešení hrubého modelu“
   měří druhý krajní případ.
2. **Nechávat jen řešení se správným výsledkem** dělá i práce 2603.06604 (první správná úvaha se ponechá):
   92,5 → 94,6 % místo 92,5 → 83,1 % s původními vzory sady. Náš první výsledek (73,0 → 61,2 %) je tedy tentýž
   jev u hrubého modelu.
3. **Co zůstává nové:** ani jedna práce nečte vlastní ověřená řešení **z paměti u otázky** a ani jedna to
   nedělá s modelem se třemi hodnotami váhy doučeným paměť číst. To je přesně mez W1 až W3.
4. **Vedlejší převzetí (pokyn U44):** doučení odměnou dělá model přehnaně jistým; napraví to kolo obyčejného
   doučení na vlastních řešeních.

Meze W0 až W4 se nemění.

### Verdikt první vlny: rameno s pamětí je celé (08:24 UTC)

`t17m` (hrubý veřejný model, 491,7 MB, malý přídavek doučený **číst paměť** čtyř nejpodobnějších řešených úloh
sady, dvě kola) doběhl v 08:22 UTC. Soubor `experiments/vetev/results/g19t/w0/g19t_t17m.json`.

| Rameno | po 1. kole | po 2. kole | vedle |
|---|---:|---:|---|
| `t17p`: učen na úloze samotné, ptán na úlohu samotnou | 57,4 % | 61,2 % | s pamětí 57,6 % |
| `t17m`: učen s pamětí, ptán s pamětí | 57,0 % | **59,2 %** | bez paměti 57,8 % |
| neučený hrubý model (G19) | úloha sama 73,0 % | s pamětí 68,2 % | přesný neučený 79,6 % |

| Mez | Znění | Výsledek |
|---|---|---|
| T1 | hrubý čtenář s pamětí aspoň 78,6 % | 59,2 % [55,0; 63,6]: **nesplněno** |
| T2 | aspoň o 2 body nad hrubým modelem učeným na úloze samotné | −2,0 bodu [−5,8; 2,0]: **nesplněno** |
| T3 | přesné dvojče se stejným doučením nejvýš o 3,3 bodu výš | neměřeno (`q17m` neběžel) |

**Rovně:** doučení na krátkých vzorových řešeních datové sady hrubý model zhoršilo o 12 až 14 bodů, s pamětí těch
řešení stejně jako bez ní. Čtení paměti samo tedy nic nevrátilo; škodí to, **na čem** se učilo (krátké vzory místo
vlastních úvah modelu). Je to známý jev (B21) a první vlna se zavírá s konfigurací: veřejný model se třemi
hodnotami váhy 1,7 mld. vah, přídavek hodnosti 16, dvě kola po 1 870 krocích, cíle i záznamy paměti = vzorová
řešení sady GSM8K. Co zavřené není: paměť a cíle z vlastních ověřených řešení přesné podoby (druhá vlna, meze W0
až W4 výše; startuje hned po této).

### Druhá vlna: výsledek (2. 1. 2027, 10:16 UTC; přepočteno ze surových souborů v 10:33 UTC)

Soubory: `experiments/vetev/results/g19t/w0/` (`g19t_u_t17.json.gz`, `g19t_u_q17.json.gz`, `g19t_t17v.json`,
`g19t_t17w.json`, `g19t_u_limits.log`). Všechna čísla jsou počty správně vyřešených z týchž 500 slovních úloh;
pásmo je 95% interval z převzorkování úloh; „opraveno / pokaženo“ jsou počty úloh proti neučenému hrubému modelu
bez paměti.

| Rameno | Správně z 500 | Proti hrubému samotnému | Nedopsaných odpovědí |
|---|---|---|---|
| hrubý model neučený, sám | 365 = 73,0 % | – | 38 |
| hrubý neučený + čtyři náhodná řešení z paměti | 350 = 70,0 % | −3,0 (40 / 55) | 22 |
| hrubý neučený + čtyři nejpodobnější řešení | 343 = 68,6 % | −4,4, pásmo −8,4 až −0,4 (39 / 61) | 33 |
| hrubý doučený na ověřených řešeních, sám (`t17v`) | 376 = 75,2 % | +2,2, pásmo −1,6 až +5,6 (48 / 37) | 19 |
| týž, zeptaný s pamětí | 348 = 69,6 % | −3,4 | 12 |
| hrubý doučený číst paměť, s pamětí (`t17w`) | 369 = 73,8 % | +0,8, pásmo −2,6 až +4,4 (40 / 36) | 21 |
| týž, zeptaný bez paměti | 368 = 73,6 % | +0,6 | 33 |
| přesné dvojče, samo | 398 = 79,6 % | +6,6, pásmo +3,2 až +10,2 | 31 |
| přesné dvojče + čtyři nejpodobnější řešení | 392 = 78,4 % | – (proti sobě −1,2, pásmo −4,6 až +2,2) | 13 |

| Mez | Výsledek |
|---|---|
| W0 platnost | **splněna:** učitel vyřešil 84,9 % ze 7 473 úloh, paměť má 6 217 řešení, hrubý sám 73,0 % |
| W1 paměť bez učení aspoň 75,0 % | **nesplněna:** 68,6 % |
| W2 (hlavní) čtenář s pamětí aspoň 78,6 % | **nesplněna:** 73,8 % (chybí 4,8 bodu) |
| W3 čtenář s pamětí aspoň o 2 body nad doučeným bez paměti | **nesplněna:** −1,4 bodu (pásmo −4,2 až +1,4; 22 opraveno, 29 pokaženo) |
| W4 doučení neškodí (aspoň 73,0 %) | **splněna:** 75,2 % |

**Verdikt podle pravidla zapsaného předem** („W3 nevyjde a W4 ano → stačí doučení, paměť postupů na této sadě
nepřidává“): paměť vlastních ověřených řešení podobných úloh se v této podobě **zavírá** (soupis Z26, předpis
U41). Doučení samo neškodí, ale zisk +2,2 bodu je uvnitř pásma nejistoty.

**Co přepočet ukázal navíc (bez mezí, zpětný pohled):**
1. Zisk doučení je celý z dopsaných odpovědí: nedopsaných 38 → 19; na 453 úlohách, kde dopsal neučený i doučený
   model, je to 79,2 proti 79,7 %. Doučení tedy naučilo model psát kratší odpověď, počítat lépe ho nenaučilo.
2. Škoda z paměti není jen v delším zadání: kde odpověď doběhla bez paměti i s ní, je s pamětí hůř (hrubý 80,0 →
   75,2 % na 440 úlohách, přesný 83,7 → 80,7 % na 460). Řešení jiných úloh model svádějí.
3. Doučené čtení udělá paměť neškodnou (+5,2 bodu proti neučenému s touž pamětí, pásmo +1,6 až +8,8), ale nad
   model bez paměti se nedostane.
4. U dvojice s 1,7 mld. vah nedopsané odpovědi rozdíl hrubý–přesný NEVYSVĚTLUJÍ: kde oba dopsali (439 úloh), je to
   80,0 proti 86,3 %, tedy 6,3 bodu z celkových 6,6. U dvojice se 4 mld. vah to bylo jinak (2,3 z 7,0; série G19).
   Pro sérii G19c z toho plyne očekávání: mez D6 (menší dvojice) nejspíš nevyjde, D1 (větší dvojice) vyjít může.

**Co zavřené není:** paměť faktů a zákonů; zapamatovaná odpověď na tutéž otázku; doučení na vlastních ověřených
řešeních; větší hrubý základ a celé odpovědi (G19c, G21); hromada dílů (G20). Oponent výsledek neviděl.

## 24. Série G20: první hromada na skutečném modelu napříč obory (návrh a meze 2. 1. 2027, 07:05 UTC, před prvním během)

### Proč

Hodinové čtení zadání v 06:30 ukázalo, co k první metě („náš Qwen 2× až 3× lepší než standardní“) chybí: jedno
číslo na skutečném modelu **napříč druhy úloh**, ne na jedné sadě. G2 ukázala, kde hrubý veřejný model proti
svému přesnému dvojčeti ztrácí (počty 73,0 proti 79,6 %, dvě fakta 44,4 proti 46,3 %) a kde ne (znalosti
s pamětí 42,9 proti 43,4 %). G19 ukázala, že paměť postupů jen přiložená nepomůže; G19t měří učené čtení na
jedné sadě. G20 skládá díly dohromady: **jeden hrubý model, jeden malý přídavek, dvě paměti (fakta a postupy),
tři druhy úloh**, proti přesnému dvojčeti, v megabajtech.

### Co je převzaté a neměří se znovu

- Větší hrubý model místo menšího přesného (B2) a veřejný model se třemi hodnotami váhy (B3).
- Model doučený odpovídat z dodaného textu (A3; u nás v G2: OCC s 1,7 mld. vah má na dvou faktech 59,8 % proti
  46,3 % obecného modelu stejné velikosti). Učení číst dohledané texty i s rušivými
  ([RAFT](https://arxiv.org/abs/2403.10131)).
- Krátké cílené doučení vrací hrubému modelu počty (B17); přídavek doučený do hrubých vah (B18); převod na tři
  hodnoty doučením pro jednu úlohu srovnatelný s přesným (B19).
- Naše čísla neučených modelů ze sérií G2 a G19 (500, 1 000 a 2 000 otázek; stejné sady i tady). Neměří se znovu,
  jen se u hrubého modelu jednou ověří, že tu vycházejí stejně (mez H0).

### Co je nové (rešerše 06:31: nenašlo se)

Jeden skutečný model se třemi hodnotami váhy, doučený **jedním** přídavkem číst paměť faktů i paměť postupů,
měřený na několika druzích úloh proti přesnému dvojčeti při poctivém počítání megabajtů, a k tomu kontrola, že
doučení nerozbilo to, co model uměl bez paměti.

### Jak je to postavené

- Modely: hrubý `prism-ml/Ternary-Bonsai-1.7B-unpacked` (457 MB) a přesné dvojče `Qwen/Qwen3-1.7B` (3 441 MB).
  Váhy modelu zamčené; učí se přídavek nízkého řádu (řád 16 na všech vrstvách bloků, asi 35 MB; počítá se
  do megabajtů). Stejný přídavek a stejné učení pro obě ramena.
- Učicí směs (jedno kolo, zamíchaná; vše z učicích částí sad, nic ze zkušebních otázek):
  (a) **fakta z paměti:** otázky Natural Questions z učicí části série G1 se třemi odstavci nalezenými naučenou
  adresou → krátká odpověď; (b) **dvě fakta:** HotpotQA, učicí část, deset odstavců → krátká odpověď;
  (c) **postupy z paměti:** GSM8K, učicí část, čtyři nejpodobnější jiné řešené úlohy → postup a „Answer: N“
  (jako G19t). Po 6 000 příkladech z (a) a (b), všech 7 473 z (c).
  Zadání mají přesně tvar ze sérií G2 a G19, aby neučená čísla byla srovnatelná.
- Zkouška: sady G2 beze změny (2 000 otázek NQ, 1 000 HotpotQA, 500 GSM8K) ve všech podmínkách G2 a k tomu
  počty s pamětí řešených úloh (jako G19).
- Ramena: `t17s` (hrubý + hromada; před učením se jednou změří neučený), `q17s` (přesný + totéž).
- Počítání megabajtů: soubor modelu + přídavek (16 bitů na číslo). Paměť leží na disku a uvádí se zvlášť.

### Meze (zapsané před prvním během)

Tři hlavní podmínky: **znalosti s pamětí** (`nq_dense`), **dvě fakta z dodaných odstavců** (`hotpot_given`),
**počty s pamětí řešených úloh** (`gsm` + čtyři nejpodobnější). Přesné dvojče bez učení má 43,4 / 46,3 / 79,6 %
(počty na úloze samotné; s pamětí 78,4 %).

- **H0 platnost:** neučený hrubý model tady dá na každé podmínce G2 číslo do 2 bodů od série G2
  (42,9 / 44,4 / 73,0 % na hlavních) a zkouška chodu projde (ztráta klesá, odpovědi mají tvar).
- **H1 (hlavní, megabajty při stejné kvalitě):** hrubý model s hromadou (asi 492 MB) je na **každé** ze tří
  hlavních podmínek nejvýš 1 bod pod přesným dvojčetem bez učení (3 441 MB): aspoň 42,4 / 45,3 / 78,6 %.
  Vyjde-li: soubor 7× menší při stejné kvalitě na třech druzích úloh.
- **H2 (nic se nerozbilo):** na podmínkách bez paměti (`nq_closed`, `hotpot_closed`, počty na úloze samotné)
  ztratí hrubý model s hromadou proti neučenému hrubému nejvýš 2 body na každé.
- **H3 (cena hrubých vah po stejném učení):** přesné dvojče se stejnou hromadou je na každé hlavní podmínce
  nejvýš 3,3 bodu nad hrubým.
- **H4 (směr „lepší než standardní“):** hrubý model s hromadou je aspoň na jedné hlavní podmínce o 5 bodů **nad**
  přesným dvojčetem bez učení a na žádné není víc než 1 bod pod ním.
- Vedle, bez meze: podmínky `nq_gold`, `nq_word`; co model dělá, když odpověď v paměti není (špatně / odmítne);
  rychlost; křivka ztráty; každý druh úloh zvlášť po učení směsi proti učení jen jednoho druhu (z G19t).

### Co znamená výsledek

- H1 a H2 vyjdou: první číslo k metě na skutečném modelu: 7× menší soubor, stejná kvalita na třech druzích úloh,
  nic rozbitého. Další krok: totéž u dvojice se 4 mld. vah (1 068 MB proti 8 045 MB) a širší sada oborů.
- H1 nevyjde jen na počtech: paměť postupů a krátké doučení nestačí, počty u hrubého modelu chtějí jiný díl
  (větší hrubý model, delší doučení, výpočet mimo síť).
- H3 nevyjde: hrubé váhy stojí body i po učení; megabajtová výhoda platí jen proti neučenému dvojčeti a musí se
  to tak říkat.
- H2 nevyjde: přídavek se musí zapínat jen s pamětí, nebo se do směsi přidají úlohy bez paměti (pokyn do předpisu).

### Slabá místa (vlastní)

(1) Učí se na učicích částech stejných sad, ze kterých jsou zkoušky: je to doučení „na druh úlohy“, jak to dělá
i převzatá práce; přenos na nový obor tím změřený není. (2) H1 srovnává učený hrubý model s **neučeným** přesným;
proto je tu H3. (3) Jedna velikost, jedno losování, jeden řád přídavku. (4) Vyhledávač a paměť jsou dané,
neučí se. (5) Tři druhy úloh nejsou „celé spektrum“.

### Cena a kdy

Jedno kolo směsi je asi 18 milionů kousků textu, tedy asi 70 až 115 minut na kartě A40; zkouška všech podmínek
asi 20 minut, u hrubého modelu dvakrát. Dvě ramena dohromady asi 4 až 5 hodin, tedy asi 2,5 až 3 USD. Pustí se
po prvním výsledku G19t (ten řekne, jestli učení přídavku na hrubém modelu funguje a jak rychle běží) a **po
dobití kreditu** (teď by po sérii nezůstala rezerva 3 USD).

### Úprava návrhu před prvním během (07:16 UTC, po prvním výsledku G19t)

Rameno G19t bez paměti ukázalo, že doučení na krátkých vzorových řešeních sady GSM8K hrubý model zhorší
(73,0 → 57,4 %). Část (c) směsi proto **nebude** používat řešení ze sady jako cíle ani jako záznamy paměti.
Cíle i záznamy budou vlastní ověřená řešení (napsaná přesným dvojčetem nebo větším modelem, ponechaná jen ta se
správným výsledkem), stejně jako v G19u. Meze H0 až H4 se nemění; žádný běh G20 ještě nebyl. Program `g20.py`
je napsaný pro původní návrh a prošel tady zkouškou přípravy dat; část (c) se upraví podle výsledku G19u.

### Skript pro kartu a oprava výpočtu verdiktů (07:54 UTC, před prvním během)

- **Moje chyba ve výpočtu verdiktů, opravená před jakýmkoli během:** program `g20.py limits` držel hlavní podmínku
  „počty s pamětí“ proti číslu přesného dvojčete *s pamětí krátkých vzorů* (78,4 %), takže by mez H1 pustil už
  od 77,4 %. Zapsaná mez je 78,6 % (dvojče na úloze samotné má 79,6 %). Program teď počítá podle zapsané meze
  (H1 i H4). H0 se čte na podmínkách série G2, jak je zapsáno; počty s novou pamětí se u neučeného modelu
  hlásí vedle (se sérií G19 srovnatelné nejsou, paměť je jiná).
- **Část (c) směsi bere vlastní ověřená řešení:** `g20.py` má klíč `solved=SLOŽKA` (paměť a cíle z `g19u.py`).
  Učitel je přesné dvojče (podle převzaté práce 2608.01078 vlastní úvahy přesné podoby vyhrály nad úvahami
  většího cizího modelu).
- **Skript `gpu/run20.sh`** (obálka `gpu/g20.sh`, zápis v `deploy.py`): data G2 a G19 → učitel vyřeší učicí úlohy →
  paměť ověřených řešení → směs → zkouška chodu na 64 příkladech → hrubý model s hromadou (nejdřív se jednou
  zeptá neučený: H0) → přesné dvojče se stejnou hromadou → tabulka a verdikty po každém rameni.
  Zkouška v malém na procesoru běží; spuštění na kartě čeká na dobití kreditu.

### Výsledek hrubého ramene `t17s` (2. 1. 2027, doběhlo 11:26 UTC; přepočteno ze surového souboru v 11:36 UTC)

Soubor: `experiments/vetev/results/g20/w0/g20_t17s.json.gz`. Jedno kolo směsi (2 278 kroků, 7 604 s), ztráta
na konci 0,214. Megabajty 491,7 (456,9 vah + 34,9 přídavku; **vypočtené**, na kartě je měří G21) proti 3 441,1
u přesného dvojčete. Přesné dvojče = neupravený Qwen3 s 1,7 mld. vah bez doučení (čísla série G2, stejné otázky).
Procento = podíl správných odpovědí (odpověď obsahuje správný výraz; u počtů správné číslo); pásmo = 95 %.

| Podmínka | Otázek | Hrubý před doučením | Hrubý s hromadou | Změna (opraveno / pokaženo) | Přesné dvojče bez doučení | Hromada minus dvojče (párově) |
|---|---:|---:|---:|---|---:|---|
| **znalosti s pamětí** (`nq_dense`) | 2 000 | 42,9 | **46,7** (44,5–48,9) | +3,8 (+2,1 až +5,5); 185 / 109 | 43,4 | **+3,3** (+1,5 až +5,0) |
| **dvě fakta z dodaných odstavců** (`hotpot_given`) | 1 000 | 44,4 | **62,5** (59,5–65,5) | +18,1 (+14,8 až +21,4); 246 / 65 | 46,3 | **+16,2** (+12,9 až +19,6) |
| **počty s pamětí řešených úloh** (`gsm` + 4) | 500 | 68,6 | **75,6** (71,8–79,4) | +7,0 (+3,0 až +11,0); 69 / 34 | 79,6 (sama úloha) | **−4,0** (−7,6 až −0,4); 34 lépe, 54 hůř |
| znalosti bez paměti (`nq_closed`) | 2 000 | 8,9 | 7,2 | −1,7 (−2,6 až −0,8); 34 / 68 | 10,4 | −3,2 (−4,5 až −1,9) |
| dvě fakta bez paměti (`hotpot_closed`) | 1 000 | 12,0 | 10,7 | −1,3 (−3,1 až +0,4) | 11,6 | −0,9 (−2,8 až +1,0) |
| počty, úloha sama (`gsm`) | 500 | 73,0 | 73,6 | +0,6 (−2,6 až +3,8); 36 / 33 | 79,6 | −6,0 (−9,6 až −2,4) |
| znalosti se správným odstavcem (`nq_gold`) | 2 000 | 72,0 | 77,3 | +5,3 (+3,5 až +7,1) | 69,8 | +7,4 (+5,5 až +9,5) |
| znalosti, paměť podle slov (`nq_word`) | 2 000 | 29,4 | 29,5 | +0,1 (−1,1 až +1,3) | 29,1 | +0,4 (−0,9 až +1,8) |

**Meze (řádky programu doslova jsou ve zprávě pomocné relace z 11:37 UTC; čísla sedí s mým přepočtem):**

| Mez | Výsledek | Verdikt |
|---|---|---|
| H0 platnost | neučený hrubý model dal na všech sedmi podmínkách G2 přesně čísla série G2 (rozdíl 0,0) | splněna |
| H1 hlavní: na každé ze tří hlavních podmínek nejvýš 1 bod pod dvojčetem (aspoň 42,4 / 45,3 / 78,6 %) | 46,7 / 62,5 / **75,6** | **nesplněna** (jen počty: o 3,0 bodu pod mezí) |
| H2 nic se nerozbilo: bez paměti nejvýš −2 body | −1,7 / −1,3 / +0,6 | splněna bodově (u znalostí bez paměti sahá pásmo k −2,6: nepotvrzeno) |
| H3 přesné dvojče se stejnou hromadou nejvýš 3,3 bodu nad hrubým | rameno `q17s` běží (konec kolem 13:10) | čeká |
| H4 aspoň na jedné +5 bodů a na žádné víc než 1 bod pod | +3,3 / +16,2 / −4,0 | **nesplněna** (počty) |

**Verdikt (podle „Co znamená výsledek“, zapsáno předem):** nastal případ „H1 nevyjde jen na počtech“. Hromada
na hrubém modelu s 1,7 mld. vah **funguje na znalosti z paměti a na spojení dvou faktů** a **nefunguje na
počty**: paměť postupů a krátké doučení nestačí, počty chtějí jiný díl (větší hrubý model: S3, S4).

**Co je vidět navíc (dodatečné pohledy, bez mezí):**

1. **Dvě fakta při přísném hodnocení (shoda slov; spočteno tady z uložených odpovědí a správných odpovědí sady;
   kontrola postupu: u série G2 vyšlo totéž co uložené skóre, 52,14 proti 52,15):** hrubý před doučením 42,3 →
   s hromadou **70,4** (67,8–72,9); přesné dvojče bez doučení 52,2; rozdíl +18,2 bodu (+15,3 až +21,1). Ztráta
   hrubého modelu při přísném hodnocení (v G2 9,7 bodu) po doučení zmizela. Část zisku je kratší odpověď:
   průměrně 5,0 slova před doučením, 2,2 po něm (dvojče 3,0).
2. **Proti převzatému přesnému modelu stejné velikosti vyučenému číst dodané texty (OCC, 3 441 MB, čísla G2):**
   dvě fakta 62,5 proti 59,8 % (+2,7; −0,3 až +5,8; přísně 70,4 proti 67,4), znalosti s pamětí 46,7 proti 42,4 %
   (+4,3; +2,6 až +6,1). Hrubý model s přídavkem je tedy aspoň na úrovni převzatého čtenáře při 7× menším
   vypočteném souboru. Pozor: náš přídavek se učil na učicích částech právě těchto sad, OCC ne.
3. **Paměť řešených úloh po doučení už neškodí:** doučený model s pamětí 75,6 %, bez ní 73,6 % (+2,0; −1,0 až
   +5,2; 37 / 27); před doučením −4,4 (−8,2 až −0,4). Rozdíl rozdílů +6,4 bodu (+1,4 až +11,2). Je to druhé
   nezávislé doučení se stejným obrazem jako G19t (+5,8): doučení s pamětí odstraní její škodu; že by paměť
   přidala, doloženo není.
4. **Co stojí doučení čtení:** znalosti bez paměti −1,7 bodu (34 otázek opraveno, 68 pokaženo). Do směsi patří
   i otázky bez paměti (pokyn U52).

**Co tento výsledek neříká.** (1) Megabajty jsou vypočtené. (2) Srovnání je s NEDOUČENÝM dvojčetem; cenu
hrubých vah po stejném učení řekne H3. (3) Jedno doučení, jedno losování, jedna velikost. (4) Učilo se na
učicích částech stejných sad: přenos na jiný obor změřen není. (5) Že se model naučí číst dodaný text, je
převzatý, známý jev; naše je, že to jde na modelu se třemi hodnotami váhy jedním přídavkem pro tři druhy úloh.

## 25. Archiv: půlhodinové revize a hodinová čtení zadání z noci 1. až 2. 1. 2027

Přesunuto z plánu (`README.md`, kap. 6 G) při konsolidaci 2. 1. 2027 v 08:02 UTC, beze změny textu. Jsou to
pracovní zápisy z noci; platný stav je v plánu (kap. 6, oddíl „Konsolidace“).

**G. Kam jdeme hlouběji** (stav 2. 1. 2027, 04:50 UTC; pořadí podle toho, kde může být největší úspora; podíly rozpočtu podle oponenta):

*Kontrola směru při hodinovém čtení zadání (2. 1. 2027, 04:00 UTC; předtím 03:26, 02:25 a 01:40):* běžící série míří na
hlavní cíl. Slabina, kterou čtení zadání ve 04:00 ukázalo: všechno, co teď běží, je umělý svět. K první metě
(„náš Qwen 2× až 3× lepší“) chybí číslo na skutečném textu; jde tam druhý stupeň G12 (po dobití první stroj,
pomocník má pokyn; delší zkouška v malém je ve frontě na procesoru) a po třetí vlně G18 stupeň „zákony v paměti
na skutečném textu“ (návrh se připraví z výsledku receptů). Na procesoru mají přednost běhy G18, které odpovídají
na výhrady (zákon jako postup, 10× víc zákonů, výdrž čtení); hledání zákona mezi podobnými je dlouhé a jde poslední. Od 03:25 přibyla série G18 (zákony v paměti): podle výkladu G12 je to nejpřímější cesta k menším
megabajtům na kartě, protože z vah odchází to, co v nich zabírá nejvíc. Řád může přijít ze součinu dvou věcí: malé jádro s pamětí (G1c hotová, G1d běží; cizí doklad 25× méně
vah) krát méně bitů na váhu (G12, G17; šachovnice učená od prvního kroku je po G3b zavřená). Pyramida po oborech (G14, G16) je třetí činitel a čeká na kredit.
**Revize 04:30 (rovně):** G1d ukazuje, že v tomto světě síť bez paměti síť s pamětí skoro dožene (ustálené běhy 98,5 a 98,9 % proti 99,9 %), jen za dvakrát až čtyřikrát delší učení. Sázka „paměť uvolní místo na uvažování“ tedy v této podobě slábne; co drží, je kratší učení, přepisovatelnost a hlavně megabajty: co leží v paměti, neleží ve vahách (G12: kapacita; G18: síť na 1 bit o 0,0064 MB čte fakta i zákony z paměti na 100 %). Těžiště se proto přesouvá z „paměť faktů“ na **hrubého čtenáře s pamětí faktů i zákonů** a na jeho ověření na skutečném textu.
**Revize 07:44 (půlhodinová):** (1) **Jde jistě do modelu (A, B, F):** nově převzato B21 (hrubý model se ladí na vlastních úvahách přesného modelu) a B22 (paměť vlastních vyřešených úloh); mez Z5 splněna: **znalostí desetkrát víc, síť stejná** (2 000 zákonů v paměti, čtenář na 1 bit 0,036 MB, nové zákony 100 %), tedy pokyn „zákony patří do paměti“ (U43) má druhou oporu. (2) **Slepé cesty (C, kap. 7):** beze změny od 07:19; přibude řádek G17 po 08:27 (verdikty S1 až S7). Doučení hrubého modelu na krátkých vzorových řešeních sady je zavřené jako převzatý známý jev (U42), ne jako naše měření. (3) **Slibné (D, H):** druhá vlna G19t je první pokus, kde se na skutečném modelu potká paměť postupů, hrubé váhy a samozdokonalování (nový řádek v H). (4) **Zkoumá se dál (G):** pořadí se nemění: druhá vlna G19t → G20 (hromada na skutečném modelu, po dobití) → G12b. Pátá vlna jistoty (dva svědci) doběhne asi v 08:10. (5) Předpis učení: 43 pokynů, beze změny počtu; U42 má doplněné zdroje. (6) Balíček pro oponenta, část 5, je založený.

**Hodinové čtení zadání a revize 07:19 (rovně):** cíl = řádová úspora u nejvýkonnějších modelů při stejné kvalitě napříč obory; první meta = náš Qwen 2× až 3× lepší. (1) **Co jde jistě do modelu (A, B, F):** beze změny v A a B; do F nově: *pravidla do paměti, ve vahách jen čtení* je teď podložené dvěma sériemi z opačných stran (G18 kladně, G12 záporně). (2) **Zavřeno (C, kap. 7):** nový řádek: paměť faktů jako cesta k hrubým vahám bez ztráty, když pravidla leží ve vahách (G12, s konfigurací). (3) **Slibné a nerozhodnuté (D):** učené čtení paměti postupů na skutečném modelu (G19t, rameno s pamětí běží po opravě); nový poznatek: doučení na krátkých vzorech sady škodí (73,0 → 57,4 %), proto G19u (vlastní ověřená řešení jako paměť i cíle). (4) **Kam hlouběji (G):** nejkratší cesta k první metě je teď G19u → G20 na skutečném modelu; obojí čeká na dobití kreditu; na procesoru dobíhá pátá vlna jistoty (dva svědci). (5) **Kontrola směru:** z běžících pokusů míří na hlavní cíl G19t (skutečný model); G17 dobíhá k uzavření; umělý svět (G18) dodává pravidla pro paměť a jistotu, ale číslo k metě nedá. Co se odkládá: třetí losování G12 a G17 (k metě nevedou dřív než G19u a G20).

**Revize 07:01 (půlhodinová):** (1) **Jde jistě do modelu (A, B, F):** nově převzato B20 (jistota učená ze zpětné vazby, odpor a spolehlivost zdrojů); F: čtenář paměti hlásí jistotu odvozené odpovědi (G18, čtvrtá vlna, předběžně; U26, U27). (2) **Zavřeno (C, kap. 7):** nově paměť řešených úloh jen přiložená k hotovému hrubému modelu (G19), s konfigurací; nezavřená zůstává učená podoba a větší hrubé modely. (3) **Slibné a nerozhodnuté (D):** G19t na kartě (T1, T2 dnes; T3 po dobití); pátá vlna G18 (dva svědci); klíčová dvojice G12 na 4 bity (do 07:58); G17 (do 08:27; obraz se nemění, čeká se na ustálení a potom slepá cesta s konfigurací). (4) **Kam hlouběji (G):** první hromada na skutečném modelu napříč obory („G20“: hrubý model + paměť faktů + učené čtení postupů + krátké doučení; rešerše zapsaná, návrh po prvním výsledku G19t; čeká na dobití). (5) **Kombinace (H):** přidána „jistota × zákony v paměti × hrubé váhy“. (6) Opraveny zastaralé stavy v tabulce otázek (kap. 4, řádky 3 a 4) a v záhlaví této kapitoly. Předpis učení: 41 pokynů (10 platí, 22 předběžně, 9 otevřených). Další hodinové čtení zadání v 07:30.

**Verdikt čtvrté vlny G18 06:50 (rovně):** jistota v procentech přes řetěz vyšla ve všech šesti mezích (J0 až J5), u přesné sítě i u sítě na 1 bit: 1,9 a 2,2 bodu od skutečnosti na kombinacích mimo učení. Po opravě rešerše je z toho naše jen část (daná procenta, řetěz, kombinace mimo učení, 1 bit); učení jistoty ze zpětné vazby je známé a převzaté (B20). Jde do stavby: čtenář paměti hlásí jistotu každé odvozené odpovědi (U26, U27 předběžně). Na řadě pátá vlna (dva svědci).

**Verdikt G19 06:39 (rovně):** paměť řešených úloh **jen přiložená** k hotovému hrubému modelu jeho úvahu nevrátí (V1 až V3 nesplněny u 1,7 i 4 mld. vah); zapsáno jako slepá cesta s konfigurací (kap. 7) a pokyn U41. Dvě věci, které z toho bereme dál: u většího hrubého modelu už paměť neškodí (velikost je nová otázka) a podobné ukázky jsou pro hrubý model horší než náhodné (výběr ukázek se při učení čtenáře musí měřit). Na řadě je učená podoba (G19t, předáno) a pátá vlna G18 (dva svědci pro jeden záznam; meze K0 až K5 zapsané 06:35, program hotov, zkouška v malém běží).

**Hodinové čtení zadání 06:30 (rovně):** cíl = řádová úspora u nejvýkonnějších modelů při stejné kvalitě napříč obory; první meta = náš Qwen 2× až 3× lepší než standardní. (1) Pokusy míří na cíl: G19t je první učený pokus na skutečném modelu k první metě (hrubý model 7× menší s pamětí proti přesnému), čtvrtá vlna G18 míří na „ví, co neví“ (méně vymyšlených odpovědí), G12 drží sázku na megabajty. (2) **Slabina, kterou čtení ukázalo:** G19t je jedna úloha (slovní počty); zadání chce „napříč spektrem“. **Další krok je proto první hromada na skutečném modelu** (pracovně G20): hrubý veřejný model + paměť faktů (G2: drží znalosti) + naučené čtení paměti postupů (G19t) + krátké cílené doučení (B17), změřený na všech sadách G2 proti přesnému dvojčeti; navrhne se hned po výsledku G19t a poběží po dobití. (3) Z rešerše k G19t přibyly do stavby dva převzaté díly (B18 vložení přídavku do hrubých vah beze ztráty; B19 převod přesného Qwenu na tři hodnoty doučením pro úlohu, až 10× méně paměti): podle B19 je „hrubý model stejně dobrý jako přesný na jedné úloze“ už známá věc, **nové na naší cestě je totéž napříč obory s pamětí**, a tam se má dát čas. (4) Odloženo: třetí losování G1d, další losování G17 (míří k uzavření), G12b do dobití.

**Revize 06:26 (půlhodinová):** (1) **učená podoba na skutečném modelu je připravená** (G19t: hrubý veřejný model doučený číst paměť postupů; návrh, rešerše a meze před během, zkouška v malém prošla, předáno pomocníkovi; to je přesně díra, kterou našlo čtení zadání v 05:46). (2) G19: přesný model se 4 mld. vah paměť unese a nepomáhá mu (91,2 → 90,0 %); slepá cesta „jen přiložit“ se zapíše s konfigurací, až doběhne hrubý model se 4 mld. vah. (3) G18: jistota v procentech míří pod meze u obou sítí (2,3 a 2,6 bodu mimo učení); nejmenší čtenář s 2 000 zákony 32× pod počítanou hranicí; dlouhé učení neškodí a domněnka o ochraně hrubými vahami se nepotvrdila (žádné nové tvrzení). (4) Peníze: G12 první losování prodlouženo o 1,5 h kvůli klíčové dvojici 4 bitů ve stropu (0,5 USD), G19t nejvýš 1,5 USD, rezerva 3 USD drží; G12b a třetí losování čekají na dobití. (5) Seznamy: do stavby beze změny; slibné = zákony a postupy v paměti s hrubým čtenářem (G18) a paměť × hrubé váhy (G12); k uzavření míří G17 (koeficient směru) a G19 v podobě bez učení.

**Dva verdikty 05:54 (rovně):** (1) **G1d celá: trvalé vytlačení odvozování fakty ve vahách se při šířce 64 nepotvrdilo** (hlavní mez D1 nesplněna); paměť dává rychlost a spolehlivost učení, megabajty stojí na G12 a G18. Opraveny řádky v B, D a F. (2) **G19, hrubý veřejný model s 1,7 mld. vah: paměť řešených úloh přiložená bez doučení mu uškodila** (73,0 → 68,2 %; přesný 79,6 → 78,4 %); V1 až V3 pro tuto velikost nevycházejí, série jako celek už vyjít nemůže. Podoba „jen přiložit“ se zavře s konfigurací po doměření větší dvojice; učená podoba (hrubý model doučený číst paměť postupů) je další krok na kartě.
**Hodinové čtení zadání a revize 05:46 (rovně):** cíl je řádová úspora u nejvýkonnějších modelů při stejné kvalitě; první meta „náš Qwen 2× až 3× lepší než standardní“. K té metě teď míří přímo jen G19 (veřejné modely na kartě); všechno ostatní je umělý svět a slouží jako levné síto nápadů. Co revize změnila: (1) G19, první model: **přesnému modelu paměť řešených úloh nepomáhá** (79,6 → 78,4 %); série se proto rozhodne až na hrubém modelu a její učená podoba (hrubý model doučený jako čtenář paměti postupů, „G19t“) se navrhne hned po ní, ať je připravená na dobití; (2) G1d: v druhém losování síť bez paměti s náhodnými fakty došla jen na 27,3 % (v prvním 90,4 %): dvě losování na velikost rozdílu nestačí, do posudku jde směr, ne číslo, a třetí losování je ve frontě na kartu; (3) G17: výběr ze 4 sad ustálen na −0,3 bodu proti běžné síti, po vrstvách +0,4 bodu (neustáleno): po ustálení zbylých běhů se zavře s konfigurací, karta se pro něj neprodlužuje; (4) na procesoru dostala přednost čtvrtá vlna G18 (jistota v procentech přes dva kroky, pokyny U26 a U27 čekají na pokus od 1. 1.) před zkouškou G12b v malém, která jen kontroluje chod a bez dobití stejně nemá kam pokračovat; (5) co chybí k metě nejvíc: pokus se skutečným modelem v učené podobě; stojí na kreditu (zůstatek 8,27 USD, po běžících strojích asi 1 USD nad rezervu).
**Revize 05:10 (půlhodinová):** (1) koeficient směru (G17) má první ustálený verdikt: +3,2 bodu při stejných megabajtech, mez 10 nevychází, úspora megabajtů 1,06×; po ustálení zbylých běhů půjde do slepých cest s konfigurací; (2) skládání dvou kroků přes fakta z vah je známý jev, převzato jako díl A22 a pokyn U40, nové série se na to nedělají; (3) G19 jde na kartu hned, je to jediný most ke skutečným modelům, který se vejde do zbylého kreditu; (4) předem zapsáno, jak se z běhu s 2 000 zákony přečtou megabajty (čtenář 5,6× až 32× pod spodní hranicí sítě, která by zákony držela ve vahách).

**Hodinové čtení zadání a revize 04:50 (rovně):** běžící i chystané pokusy míří na hlavní cíl; slabina trvá: všechno, co běží, je umělý svět. Most ke skutečným modelům jsou dvě připravené série, obě čekají na kredit: G12b (jazykový model na skutečném textu; zkouška v malém jde na procesoru hned po bězích s mezikroky) a nově G19 (paměť řešených postupů pro hrubý veřejný model a jeho přesné dvojče; program, meze V0 až V3 a zkouška chodu hotové). Co revize změnila: (1) zákon jako postup s odpovědí naráz je zavřený v měřené podobě (kap. 7) a z fronty vypadly jeho čtyři vedlejší běhy, protože by jen opakovaly hádání; místo nich běží podoba s psanými mezikroky; (2) u G12 se hrubá síť bez paměti začala učit také, takže o megabajtech nerozhoduje rozdíl „s pamětí proti bez paměti“ v G12, ale G18 (co leží v paměti, neleží ve vahách); (3) naučený výběr sad v G17 nepřidal nic ve třech podobách a míří k zavření, drží se jen výběr podle políčka paměti (+6 bodů).
**Nejkratší cesta k první metě („náš Qwen 2× až 3× lepší“)** vede přes druhý stupeň G12: jazykový model učený od
nuly na skutečném textu, s pamětí a hrubými vahami; program a meze jsou hotové, po dobití jde na kartu jako první.
Odloženo, protože k řádu nevede: pyramida podle velikosti složená z hotových modelů s dodatečně doučeným znamením
(G13, zavřeno v měřené podobě: 1,40× proti 1,35×) a další měření naučeného čtení paměti podobných otázek (G4t,
zavřeno pro oba studenty); z G4t se bere měřidlo pokrytí a pořadí „hned do paměti, mimo provoz do matic“, z G13
strop (malá patra by stačila na 69 % otázek) jako podklad pro pyramidu po oborech.

1. **Malé jádro s pamětí místo velké sítě.** Tři měření ukazují stejným směrem (svět pravidel, G1c,
   dvojčata na 3 a 4 kroky); příčina prokázaná není (oponent, část 2). Cizí doklad pro předpověď textu: model učený
   od začátku s pamětí má stejný výsledek s 25× méně vahami (dokument 16, A18), zisk je ale hlavně z překryvu
   s pamětí (A12); jestli paměť uvolní místo na odvozování, neměřil nikdo (díra A-2) a to je naše otázka. G1c (celá,
   tři losování): síť s pamětí odvodí 99 až 100 % při každém počtu věcí a obou šířkách; síť bez paměti od
   20 000 věcí 7 až 22 %, i čtyřikrát větší; rozdíl při 60 000 věcech 78 až 93 bodů. Sítě bez paměti nebyly ustálené,
   takže příčina (místo, nebo pomalé učení) rozhodnutá není. Rozhoduje série G1d (běží od 01:15 UTC: stejná pravidla,
   učení do ustálení, fakta podle pravidla proti náhodným; 30 % rozpočtu), potom osa „přesnost vah × paměť“
   (G12; 25 %; dvě losování na kartě) a vlastní jazykový model učený od nuly s pamětí (druhý stupeň G12: program
   `memtext.py` a meze L0 až L6 zapsané; návrh opraven před prvním během tak, aby paměť držela fakta o zkoušeném
   článku a obě podoby četly stejný vlastní text; čeká na kredit). Cizí doklad, proč to může vyjít
   (dokument 16, B16): převod hotového modelu na tři hodnoty váhy bere jako první odborná fakta (43,8 → 26,2 %),
   dovednosti se drží na 77 až 96 %; jestli fakta vrátí paměť, neměřil nikdo. Průběžně z G1d (první blok, jedno
   losování): nic k zapamatování 99,1 %, 2 000 věcí 95,8 %, 5 000 věcí 56,6 až 85,9 %, 10 000 věcí 24,4 %, s pamětí 99,4 %;
   všechny křivky ještě rostou. Uložení faktů do vah hotové sítě jí odvozování přemazalo (99,4 → 6,0 %).
   Druhý blok a druhé losování (03:00 UTC): sítě bez paměti dál rostou (2 000 věcí 97,8 %, polovina náhodně 95,4 %;
   s pamětí 99,9 %); zatím to ukazuje na pomalejší učení, ne na trvalou mez. **První hrubé sítě s pamětí (G12):
   4 bity 62,8 %, 2 bity 39,4 %, 1 bit 20,0 % proti 98,5 % u přesné, po prvním bloku; stejně hrubá síť bez paměti
   (4 bity) 16,4 %.** Výklad po přepočtu (03:15 UTC, opravuje první čtení): pravidla tohoto světa jsou skryté
   tabulky (204 800 bitů), které musí ležet ve vahách; fakta mají jen 40 000 bitů. Hrubá síť je 4× až 11× menší
   soubor a udrží úměrně méně pravidel (15 / 35 / 60 %); na megabajt je stejně dobrá nebo lepší než přesná.
   Jde o kapacitu, ne o to, že úvaha potřebuje přesné váhy (stejně vyšla šachovnice v G3a: +2,3 bodu při stejných
   megabajtech). **Důsledek a nový směr: megabajty ušetří to, co se z vah vystěhuje, tedy i zákony. Série G18
   (zákony v paměti, majitelova druhá vrstva paměti) běží od 03:25 UTC na procesoru; meze Z0 až Z4 v deníku 15,
   kap. 21. První dvě sítě (03:46 UTC): síť na 1 bit šířky 16, soubor 0,0064 MB (57× menší než přesná síť se
   zákony ve vahách), odvodí 100 %, nový i přepsaný zákon 100 %, dva kroky 99,7 %, výpočet na otázku 0,43×.
   Výhrada: pravidla jsou tabulky, adresu zákona dává paměť; druhá vlna zkouší 10× víc zákonů a hledání zákona
   mezi podobnými, třetí vlna zákon jako recept ze známých úkonů (meze Z5 až Z11 zapsané před během), další
   stupeň je skutečný text.** G1d, třetí blok: síť bez paměti se při 2 000 věcech ustálila na 98,9 % (s pamětí
   99,9 %), při 5 000 věcech má 88,8 % a roste: pomalejší učení, ne trvalá mez. Čtvrtý blok (04:22 UTC): polovina
   náhodných faktů ustálena na 98,5 %, 5 000 věcí 93,9 % (po čtyřech blocích neustáleno), 10 000 věcí 85,2 % a roste.
   Oprava pravidla ustálení (04:15): běh na úrovni hádání se nepočítá jako ustálený (druhé losování, 10 000 faktů:
   7,0 % po 96 milionech otázek; pokračuje). Pozorování: každý nový blok síť nejdřív shodí o 30 až 37 bodů (nový
   rozjezd rychlosti učení), takže část „pomalého učení“ je daň za restarty (U29). **G18, první vlna celá (04:24):
   meze Z0 až Z3 vychází, Z4 u sítě na 1 bit ano; sítě na 1 bit šířky 16, 32, 64 čtou i nové zákony na 100 %
   v každém měření, přesné sítě na nových zákonech kolísají (84 a 60 %).**
2. **Pyramida s naučeným „vím / nevím“.** Strop je u velkého modelu 7,6× až 11×; vybraná dvojice neučených
   modelů dává 1,5×. G13 (15 % rozpočtu, celá): doučení „vím / nevím“ do hotových modelů
   dalo jen 1,40× místo 1,35× (strop 7,3× až 8,0×); kvalitu nezhoršilo; víc pater škodí (dvě 1,26×, všech pět pod 1×);
   úspora roste s vrcholem (1,03× → 1,35×) a je hlavně v lehkých oborech (nejlehčí pětina 2,06×, nejtěžší 1,07×). Ani paměť minulých výsledků
   (podle oboru, podle podobných otázek) nad prostou jistotu nic nepřidala (1,35×), a cizí práce z roku 2026 říkají totéž
   (dokument 16, E18). **Hlavní váha pyramidy se proto přesouvá na pyramidu po
   oborech** (G14, G16): díly se vybírají podle tématu, ne podle toho, jestli síť zná svou chybu, a to se naučit dá. Pyramida
   podle velikosti zůstává doplňkem (1,35× až 1,5×; ani potvrzení odpovědi pamětí podobných otázek znamení nedalo, E-20), dokud se nenajde jiný zdroj znamení (patra učená společně od začátku;
   ověření odpovědi mimo síť: paměť faktů s jistotou, výpočet; G7b). K tomu pyramida paměti (G15).
3. **Šachovnice: už jen jako převod hotové sítě a uvnitř dílů pyramidy** (G16). Série G3b skončila (2. 1. 2027,
   03:58 UTC): součet políček učený od prvního kroku neškáluje (22,0 / 34,9 / 32,1 / 11,3 % pro 2 / 4 / 6 / 8
   políček), zapnutí tabulky v polovině učení shodí hotovou síť z 87 % na 28 % (konec 30,7 % u 4 políček, 51,3 %
   ve třech čtvrtinách u 8 políček) a známý postup „doučit, převést, doučit“ má při stejných megabajtech 90,6 %.
   Učení s tabulkou od prvního kroku i od poloviny je proto v měřené konfiguraci zavřené (kap. 7). Měřidlo
   zaplnění funguje (plná tabulka 96,9 %, volná 16 až 38 %) a zůstává jako signál růstu. Do jádra
   jdou převzaté hrubé váhy. K tomu **váha s více hodnotami podle dotazu a
   koeficient směru** (G17): původní myšlenka majitele, kdysi zkoušená jen v maličkém. První vlna běží od 01:28 UTC
   (koeficient vybíraný každou vrstvou, první vrstvou, nebo buňkou paměti; meze S1 až S7). První číslo (první blok,
   neustáleno): výběr podle políčka paměti 74,3 % proti 69,1 % u běžné sítě stejné šířky za 7 % megabajtů navíc;
   při stejných megabajtech asi +2 body (mez +10). Rozhodne ustálení a běhy s naučeným výběrem.
4. **Učení z provozu:** do paměti, nebo do vah. G4t (celá, dva studenti; čísla prvního): provoz 10 000 odpovědí většího modelu zvedne
   studenta z 10,5 na 15,0 % a z 20,8 na 30,7 % (větší model 27,8 a 53,6 %); paměť je o 1,45 a 3,35 bodu nad vahami,
   žádná z mezí T1 až T5 nevyšla na obou proudech. Důvod je **malé pokrytí**, ne slabé čtení: paměť odpověď
   obsahovala jen u 9 až 13 % otázek; tam zvedla oba studenty z 34 až 41 % na 71 až 80 % (váhy na 59 až 70 %), jinde nic.
   Další krok: systém si sám měří pokrytí; paměť se předvyplní z ověřených odstavců (PAQ, převzato); učí se výběr
   záznamu (U31); měřit provoz s opakujícími se úlohami. Žebřík „dohledat, zeptat se, až pak nevím“ (G7b).
5. **Skládání kroků:** úlohy na víc kroků potřebují několikrát delší učení; do předpisu už zapsáno (U16, U29).
6. **Součet celé stavby** (G6), až budou díly změřené.

### Seznamy A až D z revize 1. 1. 2027 večer (poslední znění před konsolidací)

Přesunuto z plánu (`README.md`, kap. 6) 2. 1. 2027 v 08:19 UTC, beze změny textu. Platný stav je v plánu (kap. 6,
oddíl Konsolidace) a v [dokumentu 18](18-soupis-pokusu-a-rozhodnuti.md).

### Revize 1. 1. 2027 večer: co jde do modelu (na žádost majitele, po první oponentuře)

**A. Jisté, převzaté ze světa. Staví se rovnou** (kapitola 5b, vrstvy 1 až 8; čísla jsou ověřená jinými):

| Díl | Co dává |
|---|---|
| hotový velký model ve 4 bitech na váhu | paměť 3,5 až 4× menší při asi 99 % kvality |
| směs odborníků (počítá se jen část sítě) | výpočet 3 až 5× menší |
| obsluha: společné zpracování dotazů, schovaný začátek zadání, psaní napřed | 2 až 4× víc odpovědí za stejný čas beze ztráty |
| znalosti v paměti s vyhledávačem; nová fakta do paměti, ne do vah | dohledání 87,5 % správně proti 50 až 59 % po doučení do vah |
| model učený číst dodané záznamy, říct „nevím“ a poznat záznam, který se nehodí | malý model dorovná 2 až 6× větší |
| paměť zkušeností a postupů od silnějšího učitele; převod do vah jen s pojistkami | +4,5 až +18,8 bodu bez změny vah |
| menší model jako vložená část většího, učené společně | každá velikost do 0,5 bodu od modelu učeného zvlášť |
| po zhrubení vah krátké cílené doučení na chybách hrubého modelu (přidáno 2. 1. 2027, B17) | vrátí matematickou úvahu 4bitového modelu na úroveň přesného (332 příkladů, minuty) |
| doučený přídavek se po doučení vloží do hrubých vah beze ztráty (přidáno 2. 1. 2027, B18) | žádné megabajty ani výpočet navíc po doučení; zkoušeno na Llamě 3 a Qwenu 2.5 |
| převod hotového přesného Qwenu na tři hodnoty váhy doučením pro úlohu (přidáno 2. 1. 2027, B19) | srovnatelný s přesným modelem, až 10× méně paměti, 2,65× rychlejší na procesoru; jen pro konkrétní úlohy |
| knihovna pravidel v paměti, kterou si systém sbírá a ověřuje sám (přidáno 2. 1. 2027, A21) | +10 až 30 bodů u úloh na vztahy a počty; pravidla přenosná mezi modely |
| fakta, přes která vede úvaha ve více krocích, se podávají z paměti do zadání, ne z vah (přidáno 2. 1. 2027, A22) | úvaha přes dvě fakta z vah bez psaných mezikroků selhává (úroveň hádání), ze zadání funguje; naše sítě: 17 ze 17 s fakty ve vahách u hádání |

**B. Naše měření, která vyšla. Jdou do předpisu učení** (předběžně; oponent je prošel v části 1 a 2, jeho výhrady z části 2 jsou u řádků a v deníku 15, kap. 19):

| Co | Číslo | Pokyn | Oponent |
|---|---|---|---|
| síť se učí s pamětí před sebou | umělý svět 80 % proti 32 až 37 % bez paměti; svět pravidel 94 až 100 % proti 6 až 19 %; Qwen2.5 se 3 mld. vah 31,6 → 57 až 58 % | U1 | drží |
| při učení se paměť občas záměrně ruší: síť pak ví, kdy neví | chyb mezi odpověďmi 2,5 % místo 4,6 %; jistota sedí do 4,8 bodu místo 11 až 14. Doměřeno na třech pořadích učení při stejném podílu zodpovězených otázek: při 60 až 75 % zodpovězených 0,7 až 2,0 % chyb proti 1,7 až 2,9 %; od 85 % výš bez rozdílu | U2 | drží tam, kde síť smí část otázek odmítnout |
| vrstvy jistoty u záznamu | ověřenému záznamu model uvěří v 93 % případů (kontrola 45 %); vlastní znalost proti mylné domněnce udrží v 81 % (kontrola 60 %). Správných odpovědí při hlídaných chybách nepřibylo (30,7 proti 29,5 %): pojistka důvěry, ne zdroj přesnosti | U4, U26 | série G1 hotová: meze G2 až G5 ano, G1 ne |
| paměť roste z dodaných oprav, ne z pouhých verdiktů | 48 → 94 % s opravami, 48 → 65 % jen s verdikty. Na třech pořadích učení: 56 → 96 % s opravami, bez oprav beze změny | U7 | drží, doměřeno |
| strop jistoty 97 % | po změně světa mylných záznamů 2,7 % místo 10,4 %. Na třech pořadích: mylných „pravděpodobných“ záznamů 4× až 15× méně (2,8 proti 10,7 %; s opravami 0,2 proti 1,7 %); správných odpovědí sám nepřidá | U6 | drží, doměřeno |
| síť není hlídač paměti; chybné záznamy třídí paměť a zapisovatel | mylné domněnce síť uvěří vždy | U5 | drží |
| paměť nenahradí příliš malou síť | šířka 24: 34 %; šířka 64: 94 až 97 % | U15 | drží |
| model učený s fakty v paměti se skládání faktů učí rychleji a u delších řetězů končí výš (dva veřejné modely s 382 mil. vah) | tři kroky: 57,6 proti 45,0 % během učení; čtyři kroky: 73,9 proti 62,4 % i na konci učení; náskok roste s délkou řetězu (2 / 3 / 4 kroky: 0 / +6 / +11 bodů), ve všech pěti opakováních | U1 | čeká na oponenta (část 2) |
| čím víc faktů síť drží ve vahách, tím hůř se při stejném rozpočtu učení naučí odvozovat (série G1c, šířka 64, tři losování) | síť bez paměti při 2 000 / 5 000 / 10 000 věcech odvodí 96 až 99 / 48 až 59 / 12 až 19 %, i když fakta zná na 99,8 až 100 %; síť s pamětí 99,3 až 99,9 % při 20 000 i 60 000 věcech | U1, U15 | **opraveno po G1d (05:54, dvě losování celá): platí jen při stejném rozpočtu učení, trvalá mez místa se nepotvrdila.** Síť bez paměti s 10 000 fakty došla po 192 mil. otázek na 90,4 % a 27,3 % a roste (s pamětí 99,9 a 99,8 % po 96 mil.); hlavní mez D1 nesplněna. Paměť tu dává rychlost a spolehlivost učení (aspoň 2×), megabajty ne; ty stojí na G12 a G18 |
| hrubé váhy s pamětí drží znalosti, ale počty a úvaha padají (dvě velikosti veřejných modelů, nic naše) | soubor 7,5× menší: znalosti s pamětí 42,9 proti 43,4 % (1,7 mld. vah) a 46,5 proti 47,7 % (4 mld.); slovní úlohy 73,0 proti 79,6 % a 84,2 proti 91,2 %. Hrubý model se 4 mld. vah (1,07 GB) je ve všem nad přesným s 1,7 mld. (3,4 GB) | U12 | série G2 hotová (8 modelů z 9; největší hrubý model se pouští znovu) |
| pyramida se třemi úrovněmi a prostým prahem | výpočet 1,8× menší při ztrátě 0,65 bodu | U18, U24 | opraveno po oponentuře |
| paměť odpovědí většího modelu zvedá malý, ale větší model nenahradí | oba proudy otázek, neupravené modely; hlavní student (hrubý, 4 mld. vah): otázky z vyhledávače 13,2 → 19,6 % (větší model sám 27,8 %), kvízové otázky 24,6 → 41,8 % (větší 53,6 %). Růst je z dodaných odpovědí, ne z verdiktů (+6,3 proti +0,9; +17,2 proti +5,0). Bezpečně si student vezme jen část provozu a jen s potvrzenými záznamy (kvíz: 26,2 % otázek beze ztráty) | U7, U19, U31 | série G4 hotová na obou proudech: S2 a S4 ano, S1, S3, S5 ne |

**C. Do modelu nejde** (zavřeno v uvedené podobě, kapitola 7): cokoli přidané na hotový model bez učení (tabulka
hodnot, výběr neuronů, text vložený do zkoušky s možnostmi); naučená hlavička pro předání (prostý práh je stejně
dobrý nebo lepší); přepínání mezi samostatnými modely (nejvýš 31,7 % úspory); doučování faktů do vah; růst jen z
verdiktů; dvě stejné sítě vedle sebe; paměť otázek a odpovědí u hotových modelů jako náhrada většího modelu
(zvedá, nenahradí; učený tvar v sérii G4t říká totéž); **pyramida podle velikosti složená z hotových modelů, se znamením „vím / nevím“ doučeným dodatečně** (G13: 1,40× proti 1,35× při stropu 7× až 8×, víc pater škodí; zavřená je jen tato podoba: hotové modely Qwen1.5 s 0,5 až 14 mld. vah, otázky s výběrem ze čtyř možností, jeden práh pro všechny obory); **šachovnice s jednou položkou tabulky na skupinu vah jako kandidát na velký přínos** (zavřená je jen měřená
konfigurace: tabulka 256 položek, 2 bity na váhu, šířka 96, 32 milionů otázek, jedno losování; při stejných
megabajtech +2,3 bodu proti přesné síti, mez byla 15; známé tři hodnoty váhy jsou na megabajt lepší); **váha jako
součet 2 až 20 políček tabulky učená se sítí od prvního kroku nebo zapnutá v polovině učení** (G3b, 2. 1. 2027:
22 / 35 / 32 / 11 % proti 91 % u známého postupu „doučit, převést, doučit“; šířka 96, jedno losování, neustáleno;
do stavby jde součet políček jen jako převod hotové sítě, kap. 7).

**Znovu otevřeno (1. 1. 2027 večer):** pyramida na paměti. Zavřená byla zkouškou bez učené sítě (kola R12 až
R16); naučenou podobu měří série G15. A váha s více hodnotami podle dotazu s koeficientem směru: zavřená byla
na sítích do 5 milionů vah učených minuty (kola R01 až R09); podobu učenou do hloubky měří série G17.

**D. Nerozhodnuto. Rozhodne pokus:**

| Otázka | Proč na ní záleží | Kdo rozhodne |
|---|---|---|
| Uvolní paměť síti místo na uvažování? | hlavní sázka: malé jádro s pamětí místo velké sítě | série G1c (**celá: tři losování, 114 běhů, 2. 1. 2027 01:51 UTC**) a G1d (běží od 01:15, meze D0 až D5). Při stejném rozpočtu učení ano (viz B). Čtyřikrát větší síť bez paměti: od 20 000 věcí výš odvodí jen 7 až 22 % (při 60 000 věcech 19,5 / 7,1 / 21,6 %), i když fakta zná. Síť s pamětí odvodí 99 až 100 % ve všech 18 bězích a 95 % dosáhne zhruba v polovině učení bez ohledu na počet věcí. Mez C1 číselně vyšla ve všech třech losováních (rozdíl 78 až 93 bodů), C6 ve všech třech; formální verdikt nemá žádná z mezí C1 až C3, protože ustálených bylo jen 10 z 36 běhů bez paměti. Jestli je to trvalé, rozhodne G1d: stejná pravidla, učení do ustálení, fakta podle pravidla proti náhodným, obrácené pořadí. **G1d průběžně (třetí blok, 144 mil. otázek, losování 0): při 2 000 věcech se síť bez paměti ustálila na 98,9 % (s pamětí 99,9 %), polovina náhodných faktů 97,5 %, 5 000 věcí 88,8 % a roste. Ukazuje to na pomalejší učení (síť s pamětí má 99,4 % po třetině učení), ne na trvalou mez; meze D0 až D5 až po ustálení všech běhů.** **Stav 04:30:** losování 0 po čtyřech blocích: ustálené běhy bez paměti 98,5 až 98,9 % proti 99,9 % s pamětí; 5 000 věcí 93,9 % a 10 000 věcí 85,2 % ještě rostou. Směr: pomalejší učení, ne trvalá mez; verdikty D0 až D5 až po ustálení a druhém losování. **Stav 04:50:** 10 000 věcí po čtvrtém bloku 90,4 % (neustáleno, strop bloků); druhé losování: 2 000 věcí ustáleno 98,5 %, polovina náhodně 92,2 %, 5 000 věcí 89,7 % (rostou). **Losování 0 celé (04:52, stroj smazán).** **Pohled bez meze (04:54): dva kroky za sebou.** Žádná síť s náhodnými fakty ve vahách nezačala skládat dva kroky (17 běhů ze 17 u hádání, 5,8 až 9,1 %; devět z nich dělá jeden krok na 90 až 99 %); síť s pamětí: přesná 86 a 49 % v losování 0, ale 16 a 9 % v losování 1, na 4 bity 43 a 40 %; síť, která nemá co držet, 59 a 94 %. Sázka tedy v jednom kroku slábne, ve dvou krocích ji čísla podporují. Rešerše (05:06): jev je známý („prokletí dvou kroků“), přebíráme ho jako díl A22 a pokyn U40, znovu se neměří; nové u nás jsou megabajty a hrubé váhy **VERDIKT G1d (05:54; obě losování celá, 30 běhů z 30, před oponentem): D0 splněna; hlavní mez D1 nesplněna (rozdíl „nic k zapamatování“ proti „10 000 náhodných faktů“ 9,3 bodu v jednom losování, 72,5 ve druhém; oba běhy neustálené a rostou); D2 nesplněna; D3 a D5 nesplněny jako obecné tvrzení; D4: pokles po uložení faktů 93 až 94 bodů (známé zapomínání), návrat při společném učení na 94,0 a 87,4 % a roste. Odpověď na otázku: při této velikosti paměť místo ve vahách neuvolňuje, zrychluje a zpevňuje učení odvozování. Sázka „malé jádro s pamětí“ se dál opírá o G12 (hrubé váhy jdou jen s pamětí: při 4 bitech 86,7 proti 51,4 %) a G18 (zákony v paměti), ne o G1c.** |
| Mohou z vah do paměti odejít i zákony (pravidla, postupy)? | podle výkladu G12 zabírají pravidla ve vahách 5× víc než fakta; co ve vahách není, neplatí se megabajty na kartě a jde to přepsat bez učení | série G18 (procesor; meze Z0 až Z11 v deníku 15, kap. 21). **První vlna (5 sítí, jedno losování; meze Z0 až Z3 vychází, Z4 u sítě na 1 bit ano, u přesné těsně ne):** sítě na 1 bit šířky 16 / 32 / 64 (0,0064 / 0,0141 / 0,0363 MB) odvodí 100 %, nový i přepsaný zákon 100 %, dva kroky 99,7 až 100 %; přesné sítě totéž, jen dva kroky na nových zákonech kolísají (šířka 64: 84,4 %, šířka 16: 60,2 %). **Kontrola bez zákonů v paměti (04:43):** táž síť na 1 bit šířky 64 odvodí jen 12,9 %, nový zákon 6,4 % (hádání 6,25 %): rozdíl dělá paměť zákonů. **Zákon jako postup ze tří známých úkonů, odpověď jedním kouskem (třetí vlna, 04:46): nevyšlo, Z8 a Z10 nesplněny:** přesná síť i síť na 1 bit zůstaly po 4 mil. otázek na úrovni hádání (6,7 a 6,5 %); zavřeno v konfiguraci 3 vrstvy, šířka 64, 4 mil. otázek, bez mezikroků (kap. 7). Podle předem zapsaného pravidla následoval dodatek: síť píše mezikroky (převzatý postup; meze Z13 až Z16 zapsané 04:42 před během). **Dodatek s psanými mezikroky (05:22): vyšlo, Z13 až Z16 splněny.** Přesná síť i síť na 1 bit šířky 64 (0,3725 a 0,0339 MB) mají 100 % ve všem: odvození, zákon, který v učení nebyl (400 receptů, které síť nikdy neviděla), přepsaný zákon (podle starého 0 %) i dva kroky; bez receptu v paměti 6,1 % (hádání). Síť na 1 bit potřebuje asi 4× víc otázek (100 % po 2 mil.), soubor má 11× menší. Zákony jako postupy stojí v paměti 0,003 MB (2 000 receptů), jako tabulky 0,256 MB (85× víc); otázka na dva kroky má 24 kousků místo 44 (1,9× méně výpočtu než tabulky). Jedno losování, umělý svět, před oponentem. Běží dál: dlouhé učení, 10× víc zákonů, nejmenší vykonavatel, hledání zákona mezi podobnými. Další stupeň: skutečné modely (G19 na kartě) a recept, který volá jiný recept. **Čtvrtá vlna (meze J0 až J5 zapsané 05:32, běhy `j64x`, `j64b` od 05:44):** každý záznam nese jistotu v procentech (100 až 30 %) a bývá podle ní opravdu špatně; síť po odpovědi sama hlásí, jak jí věří, a učí se to jen ze zpětné vazby „vyšlo / nevyšlo“; zkouší se i kombinace jistot, které v učení nebyly (pokyny U26 a U27) **Doplněno 06:26:** (a) čtvrtá vlna v polovině učení: hlášená jistota se od skutečnosti liší na kombinacích značek mimo učení o 2,3 bodu (přesná síť) a 2,6 bodu (1 bit); meze 8 a 4,75, součin značek 4,4; obě sítě se drží záznamů ve 100 %; verdikt až z konce. (b) Nejmenší čtenář `k16` (1 bit, 0,0064 MB) s 2 000 zákony v paměti: nový zákon 98,7 %, dva kroky na nových zákonech 95,9 % = 32× pod nejmenším možným souborem sítě, která by zákony měla ve vahách (počítání). (c) Dlouhé učení (16 mil. otázek) čtení neubralo u přesné sítě ani u sítě na 1 bit; domněnka „hrubé váhy drží síť u čtení“ se nepotvrdila (přesná síť nespadla), nové tvrzení z toho není. **Čtvrtá vlna CELÁ 06:50 (jistota v procentech; meze J0 až J5 všechny splněny):** síť po odpovědi hlásí jistotu, která se od skutečnosti liší o 1,9 bodu (přesná síť) a 2,2 bodu (1 bit, 0,0344 MB) i u kombinací procent mimo učení; prostý součin procent 4,4 bodu, nejmenší procento 9,5, průměr 30,9. **Pátá vlna běží** (dva svědci pro jeden záznam: souhlas má jistotu zvednout, odpor snížit; meze K0 až K5 zapsané 06:35 před během). |
| Vrátí paměť postupů hrubému modelu úvahu bez doučení? | G2: hrubé váhy s pamětí drží znalosti, ale počty a úvaha padají (73,0 proti 79,6 %); kdyby je vrátila paměť řešených postupů, jde hrubý model s pamětí faktů a zákonů do jádra bez ztráty | převzato: vrátí je krátké cílené doučení (B17, staví se rovnou); paměť postupů neměřil nikdo (díra E-23): série G19 **běží na kartě od 05:15** (meze V0 až V3 zapsané předem). Průběžně (05:44): přesný model s 1,7 mld. vah: úloha sama 79,6 %, čtyři náhodné řešené úlohy 79,6 %, čtyři nejpodobnější z paměti 78,4 % (přesnému modelu paměť postupů nepomáhá, mění jen, které úlohy vyjdou: 48 pokazí, 42 přidá); hrubý model sám 73,0 % (obojí sedí s G2). **Hrubý model s pamětí (05:55): 72,4 % s náhodnými a 68,2 % s nejpodobnějšími řešenými úlohami: paměť mu uškodila (−4,8 bodu; 67 úloh pokazil, 43 přidal).** V1 až V3 pro velikost 1,7 mld. vah nevycházejí, série jako celek už vyjít nemůže; větší dvojice se doměřuje kvůli zápisu slepé cesty s konfigurací. Podoba „jen přiložit k hotovému hrubému modelu“ nefunguje; učená podoba (hrubý model doučený číst paměť postupů, „G19t“) se navrhuje **Doplněno 06:26:** přesný model se 4 mld. vah: sám 91,2 %, s pamětí 90,0 % (unese, nepomáhá). **Učená podoba G19t je navržená (meze T0 až T3 zapsané 05:59 před během), vyzkoušená v malém a předaná ke spuštění** (06:24; hrubý model 457 MB + doučený přídavek asi 35 MB čte paměť řešených úloh; hlavní mez aspoň 78,6 % proti 79,6 % přesného modelu s 3 441 MB; nejvýš 1,5 USD, spustí se po smazání stroje G19). **KONEČNÝ VERDIKT 06:38: ne.** Hrubý model se 4 mld. vah: sám 84,2 %, s náhodnými ukázkami 86,8 %, s nejpodobnějšími 85,6 % (přesný 91,2 / 90,4 / 90,0). V1, V2 i V3 nesplněny u obou velikostí. U 1,7 mld. vah paměť škodí, u 4 mld. mírně pomáhá (na hraně šumu) a ztrátu proti přesnému zmenší ze 7,0 na 4,4 bodu, ne na polovinu. Podobné ukázky jsou pro hrubý model horší než náhodné. Zavřeno v této konfiguraci (kap. 7); učená podoba běží jako G19t. Stav 07:01: G19t na kartě od 06:37, první výsledek ramene s pamětí asi 08:00.. **G19t 07:19:** rameno bez paměti (hrubý model doučený na vzorových řešeních sady): 73,0 → **57,4 %** po prvním kole (zhoršení o 15,6 bodu: model se naučil psát krátce jako vzor a přestal si úlohu rozepisovat); rameno s pamětí spadlo na nedostatek paměti karty (chyba v mé pojistce, opraveno, běží znovu). Důsledek: záznamy paměti postupů i cíle doučení mají být **vlastní ověřená řešení modelu**, ne krátké vzory sady (G19u) **07:44:** rameno bez paměti učené podoby je celé: doučení na vzorových řešeních sady hrubý model zhoršilo (73,0 → 61,2 %; známý jev, převzato jako B21). **Druhá vlna G19t** (paměť i cíle = vlastní ověřená řešení přesného dvojčete; meze W0 až W4) je připravená a poběží asi od 08:30. |
| Kolik bitů na váhu stačí, když fakta drží paměť? | každý bit dolů je přímá úspora paměti; podle oponenta hlavní osa | série G12 (váhy na 16, 4, 2, 1 bit učené od začátku, s pamětí a bez ní; meze Q0 až Q4): dvě losování běží (od 01:28 a 01:52 UTC). Průběžně, 5 000 věcí: hrubá síť bez paměti udrží fakta na 52 % (1 bit), 90 % (2 bity), 99 % (4 bity), s pamětí je čte na 100 %; přesná síť s pamětí ustálená na 99,5 %, přesná bez paměti 13 → 72 → 85 → 91 % po čtyřech blocích (neustáleno). **Hrubé sítě s pamětí po prvním bloku (03:00 UTC, neustáleno): 4 bity 62,8 %, 2 bity 39,4 %, 1 bit 20,0 %; hrubá síť bez paměti (4 bity) 16,4 %.** Výklad: pravidla světa jsou tabulky ve vahách (204 800 bitů) a hrubá síť jich udrží tolik, kolik odpovídá jejím megabajtům (15 / 35 / 60 %); kapacita, ne neschopnost úvahy. Další krok je série G18 (zákony v paměti). **Stav 04:50 (druhý blok):** s pamětí 4 bity 72,2 %, 2 bity ustáleno 40,0 %, 1 bit 22,5 %; **bez paměti se síť na 4 bity rozběhla (16,4 → 44,3 %, roste)**, náskok paměti při stejných megabajtech je teď 28 bodů a může se dál zmenšit (stejný vzor jako u přesných sítí: bez paměti pomaleji). Druhý stupeň (jazykový model na skutečném textu, G12b) má program a meze L0 až L6 v deníku 15, kap. 20; čeká na kredit; zkouška v malém je ve frontě na procesoru. **Verdikt 07:19 (losování 0 celé, losování 1 neúplné a ve shodě; deník kap. 20):** Q0 splněno; **Q1 nesplněno** (síť s pamětí ztrácí při 4 bitech 12,2 bodu, při 2 bitech 59,5, při 1 bitu 76,5 proti své přesné podobě); Q2 nesplněno (poměr souborů 1×); Q3 na hraně (9,1 proti mezi 10, nerozhodnuto); Q4 nesplněno. **Kladně (bez meze):** při stejných 0,10 MB odvodí síť s pamětí 87,3 % proti 55,8 % a dva kroky složí 71,2 proti 7,6 %; fakta drží paměť při každé hrubosti (100 %). Poučení se sérií G18 dohromady: hrubé váhy stačí tam, kde síť jen čte (pravidla v paměti: 1 bit, 100 %), berou body tam, kde musí pravidla držet sama |
| Váha s více hodnotami podle dotazu: koeficient směru; nastavení vah podle rozsvícené oblasti paměti | majitel: stejný počet uložených vah, víc účinných hodnot; u velkého modelu stojí sada pod setinu procenta souboru | série G17: první vlna připravená (meze S1 až S7). Zkouška na kartě 2. 1. 2027 v 00:59 spadla na chybě v kódu (počítání na procesoru místo na kartě), opraveno (commit 4a4bc6ea); losování 0 je na kartě znovu od 01:28 UTC (stroj `adn-g17w0`, pojistka 08:27). **První síť s koeficientem směru (02:39 UTC, první blok, neustáleno):** sadu vybírá políčko paměti; odvodí 74,3 % proti 69,1 % u běžné sítě stejné šířky (+5,2 bodu za 7 % megabajtů a 0,9 % výpočtu navíc), dva kroky 41,2 proti 34,0 %; při stejných megabajtech je náskok zatím asi 2 body (mez S4 chce 10). Naučený výběr sady (03:00 UTC): +0,6 a +1,4 bodu, sady obory nenašly (31 až 34 %): potíž je zatím ve výběru, ne v koeficientu. Do modelu zatím nejde nic; rozhodne ustálení. **Stav 04:50:** běžná síť šířky 32 ustálena na 73,5 %; výběr podle políčka paměti 79,7 % po druhém bloku (+6,2 bodu za 7 % megabajtů navíc, při stejných megabajtech asi +3,5; mez S4 chce 10); naučený výběr sad ve třech podobách (4 sady po vrstvách, 4 a 16 sad v první vrstvě) 73,2 až 73,4 %, tedy nic navíc: míří k zavření po ustálení. **Průběžný verdikt losování 0 (04:54): výběr podle políčka paměti je ustálený na 80,0 % (0,1184 MB); křivka běžných sítí dává při stejných megabajtech 76,8 %, tedy +3,2 bodu (mez S4 chce 10): nevychází; úspora megabajtů 1,06× (mez S2 chce 1,5×).** Koeficient směru tu megabajty řádově nešetří; malý kladný přínos (pár bodů skoro zadarmo) má jen se sadou určenou pamětí |
| Šachovnice učená se sítí | majitelova podoba hrubých vah | série G3a, losování 0 (19 velkých běhů, série uzavřena a stroj smazán 2. 1. 2027 v 02:00 UTC). Podoba s jednou položkou: meze K1, K2 a K3 při 32 milionech otázek nevyšly (šířka 128 odvodí 62,5 %, mez 95 %; viz kap. 7), ale síť se na konci ještě učila. **Mez K5 vyšla: jedna společná tabulka pro celou síť stačí** (30,1 a 46,3 % proti 30,8 a 41,5 % u vlastních tabulek; soubor o 18 až 30 % menší). K6 nevyšla (součet dvou položek: 21,8 a 37,1 % proti 30,1 a 46,3 % u jedné položky). Známé tři hodnoty váhy jsou na megabajt lepší (65,5 % při 0,148 MB proti 62,5 % při 0,185 MB). K4 se přečíst nedá, malý svět (K7) se nepouští, otázku přebírá G12. O majitelově podobě (součet více políček) rozhoduje G3b |
| Kolik políček tabulky sčítat do váhy (2 až 20) | majitel: klíčová osa škálování šachovnice | **rozhodnuto pro učení od prvního kroku a od poloviny učení: nevychází** (série G3b skončila 2. 1. 2027 v 03:58 UTC; jedno losování, neustáleno, čeká na oponenta; přesná konfigurace v kap. 7). Součet 2 / 4 / 6 / 8 políček odvodí 22,0 / 34,9 / 32,1 / 11,3 %, delší součty 15 až 16 %; známý postup „doučit přesnou síť, převést, doučit“ má při stejných megabajtech 90,6 % (4 bity) a 53,3 % a roste (2 bity). **Otevřené zůstává:** převod hotové sítě právě na součet políček (u velkých modelů převzato, B14; v našem světě neměřeno) a šachovnice uvnitř dílů pyramidy (G16), obojí cestou „nejdřív doučit, potom převést“ |
| Šachovnice uvnitř dílů pyramidy | majitel: i když šachovnice sama megabajty nešetří, v pyramidě může dát víc dílů za stejné megabajty | série G16 (návrh; po G3b, G13, G14) |
| Pyramida paměti v naučené podobě; stejné pravidlo růstu pro paměť i síť | stará zkouška byla bez učení | série G15 (návrh) |
| Růst pyramidy podle zaplnění dílů | bez něj se nové učení přepisuje přes staré | série G14 (pravidlo zapsané). Zkouška kódu v malém: zamčení starých dílů nestačí, musí se chránit i staré směrování (staré obory jinak spadly z 34 % na 7 až 11 %); kód proto při růstu opakuje staré otázky (U37) a má kontrolu „růst jen podle provozu“. Meze R0 až R8 zapsané (deník 15, kap. 16), pět losování; čeká na kartu a kredit |
| Provoz do paměti, nebo do vah? | jak se má systém učit z provozu | série G4t, část a hotová (2. 1. 2027): paměť s naučeným čtenářem je o 1,45 a 3,35 bodu nad učením do vah (mez 3 body nevyšla na jednom proudu), obojí dohromady vychází stejně jako čtenář; provoz zvedne studenta z 10,5 na 15,0 % a z 20,8 na 30,7 %, větší model má 27,8 a 53,6 %. Přínos paměti proti vahám neprokázán; rovnost se netvrdí. Pohled bez mezí: paměť pomáhá jen tam, kde odpověď obsahuje (9 až 13 % otázek; tam 71 až 80 % proti 59 až 70 % u vah a 34 až 41 % bez ničeho), a pokrytí roste asi dvakrát na ztrojnásobení provozu. Série je celá (oba studenti). Otevřený je delší provoz, provoz s opakováním a paměť ověřených podkladů |
| Žebřík: dohledat, zeptat se, až pak „nevím“ | kolik otázek vyřídí malá část | série G7b |
| Pyramida u velké sítě a širokého záběru | jestli může být úspora řádová | zadarmo prověřeno na cizích záznamech (deník 15, kap. 14): strop roste s velikostí (2,4× u 14 mld., 7,6× až 11× u 110 mld.), meze W1 až W4 nevyšly: všech šest pater zvlášť je dražších než vrchol (0,92×), vybraná dvojice dává 1,5×, vložená rodina podle odhadu 2,0×. **Série G13, celá (pět pater s 0,5 až 14 mld. vah, vrcholy 14 až 110 mld., 2. 1. 2027 02:10 UTC; čeká na oponenta):** ze sedmi mezí vyšla jen pojistka V7 (doučení odpovědi nezhorší). Naučené „vím / nevím“ doučené do hotových modelů dá 1,40× místo 1,35× (vrchol 110 mld. vah, ztráta do 1 bodu); strop je 7,3× až 8,0×. Víc pater škodí (dvě patra 1,26×, všech pět 0,91× až 0,97×). Úspora i strop rostou s vrcholem (1,03× → 1,09× → 1,27× → 1,35×; strop 3,5× → 4,7× → 6,7× → 7,3×), ale ne dvojnásobně (mez V3). Pohled bez mezí po oborech: v nejlehčí pětině oborů úspora 2,06×, v nejtěžší 1,07×; modely do 7 mld. vah by při dokonalém znamení vyřídily 69 % otázek. Pohled bez meze: paměť minulých výsledků (obor, podobné otázky) nad prostou jistotu nepřidá nic (1,35×); cizí práce totéž (E18). Dál: pyramida po oborech (G14), „vím / nevím“ tam, kde odpověď nese paměť (druhá vlna G14, G7b), a patra učená jako pyramida od začátku |
| Skládání kroků za sebou | bez něj jádro neodvozuje do hloubky | delší běh (N3b): v prvním losování po 3× delším učení 99,9 % (předtím 25 %); další dvě losování neběžela (série G3a uzavřena po losování 0). G1d a G12 zapisují skládání dvou kroků u každého běhu (pozorování bez meze, první bloky): síť s pamětí 74 a 49 %, sítě bez paměti 6 až 46 % |
| Násobí se zisky vrstev? | součet celé stavby | série G6 |

## 26. Zpětná kontrola všech sérií a posudek oponenta, část 5 (2. 1. 2027, 08:44 až 09:50 UTC)

**Proč.** Majitel (2. 1. 2027): „děláme spoustu testů a odflákáváme analýzu těch výsledků“; další pokusy až po
roztřídění všeho na potvrzené, slibné, stojící za pohled a zavřené. Posudek oponenta k části 5
([`oponent/2027-01-02-posudek-cast-5.md`](../oponent/2027-01-02-posudek-cast-5.md)) přišel zároveň.

**Co se udělalo.** Sedm nezávislých kontrol nad surovými soubory, jen čtení, žádný nový běh. Zprávy:
[`kontrola/`](kontrola/). Souhrn, tabulka oprav a verdikty po sériích:
[dokument 19](19-zpetna-kontrola-vysledku.md). Roztřídění: [dokument 18](18-soupis-pokusu-a-rozhodnuti.md)
(21 potvrzeno, 10 slibných, 13 stojí za pohled, 25 zavřeno).

**Opravy k jednotlivým kapitolám tohoto deníku** (úplný seznam s řádky je ve zprávách):

| Kapitola | Co v ní neplatí | Co platí |
|---|---|---|
| 5 (G1) | „31,6 → 57 až 58 % u 3 mld. vah“; „4,7×“ | čísla modelu s 1,5 mld. vah, míchají doučení s jiným odstavcem; doučení samo +12,1 bodu; 4,93× |
| 7 (G2) | „znalosti stejné“, „68 % ztráty zpět“, „soubor 7,5× menší“ | jen shovívavé hodnocení; megabajty vypočtené; přehlédnuto: větší hrubý model nad menším přesným (+4,6 bodu) |
| 8, 10 (G4, G4t) | „jen s potvrzenými záznamy“; „hrubý čte stejně dobře“ | artefakt pravidla brány; hrubý o 1,7 až 4,6 bodu níž; celý přínos v pokrytých otázkách (17 a 36 %) |
| 9, 14, 15 (pyramida) | stropy 7 až 11×; „leží mezi nimi jen znamení“; „roste s vrcholem a šíří“; „1,40× místo 1,35×“ | poctivý strop 2,1 až 4,4×; roste jen poměr cen; šíře neměřena; při stejné ztrátě 1,36× proti 1,39× |
| 11 (G3a, G3b) | „od prvního kroku stejná nebo horší“; „zapnutá v půli: slepá cesta“; „90,6 %“; „13 běhů“ | tabulka 3 čísel od prvního kroku je lepší o 4,7 až 12,3 bodu; součet 8 v půli +39,6 bodu (uříznuto); 87,4 % proti 67,1 / 79,6 / 75,4 %; 15 běhů |
| 13, 19 (G1c, G1d) | „17 sítí ze 17“; „aspoň 2×“; „99 až 100 % ve všech 18 bězích“ | staženo; pořadí učení rozhoduje (vše naráz skládá, fakta napřed ne); 1,3 až 7× podle cíle |
| 18 (G17) | „+1,5 až +4,3“; „0,7 % na sadu“; „podle čtené buňky paměti“; „44 běhů“ | až +8,4 bodu při stejné šířce; 0,87 až 1,04 %; adresou byla značka od programu; 17 podob ve 48 blocích |
| 20 (G12) | „paměť zmírňuje cenu hrubých vah“; „89 výsledků“ | neplatí; 54 bloků; přehlédnuto: paměť pomáhá při každé hrubosti o 12 až 85 bodů |
| 21 (G18) | „odpovídá správně (99,7 %)“; „Z0 až Z4 splněny“; „čtou nové zákony spolehlivěji“; „57×“, „10× víc zákonů stejná síť“ | věcně správně 62,9 %; Z4 společně nesplněna; staženo; 57× jen čtenář, celek asi 10× při 200 zákonech |
| 22, 23 (G19, G19t) | „zavřeno“ pro obě velikosti; „dvě kola po 1 870 krocích“; „škodí to, na čem se učilo“ | u 4 mld. vah znaménko kladné; 2 × 935 kroků; příčina neurčena; přehlédnuto: 32 z 35 ztracených úloh jsou nedopsané odpovědi |

**Průběžné výsledky běžících sérií k 09:16 UTC** (z hlášení pomocné relace; meze se čtou až na konci):
G19t, druhá vlna: rameno učené na vlastních ověřených řešeních přesného modelu bez paměti má 75,2 % proti 73,0 %
u nedoučeného (mez W4 splněna); nedoučený se čtyřmi nejbližšími ukázkami 68,6 % (mez W1 nesplněna); rameno
s pamětí (mez W2: aspoň 78,6 %) běží. G20, měření bez doučení: otázky bez paměti 9,0 %, s hledáním podle slov
29,4 %, se správným odstavcem 72,0 %; dva fakty bez paměti 12,0 %, s dodanými odstavci 44,4 %. G14: běh `b_a64`
spadl na chybě kódu (index mimo tabulku); mez R7 nejde přečíst, dokud se neopraví. G17: 48 bloků, žádný nespadl.

**Co dál** (pořadí podle dokumentu 18): S3 (nedopsané odpovědi, strop 1 024, všech 1 319 úloh), S4 (sbalený
provoz a největší hrubý základ), oprava `b_a64`, potom S5, S6, S9, S10.


## 27. Série G19c: ztrácí hrubý model počty, nebo jen nedopisuje? (směr S3; návrh a meze 2. 1. 2027, 10:05 UTC, před prvním během)

**Proč.** Zpětná kontrola (dokument 19) našla, že série G2 a G19 řezaly každou odpověď po 400 dílcích textu.
U modelu se třemi hodnotami váhy a 4 mld. vah je 32 z 35 úloh, které ho dělí od přesného dvojčete, odpověď, která
nedoběhla k řádku s výsledkem. Kde oba modely dopsaly, je rozdíl 2,3 bodu místo 7,0. Pokud to platí, hrubý model
počty neztrácí a „cena hrubých vah u úvahy“ (6,6 až 7 bodů) je z velké části chyba měření. Na tom stojí volba
základu první velké sítě (README, kap. 5b, cesta A).

**Co je převzaté a co nové.** Převzaté: oba veřejné modely (B3; čísla výrobce, nezávislé zopakování na těchto
úlohách jsme nenašli, kap. 7), paměť řešených úloh s adresou (série G19, A2), dohledání jen při potřebě (A8).
Že strop délky odpovědi zkresluje zkoušku, je obecně známá věc měření, ne objev. Nové: příčina ztráty u tohoto
hrubého modelu (uříznuté odpovědi, nebo ztracená úvaha) a pravidlo „zeptej se znovu s řešenými úlohami jen tehdy,
když odpověď nedoběhla“ u hrubého modelu.

**Co se pouští.** Nic se neučí. Čtyři modely: Qwen3 s 1,7 a 4 mld. vah (`q17`, `q4`; přesné, neupravené) a
Ternary-Bonsai stejných velikostí (`t17`, `t4`; tři hodnoty váhy, neupravené; megabajty vypočtené: 457 a
1 068 MB proti 3 441 a 8 045 MB). Všech 1 319 zkušebních úloh GSM8K. Prvních 500 je těch, na kterých vznikla
domněnka (G2, G19); **meze se čtou jen na zbylých 819, které žádná série nepoužila.** Dvě podmínky: úloha sama
(`plain`) a úloha se čtyřmi nejbližšími řešenými úlohami z paměti (`near4`, paměť a adresa jako v G19).
Každá odpověď se píše nejdřív se starým stropem 400 dílků (přesně volání z G2 a G19) a jen odpověď, která se
sama nezastavila, se píše znovu se stropem 1 024. Psaní je bez náhody, takže odpověď, která se do 400 dílků
zastavila, je pod oběma stropy stejná. Ukládá se celý text, počet dílků a oba výsledky.
Program: [`gpu/g19c.py`](../gpu/g19c.py), stroj: `gpu/run19c.sh`, ovládání: `gpu/g19c.sh`.

**Meze (čtou se na 819 nových úlohách, párově, s 95% intervalem a počty „lepší / horší“; verdikt podle bodového
odhadu, u každého se hlásí, jestli interval leží celý na správné straně):**

| Mez | Co říká | Hodnota |
|---|---|---|
| D0 (kontrola) | na prvních 500 úlohách pod starým stropem vyjdou čísla z G2 | každý model do 2 bodů od 79,6 / 73,0 / 91,2 / 84,2 %; jinak série nic neříká |
| D1 (hlavní) | hrubý model se 4 mld. vah počty neztrácí | s celými odpověďmi je přesný minus hrubý nejvýš 3,0 bodu |
| D2 | příčinou je řezání | hrubý se 4 mld. vah získá celými odpověďmi aspoň 3,0 bodu proti starému stropu |
| D3 | pravidlo „zeptej se znovu“ | pod starým stropem: dotaz znovu s řešenými úlohami tam, kde odpověď nemá řádek s výsledkem, přidá hrubému se 4 mld. vah aspoň 2,0 bodu a žádnému ze čtyř modelů neubere |
| D4 (bez meze) | celý obraz s cenou | u každého modelu: jednou se starým stropem, jednou celé, s pamětí, pravidlo pod oběma stropy; vždy přesnost a počet přečtených a napsaných dílků |
| D5 | větší hrubý nad menším přesným | s celými odpověďmi je hrubý se 4 mld. vah (1 068 MB vypočtených) aspoň o 4,0 bodu nad přesným s 1,7 mld. (3 441 MB) |
| D6 | menší dvojice | s celými odpověďmi je přesný minus hrubý u 1,7 mld. vah nejvýš 3,3 bodu (polovina dřívější ztráty) |

**Co se stane podle výsledku (rozhodnuto předem).**
- D1 a D2 splněny: v plánu se u hrubého základu škrtá „u počtů ztrácí 6,6 až 7 bodů“ pro 4 mld. vah a píše se
  změřený rozdíl; pokyn U46 (neřezat odpovědi) zůstává „platí“; základem cesty A je hrubý model bez výhrady k počtům.
- D1 nesplněna: ztráta je skutečná; nápravu hledá doučení (G19t, druhá vlna; G20) nebo větší základ (S4).
- D3 splněna: pravidlo jde do plánu stavby jako první příčka žebříku při nejistotě (nedopsaná odpověď → znovu
  s řešenými úlohami). D3 nesplněna: pravidlo se v této podobě zavírá.
- D5 splněna: „větší hrubý nad menším přesným“ (P4, U48) drží i na nových úlohách a s celými odpověďmi.

**Zkouška v malém** (procesor, Qwen3 s 0,6 mld. vah, 4 úlohy, stropy 30 a 90 dílků): celý běh od dat po tabulku
a meze prošel; výpočet mezí ověřen na napodobených výsledcích čtyř modelů; vlastní zkouška ovládacího programu
(`test_deploy.py`) prošla. Na kartě běží před dlouhým během zkouška 8 úloh na malém hrubém modelu.

**Odhad.** Jedna karta se 48 GB, 3 až 5 hodin, asi 2 USD; automatické vypnutí po 6 hodinách.

### Dodatek ke kapitole 16 (G14), 2. 1. 2027, 10:13 UTC: oprava běhu se 64 obory

Běh `b_a64_w0` (64 oborů, 384 pravidel) spadl hned na začátku: svět měl místo jen pro 256 pravidel, takže čísla
pravidel 257 až 384 padla mimo slovník (chyba kódu, ne výsledek). Oprava: svět dostane na požádání větší slovník
(`WORLD_MAXRULES=512`; běhy do 256 pravidel mají rozložení beze změny, takže hotové běhy zůstávají srovnatelné)
a příliš mnoho pravidel teď skončí jasnou hláškou. Zkouška v malém (64 oborů, 384 pravidel, šířka 32) doběhla.
Meze R0 až R10 se nemění. Mez R7 (šíře) se přečte, až běh se 64 obory doběhne; jeho slovník je o 256 řádků větší
než u ostatních běhů a megabajty se proto hlásí zvlášť.

### Dodatek po posudku oponenta, část 6 (zapsáno 2. 1. 2027, 11:09 UTC)

**Co bylo při zápisu známo z výsledků G19c:** jen první řádek běhu hrubého modelu se 4 mld. vah (prostý dotaz, všech
1 319 úloh: 88,8 % s celými odpověďmi, 82,6 % pod starým stropem). Z přesného dvojčete, z menší dvojice a z dotazů
s ukázkami nic. **Původní meze D0 až D6 se nemění**; vše níže je dodatek a ve výsledcích bude tak označeno.

- **D2b (oprava výkladu D2):** D2 sama neříká, jestli se rozdíl mezi modely zmenšil. Hlásí se
  Δ = (hrubý celé − hrubý uříznuté) − (přesný celé − přesný uříznuté) na 819 nových úlohách, párově s intervalem.
  „Uříznutí škodilo hrubému modelu víc“ platí při Δ aspoň +2,0 bodu.
- **D7 (je k dotazu „znovu“ potřeba paměť podobných řešení?):** oponent přepočetl ze souborů G19, že dotaz znovu
  s náhodnými ukázkami dá skoro totéž co s nejpodobnějšími (hrubý 4 mld.: 87,6 proti 88,0 % z 500). Nový krok
  `again`: jen u úloh, kde odpověď pod starým stropem nemá závěrečný řádek, se model zeptá znovu (starý strop)
  čtyřmi způsoby: čtyři nejpodobnější řešení, čtyři náhodná, **stejná čtyři pevná řešení pro všechny** a **bez
  ukázek, jen s pokynem psát stručně**. Mez: pravidlo s nejpodobnějšími minus pravidlo s náhodnými aspoň +1,0 bodu
  u hrubého modelu se 4 mld. vah na 819 nových úlohách. Nesplněno → vyhledávač podobných řešení k tomuto kroku
  potřeba není a první příčkou žebříku jsou pevné ukázky nebo krátký pokyn (bez paměti a bez vyhledávače).
- **D8 (hlášení bez meze):** pevné ukázky proti pokynu bez ukázek proti celé odpovědi se stropem 1 024: která
  cesta dá stejnou přesnost za nejméně přečtených a napsaných dílků.
- **Platnost měření:** (a) „dopsal“ se počítá přísně: za `Answer:` musí stát číslo; hlásí se i počet odpovědí,
  kde se uznalo číslo bez závěrečného řádku; (b) kolik odpovědí vyčerpalo i strop 1 024; (c) u znovu ptaných úloh
  se krátká odpověď napíše ještě jednou a uloží celá, aby šlo ověřit, že dlouhá odpověď začíná stejně; (d) D0 se
  doplní o shodu po jednotlivých úlohách (kolik z prvních 500 má stejný výsledek správně / špatně jako v G19).
- **Verdikt ve dvou stupních:** „splněno bodově“ (jak bylo zapsáno předem, z nezaokrouhlených čísel) a „potvrzeno“
  jen když mezi vyhoví i krajní hodnota 95% intervalu. Oponent spočítal, že 819 úloh rozliší zhruba ±2,4 bodu;
  rozdíl blízko meze tedy bude „splněno bodově, nepotvrzeno“.

## 28. Série G21: hrubý model ve sbaleném tvaru, změřený, proti běžnému 4bitovému stejné velikosti (směr S4; návrh a meze 2. 1. 2027, 10:31 UTC, před prvním během)

**Proč.** Megabajty modelů se třemi hodnotami váhy jsme dosud jen počítali z počtu vah; modely běžely rozbalené
v 16 bitech (3 440 MB místo vypočtených 457). Oponent (část 5) i zpětná kontrola to vytkly. A hlavně: proti
neupravenému modelu vychází hrubý model 7,5× menší, ale poctivá laťka je **běžný model ve 4 bitech**, který má
dnes každý. Otázka pro základ první velké sítě (README, kap. 5b, cesta A) tedy zní: **co je lepší při stejných
megabajtech souboru, větší model se třemi hodnotami váhy, nebo menší model ve 4 bitech?**

**Co je převzaté a co nové.** Převzaté: modely se třemi hodnotami váhy a jejich sbalené soubory (B3), 4 bity (B1),
běhové prostředí výrobce (jeho větev programu llama.cpp; podle jeho popisu běží sbalené soubory i na kartě).
Výrobce sám srovnává jen s přesným modelem stejné velikosti a u největšího modelu s hrubšími soubory téhož modelu;
u 8 mld. vah udává na školních počtech 91 proti 93 % u přesného. Srovnání „větší hrubý proti menšímu 4bitovému při
stejných megabajtech“ na našich sadách jsme nenašli: to je nové. Nezávislé zopakování čísel výrobce jsme nenašli.

**Co se pouští.** Nic se neučí. Každý model běží jako sbalený soubor v tomtéž prostředí, stejné zadání jako v G2
a G19 (bez režimu přemýšlení, psaní bez náhody). Sady: znalosti bez paměti (prvních 1 000 otázek sady z G2),
znalosti čtené z paměti (tytéž otázky se třemi dohledanými odstavci), dva dané odstavce (prvních 500), školní počty
(všech 1 319 úloh, strop 1 024 dílků; meze se čtou na 819 nových, jako v G19c). Měří se: megabajty souboru na
disku, paměť karty s jednou krátkou odpovědí (model sám) a se 16 odpověďmi vedle sebe, paměť počítače, dílky za
sekundu (jedna odpověď a 16 vedle sebe), kvalita. Program: [`gpu/g21.py`](../gpu/g21.py), stroj: `gpu/run21.sh`.

| Zkratka | Model | Soubor | Megabajty souboru (údaj úložiště) |
|---|---|---|---|
| `t17` | Ternary-Bonsai 1,7 mld. | tři hodnoty váhy, sbalený | 463 |
| `t4` | Ternary-Bonsai 4 mld. | tři hodnoty váhy, sbalený | 1 075 |
| `q17k` | Qwen3 1,7 mld. | běžné 4 bity (nejpoužívanější veřejný soubor; výrobce 4 bity nevydal) | 1 107 |
| `t8` | Ternary-Bonsai 8 mld. | tři hodnoty váhy, sbalený | 2 182 |
| `q4k` | Qwen3 4 mld. | běžné 4 bity (soubor výrobce) | 2 497 |
| `q8k` | Qwen3 8 mld. | běžné 4 bity (soubor výrobce) | 5 028 |
| `t27` | Ternary-Bonsai 2.5, 27 mld. | tři hodnoty váhy, sbalený (1,76 bitu na váhu) | 5 994 |

Dvojice stejných megabajtů: `t4` a `q17k`; `t8` a `q4k`; `t27` a `q8k` (tady je hrubý o 19 % větší a vychází z jiné
řady modelů, která je stavěná na režim přemýšlení; v našem nastavení bez přemýšlení může být v nevýhodě).

**Meze (rozdíly párově, s 95% intervalem a počty „lepší / horší“; verdikt podle bodového odhadu):**

| Mez | Co říká | Hodnota |
|---|---|---|
| E0 (kontrola) | sbalený model odpovídá jako rozbalený | `t4` a `t17` na nových úlohách počtů do 2 bodů od téhož modelu v G19c; jinak série nic neříká |
| E1 | model opravdu běží sbalený | paměť karty s jednou krátkou odpovědí nejvýš 1,5× velikost souboru (u `t4` tedy do 1,6 GB místo 8 GB) |
| E2 (hlavní) | větší hrubý je při stejných megabajtech lepší než menší 4bitový | `t8` minus `q4k`: počty aspoň +2,0 bodu a znalosti čtené z paměti (přísné hodnocení) ne horší než −1,0 |
| E3 | totéž o velikost níž | `t4` minus `q17k`: počty aspoň +2,0 a čtení z paměti ne horší než −1,0 |
| E4 | rychlost | hrubý model píše aspoň 0,7× tak rychle jako 4bitový stejných megabajtů (jedna odpověď); hlásí se i 16 vedle sebe |
| E5 | větší model víc ví | znalosti bez paměti (přísně): hrubý minus 4bitový stejných megabajtů aspoň +2,0 bodu |
| E6 | největší základ | `t27` minus `q8k`: jako E2 (s výhradou výše) |

**Co se stane podle výsledku (rozhodnuto předem).**
- E0 a E1 splněny: megabajty hrubých modelů v plánu se přepíšou z „vypočtené“ na „změřené“ (soubor i karta).
- E2 nebo E3 splněna: základem cesty A je největší sbalený model se třemi hodnotami váhy, který se vejde; násobek
  proti běžnému 4bitovému modelu se spočítá z toho, jak velký 4bitový soubor by stejnou kvalitu dal.
- E2 i E3 nesplněny: tři hodnoty váhy proti běžným 4 bitům při stejných megabajtech na našich sadách nic
  nepřidávají; základem cesty A je běžný 4bitový model a zisk proti němu musí přinést paměť a naše díly. Směr
  „tři hodnoty váhy jako základ“ se v této podobě zavírá (zůstává jen tam, kde rozhodují megabajty samy).
- E4 nesplněna: hrubý model je za stejné megabajty pomalejší; do plánu se zapíše cena v rychlosti.

**Zkouška v malém.** Na procesoru proti napodobenému běhovému prostředí: celý běh čtyř modelů, tabulka a meze
prošly. Skutečné prostředí výrobce se z tohoto stroje stáhnout nedá (síť ho nepouští), proto jeho stavbu, sbalený
formát na kartě a tvar zadání ověřuje až zkouška na kartě: nejmenší model, 8 otázek z každé sady; když neprojde,
nic dalšího se nespustí. Do každého výsledku se zapisuje, z které verze prostředí byl postaven.

**Odhad.** Jedna karta s aspoň 24 GB, 2 až 3 hodiny, asi 1,5 až 2 USD; automatické vypnutí po 5 hodinách.

### Dodatek po posudku oponenta, část 6 (zapsáno 2. 1. 2027, 11:09 UTC, před prvním výsledkem G21)

**Co bylo při zápisu známo z výsledků G21:** nic (stroj stavěl běhové prostředí). **Původní meze E0 až E6 se
nemění**; vše níže je dodatek a ve výsledcích bude tak označeno.

- **E7 (spojení dvou dodaných faktů):** na sadě dvou daných odstavců (přísné hodnocení) smí hrubý model ztratit
  proti 4bitovému stejných megabajtů nejvýš 2,0 bodu. Dvojice „prošla“ jen když splní svou hlavní mez (E2, E3
  nebo E6) **a** E7. Důvod: v G2 tam hrubé modely ztrácely 9,7 a 10,1 bodu proti přesným dvojčatům.
- **Platnost E1:** měření paměti karty je neplatné, když vyjde nula nebo méně než 0,8násobek souboru (pak část
  modelu neběží na kartě, nebo měření selhalo). Jednotky se sjednotí (karta hlásí MiB, soubor je v MB). Z výpisu
  běhového prostředí se ověří, že na kartě jsou všechny vrstvy. Zvlášť se hlásí paměť s jednou krátkou odpovědí
  (váhy a malý stůl) a se 16 odpověďmi vedle sebe (váhy a 16 stolů).
- **E0** se vyhodnotí až společným přepočtem obou sérií v repozitáři (stroj G21 výsledky G19c nemá). Pokrývá jen
  modely s 1,7 a 4 mld. vah; pro 8 mld. rozbalený běh nemáme (omezení).
- **Každá velikost se posuzuje zvlášť** (oprava pravidla „co se stane podle výsledku“): základem cesty A je
  největší velikost, jejíž vlastní dvojice prošla (hlavní mez, E7 a E4). Dvojice s 27 mld. vah (E6) je průzkumná:
  jiná řada modelů, soubor o 19 % větší; hlásí se odděleně od potvrzovacího výsledku.
- **E8 (hlášení bez meze): cena tří hodnot váhy u téhož modelu.** Týž model se třemi hodnotami váhy proti jeho
  běžnému 4bitovému souboru (1,7 / 4 / 8 mld. vah; všechny tyto běhy v sérii jsou): rozdíl kvality na každé sadě
  a poměr megabajtů. Odděluje „větší model“ od „hrubší váhy“.
- **Ekonomika (hlášení bez meze):** správně vyřešené úlohy za hodinu při 16 odpovědích vedle sebe a cena za
  1 000 správných odpovědí při ceně stroje 0,59 USD za hodinu, zvlášť pro každou sadu. Omezení, která zůstávají:
  rychlost jedné odpovědi je z osmi úloh po nejvýš 256 dílcích; čas do prvního dílku a spotřeba energie se
  neměří; běžný 4bitový model neběží ve svém obvyklém prostředí, ale v prostředí výrobce hrubých modelů.
- **Verdikt ve dvou stupních** jako u G19c: „splněno bodově“ a „potvrzeno“ (vyhoví i krajní hodnota intervalu).

## 29. Posudek oponenta, část 6: co z něj plyne (2. 1. 2027, 11:05 až 11:27 UTC)

Posudek je uložen doslova v [`oponent/2027-01-02-posudek-cast-6.md`](../oponent/2027-01-02-posudek-cast-6.md).
Posuzoval stav `31e1c823`. Verdikt: směr je správný; řádová úspora při zachování obecné inteligence prokázaná
není; nejcennější jsou zpětná kontrola, G21 a zákony mimo síť.

**Jeho přepočty jsem před převzetím spočítal znovu ze surových souborů (všechny sedí):**

| Tvrzení oponenta | Můj přepočet | Soubor |
|---|---|---|
| dotaz znovu jen tam, kde odpověď nemá závěrečný řádek: s nejpodobnějšími / s náhodnými ukázkami (z 500 úloh) | přesný 1,7 mld.: 82,4 / 81,6 %; hrubý 1,7 mld.: 74,6 / 75,4 %; přesný 4 mld.: 93,0 / 93,0 %; hrubý 4 mld.: 88,0 / 87,6 % | `g19/w0/g19_*.json` |
| hrubý 4 mld.: nejpodobnější minus náhodné | +0,4 bodu, pásmo −1,0 až +1,8; 7 úloh lépe, 5 hůř | `g19_t4.json` |
| chyby přesný / hrubý 4 mld.: celkem 44 / 79, z toho bez závěrečného řádku 18 / 50 | sedí; náskok přesného: oba dopsali +10 (441 úloh), jen přesný dopsal +27 (37), jen hrubý −4 (7), nikdo +2 (15) | `g19_q4.json`, `g19_t4.json` |
| modely se 4 mld. vah se liší ve správnosti u 61 úloh z 500 | 61 | tamtéž |
| G19t: doučený bez paměti 75,2 → 69,6 % s pamětí; doučený s pamětí 73,6 → 73,8 % | 376 → 348 a 368 → 369 úloh z 500; rozdíl rozdílů +5,8 bodu, pásmo +1,2 až +10,8 (oponent: +0,9 až +10,7) | `g19t_t17v.json`, `g19t_t17w.json` |

**Co z toho plyne (nové čtení našich čísel):**

1. **Vyhledávání podobných řešení samo nic nedoložilo.** Dotaz „znovu“ pomáhá stejně s náhodnými ukázkami.
   Jednodušší výklad: ukázky modelu ukážou, jak psát stručně a jak odpověď ukončit. Rozhodne dodatek D7 v G19c
   (nejpodobnější / náhodné / pevné ukázky / jen pokyn „stručně“). Kdyby stačil pokyn nebo pevné ukázky, odpadá
   u tohoto kroku paměť i vyhledávač.
2. **„32 z 35 ztracených úloh jsou nedopsané“ je rozdíl počtů chyb v kategoriích, ne příčina u každé úlohy.**
   Párově: 27 z 35 bodů náskoku přesného modelu leží v úlohách, kde dopsal jen on; 10 tam, kde dopsali oba.
   Příčinu rozhodne G19c (D1, D2 a nově D2b).
3. **Doučení s pamětí odstranilo škodu z paměti, ale nic nepřidalo** (rozdíl +5,8 bodu) a stálo 4,4× víc času
   učení (2 496 proti 565 s). Nevíme, jestli model paměť čte, nebo se ji naučil přehlížet: nový směr L16
   (levná zkouška bez učení). Přesnější název pokusu: doučení hrubého modelu na řešeních přesného učitele se
   správným výsledným číslem (postup ověřen není).
4. **„Pokrytá otázka“ v G4 je určena podle správné odpovědi**, kterou provoz nezná. Podíly 17,2 % a 35,5 % jsou
   horní odhad; chybí brána, která pokrytí pozná sama (L13).

**Co jsem změnil:**

- **G19c:** dodatek D2b, D7, D8 a kontroly platnosti (kap. 27), zapsáno před výsledky; nový krok `again`
  v `gpu/g19c.py` (zkoušeno v malém) poběží po skončení čtyř hlavních běhů. Původní meze D0 až D6 beze změny.
- **G21:** dodatek E7 (spojení dvou faktů), platnost E1, každá velikost zvlášť, E8 a ekonomika (kap. 28),
  zapsáno před prvním výsledkem. E0 se počítá společným přepočtem obou sérií u nás.
- **Koš „potvrzeno“** (pokyn U50: nic z jediného losování): P8 → S12, P9 a P11 → S11, P10 → S8. Zůstává 7 našich
  výsledků (5 na skutečném modelu, 2 v umělém světě) a 10 převzatých dílů, vedených zvlášť jako cizí výsledky.
  Znění P3, P4, P5 a P20 zúženo.
- **Zavřené směry** zúženy na změřenou podobu: Z3 (jen zkoušené sestavy pyramidy), Z13 (jen úplná náhrada),
  Z20 (model se 4 mld. vah zavřen není; opraveno pořadí čísel 85,6 % podobné a 86,8 % náhodné), Z26 (jen tento
  recept). Pokyn U41 zúžen stejně.
- **Nový pokyn U51:** co se nesmí vydávat za důkaz (vypočtené megabajty, adresa od programu, víc dodaných
  informací, rozdíl pod rozlišením sady); verdikt ve dvou stupních; hlavním měřítkem je změřená paměť karty a
  cena za správně vyřešenou úlohu.
- **Pořadí slibných:** S4, S3, S2, potom S6 (síť si zákon najde sama) a S11 (tři losování čtenáře zákonů) PŘED
  velkou mřížkou S5 (G22); návrh G22 zpřesněn podle oponenta (pět podob paměti × 16 / 4 / 2 / 1 bit × tři
  losování, adresa od sítě, srovnání s obyčejným programem).

**Co zůstává otevřené z jeho seznamu „musí se opravit“:** chybějící surové soubory G7, G13 a část G4 / G4t
(jsou na větvi pomocné relace; doplní se); jednotné měření ceny správně vyřešené úlohy včetně paměti mimo kartu
(zavádí G21, pro ostatní série zpětně nejde); spotřeba energie a čas do prvního dílku se neměří.

**Jeho doporučení, která přebírám bez pokusu:** zatím nedávat velkou část rozpočtu do učení vlastní velké sítě
od začátku (cesta B počká na S6, S11 a S5); vést otevřenou větev „jedna naučená adresa vybírá paměť i díl
sítě“ (součást S7 a S10) a srovnat ji se sestavou, kde má každá funkce vlastní mechanismus.

**Co už svět zná (jeho rešerše; přebírám jako odkazy k prostudování, stránky jsem nečetl):** součet položek
tabulek (AQLM), učení s rušivými dokumenty (RAFT), odhad spolehlivosti zdrojů, mezikroky na nástěnce
(Scratchpads), kaskáda levný → drahý model hodnocená cenou (FrugalGPT), dohledávání jen podle potřeby
(Adaptive-RAG). Většinu už vede dokument 16; u S9 (šachovnice) se AQLM použije jako přímá kontrola.

## 30. Směr S11: čtenář zákonů na třech losováních (návrh a meze 2. 1. 2027, 11:29 UTC, před prvním během)

**Proč.** Nejslibnější výsledek G18 (čtenář na 1 bit čte a vykonává zákony z paměti) stojí v každé podobě na
jediném losování. Oponent (část 6) i náš pokyn U50 říkají, že takový výsledek nepatří do „potvrzeno“. Pokus je
levný: běží na procesoru, jeden běh 20 až 35 minut.

**Převzaté a nové.** Že model použije pravidlo ze zadání a že psaní mezikroků pomáhá, je známé (převzato). Naše
je, jak malý a hrubý čtenář stačí. Tady se nic nového nezkouší: jen se opakuje totéž s jiným světem a jiným
počátečním nastavením sítě.

**Co poběží** (umělý svět `laws.py`, 5 000 věcí, 200 zákonů, 4 miliony otázek, váhy na 1 bit):

| Podoba | Už změřeno (losování 0) | Nové běhy |
|---|---|---|
| A: zákon jako řádek tabulky, šířka 16 (0,0064 MB) | `b1_16` (starší verze programu): nové zákony 100 %, dva kroky 100 % | `b16_r1`, `b16_r2` (jiný svět i síť), `b16_r0` (losování 0 znovu současnou verzí programu) |
| B: zákon jako postup z úkonů, síť píše mezikroky, šířka 64 (0,0339 MB) | `w64b_200`: nové zákony 99,9 %, dva kroky podle nových zákonů 99,3 % | `w64b200_r1`, `w64b200_r2` |

**Meze (čtou se z koncových čísel každého běhu; nemění se):**

| Mez | Znění |
|---|---|
| M1 | Podoba A, v KAŽDÉM ze tří losování: jeden krok podle zákona, na který se při učení nikdo neptal, aspoň 95 %; dva kroky podle takových zákonů aspoň 95 %; zákon přepsaný po učení: novým se řídí aspoň v 95 %, starým nejvýš v 5 %; bez řádku zákona nejvýš 15 % (hádání). |
| M2 | Totéž pro podobu B. |
| M3 | Rozdíl mezi nejlepším a nejhorším losováním ve dvou krocích podle nových zákonů nejvýš 5 bodů, u každé podoby. |
| M0 | Platnost: `b16_r0` (losování 0 současnou verzí programu) se od `b1_16` liší nejvýš o 2 body v každém čísle. |

**Co se stane podle výsledku.** M1 až M3 splněny → čtenář zákonů se vrací do „potvrzeno“ (umělý svět, tři
losování), s výhradou, že adresu zákona dodává program (S6). Některé losování nevyjde → zůstává ve slibných a
zapíše se, jak často se učení nepovede (u sítí bez paměti jsme viděli 90,4 proti 27,3 % mezi dvěma losováními).

**Poctivé omezení, které tento pokus neodstraní.** V tomto světě vykoná pravidla obyčejný program na 100 % bez
jediné váhy (tak svět sám počítá správné odpovědi). Pokus tedy neříká, že síť je lepší než program; říká, jak
malé a hrubé jádro stačí, když zákony leží mimo něj. Jestli si síť zákon najde sama, rozhoduje S6.

## 31. Verdikty doběhlých sérií 2. 1. 2027 dopoledne: G17, G14, první model G19c, dva svědci na 1 bit (zapsáno 11:43 UTC; před oponentem)

Všechna čísla jsou přepočtená tady ze surových souborů ve složce `experiments/vetev/results/` (G17: `g17/w0`,
G14: `g14/w0`, G19c: `g19c/w0`); běhy z procesoru leží zatím jen v pracovní složce a jejich tabulku tiskne
`laws.py table`. Meze se neměnily. Výsledek hromady G20 je v kapitole 24.

### 31.1 G17 (váha s více hodnotami podle dotazu): konečný stav prvního losování

Stroj skončil pevným koncem v 11:29 UTC (bez prodloužení) a byl smazán. Hotových 61 bloků, 0 spadlých. Dva běhy
konec uřízl a **nejsou výsledkem**: `ze_d32_k16` (čtvrtý blok, krok 40 000 z 62 500) a `u_d32_g16` (první blok,
krok 26 200 z 62 500). Hlavní číslo: odvození jednoho kroku na dvojicích, na které se při učení nikdo neptal.

| Podoba (šířka 32, pokud není psáno jinak) | MB | Hlavní číslo | Proti běžné síti stejných megabajtů (křivka) | Proti běžné síti stejné šířky | Ustáleno |
|---|---:|---:|---:|---:|---|
| běžná síť, šířka 24 / 32 / 40 / 48 / 64 | 0,069 / 0,111 / 0,161 / 0,221 / 0,369 | 61,4 / 73,5 / 95,4 / 99,6 / 100,0 | – | – | ano |
| koeficient, sadu vybírá každý blok, 4 / 16 / 64 sad | 0,115 / 0,129 / 0,184 | 75,3 / 77,4 / 82,1 | −0,2 / −4,1 / −14,9 | +1,8 / +3,9 / +8,6 | ano |
| totéž, šířka 40, 16 sad | 0,185 | 96,6 | −0,4 | +1,2 | ano |
| sadu vybírá první blok, 4 / 16 / 64 sad | 0,115 / 0,127 / 0,176 | 75,0 / 77,8 / 79,8 | −0,3 / −2,8 / −16,6 | +1,5 / +4,3 / +6,3 | ano |
| sadu určuje buňka paměti (obor; adresu dodal program), šířka 32 / 40 | 0,118 / 0,171 | 80,0 / 98,9 | +3,2 / +2,8 | +6,5 / +3,5 | ano |
| měkká směs 16 sad | 0,129 | 84,9 | +3,4 | +11,4 | ano (poslední posun 1,8) |
| úplné sady neuronů, 8 dílů | 0,262 | 99,6 | −0,1 | +26,1 | **ne** (jen první blok) |
| svět bez oborů: běžná síť / 16 sad | 0,111 / 0,129 | 55,2 / 58,3 | – | +3,1 | ano / **ne** (třetí blok, posun 3,2) |

| Mez | Výsledek | Verdikt (jedno losování = předběžně) |
|---|---|---|
| S1 aspoň +10 bodů nad křivkou při stejných megabajtech | nejlepší naučený výběr −0,2 | nesplněna |
| S2 úspora megabajtů aspoň 1,5× | žádná | nesplněna |
| S3 výběr z první vrstvy nejvýš 5 bodů pod výběrem v každém bloku | −0,3 / +0,4 / −2,3 | splněna bodově |
| S4 sada podle buňky paměti aspoň +10 nad křivkou | +3,2 a +2,8 | nesplněna |
| S5 ve světě bez oborů nejvýš poloviční přínos | +3,1 proti +3,9 (80 %; běh bez oborů neustálen, spíš ještě rostl) | **nesplněna** |
| S6 koeficient dá aspoň 30 % přínosu úplných sad | +8,6 z +26,1 = 33 % (úplné sady neustálené, u stropu) | splněna bodově |
| S7 sady sledují obory aspoň v 50 % | 25 až 45 % (náhoda asi 20 %) | **nesplněna** |

**Co z toho plyne.** (1) Megabajty tato myšlenka v malé síti nešetří: širší běžná síť je při stejných megabajtech
stejná nebo lepší ve všech podobách kromě dvou (měkká směs +3,4; sada podle buňky paměti +3,2 a +2,8), a ty jsou
pod mezí +10. (2) Přínos při stejné šířce je skutečný (+1,2 až +11,4 bodu), ale **není to tím, že by sada
sledovala druh otázky**: ve světě bez oborů je přínos skoro stejný (S5) a naučený výběr obory nesleduje (S7).
Je to přínos čísel navíc. (3) I úplné sady neuronů dají při stejných megabajtech totéž co širší běžná síť
(99,6 proti 99,7 %). Zavřená podoba: zůstává Z22 (úspora megabajtů v malé síti) a přibývá „výběr sady podle druhu
otázky“ v této konfiguraci. Co zavřené není: velká síť, kde sada stojí zlomek procenta souboru (tady 0,9 až 1 %
na sadu) a šířka je drahá; měkká směs; sady adres do jedné tabulky (neměřily se). Směr S10 se přesouvá ze
„slibných“ do „stojí za pohled“. Větev bez oborů se sadami a úplné sady se 16 díly: **zastaveno, nevyvráceno**.

### 31.2 G14 (pyramida po oborech, která roste): první losování

Série doběhla sama (20 běhů), stroj se vypnul a byl v 11:35 UTC smazán. Běh se 64 obory (`b_a64`) **neproběhl**:
spadl na chybě programu; oprava (commit `de4b4090`) se už na stroj nedostala, protože se vypnul dřív. Svět: 16 oborů,
síť tří vrstev šířky 64, díly po 16 neuronech. Číslo = odvození jednoho kroku, celá síť.

| Běh | Co to je | Nové obory | Staré obory |
|---|---|---:|---:|
| `n_base` | síť před růstem (8 dílů, 12 starých oborů) | – | 97,3 |
| `n_ruler` | + 4 díly **podle pravidla majitele** (provoz × chybovost), staré díly zamčené, polovina otázek ze starých oborů | 46,7 | 88,5 |
| `n_usager` | + 4 díly jen podle provozu (jinak stejné) | 46,7 | 88,5 |
| `n_randomr` | + 4 **náhodné** díly (jinak stejné) | **55,5** | 85,0 |
| `n_rule` / `n_random` | totéž bez opakování starých otázek | 64,4 / 82,5 | **7,4 / 8,7** |
| `n_tuner` | **bez růstu**: celá síť odemčená, doučená s polovinou starých otázek | **99,2** | 88,0 |
| `n_whole` | síť konečné velikosti (12 dílů) učená na všem od začátku | 98,1 | 97,4 |
| `c_base` | síť „malá na svůj svět“ (4 díly, 16 oborů) | – | 82,4 |
| `c_rule` / `c_usage` / `c_random` / `c_double` | + 4 díly (pravidlo / provoz / náhodně / rovnoměrně), staré zamčené | – | 88,3 / 85,9 / 89,2 / 82,6 |
| `c_none` | **bez růstu**, jen další učení téže sítě se 4 díly | – | **97,7** |

| Mez | Výsledek | Verdikt |
|---|---|---|
| R0 síť před růstem aspoň 80 % | 97,3 | splněna |
| R10 běh je doučený (poslední dva body křivky se liší o méně než 2 body) | růstové běhy s opakováním: +3,1 / +3,1 / +3,6 | **nedoučeno** → R1 až R3 se podle pravidla nevynáší |
| R1 pravidlo aspoň +3 body nad náhodou (nové obory) | 46,7 proti 55,5 = **−8,8** | nedoučeno; bodově opačným směrem |
| R2 pravidlo aspoň +2 body nad pouhým provozem | 0,0: obě měřidla vybrala **stejné díly**, běhy jsou totožné ve všech číslech | nedoučeno; nerozlišeno |
| R3 staré obory nejvýš −1 bod | 97,3 → 88,5 = −8,8 | nedoučeno; bodově nesplněna |
| R5 bez opakování starých otázek spadnou staré obory aspoň o 10 bodů i se zamčením | 97,3 → 7,4 a 8,7 | **splněna** |
| R6 vyrostlá síť nejvýš 3 body pod sítí učenou na všem od začátku | nové −51,4; staré −8,9 | nesplněna (nedoučeno) |
| R7 šíře: při 64 oborech žebřík nejvýš poloviční výpočet než při 4 | běh se 64 obory neproběhl | **nerozhodnuto**; při 4 oborech stál žebřík 0,75 výpočtu celé sítě, při 16 oborech 1,18 (stejný počet dílů napevno dá 99,8 % proti 98,3 % žebříku) |
| R8 úlohy přes dva obory berou aspoň o čtvrtinu víc dílů | dva kroky přes dva obory 7,48 dílu proti 6,58 v jednom oboru (+14 %); při 4 oborech +4 % | nesplněna |
| R9 růst v síti malé na svůj svět: pravidlo +3 nad náhodou a +2 nad provozem (běhy ustálené) | 88,3 proti 89,2 (−0,9) a proti 85,9 (+2,4) | **nesplněna**; navíc předpoklad neplatil: síť malá nebyla (bez růstu se doučila na 97,7 %) |

**Co z toho plyne (rovně).** První losování majitelovo pravidlo růstu nepodpořilo: ve třech srovnáních ze tří
je náhodné přidání dílů stejné nebo lepší (−8,8; −18,1 bez opakování; −0,9). Dvě srovnání nejsou doučená, třetí
stálo na neplatném předpokladu, takže to **není vyvrácení, ale zastavení této podoby**. Silnější zjištění je
o samotném způsobu růstu: **zamknout staré díly a přidat nové vyšlo hůř než prostě doučit celou síť s opakováním
starých otázek** (nové obory 46,7 až 55,5 % proti 99,2 % při stejné ztrátě starých, 88,5 proti 88,0 %, a stejném
počtu otázek). Zamčení dílů staré obory neochránilo (s opakováním −9 až −12 bodů, bez něj pád na 7 až 9 %):
staré otázky se přesměrují na nové díly. Pravidlo zapsané předem: „když R1 i R2 nevyjdou, pravidlo růstu nemá
v této konfiguraci výhodu proti prostému přidání kapacity; jiná měřidla zaplnění zůstávají otevřená“.

**Co se zavírá a co ne.** Zastavuje se (nevyvráceno, první losování): růst „zamčené staré díly + nové díly jako
kopie, vybrané podle provoz × chybovost“ ve světě 16 oborů se sítí šířky 64 a 8 miliony otázek doučení. Další
čtyři losování téže podoby se nepouštějí. Zavřené není: pyramida po oborech jako taková, šíře 64 oborů (neproběhla),
jiná měřidla zaplnění, růst s chráněným směrováním. **Návrh další podoby (G14b; meze se zapíšou před během):**
(1) nový díl dostává otázky podle adresy oboru, stejné jako buňka paměti (společná adresa majitele), a staré
řádky směrování se zamknou; (2) učí se po blocích do ustálení (R10 od začátku); (3) laťkou je doučení celé sítě
s opakováním při stejných megabajtech navíc, ne náhodné přidání; (4) běh se 64 obory s opravou. Pořadí: až po
S4, S3, S2, S6, S11 a S5.

### 31.3 G19c (celé odpovědi): první model ze čtyř, hrubý se 4 mld. vah

819 nových úloh (na kterých se pravidlo nehledalo), strop odpovědi 1 024 dílků místo 400.

| Mez | Výsledek | Verdikt |
|---|---|---|
| D0 kontrola: prvních 500 úloh pod starým stropem jako v G2 | 84,2 % tady, 84,2 % v G2; stejný výsledek u 488 úloh z 500 | splněna |
| D2 celé odpovědi přidají hrubému aspoň 3,0 bodu | 81,7 → 88,3 % = **+6,6 bodu** (pásmo +4,9 až +8,4); opraveno 54, pokaženo 0 | **potvrzena** |
| D3 (první půlka) dotaz znovu tam, kde chybí řádek s výsledkem, přidá pod starým stropem aspoň 2,0 bodu | +3,4 bodu (+2,1 až +4,8) | potvrzena pro tento model; „žádnému modelu neubere“ čeká na další tři |
| D1, D5, D6 | potřebují další modely (běží přesný se 4 mld.) | čeká |

Vedle (D4): s celými odpověďmi dopíše model 96,2 % odpovědí (pod starým stropem 87,4 %); průměrná odpověď má
261 dílků. Paměť čtyř podobných řešených úloh ani s celými odpověďmi nepomohla: 87,1 proti 88,3 % (−1,2; pásmo
−3,4 až +1,0). Řádek s číslem za „Answer:“ má 1 271 odpovědí z 1 319; 5 správných odpovědí bylo bez něj; 49
odpovědí vyčerpalo i nový strop.

### 31.4 Dva svědci, čtenář na 1 bit po čtyřnásobném učení (běh `v64b16`, procesor; meze K2 až K5 z kap. 21)

Jediné povolené prodloužení: stejné losování, 16 milionů otázek místo 4. Rozdíl = o kolik bodů se hlášená
jistota liší od skutečného podílu správných odpovědí.

| Mez | Přesná síť (4 mil.) | 1 bit (4 mil.) | **1 bit (16 mil.)** | Verdikt pro 1 bit |
|---|---:|---:|---:|---|
| K2 kombinace z učení, nejvýš 8 bodů | 2,4 | 10,0 | **2,8** | splněna |
| K3 kombinace mimo učení, nejvýš 9 bodů | 1,7 | 9,7 | **2,2** | splněna |
| K4 mimo učení aspoň 2× blíž než opsaná značka svědka (9,2 → nejvýš 4,6) | 1,7 | 9,7 | **2,2** | splněna |
| K5 směr: souhlas dvou slabých svědků zvedá jistotu aspoň o 10 bodů (skutečnost +27,2); nesouhlas snižuje | +27,8; −5,4 | +5,8; −1,6 | **+27,5; −4,3** | splněna |

Odpovědi se řídí záznamy ve 100 %, dva kroky podle nových zákonů 100 %. **Co z toho plyne:** hrubému čtenáři na
1 bit nechyběly bity, ale učení: po čtyřnásobném učení počítá jistotu ze dvou svědků stejně dobře jako přesná
síť (2,2 proti 1,7 bodu). Dřívější závěr „počítání jistoty ze dvou zdrojů se hrubému čtenáři nesvěřuje, patří
malé přesné hlavě“ se stahuje. Je to jedno losování v umělém světě: zůstává ve „slibných“ (S8) a čekají ho tři
losování a svědci se společným původem.

### 31.5 Hodinové čtení zadání a revize košů (2. 1. 2027, 11:55 UTC)

Přečteno znovu: kapitoly 0 až 2 plánu a bod 9 v `CLAUDE.md`. Cíl = řádová úspora u nejvýkonnějších modelů při
stejné kvalitě; první meta = náš Qwen 2× až 3× lepší než standardní. Kontrola, že běžící pokusy na cíl míří:

| Pokus | Na co odpovídá | Míří na cíl? |
|---|---|---|
| G21 (S4) | kolik megabajtů na kartě a jakou rychlost má hrubý model opravdu, proti běžnému 4bitovému | ano: bez toho je „7× menší“ jen výpočet |
| G19c (S3) | ztrácí hrubý model počty, nebo se jen řezaly odpovědi | ano: rozhoduje, jestli hrubý základ drží kvalitu |
| G20 (S2) | první hromada dílů na skutečném modelu | ano: chybí rameno dvojčete (mez H3) |
| procesor: hledání zákona (S6) | najde si síť zákon v paměti sama | ano: hlavní sázka „jádro jako čtenář“ |
| procesor: tři losování čtenáře (S11) | drží výsledek z jednoho losování | ano, levně; nic nového, jen pevnost |
| G19t, vedlejší kroky | bez mezí | jen dokončení; stroj končí 12:28 |

Odloženo a proč: další čtyři losování G14 v téže podobě (první losování pravidlo růstu nepodpořilo; nová podoba
G14b dostane meze před během, až po S4, S3, S2, S6, S11 a S5). Zkouška paměti textu v malém (G12b, obě ramena
hotová: paměť ušetří 0,2 % bitů, mez L0 chtěla 2 %) potvrzuje zápis z 08:55: na kartu se G12b v této podobě nepouští.

Koše po revizi: potvrzeno 17 · slibné 10 · stojí za pohled 17 · zavřeno 27. Nic „potvrzeného“ nepřibylo: všechny
dnešní nové výsledky jsou z jednoho losování a před oponentem. Fronta na procesoru běží znovu od 11:53 s hledáním
zákona jako prvním (starou frontu ukončil časový strop; běhy pokračují z uloženého stavu, asi o 800 kroků zpět).

## 32. Směr S12: která hodnota stropu jistoty (návrh a meze 2. 1. 2027, 11:57 UTC, před prvním během)

**Co už existuje (převzato).** Že omylný hodnotitel nesmí záznam dovést k jistotě 100 %, je známý princip
(pravidlo „nikdy nepřiřazuj pravděpodobnost 0 ani 1“; u hromadného hodnocení se společné chyby hodnotitelů řeší od
práce Dawid a Skene 1979, odkaz v kapitole 4). **Nové tu není nic velkého:** jen výběr hodnoty v našem světě. Pokus
zavírá výhradu oponenta (části 5 a 6): „strop 97 % je zvolená hodnota, ne změřené optimum“.

**Pokus** (program `world.py life`, síť `jp` z kapitoly 3 s pevnými vahami; mění se jen paměť): 2 hodnotitelé,
každý s chybovostí 10 %, 8 kol, v půli se u 10 % nezamčených faktů změní pravda. Dvě nastavení: **lehké**
(hodnotitelé se pletou nezávisle) a **těžké** (v polovině případů se spletou společně a u poloviny otázek opakují
stejný verdikt). Stropy jistoty 90 %, 97 %, 99 % a bez stropu; losování 0, 1 a 2. Dohromady 24 běhů.

Čísla na konci (8. kolo): **(a)** podíl mylných mezi záznamy „nejspíš pravda“; **(b)** špatné odpovědi;
**(c)** správné odpovědi; **(d)** smazané pravdivé záznamy.

| Mez | Tvrzení | Kdy platí |
|---|---|---|
| T0 | Program dává totéž co 1. 1. (platnost srovnání). | stropy 97 % a bez stropu se v (a), (b), (c) liší od uložených tabulek `e1_life3_jp_*.csv` nejvýš o 1,0 bodu v každém losování a nastavení; jinak se starší čísla nepoužijí |
| T1 | V těžkém nastavení je strop potřeba. | nejlepší strop má (a) nižší než „bez stropu“ ve všech třech losováních a v průměru aspoň o 5 bodů |
| T2 | Na hodnotě stropu záleží. | jedna hodnota z 90 / 97 / 99 % má (a) nižší než obě ostatní ve všech třech losováních a (c) v průměru nejvýš o 1 bod nižší; když ne, výrok zní „mezi 90 a 99 % tento svět nerozhodl; 97 % zůstává zvolenou hodnotou“ |
| T3 | Strop v lehkém nastavení neškodí. | pro každý strop je (c) v průměru nejvýš 1 bod pod „bez stropu“ a (a) nejvýš 0,5 bodu nad ním |

Pohled bez meze: o kolik (a) klesne mezi 5. a 8. kolem (jak rychle se paměť po změně světa opraví) a (d).
Co výsledek neřekne: je to umělý svět s hodnotiteli podle vzorce, jedna síť; skuteční hodnotitelé (jazykové modely)
se pletou jinak. Do předpisu učení půjde hodnota jen jako výchozí nastavení, které se na skutečném provozu přeměří.

### 31.6 G19c: hlavní mez D1, přesný proti hrubému modelu se 4 mld. vah (2. 1. 2027, 12:01 UTC; před oponentem)

> **Oprava po posudku části 7 (kap. 33.2):** „většina ztráty byla vada měření“ platí jen bodově (55,8 % rozdílu);
> statisticky potvrzeno není. Čísla 361 a 326 dílků jsou přečtené a napsané dílky dohromady; napsaných je 261 a 226.

Druhý model ze čtyř doběhl (přesný Qwen3 se 4 mld. vah, neupravený). Přepočteno u nás ze souborů
`results/g19c/w0/g19c_q4.json.gz` a `g19c_t4.json.gz` programem `g19c.py limits`; řádky se shodují s těmi ze stroje.
Čísla jsou podíl správně vyřešených slovních úloh na 819 nových úlohách (nikdy dřív nepoužitých).

| Podání | Hrubý (tři hodnoty váhy, 1 068 MB vypočtených) | Přesný (neupravený) | Přesný minus hrubý (párově, pásmo 95 %) |
|---|---:|---:|---|
| odpověď uříznutá na 400 dílcích (jak se měřilo dřív) | 81,7 | 88,0 | 6,3 (3,9 až 8,9); lepší v 79, horší ve 27 |
| **celá odpověď** (strop 1 024 dílků) | **88,3** | **91,1** | **2,8 (0,6 až 4,9)**; lepší v 52, horší ve 29 |
| celá odpověď + dotaz znovu, kde chybí výsledek | 89,1 | 91,1 | 2,0 (bez meze) |
| celá odpověď + paměť čtyř podobných řešených úloh | 87,1 | 88,9 | 1,8 (bez meze) |

| Mez | Znění | Výsledek |
|---|---|---|
| D0 | platnost: prvních 500 úloh pod starým stropem jako v G2 (do 2 bodů) | splněna u obou (84,2 / 84,2 a 90,4 / 91,2) |
| **D1 (hlavní)** | s celými odpověďmi je přesný minus hrubý nejvýš 3,0 bodu | **splněna bodově (2,8); nepotvrzena** (kraj pásma 4,9 je nad mezí) |
| D2 | celé odpovědi přidají hrubému aspoň 3 body | potvrzena: +6,6 (4,9 až 8,3), opraveno 54, pokaženo 0; přesnému +3,1 (2,0 až 4,3), 25 / 0 |
| D2b (dodatek) | hrubý získá celými odpověďmi aspoň o 2 body víc než přesný | splněna bodově: +3,5 (1,8 až 5,3) |
| D3 (první půlka, hrubý) | dotaz znovu přidá pod starým stropem aspoň 2 body | potvrzena: +3,4 (2,1 až 4,9) |

**Co to znamená (rovně).** Dřívější věta „hrubý model se 4 mld. vah ztrácí u počtů 6 až 7 bodů“ byla z větší půlky
vada měření: odpovědi se řezaly a hrubý model píše delší (361 proti 326 dílkům; pod starým stropem nedopsal 12,6 %
odpovědí, přesný 4,2 %). S celými odpověďmi zbývá **2,8 bodu**. Ta ztráta je ale skutečná: pásmo 0,6 až 4,9 nulu
neobsahuje. Hlavní mez je tedy splněna jen bodově a věta „bez výhrady k počtům“ neplatí; platí „o 2,8 bodu horší
(0,6 až 4,9) při 7,5× menším vypočteném souboru“.

**Kontrola hodnocení.** Přesný model píše výsledek často až na řádek pod slovo „Answer:“ (v rámečku); 165 jeho
správných odpovědí se proto bralo z čísla v textu, ne z řádku s výsledkem (u hrubého 5). Ukázky jsem prošel: číslo
je správně přečtený výsledek. Stejné pravidlo čtení platí pro oba modely.

**Co z toho plyne podle textu zapsaného předem (kap. 27):** v plánu se u hrubého základu se 4 mld. vah škrtá
„u počtů ztrácí 6,6 až 7 bodů“ a píše se změřený rozdíl; pokyn U46 (odpovědi neřezat) zůstává; základem cesty A je
hrubý model. Zbývá: meze D5 a D6 (modely s 1,7 mld. vah; běží), kontrolní krok s ukázkami (D7, D8) a hlavně
G21: jestli „7,5× menší“ platí i na kartě, ne jen ve výpočtu.

### 31.7 G19t, vedlejší krok bez mezí: přesný model doučený na krátkých vzorech datové sady (12:14 UTC)

> **Oprava po posudku části 7 (kap. 33.3):** výchozí čísla v tomto oddíle byla prohozená a hrubý model byl vzat z jiné
> učicí podmínky. Správná tabulka je v kap. 33.3; věta, že škodí právě cíl doučení, se stahuje jako nedoložená.

Soubor `results/g19t/w0/train_q17m.log`. Přesný (neupravený) Qwen3 s 1,7 mld. vah, doučený dvě kola stejně jako
hrubý model v první vlně (cílem jsou krátká vzorová řešení z datové sady, u otázky čtyři podobné řešené úlohy):
úloha sama 78,4 → **67,2 %**, s pamětí 79,6 → 64,6 % (po 1. kole) → **68,0 %** (po 2. kole). Hrubý model ve stejném
pokusu v první vlně: 73,0 → 61,2 %. Pokles je u obou skoro stejný (asi 11 bodů).

Výklad (náš, bez meze): škodí **cíl doučení** (krátký vzor bez úvahy), ne hrubost vah. Podporuje pokyn U42 (cílem
jsou vlastní ověřená řešení) a rozšiřuje ho na přesný model. Hromady G20 se to netýká: ta se doučuje na vlastních
ověřených řešeních. Zbylé vedlejší kroky (`train_q17p`) stáhne pomocná relace ve 12:22 a stroj smaže.

### 31.8 Revize všeho po dotazu majitele (12:14 UTC)

Prošel jsem znovu zdroj seznamu proti surovým souborům a proti posudkům. Opraveno: řádky sérií G19c a G20 v tabulce
sérií (stav a sloupec „oponent“), řádky „co běží“ (přibyl strop jistoty, S12), stav S11 a S12. Bez posudku zůstává:
G20 (hrubé rameno), G19c (dva modely), G17 (konečný stav), G14, dva svědci na 1 bit, výsledky z procesoru pro čtenáře
zákonů, a ze starších částí čtyři zavřené položky (Z9, Z14, Z15 v konečném stavu, Z19) a převzatá podoba šachovnice
(P17). Všechno je v balíčku části 7 (oddíly 2 až 7 a nový oddíl 8b).

### Dodatek ke kapitole 28 (G21), 2. 1. 2027, 12:20 UTC: druhý stroj spadl na chybějícím balíčku; oprava

Druhý stroj G21 (start 11:31) postavil běhové prostředí za 34 minut a ve 12:05 spadl v datovém kroku: na stroji
chyběl balíček `scikit-learn` (slovní rejstřík paměti v `g1.py`). První stroj spadl stejně na `scipy`; tehdy jsem
doplnil jen ten jeden balíček a ostatní importy jsem neprošel. **Chyba je moje.** Stálo to asi 0,45 + 0,35 USD a hodinu.
Žádné měření neproběhlo, meze E0 až E8 a jejich dodatek se nemění.

Oprava (`run21.sh`, nový `imports.py`): (1) doplněn `scikit-learn`; (2) hned po instalaci se zkusí načíst **každý**
cizí modul, který programy série a jejich moduly přibírají (dnes 10 modulů); chybí-li něco, běh skončí za vteřiny;
(3) datový krok je před stavbou běhového prostředí. Ověřeno u nás: kontrola projde tam, kde balíčky jsou, a skončí
chybou se jmény chybějících modulů tam, kde nejsou. Pravidlo zapsáno do `adn/gpu/README.md` pro všechny další série.

### 32.1 Výsledek S12 (2. 1. 2027, 12:29 UTC; 24 běhů na procesoru; před oponentem)

Surové tabulky: `adn/experiments/vetev/results/s12/s12_jp_{0,1,2}.csv`; výpočet mezí:
`python adn/experiments/vetev/s12_limits.py adn/experiments/vetev/results/s12 adn/experiments/vetev/results`
(výstup je v `results/s12/limits.log`). Umělý svět, jedna naučená síť (`jp`), tři losování hodnotitelů, dva
hodnotitelé s chybou 10 %, osm kol, v každém kole se změní 10 % světa. Čísla jsou po osmém kole, průměr tří losování.

| Strop jistoty | mylných mezi „nejspíš pravda“ | správných odpovědí | smazaných pravdivých záznamů |
|---|---|---|---|
| **těžké nastavení** (hodnotitelé se pletou společně a drží se svého) | | | |
| bez stropu | 19,2 % (19,1 / 18,9 / 19,5) | 54,4 % | 134 |
| 99 % | 12,5 % (12,1 / 12,6 / 12,9) | 54,0 % | 156 |
| 97 % | 12,5 % (12,1 / 12,6 / 12,9) | 54,0 % | 156 |
| 90 % | 13,7 % (13,3 / 13,7 / 14,1) | 52,5 % | 665 |
| **lehké nastavení** (nezávislí hodnotitelé) | | | |
| bez stropu | 10,4 % | 55,4 % | 28 |
| 99 % a 97 % | 2,7 % | 55,2 % | 29 |
| 90 % | 2,8 % | 54,6 % | 239 |

Meze (psané před prvním během):

- **T0 splněna:** běhy se stropem 97 % a bez stropu dávají přesně stejná čísla jako uložené tabulky z 1. 1. (rozdíl 0,00).
- **T1 splněna:** nejlepší strop má v těžkém nastavení o 6,6 bodu méně mylných „nejspíš pravda“ než běh bez stropu
  (+7,0 / +6,2 / +6,7 ve třech losováních; mez: ve všech třech a aspoň 5 v průměru).
- **T2 nesplněna:** žádná z hodnot 90 / 97 / 99 % není lepší než obě ostatní. 97 a 99 % dávají **úplně stejná čísla**.
  Podle věty psané předem: „tento svět mezi 90 a 99 % nerozhodl; 97 % zůstává zvolená hodnota“. Přesněji, a to je
  navíc proti větě psané předem: 90 % vyšlo ve všech třech losováních hůř než 97 i 99 %.
- **T3 splněna:** v lehkém nastavení strop nic nestojí (správných nejvýš o 0,8 bodu méně, mylných „nejspíš pravda“
  o 7,6 bodu méně).

Co to znamená lidsky. Strop říká: „co potvrdil jen hodnotitel, tomu nikdy nevěřím na sto procent“. Bez něj se
potvrzený záznam stane nedotknutelným a po změně světa v paměti zůstane jako zastaralý omyl (pohled bez mezí: od
pátého do osmého kola podíl omylů bez stropu neklesá, 19,4 → 19,2 %; se stropem klesá, 19,6 → 12,5 %). Strop 90 % je
naopak moc nízko: stačí jeden společný omyl hodnotitelů a pravdivý záznam spadne pod hranici mazání (665 smazaných
pravdivých záznamů proti 156). Proč 97 a 99 % vyjdou stejně: v tomto světě je krok jedné opravy hrubší než rozdíl
mezi nimi, takže obě hodnoty vedou ke stejným rozhodnutím. Jemnější rozlišení by potřebovalo jemnější krok oprav nebo
hodnotitele, kteří se pletou jinak než vzorec.

**Co je naše a co převzaté:** princip stropu a pravidlo „jistotu zvedá jen nezávislý zdroj“ jsou převzaté; naše je
jen změřená hodnota v našem umělém světě. Jedna síť, vzorcoví hodnotitelé: do stavby jde jako výchozí nastavení
(U6: strop 97 až 99 %, ne 90 %), ne jako zákon. Dál: druhá síť a hodnotitelé, kteří jsou skutečné jazykové modely.

### 32.2 Upřesnění majitele k růstu sítě (2. 1. 2027, 12:24 UTC) a co s ním

Majitel: zamykání starých dílů nebyla jeho myšlenka. Jeho myšlenka: **nezamykat, ale odstupňovat.** Co je potvrzené
(třeba nad 95 %), tomu přepis ztížit; co je nejisté, tomu přepis a opravu usnadnit; a síť má růst teprve tehdy, když
je zaplněná. Nejdřív promyslet, potom případně okrajová zkouška.

Fakta k tomu:

1. **Zamčení v pokusu G14 byla moje volba** (převzatá z prací o růstu sítí), ne myšlenka majitele. Zavřená je jen
   tato podoba (Z27), a to jako „zastaveno, nevyvráceno“ po jednom losování. Opraveno v seznamu.
2. **U paměti je odstupňovaná ochrana už změřená a drží** (kap. 32.1): strop jistoty je přesně „ztížit přepis
   potvrzeného, ale nechat ho opravitelný“. Bez stropu (tvrdé zamčení potvrzeného) 19,2 % zastaralých omylů, se
   stropem 12,5 %. Příliš měkká ochrana (90 %) zase maže pravdu. To je stejný tvar, jaký majitel popisuje.
3. **U vah je princip známý, tedy ho přebíráme:** rychlost učení každé váhy podle její nejistoty (jisté váhy se mění
   málo, nejisté hodně; práce UCB, [1906.02425](https://arxiv.org/abs/1906.02425), ICLR 2020) a brzdění vah
   důležitých pro staré úlohy (EWC). Nové by na tom bylo jen to naše: **jedna stupnice jistoty pro paměť i váhy**
   (stejné číslo jistoty řídí, jak těžko se přepisuje záznam i váha) a **růst až po signálu měřidla zaplnění**.
4. **Co z G14 zůstává platné i pro tuto podobu:** laťka. Každá ochrana starých znalostí se musí srovnat s prostým
   „doučit celou síť a přitom opakovat staré otázky“, které v G14 vyhrálo nad zamčením (U21, U37).

Zařazení: nová položka **L18** (stojí za pohled; okrajová zkouška, až po slibných směrech). Návrh s mezemi se napíše
před během a nejdřív rešerše, co z toho už je změřené. Předpis učení U21 přepsán: chránit odstupňovaně, nezamykat.

### 31.9 G19c, třetí model ze čtyř (hrubý s 1,7 mld. vah; 12:29 UTC; před oponentem)

Soubor `results/g19c/w0/g19c_t17.json.gz`, přepočteno u nás stejným příkazem jako v kap. 31.6 (řádky souhlasí
s hlášením pomocné relace). Hrubý model s 1,7 mld. vah, 819 nových úloh: 70,7 % s oříznutými odpověďmi, **72,6 %
s celými odpověďmi**, 73,0 % s pravidlem „zeptej se znovu, když chybí řádek s výsledkem“; s pamětí postupů před
sebou 66,5 % (tedy hůř než bez ní, stejně jako v G19). Mez D0 splněna (prvních 500 úloh: 73,8 % tady, 73,0 % v G2).
Zisk z celých odpovědí je u tohoto modelu jen 1,9 bodu (u hrubého se 4 mld. vah 6,6 bodu): ořezávání škodilo hlavně
většímu hrubému modelu, který píše delší postupy. Meze D5 a D6 čekají na přesný model s 1,7 mld. vah (běží od 12:08).

Třetí start G21 (12:23) skončil do dvou minut a asi za 0,05 USD: nový soubor `imports.py` nebyl v seznamu souborů,
které se kopírují na stroj (`deploy.py`, `PLAN`). Zase moje chyba, tentokrát levná, protože kontrola je první krok.
Oprava: soubor doplněn do plánu a nový `plan_check.py` ověřuje u každé série, že plán obsahuje každý soubor, který
spouštěcí skript volá, i každý modul, který jeho programy přibírají (dnes u všech sérií bez chyby); je součástí
`test_deploy.py`.

### 32.3 Myšlenka majitele pro finální spuštění: velitel a odborné kopie (2. 1. 2027, 12:33 UTC)

Majitel: finální model má běžet jako malá firma. Šest až deset kopií téhož modelu, každá odborník na něco, a nad
nimi jednoduchý velitel, který se ptá správných odborníků a skládá výslednou odpověď. Platí až pro finální spuštění.

Co o tom víme (fakta, ne domněnky):

- **Princip je známý, přebíráme ho:** kopie jednoho modelu doučené každá na svůj obor a spojené naučeným výběrem
  (Branch-Train-MiX, [2403.07816](https://arxiv.org/abs/2403.07816): kopie modelu Llama-2 se 7 mld. vah doučené
  na matematiku, kód a encyklopedii). Velitel nad pracovníky je běžný způsob stavby systémů z více agentů.
- **Co máme změřeno my:** jeden malý doučený díl nad hrubým základem zvedl znalostní úlohy a počty zhoršil (G20,
  kap. 24); doučení na úzký druh úloh umí jinde uškodit (U42). To mluví pro oddělené odborníky s výběrem, ne pro
  jeden díl na všechno. Výběr části podle jistoty dnes šetří 1,36× (G13, obecné patro).
- **Co by na tom bylo naše:** (1) odborník není celá kopie, ale malý díl nad společným hrubým základem, takže deset
  odborníků stojí v megabajtech skoro jako jeden model; (2) velitel vybírá odborníka stejnou adresou oboru, jakou se
  vybírá buňka paměti (společná adresa, S7); (3) všichni odborníci čtou jednu společnou paměť s vrstvami jistoty.

Zařazeno do zásobníku myšlenek (`adn/README.md`, kap. 5d) a k směru S7; samostatný pokus teď ne (majitel: až pro
finální spuštění). První měření přijde v rámci S7 na skutečných modelech.

### 32.4 S12, dodatek po posudku části 7: ověřovací losování (meze psané 12:37 UTC, před během)

Oponent (část 7, bod 7.2): nejlepší hodnotu stropu jsme vybrali a hodnotili na stejných třech losováních. Proto dvě
nová losování hodnotitelů (č. 3 a 4), stejná síť a stejná nastavení, čtyři hodnoty stropu, 16 běhů na procesoru.
Hodnota vybraná předem: **97 %**. Dodatek, meze T0 až T3 zůstávají, jak byly.

- **T1v:** v těžkém nastavení má strop 97 % po osmém kole méně mylných mezi „nejspíš pravda“ než běh bez stropu
  v obou nových losováních a v průměru aspoň o 5 bodů.
- **T90v:** strop 90 % má v těžkém nastavení v obou nových losováních méně správných odpovědí než strop 97 % a víc
  smazaných pravdivých záznamů.
- Bez meze: chybné odpovědi sečtené přes všech osm kol (cena za celý průběh, ne jen konečný stav).

### 31.10 G19c, všechny čtyři modely hotové (12:41 UTC; přepočteno u nás ze surových souborů; tato část před oponentem)

Soubory `results/g19c/w0/g19c_{t4,q4,t17,q17}.json.gz`, příkaz jako v kap. 31.6. 819 nových slovních úloh, celé
odpovědi. „Hrubý“ = model se třemi hodnotami váhy od výrobce, „přesný“ = jeho neupravené dvojče.

| Model | megabajty vah (vypočtené) | správně, celé odpovědi | správně, uříznuté |
|---|---|---|---|
| přesný, 4 mld. vah | 8 045 | 91,1 % | 88,0 % |
| **hrubý, 4 mld. vah** | **1 068** | **88,3 %** | 81,7 % |
| přesný, 1,7 mld. vah | 3 441 | 79,1 % | 76,2 % |
| hrubý, 1,7 mld. vah | 457 | 72,6 % | 70,7 % |

Meze psané před během:

- **D5 potvrzena:** hrubý model se 4 mld. vah je o **9,2 bodu** lepší než přesný s 1,7 mld. vah (pásmo 6,5 až 12,0;
  lepší ve 108, horší ve 33 úlohách; mez: aspoň 4) a má přitom **3,2× méně megabajtů** (1 068 proti 3 441).
- **D6 nesplněna:** u modelů s 1,7 mld. vah je přesný o **6,5 bodu** lepší než hrubý (pásmo 3,4 až 9,5; mez: nejvýš
  3,3). U malého modelu tedy hrubost počty opravdu stojí a celé odpovědi na tom nic nemění (pod řezem 5,5 bodu).
- **D1 bodově splněna** (kap. 31.6): u 4 mld. vah je rozdíl 2,8 bodu (pásmo 0,6 až 4,9).
- **D3 splněna:** dotaz znovu se čtyřmi řešenými úlohami tam, kde odpověď nemá řádek s výsledkem (starý strop):
  hrubý se 4 mld. vah +3,4 bodu (2,1 až 4,8; lepší v 31, horší ve 3), žádný model pod nulou (+0,7 až +2,3).
- **D2b:** u dvojice s 1,7 mld. vah nesplněna (−1,0 bodu; hrubý z celých odpovědí nezíská víc než přesný), u dvojice
  se 4 mld. vah bodově splněna (+3,5).
- **D0 splněna** u všech čtyř modelů. D7 a D8 (kontrola ukázek) běží od 12:30.

**Co to znamená lidsky.** Hrubost vah je drahá u malého modelu (6,5 bodu u počtů) a levná u většího (2,8 bodu).
A větší hrubý model porazí menší přesný o 9 bodů při třetině megabajtů. Pro stavbu: **základ má být co největší
hrubý model, ne malý hrubý s přídavky** (P12, U48; u čtyřbitových modelů je to známé, tady je to naše měření
u modelů se třemi hodnotami váhy). Megabajty jsou vypočtené z počtu vah; změřené megabajty na kartě řekne G21.

## 33. Posudek oponenta, část 7: přepočet a zapracování (2. 1. 2027, 12:41 UTC)

Posudek je uložen doslova v `adn/oponent/2027-01-02-posudek-cast-7.md` (posuzovaný commit `2e2d704d`).
Jeho čísla jsme přepočítali ze surových souborů: `python adn/experiments/vetev/op7_check.py
adn/experiments/vetev/results`. **Všechna přepočtená čísla souhlasí** (rozdíly jen v druhém desetinném místě pásem).

### 33.1 Co oponent potvrdil a co nového našel (přebíráme)

1. **G20: zisk čtení paměti je skutečný.** Hlavní tabulka sedí. Nový nález, u nás přepočtený: z čistého zisku 76
   správných odpovědí u znalostí jich 71 (93,4 %) připadá na otázky, jejichž zdrojový odstavec v paměti zůstal
   (58,8 → 65,9 %); kde byl odstraněn, zisk není (27,0 → 27,5 %).
2. **Se správným odstavcem je doučený hrubý model nad přesným dvojčetem:** 77,3 proti 69,85 % (+7,45 bodu, pásmo
   5,4 až 9,5). S běžným vyhledáváním má 46,7 %. **Rozdíl 30,6 bodu leží ve vyhledávání**, ne ve čtenáři. To je
   nejsilnější nový ukazatel směru: víc práce na adrese a výběru informací (pokyn U57).
3. **Jednobitový čtenář a jistota:** meze K2 až K5 uznány pro tento běh; věta „hlava jistoty musí být přesná“ se
   stahuje. Chyba jistoty klesla z 9,7 na 2,2 bodu po čtyřnásobném učení.
4. **G14 a G17:** zastavení měřených podob je správné. Z G14 zůstává kladný výsledek: opakování starých otázek
   zvedlo staré obory ze 7,4 na 88,5 %.
5. **Šest starších položek bez posudku** (Z9, Z14, Z15, Z19, P17, megabajty u P4): všechny drží, dvě s výhradou
   rozsahu. Zapsáno u položek.

### 33.2 Co oponent opravil a my přijímáme

1. **G19c, „většina ztráty byla vada měření“:** bodově ano (delší odpověď odstranila 29 z 52 úloh rozdílu, 55,8 %),
   statisticky ne (nad polovinu +0,4 bodu, pásmo −1,1 až +1,9). Nové znění: *vliv délky odpovědi je potvrzen;
   překročení poloviny rozdílu potvrzeno není.* Hrubý model píše o 15 % víc (261 proti 226 napsaným dílkům) a 32
   odpovědí nedopsal ani pod delším stropem (přesný 1): delší psaní je skutečná provozní cena.
2. **G20, spojování dvou faktů:** smíme říkat „výrazně lepší výsledky s dodanými odstavci“ (+16,2 bodu), ne „model
   lépe uvažuje“. Učil se přímo formát úlohy a odpovědi se zkrátily z 5,0 na 2,2 slova. Rozhodne zkouška
   s odebíráním důkazů (pokyn U56).
3. **Sedminásobek** je poměr vypočtených megabajtů vah (3 441 / 492). Není to změřená paměť karty, cena, spotřeba
   ani úspora proti běžnému čtyřbitovému modelu. H3 a G21 odpovídají na dvě různé otázky; chybí přímý běh sbalené
   sestavy **s přídavkem z G20** (nová série).
4. **G21, chyba ve vyhodnocení:** souhrnné „prošlo“ nezahrnovalo horní mez paměti, mez E0 a neúspěšné dotazy.
   Opraveno v `adn/gpu/g21.py` před prvním výsledkem a vyzkoušeno na zkušebních souborech.
5. **Čtenář zákonů:** M3 je při splnění M1 a M2 splněna vždy. Dodatek (psaný po prvním ze tří losování, které
   vyšlo 99,2 až 99,7 %): **M3b: rozdíl mezi nejlepším a nejhorším losováním nejvýš 2 body**; **M0 je podmínkou
   platnosti** společného výsledku. Znění výsledku: „zopakováno ve třech losováních tohoto umělého světa“.
6. **Předpis učení:** U52 a U55 jsou recepty jedné série, ne ověřená optima; U53 je pojistka; U54 se ukončuje
   podle kontrolní sady; U46 přepsán na měření citlivosti na délku; U33: práh 80 % je návrhová hodnota.
7. **Všechny další běhy ukládají celé odpovědi, vzorové odpovědi a skóre po otázkách** (G20 ukládal 80 znaků;
   pokyn U58). Platí od příští série; běžící rameno G20 se kvůli srovnatelnosti nemění.

### 33.3 Oprava kap. 31.7 (G19t, doučení na krátkých vzorech)

Oponent má pravdu: výchozí čísla jsem prohodil (78,4 % je přesný model s pamětí, ne bez ní) a hrubý model jsem vzal
z jiné učicí podmínky. Správně (prvních 500 úloh, ptáno bez paměti; soubory `g19t_t17m.json`, `g19t_t17p.json`,
`train_q17m.log`, `train_q17p.log`):

| Při učení | Přesný: před → po | Hrubý: před → po |
|---|---|---|
| s pamětí u otázky | 79,6 → 67,2 % (−12,4) | 73,0 → 57,8 % (−15,2) |
| bez paměti | 79,6 → 64,6 % (−15,0) | 73,0 → 61,2 % (−11,8) |

Pokles po doučení na krátkých vzorech je skutečný u obou modelů (12 až 15 bodů). **Stahuji větu, že příčinou je
prokazatelně cíl doučení:** vliv může mít i rychlost učení, počet kroků, formát a zapomínání. Pokyn U42 zůstává
(vlastní ověřená řešení neškodila), jen bez tohoto zdůvodnění.

### 33.4 Měkká směs sad (G17): co říkají surové soubory

Oponent srovnal měkkou směs po čtvrtém bloku s tvrdým výběrem po třetím (84,9 proti 77,4 %). Při **stejném** bloku
(třetím) je to 83,1 proti 77,4 %, tedy **+5,7 bodu při stejných megabajtech (0,129 MB)**. Proti běžné síti: šířka
32 má 73,5 % (0,111 MB), šířka 40 má 95,4 % (0,161 MB); přímka mezi nimi dává při 0,129 MB asi 81,5 %. Měkká směs
je tedy zhruba nastejno s širší běžnou sítí a počítá pomaleji (38 proti 66 tisícům odpovědí za vteřinu). Přímé
měření běžné sítě stejných megabajtů chybí: to je ta jedna kontrola. Zařazeno jako **S13** (slibné), mez předem:
aspoň 3 body nad běžnou sítí stejných megabajtů při stejném učení, jinak se zavře.

### 33.5 Růst (G14b) a strop jistoty (S12)

- Růst: oponent našel, že staré ukazatele byly v G14 už zamčené a síť přesto zapomínala (nové ukazatele staré
  otázky přetáhnou). Každá další podoba musí měřit **skutečné rozhodnutí o cestě** starých otázek, mít kontrolní
  podoby a pět rozšíření po sobě (zapsáno u S7 a v U37). S upřesněním majitele (kap. 32.2: nezamykat, odstupňovat
  podle jistoty) to jde dohromady: L18.
- Strop: dvě ověřovací losování pro předem vybraných 97 % běží (kap. 32.4). Cena za celý průběh (součet osmi kol,
  těžké nastavení): strop 90 % má nejméně chybných odpovědí (111,6 bodu) a nejméně správných (488,5), strop 97 %
  117,2 a 495,0, bez stropu 120,0 a 496,7. Strop 97 % tedy za celý průběh ubere 2,8 bodu chyb za 1,7 bodu
  správných odpovědí; 90 % víc mlčí.

### 33.6 Pořadí dalších pokusů po posudku

1. **G21** (běží, čtvrtý start) a **sbalená sestava s přídavkem z G20**: kolik hardwaru opravdu ušetříme.
2. **G20 s odebíráním důkazů** a mez H3: umí model fakta spojovat?
3. **Zákon si síť najde sama** (S6; žebřík A až F).
4. **G22** (S5): co musí zůstat ve vahách.
5. **G19c, kontrolní dotazy** (D7, D8; běží).
6. **Měkká směs** (S13), 7. **růst a konsolidace** (S7, L18).

Hlavní otázka podle oponenta, kterou přebíráme jako střed výzkumu: **jak velké musí být jádro, aby pracovalo
s řádově větší vnější pamětí.** Naše dnešní odpověď z měření: u počtů stojí hrubost malého jádra 6,5 bodu a většího
2,8 bodu; u čtení paměti je doučené hrubé jádro se správným odstavcem nad přesným dvojčetem.

### 33.7 Další myšlenky majitele z 2. 1. 2027 odpoledne

- **Jméno a adresa hotového systému:** „Arnie“ (pozdrav „Ahoj, jsem Arnie“), doména arnieterminator.com, kterou
  má majitel zaregistrovanou. Zapsáno do zásobníku (`adn/README.md`, kap. 5d). Před veřejným spuštěním se vyplatí
  nechat prověřit ochranné známky kolem slova Terminátor.
- **Rozpočet prvního modelu: 200 USD** (majitel). Do prvního modelu jde, co je potvrzené, a ze slibného to, co
  mezitím splní svou mez (`adn/README.md`, kap. 5b).
