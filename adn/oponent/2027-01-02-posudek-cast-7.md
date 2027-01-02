# Posudek nezávislého oponenta, část 7 (doslovně)

Přijato od majitele 2. 1. 2027 ve 12:33 UTC. Text je uložen doslova, jak přišel (tabulky jsou oddělené tabulátory,
odkazy se při vložení nezachovaly). Jediná úprava: oslovení jménem je nahrazeno slovem „[majitel]“.
Posuzovaný commit: `2e2d704d`. Zapracování: `adn/docs/15-adn-r-vyzkumna-vetev.md`, kap. 33.

---

Nezávislá oponentura ADN-R – část 7

Výzkum se skutečně posunul. Nejsilnějším výsledkem této série je schopnost hrubého modelu výrazně zlepšit práci s dodanými informacemi. Druhým významným výsledkem je zjištění, že jednobitová síť se při delším učení dokáže naučit vyhodnocovat důvěryhodnost více zdrojů.

Naopak růst pyramidy zatím ekonomicky neobstál a směrové koeficienty neprokázaly očekávanou paměťovou úsporu.

Našel jsem také několik nových skutečností, které dosavadní vyhodnocení nezachytilo.

Oblast	Verdikt
G20 – čtení externích znalostí	Skutečný pozitivní výsledek
G20 – spojování více faktů	Výrazné zlepšení, příčina zatím neprokázaná
G20 – matematika	Hlavní mez nesplněna
G19c – délka odpovědi	Potvrzený významný vliv, odstranění většiny ztráty statisticky nepotvrzeno
G17 – směrové koeficienty	Správně omezená priorita, měkkou směs zachovat
G14 – růst pyramidy	Správně zastaveno v měřené podobě
G18 – jednobitový čtenář a jistota	Významný pozitivní výsledek, nutná replikace
Sedminásobná komprese	Doložený teoretický poměr velikostí vah, provozní výhoda neprokázána
Řádová úspora obecné inteligence	Nadále neprokázána

Rozsah kontroly

Posuzoval jsem repozitář na commitu 2e2d704d⁠￼.

Otevřel jsem hlavní dokumenty, zdrojové kódy a výsledkové soubory. Surové komprimované výsledky G20, G19c a kontrolních modelů jsem rozbalil a provedl vlastní párové výpočty. U G14 jsem přepočítal výsledkovou tabulku, u G17 vybrané rozhodující běhy a u svědků jednotlivé skupiny výsledků.

Nové modely jsem netrénoval. V repozitáři jsem nic neměnil.

Hlavní dokumenty, na které se dále odkazuji:

* Balíček části 7⁠￼
* Deník 15⁠￼
* Předpis učení 17⁠￼
* Soupis výsledků 18⁠￼
* Plán výzkumu⁠￼

⸻

1. Návrhy před výsledkem

1.1 Čtenář zákonů – meze M0 až M3

Verdikt: Experiment schvaluji jako ověření reprodukovatelnosti. Pro potvrzení minimální potřebné velikosti neuronového jádra nebo obecné schopnosti uvažovat je jeho rozsah nedostatečný.

Zdroj – deník 15, kapitola 30, a laws.py⁠￼.

Posouzení mezí

Mez	Původní požadavek	Posudek	Mění verdikt?
M0	Opakování původního běhu se liší nejvýše o 2 body	Správná kontrola reprodukovatelnosti programu.	Ne
M1	Tabulkový zákon, alespoň 95 % správnosti v každém losování	Dobře postavená a vyvratitelná mez.	Ne
M2	Totéž pro postup s mezikroky	Dobře postavená, ale musí se rozlišovat nový postup a nové základní operace.	Omezuje výklad
M3	Rozdíl mezi losováními nejvýše 5 bodů	Při splnění M1 a M2 je tato podmínka matematicky automaticky splněna.	Ano, prokazování stability

M3 je fakticky nadbytečná

Pokud musí každé losování dosáhnout alespoň 95% správnosti a přesnost nemůže překročit 100 %, rozdíl mezi nejlepším a nejhorším losováním nikdy nepřesáhne pět bodů.

M3 tedy nemůže samostatně selhat, pokud uspějí M1 a M2.

Doporučuji zachovat původní mez a přidat další ukazatel stability. Jako novou návrhovou mez bych použil rozdíl nejvýše dva procentní body mezi losováními.

Výhrada – M0 není zahrnutá do konečného rozhodnutí

Deník 15 v kapitole 30 říká, že splnění M1 až M3 vrací čtenáře do potvrzených výsledků.

M0 ale v tomto rozhodnutí výslovně chybí.

Pokud současná verze programu nedokáže zopakovat starší běh, nelze bez vysvětlení spojovat výsledky obou verzí.

Mění verdikt – ano. M0 musí být kontrolou platnosti před vyhlášením společného výsledku.

Výhrada – tři losování neprokazují vysokou spolehlivost tréninku

Tři úspěšná losování jsou rozumné první minimum.

Pokud by však určité nastavení mělo skutečnou pravděpodobnost úspěšného tréninku 80 %, pravděpodobnost tří úspěšných běhů za sebou je stále 51,2 %.

Jde o můj ilustrativní výpočet 0{,}8^3, nikoliv naměřenou spolehlivost ADN-R.

Proto bych po splnění mezí použil formulaci:

Čtenář zákonů zopakoval požadovanou přesnost ve všech třech nezávislých losováních testovaného umělého světa.

Mění verdikt – ne. Omezuje rozsah jeho platnosti.

Co čtenář zákonů skutečně umí

V laws.py jsem ověřil, že procedurální zákony se skládají ze tří základních operací. Výchozí svět používá 16 základních operací, tedy 4 096 možných uspořádaných trojic. Skript vybírá původní recepty bez opakování.

To je důležité. Experiment skutečně zkouší nové kombinace známých operací.

Zatím neověřuje:

* pochopení neznámé základní operace,
* výběr správného pravidla podle významu otázky,
* rozhodnutí, zda je daný zákon vůbec použitelný,
* práci s rozpornými zákony,
* vytvoření nového pravidla ze zkušenosti.

