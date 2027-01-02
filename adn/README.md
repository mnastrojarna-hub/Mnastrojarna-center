# ADN-R: plán výzkumu

> **Jediný platný plán. Stav k 2. 1. 2027 dopoledne** (po zpětné kontrole všech výsledků: kapitoly 6 až 8 a [dokument 19](docs/19-zpetna-kontrola-vysledku.md)). Co v něm není, neplatí. Starší plány, kola R01–R18 a původní návrh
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
    kapitola 6, sloupec „Kde ve stavbě a v učení“) a co v učení (předpis), a promítne se do stránky se schématem. Výsledek, který se
    nepoužije, je k ničemu.
15. **Půlhodinová revize a hodinové čtení zadání** (majitel, 1. 1. 2027 v noci). Dokud běží pokusy:
    - každou půlhodinu se projdou a opraví čtyři koše (kap. 6 až 8 a dokument 18: potvrzeno, slibné, stojí za
      pohled, zavřeno), předpis učení a stránka se schématem;
    - každou hodinu se znovu přečte zadání (kap. 0 až 2 tohoto plánu a bod 9 v `CLAUDE.md`) a zkontroluje se, že
      běžící i chystané pokusy míří na hlavní cíl: řádová úspora při stejné kvalitě, nové myšlenky, slibné
      hypotézy první. Co k cíli nevede, se odloží a zapíše proč.
16. **Jeden seznam, který se zužuje** (majitel, 2. 1. 2027). Každý směr výzkumu je právě v jednom koši:
    **potvrzeno** (jde do plánu stavby; u každého stojí stupeň důkazu: naše měření na skutečném modelu, naše měření
    jen v umělém světě, nebo převzato), **slibné** (tím se určitě zabýváme; má pokus a mez, která ho rozhodne, a
    pořadí), **stojí za pohled** (až po slibných; má podmínku), **zavřeno** (tím se už nezabýváme; vždy jen
    podoba, ve které se měřilo, a jak bylo zavřeno: vyvráceno měřením, nebo zastaveno před ustálením). Seznam vede
    [dokument 18](docs/18-soupis-pokusu-a-rozhodnuti.md) a jeho krátká podoba v kapitolách 6 až 8; tvoří se programem
    z jednoho zdroje (`docs/soupis_data.py`; `docs/soupis.py` plní dokument 18 a plán, `docs/soupis_page.py` stránku
    se schématem). Po každém verdiktu se věc přesune mezi koši.
    **Výsledek po oponentuře váží víc:** u každého našeho výsledku stojí, jestli prošel oponentem a je podle
    posudku opravený, nebo na posudek čeká. U převzatého principu se jako „naše“ uvádí jen to, co je na něm
    opravdu nové.
    **Zpětná kontrola** (majitel, 2. 1. 2027: „děláme spoustu testů a odflákáváme analýzu těch výsledků“): nic nejde
    do koše „potvrzeno“ ani „zavřeno“ jen podle zápisu v deníku. Po každé sérii se čísla přepočítají ze surových
    výsledkových souborů, srovnání se dělá při stejných megabajtech, stejném výpočtu a stejně dlouhém učení, a
    hledá se i to, co zápis přehlédl. První taková kontrola všech sérií:
    [dokument 19](docs/19-zpetna-kontrola-vysledku.md). **Nové pokusy se pouštějí až po roztřídění výsledků těch
    předchozích.**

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
| 3 | Uvažuje model zbavený faktů při stejné velikosti líp? (nový prvek 4) | nenašlo se (díra A-2) | pravidlo, kolik vah paměť uvolní na uvažování | změřeno: série G1b, G1c a G1d (verdikty v kap. 6 (dřívější seznam D; dnes oddíl Konsolidace), řádek „Uvolní paměť síti místo na uvažování?“) |
| 4 | Malý model, který ověřenému záznamu uvěří, chybný odmítne a řekne, jak si je jistý (nový prvek 2) | kusy zvlášť a jen od 7 mld. vah (díra A-5) | paměť, které se dá věřit, i u malého modelu | změřeno: série G1 (kap. 6 (dřívější seznam B; dnes oddíl Konsolidace) a F, vrstvy jistoty) a série G18, čtvrtá vlna (jistota v procentech; pátá vlna běží) |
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

