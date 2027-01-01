# Mnástrojárna CAD – kompletní dokumentace a návod k obsluze

> Kompletní návod k online 3D/2D CADu Mnástrojárna CAD: ovládání, skicování s vazbami, tvorba dílů (vysunutí, rotace, díry, zaoblení, pole), plochy, plech, svařence a svary, sestavy a vazby, výkresy do PDF/DXF/DWG, 2D CAD s příkazovým řádkem, hladinami, kótami, bloky a rozvrženími (editor DWG a DXF v prohlížeči), knihovna 141 rodin normálií, import a export STEP, IGES, STL, 3MF, DXF, DWG, sdílení krátkým odkazem. Zdarma v prohlížeči, bez instalace, česky.

- Aplikace: https://www.mnastrojarna.cz/cad
- Webová dokumentace: https://www.mnastrojarna.cz/cad/dokumentace
- Příručka PDF: https://www.mnastrojarna.cz/cad/mnastrojarna-cad-prirucka.pdf
- Verze: 24. vlna (prosinec 2026), aktualizováno 2026-12-05
- Jazyk: čeština · Licence: zdarma, bez registrace · Vydavatel: Mnástrojárna s.r.o., https://www.mnastrojarna.cz

## Hlavní funkce

- Parametrické 3D modelování s historií prvků (vysunutí 8 ukončení, rotace, tažení, šablonování, díry podle ISO 273, závity, zaoblení 6 variant, sražení 5 variant, úkos, skořepina, žebro, pružina, text, pole 5 druhů, zrcadlení, přímé úpravy)
- Skica s řešičem vazeb: 13 vazeb, 8 kót, automatické vazby, číselné zadání u kurzoru, stav určenosti, ořez, odsazení, projekce hran
- Referenční systém zadání: 14 voleb bodu, 8 směrů, 12 definic rovin, 10 os, pomocná rovina / osa / bod / souřadný systém
- Plochy (19 příkazů), plech s rozvinem DXF (12), svařence a rámy z profilů (13) se svary koutovými, tupými podle ISO 9692-1, děrovými a bodovými a značkami ISO 2553
- Sestavy: komponenty, podsestavy, vazby, kolize, kusovník, rozložený pohled, průvodce rámem vstřikovací formy
- Výkresy: pohledy, řez, detail, chytré kóty s funkčními rozměry, drsnosti, geometrické tolerance, tabulka děr a souřadnicové kóty, kusovník, razítko ve třech šablonách s nepředepsanými tolerancemi ISO 2768; export PDF, DXF, DWG R2000–R2018, SVG
- Kontrola modelu podle výkresu zákazníka: předloha DWG / DXF / PDF, výtah kót a děr, porovnání pohledů s pokrytím v %, kontrola kót
- 2D CAD (2D výkres): příkazový řádek se zkratkami AutoCADu, hladiny, typy čar, uchopení, kóty a kótovací styly, šrafy, bloky s atributy, rozvržení s výřezy v měřítku, tisk PDF; editor DWG R2000–R2018 a DXF R12–R2018
- Knihovna 141 rodin normálií ve 13 skupinách zadávaných textem
- Import STEP, IGES, BREP, STL, OBJ, 3MF, glTF, PLY, OFF, DXF, DWG; export STEP, BREP, STL, 3MF, OBJ, GLB, VRML, DXF, DWG
- Formařské nástroje: analýza úkosů, zebra, křivost, tloušťka stěn, smrštění, vyhazovače, chlazení
- Proměnné, rovnice a stavy (konfigurace), paleta příkazů, nastavitelné klávesové zkratky, dotykové ovládání, mikronávody u každé ikony (česky, anglicky, německy)
- Sdílení krátkým odkazem mnastrojarna.cz/s#KÓD: díl, sestava i výkres jedním tlačítkem (WhatsApp, e-mail, Teams, SMS), platnost 1–90 dní nebo bez omezení, volitelné heslo, zneplatnění; dokument se šifruje v prohlížeči, na serveru je jen šifrovaný obsah
- Rozhraní pro AI agenty a automatizaci: konzole Textové příkazy (česky/anglicky/německy), JSON formát dokumentu se schématem, JavaScript API window.mcad, výběr hran a ploch pravidlem, textová zpětná vazba, výstupy bez dialogů, převod dokumentu na textový skript, příkazová řádka mcad pro textové modelování a výstupy bez prohlížeče

## Obsah

- 1. Co je Mnástrojárna CAD
- 2. Rychlý start – první díl za pět minut
- 3. Obrazovka a ovládání
- 4. Zadávání hodnot a odkazů na geometrii
- 5. Skica
- 6. Tvorba těles – prvky a jejich možnosti
- 7. Plochy (plošné modelování)
- 8. Plech
- 9. Svařence a ocelové konstrukce
- 10. Knihovna normálií
- 11. Sestavy
- 12. Formařské nástroje
- 13. Výkresy
- 14. 2D CAD – 2D výkres (DWG / DXF)
- 15. Analýza a měření
- 16. Proměnné, rovnice a stavy dílu
- 17. Soubory, import a export
- 18. Sdílení odkazem
- 19. Nastavení
- 20. Klávesové zkratky
- 21. Mobil a dotykové ovládání
- 22. Pro AI agenty a automatizaci
- 23. Omezení a poctivé srovnání s desktopovými CADy
- 24. Vaše data a soukromí
- 25. Slovníček pojmů
- 26. Historie verzí
- Časté otázky

## 1. Co je Mnástrojárna CAD

Profesionální parametrický 3D a 2D CAD, který běží přímo ve webovém prohlížeči – bez instalace, bez registrace a zdarma. Vytvořila ho nástrojárna Mnástrojárna s.r.o. pro konstruktéry, údržbu, vývojáře a studenty, kteří potřebují rychle vymodelovat díl, sestavu nebo výkres a případně rovnou poptat výrobu.

![Úvodní obrazovka Mnástrojárna CAD s nedávnými soubory a rychlými akcemi](https://www.mnastrojarna.cz/cad/docs/start.webp)

*Úvodní obrazovka: Nový díl, Nová sestava, Nový výkres, nedávné soubory s náhledy, otevřít / importovat, knihovna normálií.*

Jádrem je geometrický modelář OpenCascade (OCCT) přeložený do WebAssembly – stejná třída jádra jako u desktopových CADů. Počítá ve vašem prohlížeči (ve webovém workeru, aby uživatelské rozhraní zůstalo plynulé). Modely se neodesílají na server a ve výchozím nastavení se neukládají ani do prohlížeče – rozpracovaná práce žije jen v otevřené kartě a v souborech, které si uložíte do svého počítače (.mcad, STEP). To je důležité pro dokumentaci pod NDA. Jedinou výjimkou je sdílení odkazem, které spustíte sami: na server pak jde jen kopie zašifrovaná už ve vašem prohlížeči (kapitola 18).

### Co umí

- Díly: skica s vazbami a kótami → vysunutí, rotace, tažení, šablonování, díry (průvodce), závity, zaoblení, sražení, úkosy, skořepina, žebra, pružiny, text, přímé úpravy ploch, pole 5 druhů, zrcadlení, proměnné a stavy (konfigurace).
- Plochy: plošné vysunutí a rotace, tažení a šablonování ploch, odsazení, prodloužení, ořez, sešití, uzavření do tělesa, záplaty, křivky průniku, šroubovice.
- Plech: základní plech, ohyby z hrany, lemy, ohyb podle čáry, výřezy, rohové úlevy, prolisy, rozvin do DXF/SVG, tabulka ohybů.
- Svařence: konstrukční profily (IPE, HEB, UPN, L, jäkl, trubky), rámy z profilů, desky, ořezy, víčka, styčníky; svary koutové, tupé s úpravou hran, děrové a bodové se svarovým kovem jako tělesem a hmotností, značky svarů na výkrese, kusovník řezů a tabulka svarů.
- Sestavy: komponenty, podsestavy, vazby, kontrola kolizí, kusovník, rozložený pohled, průvodce rámem vstřikovací formy.
- Výkresy: pohledy, řezy, detaily, kóty, drsnosti, geometrické tolerance, tabulky děr, kusovník s pozicemi, razítko; export PDF, DXF, DWG (R2000–R2018) a SVG.
- 2D výkresy (2D CAD): samostatný 2D výkres jako v AutoCADu – příkazový řádek, hladiny, typy čar, uchopení, kóty a kótovací styly, šrafy, bloky s atributy, rozvržení s výřezy v měřítku a tisk do PDF; otevře, upraví a uloží DWG (R2000–R2018) i DXF (R12–R2018) – kapitola 14.
- Knihovna normálií: 141 rodin ve 13 skupinách (šrouby, matice, podložky, kolíky, pera, ložiska, ozubená a řetězová kola, řemeny a řemenice, ocelové a hliníkové profily, pružiny, O-kroužky, normálie forem, lineární technika, pneumatika, potrubí) – stačí napsat „ISO 4762 M8x30“ nebo „IPE 200 1500“.
- Import a export: STEP, IGES, BREP (přesná geometrie), STL, OBJ, 3MF, glTF/GLB, PLY, OFF (sítě), DXF a DWG (2D výkresy; DXF i jako skica); u nativních formátů (SolidWorks, Inventor, ZW3D, CATIA, Creo, Fusion…) poradí, jak je převést.
- Formařské nástroje: analýza úkosů, zebra pruhy, mapa křivosti, tloušťka stěn, smrštění podle materiálu, návrh vyhazovačů a chladicích kanálů, dělicí rovina, rám formy s normáliemi.
- Sdílení a automatizace: krátký odkaz mnastrojarna.cz/s#KÓD s dokumentem zašifrovaným už v prohlížeči (kapitola 18); textové příkazy, API a příkazová řádka pro AI agenty a skripty (kapitola 22).
- Mikronávody: po najetí myší na ikonu se ukáže, co nástroj dělá, postup a tip (kapitola 3).

### Požadavky

- Moderní prohlížeč s WebGL 2 a WebAssembly: Chrome, Edge, Firefox, Safari (desktop i mobil). Doporučeno 8 GB RAM pro větší sestavy.
- Myš s kolečkem pro pohodlné otáčení; na dotykovém zařízení funguje jeden prst = otáčení, dva prsty = posun a přiblížení, dlouhý stisk = kontextová nabídka.
- Spuštění: otevřete adresu mnastrojarna.cz/cad. Jádro (asi 10 MB) se stáhne jen poprvé, pak se načítá z mezipaměti.

> Tip: Celý program je česky, včetně chybových hlášek, které vždy říkají, co udělat jinak („Vyberte rovinnou plochu…“, „Vzdálenost musí být kladná…“).

## 2. Rychlý start – první díl za pět minut

Postup, který vás provede od prázdného dílu k výkresu v PDF a souboru STEP.

1. Nový díl: program se otevře s prázdným dílem (tři základní roviny XY, XZ, YZ, mřížka vypnutá); na úvodní obrazovce jsou čtyři šablony – Nový díl, Nová sestava, Nový výkres (otevře díl ze souboru a rovnou založí výkres) a Nový 2D výkres (2D CAD, kapitola 14). Nevíte-li, co která ikona dělá, najeďte na ni myší – ukáže se mikronávod s postupem (kapitola 3).
2. Skica: v pásu Tvorba → Skica vyberte rovinu (XY = půdorys). Klávesou r nakreslete obdélník dvěma kliky, nebo začněte psát čísla: 60 Tab 40 Enter vytvoří obdélník 60 × 40 mm i s kótami.
3. Dokončit skicu (tlačítko vpravo nahoře nebo Enter). Program rovnou nabídne Vysunutí – zadejte výšku (např. 20) a potvrďte Enter.
4. Díra: h nebo Tvorba → Díra; klikněte na horní plochu – bod a osa se doplní samy. Zvolte typ (vrtaná, válcové / kuželové zahloubení, závit), např. „Pro šroub M8“, ukončení „Skrz vše“, Enter.
5. Zaoblení: b, klikněte na hrany, zadejte poloměr, Enter. Hrany lze vybírat i přes filtr výběru „Hrana“ ve stavovém řádku.
6. Výkres: pás Výkres → Nový výkres. Vznikne list s pohledy a izometrií; doplňte kóty a drsnosti, pak PDF (nebo DXF/DWG).
7. Export: Soubor → Export 3D → STEP pro jiný CAD nebo CAM; Uložit projekt (.mcad) uchová celou historii prvků. Při každém uložení a exportu se program zeptá, kam a pod jakým názvem soubor uložit (v Chrome a Edge systémovým dialogem; další Ctrl+S ukládá do téhož souboru, Uložit jako… se zeptá znovu). Tlačítko Poptat výrobu připraví STEP a e-mail naší nástrojárně.

### Ukázkové modely

Na úvodní obrazovce a v kartě Data → Ukázky jsou hotové modely, na kterých je vidět, co program umí. Dají se rozebrat, měřit i upravovat; složité se stáhnou až po kliknutí.

- Převodovka se šikmými zuby – dva stupně, ložiska, dělená skříň, vazby ozubení a pohyb.
- Svařovaný ložiskový stojan – housenky svarů jako tělesa, obrábění po svaření, výkres se značkami svarů.
- Plechový kryt s rozvinem – ohyby, lemy, žaluzie, prolisy, průchodky a rozvin s čarami ohybů.
- Hřídel převodovky – drážkování, drážka pro pero, zápichy, závit a výkres s tolerancemi a drsností.
- Přechodový kus a Čep M20 – šablonování a jeden díl ve více velikostech.

![Formulář vysunutí s ukončením K ploše a rozbalenou sekcí Začátek, směr, tenká stěna](https://www.mnastrojarna.cz/cad/docs/vysunuti.webp)

*Formulář prvku: hodnoty lze psát, vybírat klikem v modelu nebo zvolit pravým tlačítkem z nabídky způsobů zadání.*

## 3. Obrazovka a ovládání

Rozložení vychází ze ZW3D a SolidWorks: pás karet nahoře, správce historie vlevo, okno příkazu hned vedle něj, 3D okno a řádek výzev dole.

![Pás karet Tvorba: Skica, Tvar, Primitiva, Konstrukční prvky, Úpravy, Přímé úpravy, Základní editace, Reference, Knihovna](https://www.mnastrojarna.cz/cad/docs/ribbon-tvorba.webp)

### Titulní lišta

Logo (zpět na web), rychlé akce Nový díl / Otevřít / Uložit, Zpět / Znovu (Ctrl+Z, Ctrl+Y), karty otevřených dílů a sestav, přepínač světlého/tmavého vzhledu a tlačítko Poptat výrobu.

### Záložky dokumentů

Nahoře má každý díl a každá sestava jednu kartu. Díly otevřené ze sestavy stojí hned za ní a jsou k ní viditelně přiřazené společným pruhem; kterého dílu se týkají, poznáte na první pohled. + otevře nový díl, × (nebo prostřední tlačítko myši) kartu zavře se vším, co k dílu patří, a při neuložených změnách se jednou zeptá. Tlačítko s počtem karet otevře jejich seznam. Po obnovení stránky se záložky vrátí jen se zapnutým šifrovaným úložištěm (Nastavení → Soubory); ve výchozím režimu Neukládat žije práce jen v této kartě prohlížeče – před zavřením nebo obnovením ji uložte (Ctrl+S) nebo exportujte. Přepnutí jazyka CADu otevřené záložky přenese i v režimu Neukládat.

### Soubory dílu a sestavy

Pod kartami je pruh s tím, co k otevřenému dílu nebo sestavě patří: Model → STEP → Výkres → PDF → DXF. U každého je stav: aktuální, zastaralé, zatím není, nová revize. Klik na Model nebo Výkres tam přejde a vrátí se do stejného pohledu, na stejný list a ve stejném zvětšení. Klik na to, co zatím není, to vytvoří. Vlevo je cesta Sestava › Podsestava › Díl, klikem se vrátíte výš.

- Změna modelu jde dolů: výkres se přepočítá sám, kóty bez opory program ohlásí. STEP, PDF a DXF zastarají a po uložení nebo po chvíli klidu se samy přepíšou do stejného souboru.
- Změna výkresu jde jen dolů: zastará jen PDF a DXF výkresu, model ani STEP ne. Přepíšete-li na výkrese hodnotu kóty (tužka u kóty nebo dvojklik na vybranou kótu), program se zeptá Změnit i model? Tolerance, poznámky a umístění se neptají.
- Kdy to jde samo: v Chrome a Edge na počítači, když soubor uložil MCAD a prohlížeč k němu má povolení. V ostatních prohlížečích a na telefonu stiskněte Aktualizovat vše, nové soubory se stáhnou.
- Pojistky: vydaný výkres se nikdy nepřepíše, program nabídne novou revizi. Soubor, který mezitím změnil jiný program, se nepřepíše bez dotazu. Když se export nepovede, starý soubor zůstane.
- Díl v sestavě: díl otevřený ze sestavy (pravé tlačítko › Otevřít ve vlastní kartě) je s ní propojený. Po změně sestava nabídne převzetí nové podoby, nebo ji převezme sama, když to zapnete.
- Klávesy: Alt+Page Up a Alt+Page Down předchozí a další karta, Alt+Shift+Page Up a Alt+Shift+Page Down model a výkres, Alt+Home o úroveň výš. Textem: rodina, rodina přejít výkres, rodina aktualizovat, rodina automatika vypnout.

### Pás karet (ribbon)

Tlačítka jsou seskupená a každá skupina má pod sebou název (Skica, Tvar, Primitiva, Konstrukční prvky, Úpravy…; ve skice Uchopení, Kreslení, Úpravy, Vazby, Kóty, Nástroje). Popisek tlačítka i název skupiny jsou psané čitelným písmem; po najetí myší se zobrazí mikronávod (viz níže).

Hlavní příkazy mají ikonu 48 px, vedlejší 32 px. Pás se při nedostatku místa nezmenšuje, posouvá se: kolečkem, tažením myší, prstem, klávesami se šipkami nebo šipkami na krajích. Ještě větší ikony a písmo zapnete v Nastavení, položka Velikost ikon.

Podobné příkazy sdílejí jedno tlačítko, například Kvádr, Válec, Trubka, Kužel, Koule a Kopule. Klik spustí naposledy použitou variantu, šipka ▼, podržení nebo klávesa šipka dolů ukáže ostatní. Vysvětlivku má každé tlačítko, pole i volba: najeďte myší, na telefonu podržte.

Desetinnou čárku i tečku berou všechna pole stejně (23,5 = 23.5). Souřadnice bodu proto oddělujte středníkem nebo mezerou: 30;20, 30 20.

| Záložka | Obsah |
| --- | --- |
| Soubor | Nový díl / sestava / 2D výkres, otevřít a importovat, uložit projekt, sdílet odkazem, otevřít sdílený dokument, export 3D, výkres, rám vstřikovací formy, ukázkové díly, knihovna normálií, nastavení, klávesové zkratky, poptávka výroby. |
| Tvorba | Skica (11 způsobů volby roviny), Vysunout, Rotovat, Tažení, Šablonovat, Text; Kvádr, Válec, Trubka, Kužel, Koule; Díra, Závit, Rozříznout, Žebro, Pružina; Zaoblit, Srazit, Úkos, Skořepina; Vytáhnout / Zatlačit, Odsadit, Odstranit plochu, Zesílit, Barva plochy; Pole, Zrcadlit, Přesunout / otočit; Rovina, Osa, Bod, Souřadný systém; Normálie; pokročilé úpravy (proměnné a plné zaoblení, zaoblení řetězce, sražení D1×D2 / D×úhel, zrcadlení prvků, pole podél křivky, výplňové pole, zkrut, kopule, text na válci, úkos od dělicí roviny, lem / drážka, měřítko v bodě, díry v bodech, znovu použít nástroj). |
| Plochy | 19 příkazů plošného modelování a plochy třídy A: N-stranná výplň G0/G1/G2, přechodová plocha, prodloužení G1/G2, analýza návaznosti, hřebeny křivosti, zebra, úprava řídicích bodů volných ploch (kapitola 7). |
| Plech | 12 příkazů plechových dílů včetně rozvinu (kapitola 8). |
| Svařence | 13 příkazů: profily a rámy, spoje, svary koutové, tupé, děrové a bodové, kusovník řezů a tabulka svarů (kapitola 9). |
| Nástroje | Měřit, Vlastnosti, Hmotnost, Řez, Proměnné, Stavy dílu, Formařské nástroje, Kontrola geometrie, Sjednotit plochy, Tloušťka stěn; Kontroly (přesná kontrola tělesa a STEPu, sestava, výstup výkresu, sdílený odkaz, původ), Díry a válce. |
| Zobrazení | Pohledy (izometrie, přední, horní, pravý, zadní, spodní, levý), styl zobrazení, kamera (přizpůsobit, perspektiva / pravoúhlá), mřížka a osy, barva tělesa, pozadí, schéma myši (ZW3D / SolidWorks / touchpad). |
| Výkres | Nový výkres a výkresová dokumentace (kapitola 13); Zdroje kót, Podle předlohy. |
| Data | Zakázka (začít, zadání, stav, deník), Předání (předat, předávací zpráva, blokovat); nastavení, paleta příkazů, úvodní obrazovka, otevřít / import, uložit, export (3D formáty i textový skript dokumentu), sestavy, ukázky. |
| Skica | Objeví se při otevřené skice: uchopení, kreslení, úpravy, vazby, kóty a nástroje (kapitola 5). |

2D výkres má vlastní pás karet (Výkres, Kreslení, Úpravy, Hladiny, Poznámky, Bloky, Rozvržení, Výstup) a příkazový řádek – viz kapitola 14.

### Zakázka a předání

Panel Zakázka a předání otevřete tlačítky Data › Zakázka nebo Předání, z nabídky Soubor, z karet Nástroje a Výkres i z okna výkresu. Na telefonu se otevře jako spodní list a model zůstane vidět. Záložky jdou podle postupu práce:

- Zakázka: Začít zakázku (druh práce, název), Zapsat zadání přesně tak, jak přišlo, Doplnit zadání (původní platí dál), Stav zakázky, Uložit deník do souboru, Ukončit zakázku.
- Podle předlohy: vyberte výkres zákazníka a klikněte na Překreslit nebo Vymodelovat. Program sepíše kóty předlohy; po vymodelování klikněte znovu a kóty se porovnají jedna po druhé.
- Zdroje kót: Vypsat zdroje kót ukáže u každé kóty, odkud její hodnota je. Kliknutím na kótu zdroj zapíšete (zadal uživatel, odvozeno výpočtem, doplní zákazník, odhad se souhlasem, záměrná změna).
- Kontroly: přesná kontrola tělesa i souboru STEP, kontrola sestavy, ověření výstupu výkresu zpětným čtením, ověření sdíleného odkazu a původu dílu.
- Díry a válce: seznam všech děr, válců, pomocných prvků nebo údaje o tělese najednou.
- Předání: vyberte soubory (PDF, STEP, odkaz) a klikněte na Předat; předávací zprávu zkopírujete jedním tlačítkem. Když práci nejde dokončit, zapište důvod a klikněte na Označit jako blokované.
- Výsledek od AI na webu: když model staví AI u sebe, vznikají jen soubory. Bez odkazu předávací zpráva nabídne jeho uložení; odpovězte „uložit odkaz“ a dostanete krátký odkaz s QR kódem, který model otevře na počítači i telefonu. Soubor .mcad můžete také rovnou otevřít tlačítkem Otevřít.

Přepínač Přísný režim dole v panelu zastaví akci při prvním varování nebo chybě a dokument nechá beze změny; výjimky zadáte kódem hlášky. Každé tlačítko dělá přesně totéž co stejný textový příkaz, takže se zapíše i do deníku zakázky.

### Mikronávody u ikon

Když najedete myší na kteroukoli ikonu pásu karet a chvíli počkáte (asi 0,4 s), objeví se u ní mikronávod: název a klávesová zkratka, jednou větou co příkaz dělá, kdy ho použít, co vybrat předem, postup v jednom až třech krocích s názvy polí přesně jako ve formuláři, odpovídající textový příkaz a tip na nejčastější past. Při přejíždění po sousedních tlačítkách se návod přepíná hned, bez dalšího čekání.

![Mikronávod u ikony Díra na kartě Tvorba: co příkaz dělá, kdy ho použít, co vybrat, postup ve třech krocích, textový příkaz a tip](https://www.mnastrojarna.cz/cad/docs/mikronavod.webp)

*Mikronávod u ikony Díra: co příkaz dělá, kdy ho použít, co vybrat, postup, odpovídající textový příkaz a tip.*

- Neaktivní (šedé) tlačítko návod ukáže také – a zvýrazněným řádkem navíc řekne, proč je neaktivní a co udělat, například „Nejdřív vyberte plochu (filtr výběru Plocha).“ nebo „Sestava zatím nemá komponenty.“
- Návody mají i položky rozbalovacích nabídek, rychlá lišta u výběru, tlačítka výkresového prostředí a pás 2D výkresu.
- Klávesnice: návod se ukáže hned, když na tlačítko přejdete tabulátorem; Esc, kliknutí nebo posun ho zavře.
- Dotykový displej: návod vyvolá dlouhý stisk ikony (asi půl sekundy) – příkaz se přitom nespustí; běžné klepnutí příkaz spustí.
- Návody jsou v češtině, angličtině i němčině podle jazyka rozhraní.
- Kdo je nepotřebuje, vypne je v Nastavení → Obecné → Mikronávody u ikon; potom se u ikon zobrazuje jen krátká bublina s názvem a zkratkou.

### Správce historie (vlevo)

Záložka Historie ukazuje strom prvků v pořadí stavby: kliknutím prvek vyberete, dvojklikem nebo ikonou tužky upravíte, pravým tlačítkem otevřete nabídku (přejmenovat, potlačit, smazat, přesunout, vrátit se před prvek). Prvek s chybou má červený vykřičník a pod ním srozumitelnou hlášku. Červená čára se šedým úchytem je posuvník stromu (jako v ZW3D): přetažením myší nebo prstem, šipkami ↑ ↓ (Home, End) nebo z nabídky prvku (Vrátit sem, Vrátit za prvek, Posuvník na konec) vrátíte model do dřívějšího stavu. Prvky pod čárou jsou zašedlé a nestaví se, nejsou ale smazané ani potlačené. Ve vráceném stavu můžete upravit skicu nebo prvek a nový prvek se vloží na místo čáry. Po posunu čáry dál nebo na konec se zbytek historie dopočítá. Posuvník lze postavit i těsně nad chybový prvek a podívat se, jak díl vypadal před ním. Poloha se ukládá do souboru .mcad a funguje se Zpět / Znovu. Dokud čára není na konci, export hlásí varování, výkres zůstane PRACOVNÍ a předání je blokované. Záložka Proměnné spravuje parametry a rovnice, záložka Stavy konfigurace dílu. U sestavy je zde strom komponent a podsestav.

### 3D okno

- Pohledová kostka vpravo nahoře: klik na stranu, hranu nebo roh otočí model do daného pohledu, tažením za kostku se model otáčí volně, domeček vrátí základní pohled. Při pohledu přímo na jednu stranu jsou kolem kostky šipky na čtyři sousední strany a dvě obloukové šipky, které obraz pootočí o 90°. Popisky zůstávají čitelné v každém natočení. Přechod je plynulý; kdo má v systému omezený pohyb, uvidí cílový pohled hned.
- Lišta zobrazení uprostřed nahoře: barva (vybrané plochy nebo komponenty, bez výběru celý díl), styl zobrazení, průhlednost, řez, skrýt / zobrazit, přizpůsobit a filtr výběru. Šipkou vpravo se sbalí na jedno tlačítko, na telefonu začíná sbalená.
- Lišty na telefonu: úchytem pod kartami je vytáhnete dolů po stupních: karty, nástroje, celá hlavička. Tažením nahoru je zase schováte, klepnutí na úchyt ukáže nebo schová nástroje. Jakmile začnete kreslit, hlavička uvolní místo modelu; tlačítko Zpět a šipka „Ukázat všechny lišty“ zůstanou vpravo u karet. Na šířku jsou vidět jen karty: klepnutím na kartu se nástroje vysunou přes model a po výběru příkazu se samy zatáhnou. Totéž platí ve výkresu a ve 2D výkresu.
- Osový kříž vlevo dole, mřížka v základní rovině, informační štítky dole (rozměry obalového kvádru, objem, hmotnost podle materiálu).
- Výběr: klik vybere entitu podle filtru (Vše / Prvek / Plocha / Hrana / Bod / Těleso; v sestavě Komponenta / Podsestava). Ctrl+klik přidává do výběru, Esc ruší.
- Výběr oknem: stiskněte levé tlačítko a táhněte. Zleva doprava je okno (modrý plný rámeček) – vybere jen entity, které leží celé uvnitř; zprava doleva je křížení (zelený čárkovaný rámeček) – vybere i entity, kterých se rámeček jen dotkne. U rámečku se průběžně ukazuje, co se vybere („12 ploch · 30 hran“). Bez klávesy okno výběr nahradí, s Ctrl nebo Shift přidá, s Ctrl+Shift nebo Alt odebere; Esc tažení zruší. Krátký klik (do 4 px) dál vybírá jednu entitu. Co se vybírá, určuje filtr: Vše = plochy dílu, v sestavě komponenty; ostatní podle názvu. Okno bere jen viditelné entity; Nástroje → Filtr → Okno vybírá i skryté vybere i zakryté (styl Drátový a Průhledný vždy). Při řezu se nevybírá nic pod víčkem řezu. Oknem lze plnit i formuláře prvků (hrany do Zaoblit / Srazit, plochy do Skořepiny, Úkosu…) a nástroj Měření (víc než dvě entity = součet délek hran a obsahů ploch). Okno nezačne na gizmu ani na úchytu.
- Mini lišta: po výběru plochy, hrany, bodu nebo tělesa se u kurzoru objeví 3–4 nejčastější příkazy (např. plocha → Nová skica na ploše, Vytáhnout / Zatlačit, Odsadit plochu, Odstranit plochu); „⋯“ otevře úplnou kontextovou nabídku.
- Pravé tlačítko: kontextová nabídka podle entity (zaoblit hranu, skica na ploše, měřit odsud, barva plochy, vlastnosti…) plus pohledy, styl a filtr výběru.
- Údaje o výběru: po výběru jedné entity se vpravo dole ukáže panel s údaji (typ plochy, obsah, střed, normála, poloměr, osa; u hrany délka, typ křivky; u tělesa objem, povrch, hmotnost, těžiště).

![Mini lišta u kurzoru po kliknutí na válcovou plochu a inspektor s údaji o ploše](https://www.mnastrojarna.cz/cad/docs/mini-lista.webp)

*Mini lišta a inspektor plochy – nejčastější příkazy na jeden klik, údaje bez hledání v nabídkách.*

### Okno příkazu (vedle stromu historie)

Každý příkaz má okno hned vedle stromu historie: nahoře ikona, název příkazu a jméno prvku (kliknutím ho přepíšete), pod ním hlavní volby jako obrázky, rozměry a méně časté volby v rozbalovacích oddílech, dole OK a Storno. Tažením za hlavičku okno přesunete, místo si program pamatuje pro všechny příkazy; dvojklik na hlavičku ho vrátí ke stromu. Okna se nepřekrývají: když na všechna není místo, starší se sbalí do hlavičky a šipkou ho zase rozbalíte. Vybrané plochy a hrany jsou štítky, křížkem je z výběru odeberete. Značka „i“ ukáže vysvětlivku po najetí nebo kliknutí. Stejně se chovají i ostatní panely (měření, údaje, řez, kontroly): otevřou se na volném místě, nepřekrývají se a místo si pamatují. Na telefonu je okno spodní list a nad ním zůstává vidět model. Otevřete-li oken víc, je vidět jeden list a ostatní jsou záložky v jeho hlavičce. Je-li ve sbaleném nebo schovaném okně chyba či varování, má jeho hlavička nebo záložka značku „!“. Okno dílu v sestavě tam začíná nízko, jen s názvem a tlačítkem Upravit díl; šipkou v hlavičce se rozbalí.

Každý prvek má formulář s názvem, parametry a tlačítky OK (Enter) a Storno (Esc). Během úprav se model živě přepočítává; u prvků pracujících s plochami nebo hranami se zobrazuje stav před prvkem, aby šlo pohodlně vybírat. Číselná pole přijímají výrazy (25/2, 10+5*2) i proměnné (=d*3, viz kapitola 16). Pokročilé volby vysunutí jsou sbalené v sekci „Začátek, směr, tenká stěna, úkos, kroucení…“.

Vzorce v každém číselném poli: kterékoli číselné pole programu – rozměry prvků, polohy komponent, nastavení (krok mřížky, počet nedávných souborů), skicář (počet stran mnohoúhelníku), výkres (výška písma, odsazení kót, tolerance), sestava, kolize, pohyb (hmotnost), pružiny, ozubení, plech – přijme vzorec a po Enter nebo opuštění pole ho vyhodnotí: 15-5 → 10, 2*12,5 → 25 (desetinná čárka), (40-2)/2 → 19, proměnné modelu (t*2) i funkce ve stupních (sin(30)*10); znaky ×, ÷ a − se čtou jako *, / a -. Při chybě se u pole objeví hláška (např. „Vzorec „15-“ nelze vyhodnotit“) a zadaný text zůstane k opravě – nic se tiše nesmaže ani nepřepíše. Meze pole (kladné číslo, celé číslo, rozsah) hlásí totéž místo. Navázání na proměnnou (=d*3, kapitola 16) funguje dál.

### Řádek výzev a stavový řádek (dole)

Vlevo program říká, co očekává („Zaoblení: klikáním vyberte hrany v modelu (vybráno 3) · nebo „Ze seznamu / pravidlem…“ ve formuláři · Enter = OK“), vpravo je filtr výběru se zámkem, počet vybraných entit, souřadnice kurzoru, jednotky a schéma myši. Filtr zvolený uvnitř příkazu (třeba Hrana při měření) platí jen pro něj a po dokončení i po Esc se vrátí předchozí: u dílu Vše, v sestavě Komponenta. Zámek vedle filtru ho podrží trvale, i po novém otevření programu.

### Průběh a zrušení výpočtu

Trvá-li výpočet déle než vteřinu, objeví se u spodního okraje ukazatel „Počítám prvek 5/11: Pole 1“ s časem tohoto kroku a celkovým časem. Tlačítko Zrušit výpočet okamžitě ukončí: čekala-li na výpočet jen poslední úprava, vrátí se zpět (Ctrl+Y ji obnoví); u právě otevřeného souboru zůstane dokument beze změny a stav jádra v horní liště nabídne „Výpočet zrušen · přepočítat“. Jádro si pamatuje stav po jednotlivých prvcích, takže přidaný prvek nebo úprava posledního prvku nepřepočítává celou historii.

Běhy a čekání na dokončení. Textové příkazy (konzole, automatizace) i exporty běží jeden po druhém ve frontě; každý běh má číslo (r12) a stav čeká – počítá – dokončeno – zrušeno – chyba. Konzole ukazuje stav běhu, během běhu nikdy neukáže starý protokol (předchozí je jen sbalený pod nadpisem Předchozí běh) a tlačítkem Zrušit běh běh zastaví i po zavření a novém otevření konzole. Uložit, Export a Sdílet pracují s dokončeným stavem: hodnota napsaná do pole (i bez opuštění pole) a rozpracovaná změna výkresu se nejdřív zapíšou do svého dokumentu, a běží-li výpočet, objeví se „Čekám na dokončení výpočtu…“ s tlačítkem Zrušit. Uložený soubor .mcad nese revizi modelu (r·a1b2c3).

Export 3D jako úloha. Po volbě Soubor → Export 3D se nejdřív zeptá na místo uložení, pak úloha ve frontě projde fázemi přestavba modelu → převod → kontrola zpětným načtením (STEP, BREP) → zápis souboru. Vpravo dole má každý export, uložení i výpočet svůj řádek: co se dělá, kolik procent, zbývající čas a Zrušit. Můžete spustit další export, zatímco první ještě běží – počká, až přijde na řadu. Po dokončení řádek nabídne Otevřít nebo Uložit znovu a po chvíli zmizí; chyba zůstane, dokud ji nezavřete. Víc než tři úlohy se sbalí do jednoho řádku, klepnutím se rozbalí. Všechny soubory najdete v Přehledu. Pokud zpětná kontrola zjistí neplatný STEP nebo BREP, úloha skončí chybou a data nevydá. Po zrušení exportu zůstane existující soubor vybraný v dialogu zachovaný.

### Paleta příkazů

![Paleta příkazů Ctrl+K s fulltextovým hledáním příkazů](https://www.mnastrojarna.cz/cad/docs/paleta.webp)

*Paleta příkazů (Ctrl+K): napište část názvu – „dír“, „zaobl“, „rozvin“ – a potvrďte Enter.*

Ctrl+K otevře vyhledávání přes všechny příkazy, ukázky, nastavení i knihovnu. Funguje bez diakritiky a toleruje překlepy.

### Ovládání myší

| Schéma | Otáčení | Posun | Přiblížení |
| --- | --- | --- | --- |
| ZW3D (výchozí) | pravé tlačítko | prostřední tlačítko | kolečko (k místu pod kurzorem) |
| SolidWorks | prostřední tlačítko | Ctrl + prostřední | kolečko |
| Touchpad | levé tlačítko (tažení) | pravé tlačítko | kolečko / gesto |

Schéma se přepíná v Zobrazení → Ovládání myši nebo v Nastavení → Myš a ovládání. Tam je i obrácení kolečka a přiblížení ke kurzoru a volba Levé tlačítko táhne: Výběr oknem | Otáčení. Výchozí je výběr oknem – levé tlačítko pak u všech schémat táhne okno a schéma Touchpad otáčí pravým a posouvá prostředním tlačítkem. Zvolíte-li Otáčení, levé tlačítko otáčí (u schématu Touchpad) a okno začíná jen z prázdného místa mimo model.

### Když se 3D okno nespustí (WebGL)

3D zobrazení potřebuje WebGL – hardwarově akcelerovanou grafiku prohlížeče. Když ji prohlížeč neposkytne (vypnutá grafická akcelerace, vzdálená plocha nebo virtuální stroj bez grafické karty, zastaralý ovladač, firemní zásady), program nespadne: místo modelu zobrazí česky příčinu a postup a ostatní části – nabídky, nápověda, soubory, 2D skica, výkresy – fungují dál. Jádro OCCT model počítá i bez 3D okna.

- Chrome / Edge: Nastavení → Systém → „Použít grafickou akceleraci, je-li k dispozici“, restart prohlížeče; stav ukáže chrome://gpu nebo edge://gpu.
- Firefox: Nastavení → Obecné → Výkon → doporučená nastavení výkonu; about:config → webgl.disabled = false.
- Vzdálená plocha (RDP), Citrix nebo virtuální stroj: otevřete CAD přímo na počítači s grafickou kartou.
- Aktualizujte ovladač grafické karty, zkuste jiný prohlížeč v aktuální verzi nebo jiné zařízení.
- Zkopírovat diagnostiku (na chybové obrazovce i v Nápovědě) zkopíruje verzi programu, prohlížeč, stav WebGL, stav jádra a chybové hlášení – bez jakýchkoli dat dokumentu – k poslání podpoře.

## 4. Zadávání hodnot a odkazů na geometrii

To, co odlišuje profesionální CAD od jednoduchých modelářů, je počet způsobů, jak každý příkaz „nakrmit“. V Mnástrojárna CAD má každé pole bodu, směru, roviny nebo osy stejné možnosti jako v ZW3D nebo SolidWorks.

![Nabídka pravého tlačítka v poli bodu se čtrnácti způsoby zadání](https://www.mnastrojarna.cz/cad/docs/volby-bodu.webp)

*Pole odkazu: pravé tlačítko (nebo „⋯“) nabídne všechny způsoby zadání bodu.*

### Pole odkazu

- Klik v modelu: klikněte do pole (zvýrazní se a ve stavovém řádku je výzva) a pak na vrchol, hranu nebo plochu v 3D okně. Filtr výběru se přepne sám podle toho, co pole očekává. U polí bodu se při najetí na hranu nabídnou uchopovací body (koncové, střed, střed kružnice) – stačí kliknout na značku.
- Psaní: tlačítko xyz přijme souřadnice 10; 20; 0 (oddělovač středník, čárka nebo mezera) nebo relativně @5; 0; 0 od posledního zadaného bodu.
- Nabídka „⋯“ / pravé tlačítko: další způsoby zadání (níže), „Použít aktuální výběr“, „Vybrat ze seznamu…“ a „Vymazat“. Na dotykovém zařízení nabídku otevře dlouhý stisk.
- Otisk entity: odkaz si pamatuje typ, střed a velikost vybrané plochy či hrany. Když později změníte dřívější prvek a indexy se přečíslují, odkaz se znovu najde podle otisku – prvky se nerozbíjejí.

### Způsoby zadání bodu (14 + 3)

| Volba | Co se vybírá | Výsledek |
| --- | --- | --- |
| Vrchol / koncový bod | vrchol tělesa | bod ve vrcholu |
| Střed hrany · Začátek hrany · Konec hrany | hrana | bod v polovině délky / na začátku / na konci |
| Střed kružnice / oblouku | kruhová hrana | střed kružnice |
| Střed plochy | plocha | těžiště plochy (u válce bod na ose) |
| Bod na hraně v % délky | hrana + procento | bod v zadané části délky |
| Střed mezi dvěma body | 2 body | aritmetický střed |
| Mezi dvěma body (poměr) | 2 body + poměr 0–1 | bod na spojnici |
| Odsazený bod podél hrany | bod + hrana + vzdálenost | bod posunutý ve směru hrany |
| Průmět bodu na plochu | bod + plocha | kolmý průmět (u válce na osu) |
| Průsečík hrany s plochou | přímá hrana + plocha | průsečík přímky s rovinou |
| Počátek souřadnic | — | 0; 0; 0 |
| Zadat souřadnice… | čísla | X; Y; Z nebo @dx; dy; dz |
| Bod skici · Pomocný bod · Ze seznamu | entita skici / prvek Bod / seznam entit | asociativní odkaz |

### Způsoby zadání směru (8)

Kolmo na rovinu (normála), osa X / Y / Z, podél hrany nebo osy válcové plochy, dvěma body, normála plochy, vektor čísly, pod úhlem od normály (kolem osy Y skici), tečna křivky.

### Definice roviny (12) – pro skicu, pomocnou rovinu, zrcadlení, řez i úkos

Základní rovina + odsazení · rovnoběžně s plochou (+ odsazení, obráceně) · třemi body · bodem a přímkou · bodem a normálou · pod úhlem k ploše kolem hrany · střední mezi dvěma plochami (u různoběžných půlicí) · tečně k válci · kolmo na křivku v bodě · dvěma hranami · pomocná rovina (+ odsazení) · vlastní (počátek, normála, osa X). Rovina je asociativní – posune-li se plocha, na které skica leží, přepočítá se i skica a vše, co na ní stojí.

![Formulář pomocné roviny s definicí Pod úhlem k ploše kolem hrany](https://www.mnastrojarna.cz/cad/docs/rovina-pod-uhlem.webp)

*Pomocná rovina pod úhlem k ploše kolem hrany – jedna z dvanácti definic.*

### Osa (10)

Osa Y nebo X skici, čára ve skici, hrana modelu, osa válcové plochy, dva body, globální osa, normála pomocné roviny, průsečnice dvou rovin, pomocná osa nebo osa Z souřadného systému.

### Výběr ze seznamu

![Dialog Vybrat ze seznamu se záložkami Vrcholy, Hrany, Plochy a hledáním](https://www.mnastrojarna.cz/cad/docs/vyber-ze-seznamu.webp)

*Všechny plochy, hrany a vrcholy tělesa s typem, středem a rozměrem – s filtrem a hledáním. Hodí se u malých entit a na mobilu.*

### Hrany a plochy prvku: ze seznamu, pravidlem, z výběru

U zaoblení, sražení, skořepiny, úkosu, přímých úprav a prvků rozšíření se hrany a plochy vybírají klikáním v modelu – nebo bez klikání. Odkaz „Ze seznamu / pravidlem…“ ve formuláři otevře seznam všech hran nebo ploch tělesa před prvkem s popisem (typ, směr, velikost, poloha), hledáním a zaškrtávátky. Do pole Pravidlo lze napsat totéž co v textových příkazech: svislé, horní kruhové, +Z, poloměr 5, boční, největší. „+ aktuální výběr“ přidá entity vybrané v modelu před otevřením formuláře a „Popis vybraných“ vypíše, co přesně je vybráno, s možností jednotlivé entity odebrat.

### Dotaz na hodnotu

Kde program potřebuje jedno číslo (odsazení roviny skici, poměr na hraně), zeptá se vlastním dialogem: lze napsat číslo s desetinnou čárkou, výraz (25/2) i proměnnou dílu, Enter potvrdí, Esc zruší.

## 5. Skica

Skica je 2D profil na rovině, ze kterého vznikají tělesa. Skicář má vlastní pás karet, uchopení, automatické vazby, kóty a číselné zadání u kurzoru.

![Pás karet Skica: uchopení, kreslení, vazby, kóty a úpravy](https://www.mnastrojarna.cz/cad/docs/skica-pas.webp)

### Založení skici

Tvorba → Skica nabídne: rovinu XY (půdorys), XZ (nárys), YZ (bokorys), rovinnou plochu modelu (klikněte na ni), XY / XZ / YZ s odsazením, rovnoběžně s vybranou plochou s odsazením, střední rovinu mezi dvěma plochami, rovinu třemi vybranými vrcholy a všechny pomocné roviny dokumentu. Existující skicu otevřete dvojklikem v historii; v jejím formuláři lze rovinu změnit na kteroukoli z 12 asociativních definic.

### Nástroje kreslení

| Nástroj | Klávesa | Zadání |
| --- | --- | --- |
| Úsečka · Lomená čára | l · k | dva body; nebo délka + úhel (50<45), x;y, @dx;dy; pravé tlačítko ukončí řetěz |
| Osa (pomocná přímka) | x | dva body |
| Obdélník · ze středu · 3 body | r | dva rohy; střed + roh; dva body základny + výška (natočený); nebo šířka × výška (30x20) |
| Kružnice · 2 body · 3 body | c | střed + poloměr / průměr (přepínač Ø/R); průměr dvěma body; tři body |
| Oblouk 3 body · středem · tečný | a | začátek, bod, konec; střed, začátek, konec (poloměr + úhel); tečný z konce úsečky |
| Elipsa | e | střed, poloosa a + úhel, poloosa b |
| Spline | n | řídicí body (hladká interpolační křivka) |
| Bod | b | bod (např. pro pole podle skici nebo díry v bodech) |
| Mnohoúhelník | p | střed, poloměr vepsaný / opsaný, počet stran |
| Drážka · Drážka obloukem | s | délka + úhel + šířka; poloměr + úhel + šířka |

### Číselné zadání u kurzoru

![Kreslení úsečky s plovoucím polem Délka a Úhel u kurzoru a automatickými vazbami](https://www.mnastrojarna.cz/cad/docs/skica-zadani.webp)

*Prostě začněte psát: Délka 50, Tab, Úhel 30, Enter. Zámek podrží hodnotu, dokud měníte druhou.*

- Po prvním kliku (nebo hned) pište hodnoty do plovoucího pole: Tab přepne na další pole a hodnotu zamkne, Enter potvrdí, Esc zruší, Backspace maže. Šedé hodnoty ukazují živou polohu kurzoru.
- První bod každého nástroje přijímá x;y absolutně nebo @dx;dy relativně k poslednímu bodu; fungují výrazy (2*10+5).
- Kótovat při kreslení (přepínač „Kóty“): hodnoty zadané číslem rovnou vloží řídicí kótu (délka úsečky, Ø/R kružnice, šířka × výška obdélníku, R mnohoúhelníku).
- d nad vybranou entitou vloží kótu okamžitě; další klik ji umístí.

### Uchopení (11 druhů)

Koncový bod, střed úsečky, střed křivky, kvadrant kružnice, průsečík, na křivce, kolmo, tečně, mřížka (krok nastavitelný), počátek a zarovnání (vodítka). Každé jde vypnout přepínačem ve skupině Uchopení v pásu nebo v panelu skicáře. Program ukáže značku uchopení u kurzoru.

### Automatické vazby

Při kreslení program rozpozná a s náhledem (žlutá ikona u kurzoru) vloží vazby vodorovně, svisle (do 3°), rovnoběžně, kolmo k sousední úsečce, tečně při navázání na oblouk, totožnost konce s existujícím bodem, bod na křivce a střed. Přepínač „AV“ / Nastavení → Skica → Automatické vazby.

### Vazby (13) a kóty (8)

Vazby: vodorovně, svisle, totožnost, rovnoběžně, kolmo, tečně, stejná velikost, pevně, soustředně, ve středu, bod na křivce, symetrie, kolineárně. Kóty: vzdálenost, vodorovná, svislá, poloměr, průměr, úhel, délka, délka oblouku – řídicí (mění geometrii) nebo referenční. Kótu upravíte dvojklikem, do hodnoty lze napsat výraz nebo proměnnou.

### Stav určenosti

Řešič vazeb (Levenberg–Marquardt) po každé změně spočítá stupně volnosti: modrá entita je nedourčená, černá plně určená, červená přeurčená nebo v konfliktu. Štítek dole říká „Nedourčeno (N st. volnosti)“, „Plně určeno“ nebo „Přeurčeno – nadbytečné vazby (n)“ a nadbytečnou vazbu označí.

### Úpravy

- Oříznout (t): klik na část křivky mezi průsečíky ji smaže; tažením se ořízne vše, přes co kurzor přejede (výkonný ořez).
- Prodloužit k nejbližší křivce, Rozdělit v bodě (kružnici dvěma body).
- Odsadit (o): entitu nebo celý řetězec o vzdálenost (klikem nebo číslem), strana podle kurzoru; úsečka–oblouk se řeší průsečíkem nebo spojovacím obloukem.
- Zaoblit roh / Srazit roh číslem, Zrcadlit podle osy, Přesunout / Kopírovat / Otočit / Měřítko, Lineární a kruhové pole entit, Rozložit složené tvary na úsečky a oblouky.
- Pomocná geometrie: přepne entitu na konstrukční (čárkovaně, netvoří profil) a zpět.
- Promítnout hrany modelu: hrany ležící v rovině skici (±0,01 mm) nebo všechny viditelné jako kolmý průmět – vznikne normální nebo pomocná geometrie, plně určená (jako „převést entity“).
- Import a export DXF: Skica → Nástroje → Import DXF… vloží obsah DXF do otevřené skici (s volbou jednotek, posunu a hladin), Export skici DXF ji uloží např. pro řezání laserem. Soubor DXF nebo DWG otevřený přes Ctrl+O se načte jako 2D výkres (kapitola 14); do skici ho pošle tlačítko Otevřít jako 3D skicu v hlášce po otevření.

![Kontextová nabídka pravého tlačítka ve skice s vazbami a kótami pro vybranou entitu](https://www.mnastrojarna.cz/cad/docs/skica-kontext.webp)

*Pravé tlačítko ve skice: vazby a kóty nabízené podle vybrané entity.*

### Zadání z klávesnice a ze schránky

Bod zadaný souřadnicemi x;y (nebo vyplněním polí X a Y) zůstane tam, kam jste ho napsali – dostane vazbu Pevně. Pevný je i bod zadaný relativně @dx;dy nebo délka<úhel od pevného bodu; nadbytečné vazby se nepřidávají, takže skica zadaná jen čísly hlásí Plně určeno. Body položené myší se chovají jako dřív. Leží-li napsaný bod mimo viditelnou část plátna, pohled se sám oddálí. Spline ukazuje průběh křivky už během zadávání bodů.

Seznam souřadnic ze schránky: Ctrl+V vloží body z Excelu nebo z textu (0 0, 10 5, 20;0, 30,5 8) – čísla se čtou po dvojicích X Y, desetinná čárka i tečka, oddělovač mezera, středník, tabulátor nebo nový řádek. Při nástroji Úsečka vznikne řetěz úseček, při Lomené čáře lomená čára, při Spline spline, jinak lomená čára; hlášení řekne, kolik bodů se přečetlo, při lichém počtu čísel se nic nevloží. Totéž umí Skica → Nástroje → Body ze seznamu….

### Podklad: obrázek nebo PDF

Skica → Nástroje → Podklad… vloží pod geometrii obrázek (PNG, JPG, i snímek obrazovky přes Ctrl+V) nebo stránku PDF. Podklad se ukládá s dokumentem; velké obrázky se zmenší na nejvýše 2000 px delší strany. V panelu podkladu nastavíte krytí, skrytí, natočení a šířku v mm, podklad posunete tažením (režim Posunout) a měřítko nastavíte kalibrací: Kalibrovat měřítko, klik na dva body se známou vzdáleností a zadání skutečné vzdálenosti. Stránka PDF se vkládá ve skutečné velikosti, u vícestránkového PDF lze přepínat stránky.

U vektorového PDF (výkres z CADu) tlačítko Převést čáry na entity skici vloží úsečky, oblouky, kružnice a křivky stránky jako entity skici v aktuálním měřítku a poloze podkladu (volitelně jako pomocnou geometrii); naskenované PDF lze jen obkreslit. Po znovuotevření dokumentu je pro převod čar potřeba PDF vybrat znovu (v dokumentu je uložen jen obrázek stránky).

### Výběr oknem ve skice

Táhněte levým tlačítkem z prázdného místa: zleva doprava okno (modré, vybere entity a body celé uvnitř), zprava doleva křížení (zelené čárkované, vybere i protnuté). Bez klávesy výběr nahradí, Ctrl / Shift přidá, Ctrl+Shift nebo Alt odebere; klik s Ctrl / Shift jednu entitu přepne, s Ctrl+Shift / Alt jen odebere (i na koncovém bodu). Esc zruší jen rozpracované okno. Na vybrané skupině pak fungují Delete, vazby (např. Stejná velikost na několik kružnic), posun, kopie i přepnutí na konstrukční. Tažení, které začne na entitě nebo úchytu, entitu dál přesouvá. Kóty a popisky se oknem nevybírají. Dotykem stačí táhnout jedním prstem z prázdného místa (posun je dvěma prsty), dlouhý stisk dál otevře nabídku.

### Dokončení

Dokončit skicu (Enter) zavře skicář. Je-li v Nastavení zapnuto „Po dokončení skici rovnou nabídnout vysunutí“, otevře se formulář vysunutí; Esc jej zruší a skica zůstane k dispozici pro jiné prvky. Skica může obsahovat více uzavřených profilů i otvory (vnoření se rozpozná automaticky). Když profil nejde vysunout, chyba prvku řekne proč – otevřený konec, mezera mezi entitami, křížení nebo překryv – s čísly entit a souřadnicemi místa.

## 6. Tvorba těles – prvky a jejich možnosti

Každý prvek je uložený v historii s parametry a lze ho kdykoli upravit, potlačit, přesunout nebo smazat. Booleovský režim Přidat / Odebrat / Průnik (a Nové těleso) je u všech tvarových prvků.

### Vysunutí (E)

| Volba | Možnosti |
| --- | --- |
| Ukončení (směr 1 a nezávisle směr 2) | Na vzdálenost · Skrz vše · K dalšímu (první stěna tělesa) · K vrcholu · K ploše (rovinné i zakřivené) · Odsazeně od plochy · K tělesu · Střední rovina (symetricky) |
| Začátek | Rovina skici · Odsazení od roviny · Od plochy · Od vrcholu |
| Směr | Kolmo na skicu · Osa X/Y/Z · Podél hrany / osy válce · Dvěma body · Normála plochy · Vektor · Pod úhlem od normály (s polem Směrem k – šikmý propad) · Tečna; u šikmého směru volba Vzdálenost kolmo na skicu (výška) |
| Tenká stěna | Ven · Dovnitř · Na střed · Dvě tloušťky; funguje i pro otevřený profil (čára se stane stěnou) |
| Další | Úkos do 44° s přepínačem Úkos obrysu: Dovnitř / Ven, Břit (rovná část) a Ostré rohy; Kroucení (°), Měřítko konce (ZW3D smrštit / rozšířit), Jen vnější obrys (ignorovat otvory), Opačný směr |

### Šikmé vysunutí a úkos s břitem

Vysunutí nemusí jít kolmo na skicu. V sekci „Začátek, směr, tenká stěna, úkos, kroucení…“ zvolte směr Vektor, odkaz na hranu, osu nebo plochu, anebo Pod úhlem od normály a pole Směrem k – profil se vysune šikmo, například propad pod 25°. Zadaná vzdálenost se měří podél směru; zaškrtnutím Vzdálenost kolmo na skicu (výška) se měří kolmo na rovinu skici. Ukončení Skrz vše, K tělesu, K dalšímu, K ploše i K vrcholu fungují i šikmo.

Úkos má stranu. Dovnitř: vnější obrys se od roviny skici zužuje a otvory v profilu se rozšiřují (u odebrání se otvor do hloubky zužuje). Ven: obrys se rozšiřuje a u odebrání se otvor do hloubky rozšiřuje – to je odlehčení střižnice. Břit (rovná část) nechá prvních několik milimetrů od roviny skici rovných a teprve pak začne úkos; Ostré rohy drží rohy ostré (rovinné stěny), jinak se zaoblí. Otvor střižnice s břitem 3 mm a odlehčením 2° je tedy jediné vysunutí: skica otvoru na střižné ploše, Odebrat, Skrz vše, Úkos 2° Ven, Břit 3 mm. Úkos nejde kombinovat s tenkou stěnou ani s ukončením k zakřivené ploše. Textem vysunout skrz odebrat obráceně úkos 2 ven břit 3, šikmo vysunout skrz odebrat obráceně sklon 25 k +X (kapitola 22).

### Rotace

Osa 10 způsoby (viz kap. 4), úhel 0,01–360°, jeden směr / střední rovina / dva směry s různými úhly, tenká stěna.

### Tažení

Profil = uzavřená skica nebo kružnice bez skici (zadáte jen průměr), dráha = skica s úsečkami, oblouky nebo lomenou čarou. Orientace profilu: sledovat dráhu, Frenet, pevná. Volitelně vodicí křivka, kroucení ve stupních nebo otáčkách, měřítko na konci, tenká stěna, přechod v rozích pravoúhlý / zaoblený / transformovaný.

![Formulář tažení s kruhovým profilem bez skici, orientací profilu a pokročilými volbami](https://www.mnastrojarna.cz/cad/docs/tazeni.webp)

*Tažení kružnicí bez skici – např. trubka nebo kabel podél dráhy.*

### Šablonování

Dva a více profilů v různých rovinách (hladce nebo přímkově), do bodu (kužel, jehlan), uzavřené, okrajové podmínky na začátku a konci (kolmo na profil / zadaný směr s délkou náběhu), osová křivka, vodicí křivka, tenká stěna. Otvory se šablonují, mají-li všechny profily stejný počet.

### Text

Vystouplý nebo gravírovaný text (písmo Roboto) na libovolné rovině (12 definic) s polohou odkazem; v pokročilých úpravách i text na válci.

### Primitiva

Kvádr, Válec, Trubka, Kužel, Koule – poloha čísly nebo odkazem (vrchol, střed kružnice, střed plochy, odvozený bod…), osa X/Y/Z nebo libovolným směrem (vektor, hrana, osa válcové plochy, dva body) a Operace Přidat / Odebrat / Průnik / Nové těleso. Kužel s operací Odebrat tak udělá kuželové sedlo, válec podél vektoru šikmý průchod; kužel s horním průměrem 0 má špičku. Textem např. kužel 20 0 25 v 0 0 70 osa 0 0,5 -0,866 odebrat (kapitola 22).

Tvary s N hranami. Šipka u tlačítka Primitiva nabídne i Hranol, Jehlan, Klín a Prstenec. Hranol a jehlan mají 3 až 100 hran; rozměr se měří přes plochy (otvor klíče), přes rohy, nebo jako délka strany. Výchozí je šestihran a seznam Hlava šroubu podle normy doplní klíč i výšku (M12 → 18 × 7,5). Jehlan s horním rozměrem větším než 0 je komolý, klín s délkou nahoře 0 má ostrou hranu. Boky jsou přesné roviny, ne mnohostěn místo válce. Poloha, osa a Operace fungují stejně jako u kvádru. Další tvar v dílu se nabídne posazený na vrchu dílu, uprostřed; po přepnutí na Odebrat se do dílu zapustí. Když tvar těleso nemění, okno řekne proč a jedním tlačítkem ho přesadí.

Rozměry tažením. Dokud je otevřený formulář primitiva, má tvar v modelu šipky: tažením se mění šířka, výška nebo průměr, klepnutím na číslo u šipky ho napíšete přesně. Rozměr řízený proměnnou se táhnout nedá, program to řekne.

1. Šroub se šestihrannou hlavou: Tvorba › Primitiva › Válec, průměr 12, výška 40, OK.
2. Šipka u Primitiva › Hranol; v seznamu Hlava šroubu zvolte M12.
3. Hlava se posadí na vrch dříku sama, Operace Přidat, OK.

### Díra (H) – průvodce

![Formulář díry s typem, řadou ISO 273, ukončením K dalšímu a polohami děr](https://www.mnastrojarna.cz/cad/docs/dira.webp)

*Průvodce dírou: typ, norma, ukončení, více poloh naráz, osa libovolným směrem.*

- Typ: vrtaná, válcové zahloubení (pro ISO 4762), kuželové zahloubení (úhel 90°), závitová (M2–M100, hrubé i jemné stoupání; závit se uvede ve výkrese).
- Vrták pro závit: výchozí je Tabulkový vrták (M8 → Ø6,8); volba Jádro D1 vrtá malý průměr závitu podle ISO 965-1 (M8 → Ø6,647) a Vlastní průměr, který zadáte – zadaný průměr se zachová a výkres ho uvede vedle označení závitu. Vrták musí být menší než závit.
- Pro šroub: průchozí díra podle ISO 273 v řadě jemná / střední / hrubá; rozměry zahloubení podle normy.
- Ukončení: slepá, skrz vše, k dalšímu, k ploše (+ odsazení), k vrcholu / bodu, odsazeně od plochy, k tělesu.
- Dno díry u slepé díry: Kužel vrtáku s nastavitelným úhlem špičky (60–170°, výchozí 118°), nebo Ploché – rovné dno bez kužele, např. sedlo pružiny nebo frézované dno. Hloubka je vždy hloubka válcové části.
- Zahloubení závitové díry: u závitové díry volba Bez / Válc. zahl. / Kuž. zahl. přidá nad závit zahloubení (Ø a hloubka, nebo Ø a úhel) – díra se vyrobí celá: zahloubení + vrták + závit, například sedlo pružiny nad závitem M8 nebo sražení vstupu. Výkres ji popíše M8 skrz / Ø6,8 skrz / ⌴ Ø20 ↧7; zahloubení menší než závit postaví, ale prvek dostane ⚠. Textem díra 6,8 skrz v 20 20 zahloubení 20 7 závit M8.
- Skrz vše vrtá od zadaného bodu jen ve směru vrtání – materiál nad bodem (například protější příruba) zůstane. Volba Skrz oběma směry provrtá celé těleso na obě strany. Když díra ve směru vrtání žádný materiál nezasáhne, prvek dostane upozornění ⚠.
- Poloha: klik na plochu (bod i osa se doplní podle normály), nebo více poloh z vrcholů, středů kružnic, bodů skici a pomocných bodů – jedna díra se vyvrtá všude naráz. Osa libovolným směrem (8 způsobů).
- Díry na kružnici (hned vedle tlačítka Díra): celá roztečná kružnice jedním zadáním – průměr kružnice, počet děr a úhel první díry, nebo vlastní úhly („0; 45; 180“), průměr díry nebo závit, hloubka, zahloubení a osa. Vznikne jeden prvek Díra; střed kružnice je v počátku dílu.
- Pokročilé úpravy obsahují i Díry v bodech (díry podle bodů skici).

### Závit

Vnější metrický závit na válcové ploše: kosmetický (jen ve výkrese, doporučeno pro výrobu) nebo modelovaný (drážky pro 3D tisk a vizualizaci), poloha odkazem.

### Rozříznout, Žebro, Pružina

Rozříznout libovolnou rovinou (12 definic) s volbou ponechané strany. Žebro z otevřené skici s tloušťkou, směrem (kolmo / v rovině) a dotažením k tělesu. Pružina / šroubovice s poloměrem, stoupáním, počtem závitů a průměrem drátu, poloha a osa odkazem – jednoduchá šroubovice se stálým stoupáním bez výpočtu; skutečnou pružinu udělejte tabulkou (níže).

### Pružina z tabulky (tlačná, tažná, zkrutná, talířová)

Tvorba → Pružina (paleta Ctrl+K „pružina“, v Knihovně u pružin tlačítko Pružina z tabulky s výpočtem) otevře průvodce: galerie druhů → jedna tabulka. Vyplníte jen tučné řádky, ostatní mají rozumné výchozí hodnoty a nápovědu s normou; pod nimi se živě počítají odvozené hodnoty a vedle řádku se česky ukáže, co nevyhoví („při stlačení na L2 je napětí 112 % dovoleného“, „pružina se vybočí – použijte trn nebo vedení“). Náhled z boku ukazuje závity a hlavní rozměry. Vytvořit přidá JEDEN prvek historie; jeho úprava (dvojklik v historii) je stejná tabulka.

| Druh | Zadáte | Spočítá se |
| --- | --- | --- |
| Tlačná (EN 13906-1) | drát d, jeden z průměrů De / D / Di, volná délka L0, činné závity n (nebo celkové nt), konce přiložené a broušené / přiložené / otevřené, materiál (patentovaný drát SH/DH EN 10270-1, olejem kalený VDSiCr EN 10270-2, nerez 1.4310 EN 10270-3), uložení konců, volitelně L1, L2 nebo F1, F2 | tuhost R = G·d⁴ / (8·D³·n), celkové závity, délka na doraz Ln, nejmenší součet mezer Sa, síly a délky při L1, L2 a Ln, součinitel k (Bergmann), napětí τ a τk při L2 a Ln vůči dovolenému (statická kontrola, τk jako přísnější rada pro opakované zatížení), vzpěr podle uložení ν, vlastní frekvence, hmotnost, rozvinutá délka drátu |
| Tažná (EN 13906-2) | drát, průměr, délka tělesa, závity, očka (německé, poloviční, celé, natočení), předpětí | tuhost, délka mezi očky, síly, napětí, hmotnost |
| Zkrutná (EN 13906-3) | drát, průměr, závity, ramena (tečné / radiální / osové, délky a úhly) | úhlová tuhost, moment při úhlu, napětí v ohybu, hmotnost |
| Talířová (DIN 2093) | řada A / B / C nebo vlastní De, Di, t, h0, sloupec souhlasně / nesouhlasně | síla při stlačení, síla při rovnání, napětí, výška sloupce |

- Těleso měří jako skutečná pružina: krajní závity přiložené (stoupání = d) s plynulým přechodem, broušené konce jsou roviny kolmé k ose přesně v 0 a L0, vnější průměr = De; těleso je platné a staví se do 2 s (n ≤ 20).
- Příklad: d 2, De 20, L0 50, n 8, konce broušené, SH → D 18 mm, R = 81 500·2⁴ / (8·18³·8) = 3,49 N/mm, nt 10, Ln 20 mm, síla na doraz 104,8 N.
- Textem: pružina tlačná d 2 De 20 L0 50 n 8 konce broušené materiál SH, pružina tažná …, pružina zkrutná …, pružina talířová …; pružina tabulka vypíše spočítané hodnoty poslední (nebo pojmenované) pružiny, pružina nápověda možnosti. Původní pružina R stoupání závity drát zůstává. Převodník dokument → skript zapisuje pružinu z tabulky vyhrazeným příkazem.
- Na výkrese se tlačná pružina kreslí zjednodušeně podle ISO 2162-1 a výkres tabulka pružiny ano (nebo přepínač ve výkresovém prostředí) přidá u razítka tabulku údajů podle EN ISO 2162-2 (d, D, De, L0, n, nt, konce, R, F1/L1, F2/L2, Ln, materiál).

### Zaoblení (B) – 6 variant

![Formulář zaoblení s druhem Plný rádius a výběrem bočních a prostřední plochy](https://www.mnastrojarna.cz/cad/docs/zaobleni-plny.webp)

*Plný rádius: poloměr se dopočítá z vzdálenosti bočních ploch.*

- Konstantní poloměr na vybraných nebo všech hranách.
- R1 → R2: poloměr se mění lineárně podél hrany (tlačítko Prohodit).
- Tabulka: jiný poloměr (na začátku i konci) pro každou vybranou hranu.
- Plocha–plocha: zaoblí hrany společné dvěma sadám ploch.
- Plný rádius: boční plocha 1, prostřední, boční plocha 2 → plný oblouk.
- Tečné řetězení: výběr se rozšíří po tečně navazujících hranách.

### Sražení (N) – 5 variant

Stejné vzdálenosti · D1 × D2 (s referenční plochou) · D × úhel · sražení vrcholu třemi vzdálenostmi · tečné řetězení.

### Úkos

Úhel ±44°, neutrální rovina kteroukoli z 12 definic nebo směr tahu (neutrální rovina se odvodí), tečné řetězení ploch. V pokročilých úpravách úkos od dělicí roviny.

### Skořepina

Tloušťka dovnitř nebo ven (ostré vnější hrany), otevřené plochy klikem, rozdílná tloušťka vybraných rovinných stěn.

### Přímé úpravy (bez historie skic)

Vytáhnout / Zatlačit plochy o vzdálenost nebo k vrcholu / k ploše / odsazeně od plochy, Odsadit plochu, Odstranit plochu (zacelí těleso – odstraní zaoblení, díry), Zesílit plochy na skořepinu, Barva plochy. Hodí se i pro importované modely STEP bez historie.

### Pole – 5 druhů

![Formulář pole s druhem Výplň, obrysem ze skici, rozložením a okrajem](https://www.mnastrojarna.cz/cad/docs/pole-vypln.webp)

*Výplňové pole: díry vyplní obrys skici v mřížce, střídavě nebo kruhově.*

- Lineární: směr čísly nebo odkazem (hrana, 2 body, osa…), krok nebo celková délka, mřížka ve dvou směrech, střídavé řady, vynechané kusy (zaškrtávací mřížka).
- Kruhové: osa odkazem (hrana, válec, 2 body, pomocná osa), rovnoměrně nebo krok, symetricky na obě strany, s natáčením nebo jen posun, vynechané kusy.
- Po křivce: podél skici (úsečky, oblouky, kružnice), rovnoměrně nebo s roztečí, natáčení podle tečny.
- Podle skici: kopie v bodech skici.
- Výplňové: vyplní uzavřený obrys skici (mřížka / střídavě / kruhově) s okrajem.
- Společné: více zdrojových prvků naráz, jedna booleovská operace pro rychlost, limit 400 kusů. V pokročilých úpravách i Zrcadlit prvky, Měřítko v bodě a Znovu použít nástroj.

### Zrcadlit, Přesunout / otočit

Zrcadlení podle základní roviny s posunem nebo kterékoli z 12 definic, s ponecháním originálu. Transformace tělesa: posun čísly nebo z bodu do bodu, otočení kolem osy X/Y/Z nebo hrany / osy válce / dvou bodů / pomocné osy, měřítko se středem odkazem; tažení gizmem přímo v 3D okně (G u tělesa či komponenty, R přepíná posun / otočení).

Zrcadlit lze i jen vybrané prvky (díry, výstupky): ve formuláři zvolte „Vybrané prvky“ a zaškrtněte je – těleso zůstane a prvky se na druhé straně roviny zopakují.

### Více těles v dílu

Díl může obsahovat několik samostatných těles. Vždy jedno je aktivní – s ním pracují nové prvky. Další těleso vznikne operací Nové těleso u vysunutí, rotace nebo primitiva, nebo nástroji ve skupině Tvorba → Tělesa: Rozdělit na tělesa (rovina rozdělí těleso na dvě), Kopie tělesa (posunutá kopie) a Sloučit tělesa (sjednotit, odebrat nebo průnik dvou těles, volitelně s ponecháním nástroje). Jakmile má díl víc těles, správce historie ukáže jejich seznam s objemy – kliknutím se těleso stane aktivním – a formuláře prvků nabídnou pole Těleso, kterým prvek zamíříte na jiné než aktivní těleso.

### Karta Tělesa: vložit díl, umístit, sloučit, odečíst

Karta Tělesa je pro práci s hotovými tvary uvnitř jednoho dílu, bez sestavy. Vložit díl nabídne díly z ostatních karet, soubor (.mcad, STEP, IGES, STL) a knihovnu normálií; vložený díl je v historii jedním krokem. Když otevřený zdrojový díl později změníte, objeví se nabídka Aktualizovat – sám program nic nepřepíše.

Umístit k posadí těleso na místo dvěma kliknutími: nejdřív plocha nebo osa tělesa, které se posune, potom místo, kam přijde. Rovná plocha dosedne na plochu, čep a díra se srovnají do osy. Podle potřeby doplníte odsazení, otočení na druhou stranu, natočení a další dvojici. Poloha drží i po změně rozměrů; když ji už splnit nejde, krok zčervená a napíše proč.

Sloučit, Odečíst, Průnik: zelené těleso zůstane, oranžové je nástroj. U odečtení zadáte vůli na každou stranu a můžete nástroj v dílu ponechat. Když se tělesa neprotínají, program napíše, jak velká je mezi nimi mezera.

Klik na hotové těleso ukáže, co s ním jde udělat: umístit, přesunout, otočit, kopírovat, pole, zrcadlit, sloučit, odečíst, měřítko, smazat. Totéž nabízí tlačítko ⋯ v seznamu těles ve správci historie; okem se tam těleso skryje. Pole má v modelu na každém kusu číslo – klikem kus vynecháte – a pod modelem počet s tlačítky − a +; rozteč táhnete šipkou.

1. Deska mínus jiný díl: otevřete oba díly a přejděte na desku.
2. Karta Tělesa › Vložit díl › název druhého dílu.
3. Posadit na místo (Umístit k…): klikněte na čep a pak do díry desky, OK.
4. Tělesa › Odečíst, zadejte vůli, třeba 0,1, OK.

### Reference: Rovina, Osa, Bod, Souřadný systém

![Formulář pomocné osy s definicí Globální osa a živým popisem vyřešené osy](https://www.mnastrojarna.cz/cad/docs/pomocna-osa.webp)

*Pomocná geometrie se zobrazuje v 3D okně a slouží jako odkaz v dalších prvcích.*

Pomocná rovina (12 definic), osa (10 způsobů včetně průsečnice dvou rovin), bod (všechny způsoby zadání bodu) a souřadný systém (počátek + směry X a Z). Nevytvářejí geometrii, ale lze na ně odkazovat: osa rotace, osa kruhového pole, poloha díry, rovina skici.

### Pokročilé tvary

Zkrut tělesa kolem osy, Kopule na ploše, Text na válci, Lem / drážka podél hran. Dostupné v pásu Tvorba (skupiny Pokročilé úpravy, Pokročilé tvary, Pole a kopie) a v paletě příkazů.

### Otisky vybraných hran a ploch

Zaoblení, sražení, skořepina, úkos, přímé úpravy (Vytáhnout / Zatlačit, Odsadit plochu, Odstranit plochu, Zesílit) a prvky rozšíření s výběrem ploch či hran si u každé vybrané entity pamatují kromě čísla i její otisk – typ, střed a velikost na tělese před prvkem. Otisk se uloží sám při výběru klikem, ze seznamu, pravidlem, tlačítkem + aktuální výběr i v textovém příkazu (zaoblit 2 hrany svislé). Když později upravíte dřívější prvek historie a hrany či plochy se přečíslují, prvek najde stejnou hranu nebo plochu jako předtím. Nenajde-li ji, použije původní číslo a ve stromu se u něj objeví ⚠ s vysvětlením. Starší dokumenty bez otisků se staví přesně jako dřív.

### Díra „K tělesu“

Ukončení díry nabízí stejné varianty jako vysunutí: na vzdálenost, skrz vše, k dalšímu, k ploše, k vrcholu, odsazeně od plochy a K tělesu – díra vrtá od zadaného bodu po první stěnu stávajícího tělesa a dál nepokračuje (u dutého dílu provrtá jen horní stěnu). Textově díra 10 k tělesu v 30 20 40.

### Směr a osa u prvků rozšíření

Prvky rozšíření, které mají směr nebo osu (plošné vysunutí a rotace, šroubovice, výřez a lem plechu…), je zadávají stejně jako vestavěné prvky: vektorem, nebo odkazem na hranu, osu či normálu plochy. Starší dokumenty s osou X/Y/Z nebo vektorem se otevřou beze změny. Stejné pole má i směr vytažení u analýzy úkosů formy, vyhazovače a chlazení a směr pole komponent v sestavě.

Šest prvků rozšíření, které jen opakovaly vestavěné funkce s chudším zadáním (proměnné a plné zaoblení, sražení D1×D2, pole podél křivky, výplňové pole, díry v bodech), už není v pásu karet ani v paletě příkazů. Staré dokumenty s nimi se dál staví a ve formuláři je odkaz na vestavěný ekvivalent, např. „Totéž umí vestavěné Zaoblení, druh Plný“.

### Setback a eliptické zaoblení, úkos s dělicí křivkou a stupňovitý úkos

Zaoblení se setbackem, eliptické zaoblení a úkos s dělicí křivkou. Na kartě Tvorba → Úpravy jsou tři nová tlačítka: „Zaoblení se setbackem“, „Eliptické zaoblení“ a „Úkos s dělicí křivkou“. Stejné druhy lze zvolit i ve formuláři běžného zaoblení a úkosu.

Zaoblení se setbackem: ve vrcholu, kde se stýkají aspoň tři vybrané hrany (typicky roh kvádru), zaoblení skončí ve vzdálenosti setback od vrcholu podél každé hrany a roh uzavře hladká N-stranná záplata. Záplata je tečně spojitá (G1) se zaobleními i s rovinnými plochami rohu. Setback musí být alespoň rovný poloměru: stejná hodnota dá prakticky běžný kulový roh, větší hodnota dá plošší a rozlehlejší přechod. Pro jednotlivé vrcholy lze zadat jinou hodnotu („Přidat vrchol s jiným setbackem“). Přesně funguje pro rohy z rovinných ploch a přímých hran. Jiné rohy si ponechají běžné zaoblení vrcholu a prvek zobrazí ⚠.

Eliptické / kuželosečkové zaoblení: místo kruhového oblouku má průřez tvar elipsy (nebo kuželosečky s parametrem rho; 0,5 = parabola) tečné k oběma plochám. Vzdálenost D1 se odměří na první ploše, D2 na druhé. První plochu lze vybrat, jinak je to plocha s normálou nejvíc nahoru. Přímé hrany mezi rovinnými plochami a kruhové hrany se stálým průřezem (např. horní hrana válce, pata čepu na desce) jsou přesné. Jiné hrany se proloží šablonováním průřezů (⚠ přibližně). Na vnitřních hranách se materiál přidá.

Úkos s dělicí křivkou: přepněte „Neutrální prvek“ na „Dělicí křivka“ a vyberte skicu. Části vybraných ploch nad dělicí křivkou se zkosí ve směru tahu, části pod ní proti němu. Díl je tak v dělicí čáře nejširší a obě poloviny formy jdou vyjmout. Skica kolmá na směr tahu znamená rovinnou dělicí křivku: její rovina je neutrální pro obě strany. Skica rovnoběžná se směrem tahu (např. v nárysu) je profil dělicí čáry, který se promítne přes celý díl. Přímé úseky drží dělicí čáru přesně, oblouky a spline se rozdělí na rovinné úseky (přibližně) a svislé skoky jsou stupně. Volba „Stupňovitý úkos“ zkosí každý úsek od vlastní roviny kolmé na tah a sousední úseky spojí stupňovými plochami (klasický stupňovitý úkos formy).

Textem (pro AI agenty):
- zaoblit 3 hrany <pravidlo> setback 5 [vrchol V3 8]
- zaoblit eliptické 4 2 hrany horní [rho 0,5]
- úkos 3 plochy boční dělicí "Skica 2" [stupňovitý] [směr +Z]

### Stav prvku a platnost tělesa (tečné a souběžné plochy)

Po každém prvku program těleso zkontroluje a prvek dostane značku: ✓ = platné objemové těleso, ⚠ = výsledek, který si žádá pozornost, ✗ = operace se neprovedla. Hlášky ⚠ říkají, co se stalo a co změnit:

- „Výsledek má neplatnou geometrii – vznikla u prvku „…““ stojí jen u prvního prvku, po kterém je těleso neplatné. Říká, která hrana nebo plocha je vadná (číslo jako ve výběru, E12 / F7, u krátké hrany i bod a délku) a co změnit. Export STEP z takového tělesa může selhat.
- „Těleso je neplatné už od prvku „…““ mají prvky postavené až na vadném tělese – opravte prvek, který je v hlášce jmenovaný, ne ten, u kterého ji čtete.
- „Prvek objem tělesa nezměnil“ – nástroj se tělesa jen dotýká, leží mimo něj, nebo jádro operaci u téměř tečných ploch neprovedlo.
- „Výsledek operace neodpovídá průniku tělesa s nástrojem“ nebo „…závisí na toleranci výpočtu“ – jádro u téměř tečných ploch spočítalo jiný objem, než vychází z kontrolního výpočtu; hláška uvádí obě hodnoty v mm³. Těleso je platné, ale objem prvku nemusí sedět.

Odebrání, přidání a průnik se počítají přesně. Jen když přesný výsledek nese příznak vady – typicky nástroj téměř tečný k ploše tělesa nebo končící přesně na jeho hraně, se souřadnicemi opsanými z výkresu na 4–6 desetinných míst (zadní odlehčení břitu střižnice, klín tečný ke kuželu v rohu) – zopakuje program operaci s malou tolerancí a výsledek použije, jen když ho potvrdí kontrolní výpočet. Jinak zůstane ⚠. Co dělat: posuňte nástroj tak, aby plochy tělesa jasně protínal (aspoň o 0,01 mm), nebo aby s nimi splýval přesně; rovinu skici zadejte úhlem nebo odkazem na plochu místo zaokrouhlených vektorů, a když zadáváte vektory čísly, pište je na 6 desetinných míst. Skoro-dotyky se naopak nezaokrouhlují: díry, které se překrývají o setinu mikrometru, se postaví přesně tak, jak jsou zadané.

## 7. Plochy (plošné modelování)

Devatenáct příkazů pro tvarově složité díly, opravy importovaných modelů a práci s volnými plochami.

![Pás karet Plochy: Plochy, Úpravy ploch, Těleso ↔ plocha, Křivky](https://www.mnastrojarna.cz/cad/docs/ribbon-plochy.webp)

| Skupina | Příkazy |
| --- | --- |
| Plochy | Plošné vysunutí · Plošná rotace · Rovinná plocha (z uzavřené skici) · Tažení plochy · Šablonování ploch |
| Úpravy ploch | Odsazená plocha · Prodloužit plochu · Oříznout rovinou · Oříznout skicou · Sešít plochy · Záplata z hran |
| Těleso ↔ plocha | Uzavřít do tělesa (z uzavřené skořepiny ploch) · Zesílit plochu · Rozdělit těleso plochou · Nahradit plochu (posun) |
| Křivky | Křivka průniku · Promítnout skicu na plochu · Šroubovice · Tažení po šroubovici |

> Volné plochy se zobrazují jako tenké skořepiny; booleovské operace vyžadují uzavřené těleso – použijte Sešít plochy a Uzavřít do tělesa. Chyba „Operace vrátila prázdné těleso“ obvykle znamená právě neuzavřenou skořepinu.

### Spline s tečnami, hladké uzavřené šablonování, plochy třídy A

Spline s tečnami, hladké uzavřené šablonování a plochy třídy A. U splinu lze v každém bodě zadat tečnu (úhel od osy X skici) a její váhu (1 = přirozená velikost, větší = křivka se u bodu déle drží směru): ve skicáři vyberte spline – u koncových bodů a bodů s tečnou se objeví kroužek, jehož tažením se mění úhel i váha, a vpravo nahoře panel „Spline – tečny v bodech“ s úhly a vahami pro všechny body. Textem: spline 0 0 50 20 100 0 tečna-začátek 30 tečna-konec -30, tečna p1 45, váha p1 1,5, úprava entita e1 tečna-konec=-45. Jádro staví spline s tečnami přesnou interpolací (stejná křivka jako ve skicáři); jako dráha tažení je to jedna hladká hrana. Šablonování má volbu Uzavření: Otevřené / Uzavřené / Uzavřený hladce – „hladce“ vytvoří přes všechny profily periodickou plochu bez hrany ve švu (C2); profily se prokládají hladce, takže ostré rohy profilů se zaoblí a případnou odchylku ohlásí ⚠. Na kartě Plochy je skupina „Plochy třídy A“: Výplň N-stran (vyplní otvor ohraničený hranami s návazností G0 – dotyk, G1 – tečně, G2 – křivostně na sousední plochy), Přechodová plocha (mezi dvěma hranami ploch, pro každou stranu G1/G2 a napětí), Prodloužit přes hranu (G1 rovně v tečné rovině, G2 s pokračující křivostí) a Řídicí body plochy (CV) – síť bodů B-spline plochy, kterou lze přesně zjemnit (např. 4 × 4), bod nebo celou řadu posunout čísly nebo gizmem v 3D okně. CV lze upravit jen u volné plochy; ořezaná plocha se vrátí v celém rozsahu parametrů. Tlačítko „Návaznost a křivost hran“ otevře panel, který pro vybrané (nebo všechny) hrany změří mezeru G0 v mm, úhel normál G1 ve stupních a rozdíl křivostí G2 v 1/mm, hrany obarví podle třídy (zelená G2, žlutá G1, oranžová G0, červená mezera, fialová volná hrana), ukáže hřebeny křivosti hran a přepne zebru či mapu křivosti. Textem: výplň E3 E4 E5 G1, přechod E3 E7 G2 napětí 1,2, prodloužit plochu E5 10 G2, plocha F3 cv 2 3 posun 0 0 1,5, analýza návaznosti zobrazit, analýza hřebenu E3 zobrazit (anglicky i německy viz návod pro AI). Výplň je přesný operátor jádra; přechod a prodloužení jsou přesné ve 33 bodech podél hrany a mezi nimi se kontrolují analýzou návaznosti.

## 8. Plech

Modelování plechových dílů s ohyby a rozvinem pro laser, vysekávání a ohraňování.

![Pás karet Plech: Parametry plechu, Základní plech, Ohyby, Výřez, Rohová úleva, Prolis, Rozvin](https://www.mnastrojarna.cz/cad/docs/ribbon-plech.webp)

- Parametry plechu: tloušťka, vnitřní poloměr ohybu, faktor K (neutrální osa) – platí pro celý díl.
- Základní plech z uzavřené skici; Ohyb z hrany (Shift+F) s délkou, úhlem a polohou; Lem podél hrany; Ohyb podle čáry ve skice.
- Výřez skicou skrz plech, Rohová úleva, Prolis (žebro) pro vyztužení.
- Rozvinout zobrazí rozvinutý tvar s čarami ohybů; Rozvin → DXF / SVG exportuje obrys (hladina OBRYS) a ohyby pro výrobu; Tabulka ohybů vypíše úhly, poloměry a odpočty.
- Díra v místě ohybu: Ohyb podle čáry ohne s plechem i díry a zářezy, které v ohybu leží. Slepou, šikmou nebo zahloubenou díru přesně ohnout nejde – ohyb se zastaví a poradí posunout čáru, nebo díru vrtat až po ohybu. Úleva ohybu je jako zářez v modelu, v rozvinu, v DXF i na výkresu.
- Otvory zadané Dírou, Vysunutím (ubrat), Polem nebo Zrcadlením jsou v rozvinu na svém místě – v základně, v přírubě i přes ohyb. Co rozvinout nejde (slepá nebo šikmá díra, vrták podél příruby), rozvin zastaví a řekne proč; nikdy to tiše nevynechá.

### Stáčené tvary: trychtýř, koleno, koule, váza

Karta Plech → Stáčený tvar je průvodce pro klempíře. Vyberete obrázek tvaru, vyplníte rozměry a hned vidíte dvě věci: hotový tvar a rovný plech, ze kterého se stočí. Posuvníkem plech plynule stočíte a zase rozvinete. Umí válec i šikmo seříznutý, kužel, trychtýř, výstředný kužel, čtverec na kruh, přechod dvou libovolných tvarů, koleno ze segmentů, odbočku trubky s otvorem, kalhotový kus, kouli a vázu podle tabulky výšek a průměrů nebo podle čáry ze skici.

- Plech: tloušťka, K faktor (neutrální osa) a zda jsou zadané rozměry vnější, střední nebo vnitřní. Šev natupo, přeplátovaný nebo na zámek i s přídavkem; polohu švu navrhne program nebo ji zadáte úhlem.
- Přesnost se vždy vypíše. Válec, kužel, přechody, koleno a odbočka jsou přesné. Koule a hladká váza se z rovného plechu přesně udělat nedají: skládají se ze svislých dílků nebo vodorovných pásů a program napíše největší odchylku od tvaru v mm. Víc dílků = menší odchylka; při počtu 0 ho program navrhne podle povolené odchylky. Kruhový přístřih je na tlačení nebo tažení a počítá se ze stejné plochy.
- Rozvin ve velkém: očíslované čáry stáčení a ohybů (stejná čísla na tvaru i na plechu), rozměry přístřihů, poloměry zakružení a výstupy DXF, SVG, výkres s kótami a PDF 1:1 po listech A4 až A0 se značkami na slepení. PDF tiskněte ve skutečné velikosti a přeměřte úsečku 100 mm.
- Tabule plechu: když se rozvin na tabuli nevejde, program to řekne a navrhne, na kolik kusů ho rozdělit.
- Tvar je skutečné těleso s tloušťkou – jde do STEP, výkresu i sestavy – a změna rozměru změní i rozvin.

### Rozvin plochy modelu

Karta Plech → Rozvin plochy: klikněte na plochu dílu, třeba ze souboru STEP od zákazníka, a dostanete její rozvin i s otvory. Rovina, válec a kužel jsou přesné. Ostatní plochy se zploští přibližně: barva ukazuje, kde se plech musí natáhnout (červená) a kde stlačit (modrá), a program vypíše nejvyšší hodnotu v procentech. Víc navazujících ploch rozvinete dohromady volbou „přidávat další plochy“. S tloušťkou 0 se rozvine přímo plocha modelu, s tloušťkou plechu se rozvin posune na neutrální osu.

Textem: rozvin kužel d1=400 d2=200 h=300 t=1, rozvin stav, rozvin export dxf, rozvin export pdf A3, rozvin výkres, rozvin plocha F3 export dxf; seznam tvarů a jejich rozměrů vypíše rozvin tvary.

### Tvářecí nástroje a křížový zlom

Tvářecí nástroje a křížový zlom (karta Plech → skupina Tvarování). Na rovinnou plochu plechu lze umístit žaluzii, prolis (důlek), žebro podél dráhy ze skici, výstřih (jazýček), můstek, lem díry (límec) a vodítko desky. Plochu vyberete klikem do modelu (bez výběru se použije horní plocha základního plechu); každý další klik na plochu přidá bod umístění, body lze zadat i číselně ve formuláři („x y; x y“ – u vodorovné plochy souřadnice x, y; tři čísla = bod v prostoru, který se promítne na plochu). Natočení otáčí nástroj kolem normály plochy od osy X, směr Nahoru/Dolů určuje, na kterou stranu se materiál vytlačí. Tvarovaná oblast je skořepina tloušťky plechu se soustřednými zaobleními (vnitřní poloměr R, vnější R + t; poloměr 0 = automaticky poloměr plechu, zmenšený, aby se vešel), a kde nástroj materiál prostřihne (žaluzie, výstřih, můstek, vodítko, lem díry), je plech skutečně otevřený. Formulář průběžně ukazuje použitý poloměr a velikost stopy, nebo vysvětlí, proč se rozměry nevejdou; nástroj musí ležet celý na rovné ploše (ne přes okraj, otvor, ohyb ani jiný nástroj). Křížový zlom vyztuží rovný panel mírným zlomem po úhlopříčkách (výchozí 1,5°, nahoru nebo dolů) – modeluje se jako skutečný zlom, ve výkrese jsou úhlopříčky hranami modelu a v patičce se objeví poznámka „KŘÍŽOVÝ ZLOM“. Rozvin tvářené prvky nerozvíjí (jako SolidWorks): v Rozvin → DXF / SVG jsou ve vrstvě FORM jejich obrysy, štěrbiny, středové značky a popisy T1, T2…, křížový zlom jako tenké úhlopříčky, a Tabulka ohybů je vypíše v oddílu Tvarování (u lemu díry s orientačním předděrem). Textem: „plech tvarování žaluzie 40 8 4 v 50 30 natočení 90“, „plech prolis 12 2 v 10 20 v 40 20“, „plech žebro 6 2 skica "Dráha"“, „plech lem díry 8 3 v 70 -30 dolů“, „plech křížový zlom F3 úhel 1,5 dolů“ (anglicky sheet …, německy blech …), nebo obecně „prvek sheet.louvre points=[[0,0],[30,0]] length=40“.

## 9. Svařence a ocelové konstrukce

Rámy, stojany a konstrukce z válcovaných a uzavřených profilů včetně svarů a výkazu řezů.

![Pás karet Svařence: Konstrukční profil, Rám z profilů, Deska, Ořezat rovinou, Víčko, Styčník, Svarová housenka, Značka svaru, Kusovník řezů, Tabulka svarů](https://www.mnastrojarna.cz/cad/docs/ribbon-svarence.webp)

- Konstrukční profil (Shift+W) podél skici: IPE, HEA/HEB, UPN, úhelník L, jäkl čtvercový / obdélníkový, trubka, plochá a čtvercová tyč – rozměry podle norem z knihovny.
- Rám z profilů vytvoří celý rám z obdélníkového půdorysu jedním příkazem; Deska (patka, příruba) s dírami.
- Ořezat rovinou profily na pokos, Víčko uzavře konec profilu, Styčník spojí profily v uzlu.
- Svary: Svarová housenka (koutový svar), Tupý svar, Děrový svar, Bodový svar a ruční Značka svaru – viz níže.
- Kusovník řezů: délky, úhly řezů a hmotnosti po profilech (pro pilu a nákup); Tabulka svarů se součty.

### Svary: koutové, tupé s úpravou hran, děrové a bodové

Každý modelovaný svar vytvoří svarový kov jako samostatné těleso („Svar 1“, „Svar 2“…) a do stavu prvku zapíše délku, průřez, objem, hmotnost svarového kovu (podle hustoty materiálu dílu, jinak 7,85 g/cm³) a odhad přídavného materiálu podle účinnosti zvolené metody svařování (např. 135 MAG 0,9; 111 obalená elektroda 0,6; 141 TIG 0,98). Tabulka svarů vypíše všechny svary se součty.

| Svar | Co vybrat a zadat | Výsledek a omezení |
| --- | --- | --- |
| Svarová housenka (koutový svar) | hrany koutu – vnitřní hranu mezi plochami nebo spodní hranu dílu stojícího na jiném tělese; Velikost svaru jako a (tloušťka) nebo z (rameno, z = a·√2); volby Oboustranný, Kolem, Přerušovaný (délka úseku / rozteč) | housenka podél rovných hran a kruhových oblouků; „Kolem“ obejde celou uzavřenou smyčku (profil nebo trubka na desce) |
| Tupý svar | čelo dílu, které se dotýká druhého dílu, nebo hranu spáry na straně svaru; Úprava podle ISO 9692-1: I, V, Y, X, U, 2U, ½V, ½Y, K, J, 2J; Úhel, Otupení c, Mezera b, Převýšení housenky, Podložka kořene, Obrátit stranu svaru | úkosy se vyříznou do dílů a spára se vyplní svarovým kovem; souměrné úpravy (I, V, Y, X, U, 2U) do obou dílů, jednostranné (½V, ½Y, K, J, 2J) jen do vybraného; tupý, T i rohový spoj; jen rovná spára a stěny v pravém úhlu |
| Děrový / žlábkový svar | horní plochu horního plechu přeplátování; Průměr / šířka otvoru d, u žlábku Délka žlábku l, Počet, Rozteč e, řada podél delší nebo kratší strany | otvory se vyříznou do horního plechu a vyplní svarem; převýšení má jen kruhový otvor |
| Bodový svar | plochu horního plechu; Průměr bodu d, Počet bodů, Rozteč e, posun řady | značky bodů na ploše pro výkres a Tabulku svarů – bez přídavného materiálu a hmotnosti, čočka svaru se nemodeluje |
| Značka svaru | ručně typ, velikost, délka, kolem, montážní, metoda; volitelně hrana spoje | pro svary, které se nemodelují; s hranou ukáže na výkrese šipkou na spoj |

- Značky na výkrese: z každého svaru se na výkrese automaticky nakreslí značka podle ISO 2553 – šipka ke spoji, referenční čára, značka druhu svaru, velikost (a / z / s / Ø), délka × počet a rozteč, oboustranný, kolem, montážní, metoda. Značky jsou i v exportu PDF, DXF, DWG a SVG.
- Textem: svar koutový a5 hrana u 5 50 12 oboustranně metoda 135, svar tupý V 60 otupení 1 mezera 2 plocha +X, svar ½V 45 otupení 1 mezera 0 hrana u -5 50 12, svar děrový Ø12 počet 3 rozteč 50 plocha u 150 50 18, svar bodový Ø6 rozteč 40 počet 5 plocha F9, svar tabulka. Spoj se zadá číslem hrany nebo plochy (E12, F7), pravidlem, nebo bodem hrana u x y z / plocha u x y z. Anglicky weld …, německy schweißnaht … nebo naht ….
- Omezení: tupý svar s úpravou jen po rovné spáře, šikmý T spoj (jiný než 90°) jen koutovým svarem, trubky tupým svarem zatím ne; koutová housenka nevede po obecné křivce.

## 10. Knihovna normálií

141 rodin normalizovaných dílů ve 13 skupinách. Díl vznikne napsáním označení – rozměry se doplní z tabulek norem.

![Knihovna normálií: rozpoznané čelní ozubené kolo m2 z24 s parametry a náhledem](https://www.mnastrojarna.cz/cad/docs/knihovna-ozubene-kolo.webp)

*Napište „ozubené kolo m2 z24“ – knihovna rozpozná rodinu, doplní parametry a ukáže náhled.*

Otevření: Ctrl+L, pás Tvorba → Normálie, nebo paleta. Do pole napište označení: ISO 4762 M8x30, DIN 933 M10x40, 6205 2RS, 30206, IPE 200 1500, jäkl 40x40x3 2000, ozubené kolo m2 z24, řetězové kolo 08B z17, HTD 5M 30, klínový řemen SPA 1250, řemen T5-500-15, vodicí sloupek 24x150, pružina 2x20x50, O-kroužek 20x2. Výsledek lze vložit jako nový díl, přidat do sestavy (s automatickou vazbou šroubu do díry) nebo upravit parametry ručně. Oblíbené a nedávné položky zůstávají uložené.

| Skupina | Rodiny |
| --- | --- |
| Spojovací materiál | šrouby ISO 4762 / 7380 / 10642 (válcová, půlkulatá, zápustná hlava s vnitřním šestihranem), šrouby s křížovou drážkou, šestihranné šrouby a matice, pojistné a přírubové matice, křídlová matice, pružné a zubové podložky, podložky, závitová tyč, šroub s okem, nýt, samořezný šroub |
| Kolíky a pera | válcový, pružný a kuželový kolík, těsné a úsečové pero, závlačka |
| Pojistné kroužky | vnější a vnitřní Seeger |
| Ložiska | kuličková jednořadá, kuželíková, axiální, jehlová HK, ložisková tělesa UCP, kluzná pouzdra |
| Ozubení a řetězy | čelní kola s přímými a šikmými zuby, vnitřní ozubení, ozubený hřeben, kuželová kola, šnek a šnekové kolo, řetězová kola pro válečkové řetězy |
| Řemeny a řemenice | řemeny klínové (klasické, úzké, vroubkované, oboustranné, násobné, článkové, variátorové), drážkové Poly-V, ploché, kruhové a ozubené (T, AT, palcové, HTD, S, R, 2 mm) – uzavřené s dopočítanou osovou vzdáleností nebo rovná metráž; řemenice ozubené, klínové, Poly-V, ploché a pro kruhový řemen |
| Ocelové profily a trubky | IPE, HEA/HEB, UPN, L, jäkl, trubky, ploché a čtvercové tyče |
| Pružiny a těsnění | tlačné, tažné, zkrutné a talířové pružiny, plynová vzpěra, O-kroužky |
| Normálie forem | vodicí sloupky a pouzdra (s límcem i bez), vyhazovače válcové, ploché a trubkové, vratné kolíky, středicí kroužek, vtoková vložka, kanál, sedlo trysky, opěrný sloupek, dosedka, šikmý čep, temperační spojka, datumovka |
| Lineární technika | kolejnice HGR, kuličkový šroub SFU s maticí, vodicí tyče W, domečky SHF, lineární pouzdra LM a SC |
| Pneumatika a hydraulika | válce ISO 15552, ISO 21287 a ISO 6432 s pístnicí, která se v sestavě vysouvá, jejich upevnění, rozvodiče, úprava vzduchu, šroubení, hadice, přísavky |
| Hliníkové profily | konstrukční profily s T-drážkou, T-matice, úhelníky |
| Potrubí a příruby | závitové trubky, příruby PN16 EN 1092-1, hadicové nátrubky |

![Knihovna normálií: profil IPE 200 délky 1500 mm s tabulkou rozměrů](https://www.mnastrojarna.cz/cad/docs/knihovna-ipe.webp)

*Ocelové profily s tabulkou rozměrů podle normy.*

## 11. Sestavy

Sestava skládá díly a podsestavy, drží je vazbami, kontroluje kolize a vytváří kusovník.

![Sestava rámu vstřikovací formy s deskami, vodicími sloupky a pouzdry](https://www.mnastrojarna.cz/cad/docs/sestava-ram-formy.webp)

*Rám vstřikovací formy vytvořený průvodcem – desky, vodicí sloupky a pouzdra, vyhazovací paket.*

- Nová sestava je v horní liště, v nabídce Soubor a pod tlačítkem + u karet. Hotový díl dostanete do sestavy tlačítkem Vložit do sestavy (řádek pod kartami, na telefonu Do sestavy): bez otevřené sestavy rovnou vznikne nová, jinak si vyberete, do které. Změníte-li potom díl v jeho kartě, sestava nabídne změnu převzít. Komponenty: Vložit díl / model (soubor .mcad, STEP, STL…), Normálie z knihovny, kopie dílů; podsestavy lze vytvořit z vybraných komponent (Ctrl+klik), rozpustit nebo otevřít.
- Strom vlevo: skrýt / zobrazit, barva, přejmenovat, zafixovat, duplikovat, zrcadlit, kruhové / lineární pole komponent, upravit díl v kontextu.
- Přesun: gizmo (G) se šipkami pro posun a oblouky pro otočení; přesné hodnoty ve formuláři komponenty.
- Vazby: Kontakt (shodné plochy), Zarovnat (rovnoběžně v rovině), Vystředit / Soustředně (válce), Vzdálenost, Úhel, Rovnoběžně, Pevně. Vazby jsou trvalé – při změně polohy se přepočítají; stav ukazuje strom. Šroub z knihovny vložený klikem do díry dostane vazby automaticky.
- Kolize: kontrola průniků všech dílů (i v podsestavách) se zvýrazněním a objemem průniku.
- Třídy a pravidla kolizí: panel Kolize dělí nálezy na skutečné, nevyhodnotitelné, pracovní kontakt, dotyk, pod hlavou šroubu a šroub v závitu; třídy nahoře jsou přepínače s počty (závady rozbalené, ostatní sbalené), opakované nálezy jsou seskupené („4× Přidržovač × Šroub M12 [#3, #4, #5, #6]“) a u každého je instance (přezdívka nebo #pořadí, v podsestavě „Skupina › Díl“) a místo průniku [x; y; z] s obálkou. Ve 3D svítí jen díly se skutečnou kolizí, šroub v závitu ne. Průnik tenčí než tolerance dotyku (výchozí 0,01 mm) je dotyk, ne kolize; šroub v hladké jádrové díře bez prvku závitu (import) je „nevyhodnotitelné“ s nápovědou a tlačítkem Je to závit. U skutečné kolize nástroje s plechem tlačítko Pracovní kontakt… uloží pravidlo operace – vždy, v krocích pohybové studie nebo při hodnotě motoru vazby; mimo okno zůstává kolizí. Textem: kolize seznam [třída], kolize pravidlo pracovní "Razník" "Plech" kroky 10..20, kolize pravidlo závit "Deska A", kolize pravidla, kolize tolerance 0,01.
- Vůle a spojitá kontrola v pohybu: žádný průnik není důkaz, že nic nedře – panel Kolize proto bez průniku píše „Bez průniku · vůle nekontrolována“ (ne „Bez kolizí ✓“). Pohybová studie kontroluje kolize i mezi kroky: úsek se dokáže mezí posunu, u posuvu přesnou dráhou dílu, jinak se kroky zjemní; tenký nůž, který mezi kroky projede kolíkem, se najde („kolize mezi kroky 17 a 18“). Souhrn vždy uvádí, jak se kontrolovalo – spojitě, částečně (kde ne a proč), nebo jen v polohách s největším posunem mezi nimi. V sekci Vůle a spojitost kontroly panelu studie vyberte dvojice (nebo Pohyblivé díly) a Nejmenší přípustnou vůli: výsledek ukáže nejmenší vůli s místem a krokem, tlačítko Na minimum, graf vůle po krocích a ve 3D (i v náhledu bez WebGL) úsečku mezi nejbližšími body – pod limitem červeně a s ⚠. Textem pohyb vůle "Střižník" "Vodítko" min 0,05, pohyb vůle pohyblivé min 0,1, pohyb kolize spojitě|diskrétně.
- Platnost výsledků: výsledek kontroly kolizí, stav vazeb, měření i barevná mapa porovnání s referencí platí jen pro dokument, revizi dílů, konfiguraci a polohu mechanismu, pro které vznikly. Po přepnutí záložky, úpravě dílu, posunu komponenty nebo kroku pohybové studie panel Kolize ukáže „Nezkontrolováno“ nebo „Neplatí – sestava se od kontroly změnila“ s tlačítkem Zkontrolovat znovu; platný výsledek uvádí název sestavy, počet komponent, čas, krátkou revizi modelu (r·a1b2c3) a polohu (z dokumentu / zobrazený krok studie). Seznam vazeb ukazuje zelenou jen pro nynější stav sestavy, měření se po změně modelu označí „Neplatí“ (Změřit znovu). V textu hlásí stav údaje clash.stale=1, mates.stale=1, measure.stale=1, compare.stale=1 a řádek D končí stale=….
- Úprava dílu v kontextu a vazby: po návratu do sestavy (tlačítko ← Zpět do sestavy i textové sestava hotovo – stejná kontrola) se každá plocha a hrana, na kterou vede vazba do změněného dílu, ověří podle geometrie. Táž plocha s jiným číslem se přečísluje; plocha, která zmizela nebo po změně odpovídá více plochám, se nikdy tiše nepřipojí jinam – vazba se označí jako ztracená reference (červeně v seznamu Vazby), je mimo řešení a komponenta se kvůli ní nehýbe. Opravíte ji tlačítkem Vybrat plochu znovu (klik na plochu v modelu nebo výběr ze seznamu ploch – funguje i v softwarovém zobrazení bez WebGL), u ztracené hrany / vrcholu Vybrat hranu znovu / Vybrat vrchol znovu (seznam hran / vrcholů dílu nebo klik do modelu), nebo vazbu smažete. Textem sestava vazba 1 plocha b F6; stav hlásí mates=0/1(lost=1) a protokol ✗ mate.lost s popisem ztracené plochy. Kontrola kolizí a pohybová studie se po změně dílu označí jako neplatné. Stejně se ověří Obnovit z dílu (sestava obnovit) i dosedací plochy pružin: pružina se ztracenou dosedací plochou je v seznamu Vazby červeně (která plocha chybí), její délka a síla se nekontrolují (bez ✓) – tlačítko Zadat dosedací plochy znovu otevře panel pružiny (Upravit pružinu), nebo Odebrat pružinu.
- Kusovník: položky, počty, materiál, hmotnost; export CSV; pozice se přenášejí do výkresu.
- Rozložený pohled s nastavitelným odstupem pro prezentaci a montážní návody.
- Rám vstřikovací formy: průvodce podle rozměrů dutiny vygeneruje desky, vodicí sloupky a pouzdra, středicí kroužek, vyhazovací paket a dosedky jako plnou sestavu s normáliemi.
- Export sestavy do STEP (jeden soubor) a výkres sestavy s kusovníkem a pozicemi.

### Vazby krok za krokem

Vyberte komponentu a zvolte typ vazby (karta Sestava nebo panel komponenty). Panel vazby vás provede kroky: 1 · plocha této komponenty, 2 · cílová komponenta a její plocha. Plochu vyberete kliknutím v modelu, nebo ze seznamu v panelu – oba způsoby lze kombinovat a vybranou plochu vrátíte tlačítkem Změnit. Seznam nabízí jen plochy, které vazba umí (Souosost válcové a kuželové, ostatní vazby rovinné), u každé uvádí typ, směr normály nebo osy, polohu a velikost a při najetí myší plochu v modelu zvýrazní. U vazeb Vzdálenost a Úhel se hodnota zadává až po výběru obou ploch: pole je předvyplněné právě naměřenou hodnotou, takže pouhým potvrzením (Enter) se komponenty nepohnou; přepsáním hodnoty se komponenta přisune nebo natočí. Hotové vazby jsou v seznamu Vazby pod stromem komponent – hodnotu tam můžete kdykoli přepsat (i výrazem, např. 25/2), vazbu otočit, potlačit nebo smazat a sestava se ihned přepočítá. Tlačítko Ukotvit přidá vazbu Ukotvit: komponenta zůstane na místě a ostatní vazby hýbou druhou komponentou. U pole komponenty zadáte směr tlačítky X / Y / Z, obrátíte ho (±) nebo ho převezmete z plochy v modelu.

![Kusovník sestavy s pozicemi, počty, materiálem a hmotností](https://www.mnastrojarna.cz/cad/docs/sestava-kusovnik.webp)

*Kusovník sestavy – export do CSV, pozice do výkresu.*

### Pokročilé a mechanické vazby, pohybová studie

Soukolí s uložením: v průvodci Soukolí zapněte Uložení. Čep nebo ložisko je ukotvené a s kolem spojené vazbou Závěs. Rotační motor pak zadáte přímo na kolo nebo šnek. Příklad soukolí šnek m 2 q 8 z1 4 z2 28 uložení připraví šnekové soukolí; pohyb motor rotační "Šnek m2 q8 z4" 0..90 kroky 12 kolize spustí zkoušku jeho pohybu.

Automatické zjemnění: v panelu Vůle a spojitost kontroly zapněte kolize mezi kroky a ponechte volbu Zjemnění automaticky. Konzole vrátí automatiku příkazem pohyb vůle zjemnit auto. Výsledek platí pro zkontrolované polohy a potvrzené úseky. U částečné kontroly si přečtěte důvod a rozsah nepotvrzených úseků, například dosažený časový limit. Příkaz pohyb kolize diskrétně zkontroluje jednotlivé polohy kroků.

Pokročilé a mechanické vazby a pohybová studie. Sestava má 23 druhů trvalých vazeb: k sedmi základním (Kontakt, Zarovnat, Souosost, Vzdálenost, Úhel, Rovnoběžně, Ukotvit) přibyly pokročilé – Kolmo, Tečně (rovina, válec, koule; vnitřní dotyk), Shodně (vrchol, střed koule nebo kružnice, osa, rovina), Symetricky (podle roviny souměrnosti libovolné komponenty), Šířka (jazýček uprostřed drážky), Dráha (bod po hraně – úsečce, kružnici nebo křivce), Drážka (čep mezi dvěma konci drážky), Závěs (souosost a dosedací roviny), Zámek (dvě komponenty jako celek), Mez vzdálenosti a Mez úhlu (rozsah min–max) – a mechanické: Ozubená kola (převodový poměr nebo počty zubů, vnitřní ozubení), Hřeben a pastorek (posuv na otáčku, modul a zuby), Šroub (stoupání, levý závit), Vačka (zdvihátko s rovinou, válečkem, koulí nebo hrotem zůstává v dotyku s plochou vačky) a Kardan. Vybertě komponentu, v panelu komponenty rozbalte Pokročilé vazby nebo Mechanické vazby (případně pás karet Sestava ▸ Vazby ▸ Pokročilé / Mechanické) a zvolte druh. Průvodce ukáže kroky vazby: entity se vybírají ze seznamů ploch, hran a vrcholů (plochy i kliknutím v modelu), nepovinné kroky lze přeskočit; hodnoty jsou předvyplněné z geometrie (poměr z poloměrů os, posuv 2π·r, hrubé stoupání ISO, meze kolem aktuální hodnoty). Poměr, stoupání a meze lze později změnit v seznamu Vazby pod stromem. Mechanické vazby si pamatují výchozí natočení a posuv a drží vztah jejich změn. Pohybová studie (Sestava ▸ Pohyb ▸ Pohybová studie) přidá motory – rotační na vazbě Závěs, Souosost nebo Šroub (rozsah ve stupních nebo otáčky za minutu), lineární na vazbě Vzdálenost, Drážka, Dráha nebo Souosost (rozsah v mm nebo rychlost) – a zadáte délku a počet kroků. Po Vypočítat pohyb řešič spočítá polohy všech komponent v každém kroku se všemi vazbami včetně převodů a mezí; časová osa má přehrávání, pauzu, posuvník a smyčku, volitelně se v každém kroku kontrolují kolize (souhrn uvede první kolizi – krok, čas a dvojici) a kreslí stopa zvoleného bodu komponenty. Výsledek lze uložit jako tabulku CSV (poloha a natočení každé komponenty v každém kroku), snímky PNG (ZIP) nebo video WebM. Studie se ukládá do sestavy. Textem: sestava vazba ozubení "Kolo1" "Kolo2" poměr 2, sestava vazba šroub "Matice" "Šroub" stoupání 1,5, sestava vazba vačka "Zdvihátko" -Y "Vačka" F3, pohyb motor rotační "Klika" 0..360 krok 5 kolize, pohyb stav | krok 12 | přehrát | export csv; přes API window.mcad.motion(). Výchozí studie je kinematická (polohy z vazeb a motorů); síly, gravitace a pružiny počítá Dynamika – viz níže.

Kontrola kolizí v pohybové studii je přírůstková: v každém kroku se znovu počítají jen dvojice dílů, které se vůči sobě pohnuly, a díly spojené vazbou Zámek se berou jako jeden tuhý celek – zvládne tak i delší studie větších sestav. Textový souhrn (pohyb stav) uvádí první kolizi i vazby, které pohyb v některém kroku porušuje.

### Motor: hodnota vazby, zdvih, rychlost a platnost výsledku

Pole Začátek a Konec motoru znamenají podle vazby dvě různé věci a formulář to u polí píše. U vazby Vzdálenost (a Drážky s polohou) jsou to hodnoty vazby: mezera 57,5 → 27,15 mm je zdvih 30,35 mm dolů – číslo 30,35 do pole Konec nepatří. U vazeb Souosost, Dráha a Šroub a u každého rotačního motoru jsou to posuv nebo natočení od výchozí polohy (0 = jak díl teď stojí). Začátek je předvyplněný aktuální hodnotou vazby; když ho změníte, panel i protokol upozorní, že díl v kroku 0 přeskočí. Přepínačem Zadat: konec / zdvih lze místo konce napsat relativní posun od začátku. Pod poli je vždy vypočtený řádek, například 57,5 → 27,15 mm ↓ zdvih 30,35 mm (↓ hodnota klesá, ↑ roste, ↺ ↻ natočení); stejný řádek je v seznamu motorů a v protokolu.

Průběh motoru má tři podoby. Rozsah za dobu studie – motor projede od začátku do konce za délku studie (volitelně tam a zpět). Rozsah rychlostí – zadáte začátek, konec a rychlost; motor dojede na konec, tam stojí a doba jízdy (zdvih / rychlost) se počítá sama: 30,35 mm rychlostí 15,175 mm/s = 2 s. Je-li jediným motorem, nastaví tím délku studie; delší studie znamená, že po dojetí stojí, kratší vyvolá upozornění, že motor nedojede. Rychlost bez konce – motor jede od začátku danou rychlostí (znaménko určuje směr) po celou dobu studie. Textem: pohyb motor lineární vazba 1 57,5..27,15 rychlost 15,175, pohyb motor lineární vazba "ZDVIH" zdvih -30,35, pohyb motor lineární vazba 1 od 40 rychlost -5; rozpor (záporná rychlost proti rostoucímu rozsahu, zadaný čas kratší než jízda) skončí chybou s vysvětlením.

Výsledek studie platí jen pro sestavu ve stavu, pro který se počítal. Řádek pod tlačítkem Vypočítat pohyb říká buď Výsledek platí pro „název“ · počet komponent · kroky · čas výpočtu, nebo Výsledek neplatí – od výpočtu se změnilo: … (geometrie dílu, poloha, vazby, definice studie), nebo Nezkontrolováno. Po úpravě dílu, posunutí komponenty, změně vazby či studie a po přepnutí na jinou sestavu souhrn, časová osa i poloha kroku ve 3D zmizí, dokud pohyb nespočítáte znovu – starý souhrn se nikdy neukáže u jiného stavu. Stejně text: stav píše „Pohyb: výsledek NEPLATÍ …“, pohyb stav upozorní motion.stale a pohyb spustit přepočítá. Za změnu se počítá i posun, skrytí nebo ukotvení dílu uvnitř podsestavy a u dynamické studie změna materiálu dílu (mění hmotnost). Zelené „výsledek platí“ ještě neznamená „bez kolizí“: strojové pole motion=ok dostane jen studie, ve které se kolize v každém kroku opravdu kontrolovaly bez průniku a k motorům není upozornění; jinak motion=mates-ok (kolize nekontrolovány) nebo motion=warn (upozornění k motorům).

Starší dokumenty a skripty. Ve starších verzích zápis 57,5..27,15 rychlost 15,175 znamenal jízdu od 57,5 bez konce (konec se nepoužil a motor mohl jet opačným směrem); dnes je to rozsah × rychlost – dojet na konec a stát. Dokument uložený starší verzí program nemění potichu: při načtení i při výpočtu upozorní motion.end-unused (kam motor ve skutečnosti dojede) a v panelu nabídne Převést na rozsah × rychlost; převod do skriptu to uvede v poznámce. Dřívější význam zapíšete od 57,5 rychlost 15,175. Ve stručném protokolu je u každého motoru na konci řádku = … motion … pole m1=ranged:57.5>27.15:- (průběh, začátek > konec, směr). Jediný motor s rozsahem a rychlostí nastaví délku studie podle doby jízdy – změnu dřív zadané délky ohlásí (ℹ motion.duration-set), dynamickou studii nezkracuje.

### Režim studie: kinematika, kvazistatika, dynamika – a co dělá motor na mezi

Přepínač nahoře v panelu Pohybová studie má čtyři polohy. Kinematika počítá polohy jen z vazeb a motorů – pružiny se měří, ale netlačí; díl, jehož polohu vazby neurčují (přidržovač nebo stírací deska volná mezi dvěma mezemi), zůstává, kde byl, a posune ho jen doraz meze. Program to řekne: místo „Vazby splněny ve všech krocích“ napíše ⚠, že vazby polohu dílu neurčují (motion.undetermined). Kvazistatika v každém kroku hledá rovnováhu pružin a kontaktů (meze vazeb, délka pružiny na doraz) – předepnutá pružina drží přidržovač na mezi, dokud nedosedne na rám, a výsledek je stejný při jízdě dolů i nahoru a nezávisí na tom, kde díl v dokumentu zrovna stojí. Dynamika je přechodový děj s hmotnostmi. Auto (výchozí) zvolí kvazistatiku, když na pohyblivý díl dosedá pružina, jinak kinematiku. Zvolenou úroveň vypíše panel i každý protokol („Úroveň simulace: …“). Textem pohyb kinematika, pohyb kvazistatika, pohyb dynamika, pohyb automaticky.

Tvrdé podmínky mají přednost před motorem. Ukotvení, pevné vazby, meze a délka pružiny na doraz se nikdy neobětují kvůli motoru: když motor žádá hodnotu, kterou nedovolí, zastaví se na mezi (výchozí „na mezi: stop“) – panel u kroku napíše „motor stojí na mezi“ a protokol ⚠ motion.motor-limit s tím, co brání (např. „Mez 5 mm – na mezi min 5 mm; PEVNÁ 24,5 mm“). Volba na mezi: chyba (textem pohyb motor … na mezi chyba) místo toho označí kroky za mezí jako neplatné: 3D okno ukáže poslední platnou polohu s červeným rámečkem a nápisem „Neřešitelný krok“. Kompromis, při kterém by desky ujely do strany nebo se naklonily, se nikdy nezobrazí ani nezapíše. U Meze vzdálenosti, Meze úhlu a Drážky lze v seznamu vazeb zvolit Preferovanou stranu (min / max; textem sestava vazba "Mez" preferovat max) – díl pak zůstane u této meze, když ho vazby neurčují. Úprava vazby, kterou nelze splnit (hodnota za mezí), polohy nezmění a ohlásí nejbližší dosažitelnou hodnotu.

Pružina po otevření souboru. Délka pružiny v sestavě se vždy odvozuje z dosedacích ploch; uložená délka je jen poznámka posledního přepočtu. Otevřete-li soubor, ve kterém někdo posunul desku a délku pružiny nechal, program délku odvodí znovu a upozorní (⚠ „uložená délka 25 mm neodpovídá dosedacím plochám (15 mm)“); kolize, STEP i 3D pak počítají se správnou délkou. Řádek stav u pružin dopíše „délka odvozená z dosedacích ploch“.

### Jedna studie celého cyklu: fáze, úseky motoru, okna a tuhé skupiny

Celý pracovní cyklus – nájezd, sevření, střih, značení a návrat – patří do jedné studie. Motor může mít víc navazujících úseků: v panelu tlačítko + další úsek / návratový zdvih (každý úsek: kam, za jaký čas nebo jakou rychlostí; stejná hodnota s časem = prodleva), textem pohyb motor lineární vazba "ZDVIH" 80..50..40..37 rychlost 50 prodleva 0,1 pak 80 rychlost 100 nebo klíčovými polohami klíče 0:57,5 0,3:40 0,6:27,15 1:57,5. Časové okno (okno 0,2..0,6, v panelu Začátek / Konec okna) a fáze (fáze "Návrat", v panelu Začne s fází) určují, od kdy motor jede; na jedné vazbě pohání motor, který začal nejpozději. Druhý motor na téže vazbě se stejným začátkem dřívější nahradí – panel i protokol to řeknou (ℹ motion.motor-replaced) a nabídnou Navázat úsek (textem navázat).

Fáze (sekce Fáze studie v panelu, textem pohyb fáze "Sevření" při vazba "MEZERA" <= 0 potlačit vazba "NESENÍ" zapnout vazba "MEZERA") jdou v pořadí; každá začne podmínkou – časem, hodnotou vazby nebo motoru (okamžik se dopočítá mezi kroky), bez podmínky po dojetí motorů předchozí fáze – a od svého začátku zapne nebo potlačí vazby (zapnutá vazba zachytí polohu dílů v tom okamžiku, např. zámek přidržovače na plechu) a může změnit režim (kinematika / kvazistatika). Fáze platí i v dynamice, ta se ale zapíná pro celou studii. Pásy fází jsou nad časovou osou, protokol má pro každou fázi kroky, čas, úroveň a nesplněné vazby; fáze, která nenastala, je ⚠ motion.phase-unreached. Studie dokument nemění – každé přehrání začne ze stejného výchozího stavu.

Motory v panelu. Klik na motor v seznamu = Upravit motor N (předvyplněný formulář, Uložit / Zrušit), + Nový motor otevře prázdný formulář. U motoru panel napíše, co skutečně pohání (řízený díl a díly spojené zámkem – ty se pohybují společně, motor nedávejte každému zvlášť), ve 3D okně je zvýrazní a nakreslí osu se šipkou směru (i v náhledu bez WebGL). Motor, který by poháněl tentýž stupeň volnosti jako jiný motor, dostane ⚠ hned při zadání. Souhrn výsledku vypisuje tuhé skupiny („Horní deska“ + 20 dílů (tuhá skupina): ΔZ −30 mm · stojí 1 · nesplněné vazby 0); rozpis po dílech zapne Detail po dílech (textem pohyb detail).

### Procesní vrstva: střih a otisk během pohybu

Pohybová studie umí ukázat i vznik střihu a otisku: v panelu studie oddíl Procesní vrstva (nebo textem pohyb proces střih "Razník" "Plech", pohyb proces ražení "Razník" "Plech" hloubka 0,3). V každém kroku se původní obrobek protne s nástrojem v jeho poloze a odebraný objem roste – plech se při přehrávání postupně prostřihuje, po prostřižení se odebraný materiál oddělí jako odpad, který jede s nástrojem a pak padá (nebo drží na nástroji / zůstane na místě). Otisk odebere materiál jen do zadané hloubky. Nástrojem může být díl i podsestava (razník s hlavou), obrobek je vždy díl. Operace začne dotykem nástroje, časem, hodnotou motoru, hodnotou vazby (i takové, kterou motor nepohání) nebo se začátkem fáze; hodnota motoru se posuzuje i mezi kroky podle průběhu motoru (např. dolní úvrať motoru „tam a zpět“ mezi dvěma kroky) a obrat motoru uvnitř kroku se vždy dopočítá jako mezipoloha. Panel ukazuje stav výrobku v zobrazeném kroku (plný → v záběru → děrovaný / označený, odebraný objem, hloubka, odpad); 3D okno i softwarový náhled a exportované snímky ukazují plech po střihu a odpad.

Jde o geometrickou aproximaci, ne o simulaci materiálu: booleovské odebrání objemu nástroje – žádné síly, otřep, odpružení ani tok materiálu. Protokol to píše výslovně u každé studie s procesní vrstvou (úroveň „kinematika + geometrická aproximace“). Dokument se přehráním nemění: krok 0 / restart = plný plech. Pracovní záběr nástroje do obrobku je pracovní kontakt (ℹ), ne kolize; nástroj, který obrobek v okně operace nezasáhne, ohlásí ⚠.

### Dynamická pohybová studie (síly, pružiny, gravitace, dorazy)

V panelu Pohybová studie přepněte na Dynamika. Díly s volným pohybem podél vazeb (posuv – Vzdálenost, Drážka, Souosost; otáčení – Závěs) pak hýbou síly: pružiny (předpětí, tuhost, délka na doraz jako tvrdý doraz), gravitace (směr, zapnout / vypnout), viskózní tlumení, zadaná stálá síla nebo moment na vazbě a motor na jiné vazbě (i „tam a zpět“ jako lis). Hmotnosti se berou z objemu a hustoty dílů a lze je přepsat; meze vazeb (Mez vzdálenosti / úhlu) fungují jako dorazy se součinitelem odrazu (0 = přilepí se). Výpočet integruje s pevným krokem a hlídá energii. Výsledek: graf polohy, rychlosti, zrychlení a sil pružin, tabulka CSV, stejná kontrola kolizí jako u kinematické studie (v rovnoměrně rozložených snímcích – hustotu určuje počet kroků) a souhrn s největší silou pružiny a časem návratu na doraz. Příklad střihadla: horní deska jede motorem 30 mm dolů a zpět, stírací deska na 4 pružinách se vrací a zastaví na mezi vazby; protokol uvede největší sílu pružiny a čas návratu.

Díl, který nic nedrží. V kinematice se hřídel na dvou souosostech točí na místě, po zapnutí gravitace by ale propadla. Program to před výpočtem dynamiky pozná a napíše ⚠ s názvem dílu a hotovým příkazem vazby, která ho podepře (Závěs s dosedací plochou místo samotné Souososti, jinak Kontakt). Když díl přesto opustí obálku sestavy, dostanete čas a snímek a kolize se dál nepočítají – výsledek by byl bezcenný.

Přehrávání, pohledy a video (vlna 22). Dole ve 3D okně je lišta přehrávání: ▶ / pauza, časová osa, čas a krok, rychlost přehrání (1×, 0,5×, 0,25×… – přehrává se ve skutečném čase, při hustých krocích se kroky přeskakují), smyčka, výběr uloženého pohledu, Uložit pohled (kamera a rovina řezu okna se uloží do studie), anotace, export PNG / Video a nastavení videa. Tlačítko Lišta ▾ skryje velký panel studie (zůstane jen lišta), Panel ▴ ho vrátí; Ukotvit ⇥ v záhlaví panelu ho přesune do sloupce vpravo vedle 3D okna (okno se zúží a panel model nepřekrývá, Plovoucí ho vrátí nad model, volba se pamatuje); panel Řez modelem se při otevřené plovoucí studii posune vedle panelu studie. Anotace aktuální polohy (čas, krok, hodnoty motorů, vůle z kontroly vůle, hloubka zásahu z procesní vrstvy) jsou v okně i vypálené ve snímcích PNG a ve videu. Video se nenahrává z obrazovky: každý snímek má pevnou časovou značku, takže 0,65 s studie při 1× dá 0,65 s videa (± 1 snímek); v nastavení zvolíte rychlost (1×, 0,5×, 0,25×, vlastní) nebo ruční délku videa, FPS a pohledy – víc pohledů se vykreslí synchronně vedle sebe. Zvolené pohledy videa se zároveň kreslí živě v panelu studie (Živé pohledy): každý svou kamerou a rovinou řezu, synchronně s přehráváním, krokem i časovou osou, s WebGL i bez něj. Hláška po exportu uvádí délku videa, poměr ke studii, počet snímků, délku přečtenou z hotového souboru a zda se obraz mezi snímky měnil; nehybné video (3D okno se nepřekreslilo) se neuloží. Funguje i bez WebGL (softwarový náhled) a s řezem. Prohlížeč bez WebCodecs (VideoEncoder) uloží WebM z obrázků WebP se stejným časováním; prohlížeč, který neumí ani WebP (Safari), uloží místo WebM animované PNG (APNG) se stejným časováním a hláška to uvede s ⚠. Textem: pohyb pohled uložit "Řez pružinami" řez Y 50 kamera přední, pohyb pohled "Řez pružinami", pohyb pohledy, pohyb video rychlost 0,25 fps 30, pohyb export webm [pohled "A" "B"], pohyb anotace vyp. Příkazová řádka (CLI) snímky i video vykreslí sama softwarovým vykreslovačem se stejným časovým plánem, polohami, pohledy a řezem: PNG jako ZIP, video jako animované PNG (APNG) se stejným časováním a ⚠ (kodér WebM má jen prohlížeč); anotaci do obrazu nekreslí – časy snímků jsou v protokolu a v casovani.txt.

Textem: pohyb dynamika čas 0,5 krok 0,0005 gravitace -Z tlumení 0,05 odraz 0,2 kolize, pohyb hmotnost "Stírací deska" 2,4, pohyb síla vazba 3 120, pohyb moment vazba 2 5 (N·m; … smazat odebere), pohyb hmotnost … auto, pohyb kinematika zpět na výchozí studii, motor pohyb motor lineární vazba "LIS" 60..30 tam a zpět; pohyb stav a pohyb export csv jako u kinematiky; přes API window.mcad.motion({ mode: "dynamic", … }). Vše funguje i v příkazové řádce mcad run.

### Přezdívky komponent, pružiny, obálka a kusovník

- Přezdívka instance: v panelu komponenty pole Přezdívka instance (vazby místo #k), textem vložit "Šroub M6x20" v … jako "K48" nebo sestava komponenta #25 přezdívka "K48". Ve vazbách pak stačí "K48" místo pořadí #25; strom a výpisy ji ukazují v hranatých závorkách. Přezdívka musí být jednoznačná a kopie komponenty (duplikovat, pole, zrcadlit) ji nepřebírají; kusovník ji nepoužívá.
- Pružina mezi komponentami: v panelu komponenty s pružinou (prvek Pružina, normálie pružiny, zjednodušeně i trubka nebo válec) sekce Pružina mezi komponentami – Dosedá na (A), Stlačuje (B), Volná délka L0, Délka na doraz Ln a Tuhost c. Délka pružiny pak sleduje vzdálenost dosedacích ploch při každém přepočtu vazeb, při posunu komponenty i v každém kroku pohybové studie a model pružiny se staví v aktuální délce. Protokol uvádí délku a sílu F = c·Δl; pružina stlačená pod délku na doraz je ✗, nedosednutá ⚠. Textem sestava pružina "Pružina R20" mezi "Vodicí deska" "Opěrná deska" volná 44 blok 20 tuhost 25, přehled sestava pružiny. V kinematické studii se síla jen počítá a hlásí; v Dynamice (níže) síla pružiny díly opravdu hýbe.
- Pružina mezi díly na klik: pás Sestava → Pružina mezi díly – klikněte na díru nebo kapsu (sedlo) a na protější plochu; osa se vezme z díry, vzdálenost sedel se změří a otevře se předvyplněná tabulka pružiny (nebo zvolíte hotový díl pružiny či velikost z knihovny). Do všech děr vzoru vloží stejnou pružinu do všech děr vzoru najednou (stírací deska na 4 nebo 6 pružinách). Pružina v díře nebo kapse je vedená, proto se u ní vzpěr nehlásí. Kontrola pružiny v sestavě (napětí, mezery, vzpěr) používá tytéž vzorce jako tabulka. Textem sestava pružina nová mezi "Horní deska" Ø21 "Stírací deska" horní do děr vzoru.
- Skutečný tvar pružiny v pohybu: při přehrávání studie se vinutí kreslí jako skutečná pružina – stoupání se mění, drát zůstává kulatý a broušené konce rovné; přesné těleso pro export STEP a kolize se staví v aktuální délce.
- Pohybová studie porovnává natočení komponent jako celé otočení, takže díl vložený pootočený, který se jen posouvá, už nehlásí „natáčí se“. Tabulka CSV má u pružin sloupce délky a síly.
- Kusovník sčítá kusy podle zdrojového dílu: přejmenovaná instance ani přezdívka řádek nerozdělí, jiné číslo výkresu ano. Pružina je jedna položka bez ohledu na aktuální délku.
- Druh položky v kusovníku: v panelu komponenty pole Druh v kusovníku – výchozí (normálie z knihovny = normálie, importovaný STEP bez prvků = nakupovaný, vlastní díl = vyráběný), vyráběný, normálie nebo nakupovaný; u normálie rozměr a třída, u nakupovaného dílu katalogové číslo a výrobce. Kusovník (tabulka, CSV i tabulka na listu) je v oddílech Vyráběné díly / Normálie / Nakupované díly; normálie má jako materiál pevnostní třídu (12.9), kolík si drží toleranci m6. Výkresy se při exportu dokumentu přibalují jen u vyráběných dílů a protokol vypíše, kterým vyráběným dílům chybí výkres, číslo nebo označení materiálu. Textem druh nakupovaný katalog "SFJ8-30" v dílu, sestava komponenta "X" druh normálie v sestavě.
- Podsestavy ze souborů: i vložená podsestava je kopie. Změníte-li ji v její kartě, nebo otevřete novější soubor .mcad téhož názvu, hlavní sestava ukáže Podsestava je starší… (panel komponenty, okno Kusovník, výkres) a tlačítkem Obnovit podsestavu nebo Obnovit z dílů změnu převezme i se změněnými díly uvnitř; poloha a vazby zůstanou. Samo se nic nepřepíše, dokud nezapnete Převzít změny dílů do sestavy (nabídka karty nebo Nastavení, textem sestava obnovit samo ano) – a ani pak se nepřepíše kopie, kterou jste upravili přímo v sestavě. Textem sestava obnovit vše nebo sestava obnovit "Rám". I výkresy najednou: tlačítko Přepočítat vše (panel výstupů a pruh nad výkresem, text přepočítat vše) obnoví otevřené podsestavy a jejich výkresy v jejich kartách, pak hlavní sestavu a její list; změněné pohledy a kóty zůstanou na listu orámované oranžově, dokud nestisknete Vzít na vědomí.
- Přehledový list sestavy: potřebujete-li list celku dřív než výkresy dílů, zaškrtněte ve výkrese sestavy pod tlačítkem Kontrola kót – co chybí volbu Přehledový list. List pak na výkresy dílů nečeká a v patičce má „PŘEHLEDOVÝ LIST – nenahrazuje výkresy dílů“. Text výkres přehled ano, celý list výkres auto přehled.
- Barvy ve STEP: export STEP nese barvu dílu, tělesa, jednotlivých ploch i barvu komponenty v sestavě (také v podsestavách) a Otevřít nebo Vložit je načte zpět. Barva se nastaví v panelu komponenty, v nabídce pravého tlačítka nebo na kartě Zobrazení.
- Obnovit z dílu: komponenta je kopie dílu z doby vložení. Když v záložce dílu doplníte číslo, materiál nebo výkres až po vložení, panel komponenty ukáže Kopie je starší než díl a tlačítko Obnovit z dílu (Kusovník: Obnovit z dílů); kusovník, list sestavy a stav sestavy hlásí totéž varování. Obnova převezme díl, poloha, vazby a přezdívka zůstanou. Textem sestava obnovit "Deska A", sestava obnovit vše, … údaje jen číslo, materiál a druh.
- Zrcadlit komponentu: v panelu komponenty zvolte rovinu a odsazení a pak Zrcadlový díl (přesný zrcadlový obraz – levý × pravý díl, nová položka kusovníku bez čísla výkresu) nebo Jen poloha (zrcadlí se poloha počátku a natočení, tvar dílu zůstává). Řádek Kopie bude: ukáže rozsah kopie (X … · Y … · Z …) ještě před potvrzením a tlačítko Náhled ji zobrazí v modelu jako průhledného ducha. Text: sestava zrcadlit "X" YZ tvar.
- Svařenec / odvozený díl: karta Sestava, tlačítko Svařenec / odvozený díl založí v nové záložce díl „Sestava – svařenec“: díly sestavy na svých místech sloučené do jednoho tělesa (ve formuláři prvku přepínač Sloučit (svařenec) × Oddělené objemy). Díl si pamatuje sestavu: když se sestava změní (např. po Obnovit z dílů), formulář prvku hlásí ⚠ a tlačítko Obnovit ze sestavy převezme nový stav. Text: sestava odvozený díl, sestava odvozený obnovit.
- Výkres velké sestavy: má-li sestava s podsestavami víc než 60 řádků kusovníku, nový list i Výkres auto očíslují podsestavy a jejich díly uvedou až výkresy podsestav. Všechny díly na listu: panel Pozice a překryvy › Řádky a pozice (text výkres kusovník díly), dlouhý kusovník pak Výkres auto dá na samostatný list. První list se ukáže nejdřív s nárysem a půdorysem, další pohledy a 3D náhled se doplní. Při výpočtu ukazuje pruh dole, co se právě dělá; Zrušit ho ukončí a Promítnout znovu spustí. Po Výkres auto se list přizpůsobí oknu.
- Výrobní dokumentace: v okně Kusovník tlačítko Výrobní dokumentace (text výkresy dílů [A4|A3…]) nejdřív ukáže seznam dílů, kterým výkres založí, a co vynechá (text výkresy dílů plán); po Založit výkresy založí list výkresu s Chytrými kótami každému vyráběnému dílu sestavy, který výkres ještě nemá, a hned ho vyhodnotí – díl, který v záložce otevřený není, se otevře z kopie v sestavě. Díly s výkresem nemění, normálie a nakupované díly vynechá; díl bez modelu (import souboru) jen vypíše s ⚠. Kopie dílů v sestavě se tím neobnoví – výkresy přibudou do výstupů sestavy po Obnovit z dílů (sestava obnovit vše).
- Čitelný výkres sestavy: pozice (balónky) se rozmístí kolem pohledů – nejdřív jedna řada kolem všech pohledů, pak další; pozice jde k pohledu, kde díl není zakrytý jinými díly, a co se k hlavnímu pohledu nevejde, přejde k dalšímu. Balónek nikdy neleží přes jiný balónek, kótu, text, tabulku, razítko ani rám a odkazová čára nevede přes cizí balónek. Panel Pozice a překryvy ve výkrese ukáže pohled každé pozice (lze ho změnit), zámek (zamčená pozice zůstane na místě i po změně modelu), umístění kusovníku (nad razítkem, ve sloupcích vlevo od razítka) a počet překryvů na listu s červenými značkami. Dlouhý kusovník se rozdělí do sloupců nebo na samostatný list (výkres kusovník list) – pohledy se kvůli němu nikdy tiše nezmenší. Textem výkres pozice, výkres pozice pohled horní 1-12, výkres pozice zamknout 7, výkres kusovník sloupce.
- Obálka sestavy v textovém stavu (stav) je přesná – spočítaná jádrem z těles viditelných dílů v jejich umístění, i u pootočených dílů (u velkých importovaných sestav ze sítě, protokol to uvede).

## 12. Formařské nástroje

Nástroje pro konstrukci vstřikovacích forem a lisovacích nástrojů, které jinak najdete jen v drahých modulech.

![Barevná mapa úkosů na výlisku s nastavením směru tahu a minimálního úkosu](https://www.mnastrojarna.cz/cad/docs/formy-ukosy.webp)

*Analýza úkosů: zelená vyhovuje, červená pod minimálním úkosem, žlutá svislé stěny.*

- Úkosy: barevná mapa podle směru tahu a minimálního úhlu, výpis problémových ploch.
- Plochy: zebra pruhy (hladkost navazování), mapa křivosti, tloušťka stěn s limitem (odhalí tenká a tlustá místa výlisku).
- Smrštění: zvětšení dutiny podle materiálu – PP, PE-HD, ABS, PC, PA6, PA66 GF30, POM, PMMA, PS, TPE (nebo vlastní %).
- Vyhazovače: návrh rozmístění podle půdorysu, vložení jako díry nebo jako díly do sestavy.
- Chlazení: návrh temperačního okruhu (průměr kanálu, hloubka pod dutinou, počet větví, přesah).
- Dělicí rovina: návrh výšky dělení; Rozdělit těleso a Nahradit plochu pro tvarové vložky.
- Rám formy (kapitola 11) a normálie forem (kapitola 10).

## 13. Výkresy

Výrobní výkres z modelu nebo sestavy během minuty – pohledy, kóty, tolerance, razítko a export do PDF, DXF, DWG nebo SVG.

![Výkresový prostor s pohledy, izometrií, razítkem a nástroji pro kóty, poznámky, drsnosti a geometrické tolerance](https://www.mnastrojarna.cz/cad/docs/vykres.webp)

*Výkres: pohledy podle ISO (evropské promítání) nebo americké, razítko s názvem, materiálem, hmotností, autorem a tolerancemi.*

- Pohledy: přední, horní, levý, pravý, zadní, spodní a izometrie – zapínají se přepínači; měřítko a formát listu A4–A0 automaticky nebo ručně; promítání E (evropské) / A (americké).
- Řez rovinou s šrafováním, Detail (zvětšený výřez), tabulka děr, skryté hrany čárkovaně.
- Anotace: kóta (zarovnaná, vodorovná, svislá, s předponou / příponou / textem), poznámka s odkazovou čarou, drsnost Ra, geometrická tolerance (rovinnost, válcovitost, kolmost, rovnoběžnost, souosost, házení…), základna, volný text. Kóty se umisťují tažením.
- Sestavy: kusovník na listu, pozice s odkazovými čarami, více listů. Svary z modelu dostanou značku podle ISO 2553 automaticky (kapitola 9).
- Razítko: tři šablony (ISO 7200, kompaktní, nástrojářská), firma a logo, název, číslo, materiál, hmotnost, měřítko, formát, kreslil / kontroloval / schválil, datum, revize, zákazník, projekt, polotovar, počet kusů, tepelné a povrchové zpracování a nepředepsané tolerance – viz níže.
- Export: PDF (vektorový), DXF a DWG (verze R2000 až R2018, otevře AutoCAD, ZWCAD, BricsCAD, DraftSight), SVG. Má-li výkres více listů, volba Listy k exportu určí Všechny listy nebo Aktivní list: všechny listy dají jedno vícestránkové PDF, u DWG, DXF a SVG soubor ZIP s jedním souborem na list; stejná volba platí pro Tisk. Výkres je uložený v projektu .mcad a při změně modelu se aktualizuje.

### Kóty podle vybrané geometrie

Nástroj Kóta (D) pozná, na co klikáte: kliknutím na kružnici vznikne kóta průměru Ø, na oblouk (zaoblení) kóta poloměru R – klávesa Shift nebo přepínač „Kružnice: Auto / Ø / R“ volbu obrátí. Kliknutím doprostřed hrany se okótuje její délka, kliknutím na druhou hranu úhel mezi nimi (u rovnoběžných hran jejich vzdálenost). Dva body (konce hran, středy děr) dají délkovou kótu. Pod kurzorem se zvýrazní, co by se vybralo, a po výběru se kóta kreslí u kurzoru jako náhled. Po umístění se u kurzoru otevře malé pole: do něj napíšete toleranci nebo příponu (H7, ±0,1) a případně odsazení kóty – Enter potvrdí. Kóty kružnic, hran a úhlů se drží své geometrie: změní-li se průměr díry nebo délka hrany, hodnota se přepočítá sama; když geometrie z pohledu zmizí, kóta se v seznamu označí ⚠. List výkresu se přejmenuje dvojklikem přímo na záložce.

> Pro CAM a laser exportujte DXF (skica, rozvin nebo výkres); pro zákazníky a výrobu PDF; pro úpravy v 2D CADu DWG – DWG i DXF výkresu lze otevřít a dál upravovat i přímo v 2D výkresu (kapitola 14).

### Rozvržení listu, otočení pohledu, poloviční řez, další modely

Zapnutí řezu nemění formát listu: když se pohledy vejdou, řez se položí do volného místa. Větší formát nebo menší měřítko se nabídne, jen když se pohledy opravdu nevejdou. Volba Otočení hlavního pohledu (0°, 90°, 180°, 270°) otočí hlavní pohled i celé promítání, takže soustružený díl může ležet osou vodorovně; kóty vybírané z geometrie fungují i v otočeném pohledu. V sekci Řez A–A lze zvolit Poloviční řez (polovina pohled, polovina řez podle osy souměrnosti). Skryté hrany jsou u nového výkresu vypnuté; uložené výkresy si své nastavení ponechají.

Sekce Další modely na listu přidá na tentýž list pohled jiného modelu: u sestavy libovolnou komponentu, u dílu i sestavy jiný dokument ze souboru .mcad. Každý model má vlastní pohled a měřítko v popisku, např. „Čep (1:1)“. Pohledy se promítají jen jednou pro každý směr – zapnutí řezu, skrytých hran, otočení nebo změna razítka a kót projekci znovu nespouští.

### Chytré kóty

Kapsy, výřezy a osazení: ověřte velikost i polohu prvku. U slepé kapsy zkontrolujte také hloubku. Chytré kóty zpracují i obrysy z úseček a oblouků; u elips, spline a mnohoúhelníků počítejte s ručními kótami. Souměrné osazení může mít polohu vyjádřenou osou souměrnosti. Pokud položka chybí, otevřete Kontrolu kót a použijte Doplnit vše nebo výkres dokótovat. Příkaz si přidá i chybějící pohled nebo vynesený průřez (drážka pera), rozměr určený dvakrát dá do závorky a řady kót srovná uvnitř rámu listu. Drobné nebo skoro stejné kóty nahuštěné na jednom místě přesune do zvětšeného detailu, pokud se na list vejde; ručně zadané kóty zůstanou, kde jsou. Šestihran kótuje jen rozměrem přes plochy.

Úhel, nebo délka: šikmou plochu s celým nebo půlstupňovým úhlem (45°, 7,5°) program kótuje úhlem. Vyjde-li úhel nezaokrouhlený (30,96°) a délky jsou okrouhlé, kótuje délky a úhel vynechá. Drážka souměrná k ose hřídele dostane jednu kótu šířky.

Nový výkres se kótuje automaticky podle prvků modelu, ne podle každé promítnuté čáry. Každý funkční rozměr je na listu jen jednou, kóty stojí v úhledných řadách mimo obrys (první 8 mm od obrysu, další po 7 mm, kratší blíž dílu) a texty se čtou zdola nebo zprava. Co se na list čistě nevejde, se nekreslí přes sebe, ale ohlásí se ve stavu výkresu.

- Soustružené díly: průměry osazení naskládané po straně (nejmenší nejblíž dílu), délky osazení v jedné řetězové řadě, celková délka ve vnější řadě; nejdelší článek řetězu je pomocná kóta v závorce, aby řetězec nebyl uzavřený. Zápich šířkou a průměrem, vnější závit označením (M20×1,5) a délkou, sražení a zaoblení jedním popisem s počtem (1,5×45°, 2× R1).
- Hranolové díly: celkové rozměry jednou, polohy děr od levé a spodní hrany v pohledu, kde jsou díry kružnice; souměrné díry od osy souměrnosti, kruhové pole roztečnou kružnicí s poznámkou „rovnoměrně“.
- Díry: každá skupina stejných děr má jeden popis s odkazem sestavený z parametrů díry – 4× M8 ↧10 / Ø6,8 ↧14, 6× Ø11 skrz / ⌴ Ø18 ↧11, ⌵ Ø12,4 × 90°. Značky ↧ ⌴ ⌵ se v náhledu, PDF, DXF, DWG i SVG kreslí čarami. U závitové díry s jiným než tabulkovým vrtákem popis uvede skutečný průměr vrtáku (M8 ↧20 / Ø6,647 ↧20), u slepé díry s plochým dnem poznámku „(ploché dno)“.
- Vygenerované kóty jsou běžné upravitelné kóty: lze jim dopsat toleranci, posunout je nebo smazat. Při změně modelu se přepočítají a vlastní kóty zůstanou. V nastavení kót lze přepnout řetězově / od základny, tlačítko Přegenerovat kóty je vytvoří znovu a ponechá tolerance i vlastní kóty.
- Textem: výkres A3 na šířku pohledy přední,horní,iso, kótovat [řetězově|od základny], výkres tolerance Ø30 h6, výkres nepředepsané ISO 2768-mK, výkres export pdf|dxf|dwg|svg [list N|vše] (soubor bez dialogu, kapitola 22), výkres stav (přehled kót po pohledech, duplicity, chybějící rozměry; pro skripty window.mcad.drawingStatus()).

### Výběr, posun a mazání poznámek na listu

Na výkresu dílu i sestavy vyberete kóty, poznámky, drsnosti, geometrické tolerance, základny a texty klikem, Ctrl+klikem nebo oknem (tažení levým tlačítkem: zleva doprava jen celé uvnitř, zprava doleva i dotčené; Ctrl / Shift přidá, Ctrl+Shift / Alt odebere, Ctrl+A vše). Tažením vybrané posunete, šipkami o 1 mm (se Shift o 10 mm), Delete je smaže, Esc výběr zruší. Vybrat jdou i kóty celkových rozměrů a pozice (balónky), které výkres vytvoří sám: Delete je skryje, tažením je posunete (kóta se posouvá kolmo k sobě, balónek volně a odkazová čára zůstává u dílu); úpravy se ukládají s listem a platí i pro PDF, DXF a DWG, tlačítko Obnovit vygenerované kóty a pozice vrátí vše na výchozí místo. List posouváte prostředním nebo pravým tlačítkem (levým mimo papír), kolečko zvětšuje; dotykem podržte prst asi půl sekundy a táhněte okno. Popisy děr v režimu „Auto + Ø“ a značky svarů zatím vybrat nejdou.

### Funkční rozměry, tolerance hodnotou a desky s mnoha dírami

- Přesnost kót: chytré kóty nesou až 3 desetinná místa rozměru modelu – 74,175 se nezaokrouhlí na 74,18.
- Funkční rozměry (sekce Chytré kóty → Funkční rozměry (nikdy v závorce), např. 26,5; 74,175): rozměry, které budou tolerované, nikdy neskončí jako pomocná kóta v závorce – uzavřený řetěz rozbije jiný článek. Tolerance zadaná na pomocné kótě z ní funkční rozměr udělá sama a protokol řekne, který článek je nově pomocný.
- Tolerance textem podle hodnoty: výkres tolerance 74,175 -0,005 najde kótu podle číselné hodnoty modelu, výkres tolerance a12 h7 podle id z výkres stav; při více shodách vypíše seznam id a výběr jde zúžit pohledem (… pohled horní).
- Polohy děr (volba Polohy děr: auto / od hran / souřadnicově / tabulkou děr): auto kótuje polohy od hran; od 12 různých poloh, nebo když se kóty od hran nevejdou, přejde na souřadnicové kóty od levého dolního rohu obrysu (0 v rohu, hodnoty v jedné řadě) a když se nevejdou ani ty, na tabulku děr – žádná poloha díry se nevynechá. Textem kótovat díry tabulka|souřadnicově|řetězově.
- Tabulka děr je jedna na list, v pohledu, kde jsou díry vidět (i levý, pravý nebo zadní). Každá díra je jeden řádek se značkou, polohou X; Y od levého dolního rohu obrysu pohledu a popisem (závitová díra se zahloubením jako M8 ⌴Ø20), přes 16 řádků ve dvou sloupcích. Polohy uvedené v tabulce se kótami už neopakují; vnější válce (hřídel, osazení) v tabulce nejsou.
- Kontrola tolerancí: panel Kontrola kót – co chybí a textový příkaz výkres kontrola tolerancí vypíší funkční rozměry, které na listu ještě nemají toleranci.
- Kontrola kót pro výrobu: panel Kontrola kót ukazuje zvlášť velikosti a polohy prvků výsledného dílu (díry po skupinách s počtem „2×“, kapsy, okna, drážky, obrysy skic) a u každé chybějící položky tlačítko Přidat kótu (navrhne kótu od hrany dílu nebo od základny; textem výkres doplnit kóty). Kóta se k prvku přiřadí podle geometrie, ne podle čísla – jedna „Ø8“ nesplní dvě díry a libovolná „10“ nesplní hloubku díry. Těleso použité jako nástroj (sloučit … odebrat) se nekótuje, kontroluje se výsledný tvar. Panel nikdy neřekne „kompletní“: říká, co zkontroloval, co chybí a co nezkontroloval; chybějící kóty hlásí i protokol a export (⚠ drawing.dims-incomplete).
- Funkční plochy a základny: pravým tlačítkem na plochu v modelu → Označit jako funkční / Označit jako základnu (textem funkční F7 H7, funkční "Díra 1" ±0,02, základna A F3). Kontrola kót pak u funkčního prvku chce velikost, polohu od základny a toleranci (a předepsaná tolerance musí sedět); přesnou toleranci na rozměru, který funkční není, označí ℹ jako možné přetolerování. Celý profil (obrys skici) označíte pravým tlačítkem na skicu nebo prvek ve stromu → Označit profil jako funkční (textem funkční profil "Skica 1" ±0,02). Po změně modelu se označené plochy dohledají podle geometrie (v kontrole kót Dohledat podle geometrie, textem funkční dohledat); plocha, která se posunula, zůstane „nezkontrolováno“ – označte ji znovu.

### Řez: odsazení jako u skici

Odsazení roviny řezu A–A se měří stejně jako u skici – podél normály roviny: řez XZ odsazení 57 leží v rovině Y = −57, stejně jako skica XZ odsazení 57; XY odsazení N je Z = N, YZ odsazení N je X = N. Panel řezu to ukazuje textem „Odsazení podél normály roviny jako u skici“. Rovina, která těleso mine, je chyba s rozsahem odsazení, která těleso protnou. Výkresy uložené dříve mají v odsazení souřadnici osy a staví se beze změny (označené jako „starší řez“). Starší skript, který psal souřadnici (řez XZ odsazení -57), se přečte postaru, když dnešní výklad těleso mine a starý ho protne – protokol to oznámí řádkem ⚠ s dnešním zápisem. Když se pohledy v měřítku nevejdou na list, hlásí to ⚠ přímo v protokolu příkazu.

### Razítko: šablony, pole a nepředepsané tolerance

![Výkresové prostředí: vlevo sekce Razítko se šablonou nástrojářská, poli razítka a výběrem nepředepsaných tolerancí ISO 2768 – třída přesnosti, vpravo list s nástrojářským razítkem a značkou promítání](https://www.mnastrojarna.cz/cad/docs/razitko.webp)

*Sekce Razítko: šablona, logo, pole razítka a nepředepsané tolerance vybrané třídou ISO 2768 (nebo tabulkou podle desetinných míst). Vpravo nástrojářské razítko se zákazníkem, projektem, polotovarem a značkou promítání.*

- Šablona razítka listu: ISO 7200 (výchozí), kompaktní (nižší, pro malé a další listy) a nástrojářská (všechna pole). Všechny jsou široké 180 mm, kusovník a tabulka děr nad razítkem zůstávají na místě. Šablonu nových listů nastavíte v Nastavení → Výkres; každý list jde změnit zvlášť. Pole, která šablona nemá, se vypíšou v patičce nad razítkem – nic se neztratí.
- Pole: firma (vlastník výkresu) a logo (PNG, JPEG nebo SVG – zmenší se na nejvýš 600 × 300 px; v DXF a DWG jako vyplněný obrys), název, číslo výkresu, materiál, kreslil, kontroloval, schválil, datum, revize, zákazník, projekt, polotovar, počet kusů, tepelné a povrchové zpracování, tolerance úhlů a sražení. Revize se, není-li vyplněná, vezme z tabulky revizí.
- Dlouhé texty se nezkracují: písmo se zmenší (nejprve do 2 mm) a text se zalomí do více řádků uvnitř buňky; kdyby muselo být menší než 2 mm, výkres razítko to ohlásí ⚠.
- Promítání se kreslí normalizovanou značkou (komolý kužel a kružnice podle ISO 5456-2), ne textem „ISO E“.
- Nepředepsané tolerance se nevyplňují volným textem, ale vybírají: ISO 2768 – třída přesnosti (délky a úhly f / m / c / v podle ISO 2768-1 a geometrie H / K / L podle ISO 2768-2), Tabulka podle desetinných míst (X. / X.X / X.XX / X.XXX, výchozí ±0,1 / ±0,1 / ±0,01 / ±0,005), nebo Vlastní text. Výkres dílu bez nich panel označí ⚠ a export (PDF, DXF, DWG…) to ohlásí; u sestavy se nevyžadují.
- Textem: výkres razítko šablona=nástrojářská zákazník="…" projekt="…" polotovar="plech 40×160×185" počet=4 tepelné="kalit a popustit" tvrdost="58–60 HRC" povrch="černit" drsnost="Ra 3,2" kontroloval="…" schválil="…", logo výkres razítko logo="firma.png" (soubor připojený v konzoli tlačítkem Připojit soubor…, v CLI soubor ze složky --files; logo SVG zůstane ve výkrese SVG a PDF vektorem), pojmenovaná šablona hlavičky s logem a firmou výkres hlavička uložit "Firma" výchozí (Nastavení i dokument – jde do .mcad, sdílení a skriptu; nové listy ji převezmou, v panelu Razítko výběr Šablona hlavičky a Uložit jako šablonu), výkres razítko šablona="Firma", tolerance výkres nepředepsané ISO 2768-mK nebo výkres nepředepsané desetinná ±0,1 ±0,1 ±0,01 ±0,005, zrušení výkres nepředepsané ne. výkres razítko bez polí vypíše šablonu, pole, tolerance a velikost písma každého pole.

### Vydání listu, revize modelu a zastaralé výstupy

- Revize modelu: každý model má krátkou revizi r·a1b2c3 (otisk geometrie, konfigurace a poloh komponent). List ji nese v patičce nad razítkem („Model r·…“), PDF v předmětu dokumentu a DXF v komentáři; ukazuje ji i lišta listů výkresu.
- Vydat list: v sekci Tabulka revizí tlačítko Vydat list jako rev. A (textem výkres vydat, výkres vydat B "nová díra", výkres vydat vše) zapíše písmeno revize, revizi modelu a datum. Chybí-li revize v tabulce, přidá se. Vydání je rozhodnutí člověka – export list nevydává.
- Ruční kóty po změně modelu: kóta, kterou jste zadali sami, se drží své geometrie. Zkrátí-li se hrana nebo změní průměr, kóta ji následuje – v seznamu kót je u ní ⚠ (zadáno 60, na listu 30) a kliknutím ji potvrdíte; zmizí-li geometrie úplně, kóta zůstane podle uložených bodů a je označená jako bez geometrie. Protokol to hlásí ⚠ drawing.dim-detached (textem potvrzení výkres upravit aN odsazení=…, nebo výkres smazat aN) a list v té chvíli nikdy nehlásí „bez nálezů“.
- Zastaralý list: změní-li se model po vydání (i jen číslo, materiál, název nebo druh položky dílu – údaje razítka a kusovníku; výkres a CSV kusovníku tím zastarají, STEP ne), záložka listu ukáže ⚠ rev. A a nad listem je pruh „Model se změnil po vydání rev. A“ s tlačítky Přepočítat a Vydat novou revizi B. Totéž hlásí výkres stav, stav a protokol (⚠ drawing.stale); export listu se starým písmenem po změně varuje (v přísném režimu je to chyba a soubor se nezapíše).
- Záznamy exportů: každý export (PDF, DXF, DWG, STEP …) se zapíše do dokumentu s revizí modelu a časem; po změně modelu je záznam zastaralý. Krok Zpět (Ctrl+Z) záznam nesmaže – soubor na disku existuje, k vrácenému modelu je zastaralý. Textem exporty, exporty vymazat.
- Zastaralé výstupy: v rohu 3D okna se objeví odznak ⚠ Zastaralé výstupy: N – vydané listy, exporty, uložené analýzy (kolize, stav vazeb, pohyb, měření) a kopie dílů v sestavě, které nynějšímu modelu neodpovídají, každá s příkazem, který ji opraví. Tlačítko Přepočítat vše (textem přepočítat vše) obnoví kopie dílů v sestavě, stav vazeb, kolize, pohyb a listy a vypíše, co musíte udělat sami: vydat novou revizi a znovu exportovat. Zelené ✓ dostane jen přepočet s platným výsledkem bez nálezu – nalezená kolize, nesplněné vazby nebo výpočet, který nedoběhl, jsou ⚠ s důvodem a vazby se ztracenou referencí jsou v seznamu „Zbývá udělat ručně“.

### Více výkresů jednoho dílu a export všech listů

Díl nebo sestava může mít několik samostatných výkresů (Výkres 1, Výkres 2…), každý s vlastními listy – například výrobní a montážní. Výkres → Nový výkres založí další výkres, Otevřít výkres nebo lišta listů ve výkresu mezi nimi přepíná. Číslování listů, razítko „List 1/2“ i export všech listů platí uvnitř jednoho výkresu. Textem: výkres nový "Montážní", výkres výkresy (přehled), výkres výkresy 2 (přepnutí) a výkres export pdf vše – všechny listy aktivního výkresu jako jedno vícestránkové PDF; výkres export dwg vše (stejně DXF, SVG a PNG) uloží ZIP s jedním souborem na list.

### Pás výkresu a nastavení klikem

Nad listem je pás výkresu s velkými ikonami: Pohledy (Promítnout, ISO pohled, Pomocný pohled, Výřez, Přerušení), Řezy a detaily (Řez, Poloviční řez, zalomený, natočený a částečný řez, Detail, Detail oknem) a Kóty a značky (Kóta, Drsnost, Tolerance, Základna, Svar, Stav hrany, Poznámka, Text), vedle nich formát a měřítko listu. Totéž je na telefonu, pás se posouvá prstem. Klik na pohled, kótu nebo značku otevře její nastavení – na počítači vpravo u listu, na telefonu dole.

- Promítnout: klikněte na pohled a pak vedle něj na stranu, kde má další pohled být. Vznikne podle metody promítání listu (1. nebo 3. kvadrant).
- Pohled: vlastní měřítko (napíše se k pohledu), posun tažením nebo šipkami, výřez, promítnutí do čtyř stran, odebrání z listu. ISO pohled navíc natočení obrázkem nebo Převzít natočení z 3D okna, otočení na listu po 90° i úhlem a styl jen hrany / i skryté / stínovaný.
- Řez a detail: řez jde přepnout na celý nebo poloviční, posunout rovinu a otočit z druhé strany; detail kruhem nebo oknem má vlastní měřítko. Písmena a čáry řezu vzniknou samy a uhnou kótám. Do řezu i detailu se kótuje stejně jako do ostatních pohledů, hodnota je vždy rozměr modelu.
- Tolerance se znaménky: bez tolerance, ±, horní a dolní úchylka, uložení ISO 286 nebo mezní rozměry. Znaménko se mění klikem na tlačítko + / −, takže jde +/−, +/+, −/− i 0/−. Je-li horní menší než dolní, okno to řekne a nabídne Prohodit meze. Dále teoretický rozměr v rámečku, kontrolní v oválu, pomocný v závorce, počet desetinných míst a text před a za hodnotou.
- Značky: drsnost s úběrem, bez úběru nebo libovolně, směr stop, způsob výroby a dokola; geometrické tolerance obrázkem, Ø, Ⓜ, Ⓛ a až tři základny; svar ISO 2553 s velikostí, délkou, počtem a roztečí; stav hrany ISO 13715 (− úběr, + otřep, ± ostrá). Souhrnná drsnost celého dílu je v razítku a kreslí se nad ním.
- Vazba na model: v okně kóty Ukázat v modelu označí v 3D okně hranu, ke které kóta patří, a řekne, který rozměr ji řídí. Pravým tlačítkem na hranu nebo plochu modelu, nebo na prvek v historii, Ukázat na výkrese vybere její kóty. Po změně modelu se list přepočítá a pruh Změna modelu na listu vyjmenuje kóty s jinou hodnotou, nové a zaniklé; změněné jsou na listu oranžové, dokud nekliknete Vzít na vědomí. Na výkres se to netiskne.
- Nic přes sebe: nový pohled, kóta i značka si samy najdou místo, kde nepřekrývají pohledy, kóty ani jiné značky. Když se list i tak zaplní, dole svítí ⚠ s druhem překryvu a tlačítko Uspořádat (také v pásu výkresu) vše rozestaví. Co se nevejde, dostane tlačítko s větším formátem nebo menším měřítkem. Tažením si pohled nebo značku postavíte jinam a program ji tam nechá. Textem výkres uspořádat.
- Skryté a tečné hrany po pohledech: v okně pohledu zvolte skryté hrany (podle listu, čárkovaně, vypnout) a tečné hrany zaoblení (tence, plně, vypnout). Použít na všechny pohledy nastaví totéž celému listu. Textem výkres pohled přední skryté ano, výkres pohled vše tečné ne.
- Vynesený a sklopený průřez: nástroj v pásu a dva kliky přes díl (druhý do stejného místa = rovně přes díl). Vynesený stojí vedle pohledu na čáře řezu, sklopený leží přímo v pohledu tenkou čarou. V okně změníte místo řezu i druh, tažením polohu. Textem výkres řez vynesený přední x 50, výkres řez sklopený přední x 50.
- Rozložený pohled sestavy: tlačítko Rozložený pohled v pásu výkresu sestavy. Díly se odsunou po ose montáže, spojí je osa a dostanou pozice podle kusovníku. V okně pohledu nastavíte mezery, směr, natočení a vzhled, Složená vrátí běžný pohled. Textem výkres pohled iso rozložit 100 a výkres pohled iso složit.
- Délka oblouku a zalomený poloměr: nástroj Délka oblouku v pásu a klik na oblouk. V okně kóty poloměru přepnete rovnou čáru, zalomenou čáru (střed leží daleko mimo list) nebo délku oblouku. Textem výkres kóta oblouk pohled přední střed 80 -110 a výkres kóta poloměr zalomený ….
- Srovnání více kót najednou: vyberte kóty s Ctrl nebo rámečkem (na telefonu podržte prst a táhněte). Okno nabídne Do jedné řady a Řady nad sebou se zvoleným rozestupem. Textem výkres kóty zarovnat a1 a2 a3 a výkres kóty rozestoupit a1 a2 a3 po 7.
- Kóty bez kolizí: když přidáte kótu, kterou list už vygeneroval sám, vaše ji nahradí – rozměr je na výkrese jednou. Hodnota kóty sama uhne ose, obrysu i cizímu textu; v okně kóty ji posunete polem Posun hodnoty podél čáry a tlačítko Volné místo ji zase umístí samo. Odsunete-li řadu kót přes sousední pohled, pohledy se rozestoupí, a když na to list nemá místo, program řekne proč. Textem výkres upravit a3 posun-textu=12.
- Rozmístění pohledů: nový list rozloží pohledy vyváženě po ploše papíru a počítá i s tabulkou revizí. Volbu Pohledy vyváženě po ploše listu najdete v panelu listu; bez ní stojí pohledy vlevo nahoře (list bez ISO pohledu je vystředěný vždy). Textem výkres rozmístění vyvážené a výkres rozmístění nahoře.
- Pájený spoj: v okně svaru vyberte Pájený plošný nebo Pájený šikmý, metodu podle ISO 4063 (plamenem, indukčně, v peci, naměkko) a pájku. Velikost není povinná. Textem výkres značka svar pájený metoda 912 pájka "Ag 156" pohled přední v 0 30.
- Šrafy řezu: v okně řezu, průřezu nebo detailu nastavíte úhel a rozteč šraf jen pro něj, Podle listu vrátí výchozí. Textem výkres pohled řez šrafy úhel 30 rozteč 4.
- Revizní obláček: nástroj v pásu a dva protější rohy kolem změny; trojúhelník ponese písmeno poslední revize, v okně ho změníte. Textem výkres obláček pohled přední 100 5 140 35 revize B.
- Složený rámeček geometrické tolerance: v okně tolerance Přidat řádek (až tři řádky). Řádek má buď společnou značku s řádkem nad ním, nebo vlastní. Textem výkres značka tolerance poloha Ø0,2 A B / Ø0,05 A na Ø10.
- Vlastní razítko firmy: v panelu Razítko otevřete Vzhled razítka…. Kliknete na políčko a vpravo zvolíte, co ukazuje: údaj z výkresu, vlastní text, vlastní údaj (třeba číslo zakázky), logo nebo obrázek; k tomu písmo, barvy a rámečky po stranách. Hranice políček táhnete myší, na telefonu úchytem v pravítku; políčka jdou sloučit, rozdělit, řádky a sloupce přidat i ubrat a Zpět vrátí každý krok. Začít můžete z vestavěného nebo prázdného razítka. Pod názvem ho uložíte jako firemní šablonu, zvolíte jako výchozí pro nové listy, nebo uložíte do souboru pro kolegy. Totéž razítko mají 2D výkresy (panel Vzhled stránky), legenda bezvýkresové dokumentace a soubory PDF, SVG, DXF a DWG. Když v razítku chybí údaj, který čeká ISO 7200, okno to napíše, výkres ale vydáte i tak. Textem výkres vzhled-razítka začít prázdné šířka=170 výška=52 sloupců=5 řádků=5, výkres vzhled-razítka políčko B2 údaj=číslo písmo=5 tučně=ano, výkres vzhled-razítka sloučit A1:B2, výkres vzhled-razítka vývoz; ve 2D 2d rozvržení razítko "Firma".
- Vzhled kót a firemní styl: tlačítko Vzhled kót v pásu výkresu nastaví velikost písma, zakončení (šipka plná, otevřená, čárka, tečka), vynášecí čáry, tloušťku, desetinná místa a oddělovač; náhled i list se mění hned. Pod názvem ho uložíte jako firemní styl, zvolíte jako výchozí pro nové listy, nebo uložíte do souboru a u kolegy načtete. Textem výkres styl kót písmo 5 šipka čárka místa 2 nuly ano, výkres styl kót uložit "Firma" výchozí, výkres styl kót export, výkres styl kót import "firma.kotstyl.json".
- Textem: výkres pohled přední měřítko 1:5, výkres pohled horní výřez 0 -40 50 0, výkres pohled promítnout přední vpravo, výkres pohled iso směr přední-levý-horní otočit 90 styl stínovaný měřítko 1:2, výkres pohled řez otočit, výkres detail přední v 45 10 okno 30 20 měřítko 2:1, výkres upravit a3 druh=teoretický místa=2, výkres značka svar koutový a5 pohled přední v 0 30, výkres značka hrana -0,3 pohled přední v 80 50, výkres změny, výkres ukázat a3, výkres najít "Díra 1".

### Pomocný pohled, zalomený a částečný řez, přerušený pohled, uložení ISO 286, revize

Pomocné pohledy, řezy lomenou čarou, přerušení, uložení a revize. Nástroje jsou v pásu výkresu, vložené pohledy vypisuje sekce „Pomocné pohledy a řezy“. Pomocný pohled vytvoříte kliknutím na hranu šikmé plochy v kterémkoli pohledu a pak kliknutím na místo na listu (Enter = zarovnaně s rodičovským pohledem). Vznikne „POHLED B“ promítnutý kolmo na plochu, takže plochu ukáže ve skutečném tvaru, a v rodičovském pohledu se nakreslí šipka s písmenem (metoda šipky ISO 128-30). Pohled lze přepnout na „podél hrany“ nebo „otočit“. Zalomený řez vznikne zadáním bodů čáry řezu v pohledu; úseky se přichytí vodorovně nebo svisle a Enter řez dokončí. Řez „ŘEZ C–C“ ukazuje šrafované řezné plochy ve všech rovnoběžných úsecích; skoky čáry řezu se v řezu nekreslí a v rodiči je čára řezu se silnými konci a zlomy, šipkami a písmeny. Natočený řez se zadává třemi body: konec hlavního ramena, vrchol (osa otočení) a konec šikmého ramena. Šikmé rameno se otočí do roviny hlavního, například u přírub s roztečí děr. Částečný řez je oblast v pohledu, ve které se materiál odebere od přední strany do zadané hloubky; řezná plocha se šrafuje a hranice se kreslí tenkou čarou od ruky (volitelně hladkou křivkou). Přerušení zkrátí dlouhý díl: dvěma kliky určíte vynechanou část, části se přisunou na mezeru 8 mm a kreslí se čáry přerušení (cikcak nebo vlnovka). Přerušení platí i v pohledech ve stejné promítací čáře a kóty přes přerušení ukazují skutečnou délku. U každé kóty a popisu díry je tlačítko „ISO“ pro výběr uložení ISO 286: díra nebo hřídel, základní úchylka A…ZC / a…zc, stupeň IT1…IT18 a doporučená uložení, s náhledem úchylek a vůle nebo přesahu (rozměry do 500 mm). Na listu se za značkou zobrazí úchylky „Ø40H7 (+0,025/0)“, mezní rozměry nebo jen značka; volíte to pro celý list nebo pro jednu kótu. „Tabulka uložení“ vypíše všechny kóty s polem tolerance s úchylkami a mezními rozměry. U kóty lze v seznamu vybrat revizi: vedle kóty se nakreslí trojúhelník s písmenem revize a pro každou revizi lze trojúhelníky skrýt. Volba „Zóny listu“ doplní na okraj rámu síť zón ISO 5457 a tabulka revizí dostane sloupec Zóna s polohou změn. Vše se exportuje do PDF, DWG, DXF, SVG i PNG a jde zadat i textem: „výkres pohled pomocný přední hrana …“, „výkres řez zalomený|natočený|částečný …“, „výkres přerušení přední x od 50 do 250“, „výkres uložení Ø40 H7“, „výkres uložení tabulka ano“, „výkres revize značka B na Ø40“, „výkres zóny ano“. Přehled vypíše „výkres stav“.

## 14. 2D CAD – 2D výkres (DWG / DXF)

Samostatný druh dokumentu 2D výkres: kreslíte v rovině jako v AutoCADu nebo DraftSightu – příkazovým řádkem i myší, s hladinami, typy čar, uchopením, kótami, šrafami, bloky a rozvrženími pro tisk. Otevře a uloží DWG i DXF, takže výkres od zákazníka upravíte a pošlete zpět bez dalšího programu.

### Kdy 2D výkres, kdy skica a kdy výkres z modelu

| Potřebuji | Použiji |
| --- | --- |
| Profil pro vysunutí, rotaci nebo tažení 3D dílu | Skica (kapitola 5) – má vazby, řídicí kóty a řešič |
| Výrobní výkres 3D dílu nebo sestavy | Výkres z modelu (kapitola 13) – pohledy a řezy se promítají samy a sledují změny modelu |
| Upravit nebo dokreslit DWG / DXF, nakreslit schéma, rozmístění, přípravek nebo výpalek bez 3D modelu | 2D výkres (tato kapitola) – čáry kreslíte sami; přesnost dává zadání souřadnic a uchopení, vazby ani řešič tu nejsou |

### Založení a otevření

- Nový 2D výkres je na úvodní obrazovce a v nabídce Soubor. Výkres se otevře ve vlastní záložce (ikona lomené čáry), ukládá se jako projekt .mcad (Ctrl+S), má Zpět / Znovu (jeden příkaz = jeden krok) a jde sdílet odkazem.
- Soubor DWG nebo DXF otevřený přes Ctrl+O, tlačítkem Otevřít nebo přetažením do okna se načte jako 2D výkres v nové záložce – s hladinami, bloky, kótami i rozvrženími. Velký soubor se čte na pozadí s průběhem a tlačítkem Zrušit.
- Hláška po otevření řekne velikost výkresu a co se nenačetlo; počty entit, hladin, bloků a rozvržení a co se převedlo jinak, je pod Podrobnosti. Je v ní i tlačítko Otevřít jako 3D skicu – pro případ, že jste z výkresu chtěli obrys pro 3D díl. Do už otevřené skici se DXF vkládá přes Skica → Nástroje → Import DXF….
- Vložit výkres (karta Výstup, skupina DWG / DXF) přidá obsah jiného DWG / DXF do otevřeného výkresu: chybějící hladiny, styly a bloky se doplní, jiné jednotky se převedou měřítkem a vložené objekty zůstanou vybrané, abyste je mohli hned posunout. Ctrl+Z vrátí celé vložení jedním krokem.

### Obrazovka 2D výkresu

![2D výkres příruby v Mnástrojárna CAD: pás karet Kreslení, plátno s okótovaným a šrafovaným obrysem, panel Hladiny, příkazový řádek a stavový řádek s přepínači](https://www.mnastrojarna.cz/cad/docs/2d-vykres.webp)

*2D výkres: pás karet, plátno s kótami, osami a šrafou, vpravo panel Hladiny, dole příkazový řádek a stavový řádek s přepínači MŘÍŽKA, KROK, ORTHO, POLÁRNÍ, UCHOP a TLOUŠŤKY.*

- Pás karet má osm karet: Výkres (nejčastější práce pohromadě: zobrazit, změřit, kóty, kreslit, upravit, měřítko, vrstvy, výstup), Kreslení (úsečka, křivka, kružnice, oblouk, obdélník, mnohoúhelník, elipsa, spline, přímka, polopřímka, bod, text, dotazy), Úpravy, Hladiny, Poznámky (texty, kóty, odkazy, šrafy, styly), Bloky, Rozvržení a Výstup (uložení, sdílení, DWG / DXF, tisk). Každé tlačítko má mikronávod (kapitola 3).
- Příkazový řádek dole: stačí začít psát kdekoli nad plátnem. Název příkazu lze napsat česky, anglicky, německy nebo zkratkou AutoCADu (L, C, PL, REC, TR…); při psaní se nabízí doplnění (Tab). Enter nebo mezerník potvrdí, Esc zruší, prázdný Enter zopakuje poslední příkaz, šipky nahoru / dolů vracejí předchozí zadání a F2 rozbalí historii. Volby příkazu ve výzvě (Uzavřít, Zpět, Průměr…) jdou napsat i kliknout.
- Stavový řádek: přepínače MŘÍŽKA (F7), KROK (F9), ORTHO (F8), POLÁRNÍ (F10, přírůstek 5–90°), UCHOP (F3, s nabídkou režimů uchopení) a TLOUŠŤKY, tmavé / světlé pozadí, počet entit a výběru, jednotky. Vlevo jsou záložky Model a jednotlivá rozvržení.
- Panely vpravo: Vlastnosti (hladina, barva, typ a tloušťka čáry, měřítko typu čáry, geometrie vybraných objektů – hodnoty se dají přepsat) a Hladiny; další panely otevírají karty Poznámky (styly), Bloky, Rozvržení (Stránka) a Výstup (Tisk, DWG / DXF).
- Myš: kolečko přibližuje k místu pod kurzorem, tažení prostředním tlačítkem posouvá, poklepání prostředním tlačítkem zobrazí celý výkres. Klik vybere objekt, tažení zleva doprava vybere jen objekty celé uvnitř okna (modré), zprava doleva vše, čeho se okno dotkne (křížení, zelené čárkované); u okna se ukazuje počet objektů. Okno lze začít i na čáře, takže funguje i v hustém výkresu (tažení z úchopu vybrané entity dál úchop přesouvá). Bez klávesy výběr nahradí, Ctrl / Shift přidá (klik entitu přepne), Ctrl+Shift nebo Alt odebere, Ctrl+A vybere vše, Esc zruší jen rozpracované okno. Ve výzvě „Vyberte objekty“ (SMAZAT, POSUN, KOPIE…) se okna sčítají a volby Okno / Křížení (o / k) zadají rohy dvěma kliky; textem 2d vyber o 0,0 100,50. Pravé tlačítko otevře nabídku (Potvrdit, Zrušit, Opakovat poslední příkaz, Smazat, Vlastnosti, Zoom – rozsah). Na dotykovém displeji jeden prst posouvá, klepnutí kliká a dva prsty přibližují.
- Úchopy: vybraný objekt ukáže úchopy. Tažením úchopu ho protáhnete (s uchopením a ORTHO); klik na úchop spustí úpravu úchopem, kde mezerník přepíná Protáhnout → Posun → Otočit → Měřítko → Zrcadlit.

### Rychle s výkresem od zákazníka

Otevřete DWG nebo DXF a zůstaňte na kartě Výkres. Každé tlačítko řekne nahoře nad výkresem, na co máte kliknout. Hotovo nebo Esc nástroj ukončí.

| Potřebuji | Kliknu | Textem |
| --- | --- | --- |
| Prohlédnout výkres bez kolečka | vpravo dole +, −, celý výkres, lupa oknem, posun (na telefonu i dvěma prsty) | 2d zoom rozsah · 2d zoom okno 0,0 50,50 |
| Zjistit rozměr nebo průměr | Změřit a čára, kružnice, nebo dva body. Druhá rovnoběžná čára ukáže rozteč, vedle jsou Úhel a Plocha | 2d změřit e3 · 2d změřit 0,0 120,0 · 2d změřit plocha 60,40 |
| Okótovat | Kóta (nebo Udělat kótu přímo u změřené míry): čára, kružnice nebo dva body a pak místo pro číslo. Kótuje se dál, dokud nedáte Hotovo | 2d kóta e3 60,-15 |
| Opravit měřítko, když kóty nesedí | Opravit měřítko, kóta nebo čára se známou mírou, napsat skutečnou míru, zkontrolovat náhled, Opravit | 2d opravit-měřítko e5 120 |
| Opravit výkres stažený jen v jedné ose | totéž a v okně Jen X nebo Jen Y | 2d opravit-měřítko 0,0 60,0 jen-x 120 · 2d opravit-měřítko poměr 2 1 |
| PDF, PNG, SVG | červené PDF vpravo nahoře, zkontrolovat náhled, Uložit | 2d navrhni-list · 2d tisk model pdf A4 na-šířku měřítko 1:2 mono |
| Z výkresu 3D díl | Skica do 3D, vybrat pohled a Vysunout (tloušťka), Rotovat nebo Jen skicu, zkontrolovat náhled, potvrdit | 2d použít-jako-skicu vysunout 12 · 2d použít-jako-skicu rotovat x |
| DWG na DXF, DXF na DWG, starší verze | Soubor → Převést soubory, formát, verze, Převést, Uložit. Lze přidat víc souborů najednou | 2d ověřit-převod dwg R2010 · 2d export dwg verze R2010 |

- Měřítko: míra se píše s čárkou, tečkou i jako výraz (4,72*25,4). Program pozná obvyklé příčiny (palce, centimetry, 1:2) a nabídne přesný násobek. Když čísla kót ve výkresu nesedí s čarami, nabídne opravu sám. Volba Jen čísla kót nechá čáry být a změní jen to, co kóty ukazují. Jen vybrané opraví jeden pohled nebo detail. Celá oprava je jeden krok Zpět.
- Různě v ose X a Y: z kružnic a oblouků se stanou elipsy, pokud nebyly už stažené; okno to řekne před potvrzením. Když se tím stažené elipsy narovnají, vzniknou z nich zase kružnice.
- Ručně psané kóty (číslo přepsané textem) výkres nehlídá. Okno je vypíše a na přání je vrátí na skutečnou míru.
- PDF navrhne papír A4 až A0 a normalizované měřítko, do kterého se výkres vejde; podle nakresleného rámečku pozná i formát. Tisknout jde celý výkres, část vybraná dvěma rohy, nebo list uložený v DWG. Čáry i texty jsou vektorové.
- Výkres jako skica do 3D: program sám vynechá rámeček s razítkem, kóty, texty, šrafy, osy a na přání nechá i čárkované hrany. Když je na výkresu víc pohledů, každý je zvlášť a vybíráte ten, ze kterého má být díl. Drobné mezery mezi čarami spojí (výchozí 0,05 mm). V náhledu je uzavřený obrys černý, neuzavřený červený; neuzavřený vysunout nejde, ale skicu vložíte a dokreslíte. Díra uvnitř obrysu je rovnou dírou v dílu. Volba do otevřeného dílu přidá materiál nebo ho odebere (2d použít-jako-skicu pohled 2 rovina XZ vysunout 5 odebrat do "Deska").
- Převod se kontroluje: hotový soubor se hned přečte zpět a porovnají se počty objektů, vrstvy, texty a rozměr výkresu. Co zvolený formát neunese (například R12 bez listů a elips), uvidíte před uložením. DWG zapisuje program ve verzích 2000 až 2018; R12 a R14 jen jako DXF.

### Všechno z dílny na jeden klik

Nejčastější tlačítka jsou i na kartě Výkres. Totéž jde z příkazového řádku a pro agenty se slovem 2d na začátku.

| Potřebuji | Kliknu | Textem |
| --- | --- | --- |
| Díra s osami, závit, imbus | karta Kreslení, Díra: napsat 9, 9/15, M8 nebo M8-imbus a klikat na středy | 2d díra M8 15,15 105,65 |
| Víc děr najednou | Díry na kružnici, Díry v mřížce | 2d díry-na-kružnici 60,40 100 6 M8 · 2d díry-v-mřížce 15,15 2 2 90 50 9 |
| Drážka | Drážka: šířka a dva středy | 2d drážka 10 20,40 60,40 |
| Tečna, kolmice, přerušení, tečka, zakrytí | karta Kreslení, skupina Pomocné: Tečna, Kolmice, Čára přerušení, Plný kroužek, Zakrýt místo | 2d tečna e1@10,10 e2@50,10 · 2d kolmice 60,40 e3 · 2d čára-přerušení 40,-5 40,85 · 2d plný-kroužek 0 4 10,10 · 2d zakrýt 10,10 40,25 |
| Obkreslit výkres z papíru | Podložit fotku (JPG, PNG), pak Opravit měřítko podle jedné známé míry a obkreslit | 2d podložit-obrázek "foto.jpg" <base64 JPEG> 0,0 šířka 210 |
| Kopírovat i do jiného výkresu | Kopírovat, Vyjmout, Vložit nebo Ctrl+C, Ctrl+X, Ctrl+V | 2d kopírovat-do-schránky e3 e5 · 2d vyjmout e3 · 2d vložit-ze-schránky 200,0 |
| Vybrat všechny stejné díry | karta Úpravy: Vybrat podobné, Vybrat podle míry, Obrátit výběr | 2d vybrat-podobné e4 · 2d vybrat-podle průměr 8..10 · 2d obrátit-výběr |
| Spočítat díry a díly | Spočítat (výběr nebo celý výkres) | 2d spočítat |
| Držet prvky pohromadě | Seskupit, Zrušit skupinu | 2d seskupit e3 e4 · 2d zrušit-skupinu e3 |
| Vidět jen obrys, uklidit vrstvy | Nechat jen vrstvu, Vrstvy zpět, na kartě Hladiny Na jinou vrstvu, Sloučit vrstvu, Smazat vrstvu | 2d nechat-vrstvu e3 · 2d vrstvy-zpět · 2d na-vrstvu e3 OSY · 2d sloučit-vrstvu e3 OBRYS · 2d smazat-vrstvu e3 |
| Okótovat celý díl najednou | Okótovat vše | 2d rychlé-kóty |
| Tolerance: ±, +/−, +/+, −/−, 0/−, H7, meze | Tolerance kóty (nebo dvojklik na kótu), v okně vybrat způsob a znaménka | 2d tolerance-kóty e5 "-0,1 -0,3" · 2d tolerance-kóty e5 H7 · 2d tolerance-kóty e5 meze 25,2 24,9 · 2d tolerance-kóty e5 vypsat · 2d tolerance-kóty e5 bez |
| Srovnat kóty nad sebou | Srovnat kóty, první zůstane | 2d srovnat-kóty e5 e6 e7 |
| Tabulka, i z Excelu | Tabulka: vyplnit nebo vložit Ctrl+V, umístit; poklepáním se otevře znovu | 2d tabulka "Poz;Název\|1;Deska" 150,80 · 2d upravit-tabulku e5 "Poz;Název\|1;Víko" |
| Technické podmínky, kontrolní tabulka měr | Tabulka, nahoře vybrat druh; číslování, číslo výkresu a revizi doplní program | 2d podmínky "Vyvážit G2,5;protokol" 20,280 · 2d kontrolní-tabulka "Ø20 h6;mikrometr" 230,280 |
| Čísla pozic a kusovník | Pozice, pak Kusovník | 2d pozice 1 60,40 90,70 · 2d kusovník 150,80 |
| Značka svaru ISO 2553 | Svar: druh, velikost, místo, značka | 2d svar koutový a5 60,40 90,70 kolem |
| Změnit text všude | Najít a nahradit, Výška textů | 2d najít "M8" "M10" · 2d výška-textů vše 5 |
| Šroub, matice, podložka, ložisko | karta Bloky, Díl z normy | 2d normálie šroub M8x30 bok 60,40 |
| Co je v nové revizi jinak | otevřít obě, Porovnat výkresy na kartě Výstup | 2d porovnat "deska stará" |
| Hmotnost plechu | karta Výstup nebo Výkres, Hmotnost plechu: tloušťka, materiál, klik dovnitř obrysu (další kliknutí kusy sečte) | 2d hmotnost 10 ocel 60,40 · 2d hmotnost 5 1.4301 60,40 200,40 |
| Trubka, profil, stěna | karta Kreslení, Dvojitá čára: vzdálenost a body osy | 2d dvojitá-čára 20 0,0 100,0 100,60 · 2d dvojitá-čára 20 s-osou 0,0 100,0 100,60 uzavřít |
| Kóty se kříží | karta Poznámky, Přerušit kótu | 2d přerušit-kótu e5 · 2d přerušit-kótu e5 prvek e2 · 2d přerušit-kótu e5 zrušit-přerušení |
| Vracet se k detailu | Uložené pohledy: uložit, co je vidět, pak jen vybrat název | 2d pohledy uložit "Detail A" 0,0 40,30 · 2d pohledy "Detail A" · 2d pohledy smazat "Detail A" |
| Jiné vrstvy pro výrobu a pro zákazníka | karta Hladiny, Stavy vrstev | 2d stavy-vrstev uložit Výroba · 2d stavy-vrstev Výroba |
| DWG hlásí chybějící připojené výkresy (XREF) | karta Bloky, Připojené výkresy, vybrat chybějící soubory | 2d připojené-výkresy · 2d připojené-výkresy "motor.dwg" |
| Mám jen PDF z CADu | karta Výstup nebo Soubor, PDF jako čáry, pak případně Opravit měřítko | 2d pdf-jako-čáry "deska.pdf" |
| Tisknout podle tabulky CTB | karta Výstup, Tabulka tisku, v okně PDF Podle tabulky | 2d tabulka-tisku "dilna.ctb" · 2d tisk model pdf ctb |
| Vrátit pohled, změnit pozadí | Předchozí pohled, Tmavé pozadí / Světlé pozadí | 2d zoom zpět · 2d režimy pozadí světlé |

- Hladina podle obrysu: díra, drážka, kružnice, obdélník a mnohoúhelník nakreslené dovnitř obrysu převezmou jeho hladinu, a tím i tloušťku a barvu, dokud si aktuální hladinu sami nevyberete.
- Hmotnost plechu odečte otvory a bere druh i označení materiálu (S235, 1.4301, EN AW-6082). Osy a kóty jako hranice nebere.
- Přerušené kóty drží mezeru i po posunutí kóty nebo toho, co ji kříží. Do DWG a DXF jdou i s mezerou; AutoCAD ji po úpravě kóty zacelí.
- Připojený výkres se dosadí podle názvu souboru; hladiny z něj mají před názvem jeho jméno (motor$0$OBRYS), takže jdou vypnout zvlášť. Při uložení do DWG nebo DXF je obsah uvnitř. Co nedoplníte, zůstane odkazem.
- PDF jako čáry je jen pro PDF uložené z programu. Obrys, tenké čáry, osy, skryté čáry a texty jsou na vlastních vrstvách, rozměry jako na papíru. Křivky písma převedené na čáry zůstanou čarami.
- Tabulka tisku CTB určí tloušťku, barvu a zesvětlení podle barvy prvku v PDF, PNG a SVG. Vzory výplní a zakončení čar z ní se nepoužijí, tabulky pojmenovaných stylů (STB) se nečtou.
- Uložené pohledy se ukládají i do DWG a DXF, stavy vrstev a tabulka tisku jen do projektu MCAD.
- Porovnání revizí udělá nový výkres: shodné šedě, odebrané červeně, přidané zeleně. Porovnává tvary a texty, ne vrstvy a barvy.
- Tolerance se do DWG a DXF ukládají jako skutečná tolerance kóty, ne jako přepsaný text. U H7 program vypíše úchylky podle ISO 286.
- Skupiny a znovuotevření tabulky umí jen MCAD. V DWG a DXF je tabulka blok z čar a textů, který uvidí každý program; skupina se nepřenáší.
- Podložená fotka zůstává v projektu a v PDF. DWG ani DXF obrázek uvnitř souboru neumí, program to před uložením řekne.
- Zakryté místo je v DWG a DXF bílá plocha, čáry pod ní zůstávají.

### První výkres za pět minut

1. Nový 2D výkres (úvodní obrazovka). Jednotky jsou milimetry, kreslí se vždy ve skutečné velikosti 1:1.
2. Hladiny: karta Hladiny → Správce hladin → Nová: OBRYS (tloušťka 0,5), OSY (červená, typ čáry CENTER, tloušťka 0,25) a KÓTY. Totéž na příkazovém řádku: hladina nová OSY barva 1 typčáry CENTER tloušťka 0.25. Hladinu OBRYS nastavte jako aktuální.
3. Obrys: napište obdélník (nebo REC) a Enter, první roh 0,0, druhý roh @100,50 – deska 100 × 50 mm.
4. Díra: kružnice (C), střed 50,25, volba Průměr a 20.
5. Osy: přepněte aktuální hladinu na OSY, karta Poznámky → Značka středu, klikněte na kružnici a potvrďte Enter – vznikne křížek s osami.
6. Kóty: aktuální hladina KÓTY, karta Poznámky → skupina Kóty → Lineární: klikněte na dva rohy desky (uchopení Koncový bod) a pak na místo kótovací čáry. Průměr: klikněte na kružnici a umístěte kótu. Hodnoty se měří samy; toleranci doplníte poklepáním na kótu (<> H7 – <> je naměřená hodnota).
7. List: karta Rozvržení → Nové rozvržení → A4. Vznikne list s rámečkem a razítkem a výřez v měřítku, do kterého se výkres vejde. Název, číslo výkresu a materiál vyplňte v panelu Stránka (Vzhled stránky).
8. Tisk a předání: Ctrl+P otevře tisk s náhledem → Tisk PDF. Pro zákazníka nebo CAM: karta Výstup → Uložit jako… → DWG nebo DXF ve zvolené verzi.

### Souřadnice a přesné zadání

| Zápis | Význam |
| --- | --- |
| 100,50 | absolutní bod X, Y (desetinná tečka, čárka odděluje X a Y); #100,50 totéž vždy absolutně |
| @30,0 | relativně: 30 mm ve směru X od posledního bodu; samotné @ = poslední bod |
| @50<45 | relativně polárně: délka 50 pod úhlem 45° od posledního bodu |
| 50<45 | polárně od počátku 0,0 |
| 25 (jen číslo) | vzdálenost od posledního bodu ve směru, kterým míří kurzor – s ORTHO nebo polárním trasováním přesně vodorovně, svisle nebo pod nastaveným úhlem |
| 100/3, 2*25 | místo čísla lze napsat výraz |

ORTHO (F8) drží kreslení vodorovně a svisle, polární trasování (F10) přichytává směr po zvoleném přírůstku (5°, 10°, 15°, 22,5°, 30°, 45°, 90°), KROK (F9) přichytává k mřížce.

### Uchopení objektů

Uchopení (F3) přichytí kurzor k přesnému bodu existující geometrie a ukáže u něj značku. Režimů je deset: Koncový bod, Polovina, Střed, Kvadrant, Průsečík, Kolmo, Tečně, Nejbližší, Uzel (bod) a Bod vložení (blok, text). Režimy Tečně a Nejbližší jsou ve výchozím stavu vypnuté; zapnete je v nabídce u přepínače UCHOP.

### Hladiny, typy čar, tloušťky a barvy

- Správce hladin (LA): nová hladina, přejmenování, barva, typ čáry, tloušťka, popis a stavy Zapnutá (vypnutá se nekreslí ani netiskne), Zmrazená (nekreslí se, nevybírá a nepočítá do rozsahu – u velkých výkresů zrychlí práci), Zamčená (je vidět, ale nejde upravit ani smazat) a Tisknout. Smazáním hladiny se její objekty přesunou na aktuální hladinu.
- Tlačítka na kartě Hladiny pracují s hladinou vybraného objektu: nastavit jako aktuální, vypnout, zmrazit, zamknout; Zapnout a rozmrazit vše a Odemknout vše vrátí výchozí stav.
- Typy čar se načítají z knihovny (CENTER, HIDDEN, DASHED, PHANTOM a další, i varianty s polovičním a dvojnásobným měřítkem). Délku čárek řídí globální měřítko čar (měřítkočar 0.5) a měřítko typu čáry u objektu.
- Tloušťky čar se na obrazovce zobrazí přepínačem TLOUŠŤKY; tisk a PDF je používají vždy.
- Barva objektu je číslo ACI (1 = červená, 7 = černá / bílá…) nebo pravá barva; výchozí DleHladiny přebírá barvu, typ i tloušťku z hladiny, DleBloku z vložení bloku.
- Přenést vlastnosti (MA) zkopíruje hladinu, barvu, typ čáry a tloušťku ze zdrojového objektu na další.

### Kreslení a úpravy

| Skupina | Příkazy (zkratka) |
| --- | --- |
| Kreslení | čára (L) · křivka – úseky a oblouky jako jedna entita, i se šířkou (PL) · kružnice – střed a poloměr / průměr, 2 body, 3 body, tečna-tečna-poloměr (C) · oblouk (A) · obdélník se zaoblením nebo zkosením rohů (REC) · mnohoúhelník vepsaný / opsaný (POL) · elipsa a eliptický oblouk (EL) · spline proložením bodů nebo řídicími body (SPL) · přímka (XL) · polopřímka · bod (PO) |
| Posun a kopie | posun (M) · kopie, i více cílů a v řadě (CO) · otočit (RO) · změnit-měřítko (SC) · zrcadlit (MI) · protáhnout křížícím oknem (S) · zarovnat-objekty (AL) |
| Tvar | ekvidistanta (O) · oříznout (TR) · prodloužit (EX) · zaoblit (F) · zkosit (CHA) · přerušit (BR) a přerušit-v-bodě · spojit (J) · rozložit (X) · prodloužení o délku, procenta nebo na celkovou délku (LEN) · upravit-křivku (PE) · upravit-spline (SPE) · obrátit · rozdělit na N dílů (DIV) · rozměřit po délce (ME) |
| Pole a pořádek | pole obdélníkové, polární a po dráze (AR) · přenést-vlastnosti (MA) · pořadí kreslení (DR) · odstranit-duplicity · smazat (E, klávesa Delete) |
| Dotazy | vzdálenost (DI) · plocha a obvod (AA) · souřadnice bodu (ID) · výpis vlastností (LI) · stav · nápověda (?) |

- Oříznout / Prodloužit pracují v rychlém režimu: řeznými hranami jsou všechny objekty, klikáte rovnou na části, které mají zmizet; Shift při kliknutí dělá opačnou operaci (u ořezu prodlouží, u prodloužení ořízne).
- Zaoblit / Zkosit: poloměr nebo vzdálenosti se zadají volbou před výběrem; volba Křivka zaoblí všechny vrcholy křivky najednou; Shift u druhého objektu spojí objekty do ostrého rohu.
- Objekty na zamčených hladinách příkazy přeskočí a ohlásí to. Každý příkaz je jeden krok Zpět.

### Texty, kóty, šrafy a značky

- Text jednořádkový (DT) a odstavcový text (MT) s editorem přímo na místě: zalamování do šířky rámečku, více řádků, tučně, barvy, zlomky a značky Ø, ° a ±. Textové styly určují písmo, výšku a sklon. Poklepání na text, kótu nebo odkaz otevře úpravu obsahu.
- Kóty: chytrá kóta podle objektu (úsečka → délka, kružnice → Ø, oblouk → R), lineární (DLI), zarovnaná (DAL), úhlová (DAN), poloměr (DRA, i zalomená pro velké poloměry), průměr (DDI), délka oblouku (DAR), souřadnicová (DOR), základnicová (DBA) a řetězová (DCO); značka středu s osami. Kóty drží své definiční body – po úpravě úchopem se hodnota přepočítá.
- Kótovací styly (D): výchozí styl ISO-25 (text 2,5 mm, šipky 2,5 mm, desetinná čárka). V panelu stylů nastavíte text, šipky, tolerance a měřítko, styl jde přepsat i jen u jedné kóty. Text kóty se doplňuje zápisem <> H7.
- Multiodkaz se šipkou, zalomením a textem (MLD), Tolerance tvaru a polohy – rámeček podle ISO 1101 (TOL), Drsnost povrchu – značka podle ISO 1302 (s úběrem, bez úběru, základní) a Revizní obláček.
- Šrafa (H): klik dovnitř uzavřené oblasti najde hranici i z více čar a vynechá ostrovy (díry). Vzory ANSI31–ANSI38, ISO a další, plná výplň, vlastní rovnoběžné čáry nebo barevný přechod; měřítko a úhel vzoru se dají změnit i dodatečně (HE).
- Měřítko poznámek: anotativní texty, kóty a odkazy mají na papíře stálou velikost – v modelu se zvětší podle zvoleného měřítka (při 1:50 padesátkrát) a výřez rozvržení je kreslí ve svém měřítku.

### Bloky a atributy

- Vytvořit blok (B) udělá z vybraných objektů pojmenovaný blok s bodem vložení; Vložit blok (I) ho umístí s měřítkem X / Y a natočením (záporné měřítko zrcadlí). Blok se stejným názvem se předefinuje a změní se všechna jeho vložení.
- Upravit blok (BE) otevře definici bloku: kreslíte a upravujete přímo jeho obsah, pruh ve stavovém řádku nabízí Uložit / Zahodit. Poklepání na vložený blok bez atributů dělá totéž.
- Atributy jsou proměnné texty bloku (značka, výzva, výchozí hodnota) – typicky číslo pozice nebo popisové pole. Vyplní se při vložení, později se mění v panelu Atributy (poklepání na blok) a Atributy do CSV je vypíše do tabulky pro Excel.
- Uložit blok jako soubor (W) zapíše blok, výběr nebo celý výkres jako samostatný DXF, DWG nebo .mcad. Vyčistit (PU) odstraní nepoužité bloky, hladiny, typy čar a styly.

### Měřítka, rozvržení, výřezy a tisk

V modelu se kreslí vždy 1:1 v jednotkách výkresu. Měřítko se volí až na papíře: rozvržení je list A4–A0 s rámečkem podle ISO 5457 a razítkem podle ISO 7200 a výřez je okno z listu do modelu v přesném měřítku (1:1, 1:2, 1:5, 2:1… nebo vlastní). Rozměr na papíře = rozměr v modelu × měřítko výřezu.

- Nové rozvržení založí list zvoleného formátu (A4 na výšku, ostatní na šířku) s výřezem v měřítku, do kterého se model vejde. Mezi modelem a listy přepínají záložky ve stavovém řádku.
- Panel Stránka (Vzhled stránky): formát a orientace listu, styl tisku, výřezy (měřítko, zámek, hladiny) a pole razítka. Pole Měřítko v razítku se přepisuje podle výřezu.
- Výřezy: obdélník dvěma rohy, celá kreslicí plocha, dva / tři / čtyři výřezy najednou, mnohoúhelník nebo podle objektu. U zamčeného výřezu nejde měřítko ani pohled omylem změnit; ve výřezu lze zmrazit hladiny jen pro něj (v ostatních výřezech a v modelu zůstanou vidět).
- Poklepáním do výřezu pracujete v modelu přes výřez – list kolem zůstane vidět; poklepáním mimo výřez se vrátíte na papír.
- Tisk / PDF (Ctrl+P) s náhledem: co tisknout (rozvržení nebo model), papír, měřítko, styl Černobíle / Odstíny šedi / Barevně a tisk tlouštěk čar. PDF je vektorové, list vychází 1:1 a tloušťky čar v milimetrech. Dále PDF všech rozvržení (jeden vícestránkový soubor), Obrázek PNG (výchozí 150 DPI) a Vektor SVG.

### DWG a DXF – import a export

Bez okna programu (příkazová řádka, agent přes MCP): mcad run skript.txt --open vykres.dwg, nebo ve skriptu otevřít "vykres.dwg" ze složky --files. DWG i DXF se otevřou jako 2D výkres. Obrys do dílu: otevřít "obrys.dxf" jako skicu, do otevřené skici skica import "obrys.dxf".

| Formát | Čtení | Zápis | Poznámka |
| --- | --- | --- | --- |
| DWG | R2000–R2018 | R2000, R2004, R2007, R2010, R2013, R2018 | bloky, kóty s geometrií, šrafy, rozvržení; otevře AutoCAD, ZWCAD, BricsCAD, DraftSight |
| DXF | R12–R2018, textový i binární | R2000–R2018 (i binární) | zachová všechny druhy entit, tabulky, bloky a rozvržení |
| DXF R12 | ano | ano (jen textový) | pro CAM a starší programy: elipsy a spline jako lomené křivky (odchylka do 0,005 mm), odstavcový text jako jednořádkový, šrafy rozložené na čáry, bez rozvržení; názvy velkými písmeny bez diakritiky |

- Co se přenáší: hladiny (barva, typ čáry, tloušťka, stavy, popis), typy čar, textové a kótovací styly, bloky s atributy, rozvržení s papírem a výřezy, body, úsečky, přímky, polopřímky, křivky, kružnice, oblouky, elipsy, spline, texty, kóty všech druhů, odkazy, šrafy, tolerance a jednotky výkresu.
- Co se převede jinak: vyplněné plochy SOLID / TRACE se načtou jako plná šrafa, 3DFACE jako uzavřená křivka, MLINE jako křivky, tabulka jako vložení bloku, obrázek a cizí WIPEOUT jen jako rám. Entity, které 2D výkres nezobrazuje (3D tělesa, oblasti), se uchovají a při uložení zapíšou zpět.
- Co v souboru chybí: připojené výkresy (XREF) jsou jiné soubory, hláška je vyjmenuje a tlačítko Připojené výkresy na kartě Bloky je doplní. Všechno, co se převedlo jinak nebo nepřevedlo, je v hlášce po otevření a v panelu Možnosti DWG / DXF.
- Jednotky výkresu (mm, cm, m, palce) se ukládají do souboru; změna jednotek geometrii nepřepočítá, jen říká, v čem čísla jsou.
- Velké soubory: čtení běží na pozadí s průběhem a tlačítkem Zrušit. Automatické testy hlídají, že se zkušební DXF o 10 MB načte do 5 sekund a DWG o 20 MB do 15 sekund; na pomalejším počítači to trvá déle.

### 2D výkres textem (pro AI agenty a skripty)

Všechny příkazy 2D výkresu jdou zadat i z konzole Textové příkazy (kapitola 22): řádek začíná 2d (anglicky i draft, německy zeichnen) a za ním je stejný příkaz jako na příkazovém řádku. Více příkazů na řádku odděluje středník. Objekty dostávají čísla e1, e2…, na která se dá odkazovat (e3.end, e3.mid, průsečík x(e1,e2)); u ořezu a zaoblení rozhoduje bod výběru e3@x,y. Protokol vrátí ✓ / ✗ a čísla vytvořených objektů, 2d stav vypíše jednotky, rozsah, hladiny a počty entit.

| Řádek | Co udělá |
| --- | --- |
| 2d nový Deska | nová záložka s 2D výkresem (volitelně jednotky: mm, cm, m, in) |
| 2d hladina nová OSY barva 1 typčáry CENTER tloušťka 0.25; hladina aktuální OSY | hladina a její nastavení jako aktuální |
| 2d obdélník 0,0 @100,50; kružnice 50,25 průměr 20 | obrys a díra |
| 2d zaoblit poloměr 10 křivka e1 | zaoblení všech rohů křivky e1 |
| 2d kóta-lineární 0,0 100,0 50,-15; kóta-průměr e2 85,60 | kóty (dva body a poloha kótovací čáry; objekt a poloha textu) |
| 2d šrafa vzor ANSI31 60,5 | šrafa oblasti kolem bodu |
| 2d rozvržení nové Výroba A3 NAZEV=Příruba CISLO_VYKRESU=P-001 | list A3 s rámečkem, razítkem a výřezem |
| 2d tisk mono · 2d export-pdf | PDF aktuálního rozvržení černobíle · všechna rozvržení v jednom PDF |
| 2d tisk v prostoru modelu | dokument s uloženým rozvržením: tisk vypíše ⚠ prostor MODELU, formát a měřítko (Vejít = nenormalizované) a příkaz tisk rozvržení X – tisk z modelu neodpovídá uloženému výkresu; výslovné tisk model jen ℹ; data.plot[].space = model / layout. PDF tisku (prohlížeč i CLI) má vložené písmo Roboto s českou diakritikou; nenačte-li se, tisk to ohlásí ⚠ místo tiché náhrady |
| 2d export dwg verze R2013 název "Priruba" · 2d export dxf verze R12 | soubor DWG / DXF ve zvolené verzi |
| 2d nápověda · 2d nápověda kružnice | seznam všech příkazů · zápis jednoho příkazu |

Pro skripty je k dispozici window.mcad.draft("čára 0,0 100,0; kružnice 50,0 20") – vrací protokol a strukturovaný výsledek každého příkazu (vytvořené, změněné a smazané objekty, naměřené hodnoty, soubory exportu a tisku) – a window.mcad.importFile({ name, base64 }), které DWG / DXF otevře jako 2D výkres. Úplný popis zápisů je v návodu pro AI (/cad/schema-pro-ai.md, oddíl 2D výkres).

### Omezení 2D výkresu

- Kreslí se ve světovém souřadném systému; uživatelské souřadné systémy (UCS) nejsou.
- Uchopení má deset režimů; trasování od bodů objektů (odvozené body mimo geometrii) není.
- Písma SHX a TTF ze zdrojového výkresu se kreslí nejbližším webovým písmem – šířka textu se může od originálu mírně lišit; do DWG / DXF se název písma zapíše zpět.
- Připojené výkresy (XREF) je potřeba přiložit, program je sám nestáhne; 3D tělesa se nezobrazují (uchovají se pro zápis zpět).
- 2D výkres nemá geometrické vazby ani řídicí kóty – kóty jsou popisné a drží se bodů, které kótují.

## 15. Analýza a měření

![Měření vzdálenosti mezi dvěma entitami s kótou v 3D okně a tabulkou výsledků](https://www.mnastrojarna.cz/cad/docs/mereni.webp)

*Měření mezi entitami: vzdálenost, úhel, poloměr, délka, přímo v 3D okně.*

- Měřit (M): klikněte na jednu nebo dvě entity (bod, hrana, plocha, těleso) – vzdálenost (nejkratší), úhel, poloměr, délka, plocha; výsledek zůstane jako kóta v okně. Při najetí na hranu se nabídnou body k uchopení – koncové body, střed hrany a střed kružnice / oblouku (červený kosočtverec) – takže změříte např. rozteč děr od středu ke středu.
- Vlastnosti / inspektor: typ plochy (rovinná, válcová, kuželová, kulová, toroidní, B-spline…), normála, osa, poloměr, obsah; u tělesa objem, povrch, hmotnost, těžiště, počet ploch a hran.
- Hmotnost: materiál z nabídky – kovy, nástrojové oceli, plasty (POM, PA 6, PE-HD, PVC, PMMA…), sklo, dřevo a desky (smrk, dub, překližka, OSB, dřevotříska, MDF), beton, sádrokarton, pryž, polystyren a minerální vata. Co v nabídce není, zadáte polem Vlastní hustota (g/cm³); u nakupovaného dílu nakresleného jen obrysem napište Hmotnost kusu (kg), ta má přednost. Je-li některý díl jen z předpokládané hustoty (označení, které program nezná), okno Hmotnost i Kusovník to u součtu sestavy napíše. Obě pole jsou v okně Hmotnost, v levém panelu a u komponenty sestavy; berou čárku, tečku i výraz, prázdné pole vrátí výpočet podle třídy. Textem hustota 0,6, hustota 600 kg/m3, hmotnost 3,25, hmotnost auto, v sestavě sestava komponenta "X" hmotnost 3,25.
- Neznámá hmotnost: nepozná-li se z označení materiálu hustota (např. Hardox 400) a třídu jste nezvolili, program hmotnost neuvede – nepočítá ji mlčky jako ocel. Součet sestavy je pak označený ≥ … neúplná s počtem dílů bez hmotnosti a razítko výkresu nechá pomlčku, dokud hustotu nebo hmotnost kusu nedoplníte.
- Řez (X): rovina řezu záložkami X / Y / Z, Plocha (rovina vybrané rovinné plochy, posun od ní) nebo Vektor (normála nx; ny; nz); poloha posuvníkem nebo číslem v mm (i výraz, např. 50/2), Otočit stranu ponechá druhou část. V sestavě má každá komponenta v rovině řezu vlastní čelo řezu – plochu v barvě komponenty (tmavší) se šrafami jako na technickém řezu; sousední díly mají jiný sklon nebo rozteč šraf, kolidující díly červené čelo, průhledné díly průhledné čelo a skořepiny bez objemu čelo nemají. Šrafy jsou vázané na model (rozteč v mm podle velikosti sestavy, při otáčení, přiblížení i pohybu komponenty jedou s ní, tloušťka čáry zůstává v pixelech) a hranici čela kreslí tmavý obrys (průsečnice roviny řezu s tělesem). Čela jsou i v náhledu bez WebGL (včetně průhlednosti tlumených dílů a zobrazení Průhledný), při přehrávání pohybové studie, v uložených pohledech studie a ve snímcích PNG / videu; čelo se kliknutím nevybírá (zakryje jen to, co je za ním). V drátovém zobrazení se čela nekreslí. Textem řez Y 15 – odpověď v sestavě uvádí i čela řezu.
- Kontrola geometrie: nalezne neplatné plochy a otevřené hrany importovaných modelů; Sjednotit plochy slučuje rozdělené plochy; Tloušťka stěn s barevnou mapou.

### Porovnání s referenčním modelem

Nástroje → Analýza → Porovnat s referencí kontroluje vlastní model proti 3D modelu zákazníka. Načtěte STEP nebo BREP (přesná geometrie); IGES, STL, OBJ, 3MF, PLY, OFF a glTF se převedou na síť a přesnost je omezená sítí. Výsledek ukazuje objem modelu a reference, rozdíl a dva jednostranné rozdíly v cm³: navíc v modelu (v referenci je drážka, díra nebo kapsa, kterou model nemá) a chybí v modelu. Seznam rozdílových oblastí je seřazený podle objemu (objem, rozměr, střed, charakteristické plochy, např. „v modelu chybí drážka / zápich R12,50“); drobné slupky z nepřesností se sčítají zvlášť jako numerický šum. Kliknutím se oblast zvýrazní a pohled se na ni přiblíží.

Barevná mapa odchylek obarví model podle vzdálenosti od povrchu reference: zelená = v toleranci, žlutá → červená = odchylka až do hodnoty „Červená od“; přesnost mapy je uvedena v legendě. Je-li reference jinak umístěná, zvolte Středy, Automaticky (24 otočení po 90°) nebo ruční otočení a posun. Report se exportuje jako CSV nebo text. Dlouhý výpočet ukazuje průběh a jde zrušit.

### Kontrola podle výkresu zákazníka (předloha DWG / DXF / PDF)

Když zákazník dodá 2D výkres a vy podle něj modelujete, připojte ho k dílu jako předlohu. CAD z něj vytáhne listy, pohledy, kóty, díry, kusovník a razítko a porovná je s modelem. Předloha se zatím ovládá textovými příkazy: v konzoli Textové příkazy (Ctrl+Shift+K) soubor připojte tlačítkem Připojit soubor… a napište příkazy.

| Příkaz | Co udělá |
| --- | --- |
| předloha "výkres.dwg" | připojí předlohu – DWG (R2000–R2018), DXF nebo vektorové PDF – včetně objektů AutoCAD Mechanical (díry a normálie, kusovník, pozice, drsnosti) a vypíše souhrn; zároveň upozorní na rozpory v předloze, např. kótu, jejíž text neodpovídá nakreslené geometrii, nebo jiný rozměr v kusovníku a v razítku |
| předloha stav · předloha výtah kóty\|díry\|kusovník\|razítko\|poznámky | souhrn a strukturovaný výtah: kóty s tolerancemi a uložením, díry podle druhu, řádky kusovníku, pole razítka |
| porovnat předloha pohled přední [tolerance 0,06] | promítne model jako ve výkrese, položí ho přes pohled předlohy a vrátí pokrytí v % oběma směry, seznam úseků mimo toleranci s polohou a obrázek překryvu (SVG se stáhne). Porovnává se jen obrys tělesa – osy, kóty, šrafy a tenké čáry ne |
| předloha kontrola kót | každou kótu předlohy změří v modelu mezi stejnými body: ✓ = sedí, ✗ = jiná hodnota, ⚠ = bod kóty v modelu nenalezen; úhly, závity a sražení se nekontrolují |
| předloha otevřít · předloha odebrat | předloha jako 2D výkres v nové záložce · odebrat ji z dílu |

Porovnání dostane ✓, když obě pokrytí dosáhnou aspoň 99,5 %, ⚠ od 90 %. Model je hotový, když porovnat předloha dává u všech pohledů ✓ a předloha kontrola kót nemá ✗ ani ⚠. Dokument si pamatuje jen název a otisk souboru a výsledky kontrol; po změně modelu je předloha stav označí jako zastaralé. Soubor samotný se do dokumentu neukládá – po obnovení stránky ho připojte znovu. Naskenované PDF bez vektorové kresby geometrii pro porovnání nemá. Pro skripty: window.mcad.attach(název, data) a window.mcad.reference("porovnat předloha pohled horní").

### Náhled bez WebGL

Když prohlížeč nemůže spustit 3D okno (stará grafická karta, vzdálená plocha, akcelerace zakázaná správcem), zobrazí se místo něj zjednodušený softwarově kreslený náhled modelu. Tlačítky přepnete pohled (Izometrie, Přední, Zadní, Horní, Spodní, Levý, Pravý), Přizpůsobit vrátí celý model do okna, + / − nebo kolečko přibližují; otáčení a posun jsou na stejných tlačítkách jako ve 3D okně podle schématu myši v Nastavení (ZW3D: pravé tlačítko otáčí, prostřední nebo Shift + pravé posouvá). Funguje styl zobrazení, řez i sestavy. Výběr funguje i v náhledu: klik vybere plochu, hranu nebo vrchol, Ctrl / Shift + klik přidá či odebere, tažení levým tlačítkem vybírá oknem (zleva doprava) nebo křížením (zprava doleva) a vybrané entity převezmou formuláře prvků, skica na ploše, měření i vazby sestav. Náhled je pravoúhlý (bez perspektivy). Příčinu a postup nápravy ukáže tlačítko Proč nevidím 3D?.

Horní lišta pak hlásí neutrálně „Softwarové zobrazení – WebGL není dostupné“ (omezení prohlížeče, ne chyba modelu) a vedle dál stav jádra a přepočtu. Klik na tento stav nebo tlačítko „Proč nevidím 3D?“ ukáže úplný seznam omezení a náhrad: perspektiva (náhled je pravoúhlý), gizmo přesunu, skici a pomocné roviny v modelu, mřížka, analýzy ploch (zebra, úkosy, tloušťka, křivost), barevná mapa odchylek, duchové porovnání, grafika měření a stopa bodu pohybové studie, hřebeny křivosti a řídicí body ploch třídy A, průhlednost – čísla dávají panely a textové příkazy (analýza …, měřit, porovnat, pohyb stav). Hrany a plochy vyberete klikem v náhledu, ze seznamu ve formuláři prvku („Ze seznamu…“) nebo textem vyber F3 E2.

## 16. Proměnné, rovnice a stavy dílu

- Proměnné (záložka vlevo): název, hodnota nebo výraz (L/2, sqrt(a^2+b^2), max(d, 10)), jednotka a popis. Funkce: sin, cos, tan, sqrt, abs, min, max, round, floor, ceil, pi…
- Navázání parametru: do kteréhokoli číselného pole napište =výraz (např. =d*3) – pole se přepočítá při každé změně proměnné. Vazba se ukládá s dokumentem a zobrazuje ikonou u pole.
- Stavy (konfigurace): varianty dílu s jinými hodnotami proměnných a potlačenými prvky (např. „s přírubou / bez příruby“, velikosti M8 / M10). Aktivní stav se přepíná ve správci; výkres a export respektují aktivní stav.
- Nedávné soubory a rozpracovaná práce: ve výchozím režimu se nic neukládá (ochrana dokumentace). Zapnete-li v Nastavení → Soubory šifrované úložiště s heslem, ukládá se rozpracovaný model, záložky a nedávné soubory s náhledy (až 12) do tohoto prohlížeče zašifrovaně (AES-256) – bez hesla je nikdo nepřečte; odemčení platí do zavření karty.

## 17. Soubory, import a export

![Nabídka Soubor: nový díl, otevřít, uložit projekt, export 3D, výkres, sestavy, ukázky, knihovna, nastavení](https://www.mnastrojarna.cz/cad/docs/menu-soubor.webp)

*Nabídka Soubor.*

| Formát | Import | Export | Poznámka |
| --- | --- | --- | --- |
| Mnástrojárna projekt (.mcad) | ano | ano | úplná historie prvků, skici, proměnné, stavy, výkresy, sestava i 2D výkres; při uložení se program zeptá na místo a název (Uložit / Uložit jako…) |
| STEP (.step/.stp) AP214 | ano | ano | přesná geometrie; doporučený formát pro výměnu se SolidWorks, Inventor, ZW3D, CATIA, Creo, Fusion, CAM |
| IGES (.igs/.iges) | ano | — | starší přesný formát |
| BREP (.brep) | ano | ano | nativní formát OpenCascade |
| STL (.stl) | ano | ano | 3D tisk, síť |
| 3MF (.3mf) | ano | ano | 3D tisk s jednotkami a barvami |
| OBJ · glTF/GLB · PLY · OFF | ano | OBJ, GLB | vizualizace, web, AR |
| VRML (.wrl) | — | ano | starší prohlížeče |
| DXF | 2D výkres (R12–R2018, textový i binární); do skici volbou | 2D výkres (R12–R2018), skica, rozvin, výkres z modelu | laser, CAM, 2D CAD; podrobnosti v kapitole 14 |
| DWG | 2D výkres (R2000–R2018) | 2D výkres a výkres z modelu (R2000–R2018) | AutoCAD, ZWCAD, BricsCAD, DraftSight |
| SVG · PDF | — | výkres, rozvin (SVG), tisk 2D výkresu (i PNG) | dokumentace, tisk |
| Textový skript (.mcad.txt) | vložením do konzole Textové příkazy | díl s výkresy, sestava i 2D výkres (Data → Export → Textový skript) | model jako textové příkazy – kapitola 22 |
| DWG · DXF · PDF jako předloha | připojením v konzoli (předloha …) | — | kontrola modelu podle výkresu zákazníka – kapitola 15 |

Přetažení myší: soubory lze přetáhnout přímo do okna CADu – z průzkumníka, z plochy i jako přílohu z Outlooku. Každý model se otevře ve vlastní záložce (v sestavě se vloží jako komponenta), DXF a DWG se otevřou jako 2D výkres v nové záložce (kapitola 14) – i když je právě otevřená sestava; do skici se DXF vkládá volbou. Tlačítko Otevřít / importovat (Ctrl+O) a úvodní obrazovka dělají totéž.

Nativní formáty (SLDPRT, SLDASM, IPT, IAM, Z3, CATPART, PRT, X_T, F3D, SKP, 3DM, IFC, JT, SAT…) prohlížeč otevřít nemůže – program je rozpozná a ukáže přesný postup, jak soubor ve zdrojovém CADu uložit jako STEP. Síťové formáty se importují jako těleso ze sítě (lze měřit, řezat, exportovat; booleovské operace fungují omezeně).

Poptat výrobu: tlačítko v titulní liště připraví STEP aktuálního dílu a předvyplněný e-mail pro nástrojárnu Mnástrojárna (prototypy, náhradní díly, nástroje, přípravky, 1–99 ks).

### Velké soubory a sestavy STEP

Po výběru nebo přetažení souboru se dole zobrazí průběh (co se čte, díl k z n, uplynulý čas a tlačítko Zrušit). Hláška o úspěchu se objeví až ve chvíli, kdy je model skutečně vidět, a pohled se na model sám přizpůsobí, i když leží daleko od počátku. Neúplný (useknutý), prázdný nebo poškozený soubor ohlásí srozumitelnou chybu místo prázdného okna.

- Sestava STEP od 1 MB se otevře v lehkém režimu jako sestava: díly se vyříznou podle stromu výrobku (názvy, barvy, opakované výskyty sdílejí data, jednotky mm / m / palce se převedou na mm) a načítají se po dávkách s hrubší sítí – první obraz je vidět během několika sekund (zkušební sestava 47,5 MB se 148 díly a 321 výskyty: první obraz asi za 3 s, celá asi za 37 s). Objem a plocha dílů v lehkém režimu se počítají ze sítě.
- Chcete-li na dílu modelovat, zvolte v nabídce komponenty Otevřít jako díl – otevře se v nové záložce s přesnou geometrií. Je-li otevřená sestava, vloží se soubor STEP jako podsestava.
- Jednodílné a malé soubory STEP se otevírají jako dosud (prvek Import v dílu); velmi složitá tělesa (nad 1000 ploch) dostanou přiměřeně hrubší síť a rychlý výpočet obálky.
- Data importovaných souborů drží karta v paměti jen jednou, dokument obsahuje jen odkaz. Při uložení projektu .mcad a při sdílení odkazem se data vloží (každý díl jednou), takže uložený projekt je samostatný. Automaticky uložený dokument a nedávné soubory importovaná data neobsahují – otevřete znovu původní soubor nebo uložený .mcad.
- Dojde-li jádru paměť nebo spadne-li, program to ohlásí a jádro spustí znovu. Jádro má k dispozici nejvýš 4 GB paměti; sestava 47,5 MB jako jedno přesné těleso potřebuje asi 1,5 GB, v lehkém režimu asi 350 MB.

## 18. Sdílení odkazem

Jedno tlačítko a díl, sestava, výkres nebo 2D výkres je u kolegy, zákazníka či dodavatele – kdekoli na světě, bez instalace a registrace. Odkaz je krátký (https://mnastrojarna.cz/s#Ab3kZ9xQ2m), takže ho pošlete WhatsAppem, e-mailem, přes Teams i SMS – nebo ho prostě nadiktujete do telefonu.

Tlačítko Sdílet je v horní liště vedle Nápovědy, v nabídce Soubor → Sdílet odkazem… a v paletě příkazů (Ctrl+K → „sdílet“). Dialog vytvoří odkaz okamžitě s výchozí platností 10 dní – stačí Kopírovat odkaz a vložit ho do zprávy, nebo použít tlačítka WhatsApp, E-mail či Sdílet… (systémová nabídka na mobilu: Teams, Messenger, Signal…). Kopírovat zprávu zkopíruje hotový text s názvem dokumentu, platností a odkazem.

![Dialog Sdílet odkazem s krátkým odkazem mnastrojarna.cz/s a desetimístným kódem: platnost 10 dní, heslo, odesílatel, volba Kde je dokument, kód po skupinách, Zneplatnit odkaz a tlačítka Kopírovat odkaz, WhatsApp, E-mail](https://www.mnastrojarna.cz/cad/docs/sdileni-kod.webp)

*Dialog Sdílet odkazem: krátký odkaz (36 znaků) je hotový hned po otevření; pod ním kód po skupinách, datum konce platnosti a Zneplatnit odkaz. Volby platnosti, hesla a odesílatele odkaz přegenerují.*

### Krátký odkaz a kód

- Odkaz má tvar https://mnastrojarna.cz/s#Ab3kZ9xQ2m – celkem 36 znaků. Za znakem # je desetimístný kód z písmen a číslic. Záleží na velikosti písmen; znaky 0 (nula), O, I a l (malé L) se v kódu nepoužívají, aby se nepletly.
- Dialog ukazuje kód i zvlášť, rozdělený do skupin (Ab3k Z9xQ 2m) – dá se přečíst nahlas nebo opsat.
- Odkaz je stejně krátký pro malý díl i pro velkou sestavu s importovaným STEP a nemění délku ani s heslem.
- Sdílení vyžaduje stránku na https://; odkaz otevřený přes http se na https přepne sám.

### Jak příjemce dokument otevře

![Sdílený díl otevřený u příjemce s pruhem Sdílený dokument od Vít Volný, platí do data, snímek](https://www.mnastrojarna.cz/cad/docs/sdileni-prijemce.webp)

*U příjemce: díl se otevře v nové záložce s pruhem „Sdílený dokument“ – vidí odesílatele i platnost, může měřit, řezat a uložit kopii.*

- Kliknutím na odkaz: otevře se Mnástrojárna CAD v prohlížeči (Chrome, Edge, Firefox, Safari, i na mobilu) se snímkem dokumentu. Lze otáčet, měřit, řezat, procházet historii prvků, prohlížet výkresy, exportovat STEP nebo uložit kopii .mcad.
- Napsáním kódu: kdo na odkaz kliknout nemůže (má ho na papíře, slyšel ho v telefonu), otevře mnastrojarna.cz/s a kód napíše do okna Otevřít sdílený dokument. Pole přijme kód i po skupinách, celý odkaz nebo celou zprávu s odkazem. Když je kód špatně (jiná délka, zaměněný znak, jiná velikost písmen), řekne, co opravit. Stejné okno je v nabídce Soubor → Otevřít sdílený dokument… a na úvodní obrazovce (pole „Máte kód sdíleného dokumentu?“).
- Otevření trvá o okamžik déle (zlomek sekundy až asi sekundu): prohlížeč z kódu záměrně pomalým výpočtem odvozuje šifrovací klíč.
- Nad pracovní plochou je pruh „Sdílený dokument od … · platí do …“. Jde o snímek – úpravy příjemce se vám nepromítnou a vaše pozdější úpravy se do odkazu nedostanou; v takovém případě pošlete nový odkaz.
- Stejný odkaz může otevřít libovolný počet lidí současně (například technolog, nákupčí a dodavatel na třech místech).
- Sdílíte-li z výkresové záložky, příjemci se po otevření rovnou zobrazí výkres; model s historií má také.
- Otevřený sdílený dokument přežije obnovení stránky (F5) v téže kartě; po zavření karty je pryč – u příjemce se nic neukládá.

### Co smí příjemce

- Výchozí je vše: příjemce si kopii uloží, exportuje i upraví. Volba jen prohlížet v dialogu Sdílet mu to zavře; jednotlivá práva (uložit kopii, export souborů, tisk a PDF, sdílet dál, upravovat) se dají povolit i po jednom. Platí pro odkaz i jeho QR kód.
- Omezený příjemce model otáčí, řeže, měří a na zkoušku v něm maže nebo kreslí. Po zavření okna nic nezůstane. U zakázané akce se dozví, kdo ji může povolit.
- Práva změníte i po odeslání: v dialogu Sdílet rozbalte Moje odkazy a zaškrtněte, co má příjemce smět. Projeví se do minuty, nový odkaz není potřeba. Seznam je jen v prohlížeči, ze kterého jste odkaz poslali.
- Omezený odkaz nenese postup tvorby, jen výsledné tvary a listy výkresu jako obraz. Výjimkou je právo upravovat, to ho potřebuje; dodatečně přidat nejde, pošlete nový odkaz.
- Právo uložit kopii dává příjemci celý soubor, se kterým pak může dělat cokoli. Snímku obrazovky zabránit nejde.
- Když úložiště odkazů neodpovídá, platí jen prohlížení.

### QR kód a živá relace

- Ke krátkému odkazu ukáže dialog i QR kód: naskenujte ho telefonem, nebo ho zkopírujte či stáhněte jako obrázek PNG.
- Dostali jste obrázek nebo fotku QR kódu? Soubor → Otevřít sdílený dokument… → Obrázek QR kódu…; jde i vložení Ctrl+V.
- Živá relace ukazuje práci hned, ne jako snímek: Soubor → Živá relace – založit dá odkaz a QR k nahlížení nebo k úpravám. Druhý se připojí odkazem, nebo přes Soubor → Připojit se k živé relaci…
- AI agenta připojíte tlačítkem Pokyn pro agenta: zkopíruje zprávu s odkazem a příkazem. Agent může relaci založit i sám (npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad live start) a poslat vám odkaz s QR.

### Platnost, heslo, odesílatel, zneplatnění

- Platnost 1, 7, 10, 30 nebo 90 dní. Po vypršení se odkaz neotevře („Platnost sdíleného odkazu vypršela“) a zašifrovaný soubor se ze serveru smaže – dokument prostě sdílejte znovu.
- Heslo (volitelné): klíč se pak odvozuje z kódu i z hesla, takže samotný odkaz dokument neotevře. Heslo pošlete jiným kanálem (SMS, telefon); příjemce ho zadá při otevření.
- Odesílatel: jméno nebo firma, které příjemce uvidí v pruhu nad modelem. Program si ho pamatuje pro příště.
- Zneplatnit odkaz: tlačítko v dialogu smaže zašifrovaný dokument ze serveru – odkaz přestane fungovat i těm, kdo ho už mají („Odesílatel tento sdílený odkaz zneplatnil“). Zneplatnit jde v dialogu, ve kterém odkaz vznikl, dokud je otevřený; po jeho zavření platí odkaz do konce platnosti. Rozmyslete si proto platnost předem.
- Odkaz, který jste nezkopírovali ani neodeslali, se při změně voleb nebo zavření dialogu během nahrávání ze serveru smaže sám.
- Zneplatněný nebo vypršelý odkaz už nikdy neožije: pod stejným kódem nejde nahrát jiný dokument.

### Co je na serveru a co ne (ochrana dokumentace, NDA)

U krátkého odkazu se dokument zašifruje už ve vašem prohlížeči (AES-256-GCM) a na server mnastrojarna.cz se nahraje jen zašifrovaný soubor. Šifrovací klíč se odvozuje z kódu, který je v odkazu za znakem # – a tuto část adresy prohlížeč nikdy neposílá na server: ani na hosting webu, ani do měření návštěvnosti. Server tedy drží jen neprůhledný šifrovaný blok, který sám nedokáže přečíst, a po vypršení platnosti nebo po zneplatnění ho smaže. Po otevření program kód z adresy hned odstraní, takže nezůstane v historii prohlížeče. U příjemce platí výchozí režim bez ukládání.

- Jak silná je ochrana: kód má 10 znaků z 58 možných, tedy přibližně 4 × 10^17 kombinací (osmnácticiferné číslo). Každý pokus o uhodnutí stojí pomalý výpočet (přes milion kroků odvození klíče) a server navíc omezuje počet neúspěšných dotazů z jedné sítě.
- Kdo má odkaz, otevře dokument – zacházejte s ním jako s klíčem. Kód je záměrně krátký, aby šel nadiktovat; není to náhrada dlouhého šifrovacího klíče. Kdyby někdo získal zašifrovaná data přímo ze serveru, mohl by kódy zkoušet hrubou výpočetní silou.
- Pro citlivou dokumentaci proto vždy přidejte heslo, zvolte krátkou platnost a heslo pošlete jinou cestou než odkaz.
- Úložiště přijímá nahrávání jen ze stránek CADu, omezuje počet nových sdílení z jedné adresy za hodinu a adresu odesílatele neukládá (jen její otisk pro tento limit).

### Kdy je odkaz dlouhý

- Krátký odkaz vznikne vždy, když úložiště sdílení funguje – bez ohledu na velikost dílu nebo sestavy i na platnost: bez omezení znamená, že dokument zůstane v úložišti trvale, dokud odkaz nezneplatníte (u starší verze skriptu úložiště na webu platí odkaz nejdelší povolenou dobu, 90 dní, a dialog to řekne).
- Když úložiště sdílení není dostupné (výpadek sítě, web bez úložiště) nebo v dialogu zvolíte jen v odkazu (bez serveru), vloží se celý zkomprimovaný dokument přímo do odkazu – do části za #. Na server se pak neposílá vůbec nic; dialog řekne, proč je odkaz dlouhý – i se skutečným důvodem od serveru (např. „HTTP 500: chyba PHP …“ nebo „hosting zakázal funkce PHP …“).
- Pro správce webu: úložiště je skript /cad/share/index.php (zavaděč) a /cad/share/store.php (logika) – při nasazení nahrajte oba. Funguje na PHP 5.6 až 8.x (i na starém hostingu s PHP 5.6) i se zakázanými volitelnými funkcemi hostingu. Kontrola: adresa …/cad/share/?ping musí vrátit {"ok":true,"v":3,…,"perm":true} (v 3 = umí trvalé uložení „bez omezení“); …/cad/share/?diag ukáže verzi PHP, kam se data ukládají, zda jde zapisovat a které funkce hosting zakázal. Když PHP selže, obě adresy vrátí JSON s důvodem (php_too_old, php_functions_disabled, php_fatal s místem chyby).
- Dlouhý odkaz může mít tisíce znaků: WhatsApp, e-mail, Teams a Slack ho přenesou, SMS ne (dialog na to od 8 000 znaků upozorní). U e-mailu raději použijte Kopírovat odkaz a vložte ho do zprávy.
- Do odkazu se vejde jen menší dokument (do 250 000 znaků). Modely s importovanou geometrií potřebují úložiště; to přijme dokument do 200 MB po kompresi a zašifrování (nahrává se po částech). Větší model pošlete jako soubor .mcad nebo STEP.
- Starší odkazy fungují dál: dřívější krátký tvar …/cad#q=… (67 znaků) i odkazy s dokumentem uvnitř se otevírají stejně jako dřív, do konce své platnosti.

| Situace | Doporučení |
| --- | --- |
| Díl, sestava, výkres nebo 2D výkres | Krátký odkaz – WhatsApp, e-mail, Teams, Slack, SMS |
| Příjemce nemůže na odkaz kliknout | Nadiktujte kód; příjemce otevře mnastrojarna.cz/s a kód napíše |
| Importovaný STEP, velká sestava | Krátký odkaz (do 200 MB po kompresi), i bez omezení platnosti; větší model jako soubor .mcad / STEP |
| Citlivá dokumentace | Heslo + nejkratší možná platnost (1 den); heslo pošlete jiným kanálem než odkaz |
| Nechci na server posílat ani zašifrovaná data | Volba „jen v odkazu (bez serveru)“ – dlouhý odkaz, nebo soubor .mcad jako příloha |
| Úložiště není dostupné | Odkaz vznikne sám v dlouhém tvaru a dialog řekne proč |
| Živá porada nad modelem | V dialogu Sdílet odkazem zvolte Živě a pošlete pozvánku k nahlížení nebo k úpravám. |
| Skript nebo AI agent | Příkaz sdílet v konzoli nebo window.mcad.share() (kapitola 22) |

> Odkaz typu snímek otevře dokument ve stavu z okamžiku sdílení. Pro citlivé díly použijte heslo a kratší platnost.

### Živá relace s kolegy

1. V aplikaci zvolte Sdílet odkazem → Živě. Panel relace ukáže samostatné pozvánky K úpravám a Jen k nahlížení. Odkaz má tvar mnastrojarna.cz/l#KÓD.
2. Příjemce otevře pozvánku a zadá jméno. Ve stejné relaci se zobrazují sdílené záložky a jejich změny. Pozvánka k nahlížení dovolí sledovat model a výkres; pozvánka k úpravám umožní měnit sdílené dokumenty. Relace podporuje až 10 účastníků.
3. Tlačítko + Jen prohlížet, bez uložení vytvoří pozvánku, se kterou si příjemce model neuloží ani neexportuje, dokud mu to u ní nepovolíte. Živá relace přitom posílá celý projekt i s postupem tvorby; kdo ho nemá dostat, tomu pošlete raději odkaz.
4. Panel ukazuje účastníky a stav spojení. Zakladatel může pozvánku zneplatnit nebo zvolit Ukončit pro všechny. Po ukončení si účastníci mohou uložit své místní kopie jako .mcad.

## 19. Nastavení

![Dialog Nastavení se záložkami Obecné, Zobrazení, Myš a ovládání, Skica, Výkres, Soubory a Klávesové zkratky](https://www.mnastrojarna.cz/cad/docs/nastaveni.webp)

*Nastavení (Ctrl+,) – sedm záložek, změny se ukládají v prohlížeči.*

| Záložka | Volby |
| --- | --- |
| Obecné | délkové jednotky, desetinná místa (délky, úhly), potvrzovat mazání, mikronávody u ikon, po dokončení skici nabídnout vysunutí, úvodní obrazovka, výchozí materiál |
| Zobrazení | výchozí styl (stínovaný s hranami / drátový / průhledný), pozadí, kvalita sítě, tloušťka hran, pravoúhlé promítání, mřížka a osy, ViewCube, osový kříž, informační štítky, světlý / tmavý vzhled |
| Myš a ovládání | schéma ZW3D / SolidWorks / touchpad, levé tlačítko táhne (výběr oknem / otáčení), přiblížení ke kurzoru, obrácení kolečka |
| Skica | přichytávání k mřížce, krok mřížky, automatické vazby, zobrazování značek vazeb |
| Výkres | autor do razítka, výchozí formát listu, promítání E / A, šablona razítka nových listů, nepředepsané tolerance (ISO 2768) |
| Soubory | rozpracovaná práce v prohlížeči: neukládat (výchozí) nebo šifrované úložiště s heslem; vymazání všeho uloženého; počet nedávných souborů |
| Klávesové zkratky | každou zkratku lze přemapovat; obnovit výchozí |

## 20. Klávesové zkratky

| Zkratka | Akce |
| --- | --- |
| Ctrl+K | paleta příkazů |
| Ctrl+L | knihovna normálií |
| Ctrl+, | nastavení |
| Ctrl+S / Ctrl+O | uložit projekt / otevřít |
| Ctrl+Z / Ctrl+Y | zpět / znovu |
| S | nová skica – na vybrané rovinné ploše hned, jinak nabídne roviny |
| E | vysunutí |
| H | díra |
| B | zaoblení (vybrané hrany použije rovnou) |
| N | sražení (vybrané hrany použije rovnou) |
| M | měřit |
| X | řez |
| G | gizmo přesunu tělesa / komponenty (R přepne otočení) |
| 0 · 1 · 2 · 3 · 4 · 5 · 6 | izometrie · přední · horní · pravý · zadní · spodní · levý |
| F | přizpůsobit pohled |
| P | perspektiva / pravoúhlá |
| Enter / Esc | OK / Storno prvku; Esc opustí textové pole a pak zruší výběr; ve skice dokončit / zrušit krok |
| Delete | smazat upravovaný nebo vybraný prvek, vybranou plochu (Odstranit plochu), komponentu sestavy nebo entitu skici – stejně jako tlačítko Smazat v pásu |
| Ctrl+klik | přidat do výběru |
| Skica: l k x r c a e n b p s | úsečka · lomená čára · osa · obdélník · kružnice · oblouk · elipsa · spline · bod · mnohoúhelník · drážka |
| Skica: t o d m v | oříznout · odsadit · kóta · měřit · výběr |
| Skica: Tab / Enter | další pole číselného zadání (zámek) / potvrdit |
| Shift+F · Shift+W | ohyb z hrany (plech) · konstrukční profil (svařence) |
| 2D výkres: F3 · F7 · F8 · F9 · F10 | uchopení · mřížka · ORTHO · krok mřížky · polární trasování |
| 2D výkres: F2 | rozbalit historii příkazového řádku |
| 2D výkres: Enter / mezerník | potvrdit zadání; prázdný opakuje poslední příkaz |
| 2D výkres: Esc · Delete · Ctrl+A · Ctrl+P | zrušit příkaz nebo výběr · smazat vybrané · vybrat vše · tisk s náhledem |
| 2D výkres: L · PL · C · A · REC · POL · EL · SPL · XL | úsečka · křivka · kružnice · oblouk · obdélník · mnohoúhelník · elipsa · spline · přímka (napsat a potvrdit) |
| 2D výkres: M · CO · RO · SC · MI · O · TR · EX · F · CHA · X · E | posun · kopie · otočit · měřítko · zrcadlit · ekvidistanta · oříznout · prodloužit · zaoblit · zkosit · rozložit · smazat |

Zkratky 3D i nástrojů skici se mění v Nastavení → Klávesové zkratky (skupiny „3D model“ a „Skica“ – stejnou klávesu lze mít v obou). Přehled Klávesové zkratky a ovládání (nabídka Nápověda) vždy ukazuje aktuální nastavení. V 2D výkresu (kapitola 14) neplatí jednopísmenné zkratky 3D modelu: písmena jdou do příkazového řádku jako názvy a zkratky příkazů jako v AutoCADu a potvrzují se Enter nebo mezerníkem.

## 21. Mobil a dotykové ovládání

![Mnástrojárna CAD na mobilním telefonu: nabídka Skica jako spodní list](https://www.mnastrojarna.cz/cad/docs/mobil.webp)

*Na telefonu se nabídky a formuláře otevírají jako spodní listy s velkými tlačítky.*

- Jeden prst otáčí, dva prsty posouvají a přibližují, dlouhý stisk otevře kontextovou nabídku (jako pravé tlačítko).
- Výběr oknem dotykem: ve 3D okně podržte prst asi půl sekundy (objeví se značka) a táhněte – vznikne okno jako myší; druhý prst okno zruší. Ve 2D výkresu a na výkresu dílu stejně, ve skice stačí táhnout z prázdného místa.
- Rozbalovací nabídky pásu a formuláře prvků se otevírají jako spodní listy, takže model zůstává vidět; výběr entit do pole odkazu funguje dotykem, dlouhý stisk na poli nabídne způsoby zadání a výběr ze seznamu.
- Karty dílů a sestav mají na telefonu vlastní řádek pod horní lištou, pod ním je posuvný pruh Model, STEP, Výkres, PDF, DXF. Tlačítko s počtem otevře seznam všech karet s přepnutím a zavřením.
- Skica dotykem: jeden prst dělá totéž co levé tlačítko myši (klepnutím kreslíte a vybíráte, tažením přesouváte entity, úchyty a kóty – tažení začne až po posunutí prstu asi o 8 px). Dlouhý stisk na místě otevře stejnou kontextovou nabídku jako pravé tlačítko a ukončí rozkreslený krok. Dvěma prsty skicu posouváte a roztažením nebo sevřením přibližujete.
- Pás karet má velké ikony i v telefonu (dotyková plocha nejméně 48 px) a posouvá se prstem nebo šipkami na krajích; varianty příkazu se otevřou jako seznam zdola. Paleta příkazů a knihovna fungují stejně jako na počítači. Pro produktivní práci doporučujeme tablet s klávesnicí nebo počítač.

## 22. Pro AI agenty a automatizaci

Vše, co jde v CADu udělat myší, jde udělat i textem. Konzole Textové příkazy, JSON formát dokumentu a JavaScript API dávají AI agentům (ChatGPT Agent, Claude, vlastní skripty) přístup ke všemu – a zpětnou vazbu jako text, bez čtení obrázku. Pro člověka se nic nemění: stejná obrazovka, stejné nabídky.

### Konzole Textové příkazy

Nápověda → Textové příkazy, zkratka Ctrl+Shift+K, nebo paleta Ctrl+K → „text“. Do pole se napíší příkazy (jeden na řádek, česky i anglicky) nebo JSON, tlačítko Provést (Ctrl+Enter) je vykoná a protokol ukáže ✓ / ✗ s důvodem pro každý řádek plus textový stav dokumentu: rozměry v X/Y/Z, objem, počet ploch a hran, seznam prvků se stavem a chybami. Příkazy se připojují k otevřenému dokumentu; „smazat poslední“ vrátí poslední prvek. Paleta Ctrl+K přímo nabídne „Provést příkaz“, když do ní napíšete platný příkaz (např. „díra 8,5 skrz v 20 30“).

| Příkaz | Význam |
| --- | --- |
| nový díl [název] · nová sestava | nový dokument v nové záložce |
| kvádr X Y Z [střed] [v x y z \| na …] [osa …] · válec D H · koule D · kužel D1 D2 H · trubka D d H · nhranol N S H [klíč\|rohy\|strana] · jehlan N S H [nahoře T] · klín X Y Z [nahoře T] · prstenec D d · pružina D stoupání P závity N drát d – vše [přidat\|odebrat\|průnik\|nové] | primitiva (průměry) s polohou čísly nebo odkazem (na střed kružnice E5, na V3), osou (osa -Z, osa 1 0 1, osa hrana E3) a booleovským režimem; kužel s D2 = 0 má špičku |
| skica XY\|XZ\|YZ [odsazení N]: kružnice 165; obdélník 60 40 … | skica s entitami (obdélník, kružnice, mnohoúhelník, drážka, úsečka, čára, bod, elipsa; „pomocná“ = konstrukční) |
| vysunout H\|výška H [směr …] [sklon a [k +X]] [symetricky] [skrz\|k tělesu\|k dalšímu\|k ploše F3\|k vrcholu V3] [odebrat] [obráceně] [úkos a [dovnitř\|ven] [břit N]] · rotovat [úhel] [osa X\|Y\|Z] | tvarové prvky z poslední skici; vysunutí i šikmo a s úkosem dovnitř / ven a břitem (viz níže) |
| díra D [hloubka H [dno ploché \| hrot 118]\|skrz\|k tělesu] v x y [z] [zahloubení D2 H2] [kuželové D2] [závit M8 [jádro \| vrták N]] | bez z = na horní plochu tělesa; u závitu se vrtá tabulkový vrták, jádro = D1 podle ISO 965-1, zadaný průměr má přednost; dno ploché = slepá díra bez kužele |
| zaoblit R [hrany svislé\|horní\|kruhové\|+Z…\|E3 E7] · srazit C [hrany …] · skořepina T [otevřít +Z\|F3 F5] | výběr hran a ploch pravidlem nebo čísly (popisky E3, F5) – bez klikání do 3D; čísla s pravidlem se zužují (hrany E2,E9,E10 svislé = jen svislé z nich) |
| pole N rozteč P [směr X] [N2 rozteč P2 směr Y] · pole kruhové N · zrcadlit YZ · text "ABC" výška 8 hloubka 1 v x y | pole, zrcadlení, nápis |
| závit M18×1,5 délka 20 v x y z [vnitřní] [modelovat] · kolize | katalogový závit (hrubé i jemné stoupání, vnější / v díře) · kontrola kolizí sestavy do protokolu |
| oblouk x1 y1 xm ym x2 y2 · spline x y … · čára x1 y1 x2 y2 r 5 x3 y3 … [uzavřít\|otevřená] | ve skice: oblouk třemi body, hladká křivka, „r N“ za bodem čáry zaoblí roh; uzavřít / otevřená určí, zda je lomená čára uzavřený obrys |
| skica počátek x y z normála nx ny nz [osax …] | skica na obecné rovině |
| díra D skrz [obousměrně] … · díra D … směr vx vy vz · díra D … sklon 13,5 · díra D skrz v x y z v x y z | díra skrz jen ve směru vrtání / na obě strany · šikmá díra · více děr naráz |
| rotovat [úhel] [odebrat\|přidat\|průnik\|nové] | rotace s booleovským režimem (vysoustružení profilu) |
| těleso 2 · rozdělit XY odsazení 10 jako Spodek · kopie těleso 2 posun 0 0 30 · sloučit 1 2 odebrat · vložit "Čep" · umístit "Čep" F3 k F12 · odečíst 1 2 vůle 0,1 · pole celé 4 rozteč 20 · smazat těleso 2 · těleso aktualizovat | více těles v dílu; vložený díl, usazení k ploše nebo ose a odečet s vůlí; „… nové těleso Název“ a „… těleso 2“ u prvků |
| prvek <typ\|rozšíření> klíč=hodnota … | kterýkoli typ prvku i prvek rozšíření bez JSON, např. prvek adv.twist sketch=$last height=30 angle=45 |
| prvek nápověda <typ> · nápověda díra · prvek nápověda | vypíše všechna pole typu prvku pro příkazy prvek a upravit – název, jednotku, povolené hodnoty, výchozí hodnotu; bez typu přehled všech typů |
| normálie M8x30 · vložit "Hřídel" v 0 0 10 ukotvit · výkres | díl z knihovny · komponenta sestavy z otevřené záložky · výkres dokumentu |
| stav · smazat poslední · zobraz iso | zpětná vazba a správa; stav prvku ✓ / ⚠ / ✗ se vypíše až po výpočtu (u delších prvků s časem), řádek Geometrie říká, zda je výsledek platné těleso |
| svar koutový a5 hrana … · svar tupý V 60 … · svar děrový Ø12 … · svar tabulka | svary se svarovým kovem a hmotností (kapitola 9) |
| vyber F3 E2 [přidat] · vyber nic · vyber | výběr ploch, hran a vrcholů čísly – stejné jako kliknutí; samotné vyber výběr vypíše |
| vložit "Díl" v x y z [ukotvit] jako "K48" · sestava pružina "P" mezi "A" "B" volná L0 blok Ln tuhost c · sestava pružiny | přezdívka komponenty pro vazby místo #k · pružina mezi komponentami s délkou a silou (kapitola 11) |
| kótovat funkční 26,5 74,175 · kótovat díry tabulka\|souřadnicově\|řetězově · výkres tolerance 74,175 -0,005 · výkres kontrola tolerancí | funkční rozměry, polohy děr a tolerance podle hodnoty nebo id (kapitola 13) |
| výkres razítko šablona=nástrojářská zákazník="…" počet=4 · výkres nepředepsané ISO 2768-mK\|desetinná …\|ne | šablona a pole razítka, nepředepsané tolerance (kapitola 13) |
| předloha "výkres.dwg" · porovnat předloha pohled přední · předloha kontrola kót | kontrola modelu podle výkresu zákazníka (kapitola 15) |
| export skript [cs\|en\|de] [název] | dokument jako textový skript – viz „Dokument → textový skript“ níže |
| uložit · export step · výkres export pdf vše · skica export dxf · sdílet · odkaz | výstupy bez systémového dialogu (viz níže) |
| 2d čára 0,0 100,0 @0,50 · 2d hladina nová OSY barva 1 · 2d stav | příkazy 2D výkresu (kapitola 14) |
| { … } / [ … ] | JSON: celý dokument .mcad, pole prvků nebo jeden prvek – všech 36 typů prvků včetně ploch, plechu, sestav; jeden prvek na jednom řádku lze míchat s textovými příkazy (např. tažení po šroubovici) |

### Příklad: příruba DN50 sedmi řádky

nový díl Příruba DN50 · skica XY: kružnice 165 · vysunout 18 · trubka 88 61 30 v 0 0 18 · díra 18 skrz v 62,5 0 · pole kruhové 4 · srazit 1,5. Protokol pak vrátí rozměry 165 × 165 × 48 mm a objem – agent si ověří shodu s výkresem bez obrázku.

### JSON a JavaScript API

- JSON dokumentu (formát .mcad) dává přístup ke všem typům prvků a sestavám; id a name lze vynechat, sketchId: "$last" odkazuje na poslední skicu. Vložit ho lze do konzole, přes Soubor → Otevřít nebo přetažením. Projekt nad 4 MB se ukládá zabalený (gzip); MCAD ho otevře sám, skript ho nejdřív rozbalí.
- Vstup se zpracuje po řádcích: řádek s JSON prvku může stát kdekoli, i jako první. Protokol je v pořadí řádků vstupu a stav dokumentu se vypíše jednou na konci.
- Během výpočtu vrací window.mcad.progress() počítaný prvek a čas, window.mcad.cancel() výpočet zruší (dokument zůstane beze změny).
- window.mcad pro skripty a rozšíření: run(text), getDocument(), setDocument(json), status(), drawingStatus(), perf() (časy kroků načítání), guide(), commands(), openConsole(), exportFile("step") (soubor jako base64 bez dialogu) – pro Playwright, Selenium nebo Claude in Chrome. Kdo chce i z nabídek ukládat bez dialogu, zapne v Nastavení → Soubory přímé stažení pod výchozím názvem.
- Úplný návod se schématem (TypeScript typy přímo ze zdrojového kódu): /cad/schema-pro-ai.md – stačí ho dát agentovi do zadání (tlačítko „Kopírovat návod pro AI“ v konzoli). Odkaz je i v llms.txt webu.
- Modelování myší jako člověk: Nápověda → „Popisky pro výběr myší“ (Ctrl+Shift+L) zobrazí na viditelných plochách, hranách a vrcholech štítky F1 / E2 / V3 (ve skice P1… a O v počátku). Štítek leží přesně na entitě a nepřijímá kliknutí – klik na jeho střed je klik na entitu. Agent, který ovládá prohlížeč, tak klikne na „plochu s normálou +Z“ bez trefování pixelů; člověku se bez zapnutí nic nemění.
- Všechny prvky stránky mají textové popisky (title / aria-label) a historie prvků je textový seznam, takže agent, který čte stránku místo obrázku, se orientuje. Nic z toho neodesílá data mimo prohlížeč – ochrana dokumentace platí beze změny.

> Doporučený postup pro agenta: otevřít /cad → Nápověda → Textové příkazy → vložit příkazy → Provést → přečíst protokol a stav → opravit řádky ✗ → výstupy textem: export step, výkres export pdf, sdílet (viz „Výstupy z konzole bez systémových dialogů“ níže).

### Skica, vazby a výkres textem

- Entity zadané textem dostávají ve skice id e1, e2… (protokol i stav je vypíší se souřadnicemi). Odkazy: e3 celá entita, e3.a / e3.b konce, e3.střed, e3.p1 bod lomené čáry, počátek.
- vazba kolmo e1 e2, vazba shodně e1.a počátek, kóta délka e1 80, kóta průměr e2 Ø20 (řídicí; referenční jen měří). Po každém řádku se skica vyřeší a protokol napíše Plně určeno / Nedourčeno (N st. volnosti) / Přeurčeno.
- skica plocha F6: … (číslo jako u popisků Ctrl+Shift+L, nebo horní, +X), odsazení N, obráceně; skica rovina "Rovina 1": … na pomocné rovině.
- Výkres: výkres A3 …, kótovat, výkres tolerance Ø40 h6, výkres stav / window.mcad.drawingStatus(). Návod pro AI obsahuje pravidla kótování a tři vzorové příklady (hřídel, příruba, deska).
- Měření textem: měřit F3 (plocha: typ, obsah, normála nebo osa, Ø, díra / vnější válec), měřit E5 (délka hrany), měřit F3 F7 (vzdálenost, úhel, u rovnoběžných ploch vzdálenost rovin, u děr rozteč os), měřit V1 x y z (bod k bodu), měřit těleso (obálka, objem, hmotnost, těžiště; přesné hodnoty platí pro tutéž revizi a stav je pak ukáže místo odhadu ze sítě – strojově V.src=exact:r·…, odhad ze sítě V.src=mesh:r·…; po změně geometrie měření neplatí), měřit díry (všechny díry podle Ø: poloha, skrz / hloubka, směr), měřit válce (vnější průměry s délkou), měřit plocha horní (pravidlem). V sestavě měřit Hřídel:F3 Deska:F1. Pro skripty window.mcad.measure("F3", "F7") vrací čísla. Měření dokument nemění.
- Podle předlohy vždy kontrola 1:1: návod pro AI ukládá agentům před modelováním vypsat všechny kóty předlohy, chybějící kótu nevymýšlet, ale zeptat se (odhadnout z měřítka, nebo ji někdo doplní), a na konci porovnat model a výkres s předlohou kótu po kótě a plochu po ploše a odhady vypsat v závěrečné zprávě.

### Agent zvládne celý CAD textem a přes API

Úpravy hotového modelu textem. V konzoli Textové příkazy (Ctrl+Shift+K) i přes window.mcad.run se dá hotový díl upravovat přímo v otevřené záložce. Historie Zpět přitom funguje a každé provedení příkazů je jeden krok. Prvek se zadává názvem v uvozovkách („Díra 1“), id ze stavu, $last (poslední prvek) nebo @3 (třetí prvek historie). Příkaz upravit "Díra 1" diameter=10 depth=12 (anglicky edit, německy bearbeiten) změní parametry: klíče jsou pole prvku jako u příkazu prvek, fungují i české názvy (průměr, hloubka, počet, úhel), u rozšíření i popisky parametrů. Bez klíčů příkaz vypíše parametry prvku. Celou změnu lze zadat i jako JSON: upravit "Pole 1" {"count": 6}. Hrany a plochy se zadávají čísly (E3;E7), slovem vše nebo pravidlem (edges=horní;kruhové); pravidlo se vyhodnotí na tělese před prvkem, stejně jako výběr ze seznamu ve formuláři. Zápis upravit "Vysunutí 1" distance==h*2 naváže parametr na proměnnou, číslo vazbu zruší. Další příkazy: potlačit / zapnout prvek, smazat "Díra 1" (protokol vypíše prvky, které na smazaný odkazovaly; smazat poslední dál maže poslední prvek), přejmenovat "Díra 1" na "Díra M8", přesunout "Díra 1" před|za "Pole 1", nahoru|dolů [N] nebo na začátek|konec. Skica musí zůstat před prvky, které ji používají, jinak příkaz skončí chybou s důvodem. duplikovat "Díra 1" [jako "Díra 2"]. Posuvník stromu ovládají příkazy strom (výpis historie s čarou posuvníku), strom vrátit za "Skica 1" | před "Díra 1" | na začátek a strom na konec (anglicky tree rollback after|before, tree end, německy baum zurück nach|vor, baum ans ende). Prvky pod posuvníkem se nestaví, nové prvky se vkládají na jeho místo a strom na konec dopočítá zbytek. Poloha posuvníku je v příkazu stav a v hlavičce J (roll=k/n). Export s vráceným posuvníkem hlásí ⚠ out.rolled-back a předat je blokované. Příkazy zpět [N] a znovu [N] fungují jako Ctrl+Z a Ctrl+Y; smazání posledního prvku je smazat poslední. Proměnné spravují příkazy proměnná d = 20 [poznámka "…"], proměnná smazat d a proměnné (výpis s hodnotami). Stavy dílu spravují příkazy konfigurace "Krátká" t=10 [potlačit "Díra 1"], konfigurace aktivní "Krátká" | žádná, konfigurace smazat "Krátká" a konfigurace (výpis). Příkaz stav pak vypíše i řádky Vazby parametrů a Konfigurace. Hotovou skicu otevře příkaz skica "Skica 1"; další řádky (entity, vazby, kóty) pak jdou do ní. Ve skice lze měnit entity (entita e3 cx=10 cy=5 průměr=8, entita e2 pomocná=ano), mazat entity, vazby a kóty (smazat e3 v1 k2 – čísla vazeb a kót vypíše stav), měnit kótu (kóta k1 65, kóta k1 referenční | řídicí), odsazovat (odsadit e1 5 ven [řetězec]) a promítat hrany modelu (promítnout hrany E3;E7 | vše [pomocné]). Všechny příkazy mají anglické a německé tvary (edit, suppress, delete, rename, move, duplicate, undo, redo, variable, config, entity, offset, project edges; bearbeiten, unterdrücken, löschen, umbenennen, verschieben, duplizieren, rückgängig, wiederherstellen, variable, konfiguration, objekt, versetzen, projizieren). Pro skripty jsou k dispozici window.mcad.undo(n), window.mcad.redo(n) a window.mcad.history(). Volání window.mcad.setDocument(dokument, { inPlace: true }) nahradí otevřený dokument jedním krokem historie bez nové záložky.

Sestava textem. Sestavu lze celou postavit a zkontrolovat z konzole Textové příkazy (Ctrl+Shift+K) nebo přes window.mcad – bez klikání do 3D. Příkaz „sestava“ vypíše komponenty s pořadím (#1, #2…), polohou, natočením, ukotvením (⚓) a viditelností; „sestava plochy "Čep" [rovinné|válcové]“ vypíše plochy komponenty v souřadnicích sestavy s čísly F1, F2… (druh, normála nebo osa a průměr, střed, plocha nebo délka). Trvalé vazby se zadávají „sestava vazba kontakt|zarovnat|vystředit|souosost|vzdálenost|úhel|rovnoběžně "A" <plocha> "B" <plocha> [hodnota N] [obráceně]“, kde plocha je číslo (F3) nebo pravidlo (+Z, horní, spodní, největší, nejmenší, válcová, rovinná, Ø10, R5); u Vzdálenosti a Úhlu se bez hodnoty vezme naměřená. Protokol hned napíše stav vazby (ok / konflikt) a novou polohu komponenty. „sestava vazby“ vazby očísluje a „sestava vazba 2 hodnota=8 | obráceně | potlačit | zapnout | smazat“ je upraví; „sestava vazba ukotvit "Deska"“ komponentu ukotví. Vlastnosti komponenty mění „sestava komponenta "Čep" v x y z | posun dx dy dz | otočení rx ry rz | pootočit X 90 | ukotvit | uvolnit | skrýt | zobrazit | barva #e03930 | název "…" | číslo "…" | skupina "…" | materiál ocel“; dále „sestava odebrat | duplikovat | izolovat "X"“, „sestava zobrazit vše“, „sestava pole "X" 4 rozteč 25 [směr Y]“, „sestava pole "X" kruhové 6 [osa Z] [v x y z]“, „sestava zrcadlit "X" YZ“ a „sestava šroub "Deska" Ø9 [matice] [bez podložky] [obráceně]“ (šroub ISO 4762 s podložkou a vazbou Souosost). Podsestavy: „sestava podsestava "A" "B" jako "Vedení"“ a „sestava rozpustit "Vedení"“; díl upravíte přímo v sestavě příkazem „sestava upravit "Čep"“, dalšími příkazy dílu a návratem „sestava hotovo“ (změna platí pro všechny stejné komponenty), kopii v nové záložce otevře „sestava otevřít "Čep"“. „kusovník [strukturovaně] [csv]“ vypíše kusovník jako tabulku, „rám formy 296 346 [dutina 140 180 30] …“ vytvoří rám vstřikovací formy jako průvodce a „záložky“, „záložka "Čep"“ a „zavřít záložku“ pracují s otevřenými dokumenty. Příkazy fungují i anglicky (assembly, bom, moldbase, tabs) a německy (baugruppe, stückliste, formaufbau, registerkarten); pro skripty jsou k dispozici window.mcad.bom(), tabs(), activateTab() a closeTab().

Výkres textem (pro AI agenty a automatizaci). Vše, co jde ve výkresovém prostředí udělat myší, lze zadat i řádkovými příkazy v konzoli Textové příkazy (česky výkres …, anglicky drawing …, německy zeichnung …). Příkazy pracují s aktivním listem: výkres list 2 nebo výkres list "Detail" list přepne (výkres se otevře na něm), výkres list nový "Detail", výkres list přejmenovat 2 "…" a výkres list smazat 2 listy spravují; výkres list A3 dál nastavuje formát listu. Razítko vyplní výkres razítko název="…" číslo="…" kreslil="…" revize="…" datum="…" materiál="…" (číslo, kreslil a revize se uloží i do vlastností dokumentu), tabulku revizí výkres revize B "popis změny" a výkres revize smazat B. Další volby listu: výkres otočení 90, výkres řez XZ poloviční, výkres kusovník ano|ne, výkres balónky ano|ne a kótovat základní (kóty Auto + Ø). Značky nástrojů Poznámka, Drsnost, Geometrická tolerance, Základna a Text: výkres značka drsnost Ra 1,6 na Ø40, výkres značka tolerance kolmost 0,02 A na Ø40, výkres značka základna A pohled přední v 0 0, výkres značka text "Odmastit" v 20 30 – cílem je kóta (popisek nebo id) nebo bod pohledu v mm modelu, který se přichytí ke geometrii jako myš; popisek se sám umístí na volné místo. Ruční kóty: výkres kóta vodorovně|svisle|šikmo pohled přední x1 y1 x2 y2, výkres kóta průměr pohled horní střed 0 0, výkres kóta úhel pohled přední …. Kóty a značky se upravují a mažou podle id z výkresu stavu (výkres upravit a3 odsazení=8 přípona="H7", výkres upravit a5 posun="5 -3", výkres smazat a3, výkres smazat vlastní|vše), detailní pohledy výkres detail přední v 45 10 poloměr 5 měřítko 4:1 a další modely na listu výkres model "Hřídel" pohled horní. výkres stav [list N|vše] vypíše přehled listů, rozsah souřadnic každého pohledu, id kót a značek, razítko a revize; když se nový popisek překrývá s jiným textem nebo přesahuje rámeček listu, protokol to ohlásí řádkem „!“ s radou. Skripty a agenti získají soubor výkresu bez dialogu uložení přes window.mcad.exportDrawing("pdf"|"dxf"|"dwg"|"svg"|"csv"|"png", { sheet, dwgVersion, width }) (výsledek v base64; PNG slouží jako náhled listu) a stav listu přes window.mcad.drawingStatus({ sheet }). Volba „Kusovník nad razítkem“ se nově ukládá do listu výkresu.

Výkres strojařsky (pravidlo pro AI agenty, vlna 23): klíčové údaje – materiál, tepelné zpracování, tvrdost, povrchová úprava, hrany ISO 13715, nepředepsané tolerance a obecná drsnost – jsou vždy v buňkách razítka (výkres razítko tepelné="kalit a popustit" tvrdost="58–60 HRC" povrch="černit" drsnost="Ra 3,2"; šablona ISO 7200 a kompaktní dostanou technický pás razítka). Místní popis plochy je v modelu (poznámka F7 "Brousit") a výkres ho kreslí odkazovou čarou se šipkou; oblastní úprava (úprava F3 tepelná "58+2 HRC" od 10 do 40) je tlustá čerchovaná čára 04.2 s kótou rozsahu a značkou Z1. Nad razítkem smí agent napsat nejvýš 5 krátkých heslovitých řádků v celém výkresu, jen na listu 1 – víc, věty nebo údaj razítka v poznámce skončí ✗ s radou a výkres stav i vyhodnocení listu to hlásí ⚠ (žádné „✓ bez nálezů“). Člověk ve výkresovém prostředí omezen není – panel razítka jen nenápadně poradí.

Kolo 19: zákaz povrchových vad („Bez rysek a vrubů“, „Zákaz rysek a vrubů“) je technická podmínka plochy, ne povrchová úprava – patří k ploše (poznámka F3 "Bez rysek a vrubů") nebo jako řádek poznámky; buňka povrch razítka i úprava F… povrchová ji odmítnou s touto radou. Lokální tolerance označených rozměrů bez jmenovité hodnoty („d a t ±0,1“, „L1 ±0,2“) zůstane lokální poznámkou a nepřepíše nepředepsané tolerance razítka; obecná „Tol. ±0,1“ se do razítka přesouvá dál. Název položky kusovníku (název komponenty, přezdívka, skupina) je jmenná fráze, ne poznámka – smí mít až 100 znaků / 14 slov (věta, pokyn a údaj razítka dál ✗).

Automatizace pro AI agenty – soubory, obraz, výstupy a analýzy. Kromě textových příkazů nabízí window.mcad metody, které nahrazují vše, co by jinak vyžadovalo dialog nebo pohled do 3D okna: importFile({ name, base64 }) (nebo { name, text }, případně objekt File) otevře soubor stejnou cestou jako Otevřít a přetažení – STEP včetně sestav, IGES, BREP, STL, OBJ, 3MF, glTF/GLB, PLY, OFF, DXF, DWG i projekt .mcad (DXF a DWG se otevřou jako 2D výkres); volbou as lze model vložit do otevřené sestavy jako komponentu ("component") nebo DXF / DWG do skici ("sketch") a slib se splní až po dokončení výpočtu s protokolem a stavem dokumentu. screenshot({ view: "iso", width: 1200 }) vrátí obrázek PNG 3D okna (při otevřené skice skicáře) a dočasně umí přepnout pohled, styl, řez, rozložení sestavy i popisky F1 / E2 / V3 – po snímku se vše vrátí; funguje i bez WebGL. select(["F3", "E2"]), selection() a clearSelection() vybírají a čtou výběr podle stejných čísel jako popisky a příkaz měřit (v sestavě comp:Název nebo Komponenta:F3, prvek historie feature:Díra 1). compare() porovná díl s modelem zákazníka (STEP…) a vrátí text, CSV a seznam rozdílových oblastí, share() vytvoří sdílený odkaz, settings() / setSettings() čtou a mění nastavení (např. askWhereToSave: false pro stahování bez dialogu), action("sheet.dxf") spustí akci rozšíření (rozvin DXF / SVG, tabulka ohybů, kusovník řezů, tabulka svarů, tloušťka stěn) a vrátí text i soubory a exportFile("dxf", { sketch }) uloží skicu jako DXF. Nové textové příkazy (česky, anglicky i německy): zobraz drátový | stínovaný | hrany | skryté | průhledný | přizpůsobit, řez X 25 [obráceně] / řez vyp, barva plochy F3 #e03930 (nebo pravidlem: barva plochy horní modrá, … výchozí), akce tabulka ohybů, formařské analýzy analýza úkosů [směr +Z] [min 1] [zobrazit], analýza tloušťky [limit 2], analýza křivosti, analýza zebra, analýza vyp, a nástroje dělicí rovina, vyhazovače Ø 6 rozteč 60 [díry | sestava], chlazení Ø8 hloubka 15 větve 4 přesah 10 [díl | sestava] a smrštění 0,5 (nebo smrštění ABS). Každý příkaz zapíše do protokolu jeden srozumitelný řádek – např. „✓ Úkosy (směr vyhození +Z, min. 1°): Dostatečný 82,1 % · Malý 6,0 % · Svislá stěna 9,8 % · Podkos 2,1 % – nelze vyhodit bez posuvných čelistí“ – nebo českou chybu s nápovědou. Volba „zobrazit“ zapne barevnou mapu v 3D okně, takže ji agent uvidí na snímku. Barva dílu zapsaná jako barva #e03930 už se nebere jako komentář.

### Výstupy z konzole bez systémových dialogů

Agent, který umí jen psát do konzole nebo volat window.mcad.run, dokončí celou práci uvnitř CADu – uložení, export, výkres i sdílený odkaz. Výstupní příkazy nikdy neotevřou okno „Uložit jako“: soubor se rovnou stáhne pod výchozím nebo zadaným názvem a protokol napíše název souboru, velikost a formát. Lze je psát za modelovací řádky v témže vstupu.

| Příkaz (anglicky · německy) | Co udělá |
| --- | --- |
| uložit [název] (save · speichern) | stáhne projekt .mcad; protokol potvrdí, že soubor jde znovu otevřít |
| export step\|stl\|brep\|obj\|glb\|3mf\|wrl\|mcad [název] (export · exportieren) | 3D model; u STEP a BREP se stažený soubor znovu načte jádrem a porovná s modelem (počet těles, plochy mimo tělesa, platnost, objem, obálka) – protokol napíše „věrná kopie modelu“ (jen soubor s objemovým tělesem, bez volných ploch a po přesné kontrole platnosti souboru – do 400 ploch; soubor, který po načtení úplnou přesnou kontrolou neprojde = ✗ out.reload-invalid – rozhoduje soubor, jak ho načte příjemce; totéž bez zápisu kontrola přesně step), nebo co se liší; model nebo soubor bez objemového tělesa = ✗ out.no-solid (i u STL / 3MF), volné plochy vedle tělesa = ⚠ out.free-surfaces; bez kontroly vynechá zpětné čtení, složení modelu se posoudí i tak |
| výkres export pdf\|dxf\|dwg\|svg\|csv\|png [list N\|vše] [název] (drawing export · zeichnung export) | list výkresu (bez udání aktivní list); vše = všechny listy aktivního výkresu v jednom souboru: PDF vícestránkové, DXF / DWG / SVG / PNG jako ZIP s jedním souborem na list. Řádek zápisu je ✓ jen u listu bez nálezu; s nálezem listu (např. ⚠ „Výkres nemá nepředepsané tolerance“) je ℹ „… · nálezy níže“ a v přísném režimu se soubor nezapíše |
| skica export dxf ["Skica 1"] (sketch export dxf · skizze export dxf) | skica jako DXF (bez názvu otevřená, jinak poslední skica) |
| sdílet [celý projekt] [model\|výkres] [jen …] [dní N\|bez omezení] [heslo X] [od "Jméno"] (share · freigeben) | sdílený odkaz jako tlačítko Sdílet (výchozí 10 dní, bez hesla); v konzoli prohlížeče je adresa na řádku URL: …, pod ní kód po skupinách a obsah odkazu: …; v CLI a ve stručném protokolu výpis = L<n> link "<dokument>" url=… mode=… exp=… content=… comp=… sheets=… files=… pro každý odkaz běhu a řádek O posledního odkazu |
| odkaz ověřit [odkaz\|kód] [heslo X] (link verify · link prüfen) | otevře odkaz jako příjemce a nic nezmění: ✓ s režimem, platností a obsahem (komponenty, díly, listy, přílohy), nebo ✗ share.link-broken s důvodem – useknutý (truncated), změněný (corrupt), heslo, platnost, nenalezen; bez odkazu ověří poslední odkaz běhu |
| odkaz (link) | vypíše poslední sdílený odkaz znovu |
| export skript [cs\|en\|de] [název] (export script · export skript) | otevřený dokument jako textový skript <název>.mcad.txt (viz níže); protokol napíše počet řádků, velikost a pokrytí |

Příklad protokolu: ℹ export STEP: Konzola.step · 41 kB · STEP AP214 – staženo (bez dialogu) · kontrola níže (zápis souboru není ✓ – o výsledku rozhodne kontrola) a pod ním ✓ kontrola STEP: soubor znovu načten jádrem – těles: 1, objem 46 701 mm³ (rozdíl 0,0000 %) … → věrná kopie modelu; po příkazu sdílet řádek URL: https://mnastrojarna.cz/s#Ab3kZ9xQ2m (konzole prohlížeče); v CLI (mcad run) a ve stručném protokolu tentýž odkaz jako = L3 link "Konzola" url=https://mnastrojarna.cz/s#Ab3kZ9xQ2m mode=self exp=2026-11-30 view=model pw=0 bytes=1312 chars=36 content=part comp=0 parts=0 sheets=1 files=0 features=5 a řádek O https://mnastrojarna.cz/s#Ab3kZ9xQ2m exp=2026-11-30 mode=self. Tři sdílet v jednom běhu = tři výpisy s třemi adresami (JSON shares[]). Vypnuté úložiště (--share-store off) hlásí ℹ share.store-off a dlouhý odkaz vede vždy na stránku CADu. Popis platí pro protokol MCAD/1 a CAD od vlny 22 (20. 11. 2026); verzi CLI vypíše mcad --version. Stejné výstupy vrací API: await window.mcad.share({ days: 10, password }) → { url, code, exp, mode, … }, window.mcad.save("název"), exportFile("step") a exportDrawing("pdf", { sheet: "all" }). Po několika staženích za sebou se prohlížeč může zeptat „Stáhnout více souborů?“ – to je lišta prohlížeče, stačí ji pro stránku jednou povolit.

### Dokument → textový skript (export skript)

Opačný směr k textovým příkazům: otevřený díl, sestavu nebo 2D výkres uložíte jako textový skript <název>.mcad.txt – stejné příkazy, jaké se píší do konzole. V aplikaci Data → Export → Textový skript (.txt) (také v nabídce Soubor), v konzoli export skript (anglicky export script), pro skripty await window.mcad.script(). Skript vložený do konzole Textové příkazy postaví tentýž model v nové záložce – hodí se k úpravě modelu v textu a novému spuštění, k předání AI agentovi, k porovnání dvou verzí a k učení textových příkazů.

- Co skript obsahuje: každý díl jako blok nový díl "…" – materiál, proměnné, skici s entitami, vazbami a kótami, prvky, konfigurace a výkresy; u sestavy pak nová sestava "…", vložení každé komponenty s polohou a natočením (stejný díl se zapíše jednou a vloží vícekrát), vazby sestava vazba … #1 F3 #2 F7 (komponenty pořadím, i závěs, šířka, drážka a souměrnost podle roviny) a pohybovou studii.
- Přesnost: každý řádek prvku se před zápisem přečte stejně jako v konzoli a porovná s původním prvkem. Co vlastní příkaz neumí, zapíše se obecným příkazem prvek <typ> klíč=hodnota, výjimečně jedním řádkem JSON. Protokol exportu vypíše počet řádků, velikost a pokrytí („183 prvků: 183 vlastním příkazem, 0 obecným příkazem „prvek“, 0 jako JSON“).
- Čísla hran a ploch: po úpravě historie (prvek přesunutý nebo vložený před výběr) se čísla hran a ploch mění. Program je před zápisem ověří jádrem podle otisků a zapíše platná; protokol uvede, kolik prvků ověřil a kolik dostalo jiná čísla.
- Odkazy na dřívější prvky se píší názvem (zrcadlit rovina "Rovina 1", rotovat 90 osa "Osa 1"); potlačení, vazby parametrů a přejmenování míří na poslední prvek (potlačit poslední, upravit poslední size.2==t).
- Jazyk: bez volby se klíčová slova píší v jazyce rozhraní; export skript en nebo de píše klíčová slova anglicky či německy a výslovně uvede každý název prvku, který by rozhraní toho jazyka pojmenovalo jinak – model má pak po přečtení v anglickém nebo německém rozhraní stejné názvy. Český skript přečtený v jiném jazyce rozhraní dá stejnou geometrii, vazby i konfigurace – liší se jen automatické názvy prvků, na které se nic neodkazuje.
- Přehrání výkresu: skript přenáší údaje razítka, tabulku revizí, nepředepsané tolerance, funkční rozměry a volbu Polohy děr. První list obnoví hlavičku ze skriptu. Příkaz výkres hlavička žádná před razítkem odebere šablonu převzatou z nastavení příjemce. Další listy zapisují vlastní rozdíly.
- Položky k doplnění po přehrání: v protokolu a komentářích skriptu vyhledejte řádky ℹ. Týkají se například ručních kót, značek, tolerancí vygenerovaných kót, podkladů skic, barev ploch, importovaných komponent a podsestav. Chytré kóty vzniknou znovu; skript zachovává smazání těch, které dokáže znovu přiřadit. 2D výkres se zapíše jako jeden řádek JSON.
- Doporučená kontrola: po přečtení porovnejte měřit těleso a stav v obou záložkách – objem a obálka každého dílu, počet komponent a splněné vazby musí být stejné.

### Automatizační režim prohlížeče

Když prohlížeč řídí automatizace (Playwright, Selenium, Puppeteer – prohlížeč hlásí navigator.webdriver) nebo má adresa příznak ?agent=1 (např. mnastrojarna.cz/cad?agent=1 pro rozšíření prohlížeče), CAD neotevře žádné systémové okno, na kterém by skript uvízl:

- Tlačítka Uložit projekt, Uložit jako, Ctrl+S, export 3D i export výkresu stahují rovnou pod výchozím názvem. Člověk bez automatizace dialog „Uložit jako“ dál dostane; trvale ho vypíná Nastavení → Soubory.
- Dotazy a potvrzení (hodnota, smazání tělesa…) jsou okna na stránce, ne systémová – Enter = OK, Esc = zrušit.
- Zavření karty s neuloženou prací se v automatizaci neptá.
- Tlačítko Tisk ve výkresu neotevře dialog tisku, ale stáhne stejné listy jako PDF.
- Příznak ?agent=1 si karta pamatuje i po přepnutí jazyka; vypne ho ?agent=0.
- Nepoužívejte jen tlačítka, která otevírají okno systému nebo jiného programu: výběr souboru u Otevřít (soubor předejte přes window.mcad.importFile({ name, base64 })) a v dialogu sdílení „Sdílet…“ a „E-mail“ – místo nich příkaz sdílet.

### Výběr klikem i bez WebGL

Prohlížeč bez grafické akcelerace (například headless Chrome bez grafické karty) kreslí místo 3D okna softwarový náhled. Výběr v něm funguje stejně jako ve 3D okně: klik vybere plochu, hranu nebo vrchol, Ctrl / Shift + klik přidá či odebere, platí filtr výběru a vybrané entity převezmou formuláře prvků (Zaoblit, Skořepina, „+ aktuální výběr“), skica na ploše, měření, řez rovinou plochy i vazby sestav. Fungují i popisky pro výběr (Ctrl+Shift+L, window.mcad.hints(true), clickHint("F3")); bez myši totéž udělá vyber F3 E2 nebo window.mcad.select(["F3", "E2"]). Návod pro AI popisuje i přepínač, kterým se v headless Chromu zapne softwarové WebGL (--enable-unsafe-swiftshader).

### Prvky textem: šikmé vysunutí, úkos s břitem, díry, primitiva, lomené čáry

- Vysunutí ve směru: vysunout 20 směr 1 0 1, směr +X, směr hrana E3, směr plocha F2, směr osa "Osa 1", směr body V1 V5 (směr nesmí ležet v rovině skici). Propad pod úhlem: vysunout skrz odebrat obráceně sklon 25 k +X. Číslo za vysunout se měří podél směru, výška H kolmo na rovinu skici. Ukončení skrz, k tělesu, k dalšímu, k ploše F3, k rovině "Rovina 1" a k vrcholu V3 platí i šikmo.
- Úkos se stranou: úkos 2 = úkos 2 dovnitř (obrys se od roviny skici zužuje), úkos 2 ven (rozšiřuje – u odebrání je to odlehčení). břit N nechá prvních N mm rovných, ostré rohy / zaoblené rohy určí rohy. Otvor střižnice s břitem 3 mm a odlehčením 2° je jeden řádek: vysunout skrz odebrat obráceně úkos 2 ven břit 3.
- Závitová díra: díra závit M8 hloubka 20 v 30 20 vrtá tabulkový vrták Ø6,8; … jádro vrtá malý průměr závitu D1 podle ISO 965-1 (M8 → Ø6,647); díra 6,647 závit M8 … nebo … vrták 6,7 je vlastní průměr – zadaný průměr se zachová a protokol to poznamená. Vrták větší než závit je chyba.
- Dno slepé díry: díra 10 hloubka 12 dno ploché (sedlo pružiny, frézované dno) nebo hrot 120 pro jiný vrcholový úhel vrtáku (60–170°, výchozí 118°).
- Více děr jedním řádkem: každé v je jedna poloha – díra 6,6 skrz v 10 10 v 90 10 v 90 50 12. Dvě čísla = díra začne na povrchu tělesa v tomto místě (napříč osou vrtání), tři čísla = přesný bod x y z; polohy lze míchat. Poloha s jedním nebo čtyřmi a více čísly je chyba řádku s číslem polohy a nevznikne žádná díra. stav vypíše všechny polohy a skutečný směr vrtání (např. „vrtá +Z“ nebo vektor u šikmé díry). Tabulka děr ani měřit díry vnější válce (hřídele, osazení) neuvádějí.
- Závitová díra se zahloubením: díra 6,8 skrz v 20 20 zahloubení 20 7 závit M8 nebo díra závit M8 hloubka 20 kuželové 10 v x y = zahloubení + vrták + závit; zahloubení a kuželové najednou je chyba.
- Primitiva s polohou, osou a operací: kužel 20 0 25 v 0 0 70 osa 0 0,5 -0,866 odebrat (kuželové sedlo se skloněnou osou), válec 10 150 v -50 0 -40 osa 1 0 1 odebrat (šikmý průchod), kužel 12 0 6 na střed kružnice E17 osa -Z odebrat (zahloubení v ústí díry), pružina 22 stoupání 4 závity 5 drát 2 na střed plochy F15 nové těleso "Pružina". Operace je přidat, odebrat, průnik nebo nové.
- prvek nápověda <typ> (také nápověda díra, prvek nápověda sheet.bend) vypíše všechna pole typu pro obecný příkaz prvek a upravit: název, jednotku, povolené hodnoty, výchozí hodnotu a zápis vlastním textovým příkazem. prvek nápověda bez typu dá přehled všech typů.
- Lomená čára čára x1 y1 x2 y2 … [uzavřít|otevřená]: slova uzavřít a otevřená platí vždy. Bez nich zůstane čára, která s dalšími entitami skici tvoří uzavřený obrys, otevřená (je částí obrysu); osamocená čára se uzavře sama a protokol to oznámí řádkem ℹ. Jako dráha tažení nebo žebra se sama neuzavírá nikdy.
- Stav profilu: stav vypíše u skici řádek profil: – a když profil nejde vysunout, řekne proč: otevřený konec, mezera mezi entitami, křížení nebo překryv, vždy s čísly entit a souřadnicemi. Stejný důvod je v chybě prvku.
- Hrany a plochy čísly i pravidlem: zaoblit 2 hrany E3 E7, srazit 1 hrany E5, skořepina 2 otevřít F3 F5, úkos 3 plochy F2 F4; čísla s pravidlem se zužují – hrany E2,E9,E10 svislé vezme jen svislé z vyjmenovaných. Textové příkazy nečtou výběr z okna: vybrané entity zadejte čísly.
- Neznámé nebo nepatřičné slovo v příkazu je chyba řádku s nápovědou – nic se tiše nevynechá.
- Pohybová studie s kolizemi: pohyb motor rotační "Klika" 0..360 krok 5 kolize spočítá polohy všech komponent v každém kroku včetně kontroly kolizí; pohyb stav vypíše rozsah pohybu, kolize po třídách (kroky se skutečnou kolizí, šrouby v závitu zvlášť, první skutečná kolize s instancí a místem) a vazby, které pohyb porušuje, pohyb krok 12 polohy v jednom kroku a pohyb export csv tabulku do protokolu. Přes API window.mcad.motion().

### Běh bez prohlížeče: příkazová řádka mcad

Nejrychlejší cesta: npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad – balík z tohoto webu se stáhne a spustí jedním příkazem, bez instalace: npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad start model "Deska" --out mcad-out → npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad run skript.txt --open mcad-out/Deska.mcad --out mcad-out. AI agent s podporou MCP připojí server npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp (minimální nastavení { "mcpServers": { "mcad": { "command": "npx", "args": ["-y", "mcad", "mcp"] } } }). Licence programu je v souboru LICENSE.txt balíku (zdarma pro osobní i komerční použití), licence knihoven třetích stran zvlášť v THIRD_PARTY_LICENSES.txt.

Bez instalace: vzdálený server https://www.mnastrojarna.cz/mcp – adresu vložíte do nastavení asistenta (Claude, ChatGPT, Codex, Gemini CLI; postup na https://www.mnastrojarna.cz/cad/asistenti). Asistent skript zkontroluje a pošle odkaz s QR kódem. Po otevření ho MCAD hned přepočítá, ukáže výsledek a protokol a vrátí ho asistentovi. Skript z odkazu se počítá stranou: vaše otevřené dokumenty, soubory ani nastavení nevidí a nemění.

Stejné jádro a stejné textové příkazy, které běží v prohlížeči, běží i v Node.js – bez prohlížeče, na serveru nebo v dávce. Skript pro konzoli prohlížeče (window.mcad.run) projde v příkazové řádce beze změny; příkazy, které jen mění zobrazení, se přeskočí s ℹ. Balík se publikuje spolu s webem na adrese /cad/cli/ ve složce pojmenované číslem verze (soubory mcad.mjs, replicad_single.wasm, písma, balíček .tgz pro npx a kontrolní součty SHA256SUMS); aktuální verzi a cesty uvádí /cad/cli/latest.json. Potřebuje Node.js 22 nebo novější.

| Příkaz / volba | Význam |
| --- | --- |
| mcad run skript.txt [--open dokument.mcad …] [--out složka] | jeden běh: otevře dokumenty (.mcad, STEP a další; DWG a DXF jako 2D výkres), postaví je v jádře, zapíše výstupy do složky (výchozí mcad-out) a na standardní výstup vypíše protokol; - místo souboru čte skript ze standardního vstupu |
| --formats auto\|none\|step,stl,pdf,dxf,dwg,svg,mcad | které soubory zapsat; auto = STEP a .mcad hlavního dokumentu a PDF listů, má-li dokument výkres |
| --strict | přísný režim: první ⚠ nebo ✗ běh zastaví (kód 2) a žádný výstup se nezapíše |
| --json · --full · --budget 2048 | protokol jako jeden objekt JSON · celý protokol · jiný rozpočet stručného protokolu v bajtech |
| --timeout 300 · --max-mem 2048 | časový limit v sekundách a limit paměti v MB; bez voleb se řídí samy: čas 300 s bez známky postupu (dokud výpočet postupuje, mez se posouvá, nejdéle 1 hodinu), paměť polovina paměti stroje (2 až 6 GB, nejvýš 70 % volné); zadaná hodnota je pevná (hlídá je samostatné vlákno, takže zaberou i uprostřed dlouhého výpočtu); mez paměti nad pamětí stroje / kontejneru (i --max-mem 0) se sníží na 85 % paměti stroje a CLI to napíše – při vyčerpání skončí běh ✗ run.memory, ne zabitím procesu (kód 137); zabitý běh ohlásí další volání run.killed i s pamětí procesu; ✗ run.timeout / run.memory řekne poslední operaci, jak dlouho běžela, čas od posledního posunu průběhu a poslední použitelný soubor (relace pro --resume nebo poslední výstup); --progress každých 5 s ukáže fázi, číslo prvku a čas od posledního posunu |
| mcad start model\|výkres "název" [--full] | založí zakázku a vypíše krátkou odpověď (zakázka, závazná pravidla, seznam povinných kapitol, další krok); plný text kapitol zapíše do <out>/zakazka-start.txt – přečtěte ho celý; --full vypíše vše na obrazovku |
| mcad overit <výstup> <deník\|projekt.mcad> [--timeout 300] [--max-mem 2048] | doklad původu výstupu přehráním deníku (i přímo z projektu uloženého příkazem uložit uprostřed běhu – model, deník a export jsou téže revize); stejné limity jako run, po vypršení vypíše postup obnovy (výstup zůstává NEOVĚŘENO, příkaz k opakování s vyšším limitem) |
| --share[=model\|drawing] · --share-days N | po běhu vytvoří sdílený odkaz hlavního dokumentu (řádek O protokolu) |
| --lang cs\|en\|de | jazyk hlášek |
| mcad serve [--port 8787] | místní HTTP rozhraní (POST /run se skriptem a soubory v těle požadavku); naslouchá jen na 127.0.0.1 a vyžaduje token |
| mcad selftest · mcad version | kontrola instalace · verze (0.1.0-<otisk>, stejná jako v patičce aplikace a v nabídce Nápověda → O aplikaci) |
| mcad help · mcad help guide · mcad help commands · mcad help cheat · mcad help search <slova> | přehled voleb · celý návod pro AI · seznam textových příkazů · tahák (≤ 5 kB) · hledání v návodu, příkazech a příručce |
| mcad report --status · mcad report --flush | stav automatického hlášení (zda se odesílá a proč ne, odesláno, ve frontě, otisků = jedinečných vad – opakovaná událost téže vady jen zvýší počet) · odeslat frontu hned (kód 0 = vše odesláno, 1 = něco zůstalo ve frontě); --status vypíše druhý řádek se stavy: ve frontě → přijato (příjem potvrdil ID; opakování se stejným ID nic nezdvojí) → převzato / opraveno (vidí jen správce, páteční oprava) a počet událostí vedle počtu různých závad |
| vazby hlášení (kolo 19) | navazující ✗, které jmenují tutéž položku jako dřívější ✗, jdou do hlášení první příčiny (cause=L… follow-ups=…); 3 a víc ✗ jednoho kódu a typu prvku = jedno hlášení (group count=…); první pozdější úspěšný řádek téhož typu = náhradní cesta (retry-ok=L…, v dalším běhu report.retry-ok); každé hlášení nese phase=, scope= a change=; opakované ⚠ material.density-assumed a handover.unsourced = jeden řádek ×N se seznamem ve stručném protokolu, material.density-assumed jedno hlášení na zakázku; stavy verdiktu zakázky (handover.unsourced, handover.blocked, job.active, drawing.asm-incomplete) nejsou závady – do fronty nejdou po jednom, ale jako jeden denní souhrn s počty report.verdict-summary; výsledky kontrol, o které jste si řekli (clash.real, clash.clearance, compare.mismatch), stejně jako jeden denní souhrn report.results-summary |
| vývojová kopie (kolo 19) | CLI, MCP i hák spuštěný z checkoutu zdrojového repozitáře nebo pod vitestem na skutečný příjem nikdy nepošle – hlášení zůstane ve frontě s důvodem „vývojová kopie: skutečný příjem vypnut, nastav MCAD_REPORT_URL“; zkoušky spouštěj přes website/scripts/zkouska.sh (loopback příjem + netguard, který odmítne i proxy tunel ven). npx mncad a stažený mcad.mjs beze změny |

Kódy ukončení: 0 bez chyb · 1 chyby ✗ · 2 přísný režim zastaven · 3 chyba použití nebo souboru · 4 pád výpočtu · 5 časový limit · 6 limit paměti · 130 přerušeno.

Stručný protokol MCAD/1 má pevnou stavbu, stejnou v češtině, angličtině i němčině, aby ho spolehlivě přečetl skript i jazykový model. Má tvrdý rozpočet 2 048 bajtů: chyby mají přednost před varováními, ta před soubory a měřeními; co se nevejde, je v souboru protocol-full.txt ve výstupní složce.

| Řádek protokolu | Význam |
| --- | --- |
| MCAD/1 OK lines=0 ops=0 err=0 warn=0 note=0 t=2.6 | hlavička: výsledek OK / FAIL / STOP, počet řádků skriptu, operací, chyb, varování a čas v sekundách |
| ✗ L2 parse.error chyba zápisu: … | chyba (⚠ = varování) s číslem řádku skriptu a kódem hlášky; L- = bez řádku |
| D "Deska 1" part feat=2/0/0 V=49.5cm3 m=0.389kg bbox=100x50x10 solids=1 valid=1 | dokument: díl / sestava / 2D výkres, prvky v pořádku / s varováním / s chybou, objem, hmotnost a obálka; u dílu počet objemových těles a výsledek kontroly platnosti (valid=1, 0, nebo unchecked = kontrola neproběhla; pak i unchecked=N prvků, které se mezi prvky v pořádku nepočítají), free=N = plochy mimo tělesa, off=N = potlačené prvky (nestavěly se, nejsou mezi prvky v pořádku) |
| F step "Deska 1.step" 20233B | zapsaný soubor s formátem a velikostí |
| O https://… exp=2026-11-24 mode=self | sdílený odkaz s datem konce platnosti |
| Σ docs=1 V=49.5cm3 m=0.389kg files=5 t=2.6 mem=383MB | součet: dokumenty, soubory, čas a paměť |
| J … export=unchecked · P … · ? msg.note soubor: … | hlavička stavu zakázky: při export=unchecked (STEP nad 400 ploch bez přesné kontroly souboru, výkres bez zpětného čtení) řádek P nikdy neradí předat, ale nejdřív kontrola přesně step (přesná kontrola znovu načteného souboru až do 5000 ploch) nebo výkres ověřit výstup; rady ke kontrole začínají „těleso:“ nebo „soubor:“ (JSON agent.advice[].scope) |

### Co příkazová řádka umí a co je jen v aplikaci

- Textové příkazy skriptu provádí stejně jako konzole prohlížeče: modelování (skici, prvky, díry, závity, tělesa, plech, svary, plochy), knihovnu normálií, sestavy (vložit … jako, vazby, pružiny mezi díly, podsestavy), kusovník, kontrola a kontrola sestava, kolize, pohybovou studii včetně kontroly kolizí, měření, výkresy (výkres …, chytré kóty, řezy, razítko, tolerance), předlohu DWG / DXF, 2D výkres (2d …), proměnné, export skript, porovnat step … a sdílení odkazem. Výsledky mají stejné řádky ✓ / ⚠ / ✗ jako v prohlížeči.
- Výstupy jako soubory ve výstupní složce: STEP (se zpětnou kontrolou načtením) a STL, .mcad, výkres všech listů jako jedno vícestránkové PDF (výkres export pdf vše) nebo DXF / DWG / SVG, kusovník sestavy CSV (--formats csv), tabulka pohybu pohyb export csv, textový skript dokumentu, 2D výkres jako DXF / DWG (2d export dwg i --formats dwg) a tisk jeho rozvržení do PDF (2d tisk). Každý zapsaný soubor má v protokolu řádek F.
- Sestava v protokolu: řádek D sestavy uvádí počet komponent a dílů, součet objemů i objem sjednocení, hmotnost, obálku a kolize rozdělené na šroub v závitu, pod hlavou a skutečné.
- Jen v aplikaci v prohlížeči (CLI to vždy řekne, nikdy tiše): příkazy pohledu a zobrazení (pohled, styl, přizpůsobit, výběr, řez v zobrazení) dají ℹ ui.no-view bez účinku; formařské analýzy (dělicí rovina, vyhazovače, chlazení, smrštění), obrázek výkresu PNG skončí řádkem ✗ … host.app-only; předlohu z PDF (předloha "výkres.pdf", vymodelovat podle "výkres.pdf") CLI čte samo; když předlohu nejde připojit, přijde jedna chyba s radou – soubor chybí (file.missing se seznamem vstupů), jiný formát než DWG / DXF / PDF / fotografie (reference.unsupported), nebo PDF v hostiteli bez pdf.js (host.app-only s přechodem do prohlížeče se stejnou zakázkou). Snímky a video pohybu CLI vykreslí samo (ZIP s PNG, video jako ověřené animované PNG s ℹ a nabídkou formátů – MP4 / GIF CLI nevyrábí). Sestava čte pro vazby plochy dílu celé (i díl s tisíci plochami); značky čtyřhranu □ ⌑ se v PDF kreslí čarami.
- Přísný režim --strict zastaví běh na prvním ⚠ nebo ✗ (kód 2) a nezapíše žádný výstup – hodí se pro CI, kde má každé varování zastavit sestavení.
- Příklad: mcad run deska.txt --out vystup --formats step,pdf postaví díl ze skriptu, zapíše STEP a PDF výkresu a skončí kódem 0, když je vše ✓. Hotové projekty .mcad se dál převádějí volbou --open (skript může být prázdný).

## 23. Omezení a poctivé srovnání s desktopovými CADy

Cílem je plnohodnotný CAD pro díly, sestavy a výkresy v prohlížeči. Zde je, kde dnes stojíme vůči ZW3D, SolidWorks, Inventor, Fusion 360 a Onshape.

| Oblast | Mnástrojárna CAD | Desktopová špička |
| --- | --- | --- |
| Skica | číselné zadání u kurzoru, 13 vazeb + 8 kót, automatické vazby, stav určenosti, ořez / odsazení / projekce | srovnatelné; navíc spline s tečnami, bloky, vazba poměru |
| Zadání prvků | 14 voleb bodu, 8 směrů, 12 rovin, 10 os, 8 ukončení vysunutí | srovnatelné |
| Tvarové prvky | vysunutí, rotace, tažení, šablonování (i hladké uzavřené), díry, zaoblení 8 variant vč. setback a eliptického, sražení 5, pole 5 druhů, skořepina, úkos vč. dělicí křivky a stupňovitého, žebro, přímé úpravy | navíc variabilní pole z tabulky; setback přesně jen u rohů z rovin a přímých hran, dělicí křivka po obloucích a splinech přibližně |
| Plochy | 19 příkazů | více nástrojů pro třídu A (křivostní návaznost, úprava řídicích bodů) |
| Plech / svařence | 12 + 8 / 13 příkazů: tvářecí nástroje (žaluzie, prolis, žebro po dráze, výstřih, můstek, lem díry, vodítko), křížový zlom, rozvin DXF se stopou nástrojů, kusovník řezů; svary koutové, tupé s úpravou hran podle ISO 9692-1, děrové a bodové, svarový kov jako těleso s hmotností, značky ISO 2553 na výkrese | knihovny vlastních tvářecích nástrojů, ztenčení materiálu, konfigurátory profilů; tupé svary po křivkách a na trubkách, šikmé T spoje |
| Sestavy | komponenty, podsestavy, 23 druhů vazeb vč. mechanických (ozubení, hřeben, šroub, vačka, kardan), kinematická i dynamická pohybová studie s kolizemi (síly pružin, gravitace, tlumení, dorazy), pružiny mezi díly na klik i do všech děr vzoru, přezdívky komponent, kusovník podle zdrojového dílu, rozložený pohled, rám formy | obecný kontakt těles v dynamice (dorazy jen přes meze vazeb a délku pružiny na doraz), tečnost s kuželem a anuloidem, velké sestavy |
| Výkresy | 7 pohledů, pomocný pohled, řez celý / poloviční / zalomený / natočený / částečný, detail, přerušený pohled, kóty, chytré kóty, drsnosti, GD&T, uložení ISO 286 s tabulkou, tabulka revizí s trojúhelníky a zónami, tabulka děr a souřadnicové kóty pro desky s mnoha dírami, funkční rozměry, tolerance podle hodnoty, razítko ve třech šablonách s logem a nepředepsanými tolerancemi ISO 2768 nebo podle desetinných míst, kusovník, více výkresů jednoho dílu, export všech listů najednou, PDF / DXF / DWG / SVG | natočený řez s více zalomeními, uložení nad 500 mm, chytré kóty i v pomocných pohledech |
| 2D kreslení (2D CAD) | samostatný 2D výkres: příkazový řádek s názvy a zkratkami AutoCADu, zadání souřadnic, 10 režimů uchopení, hladiny, typy čar, úchopy, kóty a kótovací styly, šrafy, tolerance, bloky s atributy, rozvržení s výřezy v měřítku, tisk PDF; čtení i zápis DWG R2000–R2018 a DXF R12–R2018 | navíc uživatelské souřadné systémy (UCS), trasování uchopení, externí reference (XREF), dynamické bloky, tabulky, písma SHX, makra a LISP |
| Formáty | STEP, IGES, BREP, STL, 3MF, OBJ, glTF, PLY, OFF; DXF (R12–R2018) a DWG (R2000–R2018) pro čtení i zápis | navíc nativní formáty konkurence (přes překladače) |
| Knihovna | 141 rodin normálií textem | větší katalogy (Toolbox, Content Center), výrobci |
| Kontrola podle výkresu zákazníka | předloha DWG / DXF / vektorové PDF: výtah kót, děr, kusovníku a razítka, rozpory v předloze, porovnání pohledů s pokrytím v %, kontrola kót předlohy proti modelu – zatím textovými příkazy | obvykle ruční překrytí podkladu nebo samostatný kontrolní software |
| Sdílení | krátký odkaz s desetimístným kódem, šifrování už v prohlížeči, platnost 1–90 dní nebo bez omezení, heslo, zneplatnění; příjemce bez instalace a účtu | správa dat s účty, verzemi a právy (PDM, cloudové projekty), společné úpravy v reálném čase |
| Automatizace | textové příkazy česky / anglicky / německy pro celý CAD, JSON dokumentu, API window.mcad, výstupy bez dialogů, převod dokumentu na textový skript a zpět, režim pro automatizovaný prohlížeč; příkazová řádka mcad pro textové modelování, kontroly a exporty bez prohlížeče | makra a API s plným modelováním bez grafického rozhraní, dávkové úlohy na serveru |
| Výkon | díly a sestavy desítek až stovek komponent v prohlížeči | velké sestavy tisíců dílů |
| Cena a instalace | zdarma, bez instalace, data v prohlížeči | licence v řádu desítek až stovek tisíc Kč ročně |

Známá omezení: setback zaoblení je přesné jen u rohů z rovinných ploch a přímých hran (jinde výchozí roh s ⚠); eliptické zaoblení obecných hran a úkos s nerovinnou dělicí křivkou jsou přiblížení; přechodová plocha a prodloužení G2 jsou přesné ve vzorkovacích bodech a ověřené analýzou návaznosti; úprava řídicích bodů jen u volných neořezaných ploch. Kinematickou pohybovou studii použijte pro polohy z vazeb. Pro síly a hmotnosti je k dispozici režim Dynamika. Vačka se počítá přes síť plochy (±0,002 mm). Tvářecí nástroje nemodelují ztenčení materiálu a nejde přidat vlastní nástroj z dílu. Natočený řez má jedno šikmé rameno, uložení ISO 286 pokrývá rozměry do 500 mm. Okrajové podmínky šablonování se aproximují pomocným řezem. Výkresy z DWG byly ověřeny zápisem a zpětným čtením; u exotických verzí AutoCADu doporučujeme kontrolu. 2D výkres pracuje jen ve světovém souřadném systému, nemá trasování uchopení ani externí reference a písma SHX kreslí nejbližším webovým písmem. Tupý svar s úpravou hran funguje jen po rovné spáře a bodové svary jsou jen značky. Krátký sdílený odkaz chrání desetimístný kód – pro citlivou dokumentaci přidejte heslo. Formařské analýzy, obrázek výkresu PNG a předloha z PDF zůstávají v prohlížeči. Pro video pohybové studie ukládá příkazová řádka mcad animované PNG (APNG). Předloha zákazníka se ovládá jen textovými příkazy a soubor se do dokumentu neukládá. Textový skript dokumentu přenáší parametry razítka; ruční kóty, importované komponenty a podsestavy doplňte po přehrání podle poznámek v protokolu (kapitola 22). U nástrojů téměř tečných k plochám tělesa může zůstat ⚠ – pomůže jasný přesah aspoň 0,01 mm (kapitola 6).

## 24. Vaše data a soukromí

- Modelování, výpočty i export probíhají ve vašem prohlížeči; soubory se na server neodesílají. Výjimky spouštíte vždy sami: tlačítko Poptat výrobu připraví e-mail, který odešlete, a sdílení odkazem nahraje na server kopii dokumentu zašifrovanou už v prohlížeči – klíč je jen v odkazu, server ji nepřečte a po vypršení platnosti ji smaže (kapitola 18).
- Výchozí režim „neukládat“ (NDA): modely, výkresy ani jejich názvy se do prohlížeče neukládají. Rozpracovaná práce existuje jen v otevřené kartě a v souborech, které si uložíte do svého počítače tlačítkem Uložit (kam a pod jakým názvem si vyberete). Po zavření karty v prohlížeči nic nezůstane; při zavírání s neuloženými změnami prohlížeč varuje. Dokumenty uložené staršími verzemi programu se při prvním spuštění smažou.
- Volitelné šifrované úložiště: kdo chce mít nedávné soubory a obnovu rozpracované práce, zapne v Nastavení → Soubory úložiště s heslem. Data se ukládají zašifrovaně (AES-GCM 256, klíč z hesla přes PBKDF2) jen v tomto prohlížeči na tomto počítači – bez hesla je nepřečte ani jiný uživatel téhož PC. Odemčení platí do zavření karty; „Vypnout a smazat uložené“ vše odstraní.
- Nastavení programu (jednotky, myš, zkratky, formát listu) se ukládá nešifrovaně – neobsahuje žádná data z dokumentů.
- Anonymní statistika použití (otevření aplikace, typ prvku) neobsahuje geometrii ani názvy souborů. Podrobnosti v zásadách ochrany osobních údajů na webu.

## 25. Slovníček pojmů

| Pojem | Význam |
| --- | --- |
| Prvek (feature) | jeden krok historie modelu – skica, vysunutí, díra… – s parametry, které lze kdykoli změnit. |
| Skica | 2D profil na rovině tvořený úsečkami, oblouky, kružnicemi… s vazbami a kótami. |
| Vazba | geometrický vztah (vodorovně, tečně, soustředně…) nebo vztah mezi komponentami sestavy. |
| Kóta řídicí / referenční | řídicí mění geometrii, referenční jen zobrazuje hodnotu. |
| Plně určená skica | všechny entity mají nulové stupně volnosti – geometrie je jednoznačná. |
| Booleovská operace | Přidat (sjednocení), Odebrat (rozdíl), Průnik; Nové těleso = bez sloučení. |
| Odkaz (reference) | vazba parametru na geometrii (vrchol, hrana, plocha, rovina) místo pevného čísla; s otiskem přežije změny historie. |
| Pomocná geometrie | rovina, osa, bod, souřadný systém bez hmoty – slouží jako odkaz. |
| Tenká stěna | profil se nevysune jako plný, ale jako stěna dané tloušťky. |
| Rozvin | plechový díl rozložený do roviny s čarami ohybů. |
| Kusovník (BOM) | seznam položek sestavy s počty, materiálem a hmotností. |
| STEP | neutrální přesný formát pro výměnu 3D modelů mezi CADy (ISO 10303). |
| OCCT | OpenCascade Technology – otevřené geometrické jádro, na kterém Mnástrojárna CAD běží. |
| 2D výkres | samostatný dokument pro kreslení v rovině (hladiny, typy čar, kóty, bloky, rozvržení); čte a zapisuje DWG a DXF. |
| Hladina | pojmenovaná skupina objektů 2D výkresu se společnou barvou, typem a tloušťkou čáry; lze ji vypnout, zmrazit, zamknout a vyřadit z tisku. |
| Uchopení (OSNAP) | přichycení kurzoru k přesnému bodu geometrie – koncový bod, polovina, střed, průsečík, kolmo, tečně… |
| ORTHO · polární trasování | omezení směru kreslení na vodorovný a svislý · na násobky zvoleného úhlu. |
| Blok · atribut | pojmenovaná skupina objektů vkládaná opakovaně · proměnný text bloku vyplňovaný při vložení. |
| Rozvržení · výřez | list papíru s rámečkem a razítkem · okno z listu do modelu v přesném měřítku. |
| Modelový · papírový prostor | kreslení ve skutečné velikosti 1:1 · list, na kterém se volí měřítko a tiskne. |
| Kótovací styl | sada nastavení vzhledu kót (text, šipky, přesnost, tolerance); výchozí ISO-25. |
| Mikronávod | bublina u ikony pásu karet: co příkaz dělá, kdy ho použít, postup a tip; u neaktivního tlačítka i důvod. |
| Kód sdílení | deset znaků za # v krátkém odkazu; prohlížeč z něj odvodí šifrovací klíč, na server se neposílá. |
| Břit | rovná část stěny před začátkem úkosu vysunutí – např. střižná část otvoru střižnice před odlehčením. |
| Tabulkový vrták · jádro závitu D1 | průměr vrtáku pro závit podle tabulky (M8 → 6,8) · malý průměr vnitřního závitu podle ISO 965-1 (M8 → 6,647). |
| Úprava svarových ploch | tvar úkosu hran před svařením (I, V, X, U, ½V, K, J…) podle ISO 9692-1. |
| Svarový kov | materiál svaru modelovaný jako samostatné těleso; z jeho objemu se počítá hmotnost svaru. |
| MCAD/1 | stručný textový protokol běhu příkazové řádky mcad s pevnou stavbou a rozpočtem 2 048 bajtů. |
| Funkční rozměr | rozměr, který bude tolerovaný; na výkrese nikdy nebude pomocnou kótou v závorce. |
| Pomocná kóta | kóta v závorce „(42)“ – rozměr, který plyne z ostatních článků řetězu; netoleruje se. |
| Souřadnicové kóty | polohy (např. děr) jako vzdálenosti od jednoho výchozího bodu – „0“ v rohu a hodnoty v jedné řadě. |
| Nepředepsané tolerance | tolerance rozměrů bez vlastní tolerance – třída ISO 2768 (např. mK) nebo tabulka podle počtu desetinných míst; uvádějí se v razítku. |
| Šablona razítka | rozvržení razítka listu: ISO 7200, kompaktní nebo nástrojářská se všemi poli. |
| Přezdívka komponenty | krátké jméno jedné instance v sestavě (např. K48), na které se odkazují vazby místo pořadí #k. |
| Předloha | výkres zákazníka (DWG, DXF nebo PDF) připojený k dílu, podle kterého se model kontroluje. |
| Pokrytí (porovnání s předlohou) | kolik procent čar předlohy leží v toleranci na promítnutém modelu a naopak. |
| Textový skript dokumentu | model zapsaný textovými příkazy (.mcad.txt); vložením do konzole vznikne znovu. |

## 26. Historie verzí

### Opravy z týdne 28. 11.–5. 12. 2026

- Výrobní listy: kontrola velikosti a polohy kapes, výřezů, osazení a zapuštěných prvků. Chytré kóty používají osy souměrnosti, kde určují polohu; patní kružnice ozubení se automaticky nekótuje.
- STEP a sestavy: přesnější zápis rotačních ploch a hran zvyšuje platnost STEP po načtení. Soukolí s uložením je připravené pro rotační motor. Automatické zjemnění kontroluje kolize mezi kroky a výsledek uvádí rozsah potvrzené kontroly. Konfliktní vazba se při otevření sestavy hlásí s důvodem.
- Skripty a sdílení: výkres se přehraje se svou hlavičkou i při odlišném nastavení příjemce. Sdílet odkazem → Živě otevře společnou relaci s pozvánkami k úpravám a k nahlížení.

> Opravy z PR #163: hodnota setbacku na výrobním listu, blokování souboru při zjištěné vadě STEP i v běžném režimu a opravy údajů o vůli mezi kroky v CSV. Dostupnost těchto oprav závisí na nasazené verzi.

| Vlna | Obsah |
| --- | --- |
| 1.–2. (2026) | jádro OCCT v prohlížeči, skica s řešičem vazeb, základní prvky, výkresy PDF/DXF, sestavy, rám formy, proměnné a stavy, import/export |
| 3. | plochy (19), plech (12), svařence (10), pokročilé modelování, knihovna 141 rodin, výkresy s anotacemi a DWG, vazby sestav, formařské analýzy, nastavení a zkratky |
| 4. | výběr entit a inspektor, měření mezi entitami, kontextové nabídky, gizmo, barvy ploch, podsestavy, SEO a výkon webu |
| 5. (listopad 2026) | referenční systém zadání (ukončení, směry, roviny, osy, odkazy s otiskem), 6 + 5 variant zaoblení a sražení, 5 druhů pole, tažení a šablonování s vodicími křivkami, pomocná osa / bod / souřadný systém, výběr ze seznamu, číselné zadání a automatické vazby ve skice, mini lišta, dotykové ovládání, tato dokumentace |
| 5. – zpětná vazba z testu 3. 11. 2026 (III) | náběh závitu jako u závitového kalibru (vybroušený hřbet prvního závitu, plynule do plného profilu); pás karet: větší písmo tlačítek a výrazné názvy skupin (Skica, Tvar, Primitiva, Kreslení, Vazby, Kóty…) |
| 5. – zpětná vazba z testu 3. 11. 2026 (II) | poctivý stav prvku: po každém prvku kontrola objemu/topologie a platnosti geometrie (⚠ „prvek těleso nezměnil“, „neplatná geometrie“, ✗ skořepina beze změny), řádek Geometrie ve stavu, protokol agenta s výsledkem až po výpočtu; závity s jemným stoupáním (M18×1,5), vnitřní závit v díře (prvek Závit i tažení po šroubovici se stranou a náběhem); tažení po spline jako hladká B-spline (forma zůstane solidem); kusovník s označením materiálu a číslem dílu, balónky uvnitř rámu, stav sestavy a kolize v textovém stavu; žádná ztráta rychlých změn ve formuláři ani formátu výkresu; kontrola kót pro rotační díly; poznámka v patičce jen na vyžádání |
| 6. (12. 11. 2026) – test na výkresu oběžného kola a analýza nástrojů | díra skrz jen ve směru vrtání (+ volba oběma směry), průběh výpočtu po prvcích a tlačítko Zrušit, desetkrát rychlejší jádro u dílů s mnoha rotačními plochami a mezipaměť stavby, JSON na prvním řádku konzole; více těles v dílu (Rozdělit, Kopie, Sloučit, Nové těleso); textové příkazy pro všechny prvky (příkaz prvek, oblouk, spline, zaoblení rohu, šikmá díra, tělesa, normálie, vložit, výkres); výběr hran a ploch ze seznamu a pravidlem; vlastní dotaz na hodnotu místo systémového okna; rovina a bod odkazem u prvků rozšíření; vazby sestav ze seznamu ploch; kóty výkresu podle geometrie; dotyk ve skice a nastavitelné zkratky skici; samozhušťovací pás karet |
| 7. (13. 11. 2026) – dokončení testu oběžného kola a analýzy | skica z klávesnice (pevné body, Ctrl+V seznamu souřadnic, živý spline), podklad obrázek/PDF s kalibrací a převodem vektorového PDF na entity; výkres: otočení pohledu, řez bez změny formátu, poloviční řez, více modelů na listu, rychlejší promítání, chytré kóty podle prvků (řetězové kóty, popisy děr ↧ ⌴ ⌵, závity) a textové příkazy výkresu; porovnání s referenčním STEP s mapou odchylek; vazby a kóty skici textem, skica na ploše; otisky vybraných hran a ploch, díra K tělesu; směr a osa odkazem u prvků rozšíření, skryté duplicitní prvky; náhled bez WebGL, řez číslem, rovinou z plochy a obecnou normálou; velké sestavy STEP v lehkém režimu, hláška o úspěchu až po zobrazení modelu; měření textem, kontrola 1:1 podle předlohy; agent ovládá celý CAD textem a přes API (úpravy prvků, zpět/znovu, proměnné, konfigurace, sestava a vazby, výkres a značky, export a snímky bez dialogu); setback a eliptické zaoblení, úkos s dělicí křivkou a stupňovitý, spline s tečnami, hladký uzavřený loft, plochy třídy A, 23 vazeb sestav a pohybová studie, pomocné / zalomené / částečné řezy, přerušené pohledy, uložení ISO 286, tvářecí nástroje a křížový zlom |
| 8. (13. 11. 2026) – krátký sdílený odkaz a svary | sdílení krátkým odkazem přes šifrované úložiště na vlastním webu (dokument se šifruje v prohlížeči, platnost, heslo, zneplatnění, nahrávání po částech, starší odkazy fungují dál); svary: tupé s úpravou hran podle ISO 9692-1 vyříznutou do dílů, děrové / žlábkové a bodové, koutový svar a / z oboustranný, kolem a přerušovaný, svarový kov jako těleso, hmotnost svaru a přídavného materiálu, tabulka svarů se součty, automatické značky ISO 2553 na výkrese, textový příkaz svar |
| 9. (13.–14. 11. 2026) – 2D CAD | nový druh dokumentu 2D výkres: příkazový řádek česky / anglicky / německy se zkratkami AutoCADu, zadání souřadnic, uchopení, ORTHO a polární trasování, hladiny, typy čar, tloušťky, vlastnosti; úpravy (posun až pole, úchopy, oříznout / prodloužit, zaoblit / zkosit), poznámky (odstavcový text, kóty a kótovací styly, odkazy, šrafy, tolerance, drsnost), bloky s atributy, rozvržení A4–A0 s výřezy v měřítku a tiskem PDF / PNG / SVG, import a export DWG R2000–R2018 a DXF R12–R2018; DXF a DWG se otevírají jako 2D výkres; text 2d … |
| 10. (13. 11. 2026) – mikronávody | mikronávod po najetí myší na každou ikonu pásu karet (co dělá, kdy použít, co vybrat, postup, textový příkaz, tip) česky, anglicky a německy; u neaktivních tlačítek důvod; vypínač v Nastavení |
| 11. (14. 11. 2026) – agent v prohlížeči | výstupy z konzole bez systémových dialogů (uložit, export, výkres export, skica export dxf, sdílet, odkaz) s kontrolou STEP znovunačtením, režim pro automatizovaný prohlížeč (?agent=1), výběr klikem v náhledu bez WebGL, předvídatelné uzavírání lomených čar a důvody chyb profilu, výběr hran a ploch čísly i pravidlem |
| 12. (14. 11. 2026) – textové modelování | vysunutí ve směru vektoru nebo odkazu a pod úhlem od normály, úkos dovnitř / ven s břitem a ostrými rohy (otvor střižnice jedním řádkem), závitová díra s tabulkovým vrtákem, jádrem D1 nebo vlastním průměrem, ploché dno slepé díry, primitiva s polohou, osou a operací, prvek nápověda |
| 13. (14. 11. 2026) – opravy tlačítek | 25 oprav chování tlačítek nalezených při psaní mikronávodů; více výkresů jednoho dílu, export a tisk všech listů (vícestránkové PDF, DXF / DWG / SVG v ZIPu) i z konzole, import DXF do otevřené skici |
| 14. (14. 11. 2026) – CAD bez prohlížeče, fáze A | příkazová řádka mcad (run, serve) v Node.js se stejným jádrem: stavba a převod hotových dokumentů, stručný protokol MCAD/1 s rozpočtem 2 048 bajtů, kódy ukončení, limity času a paměti; pohybová studie s přírůstkovou kontrolou kolizí |
| 14. (15. 11. 2026) – CAD bez prohlížeče, fáze B | příkazová řádka provádí všechny textové příkazy skriptu stejně jako konzole prohlížeče (jedna smyčka operací pro prohlížeč i Node.js): modelování, sestavy, výkresy, 2D výkres, měření, pohyb, kontrola, porovnání, sdílení; výstupy jako soubory (vícestránkové PDF, kusovník CSV, 2D DXF / DWG), přísný režim, akceptační brána na syntetickém nástroji se 70 komponentami |
| 16. (14. 11. 2026) – nejkratší sdílený odkaz | odkaz mnastrojarna.cz/s#KÓD (36 znaků místo 67) s desetimístným kódem, který lze nadiktovat nebo napsat na mnastrojarna.cz/s; zneplatněný nebo vypršelý odkaz už neožije, limit hádání kódů |
| Dokument → textový skript (14. 11. 2026) | export dílu, sestavy i 2D výkresu do textového skriptu (Data → Export → Textový skript, příkaz export skript, window.mcad.script()) s kontrolou tam a zpět: pokrytí vlastními příkazy, ověření čísel hran a ploch jádrem, skripty pro české, anglické i německé rozhraní; tato dokumentace doplněná o 2D CAD, sdílení a běh bez prohlížeče |
| 15. (14. 11. 2026) – test 959: díry, výkres, sestava, razítko a předloha | díry: každé „v“ jedna poloha, závitová díra se zahloubením, stav s polohami a směrem vrtání; výkres: odsazení řezu jako u skici (starší zápis s ⚠), ⚠ když se pohledy nevejdou, kóty na 3 desetinná místa, tolerance podle hodnoty i id, funkční rozměry, souřadnicové kóty a tabulka děr pro desky s mnoha dírami, kontrola tolerancí; razítko: šablony ISO 7200 / kompaktní / nástrojářská, logo a další pole, značka promítání, nepředepsané tolerance třídou ISO 2768 nebo podle desetinných míst s upozorněním při exportu; sestava: přesná obálka, pohyb bez falešného natáčení, kusovník podle zdrojového dílu, přezdívky komponent, pružiny se silou; předloha DWG / DXF / PDF zákazníka s výtahem, porovnáním a kontrolou kót |
| 17. (14. 11. 2026) – platná geometrie u téměř tečných řezů | booleovské operace přesně a s tolerancí jen při příznaku vady (s kontrolou výsledku), neplatnost tělesa hlášená u prvního prvku, který ji způsobil, s číslem vadné hrany nebo plochy, další prvky odkazují na původce, varování při nesouladu objemu s nástrojem |
| 21. (15. 11. 2026) – pružiny z tabulky a v pohybu | průvodce Pružina: tlačná, tažná, zkrutná a talířová pružina vyplněním tabulky s výpočtem podle EN 13906-1/2/3 a DIN 2093 (tuhost, délka na doraz, síly, napětí, vzpěr, frekvence, hmotnost), skutečné těleso s přiloženými a broušenými konci, jeden prvek historie, text pružina tlačná … / pružina tabulka, tabulka pružiny na výkrese podle EN ISO 2162-2; Pružina mezi díly na klik i do všech děr vzoru, skutečné vinutí při přehrávání, dynamická pohybová studie (síly pružin, gravitace, tlumení, dorazy, motor tam a zpět) s grafem a CSV – vše i v příkazové řádce |
| 22. (20. 11. 2026) – konzole, sdílení, softwarové zobrazení | konzole Textové příkazy ukáže po běhu stručný souhrn (detail a záznamy s filtrem na vyžádání), historii běhů (nový běh předchozí protokol nepřepíše), stažení JSON a stabilní id záznamů (L36.motion, r3:L36.motion); sestava pole vypíše souhrn místo poloh všech kopií; každý sdílet má v protokolu svou adresu, režim, platnost a obsah odkazu, odkaz ověřit odkaz otevře jako příjemce a odliší useknutý a změněný odkaz od hesla a platnosti; bez WebGL horní lišta neutrálně „Softwarové zobrazení – WebGL není dostupné“ se stavem jádra vedle a úplným seznamem omezení pod „Proč nevidím 3D?“ |
| 20. (15. 11. 2026) – výběr oknem | výběr tažením obdélníku ve 3D okně (díl, sestava, podsestava, náhled bez WebGL), ve skice, ve 2D výkresu i ve výkresu dílu a sestavy: okno zleva doprava / křížení zprava doleva, Ctrl/Shift přidá, Ctrl+Shift/Alt odebere, Esc zruší, živý počet; ve 3D jen viditelné entity (volba i skryté) podle filtru výběru, hrany do zaoblení a plochy do formulářů oknem, měření více entit; volba Levé tlačítko táhne; dotyk podržením; window.mcad.selectBox pro agenty |
| 5. – dodatky (listopad 2026) | sdílení odkazem (WhatsApp, e-mail, Teams; platnost 1–90 dní, heslo, šifrované úložiště pro velké modely), ochrana dokumentace (NDA): bez ukládání do prohlížeče / šifrované úložiště s heslem, záložky více dokumentů (díly, sestavy, výkresy) i na mobilu, dokumentace a příručka PDF v hlavním menu webu a v Nápovědě programu |

## Časté otázky

**Je Mnástrojárna CAD opravdu zdarma a bez registrace?**

Ano. Otevřete mnastrojarna.cz/cad a modelujete. Žádný účet, žádná instalace, žádné omezení počtu dílů. Provozuje ho nástrojárna Mnástrojárna s.r.o.; výdělek máme z výroby dílů, kterou si u nás můžete rovnou poptat, ale nemusíte.

**Umí otevřít soubory ze SolidWorks, Inventoru nebo ZW3D?**

Přímo nativní formáty (SLDPRT, IPT, Z3…) otevřít nelze – jsou uzavřené. Program vám u každého z nich ukáže, jak soubor ve zdrojovém CADu uložit jako STEP; STEP, IGES a BREP otevře s přesnou geometrií a lze na ně navazovat dalšími prvky (díry, zaoblení, přímé úpravy).

**Jak udělám výrobní výkres do PDF nebo DWG?**

Pás Výkres → Nový výkres. Zvolte pohledy a formát listu, doplňte kóty, drsnosti a tolerance tažením, případně řez a detail, a stiskněte PDF, DXF nebo DWG. U sestavy se přidá kusovník s pozicemi.

**Zvládne sestavy a velké rámy forem?**

Ano – komponenty, podsestavy, vazby, kolize, kusovník, rozložený pohled a průvodce rámem vstřikovací formy s normáliemi. Komfortně zvládá sestavy o desítkách až stovkách komponent; výkon závisí na vašem počítači.

**Jak vyberu myší více prvků naráz?**

Tažením obdélníku levým tlačítkem – ve 3D okně, ve skice, ve 2D výkresu i na výkresu dílu. Zleva doprava je okno (vybere jen to, co je celé uvnitř), zprava doleva křížení (i to, čeho se dotkne). Ctrl nebo Shift přidává, Ctrl+Shift nebo Alt odebírá, Esc zruší. Ve 3D se vybírají jen viditelné entity podle filtru výběru (Plocha, Hrana, Komponenta…); hrany pro zaoblení tak vyberete jedním tažením. Kdo chce levým tlačítkem otáčet, přepne to v Nastavení → Myš a ovládání → Levé tlačítko táhne.

**Jak udělám pružinu a půjde použít v pohybu?**

Tvorba → Pružina: vyberete druh (tlačná, tažná, zkrutná, talířová), vyplníte pár řádků tabulky (drát, průměr, volná délka, závity) a CAD sám spočítá tuhost, délku na doraz, síly, napětí, vzpěr a hmotnost podle EN 13906 a postaví těleso jako skutečnou pružinu s broušenými konci. Do sestavy ji vložíte tlačítkem Sestava → Pružina mezi díly (klik na díru a protější plochu, i do všech děr vzoru najednou). V pohybové studii přepnete na Dynamiku – pružiny, gravitace a síly pak díly opravdu hýbou a výsledkem je graf, CSV a největší síla pružiny.

**Jak vložím šroub M8×30 nebo profil IPE 200?**

Stiskněte Ctrl+L a napište „ISO 4762 M8x30“ nebo „IPE 200 1500“. Knihovna má 141 rodin normálií (šrouby, matice, podložky, kolíky, ložiska, ozubená a řetězová kola, řemeny a řemenice, profily, pružiny, normálie forem, lineární technika, pneumatika, potrubí).

**Je rozhraní i v angličtině nebo němčině?**

Ano. Anglická verze běží na mnastrojarna.cz/en/cad, německá na mnastrojarna.cz/de/cad; přepnout lze také v Nastavení → Jazyk rozhraní (volba se pamatuje v prohlížeči). Přeložené jsou pás karet, formuláře, hlášky jádra, knihovna normálií, razítko výkresu i textové příkazy – konzole rozumí příkazům česky, anglicky i německy (např. „box 100 60 12“, „quader 100 60 12“). Dokumentace je zatím česky; stránky /en/cad/documentation a /de/cad/dokumentation shrnují ovládání.

**Funguje na mobilu a tabletu?**

Ano. Nabídky a formuláře se na telefonu otevírají jako spodní listy, model otáčíte prstem, dlouhý stisk nahrazuje pravé tlačítko. Pro delší práci doporučujeme počítač nebo tablet s klávesnicí.

**Funguje offline?**

Po prvním načtení běží výpočty i export lokálně v prohlížeči. Pro načtení aplikace a knihovny písem je potřeba připojení; rozpracovanou práci si ukládejte do souboru (ve výchozím režimu se v prohlížeči nic neuchovává).

**Kde jsou moje soubory uložené? Uvidí je někdo jiný?**

Jen tam, kam si je sami uložíte (.mcad, STEP, PDF…). Ve výchozím režimu CAD do prohlížeče nic neukládá – po zavření karty rozpracovaná práce zmizí, takže dokumentaci pod NDA neuvidí nikdo další ani na sdíleném počítači. Kdo chce obnovu práce a nedávné soubory, zapne šifrované úložiště s heslem; bez hesla jsou data nečitelná. Na server nic neposíláme – s výjimkou e-mailu, který sami odešlete tlačítkem Poptat výrobu, a sdílení odkazem, kdy na server jde jen kopie zašifrovaná už ve vašem prohlížeči.

**Co znamená, že odkazy „přežijí změnu historie“?**

Když vyberete plochu nebo hranu jako cíl (např. vysunutí k ploše), program si uloží její otisk – typ, střed, velikost. Změníte-li dřívější prvek a plochy se přečíslují, odkaz se znovu najde podle otisku a prvek se nerozbije.

**Jak zadám délku a úhel úsečky číslem?**

Ve skice stiskněte l, klikněte na první bod a začněte psát: 50, Tab, 30, Enter – vznikne úsečka 50 mm pod 30° i s kótou (je-li zapnuto Kótovat při kreslení). Fungují také zápisy 50<30, x;y a @dx;dy.

**Umí plechové díly a rozvin?**

Ano – záložka Plech: základní plech, ohyby z hrany, lemy, ohyb podle čáry, výřezy, rohové úlevy, prolisy; Rozvinout a export rozvinu do DXF/SVG, tabulka ohybů.

**Lze CAD použít komerčně a pro výuku?**

Ano, bez omezení. Výstupy (STEP, PDF, DXF, DWG) jsou vaše. Školy a kroužky vítáme – dokumentace a program jsou kompletně česky.

**Jak poptám výrobu dílu?**

Tlačítkem Poptat výrobu v titulní liště: připraví se STEP aktuálního dílu a e-mail s předvyplněným předmětem. Vyrábíme prototypy, náhradní díly do jednoúčelových strojů, nástroje a přípravky, typicky 1–99 ks, včetně konsignace.

**Co dělat, když prvek zčervená s chybou?**

Klikněte na prvek v historii – pod ním je česká hláška, co je špatně (např. příliš velký poloměr zaoblení, otevřený profil skici, cílová plocha za rovinou skici). Upravte parametr nebo výběr; ostatní prvky se přestaví automaticky.

**Jak pošlu díl kolegovi nebo zákazníkovi, aby se na něj jen podíval?**

Tlačítko Sdílet (horní lišta) → Kopírovat odkaz, nebo rovnou WhatsApp / E-mail. Příjemce odkaz otevře v prohlížeči bez instalace – vidí snímek dílu, sestavy i výkresů, může měřit, řezat a uložit si kopii. Platnost nastavíte na 1–90 dní (výchozí 10) nebo bez omezení, volitelně s heslem. Odkaz je krátký (mnastrojarna.cz/s# a deset znaků), dá se i nadiktovat. Dokument se zašifruje už v prohlížeči a na server jde jen šifrovaný obsah – klíč je v části odkazu za #, kterou prohlížeč na server neposílá. Krátký odkaz a QR kód vzniknou i u velkých dílů a sestav (do 200 MB po kompresi); větší pošlete jako přílohu .mcad nebo STEP.

**Program hlásí „3D okno nelze spustit“ – co s tím?**

Prohlížeč neposkytl WebGL (grafickou akceleraci), kterou 3D zobrazení potřebuje. Zapněte v prohlížeči grafickou akceleraci (Chrome/Edge: Nastavení → Systém; Firefox: Výkon) a restartujte ho, nepracujte přes vzdálenou plochu či virtuální stroj, aktualizujte ovladač grafiky, případně zkuste jiný prohlížeč nebo zařízení. Zbytek programu (nabídky, soubory, 2D skica, výkresy) funguje dál; tlačítko Zkopírovat diagnostiku připraví pro podporu údaje o prostředí bez dat dokumentu.

**Může CAD ovládat AI agent (ChatGPT Agent, Claude) nebo skript?**

Ano. Nápověda → Textové příkazy (Ctrl+Shift+K): příkazy jako „kvádr 100 60 20“, „díra 8,5 skrz v 20 30“, „zaoblit 2 hrany svislé“ nebo rovnou JSON dokumentu; protokol vrátí ✓/✗ s důvodem a textový stav dokumentu (rozměry, objem, prvky), takže agent nepotřebuje číst obrázek. Pro skripty je k dispozici window.mcad (run, getDocument, setDocument, status). Návod a úplné schéma: /cad/schema-pro-ai.md. Výstupy (uložit, export step, výkres export pdf, sdílet) jdou zadat textem bez systémových dialogů. Pro člověka se nic nemění.

**Proč výkres neuvádí ISO 2768 ani sražení hran? Dříve tam byly.**

Výrobní požadavky jsou konkrétní technické údaje, které by na výkres neměly přijít bez vědomí konstruktéra. Výkres proto standardně uvádí jen „Rozměry v mm“; nepředepsané tolerance (např. ISO 2768-mK) a opracování hran (např. srazit 0,5×45°) vyplníte v razítku – každé zvlášť, kdykoli lze smazat. Tlačítko „Doplnit obvyklé“ je vyplní jedním klikem. Nepředepsané tolerance se vybírají třídou ISO 2768 nebo tabulkou podle počtu desetinných míst; výkres dílu bez nich panel Razítko označí ⚠ a export to ohlásí.

**Sestava je z mých vlastních podsestav (.mcad). Proč u ní je Neověřeno, nebo S importem?**

Vlastní soubor .mcad není cizí import. Štítek „Nativní – ověřeno přehráním“ ale sestava dostane až po ověření (příkaz `zakázka ověřit`): program znovu provede deník zakázky sestavy i každé vložené podsestavy a porovná každý díl a jeho polohu. Podsestava bez zakázky, ručně upravený soubor nebo zkrácený deník znamenají „Neověřeno“ a program řekne, která podsestava to je. „S importem“ je sestava, ve které je kdekoli – i uvnitř podsestavy – těleso z cizího souboru (STEP, BREP, STL…).

**Jak dostanu do razítka materiál jako „ČSN 11 423“, když v nabídce je jen Ocel, Nerez…?**

Nabídka Materiál určuje třídu (hustotu) pro hmotnost. Pod ní je pole „Označení materiálu (razítko)“ – volný text, který se uloží do dokumentu, přenese sdíleným odkazem i souborem .mcad a zobrazí v razítku výkresu. Stejné pole je přímo v razítku výkresu. Pozná-li se z označení třída (ČSN 11 423 = ocel, 1.4301 = nerez, EN AW-6082 = hliník), nastaví se podle ní i třída hustoty a pod polem se ukáže ℹ „materiál „ČSN 11 423“ zařazen jako Ocel (7.85 g/cm³)“. Nepozná-li se (např. Hardox 400), hmotnost se neuvede a pod polem je ⚠, že hustota není známá – zvolte třídu v nabídce, nebo napište vlastní hustotu či hmotnost kusu. Zvolili-li jste už dřív jinou třídu než ocel, počítá se podle ní jako předpoklad. Textový příkaz „materiál ČSN 11 423“, „sestava komponenta "X" materiál "ČSN 11 423"“ i pole Materiál v razítku výkresu používají totéž pravidlo a tytéž kódy v protokolu (ℹ material.class / ⚠ material.density-assumed); u označení, ze kterého se třída nepozná, není ✓ ani u dílu, ani u komponenty – jen řádek „→ … uložen jako označení do razítka“ a ⚠. Zvolíte-li v nabídce (nebo textem `materiál nerez`) jinou třídu, než ke které označení patří (ČSN 11 423 = ocel), označení zůstane, ale pod polem i v protokolu je ⚠ material.class-conflict – označení a hustota si odporují; opravte jedno, nebo druhé.

**Prvek je zelený, ale model se nezměnil / STEP se nedá uložit. Proč?**

Stav prvku má oddělené úrovně: přijetí příkazu (šedé → „… – výsledek po výpočtu níže“, to ještě není výsledek), vznik prvku, účinek operace proti nástroji (např. „úběr 352,1 mm³ (>99 % nástroje)“) a konečné těleso („těleso platné“ / „těleso nezkontrolováno (důvod)“). Úprava, smazání nebo změna proměnné je nejdřív jen přijatá; ✓ / ⚠ / ✗ přijde po přepočtu na řádku té úpravy a řádek s chybou nikdy nemá zároveň ✓. Velké těleso, jehož platnost se nekontrolovala, není zelené – ve stromu prvků má šedý otazník a v protokolu ℹ. Načtený dokument (soubor, JSON) je také nejdřív jen přijatý; „dokument … postaven: prvků N, bez ⚠ a ✗“ se vypíše až po ověřovací stavbě. Po každém prvku program porovná objem a topologii tělesa a zkontroluje platnost geometrie (BRepCheck); prvek, který má dát objemové těleso a dá jen plochu nebo plášť, skončí červeně. Prvek, který těleso nezměnil (nástroj mimo těleso), nebo jehož výsledek má sebeprotínající plochy, dostane oranžové ⚠ s vysvětlením v historii, ve formuláři i ve stavovém řádku; operace, kterou jádro neprovede (např. skořepina přes zaoblené plochy), skončí červeně a těleso zůstane. Varování o neplatné geometrii stojí u prvního prvku, který ji způsobil, a jmenuje vadnou hranu nebo plochu; prvky za ním odkazují na něj („Těleso je neplatné už od prvku …“). Stav dokumentu (konzole „stav“) má řádek Geometrie: platná / neplatná / bez objemového tělesa.

**Jak udělám jemný závit M18×1,5 nebo závit v díře?**

Prvek Závit přijímá hrubé i jemné stoupání (nabídka nebo text „M18×1,5“); zaškrtnutí Vnitřní závit (v díře) ho umístí do díry (kružnice jádra se pak kótuje M18×1,5). Díra se závitem má stejnou nabídku a jádro dopočítá. Skutečnou šroubovici dá Plochy → Tažení po šroubovici: profil Závit 60°, volba Vnější (na válci) / Vnitřní (v díře), poloměr = povrch, kde závit začíná, hloubka jde do materiálu; Náběh (otáček) vybrousí hřbet prvního závitu jako u závitového kalibru – od začátku až na dno drážky, během zadaných otáček se zvedá do plného profilu. Na výkrese se modelované závity kreslí zjednodušeně podle ISO 6410 – hladký válec / díra s označením M18×1,5 (přesná projekce šroubovice by trvala minuty); ve STEP je skutečná šroubovice.

**Jak zadám skutečnou šroubovici z označení závitu a jak poznám, že drážka řeže povrch?**

Ve formuláři prvku Závit zvolte Provedení: Kosmetický (jen výkres), Drážky (zjednodušeně, bez stoupání) nebo Šroubovice – skutečná šroubovice z označení (M18×1,5), se stejnými čísly jako Tažení po šroubovici s vyplněným polem Závit z katalogu. Textem: „závit M18×1,5 délka 20 šroubovice“ (označení smí mít i mezery: „m18 x 1,5“). Stoupání mimo řadu ISO 261 (např. M18×3) se postaví, ale prvek dostane ⚠. Program ověří, že drážka řeže válec nebo díru: tečná špička profilu, drážka celá v materiálu (skrytý kanál) nebo drážka obrácená ke stěně jen špičkou dají ⚠ s radou, jakou stranu a poloměr zadat. Platnost tělesa po stavbě je rychlá kontrola – ve stavovém řádku je čip „platné · rychlá kontrola“; kliknutím (nebo příkazem „kontrola přesně“) spustíte přesnou kontrolu. Před exportem STEP do 400 ploch proběhne přesná kontrola sama a export model nijak neupravuje.

**Jak příště otevřít velkou sestavu rychleji, i na jiném zařízení?**

Program se u velké sestavy sám zeptá v rohu okna, jestli má uložit její zobrazení; kdykoli totéž nabízí Soubor → Rychlé znovuotevření sestavy…. Volba „Jen do tohoto zařízení“ nic neposílá. „Ano, do cloudu“ (až bude zapnuté) pošle jen zašifrované zobrazení dílů bez názvů, čísel výkresů a původního souboru; po 10 dnech se samo smaže. Pak můžete vzít odkaz nebo QR kód a sestavu si prohlédnout třeba na telefonu. Klíč je součástí odkazu – posílejte ho jen tomu, komu sestavu chcete ukázat. Dobu, seznam uložených sestav, smazání i vypnutí dotazu najdete v Nastavení → Soubory. K přesné práci (měření, vazby, export) otevřete původní soubor.

**Velká sestava se při otáčení seká. Co s tím?**

Model se počítá a kreslí ve vašem počítači, po internetu při otáčení nic nejde. Když se sestava začne sekat, program pozná příčinu a jednou nabídne pomoc; totéž je kdykoli v Zobrazení → Odlehčit. Nestíhá-li grafika, zapněte „Při otáčení jen velké díly“: během otáčení se kreslí jen největší díly a po zastavení se ukážou všechny, obraz zůstává ostrý. Pomůže i „Skrýt normálie“ nebo „Ukázat jen vybranou podsestavu“; skrývá se jen na obrazovce, v sestavě, kusovníku i exportu díly zůstávají. Dochází-li paměť, uložte sestavu do počítače (Soubor → Rychlé znovuotevření sestavy…): příště se otevře rychleji a s menší pamětí, po načtení stránky i bez internetu. Samotné otáčení uložení nezrychlí a sestavu z pár stejných dílů v tisících kusů (třeba šroubů) také ne; na to vás program upozorní. Uložené sestavy smažete v Nastavení → Soubory. Textem: „zobraz odlehčit pohyb“, „zobraz odlehčit vyp“, „mezipaměť smazat počítač“.

**MCAD píše, že kreslí bez grafické karty. Co to znamená?**

Prohlížeč se ke grafické kartě nedostal, proto velké sestavy kreslí procesor. Otáčet, vybírat i řezat jde dál, jen drobné díly mohou při rychlém otáčení na okamžik zmizet; po zastavení je obraz úplný a ostrý. S kartou je to plynulejší. Ve Windows otevřete Správce zařízení → Grafické adaptéry: zakázanou kartu povolte, u karty s vykřičníkem přeinstalujte ovladač od výrobce počítače. V Chromu a Edgi pak v Nastavení → Systém zapněte grafickou (hardwarovou) akceleraci a prohlížeč spusťte znovu. Vzdálená plocha kartu často nepoužije.

**Export velké sestavy skončil „out of memory“ nebo STEP po načtení hlásí neplatné těleso. Co s tím?**

„out of memory – jádru CAD došla paměť (halda … MB z … MB)“ znamená, že výpočetnímu jádru v prohlížeči nebo v CLI došla paměť – nejde o vadu modelu. Exportujte sestavu po podsestavách nebo po dílech, zavřete ostatní dokumenty a export opakujte. Export model staví jen jednou (i když se před ním znovu přehrává deník úlohy) a výsledek přesné kontroly platnosti se pro stejnou geometrii a stejné jádro použije znovu – řádek platnosti pak končí „výsledek z mezipaměti (stejná geometrie, jádro i metoda)“. Kontrola souboru je svázaná s otiskem souboru (SHA-256), takže platí jen pro ten jeden soubor. Zápis STEP zkracuje křivky hran na plochách (pcurve) na délku hrany, aby díly s posunutou osou, dírami a poli děr zůstaly po opětovném načtení přesně platné bez zvyšování tolerance. Pokud je neplatné těleso jen z importovaného souboru, hláška to řekne: vada je ve vstupním souboru – vyžádejte opravený soubor nebo díl postavte nativně.

**Stačí automatické kótování pro výrobní výkres?**

Ne – „Auto + Ø“ je pomocný základ (celkové rozměry, průměry děr, závity). Funkční kóty, tolerance (H8, g6, ±0,1) a drsnosti doplní konstruktér – tolerance z geometrie odvodit nelze. Tlačítko „Kontrola kót“ ve výkresu porovná kóty na listu s výsledným dílem – velikosti i polohy prvků (u rotačních dílů průměry a délky osazení, závity, drážky, zaoblení; délka průchozího řezu ani pomocné nástrojové těleso se nenabízí) – a vypíše, co chybí a co nezkontrolovalo; toleranci zapíšete u kóty do pole „přípona“. Poznámka „Nekótované rozměry dle 3D modelu“ se na výkres nedoplňuje sama – zapnete ji v razítku (Poznámka v patičce).

**Umí otevřít a upravit výkres DWG nebo DXF jako AutoCAD?**

Ano. Soubor DWG (R2000–R2018) nebo DXF (R12–R2018) přetáhněte do okna nebo otevřete přes Ctrl+O – načte se jako 2D výkres s hladinami, bloky, kótami a rozvrženími. Kreslíte a upravujete příkazovým řádkem (čára, kružnice, oříznout…, i zkratkami L, C, TR) nebo myší, s uchopením, ORTHO, hladinami a typy čar; přidáte kóty, šrafy a texty, vytisknete do PDF v přesném měřítku a uložíte zpět do DWG nebo DXF ve zvolené verzi. Externí reference (XREF) se nenačítají a písma SHX se kreslí nejbližším webovým písmem. Návod je v kapitole 14 dokumentace.

**Je krátký sdílený odkaz bezpečný? Co je uloženo na serveru?**

Na serveru je jen dokument zašifrovaný už ve vašem prohlížeči (AES-256). Klíč se odvozuje z desetimístného kódu, který je v odkazu za znakem # – tu část adresy prohlížeč na server nikdy neposílá, takže server obsah nepřečte; po vypršení platnosti (1–90 dní) nebo po zneplatnění ho smaže; s platností bez omezení ho drží, dokud odkaz nezneplatníte. Kód má přibližně 4 × 10^17 kombinací, jeho zkoušení brzdí záměrně pomalý výpočet a limit dotazů. Platí ale, že kdo má odkaz, dokument otevře: pro citlivou dokumentaci přidejte heslo, pošlete ho jinou cestou a zvolte krátkou platnost. Kdo nechce na server posílat ani šifrovaná data, zvolí v dialogu „jen v odkazu (bez serveru)“.

**Jde CAD spustit bez prohlížeče – ze skriptu nebo na serveru?**

Ano. Příkazová řádka mcad pro Node.js 22 nebo novější provádí textové příkazy nad stejným jádrem jako prohlížeč. Příkaz mcad run skript.txt --out vystupy postaví model, provede kontroly a uloží požadované exporty. Hotový dokument .mcad načtete pomocí --open. Pro automatizaci lze využít JSON protokol a návratový kód. Předlohu z PDF, obrázek listu PNG a formařské analýzy zpracujte v prohlížeči. Balíček je na /cad/cli/ a příklady v kapitole 22.

**Co jsou bubliny u ikon a dají se vypnout?**

Mikronávody: po najetí myší na ikonu pásu karet (na dotyku dlouhým stiskem) se ukáže, co příkaz dělá, kdy ho použít, co vybrat, postup v několika krocích a tip; u neaktivního tlačítka i důvod, proč nejde použít. Jsou česky, anglicky i německy. Vypnete je v Nastavení → Obecné → Mikronávody u ikon.

**Jak udělám otvor střižnice s břitem a odlehčením?**

Jedním vysunutím: skica otvoru na střižné ploše, Odebrat, Skrz vše, v pokročilých volbách Úkos 2° se stranou Ven a Břit 3 mm. Otvor má prvních 3 mm rovné stěny a pod nimi se rozšiřuje o 2°, takže výstřižek volně propadne. Textem: „vysunout skrz odebrat obráceně úkos 2 ven břit 3“.

**Jak převedu hotový model na textové příkazy?**

Data → Export → Textový skript (.txt), v konzoli příkaz „export skript“, pro skripty window.mcad.script(). Vznikne soubor .mcad.txt se stejnými příkazy, jaké se píší do konzole Textové příkazy – díly, skici, prvky, proměnné, sestava s polohami a vazbami, pohybová studie a výkresy. Vložený do konzole postaví tentýž model v nové záložce. Ruční kóty výkresu, komponenty z importovaných souborů a podsestavy se nepřenášejí; protokol exportu vypíše, co chybí. Podrobnosti v kapitole 22 dokumentace.

**Jak zkontroluji model podle výkresu zákazníka v DWG nebo PDF?**

Připojte výkres jako předlohu: v konzoli Textové příkazy tlačítkem Připojit soubor… a příkazem předloha "výkres.dwg" (DWG, DXF nebo vektorové PDF). Příkaz porovnat předloha pohled přední položí promítnutý model přes pohled předlohy a vrátí pokrytí v procentech a odchylky s polohou, předloha kontrola kót změří kóty předlohy v modelu (✓ / ✗). Už při připojení CAD upozorní na rozpory v předloze, např. kótu, jejíž text neodpovídá nakreslené geometrii. Podrobnosti v kapitole 15 dokumentace.

**Prvek má ⚠ „Výsledek operace neodpovídá průniku tělesa s nástrojem“. Co s tím?**

Nástroj je téměř tečný k ploše tělesa nebo končí přesně na jeho hraně – typicky souřadnice opsané z výkresu na 4–6 desetinných míst. Kontrolní výpočet (opakování s malou tolerancí nebo průnik tělesa s nástrojem) dal jiný objem než přesná operace, proto program ponechal přesný výsledek a prvek označil; hláška uvádí obě hodnoty v mm³. Posuňte nástroj tak, aby plochy tělesa jasně protínal (aspoň o 0,01 mm), nebo aby s nimi splýval přesně; rovinu skici zadejte úhlem nebo odkazem na plochu místo zaokrouhlených vektorů.
