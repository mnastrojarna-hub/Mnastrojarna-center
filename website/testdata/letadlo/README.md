# Velké dopravní letadlo po podsestavách – zkušební sestava MCADu

Smyšlené letadlo pro zkoušky (plán LT28-14 až 30), rozměry jsou vymyšlené, nejde o žádný skutečný typ.
Postup každé podsestavy: textem přes vzdálené připojení, klikáním v prohlížeči, porovnání, funkce, výkresy, chyby, vložení.

## podvozek (LT28-19)

| Díl | Ručně spočtený objem | MCAD textem (MCP na webu) | Klikáním |
| --- | --- | --- | --- |
| kolo.txt – Polovina kola vnitřní | 19 654,98 cm³ | 55,03 kg |
| kolo-vnejsi.txt – Polovina kola vnější | 16 990,57 cm³ | 47,57 kg |
| naprava.txt – Náprava kol | 17 056,03 cm³ | 133,89 kg |
| pneumatika.txt – Pneumatika 1300x480 | 112 788,78 cm³ | 135,35 kg |
| brzda-nosic.txt – Nosič brzdy | 10 049,79 cm³ | 78,89 kg |
| brzda-stator.txt – Brzdový kotouč stojící | 1 826,95 cm³ | 14,34 kg |
| brzda-rotor.txt – Brzdový kotouč točivý | 2 250,51 cm³ | 17,67 kg |
| brzda-pist.txt – Píst brzdy | 38,92 cm³ | 0,31 kg |
| brzda-lista.txt – Unášecí lišta kola | 28,92 cm³ | 0,23 kg |
| vahadlo.txt – Vahadlo podvozku | 59 199,84 cm³ | 464,72 kg |
| valec-vnitrni.txt – Vnitřní válec s vidlicí | 24 528,38 cm³ | 192,55 kg |
| valec-vnejsi.txt – Vnější válec s čepy | 57 057,97 cm³ | 447,90 kg |
| nuzky-horni.txt | 931,68 cm³ | 931,33 cm³ | zatím ne |
| nuzky-dolni.txt | 723,66 cm³ | 723,31 cm³ | zatím ne |
| vzpera-horni.txt | 1 921,64 cm³ | 1 921,64 cm³ | zatím ne |
| vzpera-dolni.txt | 1 716,91 cm³ | 1 716,91 cm³ | zatím ne |
| zatah-valec.txt – Zatahovací válec | 5 133,80 cm³ | 40,30 kg |
| zatah-viko.txt | 1 449,25 cm³ | 1 449,37 cm³ | zatím ne |
| zatah-pist.txt – Píst s pístnicí | 2 969,14 cm³ | 23,31 kg |
| cep-50-110.txt | 286,01 cm³ | 285,93 cm³ | zatím ne |
| cep-50-90.txt | 246,71 cm³ | 246,66 cm³ | ano |
| cep-40-130.txt | 210,08 cm³ | 210,25 cm³ | zatím ne |
| cep-30-90.txt | 92,16 cm³ | 92,16 cm³ | zatím ne |

Všech 23 dílů prošlo i přes živé připojení agenta na webu (MCP). Tabulka platí pro první podobu dílů. Při skládání se pak
sedm z nich změnilo (závity, nálitky, drážky, průchozí díry) a přibyl čep vahadla; nové objemy z MCADu, ručně ověřen jen nosič brzdy:

| Díl | Objem po úpravě |
| --- | --- |
| kolo.txt | 19 654,98 cm³ |
| kolo-vnejsi.txt | 16 990,57 cm³ |
| naprava.txt | 17 056,03 cm³ |
| brzda-nosic.txt | 10 049,79 cm³ (ručně 10 049,80) |
| brzda-lista.txt | 28,92 cm³ |
| vahadlo.txt | 59 199,84 cm³ |
| valec-vnejsi.txt | 54 417,53 cm³ |
| cep-vahadla.txt | 3 678,80 cm³, 28,9 kg |

