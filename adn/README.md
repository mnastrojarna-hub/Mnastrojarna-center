# ADN-R: plán výzkumu

> **Jediný platný plán. Stav k 1. 1. 2027.** Co v něm není, neplatí. Starší plány, kola R01–R18 a původní návrh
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

## 3. Přebíráme: základ z nejlepšího, co je ověřené

| Díl | Co přebíráme | Kdo to ověřil | Co k tomu víme z vlastních měření |
|---|---|---|---|
| Základní model | Qwen, největší, který se na stroj vejde | veřejný model | známka ve zkoušce z 57 oborů: 0,5 mld. vah 49,8 %, 1,5 mld. 63,8 %, 3,1 mld. 69,9 % |
| Hrubé váhy | váhy ve 4 bitech a méně, učené při tréninku | běžná praxe; model BitNet se třemi hodnotami vah; [LR-QAT](https://arxiv.org/abs/2406.06385): model se 7 mld. vah se takhle doučí na jedné kartě s 24 GB | dodatečně přidaná tabulka 16 hodnot: model 3,9× menší za 3 až 4 body; cizí model učený se třemi hodnotami drží kvalitu s 1,5× až 2,8× menší pamětí |
| Jen část sítě se počítá | širší síť ve skupinách, výběr skupin se učí se sítí; jde i s hrubými vahami | směsi odborníků; [Mixture of Quantized Experts](https://arxiv.org/abs/2310.02410) | výběr přidaný dodatečně nefunguje (kapitola 7) |
| Fakta mimo váhy | fakta leží v paměti, síť se učí je hledat místo pamatovat; adresu do paměti si síť tvoří sama | [Limited Memory Language Models](https://arxiv.org/abs/2505.15962) (ICLR 2026); [Co-LMLM](https://arxiv.org/abs/2607.07707) (červenec 2026, model s 360 mil. vah je veřejný); vyhledávání před odpovědí | neupravený Qwen 0,5 mld. na skutečných otázkách: 6,7 % správně sám, 25,8 % s odstavcem z paměti |
| Věrohodnost zdroje | u každého zdroje štítek, jak moc se mu dá věřit | [Credibility-aware Generation](https://arxiv.org/abs/2404.06809) | – |
| „Nevím“ a jistota | model smí odmítnout odpověď; jistota se počítá zvlášť z toho, co ví síť, a z toho, co našla | práce o odmítání odpovědi; [ERA](https://arxiv.org/abs/2604.20854) (doladění hotového modelu) | koeficient jistoty dopočítaný z ověřovacích otázek zhruba sedí se skutečností |
| Strojové ověření | tvrzení ověřené programem Lean, jinak „nevím“ | [Evidence-Grounded Verified Agentic Reasoning](https://arxiv.org/abs/2607.12650) | – |
| Adresa do paměti | naučený vyhledávací model, nebo adresa přímo ze sítě (Co-LMLM) | běžná praxe | samotné počítání slov najde správný odstavec jako první jen u 37 % otázek |
| Kolik se do sítě vejde | síť uloží zhruba 3,6 bitu na jednu váhu; teprve když je dat víc, než se vejde, začne zobecňovat | [How much do language models memorize?](https://arxiv.org/abs/2505.24832) (ICML 2026) | malá síť bez paměti se v umělém světě naučila jen často opakovaná fakta |
| Přesná fakta patří do tabulky | na náhodná fakta bez vztahů je přesná tabulka lepší a menší než síť | kontrola oponenta, přepočítaná vlastním během (dokument 15, kap. 3) | tabulka 89,7 % správně a 1,26 MB; síť s pamětí 80,5 % a 1,72 MB |
| Skládání faktů se dá učit na vymyšlených světech | doučení na vymyšlených otázkách s více kroky zlepší skutečné otázky; vymyšlené světy stačí i na naučení hledání | [Learning from Synthetic Data Improves Multi-hop Reasoning](https://arxiv.org/abs/2603.02091) (ICLR 2026); [PhantomEnvironments](https://arxiv.org/abs/2609.40221) | – |
| Malý model, který umí hledat | model se 2 mld. vah učený hledat dosáhl podle autorů 44,3 % v těžké zkoušce hledání (před učením 4,9 %); model se 4 mld. vah dorovnal hotovou velkou službu | [PhantomEnvironments](https://arxiv.org/abs/2609.40221) (čísla z karty modelu, neověřoval jsem je) | – |
| Paměť, která se staví podle výsledku odpovědí | model si sám staví tabulku faktů a učí se nad ní odpovídat na otázky s více kroky; odměna za správnou odpověď zlepšuje i tabulku | [Co-Evolving Structured Knowledge and Reasoning](https://arxiv.org/abs/2608.26386) (COLM 2026). Jistotu jednotlivých záznamů neřeší, ověřování nechává na příště. | – |
| Stejně velký model bez faktů ve vahách | obecné porozumění zůstane stejné, ne lepší: v pěti zkouškách průměr +0,0 až +0,7 bodu | [Limited Memory Language Models](https://arxiv.org/abs/2505.15962), tabulka 12; modely 124 až 382 mil. vah učené jen na Wikipedii, zkoušky jen 6 až 7 bodů nad hádáním. Oba modely (s pamětí i bez) jsou veřejné. | – |
| Hodnotitelé se pletou společně | jazykové modely dělají chyby na stejných otázkách: devět hodnotitelů dá informaci asi jako dva nezávislí (jinde deset jako 3,5); shoda proto vypadá jistější, než je. Náprava: malá sada otázek se známou odpovědí, na které se hodnotitelé změří. Opakované dotazy na téhož hodnotitele nejsou nezávislé | [Nine Judges, Two Effective Votes](https://arxiv.org/abs/2605.29800); [Agreement Overstates Evidence](https://arxiv.org/abs/2609.22512); kontrolní otázky: [Dawid a Skene 1979](https://doi.org/10.2307/2346806) | v umělém světě: při společných chybách 9,2 % mylných mezi záznamy „nejspíš pravda“ místo 1,9 % (dokument 15, kap. 4) |
| Jistota u záznamu paměti | záznam nese pravděpodobnost, která se mění podle dalších pozorování; verdikt ověřovatele zůstává u záznamu | [Belief Memory](https://arxiv.org/abs/2605.05583); [MemGuard](https://arxiv.org/abs/2608.21867); hodnota záznamu jako víra podle souvislostí: [Memory as Belief](https://arxiv.org/abs/2610.25119) | – |
| Paměť postupů | osvědčený postup se uloží a příště se jen použije; knihovna postupů roste provozem | [Agent Workflow Memory](https://arxiv.org/abs/2409.07429); [Memp](https://arxiv.org/abs/2508.06433); [Voyager](https://arxiv.org/abs/2305.16291) | – |
| „Spánek“: čerstvá paměť se převádí do vah | model mimo provoz přepočítá nedávný obsah a uloží ho do rychlých vah, nebo ho doučením převede do dlouhodobých | [Do Language Models Need Sleep?](https://arxiv.org/abs/2605.26099); [Language Models Need Sleep](https://arxiv.org/abs/2606.03979) (četl jsem jen souhrny) | – |

Tyhle díly se dál nezkoumají. Skládají se na sebe; na velikosti Qwenu k tomu je potřeba grafická karta
(kapitola 8).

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

Pořadí práce: nejdřív prvky 2 a 2b, protože jdou měřit hned a bez grafické karty. Potom prvek 4 (podle posudku
oponenta je to hlavní otevřená otázka). Prvek 1 potřebuje skutečný jazyk. Potom prvek 3 a kombinace.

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
| Paměť postupů | postup, který se stokrát osvědčil, se uloží a příště se jen použije (návrh oponenta) | existuje a přebíráme (kapitola 3, řádek „Paměť postupů“); nové by bylo dát postupům stejné vrstvy jistoty jako faktům |
| Síť sama | pravidelné doučení z toho, co prošlo ověřením; ve „spánku“, ne za provozu | směr existuje (kapitola 3, řádek „Spánek“); u nás po prvcích 2b a 4 |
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

## 5b. Plán stavby: ověřené díly, které se rovnou staví (majitel, 1. 1. 2027)

Sem patří každý díl, který už někdo ověřil na skutečných modelech a který šetří (paměť, výpočet, počet vah,
cenu) při stejné nebo lepší kvalitě. Takový díl se neměří znovu, rovnou se zařadí do stavby. U každého stojí, co
přesně bylo ověřeno, kým, na jak velkém modelu a co je k němu veřejně k dispozici. Čísla jsou tvrzení autorů,
pokud není psáno jinak. Výzkum (kapitola 4) se dělá jen tam, kde tento seznam končí.

Seznam se plní rešerší po oblastech (1. 1. 2027 spuštěna ve čtyřech oblastech: znalosti mimo váhy, zmenšení
modelu, levnější výpočet odpovědi, samozdokonalování). Podrobný výpis se zdroji je v
[docs/16-plan-stavby.md](docs/16-plan-stavby.md); tady je pořadí stavby.

| Pořadí | Díl | Co je ověřeno (kdo, na čem) | Co šetří | Co je veřejně k dispozici | Stav u nás |
|---|---|---|---|---|---|
| 1 | Malý model učený uvažovat nad dodanými fakty | modely s 0,6 a 1,7 mld. vah doučené na 3 milionech vymyšlených otázek s více kroky dorovnají nebo překonají obecné modely 2 až 6× větší v otázkách s více kroky, ve věrnosti zadání a v odmítnutí odpovědi ([OCC-RAG](https://arxiv.org/abs/2606.00683), tvrzení autorů, četl jsem souhrn) | počet vah 2 až 6× | oba modely | zařadit: vzít model, ověřit, že u nás běží |
| 2 | Fakta mimo váhy, model se učí hledat | model s 382 mil. vah má podle autorů přesnost faktů jako model se 7 mld. vah ([LMLM](https://arxiv.org/abs/2505.15962)); kolik hledání nahradí učení, změřeno na modelech 30 mil. až 3 mld. vah ([To Memorize or to Retrieve](https://arxiv.org/abs/2604.00715)) | počet vah na znalosti | modely LMLM 382 mil. a Co-LMLM 360 mil. | zařadit; přesná čísla z druhé práce doplní rešerše |
| 3 | Doučení s rušenou a chybnou pamětí | model se učí poznat zavádějící nalezený text; model se 7 mld. vah je pak odolnější ([RAAT](https://arxiv.org/abs/2405.20978); [Why So Gullible?](https://arxiv.org/abs/2305.01579)); štítky věrohodnosti u zdrojů ([Credibility-aware Generation](https://arxiv.org/abs/2404.06809)) | kvalita (méně chyb z paměti) | kód RAAT | zařadit do učení; řada síly rušení se u nás už neměří |
| 4 | Hodnotitelé měření na kontrolních otázkách | shoda jazykových modelů přeceňuje jistotu (devět hodnotitelů jako dva nezávislí); malá sada otázek se známou odpovědí to napraví ([Nine Judges](https://arxiv.org/abs/2605.29800), [Agreement Overstates Evidence](https://arxiv.org/abs/2609.22512)) | kvalita samozdokonalování | – | zařadit jako pojistku (kapitola 5a); meze K4 až K6 se neměří |
| 5 | Paměť se záznamy s pravděpodobností a s verdiktem ověřovatele | [Belief Memory](https://arxiv.org/abs/2605.05583), [MemGuard](https://arxiv.org/abs/2608.21867) | kvalita v čase | doplní rešerše | zařadit |
| 6 | Paměť postupů | osvědčený postup se uloží a příště použije ([Agent Workflow Memory](https://arxiv.org/abs/2409.07429), [Memp](https://arxiv.org/abs/2508.06433)) | výpočet (neopakuje se odvozování) | doplní rešerše | zařadit |
| … | zmenšení modelu (hrubé váhy, prořezání, destilace), levnější výpočet (výběr části sítě, malý model napřed a velký jen někdy, zrychlené generování) | doplní rešerše | | | |

Pořadí je předběžné; po návratu rešerše se seřadí podle velikosti ověřené úspory a podle toho, co je veřejně
k dispozici.

**Jak se stavba zkouší (majitel, 1. 1. 2027).** Ověřené díly se nezkoušejí každý zvlášť. Postaví se celá hromada
naráz na skutečném modelu a změří se proti obyčejnému modelu (kvalita odpovědí, megabajty, rychlost). Potom se
vždy jeden díl vyjme a měří se znovu: tak je vidět, jestli se zisky násobí, nebo se díly perou. Teprve na tuhle
hromadu se přidávají naše nové prvky (kapitola 4), zase po jednom.

**Výzkum** (kapitola 4) se dělá jen tam, kde seznam ověřeného končí: na otázkách, které rešerše u žádné práce
nenašla, a na nápadech majitele. U každé oblasti rešerše vypisuje i tyhle díry.

## 6. Co je změřeno

Měření na hotových veřejných modelech jsou v [docs/14-adn-r-stavba-denik.md](docs/14-adn-r-stavba-denik.md)
(opraveno po nezávislé oponentuře). Pokusy s novými prvky jsou
v [docs/15-adn-r-vyzkumna-vetev.md](docs/15-adn-r-vyzkumna-vetev.md). Stránka s grafy:
[docs/adn-r-stavba.html](docs/adn-r-stavba.html).

## 7. Ověřené slepé cesty (zavřeno)

Zavřená je vždy jen konfigurace ve třetím sloupci. Sem patří i to, co vyvrátil někdo jiný; zatím jsou tu cesty
zavřené vlastním měřením.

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
| Paměť sama místo sítě (tabulka četností) | končí pod nejmenším skutečným jazykovým modelem | tabulka posledních pěti bajtů, 10 MB textu | – |
| Směrování, přepojování spojů a dvojí průchod (kola R01–R09) | čtyřikrát nula, kontroly v šumu | sítě s desítkami tisíc vah na umělých úlohách | – |
| Rozdělení paměti na obory, pyramida tabulek, růst a spánek (R11–R16) | při stejné velikosti 0,4 až 1,8 % a několikrát pomaleji | bajtové tabulky, 10 MB textu | jedna adresa pro síť i paměť (nový prvek 1) |
| Ručně psané interprety a umělé úlohy jako důkaz o jazykových modelech (R17–R18) | stejný výsledek dá ručně napsaný program | – | – |
| Původní návrh ADN („koule se stěnami“, verze 0) | nikdy netrénováno; nahrazeno tímto plánem | – | – |

## 8. Co pustit na grafické kartě

Tento stroj má 4 procesorová jádra a žádnou kartu. Bez karty jde měřit nové prvky v malém a na hotovém Qwenu;
nejde doučit Qwen.

| | Co | Druh | Stav |
|---|---|---|---|
| G1 | Qwen doučený s pamětí ve vrstvách jistoty a s koeficientem, na skutečných otázkách; k tomu převzatý základ (paměť s adresou, hrubé váhy) | nový prvek 2 | připraveno: [gpu/](gpu/), meze v [dokumentu 15](docs/15-adn-r-vyzkumna-vetev.md), kap. 5 |
| G1b | Umělé světy do hloubky a na více losováních (řada síly rušení paměti, svět pravidel v několika velikostech sítě); dva veřejné modely stejné velikosti, jeden s pamětí a druhý bez, doučené na skládání faktů | nové prvky 2 a 4 | připraveno ([run2.sh](gpu/run2.sh)), zkouška v malém na procesoru prošla; vlastní stroj vedle G1, odhad 4 až 6 hodin (asi 2 USD) |
| G2 | Zpětná vazba hodnotitelů do paměti na skutečných otázkách | nový prvek 2b | po G1 |
| G3 | Jedna adresa pro síť i paměť | nový prvek 1 | po G1 |
| G4 | Hrubé váhy učené při doučení (4 bity, potom méně) | převzato, jen provést | po G1 |
| G5 | Všechno dohromady v jednom modelu | nový prvek 3 | po G2 až G4 |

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
| [experiments/stavba/](experiments/stavba/) | skripty a tabulky k deníku 14 |
| [experiments/vetev/](experiments/vetev/) | skripty a tabulky k dokumentu 15 |
| [gpu/](gpu/) | pokusy na grafické kartě, spuštění jedním příkazem |
| [oponent/](oponent/) | balíčky pro nezávislého oponenta a jeho posudky |
| [mlab/](mlab/) | jiný projekt: MLab, virtuální laboratoř nad MCADem. S tímto plánem nesouvisí. |

**Smazáno z pracovní větve 1. 1. 2027:** kola R01–R18 a jejich kontroly, původní zadání a plán ADN (dokumenty
00–03), oponentura kol R01–R18 (12), starší směr (13), verze 0. Všechno zůstává v historii gitu: poslední stav
před úklidem je commit `e863fdf3`, kola R01–R18 jsou dál na větvi `adn-experiment-r01`.
