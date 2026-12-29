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
| Scale rovnoměrné i nerovnoměrné (3) | rovnoměrné máme, ale nejde najít; nerovnoměrné chybí | TV27-05 |
| Trim / Divide (3) | máme (Rozříznout, Rozdělit na tělesa) | – |
| Pravé tlačítko na tělese nabídne jen příkazy pro tělesa, filtr výběru Shape (5) | klik nabídl jen úpravy hrany a plochy | TV27-05 |
| Fill Pattern (4) | máme (druh pole Výplň) | – |
| Variable Pattern (4) | chybí | viz „Co chybí a proč“ |

## Stav po vlně 27

| Funkce | Kde to je klikáním | Textem |
| --- | --- | --- |
| Hranol, jehlan (i komolý), klín, prstenec; N 3–100; přes plochy / přes rohy / délka strany | Tvorba › Primitiva ▾ | `nhranol 6 18 7,5` · `jehlan 4 30 20 nahoře 10` · `klín 40 20 15` · `prstenec 40 5` |
| Druhý tvar stojí na vrchu dílu, při Odebrat je zapuštěný; když nic nemění, okno řekne proč (MG27-09) | Tvorba › Primitiva ▾ | v textu se poloha píše |
| Vložit díl jako těleso (otevřená karta, soubor .mncad / STEP / IGES / STL, normálie) | Tělesa › Vložit díl ▾ | `vložit "Čep" v 0 0 0` · `vložit "šroub M8x30"` |
| Aktualizace vloženého dílu – nabídne se, sama se neprovede | lišta nad modelem, okno vloženého dílu | `těleso aktualizovat` |
| Umístit k: plocha na plochu, osa do osy, odsazení, obráceně, natočení, víc dvojic; drží po změně rozměru | Tělesa › Umístit k (dvě kliknutí) | `umístit "Čep" F3 k F12` |
| Sloučit / Odečíst / Průnik, vůle na stranu, ponechat nástroj, barvy zůstane / nástroj, živý náhled | Tělesa › Spojit a odečíst | `odečíst 1 2 vůle 0,1` · `sloučit 1 2` |
| Celé těleso: přesunout, otočit, kopie, pole, zrcadlit, měřítko, smazat | klik na těleso, ⋯ v seznamu těles, karta Tělesa | `pole celé 4 rozteč 20 vynechat 2` · `smazat těleso 2` |
| Pole v modelu: značky kusů (klik = vynechat), − / + počet, šipka rozteče | okno pole | `vynechat 2` |
| Seznam těles s viditelností | strom historie › Tělesa, oko | – |

## Co chybí a proč

- **Kusy pole jako samostatná tělesa.** Kopie z pole patří ke stejnému tělesu (i když se nedotýkají). Samostatné kusy dá Kopie tělesa nebo Rozdělit na tělesa. Změna by přepsala výsledek starších souborů, proto není potichu.
- **Pole s různým rozměrem kusů (Variable Pattern).** Formát pole drží jeden tvar; potřebovalo by vlastní přepočet zdrojového prvku pro každý kus. Zatím: samostatné prvky řízené proměnnou.
- **Nerovnoměrné měřítko** v okně Měřítko není; měřítko je stejné ve všech osách.
- **Vložit celou sestavu jako tělesa.** Vkládá se jeden díl. Ze sestavy nejdřív Sestava › Odvozený díl.
- **Sledování souboru na disku.** Díl vložený ze souboru je vlastní kopie; prohlížeč soubor na disku sledovat nemůže. Nabídka aktualizace platí pro díly otevřené v záložkách.

## Nalezeno cestou, mimo tuto práci

- Náhled bez WebGL (`viewport-soft.tsx`): v sestavě s filtrem Plocha klik vybere celou komponentu místo plochy. Stejně to dělá i sestavení větve bez těchto změn; zkouška `cad-soft-pick` není v bráně. Neopraveno.

## Zdroje

1. ZW3D From Entry to Master – Assembly: https://zwcad.hu/wp-content/uploads/2020/07/12_ZW3D_FromEntryToMaster_Assembly.pdf
2. ZW3D Advanced Modeling: https://lmi.put.poznan.pl/wp-content/uploads/2020/02/Advanced_Modeling.pdf
3. ZW3D Basic Training: https://www.cadinnovative.co.th/download/zw3d/manual/Thai/ZW3D_Basic_Training.pdf
4. ZW3D 2016 What’s New: https://zw3d.zwspain.com/wp-content/uploads/2016/02/WhatsNew_2016_Eng.pdf
5. ZW3D CAD Fundamentals: http://www.3cad.com.au/zw3d/training/CAD_Fundamentals.pdf