Objem od `valec-vnitrni` dolů počítala nezávisle mřížka bodů (ne vzorce), proto rozdíly do 0,1 %.

Díly doplněné a změněné ve druhém kole (ucpávky, zámek, závěs, konzoly, kryt, vedení; objem a hmotnost z MCADu):

| Díl | Objem | Hmotnost |
| --- | --- | --- |
| cep-zamku.txt – Čep zámku vzpěry | 43,43 cm³ | 0,34 kg |
| dorazova-trubka.txt – Dorazová trubka tlumiče | 3 078,76 cm³ | 8,65 kg |
| drzak-vedeni.txt – Držák vedení brzd | 41,07 cm³ | 0,11 kg |
| hak-zavesu.txt – Hák závěsu | 484,55 cm³ | 3,80 kg |
| kladka-zavesu.txt – Kladka závěsu | 119,38 cm³ | 0,91 kg |
| konzola-cepu.txt – Konzola čepu podvozku | 10 785,89 cm³ | 30,31 kg |
| konzola-valce.txt – Konzola zatahovacího válce | 2 068,95 cm³ | 16,24 kg |
| konzola-vzpery.txt – Konzola boční vzpěry | 2 068,95 cm³ | 16,24 kg |
| konzola-zavesu.txt – Konzola závěsu | 868,42 cm³ | 6,82 kg |
| krouzek-pistu.txt – Vodicí kroužek pístu | 80,11 cm³ | 0,17 kg |
| krouzek-pouzdra.txt – Vodicí kroužek pouzdra | 45,80 cm³ | 0,10 kg |
| kryt-sachty.txt – Kryt šachty podvozku | 4 438,30 cm³ | 12,34 kg |
| manzeta.txt – Manžeta tlumiče | 30,79 cm³ | 0,04 kg |
| podlozka-cepu-30.txt – Podložka čepu 30 | 6,16 cm³ | 0,05 kg |
| podlozka-cepu-40.txt – Podložka čepu 40 | 10,15 cm³ | 0,08 kg |
| podlozka-cepu-50.txt – Podložka čepu 50 | 15,12 cm³ | 0,12 kg |
| podlozka-cepu-vahadla.txt – Podložka čepu vahadla | 116,20 cm³ | 0,91 kg |
| pouzdro-cepu.txt – Pouzdro čepu podvozku | 1 024,18 cm³ | 7,78 kg |
| pouzdro-ucpavky.txt – Pouzdro ucpávky | 947,47 cm³ | 7,20 kg |
| prilozka-cepu.txt – Příložka čepu podvozku | 432,89 cm³ | 3,40 kg |
| pruzina-zamku.txt – Pružina zámku vzpěry | 3,37 cm³ | 0,03 kg |
| pulka-objimky-kryt.txt – Půlka objímky s patkou | 657,74 cm³ | 1,78 kg |
| pulka-objimky.txt – Půlka objímky | 338,09 cm³ | 0,91 kg |
| teleso-zamku.txt – Těleso zámku vzpěry | 140,47 cm³ | 1,10 kg |
| valec-vnejsi.txt – Vnější válec s čepy | 57 057,97 cm³ | 447,90 kg |
| valec-vnitrni.txt – Vnitřní válec s vidlicí | 24 528,38 cm³ | 192,55 kg |
| vedeni-1.txt – Vedení brzd přední | 39,92 cm³ | 0,32 kg |
| vedeni-2.txt – Vedení brzd zadní | 38,22 cm³ | 0,30 kg |
| viko-ucpavky.txt – Víko ucpávky | 293,48 cm³ | 2,30 kg |
| viko-zamku.txt – Víčko zámku vzpěry | 9,60 cm³ | 0,07 kg |
| vzpera-dolni.txt – Vzpěra dolní | 2 616,87 cm³ | 20,54 kg |
| vzpera-horni.txt – Vzpěra horní | 2 595,98 cm³ | 20,38 kg |
| zatah-pist.txt – Píst s pístnicí | 2 969,14 cm³ | 23,31 kg |

### Sestava

