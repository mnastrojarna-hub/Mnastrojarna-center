# Vlna 27 – ukázkové modely, které něco ukážou (UK27-01 až UK27-06)

Zadání: `CAD-PLAN-VLNA-26.md`, kapitola 6.12b. Dřívější ukázky (příruba, hřídel, úhelník, madlo) vypadaly jako cvičení
prvního ročníku. Tady je popis nových, výpočty k postupovému nástroji, postup výroby a chyby CADu, na které se při
modelování přišlo. Všechna geometrie je vlastní, vymyšlená; normálie jen z knihovny MNCADu.

## 1. Co je v nabídce

| # | `ukázka …` | Model | Co předvádí |
| --- | --- | --- | --- |
| 1 | `nástroj` | Postupový nástroj, 16 kroků | velká sestava, podsestavy, vazby, pohyb zdvihu s pružinami, kolize, kusovník |
| 2 | `převodovka` | Dvoustupňová převodovka i = 9 | šikmé ozubení s korekcí, ložiska, dělená skříň, vazby ozubení, pohyb |
| 3 | `svařenec` | Ložiskový stojan | housenky svarů jako tělesa, obrábění po svaření, značky svarů na výkrese |
| 4 | `kryt` | Plechový kryt | ohyby, lemy, žaluzie, prolisy, průchodky, rozvin |
| 5 | `drážkovaná` | Výstupní hřídel převodovky | drážkování, pero, zápichy, závit, výkres s tolerancemi a drsností |
| 6 | `přechod` | Přechodový kus | šablonování |
| 7 | `čep` | Čep M20 | závit, stavy, rovnice |

Starší `příruba`, `hřídel`, `úhelník`, `madlo` příkaz dál otevře, v nabídce ani na úvodní stránce už nejsou.
Úvodní stránka na počítači: nástroj vedle nápovědy, pod nimi šest ukázek ve dvou plných řadách přes celou šířku. Když
jsou v pravém sloupci nedávné soubory, zůstávají všechny ukázky v levých dvou třetinách, taky bez mezery v řadě.
**Osmá ukázka** (složitý rozvin, zbytek UK27-04) se doplní položkou v `EXAMPLES` (`src/cad/defaults.ts`), generátorem
v `scripts/cad-ukazky/` a obrázkem. Mřížku je pak potřeba znovu vyrovnat, sedm menších buněk po třech nevyjde.

## 2. Postupový nástroj – výpočty

**Výlisek „Držák snímače“**, DC04, t = 1,5 mm (Rm ≈ 310 MPa, střižný odpor ≈ 250 MPa). Tažený kalíšek Ø14 pro snímač, dva
lemy se závitem M4, svislé rameno s bočním otvorem Ø6,5 a podlouhlou dírou, zahnutá patka, vyražené číslo a dva polohovací kolíky.

| Veličina | Výpočet | Hodnota |
| --- | --- | --- |
| Rozteč pásu | šířka dílu 24 v místě kalíšku + nosník a můstky | 46 mm |
| Šířka pásu | rozvinutá délka dílu 78,2 + okraje pro střih konců | 84 mm |
| Střižná vůle | 6 % t na stranu | 0,09 mm |
| Rozvin ohybu | K = 0,44, ri = 1,5: BA = π/2 · (1,5 + 0,44 · 1,5) | 3,39 mm |
| Přístřih kalíšku | plocha 892 mm² (se zaoblením příruby) → D0 | 44,2 mm ekv.; volný materiál uvolní výřez kroku 2 |
| Počet tahů | h/d = 0,52 v jednom tahu je nad mezí pro pás → 2 tahy | h1/d1 = 0,36; d2/d1 = 0,79 |
| Poloměry | rp 4 → 2,5; rd 3 → 2,5; kalibrace na 1,5 | 1. a 2. tah, krok 6 |
| Tažná vůle | 1,1 t | 1,65 mm na stranu |
| Předděrování lemu | objem lemu pro M4 tvářený, d0 | Ø2,0 |
| Závitník | zdvih v záběru 4,1 mm = 5,9 ot. × 0,7 | matka 59 : pastorek 11, vřeteno stoupání 20 mm |
| Boční střih | klín, zdvih šoupátka 9 mm na 15,6 mm zdvihu | 30° od svislice |
| Zvednutí pásu | kalíšek a ohyby musí vyjet z tažnic a ohybnic | 10 mm |
| Stírací deska | předstih před razníky | 22 mm |
| Zdvih ukázky | | 60 mm |

