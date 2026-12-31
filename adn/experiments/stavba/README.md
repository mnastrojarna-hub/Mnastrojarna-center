# ADN-R: stavba

Skripty a výsledky k [docs/14-adn-r-stavba-denik.md](../../docs/14-adn-r-stavba-denik.md): díly ADN-R nasazované
jeden po druhém na veřejné modely a měřené proti čáře obyčejných modelů.

Stroj: 4 procesorová jádra, 15 GB paměti, žádná grafická karta. Modely běží v přesnosti bfloat16, ve které jsou
zveřejněné. Vždy jen jedna úloha najednou; dvě úlohy na stejných jádrech se zpomalí mnohonásobně.

| Skript | Co dělá | Výstup v `results/` |
|---|---|---|
| `adnr.py` | společné: načtení modelu, dva teploměry (otázky MMLU, bity na bajt textu), dva účty (bajty, násobení na token) | |
| `yardstick.py` | A0: čára obyčejných modelů | `line.csv` |
| `weight_table.py` | A1: tabulka vah, K hodnot na řádek matice; jednoduchá, vážená, s vyrovnáváním chyb | `table_*.csv` |
| `active_group.py` | A2: počítá se jen část neuronů střední vrstvy; kdo vybírá: dokonalý výběr, stejné neurony vždy, naučený ukazatel ze směrového vektoru, skupina vah pro obor. S `ADNR_TABLE` nejdřív nasadí tabulku vah (oba díly dohromady) | `group_*.csv` |
| `fields.py` | které obory používají stejné neurony | `fields_*` |
| `output_group.py` | A2 ve výstupní vrstvě: směrový vektor vybere skupiny slov, které se vůbec počítají | `output_*.csv` |
| `memory.py` | A3: paměť faktů mimo váhy (malá encyklopedie), čtená jako text | `memory.csv` |
| `summary.py` | kolikrát levněji při stejné kvalitě proti čáře | `summary.csv` |

Data (stahují se z Hugging Face, do repozitáře nepatří): `cais/mmlu` (`all/*.parquet`), `Salesforce/wikitext`
(`wikitext-2-raw-v1/*.parquet`), `wikimedia/wikipedia` (`20231101.simple`). Modely: `HuggingFaceTB/SmolLM2-135M`,
`-360M`, `-1.7B`, `Qwen/Qwen2.5-0.5B`, `-1.5B`, `-3B`. Použití každého skriptu je v jeho hlavičce.
