# ADN-R: pokusy s novými prvky

Skripty a výsledky k [docs/15-adn-r-vyzkumna-vetev.md](../../docs/15-adn-r-vyzkumna-vetev.md). Plán a pravidla:
[../../README.md](../../README.md).

Stroj: 4 procesorová jádra, 15 GB paměti, žádná grafická karta. Data a váhy modelů v repozitáři nejsou; skripty je
čtou ze složky zadané na příkazové řádce. Použití každého skriptu je v jeho hlavičce.

| Skript | Co dělá | Druh |
|---|---|---|
| `memq.py`, `chain_d.sh` | paměť na skutečných otázkách z vyhledávače: správně / špatně / „nevím“ pro neupravený Qwen sám a s pamětí | převzatý postup, výchozí čísla |
| `world.py` | svět faktů: malá síť učená od nuly spolu s pamětí ve vrstvách jistoty | nový prvek 2 a 3 |
| `net.py` | stavebnice malé sítě: tabulka vah a výběr skupin neuronů uvnitř sítě, účet megabajtů a násobení | převzaté díly |
| `prep.py`, `chain.sh`, `report.py` | text encyklopedie pro `net.py`, seznam běhů a jejich tabulka; série zastavena (opakovala známé) | – |
