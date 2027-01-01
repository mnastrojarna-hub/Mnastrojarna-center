# 17. Předpis učení finálního modelu

Požadavek majitele (1. 1. 2027): každé zjištění z pokusů, které je důležité pro učení finálního modelu, musí být
zapsané tak, aby s ním program, který model učí, počítal. Jinak pokusy nemají smysl.

Tenhle dokument je ten zápis. Každý řádek je **pokyn pro učicí program**: co má dělat, z jakého zjištění to plyne
a jak pevné to je. Plán výzkumu je v [README](../README.md), výsledky pokusů v
[dokumentu 15](15-adn-r-vyzkumna-vetev.md), převzaté díly v [dokumentu 16](16-plan-stavby.md).

## Jak se předpis používá a udržuje

1. **Po každé sérii pokusů** se sem zapíše, co z ní plyne pro učení: nový pokyn, změna pokynu, nebo změna stavu.
   Patří sem i záporné výsledky (co program dělat nesmí). Je to pravidlo 14 plánu.
2. **Učicí program musí plnit každý pokyn se stavem „platí“ a „předběžně“.** Pokyn „předběžně“ má v programu
   vypínač, který je zapnutý. Pokyn „otevřené“ má v programu vypínač, o jehož poloze rozhodne uvedená série.
3. **Kontrola:** skript [`predpis.py`](../gpu/predpis.py) přečte tuhle tabulku. Učicí program mu při startu předá
   seznam pokynů, které plní; když některý chybí, učení se nespustí.
4. Čísla jsou z našich měření, pokud není psáno „převzato“. U převzatých je zdroj v dokumentu 16 (písmeno a číslo).

Stavy:

- **platí**: ověřeno jinde a převzato, nebo naše zavřená slepá cesta.
- **předběžně**: naše měření; závěr platí až po kontrole oponenta (pravidlo 9).
- **otevřené**: zatím nerozhodnuto; je uvedeno, která série rozhodne.

## Pokyny

### Síť se učí s pamětí