**Upřesnění majitele (2. 1. 2027): nezamykat, ale ztížit přepis podle jistoty.** Co je potvrzené (třeba nad 95 %),
tomu se přepis ztíží; co je nejisté, tomu se přepis a oprava usnadní. Síť roste teprve tehdy, když je zaplněná.
U paměti to tak už funguje a je to změřené: strop jistoty nechá i potvrzený záznam opravitelný (bez stropu zůstane
po změně světa 19,2 % zastaralých omylů, se stropem 12,5 %; S12). U vah je princip známý (rychlost učení každé váhy
podle její nejistoty, [1906.02425](https://arxiv.org/abs/1906.02425)); naše měření G14 ukázalo jen to, že tvrdé
zamčení je horší než doučení celé sítě s opakováním (Z27). Zkouška odstupňované ochrany u vah je okrajová a přijde
až po slibných směrech (L18).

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
| 1. Základní model | největší model, který se vejde, v hrubých vahách (B1, B2, B4); nejlépe směs odborníků, ze které se počítá jen část (B9, C1) | 4 bity drží asi 99 % kvality u modelů od 8 mld. vah (zopakováno čtyřmi skupinami): paměť 3,5 až 4×. Větší model v hrubých vahách překoná menší v přesných (čtyři práce a náš deník). Směs odborníků: výpočet 3 až 5×. **Po zhrubení krátké cílené doučení na chybách, které hrubý model sám dělá (332 příkladů, minuty): vrátí matematickou úvahu na úroveň přesného modelu (B17, přidáno 2. 1. 2027; ověřeno u 4 bitů).** | ne, váhy jsou hotové; po zhrubení minuty cíleného doučení (B17) | naše měření (P4): větší hrubý model je lepší než menší přesný; model se třemi hodnotami váhy drží znalosti, u počtů ztrácí 6,6 až 7 bodů; megabajty zatím vypočtené. Rozhodují S3 (nedopsané odpovědi) a S4 (sbalený provoz, největší hrubý základ) |
| 2. Obsluha | společné zpracování dotazů (C3), schovaný začátek zadání (C4), psaní napřed malým pomocníkem (C5), hrubší pracovní paměť (C9) | všechno beze ztráty kvality; 2 až 4× víc odpovědí za stejný čas, jednomu uživateli 1,2 až 2× rychleji (nezávislé měření) | ne | převzato; u nás neměřeno (změří se při sbaleném provozu, S4) |
| 3. Znalosti v paměti místo ve vahách | paměť a vyhledávač (A2, A11); model hledá, jen když potřebuje (A8); nová fakta jdou do paměti, ne do vah (A6); nalezený text se zhustí (A7); **do paměti jdou i zákony: knihovna pravidel, kterou si model sbírá a ověřuje sám (A21, přidáno 2. 1. 2027: +10 až 30 bodů přesnosti u úloh na vztahy a počty, pravidla přenosná mezi modely)** | paměť zvedá u modelů 8 až 70 mld. vah i obecné zkoušky (o 10 až 33 %); model se 7 mld. vah s pamětí překoná ve faktech model s 13 mld. | paměť ne; A7 a A8 ano | potvrzeno na skutečných modelech pro fakta (P1: model s pamětí nad 4 až 5× větším bez paměti); zákony a postupy v paměti potvrzeny jen v umělém světě (S11: slibné, zatím jedno losování); na skutečném modelu rozhodují S2, S5, S6 |
| 4. Čtení paměti naučené | model doučený odpovídat z dodaného textu (A1, A3), věrně a s „nevím“ (A9), odolně proti chybnému záznamu (A10) | jádro s 1,7 mld. vah dorovná obecné modely 2 až 6× větší; model s 8 mld. vah dorovná velkou službu z roku 2024 | ano, nebo vzít hotové veřejné modely | potvrzeno (P2: doučení čtení +12,1 bodu při stejném odstavci); rušení paměti při učení jen v umělém světě (P7), na skutečném modelu při příštím doučení (G20b) |
| 5. Přemýšlení jen tam, kde se vyplatí | konec přemýšlení, když se odpověď ustálí (C7); kontrolor u úloh, které jdou ověřit (C6, D4); přemýšlení předem (C8) | 1,7 až 3,7× méně psaných slov v mezích šumu; asi 5× méně výpočtu při odpovědi | C7 jde bez učení | převzato; u nás neměřeno (po S1 až S4) |
| 6. Samozdokonalování | nejdřív měření a brána (D13, D3, D5); potom paměť zkušeností s pravděpodobností a ověřovatelem (D1, D6, D14); paměť postupů od silnějšího učitele (D2); nakonec noční převod do vah s pojistkami (D9, D10, D11) | paměť zkušeností: asi +8 bodů úspěšnosti bez změny vah; postupy od učitele zvednou slabší model o 4,5 až 18,8 bodu; noční doučení udrží 80 % sděleného | paměť ne; převod do vah ano | paměť odpovědí většího modelu potvrzena (P5: stejný zisk jako doučení do vah, celý v pokrytých otázkách); opravy místo verdiktů v umělém světě (S12: slibné, strop jistoty nezměřen); žebřík neměřen (L1); pojistky v kapitole 5a |
| 7. Největší model na malém serveru | směs odborníků se 671 mld. vah: odborníci leží v obyčejné paměti počítače, zbytek na dvou herních kartách (C2) | 21,5 slova za sekundu v původní přesnosti, beze ztráty | ne | mimo první rozpočet (chce stroj s 1,15 TB paměti); ověřená cesta pro hotový systém |
| 8. Pyramida a hodnotitel učené se sítí (návrhy majitele v naučené podobě) | menší model jako část většího (E1, E2); směs odborníků s proměnným počtem odborníků (E3); hodnotitel učený společně s řešitelem, který při učení vidí správná řešení (E6) | vnořená rodina: uložených vah 1,6× méně a každá velikost do 0,5 bodu od modelu učeného zvlášť; vnoření + směs odborníků + 4 bity na 30 mld. vah: paměť 3,1× při 97,8 % přesnosti; model s 8 mld. vah a učeným hodnotitelem překoná na těžké vědě model asi 30× větší | ano (hotové veřejné váhy existují pro E1 a E2) | pyramida podle velikosti z hotových modelů zavřena (Z3); vnořená rodina je převzatá možnost, u nás neověřená (L10); podobu majitele, díly po oborech učené od začátku, měří G14 (S7); hodnotitel G8 stojí za pohled (L5) |

**Kde co fyzicky leží (majitel, 2. 1. 2027: „čím víc na SSD, tím větší smysl“).** Zásada stavby: na kartě (drahá
paměť čipu) leží jen váhy jádra a krátký pracovní stůl; **paměť faktů, zákonů, postupů a zkušeností leží na disku
SSD** a do karty jde jen těch pár nalezených řádků. V pokusech to tak už je: paměť G1, G2 a G20 je soubor
73 656 odstavců (asi 43 MB textu), při běhu načtený do běžné paměti počítače; na kartu se dostanou jen 1 až 4
nalezené odstavce jako text před otázkou. Co za čtení platíme: každý přečtený dílek projde kartou (v G19t čtyři
řešení = asi 1 160 dílků navíc na otázku), proto krátké čtení, zhuštění nalezeného textu (A7) a čtení jen
vybraných bloků (L15). Vyhledávání nad pamětí na disku při malé běžné paměti je známá věc a přebírá se (rešerši
k přesnému dílu doplnit před stavbou cesty A). Paměť uvnitř sítě na kartě (A12) zatím nepoužíváme.

### První velká síť: dvě cesty (po zpětné kontrole 2. 1. 2027)

**Cesta A, síť složená** (nejrychlejší; staví jen z potvrzených dílů):

| Díl | Z čeho | Stav |
|---|---|---|
| základ: největší převzatý hrubý model, který se vejde na 1 až 2 karty | P4, P12, U48 | velikost a sbalený provoz rozhodne S4; ztrátu u počtů S3; počty: hrubý se 4 mld. vah je s celými odpověďmi 2,8 bodu pod přesným (0,6 až 4,9), ne 6 až 7 (G19c, S3) |
| paměť faktů s vyhledávačem a naučené čtení | P1, P2 | potvrzeno na skutečném modelu |
| vrstvy jistoty a zamčená vrstva | P3 | potvrzeno jako pojistka důvěry |
| paměť osvědčených postupů práce (převzatá); doučení na vlastních ověřených řešeních | P20, P16 | převzato; doučení u nás neškodí (73,0 → 75,2 %, v pásmu nejistoty). Paměť řešení podobných úloh k počtům do hromady nejde (zavřeno, Z26); hromada (G20): čtení paměti a dvou faktů se hrubý model jedním přídavkem doučil nad nedoučené přesné dvojče, počty ne (S2) |
| „nevím“ a rušení paměti při doučení | P7 | umělý svět; na skutečném modelu při doučení G20b |
| dotaz většímu modelu a paměť jeho odpovědí | P5 | potvrzeno; převzetí skoro stejných otázek L13 |
| obsluha (víc dotazů naráz, schovaný začátek zadání) | P14 | převzato |

Odhad: 6 až 9 dní a 100 až 150 USD včetně rozhodujících pokusů S3 až S6. Výsledek se měří proti neupravenému
modelu a proti běžnému modelu ve 4 bitech, změřenými megabajty, rychlostí a kvalitou na třech druzích úloh.

**Cesta B, síť učená od začátku s našimi novými díly** (šachovnice ve vahách, pyramida po oborech, váha podle
dotazu, zákony v paměti s hrubým čtenářem): nejdřív malý pilot na skutečném jazyce (1 až 2 týdny, 100 až 200 USD),
až když S5, S6, S7 a S9 řeknou, které díly do něj jdou. Velká podoba až když pilot ukáže násobek.

**Co ve stavbě není a proč** (ověřené slepé cesty, podrobně v dokumentu 16): přepínání mezi malým a velkým
modelem (kvalitu velkého neudrží), vypínání částí hotové sítě a přeskakování vrstev bez učení, prořezání vah
(jeho chyby se s hrubými vahami sčítají), doučování faktů do vah, opakované doučování na vlastních výstupech,
hodnotitel bez známé odpovědi jako učitel.

**Kolik to dává dohromady, poctivě.** Ověřené je dnes tohle: model třídy 27 až 35 mld. vah běží na jedné kartě
s 24 GB při asi 99 % kvality přesného modelu, a u směsi odborníků se z něj na každé slovo počítá asi desetina.
To je převzatý základ, ne náš výsledek. Jestli se zisky jednotlivých vrstev násobí, nezměřil nikdo: celou
hromadu na jednom modelu s jedním číslem kvality rešerše nenašla. Řádové zmenšení nad tento základ musí přinést
výzkum (kapitola 4).

**První vlastní hromada na skutečném modelu (G20, 2. 1. 2027; jedno doučení, před oponentem).** Hrubý model
s 1,7 mld. vah a jedním přídavkem (492 MB vypočtených) proti nedoučenému přesnému dvojčeti (3 441 MB): znalosti
s pamětí 46,7 proti 43,4 %, spojení dvou faktů z dodaných odstavců 62,5 proti 46,3 %, počty 75,6 proti 79,6 %.
Na čtení paměti a dodaného textu tedy hromada při 7× menším vypočteném souboru funguje, na počty u takto malého
modelu ne; předem zapsaná mez (nejvýš 1 bod pod dvojčetem na všech třech) splněna není. Počty řeší větší hrubý
základ a celé odpovědi (S3, S4): hrubý model se 4 mld. vah má s celými odpověďmi 88,3 %, jeho přesné dvojče
91,1 % (G19c: rozdíl 2,8 bodu, pásmo 0,6 až 4,9; pod uříznutou odpovědí to vypadalo na 6,3 bodu).

**Po posudku oponenta, část 7 (2. 1. 2027; přepočteno u nás, deník 15, kap. 33).** Tři věci mění stavbu:
(1) **Základ má být co největší hrubý model.** Hrubý model se 4 mld. vah (1 068 MB vypočtených) má na 819 nových
úlohách 88,3 %, přesný s 1,7 mld. vah (3 441 MB) 79,1 %: +9,2 bodu při třetině megabajtů. Hrubost stojí malý model
6,5 bodu, větší 2,8 bodu. (2) **Hlavní rezerva je ve vyhledávání.** Doučený hrubý čtenář má s běžným vyhledáváním
46,7 %, se správným odstavcem 77,3 % (přesné dvojče 69,85 %); 93 % zisku doučení je tam, kde zdroj v paměti je.
Další práce má jít do adresy a výběru informací. (3) **Sedminásobek je zatím výpočet, ne provoz**: sbalená sestava
s přídavkem se musí změřit na kartě (G21 a série nad G20).

**První model: rozpočet 200 USD (majitel, 2. 1. 2027).** Jde do něj, co je potvrzené, a ze slibného to, co do
stavby splní svou mez zapsanou předem. Stav po posudku části 7:

| Díl prvního modelu | Stav | Co ještě chybí |
|---|---|---|
| největší hrubý základ, který se vejde (třída 4 až 8 mld. vah se třemi hodnotami váhy, nebo větší model ve 4 bitech) | potvrzeno naším měřením (D5) i převzato (P12) | změřené megabajty a rychlost ve sbaleném tvaru: G21 běží |
| paměť faktů s vyhledávačem a čtenář doučený jedním přídavkem s rušivými dokumenty | potvrzeno (G2, G20; oponent část 7) | lepší vyhledávač (rezerva 30,6 bodu), zkouška s odebíráním důkazů |
| vrstvy jistoty, strop jistoty 97 až 99 %, zamčená vrstva | potvrzeno (umělý svět); strop změřen | dvě ověřovací losování běží; skuteční hodnotitelé |
| dotaz znovu, když chybí řádek s výsledkem; celé odpovědi | potvrzeno (D2, D3) | kontrola ukázek D7, D8 běží |
| dotaz většímu modelu a paměť jeho odpovědí | potvrzeno (P5) | spolehlivost brány (L13) |
| „nevím“ a rušení paměti při doučení | umělý svět | na skutečném modelu při doučení prvního modelu |
| zákony a postupy v paměti s hrubým čtenářem | slibné (S11, S6) | tři losování běží; hledání zákona se zatím neučí |
| jistota z více zdrojů u hrubého čtenáře | slibné (S8), uznáno pro jeden běh | tři losování, závislí svědci |
| šachovnice ve vahách učená od začátku, měkká směs sad, růst | slibné nebo stojí za pohled (S9, S13, S7, L18) | jen cesta B; do prvního modelu nejdou, dokud nesplní mez |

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
| jmenovat se **Arnie** („Ahoj, jsem Arnie“) a běžet na doméně arnieterminator.com, kterou má majitel zaregistrovanou (majitel, 2. 1. 2027) | jen tato kapitola; před veřejným spuštěním prověřit ochranné známky | návrh |
| běžet jako „malá firma“: 6 až 10 odborných kopií téhož modelu, každá odborník na něco, a nad nimi jednoduchý velitel, který se ptá správných odborníků a skládá výslednou odpověď (majitel, 2. 1. 2027; až pro finální spuštění) | kapitola 5 (pyramida po oborech) a směr S7. Princip je známý a přebírá se: kopie jednoho modelu doučené na obory a spojené naučeným výběrem ([2403.07816](https://arxiv.org/abs/2403.07816)). Naše na tom: odborník je malý doučený díl nad společným hrubým základem (série G20), takže deset odborníků nestojí deset modelů; velitel vybírá stejnou adresou oboru, jakou se vybírá buňka paměti; všichni čtou jednu společnou paměť s vrstvami jistoty | návrh; první měření v rámci S7 na skutečných modelech |
| lehké vyřídit malou částí sítě, těžké celkem | otázka 10; série G7 | změřeno pro pyramidu podle velikosti z hotových modelů: úspora 1,3 až 1,4× uvnitř povolené ztráty, u vnořené rodiny výpočet 0,55 až 0,78 celku; ani patro, které by přesně vědělo, kdy má pravdu, nedá víc než 2,1 až 4,4×. V této podobě zavřeno (kap. 7, Z3) |
| **hypotéza majitele (1. 1. 2027):** pyramida šetří tím víc, čím větší je model a čím širší je záběr témat | díry E-4, E-5 (poměr velikostí 10 a víc), E-3 | zpětná kontrola: s vrcholem roste jen poměr cen; podíl otázek, které vyřídí pevné patro, neroste (40,8 / 40,8 / 38,9 % pod vrcholem 32 / 72 / 110 mld. vah). Šíře záběru se neměřila. Dřívější výpočet s 88 % vyřízených otázek počítal i se znalostí chyb celku; se znalostí vlastní správnosti je to 48 %. To vše platí pro obecné modely podle velikosti; podobu majitele (díly po oborech) měří G14 (směr S7) |
| **pyramidu se model musí naučit** (majitel, 1. 1. 2027 večer): z cizích záznamů se dá spočítat jen strop, ne to, co dá učení | zpětná kontrola: dřívější strop 7,6× až 11× počítal se znalostí chyb vrcholu a se šťastnými tipy; poctivý strop je 2,1 až 4,4×. Znamení doučené do hotových modelů pod vzdáleným vrcholem nepřidalo (G13: 1,36× proti 1,39× při stejné ztrátě), pod blízkým ano (68 až 71 % otázek proti 50 %) | pokus s učením od začátku běží: G14, díly po oborech (směr S7); potom odborníci po oborech na skutečných modelech |
| **pyramida po oborech, bez stropu na počet dílů, a roste** (majitel, 1. 1. 2027 večer): otázka nemusí jít až nahoru a nemusí jít do šířky; počítají jen obory, které potřebuje (na velikost cihly matematika a stavba, ne biologie). **Počet dílů není omezený:** začne se třeba dvěma a podle úkolu se přibírá, u složitého úkolu klidně 80 % všech buněk, u lehkého jedna; omezit to na dva směry by bralo informace pro složité úkoly. Spodní patra se doučují po oborech a přibývají, takže tvar se mění (diamant) | ověřené jinde: směs odborníků počítá asi desetinu sítě (B9, C1); jeden model zvládne proměnný počet odborníků (E3: do 0,6 bodu od modelů učených na pevný počet); noví odborníci se přidávají při zamčených starých (Lifelong-MoE, kap. 5a). Naše: prahy zvlášť pro čtyři skupiny oborů u neučených modelů přidají jen 2 % (deník 15, kap. 14), samotná znalost oboru u prahu tedy nestačí. Nenašlo se změřené: patra podle obtížnosti spojená s díly podle oboru; přibírání dílů řízené naučeným „vím / nevím“ (rešerše k učené pyramidě, díry 4 až 7) | pokus s učenou pyramidou: síť začne úzce a přibírá díly (obory i patra), dokud si není jistá; měří se, kolik dílů úkol rozsvítí, při kvalitě celku; přidání nového oborového dílu při zamčených starých. Meze před prvním během |
| rozumět jistotě záznamu v procentech a počítat s ní správně: co je potřeba zároveň, se násobí; co se vylučuje, se sčítá (majitel, 1. 1. 2027) | předpis U26, U27 | **řetěz změřen (G18, čtvrtá vlna, 2. 1. 2027): síť i na 1 bit hlásí jistotu do 2 bodů od skutečnosti, i u kombinací mimo učení; předběžně.** Dva zdroje (pátá vlna): přesná síť do 1,7 bodu od skutečnosti, síť na 1 bit ne (9,7 bodu); směr S8. Chybný ověřovatel: navazuje na sérii G1 |
| když neví, zeptat se jiného modelu přes API, odpověď si uložit a doučit se z ní; kolo se opakuje, dokud to není dobré (majitel, 1. 1. 2027) | otázka 14; předpis U25, U7, U10; série G7b, G4t | kusy změřené; celek navržen |
| hlídat skutečnou spotřebu paměti a výkonu, ne jen počet vah (majitel, 1. 1. 2027) | předpis U28 | každý nový běh zapisuje paměť karty, paměť počítače, velikost a rychlost |
| mít váhy jako adresy do jedné tabulky čísel (šachovnice) | série G3a (deník 15, kap. 11); díra B-7 | změřeno v jednom losování: jedna tabulka 3 čísel pro celou síť od prvního kroku je o 4,7 až 12,3 bodu nad běžnou sítí stejných megabajtů; podoba „čtyři váhy na políčko“ ne. Rozhodne směr S9 |
| skládat se z menších sítí a pamětí propojených jako schéma; vracet jen část, které se týká kritika | kapitola 5a (růst po dílech) | myšlenka, zatím bez pokusu |
| učit se od učitele přes API a od hodnotitelů | kapitola 5c, série G4, G8 | část změřena; podmínky služby se ověří předem |
| **váha jako součet několika políček tabulky; počet sčítaných políček (2, 6, 20) je klíčová osa škálování** (majitel, 1. 1. 2027 večer) | série G3b (deník 15, kap. 11); díra B-8; předpis U32 | jedno losování, neustáleno: součet od prvního kroku je pod běžnou sítí (2 / 4 / 6 / 8 políček: 22,0 / 34,9 / 32,1 / 11,3 %); součet 8 políček zapnutý v půli učení byl o 39,6 bodu lepší než tentýž součet od prvního kroku (běh uříznut před koncem). Rozhodne směr S9. Na hotové síti s doučením je součet položek převzatý (B14) |
| **pyramida roste organicky podle zaplnění** (majitel, 1. 1. 2027 večer): díl, jehož kombinace jsou z 80 % plné, si vyžádá nový díl. Když jsou plné dva sousední díly, vznikne mezi nimi díl do strany (oddělí se obor). Když je plný jen jeden, vzniknou pod ním jeden až dva díly, stejně velké jako on. | série G14; díra E-15; převzaté E20, E21; předpis U33. Měřidlo zaplnění (kolik políček a kombinací tabulky síť používá) zapisuje každý nový běh se šachovnicí. | pravidlo zapsáno; první losování G14 běží (směr S7) |
| **pyramida platí pro váhy i pro paměť, se stejným pravidlem buněk a růstu** (majitel, 1. 1. 2027 večer); stará zkouška pyramidy na paměti byla bez učení, takže naučenou podobu nezavírá | série G15; díra E-16; převzaté E22 (dělení plné buňky paměti, stromová paměť); předpis U34; oprava v tabulce slepých cest (kap. 7) | návrh zapsán (deník 15, kap. 17) |
| **šachovnice uvnitř každé cihly pyramidy** (majitel, 1. 1. 2027 večer): váhy dílů jako součet políček jedné společné tabulky, naučené; roste to stejně pro váhy i paměť | série G16; díra E-17; převzaté E23; předpis U35. Zaplnění tabulky je přímo měřidlo pro růst; nový díl se společnou tabulkou stojí jen adresy. Upřesnění majitele: i když šachovnice sama megabajty nešetří, může mít přínos až v pyramidě (víc dílů za stejné megabajty); G16 se proto pouští, pokud šachovnice není zřetelně horší než přesná síť | návrh zapsán (deník 15, kap. 17); po G3b, G13 a G14 |
| **váha s více hodnotami podle dotazu (sady) a koeficient směru** (původní myšlenka majitele, připomenutá 1. 1. 2027 večer): každá váha má víc hodnot a druh dotazu, třeba z první vrstvy, určí, která platí; nebo má váha jednu hodnotu a dotaz k ní přidá koeficient. Vše naučené | série G17 (deník 15, kap. 18); díra E-18; převzaté E24; předpis U36. Kdysi zkoušeno jen na maličkých sítích učených minuty (R01–R09); slepá cesta opravena na tu konfiguraci. Úplné sady jsou směs odborníků (už ve stavbě); nové je koeficient směru vybíraný dotazem a sady jako adresy do jedné tabulky. **Doplnění (1. 1. 2027, 23:00 UTC):** hodnoty mohou jít z paměti: která oblast paměti se rozsvítí, tak se váhy nastaví (díra E-19); majitel: „určitě to ověř“ | první vlna připravená, jde na kartu před G14 |
| **každý výsledek se hned zaplánuje do modelu a do učení** (majitel, 1. 1. 2027 večer): výsledek, který se nepoužije, je k ničemu | pravidlo 14 (kapitola 2); kapitola 6, sloupec „Kde ve stavbě a v učení“; dříve tabulka F v revizi níže; předpis učení; stránka se schématem | platí od 1. 1. 2027 večer |

## 6. Co je změřeno: čtyři koše

Měření na hotových veřejných modelech jsou v [docs/14-adn-r-stavba-denik.md](docs/14-adn-r-stavba-denik.md),
pokusy s novými prvky v [docs/15-adn-r-vyzkumna-vetev.md](docs/15-adn-r-vyzkumna-vetev.md). Dne 2. 1. 2027 prošla
všechny série z karet zpětná kontrola nad surovými výsledkovými soubory: co potvrdila, co opravila a co našla
navíc, je v [docs/19-zpetna-kontrola-vysledku.md](docs/19-zpetna-kontrola-vysledku.md). Kde se starší text deníku
15 s dokumentem 19 liší, platí dokument 19. Ručně psané seznamy F, G, H a E, které tu stály do 2. 1. 2027 ráno,
nahradil oddíl níže (poslední znění: revize 6e8e31fb).

<!-- soupis:six -->
### Kde jsme: čtyři koše po zpětné kontrole (2. 1. 2027, stav 12:42 UTC)

Jeden seznam, který se zužuje. Každý směr je právě v jednom koši. Stav je po zpětné kontrole všech sérií nad
surovými soubory ([dokument 19](docs/19-zpetna-kontrola-vysledku.md)) a po posudku oponenta, část 5. Úplné znění
s čísly, konfiguracemi, myšlenkami majitele a soupisem sérií:
**[docs/18-soupis-pokusu-a-rozhodnuti.md](docs/18-soupis-pokusu-a-rozhodnuti.md)** (tento oddíl je jeho krátká podoba;
oba se tvoří z jednoho zdroje, ručně se nepřepisují).

| Koš | Počet | Co to znamená |
|---|---|---|
| **Potvrzeno: jde do plánu stavby** | **17** | z toho **7 našich výsledků** (5 na skutečném modelu, 2 jen v umělém světě; oponentem prošlo 7) a **10 převzatých dílů**, které ověřil někdo jiný a nejsou výsledky ADN-R. Výsledek z jediného losování sem nepatří (pokyn U50): je ve slibných |
| **Slibné: určitě se tím zabýváme** | **11** | každý směr má pokus a mez, která ho rozhodne; 2 z nich právě běží |
| **Stojí za pohled: až po slibných** | **18** | dává smysl se na to podívat, ale ne teď; u každého je podmínka |
| **Zavřeno: tím se už nezabýváme** | **27** | 20 vyvráceno měřením (naším nebo cizím), 3 zastaveno pro nepříznivý výsledek bez ustálení; vždy jen v podobě, ve které se měřilo |
| Celkem směrů | 73 | |

**Kam míříme.** Velký převzatý hrubý model (jistě 4 bity na váhu, slibně tři hodnoty váhy), který fakta, pravidla
a postupy nedrží ve vahách, ale čte je z vrstvené paměti se jistotou v procentech; ví, kdy neví, a pak dohledá nebo se
zeptá většího modelu; provozem se zlepšuje paměť, ne váhy. Vlastní nové díly (šachovnice ve vahách, pyramida po oborech,
váha podle dotazu) se rozhodují v koši „slibné“.

**Dvě laťky, proti kterým počítáme.** Neupravený model v 16 bitech a běžný model ve 4 bitech, který svět
už má. Jisté převzaté násobky: paměť 4× (4 bity) a výpočet asi 10× (směs odborníků). Tři hodnoty váhy dávají proti
neupravenému modelu 7,5× menší vypočtený soubor, proti 4bitové laťce nejvýš asi 1,9×, za cenu 2,8 bodu u počtů
u modelu se 4 mld. vah (s celými odpověďmi; pásmo 0,6 až 4,9) a 4 až 6 bodů u modelu s 1,7 mld. vah. Náš jediný velký násobek (čtenář 57× menší) je z umělého světa, z jednoho losování a s adresou dodanou
programem; s pamětí je celek asi 10× menší.

| Díl | Proti neupravenému modelu | Proti běžnému modelu ve 4 bitech | Stav |
|---|---|---|---|
| 4 bity na váhu (převzato) | paměť 4× | 1× (to je ta laťka) | jisté |
| směs odborníků (převzato) | výpočet asi 10× | asi 10×, ale svět to už má | jisté |
| tři hodnoty váhy (převzatý model, naše měření) | vypočtený soubor 7,5× | nejvýš asi 1,9× | počty −2,8 bodu u 4 mld. vah s celou odpovědí (G19c), −4 až −6 bodů u 1,7 mld. i s hromadou (G20); sbalený provoz se měří (S4) |
| paměť faktů (naše měření) | u otázek na fakta stačí model 4 až 5× menší | totéž | potvrzeno; jen fakta |
| zákony a postupy v paměti (naše, umělý svět) | čtenář 57× menší; celek s pamětí asi 10× | neměřeno | jedno losování; adresu dodával program (S6) |

**Potvrzeno: jde do plánu stavby** (stupeň důkazu: A = naše měření na skutečném modelu, B = naše měření jen
v umělém světě, C = převzato)

| č. | Díl | Důkaz | Číslo | Oponent | Kde ve stavbě a v učení |
|---|---|---|---|---|---|
| P1 | Fakta leží v paměti s vyhledávačem, ne ve vahách; menší model s pamětí pak u faktů překoná větší bez paměti | A | G1: neupravený přesný Qwen2.5 s 1,5 mld. vah a pamětí odpoví správně na 31,6 % otázek, neupravený se 7 mld. vah bez paměti na 27,8 % (4,93× víc vah). G2: model s 1,7 mld. vah a pamětí 43,4 % (přesný) a 42,9 % (tři hodnoty váhy), přesný s 8 mld. vah bez paměti 23,5 %. Stejná paměť pomůže i velkému: 8 mld. vah s pamětí 50,2 % | ano (G1 v části 2; G2 zčásti) | vrstva 3 stavby; předpis U1, U3 |
| P2 | Model se učí paměť číst | A | G1, Qwen2.5 s 1,5 mld. vah: doučení čtení při stejném dodaném odstavci 31,6 → 43,6 % (+12,1 bodu). Dřívější zápis „31,6 → 57 až 58 % u 3 mld. vah“ byl chybný: jsou to čísla modelu s 1,5 mld. vah a míchají doučení s jiným dodaným odstavcem (3 mld. vah: 33,7 → 60,8 %) | ano (část 2) | vrstva 4 stavby; předpis U1, U2, U31 |
| P3 | Tři vrstvy jistoty u záznamu v paměti, zamčená vrstva ověřených konstant (nápad majitele) | A | G1, 1,5 mld. vah: ověřenému záznamu model uvěří v 93,2 % případů, kontrola se skrytou značkou ve 45,2 %. Zpětná kontrola našla navíc: u hrubých vah značka jistoty přidá 3,0 bodu správných odpovědí (48,5 proti 45,5 %) a při nejvýš 3 % chyb odpoví na 20,6 proti 9,3 % otázek (jeden běh) | ano (část 2; opraveno podle posudku) | vrstva 3 a 4 stavby; předpis U4, U5 |
| P4 | Model se třemi hodnotami váhy učený výrobcem jako čtenář paměti (šachovnice v převzaté podobě); v počtech je větší hrubý model lepší než menší přesný (provozní převahu rozhoduje S4) | A | G2 a G19, 500 otázek na sadu. Znalosti s pamětí: 42,9 proti 43,4 % (1,7 mld. vah) při shovívavém hodnocení (odpověď obsahuje správný výraz); při přísnějším hodnocení (shoda slov) hrubý ztrácí 2,9 a 4,9 bodu, u úlohy se dvěma fakty 9,7 a 10,1 bodu. Počty pod uříznutou odpovědí: 73,0 proti 79,6 % (1,7 mld.) a 84,2 proti 91,2 % (4 mld.); s celou odpovědí na 819 nových úlohách (G19c, před oponentem) 88,3 proti 91,1 % (4 mld.): rozdíl 2,8 bodu (pásmo 0,6 až 4,9). Hrubý se 4 mld. vah (1 068 MB vypočtených) proti přesnému s 1,7 mld. (3 441 MB): počty +4,6 bodu (59 úloh lepší, 36 horší), znalosti při přísném hodnocení stejné. Oba hrubé modely překonají přesný model s 0,6 mld. vah (1 192 MB) na všech sadách o 5 až 29 bodů | ano (G2; megabajty jako výpočet: část 7 „drží“; provozní úsporu musí potvrdit sbalená sestava, S4) | vrstva 1 stavby (stupeň nad 4 bity); předpis U11, U12 |
| P5 | Paměť odpovědí většího modelu s bránou („starší brácha“, nápad majitele) | A | G4: odpovědi modelu se 14,8 mld. vah v paměti zvednou každý malý model o 5,3 až 11,5 bodu (hledací otázky) a o 12,3 až 21,3 bodu (kvízové); náhodné záznamy nic. Celý přínos leží v otázkách, které paměť pokrývá (17,2 % hledacích při 50 419 záznamech, 35,5 % kvízových při 87 622): tam je malý model s pamětí roven velkému (80,2 proti 78,5 %; 86,5 proti 85,8 %). G4t: paměť bez doučení dá stejný zisk jako doučení téhož provozu do vah (13,2 proti 13,5 %; 25,7 proti 27,3 %) | ano (část 2); omezení rozsahu podle části 5; část 6: přínos uložených odpovědí doložen, spolehlivá provozní brána ne | vrstva 6 stavby; předpis U9, U19 |
| P6 | Síť se učí s pamětí od prvního kroku: paměť pomáhá při každé hrubosti vah a zkracuje učení | B | G12: při stejně dlouhém učení pomáhá paměť faktů u 1, 2, 4 i 16 bitů na váhu v obou losováních (+12 až +85 bodů). Síť na 4 bity s pamětí (0,1004 MB) odvodí 87,3 % a dva kroky 71,2 %; bez paměti při stejných megabajtech a stejném učení 55,8 % a 7,6 %. G1d: s pamětí 99,8 až 99,9 % po 96 mil. otázek; bez paměti 90,4 % po 192 mil. v jednom losování a 27,3 % ve druhém | ano (část 5; znění opraveno) | vrstva 3 a 4 stavby; předpis U1, U40 |
| P7 | Při učení se paměť občas ruší: síť pak ví, kdy neví | B | G1b: o třetinu až polovinu méně chyb mezi odpověďmi, ve třech pořadích učení | ano (části 1 a 2; opraveno) | vrstva 4 stavby; předpis U2 |
| P12 | Hotový velký model ve 4 bitech na váhu; raději větší model hrubě než menší přesně | C | paměť 3,5 až 4× menší při asi 99 % kvality (modely 8 až 405 mld. vah; zopakovaly čtyři další skupiny) | – | vrstva 1 stavby: jistý základ a laťka, proti které se počítají naše násobky |
| P13 | Směs odborníků: otázka rozsvítí jen část sítě | C | počítá se asi pětina až desetina vah (model s 30 mld. vah počítá 3 mld. na slovo) | – | vrstva 1 stavby |
| P14 | Obsluha: víc dotazů naráz, schovaný začátek zadání, psaní napřed malým pomocníkem | C | 2 až 4× víc odpovědí z jedné karty beze ztráty kvality | – | vrstva 2 stavby |
| P15 | Po zhrubení krátké cílené doučení; přídavek běží vedle hrubých vah, nebo se učí srovnaný s jejich mřížkou | C | u 4 bitů vrátí 332 vybraných příkladů a minuty doučení počty na úroveň přesného modelu | – (výhrada k vložení přídavku: část 5) | vrstva 1 stavby; předpis U11 |
| P16 | Hrubý model se ladí na vlastních úvahách přesné podoby; po ladění odměnou kolo prostého ladění | C | cizí měření, model se 4 mld. vah: průměr pěti zkoušek 45,6 % s vlastními úvahami proti 20,1 % s úvahami většího cizího modelu. U nás (G19t, druhá vlna): doučení na ověřených řešeních přesného dvojčete 75,2 % slovních úloh proti 73,0 % bez doučení (500 úloh; mez W4 splněna) | – | vrstva 1 stavby; předpis U42, U44 |
| P17 | Šachovnice v pracovní převzaté podobě: hotová síť se převede na adresy do tabulek čísel a doučí (váha = součet položek tabulky) | C | cizí měření: asi 2 bity na váhu (paměť asi 8×), ne beze ztráty: model se 7 až 70 mld. vah ztrácí 1,4 až 5 bodů průměru zkoušek. U nás: tabulka 16 čísel zapnutá po naučení sítě odvodí 87,4 % při 0,2054 MB po 33,6 mil. otázek; běžná síť stejných megabajtů 67,1 / 79,6 / 75,4 % po 32 mil. (jedno losování, neustáleno) | ano (část 7: drží jako převzatá technologie) | vrstva 1 stavby: druhá možnost vedle tří hodnot váhy; předpis U14, U32 |
| P18 | Úvaha přes víc faktů: fakta jdou do zadání z paměti, ne z vah | C | cizí měření: z vah zůstává úvaha přes dvě fakta u hádání, ze zadání funguje. U nás (G1c): síť s pamětí 60 000 věcí, šířka 128, složí dva kroky na 100 / 100 / 99,7 % ve třech losováních | – | vrstva 3 stavby; předpis U40 |
| P19 | Pojistky samozdokonalování: kontrolní sada starých znalostí, návrat ke staré verzi, původní data se nezahazují | C | bez nich se opakované učení na vlastních výstupech hroutí | – | vrstva 6 stavby; předpis U20, U22 |
| P20 | Paměť vlastních vyřešených úloh čtená u otázky | C | u velkých přesných modelů zvedá počty a úsudek bez změny vah | – | vrstva 6 stavby; předpis U41 |
| P21 | Jistota učená ze zpětné vazby a spolehlivost zdrojů | C | prosté ladění drží jistotu kalibrovanou (chyba 0,034 proti 0,135 u ladění odměnou) | – | vrstva 6 stavby; předpis U44 |

**Slibné: tím se určitě zabýváme** (pořadí = priorita)

| č. | Směr | Co rozhodne | Stav |
|---|---|---|---|
| S4 | Skutečný provoz hrubého modelu ve sbaleném tvaru a větší hrubý základ (G21): z vypočtených megabajtů změřené | série G21, nic se neučí: sbalené soubory výrobce (463, 1 075, 2 182 a 5 994 MB) v jeho běhovém prostředí proti běžným 4bitovým souborům přesných modelů STEJNÝCH megabajtů (1 107, 2 497 a 5 028 MB). Měří se megabajty souboru a karty, rychlost, znalosti bez paměti a s pamětí (přísně) a počty s celými odpověďmi na 819 nových úlohách. Hlavní mez E2: hrubý 8 mld. proti 4bitovému 4 mld. aspoň +2 body v počtech a čtení z paměti ne horší než −1 bod (deník, kap. 28). Oponent (část 7): souhrnný verdikt dvojice musí zahrnout horní mez paměti, mez E0 a nulu neúspěšných dotazů (opraveno před prvním výsledkem); sbalený základ sám nestačí, měří se i sbalená sestava s přídavkem z G20 (S2) | třetí start zadán ve 12:23 UTC (dva stroje spadly v datovém kroku na chybějícím balíčku: chyba ve spouštěcím skriptu, žádné měření neproběhlo, asi 0,8 USD; opraveno kontrolou všech importů před během) |
| S2 | První hromada dílů na skutečném modelu: hrubý model + paměť faktů + paměť postupů na třech druzích úloh (G20) | (1) mez H3: stejně doučené přesné dvojče (běží); (2) sbalená sestava s právě tímto přídavkem: megabajty na kartě, rychlost a stejná kvalita (nová série nad G20 a G21); (3) zkouška s odebíráním důkazů: oba, jen první, jen druhý, pozměněná skutečnost, žádný (umí model fakta spojovat, nebo jen vytahovat?); (4) kontrolní doučení bez paměti u počtů; potom zkouška L16 | hrubé rameno hotové: H1 nesplněna jen na počtech, H2 splněna; rameno přesného dvojčete běží (karta do 14:28 UTC) |
| S6 | Síť si zákon v paměti najde sama (G18b) | meze oponenta: správný zákon nalezen aspoň v 90 %, správný výsledek aspoň v 85 %, pokles nejvýš 3 body při růstu ze 100 na 1 000 zákonů, funguje i pro zákony přidané po učení. Žebřík oponenta (část 7): A zákon dodán (hotovo, S11), B výběr mezi podobnými zákony (běží), C hledání v celé paměti, D zastaralé a neplatné zákony, E zákon v paměti chybí, F složení více zákonů bez daného pořadí; stupně C až F se navrhnou s mezemi po výsledku B | běží první stupeň na procesoru (zákon mezi čtyřmi podobnými řádky) |
| S11 | Zákony a postupy leží v paměti vedle faktů; čte a vykonává je malý hrubý čtenář s mezikroky (nápad majitele: druhá vrstva paměti; dříve P9 a P11) | tři losování téže podoby (1 bit, šířka 16 a 64, 200 zákonů, mezikroky): ve všech třech aspoň 95 % i podle zákona zapsaného po učení a rozdíl mezi losováními nejvýš 5 bodů (meze M0 až M3, deník 15, kap. 30); adresu si síť hledá sama (S6); srovnání s obyčejným programem, který pravidla vykoná bez sítě (oponent, část 6). Dodatek po oponentovi (část 7): mez M0 je podmínkou platnosti společného výsledku; nová mez M3b (rozdíl mezi losováními nejvýš 2 body), protože M3 je při splnění M1 a M2 splněna vždy. Výsledek se smí hlásit jen jako „zopakováno ve třech losováních tohoto umělého světa“: zkouší nové trojice známých operací, ne neznámou operaci ani výběr zákona | běží na procesoru (meze M0 až M3: deník 15, kap. 30); první ze tří losování hotové: nový zákon 99,6 %, dva kroky 99,3 %, přepsaný zákon 99,7 % (starý 0,0 %), bez řádku zákona 6,4 % |
| S5 | Co musí zůstat ve vahách (G22): fakta, pravidla a postupy v paměti × 16 / 4 / 2 / 1 bit, a pořadí učení | jedna mřížka (návrh zpřesněný oponentem, část 6): co leží v paměti (nic / fakta / fakta a pravidla / i postupy / totéž s chybnými a zastaralými záznamy) × 16 / 4 / 2 / 1 bit, tři losování, stejné množství příkladů, stejné pořadí učení, bez restartů, do ustálení; adresu si síť hledá sama; měří se i zákony přidané po učení; do megabajtů se počítá paměť, rejstřík a vyhledávač; srovnání s obyčejným programem, který pravidla vykoná. Navržené meze oponenta: ztráta proti přesné síti nejvýš 2 body, úspora celé provozní paměti aspoň 3×, správný zákon nalezen aspoň v 90 %, nový zákon použit správně aspoň v 85 %, mylnému záznamu u známé věci uvěří nejvýš v 5 %. Meze se zapíšou před během; nejdřív malá technická zkouška | návrh; po S6 (samostatné hledání zákona), jak doporučil oponent |
| S3 | Ztrácí hrubý model se 4 mld. vah počty, nebo jen nedopisuje odpověď? (nález zpětné kontroly) | bez učení: strop 1 024 dílků, uložené celé odpovědi a jejich délky, všech 1 319 zkušebních úloh; pravidlo „zeptej se znovu“ na 819 dosud nepoužitých úlohách proti prostému dotazu a proti delšímu stropu. Meze se zapíšou před během. Když ztráta zmizí, je hrubý model se 4 mld. vah na počtech roven přesnému při 7,5× menším vypočteném souboru | všechny čtyři modely hotové: D5 potvrzena (větší hrubý +9,2 bodu nad menším přesným při třetině megabajtů), D1 bodově (2,8 bodu u 4 mld. vah), D2 a D3 potvrzeny, D6 nesplněna (malý hrubý ztrácí 6,5 bodu); běží kontrola ukázek (D7, D8); karta do 16:38 UTC |
| S13 | Měkká směs sad koeficientů: váha jako plynulá směs několika naučených sad podle dotazu (část myšlenky majitele „váha s více hodnotami“; vráceno mezi slibné oponentem, část 7) | jedna kontrola: běžná síť se stejnými megabajty (šířka 36) a tvrdý výběr doučený na čtvrtý blok, vše při stejném množství učení; vedle megabajtů i rychlost. Mez před během: měkká směs aspoň o 3 body nad běžnou sítí stejných megabajtů, jinak se zavře i ona | čeká na kartu (po S4 a po sérii nad G20) |
| S8 | Jistota v procentech u odpovědi (nápad majitele): přes řetěz kroků a ze dvou svědků, u hrubého čtenáře (dříve P10) | řetěz i dva svědci na třech losováních se čtenářem na 1 bit a dlouhým učením (meze se zapíšou před během); potom svědci se společným původem (závislé zdroje). Doplnit (oponent, část 7): tři losování, chybu váženou četností skupin, nejhorší skupinu, podíl sebejistých omylů, závislé svědky a chybně přidělenou důvěryhodnost | prodloužený běh hotový: meze K2 až K5 splněny i pro čtenáře na 1 bit (jedno losování); čekají tři losování |
| S12 | Jistota záznamu roste z oprav, ne z verdiktů „dobře / špatně“; strop jistoty (nápad majitele; dříve P8) | druhá naučená síť a hodnotitelé, kteří jsou skutečné jazykové modely (pletou se jinak než vzorec); potom může hodnota jít do stavby jako výchozí nastavení. Dodatek po oponentovi (část 7): dvě ověřovací losování pro předem vybraných 97 % (meze T1v, T90v; běží) a cena chyb sečtená přes celý průběh | hotovo v umělém světě: strop je potřeba, 90 % je moc nízko, 97 a 99 % vyjdou stejně (meze T0, T1, T3 splněny; T2 ne); čeká na oponenta |
| S9 | Šachovnice v síti učené od začátku: která podoba je při stejných megabajtech nejlepší (G3c; myšlenka majitele) | stejná podoba (jedna váha = jedna adresa) se 3, 4 a 16 čísly od prvního kroku i zapnutá po naučení, a součet 8 políček zapnutý v půli; tři losování, běžné sítě stejných megabajtů se stejně dlouhým učením a stejným restartem, do ustálení; vedle megabajtů hlásit počet násobení. Mez: aspoň +5 bodů při stejných megabajtech ve dvou losováních ze tří | návrh |
| S7 | Pyramida po oborech učená od začátku, která roste (G14); potom odborníci po oborech na skutečných modelech. Společná vize majitele: stejná adresa vybírá buňku paměti i díl sítě | běh se 64 obory (v prvním losování neproběhl) a společná adresa: díl sítě vybírá stejná adresa oboru jako buňku paměti (myšlenka majitele); meze před během. Růst sítě sám je odložen jako okrajová zkouška (L18; majitel, 2. 1. 2027). Potom na skutečných modelech: kopie modelu se 7 nebo 14 mld. vah doučená na skupinu oborů proti kopii doučené na všem (dnes 1,36× u obecného patra). Požadavky oponenta (část 7) na každou další podobu růstu: měřit skutečné rozhodnutí o cestě starých otázek (v G14 byly staré ukazatele zamčené a síť přesto zapomínala), kontrolní podoby (celá síť s opakováním, větší síť od začátku, adresa dodaná programem, naučená adresa, adresa jako vstup, náhodné směrování, společná adresa, dvě nezávislé adresy) a pět rozšíření po sobě | první losování hotové: podoba růstu se zamčenými díly zastavena (Z27); šíře 64 oborů a společná adresa čekají za S4, S3, S2, S6, S11 a S5; růst sám odložen (L18) |

**Stojí za pohled: až po slibných**

| č. | Směr | Kdy |
|---|---|---|
| L1 | Žebřík při nejistotě: dohledat → zeptat se většího → „nevím“ (G7b) | po G20 (dá základ, na kterém žebřík stojí) |
| L2 | Pyramida paměti v naučené podobě: buňky pod adresou, plná buňka se dělí (G15) | po prvním losování G14 |
| L3 | Paměť textu × hrubé váhy u jazykového modelu na skutečném textu (G12b) | až mez platnosti vyjde na procesoru; dřív na kartu ne |
| L4 | Hodiny karty ke stejnému cíli: kolik učení paměť ušetří | spolu s G22 (stejné běhy) |
| L5 | Řešitel s malým učeným hodnotitelem (G8) a dvojče učené na chybách prvního (G9) | po G20 a G21 |
| L6 | Organický růst skutečného modelu: nový prstenec kolem zamčeného jádra (G10) | po L18 (první losování G14 růst se zamčenými díly nepodpořilo: Z27) |
| L7 | Značka jistoty u hrubých vah jako zdroj přesnosti | jako rameno příštího doučení skutečného hrubého modelu (G20b) |
| L8 | Kontext 4 až 10 milionů kousků textu (G11) | po G20 |
| L9 | Celek: všechny díly naráz, potom vždy jeden vyjmout (G6) | po G20, G21 a G22 |
| L10 | Vnořená rodina velikostí a znamení předání mezi sousedními velikostmi (pyramida podle velikosti v převzaté podobě) | po stupni odborníků po oborech (S7) |
| L11 | Megabajty, když je místa málo: hrubá síť s pamětí proti užší běžné síti s pamětí | spolu s G22 |
| L12 | Férová laťka pro „nevím“ a hodnocení nezávislé na délce odpovědi | součást G20b |
| L13 | Převzetí skoro stejných otázek z paměti odpovědí většího modelu: pravidlo zapsané předem a naučený výběr „odpovídá tento záznam na mou otázku?“ | na procesoru po doběhnutí fronty; je to první příčka žebříku G7b |
| L14 | Novější veřejný základ pro první velkou síť: Qwen4-35B-A3B (nápad majitele, 2. 1. 2027) | po S4 (G21) |
| L15 | Řídká pozornost pro kontext milionu dílků: model čte jen vybrané bloky kontextu (MiniMax MSA a MSA2; nápad majitele, 2. 1. 2027) | při rešerši ke kontextu, před cestou B |
| L16 | Čte doučený model paměť řešení, nebo se ji naučil přehlížet? (oponent, část 6; levná zkouška bez učení) | na modelu z hromady S2, až doběhne |
| L17 | Sady koeficientů ve velké síti (zbytek myšlenky „váha s více hodnotami podle dotazu“; dříve S10; měkká směs je S13) | až s prvním pilotem sítě učené od začátku na skutečném jazyce (po S9) |
| L18 | Ochrana starých znalostí odstupňovaná podle jistoty místo zamykání; síť roste, až když je zaplněná (upřesnění majitele, 2. 1. 2027) | až po slibných směrech a po promyšlení (majitel: okrajová zkouška, ne priorita) |

**Zavřeno** je v kapitole 7 (27 položek).

**Poctivě, kde jsme.**

Potvrzené díly dávají dnes jistě 4× na paměti a asi 10× na výpočtu proti neupravenému modelu; to je převzaté
a svět to má. Co je naše a změřené na skutečném modelu: paměť faktů nahradí 4 až 5× větší model u otázek na fakta,
vrstvy jistoty řídí důvěru, větší hrubý model je lepší než menší přesný, paměť odpovědí většího modelu dá stejný zisk
jako doučení do vah. Co je naše a jen z umělého světa: zákony a postupy v paměti s čtenářem na 1 bit, jistota
v procentech, rušení paměti, opravy. Na skutečném modelu zatím paměť nahrazuje váhy u faktů, ne u počtů a úvahy. První hromada (G20, jedno doučení):
hrubý model s jedním přídavkem čte paměť faktů a spojuje dvě fakta lépe než nedoučené přesné dvojče (46,7 proti 43,4 %;
62,5 proti 46,3 %), počty nedohání (75,6 proti 79,6 %). Zbytek rozhodnou S2 až S5. Řádová úspora na skutečném modelu prokázaná není.

**Šance na násobky** (úsudek hlavního řešitele, ne měření): 7× proti neupravenému modelu při stejné kvalitě asi
50 %. Nad to, co svět už má (4 bity + paměť + směs odborníků): aspoň 2× asi 1 ku 3, 3 až 5× asi 1 ku 6, celý řád asi
1 ku 15. Důvod: na skutečných modelech paměť zatím nahrazuje váhy u faktů, ne u počtů a úvahy, a náš jediný velký
násobek je z umělého světa.

**Čas a peníze k první velké síti.** Síť „složená“ (největší převzatý hrubý model na 1 až 2 karty + naše díly
doučené jako přídavek: čtení paměti, „nevím“, vrstvy jistoty, dotaz většímu modelu): 6 až 9 dní a 100 až 150 USD
včetně rozhodujících pokusů S3 až S6. Síť učená od začátku s našimi novými díly (šachovnice, pyramida po oborech):
nejdřív malý pilot na skutečném jazyce (1 až 2 týdny, 100 až 200 USD), velká podoba až když pilot ukáže násobek
(týdny, tisíce USD).
<!-- /soupis:six -->

## 7. Zavřeno: tím se už nezabýváme

<!-- soupis:seven -->
Tím se už nezabýváme. Zavřeno je vždy jen to, co stojí ve sloupci „v jaké podobě“. „Jak zavřeno“ rozlišuje
vyvrácení měřením od zastavení pro nepříznivý výsledek bez ustálení (to vyvrácení není). Tabulka se tvoří ze
stejného zdroje jako [dokument 18](docs/18-soupis-pokusu-a-rozhodnuti.md); ručně se nepřepisuje. Převzaté slepé
cesty z rešerše (cizí měření) jsou v [dokumentu 16](docs/16-plan-stavby.md), oddíly „Slepé cesty“.

| č. | Co | Výsledek | V jaké podobě | Jak zavřeno | Co zavřené není | Oponent |
|---|---|---|---|---|---|---|
| Z1 | Výběr neuronů přidaný na hotovou síť | pět způsobů výběru selhalo | hotový Qwen 0,5 až 3,1 mld. vah, bez doučení | vyvráceno naším měřením | výběr učený se sítí (směs odborníků, převzato) | ano (oponentura deníku 14) |
| Z2 | Dva hotové modely vedle sebe („dvě hemisféry“ jako dvě sítě) | chybují na stejných otázkách; druhý přidá nejvýš 1,6 bodu | hotové modely, bez společného učení | vyvráceno naším měřením | síť a paměť jako dvě hemisféry (potvrzeno) | ano (oponentura deníku 14) |
| Z3 | Pyramida podle velikosti složená z hotových obecných modelů, i s doučeným „vím / nevím“ (deník 14, G7, G13) | úspora uvnitř povolené ztráty 1 bodu: 1,3 až 1,4× (modely zvlášť), výpočet 0,55 až 0,78 celku u vnořené rodiny. Doučené znamení při stejné ztrátě nepřidá (1,36× proti 1,39×; číslo 1,40× bylo při ztrátě 1,07 bodu, mimo mez). Ani patro, které by přesně vědělo, kdy má pravdu, nedá víc než 2,1 až 2,2× (dvojice) a 4,2 až 4,4× (pět pater); dřívější „strop 7 až 11×“ počítal i se znalostí chyb vrcholu a se šťastnými tipy. Víc povinných pater u modelů zvlášť škodí (0,91 až 0,97×) | hotové obecné modely 0,5 až 14 mld. vah, vrcholy 14 až 110 mld. ze záznamů, 14 042 otázek z 57 oborů; vnořená veřejná rodina 0,5 / 1,5 / 3,4 mld. vah s naučenou hlavičkou, 7 195 otázek; jedno doučení, jedno losování | vyvráceno naším měřením | pyramida po oborech učená od začátku a odborníci po oborech (slibné, S7); vnořená rodina a znamení mezi sousedními velikostmi (stojí za pohled, L10); jiné kaskády velikostí a jiný způsob předání otázky výš, hodnocené cenou celé kaskády (oponent, část 6: zavřeny jsou jen zkoušené sestavy) | zčásti (G7 a cizí záznamy ano; G13 v části 5) |
| Z4 | Pevná skupina vah pro každý obor určená dodatečně | nefunguje | hotový model | vyvráceno naším měřením | skupiny, které si síť vybere při učení (převzato) | ano (oponentura deníku 14) |
| Z5 | Tabulka hodnot nebo zhrubení přidané na hotový model bez doučení | model 3,9× menší za 3 až 4 body (běžné 4 bity dají 4× za asi 1 bod); v G1 vlastní zhrubení stálo 8 až 29 bodů | hotový Qwen 0,5 až 3 mld. vah, tabulka 16 hodnot | vyvráceno naším měřením | tabulka na hotové síti s doučením (převzato); hrubý model učený výrobcem (potvrzeno) | ano (oponentura deníku 14) |
| Z6 | Text z paměti vložený před otázku s výběrem možností | škodí, −3,9 a −4,7 bodu | hotový Qwen, zkouškové otázky | vyvráceno naším měřením | otevřené otázky (tam vložený odstavec pomáhá: 6,7 → 25,8 %) | ano (oponentura deníku 14) |
| Z7 | Třídění zpráv jako důkaz úspory | počítání slov bez sítě třídí stejně dobře | tři sady krátkých zpráv | nic o cíli neříká | – | ano (titulek po posudku stažen) |
| Z8 | Paměť textu přidaná k hotovému modelu jako náhrada většího modelu při psaní | u nového textu 1,4 až 4 % | hotový Qwen, paměť přidaná dodatečně | vyvráceno naším měřením | paměť faktů; síť, která se s pamětí textu učí (stojí za pohled, L3) | ano (titulek po posudku stažen) |
| Z9 | Smyčka „návrh se přijme, když ho paměť obsahuje“ | 19,5 % proti 23,0 % u prosté kontroly | hotový Qwen 0,5 mld. vah | vyvráceno naším měřením | naučené rozhodování | ano (část 7: drží) |
| Z10 | Paměť sama místo sítě (tabulky četností; kola R11 až R16) | pod nejmenším jazykovým modelem | bajtové tabulky bez neuronové sítě | nic o cíli neříká | síť učená s pamětí | ano (naše oponentura kol Codexu) |
| Z11 | Směrování, přepojování spojů, dvojí průchod (kola R01 až R09) | čtyřikrát nula | sítě do 5 milionů vah učené minuty | nic o cíli neříká | učenou podobu měřila G17 | ano (naše oponentura kol Codexu) |
| Z12 | Ručně psané interprety (R17, R18) a původní návrh ADN verze 0 | o jazykových modelech nic neříkají; verze 0 nikdy netrénována | – | nic o cíli neříká | – | ano (naše oponentura kol Codexu) |
| Z13 | Paměť plněná provozem jako náhrada většího modelu, bez učení i s naučeným čtením (G4, G4t) | větší model nenahradí: malý model s pamětí zůstává celkově 5 až 21 bodů pod velkým; meze S1 a S3 nesplněny. Doučené čtení paměti provozu proti doučení téhož provozu do vah: +1,45 a +3,35 bodu u dvojice s 1,7 mld. vah (u 4 mld. +0,35 a +2,85); žádná z mezí T1 až T5 nevyšla na obou proudech | Qwen3 0,6 a 1,7 mld. vah a modely se třemi hodnotami váhy 1,7 a 4 mld.; paměť 300 až 87 622 odpovědí modelu se 14,8 mld. vah; dva proudy otázek, jedno losování | vyvráceno naším měřením | paměť odpovědí jako pomoc s bránou (potvrzeno); částečná náhrada jen u otázek, které brána bezpečně pozná jako pokryté (otevřené, L13). Paměť vlastních ověřených řešení podobných úloh je zavřena zvlášť (Z26) | zčásti (G4 ano; G4t v části 5) |
| Z14 | Předání výš podle toho, jestli odpověď potvrdí paměť podobných otázek | třídí správné od špatných na 0,57 až 0,58 (mez 0,80) | data G4t; pohled bez předem dané série | vyvráceno naším měřením | znamení učené od začátku | ano (část 7: drží s výhradou: jen pro tento příznak) |
| Z15 | Šachovnice od prvního kroku v podobě „čtyři váhy = jedno políčko tabulky 256 položek“ (G3a) | malá síť stejná jako běžná síť stejně velkého souboru (46,3 % proti 44,0 až 48,7 % při 0,11 MB), větší horší (74,6 % při 0,39 MB proti 94,1 až 96,5 % při 0,37 MB); mez +15 bodů nesplněna | umělý svět (60 000 věcí, 200 pravidel), šířka 64 až 192, 32 mil. otázek, jedno losování; křivky na konci ještě rostly | zastaveno: výsledek nepříznivý, ale neustáleno (nevyvráceno) | jedna tabulka 3 čísel pro celou síť od prvního kroku (je nad běžnou sítí; slibné, S9); tabulka zapnutá po naučení (slibné, S9). Dřívější věta „od prvního kroku šachovnice nefunguje“ platila jen pro tuto jednu podobu | ano (část 7: drží) |
| Z16 | Šachovnice jako součet 2 až 8 políček od prvního kroku (G3b) | 2 / 4 / 6 / 8 políček odvodí 22,0 / 34,9 / 32,1 / 11,3 % (běžná síť stejně velkého souboru 44,0 až 48,7 %) | umělý svět, šířka 96, skupiny po 8 vahách, seznamy po 16 položkách, 32 mil. otázek, jedno losování, jeden blok učení; neustáleno | zastaveno: výsledek nepříznivý, ale neustáleno (nevyvráceno) | součet zapnutý v půli učení (+39,6 bodu proti součtu od prvního kroku; slibné, S9; dřív zavřeno neprávem); součet položek na hotové síti s doučením (převzato) | ano (část 5: „zastaveno pro nízkou očekávanou návratnost, nevyvráceno“) |
| Z17 | Hrubé váhy beze ztráty, když pravidla zůstanou ve vahách a v paměti jsou jen fakta (G12, mez Q1) | síť na 4 bity s pamětí 87,3 % proti 99,5 % přesné s pamětí (ztráta 12 bodů, mez nesplněna); 2 bity a 1 bit u dna | umělý svět, 200 pravidel ve vahách, síť šířky 64, restarty v plné rychlosti učení; jedno celé losování a druhé zčásti; dva kroky ustálené nebyly | vyvráceno naším měřením | pravidla v paměti (potvrzeno); tabulka zapnutá po naučení v tomto světě; širší hrubá síť stejných megabajtů; kolik bitů stačí, když v paměti leží i pravidla a postupy (slibné, S5) | ano (část 5: zavřít jen tuto konfiguraci; přijato) |
| Z18 | Naše tvrzení „fakta ve vahách trvale vytlačí odvozování“ a „17 sítí ze 17“ (G1c, G1d) | staženo. Síť bez paměti se odvozovat naučí také, jen pomaleji a nespolehlivě (24,4 → 72,1 → 85,2 → 90,4 % po 48 / 96 / 144 / 192 mil. otázek v jednom losování, 27,3 % ve druhém; nejtěžší běhy ustálené nebyly). Sítě bez paměti učené na všem naráz skládají i dva kroky | umělý svět, šířka 64 a 128, dvě až tři losování | vyvráceno naším měřením | paměť zkracuje a zpevňuje učení (potvrzeno, P6); vliv pořadí učení (slibné, S5); trvalé vytlačení není vyvráceno ani prokázáno | ano (část 5; znění opraveno) |
| Z19 | Zákon jako postup s odpovědí naráz, bez mezikroků (G18, třetí vlna) | úroveň hádání (6,7 a 6,5 %) | umělý svět, síť šířky 64, přesná i 1 bit, 4 mil. otázek | vyvráceno naším měřením | s psanými mezikroky 100 % v jednom losování (slibné, S11); jiné přímé výpočty bez mezikroků a delší učení | ano (část 7: drží s výhradou: jen tato podoba při tomto rozpočtu učení) |
| Z20 | Čtyři podobné vyřešené úlohy přiložené ke každé otázce hrubému modelu bez doučení (G19; G19t, mez W1) | 1,7 mld. vah: 73,0 → 68,2 % (podobné ukázky) a 72,4 % (náhodné); ztráta při učení je s ukázkami stejná jako bez nich (0,567 proti 0,564), tedy ta paměť nenesla použitelnou informaci. U 4 mld. vah je znaménko kladné: 84,2 → 85,6 % (podobné ukázky) a 86,8 % (náhodné), skoro celé přes nedopsané odpovědi; náhodné ukázky tedy pomohly víc než podobné a přínos vyhledávání doložen není | veřejný model se třemi hodnotami váhy 1,7 a 4 mld. vah, 500 slovních úloh, strop 400 dílků; paměť krátkých vzorových řešení sady i vlastních ověřených řešení přesného dvojčete | vyvráceno naším měřením | model se 4 mld. vah (tam se bodově zlepšil; rozhoduje S3 s dodatkem D7: nejpodobnější proti náhodným, pevným a žádným ukázkám); dotaz znovu jen tam, kde model nedopsal (slibné, S3). Doučené čtení paměti vlastních ověřených řešení je zavřeno zvlášť (Z26) | ano (část 5) |
| Z21 | Doučení hrubého modelu na krátkých vzorových řešeních datové sady (G19t, první vlna) | 73,0 → 61,2 % bez paměti a 59,2 % s pamětí. Příčinu ze souborů určit nejde (jedna rychlost, jeden tvar cíle, bez kontrolního ramene); věta „škodí to, na čem se učilo“ je domněnka opřená o cizí práci | veřejný model se třemi hodnotami váhy 1,7 mld. vah, malý přídavek, dvě kola po 935 krocích | vyvráceno naším měřením | ladění na vlastních ověřených řešeních přesné podoby (převzato; u nás 73,0 → 75,2 %, v pásmu nejistoty, neškodí) | ano (část 5) |
| Z22 | Koeficient směru a sady koeficientů: úspora megabajtů v malé síti a výběr sady podle druhu otázky, i v podobě „podle čtené buňky paměti“ (G17, konečný stav) | při stejných megabajtech žádný zisk: naučený výběr sad je proti křivce běžných sítí −0,2 až −16,6 bodu (šířka 40: 95,4 % při 0,161 MB; 64 sad při šířce 32: 82,1 % při 0,184 MB); nad křivkou jsou jen měkká směs (+3,4) a sada podle buňky paměti (+3,2 a +2,8), pod mezí +10. Meze S1, S2, S4 nesplněny. Přínos při stejné šířce (+1,2 až +11,4 bodu) není tím, že sada sleduje druh otázky: ve světě bez oborů je skoro stejný (+3,1 proti +3,9; mez S5 nesplněna) a naučený výběr sleduje obory jen ve 25 až 45 % (mez S7 chtěla 50 %). I úplné sady neuronů dají při stejných megabajtech totéž co širší běžná síť (99,6 proti 99,7 %) | umělý svět (20 000 věcí, 200 pravidel v 8 oborech), síť šířky 32 až 48, 4 až 64 sad, učeno od začátku do ustálení (61 bloků, 0 spadlých), jedno losování. V podobě „podle buňky paměti“ byla adresou značka oblasti dodaná programem | vyvráceno naším měřením | velká síť, kde sada stojí zlomek procenta souboru a šířka je drahá; měkká směs sad (slibné, S13); sady adres do jedné tabulky a společná adresa pro paměť i díl sítě (součást S7; neměřilo se nikdy). Dva běhy konec stroje uřízl (svět bez oborů se sadami ve čtvrtém bloku, úplné sady se 16 díly): zastaveno, nevyvráceno | ano (část 7: správně pro měřené podoby; měkká směs vrácena mezi slibné, S13) |
| Z23 | Vrstvy jistoty jako zdroj přesnosti u přesných vah (G1, mez přesnosti) | správných odpovědí při nejvýš 3 % chyb jen o 1,2 bodu víc | Qwen 0,5 až 7 mld. vah, přesné váhy | vyvráceno naším měřením | vrstvy jako pojistka důvěry (potvrzeno); značka jistoty u hrubých vah (stojí za pohled, L7) | ano (část 2) |
| Z24 | Růst paměti jen z verdiktů „dobře / špatně“ bez oprav | skoro nic | umělý svět | vyvráceno naším měřením | opravy (potvrzeno) | ano (části 1 a 2) |
| Z25 | Převzaté slepé cesty z rešerše: doučování faktů do vah; zaokrouhlení na 2 bity bez učení; prořezání vah; přepínání mezi dvěma modely; vypínání částí hotové sítě; opakované doučování na vlastních výstupech; učení proti hodnotiteli bez známé odpovědi; pokyn v zadání místo naučené důvěry | např. fakta doučená do vah 50 až 59 % proti 87,5 % u dohledání | 53 položek, každá s konfigurací a zdrojem v dokumentu 16 | vyvráceno cizím měřením | vždy jen konfigurace uvedená u položky | – |
| Z26 | Paměť řešení podobných úloh od přesného učitele (se správným výsledným číslem) jako pomoc hrubému modelu s počty, bez doučení i s doučeným čtením (G19t, druhá vlna; dříve S1) | 500 slovních úloh. Hrubý model sám 73,0 % (365 úloh). S pamětí bez doučení 68,6 % (343): −4,4 bodu, pásmo −8,4 až −0,4; opraveno 39, pokaženo 61. Doučený číst paměť a zeptaný s ní 73,8 % (369): proti témuž modelu doučenému bez paměti (75,2 %, 376) −1,4 bodu, pásmo −4,2 až +1,4. Hlavní mez W2 (aspoň 78,6 %) nesplněna o 4,8 bodu, W1 a W3 také ne. Přesnému dvojčeti táž paměť také nepomohla (79,6 → 78,4 %). Nejde jen o nedopsané odpovědi: kde obě odpovědi doběhly, je s pamětí hůř (hrubý 75,2 proti 80,0 %, přesný 80,7 proti 83,7 %) | veřejný model se třemi hodnotami váhy 1,7 mld. vah; paměť 6 217 řešení, která přesné dvojče vyřešilo správně na učicí sadě; ke každé otázce čtyři nejpodobnější řešení JINÝCH úloh (v průměru 1 160 dílků čtení navíc); malý přídavek, jedno kolo doučení, strop odpovědi 400 dílků, jedno losování | vyvráceno naším měřením | jiný recept než tento (jiný model, jiná paměť, jiné doučení); otázka, jestli doučený model paměť čte, nebo se ji naučil přehlížet: doučení s pamětí její škodu odstranilo (bez paměti → s pamětí: −5,6 bodu u modelu doučeného bez ní, +0,2 u doučeného s ní; rozdíl +5,8 bodu, pásmo +1,2 až +10,8), ale nic nepřidalo (L16); G20 ukázala na jiném doučení totéž (−4,4 bodu před doučením, +2,0 po něm; rozdíl +6,4, pásmo +1,4 až +11,2); paměť faktů a zákonů (potvrzeno); zapamatovaná odpověď na TUTÉŽ otázku (potvrzeno, G4); doučení samotné na ověřených řešeních (neškodí: 73,0 → 75,2 %, v pásmu nejistoty, celý zisk z dopsaných odpovědí); větší hrubý model a celé odpovědi (S3, S4); hromada dílů (S2) | ano (část 6: verdikty mezí uznány; zavřen je jen tento recept; doučení s pamětí stálo 4,4× víc času) |
| Z27 | Růst sítě přidáním dílů k zamčeným starým dílům, díly vybrané podle pravidla „provoz × chybovost“ (G14, první losování) | pravidlo nemělo výhodu proti náhodnému přidání ve třech srovnáních ze tří: nové obory 46,7 proti 55,5 % (s opakováním starých otázek), 64,4 proti 82,5 % (bez opakování), 88,3 proti 89,2 % (síť „malá na svůj svět“). Pravidlo a pouhý provoz vybraly stejné díly (běhy totožné). Staré obory po růstu 97,3 → 88,5 % (mez R3 chtěla nejvýš −1 bod). Prosté doučení celé odemčené sítě s opakováním dalo na nových oborech 99,2 % při stejné ztrátě starých (88,0 %). Vyrostlá síť je 51 bodů pod sítí učenou na všem od začátku (mez R6). Meze: R0 a R5 splněny; R1 až R3 a R6 podle křivky nedoučeno (mez R10), bodově nesplněny; R9 nesplněna a její předpoklad neplatil (síť se bez růstu doučila na 97,7 %); R7 nerozhodnuta (běh se 64 obory neproběhl); R8 nesplněna (+14 % dílů místo +25 %) | umělý svět pravidel, 16 oborů (4 nové), síť tří vrstev šířky 64, díly po 16 neuronech, nový díl jako kopie nebo průměr sousedů, staré díly zamčené (zamčení byla volba pokusu převzatá z prací o růstu sítí, ne myšlenka majitele), 8 milionů otázek doučení, jedno losování z pěti plánovaných | zastaveno: výsledek nepříznivý, ale neustáleno (nevyvráceno) | pyramida po oborech jako taková a šíře 64 oborů (neproběhla); myšlenka majitele v upřesněné podobě: nezamykat, ale ztížit přepis toho, co je potvrzené, a růst až po zaplnění (L18); jiná měřidla zaplnění (střet gradientů, zapomínání, zkušebně přidaná kapacita); růst paměti (potvrzen); růst skutečného modelu (L6) | ano (část 7: správně zastaveno v měřené podobě) |
<!-- /soupis:seven -->

## 8. Co běží a co se pustí dál

Tento stroj má 4 procesorová jádra a žádnou kartu; pokusy na kartách běží na pronajatých strojích placených jen
z kreditu, který předplatil majitel (pravidlo 13). Stroj jen pro připravenou sérii, vždy s automatickým vypnutím,
po zkopírování výsledků smazat.

<!-- soupis:eight -->
Pořadí a stav pokusů. Tvoří se ze stejného zdroje jako [dokument 18](docs/18-soupis-pokusu-a-rozhodnuti.md).
**Brána (pokyn majitele z 2. 1. 2027).** Nové pokusy se spouštějí až po dokončení tohoto pořádku; běžící se
nechávají doběhnout. Potom nejslibnější první: S3 (nedopsané odpovědi, bez učení), S4 (sbalený provoz), oprava běhu
se 64 obory v G14, S5, S6, S9.

**Běží**

| Pokus | Kde | Stav | Kdy skončí |
|---|---|---|---|
| G19c: kontrolní krok s ukázkami (S3) | karta | všechny čtyři modely hotové: větší hrubý je o 9,2 bodu nad menším přesným při třetině megabajtů (D5 potvrzena); malý hrubý ztrácí 6,5 bodu (D6 nesplněna); běží kontrola ukázek (D7, D8) | stroj do 16:38 UTC |
| G21: sbalený hrubý model proti 4bitovému stejných megabajtů (S4) | karta | čtvrtý start běží od 12:32 (tři starty spadly na chybách spouštěcího skriptu, žádné měření; kontrola balíčků a souborů je teď první krok) | stroj do 17:33 UTC |
| G20: první hromada dílů na skutečném modelu (S2) | karta | hrubé rameno hotové (H1 nesplněna jen na počtech); běží přesné dvojče se stejným doučením (mez H3) | stroj do 14:28 UTC |
| Hledání zákona (S6, první stupeň), tři losování čtenáře zákonů (S11), ověřovací losování stropu jistoty (S12) | procesor | běží fronta; první losování čtenáře hotové (jeden krok 99,6 %, dva kroky 99,3 %); hledání zákona se zatím neučí (33 % při učení) | kolem 14:00 UTC |

**Další pokusy v pořadí priority** (každý má rešerši, meze zapsané před prvním během a zkoušku v malém; u každého
stojí, co je převzaté a co nové, v deníku 15)

| č. | Směr | Co už víme | Co rozhodne (pokus a mez) | Cena | Stav |
|---|---|---|---|---|---|
| S4 | Skutečný provoz hrubého modelu ve sbaleném tvaru a větší hrubý základ (G21): z vypočtených megabajtů změřené | „7× menší soubor“ je zatím výpočet (456,9 MB vah + 34,9 MB přídavku proti 3 441 MB); u nás model běžel rozbalený. Sbalený soubor výrobce existuje (442 až 467 MB, 2,125 bitu na váhu, což sedí s naším výpočtem) a běží v běžném programu. Větší hrubý model je lepší než menší přesný (P4), takže základem hromady má být největší hrubý model, který se vejde na kartu | série G21, nic se neučí: sbalené soubory výrobce (463, 1 075, 2 182 a 5 994 MB) v jeho běhovém prostředí proti běžným 4bitovým souborům přesných modelů STEJNÝCH megabajtů (1 107, 2 497 a 5 028 MB). Měří se megabajty souboru a karty, rychlost, znalosti bez paměti a s pamětí (přísně) a počty s celými odpověďmi na 819 nových úlohách. Hlavní mez E2: hrubý 8 mld. proti 4bitovému 4 mld. aspoň +2 body v počtech a čtení z paměti ne horší než −1 bod (deník, kap. 28). Oponent (část 7): souhrnný verdikt dvojice musí zahrnout horní mez paměti, mez E0 a nulu neúspěšných dotazů (opraveno před prvním výsledkem); sbalený základ sám nestačí, měří se i sbalená sestava s přídavkem z G20 (S2) | asi 2 USD | třetí start zadán ve 12:23 UTC (dva stroje spadly v datovém kroku na chybějícím balíčku: chyba ve spouštěcím skriptu, žádné měření neproběhlo, asi 0,8 USD; opraveno kontrolou všech importů před během) |
| S2 | První hromada dílů na skutečném modelu: hrubý model + paměť faktů + paměť postupů na třech druzích úloh (G20) | hrubé rameno je hotové (jedno doučení jedním přídavkem; 492 MB vypočtených proti 3 441 MB přesného dvojčete bez doučení). Znalosti s pamětí 46,7 proti 43,4 % (+3,3 bodu, pásmo +1,5 až +5,0); dvě fakta z dodaných odstavců 62,5 proti 46,3 % (+16,2; při přísném hodnocení 70,4 proti 52,2); počty s pamětí řešených úloh 75,6 proti 79,6 % (−4,0; pásmo −7,6 až −0,4). Hlavní mez H1 nesplněna jen na počtech (chybí 3,0 bodu); H2 „nic se nerozbilo“ splněna bodově (znalosti bez paměti −1,7 bodu). Proti převzatému přesnému čtenáři stejné velikosti (OCC) je hrubý model s přídavkem na dvou faktech +2,7 bodu (v pásmu nejistoty) a na znalostech s pamětí +4,3. Před doučením: 42,9 / 44,4 / 68,6 %. **Po oponentovi (část 7; přepočet souhlasí):** 93,4 % čistého zisku u znalostí (71 ze 76 odpovědí) je u otázek, jejichž zdrojový odstavec v paměti zůstal; se správným odstavcem má doučený hrubý model 77,3 %, nedoučené přesné dvojče 69,85 % (+7,45 bodu, pásmo 5,4 až 9,5), s běžným vyhledáváním 46,7 %: rezerva 30,6 bodu je ve vyhledávání. U spojování dvou faktů smíme říkat jen „výrazně lepší výsledky s dodanými odstavci“, ne „lépe uvažuje“ (odpovědi se zkrátily z 5,0 na 2,2 slova; může jít o lepší vytahování krátké odpovědi). Sedminásobek je poměr vypočtených megabajtů vah, ne změřená provozní úspora | (1) mez H3: stejně doučené přesné dvojče (běží); (2) sbalená sestava s právě tímto přídavkem: megabajty na kartě, rychlost a stejná kvalita (nová série nad G20 a G21); (3) zkouška s odebíráním důkazů: oba, jen první, jen druhý, pozměněná skutečnost, žádný (umí model fakta spojovat, nebo jen vytahovat?); (4) kontrolní doučení bez paměti u počtů; potom zkouška L16 | běží; asi 3 USD | hrubé rameno hotové: H1 nesplněna jen na počtech, H2 splněna; rameno přesného dvojčete běží (karta do 14:28 UTC) |
| S6 | Síť si zákon v paměti najde sama (G18b) | v G18 adresu zákona dodával program a síť řádek jen četla; to je nejslabší místo nejslibnějšího výsledku | meze oponenta: správný zákon nalezen aspoň v 90 %, správný výsledek aspoň v 85 %, pokles nejvýš 3 body při růstu ze 100 na 1 000 zákonů, funguje i pro zákony přidané po učení. Žebřík oponenta (část 7): A zákon dodán (hotovo, S11), B výběr mezi podobnými zákony (běží), C hledání v celé paměti, D zastaralé a neplatné zákony, E zákon v paměti chybí, F složení více zákonů bez daného pořadí; stupně C až F se navrhnou s mezemi po výsledku B | procesor; potom asi 2 USD | běží první stupeň na procesoru (zákon mezi čtyřmi podobnými řádky) |
| S11 | Zákony a postupy leží v paměti vedle faktů; čte a vykonává je malý hrubý čtenář s mezikroky (nápad majitele: druhá vrstva paměti; dříve P9 a P11) | G18, umělý svět, každá podoba jedno losování: čtenář na 1 bit (šířka 16, 0,0064 MB) odvodí 100 % při 200 zákonech, i podle zákona zapsaného nebo přepsaného po učení (novým se řídí ve 100 %, starým v 0 %; bez řádku zákona hádá: 1,7 až 6,6 %). Při 2 000 zákonech 95,9 až 98,7 % (šířka 16) a 100 % (šířka 64, 0,0363 MB). Postup z několika úkonů: s psanými mezikroky 100 % (přesná síť i 1 bit), bez nich úroveň hádání (6,7 a 6,5 %). Procesor 2. 1.: šířka 64 na 1 bit s postupy, které si síť píše sama (0,0339 MB): dva kroky 99,5 %, dva kroky podle nových zákonů 99,3 %; šířka 16 na 2 bity (0,0087 MB) 100 %; šířka 12 a 8 na 1 bit nefunguje (jeden krok 11,5 a 8,5 %). Co změřeno není: adresu zákona dodával program; „57× menší“ platí jen pro samotného čtenáře (s pamětí zákonů a faktů asi 10× při 200 zákonech, při 2 000 menší není); čtenář šířky 64 počítá 3,9× víc než síť se zákony ve vahách. Oponent: část 5 „nejslibnější výsledek“; část 6 „velmi slibné“, ale jedno losování a adresa od programu, proto ne „potvrzeno“ | tři losování téže podoby (1 bit, šířka 16 a 64, 200 zákonů, mezikroky): ve všech třech aspoň 95 % i podle zákona zapsaného po učení a rozdíl mezi losováními nejvýš 5 bodů (meze M0 až M3, deník 15, kap. 30); adresu si síť hledá sama (S6); srovnání s obyčejným programem, který pravidla vykoná bez sítě (oponent, část 6). Dodatek po oponentovi (část 7): mez M0 je podmínkou platnosti společného výsledku; nová mez M3b (rozdíl mezi losováními nejvýš 2 body), protože M3 je při splnění M1 a M2 splněna vždy. Výsledek se smí hlásit jen jako „zopakováno ve třech losováních tohoto umělého světa“: zkouší nové trojice známých operací, ne neznámou operaci ani výběr zákona | procesor | běží na procesoru (meze M0 až M3: deník 15, kap. 30); první ze tří losování hotové: nový zákon 99,6 %, dva kroky 99,3 %, přepsaný zákon 99,7 % (starý 0,0 %), bez řádku zákona 6,4 % |
| S5 | Co musí zůstat ve vahách (G22): fakta, pravidla a postupy v paměti × 16 / 4 / 2 / 1 bit, a pořadí učení | zákony v paměti čte čtenář na 1 bit (S11); se zákony ve vahách hrubé váhy bolí (G12). Zpětná kontrola: sítě bez paměti učené na všem naráz dva kroky skládají (šířka 64: 74,5 / 44,8 / 46,3 %; šířka 128: 99,7 / 76,6 / 100 %), sítě učené nejdřív na faktech ne (5,7 až 8,3 % a 68,2 / 8,2 / 7,1 %), v šesti dvojicích ze šesti. Brzda je tedy aspoň zčásti pořadí učení a restarty, ne „fakta ve vahách“ | jedna mřížka (návrh zpřesněný oponentem, část 6): co leží v paměti (nic / fakta / fakta a pravidla / i postupy / totéž s chybnými a zastaralými záznamy) × 16 / 4 / 2 / 1 bit, tři losování, stejné množství příkladů, stejné pořadí učení, bez restartů, do ustálení; adresu si síť hledá sama; měří se i zákony přidané po učení; do megabajtů se počítá paměť, rejstřík a vyhledávač; srovnání s obyčejným programem, který pravidla vykoná. Navržené meze oponenta: ztráta proti přesné síti nejvýš 2 body, úspora celé provozní paměti aspoň 3×, správný zákon nalezen aspoň v 90 %, nový zákon použit správně aspoň v 85 %, mylnému záznamu u známé věci uvěří nejvýš v 5 %. Meze se zapíšou před během; nejdřív malá technická zkouška | procesor + asi 3 USD | návrh; po S6 (samostatné hledání zákona), jak doporučil oponent |
| S3 | Ztrácí hrubý model se 4 mld. vah počty, nebo jen nedopisuje odpověď? (nález zpětné kontroly) | odpovědi se řezaly po 400 slovních dílcích. U 4 mld. vah je 32 z 35 úloh, které dělí hrubý model od přesného, odpověď bez závěrečného řádku; kde oba dopsali, je rozdíl 2,3 bodu místo 7,0. Pravidlo „zeptej se znovu se čtyřmi ukázkami jen tam, kde nedopsal“ dalo zpětně +1,6 až +3,8 bodu u všech čtyř modelů (hrubý se 4 mld.: 84,2 → 88,0 %), ale nebylo zapsané předem. G19c, první model ze čtyř (hrubý, 4 mld. vah) na 819 nových úlohách: celé odpovědi 88,3 % proti 81,7 % pod starým stropem, +6,6 bodu (pásmo +4,9 až +8,3; opraveno 54, pokaženo 0): mez D2 potvrzena. **Hlavní mez D1:** přesný model se 4 mld. vah má s celými odpověďmi 91,1 %, hrubý 88,3 %: rozdíl 2,8 bodu (pásmo 0,6 až 4,9) místo 6,3 bodu pod starým stropem; mez (nejvýš 3,0) splněna bodově, nepotvrzena. Ztráta se tedy z větší půlky ukázala jako vada měření, zbytek je skutečný. Dotaz znovu tam, kde chybí řádek s výsledkem, přidal pod starým stropem +3,4 bodu (+2,1 až +4,8). Paměť podobných řešených úloh ani s celými odpověďmi nepomohla (−1,2 bodu; −3,4 až +1,0). **Po oponentovi (část 7; přepočet souhlasí):** delší odpověď odstranila 55,8 % rozdílu (29 z 52 úloh); vliv délky je potvrzen, překročení poloviny statisticky ne (+0,4 bodu nad polovinu, pásmo −1,1 až +1,9). Hrubý model píše o 15 % víc (261 proti 226 napsaným dílkům; čísla 361 a 326 byla přečtené a napsané dílky dohromady) a 32 odpovědí nedopsal ani pod delším stropem (přesný 1): delší psaní je skutečná provozní cena | bez učení: strop 1 024 dílků, uložené celé odpovědi a jejich délky, všech 1 319 zkušebních úloh; pravidlo „zeptej se znovu“ na 819 dosud nepoužitých úlohách proti prostému dotazu a proti delšímu stropu. Meze se zapíšou před během. Když ztráta zmizí, je hrubý model se 4 mld. vah na počtech roven přesnému při 7,5× menším vypočteném souboru | asi 2 USD | všechny čtyři modely hotové: D5 potvrzena (větší hrubý +9,2 bodu nad menším přesným při třetině megabajtů), D1 bodově (2,8 bodu u 4 mld. vah), D2 a D3 potvrzeny, D6 nesplněna (malý hrubý ztrácí 6,5 bodu); běží kontrola ukázek (D7, D8); karta do 16:38 UTC |
| S13 | Měkká směs sad koeficientů: váha jako plynulá směs několika naučených sad podle dotazu (část myšlenky majitele „váha s více hodnotami“; vráceno mezi slibné oponentem, část 7) | G17, jedno losování, malá síť šířky 32 se 16 sadami: při stejných megabajtech (0,129 MB) a stejném učení (třetí blok) má měkká směs 83,1 % správných jednokrokových odvození, tvrdý výběr jedné sady 77,4 % (+5,7 bodu); po čtvrtém bloku 84,9 %. Běžná síť stejné šířky bez sad má 73,5 % při 0,111 MB, běžná síť šířky 40 má 95,4 % při 0,161 MB: při stejných megabajtech tedy měkká směs vychází zhruba nastejno s širší běžnou sítí (odhad z přímky mezi dvěma šířkami 81,5 %) a počítá pomaleji (38 proti 66 tisícům odpovědí za vteřinu). Přímé měření běžné sítě se stejnými megabajty chybí | jedna kontrola: běžná síť se stejnými megabajty (šířka 36) a tvrdý výběr doučený na čtvrtý blok, vše při stejném množství učení; vedle megabajtů i rychlost. Mez před během: měkká směs aspoň o 3 body nad běžnou sítí stejných megabajtů, jinak se zavře i ona | asi 4 hodiny levné karty, 1,5 USD | čeká na kartu (po S4 a po sérii nad G20) |
| S8 | Jistota v procentech u odpovědi (nápad majitele): přes řetěz kroků a ze dvou svědků, u hrubého čtenáře (dříve P10) | G18, umělý svět, jedno losování: přes řetěz kroků do 1,9 bodu od skutečnosti (přesná síť) a 2,2 bodu (1 bit). Dva svědci: přesná síť do 1,7 bodu; síť na 1 bit 9,7 bodu (záznamy se řídí v 99,7 %, věcně správně odpoví v 62,9 %), společná mez nesplněna. Když počet udělá program nad značkami, které síť přečte, je odstup 2,4 bodu (změřeno). Po čtyřnásobném učení (16 milionů otázek, jediné povolené prodloužení) je i síť na 1 bit u dvou svědků do 2,2 bodu od skutečnosti (přesná 1,7) a souhlas dvou slabých svědků zvedá její jistotu o 27,5 bodu (skutečnost 27,2): meze K2 až K5 splněny; hrubému čtenáři nechyběly bity, ale učení. Oponent (část 5): řetěz předběžně ověřen; část 6: z jednoho losování to do „potvrzeno“ nepatří. **Po oponentovi (část 7):** meze K2 až K5 u jednobitového čtenáře uznány pro tento běh (přepočet: 34 400 otázek, 84 skupin, chyba 2,19 bodu, nejhorší skupina 12,6 bodu); věta „hlava jistoty musí být přesná“ se stahuje. Neplyne z toho, že model pozná, který zdroj mluví pravdu: věcně správně odpovídá v 62,9 % | řetěz i dva svědci na třech losováních se čtenářem na 1 bit a dlouhým učením (meze se zapíšou před během); potom svědci se společným původem (závislé zdroje). Doplnit (oponent, část 7): tři losování, chybu váženou četností skupin, nejhorší skupinu, podíl sebejistých omylů, závislé svědky a chybně přidělenou důvěryhodnost | procesor | prodloužený běh hotový: meze K2 až K5 splněny i pro čtenáře na 1 bit (jedno losování); čekají tři losování |
| S12 | Jistota záznamu roste z oprav, ne z verdiktů „dobře / špatně“; strop jistoty (nápad majitele; dříve P8) | nový prvek 2b, umělý svět: paměť z 56 na 96 % správných záznamů; mylných záznamů 4× až 15× méně (oponent, části 1 a 2: ano, po opravě). Strop 97 % byla zvolená hodnota (oponent, části 5 a 6). Změřeno 2. 1. 2027 (24 běhů, tři losování hodnotitelů, jedna síť; před oponentem): strop je potřeba: bez něj zůstane po změně světa mezi záznamy „nejspíš pravda“ 19,2 % mylných, se stropem 97 nebo 99 % 12,5 % (těžké nastavení: hodnotitelé se pletou společně) a 10,4 proti 2,7 % (nezávislí hodnotitelé). Strop 90 % je moc nízko: jediný společný omyl hodnotitelů smaže pravdivý záznam (665 proti 156 smazaných pravdivých záznamů, správných odpovědí o 1,5 bodu méně). Mezi 97 a 99 % není v tomto světě žádný rozdíl. Meze T0, T1, T3 splněny, T2 (jedna hodnota lepší než obě ostatní) ne | druhá naučená síť a hodnotitelé, kteří jsou skutečné jazykové modely (pletou se jinak než vzorec); potom může hodnota jít do stavby jako výchozí nastavení. Dodatek po oponentovi (část 7): dvě ověřovací losování pro předem vybraných 97 % (meze T1v, T90v; běží) a cena chyb sečtená přes celý průběh | procesor | hotovo v umělém světě: strop je potřeba, 90 % je moc nízko, 97 a 99 % vyjdou stejně (meze T0, T1, T3 splněny; T2 ne); čeká na oponenta |
| S9 | Šachovnice v síti učené od začátku: která podoba je při stejných megabajtech nejlepší (G3c; myšlenka majitele) | zpětná kontrola: jedna tabulka 3 čísel pro celou síť od prvního kroku je nad běžnou sítí stejných megabajtů (+4,7 / +4,8 / +12,3 bodu; jedno losování) a žádný souhrn ji nepočítal. Tabulka 16 čísel zapnutá po naučení: 87,4 % proti 67,1 až 79,6 %. Součet 8 políček zapnutý v půli učení: 51,3 % proti 11,7 % u téhož součtu od prvního kroku (+39,6 bodu; běh uříznut před koncem a zavřen neprávem). Tabulka 4 čísel zapnutá po naučení je zatím pod běžnou sítí (27,3 proti 43,7 až 48,3 %) | stejná podoba (jedna váha = jedna adresa) se 3, 4 a 16 čísly od prvního kroku i zapnutá po naučení, a součet 8 políček zapnutý v půli; tři losování, běžné sítě stejných megabajtů se stejně dlouhým učením a stejným restartem, do ustálení; vedle megabajtů hlásit počet násobení. Mez: aspoň +5 bodů při stejných megabajtech ve dvou losováních ze tří | procesor + asi 2 USD | návrh |
| S7 | Pyramida po oborech učená od začátku, která roste (G14); potom odborníci po oborech na skutečných modelech. Společná vize majitele: stejná adresa vybírá buňku paměti i díl sítě | G14, první losování (umělý svět, 16 oborů, síť šířky 64): pravidlo růstu majitele (provoz × chybovost) nemělo výhodu proti náhodnému přidání dílů ve třech srovnáních ze tří (nové obory 46,7 proti 55,5 %; bez opakování starých otázek 64,4 proti 82,5 %; v síti „malé na svůj svět“ 88,3 proti 89,2 %); dvě srovnání nejsou doučená (mez R10), třetí stálo na neplatném předpokladu. Zamknout staré díly a přidat nové vyšlo hůř než doučit celou síť s opakováním starých otázek (nové obory 46,7 až 55,5 % proti 99,2 % při stejné ztrátě starých). Zamčení samo staré obory neochrání (97,3 → 7,4 %; mez R5 splněna). Běh se 64 obory neproběhl, šíře (mez R7) je nerozhodnutá. Dřívější pyramidové série měřily jen pyramidu podle velikosti z hotových modelů; tam je pákou podle našeho výkladu odbornost patra (doučené patro +1,7 až +3,2 bodu) | běh se 64 obory (v prvním losování neproběhl) a společná adresa: díl sítě vybírá stejná adresa oboru jako buňku paměti (myšlenka majitele); meze před během. Růst sítě sám je odložen jako okrajová zkouška (L18; majitel, 2. 1. 2027). Potom na skutečných modelech: kopie modelu se 7 nebo 14 mld. vah doučená na skupinu oborů proti kopii doučené na všem (dnes 1,36× u obecného patra). Požadavky oponenta (část 7) na každou další podobu růstu: měřit skutečné rozhodnutí o cestě starých otázek (v G14 byly staré ukazatele zamčené a síť přesto zapomínala), kontrolní podoby (celá síť s opakováním, větší síť od začátku, adresa dodaná programem, naučená adresa, adresa jako vstup, náhodné směrování, společná adresa, dvě nezávislé adresy) a pět rozšíření po sobě | první losování stálo asi 3 USD; G14b asi 3 USD; stupeň na skutečných modelech asi 5 USD | první losování hotové: podoba růstu se zamčenými díly zastavena (Z27); šíře 64 oborů a společná adresa čekají za S4, S3, S2, S6, S11 a S5; růst sám odložen (L18) |

**Potom (stojí za pohled)**

| č. | Směr | Co by to rozhodlo | Kdy |
|---|---|---|---|
| L1 | Žebřík při nejistotě: dohledat → zeptat se většího → „nevím“ (G7b) | kolik předávaných otázek vyřídí dohledání a kolik dotaz výš; meze Z1 až Z8 jsou napsané | po G20 (dá základ, na kterém žebřík stojí) |
| L2 | Pyramida paměti v naučené podobě: buňky pod adresou, plná buňka se dělí (G15) | síť učená číst jen buňky, které jí adresa vybere, proti jedné velké paměti | po prvním losování G14 |
| L3 | Paměť textu × hrubé váhy u jazykového modelu na skutečném textu (G12b) | nejdřív opravit podobu paměti (převzatý pracovní způsob: paměť nejbližších pokračování) tak, aby mez platnosti vyšla v malém | až mez platnosti vyjde na procesoru; dřív na kartu ne |
| L4 | Hodiny karty ke stejnému cíli: kolik učení paměť ušetří | stejný cíl kvality, měřeno v hodinách karty, tři losování, bez restartů | spolu s G22 (stejné běhy) |
| L5 | Řešitel s malým učeným hodnotitelem (G8) a dvojče učené na chybách prvního (G9) | proti jednomu většímu modelu při stejném výpočtu | po G20 a G21 |
| L6 | Organický růst skutečného modelu: nový prstenec kolem zamčeného jádra (G10) | růst podle zaplnění proti prostému přidání kapacity na skutečném modelu | po L18 (první losování G14 růst se zamčenými díly nepodpořilo: Z27) |
| L7 | Značka jistoty u hrubých vah jako zdroj přesnosti | tři opakování s převzatým hrubým modelem; mez se zapíše před během | jako rameno příštího doučení skutečného hrubého modelu (G20b) |
| L8 | Kontext 4 až 10 milionů kousků textu (G11) | návrh pokusu zatím není | po G20 |
| L9 | Celek: všechny díly naráz, potom vždy jeden vyjmout (G6) | G20 je jeho první malá podoba | po G20, G21 a G22 |
| L10 | Vnořená rodina velikostí a znamení předání mezi sousedními velikostmi (pyramida podle velikosti v převzaté podobě) | stejná data a stejný rozpočet: vnořená rodina proti modelům zvlášť a proti nejlepšímu veřejnému modelu stejného výpočtu; jedno rameno se znamením učeným na shodě s vrcholem | po stupni odborníků po oborech (S7) |
| L11 | Megabajty, když je místa málo: hrubá síť s pamětí proti užší běžné síti s pamětí | běžné sítě šířky 16 až 32 s pamětí ve světě G12, tři losování, do ustálení | spolu s G22 |
| L12 | Férová laťka pro „nevím“ a hodnocení nezávislé na délce odpovědi | stejné sady s povoleným odmítnutím pro všechny modely a s hodnocením určeným předem | součást G20b |
| L13 | Převzetí skoro stejných otázek z paměti odpovědí většího modelu: pravidlo zapsané předem a naučený výběr „odpovídá tento záznam na mou otázku?“ | pravidlo a mez zapsané předem, čtení na uložených souborech (bez karty) | na procesoru po doběhnutí fronty; je to první příčka žebříku G7b |
| L14 | Novější veřejný základ pro první velkou síť: Qwen4-35B-A3B (nápad majitele, 2. 1. 2027) | po G21 týž běh a tytéž sady na jeho 4bitovém souboru (megabajty, rychlost, kvalita) proti největšímu hrubému modelu stejných megabajtů; licenci a soubory ověřit přímo u zdroje | po S4 (G21) |
| L15 | Řídká pozornost pro kontext milionu dílků: model čte jen vybrané bloky kontextu (MiniMax MSA a MSA2; nápad majitele, 2. 1. 2027) | přečíst obě práce (arXiv 2606.13392 a 2612.07395) a zapsat princip do plánu stavby jako převzatý díl pro velký kontext; naše měření až u sítě učené od začátku (cesta B) | při rešerši ke kontextu, před cestou B |
| L16 | Čte doučený model paměť řešení, nebo se ji naučil přehlížet? (oponent, část 6; levná zkouška bez učení) | na doučeném modelu bez dalšího učení: správné podobné ukázky / náhodné / ukázky s úmyslně chybným výsledkem / žádné / stejná stavba s jinými čísly. Když se výsledek skoro nemění, paměť přehlíží; když správné pomohou a chybné uškodí, čte ji | na modelu z hromady S2, až doběhne |
| L17 | Sady koeficientů ve velké síti (zbytek myšlenky „váha s více hodnotami podle dotazu“; dříve S10; měkká směs je S13) | na síti aspoň desítek milionů vah: měkká směs a mnoho sad proti běžné síti stejných megabajtů i stejného počtu násobení; kontroly zamíchaná adresa a adresa jako obyčejný vstup; dvě losování. Mez před během | až s prvním pilotem sítě učené od začátku na skutečném jazyce (po S9) |
| L18 | Ochrana starých znalostí odstupňovaná podle jistoty místo zamykání; síť roste, až když je zaplněná (upřesnění majitele, 2. 1. 2027) | okrajová zkouška v umělém světě G14: brzdění vah podle jistoty proti doučení celé sítě s opakováním a proti obojímu; měří se nové i staré obory při stejném počtu otázek; růst se spustí až po signálu měřidla zaplnění. Mez před během; nejdřív rešerše (co z toho už je změřené, se přebírá a neměří) | až po slibných směrech a po promyšlení (majitel: okrajová zkouška, ne priorita) |
<!-- /soupis:eight -->

## 9. Kde co je

| Místo | Obsah |
|---|---|
| [docs/14-adn-r-stavba-denik.md](docs/14-adn-r-stavba-denik.md) | měření na hotových modelech, oponentura a opravy |
| [docs/15-adn-r-vyzkumna-vetev.md](docs/15-adn-r-vyzkumna-vetev.md) | pokusy s novými prvky a jejich výsledky |
| [docs/16-plan-stavby.md](docs/16-plan-stavby.md) | plán stavby: ověřené díly ve čtyřech oblastech, slepé cesty ověřené jinými, díry |
| [docs/18-soupis-pokusu-a-rozhodnuti.md](docs/18-soupis-pokusu-a-rozhodnuti.md) | **soupis všech pokusů a rozhodnutí: potvrzeno / slibné / stojí za pohled / zavřeno**, myšlenky majitele jedna po druhé, co prošlo oponentem (tvoří ho `docs/soupis.py` ze seznamu v `docs/soupis_data.py`) |
| [docs/19-zpetna-kontrola-vysledku.md](docs/19-zpetna-kontrola-vysledku.md) | **zpětná kontrola všech sérií nad surovými soubory (2. 1. 2027)**: co potvrdila, co opravila, co našla navíc; podrobné zprávy v `docs/kontrola/` |
| [docs/17-predpis-uceni.md](docs/17-predpis-uceni.md) | předpis učení finálního modelu: zjištění z pokusů přepsaná na pokyny pro učicí program |
| [experiments/stavba/](experiments/stavba/) | skripty a tabulky k deníku 14 |
| [experiments/vetev/](experiments/vetev/) | skripty a tabulky k dokumentu 15 |
| [gpu/](gpu/) | pokusy na grafické kartě, spuštění jedním příkazem |
| [oponent/](oponent/) | balíčky pro nezávislého oponenta a jeho posudky |
| [mlab/](mlab/) | jiný projekt: MLab, virtuální laboratoř nad MCADem. S tímto plánem nesouvisí. |

**Smazáno z pracovní větve 1. 1. 2027:** kola R01–R18 a jejich kontroly, původní zadání a plán ADN (dokumenty
00–03), oponentura kol R01–R18 (12), starší směr (13), verze 0. Všechno zůstává v historii gitu: poslední stav
před úklidem je commit `e863fdf3`, kola R01–R18 jsou dál na větvi `adn-experiment-r01`.
