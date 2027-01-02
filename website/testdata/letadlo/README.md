# Velké dopravní letadlo po podsestavách – zkušební sestava MCADu

Smyšlené letadlo pro zkoušky (plán LT28-14 až 30), rozměry jsou vymyšlené, nejde o žádný skutečný typ.
Postup každé podsestavy: textem přes vzdálené připojení, klikáním v prohlížeči, porovnání, funkce, výkresy, chyby, vložení.

## podvozek (LT28-19)

| Díl | Ručně spočtený objem | MCAD textem (MCP na webu) | Klikáním |
| --- | --- | --- | --- |
| kolo.txt – polovina kola vnitřní, usazení ložiska Ø210 | 19 391,00 cm³ | 19 391 cm³, STEP i výkres v pořádku | 19 391,00 cm³ – shoda, STEP uložen |
| kolo-vnejsi.txt – polovina kola vnější | 16 604,62 cm³ | 16 604,62 cm³, STEP i výkres v pořádku | 16 604,62 cm³ – shoda, STEP uložen |
| naprava.txt – náprava kol, čepy Ø140 | 17 074,18 cm³ | 17 074,18 cm³, STEP i výkres v pořádku | 17 074,18 cm³ – shoda, STEP uložen |
| pneumatika.txt – pneumatika | 112 788,54 cm³ | 112 788,78 cm³, 135,3 kg | zatím ne |
| brzda-nosic.txt – nosič brzdy | 10 104,27 cm³ | 10 104,27 cm³, 79,3 kg | zatím ne |
| brzda-stator.txt – stojící kotouč | 1 826,95 cm³ | 1 826,95 cm³, 14,3 kg | zatím ne |
| brzda-rotor.txt – točivý kotouč | 2 250,51 cm³ | 2 250,51 cm³, 17,7 kg | zatím ne |
| brzda-pist.txt – píst brzdy | 38,92 cm³ | 38,92 cm³, 0,31 kg | zatím ne |
| brzda-lista.txt – unášecí lišta | 31,20 cm³ | 31,20 cm³, 0,25 kg | zatím ne |
| vahadlo.txt – vahadlo | 59 376,31 cm³ (číselně, mřížka) | 59 379,15 cm³, 466,1 kg | zatím ne |
| valec-vnitrni.txt – vnitřní válec s oky nůžek | 24 627,63 cm³ (číselně, mřížka 0,5 mm) | 24 630,2 cm³ | zatím ne |
| valec-vnejsi.txt – vnější válec s čepy a oky | 55 935,69 cm³ (číselně, mřížka) | 55 935,43 cm³, 439,1 kg | zatím ne |
| nuzky-horni.txt | 931,68 cm³ | 931,33 cm³ | zatím ne |
| nuzky-dolni.txt | 723,66 cm³ | 723,31 cm³ | zatím ne |
| vzpera-horni.txt | 1 921,64 cm³ | 1 921,64 cm³ | zatím ne |
| vzpera-dolni.txt | 1 716,91 cm³ | 1 716,91 cm³ | zatím ne |
| zatah-valec.txt – válec zatahování | 5 134,58 cm³ | 5 133,8 cm³ | zatím ne |
| zatah-viko.txt | 1 449,25 cm³ | 1 449,37 cm³ | zatím ne |
| zatah-pist.txt – píst s okem | 2 995,53 cm³ | 2 995,81 cm³ | zatím ne |
| cep-50-110.txt | 286,01 cm³ | 285,93 cm³ | zatím ne |
| cep-50-90.txt | 246,71 cm³ | 246,66 cm³ | zatím ne |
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
| kryt-sachty.txt – Kryt šachty podvozku | 4 448,30 cm³ | 12,37 kg |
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
| valec-vnejsi.txt – Vnější válec s čepy | 55 045,38 cm³ | 432,11 kg |
| valec-vnitrni.txt – Vnitřní válec s vidlicí | 24 528,38 cm³ | 192,55 kg |
| vedeni-1.txt – Vedení brzd přední | 39,92 cm³ | 0,32 kg |
| vedeni-2.txt – Vedení brzd zadní | 38,22 cm³ | 0,30 kg |
| viko-ucpavky.txt – Víko ucpávky | 293,48 cm³ | 2,30 kg |
| viko-zamku.txt – Víčko zámku vzpěry | 9,60 cm³ | 0,07 kg |
| vzpera-dolni.txt – Vzpěra dolní | 1 850,80 cm³ | 14,53 kg |
| vzpera-horni.txt – Vzpěra horní | 1 907,86 cm³ | 14,98 kg |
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