| | Co má učicí program dělat | Z čeho to plyne | Stav |
|---|---|---|---|
| U1 | Síť se učí s pamětí před sebou. U každého příkladu dostane záznamy, které jí najde adresa, stejně jako v provozu. Fakta se do vah neučí; síť se učí číst, skládat a říct „nevím“. | Umělý svět faktů, tři pořadí učení: síť učená s pamětí má 80,4 až 80,8 % správných odpovědí, stejná síť bez paměti 31,5 až 36,7 %. Svět pravidel (tři losování): s pamětí 94 až 100 % na neviděných příkladech od šířky sítě 64, stejná síť bez paměti 6 až 19 %. Qwen2.5 se 3 mld. vah (série G1): odstavec jen vložený 31,6 %, po doučení s pamětí 57 až 58 %. Převzato: A1, A3, A5. Po oponentuře (1. 1. 2027): u světa pravidel není rozhodnuto, proč síť bez paměti neodvozuje. Chybuje i tam, kde fakta napsala správně (10 až 42 % místo 99,6 až 100 %), a nebyla doučená (křivky ještě rostly). Rozhodne série G1c. Dva veřejné modely stejné velikosti (382 mil. vah, série G1b): ten učený s fakty v paměti se skládání tří faktů učí rychleji (57,6 proti 45,0 % během učení, všech pět opakování); u dvou kroků rozdíl není. | platí |
| U2 | V pětině příkladů je paměť při učení záměrně rušená: záznam chybí, nebo je špatně. Správná odpověď je pak „nevím“, nebo to, co síť zná sama. | Síť učená s rušenou pamětí má 1,8 až 2,1 % špatných odpovědí místo 3,2 až 4,2 %. Z paměti, která se sama opravuje, získá 17 bodů místo 6. Převzato jako známé: A9, A10. Sílu rušení (pětina) jsme neladili. Po oponentuře: síť učená s rušenou pamětí zároveň odpovídá na méně otázek (77 místo 82 %); mezi zodpovězenými má 2,5 % chyb místo 4,6 %. Srovnání při stejném podílu zodpovězených otázek se doměří. Doměřeno při stejném podílu zodpovězených otázek (tři pořadí učení): když síť odpovídá na 60 až 75 % otázek, má síť učená s rušenou pamětí o třetinu až polovinu méně chyb mezi odpověďmi (0,71 proti 1,65 %; 2,00 proti 2,85 %); při 80 % je rozdíl malý (3,51 proti 3,81 %), od 85 % žádný. Rušení tedy zlepšuje řazení podle jistoty, ne počet správných odpovědí; práh odmítnutí se proto nastavuje tak, aby síť směla část otázek odmítnout. | platí |
| U3 | Po každé etapě učení se měří zvlášť otázky, jejichž odpověď v paměti je, není a je špatně. Zvlášť se měří síť bez paměti. | Bez toho nejde poznat, jestli síť paměť čte, nebo si fakta ukládá do vah (pravidlo 8 plánu). Ve světě pravidel odpoví síť učená s pamětí bez záznamu na fakt jen ve 3 až 7 % případů (hádání je 6 %): ve vahách fakta nemá. | platí |
| U31 | Síť se učí u dohledaných záznamů říct, které se k otázce hodí a které ne, a teprve pak odpovědět. | Převzato (A15, InstructRAG): model s 8 mld. vah doučený na takových zdůvodněních má na pěti sadách 47,6 až 78,5 % proti 40,0 až 71,4 % bez nich. Souvisí s U2 (rušená paměť) a U26 (jistota v procentech). Série G4: paměť otázek a odpovědí bez posouzení, jestli se záznam hodí, nedá u žádné brány 90 % správných odpovědí (blízká otázka není stejná otázka). Druhý proud série G4: s pamětí nekontrolovaných odpovědí většího modelu neexistuje žádný práh blízkosti, při kterém by malý model nebyl horší než větší; s pamětí jen potvrzených odpovědí si vezme 26,2 % otázek beze ztráty (na otázkách z vyhledávače ani to ne: −3,0 bodu). Do paměti z provozu proto jen potvrzené záznamy a každý s jistotou. | platí |

### Vrstvy jistoty a ochrana paměti

