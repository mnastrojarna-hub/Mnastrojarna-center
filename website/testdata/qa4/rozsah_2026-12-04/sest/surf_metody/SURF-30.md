# SURF-30 · Výplň N-stran, G0, šest hran zalomené smyčky

**SELHAL.** Nová výplň má správných šest prostorových hraničních úseček. V přesné kontrole STEP však nová plocha nevyhověla na všech šesti hranách.

## Reprodukce

1. Otevřít pracovní kopii původního projektu a potlačit původní prvek „Záplata z hran 1“. Zůstane plošné vysunutí lomeného profilu ve tvaru L, dlouhé 20 mm. Vodorovná stěna má 200 mm², kolmá stěna 100 mm². Původní obálka je 20 × 10 × 5 mm. [Výchozí model](QA3_SURF141_ZAPLATA_PROSTOR_SMYCKA_6.mncad) · [Potlačení původní záplaty](01_puvodni_zaplata_potlacena.txt)
2. V pásu Plochy otevřít **Výplň N-stran (G0/G1/G2)**. Kliknout G0 – jen dotyk, ponechat vypnuté sešití, v seznamu zaškrtnout E1, E2, E4, E5, E6, E7. E3 je vnitřní hrana společná oběma stěnám a zůstane nezvolená. Dát Hotovo a OK. [Výběr všech šesti hran](02_vyber_sesti_hran.txt)
3. Očekávaný výsledek je jedna nová platná plocha ohraničená celou smyčkou. CAD vytvořil potvrzený prvek Výplň N-stran 1, revize 501416. Nová obecná plocha má podle UI 1 584 mm², střed (10; −7,2; 12,9) a obálka zobrazená pro celý model narostla na 20 × 35,8 × 28,2 mm. Původní rovinné stěny zůstaly zachované. [Nativní model](SURF_30_VYPLN_G0_6_HRAN.mncad) · [Výpis všech tří ploch po obnovení kopie](06_rozpis_ploch_po_vyplni.txt)
4. V Soubor zvolit STEP AP214. Z čistě načtené kopie vznikl STEP o délce 72 300 B. GUI po zpětném načtení hlásí dvě volné skořepiny a nula těles. To odpovídá otevřenému plošnému modelu a samo o sobě neprokazuje chybu. U prvního pokusu havarovala karta prohlížeče, opakování z uložené kopie uspělo. [První pokus](05_export_STEP_projev.txt) · [Dokončený export](12_export_opakovany_uspesny.txt) · [STEP k reprodukci](SURF_30_VYPLN_G0_6_HRAN.step)

## Přesný výsledek

Při novém importu v nezávislém OpenCascade byly obě výchozí rovinné plochy přesně platné. Nová BSpline o ploše 1 584,0417 mm² má jednu smyčku ze šesti úseček. Jejich délky a koncové body odpovídají šesti vybraným hranám. Přibližná kontrola ji přijímá. Přesná kontrola pomocí `BRepCheck_Analyzer(face, True, False, True)` ji označí za neorientovatelnou. Pro všech šest hran v kontextu plochy vrací `BRepCheck_InvalidCurveOnSurface` a `BRepCheck_InvalidSameParameterFlag`. Při předání volné plochy do CAM nebo následnému sešití proto chybí geometricky platný podklad. [Úplný výstup včetně jednotlivých hran](OCCT_vypln_G0.json) · [Opakovatelná kontrola](kontrola_step.py)

Tento výsledek přísluší příkazu PL-020 v režimu G0 na jedné konkrétní prostorové smyčce. Původní příkaz PL-011 používá jiný prvek. Nativní model zachovává původní potlačenou Záplatu a samostatnou aktivní Výplň.
