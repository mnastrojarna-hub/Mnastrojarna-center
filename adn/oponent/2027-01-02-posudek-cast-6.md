# Posudek oponenta, část 6 (doručen 2. 1. 2027 kolem 11:05 UTC)

> Uloženo doslova, jak ho majitel vložil do rozhovoru. Jediná úprava: oslovení jménem je nahrazeno „[majitel]“.
> Odkazy na soubory se při vložení nepřenesly (zůstaly po nich značky). Posuzovaný stav: commit `31e1c823`.
> Zapracování: [deník 15](../docs/15-adn-r-vyzkumna-vetev.md), kap. 29; [soupis 18](../docs/18-soupis-pokusu-a-rozhodnuti.md).

Nezávislá oponentura ADN-R – část 6

Celkový verdikt: Výzkum se posunul správným směrem. Poprvé se blížíte experimentu, který může prokázat skutečnou hardwarovou výhodu. Stále ale nemáte prokázanou řádovou úsporu při zachování obecné inteligence.

Za nejhodnotnější považuji zpětnou kontrolu výsledků, experiment G21 a výzkum ukládání pravidel mimo neuronovou síť. Současně jsem našel několik dalších problémů, které předchozí kontrola nezachytila. Jeden z nich může zásadně změnit interpretaci právě probíhajícího experimentu G19c.

Posuzoval jsem stav repozitáře na commitu 31e1c823⁠￼. Prošel jsem zadání, balíček, souhrnnou kontrolu, dílčí kontrolní zprávy, předpis učení, plán, zdrojové kódy a vybrané surové výsledky. Provedl jsem vlastní párové přepočty. Nový trénink jsem nespouštěl a repozitář jsem neměnil.

V celém posudku používám procentní body pro rozdíly přesností. Velikosti modelů označují počet vah. Násobky úspor rozlišuji podle toho, zda jde o soubor, provozní paměť, výpočet nebo skutečné náklady.

⸻

A. Posouzení G19c a G21 před výsledkem

Verdikt: Oba experimenty mají vysokou hodnotu, ale současné rozhodovací podmínky umožňují vyhlásit úspěch i v situaci, kdy nebude prokázaná příčina zlepšení nebo skutečná provozní výhoda.

A1. G19c – ztrácí hrubý model schopnost počítat, nebo jen nedopisuje?

Tohle je velmi dobře položená otázka. Původní výsledky mohly být významně zkreslené omezením délky odpovědi.

Nejdůležitější vlastní nález

Přepočítal jsem původní odpovědi z experimentu G19. Vedle opakovaného dotazu se čtyřmi nejpodobnějšími příklady jsem vyhodnotil totéž se čtyřmi náhodnými příklady.

V obou případech se druhá odpověď použije pouze tam, kde první odpověď neměla závěrečné Answer:.

Model	Původní přesnost	Opakování s podobnými příklady	Opakování s náhodnými příklady
Přesný 1,7 mld.	79,6 %	82,4 %	81,6 %
Hrubý 1,7 mld.	73,0 %	74,6 %	75,4 %
Přesný 4 mld.	91,2 %	93,0 %	93,0 %
Hrubý 4 mld.	84,2 %	88,0 %	87,6 %

Zdroj všech hodnot – vlastní přepočet správných odpovědí na 500 matematických úlohách z následujících souborů.

* g19_q17.json⁠￼
* g19_t17.json⁠￼
* g19_q4.json⁠￼
* g19_t4.json⁠￼

U hrubého modelu se 4 miliardami vah činí rozdíl mezi cíleným vyhledáváním a náhodnými příklady pouhé 0,4 procentního bodu, tedy dvě správné odpovědi navíc z 500 úloh.

Párově vyšlo sedm úloh lépe s podobnými příklady a pět lépe s náhodnými. Orientační 95% interval rozdílu je −1,0 až +1,8 bodu. Vše vypočteno z g19_t4.json.

Jednodušší vysvětlení

Model možná nepotřebuje paměť podobných řešení. Příklady mu mohou pomáhat především tím, že mu ukazují, jak stručně formulovat postup a jak odpověď ukončit.

To je zásadní rozdíl pro ekonomiku celé architektury. Mohlo by stačit několik pevných ukázek bez vyhledávače a databáze podobných úloh.

Do G19c bych proto okamžitě přidal kontrolní experiment s náhodnými a pevnými ukázkami.

Hodnocení jednotlivých mezí

Zdroj všech původních mezí – deník 15, kapitola 27⁠￼ a g19c.py⁠￼.

