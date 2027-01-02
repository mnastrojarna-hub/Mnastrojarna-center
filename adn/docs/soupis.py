"""Writes adn/docs/18-soupis-pokusu-a-rozhodnuti.md: the one narrowing list of the research (decided / closed / being
decided / not done), the owner's ideas one by one, and the register of all series.  Arguments: OUT NOW.  The three
results that were still running are passed in a small json file (third argument) so that the page, the plan and this
document say the same thing."""
import json, sys

out, now, extra = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3], encoding="utf-8"))
P, N = "převzato", "naše"

DECIDED = [  # part, source, number, measured on
    ("Hotový velký model ve 4 bitech na váhu", P, "paměť 3,5 až 4× menší při asi 99 % kvality", "cizí měření"),
    ("Směs odborníků: otázka rozsvítí jen část sítě", P, "počítá se asi pětina až desetina vah", "cizí měření"),
    ("Obsluha: víc dotazů naráz, schovaný začátek zadání, psaní napřed", P, "2 až 4× víc odpovědí z jedné karty", "cizí měření"),
    ("Fakta leží v paměti s vyhledávačem, ne ve vahách", P + ", naše potvrzení", "dohledání 87,5 % proti 50 až 59 % po doučení do vah; u nás Qwen s 1,5 mld. vah, pamětí a hrubými vahami 31,3 % proti neupravenému se 7 mld. vah 27,8 %", "skutečné modely (G1, G2)"),
    ("Model se učí paměť číst (a říct „nevím“)", P + ", naše potvrzení", "Qwen2.5 se 3 mld. vah 31,6 → 57 až 58 %", "skutečný model (G1)"),
    ("Při učení se paměť občas ruší: síť pak ví, kdy neví", N, "o třetinu až polovinu méně chyb mezi odpověďmi (3 pořadí učení)", "umělý svět (G1b)"),
    ("Tři vrstvy jistoty u záznamu, zamčená vrstva ověřených konstant (nápad majitele)", N, "ověřenému záznamu model uvěří v 93,2 % (kontrola 45,2 %)", "skutečný model (G1)"),
    ("Jistota záznamu roste z oprav, ne z verdiktů; strop 97 % (nápad majitele)", N, "paměť z 56 na 96 % správně; mylných záznamů 4× až 15× méně", "umělý svět"),
    ("Jistota v procentech u odpovědi: řetěz kroků i dva svědci (nápad majitele)", N, "řetěz: 1,9 bodu od skutečnosti (přesná síť) a 2,2 bodu (1 bit); dva svědci: přesná síť 1,7 bodu, souhlas jistotu zvedá a odpor snižuje; síť na 1 bit dva svědky zatím neumí", "umělý svět (G18, 4. a 5. vlna)"),
    ("Pravidla (zákony) a postupy leží v paměti vedle faktů (nápad majitele: druhá vrstva paměti)", "princip " + P + " (knihovna pravidel); " + N + " je měření megabajtů", "síť na 1 bit, 0,0064 MB, odvodí 100 %, i podle zákona zapsaného nebo přepsaného po učení; 10× víc zákonů stejná síť", "umělý svět (G18)"),
    ("Postupy se píší s mezikroky", P + ", naše potvrzení", "s mezikroky 100 %, bez nich úroveň hádání", "umělý svět (G18, 3. vlna)"),
    ("Úvaha přes víc faktů: fakta do zadání z paměti, ne z vah", P, "z vah úroveň hádání, ze zadání ano; u nás 17 sítí ze 17 v souladu", "cizí měření + G1d, G12"),
    ("Model se třemi hodnotami váhy jako čtenář paměti (šachovnice v převzaté podobě)", P + ", naše měření s pamětí", "soubor 7,5× menší; znalosti s pamětí 42,9 proti 43,4 %; počty 73,0 proti 79,6 %", "skutečné modely (G2, G19)"),
    ("Po zhrubení krátké cílené doučení; přídavek se vloží do hrubých vah", P, "vrátí úvahu za minuty, bez megabajtů navíc", "cizí měření (B17 až B19)"),
    ("Hrubý model se ladí na vlastních úvahách přesné podoby; po ladění odměnou kolo prostého ladění", P, "vlastní úvahy 45,6 % proti 20,1 % s úvahami většího cizího modelu", "cizí měření (B21, U44)"),
    ("Vnořená rodina velikostí učená společně (pyramida podle velikosti v převzaté podobě)", P, "každá velikost do 0,5 bodu od modelu učeného zvlášť", "cizí měření"),
    ("Paměť odpovědí většího modelu s bránou („starší brácha“, nápad majitele)", N + " + převzaté kusy", "malý model +6,3 a +17,2 bodu; jen s potvrzenými záznamy si vezme čtvrtinu otázek beze ztráty", "skutečné modely (G4)"),
    ("Pojistky samozdokonalování: kontrolní sada starých znalostí, návrat ke staré verzi", P, "bez nich se učení na vlastních výstupech hroutí", "cizí měření"),
    ("Paměť vlastních vyřešených úloh čtená u otázky", P, "samozdokonalování provozem", "cizí měření (B22)"),
    ("Jistota učená ze zpětné vazby a spolehlivost zdrojů", P, "prosté ladění drží jistotu kalibrovanou (chyba 0,034 proti 0,135 u ladění odměnou)", "cizí měření (B20)"),
]

