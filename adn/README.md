# ADN-R: plán výzkumu

> **Jediný platný plán. Stav k 2. 1. 2027 ráno** (konsolidace po noci: kapitola 6, první oddíl). Co v něm není, neplatí. Starší plány, kola R01–R18 a původní návrh
> ADN jsou z pracovní větve smazané (kapitola 9 říká, kde je najít v historii).

## 0. Role

Kdo na tomto výzkumu pracuje (člověk nebo AI), pracuje jako špičkový samostatný výzkumník jazykových modelů.
Nečeká na pokyny k dílčím krokům, sám navrhuje pokusy, sám je vyhodnocuje a sám hledá nové myšlenky. Známé věci
přebírá, čas dává tomu, co je nové.

## 1. Cíl

**Řádově snížit náročnost nejvýkonnějších jazykových modelů.** Najít způsob, jak nejlepší velké modely zmenšit
tak, aby běžely na běžném menším serveru s několika grafickými kartami, nebo na ještě menším stroji.

**Bez ztráty kvality.** Inteligence a kvalita odpovědí zůstává stejná napříč celým vědeckým a informačním
spektrem, nebo se zvýší. Zlepšení se počítá v násobcích, ne v procentech.

První meta na cestě: náš nejlepší Qwen je 2× až 3× lepší než standardní Qwen (menší a rychlejší při stejné
kvalitě a s méně vymyšlenými odpověďmi).

**K čemu to má vést (majitel, 1. 1. 2027).** Vlastní AI na webu a přes API, s přístupem na internet a s doplňky,
která kvalitou stačí velkým službám a je výrazně levnější, protože běží na malém stroji. Cesta k tomu je smyčka:
pokus na kartě → výsledek → oponent → další hypotéza → další pokus. Po každé sérii se pokračuje další.

**Cílový provoz první verze (majitel, 1. 1. 2027).** Server s desítkami grafických karet, jednotky uživatelů, ale
**tisíce agentů naráz**. Váhy modelu leží na kartách jednou a všichni agenti je sdílejí (známý postup, přebírá se);
každý agent má navíc jen svůj pracovní stůl (okno). Úzké hrdlo je proto paměť karty na pracovní stoly, ne model:
tisíc agentů se stolem po 32 tisících kousků textu je u modelu s 1,7 mld. vah asi 3 500 GB (výpočet: 0,11 MB na
kousek). Z toho plyne: krátký stůl pro každého agenta, společný začátek zadání uložený jednou, poznámky v hrubších
číslech a **jedna společná paměť pro všechny agenty** (co zjistí jeden, najdou ostatní). **Cíl pro kontext:**
pracovat se 4 až 10 miliony kousků textu; cesta je paměť, která se sama rozvíjí, ne obří okno (otázka 15 v
kapitole 4).

**Pronajatý výkon, který se mění podle úlohy (majitel, 1. 1. 2027).** První verze poběží na pronajatých kartách a
sama si jich podle úlohy přidá nebo ubere: lehký úkol jedna karta, těžký třeba třicet. Platí se jen za čas, kdy
karty běží. Co z toho plyne pro stavbu: (1) víc karet znamená víc agentů vedle sebe, větší část modelu a víc
paměti, ne rychlejší jednu úvahu, takže těžký úkol se musí umět rozdělit mezi agenty; (2) rozjezd karty trvá
minuty, takže jedna běží stále a další se přidávají jen pro úkol, který za to stojí; (3) pojistky, které nastavuje jen
majitel: strop počtu karet (když se na něj často naráží, zvedne se) a strop průměrné útraty za hodinu; do stropu
se systém neptá.
Navazuje na organický růst (kapitola 5a) a na pyramidu (lehké vyřídí malá část, těžké celek).

**Nejdůležitější vlastnost hotového systému je samozdokonalování** (kapitola 5a). Bez něj nemá zbytek efekt.

**Konečná meta je lidský mozek.** Pracuje s příkonem asi 20 wattů, učí se průběžně a ví, co neví. Slouží jako
analogie a zdroj nápadů, ne jako důkaz:

| Mozek | Co z toho plyne pro model |
|---|---|
| v jednu chvíli pracuje jen malá část neuronů | počítat jen část sítě, kterou otázka potřebuje |
| paměť faktů a přemýšlení jsou oddělené a spolupracují | síť a paměť jako dvě hemisféry |
| ví, čím si je jistý a čím ne | koeficient jistoty a „nevím“ |
| nové se ukládá hned, bez přeučení všeho | paměť, do které se zapisuje bez učení sítě |
| ve spánku třídí a ukládá, co se přes den naučil | zapisovatel, který paměť sám doplňuje a archivuje |

## 2. Pravidla (závazná)

1. **Nejdřív rešerše.** Před každým pokusem se zjistí, co už ve světě existuje.
2. **Co je ověřené, přebíráme jako fakt.** Použije se tak, jak to autoři udělali. Znovu se to neměří. Nanejvýš
   jedna zkouška, že převzatý díl na našem stroji běží.
3. **Co funguje, vrstvíme.** Ověřené díly, které přinášejí zlepšení, se skládají na sebe a násobí.
   **Ověřené a pozitivní jde rovnou do stavby** (majitel, 1. 1. 2027): co už někdo ověřil a co pomáhá úspoře při
   stejné nebo lepší kvalitě, zapíše se do plánu stavby (kapitola 5b) a staví se. Nečeká se na naše vlastní
   měření a znovu se to neměří. Kdykoli rešerše najde takový díl (i uprostřed pokusu), zapíše se tam hned.
4. **Zkoumáme jen nové.** Měří se to, co rešerše nenašla, nebo co nikdo nevyzkoušel. U každého výsledku stojí
   „převzato“, nebo „nové“.
5. **Slepé cesty zavíráme.** Co vyvrátilo naše měření, nebo co už ověřil někdo jiný a víme, že to nefunguje nebo
   zhoršuje, jde do kapitoly 7 jako ověřená slepá cesta. Dál se tím nezabýváme.
   **Pozor na konfiguraci:** vyvrácení platí jen pro nastavení, ve kterém se zkoušelo. U každé slepé cesty je
   proto zapsáno, v jaké konfiguraci padla. Jiná konfigurace, která může mít velký vliv, zavřená není: je to nová
   otázka.
6. **Nikdy „nemá smysl“.** Když něco existuje, odpověď zní: existuje, bereme to, a tady je, co nového na tom
   postavit. Negativní výsledek se řekne rovně a s důkazem.
7. **Hluboký trénink.** Klidně na úzkém oboru, ale do hloubky. Rychlá zkouška slouží jen k odladění; závěr se
   dělá z křivky učení.
8. **Poctivé měření.** Dovolená ztráta a pravidlo výběru jsou určené předem. Vždy je změřená nejlevnější
   dostatečná kontrola. Nic se nevybírá na zkušebních datech. Rozdíly se uvádějí s intervalem. U paměti zvlášť
   to, co v ní je, a co v ní není.
9. **Oponent po každé sérii.** Po každé větší sérii pokusů, nejpozději po dvou, se připraví balíček pro
   nezávislého oponenta: tvrzení, data, skripty a u každého bodu „převzato“ nebo „nové“. Závěr platí až po jeho
   kontrole. Balíčky jsou ve složce [oponent/](oponent/).
10. **Postup:** základ z převzatých dílů → nový prvek 1 → nový prvek 2 → nový prvek 3 → jejich kombinace.
    U každého dílu se zároveň hlídá, jestli se umí zlepšovat sám (kapitola 5a).
11. Firemní pošta a třídění zpráv se nesledují.
12. **Nápad se zkouší v podobě, ve které byl myšlen: učený společně se sítí** (majitel, 1. 1. 2027). Všechny
    majitelovy návrhy (šachovnice, hemisféry, pyramida, odborníci a hodnotitelé, paměť, vrstvy jistoty) počítají
    s tím, že se díl učí při tréninku. Zkouška na hotovém modelu bez učení je jen levná předzkouška. Když
    nevyjde, zavírá se jen podoba „přidáno na hotový model“, nápad sám zůstává otevřený a měří se s učením.
13. **Grafické karty bez dotazu** (majitel, 1. 1. 2027). Stroje s kartou se pro výzkum zakládají podle potřeby,
    i několik naráz, bez dalšího souhlasu; víc hypotéz se zkouší zároveň. Platí se jen z předplaceného kreditu.
    Ne na zbytečnosti a ne zbrkle: stroj jen pro připravenou sérii (rešerše, meze předem, zkouška v malém),
    s automatickým vypnutím. Na konci se všechny ověřené díly naskládají na sebe a ověří se celek (série G6).
14. **Předpis učení** (majitel, 1. 1. 2027). Každé zjištění z pokusů, které je důležité pro učení finálního
    modelu, se hned po sérii zapíše do [dokumentu 17](docs/17-predpis-uceni.md) jako pokyn pro učicí program: co má
    dělat, z čeho to plyne a jak pevné to je. Platí to i pro záporné výsledky. Program, který finální model učí,
    musí každý platný pokyn plnit; kontroluje to skript [`gpu/predpis.py`](gpu/predpis.py).
    **Každý výsledek se zároveň hned zaplánuje** (majitel, 1. 1. 2027 večer): co mění ve stavbě modelu (kapitola 5b a
    tabulka F v kapitole 5d) a co v učení (předpis), a promítne se do stránky se schématem. Výsledek, který se
    nepoužije, je k ničemu.
15. **Půlhodinová revize a hodinové čtení zadání** (majitel, 1. 1. 2027 v noci). Dokud běží pokusy:
    - každou půlhodinu se projdou a opraví seznamy: co jde jistě do modelu (kap. 6 A, B, F), slepé cesty
      s konfigurací (kap. 6 C a kap. 7), co je slibné a nerozhodnuté (kap. 6 D), kam jdeme hlouběji (kap. 6 G),
      předpis učení a stránka se schématem;
    - každou hodinu se znovu přečte zadání (kap. 0 až 2 tohoto plánu a bod 9 v `CLAUDE.md`) a zkontroluje se, že
      běžící i chystané pokusy míří na hlavní cíl: řádová úspora při stejné kvalitě, nové myšlenky, slibné
      hypotézy první. Co k cíli nevede, se odloží a zapíše proč.

## 3. Přebíráme: základ z nejlepšího, co je ověřené