Mez	Verdikt	Důvod a požadovaná oprava
D0 – reprodukce do 2 bodů	Drží s výhradou	Vedle celkové přesnosti porovnat shodu jednotlivých odpovědí. Stejná přesnost může skrývat jiné chyby.
D1 – ztráta nejvýše 3 body	Drží s výhradou	Rozumná praktická hranice. Pro potvrzení musí vyhovět i horní hranice intervalu nejistoty.
D2 – prodloužení přidá alespoň 3 body	Nedostačuje	Musí se současně změřit, kolik získá přesný model.
D3 – druhé kolo přidá alespoň 2 body	Nedostačuje	Chybí náhodné příklady, pevné příklady a změna zadání bez paměti.
D4 – kvalita a délka odpovědí	Drží s výhradou	Doplnit skutečný čas a náklady. Přečtený a vygenerovaný token nemají automaticky stejnou cenu.
D5 – větší hrubý překoná menší přesný o 4 body	Drží	Vhodné srovnání schopností. Hardwarovou výhodu musí samostatně prokázat G21.
D6 – u menší dvojice ztráta nejvýše 3,3 bodu	Drží s výhradou	Je to doplňková hypotéza odvozená z předchozího pozorování.

D2 má metodickou chybu

Představme si hypotetický výsledek, kdy hrubý model po prodloužení získá čtyři body a přesný model získá také čtyři body.

Podle současné meze D2 experiment uspěje. Rozdíl mezi modely se ale vůbec nezmění.

Proto doplnit ukazatel:

\Delta =
(A_{\text{hrubý,dlouhý}}-A_{\text{hrubý,krátký}})
-
(A_{\text{přesný,dlouhý}}-A_{\text{přesný,krátký}})

Kladný výsledek ukáže, o kolik více hrubému modelu pomohlo prodloužení.

Stačí 819 nových úloh?

Na první rozhodnutí ano. Na průkaznou rovnocennost záleží na počtu rozdílných odpovědí.

V původní dvojici modelů se 4 miliardami vah jsem našel 61 úloh z 500, u kterých se modely lišily ve správnosti. To představuje 12,2 % úloh. Zdroj g19_q4.json a g19_t4.json.

Při podobné četnosti rozdílných odpovědí vychází následující orientační statistická přesnost.

Počet testovacích úloh	Přibližná polovina 95% intervalu párového rozdílu
500	±3,1 bodu
819	±2,4 bodu
2 000	±1,5 bodu
5 000	±1,0 bodu

Vlastní výpočet z četnosti neshod v uvedených souborech. Poslední dva řádky jsou návrhové velikosti budoucích testů.

Pokud na nových úlohách vyjde rozdíl 2,8 bodu při povolených třech bodech, bude splněna bodová mez. Stále ale nebude prokázáno, že skutečná ztráta nepřesahuje tři body.

Další chyby ve zdrojovém kódu G19c

V g19c.py a g2.py jsem našel následující problémy.

* ended znamená přítomnost textu Answer: kdekoliv v odpovědi. Neověřuje, zda za ním skutečně následuje platný výsledek.
* last_number() může při chybějícím závěrečném řádku uznat náhodou správný mezivýsledek.
* Dlouhá odpověď se generuje znovu v jiné dávce. Je potřeba ověřit, že její začátek odpovídá původní krátké odpovědi.
* U opakovaných odpovědí se neukládá celý původní krátký text.
* Výpočet mezí používá hodnoty zaokrouhlené na desetiny procentního bodu. Rozhodovat se má z nezaokrouhlených hodnot.
* Strop 1 024 tokenů je stále strop. Je nutné samostatně vykázat, kolik odpovědí ho vyčerpalo.

Zdroj – g19c.py⁠￼ a g2.py⁠￼.

⸻

A2. G21 – skutečná hardwarová úspora

Toto je podle mě ekonomicky nejdůležitější experiment celé dosavadní série.

Konečně se porovnává něco, co lze skutečně provozovat na konkrétním hardwaru.

Jsou dvojice skutečně stejně velké?

Hrubý model	Běžný 4bitový model	Rozdíl velikosti souboru hrubého modelu
4 mld. vah, 1 075 MB	1,7 mld. vah, 1 107 MB	−2,9 %
8 mld. vah, 2 182 MB	4 mld. vah, 2 497 MB	−12,6 %
27 mld. vah, 5 994 MB	8 mld. vah, 5 028 MB	+19,2 %

Zdroj velikostí – deník 15, kapitola 28⁠￼. Procentní rozdíly jsou můj přepočet plánovaných velikostí souborů.

První dvojice je velikostně velmi dobře srovnatelná. Druhá dokonce znevýhodňuje hrubý model velikostí dostupného souboru. Třetí zvýhodňuje hrubý model a současně mění rodinu modelu.

Výsledky třetí dvojice bych proto oddělil od hlavního potvrzovacího experimentu.

Co má být hlavní měřítko?

Pro tvůj cíl bych použil následující pořadí.

Priorita	Měřítko	Proč
Nejvyšší	Cena za správně dokončenou úlohu	Přímý ekonomický přínos
Velmi vysoká	Skutečná provozní VRAM při stejném zatížení	Určuje potřebnou grafickou kartu
Velmi vysoká	Kvalita na nezávislých úlohách	Zajišťuje rovnocennost
Vysoká	Doba do dokončení odpovědi	Použitelnost
Vysoká	Spotřeba energie na správnou odpověď	Provozní efektivita
Střední	RAM a velikost externí paměti	Možnost přesunutí zátěže mimo GPU
Pomocná	Velikost souboru	Náklady na uložení a přenos

