# Pořadí překrývajících se 2D křivek

**Příkaz selhal v textové nabídce i při výběru myší.** Na společných 80 mm zůstala vpředu modrá e2. Podle uloženého pořadí měla být vpředu červená e1. Nový reprodukční model doplňuje dříve předaný případ QA3-B80 o dva objekty stejného druhu na jediné hladině.

## Reprodukce

1. Vznikl testovací výkres `TX4_AuditPoradi` a v něm dvě vodorovné dvoubodové křivky na hladině `0`, obě široké 4 mm. Červená e1 vede od (0,0) do (100,0), modrá e2 od (20,0) do (120,0). Přesné příkazy zachovává `rev_2d_order_vstup.txt`, nativní protokol přípravy `rev_2d_order_pred.json`.
2. Ve výchozím stavu přes červenou jde modrá. Viz `GUI_2D_ORDER_01.jpg`.
3. Příkazový řádek 2D přijal `pořadí e1 dopředu`. Plátno dál ukazuje červený jen první nepřekrytý úsek a modrý zbytek. Viz `GUI_2D_ORDER_02.jpg`, `GUI_2D_ORDER_text.mncad` a `GUI_2D_ORDER_text.svg`.
4. Po návratu do výchozího pořadí příkazem `pořadí e1 dozadu` byl použit pás **Úpravy → Pořadí → Dopředu**. Klik do samostatné červené části e1 a Enter. Rozhraní zaznamenalo výběr jednoho objektu a změnu pořadí jedné entity. Tato větev dopadla stejně. Viz `rev_2d_order_mys.txt`, `GUI_2D_ORDER_03.jpg`, `GUI_2D_ORDER_mys.mncad` a `GUI_2D_ORDER_mys.svg`.

## Výrobní výsledek

Oba nativní soubory po změně obsahují `draft.entities` v pořadí `[e2, e1]`. Každé skutečně stažené SVG přesto nejprve vykreslí cestu s `stroke="#ff0000"` a potom s `stroke="#0000ff"`. Obě mají `stroke-width="12.903226"` ve výstupních souřadnicích. Druhá cesta překreslí stejnou čáru v překryvu modře. Oba exporty jsou bajtově shodné. SHA-256 je `cf2746fdc214bf0e3c8b4641798b8c5c3b264b6845e131e9d976950366a3bf4e`.

Pro tento vektorový výstup je očekávané pořadí cest modrá a po ní červená. Oprava má být viditelná jak v plátně, tak v SVG po obou způsobech vyvolání. Zkouška pokrývá dvě překrývající se křivky. Další formáty ani jiné druhy objektů z ní nelze vyhodnotit.
