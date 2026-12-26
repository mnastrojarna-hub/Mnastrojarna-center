# Přesné úchopy samostatného 2D editoru

Živé zkoušky 4. 12. 2026 proběhly na zkušebním dokumentu Nový 2D výkres. Přípravek vznikl obvyklými příkazy 2D příkazového řádku, výběrem úsečky myší a vytvořením bloku v grafickém rozhraní. Před měřením obsahoval 21 entit, po měření 31. Ponechána byla jediná aktivní předvolba uchopení pro každou čáru.

**Geometrie pro měření.** Referenční vodorovná úsečka od (−14,20) do (−4,20), svislá od (−7,17) do (−7,25), kružnice R4 se středem (−9,41) a bod (−16,37). Vytvořit blok → QA_OSNAP → základní bod (1,34) → klik na úsečku od (1,34) do (4,34) → Převést nahradilo původní úsečku vložením bloku.

**Postup.** Režim se zapnul v nabídce spodní šipky. Tab a mezerník umožnily deaktivovat ostatních devět před tím, než se spustila Čára. Po zadání prvního bodu následoval obyčejný levý klik záměrně několik pixelů mimo vypočtený cíl. Čáru ukončil Escape až po přidání segmentu. Potom byla každá z deseti měřicích úseček samostatně vybrána. Z jejího panelu Vlastnosti se odečetlo konkrétní ID, počátek, konec, délka a úhel.

**Vada B91 se projevila i v tomto běhu.** Obyčejné kliknutí na nezaškrtnuté Nejbližší zavřelo nabídku. Po opětovném otevření zůstalo pole prázdné. Na pozicích středů všech deseti zaškrtávátek překrývá nabídku stejná neviditelná vrstva. Tab a mezerník stavy skutečně změnily. Samotné umisťování bodů v ploše kresby pak fungovalo myší. Reprodukce a výpis překryvu se nacházejí v uchopy_2d_nabidka.json.

| ID a režim | Měřicí entita | První bod v mm | Souřadnice kurzoru bez úchopu (přibl.) | Očekávaný účinek | Skutečný konec v mm |
|---|---|---|---|---|---|
| 2DUI-008 · Koncový bod | e95 | (52, 28) | (-13.8429, 19.7967) | Levý konec kontrolní úsečky | (-14, 20) |
| 2DUI-009 · Polovina | e96 | (52, 30) | (-8.819, 19.7967) | Střed úsečky od (−14,20) do (−4,20) | (-9, 20) |
| 2DUI-010 · Střed | e97 | (52, 32) | (-8.819, 40.8491) | Střed kružnice R4 | (-9, 41) |
| 2DUI-011 · Kvadrant | e98 | (52, 34) | (-8.819, 44.7964) | Horní kvadrant kružnice R4 | (-9, 45) |
| 2DUI-012 · Průsečík | e99 | (52, 36) | (-6.8453, 19.7967) | Průsečík vodorovné a svislé úsečky | (-7, 20) |
| 2DUI-013 · Kolmo | e100 | (-12, 31) | (-11.8094, 19.7967) | Patka kolmice z (−12,31) na vodorovnou úsečku | (-12, 20) |
| 2DUI-014 · Tečně | e101 | (-5, 30) | (-4.8118, 40.8491) | Tečna z (−5,30) na R4 se středem (−9,41) | (-5, 41) |
| 2DUI-015 · Nejbližší | e102 | (52, 38) | (-10.4936, 19.6771) | Kolmý průmět samotného kurzoru na úsečku y=20 | (-10.49322290739945, 20) |
| 2DUI-016 · Uzel | e103 | (52, 40) | (-15.8166, 36.842) | Existující bod entity POINT v (−16,37) | (-16, 37) |
| 2DUI-017 · Bod vložení | e104 | (52, 42) | (1.1691, 33.7918) | Vkládací bod reference bloku QA_OSNAP v (1,34) | (1, 34) |

V přepočtu kurzoru na model byly použity dva přímé odečty stavového řádku při přesunu na prázdnou část plátna. Na (1160,580) px ukázal (45,5474;29,4856) mm, na (1260,680) px ukázal (51,5283;23,5048) mm. Přepočet koriguje pouze polohu nezachyceného kurzoru. U Nejbližší je rozdíl přepočtené a zaznamenané souřadnice x menší než 0,001 mm, zachycená souřadnice y je přesně 20.

**Doklady.** uchopy_2d_zive.json uchovává každý vstup, pozici kliku v pixelech, stav všech přepínačů a stav počitadla entit. uchopy_2d_vlastnosti.json obsahuje přímé výpisy panelů všech deseti entit po ukončení kreslení. uchopy_2d_vlastnost_e104.jpg dokumentuje vybranou poslední úsečku a uchopy_2d_nabidka.jpg polohu nabídky. Příkaz Kopírovat dokument (JSON) poskytl přímou nativní kopii uchopy_2d_vysledek.mncad. V jejích 31 entitách byly po souřadnicích znovu porovnány všechny úsečky e95 až e104 s panelem vlastností. Všech dvacet koncových souřadnicových párů se shoduje, včetně přesné projekce u e102. Referenční kružnice je e90, vložený blok QA_OSNAP je e94. Po měření byly obnoveny původní předvolby úchopů (uchopy_2d_obnova_nastaveni.json).
