# Souřadný systém TV-039 · ověření šikmé soustavy

**Stav: blokován při ověření skutečné orientace místních X a Y.** Běh 4. 12. 2026 doplňuje původní zkoušku na [AX_Reference](../../pokracovani_01/axes/VERDIKT.md). Tentokrát žádná z místních os není globální X, Y ani Z.

V kopii kvádru 60 × 40 × 20 mm byl ponechán střed soustavy O = (12; 17; 9) mm. Přes nabídku prvku Souřadný systém 1 → Upravit parametry byl ve dvou samostatných voličích nastaven vstup Vektor (čísla). Pro směr Z byl zadán (2; 1; 2), pro směr X (1; 2; −2). Po potvrzení byla znovu otevřena definice. Panel CADu uvedl **„souřadný systém: bod 12; 17; 9 · směr 0,67; 0,33; 0,67“**. Potvrdil tedy počátek a normalizovaný směr Z. Po uložení má nativní soubor samostatný prvek csys tuwugjs se dvěma skutečně zadanými vektory. Panel zobrazil pouze jeden výsledný směr.

| Osa | Výpočtem očekávaný jednotkový vektor | Co vrátil CAD |
|---|---|---|
| Z | (⅔; ⅓; ⅔) | Vypočtený směr (0,67; 0,33; 0,67) v panelu. |
| X | (⅓; ⅔; −⅔) | V modelu uložena vstupní čísla (1; 2; −2), samostatný výsledný směr chybí. |
| Y | (−⅔; ⅔; ⅓) | Vektorový součin Z × X představuje očekávání; CAD výsledný směr nevypsal. |

**Pokus navázat měřitelnou geometrii.** Kontext rámce v historii nabízí upravit parametry, přejmenovat, potlačit, duplikovat, přesunout v historii a smazat. V původním ověření přes deklarovanou ruční cestu Skica / Rovnoběžně s plochou už nebylo možné přiřadit XY tohoto prvku. Jako další samostatný vstup byla v této revizi použita veřejná modelovací konzole. Na aktivním rámu byl proveden příkaz `skica rovina "Souřadný systém 1": obdélník 9 6`. Zamýšlený obdélník se dvěma různě dlouhými stranami měl umožnit změřit orientaci X i Y. Příkaz skončil přesným sdělením **„pomocná rovina ‚Souřadný systém 1‘ v dílu není – pomocné roviny: žádné (vytvoří ji např. prvek datum)“**. Před i po pokusu zůstal v oficiálním protokolu počet prvků 2 a objem kvádru 48 cm³. Skica nevznikla. Softwarový náhled zobrazení pomocných os podle vlastní nápovědy neposkytuje.

Pro konstruktéra by pomohl buď výstup úplné vypočtené trojice os, nebo výběr XY roviny rámce při založení skici odpovídající příslibu v jeho vlastním panelu. Výsledek platí pro tuto zaznamenanou konfiguraci a dvě prověřené cesty. Neoznačujeme celý rám jako vyhodnocený podle správně zapsaných parametrů.

- [Vstupní model se šikmými směry](CS_sikmy.mncad)
- [Panel se skutečně vypočteným počátkem a směrem Z](CS_sikmy_panel.txt)
- [Nabídka na prvku souřadného systému](CS_kontext_sikmeho.txt)
- [Přesné vstupy do konzole](CS_pokus_skica_rovina.txt)
- [Oficiální výsledek tří kroků v CADu](CS_pokus_skica_rovina.json)
