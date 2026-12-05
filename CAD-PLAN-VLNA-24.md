# CAD – vlna 24: plán (jen plán, nic z toho ještě není opraveno)

Založeno 28. 11. 2026. Tento soubor je **pracovní zadání pro další kolo** (po obnovení limitu). Kdo podle něj pracuje, čte ho celý
a postupuje po balících v kapitole 7. Předchozí rozdělaná práce (vlna 22 kolo 7b, vlna 23 kolo 5) je v `PREDANI-CAD.md`,
kapitola „Průběžný stav“ – ta se dokončuje **před** balíky této vlny, pokud není řečeno jinak.

Obsah: 1. zadání majitele · 2. závazný výklad (pravidla R8–R22) · 3. co už v kódu je · 4. nálezy z reportů ·
5. vlastní pozorování výstupního výkresu · 6. zásady ovládání (UX) · 7. balíky práce · 8. pořadí · 9. co je potřeba od majitele ·
10. příjem dalších reportů (šest: GUI-A, GUI-B, QA-1, čelisti R2, QA-2, QA-3) · 13. kolo oprav 1 · **11. nová funkce: živý sdílený odkaz (společná práce v reálném čase)** · 12. přepočet výkresu po změně modelu.

---

## 1. Zadání majitele (28. 11. 2026, doslova zkráceno jen o výplň)

> Když někdo kótuje, jakýkoliv agent, který použije nástroj na CAD, musí vždy dokótovat celý. Když dělá výkres, musí vždy všechno
> dokótovat. A každý rozměr musí dle technických značek správně zatolerovat. Buď to bude volný rozměr a budou tam všeobecné
> tolerance netolerovaných rozměrů (ISO 2768…), a zbytek bude dotolerovaný; stejně tak tam budou obecné tolerance geometrie,
> povrchu, úhlů či pozic děr. Obecně to tam musí být. Za druhé by měl mít tendenci používat standardní uložení (H, f, g a podobně).
> Stejně tak tolerance závitů. Nikdy nesmí být jakýkoliv díl nedokótovaný. Vždy tam musí být 100 % kót.
>
> Pokud jakýkoliv agent bude překreslovat výkres – z fotky, z modelu nebo odkudkoliv – musí vždy provést kontrolu: udělá kontrolní
> výkres, zakótuje přesně to, co je na původním výkresu, a poté kontroluje otrocky kótu po kótě, originál versus nová, a tím ověří
> geometrii. Je to jediný způsob, jak ověřit geometrii. Včetně všech odrážek, textů, povrchových a tepelných úprav. To samé kusovník
> v sestavách. U každého dílu kótu po kótě 1 : 1 na kontrolním výkrese versus originální výkres. Tohle musí dělat každý agent,
> který použije nástroj na CAD. Stejně jako všechna ostatní pravidla pro agenty. Jinak ty výkresy nejsou technické.
>
> Reporty jsou z poslední nasazené verze, testováno myší a klávesnicí. Zatím nic neopravovat. Všechno přečíst, analyzovat a začlenit
> do plánu, podle kterého se bude pracovat po resetu limitu. Aby to bylo pro uživatele snadné: uživatel minimum píše, nebude
> vypisovat souřadnice – chce kliknout, zanést, označit, vybrat. Přijdou další reporty; někde bude průnik problémů, někde
> ojedinělé problémy. Všechno zapracovat do jasného, detailně rozpracovaného plánu.

---

## 2. Závazný výklad – pravidla R8–R22 (navazují na R1–R7 vlny 23, `S/w23/req.md`)

Platí pro **každou cestu agenta** (textové příkazy v konzoli, CLI `mncad`, HTTP, řádek JSON dokumentu, `window.mncad.*`).
Člověk v GUI dostane stejné kontroly jako nabídku a panel, ale nástroj mu nic nezakazuje (stejně jako u R6).
Porušení = `✗` a odmítnutý export; nikdy `✓`. V přísném režimu STOP. Žádná falešná zelená (R7).

| # | Pravidlo | Co přesně znamená „splněno“ |
| --- | --- | --- |
| **R8** | **100 % kót.** Výkres dílu od agenta je úplně zakótovaný. | Kontrola úplnosti kót: velikosti n/n, polohy n/n, každý prvek modelu (díra, závit, drážka, sražení, zaoblení, osazení, kapsa, výřez) má všechny rozměry a polohu k základně. Kontrola jde **z geometrie** (asociativní kóta na entitě), ne z hledání čísla v textu. Nedokótovaný výkres agent nevyexportuje. |
| **R9** | **Každý rozměr je tolerovaný.** | a) V hlavičce jsou vždy: obecné tolerance délek a úhlů (výchozí ISO 2768-1 m), obecné geometrické tolerance (výchozí ISO 2768-2 K, volitelně ISO 22081), obecná drsnost, hrany (ISO 13715). b) Každá kóta je buď „volná“ (kryta a), nebo má vlastní toleranci (uložení ISO 286, mezní úchylky, ±). c) Funkční prvky nesmí zůstat volné: průměr díry/čepu určeného k lícování, šířka drážky pro pero, rozteč a poloha děr s funkcí, vzdálenost os – ty mají toleranci nebo polohovou toleranci. Chybí-li a) → `✗`. |
| **R10** | **Standardní uložení.** | Agent u lícovaných prvků volí přednostní uložení ISO 286 (díry H7/H8/H11, hřídele f7/g6/h6/k6/n6/p6/s6, drážky P9/N9/JS9, D10 …). Číselná ± tolerance na lícovaném průměru místo uložení = `⚠ drawing.fit-nonstandard` s nápovědou nejbližšího přednostního uložení (ne `✗` – „mít tendenci“). |
| **R11** | **Tolerance závitů.** | Každý závit na výkresu má označení včetně toleranční třídy (výchozí 6H vnitřní, 6g vnější) a u jemných stoupání i stoupání. Závit bez třídy od agenta = `✗` s nápovědou. Průměry mimo katalog (např. M60×2) musí jít zadat. |
| **R12** | **Překreslení = kontrolní výkres a protokol 1 : 1.** | Když agent pracuje podle předlohy (fotka, sken, PDF/DWG, cizí model), musí: 1) zapsat **soupis předlohy** – každou kótu, toleranci, značku drsnosti, text, odkaz, tepelnou a povrchovou úpravu, položku razítka a řádek kusovníku; 2) na kontrolním výkresu zakótovat **tytéž kóty na týchž místech** jako předloha, hodnotou z geometrie; 3) spustit porovnání položku po položce: `SHODA / NESHODA / CHYBÍ / NEČITELNÉ V PŘEDLOZE`; 4) přiložit protokol. Bez protokolu nebo s `NESHODA`/`CHYBÍ` není výstup `✓` a nese označení „pracovní – neověřeno“. `NEČITELNÉ` je povolený stav, ale musí být vypsaný. U sestav totéž pro každý díl a pro kusovník. |
| **R13** | **Přepis není shoda.** | Položka je `SHODA` jen tehdy, když hodnota pochází z modelu (kóta na entitě, parametr prvku), ne z ručně přepsaného textu kóty. Ručně přepsaná hodnota = `✗` (už dnes: text kóty bez hodnoty). Tolerance je strukturovaný údaj kóty, ne volná přípona. |
| **R14** | **Platí pro všechny agenty a je to v návodu.** | Pravidla R1–R14 jsou v návodu pro AI (`agent-guide.ts`, `schema-pro-ai.md`, tahák), v nápovědě CLI a vynucuje je nástroj. Návod sám nestačí. |

Doplnění 29. 11. podle reportu „čelisti R2“ (povinná výstupní kontrola agenta; report poslal majitel jako podklad plánu):

| # | Pravidlo | Co přesně znamená „splněno“ |
| --- | --- | --- |
| **R16** | **Střed každého rádiusu a oblouku je určen.** | Poloha středu ve dvou osách (kóty k základnám) a skutečná značka středu nebo čerchované osy. Samotné „R4“ polohu neurčuje. Platí i pro oříznuté oblouky, drážky z rotace a řezy. |
| **R17** | **Čáry mají správný význam.** | Obrys, skrytá hrana, osa, řezová čára a šrafy jsou rozlišeny druhem i tloušťkou (ISO 128). Osa se nesmí zaměnit se skrytou hranou. Pohledy a řezy musí tvar jednoznačně vysvětlit. |
| **R18** | **Závorky a řetězce.** | Funkční kóta nikdy v závorce; v závorce jen pomocná odvozená. Žádný uzavřený rozporný řetězec kót. Všechny vložené kóty jsou v projektu, PDF, DWG i ve sdílené kopii – kontrola počtu po exportu. |
| **R19** | **Kontrola hotového výstupu, ne hlášky.** | Po exportu agent ověří výsledný soubor: šipky, čitelnost, překryvy, oříznutí listu, správné hodnoty při různých měřítkách pohledů. Zelená hláška „exportováno“ nestačí. Nástroj k tomu dá příkaz, který exportovaný PDF/DXF přečte zpět a porovná počty kót, šipek a značek s listem. |
| **R20** | **Sdílený odkaz odpovídá poslednímu stavu.** | Před předáním odkazu porovnat revizi snímku s uloženým projektem; starý odkaz se sám neaktualizuje. |
| **R21** | **Bez „hotovo pro výrobu“ při otevřených bodech.** | Chybějící údaje, neplatný STEP nebo neověřená shoda modelu a výkresu → výstup nese stav „pracovní“ a seznam konkrétních otevřených bodů. Agent nesmí nedostatek zakrýt textem: chybějící kótu nenahrazuje popis ani seznam souřadnic. |

Doplnění 29. 11. – zadání majitele k tabulkám (výjimka z R4):

> Když agent kreslí ozubené kolo, šnekové kolo nebo řetězové kolo, bude na výkresu **extra tabulka v pravém horním rohu** s údaji
> (modul, úhel záběru a podobně). U agenta se musí udělat automaticky; člověk ji má mít možnost snadno vložit. K pravidlu „nejvýš
> 5 řádků a všechno do hlavičky“ má ozubené kolo výjimku; výkres sestavy má výjimku v tom, že tam je tabulka – kusovník.

| # | Pravidlo | Co přesně znamená „splněno“ |
| --- | --- | --- |
| **R22** | **Normové tabulky jsou výjimka z limitu řádků – a u agenta jsou povinné.** | a) Díl s ozubením (čelní, šikmé, kuželové, hypoidní, šnek, šnekové kolo, řetězové kolo, řemenice, drážkování) má na výkresu od agenta **automaticky tabulku údajů ozubení v pravém horním rohu**: modul, počet zubů, úhel záběru, úhel sklonu a směr, posunutí, průměry roztečný / hlavový / patní, stupeň přesnosti, kontrolní rozměr (přes zuby / přes válečky), u šneku počet chodů a stoupání, u řetězového kola řetěz a rozteč, spoluzabírající kolo a osová vzdálenost. Chybí-li u agenta, je to `✗`. b) Výkres sestavy má **kusovník** nad hlavičkou. c) Stejnou výjimku mají ostatní strukturované tabulky: díry, pružina, uložení, ohyby plechu, svary, revize. d) Tabulka není místo pro volný text: buňky nesou hodnoty, ne pokyny (hlídá už vlna 23). e) Člověk v GUI vloží tabulku jedním klikem a je předvyplněná z modelu. |

Stav dnes: tabulka ozubení existuje (`cad/drawing-geartable.ts`, volba `gearTable`), ale je **volitelná** a kreslí se **nad razítkem**,
ne vpravo nahoře. K1 ji udělá u agenta povinnou a přesune; ověřit, že pokrývá všechny druhy kol z katalogu.

Poučení z téhož reportu (proč pravidla nestačí jen napsat): první verze výkresu byla nedokótovaná; druhá to zakryla 16–17 řádky
popisů a tvrdila úplnost; navíc tvrdila souměrnost, kterou uložená geometrie neměla. Třetí verze vznikla jako odpojený 2D výkres
z DWG, protože nativní výkres neuměl osy rádiusů, přesné oblouky a kóty v detailu – tím se ztratila vazba na model. Nástroj musí
tyto věci umět nativně (balíky K3, K5, K12, K16), jinak agent pravidla splní jen obcházením.

Pozn.: report u čelistí nechal volné míry „bez svévolně přidané ISO 2768“. To je proti R9 – platí zadání majitele: norma obecných
tolerancí v hlavičce je povinná, výchozí z Nastavení firmy.

Výchozí rozhodnutí (aby se nečekalo na dotaz; majitel může změnit):
- Obecné tolerance: výchozí zápis v hlavičce „ISO 2768-mK“. Norma ISO 2768-2 je sice nahrazena ISO 22081, ale v dílnách se dál používá; ISO 22081 bude volba.
- Polohy děr: výchozí je kótování od základen s obecnou tolerancí; u roztečí s funkcí bez tolerance i bez polohové tolerance ⌖ připojené k té skupině: díry s uložením (kolíky, pouzdra) `⚠` (PRACOVNÍ), závitové a průchozí vzory (šrouby) `ℹ` nápověda – šroub má v průchozí díře vůli (M8 v Ø9: ±0,5), kterou ISO 2768-m (±0,3 do 120 mm) obvykle kryje (upřesněno v kole 6, R4O1-9).
- Sestavový list: úplnost kót se kontroluje na výkresech dílů; sestavový list musí mít celkové a připojovací rozměry, kusovník a pozice. Svařenec kreslený jedním listem se kontroluje jako díl (všechny díly svařence na listu).
- Nakupované a normalizované díly se nekótují.

---

## 3. Co už v kódu je a kde jsou mezery

| Oblast | Soubory | Stav | Mezera proti R8–R14 |
| --- | --- | --- | --- |
| Kontrola úplnosti kót | `website/src/cad/dim-check.ts`, `components/cad/dim-check-panel.tsx`, `engine/sheet-eval.ts` | existuje (`expectedDims`, `dimCheck`, kód `dims-incomplete`) | `presentDims(texts)` páruje **podle čísla v textu**, ne podle entity → přepsaný text projde, stejné číslo na jiném prvku projde. Dnes jen `⚠`, export povolen. Na listu sestavy vrací „rozměry dílů se kontrolují na výkresech dílů“ (`drawing-agent.ts:556`, `:1179`). |
| Tolerance kót | `cad/drawing-fits.ts` (ISO 286), `agent-drawing.ts`, `drawing-views-panel.tsx` | uložení umí; `výkres kontrola tolerancí` (vlna 15) | V GUI test psal H8 a ±0,1 jako **ruční příponu** → nestrukturované. Chybí pravidlo „funkční prvek nesmí být volný“ a doporučení přednostních uložení. |
| Obecné tolerance v hlavičce | `components/cad/drawing-title-panel.tsx`, `cad/settings.ts`, `cad/drawing.ts` | pole pro ISO 2768 existuje, vlna 23 přidala tvrdost, drsnost, hrany | Není povinné. Chybí obecná geometrická tolerance jako samostatný údaj a kontrola „hlavička úplná“. |
| Závity | `cad/thread-spec.ts` (katalog M2–M48), `components/cad/props.tsx`, `forms/more-forms.tsx` | třída závitu jde zapsat | Katalog končí M48; kosmetický režim uloží neznámý závit bez geometrie, geometrický ho odmítne (rozpor). Třída není povinná. |
| Předloha a porovnání | `cad/reference/*` (`extract.ts`, `compare.ts`, `bom.ts`, `pdf.ts`, `run.ts`), `engine/ops/reference.ts` | umí vytáhnout kóty z DWG/DXF/vektorového PDF a porovnat s modelem | Neumí předlohu z **fotografie** (soupis musí zapsat agent ručně), nemá stav položky po položce v GUI, nevynucuje se, neporovnává texty, drsnosti, razítko. |
| Pravidla poznámek (vlna 23) | `cad/drawing-notes-rules.ts` (`auditDoc`), `drawing-agent.ts` | hotovo kola 1–5 (obcházení ještě ne všechna) | Sem se doplní R8–R11 jako další nálezy auditu. |

