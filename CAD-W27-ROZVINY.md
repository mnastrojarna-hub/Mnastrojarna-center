# Vlna 27 – rozviny složitých tvarů pro klempíře (RZ27-01 až RZ27-07)

Zadání: `CAD-PLAN-VLNA-26.md`, kapitola 6.12a. Větev `claude/w27-rozviny`.

## Kde co je

| Soubor (`website/src/cad/w27rozvin/`) | Co dělá |
| --- | --- |
| `spec.ts` | tvary, rozměry, výchozí hodnoty a kontrola vstupu (`clean`) |
| `geom.ts` | pás přímek → rovina, stočitelná plocha mezi dvěma profily, úhly ohybů, obrys z úseček a oblouků, stáčení na zlomek (posuvník) |
| `shapes.ts` | výpočet všech jedenácti tvarů na neutrální ploše |
| `develop.ts` | rozvin pro dílnu: obrys s přídavky, čáry stáčení, tabule, zpětná kontrola `verify` |
| `solid.ts` | skutečné těleso s tloušťkou (OCCT) |
| `draft.ts` | rozvin jako 2D výkres; DXF, SVG a PDF 1:1 jdou stávajícími zapisovači z `cad/draft` |
| `source.ts`, `ext.ts`, `parse.ts`, `report.ts` | data prvku, zápis do registru prvků, příkazy `rozvin …`, výpis |
| `face-kernel.ts`, `face-flat.ts`, `mesh-flatten.ts` | rozvin ploch hotového modelu (RZ27-04) |
| `preview.ts` | data náhledu „stočit / rozvinout“ |

Rozhraní: `website/src/components/cad/w27rozvin/` (průvodce, velké okno, panel Rozvin plochy). Příkaz provádí
`website/src/cad/engine/ops/develop.ts`. Zkouška klikáním: `website/e2e/cad-w27-rozvin.e2e.cjs` (PC i telefon).

## Rozhodnutí

- Jeden prvek historie `sheet.shape` s plochými daty. Těleso i rozvin vznikají z týchž dat, takže se nemohou rozejít.
- Přímky mezi dvěma profily se volí jako u konvexního obalu (tečny obou konců leží v jedné rovině). Pás je proto skutečně
  stočitelný a rozvine se bez natažení. Profil se zářezem se odmítne s hláškou.
- Válec a kužel se počítají vzorcem, ostatní přesné tvary hustou triangulací (1440 přímek po obvodu).
- Přechod drží stálou tloušťku: vnitřní rohy jsou ostré, vnější zaoblené poloměrem t.
- Otvor pro odbočku i odbočka se počítají na neutrální ploše obou trubek, svařované hrany jsou proto stejně dlouhé.
- Koule a hladká váza: těleso v modelu je zadaný hladký tvar, rozvin je pro dílky nebo pásy. Největší odchylka složeného tvaru
  se vypíše vždy, i na výkresu a v PDF.
- Kruhový přístřih je z rovnosti ploch při stejné tloušťce; ztenčení plechu ani odpružení se nepočítá.
- Pohled na rozvin je z vnější strany tvaru, plech se ohýbá směrem od pozorovatele.
- Šev je v 3D zavřený (těleso je celistvé). Přídavky na šev jsou jen v rozvinu.
- Rozvin plochy modelu: „přesně“ smí hlásit jen rovina, válec a kužel. Ostatní plochy jdou přes síť (LSCM jako start, pak
  nejmenší natažení) a mají vypsané natažení a stlačení v %. Pod 0,15 % se plocha označí jako stočitelná.
- U spojených a obecných ploch se neutrální osa bere ve středu tloušťky (K = 0,5) a program to napíše.
- Výstupy z oken posílají stejné příkazy jako konzole; chyby se tak hlásí stávající cestou.
- `cad/draft/layout/plot.ts`: tolerance shody bodů 1e-6 mm (dřív 1e-12). Zavřená křivka s oblouky jinak dostala falešnou spojnici.

## Omezení

- Přechod počítá jen s vypuklými profily.
- Přesný rozvin přechodů, kolena a odbočky je rozvin ideálního tvaru; skutečné tloušťkové kolize u ostrého styku segmentů
  (ubroušení hran) si řeší dílna.
- Kruhový přístřih a zploštění obecné plochy nejsou simulace tváření.
