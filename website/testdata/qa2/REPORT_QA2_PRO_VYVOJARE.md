# M nástrojárna CAD — doplňující report QA2

29. 11. 2026 · testování ovládáním prohlížeče myší a klávesnicí

**Tento report zachycuje další dokončené scénáře. Není potvrzením 100% pokrytí aplikace.** Inventář nyní obsahuje 253 řádků hlavních funkcí a podfunkcí; velká část zůstává netestovaná. Počet řádků není počet úspěšných testů. Starší doložené scénáře QA1 jsou vedeny zvlášť a nebyly cíleně opakovány.

## Podmínky a metoda

CAD modely vznikaly výhradně přes viditelné ovládání. Nebyl použit skriptovací modelář, konzole ani interní API. Čísla byla zadávána jako běžné konstrukční parametry; výběry vrcholů, hran a ploch probíhaly klikáním. Příprava tohoto reportu a evidence souborů je oddělená od CAD modelování.

Prohlížeč hlásí nedostupné WebGL a používá softwarové zobrazení. Je proto nutné oddělit chybu jádra, nedostatek UI a funkce neověřitelné v tomto prostředí. Perspektiva, některé referenční vizualizace, katalogový 3D náhled a analýzy povrchů vyžadují samostatný retest v plném rendereru. Nastavení zabezpečení nebylo oslabováno.

## Nálezy pro vývojáře

| ID | Závažnost | Reprodukce a skutečný výsledek | Očekávání / úprava |
|---|---|---|---|
| QA2-01 | Vysoká | Kvádr 60×40×20 → pomocná rovina na horní ploše kolem hrany 30° → skica Ø12 → šikmé odebrání k dolní ploše s odsazením5. Změna výšky kvádru na30 posune pomocnou rovinu, ale navazující skica/odebrání zůstane níže. | Zachovat asociativní vazbu skici na rovinu. Pokud jde o statickou kopii, sdělit to jasně při založení. |
| QA2-02 | Vysoká | Šnekové kolo m2,z30,q10: levé dvouchodé i pravé jednochodé. Rychle platné, přesně neplatné90/242ploch. | Opravit generátor a sjednotit informaci o validitě; nezaměňovat rychlou kontrolu za ověření pro export. |
| QA2-03 | Vysoká | KružniceXZ střed(30,0),Ø16 → plošná rotace360°. Uzavřít do tělesa odmítne: „Jedna plocha objem neuzavírá“. | Podporovat jedinou uzavřenou periodickou plochu. Samotný počet ploch nerozhoduje o uzavřenosti. |
| QA2-04 | Vysoká | Stejný plný anuloid: zesílení2mm po normále i0,5mm proti normále selže. Změna pouze rotace360→180° způsobí, že zesílení0,5mm funguje. | Opravit zpracování uzavřených ploch; vývojář má k dispozici vadný i funkční případ. |
| QA2-05 | Střední | Osa plošné rotace „Průsečnice dvou rovin“ nabídne jen výběr ploch tělesa. ZákladníXZ ve stromu nelze při výběru zvolit; bez tělesa hlásí, že odkaz na plochu vyžaduje těleso. | Zpřístupnit základní a pomocné roviny přímo jako reference. Průsečnice skutečných stěn tímto testem nebyla ověřena. |
| QA2-06 | Střední | Katalog ozubení při vytvoření nabízí polohuXYZ a šest osových směrů. Teprve editace prvku zpřístupní referenční bod a směr od hran/bodů/ploch. | Sjednotit vytvoření a editaci. Uživatel nemá nejdřív vytvořit provizorní kolo, aby ho mohl umístit kliknutím. |
| QA2-07 | Střední | Záporná délka úsečky−5 se bez varování přepíše na0,001. | Vstup odmítnout nebo vysvětlit změnu hodnoty. Tiché nahrazení rozměru je nebezpečné pro konstrukční záměr. |
| QA2-08 | Střední / ověření zbývá | Obdélník30×20: panel ponecháR15, náhled odpovídá omezení naR10. | Prověřit BRep a zabránit rozporu formulář–geometrie. Zatím pouze podezření, nikoli potvrzený nesprávný výrobní model. |
| QA2-09 | Nízká | Dokončení skici určené pro plošnou rotaci automaticky spustí objemové vysunutí; uživatel musí Storno a až potom zvolit plochy. | Respektovat kontext nebo nabídnout další operaci bez automatického zakládání nevhodného prvku. |
| QA2-10 | Střední | Při změně strany ořezu a Redo se pohledHorní změní naIzometrii. | Zachovat kameru, aby uživatel mohl porovnat změnu geometrie ze stejného pohledu. |
| QA2-11 | Omezení prostředí | Průniková křivkaXY vznikne bez chyby, ale v softwarovém náhledu nebyla samostatně vizuálně potvrzena. | Retest s plným rendererem; nevykazovat jako kompletně ověřenou funkci. |

