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

Díly od pneumatiky dolů prošly textem v místním programu, přes MCP na webu zatím ne. Objem od `valec-vnitrni` dolů počítala
nezávisle mřížka bodů (ne vzorce), proto rozdíly do 0,1 %.

Rozložení (mm): osa nápravy X, vzpěra Z, let Y. Zatahování kolem osy (x 0, z 2200) o 90° ke +x: válec zatahování má na vzpěře
bod (200; −200), pevný bod (400; 900), délka 1118 → 728. Boční vzpěra má na vzpěře bod (190; −640), pevný bod (910; 320), dva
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