Stejné megabajty souboru jsou legitimní vědecké srovnání komprese. Pro rozhodnutí o nákupu hardwaru musí být hlavní laťkou skutečná provozní paměť a cena za správnou odpověď.

Posouzení E0 až E6

Zdroj mezí – g21.py⁠￼ a deník 15, kapitola 28.

Mez	Verdikt	Výhrada
E0 – sbalená a rozbalená varianta do 2 bodů	Drží s výhradou	Chybí kontrola hlavního hrubého modelu s 8 mld. vah.
E1 – VRAM nejvýše 1,5násobek souboru	Nedostačuje	Malá VRAM sama o sobě nezaručuje, že se část modelu nepočítá na CPU.
E2 – alespoň +2 body v počtech a nejvýše −1 bod při čtení	Drží s výhradou	Chybí povinná mez pro spojování dvou faktů a statistická průkaznost.
E3 – totéž u menší dvojice	Drží	Nutné sjednotit původ a kvalitu kvantizace kontrolního modelu.
E4 – rychlost alespoň 70 % kontrolního modelu	Drží s výhradou	Měření rychlosti je příliš krátké a nezahrnuje úplnou cenu odpovědi.
E5 – znalosti bez paměti lepší o 2 body	Drží	Vhodný vedlejší ukazatel.
E6 – největší dvojice	Průzkumné	Rozdílná rodina, velikost souborů a režim přemýšlení komplikují závěr.

Kritické chyby G21, které bych opravil

1. E0 se v automatickém běhu nemusí vůbec vyhodnotit

V run21.sh⁠￼ se spouští:

python "$HERE/g21.py" limits "$WORK"

Funkce limits() v g21.py očekává pro kontrolu E0 ještě cestu k výsledkům G19c.

Bez ní se E0 vypíše jako not run.

Tohle je konkrétní chyba automatického vyhodnocení. Doplnit závěrečný společný přepočet obou sérií.

2. Měření VRAM může falešně projít

Funkce card() při chybě měření vrací nulu. Podmínka E1 potom může vyjít jako splněná, protože nulová naměřená paměť je pod povoleným limitem.

Navíc program odečítá nvidia-smi v intervalu půl sekundy a porovnává jeho hodnoty v MiB s velikostí souboru v desetinných MB. Zdroj g21.py, funkce card, watch a limits.

Požaduji:

* Neplatné měření označit jako neplatné.
* Sjednotit jednotky.
* Ověřit skutečné rozložení vrstev mezi CPU a GPU.
* Zapsat velikost paměti vah, pracovní paměti a KV cache odděleně.
* Ověřit, že nedochází k nechtěnému přesouvání výpočtu do operační paměti.

3. Hlavní rozhodnutí ignoruje část vlastních výsledků

Deník uvádí, že při splnění E2 nebo E3 se základem stane největší dostupný hrubý model.

S tím nesouhlasím.

Úspěch malé dvojice neopravňuje k automatickému výběru největšího modelu. Ten může současně prohrát v E6, být pomalejší a vyžadovat více provozní paměti.

Každou velikost hodnotit samostatně.

4. Spojování faktů může výrazně propadnout a experiment stále uspěje

V G21 se hotpot_given vypočítá a vypíše, ale úspěch E2 a E3 na něm nezávisí.

Přitom dokument 18, položka P4, uvádí u hrubých modelů ztrátu 9,7 a 10,1 bodu v přísném hodnocení úlohy se dvěma fakty.

Takový propad je pro obecnou inteligenci zásadní.

Navrhuji dodatečnou, samostatně označenou mez E7. Při spojování dvou dodaných faktů připustit nejvýše dva procentní body ztráty vůči kontrolnímu modelu.

Jde o můj nový návrh hranice. Původní meze zachovat.

5. Rychlost se měří příliš úzce

g21.py měří rychlost jednoho uživatele na prvních osmi matematických úlohách s maximálně 256 vygenerovanými tokeny. Hlavní experiment dovoluje 1 024 tokenů.

To je slabý podklad pro ekonomické rozhodnutí.

Měřil bych zvlášť:

* čas do prvního tokenu,
* čas do dokončení odpovědi,
* rychlost čtení zadání,
* rychlost generování,
* medián a pomalé odpovědi,
* počet správných úloh za hodinu,
* energii spotřebovanou na správnou úlohu.

Který protějšek chybí?

Především běžná čtyřbitová a ternární varianta stejného modelu o stejné velikosti.

Například ternární model s 8 miliardami vah proti čtyřbitovému modelu s 8 miliardami vah.

Současná hlavní dvojice srovnává zároveň odlišnou velikost a reprezentaci vah. Je dobrá pro praktickou otázku, co se vejde do paměti. Nedokáže sama oddělit přínos většího modelu od ceny ternární reprezentace.

Doplnil bych i kontrolu běžného čtyřbitového modelu v jeho standardním optimalizovaném běhovém prostředí.

⸻

B. Nové třídění výsledků

Verdikt: Dokument 18 je výrazně přesnější než předchozí stav, ale koš „potvrzeno“ stále míchá ověřené technologie, jednotlivá pozorování a vlastní výzkumné objevy.

