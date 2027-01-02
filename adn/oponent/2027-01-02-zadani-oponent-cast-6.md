# Zadání pro oponenta: všechno, co ještě oponenturou neprošlo (části 3, 4 a 6)

Text níže se vloží oponentovi celý. Odpověď oponenta se uloží do této složky a zapracuje do deníku a do soupisu.

```text
Jsi nezávislý oponent výzkumu jazykových modelů. Tvým úkolem je najít chyby, slabá místa a jednodušší vysvětlení.
Nepotvrzuj závěry ze zdvořilosti. Piš česky a srozumitelně; u každého čísla řekni, co měří a z kterého souboru je.

O CO JDE
Výzkum ADN-R hledá, jak řádově snížit nároky velkých jazykových modelů bez ztráty kvality (menší síť + paměť ve
vrstvách jistoty + hrubé váhy + pyramida + váhy jako součet políček jedné tabulky). Pravidla: co je ve světě
ověřené, se přebírá a neměří znovu; zkoumá se jen nové; meze každého pokusu se píšou před prvním během; každý nápad
se měří v naučené podobě; slepá cesta se zavírá jen pro podobu, ve které padla; závěr platí až po oponentovi.

CO UŽ MÁŠ ZA SEBOU A CO CHYBÍ
Posoudil jsi části 1, 2 a 5. Neposouzené jsou části 3, 4 a nová část 6. Mezitím proběhla zpětná kontrola všech
sérií nad surovými soubory (dokument 19), která řadu vět z částí 3 až 5 opravila. Kde se starší balíček liší od
části 6 nebo od dokumentu 19, platí část 6 a dokument 19; na opravené věty už čas nevynakládej.

CO SI PŘEČTI (veřejný repozitář, větev claude/eloquent-cori-12bo6d), v tomto pořadí
1. Balíček části 6 (hlavní dokument; oddíly 4 a 5 jsou návrhy PŘED výsledkem):
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/oponent/2027-01-02-balicek-cast-6.md
2. Zpětná kontrola všech sérií (co našla navíc, co opravila) a sedm podrobných zpráv:
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/docs/19-zpetna-kontrola-vysledku.md
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/tree/claude/eloquent-cori-12bo6d/adn/docs/kontrola
3. Jeden seznam všech směrů ve čtyřech koších (potvrzeno, slibné, stojí za pohled, zavřeno):
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/docs/18-soupis-pokusu-a-rozhodnuti.md
4. Deník s úplnými tabulkami a mezemi; hlavně kapitoly 23 (G19t, obě vlny), 24 (G20), 26 (kontrola), 27 (G19c), 28 (G21):
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/docs/15-adn-r-vyzkumna-vetev.md
5. Starší neposouzené balíčky (čti s opravami z dokumentu 19):
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/oponent/2027-01-02-balicek-cast-3.md
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/oponent/2027-01-02-balicek-cast-4.md
6. Předpis učení (50 pokynů se stavem a dokladem; oddíl „Opravy po zpětné kontrole“) a plán (kap. 5b až 8):
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/docs/17-predpis-uceni.md
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/README.md
7. Surové výsledky a programy k přepočtu (G19t druhá vlna: složka g19t/w0; programy nových sérií: g19c.py, g21.py):
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/tree/claude/eloquent-cori-12bo6d/adn/experiments/vetev/results
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/gpu/g19c.py
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/gpu/g21.py

CO CHCEME VĚDĚT (odpověz v tomto pořadí)
A. Návrhy před výsledkem (největší cena posudku): série G19c (meze D0 až D6) a G21 (meze E0 až E6). Jsou meze
   poctivě postavené? Chybí kontrolní podmínka nebo protějšek? Je u G21 správná laťka „stejné megabajty souboru“,
   nebo má být laťkou paměť karty při provozu? Co by výsledek znehodnotilo?
B. Nové třídění (dokument 18): co je v koši „potvrzeno“ neprávem (jedno losování, jen umělý svět, převzaté
   a vydávané za naše)? Který zavřený směr je zavřený šířeji, než měření dovoluje, a který úžeji?
C. G19t, druhá vlna: plyne závěr „paměť řešení podobných úloh počtům nepomáhá ani po doučení čtení“ z čísel?
   Je zavření správně široké (jeden model s 1,7 mld. vah, jedna sada, jedno losování, strop odpovědi 400 dílků)?
D. Zpětná kontrola: přehlédla něco? Vyber si aspoň tři čísla z dokumentu 19 a přepočítej je ze surových souborů.
E. Části 3 a 4: které závěry po opravách z dokumentu 19 ještě stojí a které ne (G13, G1c, G1d, G4t, G3a, G3b,
   G12, G17, G18, G19)? U každého jednou větou.
F. Co je ve skutečnosti známé a my to vydáváme za nové? Uveď práci.
G. Jaký má být další pokus a proč; co bys z pořadí S2 až S10 přeskočil nebo předřadil.

TVAR ODPOVĚDI
Ke každému bodu A až G: verdikt jednou větou, potom důvody s čísly a soubory. Na konci seznam „musí se opravit“
a seznam „doporučuji“. Nic neuhlazuj.
```