Otevřené: automatický list kola vejde popisy děr do kót sousedního řezu, i když je na listu místo (v `kolo.txt` posunuté ručně);
list se po ručním přidání pohledu sám nepřeměří, měřítko je nutné zadat; v knihovně chybí hřídelové těsnění Ø170; podsestava se při pohybu hýbe jako tuhý celek; kontrola mezi polohami skončí po 40 s
a zbytek přizná jako neprokázaný; materiálová knihovna v okně nemá 300M (označení jde napsat ručně).

Klikáním v okně (PC, `e2e/cad-w28-podvozek.e2e.cjs`): dolní vzpěra 1 850,80 cm³ / 14,529 kg, čep 50x90 246,66 cm³ / 1,936 kg,
podložka čepu 15,12 cm³ / 0,119 kg a podsestava „Dolní vzpěra s čepem“ 2 114,83 cm³ / 16,60 kg, 0 kolizí. Rozdíl proti textu 0,00 cm³.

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
| objimka-rizeni.txt – Objímka řízení | 1 720,26 cm³ | 13,50 kg |
| pneumatika.txt – Pneumatika 760x200 | 15 651,81 cm³ | 18,78 kg |
| pouzdro-cepu.txt – Pouzdro čepu příďové | 369,45 cm³ | 2,81 kg |
| pouzdro-ucpavky.txt – Pouzdro ucpávky příďové | 266,14 cm³ | 2,02 kg |
| prilozka-cepu.txt – Příložka čepu příďová | 140,39 cm³ | 1,10 kg |
| valec-vnejsi.txt – Vnější válec příďový | 16 062,48 cm³ | 126,09 kg |
| valec-vnitrni.txt – Vnitřní válec příďový | 6 079,74 cm³ | 47,73 kg |
| viko-ucpavky.txt – Víko ucpávky příďové | 414,62 cm³ | 3,25 kg |
| vzpera-dolni.txt – Vzpěra příďová dolní | 1 370,80 cm³ | 10,76 kg |
| vzpera-horni.txt – Vzpěra příďová horní | 1 427,86 cm³ | 11,21 kg |
| zatah-pist.txt – Píst s pístnicí příďový | 689,72 cm³ | 5,41 kg |
| zatah-valec.txt – Zatahovací válec příďový | 1 239,03 cm³ | 9,73 kg |
| zatah-viko.txt – Víko zatahovacího válce příďového | 258,22 cm³ | 2,03 kg |

Zatím chybí: pohon řízení, dveře šachty, zdvih tlumiče jako pohyb, síly při přistání, napětí a únava, vložení do letadla.

## sedadlo (LT28-29)

Trojsedadlo cestovní třídy do posledního šroubu. Vlastní návrh, rozměry i názvy smyšlené; vývojová a výuková simulace, ne podklad
k výrobě ani provozu. Souřadnice v mm: X napříč, let ve směru −Y, z = 0 horní plocha kolejnice. Místa na x −490 / 0 / 490,
bočnice ±245 a ±735, kolejnice a nohy ±330, rozteč řad 800.

`bash testdata/letadlo/sedadlo/sestavit.sh <mcad.mjs> <výstup> [pohyb] [pevnost]` postaví 43 dílů s výkresy, normálie, šest podsestav,
celek s kusovníkem a výkresem, STEP a tři řady za sebou.

Výsledek 2. 1. 2027: **372 kusů, 62 druhů, 51,27 kg (bez kolejnic 48,1 kg), 0 skutečných průniků, 61 závitových spojů**, 50 listů PDF,
STEP po znovunačtení 372 těles, rozdíl objemu 0,0000 %. Tři řady jako sdílený díl: 1 116 kusů, 153,82 kg, 0 skutečných průniků,
622 170 dvojic ověřených za 24 s. Dotyky (5) jsou čepy ve stejném průměru s přesahem do 0,002 mm.

