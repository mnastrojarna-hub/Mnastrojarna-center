# R19 · Krok 0 · Reprodukce oponentury

**Na krátkých zprávách pomohla paměť předpovídat text. Úsporu provozních nákladů ani obecnou kompresi modelu jsme neprokázali.**

Přepočítali jsme [kapitolu 8 oponentury](https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/8ddab2980a205bed2ae44fb4af79b0637885012c/adn/docs/12-oponentura-adn-r-r01-r18.md) na místním CPU z původních dat a vah. Použili jsme stejné skripty a porovnali je s publikovanými CSV. [Kontrola shody](results/match.csv) zahrnuje hlavičky, názvy, prázdná pole, váhy i intervaly. Shoda znamená stejné hodnoty po zaokrouhlení v původním skriptu. Tento běh opakuje známý test. [Potvrzovací pokus na dlouhých dokumentech](PLAN.md) dosud neproběhl.

## Co měříme

Model předpovídá další token, když zná předchozí text. Hodnota BPB vyjadřuje ztrátu v bitech přepočtenou na bajt. Nižší hodnota je lepší. Pokles o 13 % neznamená o 13 % více správných odpovědí.

Použili jsme 110 000 trénovacích oken AG News po 97 bajtech (10,67 MB), 590 pro volbu vah a 7 000 pro vyhodnocení. Větší jádra se měří jen na prvních 2 000 oknech téhož testu. Výsledky obou velikostí vzorku se tedy nesčítají.

Bajtová tabulka R11 využívá až pět předchozích bajtů. Tokenová tabulka oponenta využívá až tři předchozí tokeny GPT‑2. Směs má tvar `p = w × p(jádro) + (1 − w) × p(tabulka)`. Čtyři váhy pro délky známého kontextu vybírá skript na 590 oknech po krocích 0,025. Všechny výsledné váhy jádra jsou kladné. Pro každý hodnocený token je potřeba výstup sítě. Tato implementace žádný výpočet jádra nepřeskakuje a během testu se dál neučí.

## 1 · Co udělá přístup ke zkušenostem

| Celé okno | 7 000 všech | 4 928 bez shody 32 bajtů |
|---|---:|---:|
| Bajtová tabulka R11 | 1,8253 | 1,9237 |
| Tokenová tabulka samotná | 1,7291 | 1,9254 |
| DistilGPT‑2, 82 mil. | 1,7947 | 1,8008 |
| DistilGPT‑2 s tabulkou | **1,4446** | **1,5608** |
| GPT‑2, 124 mil. | 1,7507 | 1,7574 |
| GPT‑2 s tabulkou | **1,4172** | **1,5278** |

[Tabulka 7 000](results/llm_raster_7000.csv) · [Podíl každé skupiny na zisku](results/contributions.csv)

U nejmenšího jádra je pokles BPB 19,51 % celkově a 13,33 % bez shody. Na 2 072 oknech se shodou připadá přibližně 51,7 % všech ušetřených bitů. U jádra se 124 miliony parametrů je příslušný podíl 51,5 %. Rozdělení tedy mění velikost pozorovaného přínosu. I samotná tokenová tabulka v celkovém průměru porazila obě menší samostatná jádra. Na oknech bez shody za oběma zaostala.

„Bez shody“ znamená absenci společného souvislého úseku 32 bajtů s libovolným trénovacím oknem tabulky. Nezaručuje jiné téma, jinou událost ani nepřítomnost zprávy v předtréninku GPT‑2. Okno se shodou může obsahovat pouze krátký společný úsek.

Pro reprodukci dodržujeme původní normalizaci. Skript u tokenových modelů sčítá ztrátu za 97 bajtů včetně začátku a dělí ji 96. Bajtové tabulce dá první bajt jako kontext a hodnotí zbylých 96. Uvnitř dvojic se stejnou tokenizací je konvence stejná. Absolutní čísla mezi oběma typy tabulek je třeba číst s touto výhradou.

## 2 · Co znamená násobek velikosti