Zdroj – 18-soupis-pokusu-a-rozhodnuti.md⁠￼.

Co bych změnil v potvrzených výsledcích

Položka	Můj verdikt	Co skutečně platí
P1 – externí paměť faktů	Ponechat	Na měřených faktických otázkách přináší výhodu. Známý princip.
P2 – učené čtení paměti	Ponechat s výhradou	Vlastní velikost efektu pochází z jednoho doučení.
P3 – vrstvy jistoty	Rozdělit	Schopnost řídit důvěru značkou je doložena. Zvýšení pravdivosti odpovědí obecně doloženo není.
P4 – větší ternární model	Přesunout částečně do slibných	Výsledek na matematice je skutečný. Provozní převaha čeká na G21.
P5 – paměť odpovědí s bránou	Rozdělit	Přínos uložených odpovědí je doložen. Spolehlivá provozní brána zatím chybí.
P6 – paměť zrychluje učení	Ponechat pro umělý svět	Přenos na skutečný jazykový model vyžaduje samostatný důkaz.
P7 – rušení paměti	Ponechat pro umělý svět	Dobrý kandidát pro skutečný trénink.
P8 – jistota roste z oprav	Přesunout do slibných	Zvolený strop jistoty není ověřené optimum.
P9 – jednobitový čtenář zákonů	Přesunout do slibných	Jedno losování a správnou adresu dodává program.
P10 – jistota přes řetěz	Rozdělit	Některé dílčí schopnosti fungují, společná mez pro svědky nevyšla.
P11 – postup s mezikroky	Přesunout do slibných	Velmi zajímavý výsledek z jednoho losování.
P12–P21 – převzaté technologie	Samostatný koš	Lze je použít při stavbě. Nejsou vlastními výsledky ADN-R.

Vnitřní rozpor předpisu

Dokument 17, pravidlo U50⁠￼ požaduje, aby se závěr z jednoho losování nedostal do potvrzených výsledků.

P9, P10 a P11 přesto výslovně uvádějí jedno losování.

To je potřeba sjednotit.

Současně opakované spuštění deterministického veřejného modelu na totožných otázkách nepovažuji za nezávislou replikaci. U takových experimentů je cennější nová sada otázek.

P5 obsahuje zvlášť důležitý problém

Ve zprávě g4_g4t.md⁠￼ je pokrytá otázka definována podle toho, zda některý z přiložených záznamů obsahuje správnou odpověď na aktuální otázku.

To je při analýze legitimní. V provozu ale správnou odpověď předem neznáme.

Uváděných 17,2 % pokrytých hledacích a 35,5 % pokrytých kvízových otázek proto nelze automaticky považovat za podíl práce, kterou lze bezpečně předat malému modelu.

Je potřeba naučit systém toto pokrytí rozpoznat bez znalosti správné odpovědi.

Co je zavřené příliš široce

Položka	Doporučená změna
Z3 – pyramida	Uzavřít zkoušené konfigurace a způsob předávání. Zobecnění na všechny velikostní kaskády je příliš silné.
Z13 – paměť provozu	Uzavřít úplnou náhradu velkého modelu v měřených datových proudech. Částečná náhrada zůstává otevřená.
Z16 – součet políček	Vést jako zastavené neustálené experimenty.
Z20 – paměť ukázek	Oddělit menší a větší model. U většího se bodový výsledek zlepšil.
Z22 – směrové koeficienty	Uzavřít prokázanou nevýhodu při konkrétních paměťových rozpočtech. Společná naučená adresa stále nebyla otestována.
Z25 – převzaté slepé cesty	Každou ponechat výhradně v rozsahu konkrétní publikované konfigurace.
Z26 – vlastní ověřená řešení	Uzavřít konkrétní recept. Obecný zákaz v U41 je příliš široký.

Co bych naopak uzavřel šířeji

* Vydávání vypočtené velikosti vah za skutečnou úsporu hardwaru.
* Používání dokonalého výběru neuronů nebo správné adresy dodané programem jako důkazu provozní výhody.
* Vydávání zlepšení díky většímu množství dostupných informací za zvýšení obecné inteligence.
* Vyhodnocování úspěchu podle rozdílů menších, než je statistická rozlišovací schopnost experimentu.

Toto jsou metodické slepé cesty napříč celým výzkumem.

⸻

C. G19t – druhá vlna

Verdikt: Původní hlavní hypotéza v této konfiguraci neuspěla, ale detailní přepočet ukazuje, že doučení čtení paměti odstranilo podstatnou část jejího škodlivého účinku.

Tady jsem našel další výsledek, který bych rozhodně zapsal do deníku.

Křížové porovnání

Přepočítal jsem všechny kombinace způsobu doučení a skutečného použití paměti.

Způsob doučení	Test bez paměti	Test s pamětí	Účinek přidání paměti
Doučení bez paměti	75,2 %	69,6 %	−5,6 bodu
Doučení s pamětí	73,6 %	73,8 %	+0,2 bodu

Zdroj – vlastní přepočet správnosti na 500 úlohách ze souborů g19t_t17v.json⁠￼ a g19t_t17w.json⁠￼.

