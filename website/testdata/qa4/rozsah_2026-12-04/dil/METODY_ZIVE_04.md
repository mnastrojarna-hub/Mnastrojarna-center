# Doplnění plošného loftu, výběru hran, CV a vnitřního závitu

Živý průchod ze 4. 12. 2026. Úpravy proběhly na otevřených pracovních kopiích přes běžné modelovací dialogy. Vzorek vnitřního závitu vznikl jako nový díl. Soubory STEP použité k nezávislému změření objemu vznikly z nabídky Data → Export.

## SURF-LOFT-ODE · odebrat průřez již existující plochy

1. Otevřít kopii QA3_PLOSNE_SABLONOVANI_TRI_PRUREZY.mncad. V již existujícím prvku Šablonování ploch 1 jsou tři řezy v pořadí Skica 2, Skica 3, Skica 1. Průřezy v krajních rovinách Z = 40 a 0 mají R10 a R20. Prostřední řez v Z = 20 má R26. Původní hladká plocha r·622842 má obálku 52,2 × 52,2 × 40 mm.
2. V historii pravým tlačítkem na plošný prvek, Upravit parametry. U prostřední položky Skica 3 kliknout Odebrat z výběru, potvrdit OK.
3. Počet průřezů se změnil z 3 na 2, konečné pořadí je Skica 2, Skica 1. Revize r·2d05c2, rozměry 40 × 40 × 40 mm. Po kliknutí na bok výsledné plochy panel Vlastnosti naměřil F1, typ kuželová, **3 885,94 mm²**, těžiště Z = 17,78 mm. Odpovídá plášti komolého kužele, π × (20 + 10) × √(40² + 10²). Objemové těleso nevzniklo. **Prošel.**

Podklady: Loft3_panel.txt, Loft2_panel.txt, Loft2_po.txt, Loft2_vlastnosti.txt, Loft_vstup.mncad.

## SURF-KONT-VYB · porovnat návaznost pouze na vybraných hranách

V původní frontě byl společný příkaz PL-024. V jeho panelu jsou dvě samostatná tlačítka se zřetelně jiným vstupem. Na stejné kuželové ploše r·2d05c2 mělo tlačítko **Všechny hrany** ve výsledkové tabulce E1, E2, E3, všechny volné. Při nulovém výběru bylo tlačítko pro omezený výběr neaktivní.

Ve filtru Hrana byl kliknut horní kruhový okraj (Ø20, střed Z = 40) a s podrženým Ctrl druhý kruhový okraj. Po kliknutí **Návaznost vybraných (2)** v tabulce zůstaly pouze E1 a E3. Součet „volná“ klesl ze 3 na 2. Prostřední řádek E2 ze společného seznamu zmizel. Výběr dvou otevřených okrajů **prošel**. Z této zkoušky nevyvozujeme třídy G1 a G2 jiných spojů.

Podklady: Navaznost_vse.txt, Navaznost_vybrane.txt, Navaznost_vybrane.jpg.

### Stará tabulka zůstane při otevření jiného modelu

Zachovat otevřený panel s výsledkem E1, E3 na kuželu. Importovat do další interní karty kopii CV_vstup.mncad. Aktivní díl se změnil na QA-FULL-29 UPRAVY_PLOCH a tlačítko uvádělo nulový výběr, ale tabulka dál uváděla „volná 2“, E1 a E3 z předchozího dokumentu. Bez označení původního dokumentu nebo neaktuálnosti si konstruktér může přisoudit původní výsledek novému dílu. Až po kliknutí na **Všechny hrany** se pro nový model zobrazil výsledek 1× G2, 12× G0 a 15 volných, celkem 28. Po načtení třetího dokumentu v panelu obdobně zůstal předchozí výsledek 28 hran.

Při změně dokumentu nebo revize má aplikace staré výsledky skrýt či výslovně označit jméno dokumentu a revizi. Toto je chyba stavu panelu, bez dalšího nového hlavního příkazu.

Podklady: Navaznost_vybrane.txt, CV_gizmo_omezeni.txt, CV_gizmo_omezeni.jpg, Navaznost_jiny_model_po_vypoctu.txt, Helix_vychozi.txt.

## SURF-37 · táhnout řídicí bod plochy v 3D okně