`bash testdata/letadlo/podvozek/sestavit.sh <mcad.mjs> <výstup> [pohyb]` postaví díly s výkresy, normálie, deset podsestav a celek
s výkresem, kusovníkem (PDF) a STEP. Výsledek 2. 1. 2027: **620 kusů, 72 druhů, 3 497,1 kg, 0 skutečných kolizí, 220 závitových
spojů**, STEP po znovunačtení 620 těles, rozdíl objemu 0,0000 %.

Skládání odhalilo v návrhu: svorníky kola krátké o nálitky, drážku pojistné podložky jen naznačenou a na levém konci opačně, oko
vzpěry a zatahovacího válce zasahující do vnějšího válce, slepé díry nosiče brzdy, závity víka jen jako hladké díry.

### Pohyb zatahování

`sestavy/P21-pohyb.txt`: čep zámku vyjede o 50 mm, noha se otočí o 90°, hák závěsu se zavře o 50°. Zatahovací válec i lomená vzpěra
jedou jen přes vazby. 41 poloh: **0 kolizí**, vazby splněné, natočení nohy 90° a háku 50° ověřené kritériem. Mezi polohami je
prokázáno 54,5 % úseků; zbytek jsou čepy v pouzdrech stejného průměru, které se celou dobu dotýkají. Kontrola trvá asi 6 minut.

Pohyb odhalil v návrhu: pístnici Ø70, která při natočení zajela do ok konzoly (13 974 mm³, dřík zkrácen a zúžen), a dolní objímku
vedení v dráze háku (posunuta ze 930 na 1100 mm).

Rozložení (mm): osa nápravy X, vzpěra Z, let Y. Zatahování kolem osy (x 0, z 2200) o 90° ke +x: válec zatahování má na vzpěře
bod (200; −200), pevný bod (400; 900), délka 1118 → 728. Boční vzpěra má na vzpěře bod (205; −640), pevný bod (925; 320), dva
články po 600 mm.

První verze kola a nápravy (bez usazení ložisek) prošla textem i klikáním se stejným objemem na 0,01 cm³.

### Přistání

Výpočty jsou v `podvozek/vypocty/` (`pristani.txt`, `pevnost.txt`). Hmotnost letadla z MCADu 288 056,7 kg, přistávací 231 t, na hlavní nohu
115 678 kg, svislá rychlost 3,05 m/s. **Neověřené odhady:** náplň 4 MPa, délka plynu 0,47 m, polytropa 1,1, tlumení 190 kNs²/m²,
tuhost pneumatik 11,3 MN/m. Meze 300M (1 585 / 1 930 MPa) jsou nejmenší hodnoty z materiálových listů podle AMS 6257.

| Veličina | MCAD | Nezávislý ruční výpočet | Rozdíl |
| --- | --- | --- | --- |
| Síla v tlumiči při dosednutí | 1 424,1 kN | 1 425,2 kN | 0,08 % |
| Zdvih tlumiče | 397,7 mm | 398,0 mm | 0,08 % |
| Síla pneumatik / stlačení | 1 436,3 kN / 127,1 mm | 1 435,1 kN / 127,0 mm | 0,08 % |
| Vzpěra 80 × 48 v polovině, boční síla | 748,4 MPa | 748,4 MPa | 0,0 % |
| Vnitřní válec, ohyb v z 520, boční síla | 855 MPa | 852 MPa | 0,4 % |
| Vnitřní válec, ohyb v z 440, boční síla | 793 MPa | 787 MPa | 0,7 % |
| Čep vnějšího válce, y 300, průměr dvou míst | 355 MPa | 343 MPa | 3,5 % |
| Náprava, x 250 | 120 MPa | 127 MPa | 5 % |
| Vahadlo, y 250 | 417 MPa | 420 MPa | 0,6 % |