---

## 4. Nálezy z reportů (stav: přijato, neopraveno)

Zdroje: **GUI-A** = report „rekonstrukce dvou čelistí ze skenu STL“ (PDF, 5 stran, 28. 11.). **GUI-B** = zip „svařenec z fotografií
starého výkresu“ (report MD/PDF, kontrolní CSV 67 položek, výkres PDF/DXF, 2× `.mncad`, 2× STEP, kusovník CSV, 3 fotografie předlohy).
Oba testy: jen myš a klávesnice v prohlížeči, bez konzole; prostředí bez WebGL (softwarový náhled).
Podklady zákazníků se **nikdy necommitují** (viz kapitola 9).

Priorita: P1 = špatné číslo nebo neplatný výstup, P2 = funkce nejde použít nebo dává špatný výsledek bez varování, P3 = obsluha.

### 4.1 Geometrie, export, výkres – správnost

| ID | P | Nález | Reprodukce | Očekávání a regresní test | Kde hledat |
| --- | --- | --- | --- | --- | --- |
| **A1** | P1 | Automatická celková kóta oblouku je špatně: 41,55 místo 42,000 (druhý díl 46,511 místo 46,957). Rozdíl 0,45 mm. | Díl s velkým rádiusem R250 oříznutým na ±112 mm, pohled shora, chytré nebo celkové kóty. | Celkové kóty z přesné geometrie v soustavě pohledu (extrém křivky), ne z bodů segmentované projekce. Test: oblouk R250 oříznutý na X±112 a X±128 – maximum Y přesně, i když vrchol není mezi vzorky. | `cad/drawing-dims.ts`, `cad/drawing.ts` (obálka pohledu), jádro projekce |
| **A2 + B01** | P1 | STEP po exportu neprojde přesnou kontrolou, ač model v CADu ano. A: 1 z 16 ploch (torus). B: 6 z 87 a 6 z 75 ploch, po přepočtu tolerancí 3. Objem i obálka sedí, rychlá kontrola projde. | Otevřít `.mncad` → Soubor → STEP AP214 → export s automatickým načtením zpět. | Platný model se exportuje tak, aby zpětné načtení bylo přesně platné; jinak ověřená oprava. V protokolu **čísla vadných ploch a hran**. Výstraha musí zůstat, nesmí ji přebít zelená podle objemu. Test: round-trip obou typů (torus z rotace; svařenec se sloučenými tělesy). | `cad/formats/export.ts`, `cad/validity.ts`, `cad/check.ts`, jádro (zápis p-křivek, tolerance) |
| **A3** | P2 | Oblouk R250 je v PDF složený z viditelných úseček, ve středu vodorovný úsek. Přepnutí Zobrazení → Jemná nic nezmění. | Export výkresu PDF dílu s velkým rádiusem. | Analytické oblouky v PDF/DXF/SVG, nebo adaptivní dělení podle měřítka listu (tětivová odchylka ≤ 0,02 mm na papíře). Změna kvality zneplatní mezipaměť projekce. | `cad/drawing.ts`, `cad/drawing-export.ts`, jádro HLR |
| **A4** | P2 | Rotace s úhlem −360 se přijme a tiše změní objem (zmizí část odebrání). | Rotace 2: 360 → −360. | Buď záporný směr se stejným výsledkem, nebo odmítnutí s hláškou. Test na −360, −90, 0, 720. | `components/cad/props.tsx` (rotace), jádro revolve |
| **A5** | P2 | Import STL s 390 tisíci trojúhelníky: po 204 s bez náhledu a bez chyby (zrušeno). 43 tisíc trojúhelníků trvá 35 s. | Soubor → otevřít hustý STL. | Lehký režim „referenční síť“ (jen zobrazení a měření, bez převodu na B-rep), průběh v procentech, průběžný náhled. Cíl: 400 tisíc trojúhelníků do 10 s. | `cad/formats/import-core.ts`, `cad-app.tsx` |
| **B02** | P1 | Závit M60×2 nejde: katalog končí M48, geometrický režim ho odmítne, kosmetický uloží bez geometrie. „Tažení po šroubovici“ s poloměrem 29 neudělá nic, s 30 varuje a doporučí 29. | Díra / Závit → M60×2; Tažení po šroubovici podle reportu. | Vlastní jmenovitý průměr, stoupání, třída, délka v GUI. Stejná validace kosmetického a geometrického režimu. Odstranit rozpor v doporučení. Rozšířit katalog (ISO 261 do M100, jemná stoupání). | `cad/thread-spec.ts`, `components/cad/props.tsx`, `forms/more-forms.tsx`, helix sweep |
| **B03** | P1 | Koutový svar po oblouku (styk patky a válce, hrana kružnice R42,5) odmítnut: „Hrana není vnitřní (konkávní) a nedotýká se jiného dílu“. Rovné svary fungují. | Sloučený díl, Svařence → koutový svar → oblouková hrana. | Svar na kruhovém sedle; hláška ukáže konkrétní hranu, sousední plochy a důvod. Test před sloučením i po něm. | `cad/ext/weld-kernel.ts` |
| **B04** | P2 | Značka svaru je jen v dílu, v sestavě a na výkresu sestavy není. Trojúhelník Unicode v poznámce se v PDF ztratil. | Výkres sestavy → značka svaru. | Značka ISO 2553 na výkresu sestavy (typ, a/z, strana, obvodový a montážní symbol, délka). Symboly spolehlivě v PDF/DXF/DWG; znak mimo písmo = `⚠`, ne tiché vypuštění. | `cad/drawing-welds.ts`, `drawing-export.ts` (písma) |
| **A9 + B07d** | P2 | Rádiusová kóta na krátkém oblouku: šipka míří na neviditelné pokračování kružnice mimo oblouk (R4, R80). | Kóta rádiusu, popisek umístit mimo úhel oblouku. | Konec odkazové čáry jen na viditelném úseku oblouku; mimo něj zalomit. | `cad/drawing-marks.ts`, `drawing-workspace.tsx` |
| **A10** | P3 | Materiál „NEURČEN“ a výkres přesto uvádí hmotnost z výchozí oceli. | Razítko: materiál volným textem. | Bez potvrzené hustoty hmotnost neuvádět (pomlčka) nebo ji označit „orientačně pro 7,85“. | `drawing-title-panel.tsx`, `cad/drawing.ts` |
| **B-hm** | P3 | Hmotnost modelu se liší od předlohy (+2 % a −37 %). Není chyba CADu, ale kontrolní protokol ji musí umět vykázat. | – | Položka „hmotnost“ v protokolu R12 s tolerancí shody. | balík K2 |

### 4.2 Sestava a svařenec

| ID | P | Nález | Očekávání | Kde hledat |
| --- | --- | --- | --- | --- |
| **B05** | P1 | Úprava dílu v kontextu sestavy: po přejmenování dokumentu (a změně materiálu) zmizel modrý pruh a „Zpět do sestavy“, Zpět to neobnovilo. Jednou, nezopakováno. | Kontext úpravy přežije přejmenování i změnu materiálu. Test: e2e s přejmenováním. | `components/cad/cad-app.tsx`, `cad/mate-remap.ts` |
| **B08** | P1 | Kontrola úplnosti kót na listu sestavy jen řekne „kontroluje se na výkresech dílů“. | Viz R8: u svařence na jednom listu kontrola všech dílů s výpisem nekótovaných prvků; u sestavy kontrola, že každý vyráběný díl **má** svůj úplný výkres. | `drawing-agent.ts:556`, `dim-check-panel.tsx` |
| **B09** | P2 | Chybí přímá cesta „sestava → jeden svařený díl“. Obcházelo se kopií a ručním překreslením. | Akce „Svařenec / odvozený díl ze sestavy“ s vazbou na zdroj (změna dílu se promítne). | sestava, více těles |
| **B10a** | P2 | Kusovník při různých názvech instancí převzal „Nový díl“. | Oddělit název dílu, název instance a položku kusovníku; kusovník bere díl. | `cad/reference/bom.ts`, kusovník sestavy |
| **B10b** | P3 | Panel komponenty: rozsáhlá „Pružina mezi komponentami“ odsouvá polohu dílu dolů. | Sbalit, polohu nahoře. | `components/cad/asm-panel.tsx` |
| **B-kol** | P2 | Kolize 2× 953 mm³ po opravě průměrů – správně nalezeno. Sjednocení průnik tiše odečte. | Při slučování těles s průnikem `⚠` s objemem průniku. | sloučení těles |

### 4.3 Obsluha (GUI)

| ID | P | Nález | Očekávání | Kde hledat |
| --- | --- | --- | --- | --- |
| **A6** | P3 | Výběr více hran pro Zaoblení: seznam se zaškrtávátky se po každém výběru zavře a přestaví. | Seznam zůstane otevřený do potvrzení, drží posun a fokus. | `forms/fillet-form.tsx`, `ref-field.tsx` |
| **B07e** | P3 | V seznamu svarových hran je výběr vzdálených řádků nespolehlivý, pomáhá jen filtr. | Stejná oprava jako A6; řádek při najetí zvýrazní hranu v modelu. | `ref-field.tsx` |
| **A7** | P2 | Po dokončení skici se nabídne vysunutí; při přechodu na Rotovat se rozpracované vysunutí samo potvrdí. | Rozpracovaný příkaz se nikdy nepotvrdí sám. Přechod na jiný nástroj ho zahodí (nebo se zeptá). | `cad/settings.ts` (auto vysunutí), `cad-app.tsx` |
| **A8** | P2 | Rychlé psaní do pole při přestavování formuláře ztrácí znaky a mezery. Varování nad formulářem posouvá prvky. | Pole drží fokus a hodnotu při překreslení; varování má vyhrazené místo a nic neposouvá. | formuláře obecně |
| **B06** | P3 | Zrcadlení: pole „Posunutí roviny“ u volby Základní rovina nefunguje; funguje až „Základní rovina + odsazení“, kde se hodnota vynuluje. | Jedno pole, jeden význam, hodnota přežije změnu režimu. | `components/cad/props.tsx` |
| **B07a** | P2 | Kótování: klik na Ø85 bere sousední Ø90. | Předzvýraznění kandidáta s popisem („kružnice Ø85“), cyklování kandidátů klávesou Tab nebo kolečkem, lupa. | `drawing-workspace.tsx` |
| **B07b** | P2 | V detailu místo kružnice vznikla volná délka 61,806; kóta mezi špatně chycenými středy 200,553. | Kóta v detailu je asociativní; uchopení středu má vlastní značku a přednost. | `drawing-workspace.tsx` |
| **B07c** | P2 | Hloubka 10: vybraly se hrany místo vrcholů → nabídl úhel 90°. | Chytrá kóta nabídne varianty (vzdálenost / úhel / hloubka díry) a u díry rovnou „hloubka“. | `agent-drawing.ts`, `drawing-workspace.tsx` |
| **B07f** | P3 | Krátké kóty 2 a 4 se musely ručně odsadit o 18 mm. | Automatické umístění krátkých kót vně s šipkami zvenku. | rozvržení kót |
| **B10c** | P2 | „+ XYZ“ nejdřív přidá bod 0;0;0, zadání chce další klik; původní pole „Bod na povrchu“ přestane platit. | Výchozí je **klik do modelu**. Číselný editor se otevře rovnou a je jasné, které pole řídí geometrii. | `components/cad/ref-field.tsx` |
| **B10d** | P2 | Hlášky v GUI radí textové příkazy. | V GUI hláška nabídne tlačítko nebo cestu v nabídce; textový příkaz jen v konzoli. | hlášky jádra (`tr(...)` s příkazy) |
| **B10e** | P3 | Náhled a objem chvíli ukazují předchozí výpočet. | Viditelný stav „počítám“, staré hodnoty zešednou. | `validity-chip.tsx`, náhled |
| **B10f** | P3 | A3 při 1 : 2 se nevešlo, až A2. | Automatický návrh formátu a měřítka při založení výkresu a varování při přetečení. | založení výkresu |

### 4.4 Průniky mezi reporty

| Téma | Kde se objevilo | Závěr |
| --- | --- | --- |
| STEP není po exportu přesně platný | A2, B01 (dva různé modely, tři soubory) | Systémová chyba zápisu, ne jeden model. Nejvyšší priorita. |
| Rádiusová kóta ukazuje mimo oblouk | A9, B07d | Jedna oprava. |
| Seznam pro výběr hran | A6, B07e | Jedna oprava společné komponenty. |
| Úplnost kót a tolerance | B08, kontrolní CSV (7 položek „kóta chybí“), R8/R9 | Jádro vlny 24. |
| Závity | B02, položky 23–26 a 33–36 CSV, R11 | Katalog + třída + kóta hloubky. |
| Materiál a hmotnost | A10, B10a, položky 63–67 CSV | Hmotnost jen s potvrzenou hustotou; protokol ji porovná. |
| Uživatel neumí vybrat správnou entitu | B07a–c, položky 07, 08, 36, 41, 45, 46 CSV | Kóty chyběly, protože **nešly naklikat**. Výběr entit je předpoklad R8. |
| **Ztráta kontextu sestavy** | B05 (jednou), **Q-B02 (opakovaně, dvě cesty, tři díly)** | Potvrzená chyba, ne náhoda. Ničí práci → první v pořadí. |
| Přesná platnost: rychlá kontrola říká „platné“, přesná ne | A2, B01, **Q-B01, Q-B03, Q-B06** | Dvě různé věci: a) vadná už nativní geometrie (skořepina na úkosu, drážka na hřídeli), b) zhoršení exportem STEP (3 → 14 ploch). Řešit obojí zvlášť. |
| Technické značky mizí v PDF | B04 (trojúhelník svaru), **Q-B05 (značka zahloubení v tabulce děr)** | Společná příčina: písmo PDF nemá znak a tiše ho vypustí. Jedna oprava + kontrola „znak není v písmu“. |
| Kontrola kót podle čísla, ne podle významu | kapitola 3 (rozbor kódu), **Q-U09** (14/14, a chybí šířka 80 a R8; 120 těla = 120 rozteče) | Nezávislé potvrzení hlavní mezery R8. |
| Výběr hrany místo vrcholu dá jinou kótu | B07b, B07c, **Q-U12** (112 místo 120, úhel místo hloubky) | Jedna oprava výběru entit (U2, U9). |
| Seznam hran | A6, B07e, **Q-U12** (1164 hran se načítá 11 s) | K výběru přibývá výkon: virtuální seznam. |
| Zadávání polohy psaním XYZ | B10c, **Q-U02, Q-U04** | Zásada U1 – tři nezávislá potvrzení. |
| Pružina v panelu komponenty | B10b, **Q-U06** | Dvě potvrzení. |
| Zrcadlení | B06 (díl), **Q-U07** (komponenta sestavy) | Různé funkce, stejný problém: výsledek není vidět před potvrzením. |
| Hmotnost na výkresu | A10, **Q-U10** (3 g = „0 kg“) | Jedna oprava zobrazení hmotnosti. |
| STEP ztrácí identitu | **Q-B07**, B10a | Názvy dílů do STEP i zpět. |
| Kontrola kót navrhuje nesmysly | Q-U09, **E2** (rozměry pomocného kvádru, zaniklé úseky, Ø místo R) | Třetí potvrzení: kontrola musí vycházet z výsledného tělesa, ne z historie prvků. |
| Hrubé oblouky | A3 (PDF), **E5** (DWG) | Jedna příčina v projekci; opravit pro všechny výstupy. |
| Chybná hodnota kóty | A1 (obálka oblouku), **E1** (detail 2 : 1 dá dvojnásobek) | Dvě různé chyby se stejným dopadem: špatné číslo na výkresu. Obě P1. |
| Agent zakrývá nedokótovaný výkres textem | zadání majitele (vlna 23), **report čelisti R2** (16–17 řádků popisů) | Proto R4 + R8 + R21 musí vynucovat nástroj. |
| Hlášky radí textové příkazy | B10d, **Q-X7** | U7. |
| „Rychle platné, přesně neplatné“ | A2, B01, Q-B01, Q-B03, Q-B06, **QA2-02** | Šest případů ze čtyř reportů. Závěr: přesná kontrola musí běžet sama před každým exportem a po každém prvku z katalogu; odznak platnosti musí rozlišit „rychle“ a „přesně“. |
| Tichá změna zadané hodnoty | A4 (−360 změní objem), **QA2-07** (−5 → 0,001), **QA2-08** (R15 × R10) | Jedno pravidlo pro všechna číselná pole: neplatnou hodnotu odmítnout s vysvětlením, nikdy tiše nepřepsat. |
| Automatické vysunutí po skice | A7, **QA2-09** | Dvě potvrzení (U5). |
| Umístění jen přes XYZ | B10c, Q-U02, Q-U04, **QA2-06** | Čtyři potvrzení (U1). |
| Roviny a odkazy | **QA2-01** (vazba se ztratí), **QA2-05** (základní rovinu nejde vybrat) | Reference na roviny jsou slabé místo – balík K17. |