| Díl | Co přebíráme | Kdo to ověřil | Co k tomu víme z vlastních měření |
|---|---|---|---|
| Základní model | Qwen, největší, který se na stroj vejde | veřejný model | známka ve zkoušce z 57 oborů: 0,5 mld. vah 49,8 %, 1,5 mld. 63,8 %, 3,1 mld. 69,9 % |
| Hrubé váhy | váhy ve 4 bitech a méně, učené při tréninku | běžná praxe; model BitNet se třemi hodnotami vah; [LR-QAT](https://arxiv.org/abs/2406.06385): model se 7 mld. vah se takhle doučí na jedné kartě s 24 GB | dodatečně přidaná tabulka 16 hodnot: model 3,9× menší za 3 až 4 body (platí pro naše modely 0,5 až 3 mld. vah; u modelů od 8 mld. vah je zveřejněná ztráta ve 4 bitech asi 1 %, dokument 16, B1); cizí model učený se třemi hodnotami drží kvalitu s 1,5× až 2,8× menší pamětí |
| Jen část sítě se počítá | širší síť ve skupinách, výběr skupin se učí se sítí; jde i s hrubými vahami | směsi odborníků; [Mixture of Quantized Experts](https://arxiv.org/abs/2310.02410) | výběr přidaný dodatečně nefunguje (kapitola 7) |
| Fakta mimo váhy | fakta leží v paměti, síť se učí je hledat místo pamatovat; adresu do paměti si síť tvoří sama | [Limited Memory Language Models](https://arxiv.org/abs/2505.15962) (ICLR 2026); [Co-LMLM](https://arxiv.org/abs/2607.07707) (červenec 2026; veřejné váhy se nepodařilo potvrdit); vyhledávání před odpovědí | neupravený Qwen 0,5 mld. na skutečných otázkách: 6,7 % správně sám, 25,8 % s odstavcem z paměti |
| Věrohodnost zdroje | u každého zdroje štítek, jak moc se mu dá věřit | [Credibility-aware Generation](https://arxiv.org/abs/2404.06809) | – |
| „Nevím“ a jistota | model smí odmítnout odpověď; jistota se počítá zvlášť z toho, co ví síť, a z toho, co našla | práce o odmítání odpovědi; [ERA](https://arxiv.org/abs/2604.20854) (doladění hotového modelu) | koeficient jistoty dopočítaný z ověřovacích otázek zhruba sedí se skutečností |
| Strojové ověření | tvrzení ověřené programem Lean, jinak „nevím“ | [Evidence-Grounded Verified Agentic Reasoning](https://arxiv.org/abs/2607.12650). Jistota platí pro odvození; převod zadání do formální řeči jazykovým modelem nechává 1,7 až 3,3 % chyb. | – |
| Adresa do paměti | naučený vyhledávací model, nebo adresa přímo ze sítě (Co-LMLM) | běžná praxe | samotné počítání slov najde správný odstavec jako první jen u 37 % otázek |
| Kolik se do sítě vejde | síť uloží zhruba 3,6 bitu na jednu váhu; teprve když je dat víc, než se vejde, začne zobecňovat | [How much do language models memorize?](https://arxiv.org/abs/2505.24832) (ICML 2026) | malá síť bez paměti se v umělém světě naučila jen často opakovaná fakta |
| Přesná fakta patří do tabulky | na náhodná fakta bez vztahů je přesná tabulka lepší a menší než síť | kontrola oponenta, přepočítaná vlastním během (dokument 15, kap. 3) | tabulka 89,7 % správně a 1,26 MB; síť s pamětí 80,5 % a 1,72 MB |
| Skládání faktů se dá učit na vymyšlených světech | doučení na vymyšlených otázkách s více kroky zlepší skutečné otázky; vymyšlené světy stačí i na naučení hledání | [Learning from Synthetic Data Improves Multi-hop Reasoning](https://arxiv.org/abs/2603.02091) (ICLR 2026); [PhantomEnvironments](https://arxiv.org/abs/2609.40221) | – |
| Malý model, který umí hledat | Qwen2.5 se 3 mld. vah učený hledat ve vymyšlených světech: otázky s více kroky 40,1 → 60,9 (HotpotQA), 21,9 → 39,4 (MuSiQue); se 7 mld. vah 44,2 → 64,1 | [PhantomEnvironments](https://arxiv.org/abs/2609.40221). Čísla 4,9 → 44,3 % u modelu se 2 mld. vah, která tu stála dřív, jsou jen z karty modelu, ne z práce. | – |
| Paměť, která se staví podle výsledku odpovědí | model si sám staví tabulku faktů a učí se nad ní odpovídat na otázky s více kroky; odměna za správnou odpověď zlepšuje i tabulku | [Co-Evolving Structured Knowledge and Reasoning](https://arxiv.org/abs/2608.26386) (COLM 2026). Jistotu jednotlivých záznamů neřeší, ověřování nechává na příště. | – |
| Stejně velký model bez faktů ve vahách | obecné porozumění zůstane stejné, ne lepší: v pěti zkouškách průměr +0,0 až +0,7 bodu | [Limited Memory Language Models](https://arxiv.org/abs/2505.15962), tabulka 12; modely 124 až 382 mil. vah učené jen na Wikipedii, zkoušky jen 6 až 7 bodů nad hádáním. Oba modely (s pamětí i bez) jsou veřejné. | – |
| Hodnotitelé se pletou společně | jazykové modely dělají chyby na stejných otázkách: devět hodnotitelů dá informaci asi jako dva nezávislí (jinde deset jako 3,5); shoda proto vypadá jistější, než je. Náprava: malá sada otázek se známou odpovědí, na které se hodnotitelé změří. Opakované dotazy na téhož hodnotitele nejsou nezávislé | [Nine Judges, Two Effective Votes](https://arxiv.org/abs/2605.29800); [Agreement Overstates Evidence](https://arxiv.org/abs/2609.22512); kontrolní otázky: [Dawid a Skene 1979](https://doi.org/10.2307/2346806) | v umělém světě: při společných chybách 9,2 % mylných mezi záznamy „nejspíš pravda“ místo 1,9 % (dokument 15, kap. 4) |
| Jistota u záznamu paměti | záznam nese pravděpodobnost, která se mění podle dalších pozorování; verdikt ověřovatele zůstává u záznamu | [Belief Memory](https://arxiv.org/abs/2605.05583); [MemGuard](https://arxiv.org/abs/2608.21867); hodnota záznamu jako víra podle souvislostí: [Memory as Belief](https://arxiv.org/abs/2610.25119) | – |
| Paměť postupů | osvědčený postup se uloží a příště se jen použije; knihovna postupů roste provozem | [Agent Workflow Memory](https://arxiv.org/abs/2409.07429); [Memp](https://arxiv.org/abs/2508.06433); [Voyager](https://arxiv.org/abs/2305.16291) | – |
| „Spánek“: čerstvá paměť se převádí do vah | model mimo provoz přepočítá nedávný obsah a uloží ho do rychlých vah, nebo ho doučením převede do dlouhodobých | [Do Language Models Need Sleep?](https://arxiv.org/abs/2605.26099); [Language Models Need Sleep](https://arxiv.org/abs/2606.03979). Obě práce jsou nové stavby sítě, ne návod pro hotový model. Návody pro hotový model (noční doučení přídavných matic, opakování proti zapomínání) jsou v dokumentu 16, D9 až D11. | – |

Tyhle díly se dál nezkoumají. Skládají se na sebe; na velikosti Qwenu k tomu je potřeba grafická karta
(kapitola 8).

Tabulka výše je stav před rešerší z 1. 1. 2027. Rešerše ve čtyřech oblastech přidala přes 50 ověřených dílů
s čísly a zdroji; jsou v [dokumentu 16](docs/16-plan-stavby.md) a pořadí jejich stavby je v kapitole 5b.

## 4. Zkoumáme: co je nové

Rešerše z 1. 1. 2027 (několik hledání na každý bod; „nenašel jsem“ neznamená „neexistuje“). Vrstvy jistoty
u uložených faktů hledání nenašlo v žádné práci.

| | Nový prvek | Co už existuje nejblíž | Co by bylo nové | Jak se změří |
|---|---|---|---|---|
| **1** | **Jedna naučená adresa pro síť i paměť.** Stejná adresa vybere, kterou část sítě počítat a které záznamy číst. | Adresa do paměti přímo ze sítě (Co-LMLM). Paměť, která ukládá jen rozhodnutí o výběru části sítě ([Routing by Analogy](https://arxiv.org/abs/2601.02144)). | Jedna adresa pro obojí, učená společně; paměť rozdělená podle téhož výběru jako síť. | Proti dvěma odděleným adresám: kolikrát levnější hledání při stejném podílu nalezených faktů. Potřebuje skutečný jazyk. |
| **2** | **Paměť ve vrstvách jistoty s koeficientem, učená se sítí od začátku.** Síť se sama naučí, kdy věřit paměti a kdy sobě, a ke každé odpovědi dá koeficient. | Fakta v paměti při tréninku (tam se síti zapamatování brání ručně, vynecháním z učení); štítky věrohodnosti a výpočet jistoty při doladění hotového modelu; odmítání odpovědi. Každé zvlášť. | Všechno dohromady a od nuly: tvrdý fakt přebije síť, domněnka jen napoví, koeficient sedí se skutečností, „nevím“ místo vymyšlené odpovědi. Síť si sama rozdělí práci: co je v paměti jistě, to se neučí. | Malá síť učená od nuly na světě faktů. Proti síti bez paměti a proti ručně napsaným pravidlům. Čtyři čísla: správně, špatně, „nevím“, a jak koeficient sedí. |
| **2b** | **Jistota záznamů se sama učí a paměť roste.** Hodnotitelé (člověk nebo dva jazykové modely) posoudí odpověď a jejich verdikt se vrátí do paměti: koeficient záznamu stoupne nebo klesne, mylný záznam se přepíše, nový správný se přidá. Platí jen pro záznamy s pravděpodobností (vrstvy 2 a 3). Vrstva 1 je zamčená: nemění ji nikdo a dostane se do ní jen to, co ověřil stroj. | Paměť s vrstvami a sílou záznamu ([StageMem](https://arxiv.org/abs/2604.16774)); hodnotitel, po jehož verdiktu se paměť upraví ([Distilling Feedback into Memory-as-a-Tool](https://arxiv.org/abs/2601.05960)); odhad spolehlivosti zdrojů bez hodnotitele ([RA-RAG](https://arxiv.org/abs/2410.22954)). Rešerše 1. 1. 2027 (odpoledne) našla víc: záznamy paměti s pravděpodobností, která se mění podle dalších pozorování ([Belief Memory](https://arxiv.org/abs/2605.05583)), a verdikt ověřovatele uložený u záznamu natrvalo ([MemGuard](https://arxiv.org/abs/2608.21867)). **Jistota u záznamu měněná zpětnou vazbou tedy existuje a přebíráme ji.** | Užší, než jsme psali: (a) síť od začátku učená koeficient poslouchat, takže změna v paměti změní její chování bez přeučení; (b) zamčená vrstva 1, která zároveň slouží jako kontrolní otázky pro změření hodnotitelů; (c) co přesně paměť rozšiřuje (naše měření: verdikty skoro ne, dodané opravy ano). | Život paměti po kolech: správně, špatně a „nevím“ v čase; kolik mylných záznamů hodnotitelé povýší a kolik pravdivých srazí, s jedním a se dvěma hodnotiteli. |
| **4** | **Místo uvolněné od faktů se použije na odvozování.** Stejně velká síť, které paměť vezme fakta, se naučí víc pravidel a líp odvozuje to, co nikdy neviděla. (Otázka oponenta z 1. 1. 2027.) | Modely s fakty v paměti měřily fakta; obecné porozumění jim vyšlo stejné, ne lepší (malé modely, zkoušky těsně nad hádáním). Známo je, že ukládání faktů soutěží s učením pravidel ([Grokked Transformers](https://arxiv.org/abs/2405.15071)) a kolik bitů síť uloží. Přímé měření rešerše nenašla. | Kolikrát větší síť bez paměti je potřeba, aby odvozovala stejně dobře jako síť s pamětí. A jak ten zisk mizí, když je paměť nespolehlivá a síť si fakta ukládá dvojmo. | Svět pravidel (umělý): stejná síť s pamětí a bez ní v několika velikostech; zvlášť se měří fakta a zvlášť odvození na dvojicích, které v učení nebyly. Na skutečném jazyce: dva veřejné modely stejné velikosti, jeden učený s pamětí a druhý bez. |
| **3** | **Obojí v jednom malém modelu** spolu s hrubými vahami a výběrem části sítě. To je ADN-R. | Jednotlivé díly. | Jestli se zisky násobí, nebo se perou. | Megabajty a výpočet proti obyčejné síti se stejnou kvalitou odpovědí. |

### Kde seznam ověřeného končí (rešerše 1. 1. 2027)

Rešerše u každé oblasti vypsala i to, co se nenašlo změřené. Tady jsou ty díry seřazené podle toho, kolik mohou
přinést. Výzkum se dělá tady, nikde jinde. „Nenašlo se“ neznamená „neexistuje“; před každým pokusem se hledá
znovu.

| | Otázka, kterou nikdo nezměřil | Co je nejblíž známé | Co by přinesla | Kde se měří |
|---|---|---|---|---|
| 1 | **Vrátí paměť modelu v hrubých vahách znalosti, o které zhrubením přišel? O kolik bitů na váhu pak jde jít níž při stejných odpovědích?** (jádro ADN-R, nový prvek 3) | Víc prací ukazuje, že zhrubení a zmenšení bere modelu nejdřív uložená fakta a uvažování vydrží líp (dokument 16, B3, B5); jedno srovnání z roku 2026 ale říká opak ([2602.09130](https://arxiv.org/abs/2602.09130): fakta drží, vícekrokové uvažování padá; jen z výsledku hledání). Jisté to tedy není a záleží na modelu a zkoušce. Jedna práce to ukazuje pro váhy zhrubené bez učení a říká, že model odpoví, když fakt dostane v textu ([Vaish et al. 2026](https://link.springer.com/article/10.1007/s10791-026-10580-5); viděl jsem jen úryvek z hledání, text je za přihlášením). Jedna práce na 4 bitech, modelech 7 až 8 mld. vah a dvou úlohách ([2406.10251](https://arxiv.org/abs/2406.10251)). Nenašlo se: modely učené se třemi hodnotami vah, skutečná paměť místo podaného odstavce, srovnání při stejné velikosti souboru. 5 hledání. | Kdyby se zisky násobily: jádro 2 až 6× menší (A3) krát váhy asi 2,3× hrubší než 4 bity (B3) je 5 až 14× méně paměti proti převzatému základu ve 4 bitech, a 15 až 54× proti přesnému modelu. **Je to zatím součin cizích čísel, ne výsledek.** | série G2: bez učení, na veřejných modelech se třemi hodnotami vah |
| 2 | **Celá hromada na jednom modelu s jedním číslem kvality; co se stane, když se jeden díl vyjme** | jen dvojice dílů (dokument 16, díra C-1) | odpověď, jestli se zisky násobí, nebo perou | série G2 |
| 3 | Uvažuje model zbavený faktů při stejné velikosti líp? (nový prvek 4) | nenašlo se (díra A-2) | pravidlo, kolik vah paměť uvolní na uvažování | změřeno: série G1b, G1c a G1d (verdikty v kap. 6 D, řádek „Uvolní paměť síti místo na uvažování?“) |
| 4 | Malý model, který ověřenému záznamu uvěří, chybný odmítne a řekne, jak si je jistý (nový prvek 2) | kusy zvlášť a jen od 7 mld. vah (díra A-5) | paměť, které se dá věřit, i u malého modelu | změřeno: série G1 (kap. 6 B a F, vrstvy jistoty) a série G18, čtvrtá vlna (jistota v procentech; pátá vlna běží) |
| 5 | Nahradí malý model s rostoucí pamětí časem větší model? Křivka v čase na pevné sadě otázek. | postupy od silnějšího učitele zvednou slabší model o 4,5 až 18,8 bodu (D2); křivka v čase existuje jen jinde: třídění, úlohy s výběrem, počty s modelem ve službě (volání velkého modelu 59 → 31 %). Pro otevřené otázky a malý model do 8 mld. vah se nenašla (7 hledání; dokument 16, D16 až D20 a díry D-3, D-6, D-8). | samozdokonalování jako přímá úspora: velký model je potřeba čím dál méně | série G4 |
| 6 | Jedna adresa pro paměť i pro výběr části sítě (nový prvek 1) | adresa z vnitřního stavu sítě (A14); díra A-7 | hledání i výběr výpočtu jedním krokem | série G5 |
| 7 | Zamčená, strojem ověřená vrstva paměti jako kontrolní otázky na hodnotitele (zúžený prvek 2b) | kusy zvlášť (díra D-1) | hodnotitelé se měří bez člověka | série G4 |
| 8 | Tři hodnoty vah u směsi odborníků: málo počítaných vah a zároveň málo bitů | hrubé váhy bez učení u největší směsi (díra B-5) | paměť i výpočet zároveň | po sérii G3 |
| 9 | Kdy se vyplatí, aby malý model přemýšlel déle, místo většího modelu, mimo matematiku a programy | jen matematika a programy (díra C-3) | pravidlo čas za velikost | po sérii G2 |
| 10 | **Pyramida učená v jedné síti: lehké otázky vyřídí vnořená malá část, těžké celek. Kolik výpočtu to ušetří při kvalitě celku?** (návrh majitele v naučené podobě) | vnořená rodina 0,5 / 1,5 / 3 mld. vah dorovná modely učené zvlášť (E1); malá část sama je o 5 až 10 bodů slabší; předání nikdo nezměřil (díra E-4) | pyramida jako úspora výpočtu beze ztráty; potom totéž ve 4 bitech | série G7 |
| 11 | **Řešitel s malým učeným hodnotitelem proti jednomu většímu modelu stejné celkové velikosti; jak často hodnotitel přijme chybu vlastního řešitele** (návrh majitele v naučené podobě) | učený hodnotitel zvedá přesnost a šetří výpočet (E6); srovnání se stejně velkým jedním modelem chybí (díry E-6, E-7) | odborník a hodnotitel jako náhrada většího modelu | série G8 |
| 12 | Dvě sítě učené tak, aby se doplňovaly (druhá se učí na chybách první a je trestána za stejné chyby), proti jedné síti stejné velikosti | +0,1 až +0,5 bodu u doučených modelů (E10); překryv chyb nikdo neuvádí (díra E-1) | hemisféry jako dvě sítě | série G9 |
| 13 | **Organický růst: když je síť plná, zvětší se, místo aby přemazávala staré** (požadavek majitele pro finální model, 1. 1. 2027) | růst sítě do šířky a hloubky při zamčených starých vahách; signály plnosti v malých sítích (kapitola 5a) | růst přidáním vnějšího prstence kolem zamčeného jádra vnořené rodiny; signál plnosti v systému s pamětí; celá smyčka proti modelu, který měl konečnou velikost od začátku | série G10 |
| 14 | **Žebřík při nejistotě** (návrh majitele, 1. 1. 2027): když si malá část není jistá, nejdřív si **dohledá** (paměť, internet), potom se **zeptá staršího bráchy** (větší část vlastní sítě, potom chytřejší cizí model přes API), a teprve nakonec řekne „nevím“. Co se dozví, uloží do paměti, aby to příště zvládla sama. Kolik otázek, které malá část dnes posílá výš, vyřídí dohledání, a je levnější než celek? | hledat jen při potřebě (A8); nejdřív paměť, potom silnější model ([MemBoost](https://arxiv.org/abs/2603.26557), D16); malý model učený s vědomím velkého za sebou (E5). Uvnitř vnořené pyramidy se spočítanou cenou nenalezeno (díra E-9, dvě hledání) | pořadí kroků, které šetří nejvíc výpočtu; rozdělení „nevím“ na chybějící fakt a na těžké uvažování | série G7b (po G7) |
| 15 | **Velmi velký kontext u malého modelu** (požadavek majitele, 1. 1. 2027; **cíl: pracovat se 4 až 10 miliony kousků textu**): malý pracovní stůl (okno, které model vidí naráz) a vedle něj velká paměť, která se sama rozvíjí, a „nástěnka“ vlastních poznámek, místo obřího okna. Přímou cestou by 10 milionů kousků stálo asi 1 150 GB paměti karty (výpočet z tvaru modelu s 1,7 mld. vah: 0,11 MB na kousek), proto cesta přes paměť. Dorovná to na úlohách, kde je potřeba vidět všechno naráz, model s opravdu dlouhým oknem, a za kolik paměti karty? | rešerše 1. 1. 2027 (28 prací): dlouhé okno u malých modelů neplatí tak, jak se udává (model s 8 mld. vah: 77 % u krátkého vstupu, 14 % při 32 tisících kousků; slepá cesta C11); hledání v paměti je od 128 tisíc kousků stejně dobré nebo lepší než celé okno (C14); silný model, který vstup 6 až 11 milionů kousků prochází po částech, má 91 %, malý 2 až 14 % (C13); poznámky okna v hrubších číslech a vyřazování (C9, C10: 16 GB → 1,2 GB). **Nenalezeno:** malý model s krátkým oknem, pamětí a vlastními poznámkami nad miliony kousků (díra C-7). | pravidlo, kolik okna malý model potřebuje, když má paměť; paměť karty na dlouhý kontext (u modelu s 1,7 mld. vah asi 0,1 MB na kousek textu, tedy přes 10 GB na 100 tisíc kousků) | série G11 (navrhne se; meze před prvním během) |
| 16 | **Zákony v paměti** (majitelova druhá vrstva paměti, „přepisovatelné zákony“; vzniklo z výkladu série G12, 2. 1. 2027): do paměti jdou i pravidla, síť je z ní čte a ve vahách jí zůstává jen dovednost číst a skládat. Kolikrát menší a hrubší pak může být? Platí zákon zapsaný nebo přepsaný po učení hned, bez učení? | pravidlo podané v zadání velký hotový model použít umí; knihovna pravidel naučená z příkladů ([2310.07064](https://arxiv.org/abs/2310.07064)); zobecnění podle pravidla z informace v zadání ([2210.05675](https://arxiv.org/abs/2210.05675)); nenašla se síť učená od nuly s hrubými vahami a srovnání megabajtů (díra E-22) | megabajty na kartě šetří to, co se z vah vystěhuje; pravidla jsou v našem světě 5× větší než fakta; zákon jde opravit bez učení (samozdokonalování) | série G18 |

Pořadí práce po rešerši: běžící série G1 a G1b se dokončí. Potom série G2: hromada z převzatých dílů a na ní
otázky 1 a 2. Potom jádro učené v hrubých vahách s pamětí (G3), samozdokonalování na skutečných otázkách (G4),
jedna adresa (G5).

Umělý svět ukáže jen, jak se síť s pamětí učí. Násobek úspory v něm určuje to, kolik je ve světě faktů a kolik
pravidel, tedy my. Číslo pro skutečné modely dá jen měření na skutečném jazyce.

K tomu později: **zapisovatel**, který do nejspodnější vrstvy paměti pouští jen to, co ověří stroj, takže se paměť
plní sama (matematika: Lean; technika: výpočet a simulace). Obory se přidávají postupně.

## 5. Zapojení

```
                    OTÁZKA
                       │
          ┌────────────▼─────────────┐
          │ ADRESA: kam se podívat   │  jedna naučená adresa (nový prvek 1)
          └──────┬────────────┬──────┘
                 │            │
   ┌─────────────▼───┐   ┌────▼────────────────────────────────┐
   │ SÍŤ             │   │ PAMĚŤ (nový prvek 2)                │
   │ hrubé váhy      │   │ 1 tvrdá fakta, ověřil stroj   100 % │  zamčeno
   │ počítá se jen   │◄──┤ 2 znalosti se zdrojem a datem  ~90 % │
   │ vybraná část    │   │ 3 domněnky                     ~60 % │
   │ (převzato)      │   │ každý záznam má koeficient jistoty  │
   └─────────┬───────┘   └────▲───────────────────▲────────────┘
             │                │ do vrstvy 1 jen    │ vrstvy 2 a 3 přepisuje
             ▼                │ strojová kontrola  │ verdikt hodnotitelů (2b)
   ┌──────────────────────────┴──────────────┐
   │ ROZHODNUTÍ, naučené se sítí             │
   │ tvrdý fakt přebije síť                  │
   │ domněnka jen napoví                     │
   └───┬──────────────────────────────┬──────┘
       ▼                              ▼
   ODPOVĚĎ + koeficient jistoty    „NEVÍM“
```

## 5a. Samozdokonalování (požadavek majitele, 1. 1. 2027)

Až se bude systém stavět, je tohle nejdůležitější: **systém se musí zlepšovat sám, provozem, bez toho, aby ho
někdo ručně přeučoval.** Každá část stavby se proto posuzuje i podle toho, jestli se umí zlepšovat sama.

Co se má zlepšovat samo a čím:

| Co | Čím | Stav |
|---|---|---|
| Paměť faktů | verdikty hodnotitelů zvyšují a snižují jistotu záznamů, mylné se přepíšou, nové přibudou | prvek 2b, měřeno v dokumentu 15, kap. 4: samotné verdikty přidají jen 6,5 bodu správných odpovědí; když hodnotitel k polovině chyb dodá správnou odpověď, je to 52 → 92 %. **Paměť roste z dodaných oprav, ne z verdiktů.** |
| Nejjistější vrstva paměti | zapisovatel do ní pouští jen to, co ověří stroj (výpočet, Lean, simulace) | navrženo, neměřeno |
| Paměť postupů | postup, který se stokrát osvědčil, se uloží a příště se jen použije (návrh oponenta) | existuje a přebíráme (dokument 16, D2): postupy ověřené spuštěním, verze a stupně zralosti, postupy od silnějšího učitele. Stupně jistoty u postupů tedy už částečně existují; nové by bylo jen zamčené nejvyšší patro. |
| Síť sama | pravidelné doučení z toho, co prošlo ověřením; ve „spánku“, ne za provozu | existuje a přebíráme (dokument 16, D9 až D11): noční doučení přídavných matic u modelu se 7 mld. vah, opakování proti zapomínání, původní data se nezahazují. Nikdo to neměřil přes mnoho kol s bránou a návratem (díra D-4). |
| Adresa a výběr části sítě | učí se z toho, které záznamy a části sítě vedly ke správné odpovědi | nový prvek 1 |

Jak se pozná, že to funguje: stejná sada zkušebních otázek, které systém nikdy nedostal k učení, se měří
v čase. Podíl správných odpovědí musí růst a podíl špatných klesat jen z provozu.

Pojistky, bez kterých se samozdokonalování nesmí pustit:

1. Do paměti i do sítě se dostane jen to, co prošlo ověřením. Vrstvu 1 nemění nikdo.
2. Každá změna se před přijetím změří na zkušební sadě. Když zhorší, vrátí se zpět.
3. Hodnotitelé se pletou na stejných otázkách. Počítá se s tím, že se jejich chyba může potvrdit několikrát
   (posudek oponenta z 1. 1. 2027; potvrzeno cizím měřením i naším). Spolehlivost hodnotitelů se proto
   nepředpokládá, ale měří na kontrolních otázkách se známou odpovědí. Jistotu záznamu smí zvednout jen nezávislý
   zdroj (jiný hodnotitel, nástroj, člověk), ne opakování téhož.
4. Systém potřebuje zdroj opravených odpovědí (nástroj, výpočet, vyhledání, člověk). Bez něj se paměť čistí, ale
   neroste.
5. Změny sítě schvaluje člověk, dokud měření neukáže, že jsou bezpečné.

Z rešerše 1. 1. 2027 přebíráme navíc (dokument 16, oblast D):

6. Přijímací bránu systém nevidí a nemůže změnit: pevná skrytá sada, odpověď jen ano nebo ne (D3).
7. Návrat znamená obnovit uloženou starou verzi, ne ji vytvořit znovu (D3).
8. Hodnotitel nejdřív odpoví sám, teprve potom porovnává; chybných pochval pak ubude z 72 % na 1 % (D5).
9. Původní data se nikdy nezahazují; vlastní výstupy se k nim jen přidávají (D11).
10. Systém se neučí proti hodnotiteli, který nezná správnou odpověď, a na vlastních výstupech bez vnější kontroly
    (slepé cesty D1 a D4).

### Organický růst (požadavek majitele, 1. 1. 2027; platí pro finální model, ne pro dnešní zkoušky)

Samozdokonalování nesmí skončit na velikosti, se kterou systém začal. **Když je paměť nebo síť plná, systém to musí
sám poznat a zvětšit se**, místo aby novým učením přemazával staré znalosti. Malý model, který se dál učí a přitom
zapomíná, je k ničemu. Růst má čtyři podoby: víc paměti faktů, víc výpočetního výkonu (další karta), širší síť,
hlubší síť. Výzkumník zůstává u řízení: systém růst navrhne a doloží měřením, člověk ho schvaluje.

| Co roste | Jak | Stav |
|---|---|---|
| Paměť faktů | přidá se místo; síť se nemění | plyne ze stavby: fakta jsou v paměti, ne ve vahách (prvek 2), takže nové znalosti staré nepřemazávají. Křivku přes velikost paměti měří série G4. |
| Síť do šířky a do hloubky | nové váhy se přidají tak, aby síť po zvětšení počítala totéž co před ním; staré váhy se zamknou | existuje (rešerše 1. 1. 2027). Síť, která během učení od nuly roste do šířky i hloubky, dojde ke stejné chybě jako síť učená rovnou ve velké podobě s o 5 až 30 % menším výpočtem; staré váhy se přitom učí dál (modely do 0,76 mld. vah; [učení po stupních](https://arxiv.org/abs/2203.06211)). Rozšíření hotového modelu s 1 mld. vah při zamčených starých vahách: staré schopnosti zůstanou ([SCALE](https://arxiv.org/abs/2511.03270), [Grow, Don't Overwrite](https://arxiv.org/abs/2603.08647)); srovnání s modelem, který měl cílovou velikost od začátku, tam chybí. Růst z 253 na 857 mil. vah: [2607.14571](https://arxiv.org/abs/2607.14571) (čteno jen shrnutí). |
| Kdy růst | signál „jsem plný“: nové učení začne stát staré znalosti, nebo se síť přestane umět učit | existuje v malém: sklon křivky chyby jako spouštěč růstu při učení od nuly (učení po stupních, do 0,76 mld. vah); dva signály plnosti a pauza po růstu ([NORACL](https://arxiv.org/abs/2604.27031), čteno jen shrnutí); skoky chyby ([LACE](https://arxiv.org/abs/2603.28611), malé umělé úlohy); [ztráta schopnosti učit se](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11338828/). Na jazykovém modelu s 1 mld. vah a víc žádná z nalezených prací spouštěč neověřila. |
| Výkon | další karta, síť rozložená na víc karet | technika existuje; rozhoduje a platí člověk |
| Stavba z menších dílů (návrh majitele, 1. 1. 2027) | systém jako schéma zapojení: menší místní sítě, každá se svou rychlou pamětí, propojené vrátky. Růst znamená přidat díl, ne přeučit celek. Zpětná vazba se nevrací celá: vrátí se jen část, které se kritika týká, a opravuje se jen ten díl. | nejblíž: směs odborníků s proměnným počtem odborníků (dokument 16, E3), výběr části sítě, paměť u dílu. Sedí na nový prvek 1 (jedna adresa vybere díl sítě i záznam v paměti). Rešerše k opravě jen kritizovaného dílu a k růstu po dílech se udělá před sérií. |

Co je tu nové a co zkoumáme (otázka 13 v kapitole 4, série G10; po sériích G1 až G9):

1. **Růst přidáním vnějšího prstence kolem zamčeného jádra** ve vnořené rodině ze série G7. Staré jádro zůstane beze
   změny, takže staré znalosti přemazat nejde, a dál slouží jako rychlá malá část pyramidy. Otázka: dorovná takto
   dorostlý model ten, který měl cílovou velikost od začátku? Autoři vnořené rodiny učili všechny části společně od
   nuly; přidání části k hotové zamčené menší nezkoušeli ([2608.09703](https://arxiv.org/abs/2608.09703)).
2. **Signál „jsem plný“ v systému s pamětí.** Fakta jdou do paměti, síť se plní jen dovednostmi a pravidly. Signál se
   bere z pevné sady starých znalostí měřené po každém doučení.
3. **Celá smyčka** plnit → poznat → zvětšit → pokračovat, proti modelu, který měl konečnou velikost hned, při
   stejném výpočtu. Pro učení od nuly bez zamykání je výsledek známý (úspora 5 až 30 % výpočtu, viz tabulka); nové
   je totéž se zamčeným jádrem, s pamětí a za provozu.

Rešerše doplněná 1. 1. 2027 večer (z vyhledávání a shrnutí prací; před sérií G10 se přečtou celé):

| Co | Co existuje | Co z toho bereme a co zůstává nové |
|---|---|---|
| Růst přidáním dílu, staré díly zamčené | Směs odborníků, do které se při novém druhu dat přidají noví odborníci; staří odborníci i jejich výběr se zamknou a noví se začnou z kopie starých. Na 19 úlohách lepší než jiné způsoby průběžného učení ([Lifelong-MoE](https://arxiv.org/abs/2305.12281)). Zvětšení šířky i hloubky, po kterém síť počítá totéž co před ním ([ELLE](https://arxiv.org/abs/2203.06311), [LOIRE](https://iclr.cc/virtual/2025/poster/30366)). | **Přebíráme jako způsob růstu.** Nové zůstává: růst vnějším prstencem kolem zamčeného jádra vnořené rodiny (bod 1 níže). |
| Kdy růst | Přidat kapacitu, jen když zlepšení přesáhne práh ([Self-Expanding Neural Networks](https://arxiv.org/abs/2307.04526), ne jazykové modely); přidat hlavu, když stávající hlavy část informace nezachytí ([INCRT](https://arxiv.org/abs/2604.01880)). Načasování růstu je málo prozkoumané. | Vzor spouštěče přebíráme. **Nové zůstává** ověření signálu „jsem plný“ u jazykového modelu od 1 mld. vah s pamětí (bod 2). |
| Stavba z menších dílů s paměťmi a vrátky (návrh majitele) | Hotový model rozdělený na řídkou společnou páteř a oborové vnější paměti, o kterých rozhodují naučená vrátka ([KOFF](https://arxiv.org/abs/2605.29075)); vnější paměť a malé díly přepínané vrátky na algoritmických úlohách, ne na jazyce ([Modular Neural Computer](https://arxiv.org/abs/2603.13323)). Ani jedno neroste přidáváním dílů. | Díly existují zvlášť. **Nové je spojení:** páteř + oborové paměti + vrátka + růst přidáním dílu. |
| Zpětná vazba jen do kritizované části (návrh majitele) | U systémů z více agentů: kritik určí, který díl za chybu může, a opraví se jen ten ([EvoTool](https://arxiv.org/abs/2603.04900) a příbuzné). Opravuje se ale text pokynů, ne váhy. | Princip přebíráme. **Nové:** kritika určí díl a doučí se jen jeho váhy (nebo jen jeho paměť); rešerše takovou práci nenašla. |

Pojistky růstu (navazují na seznam výše):

11. Systém si prostředky nebere sám. Růst navrhne a doloží měřením; novou kartu, paměť a změnu stavby schvaluje
    člověk.
12. Po každém růstu se změří sada starých znalostí. Když klesne, růst se vrátí (pojistka 7).
13. Staré váhy se při růstu zamykají, dokud měření neukáže, že jim doučení neškodí.

## 5b. Plán stavby: ověřené díly, které se rovnou staví (majitel, 1. 1. 2027)

Sem patří každý díl, který už někdo ověřil na skutečných modelech a který šetří (paměť, výpočet, počet vah,
cenu) při stejné nebo lepší kvalitě. Takový díl se neměří znovu, rovnou se zařadí do stavby. Kdykoli rešerše
najde další, zapíše se sem hned.

Rešerše 1. 1. 2027 prošla čtyři oblasti a vypsala přes 50 ověřených dílů: co přesně je změřeno, kým, na jak
velkém modelu a co je veřejně k dispozici. Celý výpis se zdroji je v
[dokumentu 16](docs/16-plan-stavby.md); písmeno a číslo v tabulce (A3, B1…) je řádek v něm. Čísla jsou tvrzení
autorů, pokud není psáno „zopakováno“.

### Hromada: vrstvy, které se skládají na sebe

| Vrstva | Co do ní patří | Co je ověřeno | Chce to učení? | Stav u nás |
|---|---|---|---|---|
| 1. Základní model | největší model, který se vejde, v hrubých vahách (B1, B2, B4); nejlépe směs odborníků, ze které se počítá jen část (B9, C1) | 4 bity drží asi 99 % kvality u modelů od 8 mld. vah (zopakováno čtyřmi skupinami): paměť 3,5 až 4×. Větší model v hrubých vahách překoná menší v přesných (čtyři práce a náš deník). Směs odborníků: výpočet 3 až 5×. **Po zhrubení krátké cílené doučení na chybách, které hrubý model sám dělá (332 příkladů, minuty): vrátí matematickou úvahu na úroveň přesného modelu (B17, přidáno 2. 1. 2027; ověřeno u 4 bitů).** | ne, váhy jsou hotové; po zhrubení minuty cíleného doučení (B17) | postavit v sérii G2 |
| 2. Obsluha | společné zpracování dotazů (C3), schovaný začátek zadání (C4), psaní napřed malým pomocníkem (C5), hrubší pracovní paměť (C9) | všechno beze ztráty kvality; 2 až 4× víc odpovědí za stejný čas, jednomu uživateli 1,2 až 2× rychleji (nezávislé měření) | ne | postavit v sérii G2 |
| 3. Znalosti v paměti místo ve vahách | paměť a vyhledávač (A2, A11); model hledá, jen když potřebuje (A8); nová fakta jdou do paměti, ne do vah (A6); nalezený text se zhustí (A7); **do paměti jdou i zákony: knihovna pravidel, kterou si model sbírá a ověřuje sám (A21, přidáno 2. 1. 2027: +10 až 30 bodů přesnosti u úloh na vztahy a počty, pravidla přenosná mezi modely)** | paměť zvedá u modelů 8 až 70 mld. vah i obecné zkoušky (o 10 až 33 %); model se 7 mld. vah s pamětí překoná ve faktech model s 13 mld. | paměť ne; A7 a A8 ano | paměť s adresou máme ze série G1; rozšířit v G2 |
| 4. Čtení paměti naučené | model doučený odpovídat z dodaného textu (A1, A3), věrně a s „nevím“ (A9), odolně proti chybnému záznamu (A10) | jádro s 1,7 mld. vah dorovná obecné modely 2 až 6× větší; model s 8 mld. vah dorovná velkou službu z roku 2024 | ano, nebo vzít hotové veřejné modely | hotové modely vzít v G2; vlastní doučení běží v G1 |
| 5. Přemýšlení jen tam, kde se vyplatí | konec přemýšlení, když se odpověď ustálí (C7); kontrolor u úloh, které jdou ověřit (C6, D4); přemýšlení předem (C8) | 1,7 až 3,7× méně psaných slov v mezích šumu; asi 5× méně výpočtu při odpovědi | C7 jde bez učení | po G2 |
| 6. Samozdokonalování | nejdřív měření a brána (D13, D3, D5); potom paměť zkušeností s pravděpodobností a ověřovatelem (D1, D6, D14); paměť postupů od silnějšího učitele (D2); nakonec noční převod do vah s pojistkami (D9, D10, D11) | paměť zkušeností: asi +8 bodů úspěšnosti bez změny vah; postupy od učitele zvednou slabší model o 4,5 až 18,8 bodu; noční doučení udrží 80 % sděleného | paměť ne; převod do vah ano | série G4; pojistky jsou v kapitole 5a |
| 7. Největší model na malém serveru | směs odborníků se 671 mld. vah: odborníci leží v obyčejné paměti počítače, zbytek na dvou herních kartách (C2) | 21,5 slova za sekundu v původní přesnosti, beze ztráty | ne | mimo první rozpočet (chce stroj s 1,15 TB paměti); ověřená cesta pro hotový systém |
| 8. Pyramida a hodnotitel učené se sítí (návrhy majitele v naučené podobě) | menší model jako část většího (E1, E2); směs odborníků s proměnným počtem odborníků (E3); hodnotitel učený společně s řešitelem, který při učení vidí správná řešení (E6) | vnořená rodina: uložených vah 1,6× méně a každá velikost do 0,5 bodu od modelu učeného zvlášť; vnoření + směs odborníků + 4 bity na 30 mld. vah: paměť 3,1× při 97,8 % přesnosti; model s 8 mld. vah a učeným hodnotitelem překoná na těžké vědě model asi 30× větší | ano (hotové veřejné váhy existují pro E1 a E2) | E1 se použije v sérii G7 (veřejné váhy); E6 v sérii G8 |

**Co ve stavbě není a proč** (ověřené slepé cesty, podrobně v dokumentu 16): přepínání mezi malým a velkým
modelem (kvalitu velkého neudrží), vypínání částí hotové sítě a přeskakování vrstev bez učení, prořezání vah
(jeho chyby se s hrubými vahami sčítají), doučování faktů do vah, opakované doučování na vlastních výstupech,
hodnotitel bez známé odpovědi jako učitel.

**Kolik to dává dohromady, poctivě.** Ověřené je dnes tohle: model třídy 27 až 35 mld. vah běží na jedné kartě
s 24 GB při asi 99 % kvality přesného modelu, a u směsi odborníků se z něj na každé slovo počítá asi desetina.
To je převzatý základ, ne náš výsledek. Jestli se zisky jednotlivých vrstev násobí, nezměřil nikdo: celou
hromadu na jednom modelu s jedním číslem kvality rešerše nenašla. Řádové zmenšení nad tento základ musí přinést
výzkum (kapitola 4).

**Jak se stavba zkouší (majitel, 1. 1. 2027).** Ověřené díly se nezkoušejí každý zvlášť. Postaví se celá hromada
naráz na skutečném modelu a změří se proti obyčejnému modelu (kvalita odpovědí, megabajty, rychlost). Potom se
vždy jeden díl vyjme a měří se znovu: tak je vidět, jestli se zisky násobí, nebo se díly perou. Teprve na tuhle
hromadu se přidávají naše nové prvky (kapitola 4), zase po jednom.

## 5c. Po první verzi: jak se bude učit finální model (majitel, 1. 1. 2027)

Až bude první silná verze (stavba z kapitoly 5b a nové prvky, které v sériích obstojí), postup je níže. Co přesně má
učicí program při tom dělat (rušená paměť, vrstvy jistoty, opravy, pořadí zhrubení vah, pojistky), je v
[předpisu učení](docs/17-predpis-uceni.md); doplňuje se po každé sérii.

1. **Základ se neučí od nuly.** Vezmou se veřejné váhy (pravidlo „ověřené přebíráme“) a doučí se s našimi díly: paměť
   ve vrstvách jistoty, hrubé váhy, pyramida. Učení velkého modelu od nuly stojí desítky dní na nejdražších kartách
   (vnořená rodina 0,5 / 1,5 / 3 mld. vah: podle autorů asi 52 dní jedné karty B200 na dvě rodiny) a pro první verzi
   není potřeba.
2. **Základní doučení** udělá výzkumník na pronajatých kartách (série G3 a G6).
3. **Učitel.** Větší model odpovídá na otázky z provozu; jeho odpovědi plní paměť a opravují malý model (kolik to dá,
   měří série G4). Učitel přes placené API má háček: podmínky Gemini API ve verzích z února až října 2025 zakazují
   používat službu k vývoji modelů, které jí konkurují
   ([znění z října 2025](https://ai.google.dev/gemini-api/terms-archive/terms_10_07_25)). Před tímto krokem se ověří
   aktuální znění. Bez háčku je učitel s otevřenými vahami (velký Qwen, licence Apache 2.0).
4. **Hodnotitel** učený spolu s řešitelem (série G8) a zapisovatel do nejjistější vrstvy paměti.
5. **Provoz:** samozdokonalování a organický růst podle kapitoly 5a. Výzkum běží dál; každý nový díl, který obstojí,
   se přidá do stavby.

## 5d. Co má hotový model umět: zásobník myšlenek majitele

Není na pořadu dne; sem se zapisuje každá myšlenka o tom, co má hotový model umět a jak se má učit, aby se při
stavbě a učení žádná neztratila. Co se z pokusů ukáže jako pokyn pro učení, jde do
[předpisu učení](docs/17-predpis-uceni.md).

| Co má model umět | Kde je to v plánu | Stav |
|---|---|---|
| zlepšovat se sám provozem | kapitola 5a | část změřena (paměť roste z dodaných oprav: 48 → 94 % správně) |
| růst, když je plný: víc paměti, další karta, širší nebo hlubší síť | kapitola 5a, otázka 13 | série G10 navržena |
| vědět, co neví, a říct „nevím“ | otázka 4; předpis U1 až U5 | změřeno v umělém světě a na skutečných otázkách |
| při nejistotě si nejdřív dohledat, potom se zeptat staršího bráchy, až nakonec „nevím“; z odpovědi se poučit | otázka 14; série G7b, G4, G4t | kusy změřené; celek navržen |
| pracovat se 4 až 10 miliony kousků textu přes paměť, která se sama rozvíjí | otázka 15 | rešerše běží |
| sloužit jednotkám uživatelů, ale tisícům agentů naráz se společnou pamětí | kapitola 1 (cílový provoz) | návrh |
| sám si brát a vracet pronajaté karty podle úlohy, se stropy od majitele | kapitola 1 | návrh |
| lehké vyřídit malou částí sítě, těžké celkem | otázka 10; série G7 | změřeno: úspora 1,3× až 1,8×, strop 3,9× |
| **hypotéza majitele (1. 1. 2027):** pyramida šetří tím víc, čím větší je model a čím širší je záběr témat | díry E-4, E-5 (poměr velikostí 10 a víc), E-3 | výpočet: při části 100× menší a dnešních 38 % vyřízených otázek je úspora 1,6×, při 88 % (tolik jich podle série G7 stačí, 86 až 90 % v každé ze šesti sad) 7,7×; platí tedy jen s dobrým rozhodnutím o předání. Pyramida podle obtížnosti a zároveň podle tématu se nenašla změřená; ověření na větší rodině po sérii G7b |
| **pyramidu se model musí naučit** (majitel, 1. 1. 2027 večer): z cizích záznamů se dá spočítat jen strop, ne to, co dá učení | naše měření: strop 7,6× až 11× u vrcholu 110 mld. vah, vybraná dvojice neučených modelů dává 1,5×, vložená rodina podle odhadu 2,0×, všech šest pater zvlášť je dražších než vrchol (0,92×) (deník 15, kap. 14); rešerše učených podob běží | pokus s učením: patra jedné vložené sítě se od začátku učí „vím / nevím“ (jako U2) a předání; měří se, kolik stropu vytěží proti prostému prahu. Meze se zapíšou po rešerši, před prvním během |
| **pyramida po oborech, bez stropu na počet dílů, a roste** (majitel, 1. 1. 2027 večer): otázka nemusí jít až nahoru a nemusí jít do šířky; počítají jen obory, které potřebuje (na velikost cihly matematika a stavba, ne biologie). **Počet dílů není omezený:** začne se třeba dvěma a podle úkolu se přibírá, u složitého úkolu klidně 80 % všech buněk, u lehkého jedna; omezit to na dva směry by bralo informace pro složité úkoly. Spodní patra se doučují po oborech a přibývají, takže tvar se mění (diamant) | ověřené jinde: směs odborníků počítá asi desetinu sítě (B9, C1); jeden model zvládne proměnný počet odborníků (E3: do 0,6 bodu od modelů učených na pevný počet); noví odborníci se přidávají při zamčených starých (Lifelong-MoE, kap. 5a). Naše: prahy zvlášť pro čtyři skupiny oborů u neučených modelů přidají jen 2 % (deník 15, kap. 14), samotná znalost oboru u prahu tedy nestačí. Nenašlo se změřené: patra podle obtížnosti spojená s díly podle oboru; přibírání dílů řízené naučeným „vím / nevím“ (rešerše k učené pyramidě, díry 4 až 7) | pokus s učenou pyramidou: síť začne úzce a přibírá díly (obory i patra), dokud si není jistá; měří se, kolik dílů úkol rozsvítí, při kvalitě celku; přidání nového oborového dílu při zamčených starých. Meze před prvním během |
| rozumět jistotě záznamu v procentech a počítat s ní správně: co je potřeba zároveň, se násobí; co se vylučuje, se sčítá (majitel, 1. 1. 2027) | předpis U26, U27 | **řetěz změřen (G18, čtvrtá vlna, 2. 1. 2027): síť i na 1 bit hlásí jistotu do 2 bodů od skutečnosti, i u kombinací mimo učení; předběžně.** Souhlas a odpor dvou zdrojů: pátá vlna běží. Chybný ověřovatel: navazuje na sérii G1 |
| když neví, zeptat se jiného modelu přes API, odpověď si uložit a doučit se z ní; kolo se opakuje, dokud to není dobré (majitel, 1. 1. 2027) | otázka 14; předpis U25, U7, U10; série G7b, G4t | kusy změřené; celek navržen |
| hlídat skutečnou spotřebu paměti a výkonu, ne jen počet vah (majitel, 1. 1. 2027) | předpis U28 | každý nový běh zapisuje paměť karty, paměť počítače, velikost a rychlost |
| mít váhy jako adresy do jedné tabulky čísel (šachovnice) | série G3a (deník 15, kap. 11); díra B-7 | změřeno v jednom losování (2. 1. 2027): jedna společná tabulka pro celou síť stačí a soubor je o 18 až 30 % menší (mez K5 vyšla); podoba s jedním políčkem megabajty proti přesné síti nešetří; rozhoduje váha jako součet políček (G3b, běží) |
| skládat se z menších sítí a pamětí propojených jako schéma; vracet jen část, které se týká kritika | kapitola 5a (růst po dílech) | myšlenka, zatím bez pokusu |
| učit se od učitele přes API a od hodnotitelů | kapitola 5c, série G4, G8 | část změřena; podmínky služby se ověří předem |
| **váha jako součet několika políček tabulky; počet sčítaných políček (2, 6, 20) je klíčová osa škálování** (majitel, 1. 1. 2027 večer) | série G3b (deník 15, kap. 11); díra B-8; předpis U32 | **série skončila 2. 1. 2027 v 03:58 UTC** (jedno losování, neustáleno, čeká na oponenta): součet políček učený od prvního kroku neškáluje (2 / 4 / 6 / 8 políček: 22,0 / 34,9 / 32,1 / 11,3 %) a je hluboko pod známým postupem „doučit, převést, doučit“ (90,6 % při 4 bitech). **Do stavby jde součet políček jako převod hotové sítě** (převzato, B14), ne jako učení od prvního kroku |
| **pyramida roste organicky podle zaplnění** (majitel, 1. 1. 2027 večer): díl, jehož kombinace jsou z 80 % plné, si vyžádá nový díl. Když jsou plné dva sousední díly, vznikne mezi nimi díl do strany (oddělí se obor). Když je plný jen jeden, vzniknou pod ním jeden až dva díly, stejně velké jako on. | série G14; díra E-15; převzaté E20, E21; předpis U33. Měřidlo zaplnění (kolik políček a kombinací tabulky síť používá) zapisuje každý nový běh se šachovnicí. | pravidlo zapsáno; pokus po G13 |
| **pyramida platí pro váhy i pro paměť, se stejným pravidlem buněk a růstu** (majitel, 1. 1. 2027 večer); stará zkouška pyramidy na paměti byla bez učení, takže naučenou podobu nezavírá | série G15; díra E-16; převzaté E22 (dělení plné buňky paměti, stromová paměť); předpis U34; oprava v tabulce slepých cest (kap. 7) | návrh zapsán (deník 15, kap. 17) |
| **šachovnice uvnitř každé cihly pyramidy** (majitel, 1. 1. 2027 večer): váhy dílů jako součet políček jedné společné tabulky, naučené; roste to stejně pro váhy i paměť | série G16; díra E-17; převzaté E23; předpis U35. Zaplnění tabulky je přímo měřidlo pro růst; nový díl se společnou tabulkou stojí jen adresy. Upřesnění majitele: i když šachovnice sama megabajty nešetří, může mít přínos až v pyramidě (víc dílů za stejné megabajty); G16 se proto pouští, pokud šachovnice není zřetelně horší než přesná síť | návrh zapsán (deník 15, kap. 17); po G3b, G13 a G14 |
| **váha s více hodnotami podle dotazu (sady) a koeficient směru** (původní myšlenka majitele, připomenutá 1. 1. 2027 večer): každá váha má víc hodnot a druh dotazu, třeba z první vrstvy, určí, která platí; nebo má váha jednu hodnotu a dotaz k ní přidá koeficient. Vše naučené | série G17 (deník 15, kap. 18); díra E-18; převzaté E24; předpis U36. Kdysi zkoušeno jen na maličkých sítích učených minuty (R01–R09); slepá cesta opravena na tu konfiguraci. Úplné sady jsou směs odborníků (už ve stavbě); nové je koeficient směru vybíraný dotazem a sady jako adresy do jedné tabulky. **Doplnění (1. 1. 2027, 23:00 UTC):** hodnoty mohou jít z paměti: která oblast paměti se rozsvítí, tak se váhy nastaví (díra E-19); majitel: „určitě to ověř“ | první vlna připravená, jde na kartu před G14 |
| **každý výsledek se hned zaplánuje do modelu a do učení** (majitel, 1. 1. 2027 večer): výsledek, který se nepoužije, je k ničemu | pravidlo 14 (kapitola 2); tabulka F v revizi níže; předpis učení; stránka se schématem | platí od 1. 1. 2027 večer |

## 6. Co je změřeno

> **Stav k 2. 1. 2027, 08:02 UTC (po konsolidaci).** Hotové a v balíčcích pro oponenta (části 3 až 5): G13, G1c,
> G4t, G3a, G3b, G1d, G19, G12 (první losování), G18 vlny 1 až 4 a mez Z5. Dobíhá: G17 (do 08:27), G19t (první
> vlna asi 08:25, druhá vlna do 11:00), G18 pátá vlna (procesor). Připraveno a čeká na kredit: G20, G12b.
> Seznamy níže, předpis učení (`docs/17-predpis-uceni.md`) a stránka se schématem se při běžících pokusech
> procházejí každou půlhodinu; zadání (kap. 0 až 2) se čte každou hodinu (pravidlo 15).

Měření na hotových veřejných modelech jsou v [docs/14-adn-r-stavba-denik.md](docs/14-adn-r-stavba-denik.md)
(opraveno po nezávislé oponentuře). Pokusy s novými prvky jsou
v [docs/15-adn-r-vyzkumna-vetev.md](docs/15-adn-r-vyzkumna-vetev.md). Stránka s grafy:
[docs/adn-r-stavba.html](docs/adn-r-stavba.html).

### Konsolidace 2. 1. 2027 ráno: kde jsme (na žádost majitele; stav 08:14 UTC)

Jeden seznam, který se zužuje. Každá věc je právě v jednom koši. Úplné znění s čísly, konfiguracemi, myšlenkami
majitele jednu po druhé a soupisem všech sérií: **[docs/18-soupis-pokusu-a-rozhodnuti.md](docs/18-soupis-pokusu-a-rozhodnuti.md)**
(tento oddíl je jeho krátká podoba; oba se tvoří z jednoho seznamu).

| Koš | Počet | Co to znamená |
|---|---|---|
| **Rozhodnuto: jde do modelu** | **20** | 10 dílů převzatých beze změny, 10 s naším měřením (z nich 6 prošlo oponentem, 1 zčásti, 3 čeká) |
| **Zavřeno: slepé cesty** | **25** | vždy jen v podobě, ve které se měřilo |
| **Rozhoduje se: běží pokus** | **3** | každá má jednu mez a čas, kdy padne |
| Nehotovo: připraveno, čeká | 5 | program a meze hotové |
| Nehotovo: jen návrh | 7 | bez programu |

**Kam trychtýř ústí:** velký model se staví jako **hrubý čtenář s pamětí**: převzatý velký model v hrubých vahách
se směsí odborníků, který fakta, pravidla i postupy čte z paměti se třemi vrstvami a procenty jistoty, učí se
s pamětí před sebou a ví, kdy neví.

**Váha výsledků (majitel, 2. 1. 2027):** nejvíc váží převzaté díly a naše výsledky po oponentuře (posudky
z 1. 1. 2027 jsou zapracované); naše výsledky před oponentem platí předběžně. Sloupec „oponent“ to říká u každé věci.

**Kde je to na skutečném modelu:** znalosti vychází (Qwen s 1,5 mld. vah, pamětí a hrubými vahami 31,3 % proti
neupravenému se 7 mld. vah 27,8 %); počty a úvaha zatím ne (hrubý model 73,0 % proti 79,6 %; rozhoduje druhá vlna
G19t); celek neměřen (G20, čeká na kredit). Řádová úspora na skutečném modelu prokázaná není.

**Rozhodnuto: jde do modelu**

| č. | Díl | Odkud | Oponent |
|---|---|---|---|
| R1 | Hotový velký model ve 4 bitech na váhu | převzato | – |
| R2 | Směs odborníků: otázka rozsvítí jen část sítě | převzato | – |
| R3 | Obsluha: víc dotazů naráz, schovaný začátek zadání, psaní napřed | převzato | – |
| R4 | Fakta leží v paměti s vyhledávačem, ne ve vahách | převzato, naše potvrzení | ano (G1 v části 2; G2 zčásti) |
| R5 | Model se učí paměť číst (a říct „nevím“) | převzato, naše potvrzení | ano (část 2) |
| R6 | Při učení se paměť občas ruší: síť pak ví, kdy neví | naše | ano, opraveno podle posudku (části 1 a 2) |
| R7 | Tři vrstvy jistoty u záznamu, zamčená vrstva ověřených konstant (nápad majitele) | naše | ano (část 2) |
| R8 | Jistota záznamu roste z oprav, ne z verdiktů; strop 97 % (nápad majitele) | naše | ano, opraveno podle posudku (části 1 a 2) |
| R9 | Jistota v procentech u odpovědi: řetěz kroků i dva svědci (nápad majitele) | naše | ne (balíčky částí 4 a 5) |
| R10 | Pravidla (zákony) a postupy leží v paměti vedle faktů (nápad majitele: druhá vrstva paměti) | princip převzato (knihovna pravidel); naše je měření megabajtů | ne (balíčky částí 4 a 5) |
| R11 | Postupy se píší s mezikroky | převzato, naše potvrzení | ne (balíček části 4) |
| R12 | Úvaha přes víc faktů: fakta do zadání z paměti, ne z vah | převzato | – |
| R13 | Model se třemi hodnotami váhy jako čtenář paměti (šachovnice v převzaté podobě) | převzato, naše měření s pamětí | zčásti (G2 ano, G19 ne) |
| R14 | Po zhrubení krátké cílené doučení; přídavek se vloží do hrubých vah | převzato | – |
| R15 | Hrubý model se ladí na vlastních úvahách přesné podoby; po ladění odměnou kolo prostého ladění | převzato | – |
| R16 | Vnořená rodina velikostí učená společně (pyramida podle velikosti v převzaté podobě) | převzato | – |
| R17 | Paměť odpovědí většího modelu s bránou („starší brácha“, nápad majitele) | naše + převzaté kusy | ano (část 2) |
| R18 | Pojistky samozdokonalování: kontrolní sada starých znalostí, návrat ke staré verzi | převzato | – |
| R19 | Paměť vlastních vyřešených úloh čtená u otázky | převzato | – |
| R20 | Jistota učená ze zpětné vazby a spolehlivost zdrojů | převzato | – |

**Zavřeno: slepé cesty** (konfigurace a „co zavřené není“ v dokumentu 18 a v kapitole 7)

| č. | Co | Výsledek | Oponent |
|---|---|---|---|
| Z1 | Výběr neuronů přidaný na hotovou síť | pět způsobů výběru selhalo | ano (oponentura deníku 14) |
| Z2 | Dva hotové modely vedle sebe („dvě hemisféry“ jako dvě sítě) | chybují na stejných otázkách; druhý přidá nejvýš 1,6 bodu | ano (oponentura deníku 14) |
| Z3 | Pyramida podle velikosti složená z hotových modelů, i s doučeným „vím / nevím“ (G7, G13, deník 14) | úspora 1,35× až 1,5×; s doučeným znamením 1,40×; strop 7× až 11×; víc pater škodí | zčásti (G7 a cizí záznamy ano a opraveno; výsledek G13 ne) |
| Z4 | Pevná skupina vah pro každý obor určená dodatečně | nefunguje | ano (oponentura deníku 14) |
| Z5 | Text z paměti vložený před otázku s výběrem možností | škodí, −3,9 a −4,7 bodu | ano (oponentura deníku 14) |
| Z6 | Třídění zpráv jako důkaz úspory | počítání slov bez sítě třídí stejně dobře | ano (titulek po posudku stažen) |
| Z7 | Paměť textu jako náhrada většího modelu při psaní | u nového textu 1,4 až 4 % | ano (titulek po posudku stažen) |
| Z8 | Smyčka „návrh se přijme, když ho paměť obsahuje“ | 19,5 % proti 23,0 % u prosté kontroly | ne |
| Z9 | Paměť sama místo sítě (tabulky četností; kola R11 až R16) | pod nejmenším jazykovým modelem | ano (naše oponentura kol Codexu) |
| Z10 | Směrování, přepojování spojů, dvojí průchod (kola R01 až R09) | čtyřikrát nula | ano (naše oponentura kol Codexu) |
| Z11 | Ručně psané interprety (R17, R18) a původní návrh ADN verze 0 | nic o jazykových modelech neříkají; verze 0 nikdy netrénována | ano (naše oponentura kol Codexu) |
| Z12 | Paměť plněná provozem jako náhrada většího modelu, bez učení i s naučeným čtením (G4, G4t) | celek 2,4 bodu pod větším modelem; čtenář s pamětí 15,0 a 30,7 %, větší model 27,8 a 53,6 % | zčásti (G4 ano; výsledek G4t ne) |
| Z13 | Předání výš podle toho, jestli odpověď potvrdí paměť podobných otázek | třídí na 0,57 až 0,58 (mez 0,80) | ne (balíček části 3) |
| Z14 | Šachovnice s jedním políčkem na skupinu vah, učená se sítí od začátku (G3a) | při stejných megabajtech +2,3 bodu (mez 15) | zčásti (průběžný stav ano; konečný ne) |
| Z15 | Šachovnice jako součet 2 až 20 políček, učená od začátku nebo zapnutá v půli učení (G3b) | 2 / 4 / 6 / 8 políček odvodí 22,0 / 34,9 / 32,1 / 11,3 %; neškáluje | zčásti (návrh a meze ano; výsledek ne) |
| Z16 | Paměť faktů jako cesta k hrubým vahám beze ztráty, když pravidla leží ve vahách (G12) | ztráta 12,2 / 59,5 / 76,5 bodu při 4 / 2 / 1 bitu | zčásti (návrh je od oponenta; výsledek ne) |
| Z17 | Tvrzení „fakta ve vahách trvale vytlačí odvozování“ (G1c, G1d) | síť bez paměti se odvozovat naučí, jen aspoň 2× pomaleji a nespolehlivě | zčásti (G1c ano; výsledek G1d ne) |
| Z18 | Zákon jako postup s odpovědí naráz, bez mezikroků (G18, 3. vlna) | úroveň hádání (6,7 a 6,5 %) | ne |
| Z19 | Paměť řešených úloh jen přiložená hrubému modelu, bez učení (G19) | 73,0 → 68,2 %; u 4 mld. vah 84,2 → 85,6 % | ne |
| Z20 | Doučení hrubého modelu na krátkých vzorových řešeních datové sady (G19t, 1. vlna) | počty 73,0 → 61,2 % (bez paměti); rameno s pamětí po prvním kole 57,0 % (druhé kolo dobíhá) | ne |
| Z21 | Koeficient směru a sady hodnot vybírané dotazem (G17; původní myšlenka majitele) | při stejných megabajtech nic: síť s koeficientem 95,3 % při 0,1845 MB, běžná síť 95,4 % při 0,1614 MB (průběžně; konečný verdikt S1 až S7 po 08:40) | ne |
| Z22 | Šachovnice učená od začátku uvnitř dílů pyramidy (G16 v plánované podobě) | odpadá: G3a a G3b žádnou podobu nevybraly | zčásti (návrh ano) |
| Z23 | Vrstvy jistoty jako zdroj přesnosti (G1, mez G1) | správných odpovědí při nejvýš 3 % chyb jen o 1,2 bodu víc | ano (část 2) |
| Z24 | Růst paměti jen z verdiktů „dobře / špatně“ bez oprav | skoro nic | ano (části 1 a 2) |
| Z25 | Doučování faktů do vah | 50 až 59 % proti 87,5 % u dohledání | – |

**Rozhoduje se**

| č. | Co | Stav | Co rozhodne | Kdy |
|---|---|---|---|---|
| O1 | Hrubý skutečný model čte z paměti vlastní ověřená řešení (G19t, 2. vlna) | první vlna (vzorová řešení sady) uškodila; druhá vlna startuje asi v 08:30 | mez W2: hrubý model (492 MB) aspoň 78,6 % na slovních úlohách proti 79,6 % přesného (3 441 MB) | dnes asi v 11:00 |
| O2 | Jistota ze dvou svědků u sítě na 1 bit (G18, 5. vlna, prodloužené učení) | po 4 milionech otázek odpovídá správně (99,7 %), ale druhého svědka čte slabě: jistota 9,7 bodu od skutečnosti (mez 9), při souhlasu svědků ji zvedne o 5,8 bodu místo 27,1. Křivka ještě klesala (13,8 → 9,7 bodu), proto podle předem zapsaného pravidla jedno prodloužení na 16 milionů otázek | meze K0 až K5 | dnes odpoledne (asi 5 hodin na procesoru) |
| O3 | Nastavení vah podle buňky paměti (G17, podoba „c“) | průběžně +2 až +3 body při stejných megabajtech (80,0 % proti asi 76,8 %; 98,1 % proti asi 96,1 %) | mez S4: aspoň +10 bodů nad běžnou sítí stejné velikosti | dnes po 08:40 |

**Nehotovo**

| č. | Pokus | Stav |
|---|---|---|
| N1 | G20: první hromada dílů na skutečném modelu | program i skript hotové, zkouška v malém prošla; asi 3 USD |
| N2 | G12b: jazykový model na skutečném textu, paměť × hrubé váhy | hotové; menší velikost asi 1,5 USD, celá první vlna 6 až 9 USD |
| N3 | G14: pyramida po oborech, která roste podle zaplnění (podoba, jak ji majitel myslel) | kód a meze hotové; pět losování; čeká na kredit |
| N4 | G19t: přesné dvojče se stejným doučením (mez T3) | běží jako poslední krok druhé vlny, když zbude čas |
| N5 | G7b: žebřík dohledat → zeptat se → „nevím“ | skript napsaný; před kartou zkouška v malém |
| P1 | G15: pyramida paměti v naučené podobě | paměť v buňkách pod adresou, plná buňka se dělí |
| P2 | G5: jedna adresa pro síť i paměť | po výsledku G14 |
| P3 | G8: řešitel s malým učeným hodnotitelem | proti jednomu většímu modelu při stejném výpočtu |
| P4 | G9: dvojče učené na chybách prvního | odloženo za G8 |
| P5 | G10: organický růst sítě (nový prstenec kolem zamčeného jádra) | před tím rešerše; měřidlo zaplnění je změřené (G3b) |
| P6 | G11: kontext 4 až 10 milionů kousků textu | návrh |
| P7 | G6: celek, všechny díly naráz; potom vždy jeden vyjmout | G20 je jeho první malá podoba |

Nedoměřené zbytky: G2: největší hrubý model (meze M1, M2, M4, M5) se nestáhl, došel disk. G1: jeden krok u modelu se 7 mld. vah. G1b: čtyři kroky u dvou veřejných modelů. G12: druhé losování je neúplné. G18 na procesoru: další běhy ve frontě (hledání zákona mezi podobnými, nejmenší čtenář, 2 bity, delší učení). Oponent: balíčky částí 3 a 4 jsou předané, posudek zatím nepřišel; část 5 (souhrn noci) se předává dnes.

**Co dál, v tomto pořadí:** (1) druhá vlna G19t doběhne dnes; (2) G20, první hromada na skutečném modelu (dá první
číslo k metě „náš Qwen 2× až 3× lepší než standardní“); (3) G14, pyramida po oborech v podobě, jak ji majitel myslel;
(4) G12b, skutečný text; (5) žebřík G7b. Ostatní návrhy čekají, až (2) a (3) řeknou, kam dál.

### Revize 1. 1. 2027 večer: co jde do modelu (na žádost majitele, po první oponentuře)

**A. Jisté, převzaté ze světa. Staví se rovnou** (kapitola 5b, vrstvy 1 až 8; čísla jsou ověřená jinými):

| Díl | Co dává |
|---|---|
| hotový velký model ve 4 bitech na váhu | paměť 3,5 až 4× menší při asi 99 % kvality |
| směs odborníků (počítá se jen část sítě) | výpočet 3 až 5× menší |
| obsluha: společné zpracování dotazů, schovaný začátek zadání, psaní napřed | 2 až 4× víc odpovědí za stejný čas beze ztráty |
| znalosti v paměti s vyhledávačem; nová fakta do paměti, ne do vah | dohledání 87,5 % správně proti 50 až 59 % po doučení do vah |
| model učený číst dodané záznamy, říct „nevím“ a poznat záznam, který se nehodí | malý model dorovná 2 až 6× větší |
| paměť zkušeností a postupů od silnějšího učitele; převod do vah jen s pojistkami | +4,5 až +18,8 bodu bez změny vah |
| menší model jako vložená část většího, učené společně | každá velikost do 0,5 bodu od modelu učeného zvlášť |
| po zhrubení vah krátké cílené doučení na chybách hrubého modelu (přidáno 2. 1. 2027, B17) | vrátí matematickou úvahu 4bitového modelu na úroveň přesného (332 příkladů, minuty) |
| doučený přídavek se po doučení vloží do hrubých vah beze ztráty (přidáno 2. 1. 2027, B18) | žádné megabajty ani výpočet navíc po doučení; zkoušeno na Llamě 3 a Qwenu 2.5 |
| převod hotového přesného Qwenu na tři hodnoty váhy doučením pro úlohu (přidáno 2. 1. 2027, B19) | srovnatelný s přesným modelem, až 10× méně paměti, 2,65× rychlejší na procesoru; jen pro konkrétní úlohy |
| knihovna pravidel v paměti, kterou si systém sbírá a ověřuje sám (přidáno 2. 1. 2027, A21) | +10 až 30 bodů u úloh na vztahy a počty; pravidla přenosná mezi modely |
| fakta, přes která vede úvaha ve více krocích, se podávají z paměti do zadání, ne z vah (přidáno 2. 1. 2027, A22) | úvaha přes dvě fakta z vah bez psaných mezikroků selhává (úroveň hádání), ze zadání funguje; naše sítě: 17 ze 17 s fakty ve vahách u hádání |

**B. Naše měření, která vyšla. Jdou do předpisu učení** (předběžně; oponent je prošel v části 1 a 2, jeho výhrady z části 2 jsou u řádků a v deníku 15, kap. 19):

| Co | Číslo | Pokyn | Oponent |
|---|---|---|---|
| síť se učí s pamětí před sebou | umělý svět 80 % proti 32 až 37 % bez paměti; svět pravidel 94 až 100 % proti 6 až 19 %; Qwen2.5 se 3 mld. vah 31,6 → 57 až 58 % | U1 | drží |
| při učení se paměť občas záměrně ruší: síť pak ví, kdy neví | chyb mezi odpověďmi 2,5 % místo 4,6 %; jistota sedí do 4,8 bodu místo 11 až 14. Doměřeno na třech pořadích učení při stejném podílu zodpovězených otázek: při 60 až 75 % zodpovězených 0,7 až 2,0 % chyb proti 1,7 až 2,9 %; od 85 % výš bez rozdílu | U2 | drží tam, kde síť smí část otázek odmítnout |
| vrstvy jistoty u záznamu | ověřenému záznamu model uvěří v 93 % případů (kontrola 45 %); vlastní znalost proti mylné domněnce udrží v 81 % (kontrola 60 %). Správných odpovědí při hlídaných chybách nepřibylo (30,7 proti 29,5 %): pojistka důvěry, ne zdroj přesnosti | U4, U26 | série G1 hotová: meze G2 až G5 ano, G1 ne |
| paměť roste z dodaných oprav, ne z pouhých verdiktů | 48 → 94 % s opravami, 48 → 65 % jen s verdikty. Na třech pořadích učení: 56 → 96 % s opravami, bez oprav beze změny | U7 | drží, doměřeno |
| strop jistoty 97 % | po změně světa mylných záznamů 2,7 % místo 10,4 %. Na třech pořadích: mylných „pravděpodobných“ záznamů 4× až 15× méně (2,8 proti 10,7 %; s opravami 0,2 proti 1,7 %); správných odpovědí sám nepřidá | U6 | drží, doměřeno |
| síť není hlídač paměti; chybné záznamy třídí paměť a zapisovatel | mylné domněnce síť uvěří vždy | U5 | drží |
| paměť nenahradí příliš malou síť | šířka 24: 34 %; šířka 64: 94 až 97 % | U15 | drží |
| model učený s fakty v paměti se skládání faktů učí rychleji a u delších řetězů končí výš (dva veřejné modely s 382 mil. vah) | tři kroky: 57,6 proti 45,0 % během učení; čtyři kroky: 73,9 proti 62,4 % i na konci učení; náskok roste s délkou řetězu (2 / 3 / 4 kroky: 0 / +6 / +11 bodů), ve všech pěti opakováních | U1 | čeká na oponenta (část 2) |
| čím víc faktů síť drží ve vahách, tím hůř se při stejném rozpočtu učení naučí odvozovat (série G1c, šířka 64, tři losování) | síť bez paměti při 2 000 / 5 000 / 10 000 věcech odvodí 96 až 99 / 48 až 59 / 12 až 19 %, i když fakta zná na 99,8 až 100 %; síť s pamětí 99,3 až 99,9 % při 20 000 i 60 000 věcech | U1, U15 | **opraveno po G1d (05:54, dvě losování celá): platí jen při stejném rozpočtu učení, trvalá mez místa se nepotvrdila.** Síť bez paměti s 10 000 fakty došla po 192 mil. otázek na 90,4 % a 27,3 % a roste (s pamětí 99,9 a 99,8 % po 96 mil.); hlavní mez D1 nesplněna. Paměť tu dává rychlost a spolehlivost učení (aspoň 2×), megabajty ne; ty stojí na G12 a G18 |
| hrubé váhy s pamětí drží znalosti, ale počty a úvaha padají (dvě velikosti veřejných modelů, nic naše) | soubor 7,5× menší: znalosti s pamětí 42,9 proti 43,4 % (1,7 mld. vah) a 46,5 proti 47,7 % (4 mld.); slovní úlohy 73,0 proti 79,6 % a 84,2 proti 91,2 %. Hrubý model se 4 mld. vah (1,07 GB) je ve všem nad přesným s 1,7 mld. (3,4 GB) | U12 | série G2 hotová (8 modelů z 9; největší hrubý model se pouští znovu) |
| pyramida se třemi úrovněmi a prostým prahem | výpočet 1,8× menší při ztrátě 0,65 bodu | U18, U24 | opraveno po oponentuře |
| paměť odpovědí většího modelu zvedá malý, ale větší model nenahradí | oba proudy otázek, neupravené modely; hlavní student (hrubý, 4 mld. vah): otázky z vyhledávače 13,2 → 19,6 % (větší model sám 27,8 %), kvízové otázky 24,6 → 41,8 % (větší 53,6 %). Růst je z dodaných odpovědí, ne z verdiktů (+6,3 proti +0,9; +17,2 proti +5,0). Bezpečně si student vezme jen část provozu a jen s potvrzenými záznamy (kvíz: 26,2 % otázek beze ztráty) | U7, U19, U31 | série G4 hotová na obou proudech: S2 a S4 ano, S1, S3, S5 ne |

**C. Do modelu nejde** (zavřeno v uvedené podobě, kapitola 7): cokoli přidané na hotový model bez učení (tabulka
hodnot, výběr neuronů, text vložený do zkoušky s možnostmi); naučená hlavička pro předání (prostý práh je stejně
dobrý nebo lepší); přepínání mezi samostatnými modely (nejvýš 31,7 % úspory); doučování faktů do vah; růst jen z
verdiktů; dvě stejné sítě vedle sebe; paměť otázek a odpovědí u hotových modelů jako náhrada většího modelu
(zvedá, nenahradí; učený tvar v sérii G4t říká totéž); **pyramida podle velikosti složená z hotových modelů, se znamením „vím / nevím“ doučeným dodatečně** (G13: 1,40× proti 1,35× při stropu 7× až 8×, víc pater škodí; zavřená je jen tato podoba: hotové modely Qwen1.5 s 0,5 až 14 mld. vah, otázky s výběrem ze čtyř možností, jeden práh pro všechny obory); **šachovnice s jednou položkou tabulky na skupinu vah jako kandidát na velký přínos** (zavřená je jen měřená
konfigurace: tabulka 256 položek, 2 bity na váhu, šířka 96, 32 milionů otázek, jedno losování; při stejných
megabajtech +2,3 bodu proti přesné síti, mez byla 15; známé tři hodnoty váhy jsou na megabajt lepší); **váha jako
součet 2 až 20 políček tabulky učená se sítí od prvního kroku nebo zapnutá v polovině učení** (G3b, 2. 1. 2027:
22 / 35 / 32 / 11 % proti 91 % u známého postupu „doučit, převést, doučit“; šířka 96, jedno losování, neustáleno;
do stavby jde součet políček jen jako převod hotové sítě, kap. 7).

**Znovu otevřeno (1. 1. 2027 večer):** pyramida na paměti. Zavřená byla zkouškou bez učené sítě (kola R12 až
R16); naučenou podobu měří série G15. A váha s více hodnotami podle dotazu s koeficientem směru: zavřená byla
na sítích do 5 milionů vah učených minuty (kola R01 až R09); podobu učenou do hloubky měří série G17.

**D. Nerozhodnuto. Rozhodne pokus:**

| Otázka | Proč na ní záleží | Kdo rozhodne |
|---|---|---|
| Uvolní paměť síti místo na uvažování? | hlavní sázka: malé jádro s pamětí místo velké sítě | série G1c (**celá: tři losování, 114 běhů, 2. 1. 2027 01:51 UTC**) a G1d (běží od 01:15, meze D0 až D5). Při stejném rozpočtu učení ano (viz B). Čtyřikrát větší síť bez paměti: od 20 000 věcí výš odvodí jen 7 až 22 % (při 60 000 věcech 19,5 / 7,1 / 21,6 %), i když fakta zná. Síť s pamětí odvodí 99 až 100 % ve všech 18 bězích a 95 % dosáhne zhruba v polovině učení bez ohledu na počet věcí. Mez C1 číselně vyšla ve všech třech losováních (rozdíl 78 až 93 bodů), C6 ve všech třech; formální verdikt nemá žádná z mezí C1 až C3, protože ustálených bylo jen 10 z 36 běhů bez paměti. Jestli je to trvalé, rozhodne G1d: stejná pravidla, učení do ustálení, fakta podle pravidla proti náhodným, obrácené pořadí. **G1d průběžně (třetí blok, 144 mil. otázek, losování 0): při 2 000 věcech se síť bez paměti ustálila na 98,9 % (s pamětí 99,9 %), polovina náhodných faktů 97,5 %, 5 000 věcí 88,8 % a roste. Ukazuje to na pomalejší učení (síť s pamětí má 99,4 % po třetině učení), ne na trvalou mez; meze D0 až D5 až po ustálení všech běhů.** **Stav 04:30:** losování 0 po čtyřech blocích: ustálené běhy bez paměti 98,5 až 98,9 % proti 99,9 % s pamětí; 5 000 věcí 93,9 % a 10 000 věcí 85,2 % ještě rostou. Směr: pomalejší učení, ne trvalá mez; verdikty D0 až D5 až po ustálení a druhém losování. **Stav 04:50:** 10 000 věcí po čtvrtém bloku 90,4 % (neustáleno, strop bloků); druhé losování: 2 000 věcí ustáleno 98,5 %, polovina náhodně 92,2 %, 5 000 věcí 89,7 % (rostou). **Losování 0 celé (04:52, stroj smazán).** **Pohled bez meze (04:54): dva kroky za sebou.** Žádná síť s náhodnými fakty ve vahách nezačala skládat dva kroky (17 běhů ze 17 u hádání, 5,8 až 9,1 %; devět z nich dělá jeden krok na 90 až 99 %); síť s pamětí: přesná 86 a 49 % v losování 0, ale 16 a 9 % v losování 1, na 4 bity 43 a 40 %; síť, která nemá co držet, 59 a 94 %. Sázka tedy v jednom kroku slábne, ve dvou krocích ji čísla podporují. Rešerše (05:06): jev je známý („prokletí dvou kroků“), přebíráme ho jako díl A22 a pokyn U40, znovu se neměří; nové u nás jsou megabajty a hrubé váhy **VERDIKT G1d (05:54; obě losování celá, 30 běhů z 30, před oponentem): D0 splněna; hlavní mez D1 nesplněna (rozdíl „nic k zapamatování“ proti „10 000 náhodných faktů“ 9,3 bodu v jednom losování, 72,5 ve druhém; oba běhy neustálené a rostou); D2 nesplněna; D3 a D5 nesplněny jako obecné tvrzení; D4: pokles po uložení faktů 93 až 94 bodů (známé zapomínání), návrat při společném učení na 94,0 a 87,4 % a roste. Odpověď na otázku: při této velikosti paměť místo ve vahách neuvolňuje, zrychluje a zpevňuje učení odvozování. Sázka „malé jádro s pamětí“ se dál opírá o G12 (hrubé váhy jdou jen s pamětí: při 4 bitech 86,7 proti 51,4 %) a G18 (zákony v paměti), ne o G1c.** |
| Mohou z vah do paměti odejít i zákony (pravidla, postupy)? | podle výkladu G12 zabírají pravidla ve vahách 5× víc než fakta; co ve vahách není, neplatí se megabajty na kartě a jde to přepsat bez učení | série G18 (procesor; meze Z0 až Z11 v deníku 15, kap. 21). **První vlna (5 sítí, jedno losování; meze Z0 až Z3 vychází, Z4 u sítě na 1 bit ano, u přesné těsně ne):** sítě na 1 bit šířky 16 / 32 / 64 (0,0064 / 0,0141 / 0,0363 MB) odvodí 100 %, nový i přepsaný zákon 100 %, dva kroky 99,7 až 100 %; přesné sítě totéž, jen dva kroky na nových zákonech kolísají (šířka 64: 84,4 %, šířka 16: 60,2 %). **Kontrola bez zákonů v paměti (04:43):** táž síť na 1 bit šířky 64 odvodí jen 12,9 %, nový zákon 6,4 % (hádání 6,25 %): rozdíl dělá paměť zákonů. **Zákon jako postup ze tří známých úkonů, odpověď jedním kouskem (třetí vlna, 04:46): nevyšlo, Z8 a Z10 nesplněny:** přesná síť i síť na 1 bit zůstaly po 4 mil. otázek na úrovni hádání (6,7 a 6,5 %); zavřeno v konfiguraci 3 vrstvy, šířka 64, 4 mil. otázek, bez mezikroků (kap. 7). Podle předem zapsaného pravidla následoval dodatek: síť píše mezikroky (převzatý postup; meze Z13 až Z16 zapsané 04:42 před během). **Dodatek s psanými mezikroky (05:22): vyšlo, Z13 až Z16 splněny.** Přesná síť i síť na 1 bit šířky 64 (0,3725 a 0,0339 MB) mají 100 % ve všem: odvození, zákon, který v učení nebyl (400 receptů, které síť nikdy neviděla), přepsaný zákon (podle starého 0 %) i dva kroky; bez receptu v paměti 6,1 % (hádání). Síť na 1 bit potřebuje asi 4× víc otázek (100 % po 2 mil.), soubor má 11× menší. Zákony jako postupy stojí v paměti 0,003 MB (2 000 receptů), jako tabulky 0,256 MB (85× víc); otázka na dva kroky má 24 kousků místo 44 (1,9× méně výpočtu než tabulky). Jedno losování, umělý svět, před oponentem. Běží dál: dlouhé učení, 10× víc zákonů, nejmenší vykonavatel, hledání zákona mezi podobnými. Další stupeň: skutečné modely (G19 na kartě) a recept, který volá jiný recept. **Čtvrtá vlna (meze J0 až J5 zapsané 05:32, běhy `j64x`, `j64b` od 05:44):** každý záznam nese jistotu v procentech (100 až 30 %) a bývá podle ní opravdu špatně; síť po odpovědi sama hlásí, jak jí věří, a učí se to jen ze zpětné vazby „vyšlo / nevyšlo“; zkouší se i kombinace jistot, které v učení nebyly (pokyny U26 a U27) **Doplněno 06:26:** (a) čtvrtá vlna v polovině učení: hlášená jistota se od skutečnosti liší na kombinacích značek mimo učení o 2,3 bodu (přesná síť) a 2,6 bodu (1 bit); meze 8 a 4,75, součin značek 4,4; obě sítě se drží záznamů ve 100 %; verdikt až z konce. (b) Nejmenší čtenář `k16` (1 bit, 0,0064 MB) s 2 000 zákony v paměti: nový zákon 98,7 %, dva kroky na nových zákonech 95,9 % = 32× pod nejmenším možným souborem sítě, která by zákony měla ve vahách (počítání). (c) Dlouhé učení (16 mil. otázek) čtení neubralo u přesné sítě ani u sítě na 1 bit; domněnka „hrubé váhy drží síť u čtení“ se nepotvrdila (přesná síť nespadla), nové tvrzení z toho není. **Čtvrtá vlna CELÁ 06:50 (jistota v procentech; meze J0 až J5 všechny splněny):** síť po odpovědi hlásí jistotu, která se od skutečnosti liší o 1,9 bodu (přesná síť) a 2,2 bodu (1 bit, 0,0344 MB) i u kombinací procent mimo učení; prostý součin procent 4,4 bodu, nejmenší procento 9,5, průměr 30,9. **Pátá vlna běží** (dva svědci pro jeden záznam: souhlas má jistotu zvednout, odpor snížit; meze K0 až K5 zapsané 06:35 před během). |
| Vrátí paměť postupů hrubému modelu úvahu bez doučení? | G2: hrubé váhy s pamětí drží znalosti, ale počty a úvaha padají (73,0 proti 79,6 %); kdyby je vrátila paměť řešených postupů, jde hrubý model s pamětí faktů a zákonů do jádra bez ztráty | převzato: vrátí je krátké cílené doučení (B17, staví se rovnou); paměť postupů neměřil nikdo (díra E-23): série G19 **běží na kartě od 05:15** (meze V0 až V3 zapsané předem). Průběžně (05:44): přesný model s 1,7 mld. vah: úloha sama 79,6 %, čtyři náhodné řešené úlohy 79,6 %, čtyři nejpodobnější z paměti 78,4 % (přesnému modelu paměť postupů nepomáhá, mění jen, které úlohy vyjdou: 48 pokazí, 42 přidá); hrubý model sám 73,0 % (obojí sedí s G2). **Hrubý model s pamětí (05:55): 72,4 % s náhodnými a 68,2 % s nejpodobnějšími řešenými úlohami: paměť mu uškodila (−4,8 bodu; 67 úloh pokazil, 43 přidal).** V1 až V3 pro velikost 1,7 mld. vah nevycházejí, série jako celek už vyjít nemůže; větší dvojice se doměřuje kvůli zápisu slepé cesty s konfigurací. Podoba „jen přiložit k hotovému hrubému modelu“ nefunguje; učená podoba (hrubý model doučený číst paměť postupů, „G19t“) se navrhuje **Doplněno 06:26:** přesný model se 4 mld. vah: sám 91,2 %, s pamětí 90,0 % (unese, nepomáhá). **Učená podoba G19t je navržená (meze T0 až T3 zapsané 05:59 před během), vyzkoušená v malém a předaná ke spuštění** (06:24; hrubý model 457 MB + doučený přídavek asi 35 MB čte paměť řešených úloh; hlavní mez aspoň 78,6 % proti 79,6 % přesného modelu s 3 441 MB; nejvýš 1,5 USD, spustí se po smazání stroje G19). **KONEČNÝ VERDIKT 06:38: ne.** Hrubý model se 4 mld. vah: sám 84,2 %, s náhodnými ukázkami 86,8 %, s nejpodobnějšími 85,6 % (přesný 91,2 / 90,4 / 90,0). V1, V2 i V3 nesplněny u obou velikostí. U 1,7 mld. vah paměť škodí, u 4 mld. mírně pomáhá (na hraně šumu) a ztrátu proti přesnému zmenší ze 7,0 na 4,4 bodu, ne na polovinu. Podobné ukázky jsou pro hrubý model horší než náhodné. Zavřeno v této konfiguraci (kap. 7); učená podoba běží jako G19t. Stav 07:01: G19t na kartě od 06:37, první výsledek ramene s pamětí asi 08:00.. **G19t 07:19:** rameno bez paměti (hrubý model doučený na vzorových řešeních sady): 73,0 → **57,4 %** po prvním kole (zhoršení o 15,6 bodu: model se naučil psát krátce jako vzor a přestal si úlohu rozepisovat); rameno s pamětí spadlo na nedostatek paměti karty (chyba v mé pojistce, opraveno, běží znovu). Důsledek: záznamy paměti postupů i cíle doučení mají být **vlastní ověřená řešení modelu**, ne krátké vzory sady (G19u) **07:44:** rameno bez paměti učené podoby je celé: doučení na vzorových řešeních sady hrubý model zhoršilo (73,0 → 61,2 %; známý jev, převzato jako B21). **Druhá vlna G19t** (paměť i cíle = vlastní ověřená řešení přesného dvojčete; meze W0 až W4) je připravená a poběží asi od 08:30. |
| Kolik bitů na váhu stačí, když fakta drží paměť? | každý bit dolů je přímá úspora paměti; podle oponenta hlavní osa | série G12 (váhy na 16, 4, 2, 1 bit učené od začátku, s pamětí a bez ní; meze Q0 až Q4): dvě losování běží (od 01:28 a 01:52 UTC). Průběžně, 5 000 věcí: hrubá síť bez paměti udrží fakta na 52 % (1 bit), 90 % (2 bity), 99 % (4 bity), s pamětí je čte na 100 %; přesná síť s pamětí ustálená na 99,5 %, přesná bez paměti 13 → 72 → 85 → 91 % po čtyřech blocích (neustáleno). **Hrubé sítě s pamětí po prvním bloku (03:00 UTC, neustáleno): 4 bity 62,8 %, 2 bity 39,4 %, 1 bit 20,0 %; hrubá síť bez paměti (4 bity) 16,4 %.** Výklad: pravidla světa jsou tabulky ve vahách (204 800 bitů) a hrubá síť jich udrží tolik, kolik odpovídá jejím megabajtům (15 / 35 / 60 %); kapacita, ne neschopnost úvahy. Další krok je série G18 (zákony v paměti). **Stav 04:50 (druhý blok):** s pamětí 4 bity 72,2 %, 2 bity ustáleno 40,0 %, 1 bit 22,5 %; **bez paměti se síť na 4 bity rozběhla (16,4 → 44,3 %, roste)**, náskok paměti při stejných megabajtech je teď 28 bodů a může se dál zmenšit (stejný vzor jako u přesných sítí: bez paměti pomaleji). Druhý stupeň (jazykový model na skutečném textu, G12b) má program a meze L0 až L6 v deníku 15, kap. 20; čeká na kredit; zkouška v malém je ve frontě na procesoru. **Verdikt 07:19 (losování 0 celé, losování 1 neúplné a ve shodě; deník kap. 20):** Q0 splněno; **Q1 nesplněno** (síť s pamětí ztrácí při 4 bitech 12,2 bodu, při 2 bitech 59,5, při 1 bitu 76,5 proti své přesné podobě); Q2 nesplněno (poměr souborů 1×); Q3 na hraně (9,1 proti mezi 10, nerozhodnuto); Q4 nesplněno. **Kladně (bez meze):** při stejných 0,10 MB odvodí síť s pamětí 87,3 % proti 55,8 % a dva kroky složí 71,2 proti 7,6 %; fakta drží paměť při každé hrubosti (100 %). Poučení se sérií G18 dohromady: hrubé váhy stačí tam, kde síť jen čte (pravidla v paměti: 1 bit, 100 %), berou body tam, kde musí pravidla držet sama |
| Váha s více hodnotami podle dotazu: koeficient směru; nastavení vah podle rozsvícené oblasti paměti | majitel: stejný počet uložených vah, víc účinných hodnot; u velkého modelu stojí sada pod setinu procenta souboru | série G17: první vlna připravená (meze S1 až S7). Zkouška na kartě 2. 1. 2027 v 00:59 spadla na chybě v kódu (počítání na procesoru místo na kartě), opraveno (commit 4a4bc6ea); losování 0 je na kartě znovu od 01:28 UTC (stroj `adn-g17w0`, pojistka 08:27). **První síť s koeficientem směru (02:39 UTC, první blok, neustáleno):** sadu vybírá políčko paměti; odvodí 74,3 % proti 69,1 % u běžné sítě stejné šířky (+5,2 bodu za 7 % megabajtů a 0,9 % výpočtu navíc), dva kroky 41,2 proti 34,0 %; při stejných megabajtech je náskok zatím asi 2 body (mez S4 chce 10). Naučený výběr sady (03:00 UTC): +0,6 a +1,4 bodu, sady obory nenašly (31 až 34 %): potíž je zatím ve výběru, ne v koeficientu. Do modelu zatím nejde nic; rozhodne ustálení. **Stav 04:50:** běžná síť šířky 32 ustálena na 73,5 %; výběr podle políčka paměti 79,7 % po druhém bloku (+6,2 bodu za 7 % megabajtů navíc, při stejných megabajtech asi +3,5; mez S4 chce 10); naučený výběr sad ve třech podobách (4 sady po vrstvách, 4 a 16 sad v první vrstvě) 73,2 až 73,4 %, tedy nic navíc: míří k zavření po ustálení. **Průběžný verdikt losování 0 (04:54): výběr podle políčka paměti je ustálený na 80,0 % (0,1184 MB); křivka běžných sítí dává při stejných megabajtech 76,8 %, tedy +3,2 bodu (mez S4 chce 10): nevychází; úspora megabajtů 1,06× (mez S2 chce 1,5×).** Koeficient směru tu megabajty řádově nešetří; malý kladný přínos (pár bodů skoro zadarmo) má jen se sadou určenou pamětí |
| Šachovnice učená se sítí | majitelova podoba hrubých vah | série G3a, losování 0 (19 velkých běhů, série uzavřena a stroj smazán 2. 1. 2027 v 02:00 UTC). Podoba s jednou položkou: meze K1, K2 a K3 při 32 milionech otázek nevyšly (šířka 128 odvodí 62,5 %, mez 95 %; viz kap. 7), ale síť se na konci ještě učila. **Mez K5 vyšla: jedna společná tabulka pro celou síť stačí** (30,1 a 46,3 % proti 30,8 a 41,5 % u vlastních tabulek; soubor o 18 až 30 % menší). K6 nevyšla (součet dvou položek: 21,8 a 37,1 % proti 30,1 a 46,3 % u jedné položky). Známé tři hodnoty váhy jsou na megabajt lepší (65,5 % při 0,148 MB proti 62,5 % při 0,185 MB). K4 se přečíst nedá, malý svět (K7) se nepouští, otázku přebírá G12. O majitelově podobě (součet více políček) rozhoduje G3b |
| Kolik políček tabulky sčítat do váhy (2 až 20) | majitel: klíčová osa škálování šachovnice | **rozhodnuto pro učení od prvního kroku a od poloviny učení: nevychází** (série G3b skončila 2. 1. 2027 v 03:58 UTC; jedno losování, neustáleno, čeká na oponenta; přesná konfigurace v kap. 7). Součet 2 / 4 / 6 / 8 políček odvodí 22,0 / 34,9 / 32,1 / 11,3 %, delší součty 15 až 16 %; známý postup „doučit přesnou síť, převést, doučit“ má při stejných megabajtech 90,6 % (4 bity) a 53,3 % a roste (2 bity). **Otevřené zůstává:** převod hotové sítě právě na součet políček (u velkých modelů převzato, B14; v našem světě neměřeno) a šachovnice uvnitř dílů pyramidy (G16), obojí cestou „nejdřív doučit, potom převést“ |
| Šachovnice uvnitř dílů pyramidy | majitel: i když šachovnice sama megabajty nešetří, v pyramidě může dát víc dílů za stejné megabajty | série G16 (návrh; po G3b, G13, G14) |
| Pyramida paměti v naučené podobě; stejné pravidlo růstu pro paměť i síť | stará zkouška byla bez učení | série G15 (návrh) |
| Růst pyramidy podle zaplnění dílů | bez něj se nové učení přepisuje přes staré | série G14 (pravidlo zapsané). Zkouška kódu v malém: zamčení starých dílů nestačí, musí se chránit i staré směrování (staré obory jinak spadly z 34 % na 7 až 11 %); kód proto při růstu opakuje staré otázky (U37) a má kontrolu „růst jen podle provozu“. Meze R0 až R8 zapsané (deník 15, kap. 16), pět losování; čeká na kartu a kredit |
| Provoz do paměti, nebo do vah? | jak se má systém učit z provozu | série G4t, část a hotová (2. 1. 2027): paměť s naučeným čtenářem je o 1,45 a 3,35 bodu nad učením do vah (mez 3 body nevyšla na jednom proudu), obojí dohromady vychází stejně jako čtenář; provoz zvedne studenta z 10,5 na 15,0 % a z 20,8 na 30,7 %, větší model má 27,8 a 53,6 %. Přínos paměti proti vahám neprokázán; rovnost se netvrdí. Pohled bez mezí: paměť pomáhá jen tam, kde odpověď obsahuje (9 až 13 % otázek; tam 71 až 80 % proti 59 až 70 % u vah a 34 až 41 % bez ničeho), a pokrytí roste asi dvakrát na ztrojnásobení provozu. Série je celá (oba studenti). Otevřený je delší provoz, provoz s opakováním a paměť ověřených podkladů |
| Žebřík: dohledat, zeptat se, až pak „nevím“ | kolik otázek vyřídí malá část | série G7b |
| Pyramida u velké sítě a širokého záběru | jestli může být úspora řádová | zadarmo prověřeno na cizích záznamech (deník 15, kap. 14): strop roste s velikostí (2,4× u 14 mld., 7,6× až 11× u 110 mld.), meze W1 až W4 nevyšly: všech šest pater zvlášť je dražších než vrchol (0,92×), vybraná dvojice dává 1,5×, vložená rodina podle odhadu 2,0×. **Série G13, celá (pět pater s 0,5 až 14 mld. vah, vrcholy 14 až 110 mld., 2. 1. 2027 02:10 UTC; čeká na oponenta):** ze sedmi mezí vyšla jen pojistka V7 (doučení odpovědi nezhorší). Naučené „vím / nevím“ doučené do hotových modelů dá 1,40× místo 1,35× (vrchol 110 mld. vah, ztráta do 1 bodu); strop je 7,3× až 8,0×. Víc pater škodí (dvě patra 1,26×, všech pět 0,91× až 0,97×). Úspora i strop rostou s vrcholem (1,03× → 1,09× → 1,27× → 1,35×; strop 3,5× → 4,7× → 6,7× → 7,3×), ale ne dvojnásobně (mez V3). Pohled bez mezí po oborech: v nejlehčí pětině oborů úspora 2,06×, v nejtěžší 1,07×; modely do 7 mld. vah by při dokonalém znamení vyřídily 69 % otázek. Pohled bez meze: paměť minulých výsledků (obor, podobné otázky) nad prostou jistotu nepřidá nic (1,35×); cizí práce totéž (E18). Dál: pyramida po oborech (G14), „vím / nevím“ tam, kde odpověď nese paměť (druhá vlna G14, G7b), a patra učená jako pyramida od začátku |
| Skládání kroků za sebou | bez něj jádro neodvozuje do hloubky | delší běh (N3b): v prvním losování po 3× delším učení 99,9 % (předtím 25 %); další dvě losování neběžela (série G3a uzavřena po losování 0). G1d a G12 zapisují skládání dvou kroků u každého běhu (pozorování bez meze, první bloky): síť s pamětí 74 a 49 %, sítě bez paměti 6 až 46 % |
| Násobí se zisky vrstev? | součet celé stavby | série G6 |

**F. Co z výsledků víme a jak to použijeme** (pravidlo majitele z 1. 1. 2027 večer; doplňuje se po
každém výsledku):

| Co víme | Jak to použijeme ve stavbě modelu | Jak to použijeme v učení (předpis) |
|---|---|---|
| **Oprava 05:54 po G1d: síť bez paměti se odvozovat naučí taky, jen aspoň 2× pomaleji a nespolehlivě (po 192 mil. otázek 90 % v jednom losování, 27 % ve druhém; s pamětí 99,8 až 99,9 % po 96 mil.); trvalé vytlačení se nepotvrdilo.** Původní znění: síť s pamětí se odvozování naučí, bez paměti ne (94 až 100 % proti 6 až 19 %). Čím víc faktů síť drží ve vahách, tím hůř se při stejném rozpočtu učení naučí odvozovat (2 000 / 5 000 / 10 000 věcí: 96 až 99 / 48 až 59 / 19 %; s pamětí 99 % i při 60 000 věcech; šířka 64; běhy bez paměti nebyly ustálené, rozhodne G1d). Průběžně z G1d a G12 (2. 1. 2027): síť bez paměti se s delším učením odvozovat učí také, jen několikrát pomaleji (5 000 věcí: 13 → 72 % po druhém bloku; s pamětí 98,5 % po prvním); síť, která si nemá co pamatovat, se učí stejně rychle jako síť s pamětí (99,1 proti 99,4 %). Uložení faktů do vah sítě, která už odvozuje, jí odvozování přemaže (99,4 → 6,0 %). Skutečný jazyk, dva veřejné modely stejné velikosti: náskok modelu s fakty v paměti roste s délkou řetězu faktů (2 / 3 / 4 kroky: 0 / +6 / +11 bodů na konci učení; rozdíl se ke konci zmenšuje a příčina prokázaná není) | jádro na uvažování a paměť faktů jsou dva oddělené díly (výchozí stavba; jestli je úplné oddělení nejlepší, rozhodne G1d); velikost jádra se počítá z pravidel, ne z počtu faktů | U1, U15: paměť je před sítí od prvního kroku učení |
| **Zákony čtené z paměti (G18, první vlna: 5 sítí, umělý svět, jedno losování, před oponentem; meze Z0 až Z3 vychází, Z4 u hrubé sítě ano):** síť na 1 bit šířky 16 se souborem 57× menším (0,0064 MB) odvodí 100 %, zákon zapsaný nebo přepsaný po učení platí hned (100 %), dva kroky 99,7 %; šířky 32 a 64 na 1 bit všude 100 %. **Hrubé sítě čtou nové zákony spolehlivěji než přesné** (přesné na nových zákonech ve dvou krocích kolísají 60 až 100 %). Pravidla ve vahách naopak stojí 6 až 15 bitů souboru na bit pravidla (G12). Výhrada: zákon je tu tabulka; zákon jako postup měří třetí vlna | paměť má vedle vrstvy faktů vrstvu zákonů (pravidla, tabulky, postupy) s adresou a jistotou; jádro se staví jako čtenář a vykonavatel, ne jako sklad, **a hrubé váhy dostává už při učení**; nový zákon se zapíše do paměti a platí bez učení (samozdokonalování); knihovnu zákonů si systém sbírá a ověřuje sám (převzato, A21) | U38: učit čtení zákonů z paměti; část zákonů v učení neukazovat a zkoušet je průběžně, učení podle té zkoušky zastavit; čtenář s hrubými vahami **Doplněno 07:44 (mez Z5 splněna):** desetkrát víc zákonů (2 000) čte stejná síť na 1 bit (0,036 MB) na 100 %, i zákony, které v učení nebyly: znalosti rostou v paměti, síť ne. Do stavby: paměť zákonů se plní a přepisuje bez přeučování; velikost čtenáře se při růstu znalostí nemění (pravidlo růstu: plná paměť → přidat paměť, ne síť). |
| Síť učená s občas rušenou pamětí ví, kdy neví (při 60 až 75 % zodpovězených otázek o třetinu až polovinu méně chyb) | každá odpověď nese jistotu; práh, pod kterým se neodpovídá, je nastavitelný | U2: část příkladů má paměť záměrně rušenou nebo odebranou |
| Vrstvy jistoty: ověřenému záznamu model věří (93 %), přesnost samy nezvednou | každý záznam paměti nese vrstvu a procento; je to pojistka důvěry, ne zdroj přesnosti Nově (G18, čtvrtá vlna, předběžně): čtenář paměti hlásí ke každé odvozené odpovědi jistotu spočítanou z procent záznamů a učí se ji ze zpětné vazby „vyšlo / nevyšlo“; umí to i síť na 1 bit | U4, U26, U27 |
| Opravy zvednou paměť z 56 na 96 %, verdikty ne; strop 97 % dá 4× až 15× méně mylných záznamů | zapisovatel paměti přijímá opravy; jistota záznamu má strop | U6, U7: učení i provoz musí mít zdroj oprav |
| Paměť odpovědí většího modelu malý model zvedá, nenahradí; jen potvrzené záznamy dovolí vzít čtvrtinu otázek beze ztráty | u záznamu je brána; bez potvrzení záznam většího modelu nenahrazuje | U7, U31; U19 rozhodne série G4t |
| Hrubé váhy s pamětí drží znalosti (třetí nezávislé měření), počty a úvaha padají | část, která čte z paměti, snese hrubé váhy; jádro na uvažování potřebuje víc bitů | U11, U12: po zhrubení měřit zvlášť znalosti a zvlášť úvahu |
| Skládání dvou kroků se objeví až po 3× delším učení, skokem (25 → 99,9 %, první losování) | stavba zůstává stejná | U16, U29: úlohy na víc kroků v datech a učení nekončit, dokud se jejich křivka nezvedne |
| Šachovnice s jednou položkou na skupinu vah nedává velký přínos v měřené konfiguraci (tabulka 256 položek, 2 bity na váhu, šířka 96, 32 mil. otázek; při stejných megabajtech +2,3 bodu proti přesné síti, mez byla 15; známé tři hodnoty váhy jsou na megabajt lepší) | tahle podoba do stavby nejde; jádro zatím dostává převzaté hrubé váhy (tři hodnoty nebo 4 bity); **součet více políček učený od prvního kroku nebo od poloviny učení také nevyšel (G3b, 2. 1. 2027): šachovnice jde do stavby jen jako převod hotové sítě (převzato, B14) s krátkým doučením**; o kombinaci s pyramidou rozhodne G16 | U14, U32 (předběžně), U35 (otevřené) |
| Pyramida: strop 7,6× až 11× u vrcholu 110 mld. vah; vybraná dvojice neučených modelů dává 1,5×, všech šest pater zvlášť 0,92× (dražší než vrchol). Doučení „vím / nevím“ do hotových pater (0,5 až 14 mld. vah) dalo 1,40× místo 1,35× a víc pater škodí (G13, celá; strop s těmito patry 7,3× až 8,0×) | „vím / nevím“ se musí učit od začátku spolu s odpověďmi a opřít o paměť; doučení hotového modelu nestačí | U18, U24 |
| Zákon, který je postup z několika úkonů, se s odpovědí naráz nenaučí (G18, třetí vlna: přesná i 1bitová síť u hádání po 4 mil. otázek); s mezikroky psanými do výstupu se složené úlohy učí (převzato) a **umí to i síť na 1 bit: 100 % na zákonech, které v učení nebyly, na přepsaných zákonech i ve dvou krocích (naše, G18 dodatek 05:22, Z13 až Z16 splněny; jedno losování, před oponentem)** | čtenář zákonů má „poznámkový blok“: píše dílčí výsledky a teprve potom výsledek; cena je delší výstup, ne větší síť. Paměť zákonů má dvě podoby: tabulka pro hodnoty, postup (recept z úkonů, které síť umí) pro odvozování; postup je v paměti 85× úspornější a nový zákon je jen nový záznam | U39: složený zákon učit s mezikroky (platí; s hrubými vahami předběžně) |
| **Úvaha ve dvou krocích přes fakta: z vah ne, z paměti ano** (převzato, A22; naše G1d a G12 v souladu: 17 sítí ze 17 s náhodnými fakty ve vahách je ve dvou krocích u hádání, přitom devět z nich dělá jeden krok na 90 až 99 %; síť na 4 bity s pamětí 43 a 40 %) | Fakta, přes která vede úvaha, jdou do paměti a do zadání. Jeden krok nestačí jako zkouška: učicí program měří zvlášť jeden a dva kroky (U40). Kde fakta v zadání být nemohou, píše síť mezikroky (U39). Nové a neměřené jinde: megabajty a hrubé váhy (čteme z G12 a G1d) |
| Pravidlo růstu podle zaplnění (návrh majitele). První měření měřidla (G3b, 2. 1. 2027): hrubá podoba hlásí plno (96,9 % kombinací v užívání), jemnější volno (27,6 %); růst sám zatím neměřen. Pro paměť je dělení plné buňky známé a převzaté; měřidlem paměti je pokrytí (G4t) | díly sítě i buňky paměti pod jednou adresou, s měřidlem zaplnění; nový díl do strany nebo dolů; nový obor = nová buňka paměti + nový díl sítě | U21, U33, U34 (otevřené) |

**G. Kam jdeme hlouběji** (stav 2. 1. 2027, 08:02 UTC; po konsolidaci)

Těžiště se v noci přesunulo z „paměť faktů“ na **hrubého čtenáře s pamětí faktů, zákonů i postupů**: co leží
v paměti, neleží ve vahách a neplatí se megabajty na kartě; hrubé váhy stačí tam, kde síť jen čte. Pořadí:

1. **Skutečný model** (tady se rozhoduje první meta): druhá vlna G19t (běží) → G20 (první hromada, po dobití) →
   větší model a další druhy úloh.
2. **Skutečný text:** G12b (paměť × hrubé váhy u jazykového modelu učeného od začátku).
3. **Jistota a žebřík:** pátá vlna G18 (dva svědci), potom závislí svědci, vlastní jistota uložená s odpovědí,
   žebřík G7b.
4. **Růst:** pyramida po oborech s růstem podle zaplnění (G14), pyramida paměti (G15), šachovnice uvnitř dílů (G16).
5. **Součet vrstev:** G6 (násobí se zisky, nebo se požírají?). G20 je jeho první malá podoba.

Slabina, kterou hodinová čtení zadání opakovaně ukázala: většina nových výsledků je z umělého světa. Proto mají
kroky na skutečném modelu přednost před dalšími losováními umělých světů.

Půlhodinové revize a hodinová čtení zadání z noci 1. až 2. 1. 2027 jsou přesunuté do
[deníku 15, kap. 25](docs/15-adn-r-vyzkumna-vetev.md) (archiv; nic z nich neplatí navíc proti tomuto plánu).

**H. Kombinace, které stojí za pokus** (doplňuje se při půlhodinové revizi):

| Kombinace | Proč může dát víc než součet | Kde se měří |
|---|---|---|
| jistota v procentech × zákony v paměti × hrubé váhy (nové 2. 1. 2027) | čtenář na 1 bit nejen odvozuje ze záznamů, ale ke každé odpovědi hlásí, jak moc jí věřit: z toho žije práh „nevím“, žebřík při nejistotě i zápis nových záznamů s jistotou. Řetěz změřen (G18, čtvrtá vlna: do 2 bodů od skutečnosti, i mimo učení, i na 1 bit) | G18, pátá vlna (dva svědci: souhlas zvedá, odpor snižuje; běží); potom vlastní jistota uložená s každou odpovědí a práh „nevím“ na stejném světě |
| paměť × hrubé váhy | síť, která fakta nedrží, může snést méně bitů na váhu | G12 (dvě losování na kartě; po prvním bloku hrubé sítě s pamětí odvozují 20 až 63 % proti 98,5 % u přesné, stejně hrubá bez paměti 16 %; neustáleno; výklad: kapacita na pravidla, která jsou ve vahách); druhý stupeň na skutečném textu (G12b) připraven, čeká na kredit. **Verdikt 07:19:** „bez ztráty“ nevyšlo (Q1, Q4 nesplněno), ale spojení se vyplácí při stejných megabajtech: 87,3 proti 55,8 % při 0,10 MB. Nejsilnější podoba spojení je **paměť faktů i pravidel × hrubé váhy** (G18: 1 bit, 100 %) |
| vlastní ověřená řešení × paměť postupů × hrubé váhy × samozdokonalování (nové 2. 1. 2027, 07:44) | systém si ukládá jen vlastní práci, která prošla kontrolou výsledku; hrubý model ji čte u podobné úlohy. Tím se paměť postupů plní sama provozem a nikdy neobsahuje krátké cizí vzory, které hrubému modelu škodí (73,0 → 61,2 %) | G19t druhá vlna (meze W0 až W4; asi 08:30 až 10:30), potom G20 |
| paměť faktů × paměť zákonů × hrubé váhy | když z paměti čte síť i pravidla, zbývá ve vahách jen dovednost čtení: soubor může být řádově menší a zákon jde přepsat bez učení | G18: první dvě sítě doběhly (03:46 UTC, 4 mil. otázek, jedno losování): **síť na 1 bit šířky 16 má soubor 0,0064 MB (57× menší než přesná síť šířky 64 se zákony ve vahách, 0,369 MB) a odvodí 100 %, zákon zapsaný po učení 100 %, přepsaný zákon 100 % (podle starého 0 %), dva kroky 99,7 %; výpočet na otázku 0,43×**. Přesná síť šířky 16 (0,038 MB) totéž, ale dva kroky na nových zákonech jí na konci učení spadly z 99,8 na 60,2 %. Celá první vlna (04:24): sítě na 1 bit šířky 16 / 32 / 64 všechny 100 %; kontrola bez zákonů v paměti 12,9 % (04:43). Výhrada: pravidla tohoto světa jsou tabulky a adresu zákona dává paměť. Zákon jako postup s přímou odpovědí nevyšel (hádání; 04:46), běží podoba s psanými mezikroky (Z13 až Z16); druhá vlna (10× víc zákonů, hledání zákona mezi podobnými; Z5 až Z7) běží |
| paměť zákonů × psané mezikroky × hrubé váhy | zákon jako postup: hrubý čtenář přečte z paměti recept a píše dílčí výsledky; platí se delším výstupem (24 kousků místo 18), ne větší sítí; nový zákon je nová kombinace známých úkonů | G18, dodatek: **vyšlo (05:22)**, síť na 1 bit 100 % ve všem včetně nových a přepsaných zákonů a dvou kroků (0,0339 MB; jedno losování, před oponentem). Další: nejmenší vykonavatel, recept volající jiný recept, hledání mezi podobnými recepty |
| paměť zákonů × samozdokonalování (nové 2. 1. 2027) | zákon, který systém z provozu vyvodí a ověří, se zapíše do paměti a hned platí; nic se nepřeučuje a nic starého se nepřemaže. Sbírání a ověřování pravidel velkým modelem je převzaté (A21), čtení hrubou malou sítí měří G18 | další stupeň G18: zákony vyvozené z příkladů, zapsané s jistotou (vrstvy paměti), čtené sítí; po třetí vlně |
| paměť zákonů × pyramida po oborech (nové 2. 1. 2027) | zákony oboru leží v buňce paměti toho oboru; díl sítě je jen čtenář, takže nový obor stojí hlavně paměť, ne váhy | G14 druhá vlna, G15 |
| koeficient směru × paměť | jedna adresa vybere buňku paměti i nastavení vah pro tu oblast (díra E-19) | G17, podoba „c“ (první blok, neustáleno: 74,3 % proti 69,1 % u běžné sítě stejné šířky; dva kroky 41,2 proti 34,0 %); učená adresa s G15 |
| koeficient směru × pyramida | nulový koeficient vypíná část sítě: výběr sady je zároveň výběr, co počítat | G17 druhá vlna, G14 |
| šachovnice × pyramida | díly se společnou tabulkou: víc dílů za stejné megabajty | G16 |
| šachovnice × sady | sady hodnot jako sady adres do jedné tabulky: další sada stojí jen adresy | G16 / G17 druhá vlna |
| pyramida × „vím / nevím“ × žebřík | patro, které neví, napřed dohledá v paměti a teprve pak předá výš | G7b (G13 hotová: samotné doučené znamení nestačí) |
| pyramida × „vím / nevím“ z paměti (nové po G13) | patro předá otázku výš, když k ní paměť nic nevrátí nebo vrátí záznam s nízkou jistotou; síť se to učí od začátku (v sérii G1 se to naučit dalo) | umělý svět s pamětí a díly po oborech (G14, druhá vlna), potom G7b. Na hotových modelech a otázkách s výběrem odpovědi paměť minulých výsledků nepomohla (deník 15, kap. 15); s pamětí podobných otázek nepomohlo ani potvrzení odpovědi pamětí (deník 15, kap. 10, meze E1 až E3). Měřit se proto bude jen tam, kde paměť drží přímo potřebný fakt, a napřed se změří pokrytí |
| růst × paměť | nový obor = nová buňka paměti a nový díl sítě pod jednou adresou | G14 + G15 |
| dvě měřidla růstu: zaplnění tabulky vah × pokrytí paměti (nové 2. 1. 2027) | systém sám pozná, co mu chybí: plná tabulka = přidat políčka nebo díl; nízké pokrytí = přidat paměť nebo ji předvyplnit. Obě čísla si měří za provozu bez člověka | zaplnění: G3b (první doklad), G14; pokrytí: pohled na datech G4t, dál provoz s opakováním |
| rušená paměť × vrstvy jistoty × chybný ověřovatel | model ví, kdy neví, i když je mylný záznam označený jako ověřený | pokračování G1 |
| všechno dohromady | násobí se zisky vrstev, nebo se požírají? | G6 |

**E. Poctivý součet (2. 1. 2027, 08:02 UTC).** Ověřený je převzatý základ: model třídy 27 až 35 mld. vah na jedné
kartě s 24 GB při asi 99 % kvality, a u směsi odborníků se na každé slovo počítá asi desetina. Naše příspěvky:

- **V umělém světě řád:** se zákony v paměti stačí síť na 1 bit se souborem 57× menším (G18; desetkrát víc zákonů
  se stejnou sítí). Zákon je tam tabulka nebo krátký postup a adresu dává paměť; před oponentem.
- **Na skutečných modelech jednotky:** pyramida 1,8× u nás a 1,5× na cizích záznamech (strop 7,6 až 11×); hrubý
  model s pamětí drží znalosti při souboru 7,5× menším (převzatý model, naše měření s pamětí), počty ztrácí.
- **Řádová úspora na skutečném modelu prokázaná není.** Nejblíž k ní: hrubý čtenář s pamětí faktů, zákonů a
  postupů (druhá vlna G19t, G20), potom skutečný text (G12b) a pyramida po oborech (G14).
- **Zavřeno:** šachovnice učená se sítí megabajty nepřinesla (G3a, G3b); paměť faktů sama hrubé váhy beze ztráty
  nedovolí, když pravidla leží ve vahách (G12); síť bez paměti síť s pamětí po dlouhém učení skoro dožene (G1d),
  takže přínos paměti je v megabajtech, délce učení a přepisovatelnosti, ne v konečné přesnosti.

## 7. Ověřené slepé cesty (zavřeno)

Zavřená je vždy jen konfigurace ve třetím sloupci. V tabulce jsou cesty zavřené vlastním měřením. Cesty, které
vyvrátil někdo jiný (rešerše 1. 1. 2027, 53 položek s konfigurací a zdrojem), jsou v
[dokumentu 16](docs/16-plan-stavby.md) u každé oblasti. Nejdůležitější z nich: obyčejné zaokrouhlení na 2 bity
bez učení; prořezání vah jako cesta beze ztráty; přepínání mezi dvěma modely; vypínání částí hotové sítě;
doučování faktů do vah; opakované doučování na vlastních výstupech; učení proti hodnotiteli, který nezná správnou
odpověď; pokyn v zadání jako náhrada naučené důvěry a naučeného „nevím“.

**Oprava výkladu (majitel, 1. 1. 2027).** Prvních pět řádků tabulky a řádek o smyčce se zkoušely na hotových
modelech, bez společného učení, protože nebyla grafická karta. Nejsou to zkoušky majitelových návrhů: ty byly
vždy myšlené jako učené při tréninku (pravidlo 12). Zavřená je jen podoba „přidáno na hotový model“. Kde stojí
naučená podoba každého návrhu:

| Návrh majitele v podobě, jak byl myšlen (učený se sítí) | Stav |
|---|---|
| Šachovnice: váhy s málo hodnotami učené při tréninku | ověřené jinde a převzaté: model se třemi hodnotami váhy je 7,5× menší (tvrdí výrobce; dokument 16, oblast B). Kontrola těch čísel a otázka „co s pamětí“: série G2. Vlastní učení: série G3. **Přesná podoba „váha = součet čísel z adresované tabulky“** existuje jen jako převod hotového modelu s doučením (kolem 2 bitů na váhu; dokument 16, B14); jedna tabulka pro celou síť existuje při 3 bitech, také jen jako převod (B15). Učená od začátku se sítí a spolu s pamětí nalezena nebyla (díra B-7): jde do série G3 vedle tří hodnot. Vlastní učení zatím jen jako zkouška stavebnice: malá síť (1,3 mil. vah) učená od nuly s tabulkou 16 hodnot, každá váha s vlastní adresou, vyšla o 1,9 % hůř při 3,6× menší paměti (dokument 15, kap. 2; série zastavena, tahle podoba je známá). Zavřená je jen tabulka přidaná na hotový model bez učení. |
| Výběr části sítě podle otázky; skupiny vah pro obory | ověřené jinde a převzaté: směs odborníků učená od začátku, počítá se pětina vah (dokument 16, C1 a B9) |
| Paměť, se kterou se síť učí | ověřené jinde u 382 mil. vah (přesnost faktů jako model s 18× více vahami; A5) a u modelu učeného od začátku s obří pamětí textu (stejná předpověď textu s 25× méně vahami; A18; zisk je ale hlavně z překryvu s pamětí, A12). Naše měření: vložený odstavec 31,6 %, po doučení s pamětí 57 až 58 % (série G1). Od 1 mld. vah od nuly neměřeno (díra A-1). |
| Vrstvy jistoty v paměti, zamčená vrstva | nové, učené: 93 % proti 45 % (série G1, předběžně) |
| Pyramida malý → velký učená společně | **ověřené jinde a převzaté** (dokument 16, E1 až E5): menší model jako část většího, učené společně, dorovná model učený zvlášť; uložených vah 1,6× méně; s odborníky a 4 bity paměť 3,1×. Vnořená malá část sama je o 5 až 10 bodů slabší. **Nezměřeno:** lehké otázky malá část, těžké celek, při kvalitě celku (díra E-4) → série G7. Malý model, který se za provozu učí od velkého: série G4. |
| Žebřík při nejistotě: nejdřív dohledat, potom se zeptat staršího bráchy, až nakonec „nevím“ (1. 1. 2027) | **kusy ověřené jinde a převzaté** (A8, D16, E5; odpovědi silnějšího modelu v paměti měří série G4 a G4t). **Nezměřeno:** celý žebřík uvnitř vnořené pyramidy se spočítanou cenou každého kroku (díra E-9) → série G7b. Série G7 ukázala, proč na tom záleží: malá část dnes posílá výš 62 až 72 % otázek. |
| Dvě hemisféry učené společně | podoba „síť a paměť“ je nový prvek 2 a 4 (změřeno, kap. 6 B, D a F). Podoba „dvě sítě“: zatím bez výhody proti jedné síti stejné velikosti (+0,1 až +0,5 bodu u 14 mld. vah; u malých sítí prohra; dokument 16, E10 a slepé cesty E1 až E4). Otevřená páka: učit je tak, aby se lišily (+11,5 bodu na jedné úloze; o 14,6 % méně vymyšlených odpovědí u větví v jedné síti, E8). **Nezměřeno:** síť na znalosti a síť na uvažování s rozděleným cílem (díra E-2) → to je prvek 4; dvojče učené na chybách prvního s překryvem chyb (díra E-1) → série G9. |
| Odborníci a hodnotitelé učení společně | **ověřené jinde a převzaté** (dokument 16, E6, E7): hodnotitel učený s řešitelem zachytí jeho chyby (přesnost asi 50 → 80 %), když při učení vidí správná řešení; model s 8 mld. vah s ním překoná na těžké vědě model asi 30× větší. Meze platí i při učení: bez správných odpovědí se dlouhé učení zhroutí (E8); jen verdikty pomohou okrajově (E11). **Nezměřeno:** řešitel s malým učeným hodnotitelem proti jednomu většímu modelu stejné celkové velikosti (díry E-6, E-7) → série G8. |

Co platí i pro naučenou podobu (měřeno s učením): mylné domněnce v paměti síť uvěří (umělý svět: vždy; skutečné
otázky po doučení: brání se jen o 10 bodů líp než kontrola). Kola R01–R16 se učila, ale na sítích s desítkami
tisíc vah a na bajtových tabulkách; o jazykových modelech neříkají nic a nápady nezavírají.

| Co | Proč je zavřeno | V jaké konfiguraci padlo | Co zavřené není |
|---|---|---|---|
| Výběr neuronů přidaný na hotovou síť | pět způsobů výběru selhalo; stačí jen dokonalý výběr, který v provozu není | hotový Qwen 0,5 až 3,1 mld., výběr přidaný bez doučení | výběr učený se sítí (přebíráme) |
| Dva modely vedle sebe jako dvě hemisféry | chybují na stejných otázkách; druhý přidá nanejvýš 1,6 bodu | dva hotové modely podobné velikosti, bez společného učení | síť a paměť jako dvě hemisféry (nový prvek 2) |
| Pyramida malý → velký model | na těžkých otázkách prodělá; u třídění obstály 2 sestavy z 8 | hotové modely, práh podle jistoty malého modelu | rozhodování učené se sítí |
| Pevná skupina vah pro každý obor | nefunguje | skupiny určené dodatečně na hotovém modelu | skupiny, které si síť při učení vybere sama (přebíráme) |
| Text z paměti vložený před otázku | škodí, −3,9 a −4,7 bodu | zkouška s výběrem ze 4 možností, text z encyklopedie, hotový Qwen | otevřené otázky: tam vložený odstavec pomáhá (6,7 → 25,8 %) |
| Třídění zpráv jako důkaz úspory | počítání slov bez neuronové sítě třídí stejně dobře | tři sady krátkých zpráv | – |
| Paměť textu jako náhrada většího modelu při psaní | u nového textu jen 1,4 až 4 %; zisk je z doslovného opakování | předpověď dalšího slova, hotový Qwen, paměť přidaná dodatečně | paměť faktů a síť, která se s pamětí učí |
| Smyčka „návrh se přijme, když ho paměť obsahuje“ | horší než prostá kontrola (19,5 % proti 23,0 % správně) | hotový Qwen 0,5 mld., adresa počítáním slov | smyčka s naučeným rozhodováním a lepší adresou |
| Paměť plněná provozem jako náhrada většího modelu u otevřených otázek (série G4, 1. 1. 2027) | student si s celou pamětí vezme 52,8 % otázek, ale celek je o 2,4 bodu pod větším modelem samotným (dolní okraj −3,4; mez −2,5). Žádná brána nedá 90 % správných odpovědí; proti doslovně vrácené nejbližší odpovědi jen +6,2 bodu | hotové modely bez učení (větší Qwen3 se 14,8 mld. vah, student se třemi hodnotami váhy a 4 mld. vah), paměť 50 419 otázek a odpovědí z vyhledávače, tři nejbližší záznamy vložené do zadání | čtenář doučený na paměť (série G4t); paměť, jejíž záznamy nesou jistotu a síť se s ní učila (předpis U4, U31). S pamětí správných odpovědí je i model s 0,6 mld. vah nad větším modelem bez paměti (30,4 proti 27,8 %) |
| Šachovnice s jednou položkou tabulky na skupinu vah, učená se sítí (série G3a, uzavřena 2. 1. 2027; jedno losování, 19 běhů) | při stejných megabajtech jen +2,3 bodu proti přesné síti (46,3 proti 44,0 %; mez 15 bodů); při šířce 128 odvodí 62,5 % (mez K1 chtěla 95 %; přesná síť stejné šířky 99,9 %) a je pod přesnou sítí podobné velikosti (71 až 85 %); známé tři hodnoty váhy jsou na megabajt lepší (38,4 % při 0,066 MB; 65,5 % při 0,148 MB proti 62,5 % při 0,185 MB); součet dvou položek v této staré podobě je horší než jedna (21,8 a 37,1 % proti 30,1 a 46,3 %; mez K6 nevyšla); jedna společná tabulka pro celou síť stačí (mez K5 vyšla) | skupiny po 4 vahách, 256 položek, 2 bity na váhu, jedna tabulka od prvního kroku, tři vrstvy, šířka do 128, 32 milionů otázek, svět pravidel s pamětí | **delší učení:** síť se šachovnicí se na konci ještě učila (+6 bodů za poslední čtvrtinu; 62,5 % není ustálené číslo), přesná síť je ve stejném rozpočtu na 99,9 %; tabulka zapnutá až po části učení; váha jako součet více políček (G3b); šachovnice v dílech pyramidy (G16); větší sítě a skutečný jazyk |
| Váha jako součet několika políček tabulky, učená se sítí od prvního kroku nebo zapnutá v polovině učení (série G3b, skončila 2. 1. 2027 v 03:58 UTC; jedno losování, neustáleno; čeká na oponenta) | neškáluje: 2 / 4 / 6 / 8 políček odvodí 22,0 / 34,9 / 32,1 / 11,3 %, 12 a 20 políček 15 až 16 %; nejlepší podoba (34,9 % při 0,111 MB) je pod přesnou sítí stejné velikosti (44,0 %); známý postup „doučit přesnou síť, převést na hrubé váhy, doučit“ má 90,6 % při 0,205 MB a 53,3 % (roste) při 0,110 MB; zapnutí tabulky v polovině učení shodí síť z 87 % na 28 % | svět pravidel s pamětí (60 000 věcí, 200 pravidel), šířka 96, tři vrstvy, skupiny po 8 vahách, seznamy po 16 políčkách (i po 4 a po 2), jedna společná tabulka, 1 až 2 bloky po 32 milionech otázek, jedno losování; delší součty a druhé bloky nedoběhly | převod **hotové** sítě na součet políček (převzato u velkých modelů, B14; v našem světě neměřeno); šachovnice uvnitř dílů pyramidy (G16) cestou „doučit, potom převést“; měřidlo zaplnění tabulky jako signál růstu (funguje) |
| Zákon jako postup ze tří známých úkonů čtený z paměti, odpověď jedním kouskem bez mezikroků (série G18, třetí vlna, 2. 1. 2027 04:46 UTC; jedno losování, procesor; čeká na oponenta) | přesná síť i síť na 1 bit zůstaly po celé učení na úrovni hádání (odvození 6,7 a 6,5 %, hádání 6,25 %; fakta 100 %); meze Z8 a Z10 nesplněny; data v pořádku (odpověď jde přepočítat ze vstupu) | 3 vrstvy, šířka 64, 4 hlavy, 4 mil. otázek, 2 000 zákonů z 4 096 možných receptů, 16 základních úkonů, přesné i 1bitové váhy | táž úloha s psanými mezikroky (převzatý postup; dodatek s mezemi Z13 až Z16, běží); delší učení a hlubší síť s přímou odpovědí |
| „Vím / nevím“ doučené do hotových modelů malými přídavnými váhami a pyramida podle velikosti z hotových modelů (série G13, celá, 2. 1. 2027; čeká na oponenta) | patro 14 mld. si nechá 41,2 % otázek místo 38,9 % (mez +10 bodů); úspora 1,40× proti 1,35× při stropu 7,3× až 8,0×; víc pater škodí (dvě patra 1,26×, všech pět 0,91× až 0,97×); znamení třídí na 0,67 až 0,80, jen o 0,01 až 0,03 lépe než prostý odstup; křivka učení plochá od třetiny; ze sedmi mezí vyšla jen pojistka V7 | hotové modely Qwen1.5 s 0,5 až 14 mld. vah, doučení na 7 300 otázkách s výběrem ze 4 možností, znamení učené na vlastní správnosti, jeden práh pro všechny obory, vrcholy 14 až 110 mld. vah, modely zvlášť | patra učená jako pyramida od začátku; znamení opřené o paměť nebo o výpočet mimo síť; znamení učené na shodě s vrcholem; pyramida po oborech (G14, G16); otázky s volnou odpovědí; vrcholy nad 110 mld. vah |
| Předání výš podle toho, jestli odpověď potvrdí paměť podobných otázek (pohled na díru E-20 na datech G4t, 2. 1. 2027; čeká na oponenta) | potvrzení pamětí třídí studentovy správné odpovědi od špatných jen na 0,57 až 0,58 (mez 0,80), hůř než pouhá blízkost záznamu (0,59 a 0,63); pyramida neušetří nic (nejvýš 1,17× při ztrátě 1,95 bodu; strop 2,7× až 3,8×) | hotový student Qwen3 1,7 mld. vah (a model se třemi hodnotami váhy, 4 mld.) doučený číst paměť; paměť 10 000 neověřených odpovědí modelu se 14,8 mld. vah na jiné otázky téhož proudu; otázky s volnou odpovědí; tři předložené záznamy | paměť, která drží přímo potřebný fakt (odstavce encyklopedie, svět pravidel); paměť o řád až dva větší; síť učená od začátku s vrstvami jistoty |
| Naučené čtení paměti podobných otázek jako cesta, jak z provozu dohnat větší model (série G4t, oba studenti, 2. 1. 2027; čeká na oponenta) | žádná z mezí T1 až T5 nevyšla na obou proudech: čtenář s pamětí 15,0 a 30,7 %, nenaučený se stejnou pamětí 13,2 a 25,7 % (+1,8 a +5,0; mez 5), student „do vah“ bez paměti 13,5 a 27,3 % (+1,45 a +3,35; mez 3), větší model 27,8 a 53,6 %; desetkrát víc provozu přidá 2,5 až 4 body; student nepřevezme žádnou část provozu při kvalitě většího modelu | hotový Qwen3 s 1,7 mld. vah a hotový model se třemi hodnotami váhy se 4 mld. vah, doučení malými přídavnými maticemi (17 a 33 milionů čísel), 10 000 otázek provozu s neověřenými odpověďmi neupraveného modelu se 14,8 mld. vah, otázky s volnou odpovědí, tři záznamy v zadání | paměť ověřených faktů a odstavců (G1: +26 bodů); **provoz s opakujícími se úlohami: na 9 až 13 % otázek, kde paměť odpověď obsahovala, zvedla oba studenty z 34 až 41 % na 71 až 80 % i bez doučení (váhy na 59 až 70 %); celkový rozdíl je malý kvůli malému pokrytí, ne kvůli slabému čtení** (pohled bez mezí); síť učená s pamětí od začátku; delší provoz a převod do vah po kolech. Druhý student (tři hodnoty váhy, 4 mld. vah): mez T1 také nevyšla (+1,3 a +2,3 bodu) |
| Paměť sama místo sítě (tabulka četností) | končí pod nejmenším skutečným jazykovým modelem | tabulka posledních pěti bajtů, 10 MB textu | – |
| Směrování, přepojování spojů a dvojí průchod (kola R01–R09) | čtyřikrát nula, kontroly v šumu | sítě s 22 tisíci až 5 miliony vah, učené minuty na procesoru (R09: 196 608 znaků za celý trénink; i dvakrát větší běžná síť tam vyšla hůř); čtyři malé přídavné matice, osm směrů | **váha s více hodnotami podle dotazu a koeficient směru učené do hloubky na větší síti** (původní myšlenka majitele; série G17, deník 15, kap. 18) |
| Rozdělení paměti na obory, pyramida tabulek, růst a spánek (R11–R16) | při stejné velikosti 0,4 až 1,8 % a několikrát pomaleji | bajtové tabulky četností plněné počítáním, **bez neuronové sítě, která by se s pamětí učila**; předpověď dalšího bajtu, 10 MB textu | **naučená podoba:** síť učená s pamětí rozdělenou do buněk, která roste dělením plných buněk (série G15); jedna adresa pro síť i paměť (nový prvek 1) |
| Ručně psané interprety a umělé úlohy jako důkaz o jazykových modelech (R17–R18) | stejný výsledek dá ručně napsaný program | – | – |
| Původní návrh ADN („koule se stěnami“, verze 0) | nikdy netrénováno; nahrazeno tímto plánem | – | – |
| Paměť řešených úloh **jen přiložená** k hotovému hrubému modelu (bez učení) jako náhrada ztracené úvahy (G19, 2. 1. 2027) | hrubý model s pamětí zůstal 11,4 a 5,6 bodu pod přesným bez paměti (mez 1 bod); u 1,7 mld. vah mu paměť uškodila (73,0 → 68,2 %), u 4 mld. vah pomohla jen na hraně šumu (84,2 → 85,6 %); podobné ukázky nebyly lepší než náhodné | veřejné modely bez jakéhokoli učení: Qwen3 a jeho dvojče se třemi hodnotami váhy (1,7 a 4 mld. vah); 500 slovních úloh GSM8K; čtyři řešené úlohy v zadání, adresa vyhledávačem e5-base-v2; jedno losování | **učená podoba** (hrubý model doučený paměť číst, G19t běží); větší hrubé modely (u 4 mld. vah už neškodí); jiné druhy úloh; jiný počet a výběr ukázek; paměť pravidel místo celých řešení |
| Paměť faktů jako cesta k hrubým vahám **bez ztráty**, když pravidla leží ve vahách (G12, 2. 1. 2027) | síť s pamětí ztrácí proti své přesné podobě 12,2 bodu při 4 bitech, 59,5 při 2 bitech a 76,5 při 1 bitu (meze Q1, Q2, Q4 nesplněny); nejmenší soubor pro 90 % je s pamětí i bez ní přesná síť | umělý svět 5 000 a 2 000 věcí, 200 pravidel **ve vahách**, síť 3 vrstvy šířky 64, paměť jen na fakta, jedna společná tabulka K hodnot s měřítkem řádku, učeno od prvního kroku; jedno celé losování, druhé neúplné | pravidla **v paměti** (G18: síť na 1 bit je čte na 100 %); při stejných megabajtech paměť pomáhá i tady (87,3 proti 55,8 % při 0,10 MB); skutečný jazykový model (G12b); 10 000 věcí; doučení hrubosti až po naučení (ne od prvního kroku) |

## 8. Co pustit na grafické kartě

Tento stroj má 4 procesorová jádra a žádnou kartu. Bez karty jde měřit nové prvky v malém a na hotovém Qwenu;
nejde doučit Qwen.

| | Co | Druh | Stav |
|---|---|---|---|
| G1 | Qwen doučený s pamětí ve vrstvách jistoty a s koeficientem, na skutečných otázkách | nový prvek 2 (díra A-5) | **hotovo 1. 1. 2027** (až na jeden krok u 7 mld. vah, který se pouští znovu na větší kartě), výsledky v [dokumentu 15](docs/15-adn-r-vyzkumna-vetev.md), kap. 5: G2 až G5 vyšly (ověřenému záznamu model uvěří v 93,2 %, kontrola 45,2 %; vlastní znalost proti mylné domněnce udrží o 20,9 bodu častěji; koeficient sedí do 2,6 bodu; model s 1,5 mld. vah, pamětí a hrubými vahami 31,3 % proti neupravenému se 7 mld. vah 27,8 %). G1 nevyšla: správných odpovědí při nejvýš 3 % chyb jen o 1,2 bodu víc. Vrstvy jsou pojistka důvěry, ne zdroj přesnosti |
| G1b | Svět pravidel v několika velikostech sítě a na třech losováních; dva veřejné modely stejné velikosti, jeden s pamětí a druhý bez, doučené na skládání faktů; naše dvě sítě ze světa faktů na třech pořadích učení | nový prvek 4 (díra A-2) | běží na kartách od 1. 1. 2027 ([run2.sh](gpu/run2.sh)). Řada síly rušení paměti byla stažena: je známá z cizích měření. **Svět pravidel je hotový (tři losování, 54 běhů):** síť s pamětí odvodí na neviděných dvojicích 94 až 100 % od 0,37 MB, stejná síť bez paměti 6 až 19 % (mez N1 vyšla u všech šesti velikostí); paměť nenahradí příliš malou síť (0,07 MB: 34 až 36 %); skládání dvou pravidel při 32 milionech otázek nevyšlo (7 až 44 %, mez 50 %), jedna síť ho zvládla skokem na konci učení (94 %), proto navazuje delší běh (mez N3b). Dva veřejné modely (dvojčata): u tří kroků se model učený s fakty v paměti učí skládání rychleji (57,6 proti 45,0 %, mez N5 splněna), u dvou kroků rozdíl není, čtyři kroky ještě poběží. **Po oponentuře:** proč síť bez paměti neodvozuje, není rozhodnuto (chybuje i tam, kde fakta napsala správně: 10 až 42 % místo 99,6 až 100 %; a nebyla doučená); rozhoduje série G1c. Podrobně dokument 15, kap. 6. |
| G1c | **Fakta, nebo odvozování?** (návrh oponenta). Svět pravidel; počet věcí, jejichž fakta musí síť bez paměti držet ve vahách, roste od 2 000 do 60 000 při stejné síti a stejných pravidlech. Síť bez paměti se nejdřív naučí fakta a pak pravidla. U každé sítě se měří odvozování se správně dodanými fakty. Rozhodne, jestli fakta ve vahách berou odvozování místo, nebo jde o potíž učení. | nový prvek 4 (díra A-2) | připraveno: [run1c.sh](gpu/run1c.sh), meze C1 až C6 v [dokumentu 15](docs/15-adn-r-vyzkumna-vetev.md), kap. 13; malá zkouška prošla. **Hotovo 2. 1. 2027 v 01:51 UTC: tři losování, 114 běhů, žádný nespadl, stroje smazané.** C1 číselně vyšla ve všech třech (100 proti 19,5 / 7,1 / 21,6 %), C6 ve všech třech; C1 až C3 bez formálního verdiktu (ustáleno jen 10 z 36 běhů bez paměti). Příčinu rozhoduje G1d |
| G1d | **Množství k zapamatování, nebo jen pomalé učení?** (návrh oponenta, část 2; hlavní priorita). Svět pravidel s oddělenými generátory (stejná pravidla ve všech bězích losování), síť šířky 64, 10 000 věcí: fakta podle jednoduchého pravidla, napůl náhodná, náhodná ve vahách, náhodná v paměti; učení v blocích do ustálení; obrácené pořadí (síť, která už odvozuje, si uloží fakta do vah); 2 000 a 5 000 věcí se stejnými pravidly. | návrh oponenta; předpis U1, U29, U30 | **běží:** losování 0 od 2. 1. 2027 01:15 UTC (stroj `adn-g1dw0`, pojistka 07:15), losování 1 od 02:02 UTC (`adn-g1dw1`, pojistka 08:02); meze D0 až D5 (deník 15, kap. 19) až po ustálení. Průběžně po prvním bloku (losování 0, neustáleno): s pamětí 99,4 %; bez paměti podle toho, kolik si síť musí pamatovat: nic 99,1 %, 2 000 věcí 95,8 %, polovina z 10 000 věcí 85,9 %, 5 000 věcí 56,6 %, 10 000 věcí 24,4 % (odvozování se začalo zvedat, až když síť fakta doukládala). Druhý blok (03:10 UTC): s pamětí 99,9 % (ustáleno), nic k zapamatování 99,7 % (ustáleno), 2 000 věcí 97,8 %, polovina 95,4 %, 5 000 věcí 79,2 %, 10 000 věcí 72,1 %: sítě bez paměti dohánějí, zatím jde o pomalejší učení, ne o trvalou mez. Obrácené pořadí: síť, která odvozovala na 99,4 %, po uložení faktů do vah odvozuje na 6,0 %; při společném učení se odvozování vrací (61,9 % po prvním bloku, roste) **CELÁ (05:54): dvě losování, stroje smazány. D0 splněna, D1 nesplněna, D2 nesplněna, D3 a D5 nesplněny jako obecné tvrzení, D4 první půlka splněna (zapomínání), druhá neprůkazná. Závěr: pomalejší a nespolehlivé učení, ne trvalá mez místa (deník 15, kap. 19).** |
| G12 | **Kolik přesnosti vah síť potřebuje, když fakta držet nemusí** (oponentův návrh hlavní osy). Svět pravidel, sítě učené od nuly: bity na váhu 16, 8, 4, 2, 1 × bez paměti, s pamětí, s nespolehlivou pamětí, s pamětí s vrstvami jistoty. Potom totéž na jazykovém modelu učeném od nuly (10, 30, 100 mil. vah). | nový prvek 3 a 4 (díry B-1, B-7) | **první vlna připravená** (1. 1. 2027, 23:45 UTC): kód, skript `run12.sh`, meze Q0 až Q4 (deník 15, kap. 20): váhy na 16, 4, 2 a 1 bit učené od prvního kroku, s pamětí a bez ní, 5 000 a 2 000 věcí, učení do ustálení. **Losování 0 běží na kartě od 2. 1. 2027 01:28 UTC** (stroj `adn-g12w0`, pojistka 06:28); losování 1 běží od 01:52 UTC (stroj `adn-g12w1`, pojistka 06:51); přesná síť s pamětí ustálená na 99,5 % (98,5 % už po prvním bloku 32 mil. otázek), bez paměti 13,4 → 71,8 → 84,5 → 90,9 % po čtyřech blocích, neustáleno (losování 1: 17,4 % proti 95,4 % po prvním bloku); **hrubé sítě s pamětí po prvním bloku (03:00 UTC, neustáleno): 4 bity 62,8 %, 2 bity 39,4 %, 1 bit 20,0 % proti 98,5 % u přesné; hrubá síť bez paměti (4 bity) 16,4 %; výklad: kapacita (pravidla jsou tabulky ve vahách, hrubá síť je menší soubor), viz deník kap. 20**; jen ukládání faktů bez paměti: 1 bit 52 %, 2 bity 90 %, 4 bity 99 % (s pamětí vždy 100 %); třetí losování čeká na kredit; nespolehlivá paměť a vrstvy jistoty ve druhé vlně. Jazykový model učený od nuly na skutečném textu (most z umělého světa k první metě) následuje po verdiktu první vlny; rešerše 2. 1. 2027 znovu nenašla síť učenou od začátku s hrubými vahami a pamětí zároveň. **První vlna uzavřena 07:19:** losování 0 celé po 4 blocích klíčové dvojice, losování 1 neúplné (stroje smazány 06:53 a 07:04); verdikty Q0 splněno, Q1 nesplněno, Q2 nesplněno, Q3 nerozhodnuto, Q4 nesplněno; kladný vedlejší výsledek při stejných megabajtech (87,3 proti 55,8 %); tabulka a výklad v deníku kap. 20 |
| G18 | **Zákony v paměti** (majitelova druhá vrstva paměti: přepisovatelné zákony; vzniklo z výkladu G12). Svět pravidel jako v G12, ale paměť drží i pravidla: síť čte záznam věci, napíše vlastnosti, paměť jí vrátí řádek pravidla pro hodnotu, kterou sama napsala, a síť z něj vybere buňku; u dvou kroků další čtení. Sítě přesné a na 1 bit, šířky 64, 32 a 16; kontrola bez zákonů v paměti. Zkoušky: nevyptané dvojice, pravidla, která v učení vůbec nebyla, přepsaný zákon, dva kroky. Program `experiments/vetev/laws.py`. Převzato: pravidlo podané v zadání síť použít umí ([2310.07064](https://arxiv.org/abs/2310.07064), [2210.05675](https://arxiv.org/abs/2210.05675)). Nové: síť učená od nuly s hrubými vahami, megabajty, zákon zapsaný a přepsaný po učení. | Z0 platnost (přesná síť ≥ 95 %); Z1 síť na 1 bit šířky 64 ≥ 95 % (se zákony ve vahách měla 20 %); Z2 soubor ≤ 0,02 MB (18× menší) ≥ 95 % a dva kroky ≥ 90 %; Z3 nová pravidla ≥ 90 %, přepsaný zákon podle paměti ≥ 90 %; Z4 dva kroky ≥ 90 % (deník 15, kap. 21) | **první vlna na procesoru od 03:25 UTC; první dvě sítě doběhly (03:46 UTC, 4 mil. otázek, jedno losování): **síť na 1 bit šířky 16 má soubor 0,0064 MB (57× menší než přesná síť šířky 64 se zákony ve vahách, 0,369 MB) a odvodí 100 %, zákon zapsaný po učení 100 %, přepsaný zákon 100 % (podle starého 0 %), dva kroky 99,7 %; výpočet na otázku 0,43×**. Přesná síť šířky 16 (0,038 MB) totéž, ale dva kroky na nových zákonech jí na konci učení spadly z 99,8 na 60,2 %. Výhrada: pravidla tohoto světa jsou tabulky a adresu zákona dává paměť.** **Verdikty první vlny (04:24 UTC, jedno losování, před oponentem): Z0 vychází (přesná síť šířky 64: 100 %); Z1 vychází (1 bit šířky 64: 100 %); Z2 vychází (1 bit šířky 16: 0,0064 MB, 100 % a 99,7 %; šířka 32: 0,0141 MB, 100 a 100 %); Z3 vychází (nový zákon 100 %, přepsaný 100 %, podle starého 0 %); Z4 vychází u sítě na 1 bit (100 / 100 %), u přesné sítě těsně ne (nová pravidla 84,4 %, mez 85 %).** Sítě na 1 bit čtou nové zákony spolehlivěji než přesné (od naučení 100 % v každém měření; přesné kolísají 60 až 100 %). **Kontrola bez zákonů v paměti (04:43):** táž síť na 1 bit šířky 64 odvodí jen 12,9 %, nový zákon 6,4 % (hádání 6,25 %): rozdíl dělá paměť zákonů. **Zákon jako postup ze tří známých úkonů, odpověď jedním kouskem (třetí vlna, 04:46): nevyšlo, Z8 a Z10 nesplněny:** přesná síť i síť na 1 bit zůstaly po 4 mil. otázek na úrovni hádání (6,7 a 6,5 %); zavřeno v konfiguraci 3 vrstvy, šířka 64, 4 mil. otázek, bez mezikroků (kap. 7). Podle předem zapsaného pravidla následoval dodatek: síť píše mezikroky (převzatý postup; meze Z13 až Z16 zapsané 04:42 před během). **Dodatek s psanými mezikroky (05:22): vyšlo, Z13 až Z16 splněny.** Přesná síť i síť na 1 bit šířky 64 (0,3725 a 0,0339 MB) mají 100 % ve všem: odvození, zákon, který v učení nebyl (400 receptů, které síť nikdy neviděla), přepsaný zákon (podle starého 0 %) i dva kroky; bez receptu v paměti 6,1 % (hádání). Síť na 1 bit potřebuje asi 4× víc otázek (100 % po 2 mil.), soubor má 11× menší. Zákony jako postupy stojí v paměti 0,003 MB (2 000 receptů), jako tabulky 0,256 MB (85× víc); otázka na dva kroky má 24 kousků místo 44 (1,9× méně výpočtu než tabulky). Jedno losování, umělý svět, před oponentem. Druhá vlna s mezemi Z5 až Z7 (zapsané 03:36 před během): 2 000 zákonů se stejnou sítí; čtyři podobné řádky, z nichž si síť správný najde sama; nejmenší čtenář. **Čtvrtá vlna CELÁ 06:50:** J0 až J5 splněny (rozdíl jistoty od skutečnosti mimo učení 1,9 a 2,2 bodu; mez 8). **Pátá vlna** (dva svědci, `v64x`, `v64b`) ve frontě od 06:49. **Z5 splněno (07:28):** desetkrát víc zákonů (2 000), stejná síť na 1 bit šířky 64 (0,0363 MB): nové zákony 100 %, nevyptané dvojice 100 %, dva kroky 100 %; soubor 5,6× pod hranicí, pod kterou by síť se zákony ve vahách nemohla jít (nejmenší čtenář šířky 16: 32×). **Pátá vlna CELÁ (08:15):** přesná síť splnila K0 až K5 (jistota ze dvou svědků 1,7 bodu od skutečnosti; souhlas zvedá, odpor snižuje); síť na 1 bit odpovídá správně, ale K2 až K5 nesplnila (9,7 bodu, druhého svědka čte slabě) a jednou se prodlužuje na 16 mil. otázek. |
| G19 | **Vrátí paměť řešených postupů hrubému modelu úvahu?** Zákony v paměti na skutečných modelech: veřejný model se třemi hodnotami váhy a jeho přesné dvojče (dvojice ze série G2, nic naše; 1,7 a 4 mld. vah), stejných 500 slovních úloh jako v G2. Tři podání: úloha sama; čtyři náhodné řešené úlohy (kontrola); čtyři nejpodobnější řešené úlohy z paměti postupů (7 473 řešených úloh učicí části, adresa naučeným vyhledávačem). Převzato: hrubé váhy berou hlavně počty a úvahu a krátké cílené doučení je vrátí (B17); řešené příklady v zadání modelům pomáhají, přínos podobnosti je sporný. Nové (díra E-23): kolik ze ztráty hrubého modelu vrátí paměť postupů bez změny vah. Předzkouška bez učení (pravidlo 12); učená podoba je G18 a druhý stupeň G12. Program `gpu/g19.py`, `gpu/run19.sh`, ovládání `gpu/g19.sh`. | V0 platnost (úloha sama dá do 2 bodů čísla z G2); V1 hrubý model s pamětí postupů nejvýš 1 bod pod přesným bez paměti (soubor 7,5× menší, stejná úvaha); V2 ztráta hrubého proti přesnému se s pamětí zmenší aspoň na polovinu; V3 podobné příklady aspoň o 2 body nad náhodnými (deník 15, kap. 22; zapsáno 04:36 UTC před prvním během) | **běží na kartě** (stroj `adn-g19`, A40, od 05:15 UTC, pojistka 06:35). Průběžně 05:44: `q17` (přesný, 1,7 mld. vah, 3 441 MB) úloha sama 79,6 / náhodné 79,6 / nejpodobnější 78,4 %; `t17` (hrubý, 456,9 MB) úloha sama 73,0 / náhodné 72,4 / nejpodobnější **68,2 %** (05:55; V0 sedí pro oba; V1 až V3 pro tuto velikost nevycházejí); `q4` běží (úloha sama 91,2 %, sedí s G2), potom `t4`. Dříve: **předáno k puštění** (2. 1. 2027 05:03 UTC; pomocník ji pustí na jeden stroj s pojistkou 80 minut, jen když mu součet nechá na účtu aspoň 3 USD): malá zkouška celého skriptu na procesoru prošla, výpočet verdiktů ověřen na umělých výsledcích, zkouška ovládání karet prošla; odhad 1 USD **Doplněno 06:26:** `q4` celý: 8 044,9 MB, 91,2 / 90,4 / 90,0 %; `t4` běží (konec asi 06:30). **CELÁ 06:38 (stroj smazán 06:36):** `t4` (hrubý, 1 068 MB) 84,2 / 86,8 / 85,6 %. V0 splněna, V1 až V3 nesplněny u obou velikostí: slepá cesta s konfigurací v kap. 7, pokyn U41; výsledky v `experiments/vetev/results/g19/w0/`. |
| G19t | **Hrubý veřejný model doučený číst paměť postupů** (učená podoba G19, pravidlo 12). Veřejný model se třemi hodnotami váhy (1,7 mld. vah, 457 MB) a jeho přesné dvojče (3 441 MB); váhy modelu se nemění, učí se jen malý přídavek (asi 35 MB) na 7 473 řešených úlohách; čtyři ramena: hrubý a přesný × „s pamětí postupů v zadání“ a „úloha sama“; dvě kola, stejných 500 úloh jako G2 a G19. Převzato: krátké cílené doučení vrací zhrubenému modelu počty (B17, u 4 bitů), nízkohodnostní přídavek, doučení s dohledanými ukázkami. Nové: tři hodnoty váhy × paměť postupů × doučení, proti přesnému dvojčeti se stejným doučením (díra E-23) | T0 zkouška chodu; **T1 hrubý čtenář s pamětí aspoň 78,6 %** (nejvýš 1 bod pod nedoučeným přesným modelem, 79,6 %) při 7× menším souboru; T2 paměť přidá aspoň 2 body nad samotné doučení; T3 po stejném doučení je hrubý nejvýš 3,3 bodu pod přesným (meze zapsané 2. 1. 2027 05:59 UTC před prvním během, deník kap. 23) | **předáno ke spuštění** (06:24 UTC; jeden stroj A40, pojistka 3,5 h, nejvýš asi 1,5 USD, až po smazání stroje G19 a jen když na účtu zbude aspoň 3 USD). Zkouška celého skriptu v malém na procesoru prošla, výpočet verdiktů ověřen na umělých výsledcích, zkouška ovládání karet prošla **Na kartě od 06:37** (stroj A40, pojistka 2,5 h místo 3,5 h kvůli rezervě 3 USD: jistě se stihne T1 a T2, T3 nejspíš až po dobití). První start spadl na omezení stahování z Hugging Face (není to chyba programu); oprava skriptu odeslána 06:59 (deník kap. 23). **Stav 07:19:** rameno bez paměti `t17p` po prvním kole 57,4 % (neučený 73,0 %); rameno s pamětí `t17m` spadlo po 4 minutách na nedostatek paměti karty (chyba pojistky v programu, oprava `d3c41057`, ověřená náhradou modelu); nový start 07:2x, `t17m` asi do 08:30, potom první kolo `q17m` do pojistky 09:08. **07:28:** `t17p` celé: po druhém kole 61,2 % (11,8 bodu pod neučeným), s pamětí 57,6 %; `t17m` učí od 07:16. **Druhá vlna (vlastní ověřená řešení jako paměť i cíle; meze W0 až W4 v deníku kap. 23) je napsaná a zkouší se v malém**; poběží na stejném stroji hned po `t17m`. |
| G19u | **Paměť postupů a cíle doučení z vlastních ověřených řešení** (navazuje na G19 a G19t; samozdokonalování: systém si ukládá vlastní ověřenou práci). Přesné dvojče nebo větší model vyřeší učicí úlohy, ponechají se jen řešení se správným výsledkem; ta jsou (a) záznamy paměti postupů pro hrubý model bez učení, (b) cíle krátkého doučení, (c) obojí. Převzato: vlastní řešení modelu jako ukázky ([Auto-CoT](https://arxiv.org/abs/2210.03493)), destilace z většího modelu. Nové: u modelu se třemi hodnotami váhy, s megabajty, jako paměť, která roste provozem | meze se zapíší před prvním během (po výsledku ramene s pamětí G19t) | navrženo 07:19; po dobití kreditu |
| G20 | **První hromada na skutečném modelu napříč druhy úloh**: hrubý veřejný model (457 MB) + jeden malý přídavek (asi 35 MB) doučený číst paměť faktů i paměť postupů, proti přesnému dvojčeti (3 441 MB) na znalostech s pamětí, dvou faktech a počtech (sady G2 a G19 beze změny). Převzato: B2, B3, A3, B17, B18. Nové: jeden hrubý model, jeden přídavek, obě paměti, víc druhů úloh, megabajty, kontrola, že se nic nerozbilo | **H1: na každé ze tří hlavních podmínek nejvýš 1 bod pod přesným dvojčetem** (aspoň 42,4 / 45,3 / 78,6 %) při 7× menším souboru; H2 bez paměti ztráta nejvýš 2 body; H3 přesné dvojče se stejnou hromadou nejvýš 3,3 bodu nad; H4 aspoň na jedné podmínce 5 bodů nad přesným (zapsáno 2. 1. 2027 07:05 UTC, deník kap. 24) | program `gpu/g20.py` napsaný, příprava dat prošla zkouškou v malém; část s počty se upraví podle G19u (vlastní ověřená řešení místo vzorů sady); po dobití kreditu, asi 2,5 až 3 USD |
| G12b | **Druhý stupeň G12: jazykový model učený od nuly na skutečném textu** (WikiText-103, 153 mil. kousků textu). Sítě s 12, 42 a 105 mil. vah; váhy přesné, se třemi hodnotami a s 1 bitem (jedna společná tabulka od prvního kroku); každá síť čte 128 kousků vlastního předchozího textu a před nimi buď dva dohledané úseky paměti, nebo ještě starší vlastní text (stejný výpočet, vstup 384 kousků). **Paměť drží zbytek téhož článku**: každý šestnáctý blok textu se nikdy neučí ani není v paměti a na něm se čtou meze (známé články); vedle toho nové články, které v paměti nejsou. Měří se bity na kousek textu, megabajty sítě, zvlášť okna bez překryvu s pamětí, vzácné a běžné kousky, náhodní sousedé a zápis nového textu do paměti bez učení. | nový prvek 3 a 4 (díra B-1); převzaté A18, B11 | **připraveno, čeká na kredit** (2. 1. 2027, 02:55 UTC): program `experiments/vetev/memtext.py`, skript `gpu/run12b.sh`, obal `gpu/g12b.sh`; meze L0 až L6 zapsané před prvním během (deník 15, kap. 20). **Návrh opraven ve 02:45 až 02:50 UTC, před prvním během** (první znění dávalo do paměti jen cizí články a paměť nahrazovala vlastní text okna; znění mezí se nezměnilo, důvody a rozdíl jsou v deníku). Celý skript pro kartu proběhl v malém na procesoru (2. 1. 2027, 03:03 UTC: stažení textu, počty kousků přesně, kontrola rozložení, šest maličkých sítí, tabulka mezí). První vlna: velikosti 12 a 42 mil. vah, 12 běhů, jeden průchod textem (134 mil. cílů), odhad 6 až 9 USD; nejdřív jen menší velikost (asi 1,5 USD) |
| G2 | **Hromada z převzatých dílů** na veřejných modelech, bez učení: neupravený Qwen3 (0,6 až 8 mld. vah), veřejný model se třemi hodnotami váhy stejné velikosti, malý čtenář učený na dodaný text; každý bez paměti a s pamětí. Jedno číslo kvality a megabajty pro všechny řádky, potom vždy jeden díl vyjmout. Na ní otázka 1 z kapitoly 4: vrátí paměť modelu se třemi hodnotami váhy znalosti, o které přišel? | převzatá stavba; nové jsou otázky 1 a 2 z kapitoly 4 | **hotovo 1. 1. 2027 (8 modelů z 9)**, výsledky v [dokumentu 15](docs/15-adn-r-vyzkumna-vetev.md), kap. 7: M3 a M6 vyšly (paměť vrátí hrubému modelu se 4 mld. vah 68 % ztracených znalostí; hrubý model s pamětí má o 29 až 35 bodů víc než stejně velký přesný bez paměti; malý čtenář s pamětí je o 18,8 bodu nad modelem s 8 mld. vah bez paměti). Hrubé váhy stojí 6,6 až 7,0 bodu na slovních úlohách. M1, M2, M4, M5 čekají na největší hrubý model (nestáhl se, došel disk; pouští se znovu s větším diskem) |
| G3 | Jádro na uvažování učené v hrubých vahách spolu s pamětí. Dvě podoby hrubých vah vedle sebe, obě učené: tři hodnoty váhy (převzaté) a váha jako součet čísel z adresované tabulky (majitelova šachovnice; díra B-7). Otázka: o kolik bitů na váhu jde jít níž, když fakta drží paměť. | nový prvek 3; díry B-1, B-7 | po G2; práce z dokumentu 16 (B14, B15) přečteny 1. 1. 2027; první část je série G3a |
| G3a | **Šachovnice učená se sítí od prvního kroku** (majitelova podoba: váhy jsou adresy do jedné tabulky čísel, každé číslo v ní stojí jednou). Svět pravidel s pamětí: síť se šachovnicí při 2 bitech a 1 bitu na váhu proti přesné síti při stejných megabajtech; jedna tabulka pro celou síť proti tabulce pro každou matici; součet dvou položek proti jedné; pro srovnání tři hodnoty váhy. V malém světě totéž s pamětí a bez ní. | nový prvek 3; díra B-7 | **uzavřeno 2. 1. 2027 v 02:00 UTC (jedno losování, 19 velkých běhů, 32 milionů otázek, sítě neustálené):** K1, K2, K3 a K6 nevyšly, **K5 vyšla (jedna společná tabulka stačí)**, K4 a K7 nečteny; známé tři hodnoty váhy jsou na megabajt lepší; meze a čísla v [dokumentu 15](docs/15-adn-r-vyzkumna-vetev.md), kap. 11; dál rozhoduje G3b |
| G3b | **Kolik políček tabulky se sčítá do váhy** (majitel: součet 2, 6 nebo 20 políček je klíčové škálování). Svět pravidel s pamětí, síť učená s tabulkou od prvního kroku: skupina 8 vah jako součet 2, 4, 6, 8, 12 a 20 políček (1 až 10 bitů na váhu), při stejných bitech hodně malých seznamů proti málo velkým, a přesná síť převedená po učení na 4 a 2 bity jako srovnání. Meze P1 až P5. Dodatek 2. 1. 2027 (před přečtením prvního běhu se součtem): každá podoba se doučuje po blocích do ustálení (P7), převod s doučením 1 % a 5 % jako silnější soupeř (P5b), tabulka zapnutá v půlce učení (P6). | deník 15, kap. 11; díra B-8 | **skončeno 2. 1. 2027 v 03:58 UTC** (losování 0, stroj smazán kvůli zůstatku, výsledky a nedoběhlé křivky v `results/g3b/w0`). Vlastní podoby: součet 2 / 4 / 6 / 8 políček 22,0 / 34,9 / 32,1 / 11,3 % (0,062 až 0,207 MB), 12 a 20 políček 15 až 16 % (nedoběhly), druhé bloky bez zlepšení (4 políčka 34,6 %); tabulka zapnutá v polovině učení: 4 políčka 30,7 %, 8 políček 51,3 % ve třech čtvrtinách. Soupeř (převod hotové sítě a doučení): 87,4 → 90,6 % při 4 bitech, 27,3 → 53,3 % při 2 bitech. Meze: P1, P2, P3, P5b nevychází; P5 vychází; P4 a P6 nerozhodnuto; P7 všude „nedoučeno“. **Závěr (před oponentem): od prvního kroku ani od poloviny učení ne; do stavby převod hotové sítě (B14).** Kap. 7 |
| G4 | **Potřebuje malý model s rostoucí pamětí větší model čím dál méně?** Předzkouška bez učení (pravidlo 12): dva proudy skutečných otázek (dotazy z vyhledávače 50 tisíc, kvízové otázky 88 tisíc); paměť po N otázkách drží prvních N s odpověďmi; větší model Qwen3 se 14,8 mld. vah, studenti Qwen3 0,6 / 1,7 / 4 mld. vah přesní a se třemi hodnotami váhy. Při šesti velikostech paměti: kolik otázek si malý model vezme sám při stejné kvalitě celku. Čtyři varianty podle toho, co paměť drží: vlastní odpovědi potvrzené hodnotitelem (jen verdikt); odpovědi většího modelu (oprava); jen potvrzené odpovědi většího modelu (vrstva jistoty); správné odpovědi (strop). Kontroly: náhodné záznamy, nejbližší uložená odpověď doslova. Brána se volí s pamětí na zvláštních otázkách. Učený tvar (čtenář doučený na paměť) je série G4t. | nový prvek 2b a otázky 5 a 7 z kapitoly 4; díry D-2, D-3, D-6, D-8 | **první proud (otázky z vyhledávače) hotový 1. 1. 2027**, výsledky v [dokumentu 15](docs/15-adn-r-vyzkumna-vetev.md), kap. 8: S1 ne (student si vezme 52,8 % otázek, celek −2,4 bodu), S2 ano (odpovědi většího modelu +6,3 bodu, vlastní potvrzené +0,9), S3 ne, S4 ano, S5 ne. Tato podoba je tím zavřená (kapitola 7); rozhoduje učený tvar G4t. **Druhý proud (kvízové otázky) hotový 1. 1. 2027:** S1 ne (s nekontrolovanými odpověďmi si student bezpečně nevezme nic; s potvrzenými 26,2 % otázek beze ztráty), S2 ano (+17,2 proti +5,0), S3 ne (těsně: 89,1 % správně, dolní okraj 84,2 proti mezi 85), S4 ano, S5 ano (41,8 proti 28,8 %). Na obou proudech tedy platí S2 a S4 |
| G4t | **Provoz do paměti, nebo do vah?** Naučená podoba série G4 (pravidlo 12). Stejné dva proudy otázek; provoz je prvních 10 000 otázek každého proudu s odpověďmi většího modelu (Qwen3 se 14,8 mld. vah). Malý model (Qwen3 s 1,7 mld. vah; a model se třemi hodnotami váhy se 4 mld. vah) se jednou doučí **číst paměť** těch otázek a odpovědí, podruhé se tytéž otázky a odpovědi učí **rovnou do jeho vah**. Tři velikosti provozu (1 000, 3 000, 10 000), křivka učení po průchodech. Kontroly: nenaučený čtenář se stejnou pamětí, náhodné záznamy, správné odpovědi v záznamech, každý student i obráceně (čtenář bez paměti, student „do vah“ s pamětí). | otázky 5 a 7 z kapitoly 4; díry D-2, D-3, D-9 | připraveno a vyzkoušeno v malém 1. 1. 2027 ([run4t.sh](gpu/run4t.sh); celý skript na procesoru od dat po tabulku a meze, 33 minut); meze T1–T5 zapsané před prvním během v [dokumentu 15](docs/15-adn-r-vyzkumna-vetev.md), kap. 10. **Část a (student 1,7 mld. vah) hotová 2. 1. 2027 v 00:48 UTC: žádná mez nevyšla na obou proudech** (na kvízu čtyři z pěti, na otázkách z vyhledávače žádná); část b (student se třemi hodnotami váhy) hotová v 01:24 UTC: mez T1 také nevyšla (+1,3 a +2,3 bodu). Série je celá |
| G5 | Jedna adresa pro síť i paměť | nový prvek 1 | po G3 |
| G7 | **Pyramida učená v jedné síti** (veřejná vnořená rodina 0,5 / 1,5 / 3 mld. vah): malá hlavička nad stavem nejmenší části rozhodne „stačí“ nebo „dopočítat zbytek“. Měří se podíl otázek a slov vyřízených malou částí při přesnosti celku (do 0,5 bodu); potom totéž ve 4 bitech. Kontroly: celek sám, stejná hlavička na dvou nezávislých modelech, práh bez učení (naše dřívější podoba), náhodné předání, dokonalé předání. | otázka 10 z kapitoly 4 | připraveno a vyzkoušeno v malém 1. 1. 2027 ([run7.sh](gpu/run7.sh)); meze P1–P8 zapsané před prvním během v [dokumentu 15](docs/15-adn-r-vyzkumna-vetev.md), kap. 9. **Doběhla 1. 1. 2027:** šestina sítě vyřídí 27,8 % otázek s naučenou hlavičkou (38,4 % s prostým prahem bez učení) při ztrátě do 0,6 bodu; výpočet 0,78 (0,69) plného modelu, se třemi úrovněmi a prostým prahem 0,55. Meze P1, P2, P4 a P5 nevyšly (P5 opravena po oponentuře: ztráta 72 odpovědí při povolených 71), P3 a P6 až P8 vyšly. Dokonalé předání by dalo 2,8× až 4,5× méně výpočtu podle toho, co má zachovat; desetinásobek s částí velkou šestinu sítě nejde. Další krok: doučit rodinu, aby malá část svou nejistotu hlásila sama. |
| G7b | **Žebřík při nejistotě** (návrh majitele): malá část vnořené rodiny, když si není jistá, dostane dohledaný text a odpoví znovu; teprve když si není jistá ani potom, počítá celek. Měří se, kolik předávaných otázek dohledání vyřídí, při kvalitě celku, a kolik výpočtu to stojí proti předání. Potom totéž s odpovědí silnějšího modelu v paměti. | otázka 14 z kapitoly 4; díra E-9 | skript [g7b.py](gpu/g7b.py) napsán; meze Z1 až Z8 v [dokumentu 15](docs/15-adn-r-vyzkumna-vetev.md), kap. 12; před kartou zkouška v malém |
| G13 | **Pyramida s naučeným „vím / nevím“ na velké rodině** (požadavek majitele: pyramidu je třeba naučit). Patra Qwen1.5 s 0,5 až 14 mld. vah doučená převzatým receptem říkat „jsem si jistý / nejsem“; vrcholy 14 až 110 mld. vah z veřejných záznamů; 14 042 otázek z 57 oborů. Měří se, kolik ze stropu (7,6× až 11,1×) naučený signál vytěží proti prostému prahu (1,5×), jak to roste s vrcholem a jestli má cenu víc pater. | díry E-10 až E-14; kapitola 5d (pyramida) | **hotovo 2. 1. 2027 v 02:03 UTC (obě části bez chyby, stroje smazané):** z mezí V1 až V7 vyšla jen pojistka V7; úspora 1,40× proti 1,35×, strop 7,3× až 8,0×, víc pater škodí, úspora roste s vrcholem; čísla a pohled po oborech v [dokumentu 15](docs/15-adn-r-vyzkumna-vetev.md), kap. 15 |
| G14 | **Pyramida po oborech bez stropu na počet dílů, která roste** (nápad majitele). Umělý svět: síť z dílů po oborech, otázka si bere tolik dílů, kolik potřebuje (jeden až skoro všechny), rozšiřuje se podle naučeného „vím / nevím“; nový obor se přidá jako nový díl a staré díly se zamknou. **Pravidlo růstu od majitele:** díl zaplněný z 80 % si vyžádá nový; dva plní sousedé dají díl do strany mezi sebou, jeden plný dá jeden až dva stejně velké díly pod sebou. | kapitola 5d; díry E-12, E-14 | meze R0 až R8 zapsané 1. 1. 2027 ve 23:50 UTC ([dokument 15](docs/15-adn-r-vyzkumna-vetev.md), kap. 16); kód s opakováním starých otázek a kontrolou „jen podle provozu“ ([run14.sh](gpu/run14.sh)); pět losování; na kartu po G17 a G1d, až bude kredit |
| G15 | **Pyramida paměti v naučené podobě** (majitel: stará zkouška byla bez učení). Paměť rozdělená do buněk pod adresou, síť učená s ní; čte jen potřebné buňky; plná buňka se dělí (převzato). Měří se počet čtených buněk při přesnosti celé paměti, růst paměti 10× a společná adresa pro buňky paměti i díly sítě. | díra E-16; převzaté E22 | návrh (deník 15, kap. 17); meze se zapíšou před prvním během |
| G17 | **Váha s více hodnotami podle dotazu a koeficient směru** (původní myšlenka majitele). Síť učená od začátku: jedna společná váha krát koeficient řádku a sloupce ze sady, kterou vybere dotaz (4 až 64 sad; výběr pro každý kousek textu, nebo jednou za otázku z první vrstvy); sady jako adresy do jedné tabulky; vedle toho úplné sady (díly ze série G14) a běžná síť. Stejné megabajty, počítaný výpočet. Doplnění majitele: sadu může vybrat buňka paměti, která se četla (váhy se přenastaví podle rozsvícené oblasti paměti). | díry E-18 a E-19; převzaté E24, E25 | **losování 0 běží na kartě** od 2. 1. 2027 01:28 UTC (stroj `adn-g17w0`, pojistka 08:27; zkouška prošla 01:32; po prvním bloku, neustáleno: běžné sítě šířky 24 / 32 / 40 / 48 / 64 (0,07 / 0,11 / 0,16 / 0,22 / 0,37 MB) odvodí 60,5 / 69,1 / 89,2 / 98,9 / 99,8 %; **síť šířky 32 s koeficientem směru podle políčka paměti (0,118 MB) 74,3 %**, dva kroky 41,2 % proti 34,0 %; naučený výběr sady (4 sady): každá vrstva 69,7 %, první vrstva 70,5 % (skoro nic; sady obory nenašly, 31 až 34 %); kód, skript `run17.sh`, meze S1 až S7 v deníku 15, kap. 18); první zkouška spadla na chybě v kódu, opraveno; sady adres do tabulky s G16 |
| G16 | **Šachovnice × pyramida** (majitel: nejzajímavější kombinace). Síť z dílů po oborech, váhy dílů ze šachovnice se společnou tabulkou v podobě vybrané sérií G3b. Měří se megabajty × výpočet proti přesné síti se všemi díly při stejné kvalitě, cena nového dílu a zaplnění tabulky jako měřidlo pro růst. | díra E-17; převzaté E23 | návrh (deník 15, kap. 17); po G3b, G13 a G14 |
| G8 | **Řešitel s malým učeným hodnotitelem** (Qwen3 se 4 mld. vah + hodnotitel s 1,7 mld., který při učení vidí vzorová řešení) proti jednomu Qwen3 s 8 mld. vah při stejném výpočtu. Měří se, jak často hodnotitel přijme chybu řešitele před učením a po něm. | otázka 11 z kapitoly 4 | připravit po G7 |
| G9 | **Dvojče učené na chybách prvního** (dva Qwen3 s 0,6 mld. vah, druhý čte stav prvního a je trestán za stejné chyby) proti jednomu Qwen3 s 1,7 mld. vah; překryv chyb. | otázka 12 z kapitoly 4 | po G8 |
| G10 | **Organický růst.** Nejdřív v umělém světě, kde jde plnost sítě nastavit: síť se plní, dokud signál neukáže, že nové učení stojí staré znalosti; potom dostane nový vnější prstenec kolem zamčeného jádra a pokračuje. Proti síti, která měla konečnou velikost od začátku, při stejném výpočtu. Potom totéž na vnořené rodině ze série G7. | otázka 13 z kapitoly 4 | připravit po G7; před tím podrobná rešerše (kapitola 5a) |
| G6 | **Celek:** všechno, co v sériích G1 až G9 obstálo, naskládané na převzatou hromadu v jednom modelu. Jedno číslo kvality a megabajty proti neupravenému modelu; potom se vždy jeden díl vyjme, aby bylo vidět, jestli se zisky násobí, nebo perou. | ověření celku (majitel, 1. 1. 2027) | po G3 až G9 |

První rozpočet majitele je 1000 Kč. Série G1 má čas učení omezený skriptem na nejvýš 11 hodin jedné karty s 24 GB;
vyhodnocení omezené není (odhad 2 až 4 hodiny). Po sérii se podle mezí rozhodne, jestli pokračovat.

Ověřené údaje k velikosti karty a ceně:

- Model se 7 mld. vah se s hrubými vahami doučí na jedné kartě s 24 GB paměti (pod 21 GB; tvrdí autoři
  [LR-QAT](https://arxiv.org/abs/2406.06385)). Na stejné kartě už někdo doladil dvoubitový Qwen3 se 14 mld. vah
  ([The Kaitchup](https://kaitchup.substack.com/p/fine-tuning-2-bit-qwen3-models-on)).
- Pronájem karty s 24 GB (RTX 4090) stál v září 2026 zhruba 0,34 až 0,74 dolaru za hodinu, karty s 80 GB (A100)
  zhruba 1,19 až 1,64 dolaru za hodinu ([přehled cen](https://www.hostinger.com/tutorials/cloud-gpu-pricing/)).
  Ceny se mění; před objednáním je nutné je ověřit znovu.
- Dobu jednotlivých bodů zatím neznám. Odhadnu ji z prvního krátkého běhu na kartě, ne od stolu.

## 9. Kde co je

| Místo | Obsah |
|---|---|
| [docs/14-adn-r-stavba-denik.md](docs/14-adn-r-stavba-denik.md) | měření na hotových modelech, oponentura a opravy |
| [docs/15-adn-r-vyzkumna-vetev.md](docs/15-adn-r-vyzkumna-vetev.md) | pokusy s novými prvky a jejich výsledky |
| [docs/16-plan-stavby.md](docs/16-plan-stavby.md) | plán stavby: ověřené díly ve čtyřech oblastech, slepé cesty ověřené jinými, díry |
| [docs/18-soupis-pokusu-a-rozhodnuti.md](docs/18-soupis-pokusu-a-rozhodnuti.md) | **soupis všech pokusů a rozhodnutí: rozhodnuto / zavřeno / rozhoduje se / nehotovo**, myšlenky majitele jedna po druhé, co prošlo oponentem (tvoří ho `docs/soupis.py` ze seznamu v `docs/soupis-stav.json`) |
| [docs/17-predpis-uceni.md](docs/17-predpis-uceni.md) | předpis učení finálního modelu: zjištění z pokusů přepsaná na pokyny pro učicí program |
| [experiments/stavba/](experiments/stavba/) | skripty a tabulky k deníku 14 |
| [experiments/vetev/](experiments/vetev/) | skripty a tabulky k dokumentu 15 |
| [gpu/](gpu/) | pokusy na grafické kartě, spuštění jedním příkazem |
| [oponent/](oponent/) | balíčky pro nezávislého oponenta a jeho posudky |
| [mlab/](mlab/) | jiný projekt: MLab, virtuální laboratoř nad MCADem. S tímto plánem nesouvisí. |

**Smazáno z pracovní větve 1. 1. 2027:** kola R01–R18 a jejich kontroly, původní zadání a plán ADN (dokumenty
00–03), oponentura kol R01–R18 (12), starší směr (13), verze 0. Všechno zůstává v historii gitu: poslední stav
před úklidem je commit `e863fdf3`, kola R01–R18 jsou dál na větvi `adn-experiment-r01`.