CLOSED = [  # what, result, configuration, what is not closed
    ("Výběr neuronů přidaný na hotovou síť", "pět způsobů výběru selhalo", "hotový Qwen 0,5 až 3,1 mld. vah, bez doučení", "výběr učený se sítí (směs odborníků, převzato)"),
    ("Dva hotové modely vedle sebe („dvě hemisféry“ jako dvě sítě)", "chybují na stejných otázkách; druhý přidá nejvýš 1,6 bodu", "hotové modely, bez společného učení", "síť a paměť jako dvě hemisféry (v modelu)"),
    ("Pyramida podle velikosti složená z hotových modelů, i s doučeným „vím / nevím“ (G7, G13, deník 14)", "úspora 1,35× až 1,5×; s doučeným znamením 1,40×; strop 7× až 11×; víc pater škodí", "hotové modely 0,5 až 14 mld. vah, vrcholy do 110 mld.; 14 042 otázek z 57 oborů", "**pyramida po oborech učená od začátku** (G14, neměřeno); znamení z paměti"),
    ("Pevná skupina vah pro každý obor určená dodatečně", "nefunguje", "hotový model", "skupiny, které si síť vybere při učení (převzato)"),
    ("Text z paměti vložený před otázku s výběrem možností", "škodí, −3,9 a −4,7 bodu", "hotový Qwen, zkouškové otázky", "otevřené otázky (tam pomáhá: 6,7 → 25,8 %)"),
    ("Třídění zpráv jako důkaz úspory", "počítání slov bez sítě třídí stejně dobře", "tři sady krátkých zpráv", "nic"),
    ("Paměť textu jako náhrada většího modelu při psaní", "u nového textu 1,4 až 4 %", "hotový Qwen, paměť přidaná dodatečně", "paměť faktů a síť, která se s pamětí učí"),
    ("Smyčka „návrh se přijme, když ho paměť obsahuje“", "19,5 % proti 23,0 % u prosté kontroly", "hotový Qwen 0,5 mld. vah", "naučené rozhodování"),
    ("Paměť sama místo sítě (tabulky četností; kola R11 až R16)", "pod nejmenším jazykovým modelem", "bajtové tabulky bez neuronové sítě", "síť učená s pamětí"),
    ("Směrování, přepojování spojů, dvojí průchod (kola R01 až R09)", "čtyřikrát nula", "sítě do 5 milionů vah učené minuty", "nic dalšího; učenou podobu měřila G17"),
    ("Ručně psané interprety (R17, R18) a původní návrh ADN verze 0", "nic o jazykových modelech neříkají; verze 0 nikdy netrénována", "–", "–"),
    ("Paměť plněná provozem jako náhrada většího modelu, bez učení i s naučeným čtením (G4, G4t)", "celek 2,4 bodu pod větším modelem; čtenář s pamětí 15,0 a 30,7 %, větší model 27,8 a 53,6 %", "Qwen3 1,7 mld. vah a model se třemi hodnotami 4 mld.; paměť 10 000 až 50 000 odpovědí modelu se 14,8 mld. vah", "paměť odpovědí jako pomoc s bránou (v modelu); paměť ověřených vlastních řešení (běží)"),
    ("Předání výš podle toho, jestli odpověď potvrdí paměť podobných otázek", "třídí na 0,57 až 0,58 (mez 0,80)", "data G4t", "znamení učené od začátku"),
    ("Šachovnice zapnutá od prvního kroku učení, váha = jedno políčko tabulky (G3a)", "malá síť stejná jako běžná síť stejně velkého souboru (46,3 % proti 44,0 až 48,7 % při 0,11 MB), větší horší (74,6 % při 0,39 MB proti 94,1 až 96,5 % při 0,37 MB); mez +15 bodů nesplněna", "umělý svět (60 000 věcí, 200 pravidel), tabulka 256 položek pro skupiny po 4 vahách (2 bity na váhu), šířka 64 až 192, 32 mil. otázek, jedno losování; křivky na konci ještě rostly", "**tabulka zapnutá až po naučení sítě (vyšla líp; rozhoduje se, G3c)**; delší učení, větší síť a skutečný jazyk; tři hodnoty váhy (převzato, v modelu)"),
    ("Šachovnice jako součet 2 až 20 políček, od prvního kroku nebo zapnutá v půli učení (G3b)", "2 / 4 / 6 / 8 políček odvodí 22,0 / 34,9 / 32,1 / 11,3 % (běžná síť stejně velkého souboru 44,0 až 48,7 % při 0,11 MB); druhé bloky učení ploché; zapnutí součtu v půli učení srazí síť z 87 na 28 %", "umělý svět (60 000 věcí, 200 pravidel), šířka 96, skupiny po 8 vahách, seznamy po 16 položkách, 32 mil. otázek a část dalších 32, jedno losování", "jedno políčko zapnuté po naučení (G3c); převod hotové sítě na součet políček s doučením (cizí ověřený postup, u nás neměřen)"),
    ("Paměť faktů jako cesta k hrubým vahám beze ztráty, když pravidla leží ve vahách (G12)", "ztráta 12,2 / 59,5 / 76,5 bodu při 4 / 2 / 1 bitu", "umělý svět, 200 pravidel ve vahách, síť šířky 64, jedno celé losování", "pravidla v paměti (v modelu); při stejných megabajtech paměť pomáhá i tady (87,3 proti 55,8 %)"),
    ("Tvrzení „fakta ve vahách trvale vytlačí odvozování“ (G1c, G1d)", "síť bez paměti se odvozovat naučí, jen aspoň 2× pomaleji a nespolehlivě", "umělý svět, šířka 64, dvě losování do ustálení", "paměť šetří megabajty a učení a dovoluje přepis (v modelu)"),
    ("Zákon jako postup s odpovědí naráz, bez mezikroků (G18, 3. vlna)", "úroveň hádání (6,7 a 6,5 %)", "umělý svět, síť šířky 64, přesná i 1 bit", "s psanými mezikroky 100 % (v modelu)"),
    ("Paměť řešených úloh jen přiložená hrubému modelu, bez učení (G19)", "73,0 → 68,2 %; u 4 mld. vah 84,2 → 85,6 %", "veřejný model se třemi hodnotami váhy, 500 slovních úloh", "naučené čtení paměti vlastních ověřených řešení (běží)"),
    ("Doučení hrubého modelu na krátkých vzorových řešeních datové sady (G19t, 1. vlna)", extra["t_closed"], "veřejný model se třemi hodnotami váhy 1,7 mld. vah, malý přídavek, dvě kola", "ladění na vlastních úvahách přesné podoby (převzato; běží)"),
    ("Koeficient směru a sady hodnot vybírané dotazem (G17; původní myšlenka majitele)", extra["g17_closed"], "umělý svět, síť šířky 32 až 40, 4 až 64 sad, učeno od začátku, jedno losování", extra["g17_open"]),
    ("Vrstvy jistoty jako zdroj přesnosti (G1, mez G1)", "správných odpovědí při nejvýš 3 % chyb jen o 1,2 bodu víc", "Qwen 0,5 až 7 mld. vah", "vrstvy jako pojistka důvěry (v modelu)"),
    ("Růst paměti jen z verdiktů „dobře / špatně“ bez oprav", "skoro nic", "umělý svět", "opravy (v modelu)"),
    ("Doučování faktů do vah", "50 až 59 % proti 87,5 % u dohledání", "převzato", "–"),
    ("Nastavení vah podle čtené buňky paměti jako velký přínos (G17, podoba „c“; sady koeficientů)", "+3,2 bodu při šířce 32 a +2,8 při šířce 40 proti běžné síti stejně velkého souboru (mez S4: +10 bodů); ustáleno", "umělý svět (20 000 věcí, 200 pravidel v 8 oborech), 8 sad koeficientů, jedna na obor, adresa daná zvenku, jedno losování", "sady adres do jedné tabulky místo koeficientů (G3c); učená adresa a jedna adresa pro paměť i díl sítě (G5, G15); velká síť"),
]