Navíc přepsané zákony mohou náhodou odpovídat jiným dříve použitým receptům. Současný kód tomu u přepsané sady úplně nebrání.

Mění verdikt – ne pro reprodukovatelnost, ano pro tvrzení o skutečném objevování nových pravidel.

Doporučený další experiment

Vedle současného čtenáře bych postavil následující stupně.

Stupeň	Zadání
A	Správný zákon je přímo dodán.
B	Síť vybírá mezi několika podobnými zákony.
C	Síť sama vyhledává v celé paměti.
D	Některé zákony jsou zastaralé nebo neplatné.
E	Správný zákon v paměti úplně chybí.
F	Síť musí zkombinovat více zákonů bez předem určeného pořadí.

Teprve stupně C až F začnou odpovídat původní ambici ADN-R.

⸻

1.2 G14b – nová podoba růstu pyramidy

Verdikt: Nový návrh má smysl. Největší problém představuje adresa dodaná programem a skutečnost, že původní experiment již částečně zamykal staré směrování.

Zdroj – world3.py⁠￼, balíček části 7, oddíl 5b.

Důležitý nález ve zdrojovém kódu

V původní implementaci při lock=1 již existuje zamykání starých řádků parametrů pointer.

Kód ponechává učitelné nově přidané řádky:

elif p is b.pointer:
    mask[g:] = False

To znamená, že samotné zamčení starých ukazatelů už v původním experimentu bylo.

Proč přesto síť zapomíná?

Protože nové ukazatele mohou při výběru soutěžit se starými a přitáhnout k sobě původní otázky. Původní parametry se přitom vůbec nemusí změnit.

Zmrazení parametrů nezaručuje zachování funkce.

Pokud má G14b přinést změnu, musí chránit i skutečné rozhodování o cestě otázky.

Co přesně bych implementoval

Při trénování nových oblastí uložit na kontrolní sadě původní rozhodnutí směrování a následně měřit:

* kolik starých otázek změnilo oblast,
* kolik z těchto změn bylo prospěšných,
* kolik změn způsobilo chybu,
* zda se zhoršil výkon původní oblasti i při vynucení její původní cesty.

Tím oddělíme zapomínání znalostí od chybného směrování.

Mění verdikt – ano. Bez tohoto rozlišení G14b nebude jednoznačně vysvětlovat příčinu výsledku.

Povinné kontrolní varianty G14b

Varianta	Co ověřuje
Celá síť odemčená s opakováním	Hlavní praktická kontrola
Větší síť trénovaná od začátku	Horní srovnávací hranice
Růst s adresou dodanou programem	Možnosti architektury při dokonalém směrování
Růst s naučenou adresou	Skutečná samostatná funkčnost
Adresa jako obyčejný vstup	Zda stačí pouze informace o oboru
Náhodně přidělované směrování	Zda je rozhodující správný výběr oblasti
Sdílená adresa paměti a sítě	Původní hypotéza ADN-R
Dvě nezávislé naučené adresy	Zda jejich sdílení přináší výhodu

Pozor na zamíchanou adresu. Pokud se pouze jednou přejmenují všechny obory a toto přejmenování zůstane konzistentní během tréninku i testu, síť se může naučit nové názvy. Taková kontrola má omezenou vypovídací hodnotu.

Potřebujeme také skutečně narušit vztah mezi otázkou a přidělenou oblastí.

Má vůbec cenu růst, když běžná síť zvládá nové znalosti?

Ano, ale musí existovat důvod, proč růst potřebujeme.

Původní běžná síť zvládla po doučení nové oblasti na 99,2 % správných jednokrokových odvození. Zdroj g14/w0/sum.csv, běh n_tuner_w0.

Pokud běžná síť již téměř dokonale zvládá nové otázky, přínos růstu se musí hledat v:

* lepším zachování starých znalostí,
* levnějším následném učení,
* nižší potřebě opakování starých dat,
* schopnosti dlouhodobě přidávat další oblasti,
* menším provozním výpočtu při rostoucí kapacitě.

Navrhuji proto vedle jednorázového růstu uskutečnit sérii postupných rozšíření. Jako návrhové minimum bych použil pět po sobě jdoucích rozšíření s průběžným měřením všech starých oblastí.

⸻

2. G20 – první kombinace dílů na skutečném modelu

Verdikt: Výsledek je skutečný a hodnotný. Potvrzuje, že hrubý model s malým přídavkem lze výrazně zlepšit na úlohách s dodanými informacemi. Převaha nad stejně doučeným přesným modelem zatím doložená není.

2.1 Nezávislý přepočet hlavní tabulky

Použité surové soubory:

* g20_t17s.json.gz⁠￼
* g2_q17.json.gz⁠￼
* g2_occ17.json.gz⁠￼

Ověřil jsem také shodu identifikátorů otázek mezi párově porovnávanými výsledky. Pořadí otázek souhlasí.

Úloha	Počet otázek	Hrubý před doučením	Hrubý po doučení	Přesný bez doučení	Rozdíl proti přesnému
Znalosti s vyhledanou pamětí	2 000	858 / 42,9 %	934 / 46,7 %	868 / 43,4 %	+3,3 bodu
HotpotQA s dodanými odstavci	1 000	444 / 44,4 %	625 / 62,5 %	463 / 46,3 %	+16,2 bodu
Matematika s příklady	500	343 / 68,6 %	378 / 75,6 %	398 / 79,6 % bez příkladů	−4,0 bodu
Znalosti bez paměti	2 000	179 / 8,95 %	145 / 7,25 %	209 / 10,45 %	−3,2 bodu
Matematika bez příkladů	500	365 / 73,0 %	368 / 73,6 %	398 / 79,6 %	−6,0 bodu

Čísla ve sloupcích představují počet správných odpovědí a jejich podíl. Vše jsou vlastní přepočty uvedených souborů. Drobné rozdíly v posledních desetinných místech vznikají způsobem zaokrouhlování.

Původní hlavní tabulka sedí.

Párová kontrola proti přesnému modelu