| Číslo | Díl | Materiál | Objem cm³ | Hmotnost g |
| --- | --- | --- | --- | --- |
| LS-001 | Kolejnice sedadel (`kolejnice.txt`) | EN AW-7075-T6 | 566,28 | 1591 |
| LS-002 | Kování do kolejnice (`kovani.txt`) | 30CrNiMo8 | 141,61 | 1112 |
| LS-003 | Zajišťovací trn kování (`trn-kovani.txt`) | 30CrNiMo8 | 15,38 | 121 |
| LS-010 | Noha přední (`noha-predni.txt`) | EN AW-7075-T6 | 193,57 | 544 |
| LS-011 | Noha zadní (`noha-zadni.txt`) | EN AW-7075-T6 | 188,5 | 530 |
| LS-012 | Víčko objímky nosníku (`vicko.txt`) | EN AW-7075-T6 | 26,17 | 74 |
| LS-013 | Vzpěra nohy (`vzpera.txt`) | EN AW-7075-T6 | 241,02 | 677 |
| LS-014 | Čep nohy Ø12 (`cep-nohy.txt`) | 30CrNiMo8 | 3,77 | 30 |
| LS-020 | Příčný nosník (`nosnik.txt`) | EN AW-7075-T6 | 664,19 | 1866 |
| LS-030 | Bočnice sedadla (`bocnice.txt`) | EN AW-7075-T6 | 536,71 | 1508 |
| LS-040 | Deska sedáku (`deska-sedaku.txt`) | EN AW-2024-T3 | 478,72 | 1331 |
| LS-041 | Suchý zip sedáku (`suchy-zip-sedaku.txt`) | PA 6 | 224 | 134 |
| LS-042 | Polstr sedáku (`polstr-sedaku.txt`) | PUR pěna těžko hořlavá | 11239,95 | 674 |
| LS-050 | Rám opěradla (`ram-operadla.txt`) | EN AW-6061-T6 | 244,84 | 661 |
| LS-051 | Patka opěradla levá (`patka-leva.txt`) | EN AW-7075-T6 | 49,83 | 140 |
| LS-052 | Patka opěradla pravá (`patka-prava.txt`) | EN AW-7075-T6 | 68,64 | 193 |
| LS-053 | Čep opěradla střední (`cep-operadla-dlouhy.txt`) | 30CrNiMo8 | 11,42 | 90 |
| LS-054 | Čep opěradla krajní (`cep-operadla-kratky.txt`) | 30CrNiMo8 | 6,69 | 53 |
| LS-055 | Panel opěradla (`panel-operadla.txt`) | EN AW-2024-T3 | 307,89 | 856 |
| LS-056 | Zadní panel opěradla (`panel-zadni.txt`) | EN AW-2024-T3 | 307,67 | 855 |
| LS-057 | Suchý zip opěradla (`suchy-zip-operadla.txt`) | PA 6 | 336 | 202 |
| LS-058 | Polstr opěradla (`polstr-operadla.txt`) | PUR pěna těžko hořlavá | 15136,86 | 908 |
| LS-060 | Válec aretace (`aretace-valec.txt`) | EN AW-7075-T6 | 46,17 | 130 |
| LS-061 | Víko válce aretace (`aretace-viko.txt`) | EN AW-7075-T6 | 5,8 | 16 |
| LS-062 | Pístnice aretace (`aretace-pistnice.txt`) | 30CrNiMo8 | 19,8 | 155 |
| LS-063 | Rozpěrka aretace (`rozpera-aretace.txt`) | EN AW-6061-T6 | 2,07 | 6 |
| LS-070 | Loketní opěrka (`loketni-operka.txt`) | EN AW-6061-T6 | 277,37 | 749 |
| LS-071 | Polstr loketní opěrky (`polstr-loketni.txt`) | PUR integrální | 304,36 | 137 |
| LS-072 | Čep loketní opěrky (`cep-loketni.txt`) | 30CrNiMo8 | 3,53 | 28 |
| LS-073 | Dorazový kolík loketní opěrky (`doraz-loketni.txt`) | 30CrNiMo8 | 2,01 | 16 |
| LS-080 | Závěs stolku (`zaves-stolku.txt`) | EN AW-7075-T6 | 7,02 | 20 |
| LS-081 | Stolek (`stolek.txt`) | ABS | 938,14 | 985 |
| LS-082 | Západka stolku (`zapadka-stolku.txt`) | ABS | 2,37 | 2 |
| LS-083 | Náboj západky (`naboj-zapadky.txt`) | EN AW-6061-T6 | 3,23 | 9 |
| LS-084 | Kapsa na dokumenty (`kapsa.txt`) | PC | 178,16 | 214 |
| LS-090 | Třmen pásu (`trmen-pasu.txt`) | 30CrNiMo8 | 6,91 | 54 |
| LS-091 | Rozpěrka třmenu (`rozpera-pasu.txt`) | EN AW-6061-T6 | 0,44 | 1 |
| LS-092 | Popruh pásu (`popruh.txt`) | polyester popruh | 13,3 | 15 |
| LS-093 | Přezka pásu (`prezka.txt`) | 30CrNiMo8 | 49,68 | 390 |
| LS-094 | Jazyk přezky (`jazyk-prezky.txt`) | 30CrNiMo8 | 6,29 | 49 |
| LS-095 | Tlačítko přezky (`tlacitko-prezky.txt`) | ABS | 2,79 | 3 |
| LS-100 | Kabelová průchodka (`pruchodka.txt`) | EPDM | 6,02 | 7 |
| LS-101 | Kabelový svazek (`kabel.txt`) | PVC | 119,38 | 298 |