| Krok | Operace | Nástroj |
| --- | --- | --- |
| 1 | střih hledacího otvoru Ø6, drážky 10 × 4,5 a konců ramen (dřív než výřez, ať se dva střihy nepotkají v jednom zdvihu) | razník v pouzdru, tvarové razníky |
| 2 | výřez mezi díly (uvolnění materiálu pro tah) | tvarový razník, dělená střižnice; hledáček |
| 3 | volný krok: místo pro přidržovač a pevnost střižnice | – |
| 4 | 1. tah Ø18, hloubka 7 | tažník, tažnice, přidržovač, vyhazovač |
| 5 | 2. tah Ø14, hloubka 8 | totéž |
| 6 | kalibrace poloměrů na R1,5 | kalibrační razník |
| 7 | děrování dna Ø8 a předděrování 2× Ø2 | razníky v pouzdrech; hledáček |
| 8 | lemy pro závit | lemovací trny |
| 9 | tvářené závity 2× M4 | závitovací jednotka poháněná zdvihem |
| 10 | ražení čísla, 2 polohovací kolíky Ø4 polostřihem | raznice; hledáček |
| 11 | ohyb patky | ohybník + ohybnice; hledáček |
| 12 | předohyb ramene 45° | ohybník |
| 13 | ohyb ramene 90° | ohybník; hledáček |
| 14 | prázdný krok (místo pro klín a pevnost desek) | hledáček |
| 15 | boční děrování Ø6,5 klínem | šoupátko, klín s opěrou; hledáček |
| 16 | ustřižení, výlisek odchází po skluzu | ustřihovací razník |

Hledáček nemůže být v tažných krocích: pás tam středí kalíšek na tažníku.

## 3. Převodovka

| Stupeň | m | z | β | a | x1 / x2 | převod |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1,5 | 21 / 63 | 15° | 66 | 0,3677 / 0,1717 | 3 |
| 2 | 2 | 19 / 57 | 12° | 78 | 0,2718 / −0,1187 | 3 |

Korekce a zkrácení hlavy podle příkazu `soukolí` (DIN 3992). Ložiska 6204, 6205, 6207 v dělené skříni, víčka drží drážka
v dělicí rovině, utěsnění hřídelovými kroužky. Osy hřídelů leží v dělicí rovině.

## 4. Jak ukázky vznikají a jak je obnovit

Zdroj ukázek jsou skripty v `website/scripts/cad-ukazky/` (generují příkazy MNCADu), ne hotové soubory:

```
cd website
node scripts/cad-cli-build.mjs                      # CLI, kterým se modely staví
node scripts/cad-ukazky/vyrob.mjs                   # všechny, nebo názvem: vyrob.mjs prevodovka
node scripts/cad-start-thumbs.mjs                   # náhledy úvodní stránky, světlé i tmavé
```

`vyrob.mjs` spustí skript v CLI, uloží `.mncad` a zabalí ho se spočítanými sítěmi dílů do
`public/cad/ukazky/<název>.mnu` (formát `src/cad/w27ukazky/pack.ts`). Stránka soubor stáhne až po kliknutí a kreslí hned
z přibalených sítí; přesná geometrie se dopočítá, až když je potřeba. V balíčku npm soubory nejsou, příkaz `ukázka` si je
v CLI vezme ze složky vedle programu, jinak stáhne z webu. Díl změněný po otevření se počítá normálně: síť patří jen
k přesně stejnému obsahu dílu.

## 5. Chyby CADu nalezené při modelování

Opravené (testy `src/cad/w27ukazky/opravy.test.ts`):

1. Rotace kolem osy kolmé na rovinu skici prošla a dala „platné“ těleso s nulovým objemem. Teď srozumitelná chyba.
2. Plechová krabice: lem na zbylé hrany dna po prvních ohybech skončil chybou.
3. Závěsné oko DIN 580 z knihovny mělo špatný tvar.
4. Litina a pryž neměly třídu ani hustotu, mosaz CW5xx–CW7xx se vážila jako ocel.
5. Vazba na díl uvnitř podsestavy: plocha pravidlem a název s mezerami (`Ø30@"Vodicí pouzdro"`) se nepřečetly.
6. Značky svarů na výkrese měly odkazové čáry přes půl listu, které se křížily.
7. Dvě skupiny slepých děr proti sobě na jedné ose: druhá se hlásila jako „díra v geometrii nenalezena“.
8. Prázdný první řádek skriptu posunul čísla řádků v celém protokolu a kontrola díry četla slova sousedního řádku
   (falešné „zadaný průměr nahrazen“).
9. `vložit "Díl"` textem nepřevzalo barvu dílu (vložení z aplikace ano), sestava z příkazů byla celá šedá.
10. Kryté ložisko z knihovny nešlo uložit do STEP: po načtení mělo jiný objem (6204: 17 693 místo 15 612 mm³), natočené
    neprošlo přesnou kontrolou. Ložiska mají teď oběžné dráhy a kuličky s vůlí, soubor je věrný i v natočené sestavě.
11. Motor, který celý jede v záporných hodnotách vazby (plochy s opačnou normálou), hlásil falešný prostup dílů.
12. Pohybová studie velké sestavy hledala úvratě mezi kroky až 1 500 řešeními, u postupového nástroje 12 minut. Poloha
    všech dílů se teď bere z jednoho řešení a hledání má strop 4 s.
13. Kontrola kolizí celého nástroje na zatíženém počítači padala na nedostatek paměti jádra (4 GB). Stejný díl použitý
    v sestavě vícekrát (25 stejných šroubů) se stavěl 25× souběžně. Teď se staví jednou a výpočet navíc po nárůstu paměti
    udělá krátkou pauzu na úklid. Místo pádu trvá kontrola 220 s, na zatíženém počítači 425 s, špička 2,6 GB.