Co je na tom zajímavé

Interakce mezi způsobem učení a přítomností paměti vychází:

0{,}2-(-5{,}6)=+5{,}8\text{ bodu}

Orientační párový 95% interval této interakce vypočtený z obou surových souborů je přibližně +0,9 až +10,7 bodu. Zachycuje nejistotu přes otázky, nikoliv přes různá losování tréninku.

To je výzkumně zajímavý signál.

Model doučený s pamětí se jí dokázal přizpůsobit. Přestala mu výrazně škodit. Ještě nevíme, zda ji skutečně využívá, nebo se ji naučil ignorovat.

To jsou dvě velmi odlišné možnosti.

Co říkají původní meze

Zdroj – g19t_u_limits.log⁠￼.

Mez	Výsledek	Verdikt
W0 – platnost pokusu	Učitel vyřešil 84,9 % učicích úloh, paměť obsahuje 6 217 řešení	Splněna
W1 – s pamětí alespoň 75 %	68,6 % správných odpovědí	Nesplněna
W2 – doučený čtenář alespoň 78,6 %	73,8 % správných odpovědí	Nesplněna
W3 – alespoň +2 body proti doučení bez paměti	−1,4 bodu	Nesplněna
W4 – doučení bez paměti alespoň 73 %	75,2 % správných odpovědí	Splněna

Původní verdikty tedy uznávám.

Výpočetní cena doučení

Ze stejných souborů g19t_t17v.json a g19t_t17w.json vyplývá:

Varianta	Doba samotného doučení
Bez paměti	565 sekund
S pamětí	2 496 sekund

Doučení s pamětí trvalo 4,42× déle, přičemž konečná přesnost byla o 1,4 bodu nižší.

Z ekonomického pohledu je zastavení této konkrétní varianty správné.

Co bych ještě ověřil

Na již doučeném modelu provést levný test bez dalšího tréninku:

* správné podobné příklady,
* náhodné příklady,
* příklady s úmyslně chybným výsledkem,
* stejné zadání bez příkladů,
* příklady se stejnou matematickou strukturou, ale jinými názvy a čísly.

Pokud se výsledky téměř nezmění, model se pravděpodobně naučil paměť ignorovat. Pokud správné strukturální příklady pomohou a chybné uškodí, existuje důkaz skutečného využívání paměti.

Ještě jedna terminologická oprava

V g19u.py⁠￼ je kontrolována správnost výsledného čísla a formát odpovědi. Délka uloženého postupu je omezena na 1 200 znaků.

Správné výsledné číslo nezaručuje správný postup.

Navíc řešení generuje přesné dvojče, nikoliv samotný hrubý model.

Přesnější název experimentu by tedy byl doučení hrubého modelu na řešeních přesného učitele se správným konečným výsledkem.

⸻

D. Co přehlédla zpětná kontrola

Verdikt: Zpětná kontrola opravila podstatnou část předchozích chyb, ale stále zaměňuje několik statistických rozkladů za vysvětlení příčiny.

Nezávislé přepočty

Následující čísla jsem získal přímo z jednotlivých odpovědí v JSON souborech.

Kontrolované tvrzení	Vlastní přepočet	Verdikt	Zdroj
Přesnost hrubého 4miliardového modelu	421 / 500 = 84,2 %	Sedí	g19_t4.json
Přesnost přesného 4miliardového modelu	456 / 500 = 91,2 %	Sedí	g19_q4.json
Náskok hrubého 4miliardového nad přesným 1,7miliardovým	59 úloh lepších, 36 horších, čistě +4,6 bodu	Sedí	g19_t4.json, g19_q17.json
Rozdíl při odpovědích se závěrečným řádkem u obou	424 proti 414 správným ze 441, rozdíl 2,27 bodu	Sedí	g19_q4.json, g19_t4.json
Selektivní opakování s podobnými řešeními	440 / 500 = 88,0 %	Sedí	g19_t4.json
Selektivní opakování s náhodnými řešeními	438 / 500 = 87,6 %	Nová kontrola	g19_t4.json
Doučený čtenář proti doučení bez paměti	22 opravených, 29 pokažených, čistě −1,4 bodu	Sedí	g19t_t17v.json, g19t_t17w.json

Soubory jsou odkazované v oddílech A a C.

D1. Tvrzení „32 z 35 ztracených úloh jsou nedopsané“

Tohle je potřeba formulovat přesněji.

Z g19_q4.json a g19_t4.json vychází:

Kategorie	Přesný model	Hrubý model
Celkem chybných odpovědí	44	79
Chybných bez závěrečného řádku	18	50
Chybných se závěrečným řádkem	26	29

Rozdíl v počtu všech chyb je 35. Rozdíl v počtu chyb bez závěrečného řádku je 32.

Aritmeticky to sedí.

Neznamená to však, že prodloužení odpovědi opraví 32 konkrétních úloh.

Párový rozklad stejných souborů ukazuje:

