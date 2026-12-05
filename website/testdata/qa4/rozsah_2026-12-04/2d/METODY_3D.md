# Lem obdélníku a zrcadlení dvou otvorů

Obě zkoušky 4. 12. 2026 vycházejí ze samostatně otevřených kopií nativního výkresového přípravku QA-FULL-57 VYKRESOVA NASTAVENI. Tělesem před operacemi je kvádr 60 × 40 × 20 mm. Jeho dolní roh je v počátku a objem činí 48 000 mm³. Oba příkazy zůstávají v původním počtu funkcí. [Výchozí model](metody_deska_vstup.mncad)

## LIP-03 · Druhé obdélníkové čelo zůstane bez lemu

V pohledu Horní zvolte Tvorba → Lem / drážka a levým tlačítkem vyberte obdélníkové čelo. Zvolte Lem, šířku 3 mm, výšku 2 mm a odstup od okraje 0. Po potvrzení vzniklo přesně očekávaných 1 128 mm³. Plocha horního okraje činí 60 × 40 − 54 × 34 = 564 mm² v z = 22 mm. Stěny otvoru ve x = 3 a 57 mm a y = 3 a 37 mm vymezují vnitřní obdélník 54 × 34 mm. Přesná kontrola vrátila jedno platné těleso o objemu 49 128 mm³. [Nativní stav pro jedno čelo](lip_03_po.mncad) · [Přímá měření všech 11 ploch](lip_03_mereni.txt)

V historii zvolte pravým tlačítkem vytvořený lem a Upravit parametry. Přepněte na Spodní a klikněte na protilehlé čelo. Panel ukáže dvě vybrané plochy. Potvrďte OK. Nativní dokument uložil obě rovinné reference se středy (30,20,20) a (30,20,0) a s plochou 2 400 mm². Dva stejně vysoké obvodové lemy by měly celkem přidat 2 256 mm³. Očekávaný objem 50 256 mm³ a rozsah z od −2 do 22 mm. Skutečný objem zůstal **49 128 mm³**, rozsah z **0 až 22 mm**. Spodní původní plocha F10 je stále celý obdélník 2 400 mm² v z = 0. Horní okraj F2 má opět 564 mm² v z = 22 mm. Otevření uloženého nativního modelu tento výsledek zopakovalo. [Panel se dvěma výběry](lip_03_dve_panel.txt) · [Nativní model se dvěma referencemi](lip_03_dve.mncad) · [Opětovné otevření a měření](lip_03_dve_po_obnove.txt)

Konstruktér dostane potvrzený prvek s přesně platným tělesem. Při měření a výrobě chybí druhý zvolený obvod. Zpracovat obě přijatá čela nebo nepodporovaný další výběr odmítnout s vysvětlením. Starší B21 pro aproximovaný kruhový lem zůstává samostatnou vadou. Tento běh pokrývá vybrané dvě protilehlé roviny a režim Lem.

## MIRROR-07 · Zrcadlit dva vybrané odebírací prvky

Do původní desky 60 × 40 × 20 mm byly z uživatelské konzole vytvořeny dvě průchozí díry. QA_D6 má střed (8,10) a Ø6, QA_D8 má střed (19,29) a Ø8. Měření před operací dalo dvě válcové stěny a objem 46 429,204 mm³. Tvorba → Zrcadlit prvky. Vypněte Všechny dosavadní prvky, zaškrtněte jen QA_D6 a QA_D8, vyberte YZ a zadejte odsazení 30 mm. Potvrďte OK. Obě označení i odsazení obsahuje nativní výstup. [Výchozí kopie se dvěma otvory](mirror_07_vstup.mncad) · [Vstupní měření](mirror_07_vstup_mereni.txt) · [Panel potvrzeného výběru](mirror_07_panel.txt)

Zůstalo jedno těleso. Válcové stěny byly naměřeny v (8,10), (52,10) pro Ø6 a (19,29), (41,29) pro Ø8. Všechny čtyři osy mají rozsah z 20 až 0 mm. Výsledný objem **44 858,407 mm³** je shodný s analytickou hodnotou na přesnost výpisu. Další odebraný objem je 20π(3² + 4²) = 1 570,796327 mm³. Základní deska a původní dvě díry zůstaly zachovány. Dříve nalezené B18 a U14 se týkají odlišných výběrových režimů. [Výsledek a obě reference](mirror_07_po.mncad) · [Přesné měření všech čtyř os a objemu](mirror_07_mereni.txt) · [Horní pohled](mirror_07_ctyri.jpg)