Normálie: šrouby ISO 4762, ISO 7380, ISO 10642, ISO 4014 (10.9), podložky ISO 7089, pojistné matice DIN 985, pojistné kroužky DIN 471,
trhací nýty podle ISO 15977 (tabulka 1 ověřená z ukázky normy). Požadavky předpisů na sedadla nejsou doložené zdrojem: **NEOVĚŘENO**.

### Pohyb

`sestavy/P21-pohyb.txt`: opěradlo 0 → 12° s aretačním válcem jen přes vazby, pak loketní opěrka o 95°; 25 poloh, **0 průniků**.
`sestavy/S02-pohyb.txt`: západka o 90°, pak stolek o 90°; 33 poloh, **0 průniků**. Obojí ověřené kritériem. Mezi polohami je
prokázáno 82,7 % a 99,8 % úseků (podle vytížení počítače, dřívější běh 92,4 % a 98,3 %), zbytek jsou čepy a díly, které po sobě kloužou v dotyku.

### Pevnost při 9 g dopředu (77 kg na místo)

Ruční odhad: cestující 77 · 9 · 9,81 = 6 798 N, na každý závěs pásu 3 399 N; sedadlo 48 kg dá 4 240 N. Rám s jednou nohou nese
12,3 kN dopředu, vzpěra 17,3 kN tahem, zadní kování 13,9 kN vzhůru. Výpočet `sestavy/P40-pevnost.txt` po dílech (síly z odhadu),
mez kluzu podle materiálu v MCADu (7075-T6 460 MPa, 30CrNiMo8 900 MPa).

| Díl | Ručně | Výpočet | Bezpečnost ke kluzu |
| --- | --- | --- | --- |
| Noha přední (ohyb nad vzpěrou 740 N·m) | 173 MPa | 290 MPa u díry čepu, 95 MPa mimo ni | **1,59** |
| Šroub pásu M8 10.9 (ohyb 15,3 N·m v závitu) | 577 MPa | jen ručně | 1,63 |
| Třmen pásu (příčka 12×3) | 185–277 MPa | 451 MPa v rohu otvoru, neustálené o 10 % | 2,0 |
| Příčný nosník (převis 405 mm, 999 N·m) | 203 MPa | 223 MPa u vetknutí, 192 MPa mimo ně | 2,06 |
| Kolejnice (příruby drážky) | 97–145 MPa | 119 MPa, hrubá síť, orientačně | 3,9 |
| Vzpěra nohy (tah 17,3 kN) | 66 MPa v oku | 116 MPa | 3,97 |
| Kování do kolejnice | – | 191 MPa, neustálené o 14 %, orientačně | 4,7 |
| Bočnice (bez ohybu od sousedních dílů) | 67 MPa otlačení | 40 MPa | 11,6 |

