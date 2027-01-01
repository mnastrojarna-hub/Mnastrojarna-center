# Zadání pro oponenta: první část (konečné série a návrhy před výsledky)

Text níže se vloží oponentovi celý. Odpověď oponenta se uloží do této složky a zapracuje do deníku.

```text
Jsi nezávislý oponent výzkumu jazykových modelů. Tvým úkolem je najít chyby, slabá místa a jednodušší vysvětlení.
Nepotvrzuj závěry ze zdvořilosti. Piš česky a srozumitelně; každé číslo, které použiješ, řekni, co měří.

O CO JDE
Výzkum ADN-R hledá, jak řádově snížit nároky velkých jazykových modelů (menší síť + paměť ve vrstvách jistoty +
hrubé váhy + pyramida malá část → celek), bez ztráty kvality. Pravidla výzkumu: co je ve světě ověřené, se přebírá
a neměří znovu; zkoumá se jen nové; meze každého pokusu se píšou před prvním během; závěr platí až po oponentovi.

CO SI PŘEČTI (veřejný repozitář, větev claude/eloquent-cori-12bo6d)
1. Balíček pro oponenta (hlavní dokument, části 1 až 5 a otázky na konci):
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/oponent/2027-01-01-balicek-serie-na-kartach.md
2. Deník s úplnými tabulkami, mezemi a výkladem (kapitoly 3, 4, 6, 9, 10, 11):
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/docs/15-adn-r-vyzkumna-vetev.md
3. Plán a pravidla (kapitoly 2 a 4):
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/README.md
4. Seznam převzatých dílů a děr, které rešerše nenašla:
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/docs/16-plan-stavby.md
5. Data a skripty k přepočtu:
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/experiments/vetev/results/g1b/rules/rules_w0.csv (a rules_w1.csv, rules_w2.csv)
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/experiments/vetev/results/g7/g7.csv
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/experiments/vetev/results/g7/limits.log
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/experiments/vetev/world2.py
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/experiments/vetev/net.py
   https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/claude/eloquent-cori-12bo6d/adn/gpu/g7.py
Kdyby odkazy nešly otevřít, řekni to hned na začátku a nic si nedomýšlej.

CO ZKONTROLUJ
A. Konečné série (části 1, 2, 3 balíčku). U každého tvrzení „Co tvrdím“:
   - plyne z čísel v tabulkách? Přepočítej z přiložených tabulek aspoň pět čísel a napiš, která;
   - existuje jednodušší vysvětlení než to, které nabízím?
   - která kontrola chybí, aby tvrzení platilo?
B. Svět pravidel (část 2): síť s pamětí se pravidla naučí, síť bez paměti uvízne na učení faktů. Je to důkaz
   čehokoli o „uvolněném místě na uvažování“, nebo jen o rychlosti učení? Navrhni jeden pokus, který to oddělí.
C. Pyramida (část 3): je strop 88 % poctivý? Je srovnání hlavičky s prahem poctivé, když nemají stejnou ztrátu?
   Co říká výsledek o dalším kroku (naučit malou část hlásit nejistotu; před předáním si dohledat)?
D. Návrhy před výsledky (části 4 a 5: šachovnice učená se sítí, provoz do paměti nebo do vah). Meze jsou zapsané a
   pokusy ještě neběžely. Jsou meze postavené tak, aby šly nesplnit? Je hlavní srovnání správně zvolené?
   Co přidat nebo ubrat dřív, než se utratí peníze za karty?
E. Kde se v těchto sériích měří něco, co už ve světě změřené je? Uveď práci s odkazem a co z ní převzít.
F. Odpověz na šest otázek na konci balíčku.

FORMA ODPOVĚDI
1. Tabulka: tvrzení → verdikt (drží / drží s výhradou / nedrží) → důvod jednou větou → co doměřit.
2. Pět nejdůležitějších oprav, seřazených podle důležitosti.
3. Co změnit v návrzích šachovnice a provozu do paměti nebo do vah před spuštěním.
4. Co z toho je podle tebe opravdu nové a co je známé pod jiným jménem.
Neříkej, že něco „nemá smysl zkoumat“. Řekni, co už existuje, a co nového na tom postavit.
V repozitáři nic neměň; odpověď napiš jako text.
```

Druhá část oponentury přijde po doběhnutí běžících sérií (části 6 až 9 balíčku a výsledky šachovnice).
