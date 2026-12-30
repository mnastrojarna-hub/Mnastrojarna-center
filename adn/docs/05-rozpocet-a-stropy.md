# Co se dá pořídit za 100 000 Kč měsíčně

> Orientační přepočet rozpočtu na výkon, velikost modelu, paměť a kvalitu. Stav k 30. 12. 2026.
> Ceny a rychlosti se mění; před jakoukoli platbou je potřeba je ověřit u poskytovatele.
> Značky: [Z] ze zdroje, [P] můj přepočet, [O] můj odhad.

## 1. Rozpočet na hodiny výkonu

- Kurz ČNB 30. 12. 2026: 1 USD = 23,108 Kč. [Z] 100 000 Kč = **4 330 USD měsíčně**. [P]
- Pronájem jedné karty NVIDIA H100 na hodinu [Z, srovnávací weby, ne ceníky poskytovatelů]:
  - spolehlivý pronájem na vyžádání: 3,25–4,89 USD;
  - levné nabídky (tržiště, sdílené stroje, přerušitelné): 1,49–2,78 USD;
  - novější karta B200 (180 GB paměti): 6,11–8,99 USD.

| Způsob pronájmu | Hodin H100 za měsíc [P] | To je |
| --- | --- | --- |
| spolehlivý | 900–1 300 | 1–2 karty nepřetržitě |
| levný, přerušitelný | 1 500–2 900 | 2–4 karty nepřetržitě |

Dál počítám se dvěma body: **1 000 a 2 000 hodin měsíčně**.

## 2. Kolik tréninku to je

Kotva z praxe [Z, druhotné zdroje]: projekt nanochat natrénoval model s 1,9 mld. parametrů na
38 mld. tokenů asi za 33 hodin na osmi H100; menší model s 561 mil. parametrů asi za 4 hodiny na
stejném stroji.

Z toho pravidlo [P]: **tokenů za hodinu na jedné H100 ≈ 250 000 000 000 000 000 ÷ počet parametrů.**
Platí pro dobře vyladěný trénink; běžný výzkumný kód bývá 2–5× pomalejší (model LMLM s 382 mil.
parametrů potřeboval až 8 dnů na jedné H100).

| Velikost modelu | Tokenů za hodinu | Tokenů za měsíc (1 000–2 000 h) |
| --- | --- | --- |
| 100 mil. | 2,5 mld. | 2,5–5 bil. |
| 500 mil. | 500 mil. | 0,5–1 bil. |
| 1 mld. | 250 mil. | 250–500 mld. |
| 2 mld. | 125 mil. | 125–250 mld. |
| 5 mld. | 50 mil. | 50–100 mld. |

Kolik tokenů model potřebuje, se liší podle ambice [Z pro kotvy, P pro přepočet]:

| Úroveň tréninku | Tokenů na parametr | Největší model za měsíc |
| --- | --- | --- |
| minimum (nanochat) | 20 | 3,5–5 mld. parametrů |
| poctivě vytrénovaný (Huginn: 730 mil. na 336 mld. tokenů) | asi 460 | 0,7–1 mld. parametrů |
| špička mezi malými (Ouro: 1,4 mld. na 7,7 bil. tokenů) | asi 5 500 | 1,4 mld. by trvalo 22–43 měsíců rozpočtu |

**Shrnutí: měsíční rozpočet = jeden poctivě vytrénovaný model o 0,7–1 mld. parametrů.** Model se
100 mil. parametrů se vytrénuje za den až dva a zbude na desítky pokusů.

## 3. Paměť

| Kde | Kolik | Poznámka |
| --- | --- | --- |
| Soubor s vahami | 2 GB na 1 mld. parametrů (16 bitů na váhu) [P] | 100 mil. = 0,2 GB |
| Znalosti ve vahách | asi 2 bity na parametr [Z, Allen-Zhu a Li] | 1 mld. parametrů ≈ 250 MB čistých faktů; 100 mil. ≈ 25 MB |
| Paměť karty | 80 GB (H100), 180 GB (B200) [Z] | stačí na trénink modelů do několika miliard parametrů |
| Vnější databáze | prakticky bez stropu [O] | 1 TB disku stojí zlomek rozpočtu a je to asi 4 000× víc než fakta v modelu s 1 mld. parametrů |