Úloha	Hrubý správně, přesný chybně	Hrubý chybně, přesný správně	Můj 95% interval rozdílu
Znalosti s pamětí	193	127	+1,45 až +5,10 bodu
HotpotQA	239	77	+12,8 až +19,5 bodu
Matematika s pamětí	34	54	−7,8 až −0,4 bodu
Znalosti bez paměti	55	119	−4,5 až −1,9 bodu
Matematika bez paměti	29	59	−9,8 až −2,4 bodu

Zdroj – vlastní párový bootstrap s 5 000 opakováními nad soubory g20_t17s.json.gz a g2_q17.json.gz. Počet opakování je moje volba výpočtu intervalů.

Intervaly odpovídají původnímu vyhodnocení s drobnou odchylkou způsobenou náhodným převzorkováním.

2.2 Nový nález – kde přesně vzniká zisk externí paměti

Tohle pokládám za jeden z nejdůležitějších výsledků vlastní kontroly.

Datová sada obsahuje otázky, u nichž měl být původní zdrojový odstavec v paměti zachovaný, a otázky, u nichž byl určen k odstranění. Rozdělení jsem provedl podle uloženého příznaku kept.

Stav původního odstavce	Před doučením	Po doučení	Zlepšení
Zachovaný v paměti	588 / 1 000 = 58,8 %	659 / 1 000 = 65,9 %	+7,1 bodu
Určený k odstranění	270 / 1 000 = 27,0 %	275 / 1 000 = 27,5 %	+0,5 bodu

Zdroj – vlastní přepočet g20_t17s.json.gz, položky round0.nq_dense a round1.nq_dense. Význam příznaku jsem kontroloval v g1.py a g2.py.

Celkem přibylo 76 správných odpovědí. Z toho 71 připadá na skupinu se zachovaným původním odstavcem.

\frac{71}{76}=93{,}4\%

Celkem 93,4 % čistého zlepšení faktických odpovědí připadá na otázky se zachovaným původním zdrojem.

To je velmi dobrý signál pro myšlenku oddělit znalosti od neuronového jádra.

Je však potřeba přesně rozlišit přítomnost původního odstavce v databázi, jeho skutečné nalezení a přítomnost správné informace v jiném dokumentu.

Jednodušší vysvětlení

Model se mohl naučit především:

* lépe extrahovat krátkou odpověď z relevantního textu,
* přesněji kopírovat jména, data a názvy,
* přizpůsobit se formátu testovací sady,
* omezit zbytečné generování.

Mění verdikt – ne pro přínos doučení. Ano pro tvrzení o zvýšení obecné inteligence.

2.3 Ještě silnější výsledek při dodání správného odstavce

Ve stejném souboru se nachází také podmínka nq_gold, která poskytuje přímo příslušný zdrojový odstavec.

Varianta	Správné odpovědi
Hrubý model před doučením	1 440 / 2 000 = 72,0 %
Hrubý model po doučení	1 546 / 2 000 = 77,3 %
Přesné dvojče bez doučení	1 397 / 2 000 = 69,85 %

Zdroj – g20_t17s.json.gz a g2_q17.json.gz, podmínka nq_gold.

Doučený hrubý model je při dodání správného odstavce o 7,45 bodu nad nedoučeným přesným modelem.

Můj párový 95% interval rozdílu je +5,45 až +9,50 bodu.

Praktický význam

Při běžném vyhledávání dosáhne doučený model 46,7 %, při dodání správného odstavce 77,3 %.

Rozdíl je 30,6 procentního bodu na stejné sadě faktických otázek.

Zdroj – g20_t17s.json.gz, round1.nq_dense proti round1.nq_gold.

To neznamená, že lze všech 30,6 bodu získat pouhou opravou vyhledávače. Podmínky se liší dostupností informací i množstvím rušivého textu.

Je to však velmi silný důvod přesunout více výzkumné pozornosti na kvalitu adresování a výběru informací.

⸻

2.4 HotpotQA – skutečně model začal lépe uvažovat?

Tady mám největší výhradu k interpretaci pozitivního výsledku.

V g20.py⁠￼ se při trénování faktických otázek vybírají příklady, u nichž se správná odpověď v dodaných textech nachází. Jako cíl se navíc vybírá nejkratší nalezená správná odpověď.

HotpotQA používá deset dodaných odstavců na otázku podle g2.py.

Model se tedy přímo učí zpracovat formát testované úlohy.

Změna délky odpovědí

Úloha	Hrubý před doučením	Hrubý po doučení	Přesný bez doučení
Faktické otázky s pamětí	4,49 slova	2,12 slova	3,45 slova
HotpotQA	5,04 slova	2,17 slova	2,96 slova

Zdroj – vlastní přepočet délky uložených odpovědí ze souborů g20_t17s.json.gz a g2_q17.json.gz.

Důležité omezení – G20 ukládá nejvýše 80 znaků odpovědi podle g20.py. Jde tedy o délku uložených řetězců, která může být u původního modelu podhodnocená.

Přísnější překryv slov F1 je vhodný doplňkový ukazatel. Ani ten ale automaticky neprokazuje, že model skutečně spojil potřebné dva fakty.

Ve zdrojovém souboru G20 navíc nejsou uložená všechna referenční řešení ani jednotlivá skóre F1. Hodnotu 70,4 % po doučení proto přebírám z deníku 15, kapitoly 24. U přesného dvojčete jsem z g2_q17.json.gz ověřil průměr F1 52,15 %.

Jak to rozhodnout

Přidal bych test, kde se na stejnou otázku postupně dodají:

Varianta	Co měří
Oba potřebné důkazy	Plný výkon
Pouze první důkaz	Závislost na druhém
Pouze druhý důkaz	Závislost na prvním
Oba důkazy s pozměněnou rozhodující skutečností	Schopnost reagovat na novou informaci
Správná odpověď uvedená v nesouvisejícím textu	Odolnost proti pouhému kopírování
Oba důkazy odstraněné	Schopnost rozpoznat nedostatek informací

Problém zjednodušeného řešení vícefaktových otázek už popisuje práce Avoiding Reasoning Shortcuts⁠￼. Výzkumníci prokázali, že modely mohou využívat zkratky v úlohách vyžadujících více důkazů. 

Mění verdikt – ano.

