# ADN-R · Karta výzkumu

**Na krátkých zprávách pomohla paměť předpovídat text. Úsporu provozních nákladů ani obecnou kompresi modelu jsme neprokázali.** [Výsledky R19, krok 0](r19/README.md) · [Plán](r19/PLAN.md) · [Historie](RESEARCH.md) · [Oponentura](https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/8ddab2980a205bed2ae44fb4af79b0637885012c/adn/docs/12-oponentura-adn-r-r01-r18.md)

## Cíl a mechanismy

Cílem je vyřídit stejně kvalitní úlohu levněji, včetně času, paměti a nákladů na stroj. Původní návrh popisuje adresovatelné buňky, jejichž společná aktivace spouští další pravidla. Má tři díly.

| Díl | Návrh | Co se skutečně měřilo |
|---|---|---|
| A · paměť zkušeností | Známý případ se vyřídí načtením výsledku. | Bajtová tabulka R10–R11 a tokenová tabulka oponenta odhadují pravděpodobnost následníka. |
| B · obecná pravidla | Jedno naučené pravidlo pokrývá mnoho nových kombinací. | Ručně omezené symbolické úlohy. Obecný přenos pravidel na jazyk zůstává otevřený. |
| C · výpočet | Jádro řeší neznámé případy a užitečný výsledek lze znovu použít. | V kroku 0 se dvě předpovědi míchají. Jádro se vyhodnotí pro všechny cíle. Vynechání výpočtu a průběžný zápis se netestovaly. |

Pro společnou architekturu A+B+C zůstává otevřený původní test proti Transformeru, původní ADN a pevným pravidlům. Cíl 10× méně operací při srovnatelné kvalitě vyžaduje měřit i latenci a cenu paměti. Ztráta při predikci textu sama nedokazuje schopnost odpovídat na otázky.

Na 1 397 krátkých oknech vyhrál model se 124 miliony parametrů a tabulkou proti modelu se 774 miliony bez tabulky o 1,99 % BPB. [Po zpřísnění filtru](r19/results/overlap.csv) na 24 bajtů výhoda vůči většímu jádru zmizela. Ve srovnání se sebou samým menší model i pak získal 6,80 %.

## Aktivní otázka

Stačí s tokenovou tabulkou nejméně 4× menší předtrénované jádro na dvou doménách delšího textu? Musí obstát i kontrola s doučením na stejných datech. [Rozhodovací pravidlo](r19/PLAN.md) vyžaduje alespoň polovinu původního přínosu proti doučenému malému jádru. Reprodukce na známých oknech slouží ke kontrole nástroje. Dlouhé dokumenty se zatím nevyhodnotily.

## Ostatní směry

Uchováváme předchozí výsledky i kód. Tyto otázky teď nemění hlavní test.

| Pozorování | Co by odůvodnilo samostatný návrat |
|---|---|
| [R09](r09/README.md) neprokázal kompresi směrováním. | Párová kontrola s předtrénovaným základem při stejném rozpočtu. |
| [R10](r10/README.md) zisk 0,81 % pod hranicí 1 %. | Pravidlo zobecňující na oddělené rodiny příkladů. |
| [R12–R14](r14/README.md) celá sestava zlepšila BPB proti hlubší tabulce o 1,74 % při podobném objemu. | Přímé měření latence obou implementací, oddělená kontrola kopírování a směrování při stejných datech. |
| [R15](r15/README.md) a [R16](r16/README.md) na náhodných klíčích vede přesná tabulka. | Růst či mazání testovat až při omezené kapacitě s měřením přenosu a zapomínání. |
| [R17](r17/README.md) oddělil chybu čteče od výběru odstavců. | Stejný čteč a stejný počet vstupních tokenů pro všechny varianty. |
| [R18](r18/README.md) v úloze pohybu volí 12 operací pro slovesa a jeden režim historie, ruční simulátor také řeší všech 6 000 otázek. | Zobecnění bez ručního překladu vět a bez vestavěného řešení dané úlohy. |

## Záznam dalšího kola

Přečíst kartu, uložit jednu otázku a práh před testem. Nový nápad nejprve zapsat s jednoduchou kontrolou. Zachovat předešlé tabulky. Zvlášť reportovat nový text, doslovné překryvy a náklady. První větu verdiktu přenést z README do zprávy. Poté aktualizovat kartu a historii. Nápady na vynechání jádra, mezipaměť celých odpovědí a změny topologie čekají na vlastní měření.