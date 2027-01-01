# Odpověď na posudek oponenta, část 1 (série na kartách 1. 1. 2027)

Posudek: [2027-01-01-posudek-serie-na-kartach-cast-1.md](2027-01-01-posudek-serie-na-kartach-cast-1.md).
Balíček, ke kterému se vztahuje: [2027-01-01-balicek-serie-na-kartach.md](2027-01-01-balicek-serie-na-kartach.md).

Každou námitku jsem ověřil z uložených dat, než jsem cokoli měnil. U každé je: co říká oponent, co vyšlo při
ověření, co se změnilo a co z toho plyne dál.

## Souhrn

| Námitka | Ověření | Výsledek |
|---|---|---|
| Svět pravidel: „síť bez paměti jen nestíhá fakta“ nestačí | ověřeno z odpovědí po otázkách | **přijato**, výklad opraven, rozhoduje série G1c |
| Pyramida: mez P5 neprošla (72 ztracených, povoleno 71) | ověřeno | **přijato**, skript i deník opraveny |
| Samoopravná paměť: změnily se dvě věci naráz | ověřeno ve skriptu | **přijato zčásti**: čtyři kombinace existují na jednom pořadí učení, na třech ne |
| Svět faktů: část zisku je z odmítnutých odpovědí | ověřeno | **přijato**, doplněno do deníku; doměřit při stejném podílu odpovědí |
| „Rozptyl pod 1 bod“ neplatí obecně | ověřeno | **přijato**, opraveno |
| Strop 88 % je třeba pojmenovat; existují tři stropy | přepočítáno | **přijato**, tři stropy v deníku |
| Hlavička proti prahu při stejné ztrátě | přepočítáno | **přijato**, tabulka v deníku; závěr P2 se nemění |
| G3a: chybí srovnání se 4 bity, K6 mění dvě věci, K7 má dvě šance | souhlasí | **přijato** jako dodatek pro další běhy (první část už běžela) |
| G4t: T2, T3, T4, T5, šest kombinací | souhlasí | **přijato** jako dodatek před prvním během |
| Měřit skutečné náklady | souhlasí | **přijato**, nové běhy to zapisují; pokyn U28 |
| Sedm existujících prací | čtyři už v plánu byly | tři doplněny, dvě dostaly vlastní řádek |
| Hlavní osa: přesnost vah × paměť | souhlasí | **přijato** jako série G12 po G1c a G3a |

## 1. Svět pravidel

**Oponent:** ve druhém losování u šířky 96 síť bez paměti napsala obě vlastnosti správně u 53,4 % otázek, ale
výsledek jen u 17,2 %. I kdyby všechny správné výsledky padly na otázky se správnými fakty, je to nejvýš 32 %.
Vysvětlení „brzdí ji jen učení faktů“ tedy nedrží.

**Ověření:** souhlasí, a z odpovědí po jednotlivých otázkách jde říct přesně (skript `world2.py split`, tabulka
[`rules_split.csv`](../experiments/vetev/results/g1b/rules/rules_split.csv)). Síť bez paměti odvodí správně tam,
kde obě vlastnosti napsala správně:

| šířka | losování 0 | losování 1 | losování 2 | síť s pamětí téže šířky |
|---|---|---|---|---|
| 96 | 21,1 % | 23,3 % | 16,7 % | 99,6 až 99,9 % |
| 128 | 18,1 % | 10,5 % | 42,4 % | 99,9 až 100 % |

Náhoda je 6,3 %. U dvojic, které síť v učení viděla, je to stejné (šířka 128: 17,1 / 9,3 / 40,1 %). Síť bez
paměti tedy pravidla neumí, ani když fakta má. K tomu jsem našel druhou slabinu svého závěru: sítě bez paměti na
konci učení ještě rostly (šířka 128: fakta 7 → 31 %, odvození 7 → 15 %), takže nebyly doučené.

**Důležitá okolnost, kterou oponent nezmiňuje:** při učení dostává síť u kroku „odvoď“ vždy správné vlastnosti
(učitel je podává), ať paměť má nebo ne. Úloha „z vlastností odvoď výsledek“ je pro obě sítě stejná. Vysvětlení
„síť vidí fakta z vah jinak než fakta z paměti“ je tím oslabené; zbývají hlavně dvě: fakta ve vahách berou
pravidlům místo, nebo učení obojího naráz je těžší.

**Co se změnilo:** deník 15, kap. 6 (výklad N2 a N7, nedoučené sítě, odhad místa není záruka, co znamená
„neviděná dvojice“, N4 plní 13 z 18 dvojic); předpis učení U1, U29, U30.