Tady se počítá pouze posledních 65 bajtů z okna po 32 bajtech kontextu. U tokenu přes hranici se bity rozdělí rovnoměrně na jeho bajty. Jde o výpočet z předem tokenizovaného textu. Ve sloupcích je 1 397 z 2 000 oken bez shody 32 bajtů.

| Jádro | Samotné | Se stejnou tokenovou tabulkou |
|---|---:|---:|
| DistilGPT‑2, 82 mil. | 1,5535 | 1,3775 |
| GPT‑2, 124 mil. | 1,4775 | 1,3281 |
| GPT‑2 Medium, 355 mil. | 1,3903 | 1,2665 |
| GPT‑2 Large, 774 mil. | 1,3551 | 1,2375 |

[Tabulka 2 000](results/llm_raster_2000.csv) · [Původní dvojice](results/llm_pairs.csv) · [Další párové rozdíly ze stejných predikcí](results/contrasts.csv)

Jádro se 124 miliony parametrů a tabulkou poráží 6,22× větší jádro bez tabulky o 1,99 % BPB. Přibližný 95% interval rozdílu je −3,03 až −0,95 %. Pokud tabulku dostanou oba modely, má menší jádro o **7,33 % vyšší BPB** (interval +6,98 až +7,68 %). Výsledek proto dokládá výhodu přístupu k doménovým datům pro danou dvojici. Chybí kontrola, která stejná data využije k doučení bez tabulky.

U dvojice 82 mil. s tabulkou proti 355 mil. bez ní vychází −0,92 % s intervalem od −1,96 do +0,13 %. Bez předem zvolené meze nelze z průchodu intervalu nulou usoudit na rovnocennost. Proti 774 mil. bez tabulky je 82 mil. s tabulkou horší o 1,65 %. Z těchto párů neplyne obecně použitelný koeficient komprese.

Intervaly používají stejně jako oponent párovou normální aproximaci po oknech s pevným jmenovatelem, bez korekce na výběr dvojic. Podobné zprávy mohou být závislé. Vyhodnocení je průzkumné.

### Kolik záleží na definici nového textu

Pro **stejné predikce** jsme dodatečně změnili pouze délku shodného úseku, při které okno vyřadíme. Nižší hranice je přísnější. Bez nového učení nebo přeladění vah sledujeme původní dvojici 124 a 774 mil. parametrů. Záporné číslo znamená výhodu menšího jádra s tabulkou.

| Vyřadit při shodě od | Zbývá oken | Proti 124 mil. bez tabulky | Proti 774 mil. bez tabulky | Přibližný 95% interval posledního rozdílu |
|---|---:|---:|---:|---:|
| 16 bajtů | 80 | −3,99 % | +4,73 % | +1,29 až +8,16 % |
| 24 bajtů | 814 | −6,80 % | +1,07 % | −0,17 až +2,30 % |
| **32 bajtů podle oponenta** | **1 397** | **−10,11 %** | **−1,99 %** | **−3,03 až −0,95 %** |
| 48 bajtů | 1 784 | −14,07 % | −5,97 % | −7,03 až −4,91 % |
| 64 bajtů | 1 898 | −15,85 % | −7,90 % | −9,01 až −6,78 % |

[Celá citlivost včetně kontroly 8 bajtů](results/overlap.csv). U hranice 8 bajtů nezbylo žádné okno. Samostatný výpočet našel při hranici 32 bajtů přesně stejná okna jako skript oponenta.

**Paměť malému jádru v průměru pomáhá ve všech neprázdných výběrech. Závěr o překonání 6,22× většího jádra je však citlivý na definici novosti.** Při hranici 24 bajtů už interval rozdílu obsahuje nulu. U 16 bajtů zbývá jen 80 oken. Filtr mění i obtížnost a složení vzorku, takže toto srovnání nedokazuje příčinu změny a žádná z dodatečných hranic nenahrazuje předem zvolenou metriku. Do dlouhého testu proto navrhujeme vedle pevného hlavního filtru i povinnou zprávu o citlivosti.