Situace	Počet úloh	Čistý náskok přesného modelu ve správných odpovědích
Oba mají závěrečný řádek	441	+10
Jen přesný má závěrečný řádek	37	+27
Jen hrubý má závěrečný řádek	7	−4
Ani jeden nemá závěrečný řádek	15	+2
Celkem	500	+35

Takže jde o rozdíl mezi kategoriemi chyb, nikoliv o identifikaci příčiny každé jednotlivé chyby.

G19c je přesně ten experiment, který může tuto hypotézu rozhodnout.

D2. Nejlepší výsledek paměti nemusí být výsledkem vyhledávání

Dokument 19 uvádí zlepšení hrubého modelu se 4 miliardami vah z 84,2 % na 86,8 %.

V g19_t4.json ale 86,8 % odpovídá náhodným příkladům. Nejpodobnější příklady dosáhly 85,6 %.

To předchozí podrobná zpráva zaznamenala, ale souhrn by měl explicitně zdůraznit, že přínos samotného vyhledávání nebyl prokázán.

D3. Zlepšení doučení může znamenat odolnost proti rušení

Výše vypočtená interakce +5,8 bodu v G19t je důležitý nový ukazatel.

Má význam i pro původní myšlenku ADN-R. Budoucí systém musí umět rozlišit, kdy paměť použít, kdy ji ignorovat a kdy ji považovat za nedůvěryhodnou.

D4. Výzkum stále používá nestejné definice úspěchu

V různých částech projektu se střídají:

* přesnost výsledného čísla,
* přítomnost správného výrazu,
* F1 překryv slov,
* řešení s dodanými správnými podklady,
* teoretická úspora násobení,
* vypočtené megabajty,
* skutečná provozní paměť.

Každé měřítko je použitelné. Nelze je ale spojovat do jediného násobku komprese inteligence.

D5. Omezená reprodukovatelnost

Dokument 19 na konci přiznává chybějící výsledky G7 a G13 a část dat G4 a G4t umístěnou na jiné větvi.

Proto nepovažuji celou historickou sérii za plně nezávisle reprodukovatelnou z posuzovaného commitu.

Zdroj – 19-zpetna-kontrola-vysledku.md⁠￼, závěrečný oddíl.

⸻

E. Oponentura částí 3 a 4 po opravách

Verdikt: Největší výzkumná hodnota zůstává v oddělení faktů, pravidel a výpočtu, ve způsobu společného učení a v malém čtenáři externích pravidel.

U následujících historických sérií vycházím z opravených kontrolních zpráv. Úplnou nezávislou reprodukci všech historických běhů jsem neprováděl.

Série	Verdikt	Závěr po oponentuře	Zdroj
G13	Drží s výhradou	Naučené rozhodování nepřekonalo jednoduchý práh při srovnatelné ztrátě kvality, úspora 1,36× proti 1,39× se týká modelovaného výpočtu.	pyramid_g7_g13.md⁠￼
G1c	Drží s výhradou	Společné učení zlepšilo skládání pravidel ve všech šesti porovnávaných dvojicích, část efektu však může způsobovat režim restartů a rozdílný průběh učení.	g1b_g1c_g1d.md⁠￼
G1d	Drží	Při 192 milionech učicích otázek dosáhly dvě sítě bez paměti 90,4 % a 27,3 % správného odvozování, což dokládá silnou nestabilitu a neprokazuje trvalý nedostatek kapacity.	g1b_g1c_g1d.md
G4t	Drží s výhradou	Přínos paměti a doučení je v měřených proudech podobný, statistická rovnocennost a provozní cena prokázané nejsou.	g4_g4t.md⁠￼
G3a	Slibné	Tabulka tří hodnot vykázala náskok 4,7 až 12,3 bodu v odvozování při podobném vypočteném paměťovém rozpočtu, ale pochází z jednoho losování.	g3_g12.md⁠￼
G3b	Nerozhodnuto	Odložené zapnutí součtu osmi položek dosáhlo 51,3 % proti 11,7 % správného odvozování při 24 milionech otázek, ale běh byl přerušen.	g3_g12.md
G12	Drží s výhradou	Paměť podporuje učení při různých přesnostech vah, zatímco obecné zmírnění ztráty způsobené kvantizací potvrzené není.	g3_g12.md
G17	Slibné	Při stejné šířce přidala varianta se 64 sadami koeficientů 8,4 bodu správného odvozování, výhodu při stejných megabajtech však neprokázala.	g17_g18.md⁠￼
G18	Velmi slibné	Jednobitový čtenář dokáže v umělém světě vykonávat nově dodané zákony, správnou adresu zákona mu však vybírá program.	g17_g18.md
G19	Drží s výhradou	U modelu s 1,7 miliardy vah podobné ukázky snížily přesnost ze 73,0 na 68,2 %, u většího modelu se přínos cíleného výběru proti náhodě neprokázal.	g19_g20.md⁠￼ a vlastní přepočet G19

⸻

F. Co už svět zná a kde může být vlastní přínos ADN-R

Verdikt: Jednotlivé základní mechanismy mají silné předchůdce v literatuře. Vlastní přínos může vzniknout jejich konkrétním společným uspořádáním a prokázáním jeho ekonomické výhody.

