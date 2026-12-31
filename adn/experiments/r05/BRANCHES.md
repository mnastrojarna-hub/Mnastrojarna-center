# Přehled všech variant R05

Pořadí vychází z průměru přes deset úloh. Sloupec validace používá tři úvodní semena. Sloupec test používá šest nových semen po konsolidaci. Prázdný výsledek znamená, že k tomuto měření nedošlo. Intervaly jsou rozdíly v bodech oproti fixed-256-16. Poznámka upozorňuje na dílčí ztrátu nad 3 body nebo zhoršení zapomínání nad 2 body. Rozhodnutí, kterou variantu rozvíjet, je v [závěrech](README.md).

[Význam názvů a metrik](METHODS.md)

| Model | Validace % | Test % | 95% interval rozdílu | Výsledek | Poznámka |
|---|---:|---:|---:|---|---|
| fixed-384-16 | — | 85,55 | -0,40 až 0,93 | V pásmu ±1 bod |  |
| fixed-384-8 | 85,91 | 85,53 | -0,89 až 1,37 | Nerozhodnuto |  |
| fixed-256-8 | 85,86 | 85,36 | -0,28 až 0,43 | V pásmu ±1 bod |  |
| fixed-256-16 | — | 85,29 | 0,00 až 0,00 | Referenční volba |  |
| grow-256-8 | 85,71 | 85,20 | -0,59 až 0,42 | V pásmu ±1 bod |  |
| local-256-8 | 85,93 | 85,09 | -0,70 až 0,30 | V pásmu ±1 bod |  |
| local-384-8 | 85,38 | 85,07 | -0,86 až 0,42 | V pásmu ±1 bod |  |
| grow-384-8 | 85,89 | 84,97 | -1,09 až 0,46 | Nerozhodnuto | letter -3,56 |
| benefit10-256-8 | 85,56 | 84,94 | -0,93 až 0,24 | V pásmu ±1 bod |  |
| random-384-8 | 85,96 | 84,93 | -1,22 až 0,50 | Nerozhodnuto | letter -3,39 |
| small-256-32 | 85,38 | 84,92 | -1,37 až 0,64 | Nerozhodnuto | letter -5,04 |
| small-256-4 | 85,38 | 84,91 | -0,91 až 0,16 | V pásmu ±1 bod | letter -6,43 |
| grow-256-16 | 86,24 | 84,91 | -0,62 až -0,13 | V pásmu ±1 bod |  |
| random-256-8 | 85,62 | 84,89 | -0,82 až 0,02 | V pásmu ±1 bod |  |
| grow-384-16 | 85,70 | 84,81 | -0,98 až 0,02 | V pásmu ±1 bod |  |
| fixed-256-0 | — | 84,73 | -1,30 až 0,19 | Nerozhodnuto |  |
| benefit30-256-8 | 85,13 | 84,66 | -1,31 až 0,06 | Nerozhodnuto | letter -3,43 |
| small-256-8 | 85,58 | 84,52 | -1,14 až -0,38 | Nerozhodnuto | letter -6,82 |
| top4-256-8 | 85,78 | 84,41 | -1,34 až -0,43 | Nerozhodnuto | letter -6,52 |
| top1-256-8 | 85,69 | 84,19 | -1,54 až -0,65 | Nerozhodnuto | letter -6,88 |
| small-256-0 | 85,25 | 84,08 | -1,60 až -0,81 | Nerozhodnuto | letter -7,43 |
| dense-256-16 | — | 83,65 | -2,28 až -0,99 | Nerozhodnuto | letter -12,58 |
| shared-256-0 | 84,70 | 83,37 | -2,37 až -1,47 | Ztráta přes 1 bod | letter -11,43 |
| count30-256-8 | 83,32 | 83,23 | -2,48 až -1,64 | Ztráta přes 1 bod | letter -12,33 |
| dense-256-0 | 83,24 | 82,62 | -3,95 až -1,38 | Ztráta přes 1 bod | letter -18,41, zapomínání +2,57 |
| compact-64-8 | 81,45 | 80,66 | -5,72 až -3,54 | Ztráta přes 1 bod | news -22,90 |
| compact-64-0 | 80,02 | 79,79 | -7,09 až -3,89 | Ztráta přes 1 bod | letter -23,37 |
| benefit10-384-8 | 85,20 | — | — | Jen první série |  |
| benefit50-256-8 | 85,15 | — | — | Jen první série |  |
| small-384-4 | 85,02 | — | — | Jen první série |  |
| small-384-0 | 84,95 | — | — | Jen první série |  |
| top1-384-8 | 84,77 | — | — | Jen první série |  |
| benefit30-384-8 | 84,71 | — | — | Jen první série |  |
| benefit50-384-8 | 84,63 | — | — | Jen první série |  |
| top4-384-8 | 84,58 | — | — | Jen první série |  |
| small-384-32 | 84,40 | — | — | Jen první série |  |
| shared-256-8 | 84,01 | — | — | Jen první série |  |
| small-384-8 | 83,99 | — | — | Jen první série |  |
| dense-256-8 | 83,46 | — | — | Jen první série |  |
| shared-384-0 | 83,45 | — | — | Jen první série |  |
| shared-384-8 | 83,11 | — | — | Jen první série |  |
| dense-384-8 | 83,00 | — | — | Jen první série |  |
| dense-384-0 | 83,00 | — | — | Jen první série |  |
| count30-384-8 | 81,81 | — | — | Jen první série |  |
