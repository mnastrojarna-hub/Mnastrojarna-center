# ADN R03 – hledání nových spojů

Předpoklad z R02 jsme otestovali na sítích do 8 192 vstupů a 8 192 výstupů, tedy 67 108 864 možných dvojicích. Jde o výběr spojů podle korelace ze zpětné vazby. Počet dvojic neoznačuje velikost natrénovaného modelu.

## Metoda

V každém ze čtyř oborů jsou pro každý výstup relevantní dva vstupy se znaménkem ±1. Zpětná vazba je znaménko jejich celkového součtu. V uspořádaném oboru sdílí 32 sousedních výstupů skrytý blok 32 možných vstupů. V rozptýleném oboru vybírá každý výstup svůj blok nezávisle. Blokové hranice jsou známé, přiřazení a správné spoje skryté.

Na jednu instanci připadá 768 pozorování pro hledání a 256 oddělených pro test. Vstupy jsou nezávislé normální veličiny. Model v každém řádku vybere až 12 korelací nad prahem 0,17 a použije jejich znaménka. Všechny metody předpovídají podle stejného pravidla. Referenční násobení je po 256 řádcích, takže ani ono nepotřebuje celou čtvercovou matici najednou.

- [search.csv](search.csv) obsahuje 45 instancí, 6 metod na každé. Výběr podle jednoho pilotního řádku z 32 funguje u společných zdrojů. Pokud jeden ze čtyř oborů tuto strukturu postrádá, přesnost při šířce 8 192 klesá přibližně na 84 %. Dohledání nejistých řádků pomáhá, často však vyžaduje více práce než úplné hledání.
- [hybrid.csv](hybrid.csv) má 80 nových instancí po dvou metodách. Pro 16 dvojic výstupů se porovná vítězný vstupní blok po oborech. Při shodě ve více než 75 % dvojic se hledá v jednom bloku zvoleném pilotem, jinak ve všech vstupech oboru. Skutečné přiřazení se detektoru nepředává. Při testu šumu se v tréninku obrátí náhodných 10 % znamének, test zůstane čistý.
- [speed.csv](speed.csv) měří jednovláknový výběr v paměti na CPU Xeon 8573C. Pro každou variantu nový proces, první průchod pro zahřátí, pak medián pěti. Zahrnuje nalezení indexů a korelací, bez generování dat a predikce. Špička RSS zahrnuje inicializaci a generování.

## Výsledky při 8 192 výstupech

Přesnost bez šumu je průměr pěti semen. Sloupec práce počítá pouze skalární součiny včetně pilotů. Čas zahrnuje také přesuny dat a výběr maxim.

| Rozptýlené obory | Úplná metoda | Hybrid | Práce hybridu | Úplná metoda v ms | Hybrid v ms |
|---:|---:|---:|---:|---:|---:|
| 0 ze 4 | 99,74 % | 99,95 % | 5,08 % | 764,6 | 84,8 |
| 1 ze 4 | 99,71 % | 99,88 % | 28,91 % | 799,6 | 334,4 |
| 2 ze 4 | 99,74 % | 99,84 % | 52,73 % | – | – |
| 4 ze 4 | 99,73 % | 99,73 % | 100,39 % | 840,8 | 873,7 |

Při 10 % šumu dosáhl hybrid 95,06–95,24 %. Špička procesu při šířce 8 192 byla v obou metodách 306 792 KiB. Úsporu celkové paměti jsme nezměřili. Metoda stále obsahuje kvadratické operace. Uměle zarovnané bloky, známý počet příčin a jednotková síla spojů jsou silné předpoklady. Vliv omezeného hledání v běžné nelineární síti zkoumá [R04](../r04/README.md) jinou aproximací.

## Reprodukce

Linux, Python 3.12 a PyTorch 2.8 CPU. Každý skript spouštět zvlášť ze složky r03. Přepíše své CSV. Pořadí řádků a čas se mohou lišit.

```bash
python search.py
python hybrid.py
python speed.py
python check.py
```