Povolil bych tvrzení „model výrazně zlepšil výsledky na HotpotQA s dodanými odstavci“.

Zatím bych nepovolil tvrzení „model prokazatelně lépe logicky kombinuje dva nezávislé fakty“.

⸻

2.5 Matematika – neúspěch, nebo dílčí posun?

Při porovnání původního a doučeného hrubého modelu nastalo následující.

Podmínka	Před doučením	Po doučení	Změna
Bez ukázek	73,0 %	73,6 %	+0,6 bodu
S ukázkami	68,6 %	75,6 %	+7,0 bodu

Zdroj – g20_t17s.json.gz, 500 matematických otázek v každé podmínce.

Rozdíl účinku paměti před doučením a po něm je skutečně +6,4 bodu.

Tady se potvrzuje pozorování z předchozí části výzkumu. Model se dokáže naučit fungovat v přítomnosti externích příkladů podstatně lépe, než když se mu jen dodatečně přiloží ke vstupu.

Samotné přidání paměti již doučenému modelu však přináší pouze dva body, s intervalem −1,0 až +5,2 bodu podle deníku 15, kapitoly 24.

Mění verdikt – ne. H1 na matematice neuspěla. Přínos společného učení s pamětí zůstává zajímavý.

Chybí mi kontrolní doučení na stejné směsi, ve které by matematické příklady nebyly doplněné pamětí.

Bez ní nelze oddělit:

* přínos samotného kvalitnějšího doučení,
* přínos směsi různých úloh,
* přínos přiložené paměti.

⸻

2.6 Co přesně smíme říct o sedminásobné kompresi

Přepočítal jsem přímo parametry modelu a přídavku.

Součást	Počet parametrů	Použitá reprezentace	Vypočtená velikost
Hrubé jádro	1 720 028 160	2,125 bitu na váhu	456,88 MB
Doučovací přídavek	17 432 576	16 bitů na váhu	34,87 MB
Celkem	—	—	491,75 MB
Přesný model	1 720 574 976	16 bitů na váhu	3 441,15 MB

Zdroj – g20_t17s.json.gz, položky weights, weight_bits, added, a g2_q17.json.gz, položka weights.

\frac{3441{,}15}{491{,}75}=6{,}998

Výpočet je správný.

Co je potvrzené

Hrubý model s přídavkem dosáhl na testovaných úlohách čtení lepšího výsledku než nedoučené přesné dvojče při teoreticky sedminásobně menším objemu uložených vah.

Co potvrzené není

* Sedminásobně menší skutečná provozní VRAM.
* Sedminásobně levnější hardware.
* Sedminásobně nižší energetická spotřeba.
* Sedminásobně větší inteligence na jeden megabajt.
* Sedminásobná úspora vůči běžnému optimalizovanému čtyřbitovému modelu.
* Sedminásobná úspora celého systému včetně vyhledávání.

Navíc H3 a G21 řeší dvě různé otázky.

H3 ověřuje kvalitu stejně doučeného přesného dvojčete. G21 ověřuje praktické vlastnosti sbaleného modelu. Ani kombinace jejich úspěchu automaticky neprokáže, že právě doučená sestava G20 poběží ve sbaleném formátu se stejnou kvalitou.

Požaduji proto ještě přímé spuštění sbaleného modelu s konkrétním přídavkem z G20.

Verdikty G20

Mez	Můj verdikt
H0 – reprodukce kontrolního modelu	Splněna
H1 – všechny hlavní úlohy nejvýše bod pod přesným modelem	Nesplněna
H2 – zachování schopností bez paměti	Splněna bodově, nepotvrzena intervalem
H3 – srovnání se stejně doučeným dvojčetem	Nerozhodnuto
H4 – výrazný zisk bez významného propadu ostatních úloh	Nesplněna

Zdroj – g20_limits.log⁠￼ a vlastní přepočty výše.

⸻

3. G17 a G14 – byly větve uzavřeny správně?

3.1 G17 – váha s více hodnotami podle dotazu

Verdikt: Úsporu megabajtů v malé síti lze uzavřít pro měřené konfigurace. Obecnou myšlenku dynamické modulace vah bych nezavíral.

Zdroj – výsledky G17⁠￼.

Přepočítal jsem následující vybrané běhy.

Varianta	Vypočtená velikost	Správnost jednokrokového odvození	Soubor
Běžná síť	0,1107 MB	73,5 %	p_d32_w0_b3.json
Naučený výběr 16 sad	0,1292 MB	77,4 %	e_d32_k16_w0_b3.json
Měkká směs 16 sad	0,1292 MB	84,9 %	s_d32_k16_w0_b4.json
Běžná síť bez oborů	0,1107 MB	55,2 %	zp_d32_w0_b4.json
Naučený výběr bez oborů	0,1292 MB	58,3 %	ze_d32_k16_w0_b3.json

Důležitý přehlédnutý rozdíl

Měkká směs proti tvrdému výběru dosahuje:

84{,}9-77{,}4=7{,}5\text{ bodu}

Při totožném vypočteném objemu parametrů 0,1292 MB a stejné šířce sítě.

To je podle mě zajímavější výsledek než porovnání s obyčejnou sítí stejné šířky.

Má ovšem dvě výhrady.

* Měkká směs byla vyhodnocena po čtvrtém bloku učení, tvrdý výběr po třetím.
* Stejný počet uložených parametrů nezaručuje stejný výpočet.

Mění verdikt – ano pro prioritu měkké směsi.

Měkkou směs bych ponechal ve slibných výzkumných variantách do jednoho kontrolního měření při stejném množství učení a výpočtu.

Výhrada k S5

Přínos výběru sad v prostředí s obory je +3,9 bodu, bez oborů +3,1 bodu.

Zdroj – výše uvedené čtyři soubory běžné sítě a naučeného výběru.

Výsledek podporuje jednodušší vysvětlení, že koeficienty poskytují další pružnost modelu, aniž by se nutně organizovaly podle předem definovaných lidských oborů.

Současně kontrola bez oborů nebyla ustálená.

Mění verdikt – ne pro ukončení malé konfigurace. Ano pro tvrzení, že model vůbec neumí specializaci.

