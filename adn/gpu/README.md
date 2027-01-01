# Pokusy na grafické kartě

Plán a pravidla: [../README.md](../README.md). Co série měří a jaké meze musí vyjít:
[../docs/15-adn-r-vyzkumna-vetev.md](../docs/15-adn-r-vyzkumna-vetev.md), kapitola 5.

## Série G1: paměť ve vrstvách jistoty na skutečných otázkách

Na pronajatém stroji s jednou kartou s 24 GB paměti (například RTX 4090), v terminálu:

```
git clone --depth 1 -b claude/eloquent-cori-12bo6d https://github.com/mnastrojarna-hub/Mnastrojarna-center
bash Mnastrojarna-center/adn/gpu/run.sh
```

Skript si sám stáhne otázky a modely, po krocích všechno spočítá a na konci vypíše tabulku mezi řádky
`=== G1 RESULTS BEGIN ===` a `=== G1 RESULTS END ===`. Hotové kroky při novém spuštění přeskočí, takže po přerušení
stačí pustit stejný příkaz znovu. Výsledky jsou ve složce `/workspace/g1` (tabulka `g1.csv`, balík
`g1_results.tgz`).

| Soubor | Co dělá |
|---|---|
| `g1.py` | data, neupravený model, doučení ve čtyřech variantách, hrubé váhy, tabulka; použití v hlavičce |
| `run.sh` | celá série jedním příkazem |

Vyzkoušeno na procesoru v malém (nejmenší Qwen, desítky otázek, i v číselném formátu karty): všechny kroky
proběhly. Na kartě samotné to vyzkoušené není.
