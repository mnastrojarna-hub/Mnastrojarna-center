# Vlna 24, kolo 6 – stopa vd2 (dokótovat a R8 / R16: rozpoznání prvků)

Worktree `.claude/worktrees/w24r6-vd2` (základ 4e4ec154). Všech 14 řádků uzavřeno jako **opraveno**: každý má regresní test,
který bez opravy padá (`website/src/cad/w24r6/vd2-features.test.ts`, 33 testů), a ověřenou reprodukci (CLI s `--out`).
Pro GUI je tu e2e `website/e2e/cad-w24r6-vd2.e2e.cjs`: panel „Kontrola kót – co chybí“ › „Doplnit vše“ a textová cesta `window.mncad`.

## Záměrné změny chování

- **R8, nové položky** (`dim-brep.ts`, `dim-complete.ts`):
  - úhel úkosu („úhel úkosu 5° (Vysunutí 1 · F…)“), dřív „nezkontrolováno“;
  - poloha výstupu osy díry se složeným úhlem (X / Y);
  - prolis plechu: Ø s počtem kusů, hloubka a poloha osy;
  - radiální poloha středu zápichu („poloha středu zápichu R3 – Ø56“);
  - drážka pro pero souměrná k ose: položka polohy je ok s důvodem „osa souměrnosti“;
  - mimo osu se poloha drážky měří od povrchové přímky nejmenšího souosého válce v místě drážky (`hostFrom`), ne od siluety jiného osazení.
- **Co už není položka nebo vada:**
  - kuželová stěna prolisu není sražení („×30°“);
  - konce drátu pružiny (plocha ≤ 2,5·d) nejsou šikmé roviny, jdou do „nezkontrolováno: konce drátu pružiny (tabulka pružiny)“;
  - oblouky pružiny (očka, háky) R16 nekontroluje: „nezkontrolováno: oblouky pružiny (očka, háky)“;
  - nový meta klíč listu `springPart` patří do `GENERATED_META`.
- **R16 (`drawing-centers.ts`):**
  - `viewArcs` sjednocuje půlky kružnice s volnější shodou středů (3 ‰ R, nejméně 0,02 mm);
  - `patternArcs` (ozubení) chce aspoň 8 různých středů.
  - Důsledek: kružnice prolisů v pohledu shora R16 nekontroluje. Polohu osy žádá R8, takže řádek R16 u OPP1-20 může chybět.
- **R4O1-11, úhel určený délkami:**
  - úhel šikmé plochy či kužele je splněn i délkami (rohy stopy roviny; Ø a polohy konců kužele);
  - úhel spolu s délkami dává ⚠ R18b `drawing.dim-chain-closed` (`r.overdet`);
  - dokótovat (`fillDims`) řadí úhel, který má alternativu, ZA délky. U kužele tak doplní polohy obou konců a úhel ne; u klínu se úhlová kóta posune z a4 na a5.
  - Upraveny testy `drawing-rules-w24r4vr.test.ts` (M1-18 kužel/klín, OPP1-20 V18 9/9) a `dims-depth-w24int.test.ts` (úkos okna je teď „chybí“).
  - Upraven e2e `cad-w24r4-vr.e2e.cjs` řádek 120: kužel po dokótování má polohy konců, ne úhel 13,13°.
- **R4O1-16, skryté hrany:**
  - Chytré kóty (`extrudeDims`) volí mezi pohledy podél normály skici ten, kde je obrys vidět (`outlineVisible`). Kapsa zespodu se tedy kótuje ve spodním pohledu, celkové kóty se mohou přesunout.
  - Návrhy doplnění (`suggestDim` v `dim-complete.ts`, tj. `výkres dokótovat`, `výkres doplnit kóty`, GUI „Doplnit“ / „Doplnit vše“):
    - R / Ø se navrhuje v pohledu podél osy, kde je kružnice viditelná;
    - délková kóta, jejíž konec na prvku je ve vybraném pohledu jen čárkovaný, jde do protilehlého pohledu (spodní ↔ horní …), kde je vidět;
    - `CheckView` dostal volitelné `ents` (hrany pohledu); bez hran (syntetické pohledy v testech) se chování nemění.
    - Důsledek: díry a kapsy zespodu se doplňují ve spodním pohledu, je-li na listu.
  - Nové ⚠ (kód `drawing.warning`, otevřený bod → PRACOVNÍ): „kóta aN na skryté (čárkované) hraně v pohledu horní – v pohledu spodní je hrana viditelná, kótujte tam“. Platí jen se zapnutými skrytými hranami a jen když protilehlý pohled na listu je.
- **R4O1-12, překryvy:**
  - nový druh překryvu `text-dim` „text kóty × čára jiné kóty“ (`drawing-overlaps-dim.ts` → `sheetOverlaps`);
  - `OverlapProbe.textHits` ho počítá a `clearDims` (dokótovat) ho při rozmisťování obchází;
  - probe dostává všechny polyčáry anotací.
  - Důsledek: listy, které dřív prošly s překříženými texty kót, jsou teď poctivě PRACOVNÍ. Příklad: OPP1-20 b s řezem prolisem má 1 překryv „4,5“ × geometrie (text je delší než pohled plechu tl. 6,5); test upraven.
