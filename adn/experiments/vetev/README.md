# ADN-R: výzkumná větev

Skripty a výsledky k [docs/15-adn-r-vyzkumna-vetev.md](../../docs/15-adn-r-vyzkumna-vetev.md): trénink malé sítě
s tabulkou vah a výběrem neuronů učenými společně se sítí, a paměťová hemisféra měřená na skutečných otázkách.

Stroj: 4 procesorová jádra, 15 GB paměti, žádná grafická karta. Data a váhy modelů v repozitáři nejsou; skripty je
čtou ze složky zadané na příkazové řádce. Použití každého skriptu je v jeho hlavičce.

| Skript | Co dělá | Výstup v `results/` |
|---|---|---|
| `prep.py` | text encyklopedie (WikiText-103) převedený na čísla; slovník 4 096 slovních dílků | |
| `net.py` | malá síť učená od nuly: tabulka vah a výběr neuronů uvnitř sítě, nebo přidané dodatečně; křivka učení; účet megabajtů a násobení | |
| `chain.sh` | seznam běhů: mapa (20 mil. dílků na variantu) a hluboké běhy (celý text) | |
| `report.py` | tabulka běhů a rozdíly dvojic s intervalem | `runs_*.csv`, `pairs_*.csv` |
| `memq.py` | paměťová hemisféra na skutečných otázkách: správně / špatně / „nevím“ pro model sám, s pamětí, se smyčkou | `questions.csv` |
| `chain_d.sh` | všechny způsoby použití paměti pro jeden model | |