14. Šroub s okem z knihovny měl zkosení i na dosedací ploše límce: 6 vadných ploch ve STEP a falešná kolize s víkem.
15. Přesná kontrola platnosti počítala stejný díl znovu pro každý kus sestavy. Teď jednou.
16. Příkaz pro sestavu varoval „posun o 0 mm“, i když se nic neposunulo.
17. Protilehlé slepé díry na výkrese: kóta si vzala válec z druhé strany dílu.

Neopravené (větší zásah):

1. `díra … v x y z` s bodem uvnitř materiálu vždy odebere i vše nad bodem až k povrchu; kapsa zdola se musí zadat
   `směr 0 0 1`. Protokol na to neupozorní.
2. Sjednocení závitu šneku s válcem, který do něj zasahuje, dá špatný objem (CAD to ohlásí ⚠).
3. Patní válec ozubení shodný s válcem hřídele: po dalším řezu neplatné těleso (⚠). Obchází se `výstup zuby`.
4. Díra v plechovém dílu zadaná jako `díra` se v rozvinu vynechá (⚠), tvářené prvky jsou v rozvinu jen značkou.
5. Drážkování podle DIN 5480 má přibližný profil.
6. `svar … kolem` pokračuje i po hranách, které k obvodu nepatří.
7. Přepnutí na velký díl v sestavě nemá průběh.
8. Celý postupový nástroj jedním během překročí výchozí mez paměti CLI 2048 MB, je potřeba `--max-mem 6000`.
9. Výkres hřídele hlásí „vynecháno 5, 102, 204: nevešlo se čistě na list“, i když kontrola kót je úplná.
10. Kontrola listu sestavy vyžaduje výkres každého vyráběného dílu; ukázkové sestavy ho nemají, list je proto PRACOVNÍ.
11. Koule sjednocená s dvěma souosými kroužky v některých úhlech (šev koule přes řez): model platný, ale STEP má po načtení
    jiný objem. Kontrola exportu soubor zadrží, model je v pořádku. Obejít jde koulí z rotace.
12. Každý řádek `pohyb motor` přepočítá celou studii. Skript proto nejdřív nastaví 2 kroky a plný počet až na konci.
13. První otevření výkresu velké ukázky trvá dlouho: nástroj 251 s, převodovka 447 s na zatíženém stroji. Čeká se na
    přesná tělesa všech dílů (přibalené jsou jen sítě), samotné pohledy pak trvají 3,2 s a 1,2 s. Ukazatel celou dobu běží,
    ale hlásí jen „Počítám pohledy výkresu“ bez procent. Pomohlo by přibalit hotové pohledy listu nebo ukázat počet dílů.
14. V CLI se nástroj s výchozím limitem 300 s nestihne převést do STEP: `mncad run … --max-mem 6000 --timeout 900`.

## 6. Ověření

| | Postupový nástroj | Převodovka |
| --- | --- | --- |
| Druhů dílů / kusů | 102 / 294 | 33 / 53 |
| Hmotnost | 362,98 kg | 24,27 kg |
| Vazby | 20/20 | 5/5 |
| Pohyb | 5 motorů, 78 kroků, bez střetu | 1 motor |
| Kolize | skutečné 0, neurčené 0, šroub v závitu 110 | skutečné 0, neurčené 0, šroub v závitu 22 |
| STEP po zpětném načtení | 294 těles, objem 0,0000 %, věrná kopie | 53 těles, objem 0,0000 %, věrná kopie |
| Přesná kontrola těles | 294 bez vady | 33/33 druhů bez vady |

Kolize nástroje byly spočítané při otevření 0, 2, 4, 12, 16, 27 a 60 mm nad dolní úvratí, vždy 0 skutečných.
Mezi těmito polohami hlídá průběh zdvihu pohybová studie. Hřídel, svařenec (34 těles) a kryt: STEP věrný.

Listy sestav nemají překryvy a jejich vlastní kontrola projde. Výkresy jednotlivých vyráběných dílů (nástroj 82,
převodovka 22) v ukázkách nejsou, `výkres stav` je proto dál vyžaduje, list je PRACOVNÍ a PDF z příkazové řádky se bez nich nevydá.

**Otevření** (klik na úvodní stránce → první obraz, místní server, software kreslení bez grafické karty):

| Ukázka | Počítač | Telefon (rozměr 390 × 844) | Soubor |
| --- | --- | --- | --- |
| Postupový nástroj | 2,2 s | 2,4 s | 2,85 MB |
| Převodovka | 1,5 s | 1,3 s | 1,59 MB |

Ostatní soubory: kryt 0,15, hřídel 0,08, svařenec 0,05 MB; přechod a čep jsou v kódu. Web narostl o 4,6 MB, ty se
stáhnou až po kliknutí. Na síti se k času připočte stažení souboru.

**Otáčení** (stejné prostředí, procesor zatížený souběžnými úlohami; medián): nástroj počítač 532 ms, telefon 56 ms na
snímek; převodovka 188 ms a 71 ms. S grafickou kartou ani na skutečném telefonu měřeno nebylo.