Navíc není samozřejmé, že nejlepší vnitřní specializace musí odpovídat oborům jako fyzika, matematika nebo historie. Síť se může specializovat podle operace, například porovnání, vyhledání, skládání nebo rozpoznání struktury.

To je přesně důvod, proč bych v dalším měření oddělil obor otázky od potřebné dovednosti.

⸻

3.2 G14 – růst pyramidy

Verdikt: Zastavení je správné. Původní konfigurace vykazuje tak velkou praktickou nevýhodu, že bych další peníze vložil do opravené varianty.

Zdroj – g14/w0/sum.csv⁠￼.

Vlastní přepočet

Varianta	Vypočtená velikost	Nové obory	Staré obory
Původní síť	0,2729 MB	5,9 %	97,3 %
Růst podle pravidla s opakováním	0,3240 MB	46,7 %	88,5 %
Náhodný růst s opakováním	0,3240 MB	55,5 %	85,0 %
Růst podle pravidla bez opakování	0,3240 MB	64,4 %	7,4 %
Celá síť odemčená, bez růstu, s opakováním	0,2729 MB	99,2 %	88,0 %
Konečná síť učená od začátku	0,3240 MB	98,1 %	97,4 %

Všechny přesnosti představují správnost jednokrokových odvození. Použity řádky n_base_w0, n_ruler_w0, n_randomr_w0, n_rule_w0, n_tuner_w0 a n_whole_w0.

Ekonomické porovnání růstu

Růst podle pravidla zvětšil vypočtený model o 18,7 %.

Přitom proti menší odemčené síti s opakováním:

* na nových oborech ztratil 52,5 bodu,
* na starých oborech získal pouze 0,5 bodu.

Vlastní výpočet z sum.csv.

To je dostatečný důvod tuto podobu růstu zastavit, přestože její učení nebylo úplně ustálené.

Nejdůležitější pozitivní výsledek G14

Při stejném mechanismu růstu zvýšilo opakování starých příkladů jejich správnost ze 7,4 % na 88,5 %.

Rozdíl činí 81,1 procentního bodu.

Zdroj – n_rule_w0 proti n_ruler_w0 v sum.csv.

Na nových znalostech přitom správnost klesla z 64,4 % na 46,7 %.

To podporuje tvoji původní myšlenku konsolidace ve spánku. Současně ukazuje, že příliš velký podíl opakovaných příkladů může zpomalit získávání nových znalostí.

Nemáme tedy důkaz, že nejlepší je doživotně používat pevný poměr poloviny starých a poloviny nových dat.

Doporučil bych dynamické opakování podle skutečně naměřeného zapomínání.

⸻

4. G19c a dva svědci

4.1 G19c – byla většina ztráty způsobena omezením délky?

Verdikt: Bodově ano. Statisticky je prokázáno výrazné zmenšení rozdílu. Tvrzení, že odstraněna byla více než polovina ztráty, zatím nemá dostatečnou statistickou oporu.

Zdrojové soubory:

* g19c_q4.json.gz⁠￼
* g19c_t4.json.gz⁠￼

Vyhodnotil jsem pouze 819 nových matematických úloh, jak požaduje původní protokol.

Model	Strop 400 tokenů	Strop 1 024 tokenů	Získané správné odpovědi
Přesný, 4 mld. vah	721 / 819 = 88,03 %	746 / 819 = 91,09 %	+25
Hrubý, 4 mld. vah	669 / 819 = 81,68 %	723 / 819 = 88,28 %	+54
Rozdíl mezi modely	6,35 bodu	2,81 bodu	Zmenšení o 29 úloh

Vlastní výpočet odstraněné části rozdílu

\frac{54-25}{721-669}
=
\frac{29}{52}
=
55{,}77\%

Na této konkrétní sadě delší odpověď odstranila 55,8 % původního rozdílu mezi modely.

Tvrzení v deníku má tedy správný bodový základ.

Přímý statistický test tvrzení „větší polovina“

Nad jednotlivými odpověďmi jsem přímo otestoval, zda zmenšení rozdílu překračuje polovinu původního rozdílu.

Výsledek nad požadovanou polovinou činí pouze +0,37 procentního bodu. Můj párový 95% interval je −1,10 až +1,89 bodu.

Zdroj – vlastní párový bootstrap s 5 000 opakováními z uvedených dvou souborů G19c.

Interval obsahuje nulu.

Mění verdikt – ano pro formulaci „většina ztráty byla vadou měření“.

Správné znění:

Na 819 nových matematických úlohách prodloužení odpovědi odstranilo 55,8 % pozorovaného rozdílu. Významný vliv délky je doložen. Překročení poloviny rozdílu není statisticky potvrzeno.

Navíc krátká odpověď může představovat legitimní provozní rozpočet. Pokud jeden model potřebuje k dosažení stejné kvality delší generování, je to skutečná ekonomická vlastnost modelu.

Přepočet D1 a D2b

Mez	Můj výsledek	Verdikt
D1 – přesný minus hrubý nejvýše 3 body	2,81 bodu, interval přibližně 0,73 až 5,01	Bodově splněna, nepotvrzena
D2 – delší odpověď přidá hrubému alespoň 3 body	+6,59 bodu	Splněna
D2b – hrubý získá alespoň o 2 body více než přesný	+3,54 bodu, interval +1,83 až +5,25	Bodově splněna, nepotvrzena

Zdroj – vlastní výpočty nad G19c. Drobné rozdíly proti deníku odpovídají novému statistickému převzorkování.

Další nález – ani delší odpovědi nejsou všechny dokončené

Na nových 819 otázkách vychází:

Model	Odpovědi vyčerpávající delší limit	Průměrná délka generované odpovědi
Přesný	1	226,0 tokenu
Hrubý	32	260,8 tokenu

Zdroj – g19c_q4.json.gz a g19c_t4.json.gz, položky stopped a pieces.

Hrubý model tedy generuje v průměru přibližně o 15,4 % více výstupních tokenů.

Deník uvádí 361 proti 326 tokenům. To odpovídá součtu přečtených a napsaných tokenů, který jsem přepočítal na 360,55 proti 325,68.

