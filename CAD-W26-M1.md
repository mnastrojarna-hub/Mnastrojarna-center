# Vlna 26 – stopa M1: zpětné ověření starých bodů

Stav k 26. 12. 2026, větev `claude/w26-m1`. Bod je uzavřený jen podle skutečného běhu (test, CLI nebo prohlížeč). Kde důkaz chybí, je to napsané.

## M26-06: 14 částečných bodů z `CAD-M1-OPRAVY.md`

| Bod | Stav | Co platí | Mez / co zbývá | Důkaz |
| --- | --- | --- | --- | --- |
| 2 | opraveno | Obecná analýza stupňů volnosti: příkaz `sestava volnosti` a tlačítko Stupně volnosti (volný díl 6, soustředná 2, vzdálenost 3). | Vědomá mez: dynamika bez skoku motoru začíná z uložené polohy, protože je to skutečný přechodový děj; kvazistatika na nerovnováhu upozorní ⚠. | `w26m1/volnosti.test`; e2e `cad-w26-m1` |
| 3 | opraveno | Fáze fungují i v dynamice, dřív ✗. | Vědomá mez: začátek fáze při dotyku se určuje na zlomek kroku (dřív naměřeno asi 5 ms); `tam a zpět` je sinus. Na skutečném modelu M1 neověřeno (data nejsou v repozitáři). | `w26m1/dynamika-faze.test`; e2e `cad-w26-m1` |
| 4 | opraveno | Podmínka uprostřed kroku s vypnutými kolizemi dá `removed=314.159`. Nástroj smí být podsestava, `při vazba` jde i na vazbu bez motoru a na potlačenou vazbu (jen měří). Jeden krok se píše „v kroku 6“. | Obrobek musí být díl. | vlastní běh CLI; `asm-w15`, `r6-fix-spring-drift`; e2e `cad-w26-m1` |
| 6 | opraveno, s mezí | Vůle při rotaci 0,7506 mm souhlasí s výpočtem. Klouzavý dotyk vedení je ℹ `clash.guide`, ne nález. | Vědomá mez: 3D úsečka minima se kreslí jen v polohách kroků (číslo minima mezi kroky je správné). Na M1 neověřeno. | vlastní běh CLI (rotace) |
| 8 | opraveno | Neplatné polohy po zastavení na mezi hlásí všechny kroky, dynamika netvrdí splněné vazby. | – | `w22/r7-m-kernel`, `w22/r7b-m` |
| 10 | opraveno | Seznam vazeb rozlišuje hlavní zdvih a vedení. | Výkon zkušebního posunu na asi 100 komponentách dál není samostatně měřen. | `w22/r7-m` |
| 16 | opraveno | Živý web na `?diag` odpovídá v pořádku, krátký odkaz funguje. | Vědomá mez: u šifrovaného odkazu nejde useknutí odlišit od špatného hesla. | dotaz na živé `?diag`; testy r7-a |
| 17 | opraveno | Sestava 100 dílů na A1: 0 křížení odkazů, 0 překryvů. | Vědomá mez: odkaz přes geometrii cizích dílů se nepočítá (ISO 6433). Na M1 neověřeno. | korpus 79f |
| 18 | opraveno, s mezí | Šikmá díra se zakótuje a výkres se vydá (100/100, PDF ověřeno). | Vědomá mez: skica v šikmé rovině zůstává ⚠ „nezkontrolováno“, nikdy falešné ✓. | vlastní běh CLI s exportem PDF |
| 19 | opraveno | Příkaz `výkresy dílů` založí listy vyráběných dílů sám. | – | vlastní běh CLI |
| 20 | opraveno | `přepočítat vše` funguje; ztracenou dosedací plochu pružiny, hranu i vrchol jde vybrat znovu klikem do modelu, s WebGL i bez něj. | – | korpus 78, `greens-d`; e2e `cad-w22-a2` 149/0 (běh 51938625151), nově v `ci-seznam.txt` |
| 22a | opraveno | Závity šroubovicí M36×3 (vnější i vnitřní), M64 a M100×6 jsou platné i po zpětném načtení STEP. | – | `w26m1/zavit-velky-kernel.test` 4/4 |
| 22g | opraveno, s mezí | Zastaralou kopii dílu v sestavě hlásí ⚠ `asm.stale-copy`, obnoví ji `sestava obnovit`. | Čeká na rozhodnutí majitele: samočinné propsání údajů dílu do sestavy. | vlastní běh CLI |
| 22h | opraveno, s mezí | Neúspěšné exporty se ukládají do dokumentu (`exportFailures`), průběh je po dílech. | Vědomá mez: převod jednoho STEP je jedno volání jádra bez vnitřního průběhu. | `w22/r7-a-kernel`; `w26vykon/asm-jobs` |