**Nejslabší místo celé nohy: vnější válec v ostrém rohu mezi čepem Ø210 a pláštěm, 1 555 MPa, bezpečnost ke kluzu 1,02**, únava asi
2,0·10⁴ dosednutí (ostrý roh: špička roste s hustotou sítě). Zkouška s přechodem R20: 1 028 MPa, **1,54**, 9,5·10⁴ dosednutí, o 17 kg
víc. R20 zatím v dílu není, protože MCAD takový tvar nevydá jako STEP (viz Otevřené). Před osazením Ø210 byla špička 1 706 MPa (0,93).

Nejmenší bezpečnost ke kluzu podle místa: čep vzpěry 1,25 (střih, jen ručně), oko vzpěry 1,22 (špička výpočtu), vnitřní válec u ložiska 1,46
(ručně), vnější válec u oka vzpěry 1,5 (ručně, mimo ostrý roh), konzola vzpěry 1,65 (ručně), náprava 1,88, hlavní čepy nohy 1,97 (ručně), vahadlo 2,12.
Vzpěra 50 × 48 a čepy Ø50 z 34CrNiMo6 nevyhověly (0,90 na vzpěr, 0,63 na střih), proto je vzpěra 80 × 48 a čepy i konzola z 300M.
Únava (míjivé zatížení, odhad): vzpěra 4,2·10⁴, náprava 4,5·10⁵, vahadlo 2,7·10⁵ dosednutí s plnou silou. Zdvih tlumiče 0 → 440 mm
je i pohyb (`P30`): 53 poloh, 0 kolizí, prokázáno 71,9 % úseků.

### Nalezené chyby

