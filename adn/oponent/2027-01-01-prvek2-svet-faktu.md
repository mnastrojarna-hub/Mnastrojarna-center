# Posudek oponenta: prvek 2 ve světě faktů, první dva běhy

Datum: 1. 1. 2027. Posuzováno: [../docs/15-adn-r-vyzkumna-vetev.md](../docs/15-adn-r-vyzkumna-vetev.md), kapitola 3
(běhy `b0` a `jp`), skript `experiments/vetev/world.py`, tabulky `experiments/vetev/results/e1_table_b0_jp*.csv`.
Posudek předal majitel; tady je jeho věcný obsah a co s ním děláme.

## Co oponent zjistil

1. **Dělba práce je skutečná.** Síť učená s pamětí umí sama 100 % hlavních faktů, která v paměti nejsou, a 0 %
   těch, která tam jsou. Je to silná indicie, že síť učená od začátku s pamětí do vah neukládá to, co má venku.
   Kolik místa se tím uvolnilo a jestli ho síť umí využít k lepšímu uvažování, tím ukázáno není.
2. **Obyčejná tabulka je v tomhle světě lepší než síť.** Oponent vzal stejný svět, stejné otázky a místo sítě
   tabulku posledních správných odpovědí: 89,7 % správně na směsi (naše síť 80,5 %, ruční pravidla 71,9 %), při
   koeficientu ≥ 0,75 odpoví na 87,5 % a splete se v 0,5 %; velikost 1,26 MB (síť 1,72 MB). Důvod: fakta jsou
   náhodná, bez vztahů, takže není co zobecnit. Pokus tedy měří ukládání, ne inteligenci.
3. **Varianta `noise=0.2` dává málo střetů.** Nová špatná domněnka vrstvy 3 vznikne jen asi v 1,6 % otázek
   (0,2 × 0,2 × 0,4). Chce řadu síly rušení (0, 5, 10, 20, 40, 60 %) a zvlášť skupinu cílených střetů. Upozorňuje
   na možnou cenu: čím méně síť paměti věří, tím víc si ukládá dvojmo.
4. **Hodnotitelé v prvku 2b mají v simulaci nezávislé chyby.** Dva jazykové modely se ale pletou často na stejných
   otázkách. Při chybovosti 10 % je společná chyba 1 % jen při nezávislosti; při korelaci 0,5 je to 5,5 %. Chce
   pokus s korelovanými hodnotiteli, jinak se vlastní chyba může povýšit na důvěryhodný záznam.
5. **Druhý svět.** Fakta provázaná skrytými pravidly, výjimky, více oborů, otázky na 2 až 10 kroků. Odpověď na
   odvozovací otázku nesmí být v paměti. Oddělit měření paměti od měření zobecnění. Cíl: ukázat, že stejně velká
   síť, které paměť vezme fakta, dosáhne vyšší schopnosti odvozovat.
6. Původní meze H1–H9 nechat, nové hypotézy vést zvlášť, každou variantu na více světech a losováních.

Verdikt oponenta: přizpůsobení síti paměti ano (v tomto pokusu); omezení dvojího ukládání silná indicie; rozpoznání
špatné domněnky zatím ne; využití uvolněného místa k vyšší inteligenci neověřeno; důkaz násobné úspory nemáme;
pokračovat na kartě má smysl pro cílené pokusy.

## Co jsme s tím udělali

| Bod | Stav |
|---|---|
| 2 | Přepočítáno vlastním během, čísla sedí přesně (89,7 %; 87,5 % / 0,5 %; 1,26 MB). Kontrola `exact_table` je teď součástí příkazu `world.py table` a bude u každé další tabulky z tohoto světa. Zapsáno do deníku 15, kap. 3. |
| 3 | Řada síly rušení a skupina cílených střetů: zařazeno, meze se zapíší před prvním během. Běh `noise=0.2` už běží a doběhne jako jeden bod řady. |
| 4 | Korelované chyby hodnotitelů: doplní se do `world.py life` před vyhodnocením H7–H9. |
| 5 | Druhý svět s pravidly: další hlavní pokus. Nejdřív rešerše, pak návrh s mezemi určenými předem. |
| 6 | Přijato. |
| 1 | Beze změny; tvrzení v deníku je omezené na to, co bylo změřeno. |