Je třeba opravit pojmenování tohoto údaje.

Mění verdikt – ne pro kvalitu, ano pro provozní náročnost.

Kontrola údajného problému se čtením výsledků

Údaj o 165 odpovědích přesného modelu a pěti odpovědích hrubého modelu bez standardního závěrečného formátu sedí pro všech 1 319 otázek.

Na samostatné množině 819 nových otázek jde o 99 a čtyři správné odpovědi. U 93 z těchto 99 případů přesného modelu jsem nalezl zápis boxed v textu odpovědi.

Zdroj – vlastní kontrola uložených textů podle pravidla STRICT v g19c.py.

Problém tedy skutečně souvisí z velké části s odlišným formátováním. Pro další sérii doporučuji jednotný parser matematických výsledků s podporou různých zápisů.

⸻

4.2 Dva svědci – jednobitový model

Verdikt: K2 až K5 uznávám jako splněné v daném běhu. Původní kategorickou větu o nutnosti přesné hlavy je správné stáhnout již nyní.

Zdroj – v64b16.json⁠￼ a laws.py.

Vlastní přepočet z jednotlivých skupin

Ukazatel	Přepočtený výsledek
Počet testovacích otázek v neznámých kombinacích svědků	34 400
Počet hodnocených skupin	84
Průměrná absolutní chyba jistoty	2,19 bodu
Největší chyba jednotlivé skupiny	12,6 bodu
Věcná správnost odpovědí	62,9 %
Následování záznamů	100 %
Chyba při pouhém převzetí značky svědka	9,2 bodu
Chyba při dvoukrokovém odvození mimo učení	2,43 bodu
Skutečná správnost dvoukrokového odvození	45,7 %

Zdroj všech hodnot – v64b16.json, skupiny wit_held a wit_two_held. Průměry jsem přepočítal z položek by_cell.

Dosavadní údaj 2,2 bodu tedy sedí.

Co je na výsledku opravdu zajímavé

Deník 15, kapitola 31.4, uvádí pokles chyby kalibrace jednobitového modelu z 9,7 na 2,2 bodu po zvýšení počtu učicích otázek ze 4 milionů na 16 milionů.

To znamená přibližně 77% relativní snížení chyby kalibrace.

Je to silný důkaz proti tvrzení, že jednobitová reprezentace sama o sobě tuto úlohu znemožňuje.

Co výsledek neprokazuje

Model stále odpovídá věcně správně v 62,9 % jednokrokových případů mimo známé kombinace. Zdroj v64b16.json.

Velmi dobře se tedy naučil odhadovat, jak moc může svým odpovědím věřit.

To ještě neznamená, že dokáže rozhodnout, který zdroj skutečně říká pravdu.

Ve zdrojovém kódu laws.py se u dvou svědků následuje záznam s vyšší značkou důvěryhodnosti a síť se učí odhadovat pravděpodobnost výsledku.

Výhrada k průměrování

Program počítá průměrnou chybu přes skupiny, nikoliv přímo průměrně přes všechny otázky. Do hodnocení zahrnuje skupiny s alespoň 40 příklady podle laws.py.

To je přípustná metrika. Musí se ale doplnit o:

* chybu váženou skutečnou četností skupin,
* nejhorší skupinu,
* četnost sebejistých chybných odpovědí,
* výsledek u závislých svědků,
* výsledek při chybně přidělené důvěryhodnosti.

Mění verdikt – ne pro K2 až K5. Ano pro zobecnění na skutečnou důvěryhodnost informací.

Stačí jedno losování ke stažení původní věty?

Ano.

Jediný skutečný úspěšný protipříklad stačí ke zpochybnění tvrzení, že jednobitový model tuto schopnost nemůže získat.

Tři losování jsou potřeba k posouzení reprodukovatelnosti. Přesná malá hlava zůstává vhodnou kontrolní variantou pro porovnání výpočetní ceny učení.

⸻

5. Třídění a předpis učení

Verdikt: Současné třídění je podstatně poctivější. Některé výsledky však již pronikají do závazného návrhu stavby rychleji, než dovolují experimenty.

5.1 Co je ve špatném koši

Zdroj – dokument 18.

Položka	Současné zařazení	Doporučení
P1 – paměť faktů	Potvrzeno	Ponechat.
P2 – naučené čtení	Potvrzeno	Ponechat známý princip, velikost vlastního efektu evidovat samostatně.
P3 – vrstvy důvěry	Potvrzeno	Ponechat pouze schopnost reagovat na označení důvěry.
P4 – velikost hrubého modelu	Potvrzeno	Ponechat pozorování na konkrétních modelech, provozní výhodu až po G21.
P5 – paměť odpovědí s bránou	Potvrzeno	Rozdělit přínos paměti a dosud neověřenou spolehlivost brány.
S2 – G20	Slibné	Správně.
S3 – delší odpovědi	Slibné	Samotný vliv délky je potvrzený pro větší dvojici.
S8 – jistota	Slibné	Správně.
S11 – čtenář zákonů	Slibné	Správně.
L17 – směrové váhy	Stojí za pohled	Měkkou směs bych vrátil k jednomu prioritnímu kontrolnímu experimentu.
Z19 – bez mezikroků	Zavřeno	Výsledek s mezikroky je v popisu stále označen jako potvrzený, ač byl přeřazen mezi slibné.
Z27 – růst pyramidy	Zastaveno	Správně.

5.2 Posouzení nových pokynů U52 až U55

Zdroj – dokument 17.

Pokyn	Verdikt	Doporučená změna
U52 – jeden společný přídavek pro směs úloh	Předčasný	Vést jako aktuálně úspěšný recept. Porovnat se samostatnými přídavky a jednodušším učením.
U53 – při doučení zahrnout úlohy bez paměti	Rozumná pojistka	Samotné zahrnutí těchto úloh dosud experimentálně neprokázalo, že odstraní pokles.
U54 – jistotu učit déle než čtení	Částečně podložený	Ukončovat podle validační kalibrace. Optimální délka není známá.
U55 – druhý dotaz pouze při chybějícím výsledku	Předčasný jako výhradní pravidlo	Zachovat jako levný spouštěč dalšího kola. Porovnat s jinými druhy nejistoty a prodloužením generování.