U skici bylo také pozorováno znepřístupnění Redo po následném výběru úsečky. Příčinu je nutné cíleně reprodukovat; v plošném scénáři samotné Undo/Redo fungovalo.

## Co prokazatelně fungovalo

| Scénář | Ověřený výsledek | Omezení závěru |
|---|---|---|
| Rovina třemi body | Počátek a dva vrcholy vybrány klikem; kolineární vstup odmítnut, oprava obnoví výsledek | Ostatní definice rovin nejsou tímto pokryty |
| Rovinná reference pod úhlem | Horní plocha a hrana klikem, úhel30° | Následná asociativita selhala dleQA2-01 |
| Šikmé odebrání k vrcholu | Výběr koncového vrcholu klikem, vznik odebrání | Přesná kontrola provedena až pro následnou variantu |
| Odsazeně od plochy | Spodní stěna klikem, zbytková vzdálenost5mm změřena vGUI mezi plochami; přesně platné8ploch | Změnová návaznost vizQA2-01 |
| Řetězové08B,z19,3řady | Přesně platné350ploch; čtyři řady správně odmítnuty; Storno obnoví model | Další řetězové normy a konstrukční volby zbývají |
| Šest profilů řemenice | T5,T10,HTD3M,5M,8M,14M: přesně platná geometrie | Nejde o ověření výrobní přesnosti drážek |
| Levý dvouchodý šnek | m2,q10,čepyØ12×10; přesně platné20ploch | Ostatní kombinace zbývají |
| Hypoidní pastorek a kolo | z11/41: přesně platné266 a986ploch | Aplikace uvádí přibližné boky; není potvrzena konjugace či výrobitelnost |
| Kuželové přímé a levé spirální35° | m2,z20/20,Σ90°; obě varianty přesně platné482ploch | Spirální boky jsou deklarovaná aproximace |
| Anuloidní plocha | R30,r8,360°; obálka76×76×16 | Uzavření a zesílení selhává |
| Půlanuloid se stěnou0,5 | 180°,proti normále; přesně platné4plochy, objem2295mm³ | Neprokazuje funkčnost uzavřeného anuloidu |
| STEP půlanuloidu | ExportGUI; aplikace soubor znovu načetla:1těleso,rozdíl objemu0,0000%,obálky0mm | Kontrola stejným jádrem, nikoli nezávislým CAD |
| OřezYZ před zesílením | Obě strany čtvrtanuloidu38×38×16,4přesněplatnéplochy | Další referenční způsoby ořezu zbývají |
| Historie | Dvojí Posunout výš opraví pořadí ořez→zesílení. Undo/Redo změny strany obnoví příslušné revize | Kamera se přepne vizQA2-10 |
| Prázdný průnik | Odsazení roviny100: správně „Rovina model neprotíná“; návrat0 odstraní chybu | Vizuální křivky nepotvrzeny |

## Výrobní přesnost není totéž co platný BRep

U hypoidního, spirálního kuželového a některých dalších katalogových profilů sama aplikace uvádí aproximaci. Prostorově platný export ještě neprokazuje správný záběr ozubení, výrobní profil nebo soulad se všemi požadavky normy. Report proto tato kola neoznačuje za ověřené výrobní podklady.

## Další práce z otevřeného checklistu

Prioritou zůstávají neotestované varianty referenčních rovin a bodů, průsečnice skutečných rovinných stěn, další ukončení a směry vysunutí, offset/trim/sweep/loft ploch, návaznostiG1/G2, zbývající typy ozubení a jejich konstrukční volby. Potom návazné sestavy, výrobní výkresy, kusovníky a exporty. Každá varianta musí mít skutečný scénář a výsledek; otevření dialogu není průchod testem.

Dlouhodobé zadání původního válce1:1, kompletní srovnání všech kót a úplný komplexní demonstrační celek tímto reportem nejsou prohlášeny za dokončené. Tento blok má ověřené samostatné modely a reprodukce chyb.

## Soubory

CHECKLIST.csv je pracovní matice, DENIK.md obsahuje chronologické parametry a revize, PLAN_A_NAVAZANI.md zachovává další kroky. Nativní projekty umožňují přímou reprodukci přes GUI. Vadné projekty jsou záměrně ponechány jako důkaz, nikoli jako výrobní výstup.
