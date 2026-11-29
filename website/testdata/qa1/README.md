# Zkušební data QA-1 (28.–29. 11. 2026)

Vlastní zkušební sestava majitele postavená celá v GUI (není to zákaznický díl). Slouží k reprodukci nálezů z reportu QA-1,
viz `CAD-PLAN-VLNA-24.md`, kapitoly 4.5 a 4.7. **Vadné modely jsou důkaz chyby, ne výrobní podklad.**

| Soubor | K čemu |
| --- | --- |
| `reprodukce/QA_B01_SKOREPINA_UKOS2_T5_NEPLATNA.mncad` | Q-B01: skořepina na tělese s úkosem 2° je neplatná |
| `reprodukce/QA_B03_HRIDEL_DRAZKA8_H4_FILLET05_NEPLATNY.mncad` | Q-B03: drážka pro pero – přesná kontrola 3 vadné plochy |
| `reprodukce/QA_B03_SESTAVA_8K_PO_TESTECH.mncad` | mezistav sestavy po testech |
| `modely/MN-QA_SESTAVA_13K_VYKRES_POHYB_GUI.mncad` | hlavní sestava 13 komponent s výkresem a pohybem (Q-B02, Q-B06, Q-B07, Q-U06–Q-U08, Q-U10, Q-U11) |
| `modely/MN-QA-01_SKRIN_GUI_S_VYKRESEM.mncad` | skříň s výkresem a tabulkou děr (Q-B04, Q-B05, Q-U09) |
| `modely/MN-QA-02_HRIDEL_GUI_NEPLATNY.mncad` | hřídel s vadnou drážkou (Q-B03, Q-B06) |
| `modely/MN-QA-03…07` | kolo, plechový kryt, rotor, rám, pouzdro s výkresem |
| `report/REGISTR_NALEZU.csv`, `report/MATICE_POKRYTI.csv` | registr 19 nálezů a matice 55 zkoušek (co prošlo, co ne, co se netestovalo) |
| `report/MN-QA_SESTAVA_KUSOVNIK_13K.csv`, `report/MN-QA_POHYB_0-90_GUI.csv` | kusovník a průběh pohybu z testu |

Exporty (STEP 7 MB, PDF, DXF, DWG) zde nejsou – vytvoří se znovu z modelů.