OPEN = [  # what, state, what decides, when
    ("Hrubý skutečný model čte z paměti vlastní ověřená řešení (G19t, 2. vlna)", extra["t_open"], "mez W2: hrubý model (492 MB) aspoň 78,6 % na slovních úlohách proti 79,6 % přesného (3 441 MB)", "dnes asi v 11:00"),
    ("Jistota ze dvou svědků u sítě na 1 bit (G18, 5. vlna, prodloužené učení)", extra["k_open"], "meze K0 až K5", extra["k_when"]),
    ("Šachovnice zapnutá až po naučení sítě: váha = adresa do jedné tabulky 16 nebo 4 čísel (G3b, běhy „late“)", "16 čísel: 90,6 % při 0,205 MB a rostlo (běžná síť stejně velkého souboru 71,0 až 84,8 %); 4 čísla: 53,3 % při 0,11 MB a rostlo (běžná síť 44,0 až 48,7 %); běhy nedokončené (karta skončila ve 03:59), o polovinu delší učení než srovnávací sítě, jedno losování", "série G3c: do ustálení proti běžným sítím stejně velkého souboru a stejně dlouhého učení; meze se zapíšou před prvním během", "připravuje se (program, meze, zkouška v malém); karta dnes"),
]

TODO_READY = [
    ("G20: první hromada dílů na skutečném modelu", "hrubý model + paměť faktů + paměť postupů, tři druhy úloh, proti přesnému modelu 7× většímu; meze H0 až H4", "po dobití kreditu zadáno na kartu 2. 1. 2027 v 08:29 UTC; asi 5 hodin, asi 3 USD"),
    ("G12b: jazykový model na skutečném textu, paměť × hrubé váhy", "totéž co G12, ale na skutečném textu; meze L0 až L6", "hotové; menší velikost (asi 1,5 USD) se pouští po G20 a G14; celá první vlna 6 až 9 USD"),
    ("G14: pyramida po oborech, která roste podle zaplnění (podoba, jak ji majitel myslel)", "díly po oborech učené od začátku, otázka si bere tolik dílů, kolik potřebuje; nový díl při zaplnění; meze R0 až R8", "po dobití kreditu zadáno na kartu první losování (2. 1. 2027 v 08:29 UTC; asi 2 až 3 USD); další čtyři losování po prvních blocích"),
    ("G19t: přesné dvojče se stejným doučením (mez T3)", "kontrola, že zisk není jen z doučení", "běží jako poslední krok druhé vlny, když zbude čas"),
    ("G7b: žebřík dohledat → zeptat se → „nevím“", "kolik předávaných otázek vyřídí dohledání; meze Z1 až Z8", "skript napsaný; před kartou zkouška v malém"),
]
TODO_DESIGN = [
    ("G15: pyramida paměti v naučené podobě", "paměť v buňkách pod adresou, plná buňka se dělí"),
    ("G3c, druhá část: sady adres do jedné společné tabulky (další sada stojí jen adresy; sadu vybírá oblast paměti nebo dotaz)", "věta z rešerše, kterou majitel 2. 1. označil za nejzajímavější; **nikdy se neměřilo** (v G17 byly sady jen jako koeficienty); program se dopisuje"),
    ("G16: šachovnice uvnitř dílů pyramidy (jedna společná tabulka čísel pro všechny díly)", "samotná učená šachovnice megabajty nešetří (G3a, G3b), ale jedna tabulka pro celou síť stačí (mez K5 vyšla); změří se jako přídavné rameno G14, až první losování G14 ukáže, jestli pyramida po oborech funguje"),
    ("G5: jedna adresa pro síť i paměť (stejná oblast pyramidy určí buňku paměti i díl nebo sadu vah)", "po výsledku G14; první kousek už změřen v G17: váhy nastavené podle čtené buňky paměti dávají +2 až +3 body"),
    ("G8: řešitel s malým učeným hodnotitelem", "proti jednomu většímu modelu při stejném výpočtu"),
    ("G9: dvojče učené na chybách prvního", "odloženo za G8"),
    ("G10: organický růst sítě (nový prstenec kolem zamčeného jádra)", "před tím rešerše; měřidlo zaplnění je změřené (G3b)"),
    ("G11: kontext 4 až 10 milionů kousků textu", "návrh"),
    ("G6: celek, všechny díly naráz; potom vždy jeden vyjmout", "G20 je jeho první malá podoba"),
]
TODO_REST = [
    "G2: největší hrubý model (meze M1, M2, M4, M5) se nestáhl, došel disk.",
    "G1: jeden krok u modelu se 7 mld. vah.",
    "G1b: čtyři kroky u dvou veřejných modelů.",
    "G12: druhé losování je neúplné.",
    "G18 na procesoru: další běhy ve frontě (hledání zákona mezi podobnými, nejmenší čtenář, 2 bity, delší učení).",
    "Oponent: balíčky částí 3 a 4 jsou předané, posudek zatím nepřišel; část 5 (souhrn noci) se předává dnes.",
]

