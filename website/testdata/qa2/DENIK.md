# Deník úplného GUI auditu

29.11.2026: Z viditelného UI inventarizováno 172 položek hlavních nabídek. Nejde o konečný počet: zbývají poddialogy a režimy. Nový audit nesměšuje otevření nabídky s funkčním testem.

## Priorita podle doplnění uživatele
Neopakovat doložené scénáře QA1. Prioritně dosud netestované podfunkce: referenční zadávání, složité roviny, ukončení k bodu/ploše/odsazení, ozubení všech typů, plochy a průniky. Požadavek: kliknout od–do; čísla jen konstrukční parametry.

## Nové testy 29.11.
- SK-LINE: úsečka kliky počátek–bod (0,0)–(20,0), automatická vodorovnost. Editace délky30 funguje. Zadání−5 se tiše změní na0,001 (UX závada). Undo obnoví30. Následný výběr úsečky opět přestaví stav a znepřístupní Redo (nutný cílený retest).
- SK-RECT: obdélník30×20 dvěma kliky; R15 ponechá formulář15, náhled geometricky omezen na kapsli R10. Rozpor vstup/náhled, nutno ověřit výsledný BRep. Přerušeno kvůli nové prioritě. Živé v tab8 dokument QA-FULL-01 SKICA.
- REF-3PT: kvádr60×40×20. Rovina třemi body: počátek přes nabídku, druhý vrchol7 (60,40,20), třetí vrchol1 (0,0,20), výběr přímo v náhledu. Normála(0,5547;−0,8321;0), bez chyby. Záměrně třetí bod=vrchol7 správně hlásí kolinearitu; opravou vrcholu1 chyba odstraněna.
- REF-ANGLE: rovina pod úhlem k ploše kolem hrany: klik horníF6, hranaE10, úhel30. Počátek(30,0,20), normála(0;−0,5;0,866). Skica na této pomocné rovině úspěšně založena. Samotná rovina není v softwarovém rendereru zobrazena (přiznané omezení prostředí).
- EXT-VERTEX: kružniceØ12 v počátku šikmé roviny; odebrat, opačný směr, k vrcholu8(60,40,0) vybranému klikem. Úběr2279,3mm³,48→45,7cm³, rychle platné.
- EXT-OFFSET: změna stejného vysunutí na Odsazeně od plochy, klikem spodníF5 v pohleduSpodní, odsazení5. Výsledek46,4cm³, přesně platný8ploch. Ještě změřit skutečnou zbytkovou tloušťku a změnovou návaznost! Neoznačovat scénář plně dokončený.
Checkpoint QA-FULL-02_REFERENCE.mncad r·b34a4f uložen GUI. Poslední stav: tab8,dokumentQA-FULL-02REFERENCE, pohledSpodní, bez dialogu.

## Referenční měření a změnový test
- EXT-OFFSET: měření v GUI F5–F8 potvrdilo5mm, ΔZ5, úhel180°. Cílový zbytek skutečně zachován.
- REF-LINK závada: kvádrZ20→30 přes Upravit parametry. Rovina2 v panelu správněpočátekZ30, normála(0;−0,5;0,866), ale navazující odebrání zůstalo níže, horníplocha již celistvá. Před V46,4cm³/8ploch, po V70,3cm³/9ploch; oba přesněplatné. Repro soubor QA-FULL-02_REFERENCE_Z30_NAVAZNOST.mncad r85f9bd. Požadavek: skica musí následovat změnu pomocné roviny. Rozlišit případný záměr statické kopie od chybějící UX informace; GUI skicu označilo Rovina2, bez upozornění na ztrátu asociativity.

## Řetězové kolo
GEAR-CHAIN: 08B,z19,3řady,střednímezera,bezvrtání/náboje; d77,159,da82,402,df68,649,b34,89,p_t13,92. V132373,2mm³, přesněplatné350ploch. Vizuálně3řady. Čtyřiřady správněodmítnuty; Storno obnovilo r28ff4c a původní objem. CheckpointQA-FULL-03_OZUBENI.mncad.
UX-GEAR-PLACE: vytvoření katalogem nabízí polohuXYZ a osu jen±XYZ, přesto tooltip slibuje vektor/odkaz. Následná editace UMÍSTĚNÍ A VÝSTUP již má odkazovýbod a směry podélhrany/osyválce,dvěmabody,normálou,vektorem,tečnou. Omezení prvního dialogu, nikoli úplná absence funkce.
3D náhled v katalogu: výslovně blokován WebGL, vložené kolo se v softwarovém zobrazení kreslí.

## Všech šest profilů řemenice – geometrický průchod
z32,šířkařemene15,bezvrtání,náboje. Postup: vytvořitT5bezbočnic; Upravitparametry; postupně T10sbočnicemi,HTD3M,5M,8M,14M; po každém přesná kontrola.
- T5bezbočnic r6140a8:130ploch,31380mm³,50,1×50,1×17.
- T10sbočnicemi r5e87f2:134ploch,159150,7mm³,107,2×107,2×21.
- HTD3M r83bdd0:134ploch,13128,6mm³,34,1×34,1×19,4.
- HTD5M rb76f88:134ploch,36146,8mm³,55,9×55,9×19,4.
- HTD8M r717806:134ploch,101117,5mm³,88,9×88,9×21.
- HTD14M r54dedd:134ploch,305,8cm³,153,8×153,8×21.
Všechny přesněplatné. Toto neověřuje výrobní přesnost drážky: aplikace výslovně uvádí zjednodušenýprofilHTD/T. Názevprvku zůstáváT5, ale panelna změnuvýslovně upozorňuje. CheckpointQA-FULL-04_REMENICE.mncad uchovává konečnéHTD14M. Dalšíkombinace bočnic/nábojů/odlehčení a neplatnévstupy nejsou tímto uzavřeny.

