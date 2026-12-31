# R09 | Kritéria před hlavní sérií

Předpověď dalšího bajtu anglických zpráv AG News z titulku a obsahu bez štítků tématu. Primární metrika je počet bitů na skutečný další bajt (BPB), nižší je lepší. Stejná data, tokeny, semena 901 až 903, pevný konec tréninku po 256 krocích. Pořadí na jednom GitHub runneru je malý Transformer, ADN, velký Transformer a ADN se dvěma průchody. První lokální kontrola běhu byla menší (128 × 3, 64 kroků). Ta se do srovnání nezapočítá.

1. Zisk samotného směrování vyžaduje proti malému Transformeru alespoň 1 % nižší BPB v průměru a zlepšení ve všech třech semenech. ADN má navíc parametry adaptéru. Sledujeme čas.
2. Dvojnásobný poměr velikostí uznáme za zajímavý pouze tam, kde velká kontrola nejprve porazí malý Transformer alespoň o 1 % BPB. Potom musí ADN dosáhnout nejvýše o 1 % vyšší BPB oproti většímu modelu v každém semeni, při nejméně poloviční úspoře parametrů. Model s vyšší latencí nebo vyšším tréninkovým časem neprokazuje oboustrannou časovou výhodu.
3. Paměť připojujeme také k oběma běžným modelům a porovnáváme stejné metody. Korekce jsou doplňková analýza. Nezapočítáváme je do hlavního testu. Vyšší počet průchodů nezvyšuje počet nezávislých vah, zvyšuje práci.
4. Výsledek bez náskoku velké kontroly vypovídá o tomto rozpočtu. Neprokazuje kompresi. Jedna doména, tři semena, krátký kontext a krátký trénink nemohou doložit obecnou inteligenci. Nové analýzy po otevření výsledků označíme.
