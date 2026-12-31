# Přepočty oponenta k R01–R18

Skripty a výstupy k dokumentům [docs/12-oponentura-adn-r-r01-r18.md](../../docs/12-oponentura-adn-r-r01-r18.md)
a [docs/13-adn-r-smer-a-pokusy.md](../../docs/13-adn-r-smer-a-pokusy.md).
Nic z toho nemění Codexův kód ani jeho data: jeho soubory se načítají beze změny a výsledky se ukládají jen sem.

Každý skript má v hlavičce použití a tam, kde to jde, kontrolu sám proti sobě: nejdřív musí na číslo zopakovat
hodnotu z Codexova CSV, teprve potom počítá něco nového.

| Skript | Co dělá | Kontrola proti Codexovým datům | Výstup v `results/` |
|---|---|---|---|
| `ctrl.py` | R09: chybějící kontroly k `r09/lm.py` (obyčejná větev se stejným počtem parametrů, konstantní hradlo, spojité hradlo, dvojí průchod bez adaptéru), volitelně s 31× větším rozpočtem textu | modely `small`, `adn`, `big`, `loop` vycházejí jako v `r09/summary.csv` | `r09_controls.log`, `ext.log` |
| `ngram_scale.py` | četnostní tabulka z R09/R10 přepsaná do numpy; jak roste a zlepšuje se s množstvím textu | tři hodnoty z `r09/ngram.csv` na devět desetinných míst | `ngram_scale.csv` |
| `r11_frontier.py` | R11: tabulky hloubky 0–5 na datech R11, kvalita proti velikosti | hloubka 5 = `r11/economics.csv` a `r11/confirm.csv` | `r11_frontier.csv` |
| `r11_mix.py` | R11: Codexova kontrolní síť (1,49 MB) smíchaná s tabulkou, váhy z 590 potvrzovacích oken | síť přetrénovaná jeho skriptem: 2,14419 proti 2,14442 | `r11_mix.csv`, `r11_by_position.csv`, `r11_by_order.csv` |
| `deeper_table.py` | R12–R14: obyčejný rastr o jeden a dva bajty hlubší, prořezaný stejným pravidlem na stejnou velikost | hloubka 5 při limitech 1, 4, 8, 16 = řádky `base` v `r12/sweep.csv` (BPB i MB) | `deeper_table.csv` |
| `llm_raster.py` | jádro ADN-R ve skutečném měřítku: předtrénované GPT-2 čtyř velikostí na oknech R11, samotné a s rastrem zkušeností nad stejnými 110 000 trénovacími okny | bajtový rastr hloubky 5 dává 1,8253 jako v R11 | `llm_raster_7000.csv`, `llm_raster_2000.csv` |
| `llm_pairs.py` | malé jádro s rastrem proti většímu jádru bez něj, párově na stejných oknech | | `llm_pairs.csv` |
| `weight_table.py` | původní předpoklad majitele: každá matice vah GPT-2 přepsaná na K různých hodnot (tabulka + adresa), bez doučení; samotné i s rastrem | přesný model vychází stejně jako v `llm_raster.py` (hlídá `weight_table_pairs.py`) | `weight_table.csv` |
| `weight_table_pairs.py` | kvalita proti bajtům; větší síť s hrubou tabulkou proti menší síti s přesnými vahami | | `weight_table_pairs.csv` |
| `active_group.py` | jak malou skupinu neuronů stačí u jednoho tokenu spočítat, když ostatní dostanou uložené číslo; kdo skupinu vybírá: dokonalý výběr, tabulka podle tokenu, tabulka podle směrového vektoru, levný odhad ze směru, stejné neurony vždy | řádek „all computed“ je nezměněný model | `active_group.csv` |
| `r18_switches.cpp` | R18-A: kolik voleb se rastr skutečně učí a kolik příkladů k tomu potřebuje | `raster.csv`, `stress.csv`, `oracle.csv` po `bash core.sh` vycházejí na bajt stejně jako zveřejněné | `r18_switches.csv` |
| `edges_ctrl.py` | R07-B: smyčka z `r07/edges.py` a k ní triviální kontroly (hustý model oříznutý na největší váhy, L1) | všech 3 240 hodnot `r07/edges.csv` shodných | `edges_ctrl_summary.csv` |
| `report.py` | vytiskne tabulky z `results/` | | |

## Jak to zopakovat

Linux, Python 3.12+, NumPy, PyTorch (CPU stačí), pro `llm_raster.py` navíc `transformers`; g++ pro R18.
Data AG News jako v `r04/fetch.sh` (kontrolní součty hlídá Codexův `r11/data.py`).

```bash
R=adn/experiments                      # kořen repozitáře jako pracovní adresář, AG News v $DATA
mkdir work && cd work                  # r11/data.py si sem zapíše train.bin a test.bin
python ../$R/oponentura/r11_frontier.py ../$R/r09/lm.py $DATA ../$R/r11 frontier.csv
python ../$R/oponentura/deeper_table.py ../$R/r09/lm.py $DATA ../$R/r11 deeper_table.csv
python ../$R/oponentura/llm_raster.py   ../$R/r09/lm.py $DATA ../$R/r11 . 7000 distilgpt2 gpt2
python ../$R/oponentura/llm_raster.py   ../$R/r09/lm.py $DATA ../$R/r11 sub 2000 distilgpt2 gpt2 gpt2-medium gpt2-large
python ../$R/oponentura/llm_pairs.py pairs.csv sub
mkdir wt && python ../$R/oponentura/weight_table.py ../$R/r09/lm.py $DATA ../$R/r11 wt 1000 \
    distilgpt2:0,256,16,8,16c,8c gpt2:0,256,16,8,16c,8c gpt2-medium:16,16c,8c gpt2-large:16,16c,8c
python ../$R/oponentura/weight_table_pairs.py wt_pairs.csv wt sub
mkdir ag && python ../$R/oponentura/active_group.py ../$R/r09/lm.py $DATA ../$R/r11 ag 300 \
    distilgpt2:osTtDdR:5000 gpt2:osTtDdR:5000 gpt2-large:o:300:0.5,0.25,0.125
```

`llm_raster.py` stahuje veřejné váhy GPT-2 z Hugging Face (0,3 až 3,2 GB) a běží na procesoru: nejmenší model
zhruba tři minuty na 7 000 oken, největší desítky minut na 2 000 oken.

R18: ve zkopírovaném `r18/` spustit `bash core.sh`, potom
`g++ -std=c++17 -O3 r18_switches.cpp -o switches && ./switches`.

## Na co si dát pozor

- Časy v `ext.log` jsou zkreslené souběhem několika úloh na stejných jádrech. Platí jen BPB.
- Intervaly u směsí popisují jen výběr testovacích oken. Váhy sítí jsou jedny, rozptyl mezi tréninky v nich není.
- GPT-2 má vlastní slovník. Bity se proto počítají za celé okno 97 bajtů a dělí 96, takže první bajt, který
  bajtový rastr v R11 dostává zadarmo, jde k tíži jazykového modelu.
- 29,6 % testovacích oken R11 sdílí s některým trénovacím oknem doslovný úsek 32 bajtů nebo delší (agenturní
  zprávy se v AG News opakují). Proto je v tabulkách zvlášť sloupec `novel` pro okna bez takové shody.
