# ADN | Průběžný stav výzkumu po R07

**Pracovní pravidlo od R07.** Všechny větve zůstávají otevřené. Dřívější doporučení zúžit výběr mají historickou platnost. Nové běhy přidáváme po jednotlivých otázkách. Otevřená větev nemusí mít v každém kole nový trénink. Rozdíl do jednoho procentního bodu sám o sobě nestačí k vyřazení.

## Kde začít při pokračování

1. [Poslední experiment R07](r07/README.md) a [párové intervaly](r07/intervals.csv). Odlišit výkon před konsolidací, zlepšení během ní a konečnou přesnost.
2. [Rejstřík 44 konfigurací R05](r05/BRANCHES.md), [R06 včetně všech ramen](r06/summary.csv), [kontroly specialistů](r06/letter_summary.csv). V R07 zachovány také varianty bez adaptéru, malé, husté, sdílené, lokální, náhodné, s různým počtem směrů a s přepojováním podle četnosti nebo přínosu.
3. Pro další sérii založit vlastní složku, zachovat předchozí CSV. Zapsat předem primární dvojice, semena, dělení dat, délku tréninku a rozpočty. Dodatečné kontroly označit. Po běhu doplnit odkazy, stav hypotéz, výjimky a další krok v tomto souboru.

## Historie

| Kolo | Co uchovat |
|---|---|
| [R01](r01/README.md) | Opakovaně použitelný blok, tabulková kontrola a přístup ke stejným faktům. |
| [R02](r02/README.md) | Převod dočasných vazeb na trvalé, četnost a přínos. Jednorázový výběr je silná kontrola. |
| [R03](r03/README.md) | Výběr kandidátů při velkém počtu možných hran. Rozlišovat strukturovaná a rozptýlená data. |
| [R04](r04/README.md) | Společný trénink pěti úloh, přenos, měření po vyřazení nových spojů. |
| [R05](r05/README.md) | Postupné učení, konfliktní pravidla, opakování a oddělené výstupy pro známý kontext. |
| [R06](r06/README.md) | D a k, kontrola běžnou větví, samostatní specialisté a limity komprese. |
| [R07](r07/README.md) | Šířka a přepojování, stáří a četnost opakování, krátké a dlouhé uložení, automatická volba paměti. |

## Otevřený strom a ověřitelné otázky pro R08+

| ID | Větev a dosavadní zjištění | Další test |
|---|---|---|
| 01 | Směrování. U malého specialisty na písmena pomáhá proti konstantnímu výběru. | D 0, 4, 8, 16, 32, 64, k 1, 2, 4, kontrola stejně velkou GELU větví, šířky 32 až 448. Měřit obsazenost i funkční odlišnost. |
| 02 | Automatický růst a slučování směrů. Optimální poměr D k počtu vah není znám. | Dělit jen přetížené směry, slučovat podle podobnosti výstupů, srovnat se stejnou konečnou kapacitou od začátku. |
| 03 | Pevná, rostoucí, lokální a náhodná maska. | Křížit šířku, hustotu, počet relevantních vstupů a tréninkový čas. Přidat stejně drahou jednorázovou volbu masky. |
| 04 | Kandidáti na hranách a trvalé spoje. R07 testuje opakované nominace. | Přenést potvrzování do reziduální sítě. Měřit dobu přežití, užitek, návrat vzácných znalostí, odstranění nových spojů a cenu hledání. |
| 05 | Paměť podle stáří. Prospěšné je míšení více stáří. | Nezávisle měnit stáří, frekvenci, zapomínání, počty unikátních vzorků i délku konsolidace. Prověřit dlouhé proudy bez ID úlohy. |
| 06 | Nástěnka 1–3 cykly, rychlé váhy a potvrzované zápisy. | Společně při stejném počtu bajtů a čtení, měřit i TTL 4, 8, 16. Oddělit dočasný pracovní stav od externích faktů. |
| 07 | Výběr paměti podle čerstvé chyby. | Zopakovat na nezávislém proudu, volit zvlášť pro každý klíč, porovnat s jednou dobře vyladěnou strategií. |
| 08 | Opakovaný latentní výpočet. Počet opakování učení jej nenahrazuje. | 1, 2, 4, 8, 16, 32 průchodů, adaptivní zastavení, kontrola stejně drahou hlubší sítí, detekce cyklů. |
| 09 | Komprese specialistů. Velký poměr dvou modelů nevypovídá o minimální nutné velikosti. | Hledat nejmenší běžný model pro pevný práh kvality na nových datech. Započítat masky, slovník, RAM a veškeré moduly. |
| 10 | Jazykové rozhraní a latentní jádro zůstávají neověřené. | Porovnat totožné problémy jako strukturovaný vstup a volný text. Započítat obě jazyková rozhraní. Přidat malý autoregresivní Transformer. |
| 11 | Provoz na CPU, GPU, RAM, SSD. | Měřit latenci, propustnost, přesuny dat, špičku paměti a energii. Samotné nulové váhy výkon nezaručují. |
| 12 | Sdílené a oddělené hlavy, kompaktní slovník, specialisté a společný model. | Konfliktní pravidla s ID, bez ID a s chybným ID, stejný slovník a zdroje, porovnání na nejhorší úloze. |

## Jak číst důkazy

Nesčítat přesnosti z odlišných úloh, nenásobit poměry komprese. Rozlišit naměřenou shodu, jednostranné splnění cíle a nerozhodnutý výsledek. Vedle průměru uvádět dílčí propady. Před potvrzovacím testem uzamknout nová data. Znovupoužitá testovací sada je průzkumná. Tento záznam je aktualizovaný k R07, další aktualizace patří ke každému dokončenému kolu.