### 4.5 Report QA-1 (28.–29. 11., 15 stran) – zkušební sestava 13 komponent postavená celá v GUI

Sestava: skříň, hřídel, šikmé ozubené kolo, plechový kryt, tvarový rotor, svařený rám, 2× pouzdro, 4 šrouby, pero. Je to vlastní
zkušební agregát (ne zákaznický díl). 19 nálezů: 7 chyb (Q-B) a 12 připomínek k obsluze (Q-U). Označení je z reportu, s předponou
„Q-“, aby se nepletlo s nálezy B01–B10 a zásadami U1–U12 výše. Report sám uvádí, co **netestoval** (jiné druhy ozubení, plochy,
tažení, vazby, dynamika, 2D CAD, textový průchod) – to není „prošlo“.

| ID | P | Nález | Reprodukce | Očekávání | Kde hledat / balík |
| --- | --- | --- | --- | --- | --- |
| **Q-B01** | P1 | Skořepina na tělese s úkosem dá neplatné těleso (4 plochy, 3 hrany). Bez úkosu platné. | Obdélník 120×80 R8 → vysunout 60, úkos 2° dovnitř → skořepina: odebrat horní plochu, tloušťka 5 dovnitř. | Platný výsledek, nebo odmítnutí s vysvětlením a zachováním posledního platného stavu. | jádro skořepiny (offset), K4 |
| **Q-B02** | P1 | **Ztráta kontextu sestavy.** a) Nový díl v sestavě → přejmenovat název nahoře → Tab. b) Upravit díl v sestavě → Nový výkres → zavřít výkres. Zmizí „Úprava dílu v sestavě“ i „Zpět do sestavy“, Ctrl+Z nepomůže. Opakovaně na třech dílech. | viz a), b) | Přejmenování ani výkres nesmí zrušit rodičovský dokument; návrat zachová změny dílu i všech 13 komponent. | `cad-app.tsx`, K8 |
| **Q-B03** | P1 | Drážka pro pero na hřídeli: rychlá kontrola „platné“, přesná 3 vadné plochy z 25. Potlačení závitu, zaoblení ani rozložení skici nepomůže. | Rotovaný hřídel Ø20/Ø24/Ø20 délky 160; skica drážky 30×8 na rovině XY+12; odebrat 4 dovnitř. | Platný řez; rozpor rychlé a přesné kontroly ukázat **před** výstupem pro výrobu. | jádro (řez tečně k válci), `cad/validity.ts`, K4 |
| **Q-B04** | P1 | Tabulka děr: pole 2×2 → 4 řádky s různými souřadnicemi, ale každý má „Ks 4×“ (čte se jako 16 děr). | Díra Ø4,5 se zahloubením Ø8×4,4, pole 2×2 (120 a 86), tabulka děr. | U každé polohy 1 ks, nebo jedna skupina 4 ks se čtyřmi souřadnicemi. | tabulka děr výkresu, K3 |
| **Q-B05** | P1 | PDF v tabulce děr vypustí značku zahloubení (⌴). V GUI je, v DXF je, v odkazové kótě PDF je. | Export PDF výkresu s tabulkou děr. | Stejné značky v GUI, PDF, DXF, DWG. | `drawing-export.ts` (písmo PDF), K7 |
| **Q-B06** | P1 | STEP sestavy: hřídel po načtení zpět 14 vadných ploch z 25 (nativně 3). Souhrn exportu hlásí nulový rozdíl objemu a přesnou kontrolu **přeskočil** (1240 ploch > limit 400). | Export sestavy do STEP, otevřít, přesná kontrola komponenty. | Rozlišit shodu objemu, rychlou a přesnou platnost. Přesnou kontrolu dělat po komponentách; přeskočení musí být vidět jako „neověřeno“, ne jako úspěch. | `formats/export.ts`, `check.ts`, K4 |
| **Q-B07** | P2 | STEP nenese názvy dílů (všude „Open CASCADE STEP translator“). Po importu 23 položek kusovníku místo 9 a 5,51 kg místo 5,44 kg. | Export a zpětný import sestavy. | Názvy a čísla dílů v záznamech PRODUCT; shodné díly zůstanou jednou položkou; omezení přenosu materiálů napsat. | `formats/export.ts`, import STEP, K8 |
| **Q-U01** | P2 | Skica: kóta na nerozloženém zaobleném obdélníku nevznikne, stav dál „vyberte entitu“. Po rozložení jde jen délka úseku 104, ne šířka 120, a stupně volnosti vzrostou z 5 na 36. | Obdélník 120×80 R8 → Kóta → horní strana. | Přímé kóty šířky, výšky a rádiusu u primitiv; u nepodporovaného výběru srozumitelná odezva. | `sketcher.tsx`, K9 |
| **Q-U02** | P2 | Předvýběr plochy neurčí počátek: Díra začíná v 0,0,0; Závit pozná Ø20 a délku, ale počátek je 0,0,0 místo čela. | Vybrat plochu → Díra / Závit. | Předvýběr převzít, nabídnout čelo / střed / osu, náhled počátku a směru. | `props.tsx`, `ref-field.tsx`, K9 (U1) |
| **Q-U03** | P2 | Ozubené kolo: „náboj Ø32 musí být větší než díra s drážkou Ø31,6“ – a Ø32 neprojde, až Ø34. Přídavek není v hlášce. | Šikmé kolo mₙ2, z20, β15°, díra 24 s perem, náboj Ø32. | Hláška uvede skutečnou mez včetně přídavku (nejmenší přípustnou hodnotu). | `cad/ext/gears*`, K9 |
| **Q-U04** | P2 | Plech: tvary (žaluzie) nejdou umístit do řady – klik dá 40,10 / 10,04; chybí přichycení a rozteč, každý bod se přepisuje ručně. | Kryt, tři žaluzie v řadě. | Přichycení ke středům a hranám, vzdálenost od reference, opakování s roztečí. | formuláře plechu, K9 (U1) |
| **Q-U05** | P3 | Rozvin varuje „Kontrola geometrie1 není plechový – vynechán“, ač jde o analytický prvek. | Kontrola geometrie → Rozvin. | Analytické prvky tiše přeskočit. | plech – rozvin, K9 |
| **Q-U06** | P3 | Panel komponenty nabízí „Pružina mezi komponentami“ u rotoru, pouzdra i šroubu. | Vybrat komponentu. | Oddělit obecný nástroj od vlastností komponenty. | `asm-panel.tsx`, K8 |
| **Q-U07** | P2 | Zrcadlení komponenty podle YZ zrcadlí jen polohu počátku: pouzdro z X−60…−55 dá X60…65, geometricky správně je 55…60. | Pouzdro X0…5 umístit na X−60, zrcadlit. | Rozlišit „kopie s zrcadlenou polohou“ a „geometrické zrcadlení“; náhled před potvrzením. | zrcadlení v sestavě, K8 |
| **Q-U08** | P1 | Šroub do díry: klik na stěnu zahloubení Ø8 (průvrt Ø4,5) vloží bez ptaní M6×12, který neprojde dírou a hlava se nevejde. Rychlá nabídka M4 nemá, knihovna ano. | Skříň, Vložit šroub do díry. | Poznat stupňovitou díru, dosedací plochu hlavy, zkontrolovat dřík i hlavu; před potvrzením ukázat navrženou velikost a délku. | normálie / vložení do díry, K15 |
| **Q-U09** | P2 | Kontrola kót ukáže 14/14, a přitom chybí šířka těla 80 a R8; rozměr těla 120 se plete s roztečí 120. | Výkres skříně, Kontrola kót. | Viz R8 – párování podle entity. Do té doby počítadlo pojmenovat „pokrytí známých parametrů“. | `dim-check.ts`, K1 |
| **Q-U10** | P2 | Malá hmotnost (3 g) je na výkresu a v kusovníku „0 kg“. | Pouzdro z POM. | Gramy nebo adaptivní počet míst; nenulová hmotnost nesmí vypadat jako nula. | razítko, kusovník, K9 |
| **Q-U11** | P2 | „Výrobní dokumentace“ v kusovníku založí výkresy jen dílům **otevřeným v záložce**. | Kusovník → Výrobní dokumentace. | Výkresy všem vyráběným dílům sestavy; předem seznam zpracovaných a vynechaných. | kusovník sestavy, K1 (R8 pro sestavy) |
| **Q-U12** | P2 | a) Seznam 1164 hran rámu se načítá 11 s. b) Po vložení kóty čeká editor na Enter a překryje další výběr. c) Výběr hrany místo vrcholu dá 112 místo 120 nebo úhel místo hloubky. d) Změna měřítka překryje razítko (aplikace upozorní). | Rám, výkres skříně a pouzdra. | Rychlý filtrovaný seznam s náhledem; jasný stav potvrzení kóty; rozvržení bez překryvu, kde je místo. | `ref-field.tsx`, `drawing-workspace.tsx`, K3, K9 |
| **Q-P1** | P2 | Pohyb: spojité ověření kolizí – 87 intervalů „nepotvrzeno“ (79 kvůli limitu zpřesnění), výpočet 19 s na 4 kroky. Aplikace to přiznala správně. | Motor 0–90°, 4 kroky. | Není chyba hlášení; úkol: zvednout limit zpřesnění nebo ho dát nastavit, zrychlit. | pohyb – kolize (vlna 22, stopa c) |

Co report potvrzuje jako **funkční**: agregát, plech s tvary a dvěma rozviny, šikmé kolo, svařený rám s kusovníkem profilů, sestava,
kusovník, tři listy v PDF/DXF/DWG (DXF prošel nezávislým auditem), Undo vloženého šroubu i s vazbou, kolize šroub v závitu správně
zařazené, sdílený odkaz otevřen i další den.

Pořadí oprav doporučené v reportu: 1) Q-B02, 2) Q-B01/B03/B06, 3) Q-B04/B05, 4) Q-U08, 5) Q-B07, 6) přichytávání, výběr, pokrytí kót.
Podmínky přijetí z reportu jsou převzaté do balíků níže.


### 4.6 Report „čelisti – revize výkresů R2“ (29. 11., 7 stran)

Navazuje na GUI-A. Opakuje nálezy A1–A10 (beze změny) a přidává nové. Výkresy R2 vznikly jako samostatné 2D dokumenty z DWG
v 2D editoru, protože nativní výkres na to nestačil.

| ID | P | Nález | Reprodukce | Očekávání | Kde hledat / balík |
| --- | --- | --- | --- | --- | --- |
| **E1** | P1 | **Kóta ve zvětšeném detailu ignoruje měřítko detailu**: 65,26 místo 32,63 (detail 2 : 1). Kóta má vazbu „sheet“, ne na detail. V původním řezu je hodnota správně. | Detail řezu A–A 2 : 1, kóta mezi dvěma vrcholy. | Kóta v detailu se chytá na modelovou geometrii, převádí transformaci detailu. Test: 1 : 1, 2 : 1, 5 : 1 a export PDF vždy 32,63. | `drawing-workspace.tsx`, `cad/drawing.ts` (detaily), K3 |
| **E2** | P1 | **Kontrola kót vychází z historie prvků a nepřesné projekce**, ne z výsledného tělesa: navrhne 46,51 místo 46,957; rozměry 60 a 30 pomocného ořezového kvádru; Ø482, Ø500 místo R kót; délky 6,36 a 6,59 válcových úseků, které už neexistují (oříznuté). „Přidat všechny“ tedy výkres nespraví. | Větší čelist, Kontrola kót („velikosti 2/12, chybí 10“). | Kontrolovat výsledný B-rep; rozlišit pomocné a výsledné prvky; uznat ekvivalent R/Ø a souřadnicové určení; neověřená místa hlásit zvlášť. | `dim-check.ts` (`expectedDims` jde po `doc.features`), K1 |
| **E3** | P1 | **Chybí osy a značky středu** u drážky z rotace (torus) a koncových rádiusů. „Osy děr a válců“ je nevytvoří; ruční nástroj pro osu v nativním výkresu není. | Výkres dílu s R4 drážkou, zapnout Osy děr a válců. | Automatické osy i pro torus a oblouky; ruční „značka středu / osa“ s vazbou na geometrii, i pro oříznuté oblouky a řezy (R16). | `cad/drawing.ts`, `drawing-marks.ts`, K12 |
| **E4** | P1 | **DWG → 2D editor ztrácí šipky**: plný trojúhelník (SOLID) se převede na výplň se smyčkou [hrot, levý, hrot, pravý] – nulová plocha, šipka v PDF chybí (27 a 29 šipek). | Nativní výkres → export DWG 2018 → otevřít v 2D editoru → export PDF. | Rozpoznat opakovaný vrchol a sestavit trojúhelník. Test: počet šipek před a po převodu. | import DWG do 2D (`cad/draft/*` io), K16 |
| **E5** | P2 | DWG projekce kružnic je hrubá lomená čára (rovný úsek u vrcholu R250); importovaný R4 není oblouk, nejde mu označit střed. | Export výkresu do DWG. | Entity ARC/CIRCLE, nebo řízená aproximace podle měřítka. Stejná příčina jako A3. | `drawing-export.ts`, K5 |
| **E6** | P2 | 2D kóta se skládanou tolerancí (+0,10 / 0) se překrývá s jmenovitou hodnotou (DIMTXT 2,5, DIMTFAC 1). | 2D editor: kóta 42 s tolerancí. | Správně vymezit šířku hodnoty a tolerancí v editoru i PDF. | `cad/draft` kóty, K16 |
| **E7** | P3 | 2D editor: výběr oknem přes klávesnicovou volbu skončí dřív, než jde zadat druhý roh. Tažení myší funguje. | SELECT → volba okno. | Celá sekvence první roh – druhý roh. | `cad/draft` příkaz SELECT, K16 |
| **E8** | P3 | Exportní protokol hlásí „uloženo“ dřív, než uživatel potvrdí název souboru; i po Storno. | Export → dialog názvu → Storno. | Rozlišit „vygenerováno“ a „uloženo“. | `lib/save-file.ts`, K9 |
| **E9** | P3 | Vlastnosti: změna textu se potvrdí Tab nebo opuštěním pole; okamžitý Escape ji může zahodit. | – | Jednotné chování polí (U4). | K9 |
| **E10** | P3 | Textový nástroj při vložení více řádků odstraní konce řádků → jeden dlouhý řetězec přes list. | Vložit víceřádkový text ze schránky. | Víceřádkový text se zalomením a varováním při přetečení. (U agenta je dlouhý text stejně zakázán – R4.) | text ve výkresu, K9 |