1. Kolo z EN AW-2014 se vážilo s 2,70 místo 2,80 g/cm³ (o 3,7 % lehčí). Opraveno, `w28motor/alu-density.ts`; stejně doplněny další letecké slitiny.
2. Program neznal 300M, 4340, 15-5PH, 17-4PH a hliníkový bronz (hmotnost neuvedl). Opraveno, `agent-strict.ts`.
3. Vytvrditelné, martenzitické a duplexní nerezy se počítaly s 7,95 místo 7,7 až 7,8 g/cm³. Opraveno.
4. Knihovna tiše vložila jinou velikost: „KM 28“ → pojistná matice M8, „kuželíkové ložisko 140“ → 30206. Oprava: každé číslo dotazu musí na vybraném dílu sedět.
5. V knihovně chyběla velká kuželíková ložiska a matice KM. Doplněno: řady 302, 303, 320 X, 322 a 323 do Ø200, matice KM 0–40 (DIN 981) a podložky MB 0–40 (DIN 5406); hmotnosti sedí s katalogem. Chybí ještě hřídelové těsnění Ø170.
6. Ložisko 32205 mělo rozměry jiného ložiska (33205, šířka 22). Správně 25×52×19,25. Oprava v tabulce podle katalogu.
7. Automatický výkres vahadla (velké křížené válce) trval přes 5 minut. Opraveno na 12 s, `w28motor/mesh-hide.ts`.
8. Automatický výkres zahodil podélný řez, když si sám přidal řez příčný; u dlouhé dutiny volil řez napříč. Opraveno, `w26vykres/auto.ts`, `plan.ts`.
9. Uzavřená dutina nesla hloubku „↧473,918“ (délka po průnik s nábojem) a slepý vrt zakončený napříč jiné díře popis „skrz“. Opraveno, `drawing-prim.ts`.
10. Kóty ok, která řez odřízl, visely v prázdném místě řezu. Nyní jdou do pohledu, kde jsou oka vidět, `w27vykres/seen-dims.ts`.
11. Výkres kótoval konec tvaru schovaný uvnitř jiného materiálu (dřík v oku). Opraveno, `dim-visible.ts`, `dim-complete.ts`.
12. U vidlice chyběl podélný řez dutinou, když hlavní pohled nebyl přední. Opraveno, `w26vykres/plan.ts`.
13. Poloha čela oka se kótovala od okraje díry, ne od osy. Opraveno, `dim-brep.ts`.
14. Přezdívka dílu uvnitř podsestavy nešla z nadřazené sestavy použít, dva stejné čepy se nedaly rozlišit. Opraveno, `agent-asm.ts`, `asm-agent.ts`.
15. Plocha `"Ø180@Díl"` v jedněch uvozovkách skončila hláškou o neznámé volbě. Nyní platí; neznámý díl vypíše nabídku dílů podsestavy.
16. Studie hlásila „motor stojí na mezi“ u lomené vzpěry při kroku 4–5°, s krokem 1° ne. Opraveno v řešiči, `mates-kin.ts`.
17. Kolize uvnitř otáčené podsestavy se v každém kroku počítaly znovu a kuželové hlavy hlásily průnik 64–93 mm³, který v klidu není. Opraveno, `w28pohyb/inner-rel.ts`.
18. Díra ze spodní plochy tělesa, které nezačíná na nule, vrtala ven a nic neubrala. Opraveno, `hole-side.ts`.
19. Polyuretan a pružinový drát SL až DH program neznal. Opraveno, `agent-strict.ts`.
20. Pojistné kroužky měly ouška na opačnou stranu, než jsou: u DIN 472 zajela do stěny díry, u DIN 471 do hřídele. Opraveno, `library/pins.ts`.
21. O-kroužek se vážil jako POM (1,41 místo 1,2 g/cm³) a v kusovníku chyběla směs. Opraveno. Závlačky končily na Ø8, doplněno do Ø20.
22. Čep v díře stejného průměru: jádro v některém natočení vrátilo celý kus čepu jako průnik (4 046 057 a 39 270 mm³, asi 1 poloha ze 100). Falešný průnik se nyní pozná a spočítá znovu, `w28pohyb/phantom.ts`.
23. Studie tvrdila „volný posuv, díl ve skutečnosti ujede“ o čepu zámku, který jede s motorem (vzpěra v mrtvém bodě). Opraveno, `w26m1/volnosti.ts`.
24. „Ø69,8“ vybrala oko Ø70 na témž dílu místo pístu a vazba skončila konfliktem. Přesný průměr má nyní přednost, `agent-asm.ts`.
25. Motor `0..60..0` (tam a zpět přes mezipolohu) se odmítal jako nulový rozsah. Opraveno, `agent-motion.ts`.
26. Kružnice se šesti nebo deseti děrami nesla „první díra 30° od osy“, i když díra na svislé ose je. Opraveno, `w25a21/pcd-angle.ts`.
27. Pole „Poloha odkazem“ v okně zůstávalo v angličtině a němčině česky. Opraveno.
28. Díra obsazená šroubem uvnitř vložené podsestavy se počítala jako volná: list sestavy noh byl „neúplný“ a chtěl roztečnou kružnici Ø682,3, která na dílu není. Opraveno, `drawing-sheetcheck.ts`.
29. Díl, který je vidět jen v řezu (pojistný kroužek v díře), dostal pozici na cizí díl a list radil „přidejte řez“, i když tam řez byl. Pozice se nyní dá k řezu, hláška radí i pohled z druhé strany, `drawing.ts`.
30. Kříž os napříč říznutého šroubu se hodnotil jako „osa v plném materiálu řezu“ (až 10× na listu). Opraveno, `w26vykres/norm.ts`.
31. Šířka oka zakončeného obloukem se kótovala po tečné body, celková délka vyšla kratší. Opraveno, `drawing-dims-geom.ts`.
32. „pero B 14x9x36“ tiše vložilo pero tvaru A. Opraveno, `library/pins.ts`.
33. Radu řezat u díry zakryté jiným tvarem list nedal, hlásil jen neúplnost. Opraveno, `drawing-dims.ts`.
34. Boční závity základu neměly na listu sestavy pohled ani popis. Opraveno, `w26vykres/auto.ts`, `asm.ts`.
35. Výpočet pevnosti neuměl napětí v zadaném bodě ani sílu na části plochy a v síti mohl zůstat obrácený prvek. Opraveno, `w28pevnost/`.
36. Pevnost bez zadané sítě skončila „síť nevystihla tvar dílu“. Síť se nyní zjemní sama; když to nestačí, chyba řekne o kolik a co zadat.
37. Pevnost velkého dílu stála minuty bez posunu průběhu a hlásila „přestavba modelu, 1/1“. Nyní ukazuje fázi, procenta a zbývající čas.
38. Posun jednoho pohledu přeskládal kóty v ostatních: v řezu kola se sešly dvě řady na jedné čáře (10 překryvů). Opraveno, `drawing-agent.ts`.
39. Díra do spodního čela vrtala ven (ubrala 0), když měl díl kdekoli zaoblení nebo sražení. Opraveno, `w28hlaseni/hole-side.ts`.
40. Průnik ložiska a hřídele za pohybu měl těžiště 20 cm vedle obou dílů. Takový výsledek se nyní počítá znovu, `w28pohyb/phantom.ts`.
41. Osazení hřídele opřené o ložisko (přesah 0,000003 mm) se hlásilo jako nerozhodnutý „šroub v hladké díře“ a shodilo důkaz pohybu. Opraveno, `clash-rules.ts`.

