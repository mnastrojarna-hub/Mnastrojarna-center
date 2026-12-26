# MN CAD · funkční audit pro vývojáře

**Uzavřeno 3. 12. 2026. Ze 772 rozlišených příkazů prošlo 668, selhalo 91, blokováno 13, neověřeno mimo blokace 0.** Pro 759 příkazů (98,3 %) je doložen funkční výsledek. U ostatních třinácti je níže konkrétní překážka. Jmenovatel odpovídá zjištěným příkazům testovaného uživatelského rozhraní. Každý výsledek platí pro uvedený vstup a pracovní režim. Více přístupových cest ke stejnému výsledku, katalogové velikosti a hraniční zkoušky se do počtu znovu nepřičítají.

## Co opravit před předáním výrobních dat

| Vada | Jak ji zopakovat | Pozorovaný dopad | Podmínka pro uzavření |
|---|---|---|---|
| B41 · rozměr ve STEP | U kvádru 80 × 40 × 10 přejmenovat proměnnou `delka` na `L` a exportovat STEP. | Dva odkazy zůstanou neplatné. Export projde zelenou kontrolou. Soubor obsahuje 60 × 40 × 10 a objem 24 000 místo 32 000 mm³. | Přejmenování aktualizuje závislosti. Nevyřešený parametr zabrání vydání geometrie jako platné. |
| B32/B33 · rozvin pro pálení | Na symetrickém plechu 120 × 80 × 3 vytvořit ve střední rovině otvor Ø20 a čtverec 20 × 20. Rohovou úlevu 10 zadat klikem na vrchol, přidat lem a rozvinout. | Otvory z 3D v rozvinu i SVG chybí. Úleva z rohu se objeví jako celý čtverec uprostřed tabule. | Zpětně porovnat obrys, počet vnitřních smyček a souřadnice úlev s výchozím dílem. |
| B37/B128/B130 · zastaralý výkres | Změnit revizi TEST na TEST-B, opustit pole a ihned exportovat PDF. U SVG samostatně změnit číslo výkresu nebo zapnout skryté hrany a ihned exportovat. | PDF obsahuje TEST. V doložených případech SVG chybělo číslo nebo všech 205 nově zobrazených čar. | Export čeká na aktuální list. Porovnat text a hrany ve staženém souboru s potvrzeným stavem. |
| B06 · přepsání existujícího dílu | Nechat otevřený pastorek přímého soukolí m2, z20/50. V nové záložce vytvořit šikmé m2, z20/40, β25°. | Bez dotazu se přepsal původní pastorek. Revize 08a4ab se změnila na d31642. | Nový díl dostane vlastní identitu. Opakování s totožným názvem zachová původní díl i sestavu. |
| B02 · cyklická rovina | V přiloženém modelu upravit Rovinu 5 s odkazem na sebe. Změnit odsazení z 0 na 5 mm. | Z bez dalšího vstupu rostlo z 25 přes 290 na 1 260 mm. Uložení čekalo na přestavbu a muselo se zrušit. | Odmítnout cyklus před potvrzením. Poslední stabilní model půjde uložit. |
| B93/B94 · vazby sestavy | Pro Kolmo vybrat kliknutím rovinné čelo volného čepu a rovinu základny. U Šířky vybrat dvě kolmé stěny drážky nebo stejnou stěnu dvakrát. | Kolmo ohlásí konflikt 100 mm, ačkoli ruční otočení o 90° dává řešení. Šířka naopak vyhodnotí nesprávné reference jako splněné. | Vyřešit orientaci, ověřit přípustnost dvojic a vykazovat úhlovou odchylku v úhlových jednotkách. |
| B09 · automaticky vytvořené převody | Uložené hypoidní soukolí z11/41, odsazení 25 mm, levé β45°, podrobit kontrole kolizí. V samostatném šnekovém modelu m2, q8, 4/28 spustit přesnou kontrolu kola. | Hypoidní sestava má v kontrolované poloze průnik 6,1 mm³. U šnekového kola bylo neplatných 84 z 227 ploch. | Ověřit konkrétní generované díly a výchozí vzájemnou polohu před vydáním sestavy. |
| B134/B135 · výrobní tabulky | Vyexportovat řezný seznam svařence a strukturovaný kusovník vnořené sestavy. Porovnat se stejnými řádky v panelu. | Kolmý konec profilu má v UI 90°, v CSV 0°. Konvence není rozlišena. U podsestavy zmizí v CSV druh „vyráběný“. | Jednoznačně označit vztažný směr řezu. Zachovat význam a hodnotu polí od obrazovky až po CSV. |

## Co konstruktéra stojí kliknutí navíc

