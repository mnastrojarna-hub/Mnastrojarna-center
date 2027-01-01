# Velké dopravní letadlo po podsestavách – zkušební sestava MCADu

Smyšlené letadlo pro zkoušky (plán LT28-14 až 30), rozměry jsou vymyšlené, nejde o žádný skutečný typ.
Postup každé podsestavy: textem přes vzdálené připojení, klikáním v prohlížeči, porovnání, funkce, výkresy, chyby, vložení.

## podvozek (LT28-19)

| Díl | Ručně spočtený objem | MCAD textem (MCP na webu) | Klikáním |
| --- | --- | --- | --- |
| kolo.txt – polovina kola vnitřní, usazení ložiska Ø210 | 19 391,00 cm³ | 19 391 cm³, STEP i výkres v pořádku | čeká |
| kolo-vnejsi.txt – polovina kola vnější | 16 604,62 cm³ | 16 604,62 cm³, STEP i výkres v pořádku | čeká |
| naprava.txt – náprava kol, čepy Ø140 | 17 074,18 cm³ | 17 074,18 cm³, STEP i výkres v pořádku | čeká |

První verze kola a nápravy (bez usazení ložisek) prošla textem i klikáním se stejným objemem na 0,01 cm³.

### Nalezené chyby

1. Kolo z EN AW-2014 se vážilo s 2,70 místo 2,80 g/cm³ (o 3,7 % lehčí). Opraveno, `w28motor/alu-density.ts`; stejně doplněny další letecké slitiny.
2. Program neznal 300M, 4340, 15-5PH, 17-4PH a hliníkový bronz (hmotnost neuvedl). Opraveno, `agent-strict.ts`.
3. Vytvrditelné, martenzitické a duplexní nerezy se počítaly s 7,95 místo 7,7 až 7,8 g/cm³. Opraveno.
4. Knihovna tiše vložila jinou velikost: „KM 28“ → pojistná matice M8, „kuželíkové ložisko 140“ → 30206. Oprava: každé číslo dotazu musí na vybraném dílu sedět.
5. V knihovně chybí velká kuželíková ložiska (32028), matice KM a hřídelové těsnění Ø170.