To je autorův argument v číslech: znalosti patří do databáze, ne do vah.

## 4. Výkon při provozu [P, hrubě]

- Hodnotitel s 500 mil. parametrů, 1 000 tokenů podkladů, 20 průchodů smyčkou: asi 20 hypotéz za
  sekundu na jedné H100, tedy **řádově milion denně**. Tisíc ohodnocených hypotéz vyjde na
  jednotky korun.
- Velký otevřený jazykový model (desítky miliard parametrů) na jedné kartě: řádově sto tisíc
  krátkých návrhů denně.
- Člověk ověří jeden pokus týdně. Úzké hrdlo tedy není výroba návrhů, ale výběr: jeden z milionů.

## 5. Jak dobré to může být

| Co | Strop | Podklad |
| --- | --- | --- |
| Vlastní obecný jazykový model, 0,7–1 mld. parametrů | úroveň malých otevřených modelů: plynulý text, slabé uvažování; špičkovým modelům se neblíží | špičkové modely vznikají s rozpočtem o čtyři až pět řádů větším [O] |
| Malý model s databází | faktická přesnost modelu 10–25× většího | LMLM: 382 mil. ≈ 7 mld.; RETRO: 25× méně parametrů [Z] |
| Malý model se smyčkou | uvažování nad svou váhovou kategorii | Ouro: 1,4 mld. dorovná modely do 12 mld., ale na 7,7 bil. tokenů; sítě se 7 mil. parametrů porážejí velké modely na hlavolamech [Z] |
| Všech pět dílů v jednom modelu, úzká oblast | možná úroveň obecného modelu 10× většího | nikdo to nepostavil [O] |
| Hypotézy nové fyziky s úspěšností 70–80 % | nedá se koupit výkonem | žádný model žádné velikosti to neukázal; závisí na datech a na zkoušce [O] |

## 6. Rozumné rozdělení rozpočtu [O]

- **Vlastní jádro, 0,3–1 mld. parametrů:** smyčka, databáze, nástěnka, práce ve vlastní řeči
  vektorů. Jeden plný trénink zabere 2–4 týdny rozpočtu; zkoušky na 100 mil. parametrů den.
- **Překladatel a navrhovatel:** hotový otevřený jazykový model, pronajatý na hodiny podle
  potřeby. Netrénuje se, takže nevzniká závislost na placeném rozhraní.
- **Databáze:** disk v řádu terabajtu.
- Orientačně 70 % trénink, 20 % provoz jazykového modelu, 10 % úložiště a rezerva.

## 7. Zdokonalování

Model se nepřepisuje sám. Zlepšuje ho opakovaný cyklus: nová data (literatura, výsledky vlastních
pokusů) → dotrénování → zkouška na pevné sadě z minulosti → nasazení jen tehdy, když nová verze
porazí starou. Při těchto velikostech se jeden cyklus vejde do měsíčního rozpočtu.

## Zdroje

- Kurz: ČNB, kurzovní lístek 30. 12. 2026.
- Ceny karet: srovnávací přehledy z roku 2026 (computingforgeeks.com, aliteq.com, shattered.io,
  runpod.io). Přehledy si navzájem odporují až o desítky procent.
- nanochat: github.com/karpathy/nanochat a odvozené kopie; počty tokenů jsou z druhotných zdrojů.
- Huginn (arXiv:2610.23036), Ouro (arXiv:2510.25741), LMLM (arXiv:2505.15962), RETRO
  (arXiv:2112.04426), kapacita vah: Allen-Zhu a Li (arXiv:2404.05405).