- **Vazby a reference.** V testovaném softwarovém zobrazení šlo ve vazbě kliknout na plochu. Pro některé hrany a vrcholy panel odkazoval na číslovaný seznam. U stopy bodu studie bylo třeba znát místní souřadnice. Umožnit kliknout na konkrétní hranu, roh či bod a zvýraznit přesně vybranou referenci (U114, U143).
- **Řady svarů.** Po výběru plochy musel konstruktér odvodit posun řady od středu. Chyběl první a poslední bod nebo vzdálenost od vybrané hrany. Náhled středů by dovolil ověřit směr ještě před potvrzením (U39).
- **Oprava procesního kroku.** Dvojklik na existující procesní operaci neotevřel její parametry. Panel nabídl odebrání a opětovné zadání. Zpřístupnit editaci stejného kroku se zachováním nástroje, obrobku a hodnot (U145).
- **Nastavení přenosu a výběru.** V běžném 2D panelu nebylo před potvrzením poznat, které vlastnosti se přenesou. U polárního trasování zůstal po volbě 30° myší krok 45°. Zobrazit aktivní sadu a ověřit úhel skutečně nakreslené úsečky (U81, B91).
- **Výrobní list.** Automatické listy soukolí vyžadovaly doplnění identifikace a tolerancí pro výrobu. U dvou různých oček pružiny měla výkresová tabulka jen první. Kontrolovat úplnost podle typu dílu, včetně razítka, tolerancí a výrobně významných odlišností (blok 155, B129). Tabulka uložení Ø20h6 naopak prošla v listu i exportu, včetně nezávislého nastavení jedné kóty (blok 161).

## Pokrytí podle skutečných pracovních oblastí

| Oblast | Prošlo | Selhalo | Blokováno | Neověřeno | Celkem |
|---|---:|---:|---:|---:|---:|
| Díl | 4 | 1 | 1 | 0 | 6 |
| Díl · Data | 26 | 3 | 0 | 0 | 29 |
| Díl · Historie | 9 | 0 | 0 | 0 | 9 |
| Díl · Nástroje | 25 | 5 | 3 | 0 | 33 |
| Díl · Plech | 17 | 3 | 0 | 0 | 20 |
| Díl · Plochy | 19 | 5 | 0 | 0 | 24 |
| Díl · Svařence | 12 | 1 | 0 | 0 | 13 |
| Díl · Tvorba | 41 | 7 | 0 | 0 | 48 |
| Díl · Zobrazení | 17 | 0 | 2 | 0 | 19 |
| Katalog normálií | 7 | 0 | 0 | 0 | 7 |
| Nastavení | 11 | 21 | 4 | 0 | 36 |
| Ozubení | 16 | 1 | 1 | 0 | 18 |
| Plocha | 2 | 0 | 0 | 0 | 2 |
| Průvodce pružinami | 3 | 1 | 0 | 0 | 4 |
| Samostatný 2D CAD | 213 | 22 | 0 | 0 | 235 |
| Sestava | 101 | 9 | 1 | 0 | 111 |
| Skica | 76 | 3 | 0 | 0 | 79 |
| Soukolí | 7 | 5 | 0 | 0 | 12 |
| Výrobní výkres | 62 | 4 | 1 | 0 | 67 |
| **Celkem** | **668** | **91** | **13** | **0** | **772** |


## Příkazy bez potvrzeného funkčního výsledku
## Rejstřík všech 91 neúspěšných příkazů

Jeden problém se může projevit ve více příkazech. Historická vada jiné konfigurace zůstává uvedena i při úspěchu běžného vzorku.