### 4.7 Data k QA-1 (zip, 29. 11.) – co je v nich navíc proti PDF

Balík přišel: 8 nativních modelů, 3 reprodukční soubory, exporty, registr, matice 55 zkoušek, průběžný protokol a znovu celý balík
svařence. Modely QA-1, registr a matice jsou uložené v repozitáři: **`website/testdata/qa1/`** (vlastní zkušební data majitele,
164 kB). Svařenec a čelisti (odvozené z podkladů zákazníků) v repozitáři nejsou.

Drobnosti z průběžného protokolu, které v reportu nejsou:

| ID | P | Nález | Balík |
| --- | --- | --- | --- |
| Q-X1 | P3 | Skořepina na úkosu hlásí obecnou hlášku o „tečnosti profilu / protínání dráhy“, která k případu nepatří. | K4 |
| Q-X2 | P3 | Průvodce ozubeným kolem: dialog jednou zanikl při posunu mimo viditelnou část panelu a klávesy pak šly do pozadí (neizolováno). | K9 |
| Q-X3 | P3 | „Kontrola geometrie“ vloží prvek do historie, ale přesná kontrola se spouští jinde – klikem na odznak platnosti dole. Dvě místa pro jednu věc. | K4 |
| Q-X4 | P2 | Rozvin plechu po tvarování ukáže jen plochý základ; tvary jsou jen značky ve vrstvě FORM. Omezení, ale uživatel ho musí vidět napsané. | K9 |
| Q-X5 | P3 | Detail se automaticky jmenuje „A“ stejně jako řez A–A; přejmenování detailu v panelu chybí. | K3 |
| Q-X6 | P2 | „Přidat všechny navržené kóty“ odmítlo 3 rozměry (60, 5, 8) – musely se naklikat ručně. | K1 |
| Q-X7 | P3 | Kusovník upozorní na chybějící čísla výkresů a materiály, ale radí textové příkazy (stejné jako B10d). | K9 |
| Q-X8 | P3 | Rozložený pohled sestavy: po rozložení je potřeba ručně přizpůsobit pohled. | K8 |
| Q-X9 | P3 | Výpočet ozubeného kola 10,5 s. | výkon, později |

**Matice pokrytí – co test vůbec nezkoušel** (55 zkoušek; tyto oblasti nejsou „prošlo“, do auditu K11 patří celé):
úplné vazby skic; ostatních 13 druhů ozubení a soukolí; pokročilé a mechanické vazby sestav; dynamika, síly, kvazistatika,
životnost; jiné typy řezů než plný; plošné modelování, tažení, šablonování, ořez a sešívání; proměnné, stavy, rovnice,
konfigurace; volný 2D CAD; WebGL gizmo, perspektiva, zebra a mapy křivosti (blokováno prostředím bez WebGL); nezávislé otevření
DWG v jiném CADu; textový průchod.

Co matice potvrzuje jako funkční v testované variantě: 29 z 55 zkoušek bez výhrad nebo s drobným omezením – skici, rotace,
pole, kroucené vysunutí, zaoblení a sražení, díry a závit M20×2, plech (ohyby, čtyři tvary, rozvin), rám z profilů s pokosy a svary,
sestava a souosost, normálie, statické kolize, výkresy (pohledy, řez, detail, uložení Ø30 H7 s tabulkou, drsnost, základna,
geometrická tolerance), DXF, nativní uložení, sdílení.


### 4.8 Report QA-2 (29. 11.) – reference, ozubení, řemenice, plochy; inventář 253 funkcí

Pokračování QA-1, jen myš a klávesnice, bez WebGL. Modely, deník a inventář jsou v repozitáři: **`website/testdata/qa2/`**.
Test sám říká, že nejde o úplné pokrytí: z 253 řádků inventáře je 226 netestovaných.

| ID | P | Nález | Reprodukce | Očekávání | Kde hledat / balík |
| --- | --- | --- | --- | --- | --- |
| **QA2-01** | P1 | **Skica na pomocné rovině nenásleduje změnu modelu.** Po změně výšky kvádru 20 → 30 se rovina posune, ale skica a odebrání zůstanou níže. Model je platný, a přitom špatně. | Kvádr 60×40×20 → rovina na horní ploše kolem hrany 30° → skica Ø12 → šikmé odebrání k dolní ploše s odsazením 5 → změnit výšku na 30. | Skica drží vazbu na rovinu. Je-li to záměrně statická kopie, říct to při založení. Test: změna rodiče → poloha skici i prvku. | skica na rovině (`plane` skici, pomocné roviny), přepočet historie, K17 |
| **QA2-02** | P1 | Šnekové kolo (m2, z30, q10; levé dvouchodé i pravé jednochodé): rychle platné, přesně 90 vadných ploch z 242. | Katalog ozubení → šnekové kolo. | Opravit generátor; rychlou kontrolu nevydávat za ověření pro export. | `cad/gears/*`, `cad/ext/gears*`, K4 |
| **QA2-03** | P1 | Uzavřít do tělesa odmítne jedinou uzavřenou plochu (plný anuloid): „Jedna plocha objem neuzavírá“. | Kružnice v XZ, střed (30, 0), Ø16 → plošná rotace 360° → Uzavřít do tělesa. | Uzavřená periodická plocha je objem; počet ploch o uzavřenosti nerozhoduje. | plochy – uzavření, K17 |
| **QA2-04** | P1 | Zesílení plného anuloidu selže (2 mm po normále i 0,5 mm proti). Stejná plocha s rotací 180° funguje. | Tentýž anuloid → Zesílit plochu. | Zesílení uzavřených ploch. | plochy – zesílení, K17 |
| **QA2-05** | P2 | Osa plošné rotace „Průsečnice dvou rovin“ přijme jen plochy tělesa; základní rovinu ze stromu nejde vybrat, bez tělesa hláška „odkaz na plochu vyžaduje těleso“. | Plošná rotace → osa → průsečnice dvou rovin. | Základní a pomocné roviny jako reference všude, kde se vybírá rovina. | `ref-field.tsx`, K17 |
| **QA2-06** | P2 | Katalog ozubení při vytvoření nabízí jen XYZ a šest směrů os; umístění odkazem (bod, hrana, plocha) až při editaci. | Katalog ozubení → nové kolo. | Stejné možnosti při vytvoření jako při editaci; umístění klikem (U1). | `components/cad/ext/gears*`, K9 |
| **QA2-07** | P2 | Záporná délka úsečky −5 se tiše přepíše na 0,001. | Skica → úsečka → délka −5. | Odmítnout nebo vysvětlit. | `sketcher.tsx`, K9 |
| **QA2-08** | P2 | Obdélník 30×20: panel nechá R15, náhled odpovídá R10 (podezření, B-rep neověřen). | Zaoblený obdélník, R větší než polovina kratší strany. | Formulář a geometrie se nesmí rozejít. | skica – obdélník, K9 |
| **QA2-09** | P3 | Dokončení skici pro plošnou rotaci samo spustí objemové vysunutí; nutné Storno. | Skica → Dokončit. | Nabídnout další operaci, nezakládat prvek sám (U5). | `settings.ts`, `cad-app.tsx`, K9 |
| **QA2-10** | P2 | Změna strany ořezu a Redo přepne pohled z Horního na Izometrii. | Ořez → změnit stranu → Zpět / Znovu. | Kamera se při Zpět / Znovu nemění. | historie, pohled, K9 |
| **QA2-11** | – | Průniková křivka vznikne bez chyby, ale v softwarovém náhledu nejde vidět. | Křivka průniku XY. | Ověřit s WebGL; křivky kreslit i v náhledu bez WebGL. | `viewport-soft.tsx`, K9 |
| **QA2-12** | P3 | Skica: po Zpět a následném výběru úsečky zmizí možnost Znovu (neizolováno). | viz deník. | Výběr nesmí mazat historii Znovu. | `sketcher.tsx`, K9 |

Co QA-2 potvrzuje jako funkční: rovina třemi body (kolineární vstup správně odmítnut), rovina pod úhlem, šikmé odebrání k vrcholu
a odsazeně od plochy, řetězové kolo 08B se třemi řadami (čtyři řady správně odmítnuty), šest profilů řemenic, šnek, hypoidní
pastorek a kolo, kuželové přímé a spirální kolo (aplikace sama uvádí, že boky jsou přibližné – platný B-rep není důkaz správného
záběru), půlanuloid se stěnou, STEP půlanuloidu, ořez před zesílením, změna pořadí v historii, Zpět a Znovu, prázdný průnik.

**Inventář 253 funkcí** (`website/testdata/qa2/CHECKLIST.csv`): tvorba 51, plochy 24, plech 20, svařence 13, nástroje 12,
zobrazení 19, data 31, reference 13, ukončení a směry vysunutí 20, body 17, ozubení 15, řemenice 6, plošná rotace 10. U každé
sloupce: běžný scénář, volby, neplatný vstup, zrušení, úprava, Zpět/Znovu, uložení, export, poznámka k obsluze. Je to hotová
kostra pro audit K11 – doplnit o skicu, výkres, 2D CAD, sestavu a nastavení (v inventáři zatím chybí).


### 4.9 Audit QA-3 (29. 11. – 3. 12.) – 772 příkazů GUI: 668 prošlo, 91 selhalo, 13 blokováno

Sedm balíků (300 MB, 1 611 modelů, 301 STEP, videa, snímky). V repozitáři je výtah a prioritní reprodukce:
**`website/testdata/qa3/`** (`REPORT_QA3_VYTAH.md` = rejstřík všech 91 selhání s ID). Balíky obsahují znovu i QA-1, QA-2, svařenec
a **soubory čelistí** (`.mncad` R0 i R2 – zákaznický podklad, do repozitáře nepatří; pro opravy A1, A2, E1–E3 jsou k dispozici).

Selhání podle oblastí: nastavení 21 · 2D CAD 22 · sestava 9 · tvorba dílu 7 · plochy 5 · nástroje 5 · soukolí 5 · výkres 4 ·
plech 3 · data 3 · skica 3 · ostatní 4. Třináct blokovaných není chyba CADu (8× chybí WebGL v testovacím prostředí).

**Co report žádá opravit před předáním výrobních dat** (vše P1, konkrétní reprodukce v `website/testdata/qa3/reprodukce/`):

| ID | Vada | Dopad |
| --- | --- | --- |
| B41 | Přejmenování proměnné nechá odkazy neplatné, export STEP projde zeleně. | STEP má 60×40×10 místo 80×40×10. |
| B32/B33 | Rozvin plechu ztratí výřezy; rohová úleva se objeví uprostřed tabule. | Špatný podklad pro pálení. |
| B37/B128/B130 | Export PDF/SVG hned po změně vydá starý list. | Stará revize, chybí číslo nebo skryté hrany. |
| B06 | Generátor soukolí přepíše otevřený stejnojmenný díl. | Změní se předchozí zakázka. |
| B02 | Rovina smí odkazovat sama na sebe. | Nekonečná přestavba, nejde uložit (P0). |
| B93/B94 | Vazba Kolmo hlásí falešný konflikt; Šířka přijme nesmyslné reference. | Špatně složená sestava. |
| B09 | Hypoidní soukolí má ve výchozí poloze průnik; šnekové kolo přesně neplatné. | Vadné díly z katalogu. |
| B134/B135 | Řezný seznam: UI 90°, CSV 0°. Kusovník: v CSV zmizí druh. | Tabulky pro výrobu si odporují. |

Průniky s dřívějšími reporty: ztráta kontextu sestavy (Q-B02), tabulka děr (Q-B04, Q-B05), šroub do zahloubení (Q-U08), šnekové
kolo (QA2-02), skica na pomocné rovině (QA2-01), automatické vysunutí (A7, QA2-09 – navíc B47: vypnutí v Nastavení nefunguje),
STEP po exportu (A2, B01, Q-B06 – navíc B26 u závitu a B122: „AP214“ zapisuje hlavičku AP242).

---

## 5. Vlastní pozorování výsledného výkresu (svařenec, A2, 1 : 2) proti předloze

Výkres prošel v aplikaci „0 překryvů, 0 křížení“, a přesto není strojařský. To je mezera kontrol.

| ID | Pozorování | Co má nástroj dělat |
| --- | --- | --- |
| C1 | Detail A (1 : 1) nemá jedinou kótu; koncový zápich, sražení 30°/45°, 2, 5, 39, 44 z předlohy v něm chybí. | Detail bez kóty = `⚠`. Kontrola R12 ho vykáže jako `CHYBÍ`. |
| C2 | Poznámky jsou rozházené po listu (dole vlevo „Technologie…“, uprostřed „Neoznačené svary…“), odkazové čáry jdou přes půl listu a přes izometrii. | Poznámky jen v bloku nad hlavičkou (R4), odkaz nesmí křížit jiný pohled; délka odkazu omezená. |
| C3 | Hlavní pohled je plný skrytých hran; předloha používá částečné řezy. | Nabídnout „částečný řez“ a „polovina pohled / polovina řez“ jedním klikem; skryté hrany výchozí vypnuté u pohledů, kde je řez. |
| C4 | Průměry (Ø85, Ø60,5) kótované odkazem v čelním pohledu na soustředné kružnice. | Průměry rotačních ploch kótovat přednostně v podélném pohledu nebo řezu; na soustředných kružnicích `⚠`. |
| C5 | V hlavičce chybí obecné tolerance, obecná drsnost, hrany. Drsnost Ra 12,5 je volná značka v pohledu. | R9a; obecná drsnost do hlavičky se značkou „(√)“. |
| C6 | Kóty namačkané u pravého konce (5 (2×), 39, 44) a krátké kóty 2, 4. | Automatické řazení kótových řad (nejkratší nejblíž), krátké kóty se šipkami zvenku. |
| C7 | Izometrie zabírá čtvrtinu listu, kótované pohledy jsou stísněné. | Rozvržení: izometrie menším měřítkem, prostor přednostně kótovaným pohledům. |
| C8 | Tolerance (H8, ±0,1, ±0,2) byly psané jako přípona textu. | Tolerance vybírat z nabídky u kóty (uložení / úchylky / ±), strukturovaně (R13). |
| C9 | Kontrolní tabulka 67 položek vznikla **mimo CAD**, ručně. | To je přesně R12 – musí to být funkce CADu (balík K2). |
| C10 | 7 položek „parametr sedí, kóta chybí“ (200, 200, 2, 82, 65, 65, hloubka 10), 4 položky nemodelované (drážka 12 P9, koncové profily), 1 nevyřešená (46). | Protokol je má vykázat sám; nedokótovaný výkres není hotový. |
| C11 | Řez A–A: šrafy v pořádku, ale značka drsnosti Ra 0,4 leží uvnitř díry. | Značka drsnosti se přichytává na obrys nebo na odkaz, ne do volné plochy. |

---

## 6. Zásady ovládání (UX) – podle nich se projde celá aplikace

Majitel: „Uživatel nebude vypisovat souřadnice. Chce kliknout, zanést, označit, vybrat.“

