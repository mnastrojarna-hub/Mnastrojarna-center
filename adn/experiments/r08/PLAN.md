# R08 | Plán výběru

Průzkum na validaci při šířce 96 má 18 variant, každou na čtyřech semenech. Před vyhodnocením souhrnů určujeme osm kontrol pro šířku 256: fixed0, fixed16, adaptive16, confirm16, early16, confirm0, gelu0, dense0. Doplňkové větve lze přidat podle validace, označíme je zvlášť. Při šířce 256 použijeme osm dalších semen, vyváženou pozici každé úlohy a testovací příklady mimo test R06 a R07. Pro syntetická data použijeme nová semena. Nejvyšší skóre z několika stovek kombinací považujeme pouze za nominaci.

- Referencí je fixed16, střídání celých dávek a výstup sítě bez čtení paměti. Druhá kotva je fixed0.
- Hlavní porovnání jsou změna způsobu konsolidace na fixed16, confirm16 proti fixed16 při obou způsobech, confirm16 proti adaptive16, jejich interakce se způsobem konsolidace, každá paměť proti vlastní síti bez paměti. Porovnat také proti běžné paralelní větvi a husté síti.
- Primární metrika je průměr testovací přesnosti osmi úloh se stejnou váhou. Vedlejší metriky jsou průměr pěti veřejných úloh, největší propad proti referenci na jednotlivé úloze, zapomínání podle validace bez poslední úlohy, parametry a velikost paměti.
- Pracovní hranice je ±1 bod. Shoda vyžaduje celý párový 95% interval v pásmu. Za výhodu pro výběr považovat alespoň bod zisku s dolní mezí nad nulou, kontrolovat propad přes 2 body na kterékoli úloze. Při podobné kvalitě upřednostnit jednodušší řešení. Ponechat při životě dílčí specializace. Intervaly jsou průzkumné, bez korekce na výběr z více kombinací.

Po průzkumu doplňujeme také všech deset zbývajících konfigurací na stejných osmi semenech a šířce 256. Varianty D64 a čtyři aktivní směry měly podobné výsledky jako hlavní skupina. Abychom nevybírali podle setin, zachováváme úplné párování. Doplňková politika výstupu vybírá pro každou známou úlohu metodu s nejvyšším průměrem na validaci šířky 96 přes všechny architektury a režimy. Na testu 256 ji nepřelaďujeme. Doplňková mřížka pro fixed16, confirm16, early16 a gelu0 kříží rozpočet příkladů pro konsolidaci a čtení při inferenci (32, 128, 512 na úlohu) při míšení v dávce.

Po dílčím výsledku růstu přesnosti při čtení 512 příkladů ověřit doplňkově 1 024 a 2 048 na úlohu, se stejnými 512 pro konsolidaci a stejnými semeny u fixed16 a confirm16. Zahrnout zvlášť prosté vyhledávání a cenu úložiště. Jde o následnou analýzu stejných dat.

Po pozorování rozdílů mezi vyhledáváním a kombinací u velké paměti doplňujeme průzkumnou kontrolu choose.py. Každý model si samostatně pro každou úlohu a kapacitu volí na validační sadě nejlepší z pěti metod. Výběr se nezakládá na testovacích štítcích, ale myšlenka vznikla po otevření testu. Vyžaduje samostatné potvrzení na nových datech.

Po dokončení srovnání 18 variant s malou bankou zopakovat výběr také u fixed64 (nejvyšší průměr při 128), fixed0 (kontrola nutnosti adaptéru) a early16 (malý počet výměn). Stejné rozpočty a semena jako v choose.py. Tento výběr už znal testovací skóre s menší bankou a slouží pouze k nominaci.