| ID | Příkaz | Projev a zdroj |
|---|---|---|
| TV-021 | Díl · Tvorba / Zaoblení se setbackem | TV-021. CHYBA QA3-B13 pro lokální8; lokální/globální6 prošlo r9f44c5/c8fd5f: 10 ploch platných; r233558: 1/10 neplatná při přesné kontrole QA3_SETBACK_R3_LOKALNI6_PLATNY.mncad; QA3_SETBACK_R3_LOKALNI8_NEPLATNY.mncad |
| TV-025 | Díl · Tvorba / Odsadit plochu | TV-025. CHYBA QA3-B12 u dvou sousedních ploch ven r624971 62×42×15,V39000 namísto39060 mm³; roh2×2 chybí; přesná kontrola8ploch platná QA3_ODSADIT_PLOCHY_CHYBEJICI_ROH.mncad |
| TV-027 | Díl · Tvorba / Zesílit | TV-027. SELHÁNÍ B28: +2/Přidat na vnitřníF1R20 půlválceR20..22 →V−2387.61, přesná kontrola6/6, nesoulad objemu varován R20..22 parentV2638.94; výsledná změna−5026.548 přes příkazPřidat rb015e4;r69282c;ra98a20;QA3_ZESILIT_TELESO_ZAPORNY_OBJEM.mncad |
| TV-031 | Díl · Tvorba / Přesunout / otočit | Protokol QA3-B01, rozšíření posunu, model QA3_POSUN_MEZI_TELESY_REFERENCE_CHYBA.mncad r·ad22ba. Mezi dvěma viditelnými středy (50;0;0) a (0;0;0) formulář přijal výběr, ale výpočet odmítl cílovou hranu původního tělesa. Deník, blok 143. |
| TV-034 | Díl · Tvorba / Sloučit tělesa | TV-034. Po průniku dvou těles je neplatná plocha F5, QA3_PRUNIK_DVOU_TELES_NEPLATNY.mncad. |
| TV-049 | Díl · Tvorba / Kopule | Kopule má namísto kulového povrchu přibližné kuželové pásy. TV-049, B20. |
| TV-051 | Díl · Tvorba / Lem / drážka | Kruhový lem byl nahrazen mnohoúhelníkem. TV-051, B21. |
| PL-007 | Díl · Plochy / Prodloužit plochu | Prodloužit plášť Ø40 H20 o 10 mm. B125, blok 140. Na rovinné ploše existuje dřívější úspěšný výsledek. |
| PL-011 | Díl · Plochy / Záplata z hran | Prostorová uzavřená smyčka ze šesti hran, doplněná plocha je po otevření STEP přesně neplatná. B127, blok 141. Rovinná smyčka prošla dříve. |
| PL-015 | Díl · Plochy / Nahradit plochu (posun) | Posun při současném solidu a volné ploše selže. B22, PL-015. |
| PL-020 | Díl · Plochy / Výplň N-stran (G0/G1/G2) | Kruhová hrana R10, výplň G2 selhala. G0 a G1 mají doložený výsledek. PL-020, B24. |
| PL-022 | Díl · Plochy / Prodloužit přes hranu (G1/G2) | Prodloužení kruhové hrany Ø40 o 10 mm. Rozměr sedí, přidaná plocha v STEP je přesně neplatná. B126, blok 140. |
| PE-005 | Díl · Plech / Prolis (žebro) | PE-005. SELHÁNÍ B31:skicanaploše→prázdnýmodel;XY→beztvarovéhoprolisu XY13přesněplatnýchaleobjem/povrchbezezměny,STEPbboxo2.5mmmenší checkpoint35;QA3_PLECH_PROLIS_*.mncad aSTEP |
| PE-009 | Díl · Plech / Rozvinout | PE-009. SELHÁNÍ B32 a B33: výřezy XY u symetrického plechu vynechány, úleva odkazovaná na roh přesunuta do středu Nativní rozvin i SVG chybné stejně; SVG 137.1827×80, díra10×10 uprostřed, chybí Ø20 a20×20 checkpoint36; QA3_PLECH_LEM_KAPKA_ROZVIN_CHYBA.mncad aSVG |
| PE-011 | Díl · Plech / Rozvin SVG | PE-011. SELHÁNÍ B32 a B33: výřezy XY u symetrického plechu vynechány, úleva odkazovaná na roh přesunuta do středu Nativní rozvin i SVG chybné stejně; SVG 137.1827×80, díra10×10 uprostřed, chybí Ø20 a20×20 checkpoint36; QA3_PLECH_LEM_KAPKA_ROZVIN_CHYBA.mncad aSVG |
| SV-012 | Díl · Svařence / Kusovník řezů | B134. V dílu QA-FULL-45 SVARENCE r·e548bd jediné kliknutí Svařence → Kusovník řezů otevřelo tabulku a export. Pro jäkl 50×30×3, délka 125 mm, UI uvádí Řez A/B 90°/45°, CSV pod shodnými titulky 0°/45°. U druhého kusu 105 mm UI 45°/90°, CSV 45°/0°. Počty, délky, celková hmotnost 0,59 kg souhlasí. Historický výpočet 12 profilů a 1,36 m se zachovává, PREVZATE_TESTY_QA1.csv. Deník 154, QA3_GUI154_DUKAZY.zip. |
| DA-008 | Díl · Data / Soubor / Export STEP | DA-008. SELHÁNÍ výběru schématu B122. Soubor se vytvoří, položka STEP AP214 vydává soubory deklarované AP242. Hlavička všech 116 STEP z bloků 136–138 deklaruje AP242. Topologická kvalita je evidována podle jednotlivého modelu. QA3_PLOCHY_SESITI_UZAVRENI_SIKME.step;QA3_ZAVIT_M30X2_LEVY_VALEC.step Blok 138, QA3_DISC138_DUKAZY.zip. |
| DA-019 | Díl · Data / Soubor / Rám vstřikovací formy | DA-019. FAILB119výchozí16kolizí;26komponent/13položek vytvořeno 14rámůSTEPvšech26solidůpřesněplatných;2mezníB26vOpěrnédesce QA3_DATA136_DUKAZY.zip |
| DA-027 | Díl · Data / Soubor / Klávesové zkratky | Při správě a použití zkratek chyby vlastní kombinace B53 a Ctrl+O B54. Blok 54. |
| GEAR-09 | Ozubení / Šnekové kolo | m2 z30 q10, šnek dvouchodý levý, r·129fa4. Rychlá kontrola prošla, přesná našla 90 neplatných ploch z 242. Původní deník ozubení a Snekove_kolo_LEVE_2CH_NEPLATNE.mncad. Deník 155, QA3_GUI155_DUKAZY.zip. |
| SK-001 | Skica / Výběr | Při pokusu kliknutím vybrat bod ve středu překrývající úsečky se stále vybrala úsečka. SKV-03, deník 31, U29. |
| SK-019 | Skica / Drážka obloukem | Oblouková drážka R20, šířka 8, úhel 90° vytvoří automaticky přeurčenou skicu, B30. |
| SK-039 | Skica / Zaoblit roh | Zaoblení rohu R4 přidá nadbytečnou vazbu, SK-039 a B30. |
| PAIR-02 | Soukolí / Šikmé soukolí | m2 z20/40, β25°. Sestava vznikla s vazbou 2:1, ale generátor přepsal otevřený stejnojmenný pastorek původního přímého soukolí r·08a4ab→d31642 bez potvrzení (B06). Původní deník soukolí a QA3_SOUKOLI_SIKME_20_40.mncad. Deník 160, QA3_GUI160_DUKAZY.zip. |
| PAIR-05 | Soukolí / Pastorek a hřeben | β20°, m2 z24. Tabulka 160,474 mm/ot, vazba 160,4776 mm/ot, B07. Původní deník soukolí a QA3_SOUKOLI_HREBEN_24.mncad. Deník 160, QA3_GUI160_DUKAZY.zip. |
| PAIR-07 | Soukolí / Hypoidní soukolí | z11/41, odsazení 25 mm, levé β45°. Autogenerované názvy odmítnuty (B08). Ve složeném převodu skutečný průnik 6,1 mm³ (B09). Původní deník soukolí a QA3_SOUKOLI_HYPOIDNI_11_41_LEVE_KOLIZE.mncad. Deník 160, QA3_GUI160_DUKAZY.zip. |
| PAIR-08 | Soukolí / Šnekové soukolí | m2, q8, čtyřchodý šnek, kolo z28. Statický průnik 0,2 mm³; přesná kontrola kola našla 84 neplatných ploch z 227. Původní deník soukolí a QA3_SOUKOLI_SNEKOVE_4_28.mncad. Deník 160, QA3_GUI160_DUKAZY.zip. |
| PAIR-10 | Soukolí / Cykloidní reduktor | N12, Dp80, čepy Ø8, e2. Dva díly vznikly, validace odmítla vlastní označení N12 jako drsnost a znovu otevřela formulář (B08). Původní deník soukolí a QA3_SOUKOLI_REDUKTOR_N12.mncad. Deník 160, QA3_GUI160_DUKAZY.zip. |
| SPRING-01 | Průvodce pružinami / Tlačná pružina | Nerezová levá 1.4310, Ø20, délka 50, přesně platných 9/9 ploch. Po vložení i po obnovení byl materiál dílu obecná ocel a označení razítka prázdné (B14). Checkpoint 17 a QA3_PRUZINA_TLACNA_NEREZ_LEVA_MATERIAL.mncad. Deník 160, QA3_GUI160_DUKAZY.zip. |
| NAV-03 | Díl · Nástroje / Přejmenovat proměnnou | Po delka → L dva odkazy hlásí neznámou proměnnou. Exportovaný STEP má 60 × 40 místo 80 × 40. B41. Deník 48. Původní důkaz: checkpoint48, QA50. Deník 146, QA3_GUI146_DUKAZY.zip. |
| NAV-04 | Díl · Nástroje / Smazat proměnnou | Smazání použité delka ponechalo nevyřešené vazby a těleso 60 × 40 místo 100 × 50, r·9f11d7. Deník 48. Původní důkaz: checkpoint48, QA50. Deník 146, QA3_GUI146_DUKAZY.zip. |
| NAV-07 | Díl · Nástroje / Zrušit vazbu parametru | Zrušení vazby y=delka/2 vrátilo 40 místo aktuálních 50 a změnilo objem. B42. Deník 48. Původní důkaz: checkpoint48, QA50. Deník 146, QA3_GUI146_DUKAZY.zip. |
| NFC-01 | Díl · Nástroje / Vyrobit chladicí kanály v dílu | Deník 50, U48. Pro dvě větve na modelu Z0 až 10 vznikly tři prvky, objem se nezměnil. Kanály Ø6 zcela míjejí původní těleso, ale aplikace ohlásila vyvrtání. Deník 146, QA3_GUI146_DUKAZY.zip. |
| NFC-03 | Díl · Nástroje / Vložit chlazení do sestavy | Deník 50, B44. Místo přidání chlazení k modelu se zobrazila jiná sestava bez původního dílu, QA3_CHLAZENI_NAHRADI_PUVODNI_DIL.mncad. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETG-002 | Nastavení / Jazyk rozhraní | Po přepnutí jazyka se živé dokumenty neobnovily, i když ovladač slibuje opak. B117, deník 131. Původní důkaz: QA3_SET131_DUKAZY.zip; protokolcp131. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETG-005 | Nastavení / Délkové jednotky | SELHALO B45 – uložené inch, měření/skica/parametry stále mm Původní důkaz: checkpoint53. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETG-006 | Nastavení / Desetinná místa délky | DÍLČÍ cp131 JSON1,štítek1desetina; měřenípevná3/2 B45 Původní důkaz: QA3_SET131_DUKAZY.zip; protokolcp131. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETG-010 | Nastavení / Desetinná místa úhlu | B45, nové měření úhlu. Při nastavení 1 a 2 desetinná místa stále 51,429° v panelu. Obě hodnoty nastavení potvrzeny v ovladači, pokaždé znovu změřena E7 a E4 sedmiúhelníku. Po návratu na 1 ukazoval štítek 51,43°. Analyticky 360/7 = 51,42857°. Deník 147, QA3_GUI147_DUKAZY.zip. |
| SETG-013 | Nastavení / Potvrzení mazání | SELHALO B48, formulář i historie bez potvrzení přiON Původní důkaz: checkpoint53. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETG-015 | Nastavení / Nabídnout vysunutí po skice | SELHALO B47 OFF přesto vytvoří Vysunutí1 Původní důkaz: checkpoint53. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETG-019 | Nastavení / Výchozí materiál nového dílu | SELHALO B46 – nové taby Ocel i po uložení Hliník Původní důkaz: checkpoint53. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETV-010 | Nastavení / Kvalita sítě | V softwarovém náhledu beze změny. Nastavit Hrubá a nově otevřít válec Ø20×40. Po dokončení stavby 252 trojúhelníků. Po nastavení Jemná znovu otevřít soubor v další záložce. Nová dokončená stavba téhož r·288ebc opět 252. Výsledek platí pro tento válec a renderer. U53. Deník 147, QA3_GUI147_DUKAZY.zip. |
| SETV-014 | Nastavení / Tloušťka hran | U53, sedmiúhelník z čelního pohledu shora. Mezi obrázky při volbách Silné a Tenké byla oblast volné svislé hrany [625,400]–[670,900] po dekódování totožná v každém pixelu RGB. Deník 147, QA3_GUI147_DUKAZY.zip. |
| SETV-018 | Nastavení / Osový kříž ve 3D pohledu | Oprava předchozího hodnocení. Osový kříž XYZ je vlevo dole i v softwarovém náhledu. Po vypnutí, potvrzení OK a kontrole, že nastavení zůstalo vypnuté, byl stále vykreslen. Porovnání oblasti [300,1104]–[356,1156] při zapnutí/vypnutí je pixelově totožné. Deník 147, QA3_GUI147_DUKAZY.zip. |
| SETV-019 | Nastavení / Informační štítky | Vypnutí informačních štítků a potvrzení OK nechalo na obrazovce rozměry, objem 21,9 cm³ i hmotnost 0,172 kg. Oblast štítků [780,1185]–[1150,1218] byla při vypnuté i zapnuté volbě totožná. Deník 147, QA3_GUI147_DUKAZY.zip. |
| SETM-006 | Nastavení / Přiblížení ke kurzoru | SELHALO B49 vSW – vypnutí neodstraní kurzorové ukotvení Původní důkaz: checkpoint53. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETM-007 | Nastavení / Obrátit směr kolečka | SELHALO B49 vSW – ON/OFF stejný pohyb přibližuje Původní důkaz: checkpoint53. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETS-002 | Nastavení / Krok mřížky | SELHALO B50: krok5 ignorován, grid2→1→0.5 podle zoomu; -5 lze vložit a uložit bez chyby Původní důkaz: checkpoint54; QA54 r·ead7bb / QA52 r·eefee9; skutečné GUI exporty settings/native. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETS-003 | Nastavení / Automatické vazby při kreslení | SELHALO B52: globální ON/OFF nesynchronizuje AV toolbar; manuální AV funguje Původní důkaz: checkpoint54; QA54 r·ead7bb / QA52 r·eefee9; skutečné GUI exporty settings/native. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETS-004 | Nastavení / Zobrazovat značky vazeb | SELHALO B51: OFF značky H neskryje ani po znovuotevření skici Původní důkaz: checkpoint54; QA54 r·ead7bb / QA52 r·eefee9; skutečné GUI exporty settings/native. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETD-001 | Nastavení / Výchozí autor razítka | SELHALO B55 preferenceauthor/projectionA/tolerance se nepřenese do nového listu Původní důkaz: QA3_PREFERENCE_VYKRES_A3_ISOA.json versus QA3_VYKRES_PREFERENCE_NEUPLATNENE.mncad/SVG. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETD-003 | Nastavení / Výchozí formát výkresu | SELHALO B55 explicitníformát ignorován: A0→A3 ičerstvýmodel; A1/A2/A4→Auto Původní důkaz: QA57 novýmodel /5výkresů; QA3_VYKRES_FORMATY_HLAVICKA.mncad. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETD-009 | Nastavení / Výchozí systém promítání | SELHALO B55 preferenceauthor/projectionA/tolerance se nepřenese do nového listu Původní důkaz: QA3_PREFERENCE_VYKRES_A3_ISOA.json versus QA3_VYKRES_PREFERENCE_NEUPLATNENE.mncad/SVG. Deník 146, QA3_GUI146_DUKAZY.zip. |
| SETD-010 | Nastavení / Výchozí nepředepsané tolerance | SELHALO B55 preferenceauthor/projectionA/tolerance se nepřenese do nového listu Původní důkaz: QA3_PREFERENCE_VYKRES_A3_ISOA.json versus QA3_VYKRES_PREFERENCE_NEUPLATNENE.mncad/SVG. Deník 146, QA3_GUI146_DUKAZY.zip. |
| KSET-001 | Nastavení / Přidělit vlastní klávesovou zkratku | ČÁSTEČNĚ Q funkční; ShiftB uložíB; CtrlShiftB uložíCtrlB a nefunguje B53 Původní důkaz: checkpoint54. Deník 146, QA3_GUI146_DUKAZY.zip. |
| 2DK-008 | Samostatný 2D CAD / Kreslení / Oblouk – počátek, střed, konec | 2DK-008. SELHALO B56: nabídka Počátek, střed, konec spouští 3bodový oblouk QA3_2D_ZAKLADNI_GEOMETRIE.mncad / .dxf / .svg; 22 entit, r9b4697 |
| 2DU-028 | Samostatný 2D CAD / Úpravy / Pole po dráze | V poli po dráze chybí první stanice mimo zdroj. 2DU-028, B79. |
| 2DH-005 | Samostatný 2D CAD / Hladiny / Zmrazit hladinu objektu | 2DH-005. CHYBA B84; základní zmrazení PROŠLO cp85; QA3_2D_HLADINY_DUKAZY.zip; VALIDACE_CHECKPOINT85.json |
| 2DR-006 | Samostatný 2D CAD / Rozvržení / Hladiny výřezu | 2DR-006. FAIL UX U97 / Page PASS cp90 VALIDACE_CHECKPOINT90.json; 41 skutečných exportů |
| 2DP-012 | Samostatný 2D CAD / Panel a stavový řádek / Zavřít panel | Na testované šířce se příkaz Zavřít vešel mimo viditelnou část panelu. Zavření přes náhradní ikonu fungovalo. 2DP-012, U102, blok 95. |
| 2DP-022 | Samostatný 2D CAD / Panel a stavový řádek / Režimy uchopení | 2DP-022. FAIL B91 menu zakryto, podvolby myší nelze spolehlivě ovládat; diagnostická přístupnost není PASSmyš cp95 QA3_2D_STAV95_DUKAZY.zip; VALIDACE_CHECKPOINT95.json |
| 2DTS-004 | Samostatný 2D CAD / Textového stylu / Nastavit aktuální styl | CHYBA B58: aktuální styl změní i staré texty bez explicitního style — QA3_2D_TEXTY_STYLY_10_1.mncad Deník 147, QA3_GUI147_DUKAZY.zip. |
| 2DMF-001 | Samostatný 2D CAD / Odstavcový text / Zvýraznit text tučně | Tlačítko B zapíše b1, v DXF zůstalo. SVG pro tentýž text nevytvoří font-weight a ztratí tučnost, B59. Deník, checkpoint 60, QA3_2D_MTEXT_FORMATY.mncad/.svg/.dxf. Deník 159, QA3_GUI159_DUKAZY.zip. |
| 2DHS-010 | Samostatný 2D CAD / Navázat šrafu na zdrojovou geometrii | Ano B72/B73; Ne PROŠLO bez boundary referencí, posun zdroje šrafu správně nemění B73 native boundary e10 zachován, DXF associative0 a žádné source handles cp69 QA3_2D_SRAFY_TVORBA_DUKAZY.zip; nativní skutečné GUI exporty Deník 149, QA3_GUI149_DUKAZY.zip. |
| 2DHS-012 | Samostatný 2D CAD / Vrátit poslední oblast během tvorby šrafy | CHYBA B74: Zpět odstraní poslední oblast jen z loops, boundary zůstane; Hranice ji vrátí cp69 QA3_2D_SRAFY_TVORBA_DUKAZY.zip; nativní skutečné GUI exporty Deník 149, QA3_GUI149_DUKAZY.zip. |
| 2DHE-001 | Samostatný 2D CAD / Načíst definici vzoru PAT | B132/U68. Výkres s 19 entitami, r·52fff3. Poznámky → Upravit šrafu → Načíst. Vložena platná definice PAT sestávající ze dvou řádků: hlavička *QA150,Horizontal 4 mm a datový řádek 0,0,0,0,4. Jednořádkové pole po vložení ukázalo oba řádky spojené. Po Enter CAD oznámil „soubor neobsahuje žádný vzor šrafy (*NÁZEV a řádky)“. Vzor se nenačetl, počet entit zůstal 19. Vstup a obě zprávy v QA3_GUI150_PAT.txt. Deník 150, QA3_GUI150_DUKAZY.zip. |
| 2DSE-002 | Samostatný 2D CAD / Uzavřít spline | CHYBA B77: otevřená geometricky uzavřená spline se znovu zaoblí a změní tvar cp74 QA3_2D_KRIVKY_SPLINE_DUKAZY.zip Deník 149, QA3_GUI149_DUKAZY.zip. |
| 2DOR-001 | Samostatný 2D CAD / Pořadí / Dopředu | ČÁSTEČNĚ B80 e18 přesunuta na konec seznamu, plátno/SVG neodpovídají — cp79; VALIDACE_CHECKPOINT79.json Deník 147, QA3_GUI147_DUKAZY.zip. |
| 2DOR-002 | Samostatný 2D CAD / Pořadí / Dozadu | ČÁSTEČNĚ B80 e18 přesunuta na začátek, šrafa stále nad SOLID — cp79; VALIDACE_CHECKPOINT79.json Deník 147, QA3_GUI147_DUKAZY.zip. |
| 2DOR-003 | Samostatný 2D CAD / Pořadí / Nad objekty | ČÁSTEČNĚ B80 e18 ihned za e19 v datech — cp79; VALIDACE_CHECKPOINT79.json Deník 147, QA3_GUI147_DUKAZY.zip. |
| 2DOR-004 | Samostatný 2D CAD / Pořadí / Pod objekty | ČÁSTEČNĚ B80 e18 ihned před e19 v datech — cp79; VALIDACE_CHECKPOINT79.json Deník 147, QA3_GUI147_DUKAZY.zip. |
| 2DR-043 | Samostatný 2D CAD / Upravit údaje razítka | FAIL B87 vykreslení / PASS data Zadánoformulářem;native/DXF/PDFzachováno;TEPELNEpřetéká přespravouhranu — cp89 VALIDACE_CHECKPOINT89.json Deník 147, QA3_GUI147_DUKAZY.zip. |
| 2DR-117 | Samostatný 2D CAD / Natočit výřez | PASS GUI/SVG / FAIL DXF B89 Natočení 30° v native/SVG správné; DXF group50=30 místo group51. — cp92 VYREZ_EXPORT_MANIFEST92.json; VALIDACE_CHECKPOINT92.json Deník 147, QA3_GUI147_DUKAZY.zip. |
| 2DUI-005 | Samostatný 2D CAD / Zvolit přírůstek polárního trasování myší | Deník 95 a B91. Volba 30° kliknutím ponechala 45° a následující úsečka nedodržela požadovaný úhel. V příloze jsou nativní příklady pro myš a samostatný přístupnostní ovladač. Zapnutí při 45° je jiný příkaz, 2DP-019. Deník 161, QA3_GUI161_DUKAZY.zip. |
| 2DX-007 | Samostatný 2D CAD / Vyvézt výkres ve formátu ASCII DXF | ČÁSTEČNĚ model+7listů+8blokůpřesné; FAIL B92 dimlwd/dimlwe→2.11 — cp97 QA3_2D_XCHG97_DUKAZY.zip. Kritérium zahrnuje obnovu dat v MN CADu. Podoba Ø30 po výměně je v 2DX-025. Verze formátu a stejné cesty z nabídky se znovu nepočítají. Deník 150, QA3_GUI150_DUKAZY.zip. |
| 2DX-014 | Samostatný 2D CAD / Vyvézt výkres ve formátu binární DXF | ČÁSTEČNĚ model+7listů+8blokůpřesné; FAIL B92 dimlwd/dimlwe→2.11 — cp97 QA3_2D_XCHG97_DUKAZY.zip. Kritérium zahrnuje obnovu dat v MN CADu. Podoba Ø30 po výměně je v 2DX-025. Verze formátu a stejné cesty z nabídky se znovu nepočítají. Deník 150, QA3_GUI150_DUKAZY.zip. |
| 2DSH-013 | Samostatný 2D CAD / Uložit kopii ze sdíleného 2D dokumentu | ČÁSTEČNĚ U109 bannerpod2D; viditelnéhorníUložitPASScelýJSON — QA3_2D_PRINT102_DUKAZY.zip; VALIDACE_CHECKPOINT102.json Deník 147, QA3_GUI147_DUKAZY.zip. |
| AS-001 | Sestava / Kolmo | AS-001. SELHÁNÍ B93: rovnoběžné roviny ani osa/rovina se automaticky nenatočí; konflikt100mm; bez kotvy stejné; ruční90° PASS cp106; QA3_SESTAVA106_DUKAZY.zip |
| AS-007 | Sestava / Drážka | AS-007. SELHÁNÍ B95 čep zamčen na prvním konci, posuv uvnitř konflikt; U117 stejné konce uloží vadnou vazbu cp108; QA3_SESTAVA108_DUKAZY.zip |
| AS-015 | Sestava / Vačka | Sestava vačky, rovinný sledovač skončil s mezerou 0,175387 mm. AS-015, B101. |
| AS-030 | Sestava / Podsestava / Vytvořit z vybraných | Ctrl+klik na základnu a čep, Vytvořit z vybraných (2). Vznikla podsestava, ale rodičovská vazba Ukotvit přestala nacházet základnu. B131. Deník 144 a QA3_GUI144_DUKAZY.zip. |
| AS-035 | Sestava / Šroub do díry | Automatický šroub do zahloubení selhal a Zpět vrátil také vazbu. PREVZATE_TESTY_QA1.csv, QA1-U08. |
| AS-442 | Sestava / Přidat vnější sílu | AS-442. Silové studie / Přidat druhou sílu na tutéž vazbu. U139 tlačítko Přidat nahradí původní+10 silou−20; nesčítá. Mechanický výsledek odpovídá náhradě cp123; QA3_SILY123_DUKAZY.zip |
| AS-496 | Sestava / Zapnout anotace ve videu | Při vypnuté anotaci okna a zapnuté anotaci videa vygenerovaný výstup anotaci neobsahoval, U142. Se zapnutím obou ovladačů byly ve videu čas i číslo kroku (AS-497). cp124; QA3_VYSTUPY124_DUKAZY.zip Deník 150, QA3_GUI150_DUKAZY.zip. |
| AS-526 | Sestava / Přejít na nalezenou kolizi | AS-526. Vůle a kolize / Tlačítko nalezené kolize mezi kroky. U144 z konce2 přepne na0, mezipolohu0.5 nezobrazí cp125; QA3_VULE125_DUKAZY.zip |
| AS-527 | Sestava / Export výsledků studie do CSV | AS-527. Vůle a kolize / CSV kolize mezi kroky. SELHÁNÍ B111 CSV ztrácí nález; po bajtech stejné jako diskrétní bez nálezu cp125; QA3_VULE125_DUKAZY.zip |
| VY-008 | Výrobní výkres / Export SVG výrobního výkresu | B128. Okamžitý export jediného listu po změně hlavičky dvakrát vydal soubor bez čísla. Po vykreslení aktuálního listu se číslo správně objevilo. Srovnávací export dvou listů obsahoval správná čísla. QA3_SURF141_DUKAZY.zip, QA3_SURF141_VYKRES_DVA_LISTY.mncad a OVERENI.json |
| VY-037 | Výrobní výkres / Tabulka děr | Nesprávný počet v tabulce děr, QA1-B04. Špatný symbol v PDF, QA1-B05. PREVZATE_TESTY_QA1.csv, oddíl Výkresy |
| VY-038 | Výrobní výkres / Tabulka údajů pružiny | B129. U tažné pružiny se dvěma různými očky tabulka uvede jen celé boční očko, poloviční druhé očko chybí. Nativní n=12,375 souhlasí s řádkem 12,38, ale titulek má 12,25 (U157). Deník blok 142 a QA3_DRAW142_DUKAZY.zip. |
| VY-059 | Výrobní výkres / Export kusovníku sestavy do CSV | B135. Při exportu Kusovník → Strukturovaný (podsestavy) → Export CSV na r·1db8af je v zobrazené tabulce sloupec Druh u Podsestavy 1 vyplněn „vyráběný“, v CSV je stejnojmenné pole prázdné. V obou výstupech je 1 ks a 0,727 kg. Kontrolní ploché CSV obou dílů druh obsahuje. Dřívější úspěšný plochý export s katalogem a druhy: AS-036, blok 129, QA3_META129_DUKAZY.zip. Deník 158, QA3_GUI158_DUKAZY.zip. |
| PART-UI-003 | Díl / Zobrazit výstupy aktuálního modelu | B133. Otevření evidence ukázalo správnou revizi a stav listu, ale nesprávný název vydaného SVG. Při prvním exportu bylo jako název zadáno QA3_GUI151_VYKRES.svg, v MNCAD a po obnovení figurovalo Novy_dil_vykres.svg. Druhé pozorování po změně H20→H30: před potvrzením dialog zobrazoval QA3_GUI152_H30.svg, v seznamu po exportu opět Novy_dil_vykres.svg. Zadané jméno a následný záznam vedle sebe v QA3_GUI152_JMENO.txt. Projektant podle historie nenajde soubor pod zadaným názvem. Deník 152, QA3_GUI152_DUKAZY.zip. |