| # | Zásada | Jak se ověří |
| --- | --- | --- |
| U1 | **Poloha se zadává kliknutím** na geometrii (bod, hrana, střed, osa, plocha). Číslo se píše jen pro vzdálenost, úhel a rozměr. XYZ je až poslední možnost, schovaná pod „Přesně…“. | Každý formulář s polem souřadnic má i výběr klikem a ten je výchozí. |
| U2 | **Výběr je jistý**: předzvýraznění s popisem entity, cyklování překrývajících se kandidátů (Tab / kolečko), filtr druhu entity, lupa v hustých místech. | e2e se skutečnými kliky v hustém pohledu. |
| U3 | **Seznamy pro více položek zůstávají otevřené** do potvrzení, drží posun a fokus; najetí na řádek zvýrazní entitu. | e2e: vybrat 5 hran bez znovuotevření. |
| U4 | **Formulář se nehýbe**: varování mají vyhrazené místo, pole drží fokus a hodnotu při překreslení, žádná ztráta znaků při rychlém psaní. | e2e: psaní 30 znaků při přepočtu. |
| U5 | **Nic se nepotvrdí samo.** Rozpracovaný příkaz se při přechodu jinam zahodí nebo se zeptá. | e2e: skica → nabídka vysunutí → Rotovat. |
| U6 | **Jedno pole, jeden význam.** Neúčinná pole se skryjí; hodnota přežije změnu režimu. | Průchod všech formulářů s přepínačem režimu. |
| U7 | **Hlášky mluví jazykem GUI.** Žádné textové příkazy v hláškách pro člověka; místo nich tlačítko „Opravit“ nebo cesta v nabídce. | Průchod všech hlášek jádra. |
| U8 | **Stav výpočtu je vidět.** „Počítám“, staré hodnoty šedé, průběh u dlouhých operací, zrušení funguje. | – |
| U9 | **Chytrá kóta**: jeden nástroj, podle kliknutého pozná průměr / rádius / vzdálenost / úhel / hloubku a nabídne varianty; tolerance a uložení z nabídky. | e2e kótování dílu jen myší. |
| U10 | **Výkres se zakládá sám správně**: návrh formátu a měřítka, pohledy, hlavička s obecnými tolerancemi z nastavení, tlačítko „Dokótovat“ a panel „Co chybí“ s klikem na prvek. | – |
| U11 | **Výchozí hodnoty z kontextu**: materiál z dílu, norma tolerance z nastavení firmy, třída závitu 6H/6g, uložení H7. | – |
| U12 | **Každá akce má cestu myší.** Co jde textem, jde i klikem (svařenec ze sestavy, značka svaru v sestavě, vlastní závit). | Porovnání seznamu textových příkazů s nabídkami. |

Postup auditu (balík K11): 1) mapa všech nástrojů pásu karet a formulářů; 2) každý projít podle U1–U12 skutečnou myší a klávesnicí
(e2e, ne volání API); 3) nálezy do tabulky; 4) opravy po skupinách; 5) nezávislý oponent zopakuje průchod.

---

## 7. Balíky práce

Každý balík: nejdřív reprodukce na aktuálním `main`, pak oprava u příčiny, regresní test, e2e myší a klávesnicí, oponent, zápis.
Pravidla práce platí stejná jako dosud: žádné falešné zelené, podklady zákazníků se necommitují, neutrální názvy.

### K1 – Pravidla R8–R11 v nástroji (jádro vlny)
0a. **Tabulky podle R22**: tabulka údajů ozubení u agenta povinná a vpravo nahoře (dnes volitelná, nad razítkem), pro všechny druhy kol z katalogu; kusovník na výkresu sestavy; tabulky se nepočítají do limitu 5 řádků; v GUI vložení jedním klikem.
0. Kontrola vychází z **výsledného tělesa** (plochy, hrany, osy B-repu), ne z historie prvků: pomocná tělesa, ořezové kvádry a zaniklé úseky se nekótují; R a Ø téže plochy jsou jedna kóta; souřadnicové určení obrysu se uznává (E2). „Přidat všechny navržené“ musí opravdu přidat všechny, nebo říct proč ne (Q-X6).
1. `dim-check.ts`: párování kót **podle entity** (asociace kóty na hranu, plochu, prvek), ne podle čísla v textu. `expectedDims` doplnit o sražení, zaoblení, zápichy, drážky, polohy děr k základnám, hloubky.
2. Nový audit „úplnost a tolerance“ vedle `auditDoc` (`drawing-notes-rules.ts`): kódy `drawing.dims-incomplete` (agent: `✗`), `drawing.title-tolerances-missing` (`✗`), `drawing.dim-untoleranced-functional` (`⚠`/`✗` podle prvku), `drawing.fit-nonstandard` (`⚠`), `drawing.thread-class-missing` (`✗`), `drawing.detail-without-dims` (`⚠`).
3. Hlavička: povinná pole obecných tolerancí (délky a úhly, geometrie), obecná drsnost, hrany; výchozí z Nastavení firmy. Agent bez nich neexportuje.
4. Tolerance jako strukturovaný údaj kóty (uložení / úchylky / ± / mezní rozměry); přípona textem se u agenta nepočítá.
5. Přednostní uložení: tabulka ISO 286 přednostních uložení a nápověda nejbližšího.
6a. „Výrobní dokumentace“ pro všechny vyráběné díly sestavy, ne jen otevřené v záložce; předem seznam zpracovaných a vynechaných (Q-U11). Počítadlo kontroly kót do opravy pojmenovat „pokrytí známých parametrů“ (Q-U09).
6. Příkazy pro agenta: `výkres dokótovat` (doplní chybějící), `výkres kontrola úplnosti`, `výkres tolerance <kóta> H7`, vše i v GUI (panel „Co chybí“).
7. Sestavový list a svařenec (B08).
8. Návod pro AI, tahák, nápověda CLI, `schema-pro-ai.md`, překlady.
9. Výstupní brána R19–R21: příkaz, který exportovaný PDF/DXF/DWG přečte zpět a porovná počty kót, šipek, značek a textů s listem; porovnání revize sdíleného snímku s projektem; stav „pracovní“ se seznamem otevřených bodů.
Akceptace: korpus 10 dílů – agent bez dokótování nedostane export; po `výkres dokótovat` je n/n a oponent nenajde nekótovaný prvek; přepsaný text kóty neprojde.

### K2 – Kontrolní výkres a protokol 1 : 1 (R12, R13)
1. Datový model „soupis předlohy“: položky `kóta | tolerance | drsnost | text | odkaz | úprava | razítko | kusovník | hmotnost`, každá s ID, hodnotou, pohledem, čitelností (`jisté / pravděpodobné / nečitelné`).
2. Zdroje soupisu: a) automaticky z DWG/DXF/vektorového PDF (`reference/extract.ts` už umí kóty; doplnit texty, drsnosti, razítko); b) ručně u fotografie – agent příkazem `předloha položka …`, člověk klikáním do obrázku předlohy vedle výkresu.
3. Kontrolní výkres: list, na který se podle soupisu vloží stejné kóty na stejné entity (hodnota z geometrie).
4. Porovnání položku po položce, stavy `SHODA / NESHODA / CHYBÍ / NEČITELNÉ`, u kót tolerance shody; kusovník řádek po řádku; hmotnost.
5. GUI panel „Kontrola podle předlohy“: tabulka, klik na řádek zvýrazní kótu na výkresu i místo v předloze, filtr na neshody.
6. Výstup: protokol CSV a PDF (stejný tvar jako ruční tabulka 67 položek z testu GUI-B), vodoznak „pracovní – neověřeno“, dokud nejsou všechny položky `SHODA` nebo `NEČITELNÉ`.
7. Vynucení u agenta: dokument s předlohou (příkaz `předloha …`, podklad ve skice, import cizího výkresu) bez protokolu neexportuje jako hotový.
Akceptace: na svařenci z testu GUI-B dá nástroj sám tutéž tabulku (67 položek, stejné stavy) jako ruční CSV.

### K3 – Kóty: správná čísla a umístění (A1, A9, B07, C4, C6, C11, Q-B04, Q-U12b–d, E1, Q-X5)
**Kóta v detailu musí dát skutečnou hodnotu při každém měřítku detailu (E1).** Detail má vlastní písmeno, ne stejné jako řez (Q-X5).
Tabulka děr: 4 jedinečné polohy = 4 kusy (Q-B04). Po vložení kóty žádné čekání na Enter, které blokuje další výběr.
Přesné extrémy křivek; rádiusová kóta na viditelném úseku; výběr entit (U2); chytrá kóta (U9); řazení kótových řad; krátké kóty; přichycení značek drsnosti.

### K4 – Přesná platnost: nativní geometrie i STEP (A2, B01, Q-B01, Q-B03, Q-B06)
Dvě části. **a) Nativní geometrie:** skořepina na úkosu (Q-B01) a drážka tečně k válci (Q-B03) musí být přesně platné; změna parametrů a potlačení/obnovení nesmí stav zhoršit. Rozpor „rychlá platná × přesná neplatná“ ukázat hned u prvku a před každým výstupem. Totéž pro prvky z katalogu: šnekové kolo dává 90 vadných ploch (QA2-02) – přesná kontrola každého druhu kola a řemenice z katalogu jako test. **b) Export:** přesná kontrola po komponentách i u velkých sestav (dnes se nad 400 ploch přeskočí – Q-B06); přeskočená kontrola = stav „neověřeno“, ne zelená. Přijetí: stejný nativní soubor je přesně platný před exportem i po načtení STEP zpět.
Reprodukce na torusu z rotace a na sloučeném svařenci; hledat ve způsobu zápisu (p-křivky, tolerance, `SameParameter`), ne obcházet; protokol s čísly ploch a hran; round-trip test v korpusu.

### K5 – Oblouky ve výkresu (A3)
Analytické oblouky nebo adaptivní dělení; zneplatnění mezipaměti při změně kvality; kontrola v PDF, DXF, SVG.

### K6 – Závity (B02, R11)
Vlastní průměr a stoupání, katalog do M100, třída povinná, shodná validace režimů, oprava „Tažení po šroubovici“ (poloměr 29 bez účinku, rozpor doporučení), kóta hloubky závitu jedním klikem.

### K7 – Svary a technické značky v exportu (B03, B04, Q-B05)
Značky (zahloubení, svar, průměr, drsnost) stejné v GUI, PDF, DXF a DWG; znak, který písmo PDF nemá, se nesmí tiše vypustit – vykreslit jako křivky nebo `⚠`. Test: každá značka z nabídky na list → export → hledat ve všech čtyřech výstupech.
Koutový svar po oblouku a na sedle; hláška s důvodem; značka ISO 2553 na výkresu sestavy; symboly v PDF.

### K8 – Sestava a svařenec (B05 + Q-B02, B09, B10a, B10b, Q-B07, Q-U06, Q-U07, kolize při slučování)
**První v pořadí celé vlny: ztráta kontextu sestavy (Q-B02)** – obě cesty (přejmenování + Tab; nový výkres + zavřít) jako e2e; přijetí: návrat zachová 13 komponent a úpravu dílu, i po uložení a otevření. Dále názvy a čísla dílů ve STEP a zpět (Q-B07), zrcadlení komponenty s náhledem a volbou geometrického zrcadlení (Q-U07).
Kontext úpravy; odvozený díl ze sestavy; názvy v kusovníku; panel komponenty; `⚠` při slučování s průnikem.

### K9 – Formuláře (A4, A6, A7, A8, A10, B06, B10c–f, Q-U01–Q-U05, Q-U10, Q-U12a)
Předvýběr určuje počátek (Q-U02), přichytávání a rozteč u tvarů plechu (Q-U04), kóty primitiv ve skice (Q-U01), hláška kola s mezí (Q-U03), hmotnost v gramech (Q-U10), seznam tisíce hran do 1 s (Q-U12a). Umístění kola z katalogu odkazem už při vytvoření (QA2-06); žádné tiché přepsání hodnoty (QA2-07, QA2-08, A4); kamera se při Zpět/Znovu nemění (QA2-10); křivky v náhledu bez WebGL (QA2-11).
Podle zásad U3–U8. Společné komponenty opravit jednou (`ref-field.tsx`, formulářový rám).

### K10 – Import husté sítě (A5)
Referenční síť bez převodu na B-rep, průběh, cíl 400 tisíc trojúhelníků do 10 s.

### K11 – Audit ovládání celé aplikace (U1–U12)
Kostra: inventář 253 funkcí z QA-2 (`website/testdata/qa2/CHECKLIST.csv`) + matice 55 zkoušek QA-1; doplnit skicu, výkres, 2D CAD, sestavu, nastavení.
Viz kapitola 6. Výstup: tabulka nálezů a opravy.

### K12 – Výkres jako strojařský (C1–C3, C5, C7, E3, R16–R18)
Osy a značky středu pro všechny rotační plochy a oblouky včetně toru a oříznutých oblouků, automaticky i ručním nástrojem s vazbou na geometrii (E3, R16). Druhy a tloušťky čar podle významu (R17). Závorky jen u pomocných kót, hlídání uzavřených řetězců (R18).
Částečný řez jedním klikem, skryté hrany, rozvržení s předností kótovaných pohledů, poznámky jen nad hlavičkou i u člověka jako výchozí umístění.

### K16 – 2D editor a cesta DWG tam a zpět (E4, E6, E7; E5 v K5)
Šipky po importu DWG (test: stejný počet šipek před a po), skládané tolerance bez překryvu, výběr oknem z klávesnice. Cíl: nativní výkres → DWG → 2D editor → PDF beze ztráty jediné kóty, šipky a značky. Dlouhodobě ale nemá být důvod do 2D editoru utíkat (K3, K5, K12).

### K17 – Reference a plochy (QA2-01, QA2-03, QA2-04, QA2-05)
**Asociativita skici na pomocné rovině (QA2-01) je P1** – po změně rodiče musí skica i prvek následovat; test na všech druzích rovin (odsazená, pod úhlem, třemi body, tečná). Uzavření a zesílení uzavřených periodických ploch (anuloid, koule). Základní a pomocné roviny vybratelné všude, kde se vybírá rovina, i ze stromu.

### K15 – Normálie do díry (Q-U08)
Rozpoznat stupňovitou díru (průvrt + zahloubení / zápustné), navrhnout šroub podle průvrtu, zkontrolovat hlavu proti zahloubení a délku proti závitu, ukázat návrh před potvrzením, rychlá nabídka se všemi velikostmi knihovny. Přijetí: Ø4,5 + zahloubení Ø8×4,4 → nabídka M4 s dosednutím hlavy.

### K13 – Živý sdílený odkaz (společná práce v reálném čase)
Celé zadání, výklad L1–L12, technické řešení, etapy L0–L5 a zkoušky jsou v kapitole 11.

### K14 – Přepočet výkresu po změně modelu (R15)
Viz kapitola 12. Malý balík; je předpokladem K13 (L12) a souvisí s K1.

---

## 8. Pořadí

