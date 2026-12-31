# R09 | Jazykový test ADN

**Praktická výhoda ani dvojnásobná komprese neprokázána.** Pro tento rozpočet bych další zvětšování ADN zastavil. Nejprve je potřeba ukázat, že obyčejný Transformer při delším učení na větším množství textu využije větší kapacitu.

[GitHub Actions – 12 tréninků](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52952419844) · [Úspěšný přepočet a kontrola četnostmi](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52956103862) · [Pravidla](PLAN.md) · [Metoda](METHODS.md) · [Záznamy](results.log) · [Souhrn](summary.csv) · [Páry](pairs.csv)

Všechny čtyři varianty postupně na stejném CPU AMD EPYC 7763, PyTorch 2.8 CPU, čtyři vlákna. Průměry tří semen. Zprávy AG News, predikce dalšího bajtu. Za jeden trénink model viděl 196 608 cílů. Nižší BPB je lepší.

| Model | Parametry | Test BPB | Trénink s | Okno 96 bajtů ms |
|---|---:|---:|---:|---:|
| Transformer |4 829 184|3,8668|60,48|10,37|
| ADN |4 955 232|3,8595|63,25|11,31|
| Transformer |10 357 504|3,9127|125,58|21,59|
| ADN dvakrát |4 955 232|3,9361|122,72|23,55|

![Tři běhy každé varianty](results.svg)

- ADN snížilo BPB proti menšímu Transformeru ve všech třech semenech o 0,32 %, 0,03 % a 0,22 %. Průměrná změna −0,19 %, orientační 95% interval −0,55 až +0,17 %. Hranice 1 % nesplněna. Má o 2,61 % více parametrů, průměrný trénink trval o 4,58 % déle a čas na okno byl o 9,09 % delší.
- Větší běžná síť měla o 1,19 % vyšší BPB než menší. Poměr velikostí 2,09× vůči ADN tedy neprokazuje jeho kompresní výhodu. Dvojitý průchod dal horší výsledek než jednoduchý a stál téměř dvojnásobek tréninkového času.
- Všechny tři pevné paměťové korekce zhoršily průměrnou BPB všech čtyř modelů. U ADN došlo s oběma korekcemi k růstu z 3,8595 na 4,1747. Klasifikační přínos R08 se zde nepřenesl.
- [Doplňková četnostní kontrola](ngram.csv) se stejnými okny vyšla na 2,5030 BPB. V tomto režimu stačí krátké lokální vzory k překonání všech čtyř sítí. Měřili jsme jen predikci textu při malém rozpočtu. Nejde o porovnání obecné inteligence ani o cenu produkčního provozu.