## 3 · Co by se muselo vejít na server

Poměr 774 030 080 ku 124 439 808 se týká počtu parametrů jader. Zveřejněných 47,5 MB je odhad při 12 bajtech na uloženou dvojici. Skript tím neměří skutečnou RAM indexu, tabulky, vah, aktivací ani mezipaměti. Neporovnává odezvu, spotřebu proudu ani počet potřebných strojů. Vstupy zpracovává v dávkách s předem známým pokračováním. Čas této reprodukce by byl zavádějící jako údaj o rychlosti generování.

Pro rozhodnutí o serverech je třeba zjistit, který nejlevnější stroj splní stejný požadavek na správnost, odezvu a počet vyřízených požadavků. Z tohoto testu nelze odvodit měsíční úsporu ani ekvivalent schopností velkého jazykového modelu.

## 4 · Oprava srovnání s R14

[Zdroj R14](../r14/bench.cpp) měří 64 pozic, bajty 33–96. V [kontrole oponenta](https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/8ddab2980a205bed2ae44fb4af79b0637885012c/adn/experiments/oponentura/deeper_table.py) je to 65 pozic, bajty 33–97. Proto jsme obě jednoduché tabulky přepočítali na 448 000 pozicích R14 a složitou sestavu i časy převzali z [původního měření](../r14/summary.csv).

| Varianta | Velikost v MB | BPB na 64 pozicích | Čas celé generace v R14 |
|---|---:|---:|---:|
| Micro 8, pět bajtů kontextu | 8,412 | 1,768217 | 0,07796 s |
| Šest bajtů kontextu, mez 16 | 10,673 | 1,745642 | neměřeno |
| Celá sestava R14 | 10,872 | 1,715210 | 0,52527 s |

[Přepočet](results/aligned.csv) reprodukuje Micro 8 s odchylkou 0,000000003 BPB. Celá sestava snížila BPB proti hlubší tabulce o **1,74 %** při přibližně o 1,86 % větší velikosti. Časový poměr **6,74×** patří ke srovnání s Micro 8, kde je pokles BPB **3,00 %**. Proti hlubší tabulce nemáme změřený časový poměr.

## Reprodukce

Základem je kód z [R18 a starších kol](https://github.com/mnastrojarna-hub/Mnastrojarna-center/tree/388d87ebf13c3cdbf6f8e394c0d9e221222fe955/adn/experiments) a z [větve oponenta](https://github.com/mnastrojarna-hub/Mnastrojarna-center/tree/8ddab2980a205bed2ae44fb4af79b0637885012c/adn/experiments/oponentura). [Kontrolní součty](inputs.sha256) zahrnují vstupy, skripty a modelové váhy. Vstupní skripty jsou uloženy s jedním koncovým odřádkováním. Do repozitáře se nepřidávají váhy ani texty zpráv.

Použité prostředí bylo Linux x86‑64, Python 3.12.16, CPU, čtyři vlákna PyTorch na proces. V čistém prostředí klonu s oběma revizemi lze zopakovat tyto kroky.

```bash
git fetch origin claude/eloquent-cori-12bo6d
python -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu
python -m pip install numpy==2.3.5 transformers==4.56.2 tokenizers==0.22.2 safetensors==0.8.0 huggingface-hub==0.36.2
bash adn/experiments/r19/reproduce.sh
```

[Spouštěcí skript](reproduce.sh) stahuje AG News, konfigurace a přibližně 5,7 GB vah, ověřuje součty, pak počítá lokálně. Pro úsporu paměti řadí oba rozsahy za sebe. Zde se počítaly současně v oddělených pracovních složkách, s identickými vstupními binárními soubory. [Porovnání CSV](verify.py) skončí chybou při odlišnosti byť jediného pole. [Kontrola překryvu](overlap.py) a [sjednocení R14](align.py) jsou označené doplňkové přepočty. Protokol R19 se zatím nevztahuje na žádný nový test.
