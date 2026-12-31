# Zadání pro nezávislou oponenturu R15–R17

Posuď, zda výzkum ADN prokázal jakoukoli praktickou výhodu adaptivní paměti při zodpovídání otázek. Pracuj s kódem a jednotlivými měřeními. U každého výroku urči, co podporují data, jaké je alternativní vysvětlení a který další experiment by je odlišil.

1. Přepočítej R15 a R16. Je přesné vybavení náhodných klíčů levnější než seřazená pole, pokud se započítá index, archivy, dočasná paměť a potřebná reprezentace dotazu? Co zůstává z výhody cíleného větvení při stejném rozpočtu?
2. Zkontroluj, zda se v R16 během obnovy neobjevuje původní trénovací odpověď. Rozliš prosté načtení bezeztrátové kopie, opětovné učení a odvození nových znalostí. Posuď vliv disjunktních oblastí adres.
3. Přepočítej R17 z audit.csv, routing.csv, hits.csv, capacity.csv a reader.csv. Porovnej stejných 500 řádků a stejné možnosti odpovědi. Ověř zvlášť vliv délky výstupu, změny čteče a změny řadiče.
4. Najdi možná zkreslení ve výběru dat, normalizaci, dostupnosti zdrojových odstavců, odhadu nejistoty a ruční implementaci DistilBERTu. Posuď, jak výsledek ovlivňuje dřívější trénink modelu na SQuAD.
5. Odděl přínos vstupních příznaků, výběru kandidátů, předtrénovaného modelu a pyramidy. Ověř, zda by nižší cena výběru odstavce mohla kompenzovat pokles přesnosti za předpokladu stejného čteče.
6. Navrhni jediný rozhodující další pokus s předem uzavřenou metrikou, novými dokumenty, neznámými otázkami, chybnými předpoklady a průběžnou aktualizací znalostí. Uveď mez pro zastavení vývoje této konkrétní varianty.

Výstup rozděl na prokázané výsledky, vyvrácené výroky, otevřené problémy a chyby v experimentu. Z údajů o paměti samotné neodvozuj ekvivalentní počet parametrů LLM.
