# Vypnutí mapy ploch a skrytí hřebenů hran

**Bez mapy a formařské Vypnuto ovládají stejný stav. Skrýt barvy a hřebeny je samostatný příkaz analýzy hran.** V tomto prostředí byly ověřeny přepnuté stavy a číselné výsledky. Viditelné vypnutí barev či hřebenů na povrchu vyžaduje vykreslení podporující WebGL.

Ve zkoušce 4. 12. 2026 byla z nativního archivu otevřena kopie QA-FULL-30 PRECHODOVE_PLOCHY. Obsahuje plošné vysunutí, odsazenou plochu a přechod G1/G2. V pásu Plochy → Návaznost a křivost hran vedla volba Všechny hrany k tabulce deseti hran. Dvě napojené hrany E4 a E7 dosahují G2. Volba Hřebeny zakřivených hran vypsala na E5 i E6 křivost 0 až 0,29372 mm⁻¹ (R nejméně 3,4 mm). Následně byla zapnuta volba Mapa křivosti. [Model](SURF39_kopie.mncad) · [Odečty po jednotlivých krocích](SURF39_stavy.json)

Současně byly otevřeny Nástroje → Formařské nástroje → Plochy. Stav tří tlačítek v Návaznosti byl čten podle viditelného zvýraznění, ve formařské analýze podle skutečně vybraného rádiového tlačítka. Každý řádek zachycuje nový stav po běžném kliknutí v panelu Návaznost. [Přímé odečty z obou panelů](SURF39_jedna_mapa.json)

| Akce v panelu Návaznost | Zvýrazněný režim Návaznosti | Zaškrtnutý režim formařských ploch |
|---|---|---|
| Zebra | Zebra | Zebra |
| Mapa křivosti | Mapa křivosti | Mapa křivosti |
| Skrýt barvy a hřebeny při aktivní mapě | Mapa křivosti | Mapa křivosti |
| Bez mapy při aktivní mapě | Bez mapy | Vypnuto |

**Bez mapy.** Kliknutí odznačilo Mapu křivosti a přepnulo formařský panel na Vypnuto. Číselné výsledky E5/E6 a tabulka návaznosti zůstaly k dispozici. Jde o alternativní cestu k existující volbě NFP-01. Stejně byly doloženy dvě cesty ke společným režimům NFP-02/Zebra a NFP-03/Mapa křivosti.

**Skrýt barvy a hřebeny.** Příkaz byl použit po analýze všech hran, výpočtu hřebenů a aktivaci mapy. Mapa zůstala aktivní v obou panelech a číselné výsledky zůstaly stejné. Příkaz proto nelze zaměnit s přepínačem Bez mapy. Aplikace výslovně uvádí omezení softwarového náhledu pro mapy i hřebeny křivosti. V centrální a pravé části plátna mimo panel (1 155 × 950 px) nebyl po stisku Skrýt barvy a hřebeny změněn žádný z 1 097 250 pixelů. Snímek předem zobrazoval běžný povrch bez ověřitelného vykreslení hřebenů. Nelze potvrdit, zda by na podporovaném vykreslení příkaz odstranil právě zobrazené barvy hran a hřebeny. [Omezení uvedené aplikací](SURF39_omezene_zobrazeni.txt) · [Přesné porovnání pixelů](SURF39_porovnani.json) · [Před skrytím](SURF39_3_hrebeny_a_mapa.jpg) · [Po skrytí](SURF39_4_skryt_vrstvy_pri_mape.jpg) · [Po vypnutí mapy](SURF39_5_bez_mapy_s_hrebeny.jpg)