Myšlenka ADN-R	Existující práce	Co převzít a na čem stavět
Váha jako součet položek tabulek	AQLM – Extreme Compression of Large Language Models via Additive Quantization	Použít jako přímou kontrolu G3b a G3c. Samotný součet položek tabulek je známý. 
Naučené čtení paměti a rušivé záznamy	RAFT – Adapting Language Model to Domain Specific RAG	Převzít učení s relevantními i rušivými dokumenty pro G20b. 
Různá důvěryhodnost zdrojů	Retrieval-Augmented Generation with Estimation of Source Reliability	Převzít srovnání spolehlivosti zdrojů. Vlastní hypotézou může být dlouhodobá aktualizace důvěry společně s hrubými vahami. 
Mezikroky a nástěnka	Show Your Work – Scratchpads for Intermediate Computation	Převzít princip explicitních mezivýsledků. Zkoumat minimální potřebnou přesnost čtenáře. 
Pyramida levný model → drahý model	FrugalGPT	Převzít nákladové vyhodnocení celé kaskády. 
Dohledávání pouze podle potřeby	Adaptive-RAG	Převzít rozhodování mezi řešením bez paměti, jednoduchým dohledáním a složitějším dohledáváním. 

Co podle mě stojí za vlastní výzkum

1. Jedna naučená adresa současně vybírá znalost a výpočet

Tohle bych považoval za jednu z nejzajímavějších původních hypotéz ADN-R.

Stejná reprezentace otázky by určovala:

* kde se nachází relevantní znalost,
* kterou část sítě aktivovat,
* který postup načíst,
* kolik výpočetních kroků použít,
* zda je potřeba kontrola.

Musí se ale porovnat se systémem, který má pro každou funkci vlastní nezávislý mechanismus.

Společná adresa může šetřit výpočet. Může ovšem také způsobit, že jediná chyba současně pokazí výběr znalostí i výpočetní cesty.

2. Minimální neuronové jádro schopné vykonávat pravidla dodaná po tréninku

To je výzkumně zajímavější než samotné zmenšování souborů.

Pokud bude možné přidávat nové zákony, procesy a znalosti bez nového trénování jádra, může vzniknout systém, jehož znalostní kapacita roste výrazně rychleji než velikost neuronové sítě.

Přímou překážkou je zatím vyhledání správného pravidla a jeho aplikace na dosud neviděnou situaci.

3. Společné škálování přesnosti vah a externí paměti

Zjišťovat, které druhy informací lze vyjmout z vah, aby bylo možné snížit přesnost neuronového jádra bez odpovídajícího poškození jeho schopnosti uvažovat.

Tady vidím největší potenciál G22.

4. Dynamická konsolidace zkušeností

Dlouhodobě bych ponechal i původní myšlenku spánku. Měřil bych schopnost převádět často používané konkrétní zkušenosti na obecnější pravidla a následně odstranit nadbytečné záznamy.

To by mohlo zabránit nekontrolovatelnému růstu paměti.

U žádného z těchto bodů zatím netvrdím světovou novost. Tu musí prokázat cílená rešerše konkrétní matematické formulace.

⸻

G. Další experimenty a pořadí výzkumu

Verdikt: Dokončil bych rozpracované série, předřadil samostatné vyhledávání pravidel a následně spojil jeho výsledky s G22.

Původní pořadí pochází z dokumentu 18, oddílu „Slibné“. Následující pořadí je moje doporučení.

Nová priorita	Směr	Rozhodnutí
1	S4 – G21	Dokončit a opravit měření provozních nároků.
2	S3 – G19c	Dokončit a přidat kontrolu náhodných a pevných příkladů.
3	S2 – G20	Dokončit kombinaci na reálném modelu, další verzi učit i s chybnou pamětí.
4	S6 – G18b	Předřadit před rozsáhlý G22. Ověřit samostatné vyhledávání pravidel.
5	S5 – G22	Hlavní vlastní architektonický experiment.
6	S9 – G3c	Ověřit přehlédnuté výsledky tabulek na dalších losováních.
7	S10 – G17	Přidat kontroly adresy a porovnat při stejném výpočtu.
8	S8 – jistota svědků	Dokončit levné experimenty a ověřit závislé zdroje.
9	S7 – G14	Dokončit současný běh, nákladné škálování podmínit výsledkem samostatného směrování.

Pořadí vyjadřuje výzkumnou prioritu, nikoliv nutnost zastavit již běžící experimenty.

Navrhuji nový rozhodující experiment G22

Hlavní otázka

Kolik informace musí skutečně zůstat v neuronových vahách, aby systém dokázal samostatně uvažovat?

Varianta experimentu navazující na S5 a S6.

Varianta	Obsah externí paměti	Co musí zvládnout síť
A	Nic	Fakta, pravidla, postupy i odvozování
B	Fakta	Pravidla, postupy a odvozování
C	Fakta a pravidla	Výběr pravidel, postupy a odvozování
D	Fakta, pravidla a postupy	Výběr a vykonání
E	Totéž jako D, ale s chybnými a zastaralými záznamy	Výběr, vykonání a posouzení důvěryhodnosti

