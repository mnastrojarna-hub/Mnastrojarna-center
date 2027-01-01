# Cestovní enduro 1390 – ukázková motorka MCADu

Vlastní rekonstrukce velkého cestovního endura s dvouválcem do V 75°. Model vznikl z veřejných technických údajů a fotografií,
nejde o výrobní data výrobce ani o jeho podklady. Bez značek a log. Skutečné rozměry a odhady rozlišuje tabulka níže.

- `dily/*.txt` – každý díl samostatným textem (kola K, brzdy B, vidlice F, řídítka G, rám R, tlumič T, motor M, výfuk E, chlazení C, hadice V, kapotáž P, maska a světla H, sedlo a zadní díl S, ovládání X, normálie N)
- `sestavy/A01 … A15` – podsestavy, `sestavy/A00-motorka.txt` – celek
- `vykresy/*.txt` – výkresy hlavních dílů

Sestavení: `bash sestavit.sh <cesta k mcad.mjs> <výstupní složka>` (díly po dvou najednou, potom podsestavy, celek a kolize).

Souřadnice celé motorky: X vpřed od zadní osy, Y vlevo, Z nahoru od země. Díly vidlice (F, V01, V04) mají počátek ve středu
předního kola a Z rovnoběžně s osou řízení.

## Rozměry

Zdroj „údaje výrobce“ = zveřejněné technické údaje předlohy (modelový rok 2026/2027), „odhad“ = odečteno z fotografií z boku
s měřítkem podle rozvoru, přesnost asi ±10 mm.

| Údaj | Předloha | Model | Zdroj |
| --- | --- | --- | --- |
| Rozvor | 1 558 ± 15 mm | 1 558 mm | údaje výrobce |
| Úhel hlavy řízení | 65,3° | 65,3° | údaje výrobce |
| Závlek | 110 mm | 110 mm (předsazení vidlice 35,9 mm) | závlek údaje výrobce, předsazení dopočet |
| Vidlice | upside-down Ø 48, zdvih 220 mm | Ø 48 | údaje výrobce |
| Přední pneumatika | 120/70 R 19 | Ø 650,6 × 120 mm | rozměr údaje výrobce, dezén odhad |
| Zadní pneumatika | 170/60 R 17 | Ø 636 × 169,5 mm | rozměr údaje výrobce, dezén odhad |
| Ráfky | litá kola 3,5 × 19 a 5 × 17 | totéž, 6 dvojitých paprsků | rozměr údaje výrobce, tvar odhad |
| Přední brzda | 2 × Ø 320, čtyřpístkové radiální třmeny | Ø 320 × 4,5 mm | průměr údaje výrobce, tloušťka odhad |
| Zadní brzda | Ø 267, dvoupístkový pevný třmen | Ø 267 × 5 mm | průměr údaje výrobce, tloušťka odhad |
| Motor | V2 75°, 1 350 cm³ | úhel válců 75° | údaje výrobce, tvar skříní odhad |
| Vrtání × zdvih | 110 × 71 mm | vrtání válce 110 mm | údaje výrobce |
| Řetěz | 525, X-kroužky | rozteč 15,875 mm, 118 článků | řetěz údaje výrobce, počet článků dopočet |
| Převod na kolo | – | 17 / 42 zubů, osová vzdálenost 699,617 mm | odhad |
| Výška sedla | 847 / 867 mm | sedlo řidiče nejníž 843 mm | údaje výrobce |
| Světlá výška | 223 mm | spodní hrana krytu motoru 223,5 mm | údaje výrobce |
| Hmotnost bez paliva | 227 kg | viz kontroly | údaje výrobce |
| Obrysy kapotáže, sedla, výfuku, masky | – | – | odhad z fotografií |
| Šířka přes kryty rukou a zrcátka | – | asi 900 mm | odhad z čelní fotografie |

## Kontroly (1. 1. 2027)

| Kontrola | Výsledek |
| --- | --- |
| Kusy a kolize celku | 415 kusů ze 163 různých dílů, 0 kolizí; součet objemů dílů 81 126,3 cm³ = objem sjednocení |
| Hmotnost | 180,5 kg; předloha bez paliva 227 kg (proč, je níže). Těžiště celku program v sestavě nevypsal, není ověřené |
| Řetěz | 118 článků po 15,875 mm, délka i dráha 1 873,25 mm, chyba rozteče nejvýš 0,001 mm |
| STEP | celek 45,6 MB, po znovunačtení 433 těles, rozdíl objemu 0,0000 %, obálka sedí na 0,0003 mm |
| Zdvih zadního kola +75, +150, +220 mm | 0 kolizí |
| Zdvih předního kola +150 mm | 0 kolizí |
| Zdvih předního kola +220 mm | narazí: vnější trubka na patku vidlice, kryt radaru na blatník |
| Řízení ±34° | 0 kolizí |
| Řízení 20° a zdvih 150 mm najednou | pravý chladič zasahuje do zadního dílu blatníku (5,5 cm³) a pneumatiky (0,2 cm³) |

Vidlice je nakreslená propružená: do dorazu zbývá 150 mm z 220 mm zdvihu, který uvádí výrobce. Zadní kolo má v modelu volných celých 220 mm,
přední a zadní část tedy nejsou ve stejné fázi propružení. Kabely od řídítek se ve vzorcích řízení vynechávají, protože jsou ohebné.
Pružina tlumiče je jen tvarová, při stlačení na doraz by byla přetížená (171 % dovoleného napětí).

Model je lehčí než předloha, protože nemá vnitřek motoru (klika, písty, převodovka), elektrickou výbavu, akumulátor ani náplně.
Vzorky pohybu jsou v `vzorky/` (nejdřív pomocné sestavy `p1` až `p4`, potom jednotlivé polohy).
