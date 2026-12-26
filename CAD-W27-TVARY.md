# Vlna 27: práce s 3D tvary (TV27) – srovnání se ZW3D

Zadání: `CAD-PLAN-VLNA-26.md`, kapitola 6.12c. Tabulka vznikla **před** úpravami: MNCAD se prošel klikáním (PC 1440 × 900 i telefon),
ZW3D se ověřoval jen ve veřejných návodech uvedených dole. Co v nich není, je označené „nenašel jsem“ a nic se o tom netvrdí.

## Výchozí stav (před vlnou 27)

| Funkce ZW3D (zdroj) | MNCAD před úpravou | Co se s tím udělalo |
| --- | --- | --- |
| Primitiva kvádr, válec, koule… (3) | máme | – |
| Hranol / jehlan s N hranami, klín, prstenec jako primitivum – v ZW3D nenašel jsem | chybí | TV27-01 |
| Táhla rozměrů primitiva v modelu – v návodech nenašel jsem popis | chybí (jen čísla ve formuláři) | TV27-01 |
| Vložený díl hned sloučit do aktivního dílu: Component › Merge, volby Base / Add / Remove / Intersect (1, 2) | chybí – vložit díl šlo jen do sestavy | TV27-02 |
| Zarovnat díl hned po vložení, Align Component (1) | jen v sestavě | TV27-03 |
| Kopie bez vazby na originál × s vazbou, přepočet před / po (1); Associative Copy (4) | chybí | TV27-02 |
| Combine Shape: Add / Remove / Intersect, volba ponechat odebírané těleso (3) | máme, ale nejde najít – „Sloučit tělesa“ bylo schované za šipkou u Rozříznout, dva seznamy názvů, otevřelo se hned s chybou | TV27-04 |
| Move / Copy: Dynamic, Point to Points, Along a Direction (3, 5) | máme jen pro aktivní těleso, bez kopie jedním krokem | TV27-05 |
| Pattern Geometry – pole celých těles: lineární, kruhové, mnohoúhelník, po křivce, bod–bod, na ploše (3, 4) | máme 5 druhů, ale jen pro prvky; celé těleso opakovat nešlo | TV27-05 |
| Vynechání kusu pole klepnutím (Toggle) (3, 4) | chybí | TV27-05 |
| Mirror Geometry × Mirror Feature (3, 4) | máme pro aktivní těleso a pro prvky | TV27-05 |
| Scale rovnoměrné i nerovnoměrné (3) | máme, ale nejde najít | TV27-05 |
| Trim / Divide (3) | máme (Rozříznout, Rozdělit na tělesa) | – |
| Pravé tlačítko na tělese nabídne jen příkazy pro tělesa, filtr výběru Shape (5) | klik nabídl jen úpravy hrany a plochy | TV27-05 |
| Fill Pattern, Variable Pattern (4) | chybí | viz „Co chybí a proč“ |

## Zdroje

1. ZW3D From Entry to Master – Assembly: https://zwcad.hu/wp-content/uploads/2020/07/12_ZW3D_FromEntryToMaster_Assembly.pdf
2. ZW3D Advanced Modeling: https://lmi.put.poznan.pl/wp-content/uploads/2020/02/Advanced_Modeling.pdf
3. ZW3D Basic Training: https://www.cadinnovative.co.th/download/zw3d/manual/Thai/ZW3D_Basic_Training.pdf
4. ZW3D 2016 What’s New: https://zw3d.zwspain.com/wp-content/uploads/2016/02/WhatsNew_2016_Eng.pdf
5. ZW3D CAD Fundamentals: http://www.3cad.com.au/zw3d/training/CAD_Fundamentals.pdf