| | Co má učicí program dělat | Z čeho to plyne | Stav |
|---|---|---|---|
| U4 | Každý záznam nese vrstvu jistoty (ověřeno, pravděpodobné, domněnka) a síť ji vidí. Učí se: ověřený záznam má přednost před tím, co zná sama. | Série G1, Qwen2.5 se 3 mld. vah: ověřenému záznamu, který odporuje vlastní znalosti, uvěří v 94,3 % případů. Štítek jen napsaný do zadání bez učení nefunguje (převzato, A10). Konečná tabulka série G1 (1,5 mld. vah): ověřenému záznamu uvěří v 93,2 % (kontrola 45,2 %), vlastní znalost proti mylné domněnce udrží v 81,0 % (kontrola 60,1 %); správných odpovědí při nejvýš 3 % chyb ale nepřibylo (30,7 proti 29,5 %). Vrstvy jsou pojistka důvěry, ne zdroj přesnosti. Účinek roste s velikostí (0,5 / 1,5 / 3 mld. vah: 85 / 93 / 94 %). | předběžně |
| U5 | Síť není hlídač paměti. Domněnky a neověřené záznamy třídí paměť a zapisovatel dřív, než se k síti dostanou. Nejjistější vrstvu mění jen zapisovatel s ověřením. | Mylné domněnce o faktu, který síť zná, uvěřila síť ve všech třech bězích (udržela 0,0 až 0,1 %). Qwen2.5 se 3 mld. vah odolá jen v 36,2 % případů. Ve světě pravidel je se špatným záznamem odpověď na úrovni hádání (6 až 10 %), i u sítě učené s nespolehlivou pamětí. | předběžně |
| U26 | Jistota záznamu v procentech (majitel, 1. 1. 2027): každý záznam nese číslo jistoty a učicí data ho dodržují (záznam se 70 % je ve 30 % příkladů opravdu špatně). Síť se učí: zamčenému záznamu věří vždy; záznamu s vysokou jistotou většinou; u nízké jistoty odpoví s nízkou vlastní jistotou nebo „nevím“. | Se třemi vrstvami (série G1): zamčenému záznamu model věří v 85 až 94 %; štítek „domněnka“ přidá proti mylné domněnce jen 10 bodů (správně 13 až 36 %). V umělém světě síť mylnému záznamu věří vždy, protože fakt sama nezná a nemá s čím porovnat. Číslo jistoty místo tří vrstev se neměřilo. | otevřené: navazující série na G1 |
| U27 | Počty s jistotou (majitel, 1. 1. 2027): jistoty se nesčítají naslepo. Závěr, který potřebuje víc záznamů zároveň, má součin jejich jistot (10 %, 55 % a 80 % dají 4,4 %). Možnosti, které se vylučují, se sčítají (80 % a 10 % dají 90 %, že platí jedna z nich). Nezávislá potvrzení téže věci: 1 − součin pochybností (80 % a 10 % dají 82 %); zdroje ze stejného modelu se za nezávislé nepočítají. Kde je řetěz odvození zapsaný, počítá jistotu program, ne síť; síť se učí jistotu odvozené odpovědi hlásit. | Pravidla počtu pravděpodobností (známá). U jednotlivých faktů koeficient sítě učené s rušenou pamětí sedí do 5 bodů (H1). Jistota odvozené odpovědi přes dva a víc kroků se neměřila. | otevřené: svět pravidel se záznamy s jistotou v procentech |
| U6 | Jistota záznamu, který potvrdil jen hodnotitel, má strop 97 %. Sto procent má jen zamčená vrstva. Jistotu smí zvednout jen nezávislý zdroj, ne opakování téhož hodnotitele. | Mezi záznamy „nejspíš pravda“ zůstalo 1,2 až 1,8 % nepravdivých; pravdivých se smazalo 0,2 až 0,3 %. Hodnotitelé se pletou na stejných otázkách (pojistka 3 v README, kap. 5a). Všechny čtyři kombinace na třech pořadích učení: strop 97 % správné odpovědi nemění (rozdíl nejvýš 0,2 bodu) a mylných záznamů mezi „nejspíš pravda“ je s ním 4× až 6× méně bez oprav (10,67 → 2,81 %) a 9× až 15× méně s opravami (1,70 → 0,18 %). | předběžně |

### Opravy a učitel

| | Co má učicí program dělat | Z čeho to plyne | Stav |
|---|---|---|---|
| U7 | Učení i provoz mají zdroj opravených odpovědí (silnější učitel, nástroj, výpočet, člověk). Jen verdikt „dobře / špatně“ nestačí. | Umělý svět: jen s verdikty roste podíl správných odpovědí ze 48 na 65 %; s opravou u poloviny chyb ze 48 na 94 %. Skutečné otázky (série G4, bez učení, model s 0,6 mld. vah): paměť vlastních potvrzených odpovědí 4,0 → 4,6 %, paměť odpovědí většího modelu 4,0 → 15,3 %. Po oponentuře: opravy a strop jistoty se ve třech pořadích změnily naráz; zvlášť jsou změřené jen na jednom pořadí (strop sám nic nepřidá: 58,1 → 58,0 %; opravy samy 91,6 %). Série G4, proud otázek z vyhledávače: odpovědi většího modelu přidají studentovi 6,3 bodu, jeho vlastní potvrzené odpovědi 0,9. Druhý proud série G4 (kvízové otázky, neupravené modely): odpovědi většího modelu +17,2 bodu, vlastní potvrzené odpovědi +5,0. Platí na obou proudech. Umělý svět, tři pořadí učení, čtyři kombinace: dodané opravy zvednou správné odpovědi z 55,8 na 95,7 % (z 62,5 na 97,8 % u sítě učené s rušenou pamětí); strop jistoty sám nic nepřidá. | předběžně |
| U8 | Změna faktu se do paměti zapíše opravou hned. Nečeká se, až ji vyčistí verdikty. | Tři kola po změně světa: jen s verdikty 4,8 až 11,3 % špatných odpovědí, s opravami 0,6 až 2,8 %. | předběžně |
| U9 | Odpovědi učitele jdou do vrstvy „pravděpodobné“. Do vrstvy „ověřeno“ až po nezávislém ověření. Učitel má být co nejsilnější. | Série G4: se správnými odpověďmi v paměti má malý model 30,4 až 34,1 %, s odpověďmi většího modelu 15,3 až 18,7 % (větší model sám 27,3 %). Strop určuje kvalita záznamů. | předběžně |
| U10 | Učitel je model s otevřenými vahami. Učitel přes placenou službu jen po ověření jejích podmínek. | Podmínky Gemini API z roku 2025 zakazují vývoj konkurenčních modelů (README, kap. 5c). | platí |

