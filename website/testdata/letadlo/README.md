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
| valec-vnitrni.txt – vnitřní válec | 24 201,60 cm³ | 24 201,60 cm³, 190,0 kg | zatím ne |
| valec-vnejsi.txt – vnější válec s čepy | 52 385,97 cm³ (číselně, mřížka) | 52 384,95 cm³, 411,2 kg | zatím ne |

Devět dílů od pneumatiky dolů prošlo textem v místním programu, přes MCP na webu zatím ne.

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