## M26-08: otevřené podbody vlny 25

| Bod | Stav | Co platí | Mez / co zbývá | Důkaz |
| --- | --- | --- | --- | --- |
| A15 | opraveno teď, s mezí | Překryté kopie kruhového pole (od 20 %) dají ⚠. „16 lopatek“ v zadání bez lopatek v modelu už není HOTOVO, ale K POTVRZENÍ; dřív to prošlo. | Tvar lopatky MNCAD se zadáním neporovná, jen počet. Část kroků myší v e2e zadává text. | `w26m1/pole-prekryv-kernel.test`, `w26m1/zadani.test`, běh CLI před a po |
| A18 | částečně | `prvek rib / datumAxis / datumPoint / csys` bez údajů poradí použitelný zápis. Otevřený bod výkresu jmenuje kótu číslem `a5`, které příkaz přijme, místo vnitřního id. | Prázdný díl má v kusovníku dál řádek „—“ (vedle ⚠ `asm.empty-part`). Vzorce ve všech číselných polích jsem znovu neprocházel. | `w26m1/tisice.test`, běh CLI |
| A21 | opraveno teď, s mezí | Čte se změna samotného druhu materiálu („Místo S235 použít hliník“, dřív falešné HOTOVO), směr natočení děr a počet lopatek, žeber a drážek. | Kritéria odložené sady Y nejsou splněná, zapsáno ve vlně 25. | `w26m1/zadani.test` |
| A22 | částečně | Závisí na R24. | Stejná mez jako R24. | – |
| R24 | vědomá mez | Cíl verze 1 splněn podle rozhodnutí majitele z 19. 12. (89,4 % zachycení, 2,4 % planých bloků). | Dlouhodobých 99 % splněno není. | měření vlny 25, teď neopakováno |

## N19-02 a N19-04: velké sestavy

| Bod | Stav | Co platí | Mez / co zbývá | Důkaz |
| --- | --- | --- | --- | --- |
| N19-02 | hotovo | Export 249 MB se zpětnou kontrolou prošel za 230,7 s při 5,6 GB s `--max-mem 8000`. | S menším limitem skončí běh hláškou s doporučeným limitem. | měření stopy výkon, `CAD-W26-VYKON.md` (sám neopakováno) |
| N19-04 | opraveno teď | Výkres A0 sestavy se 460 výskyty: 316 řádků kusovníku, 316 pozic, 0 překryvů, PDF 3,5 MB i STEP 25 MB s kontrolou v pořádku, 172,9 s, 3055 MB. | Potřebuje `--max-mem` nad výchozích 2048 MB; jinak ✗ `run.memory`, kód 6. Když dochází paměť celému stroji, běh se zastaví sám s hláškou. | běh CLI nad syntetickým modelem, `watchdog.test`, `mem-budget.test` |

## Chyby nalezené při ověřování

- **Sestavu větší než 1 m nešlo vyexportovat jako výkres.** Kóta „3 225,25“ se četla jako 3. Kóty se teď píšou bez mezery mezi tisíci (`w26m1/tisice.test`).
- Na telefonu přehrávací lišta zakrývala tlačítko „Přidat operaci“ (e2e `cad-w26-m1`, 390 px).

## Co se změnilo v chování

- Kóty na výkresu nemají oddělovač tisíců: „3225,25“.
- Nová upozornění: ⚠ překryté kopie kruhového pole, ℹ `clash.guide`.
- Předání může skončit K POTVRZENÍ nebo NESHODA tam, kde dřív bylo HOTOVO: druh materiálu, směr natočení, počet lopatek, žeber a drážek.
- Běh CLI se zastaví sám, když má stroj méně než 350 MB volné paměti a běh drží přes 800 MB.
- Jeden krok se píše „v kroku 11“, ne „v krocích 11“.