| Krok | Co | Proč teď |
| --- | --- | --- |
| 0 | Dokončit rozdělané: vlna 22 kolo 7b (stopy g, v, d), 3 selhání e2e (`cad-w22-d` 2×, `cad-w22-v` 1×), vlna 23 kolo 5 (obcházení), celá zkouška, `CAD-M1-OPRAVY.md`. | Jinak se nové změny míchají s nedokončenými. Viz `PREDANI-CAD.md`. |
| 1a | **K8 – ztráta kontextu sestavy (Q-B02).** | Ničí rozpracovanou práci; potvrzeno opakovaně ve dvou reportech. |
| 1b | K4 (přesná platnost nativní geometrie a STEP) a K3 (A1 a **E1** špatné číslo kóty, Q-B04 tabulka děr), K7 značky v PDF (Q-B05). | P1: neplatný výstup a špatný údaj na výkresu. |
| 1c | K15 šroub do díry (Q-U08). | P1: vloží nepasující díl bez ptaní. |
| 1d | **K17 – skica nenásleduje pomocnou rovinu (QA2-01).** | P1: model je po úpravě tiše špatně, a přitom „platný“. |
| 2 | K1 (R8–R11). | Hlavní požadavek majitele. Potřebuje K3 (výběr entit, asociace). |
| 3 | K2 (protokol 1 : 1). | Staví na K1 a na `reference/*`. |
| 4 | K6, K7, K8. | Bez nich nejde svařenec z testu dokončit. |
| 5 | K9, K5, K10, K12. | Obsluha a vzhled. |
| 6 | K11 audit ovládání + zapracování dalších reportů. | Průběžně doplňovat. |
| 7 | Závěrečná zkouška: oba testy GUI-A a GUI-B zopakovat od nuly myší a klávesnicí a porovnat s reporty. | Jediný důkaz, že nálezy zmizely. |
| 8 | **K14 přepočet výkresu** (kapitola 12) – lze zařadit už ke kroku 2, je to malý balík a živá spolupráce na něm stojí. | Základ chování výkresu. |
| 9 | **K13 živý odkaz** (kapitola 11), po etapách L0–L5. | Nová funkce; velká. Začít rozborem L0 souběžně s kroky 1–3, stavět až na opraveném jádru. |

Rozsah: 17 balíků, z toho K1, K2 a K13 velké (každý několik kol oprav a oponentur), ostatní střední až malé.

---

## 9. Co je potřeba od majitele

- ~~Balík k reportu QA-1~~ **přišel 29. 11.**; modely a reprodukce jsou v `website/testdata/qa1/`. Zbylé exporty (STEP sestavy 7 MB, PDF, DXF) se vytvoří znovu z modelů. Stále chybí **`.mncad` obou čelistí** (R0 i výkresy R2) – majitel je dohledá a dodá na konec; do té doby se A1, A2, E1–E3 reprodukují na náhradní geometrii (oblouk R250 oříznutý, torus z rotace, detail 2 : 1).
- **Reprodukční soubory nahrát znovu** na začátku dalšího kola (kontejner se mezitím smaže): zip testu svařence (`.mncad` sestavy a sloučeného dílu, STEP, výkres, kontrolní CSV, fotografie) a `.mncad` obou čelistí (v prvním reportu byly jen odkazy; soubor s neplatným STEP je potřeba pro K4).
- Podklady zákazníků (fotografie předlohy, modely) zůstanou jen v `website/.local/` a ve scratchpadu. Do repozitáře, testů ani commitů nepůjdou; testy si vytvoří náhradní neutrální geometrii se stejnou vlastností (torus z rotace, oblouk R250 oříznutý, sedlo na válci).
- Rozhodnutí, která mají výchozí hodnotu v kapitole 2 (lze změnit jednou větou): norma obecných tolerancí v hlavičce; zda má být nestandardní tolerance na lícovaném průměru chyba, nebo jen upozornění; jak přísně u poloh děr.

---

## 10. Příjem dalších reportů

Každý nový report se zapíše sem a jeho nálezy se zařadí do kapitoly 4 (nové ID), do průniků 4.4 a do balíku v kapitole 7.

| Datum | Podklad | Stav |
| --- | --- | --- |
| 28. 11. | GUI-A: report „rekonstrukce čelistí ze skenu“ (PDF, 5 stran) | zapracováno: A1–A10 |
| 28. 11. | GUI-B: zip „svařenec z fotografií“ (report, CSV 67 položek, výkres, modely) | zapracováno: B01–B10, C1–C11 |
| 28. 11. | Zadání majitele: úplné kótování, tolerance, uložení, závity, kontrolní výkres | zapracováno: R8–R14, K1, K2 |
| 28. 11. | Zadání majitele: živý sdílený odkaz, řízení pohledu, odloučení; přepočet výkresu po změně modelu | zapracováno: kapitoly 11 a 12, balíky K13 a K14 |
| 28. 11. | Rozhodnutí majitele k živému odkazu: Supabase Realtime, QR u obou odkazů, až 10 účastníků, více odkazů | zapracováno: 11.7 |
| 29. 11. | QA-1: report „GUI · geometrie · sestavy · výkresy · exporty“ (PDF, 15 stran, 19 nálezů) – jen PDF, bez balíku souborů | zapracováno: 4.5 (Q-B01–Q-B07, Q-U01–Q-U12, Q-P1), průniky 4.4, balíky K1, K3, K4, K7, K8, K9, K15, pořadí |
| 29. 11. | Čelisti – revize výkresů R2 (PDF, 7 stran) | zapracováno: 4.6 (E1–E10), pravidla R16–R21, K16 |
| 29. 11. | Zip s daty QA-1 (modely, reprodukce, registr, matice 55 zkoušek, protokol) + znovu svařenec | zapracováno: 4.7 (Q-X1–Q-X9, neotestované oblasti), data v `website/testdata/qa1/` |
| 29. 11. | QA-2: zip (report, deník, inventář 253 funkcí, 17 modelů) | zapracováno: 4.8 (QA2-01–QA2-12), K17, data v `website/testdata/qa2/` |
| 29. 11. | Zadání majitele: tabulka údajů ozubení vpravo nahoře, kusovník – výjimky z limitu řádků | zapracováno: R22, K1 |
| 3. 12. | Audit QA-3: 7 balíků (772 příkazů, 91 selhání); obsahuje i soubory čelistí | zapracováno: 4.9, kolo oprav 1 (kap. 13), data v `website/testdata/qa3/` |

---

## 11. Nová funkce: živý sdílený odkaz – společná práce v reálném čase (balík K13)

### 11.1 Zadání majitele (28. 11. 2026, zkráceno)

> Ke sdílenému odkazu by mohl být ještě sdílený odkaz **live**, zase zkrácený. Když budeme dva kreslit, jeden něco nakreslí, pošle
> druhému odkaz a na live bude stoprocentně v reálném čase vidět model, výkres a všechno – celá rozpracovaná plocha, všechna okna.
> Oba můžou pracovat víceméně nezávisle, ale já to pošlu kolegovi: „tady to mám rozpracované, co si myslíš o tomhle rozměru“ –
> a on mi ho nediktuje, rovnou ho tam změní. Ne že to uvidím za 5 vteřin nebo až kliknu na aktualizovat. Uvidím to naprosto živě,
> jak to upravuje – jako kdyby mi sdílel obrazovku, jen s tím rozdílem, že můžeme oba pracovat na jednom modelu.
> Abychom se nehádali: buď má řízení on, nebo já, nebo někdo třetí (co se týče pohledu – jeden řídí, druhý kouká), anebo každý
> pracuje zvlášť, ale cokoliv vysunu, přepíšu, upravím, se automaticky živě změní i jemu. Ještě tlačítko **odloučit** a začít
> vlastní vývojovou větev – přepne se z live odkazu na klasický sdílený odkaz.
> Nepodcenit, detailně otestovat, musí to být fakt cool a uživatelsky skvělé. Navíc tak 4 tlačítka, mimo lištu, schovatelná
> šipkou, aby nepřekážela. Dobré na telefonu i na počítači, i v kombinaci počítač + telefon.

### 11.2 Závazný výklad (L1–L12)

| # | Požadavek | Co znamená „splněno“ |
| --- | --- | --- |
| L1 | **Živý odkaz je krátký.** | Stejný tvar jako dnešní `mnastrojarna.cz/s#KÓD`, např. `mnastrojarna.cz/l#KÓD` (10 znaků). Obsah je šifrovaný, klíč je jen v odkazu, server ho nevidí (jako dnes). |
| L2 | **Skutečně v reálném čase.** | Potvrzená změna (rozměr, vysunutí, kóta) je u kolegy do 300 ms + jeho přepočet. Rozpracované věci (tažení bodu skici, psaní do pole, otáčení pohledu, kurzor) se přenášejí průběžně, zpoždění do 150 ms. Žádné tlačítko „aktualizovat“. |
| L3 | **Vidí se všechno.** | Model, skica, sestava, výkres, všechny záložky dokumentů a otevřené panely. Každý účastník má jméno a barvu; je vidět jeho kurzor, výběr, na které záložce je a který prvek právě upravuje. |
| L4 | **Oba upravují jeden model.** | Úpravy obou se slévají bez ztráty. Dva lidé mění různé prvky → platí obojí. Dva mění totéž pole → platí pozdější a první dostane viditelnou zprávu „Petr změnil 20 → 22“ s možností vrátit. |
| L5 | **Řízení pohledu.** | Tři režimy: *Každý sám* (výchozí) · *Vedu já* (ostatní vidí můj pohled, záložku, přiblížení, výběr – jako sdílená obrazovka) · *Sleduji Petra*. Řízení jde předat, vyžádat i převzít; sledující se kdykoliv jedním klikem „pustí“. Řídit může kdokoliv z účastníků, i třetí. Sledování neblokuje úpravy. |
| L6 | **Odloučit.** | Tlačítko „Odloučit“ udělá z aktuálního stavu vlastní kopii: odpojí se od živé relace a dostane klasický sdílený odkaz (snímek). Ostatní pokračují. Živá relace se tím nemění. |
| L7 | **Čtyři tlačítka mimo lištu.** | Plovoucí panel: ① účastníci (kolečka s iniciálami, stav spojení) ② řízení pohledu (Každý sám / Vedu / Sleduji) ③ pozvat (kopírovat odkaz, QR kód pro telefon) ④ odloučit / ukončit. Panel jde schovat šipkou do malého jazýčku a zase vysunout; jde přetáhnout jinam. Nepřekrývá výkres ani formuláře. |
| L8 | **Telefon i počítač.** | Na telefonu spodní lišta s týmiž čtyřmi funkcemi, ovládání palcem; připojení přes QR kód. Kombinace počítač + telefon je testovaný případ (jeden kreslí na počítači, druhý ukazuje a mění rozměr z telefonu). |
| L9 | **Práva a bezpečnost.** | Dva odkazy: *k úpravám* a *jen k nahlížení*. Kdo má jen nahlížecí, nemůže změny podvrhnout (změny jsou podepsané klíčem, který je jen v odkazu k úpravám). Zakladatel může relaci ukončit, odkaz zneplatnit a účastníka odebrat. Platnost odkazu jako u běžného sdílení. |
| L10 | **Výpadek spojení neznamená ztrátu práce.** | Při výpadku pracuje každý dál u sebe; po obnovení se změny slijí. Stav spojení je pořád vidět (zelená / oranžová „obnovuji“ / šedá „offline“). Pozdě příchozí dostane celý aktuální stav. |
| L11 | **Zpět vrací jen moje kroky.** | Ctrl+Z nevrátí kolegovu práci. Historie ukazuje, kdo co změnil. |
| L12 | **Výkres žije s modelem.** | Viz kapitola 12 – změna modelu od kohokoliv zneplatní výkres všem a všem se nabídne přepočet. |

### 11.3 Technické řešení – co platí už teď a co rozhodne rozbor L0

**Pevná omezení:** web je statický export na sdíleném hostingu s PHP 5.6 → žádný vlastní server s trvalým spojením. Dnešní
sdílení (`website/src/cad/share*.ts`, `public/cad/share/index.php`, `store.php`) ukládá šifrovaný snímek a čte ho jednou.
Dotazování PHP po vteřině není „real-time“ a zadání ho výslovně vylučuje.

**Přenos (od nejvhodnějšího):**

| Varianta | Jak | Pro | Proti |
| --- | --- | --- | --- |
| **A – služba s WebSocketem (doporučeno): Supabase Realtime** | Prohlížeč se připojí na kanál relace (Broadcast + Presence). Zprávy jsou šifrované už v prohlížeči, služba je jen přeposílá. | Supabase je v plánovaném stacku projektu; funguje za firewallem i na mobilních sítích; nízké zpoždění; nic se neprovozuje. | Potřebuje projekt Supabase a veřejný klíč (od majitele); limity tarifu (počet spojení a zpráv – ověřit v L0); závislost na třetí straně. |
| B – přímé spojení prohlížečů (WebRTC) | Navázání přes `store.php`, pak data přímo mezi účastníky. | Nejnižší zpoždění, data nejdou přes nikoho. | Na části sítí (mobilní operátoři, firemní sítě) se bez prostředníka TURN nespojí → musel by se platit a provozovat. Více účastníků = síť spojení každý s každým. |
| C – vlastní malý server (Node / Cloudflare) | Vlastní přeposílač zpráv. | Plná kontrola. | Provoz, cena, další nasazování. |
| D – PHP dotazování | `store.php` po 1 s. | Nic nového. | Není real-time. **Jen jako nouzový režim** „omezené spojení“, pokud A spadne. |

Doporučení: **A jako hlavní, D jako nouzový režim**, B případně později jako zrychlení. Kód přenosu za jedním rozhraním
(`LiveTransport`), aby šel vyměnit.

**Co se přenáší:** nikdy geometrie, vždy jen **dokument** (strom prvků, skici, sestava, listy výkresu, kóty) – každý prohlížeč si
model přepočítá svým jádrem, stejně jako dnes po otevření odkazu. Dvě vrstvy:
1. *Trvalá vrstva* – změny dokumentu. Slévání bez konfliktů po položkách (prvek, entita skici, kóta, pole hlavičky mají vlastní ID;
   pro každé pole platí poslední zápis, pořadí prvků drží řazení, které snese souběžné vkládání). Hotová knihovna pro to (Yjs)
   nebo vlastní lehké řešení nad dnešním úložištěm dokumentu – **rozhodne L0** podle toho, jak je dnes udělaná historie a Zpět.
2. *Prchavá vrstva* – kurzory, výběr, kamera, aktivní záložka, rozpracovaný formulář, tažení ve skice. Neukládá se, posílá se
   20–30× za vteřinu s omezením toku; ztráta zprávy nevadí.

**Stav pro pozdě příchozí a po odchodu všech:** průběžný šifrovaný snímek do stávajícího `store.php` (např. každých 30 s a při
odchodu) + dorovnání od připojených účastníků.

**Rizika, která musí L0 a zkoušky pokrýt:**
- *Stejná verze aplikace u všech.* Různé verze jádra dají různou geometrii. Při připojení porovnat verzi; liší-li se, vyzvat k obnovení stránky.
- *Stejný výsledek přepočtu.* Odkazy na hrany a plochy (otisky entit) musí u obou vyjít stejně; jinak se zaoblení u kolegy chytí jinam. Test: po každé operaci porovnat otisk geometrie (objem, počet ploch, revize `r·…`) mezi účastníky a při neshodě `⚠` oběma.
- *Souběžné úpravy téhož prvku*, smazání prvku, který druhý právě upravuje, souběžná úprava jedné skici.
- *Těžké modely a telefon.* Telefon přepočítává pomaleji. Etapa L4: telefon může místo vlastního přepočtu dostat hotovou síť od počítače kolegy („lehký divák“).
- *Zpět* po cizí změně téhož pole; *dlouhý výpadek* a slití dvou odlišných větví.
- *Soukromí:* jména účastníků jen v relaci; nic nešifrovaného mimo prohlížeč; nahlížecí odkaz nesmí umět zapisovat.
- *Limity služby* při rychlém tažení (omezit tok, slučovat zprávy).

### 11.4 Jak to má vypadat a chovat se (návrh ovládání)