Nejproblematičtější je U52. Dosavadní výsledky nedokážou prokázat, že společný přídavek je nejlepší způsob organizace znalostí.

Dříve změněné pokyny

* U21 – správně požaduje kontrolu proti doučení celé sítě.
* U33 – hranici zaplnění 80 % ponechat jako návrhovou hodnotu majitele, nikoliv ověřený optimální bod. Zdroj hodnoty je U33.
* U36 – směrové modulace ponechat jako možnost, nikoliv povinný díl.
* U37 – opakování starých otázek silně podporují naměřená data. Ochranu skutečného směrování je potřeba doplnit.
* U41 – současné zúžení zákazu paměti podobných řešení je správné.
* U46 – přepsat na měření citlivosti na délku odpovědi. Žádný konečný limit nezaručuje, že se odpověď neuřízne.

5.3 Další nalezená chyba v G21

Při kontrole aktualizovaného g21.py⁠￼ jsem našel nesoulad v souhrnném rozhodnutí.

Program nyní správně kontroluje spodní hranici platnosti měření VRAM ve výši 0,8násobku souboru a samostatně vypisuje původní maximální hranici 1,5násobku.

Souhrnná podmínka passed ale používá pouze valid.get(coarse, False).

Tato hodnota kontroluje spodní hranici. Horní mez E1 do ní zahrnutá není.

Teoreticky tak může dvojice dostat souhrnný výsledek passed, přestože její provozní paměť překročí povolený 1,5násobek velikosti souboru.

Stejně tak souhrnná podmínka sama nevynucuje úspěch E0 ani nulový počet neúspěšných požadavků.

Mění verdikt – ano, pro budoucí automatické vyhodnocení G21. Opravit před přijetím výsledku.

⸻

6. Šest starších neposouzených položek

Zdroj – dokument 18, oddíl 8b balíčku části 7, a zpětná kontrola 19⁠￼.

Položka	Verdikt	Jednovětá oponentura
Z9	Drží	Smyčku přijímající návrh podle pouhého výskytu v paměti lze uzavřít v testované podobě, protože dosáhla 19,5 % proti 23,0 % jednoduché kontroly podle Z9.
Z14	Drží s výhradou	Rozlišovací schopnost 0,57 až 0,58 proti požadované hranici 0,80 podle Z14 nestačí, uzavření platí pro tento konkrétní příznak potvrzení pamětí.
Z15	Drží	Zastavení konkrétní tabulkové varianty je oprávněné, protože menší konfigurace nepřekonala rozsah běžných sítí a větší výrazně zaostala podle Z15.
Z19	Drží s výhradou	Výsledky 6,7 a 6,5 % správnosti bez mezikroků podle Z19 opravňují ukončit tuto podobu při daném rozpočtu učení, nikoliv všechny přímé výpočty bez mezikroků.
P17	Drží	Součty položek naučených tabulek jsou existující technologie, kterou lze převzít jako kontrolní a implementační základ.
P4 – megabajty	Drží	Vypočtený poměr objemu vah je správný, provozní kompresi musí potvrdit skutečně sbalená sestava.

⸻

7. Další dvě výhrady nad rámec zadání

7.1 G19t – chyba ve srovnání přesného a hrubého modelu

Deník 15, kapitola 31.7, uvádí, že při obdobném doučení spadl přesný model ze 78,4 % na 67,2 % správnosti a hrubý ze 73,0 % na 61,2 %.

Při kontrole jsem našel problém s výběrem srovnávaných běhů.

Model a podmínka	Správnost	Zdroj
Přesný bez paměti před doučením G19	79,6 %	g19_q17.json, plain
Přesný s podobnými příklady před doučením G19	78,4 %	g19_q17.json, near4
Přesný doučený s pamětí, test bez paměti	67,2 %	train_q17m.log
Hrubý doučený s pamětí, test bez paměti	57,8 %	g19t_t17m.json, round2, plain
Hrubý doučený bez paměti, test bez paměti	61,2 %	g19t_t17p.json, round2, plain

Zdroj – výsledky G19t⁠￼ a g19_q17.json⁠￼.

Ve zdrojovém logu přesného doučení je konečný výsledek doložený, ale výchozí hodnoty v deníku jsou proti původnímu G19 prohozené a pro hrubý model byla vybraná jiná trénovací podmínka.

Pokles při krátkých vzorech je evidentně skutečný u obou modelů. Příčina ale může souviset také s rychlostí učení, počtem kroků, přizpůsobením formátu nebo zapomínáním.

Mění verdikt – ano. Stáhnout tvrzení, že příčinou byl prokazatelně samotný cíl doučení.

7.2 S12 – strop jistoty v paměti

Zdroj – deník 15, kapitola 32.

Navržené porovnání stropů 90 %, 97 %, 99 % a varianty bez stropu je rozumné. Měří se ve dvou režimech chyb hodnotitelů a ve třech losováních.

Vidím dvě slabiny.

* Nejlepší hodnotu vybíráte a hodnotíte nad stejnými losováními. Doplnit nezávislé ověřovací losování po výběru.
* Důležitá je i doba, za kterou systém opraví dříve správný, ale dnes již zastaralý záznam. Konečný stav po osmi kolech může zakrýt dlouhé období chybných odpovědí.

Doplnil bych cenu chybných odpovědí kumulovanou přes celý průběh experimentu.

Mění verdikt – zatím ne. Omezuje budoucí tvrzení o optimálním stropu.

⸻

8. Rešerše – co už je známé

Následující práce řeší podstatné části současného experimentálního programu. Uvedené výsledky ADN-R tím neztrácejí hodnotu, ale je potřeba přesně vymezit vlastní výzkumnou otázku.