## Důkazy a reprodukční soubory
## Co opravit nejdříve

| Priorita | ID | Problém | Praktický dopad |
|---|---|---|---|
| P0 | QA3-B02 | Pomocná rovina smí odkazovat sama na sebe. | Nekonečné přestavby, samovolný posun roviny, zablokované ukládání. |
| P1 | QA3-B06 | Generátor nového soukolí přepisuje už otevřený stejnojmenný díl. | Nový test změní geometrii předchozí zakázky bez upozornění. |
| P1 | QA2 návaznost, rozšířená reprodukce | Skica nenásleduje změněnou pomocnou rovinu. | Model je označený jako platný, ale má chybnou polohu následného vysunutí. |
| P1 | QA3-B03 | „Tečna křivky“ na kružnici vrací její osu. | Referenční rovina může mít směr otočený o 90° oproti záměru. |
| P1 | QA3-B04 | Rovinu lze vytvořit ze dvou mimoběžných hran. | Výsledek neobsahuje jednu z vybraných hran; chyba není oznámena. |
| P1 | QA3-B05 | Doporučení pro vůli cykloreduktoru má opačné znaménko. | Uživatel se řídí nápovědou a vůli zmenší místo zvětšení. |
| P2 | QA3-B01 | Reference na viditelnou plochu jiného tělesa selže. | Kliknutí je přijato, ale následně je označeno za neexistující plochu. |
| P1 | QA3-B14 | Materiál z výpočtu pružiny se nepřenese do dílu. | Nerezová pružina zůstává vedena jako obecná ocel; razítko nemá konkrétní materiál. |
| P2 | QA3-B15 | Nulový počet talířů se při výpočtu bere jako jeden. | Pole a výsledný model si odporují. |
| P2 | QA3-U07 | Vygenerované soukolí není přímo připravené pro pohybovou studii. | Nelze přidat motor, protože chybí vhodná vazba uložení. |

P0 znamená blokaci práce nebo nekontrolovanou změnu modelu. P1 je riziko nesprávné geometrie či změny existujících dat. P2 je nefunkční nebo výrazně obtížný uživatelský postup. Nejde o hodnocení bezpečnosti produkčního nasazení aplikace.