IDEAS = [  # idea, forms tested, result, state, what remains
    ("**Šachovnice** (váha je adresa do tabulky čísel; každé číslo jednou; váha jako součet políček)",
     "(a) převzatá podoba: hotový veřejný model se třemi hodnotami váhy (G2, G19); (b) tabulka od prvního kroku, jedno políčko (G3a, 19 běhů); (c) součet 2 až 20 políček od prvního kroku a od půlky učení (G3b); (d) **tabulka 16 nebo 4 čísel zapnutá až po naučení, pak další učení (G3b, běhy „late“)**; (e) tabulka 16 hodnot na hotovém modelu bez učení (deník 14)",
     "(a) soubor 7,5× menší, znalosti s pamětí drží, počty −6,6 bodu; (b) malá síť stejná jako běžná síť stejně velkého souboru (46,3 proti 44,0 až 48,7 %), větší horší (74,6 proti 94,1 až 96,5 %); (c) 22 / 35 / 32 / 11 %, víc políček je horší; (d) **90,6 % při 0,205 MB a 53,3 % při 0,11 MB, obojí ještě rostlo; běžná síť stejně velkého souboru 71,0 až 84,8 % a 44,0 až 48,7 %** (nedokončeno, delší učení, jedno losování); (e) model 3,9× menší za 3 až 4 body",
     "**v modelu v převzaté podobě (a)**; podoba (d) vychází a dotahuje se (G3c); (b) a (c) zavřené v měřené konfiguraci",
     "G3c: podoba (d) do ustálení a sady adres do jedné tabulky; šachovnice v dílech pyramidy (G16)"),
    ("**Pyramida** (malá část odpoví na lehké, celek na těžké; díly po oborech; růst do tvaru diamantu)",
     "(a) hotové modely podle velikosti (deník 14; cizí záznamy 6 pater); (b) vnořená rodina s naučenou hlavičkou (G7); (c) „vím / nevím“ doučené do pater (G13); (d) **díly po oborech učené od začátku s růstem (G14): neměřeno**",
     "(a) 1,5× až 1,8×, strop 7,6× až 11× a roste s velikostí vrcholu a šíří záběru (hypotéza majitele o stropu sedí); (b) výpočet 0,78 celku; (c) 1,40× místo 1,35×",
     "podoba z hotových modelů zavřená; **podoba, jak ji majitel myslel (d), ještě změřená není**; příbuzná převzatá věc (směs odborníků) v modelu je",
     "G14: první losování zadáno na kartu 2. 1. 2027 v 08:29 UTC"),
    ("**Váha s více hodnotami podle dotazu, koeficient směru, sady adres**",
     "síť učená od začátku, 44 běhů (G17): koeficient směru, jehož sadu vybírá každá vrstva, první vrstva, nebo čtená buňka paměti. **Sady adres do jedné společné tabulky se neměřily** (program na ně nebyl)",
     extra["g17_idea"],
     extra["g17_state"],
     "sady adres do jedné tabulky (G3c, druhá část); koeficient u velké sítě, kde sada stojí setinu procenta souboru"),
    ("**Paměť jako druhá hemisféra; síť se s ní učí**",
     "umělý svět (G1b, G1c, G1d), skutečné modely (G1, G2)",
     "s pamětí 80 % proti 32 až 37 %; Qwen 31,6 → 57 až 58 %; malý model s pamětí nad 4,7× větším bez paměti",
     "**v modelu**",
     "hotovo; princip je převzatý, naše je potvrzení a rušení paměti"),
    ("**Tři vrstvy jistoty** (konstanty, zákony, domněnky), zamčená vrstva",
     "skutečné modely 0,5 až 7 mld. vah (G1)",
     "ověřenému záznamu uvěří v 93,2 % (kontrola 45,2 %); přesnost samy nezvednou",
     "**v modelu** jako pojistka důvěry",
     "hotovo"),
    ("**Zákony v paměti** (druhá vrstva paměti)",
     "umělý svět, 5 vln (G18)",
     "síť na 1 bit čte fakta i zákony na 100 %; soubor 57× menší; 10× víc zákonů stejná síť. Že model umí použít pravidlo ze zadání, je převzaté; naše je, jak malý a hrubý čtenář stačí",
     "**v modelu**; na skutečném modelu se rozhoduje (G19t, G20)",
     "druhá vlna G19t běží"),
    ("**Procenta jistoty a počty s nimi**",
     "umělý svět (G18, 4. a 5. vlna)",
     "jeden zdroj: do 1,9 a 2,2 bodu od skutečnosti; " + extra["k_idea"],
     "**v modelu** pro jeden zdroj; dva svědci: " + extra["k_state"],
     "závislí svědci, jistota uložená s odpovědí"),
    ("**Zpětná úprava jistoty hodnotiteli** (ne u zamčené vrstvy)",
     "umělý svět (nový prvek 2b, G1b)",
     "opravy zvednou paměť z 56 na 96 %, verdikty skoro nic; strop 97 %",
     "**v modelu**: opravy ano, samotné verdikty ne",
     "hotovo"),
    ("**Když nevím: dohledat, zeptat se staršího bráchy, učit se z odpovědi** (žebřík)",
     "kusy: „ví, kdy neví“ (G1b), paměť odpovědí většího modelu (G4, G4t)",
     "odpovědi většího modelu malý zvednou (+6,3 a +17,2 bodu), nenahradí ho",
     "kusy v modelu; **celý žebřík neměřen** (G7b)",
     "G7b: skript napsaný"),
    ("**Odborníci a hodnotitelé učení společně**",
     "převzato z cizích měření; vlastní pokus G8 neproběhl",
     "cizí: hodnotitel učený s řešitelem zachytí chyby (50 → 80 %)",
     "převzatá část v plánu stavby; vlastní otázka nehotová",
     "G8 (návrh)"),
    ("**Organický růst** (plná buňka → nová vedle nebo pod)",
     "měřidlo zaplnění (G3b); zkouška kódu G14 v malém",
     "měřidlo funguje (hrubá podoba hlásí plno 96,9 %, jemnější 27,6 %); při růstu se musí chránit staré směrování (jinak staré obory 34 % → 7 až 11 %)",
     "pravidlo zapsané; **růst sám neměřen**",
     "G14, G10"),
    ("**Velký kontext, tisíce agentů, desítky karet se stropy**",
     "bez pokusu; plán provozu",
     "váhy na kartách jednou, úzké hrdlo jsou pracovní stoly agentů",
     "v plánu (převzatý základ obsluhy); pokus G11 navržený",
     "G11"),
]