Otevřené: **zaoblený přechod dvou křížených válců nejde vydat jako STEP** (model je platný, kontrola souboru po načtení vytkne odchylku
hran 0,00002 mm a soubor nezapíše; zkoušeno pět velikostí), proto má vnější válec v tom místě ostrý roh, i když R20 zvedne bezpečnost z 1,02 na 1,54; automatický list kola vejde popisy děr do kót sousedního řezu, i když je na listu místo (v `kolo.txt` posunuté ručně);
list se po ručním přidání pohledu sám nepřeměří, měřítko je nutné zadat; v knihovně chybí hřídelové těsnění Ø170; podsestava se při pohybu hýbe jako tuhý celek; kontrola mezi polohami skončí po 40 s
a zbytek přizná jako neprokázaný; materiálová knihovna v okně nemá 300M (označení jde napsat ručně).

Klikáním v okně (PC, `e2e/cad-w28-podvozek.e2e.cjs`): dolní vzpěra 2 616,87 cm³ / 20,542 kg, čep 50x90 246,66 cm³ / 1,936 kg,
podložka čepu 15,12 cm³ / 0,119 kg a podsestava „Dolní vzpěra s čepem“ 2 880,90 cm³ / 22,61 kg, 0 kolizí. Rozdíl proti textu 0,00 cm³.

## podvozek příďový (LT28-19)

`bash testdata/letadlo/podvozek-pridovy/sestavit.sh <mcad.mjs> <výstup> [pohyb]`. Dvě kola 760x200 na jedné nápravě, tlumič s vodicími
kroužky a O-kroužky, objímka řízení s nůžkami, lomená vzpěra se zámkem, zatahovací válec, závěs zatažené polohy, konzoly.
Čepy, zámek, závěs a konzola vzpěry jsou společné s hlavním podvozkem.

Výsledek 2. 1. 2027: **189 kusů, 52 druhů, 418,2 kg, 0 skutečných kolizí, 49 závitových spojů**, STEP po znovunačtení 189 těles,
rozdíl objemu 0,0000 %. Pohyb: řízení 0–60–0°, odjištění, zatažení o 90°, zavření háku; 41 poloh, **0 kolizí**, ověřeno kritériem,
mezi polohami prokázáno 69,7 % úseků. Pohyb odhalil žebro ok kladky v dráze háku (19 528 mm³, žebro zkráceno).