### Hrubé váhy a šachovnice

| | Co má učicí program dělat | Z čeho to plyne | Stav |
|---|---|---|---|
| U11 | Základ se v hrubých vahách neučí od nuly. Vezme se hotový model a doučí se do hrubých vah s napodobováním přesného modelu. Pořadí je doučit a potom zhrubit, nikdy obráceně. | Převzato: doučení hotového modelu je lepší než učení ve 2 bitech od nuly (B7); krátké doučení ve 4 bitech s napodobováním (B4); pořadí „nejdřív zhrubit, potom učit“ dává silnou ztrátu (slepá cesta B7). | platí |
| U12 | Po zhrubení se měří zvlášť znalosti s pamětí a zvlášť počty a uvažování. Ztráta v uvažování se nesmí schovat v průměru. | Série G2: model se třemi hodnotami váhy (457 MB místo 3,4 GB) má s pamětí na znalostních otázkách 42,9 % proti 43,4 % u přesného modelu. V počtech 73,0 % proti 79,6 %. Stejný směr u cizího převodu na 2 bity (B14): počty padají víc než všeobecná zkouška. Série G2, konečná tabulka (dvě velikosti): tři hodnoty váhy stojí na slovních úlohách 6,6 a 7,0 bodu, na znalostech s pamětí jen 0,5 a 1,2 bodu; u 4 mld. vah paměť vrátí 68 % ztráty znalostí. Série G4, oba proudy: model se třemi hodnotami váhy získá z paměti stejně nebo víc než přesný (rozdíl −0,3 až +4,9 bodu). Třetí nezávislé měření téhož. | předběžně |
| U13 | Tabulka hodnot se na hotový model nepřidává bez učení. | Naše měření: model 3,9× menší za 3 až 4 body (modely 0,5 až 3 mld. vah). Zavřená slepá cesta (README, kap. 7). | platí |
| U14 | Šachovnice učená se sítí (váha je součet čísel z adresované tabulky): kolik bitů na váhu, jak velká skupina vah na jednu adresu, jedna tabulka pro celou síť. | Převod hotového modelu existuje (asi 2 bity na váhu, B14; jedna tabulka pro celou síť při 3 bitech, B15). Učená od začátku a spolu s pamětí nalezena nebyla (díra B-7). Naše zkouška stavebnice: malá síť od nuly s tabulkou 16 hodnot, o 1,9 % horší při 3,6× menší paměti (dokument 15, kap. 2). | otevřené: série G3a (dokument 15, kap. 11), potom G3 na skutečném modelu |

### Velikost sítě a skládání kroků