SERIES = [  # series, when, runs, question, whose idea, result, verdict
    ("Měření na hotových modelech (deník 14)", "do 31. 12.", "12 měření", "Jde úspora přidat na hotový model bez učení?", "majitel", "model 3,9× menší za 3 až 4 body; jinak nic", "zavřeno; vedlo k pravidlu „vše v naučené podobě“"),
    ("Nové prvky 2, 2b, 4 (procesor)", "31. 12. až 1. 1.", "malé sítě", "Paměť ve vrstvách jistoty; jistota z oprav; místo uvolněné od faktů", "majitel", "80 % proti 32 až 37 %; paměť 56 → 96 %", "v modelu"),
    ("G1", "1. 1.", "Qwen 0,5 až 7 mld. vah", "Vrstvy jistoty na skutečných otázkách", "majitel", "93,2 proti 45,2 %; mez přesnosti nevyšla (+1,2 bodu)", "v modelu jako pojistka"),
    ("G1b", "1. 1.", "54 běhů + dvojčata", "Svět pravidel ve více velikostech; dva veřejné modely s pamětí a bez", "naše / oponent", "s pamětí odvozuje; dvojčata 57,6 proti 45,0 % u tří kroků", "vedlo ke G1c"),
    ("G2", "1. 1.", "8 modelů", "Hromada převzatých dílů; vrátí paměť, co vzaly hrubé váhy?", "naše", "znalosti ano (68 % ztráty zpět), počty ne (−6,6 až −7,0 bodu)", "v modelu; počty řeší G19t"),
    ("G4", "1. 1.", "2 proudy otázek", "Potřebuje malý model s rostoucí pamětí větší model čím dál méně?", "majitel", "S2 a S4 ano, S1 a S3 ne", "náhrada zavřena; pomoc s bránou v modelu"),
    ("G7", "1. 1.", "rodina 0,5 / 1,5 / 3 mld.", "Pyramida v jedné síti s naučeným předáním", "majitel", "výpočet 0,78 celku při ztrátě do 0,6 bodu; 4 meze z 8 nevyšly", "zavřeno v této podobě"),
    ("Pyramida na cizích záznamech", "1. 1.", "6 pater, bez učení", "Roste úspora s velikostí vrcholu a šíří záběru?", "majitel", "strop roste 2,4× → 7,6× (až 11×); skutečně 1,5×", "strop potvrzen; chybí předání"),
    ("G4t", "1. až 2. 1.", "2 studenti × 3 velikosti provozu", "Provoz do paměti, nebo do vah?", "naše", "žádná z mezí T1 až T5 na obou proudech", "zavřeno"),
    ("G3a", "1. až 2. 1.", "19 velkých běhů", "Šachovnice zapnutá od prvního kroku, jedno políčko", "majitel", "malá síť stejná jako běžná stejně velkého souboru, větší horší", "zavřeno (32 mil. otázek, křivky ještě rostly)"),
    ("G13", "1. až 2. 1.", "5 pater + vrcholy", "Pyramida s doučeným „vím / nevím“", "majitel", "1,40× místo 1,35×", "zavřeno"),
    ("G1c", "1. až 2. 1.", "114 běhů", "Fakta, nebo odvozování?", "oponent", "s pamětí 99 až 100 %, bez paměti 7 až 22 % (neustáleno)", "rozhodla G1d"),
    ("G1d", "2. 1.", "dvě losování", "Množství k zapamatování, nebo pomalé učení?", "oponent", "pomalé a nespolehlivé učení, ne trvalá mez", "hlavní mez nesplněna; tvrzení zavřeno"),
    ("G3b", "1. až 2. 1.", "13 dokončených běhů", "Kolik políček sčítat do váhy? Tabulka zapnutá po naučení?", "majitel", "součet políček nevychází; tabulka zapnutá po naučení 90,6 % při 0,205 MB (nedokončeno)", "součet zavřen; zapnutí po naučení se dotahuje (G3c)"),
    ("G12", "2. 1.", "89 výsledků", "Kolik bitů stačí, když fakta drží paměť?", "oponent", "ztráta 12 až 77 bodů; při stejných megabajtech 87,3 proti 55,8 %", "hlavní mez nesplněna; zavřeno"),
    ("G18, vlny 1 až 3 a mez Z5", "2. 1.", "asi 20 běhů (procesor)", "Mohou z vah odejít i zákony?", "majitel", "1 bit, 0,0064 MB, 100 %; 10× víc zákonů stejná síť", "v modelu; postup bez mezikroků zavřen"),
    ("G18, vlna 4", "2. 1.", "2 běhy", "Jistota v procentech přes řetěz", "majitel", "1,9 a 2,2 bodu", "v modelu"),
    ("G18, vlna 5", "2. 1.", "2 běhy", "Jistota ze dvou svědků", "majitel", extra["k_series"], extra["k_state"]),
    ("G17", "2. 1.", "44 běhů", "Váha s více hodnotami podle dotazu", "majitel", extra["g17_series"], extra["g17_state"]),
    ("G19", "2. 1.", "4 modely × 3 podání", "Vrátí přiložená paměť řešených úloh hrubému modelu počty?", "naše", "73,0 → 68,2 %", "zavřeno"),
    ("G19t, 1. vlna", "2. 1.", "2 ramena", "Totéž s doučením", "naše", extra["t_series"], "zavřeno (známý jev)"),
    ("G19t, 2. vlna", "běží", "5 kroků", "Paměť a cíle z vlastních ověřených řešení", "naše + převzaté", "výsledek asi v 11:00", "rozhoduje se"),
]

