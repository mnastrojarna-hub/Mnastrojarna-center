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
| `experience.py` | paměť zkušeností: tabulka četností podle posledních tokenů, míchaná s modelem; i s tabulkou vah (`MODEL=K:KIND`) | `experience_*.csv` |
| `vector_memory.py` | paměť čtená adresou: adresa je směrový vektor (i zkrácený), hlasuje 16 nejbližších záznamů | `vector_*.csv` |
| `routine.py` | rutinní práce (třídění zpráv, spam, zákaznické požadavky): malé jádro + paměť vyřešených případů proti většímu modelu, i jako pyramida | `routine_*.csv` |
| `routine_more.py` | z uložených adres: kolik případů čtenář potřebuje, jak krátká adresa stačí, pyramida podle jistoty čtenáře | `routine_more_*.csv` |
| `routine_depth.py` | mělké čtení × paměť případů: adresa přečtená po L-té vrstvě jádra | `routine_depth_*.csv` |
| `routine_pair.py` | dva malé modely vedle sebe („dvě hemisféry“): společná adresa, společný hlas, shoda jako rozhodčí | `routine_pair_*.csv` |
| `routine_encoder.py` | poctivá laťka: malý model, který jen čte (větný kodér), měřený stejně | `encoder_*.csv` |
| `control.py` | kontrola po oponentuře: třídění bez neuronové sítě (počty slov + lineární vrstva), stejné případy a zprávy | `control.csv` |
| `rebill.py` | oprava účtu výpočtu po oponentuře (výstupní vrstva se účtovala za každé slovo); přepočítá tabulky třídění | `bill_models.csv` |
| `speed.py` | skutečný čas na zprávu a špička paměti běžícího programu | `speed.csv` |
| `pyramid_fair.py` | pyramida poctivě: stejné případy pro všechny, práh vybraný na odložených případech, párový interval ztráty | `pyramid_fair_*.csv` |
| `overlap.py` | kolik zkušebního textu stojí v paměti doslova a výsledky zvlášť bez překryvu | `overlap_text.csv`, `overlap_news.csv` |
| `answers.py`, `cascade.py` | pyramida modelů na zkouškových otázkách: malý odpoví, když si je jistý, jinak větší | `cascade.csv` |
| `pairs.py` | chybují dva modely na stejných otázkách? (cena druhého názoru) | `pairs.csv` |
| `depth.py` | hloubka podle potřeby: odpověď z nižší vrstvy, zastavení podle jistoty, vynechání běhu vrstev | `depth_*.csv` |
| `tune_table.py` | tabulka vah doučená učitelem: hýbe se jen hodnotami tabulek, adresy zůstávají | `tune_*.csv` |
| `pack.py` | kolik bitů zaberou adresy tabulky po bezztrátovém zabalení | `pack.csv` |
| `summary.py` | kolikrát levněji při stejné kvalitě proti čáře | `summary.csv` |
| `page.py`, `page_template.html` | stránka s grafem a schématy (`docs/adn-r-stavba.html`) | |

Data (stahují se z Hugging Face, do repozitáře nepatří): `cais/mmlu` (`all/*.parquet`), `Salesforce/wikitext`
(`wikitext-2-raw-v1/*.parquet`), `wikimedia/wikipedia` (`20231101.simple`), AG News (`train.csv`, `test.csv`),
`SetFit/enron_spam` (`train.jsonl`, `test.jsonl`), `PolyAI/banking77` (`data/*.parquet`). Modely: `HuggingFaceTB/SmolLM2-135M`,
`-360M`, `-1.7B`, `Qwen/Qwen2.5-0.5B`, `-1.5B`, `-3B`, `microsoft/bitnet-b1.58-2B-4T` (potřebuje balík `accelerate`), `Qwen/Qwen3-0.6B`, `-1.7B` (jen čára, `line_qwen3.csv`), čtecí modely `sentence-transformers/all-MiniLM-L6-v2` a
`intfloat/multilingual-e5-small`. Použití každého skriptu je v jeho hlavičce.
