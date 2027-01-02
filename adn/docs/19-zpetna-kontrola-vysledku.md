# 19. Zpětná kontrola všech výsledků z karet (2. 1. 2027)

Pokyn majitele z 2. 1. 2027: „děláme spoustu testů a odflákáváme analýzu těch výsledků. A potom jsou nám takový
testy k ničemu.“ Tento dokument je ta analýza. **Kde se starší text deníku 15, předpisu 17 nebo balíčků pro
oponenta liší od tohoto dokumentu, platí tento dokument.** Roztřídění, které z kontroly vzešlo, je
v [dokumentu 18](18-soupis-pokusu-a-rozhodnuti.md).

## Jak kontrola proběhla

- Sedm nezávislých kontrol, každá nad jednou skupinou sérií: G1 a G2; G1b, G1c, G1d; G3a, G3b, G12; G4 a G4t;
  pyramida (deník 14, G7, G13); G17 a G18; G19, G19t, G20. Jen čtení, žádný nový běh.
- Každá kontrola šla ke **surovým výsledkovým souborům** v `adn/experiments/vetev/results/` a ke kódu, který je
  vytvořil. Tabulky přepočítala znovu, meze přečetla znovu a srovnala se zápisem v deníku, v předpisu, v plánu a
  v balíčcích pro oponenta.
- Ptala se na čtyři věci: (1) sedí čísla? (2) je srovnání férové: stejné megabajty, stejný výpočet, stejně dlouhé
  učení, ustáleno? (3) co zápis přehlédl, kladného i záporného? (4) co bylo zavřeno nebo potvrzeno šířeji, než
  měření dovoluje?
- Klíčové nálezy hlavní řešitel ověřil podruhé vlastním přepočtem ze stejných souborů.
- Podrobné zprávy (anglicky; tabulky, intervaly nejistoty, seznam chyb v zápisech s řádkem a opravou):
  [`kontrola/`](kontrola/): `g1_g2.md`, `g1b_g1c_g1d.md`, `g3_g12.md`, `g4_g4t.md`, `pyramid_g7_g13.md`,
  `g17_g18.md`, `g19_g20.md`.

**Hlavní závěr.** Čísla v tabulkách deníku skoro všude sedí se soubory. Chyby byly v tom, **co se o číslech
tvrdilo**: srovnání při nestejně dlouhém učení, stropy počítané s věděním, které skutečný model mít nemůže,
megabajty vypočtené a vydávané za změřené, závěry z jednoho losování, a několik kladných výsledků, které žádný
souhrn nezapočítal.

## Co kontrola našla navíc (přehlédnuté kladné výsledky)