Na kopii CV_vstup.mncad byl v editoru existujícího prvku PL-023 vybrán skutečný uzel [4,5] sítě 8 × 9. Panel uvedl (28,407; 15; 22,321) mm. Kliknutím byl přepínač **Táhnout bod v 3D okně (gizmo)** zapnut ze stavu 0 do 1. V aktuálním softwarovém náhledu u vybrané plochy nebyl vidět žádný manipulátor ani uzly k uchopení. Popis samotné aplikace výslovně uvádí, že bez WebGL nevykreslí řídicí body ploch třídy A. Smysluplný úchop pro tažení neexistoval. **Blokováno pro tuto vstupní cestu.** Číselný posun stejného uzlu je doložen zvlášť. Náhodné tažení po obarvené ploše by nebylo testem manipulátoru.

Podklady: CV_gizmo_vybrany_bod.txt, CV_gizmo_zapnuto.txt, CV_gizmo_zapnuto.jpg.

## HELIX-09 · Průnik a booleovské režimy vnitřního šroubového tažení

Vnější levý M30×2: na původní kopii QA3_ZAVIT_M30X2_LEVY_VALEC.mncad je válec Ø30 × 12 mm, osa +Y, 4 otáčky, začátek v počátku. U stejného existujícího prvku byl přepnut režim Odebrat na Průnik. Po potvrzení r·14c448 zbylo jedno přesně platné těleso s 9 plochami. Jeho objem v STEP vyšel **319,1541 mm³**. Objem původního vyříznutého válce **8 163,1461 mm³** a objem průniku dohromady souhlasí s π × 15² × 12 mm³ s odchylkou pod 0,000001 mm³. Obálka samotného průniku je 30 × 8,72 × 30 mm.

Vnitřní pravý M30×2: primitivum Trubka Ø42/Ø28 × 12 mm, osa +Z, soustředné Tažení po šroubovici, profil Závit 60°, Vnitřní (v díře), označení M30x2, 4 otáčky, Z začátku −2 mm, náběh 0. Panel pro tuto konfiguraci použil stoupání 2, poloměr 13,9175 a hloubku 1,0825 mm. U stejného prvku byly potvrzeny tři operace a uloženy jejich výsledky.

| Režim | Revize | Objem podle STEP v mm³ | Přesně platné plochy nativního modelu | Měřený účinek |
|---|---|---:|---:|---|
| Přidat | r·841090 | 9 517,8151 | 12 | K výchozí trubce objemu 9 236,2824 mm³ přibylo 281,5327 mm³; prodloužila se v Z až na přibližně 14,73 mm celkem. |
| Odebrat | r·a3d25b | 9 077,3583 | 10 | Trubce ubylo 158,9241 mm³, vnější obálka zůstala 42 × 42 × 12 mm. |
| Průnik | r·6563af | 158,9241 | 8 | Vyšla jediná šroubovicová část v překrytí, podle GUI přibližně 30 × 30 × 6,6 mm. Objem souhlasí s materiálem odebraným týmž nástrojem s odchylkou pod 0,000001 mm³. |

Všechny řízené **nativní geometrické režimy prošly pro uvedené vstupy**. U modelu pro vnitřní závit se při rychlém přestavování dialogu první export provedl ještě s aktivní volbou Přidat. Skutečná volba byla ověřena novým otevřením prvku a objemem. Původní jméno tohoto stahování v UI tedy obsahuje „odebrat“, pracovní soubor byl označen podle skutečného výsledku. Pro skutečné Odebrat a Průnik byly následně ověřeny aktivní ovladače, rozdílné revize, objemy a jednotlivé exporty.

### Přesná validita předávaných STEP

U všech pěti výše uvedených souborů STEP souhlasily změřené objemy a rychlá kontrola. Při novém načtení v Open CASCADE však přesnou kontrolou neprošlo 7/11 ploch původního vnějšího řezu, 6/9 ploch vnějšího průniku a postupně 7/12, 6/10 a 5/8 ploch vnitřního přidání, odebrání a průniku. Volání BRepCheck_Analyzer v přesném režimu výsledek nezávisle potvrdilo. CAD uživatele při exportu sám varuje, že čtečka nastavila menší tolerance hran a že geometrie po přepočtu tolerancí vyhověla; nezaměňovat přesně platný nativní díl a původní neupravený předávaný STEP. Jde o konkrétní další vstupy k dříve popsanému problému STEP, nikoli výsledek všech závitů.

Podklady: Helix_vnejsi_vstup.mncad, Helix_panel_pred.txt, Helix_prunik_GUI.txt, Helix_prunik_STEP.txt, Helix_vnitrni_zadani.txt, Helix_vnitrni_pridat_opetovne_otevren.txt, Helix_vnitrni_odebrat_pred_ok.txt, Helix_vnitrni_prunik_pred_ok.txt, Helix_vnitrni_vysledky_exportu.txt, Helix_vnitrni_prunik.mncad, Helix_nezavisle_mereni.json a pět odpovídajících souborů STEP.