| Díl | Objem | Hmotnost |
| --- | --- | --- |
| dorazova-trubka.txt – Dorazová trubka příďová | 849,49 cm³ | 2,39 kg |
| kolo.txt – Polovina kola příďová | 4 386,53 cm³ | 12,28 kg |
| konzola-cepu.txt – Konzola čepu příďová | 3 080,25 cm³ | 8,66 kg |
| konzola-valce.txt – Konzola zatahovacího válce příďová | 868,51 cm³ | 6,82 kg |
| krouzek-pistu.txt – Vodicí kroužek pístu příďový | 25,64 cm³ | 0,06 kg |
| krouzek-pouzdra.txt – Vodicí kroužek pouzdra příďový | 13,91 cm³ | 0,03 kg |
| naprava.txt – Náprava příďová | 1 539,41 cm³ | 12,08 kg |
| nuzky-dolni.txt – Nůžky příďové dolní | 330,55 cm³ | 2,60 kg |
| nuzky-horni.txt – Nůžky příďové horní | 440,19 cm³ | 3,46 kg |
| objimka-rizeni.txt – Objímka řízení | 4 442,71 cm³ | 34,88 kg |
| pneumatika.txt – Pneumatika 760x200 | 15 651,81 cm³ | 18,78 kg |
| pouzdro-cepu.txt – Pouzdro čepu příďové | 369,45 cm³ | 2,81 kg |
| pouzdro-ucpavky.txt – Pouzdro ucpávky příďové | 266,14 cm³ | 2,02 kg |
| prilozka-cepu.txt – Příložka čepu příďová | 140,39 cm³ | 1,10 kg |
| valec-vnejsi.txt – Vnější válec příďový | 16 293,97 cm³ | 127,91 kg |
| valec-vnitrni.txt – Vnitřní válec příďový | 6 079,74 cm³ | 47,73 kg |
| viko-ucpavky.txt – Víko ucpávky příďové | 414,62 cm³ | 3,25 kg |
| vzpera-dolni.txt – Vzpěra příďová dolní | 1 370,80 cm³ | 10,76 kg |
| vzpera-horni.txt – Vzpěra příďová horní | 1 427,86 cm³ | 11,21 kg |
| zatah-pist.txt – Píst s pístnicí příďový | 689,72 cm³ | 5,41 kg |
| zatah-valec.txt – Zatahovací válec příďový | 1 239,03 cm³ | 9,73 kg |
| zatah-viko.txt – Víko zatahovacího válce příďového | 258,22 cm³ | 2,03 kg |
| dvere-leve.txt – Dveře příďové šachty levé | 4 134,69 cm³ | 11,62 kg |
| dvere-prave.txt – Dveře příďové šachty pravé | 4 134,69 cm³ | 11,62 kg |
| hridel-prevodovky.txt – Výstupní hřídel převodovky | 90,15 cm³ | 0,71 kg |
| hydromotor-rizeni.txt – Hydromotor řízení s převodovkou | 1 196,70 cm³ | 9,39 kg |
| konzola-pohonu.txt – Konzola pohonu řízení | 1 893,06 cm³ | 5,32 kg |
| konzola-valce-dveri.txt – Konzola válce dveří | 1 286,61 cm³ | 3,62 kg |
| konzola-zavesu.txt – Konzola závěsu příďová | 818,02 cm³ | 6,42 kg |
| paka-dveri.txt – Páka dveří příďové šachty | 78,35 cm³ | 0,22 kg |
| pastorek-rizeni.txt – Pastorek řízení | 870,87 cm³ | 6,84 kg |
| pistnice-dveri.txt – Píst s pístnicí dveří | 141,10 cm³ | 1,11 kg |
| ram-sachty.txt – Rám příďové šachty | 17 238,32 cm³ | 48,44 kg |
| trmen-pohonu.txt – Třmen pohonu řízení | 554,12 cm³ | 1,56 kg |
| valec-dveri.txt – Válec dveří | 402,24 cm³ | 3,16 kg |
| viko-valce-dveri.txt – Víko válce dveří | 63,90 cm³ | 0,50 kg |

Pohon řízení: pero přenese u nohy asi 4,0 kNm, otáčení na místě potřebuje asi 21 kNm – **nevyhovuje**, za jízdy neověřeno. Válec dveří dá
na páce 2,79 kNm (otevírání) a 0,87 kNm (zavírání) proti asi 22 Nm od váhy dveří; síly od vzduchu neověřeny.

Zatím chybí: silnější pohon řízení, zdvih tlumiče jako pohyb, síly při přistání, napětí a únava, vložení do letadla.