| | Co má učicí program dělat | Z čeho to plyne | Stav |
|---|---|---|---|
| U15 | Paměť nenahrazuje příliš malou síť. Velikost jádra se volí podle toho, co má odvozovat, ne podle počtu faktů. | Svět pravidel (tři losování), neviděné příklady s pamětí: šířka sítě 24 dá 34 až 36 %, šířka 32 dá 44 až 49 %, šířka 48 dá 71 až 85 %, šířka 64 dá 94 až 97 %, šířky 96 a 128 dají 100 %. | předběžně |
| U16 | Úlohy na víc kroků za sebou musí být v učicích datech, měří se zvlášť a učení nesmí skončit dřív, než se jejich křivka zvedne. | Svět pravidel (tři losování): dva kroky za sebou vyšly po 32 milionech otázek jen na 7 až 44 % (mez 50 %). Jedna síť z osmnácti je zvládla na 94 %, a to skokem na konci učení (17 % → 59 % → 94 %); na neviděné dvojice pravidel se to pak přeneslo celé. Jednotlivé kroky uměla síť na 100 % dlouho předtím. Převzato (A17): skládání se v síti objeví až po mnohonásobně delším učení, než stačí na jednotlivé kroky; rozhoduje poměr složených a jednoduchých příkladů v datech, ne jejich množství. | otevřené: delší běh (mez N3b) a série G1b (dvojčata, 2 až 4 kroky) |
| U29 | Učení se neukončuje a nesoudí, dokud hlavní křivka roste. Verdikt o podobě sítě platí až tehdy, když se hlavní číslo mezi dvěma posledními body křivky změní o méně než 2 body; jinak se zapíše „nedoučeno“. | Svět pravidel: sítě bez paměti na konci 32 milionů otázek ještě rostly (fakta 7 → 31 %, odvození 7 → 15 %), takže závěr o nich platí jen pro tuto délku učení (námitka oponenta, 1. 1. 2027). | platí |
| U30 | Při učení se zvlášť měří odvozování se správně dodanými fakty a zvlášť vybavení faktů. Když síť selže, program ví, jestli jí chybí fakt, nebo úvaha, a podle toho přidá paměť, nebo šířku a učení. | Svět pravidel, z uložených odpovědí: síť bez paměti odvodí správně jen 10 až 42 % i tam, kde fakta napsala správně. Jestli fakta ve vahách berou odvozování místo, není rozhodnuto. | otevřené: série G1c |

### Pyramida a předávání

| | Co má učicí program dělat | Z čeho to plyne | Stav |
|---|---|---|---|
| U17 | Menší model se učí jako část většího, všechny části společně. | Převzato (E1 až E5): vnořená rodina dorovná modely učené zvlášť; uložených vah 1,6× méně. | platí |
| U18 | Malá část se musí při učení naučit sama hlásit, kdy neví. Předání podle hlavičky přidané k hotové rodině nestačí; dokud to síť neumí, používá se prostý práh na odstupu dvou nejlepších odpovědí. Práh se volí na zvláštních otázkách a v provozu se průběžně přeměřuje na otázkách se známou odpovědí. | Série G7 (hotová vnořená rodina, 7 195 otázek): hlavička nad stavem malé části vyřídí 27,8 % otázek, prostý práh bez učení 38,4 %; stav malé části sám o její chybě neříká nic (5,6 %, jako náhoda). Předání, které by chybu znalo, by vyřídilo 88 % otázek při výpočtu 0,26 plného modelu. Hlavičce stačí shoda s celkem, správné odpovědi nepotřebuje (27,8 % proti 12,3 %). Převzato (C15): prostý práh je nejlepší pravidlo, dokud větší model není odborník jen na část úloh. Po oponentuře: práh nastavený na ladicích otázkách na zkušebních nedržel, když byla mez volnější (povolen 1 bod, změřeno 2,1 bodu). Totéž na cizích záznamech šesti velikostí modelu: povolen 1 bod, změřeno 1,1 až 1,6. | předběžně |
| U24 | Pyramida má víc úrovní než dvě a části jsou vložené do sebe. Nejmenší část musí být řádově menší než celek, jinak úspora nemůže být řádová. | Série G7, opraveno po oponentuře: tři úrovně s prahem bez učení dají výpočet 0,55 plného modelu při ztrátě 0,65 bodu; dvě úrovně 0,69 při ztrátě 0,58. S naučenou hlavičkou 0,56, ale ztráta je 72 odpovědí při povolených 71 (mez P5 nesplněna). Nejmenší patro přidává málo: střední část → celek dá 0,58. Strop s dokonalým předáním je 2,8× až 4,5× méně výpočtu, protože malá část je jen šestina sítě. Stejné předání mezi modely, které nic nesdílejí, stojí 0,87 až 0,90. Se 4,5 bitu na váhu podíl neklesá (32,1 % proti 27,8 %). Cizí uložené odpovědi jedné rodiny v šesti velikostech (deník 15, kap. 14): strop úspory roste s velikostí největšího modelu (2,4× u 14 mld., 7,6× u 110 mld. při zachování každé odpovědi), prostý práh na jistotě neupravených modelů z něj vytěží jen pětinu (1,5× modely zvlášť, 2,0× vložená rodina). Patra proto učit „vím / nevím“ (U2) a stavět jako vloženou rodinu; patro, které skoro nic nevyřídí, vynechat. | předběžně |
| U25 | Žebřík při nejistotě (majitel, 1. 1. 2027): síť se učí pořadí „odpovím sama → dohledám si → zeptám se silnějšího → nevím“, a co se dozví, ukládá do paměti ve vrstvě „pravděpodobné“. | Kusy převzaté (A8, D16, E5). Série G7: bez toho malá část posílá výš 62 až 72 % otázek. Kolik z nich vyřídí dohledání, není změřeno (díra E-9). | otevřené: série G7b |
| U19 | Provoz od většího modelu: ukládat do paměti s naučeným čtenářem, nebo učit rovnou do vah. | Nezměřeno na jednom proudu (díry D-3, D-9). Hotové modely s pamětí otázek a odpovědí větší model nenahradí (série G4, mez S1 nevyšla: celek −2,4 bodu při 52,8 % otázek vyřízených studentem); rozhodnutí proto čeká na učený tvar. | otevřené: série G4t |
| U28 | V každé etapě učení i zkoušení se zapisuje skutečná spotřeba: paměť karty a počítače ve špičce, velikost uložené sítě a paměti, odpovědi za sekundu, čas a cena na tisíc správných odpovědí. Úspora se hlásí jen v těchto číslech, ne v počtu vah. | Požadavek majitele („abychom neskapali na paměť“) a oponenta (1. 1. 2027). Přesná tabulka faktů i paměť mají vlastní velikost, která se do úspory musí počítat. Běhy světa pravidel to zapisují od série G1c. | platí |