A, Z, NE, X = "ano", "zčásti", "ne", "–"
OPP_DECIDED = [X, X, X, A + " (G1 v části 2; G2 zčásti)", A + " (část 2)", A + ", opraveno podle posudku (části 1 a 2)", A + " (část 2)", A + ", opraveno podle posudku (části 1 a 2)",
               NE + " (balíčky částí 4 a 5)", NE + " (balíčky částí 4 a 5)", NE + " (balíček části 4)", X, Z + " (G2 ano, G19 ne)", X, X, X, A + " (část 2)", X, X, X]
OPP_CLOSED = [A + " (oponentura deníku 14)", A + " (oponentura deníku 14)", Z + " (G7 a cizí záznamy ano a opraveno; výsledek G13 ne)", A + " (oponentura deníku 14)", A + " (oponentura deníku 14)",
              A + " (titulek po posudku stažen)", A + " (titulek po posudku stažen)", NE, A + " (naše oponentura kol Codexu)", A + " (naše oponentura kol Codexu)", A + " (naše oponentura kol Codexu)",
              Z + " (G4 ano; výsledek G4t ne)", NE + " (balíček části 3)", Z + " (průběžný stav ano; konečný ne)", Z + " (návrh a meze ano; výsledek ne)", Z + " (návrh je od oponenta; výsledek ne)",
              Z + " (G1c ano; výsledek G1d ne)", NE, NE, NE, NE, A + " (část 2)", A + " (části 1 a 2)", X, NE]
assert len(OPP_DECIDED) == len(DECIDED) and len(OPP_CLOSED) == len(CLOSED)
DECIDED = [d + (o,) for d, o in zip(DECIDED, OPP_DECIDED)]
CLOSED = [c + (o,) for c, o in zip(CLOSED, OPP_CLOSED)]
reviewed = sum(1 for d in DECIDED if d[4].startswith(A))
partly = sum(1 for d in DECIDED if d[4].startswith(Z))
waiting = sum(1 for d in DECIDED if d[4].startswith(NE))


def table(head, rows, numbered=None):
    lines = ["| " + " | ".join((["č."] if numbered else []) + head) + " |", "|" + "---|" * (len(head) + (1 if numbered else 0))]
    for i, r in enumerate(rows, 1):
        lines.append("| " + " | ".join(([f"{numbered}{i}"] if numbered else []) + list(r)) + " |")
    return "\n".join(lines)