Každou variantu otestovat při přesnosti vah 16, 4, 2 a 1 bit podle návrhu S5 v dokumentu 18.

Vznikne 20 základních konfigurací. Při třech nezávislých losováních jde o 60 tréninkových běhů. To je můj návrh experimentální matice.

Před drahým škálováním provést malou technickou zkoušku.

Povinné kontrolní podmínky

* Stejné množství učicích příkladů.
* Stejná složitost úloh.
* Stejné pořadí učení v primárním porovnání.
* Stejný limit trénovacího výpočtu v doplňkovém porovnání.
* Adresu musí síť získat sama.
* Výsledky i pro zcela nová pravidla přidaná po ukončení tréninku.
* Započítat velikost pravidel, faktů, indexů a vyhledávače.
* Porovnat s obyčejným programovým vykonávačem pravidel, pokud jej formát úlohy umožňuje.

Poslední podmínka je důležitá. Pokud bude levný běžný program stejně kvalitní jako naučený čtenář, má smysl jej použít jako součást finální architektury.

Navrhované nové rozhodovací meze

Následující hodnoty jsou moje doporučení pro budoucí experiment. Nejde o dosavadní výsledky.

Ukazatel	Navrhovaná mez úspěchu
Ztráta kvality proti přesné kontrolní síti	Nejvýše 2 procentní body
Úspora celkové provozní paměti	Alespoň 3×
Úspora ceny správně dokončené úlohy	Alespoň 2×
Nalezení správného pravidla	Alespoň 90 %
Správná aplikace nového pravidla	Alespoň 85 %
Převzetí úmyslně chybného záznamu u známé skutečnosti	Nejvýše 5 %
Nezávislá losování	Alespoň 3

Řádovou úsporu bych ponechal jako samostatnou vyšší metu. Její dosažení vyžaduje srovnatelnou kvalitu při alespoň desetinásobně nižší skutečné ceně řešení.

⸻

Musí se opravit

1. G21 – automatické vyhodnocení E0. Propojit výsledky G19c a G21.
2. G21 – měření VRAM. Odstranit možnost falešného průchodu při nulovém měření a ověřit skutečné umístění výpočtu.
3. G19c – přidat náhodné a pevné příklady. Dosavadní výsledky ukazují téměř stejný přínos jako cílené vyhledávání.
4. G19c – opravit interpretaci D2. Vyhodnocovat rozdíl zlepšení obou modelů.
5. Rozhodovat z nezaokrouhlených hodnot a doplnit statistickou nejistotu do závazného verdiktu.
6. Doplnit do G21 povinné hodnocení spojování více faktů.
7. Oddělit vlastní potvrzené výsledky od převzatých technologií a jednotlivých losování.
8. Zúžit pravidlo U41 o zákazu paměti podobných řešení.
9. Doplnit chybějící surové výsledky historických experimentů.
10. Zavést jednotné ekonomické měření správně vyřešeného případu včetně externí paměti.

Doporučuji

* Dokončit současné GPU série bez změny jejich původních mezí. Nové kontroly označit jako dodatečné.
* Zapsat do deníku vlastní přepočet interakce doučení s pamětí z G19t.
* Předřadit samostatné hledání zákona v G18b.
* U G22 samostatně měřit množství znalostí ve vahách a schopnost pracovat s externími znalostmi.
* Vést otevřenou větev společné adresy pro výběr paměti i výpočetní oblasti.
* Zatím neinvestovat významnou část rozpočtu do tréninku vlastní velké sítě od nuly.

⸻

Můj závěr pro tebe jako majitele projektu

[majitel], po této kontrole bych výzkum určitě nezastavoval. Zároveň bych si velmi hlídal, co vlastně chceme objevit.

V současnosti vidím tři rozdílné úrovně výsledků.

Cíl	Současný stav
Provozovat větší jazykový model na menším hardwaru	Reálně nadějné, rozhoduje G21
Zvětšovat znalostní kapacitu bez úměrného zvětšování neuronové sítě	Dílčí pozitivní výsledky, zejména G18
Vytvořit řádově levnější obecnou inteligenci při stejné kvalitě	Dosud neprokázáno

Největší vlastní potenciál ADN-R podle mě leží v možnosti oddělit schopnost uvažovat od množství uložených znalostí.

Představ si, že by v budoucnu stačilo poměrně malé neuronové jádro, které se naučí několik obecných schopností:

* pochopit problém,
* nalézt potřebné informace,
* vybrat správná pravidla,
* kombinovat je,
* ověřit výsledek,
* rozpoznat vlastní nejistotu.

Samotné znalosti, pravidla, zkušenosti a postupy by mohly postupně růst v levnější externí paměti.

Pokud se podaří prokázat, že takové jádro zvládá nové kombinace a nové zákony bez dalšího trénování, bude to mnohem významnější výsledek než samotné zmenšení souboru modelu.

G21 rozhodne, jak levně dokážeme provozovat současnou technologii. G18b a G22 mohou začít rozhodovat o tom, zda má ADN-R vlastní architektonickou výhodu.