### Růst a pojistky

| | Co má učicí program dělat | Z čeho to plyne | Stav |
|---|---|---|---|
| U20 | Po každém doučení se změří pevná sada starých znalostí, kterou systém nevidí. Když výsledek klesne, obnoví se uložená stará verze. | Převzato (D3, D10); pojistky 2, 6, 7 a 12 v README, kap. 5a. | platí |
| U21 | Při růstu se staré díly zamknou a nové se přidají vedle nich; nové začínají z kopie starých. Růst navrhuje systém, schvaluje člověk. | Převzato (Lifelong-MoE; README, kap. 5a); pojistky 11 a 13. | platí |
| U22 | Původní data se nikdy nezahazují; vlastní výstupy se jen přidávají a třídí je vnější ověřovatel. Systém se neučí na vlastních výstupech bez vnější kontroly ani proti hodnotiteli, který nezná správnou odpověď. | Převzato (D11; slepé cesty D1, D4, D20); pojistky 9 a 10. | platí |
| U23 | Čerstvá paměť se převádí do vah jen mimo provoz, do malých přídavných matic, s opakováním starých dobrých odpovědí. Nová fakta se do vah nedoučují, zůstávají v paměti. | Převzato (D9, D10, A6; slepá cesta A3). Převzato (A16): u nových faktů dá dohledání 87,5 % správných odpovědí, doučení do vah 50,4 až 58,8 %. | platí |

## Co zatím chybí

Tyhle otázky rozhodnou o dalších pokynech; zatím na ně odpověď není:

- Kolik bitů na váhu jde ubrat, když fakta drží paměť (série G3; pokyn U14).
- Jestli se zisky jednotlivých dílů násobí, nebo perou (série G6).
- Hodnotitel učený spolu s řešitelem (série G8) a dvojče učené na chybách prvního (série G9).
- Signál „jsem plný“ a růst kolem zamčeného jádra (série G10).