only_adopted = sum(1 for d in DECIDED if d[4] == X)
ours = len(DECIDED) - only_adopted
total = len(DECIDED) + len(CLOSED) + len(OPEN) + len(TODO_READY) + len(TODO_DESIGN)
doc = f"""# Soupis všech pokusů a rozhodnutí (2. 1. 2027, {now} UTC)

> Na žádost majitele: projít zpětně všechno, co se změřilo, a udělat z toho **jeden seznam, který se zužuje**.
> Tady je. Každá věc je právě v jednom ze čtyř košů: rozhodnuto (jde do modelu), zavřeno (slepá cesta),
> rozhoduje se (běží pokus, který ji rozhodne), nehotovo. „Převzato“ = ověřil to někdo jiný a neměříme to znovu.
> „Naše“ = nové, změřené tady. U každé věci stojí, jestli už prošla nezávislým oponentem (posudky z 1. 1. 2027,
> zapracované) nebo na posudek čeká (balíčky částí 3 až 5). Výsledek po oponentuře váží víc.
> Vytvořeno programem z jednoho seznamu, ze kterého se plní i plán (`README.md`, kap. 6) a stránka se schématem.

## 1. Trychtýř: jak se seznam zúžil

| Koš | Počet | Co to znamená |
|---|---|---|
| **Rozhodnuto: jde do modelu** | **{len(DECIDED)}** | {only_adopted} dílů převzatých beze změny, {ours} s naším měřením (z nich {reviewed} prošlo oponentem, {partly} zčásti, {waiting} čeká) |
| **Zavřeno: slepé cesty** | **{len(CLOSED)}** | vždy jen v podobě, ve které se měřilo |
| **Rozhoduje se: běží pokus** | **{len(OPEN)}** | každá má jednu mez a čas, kdy padne |
| Nehotovo: připraveno, čeká | {len(TODO_READY)} | program a meze hotové |
| Nehotovo: jen návrh | {len(TODO_DESIGN)} | bez programu |
| Celkem směrů | {total} | |

Proběhlo přes 350 učených běhů sítí a modelů ve 22 sériích (tabulka v oddílu 7).

**Kam trychtýř ústí (jedna věta):** velký model postavíme jako **hrubého čtenáře s pamětí**: převzatý velký model
v hrubých vahách se směsí odborníků, který fakta, pravidla i postupy čte z paměti se třemi vrstvami a procenty
jistoty, učí se s pamětí před sebou a ví, kdy neví.

**Co ještě chybí k tomu, aby to bylo „jasné řešení“:** číslo na skutečném modelu napříč druhy úloh. Dnes platí:

| Druh úloh na skutečném modelu | Stav | Číslo |
|---|---|---|
| znalosti (otázky na fakta) | **vychází** | Qwen s 1,5 mld. vah, pamětí a hrubými vahami 31,3 % proti neupravenému se 7 mld. vah 27,8 % (4,7× méně vah); model se třemi hodnotami váhy s pamětí drží znalosti při souboru 7,5× menším |
| počty a úvaha | **zatím nevychází** | hrubý model 73,0 % proti 79,6 % přesného; přiložená paměť ani doučení na vzorech nepomohly; rozhoduje druhá vlna G19t (dnes) |
| všechno dohromady | **neměřeno** | pokus G20 zadán na kartu 2. 1. 2027 v 08:29 UTC |

## 2. ROZHODNUTO: z čeho se velký model staví

**Váha výsledků.** Nejvíc váží převzaté díly (ověřil je někdo jiný) a naše výsledky, které prošly oponentem a
jsou podle posudku opravené. Méně váží naše výsledky před oponentem: platí předběžně. Z {ours} dílů s naším měřením
prošlo oponentem {reviewed}, zčásti {partly}, čeká {waiting}.

{table(["Díl", "Odkud", "Číslo", "Na čem změřeno", "Prošlo oponentem"], DECIDED, "R")}

## 3. ZAVŘENO: slepé cesty

Zavřeno je vždy jen to, co stojí ve sloupci „v jaké podobě“. Poslední sloupec říká, co zavřené není.

{table(["Co", "Výsledek", "V jaké podobě padlo", "Co zavřené není", "Prošlo oponentem"], CLOSED, "Z")}

## 4. ROZHODUJE SE: běží pokus, který to rozhodne

{table(["Co", "Stav", "Co rozhodne", "Kdy"], OPEN, "O")}

## 5. NEHOTOVO

**Připraveno (program a meze hotové):**

{table(["Pokus", "Na co odpoví", "Stav"], TODO_READY, "N")}

**Jen návrh:**

{table(["Pokus", "Poznámka"], TODO_DESIGN, "P")}

**Nedoměřené zbytky hotových sérií:**

""" + "\n".join(f"- {x}" for x in TODO_REST) + f"""

**Pořadí dalších kroků:** (1) druhá vlna G19t doběhne dnes; (2) G20, první hromada na skutečném modelu;
(3) G14, pyramida po oborech v podobě, jak ji majitel myslel; (4) G3c, šachovnice zapnutá po naučení a sady adres do jedné tabulky; (5) G12b, skutečný text; (6) žebřík G7b. Ostatní
návrhy čekají, až (2) a (3) řeknou, kam dál.

## 6. Myšlenky majitele jedna po druhé

{table(["Myšlenka", "V jaké podobě se zkoušela", "Výsledek", "Stav", "Co zbývá"], IDEAS)}

## 7. Soupis sérií

{table(["Série", "Kdy", "Rozsah", "Otázka", "Čí podnět", "Výsledek", "Stav"], SERIES)}

Podrobné tabulky, meze zapsané před během a křivky učení: [deník 15](15-adn-r-vyzkumna-vetev.md) (kapitola podle
série), měření na hotových modelech: [deník 14](14-adn-r-stavba-denik.md). Pokyny pro učení, které z výsledků
plynou: [předpis učení](17-predpis-uceni.md). Převzaté díly se zdroji: [plán stavby](16-plan-stavby.md).

## 8. Poctivě: jsme blíž?

- **V návrhu ano.** Ze {total} směrů je {len(DECIDED)} rozhodnutých, {len(CLOSED)} zavřených a jen {len(OPEN)} se rozhodují.
  Tvar modelu je jeden (hrubý čtenář s pamětí) a už se nevybírá mezi několika.
- **V důkazu násobku na skutečném modelu zatím jen zčásti.** U znalostí vychází (menší model s pamětí nad 4,7×
  větším). U počtů a úvahy ne. Celek změřený není.
- **Co je z rozhodnutého opravdu naše a nové:** rušená paměť („ví, kdy neví“), vrstvy jistoty, jistota z oprav se
  stropem, jistota v procentech, a měření, jak malý a hrubý čtenář stačí, když zákony leží v paměti. Čtení faktů
  a pravidel z paměti samo je převzaté.
- **Největší nezměřená myšlenka majitele:** pyramida po oborech učená od začátku (G14). Zavřená je jen pyramida
  složená z hotových modelů podle velikosti.
"""
if len(sys.argv) > 4:  # the short form of the same lists for the plan (README, chapter 6)
    short = lambda rows, k, cols: "\n".join(f"| {k}{i} | " + " | ".join(r[c] for c in cols) + " |" for i, r in enumerate(rows, 1))
    block = f"""### Konsolidace 2. 1. 2027 ráno: kde jsme (na žádost majitele; stav {now} UTC)

Jeden seznam, který se zužuje. Každá věc je právě v jednom koši. Úplné znění s čísly, konfiguracemi, myšlenkami
majitele jednu po druhé a soupisem všech sérií: **[docs/18-soupis-pokusu-a-rozhodnuti.md](docs/18-soupis-pokusu-a-rozhodnuti.md)**
(tento oddíl je jeho krátká podoba; oba se tvoří z jednoho seznamu).

| Koš | Počet | Co to znamená |
|---|---|---|
| **Rozhodnuto: jde do modelu** | **{len(DECIDED)}** | {only_adopted} dílů převzatých beze změny, {ours} s naším měřením (z nich {reviewed} prošlo oponentem, {partly} zčásti, {waiting} čeká) |
| **Zavřeno: slepé cesty** | **{len(CLOSED)}** | vždy jen v podobě, ve které se měřilo |
| **Rozhoduje se: běží pokus** | **{len(OPEN)}** | každá má jednu mez a čas, kdy padne |
| Nehotovo: připraveno, čeká | {len(TODO_READY)} | program a meze hotové |
| Nehotovo: jen návrh | {len(TODO_DESIGN)} | bez programu |

**Kam trychtýř ústí:** velký model se staví jako **hrubý čtenář s pamětí**: převzatý velký model v hrubých vahách
se směsí odborníků, který fakta, pravidla i postupy čte z paměti se třemi vrstvami a procenty jistoty, učí se
s pamětí před sebou a ví, kdy neví.

**Váha výsledků (majitel, 2. 1. 2027):** nejvíc váží převzaté díly a naše výsledky po oponentuře (posudky
z 1. 1. 2027 jsou zapracované); naše výsledky před oponentem platí předběžně. Sloupec „oponent“ to říká u každé věci.

**Kde je to na skutečném modelu:** znalosti vychází (Qwen s 1,5 mld. vah, pamětí a hrubými vahami 31,3 % proti
neupravenému se 7 mld. vah 27,8 %); počty a úvaha zatím ne (hrubý model 73,0 % proti 79,6 %; rozhoduje druhá vlna
G19t); celek neměřen (G20 zadán na kartu 08:29 UTC). Řádová úspora na skutečném modelu prokázaná není.

**Rozhodnuto: jde do modelu**

| č. | Díl | Odkud | Oponent |
|---|---|---|---|
{short(DECIDED, "R", (0, 1, 4))}

**Zavřeno: slepé cesty** (konfigurace a „co zavřené není“ v dokumentu 18 a v kapitole 7)

| č. | Co | Výsledek | Oponent |
|---|---|---|---|
{short(CLOSED, "Z", (0, 1, 4))}

**Rozhoduje se**

| č. | Co | Stav | Co rozhodne | Kdy |
|---|---|---|---|---|
{short(OPEN, "O", (0, 1, 2, 3))}

**Nehotovo**

| č. | Pokus | Stav |
|---|---|---|
{short(TODO_READY, "N", (0, 2))}
{short(TODO_DESIGN, "P", (0, 1))}

Nedoměřené zbytky: """ + " ".join(TODO_REST) + """

**Co dál, v tomto pořadí:** (1) druhá vlna G19t doběhne dnes; (2) G20, první hromada na skutečném modelu (dá první
číslo k metě „náš Qwen 2× až 3× lepší než standardní“); (3) G14, pyramida po oborech v podobě, jak ji majitel myslel;
(4) G3c, šachovnice zapnutá po naučení a sady adres do jedné tabulky; (5) G12b, skutečný text; (6) žebřík G7b. Ostatní návrhy čekají, až (2) a (3) řeknou, kam dál.

"""
    open(sys.argv[4], "w", encoding="utf-8").write(block)

if len(sys.argv) > 5:  # the same lists as data, for the page with the schema
    json.dump(dict(now=now, decided=DECIDED, closed=CLOSED, open=OPEN, ready=TODO_READY, design=TODO_DESIGN, rest=TODO_REST, ideas=IDEAS, series=SERIES,
                   counts=dict(decided=len(DECIDED), adopted=only_adopted, ours=ours, reviewed=reviewed, partly=partly, waiting=waiting, closed=len(CLOSED),
                               open=len(OPEN), ready=len(TODO_READY), design=len(TODO_DESIGN), total=total)),
              open(sys.argv[5], "w", encoding="utf-8"), ensure_ascii=False)

open(out, "w", encoding="utf-8").write(doc)
print("written", out, "| decided", len(DECIDED), "(adopted", only_adopted, ", ours", ours, ") closed", len(CLOSED), "open", len(OPEN), "ready", len(TODO_READY), "design", len(TODO_DESIGN), "total", total)