- **R4O1-20:**
  - `topology` u dílu s více tělesy vrací `activeBbox`;
  - pravidla strany (`plocha +X`, …) v `run-doc.ts` a `agent-edit.ts` porovnávají s obálkou aktivního tělesa.
  - Výsledek: příklad tupého svaru V z návodu je bez ⚠ `select.fallback`.
- **Návod (`agent-guide.ts` → `schema-pro-ai.md`):**
  - úkos, díra se složeným úhlem, drážka pro pero na hřídeli, úhel určený délkami (R18b);
  - skryté hrany v souladu s dokótovat;
  - pravidlo strany u více těles.
  - Z „Nezkontrolováno“ zmizel složený úhel díry.
- **i18n:** `scripts/i18n/{en,de}/45-w24r6-vd2.tsv` (16 klíčů), `--check` je čistý.

## Rizika souhry

- **vd1 (umístění kót, překryvy, duplicity):**
  - Sdílím `drawing-overlaps.ts`: union `OverlapKind` a pole `OVERLAP_KINDS` (+`text-dim`), větev v `overlapKindText` a `overlapAdvice`, `OverlapProbe.dimPolys`.
  - Sdílím také `drawing-dims-clear.ts`: skóre `[textHits + dimTextCrossings, cross, spread]`, probe se všemi polyčárami anotací.
  - Při sloučení hrozí textový konflikt v union a poli i ve funkci skóre. Obojí je add-only, při konfliktu ponechat obě strany.
  - Nový druh překryvu může shodit testy vd1, které čekají „Překryvy na listu: 0“ na listech s překříženými texty kót. Jde o poctivou změnu, testy upravit podle skutečného listu.
- **vk2 (R21 otevřené body):** nové ⚠ kóty na skryté hraně a ⚠ R18b úhel × délky jsou otevřené body (PRACOVNÍ). Brána HOTOVO je tedy na těchto listech přísnější.
- **vk1 (pomocné kóty, R4O1-1):** R18b `overdet` vynechává pomocné kóty v závorce. Pokud vk1 mění, kdy kóta „splní“ položku, je potřeba ověřit test R4O1-11 „kužel s úhlem a polohou jednoho konce“.
- **Smart dims ve spodním pohledu:** golden snímky korpusu, kde kapsa / díra zespodu měla kóty v horním pohledu, se mohou lišit. Parita korpusu prošla na tomto stavu.
- **Obálka aktivního tělesa:** jiné výběry pravidlem u více těles (např. „horní“ u sestavy těles) teď vybírají podle obálky aktivního tělesa. To je záměr, ale skript, který spoléhal na obálku celého dílu, vybere jinou plochu.

## Nález mimo řádky (k dalšímu kolu)

- R8 nepožaduje **šířku a délku obdélníkové kapsy** (skica `obdélník 50 30` + `vysunout … odebrat`).
  - Položka `skpos:…` má `at: [lo, hi, střed]`, takže kóta k jedné hraně ji splní.
  - Velikosti `v:` z parametrů nahradí těleso (`replacedByBrep`).
  - Roviny stěn kapsy pak `brepRequirements` přeskočí (`histAt` – obě stěny leží v `at` položky `skpos`).
  - Bez Chytrých kót (`kótovat nic` + `výkres dokótovat`) je tedy list „úplný“ bez kót 50 a 30. S Chytrými kótami se 50 / 30 generují, takže se to v běžném postupu neprojeví.
  - Stav je stejný už na základu 4e4ec154, nezpůsobila ho tato stopa. Oprava (položka velikosti rozpětí `skpos`) změní počty „velikosti N/N“ v mnoha testech a v korpusu, proto ji nechávám vlastníkovi R8 (vk1 / vk2) do dalšího kola.

## Ověření (HEAD 96e1d8e9)

- `tsc --noEmit` přes heavy: prošlo. `eslint` na souborech změněných od 4e4ec154: bez nálezů.
- vitest (heavy), 45 souborů: 44 prošlo, 1 přeskočen (skipIf v cizím souboru); 818 testů. Zahrnuje:
  - `vd2-features.test.ts` (34 testů),
  - paritu korpusu (`engine/parity.test.ts`) – zlaté snímky beze změny,
  - testy doplňování kót, děr, výkresu, svarů a výběru.
- `node scripts/cad-i18n-build.mjs --check`: exit 0.
- e2e:
  - heavy `npm run build` → `next start -p 3784`;
  - `e2e/cad-w24r6-vd2.e2e.cjs`: vše ok, bez chyb stránky;
  - `e2e/cad-w24r4-vr.e2e.cjs` (upravený kužel): vše ok;
  - server zastaven, `.next` smazán.
- e2e odhalilo, že GUI „Doplnit vše“ (stejné jádro jako `kótovat nic` + `výkres dokótovat`) kótovalo kapsu zespodu v horním pohledu a 4× R5 nešlo doplnit. Opraveno v `suggestDim` (commit addc57d7) a pokryto regresním testem.