| Nález | Čísla | Kam to jde |
|---|---|---|
| **Větší hrubý model je lepší než menší přesný** (G2) | model se třemi hodnotami váhy a 4 mld. vah (1 068 MB vypočtených) proti přesnému s 1,7 mld. (3 441 MB): počty +4,6 bodu (59 úloh lepší, 36 horší); oba hrubé modely překonají přesný s 0,6 mld. vah o 5 až 29 bodů | potvrzeno (P4); pokyn U48 |
| **Hrubý model se 4 mld. vah možná počty neztrácí, jen nedopisuje** (G19) | odpovědi se řezaly po 400 dílcích; 32 z 35 úloh, které ho dělí od přesného, jsou nedopsané odpovědi; kde oba dopsali, je rozdíl 2,3 bodu místo 7,0 | slibné (S3); pokyn U46 |
| **Dotaz „znovu s ukázkami jen tam, kde nedopsal“** (G19) | zpětně +1,6 až +3,8 bodu u všech čtyř modelů (84,2 → 88,0 %); nebylo zapsané předem | slibné (S3) |
| **Šachovnice se 3 čísly od prvního kroku je nad běžnou sítí** (G3a) | +4,7 / +4,8 / +12,3 bodu při stejných megabajtech (jedno losování) | slibné (S9) |
| **Součet 8 políček zapnutý v půli učení** (G3b) | 51,3 % proti 11,7 % u téhož součtu od prvního kroku (+39,6 bodu; mez žádala +5); běh uříznut a zavřen neprávem | slibné (S9) |
| **Váha podle dotazu při stejné šířce sítě** (G17) | 64 sad koeficientů +8,4 bodu (81,9 proti 73,5 %), měkká směs 16 sad 83,1 % | po konečném stavu G17: úspora megabajtů a výběr podle druhu otázky zavřeny (Z22), zbytek stojí za pohled (L17) |
| **Pořadí učení rozhoduje o skládání dvou kroků** (G1c) | sítě bez paměti učené na všem naráz: 74,5 / 44,8 / 46,3 % a 99,7 / 76,6 / 100 %; učené nejdřív na faktech: 5,7 až 8,3 % a 68,2 / 8,2 / 7,1 % (6 dvojic ze 6) | slibné (S5); pokyn U45 |
| **Paměť pomáhá při každé hrubosti vah** (G12) | při stejně dlouhém učení +12 až +85 bodů v obou losováních; 4 bity s pamětí 87,3 % a dva kroky 71,2 %, bez paměti při stejných megabajtech 55,8 % a 7,6 % | potvrzeno (P6) |
| **Paměť odpovědí: celý přínos je v pokrytých otázkách a tam je malý model roven velkému** (G4) | pokrytí 17 % a 36 % otázek; na nich 80,2 proti 78,5 % a 86,5 proti 85,8 %; paměť bez doučení = doučení do vah | potvrzeno (P5); stojí za pohled (L13) |
| **Značka jistoty pomáhá u hrubých vah** (G1) | 48,5 proti 45,5 %; při nejvýš 3 % chyb 20,6 proti 9,3 % otázek (jeden běh) | stojí za pohled (L7) |
| **Pod blízkým vrcholem doučené znamení pomáhá** (G13) | 68 až 71 % vyřízených otázek proti 50 % při stejné ztrátě | stojí za pohled (L10) |

## Co kontrola opravila (zápisy, které neplatí)