- **Spuštění:** v dialogu Sdílet vedle „Odkaz (snímek)“ nová volba **„Živě“** → hned vznikne odkaz a QR kód, panel živé relace vyjede. Jedno kliknutí, žádné nastavování.
- **Příchod kolegy:** otevře odkaz, zadá jméno (zapamatuje se), vidí model. U prvního účastníka krátké oznámení „Petr se připojil“.
- **Plovoucí panel (4 tlačítka):** kolečka účastníků · přepínač řízení · pozvat · odloučit/ukončit. Sbalení šipkou do jazýčku u okraje; na telefonu spodní lišta nad stávajícím spodním panelem.
- **Kdo co dělá:** barevný rámeček kolem prvku ve stromu a kóty na výkresu, které kolega právě upravuje, s jeho jménem; jeho kurzor v 3D i na výkresu; u záložky dokumentu barevná tečka, kdo na ní je.
- **Sledování:** klik na kolečko kolegy = „Sledovat“. Okraj plochy dostane jeho barvu a štítek „Sleduji Petra – pustit“. Jakýkoliv můj zásah do pohledu sledování ukončí (s možností vrátit se).
- **Vedení:** „Vedu“ → ostatním nabídka „Jana vede – sledovat?“ (nenutit; výchozí pro nově příchozí je sledovat toho, kdo vede).
- **Ukázat prstem:** dlouhý stisk / Alt+klik udělá u všech krátké „pípnutí“ – kroužek na místě („tenhle rozměr“). Malá věc, která nahradí půlku vysvětlování.
- **Souběžná změna téhož pole:** zpráva u pole se jménem a hodnotami, tlačítko „Vrátit moji“.
- **Odloučení:** potvrzení jednou větou („Vznikne vaše kopie, živá relace běží dál“), pak běžný sdílený odkaz na kopii.
- **Konec relace:** zakladatel „Ukončit pro všechny“; ostatním zůstane poslední stav jako místní kopie.

### 11.5 Etapy

| Etapa | Obsah | Hotovo, když |
| --- | --- | --- |
| **L0 – rozbor** | Jak je dnes uložen dokument, historie a Zpět; kudy vedou všechny zápisy (GUI, textové příkazy, agent); volba slévání (knihovna × vlastní); ověření limitů a zpoždění varianty A na skutečné síti (počítač + telefon na datech); návrh protokolu a šifrování; návrh panelu (obrázek). | Písemný návrh + měření zpoždění; rozhodnutí o variantě. |
| **L1 – živé nahlížení** | Jeden upravuje, ostatní živě vidí model, výkres, záložky, kurzor, kameru (sledování). Odkaz k nahlížení, QR, panel, telefon. | Dva prohlížeče: změna u jednoho je u druhého do 300 ms + přepočet; tažení bodu skici plynulé. |
| **L2 – společné úpravy** | Oba upravují; slévání, souběh, Zpět jen vlastních kroků, kdo co upravuje, zprávy o přepsání. | Zkouška souběhu (níže) bez ztráty a bez rozdílu stavů. |
| **L3 – řízení a odloučení** | Vedu / Sleduji / předat / vyžádat, ukázat prstem, Odloučit, Ukončit, odebrat účastníka. | Tři účastníci, střídání vedení. |
| **L4 – telefon a slabé spojení** | Spodní lišta, lehký divák, nouzový režim, výpadky a znovupřipojení. | Počítač + telefon na mobilních datech, vypnutí Wi-Fi uprostřed tažení. |
| **L5 – agenti** | Agent (CLI / konzole) se může připojit do živé relace jako účastník se jménem; jeho změny jsou vidět stejně. Platí pro něj všechna pravidla R1–R14. | Člověk sleduje, jak agent kótuje. |

### 11.6 Zkoušky (nepodcenit)

- **Automatické se dvěma až třemi prohlížeči naráz** (Playwright, více kontextů; jeden s emulací telefonu): každá operace u A → porovnat stav dokumentu a otisk geometrie u B a C.
- **Souběh:** A a B mění totéž pole ve stejném okamžiku; A maže prvek, který B upravuje; oba kreslí do jedné skici; A přesouvá kótu, B mění model; 200 náhodných operací od každého → stavy se musí shodnout.
- **Síť:** uměle 200 ms / 1 s zpoždění, 5 % ztráty, výpadek 30 s, znovupřipojení, zavření karty uprostřed operace, pozdě příchozí u velkého modelu.
- **Zpoždění:** měřit čas od potvrzení u A po zobrazení u B; mez L2.
- **Práva:** nahlížecí odkaz nesmí zapsat ani podvrženou zprávou; po zneplatnění odkazu se nikdo nepřipojí.
- **Verze:** rozdílná verze aplikace → výzva, ne tichý rozjezd.
- **Ovládání:** panel nepřekáží (sbalení, přetažení), telefon na výšku i na šířku, ovládání jednou rukou.
- **Oponent:** nezávislá kontrola se snaží dostat dva účastníky do rozdílného stavu.

### 11.7 Rozhodnutí majitele (28. 11. 2026) a co ještě chybí

Rozhodnuto:
- **Přenos přes Supabase Realtime** (varianta A) – schváleno.
- **QR kód u obou druhů odkazu** – u živého i u běžného (statického) sdíleného odkazu. Běžný dialog Sdílet tedy dostane QR kód také (malý samostatný úkol, lze udělat dřív než živý odkaz).
- **Návrh ovládání z 11.4 schválen** (plovoucí panel se 4 tlačítky, řízení pohledu, ukázat prstem, odkaz jen k nahlížení).
- **Až 10 účastníků naráz**, odkazů může být víc (více pozvánek do téže relace, každá k úpravám nebo jen k nahlížení, každá jde zneplatnit zvlášť).

Důsledky pro návrh (zapracovat v L0):
- 10 účastníků × prchavá vrstva 20–30 zpráv/s by přesáhlo běžné limity služby → tok kurzorů a kamery omezit podle počtu lidí (2 lidé 30/s, 10 lidí 5–10/s), kameru posílat jen tomu, kdo sleduje, a zprávy slučovat. Limity tarifu Supabase (souběžná spojení, zprávy za vteřinu, velikost zprávy) změřit a zapsat.
- Panel účastníků pro 10 lidí: 3–4 kolečka + „+6“, rozbalovací seznam; barvy rozlišitelné pro 10 lidí.
- Zkoušky: přidat případ s 10 připojenými (8 nahlížejících, 2 upravují) a měření zpoždění při něm.
- Více pozvánek: seznam vydaných odkazů u zakladatele (kdo, k čemu, platnost, zneplatnit).

Ještě chybí od majitele:
- ~~Projekt Supabase~~ – **dodáno 4. 12. 2026:** samostatný projekt jen pro MN CAD, adresa `https://qoquknfrhhahlmwznvff.supabase.co`, veřejný klíč (publishable, smí být ve stránce) `sb_publishable_l6RdTX8RH5Akf3q7EwreKA_E2_H3G8B`. Z vývojového kontejneru je projekt dosažitelný (ověřeno 4. 12.). Používá se jen Realtime (Broadcast + Presence), žádné tabulky; tajný klíč ani heslo databáze se nepoužívají a do repozitáře nepatří. Při napojení (etapa L1): hodnoty do konfigurace CADu (jedno místo, s možností přepsat proměnnou prostředí při sestavení), adresa `wss://qoquknfrhhahlmwznvff.supabase.co` do `connect-src` v generovaném `.htaccess`, ověřit limity tarifu a uspávání bezplatného projektu (záložní cesta přes hosting zůstává).
- Platnost živého odkazu (návrh: stejná jako u běžného, 10 dní; relaci lze ukončit dřív).

---

## 12. Přepočet výkresu po změně modelu (balík K14, pravidlo R15)

Zadání majitele: „Změní-li se model, přepočítá se výkres. Změní se jen rozměr, tolerance zůstane. Vždycky tam vyskočí výrazné
tlačítko *Přepočítat výkres*, které nejde přehlédnout. Takhle fungují všechny CADy. Změna kóty na výkrese model nemění.“

| # | Požadavek | Co znamená „splněno“ |
| --- | --- | --- |
| R15a | Změna modelu zneplatní výkres. | Na každém listu, který z modelu vychází, se objeví výrazný pruh „Model se změnil – **Přepočítat výkres**“ (barva, nahoře přes list, nejde přehlédnout); starý výkres je zešedlý nebo označený. Volba „přepočítávat automaticky“ v Nastavení. |
| R15b | Kóty jsou svázané s geometrií. | Po přepočtu má kóta novou hodnotu; **tolerance, uložení, přípona, poloha popisku a styl zůstanou**. Kóta, jejíž entita zanikla, se neodstraní tiše – zčervená a je v seznamu „osiřelé kóty“ s nabídkou připojit jinam. |
| R15c | Výkres model nemění. | Přepsání hodnoty kóty na výkresu model nezmění (a u agenta je to `✗`, R13). Řízení modelu z kóty je jiná, samostatná funkce (zatím ne). |
| R15d | Platí i v živé relaci a pro vydané listy. | Změna od kolegy zneplatní výkres všem. Vydaný list (revize) se nepřepisuje – dostane označení „zastaralý“ jako dnes. |
| R15e | Po přepočtu znovu kontrola. | Úplnost kót (R8) a překryvy se vyhodnotí znovu; nový prvek bez kóty je hned v panelu „Co chybí“. |

Stav dnes (ověřit při reprodukci): pruh zastaralosti u vydaného listu existuje (`components/cad/drawing-issue.tsx`,
`drawing-workspace.tsx`, „přepočítat vše“ v `outputs-panel.tsx`, vlna 22 body 18–19). K14 = projít chování u nevydaného listu,
zachování tolerancí a poloh kót po změně modelu, osiřelé kóty, výraznost tlačítka; e2e: změnit rozměr modelu → pruh → přepočet →
kóta má novou hodnotu a starou toleranci.

---

## 13. Kolo oprav 1 (spuštěno 3. 12. 2026)

Majitel 3. 12.: „Jsou to jasné, konkrétní, dílčí opravy – oprav je, úsporně.“ Proto kolo 1 dělá **jen konkrétní chyby s reprodukcí**
z kapitol 4.1–4.9, ne nová pravidla R8–R21 (ta zůstávají v balících K1 a K2) a ne živý odkaz (K13). Výjimka: R22 (tabulka údajů
ozubení) je malá a je v kole 1.

Osm stop po oblastech kódu, každá: reprodukce → příčina → malá oprava → regresní test; časový strop na nález; hluboké chyby
jádra se odkládají s rozborem. Pak jedno sloučení, celé kontroly a nezávislé přezkoušení každého tvrzení „opraveno“.

| Stopa | Oblast | Nálezy |
| --- | --- | --- |
| a | parametry a reference dílu | B02, B41, NAV-03/04/07, QA2-01, B03, B04, B01, QA2-07, A4, QA2-05, B18 |
| b | sestava | Q-B02, B06, B08, B93, B94, Q-U08, B131, B95, B111, U144, U139, Q-B07, Q-U06 |
| c | výkres a export | B37/B128/B130, Q-B04, Q-B05, E1, A1, B133, Q-U10, A10, B129, A9, Q-X5 |
| d | plech, svařence, tabulky, pružiny | B32/B33, B134, B135, B14, B15, B122, B31, NFC-01, NFC-03, Q-U05, B03 svar |
| e | nastavení | B47 + A7/QA2-09, B55, B46, B48, B45, B117, B50–B52, SETV-010/014/018/019, B49, B53/B54, E8, E9 |
| f | přesná platnost a STEP | Q-B06, A2/B01/B26, Q-B03, Q-B01, TV-034, B11, QA2-03/04, B28, B12, B13, B17 |
| g | ozubení a R22 | QA2-02, B09, B05, B07, U07, Q-U03, QA2-06, tabulka údajů ozubení |
| h | 2D CAD | E4, B92, B89, B56, B91, B79, B84, B58, B59, B72–B74, B132, B77, B80, B87, E6, E7, E10, U102, U109, U97 |

**Výsledek kola 1 (3. 12., sloučeno a pushnuto do `claude/cnc-sales-os-ai-cbR2f`, HEAD b120ed3b):**

| Stopa | Opraveno | Částečně | Odloženo | Poznámka |
| --- | --- | --- | --- | --- |
| a parametry a reference | 13 | 2 | 1 | odkazy mezi tělesy (B01, TV-031) zatím jen poctivé odmítnutí |
| c výkres a export | 11 | 0 | 0 | starý list při exportu (B37) opraven, čeká na ověření v prohlížeči |
| b sestava | 12 | 0 | 2 | odloženo: skok na kolizi mezi kroky (U144), názvy dílů ve STEP sestavy (Q-B07) |
| d plech, svařence, tabulky, pružiny | 11 | 1 | 0 | chlazení formy: poctivá chyba místo falešného úspěchu, výběr dutiny zbývá |
| e nastavení | 14 | 4 | 0 | jednotky zatím jen v měření; 1 nález nereprodukován (E9) |
| g ozubení a R22 | 5 | 3 | 0 | tabulka údajů ozubení u agenta automaticky vpravo nahoře; hypoid: varování, geometrie zbývá |
| f přesná platnost a STEP | 5 | 2 | 7 | sedm chyb jádra nezkoumáno (časový strop) → kolo 2 |
| h 2D CAD | 41 | 3 | 0 | asociativní šrafa jen částečně |
| **Celkem** | **112** | **15** | **10** | + 1 nereprodukováno; 138 záznamů |

Kontroly po sloučení: slovníky, tsc, lint, celý vitest (351 souborů; 2 testy ze souhry stop opraveny), `build:ftp`, zkouška CLI
díl → výkres → PDF. **Regrese: 0.** Nezávislé přezkoušení potvrdilo 97 tvrzení; 30 oprav je čistě v GUI a **čeká na ověření
v prohlížeči** (nejsou uzavřené). Stav každého řádku: `website/testdata/qa3/REJSTRIK_VSECH_NALEZU_QA3.csv` (sloupce stav, kolo,
doklad) a `website/testdata/REJSTRIK_OSTATNI_NALEZY_W24.csv` (nálezy starších reportů a podřízená ID).

Rejstřík QA-3 po kole 1: **46 uzavřeno**, 13 čeká na ověření v prohlížeči, 9 částečně, 225 otevřeno (z 293).

### 13.0 Výsledek kola 2 (3.–4. 12., sloučeno a pushnuto, HEAD 82109c2f)

Deset stop: zbylé řádky rejstříku QA-3, nedokončené z kola 1 a ověření oprav GUI z kola 1 v prohlížeči.

| Stopa | Řádků | Uzavřeno | Zbývá | Co zbývá |
| --- | --- | --- | --- | --- |
| v ověření GUI z kola 1 v prohlížeči | 39 | 38 | 1 | starší nestálá sada e2e `cad-w22-d` (doklad nepřesvědčil) |
| k1 jádro, přesná platnost, STEP | 21 | 17 | 4 | B26 (tolerance při kontrolním čtení STEP), B40 (porovnání HEB400), Q-B03 (drážka pro pero) |
| k2 prvky dílu a plochy | 32 | 28 | 4 | odkazy mezi tělesy (B01, TV-031), U11, U19 |
| s skica, rozhraní, nastavení, ozubení | 41 | 38 | 3 | jednotky mimo měření (B45), U44 |
| m1 vazby sestavy | 29 | 26 | 3 | B100, U114, U08 (záměna ID – skutečný nález neřešen) |
| m2 pohybová studie | 31 | 28 | 3 | U133, U143, U147 (výběr kliknutím ve 3D) |
| x1 2D chyby | 27 | 26 | 1 | B82 (Zpět po Zahodit v editoru bloku) |
| x2 2D obsluha 1 | 27 | 26 | 1 | U77 (asociativní pole) |
| x3 2D obsluha 2 | 26 | 26 | 0 | – |
| p plech, forma, pružiny | 24 | 23 | 1 | U37 |
| **Celkem** | **297** | **276** | **21** | |