Oblast ADN-R	Existující práce	Co převzít
G20 – naučené čtení relevantních a rušivých dokumentů	RAFT – Adapting Language Model to Domain Specific RAG⁠￼	Trénování modelu s relevantními dokumenty a rušivým kontextem. 
G20 – vícefaktové úlohy	Avoiding Reasoning Shortcuts⁠￼	Testování, zda model skutečně potřebuje více důkazů. 
G14b – dynamický růst sítě	Lifelong Learning with Dynamically Expandable Networks⁠￼	Selektivní rozšiřování a zachování naučených schopností. 
G18 – vykonávání externích pravidel	Transformers as Soft Reasoners over Language⁠￼	Porovnání s modely pracujícími s explicitními pravidly. 
G18 – psaní mezikroků	Show Your Work – Scratchpads for Intermediate Computation⁠￼	Explicitní reprezentace mezivýsledků. 
P17 – tabulkové váhy	AQLM – Extreme Compression via Additive Quantization⁠￼	Komprese pomocí více tabulek a jejich součtů. 
S8 – kalibrace jistoty	On Calibration of Modern Neural Networks⁠￼	Jednoduché kontrolní metody kalibrace před zaváděním složitějšího mechanismu. 

Co může být vlastním skutečným přínosem ADN-R

Za nejhodnotnější považuji následující potenciální kombinace:

1. Extrémně hrubé neuronové jádro, které vykonává externě uložená pravidla a postupy.
2. Jedna společná naučená adresa pro výběr znalostí, pravidel a výpočetní části sítě.
3. Automatické rozdělování informací mezi váhy, externí paměť a dočasnou pracovní paměť podle jejich povahy.
4. Konsolidace zkušeností spojená s růstem, slučováním a mazáním oblastí při zachování původních schopností.
5. Optimalizace celého tohoto systému podle skutečné ceny správně dokončené úlohy.

Světovou novost konkrétní kombinace zatím nepotvrzuji. Jednotlivé principy mají doložené předchůdce.

⸻

9. Musí se opravit

Seřazeno podle důležitosti.

1. G21 – opravit souhrnnou podmínku úspěchu. Musí respektovat horní mez VRAM, platnost E0 a neúspěšné požadavky.
2. G20 – dokončit srovnání se stejně doučeným přesným dvojčetem. Bez H3 nelze určit cenu hrubých vah při srovnatelném tréninku.
3. G20 – změřit sbalenou variantu s konkrétním doučovacím přídavkem. Samotný sbalený základ nestačí.
4. G20 – oddělit čtení textu od skutečného spojování více faktů.
5. G19c – opravit tvrzení o větší polovině ztráty. Bodový výsledek sedí, statistické potvrzení chybí.
6. G14b – chránit skutečné rozhodnutí směrování. Původní program již staré parametry ukazatelů zamykal.
7. G18 – doplnit smysluplnou nezávislou mez stability místo automaticky splněné M3 a zahrnout M0 do platnosti výsledku.
8. G19t – sjednotit porovnávané trénovací podmínky a opravit výchozí hodnoty v kapitole 31.7.
9. U52 a U55 – ponechat jako předběžné experimentální recepty.
10. U všech dalších běhů ukládat úplné odpovědi, referenční odpovědi a individuální skóre. G20 stále ukládá zkrácené odpovědi.

10. Doporučení pro další výzkum

Pořadí bych proti současnému plánu změnil pouze částečně.

Priorita	Experiment	Hlavní otázka
1	G21 + G20 v reálně sbalené podobě	Kolik hardwaru skutečně ušetříme?
2	G20 – odstranění jednotlivých důkazů	Umí model skutečně spojovat informace?
3	G18b – samostatné vyhledání zákona	Dokáže být jádro samostatným vykonavatelem znalostí?
4	G22 – přesnost vah × obsah externí paměti	Které informace vůbec musí být v neuronové síti?
5	G19c – kontrolní druhé dotazy	Je k opravě odpovědi potřebná paměť?
6	G17 – měkká směs	Je plynulá kombinace směrů ekonomicky výhodnější než tvrdý výběr?
7	G14b – růst a konsolidace	Dokáže se systém rozšiřovat bez postupného poškozování původních schopností?

Pořadí je moje doporučení podle očekávané informační hodnoty dalšího experimentu.

⸻

Můj závěr pro tebe jako majitele výzkumu

[majitel], tentokrát bych byl o něco optimističtější než po předchozích kolech. Mám k tomu konkrétní důvody.

Vlastním přepočtem G20 jsem zjistil, že 93,4 % čistého zlepšení faktických odpovědí vzniklo ve skupině otázek se zachovaným původním zdrojem. Když model dostal přímo správný odstavec, dosáhl 77,3 % správnosti proti 46,7 % s běžným vyhledáváním. Zdroj všech těchto hodnot je g20_t17s.json.gz.

To pro mě znamená, že v této konkrétní sestavě může být mimořádně velká rezerva právě v adresování, organizaci paměti a předávání relevantních znalostí.

Druhá věc je jednobitový čtenář. Po delším trénování se dostal s chybou kalibrace z 9,7 na 2,2 bodu podle deníku 15, kapitoly 31.4. To podporuje tvoji dlouhodobou připomínku, že některé varianty můžeme zahazovat příliš rychle jen proto, že potřebují jiný průběh učení.

Kde bych dnes hledal potenciální průlom

V rozdělení umělé inteligence na tři základní funkce:

* Znalosti uložené v levné, průběžně aktualizované externí paměti.
* Pravidla a postupy uložené jako adresovatelné a kombinovatelné struktury.
* Neuronové jádro specializované na pochopení problému, výběr relevantních informací, jejich kombinování, ověřování a rozhodování.

Pokud se bude dařit postupně přesouvat znalosti i postupy mimo neuronové váhy, může se zásadně změnit vztah mezi velikostí modelu a množstvím znalostí, které dokáže používat.

Největší otevřenou otázkou zůstává, jak velké musí být samotné jádro, aby dokázalo pracovat se skutečně rozsáhlou a různorodou pamětí.

Právě tuhle otázku bych nyní postavil do centra celého výzkumu ADN-R.

Sedminásobné zmenšení reprezentace vah je technologicky zajímavý mezivýsledek. Schopnost malého jádra samostatně pracovat s řádově rozsáhlejšími externími znalostmi by měla podstatně větší dlouhodobou hodnotu. Zatím jsme doložili jednotlivé předpoklady takového systému. Jeho celková výhoda zůstává otevřená.