| Zápis | Co platí |
|---|---|
| „Qwen se 3 mld. vah: 31,6 → 57 až 58 %“ | jsou to čísla modelu s 1,5 mld. vah a míchají doučení s jiným dodaným odstavcem; doučení samo při stejném odstavci dá 31,6 → 43,6 % (+12,1 bodu) |
| „hrubý model s pamětí a doučením nad 7 mld. bez paměti“ jako zásluha hromady | mez překoná už paměť sama (neupravený přesný model s pamětí 31,6 proti 27,8 %); vlastní zhrubení bez učení stojí 8 až 29 bodů |
| „malý model nad 4,7× větším“ | 4,93× |
| „znalosti hrubého modelu stejné jako přesného“, „68 % ztráty zpět“ | jen při shovívavém hodnocení; při přísném ztrácí 2,9 a 4,9 bodu, u dvou faktů 9,7 a 10,1 bodu |
| „soubor 7,5× menší“, „bez megabajtů navíc“ | megabajty jsou vypočtené; model běžel rozbalený ve 3 440 MB; přídavek z doučení má 34,9 MB a do vah vložen nebyl |
| „17 sítí ze 17 v souladu“ | staženo (viz pořadí učení výše) |
| „bez paměti aspoň 2× pomalejší“ | podle cíle a množství faktů: k 90 % 1,3 až 1,4× (2 000 faktů), 6,5 až 6,8× (5 000), 7× nebo nedosaženo (10 000); nejtěžší běhy neustálené |
| „s pamětí 99 až 100 % ve všech 18 bězích“ | ne: např. šířka 64 s 2 000 fakty 94,4 až 96,6 % a dva kroky 11,5 až 61,1 % |
| „tabulka zapnutá po naučení 90,6 %“ | obhajitelné číslo je 87,4 % po 33,6 mil. otázek (běžná síť stejných megabajtů 67,1 / 79,6 / 75,4 %); 90,6 % je jiná větev po 48 mil. bez stejně dlouho učeného soupeře |
| „šachovnice od prvního kroku stejná nebo horší“ | platí jen pro podobu „čtyři váhy na políčko“; tabulka 3 čísel od prvního kroku je lepší |
| „součet zapnutý v půli: slepá cesta“ | ne; +39,6 bodu, běh uříznut |
| „13 dokončených běhů G3b“, „89 výsledků G12“, „44 běhů G17“ | 15 běhů; 54 bloků výsledků; 17 podob ve 48 blocích |
| „paměť zmírňuje cenu hrubých vah“ (G12) | neplatí: znaménko se mění s délkou učení |
| „je to kapacita, ne pomalost“ (U11) | staženo: síť na 4 bity se zvedla z 62,8 na 87,3 % |
| „strop pyramidy 7 až 11×; mezi stropem a praxí leží jen znamení“ | strop počítal se znalostí chyb vrcholu a se šťastnými tipy; patro, které by přesně vědělo, kdy má pravdu, dá 2,1 až 2,2× (dvojice) a 4,2 až 4,4× (pět pater) |
| „úspora pyramidy roste s vrcholem a šíří záběru“ | roste jen poměr cen; podíl vyřízených otázek je 40,8 / 40,8 / 38,9 %; šíře se neměřila |
| „doučené znamení 1,40× místo 1,35×“ | 1,40× je při ztrátě 1,07 bodu (mimo mez); při stejné ztrátě 1,36× proti 1,39× |
| „jen s potvrzenými záznamy lze převzít otázky beze ztráty“ (G4) | artefakt jednoho pravidla brány; jiné pravidlo převezme 21 % kvízových otázek beze ztráty i s nepotvrzenými |
| „hrubý model čte paměť odpovědí stejně dobře“ | zisk má stejný, ale s pamětí je o 1,7 až 4,6 bodu níž |
| „sada koeficientů stojí 0,7 % souboru“, „+1,5 až +4,3 bodu“ | 0,87 až 1,04 %; při stejné šířce až +8,4 bodu |
| „váhy nastavené podle čtené buňky paměti“ (G17) | adresou byla značka oblasti dodaná programem; kontroly chybí |
| „síť na 1 bit odpovídá správně (99,7 %)“ | 99,7 % je, jak často se řídí záznamy; věcně správně 62,9 % |
| „57× menší“, „10× víc zákonů stejná síť“ | 57× platí jen pro čtenáře; s pamětí je celek asi 10× menší při 200 zákonech, při 2 000 menší není; při 2 000 zákonech potřebuje 100 % šířku 64 |
| „hrubé sítě čtou nové zákony spolehlivěji“ | staženo |
| „dvě kola po 1 870 krocích“, „škodí to, na čem se učilo“ (G19t) | 2 × 935 kroků; příčinu škody ze souborů určit nejde |
| „přiložená paměť úloh zavřena“ pro obě velikosti | u 4 mld. vah je znaménko kladné: 84,2 → 85,6 % s podobnými ukázkami a 86,8 % s náhodnými; přínos samotného vyhledávání podobných úloh tedy doložen není (upřesněno po posudku části 6) |

Úplný seznam s řádkem v dokumentu a přesnou opravou je v každé zprávě v oddíle „Errors in the records“.

## Verdikty po sériích