**Co z toho plyne:** série **G1c** (deník 15, kap. 13), meze C1 až C6 zapsané před prvním během. První část, kterou
oponent navrhl „bez nového učení“, nejde udělat doslova: hotové sítě se neukládaly (jen odpovědi). Odpovědi po
otázkách ji ale nahradily (tabulka výše) a program teď hotové sítě ukládá.

Oponentovy tři scénáře a naše meze: rozdíl i při dodaných správných vlastnostech (C1); pokles odvozování s počtem
faktů ve vahách (C2), menší u větší sítě (C3); platnost jen tam, kde síť fakta opravdu drží (C4) a kde učení
doběhlo (C5).

## 2. Pyramida

**Oponent:** tři úrovně s naučenou hlavičkou ztratily 72 správných odpovědí ze 7 195 (1,0007 bodu), povoleno bylo
71. Skript rozhodl podle čísla zaokrouhleného na 1,00.

**Ověření:** souhlasí. **Mez P5 není splněna.** Skript teď rozhoduje na celých počtech odpovědí
([`limits_opraveno.log`](../experiments/vetev/results/g7/limits_opraveno.log)).

**Přepočet při stejné povolené ztrátě** (práh z ladicích otázek, zmrazený pro zkušební; `g7.py equal`, tabulka
[`g7_equal.csv`](../experiments/vetev/results/g7/g7_equal.csv)); v poli je podíl otázek vyřízených nižší částí /
změřená ztráta v bodech / výpočet proti plnému modelu:

| Způsob | povoleno 0,25 | povoleno 0,5 | povoleno 1,0 |
|---|---|---|---|
| malá část → celek, práh bez učení | 26,1 % / 0,36 / 0,79 | 38,4 % / 0,58 / 0,69 | 45,6 % / 1,06 / 0,62 |
| malá část → celek, naučená hlavička | 22,9 % / 0,24 / 0,82 | 27,8 % / 0,35 / 0,78 | 39,8 % / 0,82 / 0,67 |
| střední část → celek, práh bez učení | 69,9 % / 0,42 / 0,63 | 78,2 % / 0,86 / 0,58 | 100 % / 2,06 / 0,46 |
| tři úrovně, práh bez učení | 16,6 + 50,9 % / 0,43 / 0,61 | 35,0 + 33,0 % / 0,65 / 0,55 | 26,9 + 70,9 % / 2,17 / 0,40 |
| tři úrovně, naučená hlavička | 17,2 + 40,8 % / 0,56 / 0,66 | 17,2 + 59,3 % / 1,00 / 0,56 | 14,6 + 85,4 % / 2,10 / 0,43 |

Tři věci, které z přepočtu plynou navíc:

1. Tři úrovně s **prahem bez učení** se do jednoho bodu vejdou (ztráta 47 odpovědí, výpočet 0,55). Oponentovo
   „55,6 %“ je podoba s hlavičkou.
2. **Práh zmrazený na ladicích otázkách na zkušebních nedrží**, když je mez volnější: při povoleném 1 bodu je
   změřená ztráta 2,1 bodu. Ladicích otázek je málo. Práh se proto musí v provozu průběžně přeměřovat (pokyn U18).
3. **Nejmenší patro přidává málo:** střední část → celek dá výpočet 0,58, tři úrovně 0,55.

**Tři stropy** (znají správné odpovědi): zachovat každou odpověď plného modelu 76,5 % otázek (2,8× méně výpočtu);
co nejsprávnější celek 87,9 % (3,9×, celek o 3,8 bodu lepší); udržet správnost plného modelu 91,7 % (4,5×). Žádný
nedá desetinásobek; na ten musí být malá část řádově menší než šestina sítě. S oponentem souhlasím.

**Poznámka majitele:** jedna odpověď sem nebo tam není podstatná; podstatná je hypotéza, že pyramida pomůže
nejvíc u velké sítě se širokým záběrem témat, a na to je pokus malý. Zapsáno v deníku i plánu; ověření: nejdřív
výpočet stropů z cizích uložených odpovědí mnoha modelů na širokém provozu, potom větší vložená rodina.

## 3. Svět faktů