Nejmenší bezpečnost má přední noha u díry vzpěry. Díra je ve výpočtu držená pevně po celém obvodu, čep ji ve skutečnosti opře jen
z jedné strany. Únava, vzpěr, rázový průběh, předpětí šroubů a pevnost celého rámu najednou: **NEOVĚŘENO**.
První návrh nevyhověl ve dvou místech: příčka třmenu 6×3 (ručně 740–1 100 MPa) a šrouby pásu 8.8 (bezpečnost 1,1); obojí změněno.

### Klikáním a přes místní MCP

Klikáním v okně (PC, `e2e/cad-w28-sedadlo.e2e.cjs`, 11 kontrol): vzpěra nohy 241,02 cm³ / 0,677 kg, kabelová průchodka 6,02 cm³ /
0,007 kg, válec aretace 46,17 cm³ / 0,130 kg, víko 5,80 cm³ / 0,016 kg a podsestava „Válec aretace s víkem“ 51,97 cm³, 0 kolizí.
Rozdíl proti textu 0,00 cm³. Trhací nýt a samojistná matice vložené z okna Normálie. Klikáním není postavený celek.

Místní MCP (`mcad mcp`, nástroj `run`): závěs stolku má stejnou revizi tvaru `r·2c7c1e` jako z příkazové řádky, 7,02 cm³, 20 g,
bez chyby i varování.

### Nalezené chyby MCADu

1. Nýt DIN 660 byl neplatné těleso. Opraveno, `library/rivets-nuts.ts`; všechny rodiny knihovny hlídá `platnost.kernel.test.ts`.
2. Matice „ISO 7040“ a „ISO 10511“ se tiše vložila jako DIN 985 s jinou výškou. Opraveno.
3. „Trhací nýt“ se tiše vložil jako plný. Doplněna rodina ISO 15977; její velikosti šly v okně 3, 4, 5, 6, 2,4 – seřazeno.
4. Šroub v samojistné, přírubové, křídlové a T-matici hlásil „kolizi nelze vyhodnotit“. Nyní závitový záběr.
5. Automatický výkres vynechal poloměr oblouku po obvodu hrany (4× R12) a list nešel vydat. Opraveno, `drawing.ts`.
6. Oko zúženého táhla: R17 zamítnuto jako totéž co šířka 34. Opraveno, `dim-brep.ts`.
7. Řada děr proříznutá drážkou dostala 32 samostatných kót polohy. Nyní jedna rozteč, `w28sedadlo/open-bores.ts`.
8. List se hlásil jako úplný, i když poloha příčných děr v trubce chyběla. Opraveno, `drawing-centers.ts`.
9. Díl pod 0,5 g měl ve výpisu `m=0kg`. Opraveno, `engine/protocol.ts`.
10. Úchylky uložení ležely přes izometrický pohled a list hlásil překryv popisku s vlastními úchylkami. Opraveno, `w28sedadlo/dev-geometry.ts`.
11. U krátkého čepu zůstal popisek přes obrys a polička popisu zajela do sousedního pohledu. Opraveno, `drawing-dims-clear.ts`.
12. „materiál PUR pěna hustota 0,06“ padlo celé do označení a hmotnost zůstala neznámá. Opraveno, `agent.ts`.

Otevřené: knihovna nemá pryžovou průchodku (je jako vlastní díl); výpočet pevnosti je po dílech, ne celý rám; výpočet bočnice trvá
přes pět minut a ukazatel průběhu přitom stojí na 50 %; u dlouhé tenké trubky je nutné počítat polovinu se souměrností; razítka
nemají vyplněné „kreslil“, proto výstupy nesou stav PRACOVNÍ.