| Série | Potvrzeno | Slibné | Zavřeno jen v měřené podobě | Nerozhodnuto |
|---|---|---|---|---|
| G1 | paměť u faktů; doučení čtení +12,1 bodu; vrstvy řídí důvěru (93,2 proti 45,2 %) | značka jistoty u hrubých vah | vrstvy jako zdroj přesnosti u přesných vah; vlastní zhrubení bez učení | „nevím“ bez férové laťky |
| G2 | paměť nahradí 4 až 5× větší model u faktů; větší hrubý nad menším přesným | největší hrubý základ | – | hrubý model s 8 mld. vah neběžel; megabajty vypočtené |
| G1b, G1c, G1d | paměť zkracuje a zpevňuje učení; rušení paměti | pořadí učení | „trvalé vytlačení“, „17 ze 17“ (staženo) | trvalá mez kapacity |
| G3a, G3b | – | tabulka 3 čísel od prvního kroku; tabulka 16 čísel po naučení; součet 8 v půli | čtyři váhy na políčko; součet od prvního kroku (obojí zastaveno, neustáleno) | tabulka 4 čísel po naučení |
| G12 | paměť při každé hrubosti | hrubý čtenář s pamětí při třetině megabajtů | hrubé váhy beze ztráty s pravidly ve vahách | megabajty (G12m neproběhl) |
| G4, G4t | paměť odpovědí zvedá; paměť = doučení do vah | převzetí skoro stejných otázek | náhrada většího modelu; doučené čtení jako velký přínos | skutečná cena |
| Pyramida, G7, G13 | hlavička není lepší než práh; víc povinných pater u modelů zvlášť škodí | odborníci po oborech; znamení na shodě s vrcholem | pyramida podle velikosti z hotových obecných modelů | podoba majitele (G14 běží) |
| G17 | při stejných megabajtech žádný zisk | zisk při stejné šířce | úspora megabajtů v malé síti | kontroly adresy |
| G18 | čtenář na 1 bit čte zákony; jistota přes řetěz; mezikroky | naučené hledání zákona; přesná hlavička pro jistotu | postup bez mezikroků | všechno je jedno losování |
| G19, G19t | čísla tabulek | nedopsané odpovědi; dotaz znovu; doučené čtení | ukázky ke každé otázce bez doučení (1,7 mld.); doučení na krátkých vzorech | příčina škody z první vlny |

## Posudek oponenta, část 5: co kontrola potvrdila

Oponentovy věcné výhrady kontrola potvrdila ze surových souborů: megabajty hrubých modelů jsou vypočtené;
adresu zákona v G18 dodával program; dva svědci u sítě na 1 bit nevyšli; G12 se má zavřít jen v měřené
konfiguraci; mezi stropem a praxí pyramidy neleží jen znamení; vnořená rodina je převzatá možnost bez ověřené
převahy; šachovnice G3b je „zastaveno, nevyvráceno“. Jeho pokusy jsou v koši „slibné“: G21 (S4), G22 (S5),
G18b (S6), hlavička pro jistotu a závislí svědci (S8), kontroly adresy u G17 (dnes L17), G20b (součást L7 a L12).

## Co kontrola mění v práci

1. Pravidlo 16 plánu má novou část „zpětná kontrola“: nic nejde do „potvrzeno“ ani „zavřeno“ jen podle zápisu;
   nové pokusy až po roztřídění výsledků předchozích.
2. Předpis učení má šest nových pokynů (U45 až U50) a opravené znění 19 pokynů.
3. Každý běh od teď ukládá celé odpovědi, hlásí počet nedopsaných, megabajty změřené i vypočtené, počet
   násobení a pásmo nejistoty; závěr z jednoho losování nejde do „potvrzeno“.

## Co v repozitáři chybí k opakování kontroly (stav 2. 1. 2027, 12:00 UTC)

- **Doplněno:** soubory s odpověďmi po otázkách ze tří běhů G7 (`g7_m35`, `g7_m35q`, `g7_m60`, `g7_pair` a jejich
  soubory `g7_gate_*`; dohromady asi 13 MB) jsou ve složce `experiments/vetev/results/g7` (shodné s kopií, nad
  kterou kontrola počítala).
- **Doplněno:** konečná společná tabulka G13 přepočtená kontrolou: `experiments/vetev/results/g13/g13_all_recomputed.log`.
- **Nejsou v repozitáři, ale jdou znovu stáhnout:** šest souborů se záznamy veřejných modelů pro deník 14 a vrcholy
  G13 (9,5 MB). Vytvoří je `python adn/experiments/vetev/pyramid_records.py fetch SLOŽKA` z veřejného zdroje
  (záznamy odpovědí modelů Qwen1.5 z veřejného žebříčku).
- **Jen v jiné větvi:** čtyři datové soubory G4 a G4t (sady otázek s nalezenými odstavci, 2,4 a 4,0 MB) jsou ve větvi
  `claude/adn-g4-karta` ve složkách `experiments/vetev/results/g4/{a,b}` a `g4t/{a,b}`; data se do hlavní větve nedávají.
- Ve složkách `g13/a` a `g13/b` má `machine.json` položku `deleted` prázdnou; smazání strojů G13 z nich ověřit nejde.