## Šnek a šnekové kolo
Šnek m2,q10,z1=2,levý,Lauto28,čepyØ12L10oboustranně: 24×24×48,V11,2cm³,přesněplatné20ploch,rc077d3. GUI model uložen.
Šnekové kolo m2,z30,q10,z1=2,levé,bauto15,2665: V43179,3mm³,rychleplatné, ale přesná kontrola NEPLATNÉ90/242ploch. R129fa4, výpočet10s. Uložen vadný nativnímodel. Aplikace přiznává aproximovanéboky mimo střednírovinu, to však nevysvětluje neplatnostBRep. Nyní běží retest pravé,z1=1,revize0c79bc; výsledek ještě neodečten.

Retest pravého jednochodého šnekového kola r0c79bc: opět přesně NEPLATNÉ 90/242 ploch, V43,2cm³. Závada nezávisí pouze na levém směru či dvou chodech. Soubor Snekove_kolo_PRAVE_1CH.mncad.

## Hypoidní soukolí – oba členy
GUI katalog: z1=11,z2=41,průměr kola200,odsazení25,spirála pastorku45°,pravý,α20,x0,šířka automatická. Aplikace výslovně uvádí přibližnou geometrii, nikoli výrobně přesné boky. Pastorek rb75f5d: 72,3×72,9×34,7,V81841,8mm³,přesně platné266ploch. Editací typu člen změněn na talířové kolo r7f91e8: 202,1×202,1×22,V372,7cm³,přesně platné986ploch (1,45s). Vizuálně zakřivené zuby po celém obvodu. Oba nativní soubory uloženy. Nepotvrzena kontaktní geometrie či výrobní přesnost.

## Kuželové kolo
Výchozí m2,z20/20,Σ90,β0: r007f0b,V8552,8mm³,42,8×42,8×11,5,přesně platné482ploch. Editací β35°,levé: r740781,41,8×41,8×10,9,V8,1cm³,přesně platné482ploch. Model uložen. Tvar boků spirální varianty aplikace označuje za jmenovitý, nikoli obálkový.

## Anuloid a uzavření plochy
Rovinná plocha bez skici: správná instrukce vybrat uzavřený profil; Storno odstranilo rozpracovaný prvek. SkicaXZ: kružnice střed(30,0),Ø16 nakreslena dvěma kliky, souřadnice a průměr ověřeny panelem. Dokončit skicu automaticky otevřelo vysunutí – nutno zrušit pro plošné modelování (UX zbytečný krok). Plošná rotace360° kolem svislé osy skici vytvořila anuloid76×76×16,r d7cc2e. Vizuálně uzavřený, bez objemového tělesa. Následné Uzavřít do tělesa s výchozí tolerancí0,01 selže: „Jedna plocha objem neuzavírá – přidejte další plochy.“ Toto nesprávně odmítá platný případ jediné periodické uzavřené plochy. Repro QA-FULL-05_PLOCHY.mncad,r0c40ae.

## Další plošné/reference scénáře
- Osa plošné rotace Průsečnice dvou rovin: oba vstupy nabízejí jen plochy tělesa; menu pouze klik, seznam, aktuální výběr, vymazat. Klik na základní rovinuXZ ve stromu nic nezvolil. Bez předchozího tělesa hláška Odkaz na plochu vyžaduje těleso. V tomto scénáři nelze zadat průsečnici dvou základních rovin, přestože jsou ve stromu. Zrušení obnovilo původní geometrii. Průsečnice dvou skutečných rovinných stěn ještě NETESTOVÁNA.
- Plný anuloid: Zesílit plochu2mm po normále selže s doporučením menší tloušťky/sešití; retest0,5mm proti normále též selže,r76cd93. Uložen ANULOID_ZESILENI_CHYBA.mncad.
- Změna rodičovské rotace360→180° opraví stejnou operaci0,5mm: dutý půlanuloid76×38×16,V2295mm³,4přesněplatnéplochy,r480aa8. ExportSTEPGUI zpětněnačten aplikací1těleso,rozdílobjemu0,0000%,obálkaodchylka0. SouborANULOID_180_STENA_0_5.step+nativní.
- Křivka průniku: výchozíXY vytvoří prvek bezchyby rb90afd, v softwarovém náhledu křivky vizuálně nepotvrzeny (neoznačit plný průchod). Odsazení100 správněhlásí Rovina model neprotíná; návrat0 odstraní chybu.
- Oříznout rovinouYZ za zesílením správněhlásí Není co oříznout – vytvořte nejdřív plochu. Dvakrát Posunout výš přes historii přesune ořez před zesílení, výsledkem čtvrtanuloid38×38×16,V1,1cm³,4přesněplatnéplochy,r3616a8. Opačná strana− vytvoří druhou čtvrtinu stejnévelikosti,r55bb55,přesněplatné4plochy. Undo vrátí3616a8,Redo55bb55; funguje. Po změněstrany/Redo se ale pohledHorní automatickyzměnínaIzometrii (ztráta kontextu pohledu). SouborANULOID_OREZ_ZESILENI_PRUNIK.mncad.