Kontroly po sloučení: slovníky, tsc, lint, celý vitest (372 souborů, 4984 testů; 6 selhání ze souhry stop opraveno), `build:ftp`,
zkouška CLI, **10 sad e2e v prohlížeči** (`website/e2e/cad-w24*.e2e.cjs`) – jedna chyba GUI ze souhry stop nalezena a opravena.
Dva nezávislí kontroloři: **275 z 276 tvrzení drží, regrese 0**.

**Stav rejstříků po kole 2:** QA-3 **277 z 293 uzavřeno** (16 otevřených: B01, B26, B40, B45, B82, B100, U08, U11, U19, U37, U44,
U77, U114, U133, U143, U147); ostatní nálezy 120 ze 126. Z 91 selhaných příkazů auditu je 87 krytých uzavřenými řádky, 4 zbývají
(TV-031, SETG-005/006/010 = B01 a B45). 13 příkazů, které tester nemohl provést (blokováno prostředím), se v kole 3 zkouší u nás.

### 13.1 Cíl je 100 % (zadání majitele 3. 12.: „Potřebuji opravit 100 % všeho, ne jen část.“)

Kolo 1 je jen první várka. Pracuje se v kolech za sebou, **dokud není uzavřen každý řádek rejstříků** – bez dalšího ptaní:

| Rejstřík | Kolik | Kde |
| --- | --- | --- |
| Nálezy QA-3 (všechny, ne jen 91 selhání příkazů) | 135 chyb (B) + 158 připomínek k obsluze (U) = 293 | `website/testdata/qa3/REJSTRIK_VSECH_NALEZU_QA3.csv` (ID, priorita, výtah z reportu, zařazení do kola) |
| Nálezy starších reportů | A1–A10, B01–B10, C1–C11, E1–E10, Q-B01–Q-B07, Q-U01–Q-U12, Q-X1–Q-X9, QA2-01–QA2-12 | kapitoly 4.1–4.8 |
| Pravidla pro agenty | R8–R22 (R1–R7 z vlny 23 – dokončit obcházení) | kapitola 2, balíky K1, K2, K12 |
| Nové funkce | živý odkaz (K13), přepočet výkresu (K14), QR u sdílení | kapitoly 11, 12 |
| Rozdělané z dřívějška | vlna 22 kolo 7b, 3 selhání e2e | `PREDANI-CAD.md` |

Řádek je uzavřen jen jedním z těchto stavů: **opraveno** (regresní test + přezkoušeno na sloučeném stavu) · **není chyba CADu**
(doloženo – např. blokováno prostředím bez WebGL) · **nereprodukováno** (doložený pokus na aktuální verzi). „Odloženo“ není
uzavření – jde do dalšího kola.

Pořadí kol: **1** konkrétní chyby s reprodukcí (běží) → **2** zbylé řádky QA-3 + vše odložené a částečné z kola 1 + ověření oprav GUI
v prohlížeči → **3** pravidla R8–R22 v nástroji, protokol 1 : 1 (K1, K2, K12, K14) a zbytek starších reportů (hlavně výkres) → **4** audit ovládání podle zásad U1–U12 a dotažení
připomínek k obsluze → **5** živý odkaz (K13; potřebuje projekt Supabase od majitele) → závěrečná zkouška: zopakovat testy
z reportů myší a klávesnicí. Po každém kole stav v rejstříku a krátká zpráva majiteli.

### 13.2 Protokol TEXT/GUI (dodán 3. 12. večer) – kolo 3b a kolo 4

Funkční audit textových příkazů proti myši. Testoval produkci z 29. 11., tedy bez oprav kol 1–2. Proto se každý řádek nejdřív
zopakuje na aktuální verzi. Data jsou v `website/testdata/qa4/` (zpráva, tabulky, 173 vstupů, modely).
Rejstřík `website/testdata/qa4/REJSTRIK_NALEZU_TEXT_GUI.csv` má **177 řádků** – všechno, co v protokolu neprošlo:

| Skupina | Řádků | Kde se řeší |
| --- | --- | --- |
| Hlavní nálezy TXT-01 až TXT-11 | 11 | 8 v kole 3b, TXT-07, TXT-08 a TXT-11 (výkres) v kole 4 |
| Modelové prvky: zesílení se záporným objemem, žebro plechu ruší těleso, neplatné šnekové kolo, záplata, prodloužení plochy, rozvin bez děr, souřadný systém, kontrola plochy, ořez po CV | 9 | 8 v kole 3b, ořez po CV v kole 4 (navazuje na QA3-U19 z kola 3) |
| Vazby sestavy: 5 selhání a 3 rozdíly polohy mezi textem a myší | 8 | kolo 3b |
| 2D pořadí, soukolí (falešná hláška „drsnost“ u názvu „N10“), akce kol, kolize mezi vzorky pohybu, export PNG/WebM | 6 | kolo 3b |
| Výkres: tabulka děr „4×“ v každém řádku, rada při překryvu tabulky revizí; nabídka: vzhled 3D, řez, barva plochy, veřejné úložiště | 6 | kolo 4 |
| Mapa rozhraní: ruční ovladač bez potvrzené rovnocenné textové cesty (nastavení, uchopení ve skice, panely, katalog, podklad, sdílení 2D, ukázky) | 137 | kolo 4: každý dostane textový příkaz nebo akci (a zápis v návodu pro AI), nebo doložené zdůvodnění |

**Kolo 3b** (spuštěno 3. 12. ve 22:35 souběžně s kolem 3, běh `wf_6a0ebe35-0a9`) má 4 stopy a 30 řádků: g1 (geometrie
a analýzy), g2 (modelové prvky), h1 (2D, akce, soukolí, média) a h2 (vazby a kolize). Každá stopa pracuje ve vlastním worktree
`w24r3b-<stopa>`. Sloučil je integrátor kola 3 spolu se stopami kola 3 (výsledek v 13.4).

### 13.3 Navázání protokolu TEXT/GUI (dodáno 4. 12. dopoledne) – kolo 4

Druhá dodávka testovala stále produkci z 29. 11. a evidovala 871 ručních ovladačů: 753 prošlo, 101 selhalo a 17 je blokovaných.
Data jsou ve `website/testdata/qa4/` a podrobnosti v kapitole „Navázání 4. 12.“ v README. Rejstřík TEXT/GUI má nově
**261 řádků**: přibylo 84 a u 40 existujících se doplnil doklad.

| Skupina | Řádků | Jak se řeší v kole 4 |
| --- | --- | --- |
| Selhání s odkazem na nález QA-3 (B13, B17, B20–B24, B45, B55, B80, B91 aj.) | 62 + část doplněných | Scénář 4. 12. se zopakuje na HEAD. Když projde, řádek převezme stav nálezu QA-3 a odkáže na jeho regresní test. Když neprojde, je to nová oprava se samostatným testem. |
| Rychlá kontrola tělesa projde, přesná po načtení STEP ne (`TG2-PRESNA-KONTROLA`, souhrnný řádek) | závit M30×2, šnekové kolo, šnekové soukolí, kopule, N-stranná výplň, průnik těles, STEP se setbackem | Výstupní brána musí dělat úplnou kontrolu po zpětném načtení STEP. Každý případ dostane test na objem a na počet vadných ploch, který musí být 0. |
| Výkres | `TG2-VYK-48`, VYK-ROZ-07/08 | Výšku 48 mm nesmí brána vložit jako 46,5 mm. Opakované přidání nesmí vytvořit duplikát. Jednotlivé „Přidat kótu“ kótu skutečně přidá. |
| Ozubení | `TG2-TABULKA-2X`, `TG2-SOUKOLI-PRUVODCE`, GEAR-09, PAIR-08 | Na listu je jedna tabulka pro vyráběné ozubení (R22). Průvodce soukolím převezme šířku i posunutí profilu. Šnek a šnekové kolo projdou přesnou kontrolou. |
| Modelování | TV-005 (směr šablonování), TV-034 (průnik těles), TV-036 (rovina ze dvou mimoběžných hran), PL-021 (přechodová plocha se složí), NAV-04 (smazání použité proměnné) | Každý řádek se zopakuje, opraví a dostane regresní test. U PL-021 musí CAD na degenerovaný přechod upozornit. |
| Ovládání | KEY-039 (Zobrazit vše ořízne text kóty ve skice), SETV-018/019 (vypnutí osového kříže a štítků nefunguje), 2DTR-004 (2D Kopie: posunutí + Enter vytvoří 0 kopií) | Oprava a e2e. |
| Souřadný systém | TV-039, `TG2-CS-ROVINA` | Rámec jde použít jako rovina skici z GUI i z konzole. Panel vypíše výsledné osy X a Y. |
| Blokováno prostředím auditu (bez WebGL) | 6 + doplněné | Ověří se v e2e s WebGL (swiftshader). Kde jde o čistě vizuální funkci, doplní se číselná nebo textová cesta. Jinak řádek dostane stav „není chyba CADu“ s dokladem. |

Řádky NAB-106, NAB-108 a NAB-109 auditor 4. 12. doložil jako správné. Při přestavbě rejstříku se uzavřely jako
„není chyba CADu“ s odkazem na `pokracovani_01/visual`. POH-media zůstává otevřený: export médií auditor ověřil, ale textová
cesta musí vrátit velikost souborů, SHA-256 a počet snímků. NAB-157 zůstává otevřený: chybí doklad o nahrání souboru
na veřejný server z textové konzole.

### 13.4 Výsledek kola 3 a 3b (3.–4. 12., sloučeno a pushnuto, HEAD e09f2ca9)

Patnáct stop, 152 řádků: pravidla R8–R21 v nástroji (K1, K2, K12, K14), zbytky kola 2, formuláře, QR u sdílení a hlavní nálezy
protokolu TEXT/GUI. **Uzavřeno 137 ze 152.**

| Stopa | Kolo | Řádků | Uzavřeno | Zbývá | Co zbývá |
| --- | --- | --- | --- | --- | --- |
| w dokončení vlny 22 (kolo 7b), 13 blokovaných příkazů auditu | 3 | 18 | 18 | 0 | – |
| f kontrola úplnosti kót z geometrie (R8) | 3 | 7 | 5 | 2 | R13, M1-18 |
| t tolerance, hlavička, uložení, závity (R9–R11) | 3 | 9 | 9 | 0 | – |
| d dokótování, panel Co chybí, kótování v GUI | 3 | 14 | 11 | 3 | GUI-B08 / K1-7, B07b, B07c / Q-U12c |
| p kontrolní výkres a protokol 1 : 1 (R12, R13) | 3 | 10 | 10 | 0 | – |
| o výstupní brána (R18–R21) | 3 | 7 | 7 | 0 | – |
| k výkres jako strojařský (R16, R17, oblouky) | 3 | 8 | 8 | 0 | – |
| r přepočet výkresu po změně modelu (R15) | 3 | 6 | 6 | 0 | – |
| z1 zbytky kola 2: jádro a ostatní | 3 | 12 | 11 | 1 | QA3-U77 |
| z2 výběr kliknutím ve 3D | 3 | 7 | 7 | 0 | – |
| u formuláře, obsluha, QR u sdílení | 3 | 24 | 16 | 8 | B10d / Q-X7, Q-U04, Q-U07, Q-P1, Q-X8, Q-X9, A5, GUI-B09 |
| g1 geometrie a analýzy | 3b | 6 | 6 | 0 | – |
| g2 modelové prvky | 3b | 6 | 6 | 0 | – |
| h1 2D, akce, soukolí, média | 3b | 9 | 8 | 1 | POH-media |
| h2 vazby a kolize | 3b | 9 | 9 | 0 | – |
| **Celkem** | | **152** | **137** | **15** | |

Kontroly po sloučení: slovníky, tsc, lint, **celý vitest (415 souborů, 5257 testů zelených)**, parita korpusu 130/130, `build:ftp`,
zkouška CLI (díl → výkres → dokótovat → export PDF ověřený zpětným čtením) a 24 sad `cad-w24*` v prohlížeči.
Potom **celá sada e2e** (všechny `website/e2e/*.e2e.cjs` proti jednomu sestavení): selhání byla jen záměrné změny vlny 24
(list agenta musí být dokótovaný, výchozí hlavička ISO 2768-mK, nové popisky) a tři drobné regrese (hloubka kapsy v kontrole kót,
celé kružnice v SVG, zalomení dlouhého příkazu na mobilu). Vše opraveno a pushnuto.

Tři kontroloři ověřili 136 tvrzení: **119 drží, 17 ne**, a našli 13 regresí. Dva oponenti pravidel našli 46 míst
(24 obejití, 7 falešných zelených, 8 falešných chyb, 4 mezery v návodu, 3 jiné) a potvrdili 33 pravidel jako odolná.
Příklady: délka závitu se v kontrole kót nevyžaduje, zástupný symbol `<>` v textu kóty projde, NEČITELNÉ po NESHODĚ
smaže nesouhlas z protokolu, poškozený export DXF brána nepozná. Vše jde do kola 4 jako řádky `VER-*`, `REG-*` a `OPP*`.

**Stav rejstříků po kole 3:** QA-3 **290 z 293 uzavřeno**, ostatní nálezy 226 z 261, TEXT/GUI 63 z 261 (zbytek je hlavně
mapa rozhraní a navázání ze 4. 12., obojí řeší kolo 4).

### 13.5 Kolo 4 (spuštěno 4. 12. odpoledne)

Třináct stop, 322 řádků. Seznamy vznikají skriptem z otevřených řádků všech tří rejstříků a z nálezů kontrolorů a oponentů:

| Stopa | Řádků | Obsah |
| --- | --- | --- |
| vr | 34 | pravidla výkresu R8–R11, R13, R16, R18, R22 (oponent 1, kontrolor, R13, M1-18) |
| vp | 38 | předloha R12, přepočet R15, výstupní brána R19–R21 (oponent 2, kontrolor, K2) |
| v | 16 | výkres z protokolů (TXT-07/08/11, VYK-ROZ-07/08, TG2-VYK-48, TG2-TABULKA-2X, GUI-B08, B07b/c) |
| x | 22 | přesná kontrola po načtení STEP a plochy (TG2-PRESNA-KONTROLA, TXT-01, PL-*, šnek, kopule) |
| m | 22 | modelování, reference, proměnné, souřadný systém jako rovina skici |
| s | 25 | sestava, vazby, soukolí, pohyb, média |
| d2 | 17 | samostatný 2D CAD |
| a | 38 | textové příkazy skici pro každý ruční nástroj (mapa rozhraní SK-*) |
| a2 | 18 | textové cesty: díl, zobrazení, katalog, měření, podklad skici, klávesy |
| b | 35 | textové cesty: data, sestava, sdílení 2D |
| n | 32 | nastavení (SET*, KSET), blokované bez WebGL |
| nq | 15 | formuláře a obsluha (zbytky kola 3) |
| ux | 12 | audit ovládání U1–U12 skutečnou myší a klávesnicí |

Běží ve třech souběžných bězích po dvou stopách. Kolo 5 (živý odkaz) běží souběžně od 4. 12. dopoledne.

**Mimo kolo 1 zůstává:** pravidla R8–R21 a protokol 1 : 1 (K1, K2), živý odkaz (K13), přepočet výkresu (K14), audit ovládání (K11),
zbylá selhání QA-3 mimo seznam výše (plochy PL-007/011/015/020/022, kopule, lem, vačka, skica SK-001/019/039 aj.), rozdělané
kolo 7b vlny 22 a kolo 5 vlny 23.