**Samoopravná paměť.** Oponent má pravdu, že v tabulce tří pořadí učení se změnily dvě věci naráz (dodané opravy
a strop jistoty 97 %; `run2.sh`). Všechny čtyři kombinace ale změřené jsou, jen na jednom pořadí učení (deník 15,
kap. 4): strop sám správné odpovědi nemění (58,1 → 58,0 %; u sítě učené s rušenou pamětí 65,4 → 65,2 %), opravy
samy je zvednou na 91,6 % (94,2 %). Růst tedy dělají opravy; strop pomáhá po změně světa. Na třech pořadích to
chybí: sítě světa faktů se nedochovaly (stroj je smazaný), skript je připravený (`run2.sh`, soubory
`life2_s*.csv`) a doměří se při příštím běhu světa faktů.

**Odmítnuté odpovědi.** Souhlasí: síť učená s rušenou pamětí odpovídá na 77,2 % otázek, druhá na 82,2 %. Mezi
zodpovězenými má 2,5 % chyb proti 4,6 %. Srovnání při stejném podílu odpovědí tabulka nově počítá (`world.py
table`, sloupce `wrong_among_answered_at_share_*`); čísla budou po příštím běhu, uložené odpovědi těchto sítí
nemáme.

**Rozptyl.** Opraveno: do 0,4 bodu u správných odpovědí, do 1,0 bodu u špatných, 1,5 až 2,4 bodu u koeficientu
na nových faktech.

**Přesná tabulka se skutečnou velikostí.** Dluh: velikost tabulky se počítá jako 6 bajtů na fakt bez rejstříku.
Doplní se skutečná velikost uložené tabulky s rejstříkem.

## 4. Šachovnice (G3a)

První část (losování 0) běžela už před posudkem, proto se meze K1 až K7 nemění. Dodatek (deník 15, kap. 11) platí
pro další části a pro výklad: srovnání s přesnou sítí zhrubenou na 4 bity je povinné; tři hodnoty váhy od začátku
jsou hlavní soupeř; K6 dostane podobu se stejnou velikostí skupiny; K7 má jedno hlavní číslo; měří se skutečná
spotřeba. Vlastní tabulka pro každou vrstvu proti jedné společné už v sérii je (K5).

## 5. Provoz do paměti, nebo do vah (G4t)

Série ještě neběžela. Dodatek (deník 15, kap. 10): neúspěch T2 není důkaz rovnosti; T3 u zmrazeného čtenáře;
přísnější T4a (1 bod); T5a s podobnými otázkami a věrohodnou špatnou odpovědí; hlavní tabulka o šesti řádcích;
proud s ověřenými odpověďmi; skutečná spotřeba.

## 6. Co už existuje

Čtyři ze sedmi prací v plánu byly (LMLM, AQLM, CALM, Grokked Transformers). Doplněno do
[plánu stavby](../docs/16-plan-stavby.md): InstructRAG (A15), Fine-Tuning or Retrieval (A16), Grokked Transformers
(A17, vlastní řádek), Confidence-Based Cascade Deferral (C15), CALM (C16, vlastní řádek). Do předpisu učení: U31
(učit síť říct, které záznamy se hodí), doklad k U23 (nová fakta nedoučovat do vah) a k U16 (skládání kroků chce
mnohem delší učení).

## 7. Priority a hlavní osa

Pořadí oponenta přijímám: (1) G1c, (2) skutečné náklady v každé sérii, (3) opravené vyhodnocení pyramidy, (4)
oddělit kvalitu informací od způsobu uložení (G4t), (5) silné praktické kontroly (4 bity, prostý práh).

Hlavní osu „kolik přesnosti vah síť potřebuje, když fakta držet nemusí“ přijímám jako sérii **G12** (plán, kap.
8): bity na váhu 16, 8, 4, 2, 1 × bez paměti, s pamětí, s nespolehlivou pamětí, s pamětí s vrstvami jistoty; sítě
učené od nuly. Program to umí už teď (`group=1 codes=N`). Jazykový model od nuly (10, 30, 100 mil. vah) až potom.

Čtyři situace předání (malá správně / celek správně atd.) přijímám jako cíl učení malé části; čtvrtá („obě
špatně → dohledat, nástroj, přiznat nejistotu“) je majitelův žebřík (série G7b, deník 15, kap. 12).

## 8. Co zůstává otevřené

- Tři pořadí učení pro čtyři kombinace samoopravné paměti a srovnání při stejném podílu odpovědí (svět faktů se
  musí znovu naučit).
- Skutečná velikost přesné tabulky s rejstříkem.
- Energie a cena na tisíc správných odpovědí: zatím se zapisuje paměť, velikost a rychlost; energii pronajatý
  stroj přímo neudává, dopočítá se z příkonu karty.
- Hypotéza majitele o pyramidě u velké sítě se širokým záběrem.
