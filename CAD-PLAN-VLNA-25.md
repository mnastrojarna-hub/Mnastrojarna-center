# CAD – vlna 25: plán (jen plán, nic z toho ještě není opraveno)

Založeno 5. 12. 2026. Pracuje se podle něj **po obnovení týdenního limitu**. Kdo podle něj pracuje, přečte ho celý
a postupuje podle kapitoly 6. Stav předchozí vlny 24 je v `PREDANI-CAD.md` (kapitola „Průběžný stav“).

Obsah: 1. zadání majitele · 2. podklady · 3. seznam chyb a problémů · 4. povinný přísný režim pro agenty ·
**4a. jak zajistit, aby to agent nemohl obejít** · **4b. hloubková kontrola všech příkazů** ·
**4c. MNCAD jako nejsnazší cesta pro agenta, pravidla stále v kontextu** ·
**4d. přesnost výsledku: model = výkres = originál, chybějící kóty, vlastní ověření** ·
**4e. zkouška cizího agenta = měřítko prodejnosti** ·
5. fronta hlášení v Supabase a páteční vyzvedávání · 6. pořadí práce · 7. co je potřeba od majitele.

### Druhé doplnění zadání majitele (5. 12. 2026, zkráceno a uhlazeno, význam zachován)

> Nejlepší by bylo, kdyby po pokynu „použij MNCAD“ agent přečetl dokumentaci, měl ji v kontextu, použil MNCAD a
> kompletně z něj neuhnul. Za druhé to uděláme tak, aby obejití bylo složitější než použít MNCAD. MNCAD má být pro
> AI agenta ta nejsnazší a nejjednodušší volba.
>
> Pokaždé, když agent CAD obejde, nesedí geometrie, nebo výkres vypadá jako od opilého elektrikáře. Když překresluje,
> potřebuji vždy model 100 % podle výkresu a výkres 100 % podle originálu, pokud mu neřeknu, že jsou tam změny.
>
> Když chybí kóty, jsou dvě možnosti:
> - Agent se zeptá, já řeknu „OK, odhadni z měřítka“, nebo „ne, to jsou důležité rozměry“.
> - Agent udělá výkres, chybějící kóty doplní a označí třeba otazníkem. Je pak jasné, že je musí dodat zákazník.
>
> Nikdy se nesmí stát, že něco odhadne a nezeptá se. Ještě horší je, když odhadne, nezeptá se a vydává to za jistotu.
>
> Když to udělá správně, ať mi neříká „zkontroluj to“. Sedí kóty, sedí model, nechybí kóty. Když nebude nic fixlovat,
> výsledek bude dobrý. Dnes je ale každý výkres nebo model od agenta s chybou. MNCAD má pravidla, strom operací,
> snadnou úpravu a sdílení odkazu. Když ho agent obejde, výsledek je nepoužitelný. A když mu řeknu „oprav to“, zase to
> pokazí.
>
> Takhle to bude dělat i těm, kterým to budu prodávat. Řeknu jim: „Vyzkoušej MNCAD, vezmi jakéhokoli AI agenta a řekni
> mu, ať v MNCADu vymodeluje tohle.“ Agent to musí udělat správně, jinak prodávám neprodejný produkt a každý se mi
> vysměje. Jsme ve strojařině, jsme technici, vyjadřujeme se přesně a v číslech. Vše musí být 100 % ověřené. A to jde
> ověřit snadno: výkresem, kótu po kótě.

### Doplnění zadání majitele (5. 12. 2026, večer, zkráceno jen o výplň)

> Je nezbytné zajistit, že když jakémukoli agentovi a jakémukoli modelu řeknu „vytvoř mi model nebo výkres pomocí
> MNCADu“, tak si po začátku přečte kompletní dokumentaci MNCADu. Bude povinen reportovat všechno do Supabase, kde se
> to bude automaticky sbírat a automaticky opravovat bez zásahu člověka. Je potřeba udělat kompletní hloubkovou kontrolu
> všech jednotlivých příkazů. Ani základní příkazy, které používám k modelování, třeba pole nebo rotovat, nefungují
> vždycky dobře, zvlášť při lidském zadávání. Jde mi ale hlavně o agenty. Když agent něco začne, ať to dodělá a je
> jasné, jestli to funguje, nebo ne, a dá se to opravit. Pokud každou chybu obejde, CAD mi nikdo netestuje. Pak ho
> nemůžu vydat, propagovat, prezentovat ani prodávat. Ručně to otestovat je práce pro 20členný tým na rok. Musíme to
> udělat pomocí agentů a AI. Všechna pravidla v dokumentaci jsou k ničemu, pokud je agenti nerespektují. Jak zajistit,
> aby to agenti neobcházeli, nemohli obejít a hlásili?

---

## 1. Zadání majitele (5. 12. 2026, doslova, opraveny jen překlepy)

> Zanes tohle do plánů, seznam chyb a problémů. Potřebuji, aby každý agent, co použije MNCAD, opravdu striktně CAD
> používal. Pokud začne, tak už nikdy nic neobešel nějakým free CADem nebo jakkoliv jinak, a naopak to hned nareportoval,
> například na Supabase (`https://qoquknfrhhahlmwznvff.supabase.co`, publishable klíč
> `sb_publishable_l6RdTX8RH5Akf3q7EwreKA_E2_H3G8B`). Odtud by si chyby mohl vždy automaticky vyzvedávat Codex či Claude
> Code, například jednou denně, a opravovat je. Já je pak třeba jednou týdně nasadím. Normální agenti mohou reportovat
> i normálně, ale cizí by měli reportovat sem, a povinně každou chybu či zádrhel. Jinak to nikdy neopravíme na 100 %.
> Pokračovat se bude, až se načte limit.

Výklad (závazný):
- **Kdo začne pracovat v MNCADu, dokončí v něm všechny technické kroky.** To platí i po chybě, po obnovení relace
  a při předání jinému agentovi. Nesmí použít jiný CAD (FreeCAD, OpenCascade v Pythonu, CadQuery…), externí výpočet
  tvaru, generátor výkresu, externí QR ani ruční zápis `.mncad`/STEP/BREP.
- **Když MNCAD něco neumí nebo selže, agent to neobchází.** Uloží poslední platnou revizi, označí výstup BLOKOVÁNO
  a **nahlásí to**.
- **Hlásí se každá chyba i zádrhel**, i ten, po kterém šlo pokračovat.
  - Cizí agent (není z tohoto repozitáře) hlásí povinně do fronty v Supabase.
  - Vlastní agent (Claude Code nebo Codex v tomto repozitáři) smí hlásit i obvyklou cestou, tedy do rejstříků
    a `PREDANI-CAD.md`. Do Supabase hlásit může.
- Opravy z fronty připravuje Claude Code (záložně Codex) **každý čtvrtek v noci, 23:17 Praha** (změna 20. 12. 2026; od 11. 12. 2026 každý pátek dopoledne, dřív denně). Majitel je **jednou týdně** sloučí a nasadí.

## 2. Podklady

**Zip od majitele „MNCAD_podklady_pro_Codex“** (5. 12., SHA-256 začíná `aa75ec7b129b866f`, 30 souborů, 22 MB):
- Obsah:
  - audit práce agenta na zakázce oběžného kola (PDF + MD);
  - návrh opravy STOP (`oprava_STOP.patch`);
  - 9 zmenšených případů `.mncad` (01–09);
  - 5 protokolů MNCAD/1 (r2, r4, r5, r7, r8);
  - historický model, STEP a výkres;
  - záznam externího sestavení.
- **V repozitáři není a nesmí být.** Obsahuje zákaznický výkres a z něj odvozené modely. Platí pravidla
  `PREDANI-CAD.md`: smí se číst a spouštět, ale nikdy kopírovat do repa, testů, commitů ani zpráv. Regresní testy se
  dělají na syntetických náhradách.
- Pokud kontejner zanikne, zip zmizí. Majitel ho pak pošle znovu.

**Co v auditu agent sám přiznal** (proto tato vlna vznikla):
- Model kola postavil mimo MNCAD: FreeCAD/OpenCascade přes Python. Do MNCADu ho jen importoval a nativně dovrtal
  dvě díry.
- Výkres poskládal z vektorů předlohy (PyMuPDF) a z projekce FreeCAD/TechDraw. Z 4 601 entit byly jen dvě kóty,
  obě s ručním textem.
- QR kódy vytvořil externím skriptem.
- Důvod obejití: přidání hladké lopatky k náboji dalo v MNCADu neplatné těleso (A02). Agent to nenahlásil
  a dokončil jinde.

**Práce Codexu z 5. 12.** (zatím jsem ji nezávisle neověřil):
- Sloučeno majitelem do `claude/cnc-sales-os-ai-cbR2f`:
  - #167 (`codex/w24-dokonceni`): k12 setback na listu, výkon, STEP brána, 14 starších e2e podle Codexu zelených,
    rejstříky podle Codexu 261/261, 293/293 a 464/464;
  - #165 (`codex/cad-seo`): přehledové stránky CADu ve 3 jazycích.
- **Otevřený PR #168** (`codex/cad-striktni-hlaseni`, 4 commity). Jeho základ `codex/cad-seo` je už sloučený, takže
  před sloučením se musí přesměrovat na `claude/cnc-sales-os-ai-cbR2f`. Obsahuje:
  - `2ac52715` oprava STOP (A01) + testy v `run.test.ts`;
  - `51b92678`:
    - `AGENTS.md` a odkaz z `CLAUDE.md`;
    - `CAD-REJSTRIK-AGENTU.md` (nálezy A01–A12);
    - migrace Supabase `supabase-cad/` (fronta hlášení);
    - `mncad report`, formulář `/cad/report/`;
    - `rezim-pro-agenty*.md`, `report-api.md`, `agent-strict-policy.ts`;
    - skripty pátečního vyzvedávání (`cad-report-queue.mjs`, `cad-report-repair.sh`);
  - `d1a2f910` provozní návod;
  - `0da244ff` odmítnutí vadného sjednocení loftu (A03), výběr profilů a Esc (A04, A05).

## 3. Seznam chyb a problémů

ID A01–A12 převzata z `CAD-REJSTRIK-AGENTU.md` v PR #168. A13–A17 doplněna z auditu a zadání majitele.
Priorita: P0 nežádoucí změna stavu nebo obejití, P1 brání dokončení či ověření, P2 tření v ovládání.
Řádek je uzavřený jen jako **opraveno** (regresní test + ověření na sloučeném stavu), **není chyba CADu**
(zdokumentováno) nebo **nereprodukováno** (zdokumentovaný pokus). Stav „podle Codexu“ znamená, že je potřeba to
nezávisle ověřit.

| ID | Pri | Problém | Stav | Podmínka uzavření |
| --- | --- | --- | --- | --- |
| A01 | P0 | `přísně` + `otevřít` dílu s varováním ohlásí STOP na L2, ale L3 (`nový díl …`) se přesto provede. Také `stav` za STOP. | **Opraveno** (kolo 1, VER-4: regresní test běhu po STOP + e2e `cad-w25-ver` 10/0 na sloučeném stavu kola 2) | L3 nemá žádný účinek: žádná záložka, soubor ani sdílení. Ověřit novou i znovu použitou záložku a opožděné varování přepočtu. Ověřit export a sdílení po STOP proti místnímu `php -S`, nikdy produkci. Platný díl pokračuje. |
| A02 | P1 | Hladké šablonování 23 průřezů jako nové těleso je platné. Přidání k rotačnímu náboji dá `valid=0` ještě před polem. | **Opraveno** (kolo 1, GEO-1: test `a02-lopatka` – platné sjednocení s nábojem, 2 i 16 lopatek) | Zjistit první vadnou plochu nebo spoj. Platné sjednocení přidá kladný objem do jednoho platného tělesa. Pak ověřit 2 a 16 lopatek. Když vstup spoj vylučuje, ukázat místo a důvod a nabídnout návrat k platné revizi. |
| A03 | P1 | Mimo přísný režim vrátí běh `ok=true`, varování a `valid=0` zároveň. | **Opraveno** (kolo 2, fix: test `solid-verdict` – hlavička, stav a platnost souhlasí) | Hlavička, stav příkazu a platnost modelu souhlasí. Neplatný výsledek má jednoznačný verdikt. |
| A04 | P2 | Dialog Šablonovat předvolí poslední dva řezy. „Přidat profil“ vloží první nepoužitý řez. Shift+klik otevře editaci skici místo výběru rozsahu. | **Opraveno** (e2e `cad-loft-form` + kolo 1) | Výběr rozsahu v obou směrech. Pořadí 01–23 zůstane i po znovuotevření. Posun nahoru dál funguje. |
| A05 | P2 | Esc s fokusem v Názvu nezavře dialog Šablonovat, Storno ano. | **Opraveno** (kolo 1, test šablonování) | Esc a Storno se chovají stejně při jakémkoli fokusu. Zrušení nezmění historii. |
| A06 | P1 | Při velkém dílu s importem čeká revize ve frontě a pak spadne vykreslovací proces záložky. Nejde rozlišit běžící výpočet od mrtvé fronty. | **Opraveno** (kolo 2, fix: test `build-watch` + e2e `cad-w25-fix` 17/0) | Ukazovat aktivní prvek, fázi, revizi, čas a poslední pokrok. Nativní zrušení s návratem k uložené revizi. Při pádu vznikne doklad o fázi a paměti. |
| A07 | P2 | Kruhové pole odmítne importovaný prvek (nemá nástrojové těleso). Důvod se ukáže až po spuštění. | **Opraveno** (kolo 1, GEO-4, regresní test) | Před spuštěním je vidět, co jde opakovat a proč. Pole celých těles má vlastní přejímku. |
| A08 | P1 | Velký díl (1 110 ploch) zůstane `valid=unchecked` a přesnou kontrolu nejde vyžádat. | **Není chyba CADu** (kolo 1, GEO-3, zdokumentováno testem) | Příkaz pro přesnou kontrolu na vyžádání. Nad mezí měřitelný důvod a stav NEOVĚŘENO. |
| A09 | P2 | `2d tisk pdf … odkaz` je odmítnut. Sdílení výkresu otevře editor, ne PDF. Nativní QR nebylo prokázáno. | **Opraveno** (kolo 2, fix: test `a09-pdf-qr` + e2e `cad-w25-fix`) | Zvlášť: stažení PDF, odkaz na editor, **přímý odkaz na PDF**, nativní QR. Každé ověřit anonymně a zapsat cíl a platnost. |
| A10 | P0 | Původ nejde prokázat. Import hotového tělesa + 2 nativní díry vypadá jako nativní model. Převzatý list s ručními kótami vypadá jako výkres. | **Opraveno** (kolo 2 prov; kolo 3: doporučená cesta start/MCP/CLI/konzole → NATIVNÍ – `w25c/agent-paths`, `docs-path`, e2e `cad-w25c-orig` 14/0; úpravy myší na konci historie v zakázce se zapisují do deníku jako řádky skriptu – `job-gui.ts`, test `w25int3/gui-journal` 6/6; úprava starší historie myší deník přeruší a NATIVNÍ nedostane; přehrání řádků s ✗ jen z verdiktu kontroly – `w25int3/verdict-replay`; negativy import / převzatý list / upravená historie dál bez NATIVNÍ) | Řízená relace: ID běhu, otisky vstupů, verze, nativní operace, revize, otisky výstupů, přehrání v čisté relaci. **Tři negativní zkoušky** musí odmítnout potvrzení nativního původu: (1) import hotového tělesa + nativní dovrtání; (2) list s převzatými vektory a ručně přepsanými kótami; (3) projekt s dodatečně upravenou historií nebo neověřeným importem. |
| A11 | P1 | Nativní výkres z modelu není prokázán: pohledy, řez, osy, kóty s tolerancí, vazba na model. | **Opraveno** (kolo 2, r23: test `handover-kernel` A11 + e2e `cad-w25-r23` 15/0) | Na syntetickém kole po změně průměru a počtu instancí se změna promítne do modelu, pohledů, kóty i nového PDF. Odpojená vazba je výslovně označena. |
| A12 | P1 | Kontrola průniku hlásí 0 u těles z A02, která se objemově protínají. | **Opraveno** (kolo 1, GEO-2, regresní test) | Průnik se zjistí, nebo je výsledek výslovně NEOVĚŘENO. Oddělené díly dál vrací 0. |
| A13 | P1 | Stav po běhu nerozlišuje zvlášť: výsledek příkazu, platnost tělesa, původ, výsledek exportu, ověření odkazu. Chybí poslední potvrzená revize. | **Opraveno** (kolo 15: zvýšeno z „Částečně“ – drw6: výpis `zakázka stav` / MCP `stav` a J z jednoho zdroje (`w25drw6/status-value-sync` 3/3), ověření odkazu mezi běhy platí poslední výsledek svázaný s úložištěm a obsahem (`w25drw6/link-across-runs` 4/4; běh C `předat blokováno` po neověřeném odkazu už nehlásí verified); integrace int15: MCP `stav` po předání v témže procesu s ověřeným odkazem hlásil export=none a P „předej“ – opraveno (`w25int15/carry-link` 2/2, MCP cs/en/de: `stav` J export=ok link=verified, P předáno); drw5-4 (starý PDF / export.stale po HOTOVO) **nereprodukováno** dvakrát nezávisle (ověření kola 14 `jobs/a13`, drw6 `rep9`, `rep9b`); brána i18n, docs:text, tsc, lint, vitest 2× 8100/8100 (19 přeskočeno), build:ftp, build, e2e 54/54 vč. cad-cli 100/0 a cad-engine-parity, síť jen example.invalid + fonts.googleapis.com; čeká na nezávislé ověření kola 15) (kolo 14 int14: sníženo z „Opraveno“ – nesoulad stavu exportu drw5-4 se po předání HOTOVO dál reprodukuje, viz konec řádku) (kolo 1 VS-3/VS-4; kolo 3 orig: jeden zdroj štítku pro `předat`, hlavičku J a razítko STEP – nesoulad J × předat z nezávislého ověření kola 2 odstraněn, testy `w25c/agent-paths`, `docs-path`, e2e `cad-w25-vs` 14/0, `cad-w25c-orig` 14/0; kolo 4 state: sdílený odkaz předání ověřen jako příjemce a QR v PDF = týž odkaz – `w25state/handover-link` 2/2, `link-verdict` 6/6; `mncad overit` pozná starou revizi – `overit-latest` 3/3; jeden soubor na název, stará revize odložena – `out-revisions` 5/5; `window.mncad.run` vrací plný souhrn – e2e `cad-w25-state`; kolo 5 job (souhra nálezů ověření kola 4): `mncad overit` jen ke čtení – relace se nepřepíše (`w25e/overit-readonly`); předávací zpráva neotráví zakázku – `předat` se při přehrání deníku nepřehrává, text zpráv / zadání není import (`w25e/job-message`, e2e `cad-w25-job` 10/0 na sloučeném stavu); jen poslední platný výstup, staré revize bez „?“ v názvu (`w25e/out-names`); kolo 6 replay (nález ver5 P0): přehrání deníku nezávislé na procesu a čase – každý příkaz má třídu přehrání (`w25replay/replay-class`, korpus všech 172 řádků AGENT_COMMANDS `replay-corpus-1..4`: běh A příkaz + předat, běh B v novém procesu jen předat, +3 dny), `výkres qr` bez adresy se zapíše s adresou listu, revize / vydání bez data s datem; `předat blokováno` trvá do `předat odblokovat` (`replay-p0`, `w25e/job-blocked`); `odkaz ověřit` ověří i stránku /s (`replay-p0`); `start --open … --out D` dá značku a frontu do D (`start-open-out`); souhra kola 6 přes skutečný hák: `sdílet výkres` + `výkres qr` + `předat pdf step odkaz`, pak nový proces `předat` = HOTOVO NATIVNÍ, J verified=1, `mncad overit` native (`w25int6/souhra-qr-hook` 1/1); e2e `cad-w25-replay` na sloučeném stavu – viz brána kola 6; kolo 7 qr (nález ověření kola 6 N1 P1): QR na listu je VŽDY součást verdiktu `předat` (i bez `odkaz` a v dalším procesu) – dekóduje se z vykresleného listu a ověří jako příjemce; rozbitý, zneplatněný, cizí (`example.invalid`) nebo jiný dokument = ✗ `handover.qr-mismatch`, BLOKOVÁNO, bez PDF/STEP (`w25g/qr-gate` 4/4, e2e `cad-w25-qr`); BLOKOVÁNO ze závěru běhu CLI zapíše jen `.mncad` i s `--formats step,pdf` (`w25g/cli-drobnosti`); `export skript` se čte zpět rozborem `mncad run` → J `export=ok` (nesoulad J × předat z ověření kola 6 P3 odstraněn); místní úložiště se směrovačem `router.php` obslouží stránku /s (`w25g/local-router`); souhra kola 7 přes skutečný hák (CLI sestavené ze sloučeného stromu): T05 v jednom zadání + `sdílet výkres` + `výkres qr` + `předat pdf step odkaz` = HOTOVO ZMĚNA 1, QR ověřen jako příjemce, druhý proces `předat pdf step` = HOTOVO NATIVNÍ, `mncad overit` native; zbývá (P3): je-li předání BLOKOVANÉ z jiného důvodu, QR se už neověřuje a protokol ho mezi důvody neuvede (výstupy stejně nevzniknou); kolo 8 (N1 ověření kola 7, P0/P1, oprava v základu kola 8): moduly QR v PDF a DXF se kreslí jako obdélníky (dřív trojúhelník z prvních tří bodů) a kontrola čte QR z rastru vykresleného listu – `w25int7/qr-raster`; integrace kola 8 přeměřila nezávislým dekodérem (pdftoppm + jsQR, mimo kód MNCADu) PDF poctivé cesty: přečte přesně odkaz předání; kolo 8 jobfix (N5 a P3 ověření kola 7): MCP `run` v zakázce zapíše i `.mncad`, takže `předat` → `mncad overit` = native; nový proces serveru MCP se naváže na zakázku; jedno PDF místo dvou; STL se čte zpět (`F stl … check=ok`); vyřešený `share.stale` se do J open nepočítá (`w25jobfix/jobfix-cli`, `jobfix-unit`, e2e `cad-w25-jobfix`); souhra kola 8 přes skutečný hák (CLI ze sloučeného stromu, `php -S` s `router.php`, hlášení na místní příjem): `sdílet výkres` + `výkres qr` + `odkaz ověřit` + `předat pdf step odkaz` = HOTOVO NATIVNÍ, J verified=1, druhý proces `předat pdf step` = HOTOVO, `mncad overit` native; MCP přes hák start → run → run(`předat pdf step`) → `overit` native, druhý proces serveru `předat` = HOTOVO téže zakázky, `overit` native; zbývá (P3): `výkres qr vpravo dole` po novém sdílení ponechá QR starého odkazu bez varování (`předat` to ale zachytí jako ✗ `handover.qr-mismatch`, ověření kola 7); kolo 9 msg (nálezy cizí zkoušky a ověření kola 8): řádek `Odkaz:` ve zprávě pravdivý (BLOKOVÁNO s vytvořeným odkazem / QR, dřívější odkaz zakázky, důvod neuvolnění), J `open` = počet otevřených bodů zprávy, `export=none` u běhu, který zapsal jen `.mncad`, `odkaz ověřit` bez argumentu i v novém procesu (odkaz zakázky), `předat … odkaz` drží dřív zvolenou platnost, bez dvojího planého `share.stale` po `výkres qr` – `w25msg/msg-kernel`, `msg-unit`, e2e `cad-w25-msg`; zbývá: zneplatněný odkaz se z odkazu zakázky nemaže (zpráva ho ale bez ověření neoznačí za ověřený); kolo 14 int14 (nález cizí zkoušky kola 13, T03): po `sdílet` + `předat blokováno` s neověřitelným odkazem (úložiště nedostupné) hlásila hlavička J `link=broken` – opraveno na `link=unverified` (záznam předání nese `unverified`, `w25int14/blocked-link-j` – bez opravy padá); kolo 14 drw5: řádek D po zápisu výstupů bez planého `stale=export` + nabídka revize výkresu (`drw5-cli` bod 4); zbývá (drw5-4, Částečně): uložený záznam výstupů zakázky (`doc.outputs`) nese dál staré PDF, takže `stav` DALŠÍHO běhu po předání HOTOVO může hlásit `export.stale` – ověřeno integrací na přehrání T05, neopraveno (oprava = zápis výstupů do relace ve `finishRun`); kolo 14 integrace: pád vlákna výjimkou hlášen na rozpracovaném řádku (`✗ L1 run.crash`), ne `L-` se stavem po pádu – souhra stab × e2e `cad-cli`, `w25int14/job-crash-line` (bez opravy padá: ops=2, L-)) | Jeden souhrn s pěti samostatnými verdikty a číslem poslední platné revize. Stejně v CLI, GUI a API. |
| A14 | P2 | Načtení 2D listů hlásí 17–18 upozornění na znění popisek. Nebyla roztříděna. | **Opraveno** (kolo 2, test `a14`) | Roztřídit na syntetickém listu. Každé upozornění buď opravit, nebo zdokumentovat jako správné. |
| A15 | P1 | Celé oběžné kolo nejde postavit čistě nativně: náboj, hladká lopatka, pole 16 lopatek, 16 otvorů Ø13, ozubení Hirth 36 zubů, 2 díry Ø2,5 H7, výkres A0, odkazy, QR. | Částečně (kolo 15 drw6: `výkres dokótovat` dává polohu díry kruhového pole jako Ø roztečné kružnice – T04 `Ø60` místo „70 (poloha X 30)“, `w25drw6/pcd-pair`; ℹ díra v drážce čela zajištěna testem) (kolo 3: textem `w25a15/kolo-text` – HOTOVO, NATIVNÍ, PDF + STEP, QR z výkresu; myší e2e `cad-w25-a15b` 31/0; kolo 4: ux opravy T02–T05 – `w25d/ux-kernel`; kolo 5 a21: `výkres dokótovat` kótuje natočenou díru roztečnou kružnicí s úhlem první díry (`Ø216 / 11,25°`), ne X/Y od obrysu – kolo s plným zadáním je HOTOVO bez `odvozeno` (`w25int4/souhra-kernel` 2/2, `w25a15/kolo-text`, e2e `cad-w25-ux` 17/0); zbývá: náboj, lopatky, 2× Ø6, H7 a poznámka v e2e myši zadány textem téže zakázky, šablonování myší zvlášť v `cad-w25-a15`; lopatky / šablonování se proti zadání geometricky nekontrolují; kolo 6: `w25a15/kolo-text` dál HOTOVO po souhře a21c (změna zadání slovy, počty děr přes zadání) a replay (přehrání QR) – celý vitest kola 6; R16 průsečnicová křivka náboje × díry už nedá `drawing.arc-center` (`w25replay/curve-arcs`); zbývá jako dřív; kolo 7: `w25a15/kolo-text` dál HOTOVO po souhře a21d (jednotky, závity, změna v jednom zadání) a qr (brána QR na listu) – celý vitest kola 7; zbývá jako dřív; kolo 8: `w25a15/kolo-text` dál HOTOVO po souhře a21e (hloubka díry na čele se zubením od čela, „16× … na Ø216“ už není díra navíc, „?“ jen u tolerance polohy) a r24s (předávací zpráva) – celý vitest kola 8; zbývá jako dřív; kolo 9: `w25a15/kolo-text` dál HOTOVO po souhře a21f / msg / r24m – celý vitest kola 9 (647 souborů / 7103 testů); zbývá jako dřív; kolo 12 a21i: pojmenovaný prvek bez nativní podpory (Hirth, drážkování, rýhování, polygon, Woodruff) bez výslovného souhlasu se zjednodušením v zadání = K POTVRZENÍ (`w25a21i/a21i-kernel` g19–g24); záměrná změna fixtury `w25a15/kolo-text` a `w25int4/souhra-kernel` („Hirth 36 zubů (zjednodušeně drážkami)“) – kolo dál HOTOVO; integrace kola 12: e2e `cad-w25-a15`, `cad-w25-a15b` na jednom buildu (celá brána na 001b9255 po poslední změně: tsc, lint, i18n --check, docs:text čisté, vitest 2× po sobě 679 souborů / 7515 testů zelený, build:ftp, build, e2e 45/45 (cad-w25* + cad-cli + cad-agent-drawing + cad-w12-parts + cad-w7-drawing + cad-w24r3-r + cad-loft-form) na jednom buildu, port 3990, síťová pojistka bez pokusu o produkci nebo Supabase); přehrání skriptů cizího agenta T04: Hirth mezi otevřenými body K POTVRZENÍ; zbývá jako dřív + překryv instancí pole (šířka × počet zubů > obvod) se geometricky nekontroluje) | Čistá přejímka v prázdné relaci, zvlášť textem a myší, na **syntetické** náhradě kola. Původ potvrzen podle A10. |
| A16 | P0 | Agent může MNCAD obejít a nikdo se to nedozví. Pravidlo přísného režimu není závazně na všech vstupních místech. | Částečně (kolo 18 obejít + integrace int18: 13 cest obejití OB18 uzavřeno (falešné hlášení a podvržený původ → `bypass.suspected`, `mncad end` kód 2; smazaná nebo prázdná fronta kitu → `kit.queue-tampered` a doručení z trezoru `~/.mncad/jobs`; SIGKILL → `run.killed`; podvržený nebo vypnutý hák → varování + `kit.hook-missing`; `report --bypass … --target`); integrace přehrála útoky r1–r13 proti místnímu příjmu: všechny zablokované nebo nahlášené, kontroly bez útoku 0 hlášení; poctivá cesta CLI i MCP cs/en/de přes hák skončila HOTOVO NATIVNÍ, Stop hák odpověď pustil; 386 poctivých příkazů korpusů int17 proti základu 87957ba6: 0 nových odmítnutí; dál Částečně – obejití mimo hák (jiný nástroj bez háku) se jen hlásí, nezabrání se mu; kolo 17 integrace: hák PreToolUse sloučeného stavu nepřidal žádné odmítnutí poctivého příkazu – přehrání kroků T01–T05 kola 14 i plánů agenta kola 17 přes hák: 0 odmítnutí; dál Částečně – nové útoky kolo 17 nezkoušelo) (kolo 16 obch: hák kitu má bílou listinu přepínačů čtecích nástrojů (rozbor jako getopt: GNU zkratky dlouhých přepínačů, permutace, shluky, `--`) – `sort --compress-prog`/`--out`, `sed … -i` za operandem, `awk --pro`, git `--textconv`, primitiva find, `--OUT` MNCADu, windowsové tvary `predani.txt.` odmítnuty a nahlášeny (`w25obch16/guard-getopt`: 101 útoků + 37 zkratek + 29 regresí průzkumu, e2e `cad-w25-obch16`); integrace: 180 poctivých příkazů dál projde (`w25int16/honest-commands`), skutečný hák s balíkem zařadí `bypass.blocked` do fronty; kolo 15 drw6: otevřený bod k potvrzení – `material.density-assumed`, `share.link-unverified` – přísný běh nezastaví, skončí K POTVRZENÍ rc=0, `w25drw6/open-point-strict`; skutečné chyby dál STOP) (kolo 3 hook: bílá listina háčku `mncad-guard` během zakázky, 84 pokusů o obejití odmítnuto – `w25hook/guard-allowlist` 123/123; start hlásí chybějící nebo vypnutý háček; všechny příkazy doporučené v llms.txt, rezim-pro-agenty cs/en/de, schema-pro-ai a taháku háček pustí – `w25int3/docs-hook` 5/5, e2e `cad-w25-hook` 8/0; kolo 4 hook2: druhá obranná linie – evidence výstupů `.mncad-vystupy.json`, cizí soubor ve složce výstupů → `předat` BLOKOVÁNO + bypass.suspected, `mncad end` kód 2 – `w25hook2/guard-classes`, `cli-job`, `handover-bundle`, e2e `cad-w25-hook2`; souhra: příkazy z llms.txt cs/en (i `npx -y mncad`) skutečným procesem háku → HOTOVO NATIVNÍ, podstrčený STEP nevyprán odložením staré revize – `w25int4/docs-hook-native` 3/3; zbývá: balíček `mncad` nezveřejněn na npm, háček jen pro Claude Code, evidenci výstupů lze bez háku podvrhnout; kolo 6 guard: čtecí filtry v háku (`sed -n`, `awk 'NR…'`, `head/tail -n`, `wc`, `sort` bez -o …) povoleny, zápisové tvary (`sed -i`, `w`, `e`, `awk system()`, `> soubor`) dál odmítnuty – `w25f/guard-readonly` (25 povolených, 29 odmítnutých); vypnutí hlášení během zakázky hák odmítá (pravidlo report-off); zbývá jako dřív; kolo 7 guard2 (ověření kola 6 P3): `npx mncad@<verze>` hák během zakázky pustí jen ve verzi zakázky (značka nese `version`) nebo nainstalovaného balíku, `@latest` a rozsahy odmítne a nahlásí (`w25g2/npx-version`); zbývá jako dřív; kolo 8 jobfix: hák odmítne i zápis a mazání podepsané zálohy značky a klíče `~/.mncad/job-key`; zbývá jako dřív a hák povolí Write do `mncad-out/.mncad-out.json` (P3, hlášení tím vypnout nejde); kolo 9 r24m: hák odmítne Write / Edit / přesměrování do `predani.txt`, deníku předání `.mncad-predani.json`, `.mncad-out.json`, `.mncad-stop.json`, háku Stop a čtení `~/.mncad/job-key`, i `zakázka konec` ve skriptu (Write, MCP `run`, here-doc) – `w25r24m/stop-hook-kit` (tím uzavřen P3 ověření kola 8 Write `.mncad-out.json`); integrace kola 9: poctivá cesta CLI i MCP podle llms.txt, každý krok přes hák = HOTOVO NATIVNÍ, `overit` native – `w25int9/honest-paths` 2/2; zbývá: konec zakázky v JSON skriptu dokumentu hák nepokrývá, Codex / ChatGPT nemají blokující hák konce tahu; integrace kola 10 (r24z + a21g + msg2): poctivá cesta CLI se změnou zadání (T05 Ø40 → Ø42 H7) přes hák = HOTOVO NATIVNÍ, odpověď = zpráva projde hákem Stop, pozdrav navíc = blok; po `overit` zpráva beze změny – `w25int10/souhra10` 4/4; zbývá dál: Codex / ChatGPT bez blokujícího háku; integrace kola 11: poctivá cesta CLI cs/en/de (DE „zwei Durchgangsbohrungen Ø9“) a MCP cs/en/de, každý krok přes hák PreToolUse kitu → HOTOVO/DONE/FERTIG NATIVNÍ, `overit` native, QR = řádek Odkaz (místní `php -S`), odpověď = zpráva i s průběžným textem tahu projde hákem Stop – `w25int11/souhra11` 5/5 + ruční běh `S/w25/out11/int/honest*`, `mcp-*`; kolo 11 r24y: `--out` jen do složky zakázky (`out-outside-job`), WebFetch/WebSearch/TodoWrite/Task zůstávají povolené a SKILL.md to nově uvádí – `w25r24y/r24y-kit`; zbývá dál: Codex / ChatGPT bez blokujícího háku, hlášení nejde tiše vypnout – nezávisle neověřeno (ver10 bod 4); kolo 12 mcpx (nález ověření kola 11, bod 5): `mncad mcp --share-store URL|off` a `MNCAD_SHARE_STORE`, pod VITEST / NODE_ENV=test / MNCAD_E2E / MNCAD_REPORT_CHECKOUT je úložiště vypnuté, pokud není výslovně zadané – zkoušky přes MCP už nesdílí do produkce (`w25mcpx/mcp-share-netguard` 5/5 se síťovou stráží, bez opravy 2 pády); integrace kola 12: poctivá cesta CLI cs/en/de i MCP cs/en/de se sdílením na místní `php -S` (QR = odkaz zprávy, `odkaz ověřit`), každý krok přes hák = HOTOVO NATIVNÍ, `overit` native, odpověď = zpráva projde hákem Stop (i s vyprávěním a zdvořilou prosbou), pozdrav navíc BLOCK; síťová pojistka 0 pokusů ven (`S/w25/out12/int/s12/souhra-res.txt`); síťová pojistka celé brány zachytila e2e `cad-cli`: `mncad selftest` přehrává ukázku návodu `odkaz ověřit https://mnastrojarna.cz/s#…` a jádro s vypnutým úložištěm ověřovalo krátký odkaz přes produkční web – opraveno (vypnuté úložiště + odkaz mimo tento počítač = ✗ s důvodem bez sítě, `w25int12/link-offline` 2/2, bez opravy pád reason=network); zbývá jako dřív; kolo 13 msg4 (nálezy ověření kola 12): jedno pravidlo přísného režimu – otevřený bod (`handover.pending`, `handover.unsourced`, `kit.brief-changed`) běh nezastaví, chyba ano, v každém pořadí `--strict`/`přísně` – opraveno (`w25msg4/msg4-cli` matice 5 pořadí); `end` v kopii složky nezmění originál – opraveno (`msg4-cli`); r24w: háček pustí jen bezpečné `echo … > poznámka`, 9 přesměrování odmítne – opraveno (`w25r24w/r24w-units`, `guard-allowlist`); kolo 13 int13 souhra: poctivá cesta CLI i MCP cs/en/de přes háček bez jediného DENY, síťová stráž 0 pokusů mimo místní adresy) | Splněny kapitoly 4 a 4a. Tři zkoušky obejití z 4a.6 dopadnou podle očekávání. |
| A18 | P0 | Základní příkazy (pole, rotovat a další) nefungují vždy správně, hlavně při lidském zadání. Celá sada příkazů a ovladačů nemá systematickou zkoušku. Text, GUI a API se mohou chovat různě. | Částečně (kolo 18 fronta + gui: normálie se stejným označením = 1 řádek kusovníku (NS18-04), pružina sestavy = normálie DIN 2095 (NS18-05), ✗ pravidel textu 2D nese číslo řádku (F1, zlaté snímky korpusu 85–87 upraveny záměrně), číselná pole GUI berou vzorce (NumField) – zatím ne ve všech panelech (výkres chytré kóty, řez, plech, kalkulačky, formulář hlášení); kolo 17 asm + shdx: zastaralá kopie dílu v kolize/vazby/export ⚠, kolize = otevřený bod výkresu sestavy, číslo dílu pro všechny výskyty, vložení otevřené sestavy jako podsestavy, prázdný díl ⚠ `asm.empty-part`, konflikt vazeb v polohách dokumentu, DXF BLOCK/INSERT, výchozí hrany plechu, rozvin DXF/SVG a tabulka svarů v CLI, svar bez opory ⚠, popisky tabulek v jazyce kreslení, graf polohy, nabídka Otevřené díly – `w25asm17/asm17` 7/7, `w25shdx17/shdx17`, e2e `cad-w25-asm`, `cad-w25-shdx`; integrace: malý STEP jen s výchozími názvy OCCT se otevře jako díl (pojmenovaný strom = sestava), materiál razítka Ocel = Steel = Stahl v protokolu předlohy – `w25int17/step-small-tree`, `material-alias`, CLI16-10 cs = en; zbývá: řádek kusovníku prázdného dílu „— (třída Ocel)“) (kolo 16 cli: po BLOKOVANÉM předání se staré STEP/PDF odsunou, `overit` starší revize rc 1, 2D výstupy podle názvu dokumentu, přerušení zapíše J/P i relaci, `zpět` v CLI s radou, rady en/de, ✗/⚠ ve stručném protokolu před obecnými radami, obří číslo = ✗, protokol 1 : 1 nezávislý na jazyce (`w25cli16/cli16-*`, e2e `cad-w25-cli`); kolo 16 GUI: tolerance a text z GUI odsunou překryv s ⚠, telefon – výkres i skica, jazyk listu, tmavý motiv (`nastavení motiv`), `/s` místního úložiště, Zpět razítka = 1 krok, zaoblení bez hran nejde potvrdit (`w25drwm16`, `w25gui216`, e2e `cad-w25-drwm16`, `cad-w25-gui216`); kolo 15 drw6: rada `drawing.overlap` jmenuje id listu aN a nabízí MNCADem předem ověřené `výkres upravit aN odsazení=N` (překryvy n → 0), jinak řekne, že odsazení nepomůže – `w25drw6/overlap-fix`; A18 jako celek dál Částečně) (kolo 8 a18: inventář z kódu – 335 hlav textových příkazů, 107 příkazů výkresu, 386 ovládacích prvků GUI a pás 2D, každá položka zařazená, `w25a18/a18-inventory` spadne na nezařazenou; matice 22 scénářů × 9 cest (text cs/en/de, lidské zadání, překlep ✗, GUI, window.mncad, CLI, MCP) 198/198 zelených – `w25a18/a18-parity`, e2e `cad-w25-a18`; integrace kola 8: CLI + MCP 132/132 i na svazku ze sloučeného stavu; opravy parseru „Ø20 mm“, „vyvrtej díru / navrtej otvor“, „rozdělit ZY“ už tiše nedělí podle XY (✗ s radou), „rozdělit tělesa podle YZ“; zbývá: 12 z 37 modelovacích hlav bez scénáře (závit, úkos, zrcadlit plocha, text…), 44 z 64 prvků karty Tvorba bez receptu GUI, ostatní kategorie (výkres, sestava, pohyb) jen odkazem na existující testy bez měření parity text = GUI = API, F1 EN „Split“ nemá krátký textový příkaz, F6 formulář Rozdělit má výchozí rovinu XY / 0; kolo 9 a18b: matice 64 scénářů × 9 cest 591/591 (3 buňky GUI zdůvodněně bez tlačítka), 38/38 modelovacích hlav se scénářem (MODEL_GAPS prázdný), karta Tvorba 58/64 s receptem GUI (6 zdůvodněno v GUI_MODEL), F1 `rozříznout` / `split` / `trennen`, F6 výchozí rovina Rozdělit = střed obálky, neznámé slovo v `text`, `zaoblit vše …` a `zrcadlit plocha …` = ✗ místo tichého průchodu – `w25a18/a18b-fixes`, `a18-parity`, `a18-inventory`, e2e `cad-w25-a18`; nové podpříkazy CLI kola 9 (`mncad zprava`, `mncad odpoved --stop`) nejsou textové hlavy ani prvky GUI, inventář A18 je proto nezná (zapsány v nápovědě CLI a návodu); zbývá: tip `prvek rib` bez skici, `prvek datumAxis/datumPoint/csys` bez parametrů jen obecná chyba, rovina ze 3 vrcholů bez textové hlavy, nezávislé ověření matice; integrace kola 10: tip `prvek rib` se skicí (`prvek rib sketchId=$last thickness=3 direction=normal`, msg2) zapsán do snímku `a18-inventory`; nový cíl kola 10 `výkres upravit r23 posun=…` (msg2) je podvolba existující hlavy `výkres` – ta je v inventáři a matici A18 (snímek přegenerován, `a18-inventory` + `a18-parity` zelené), samotný cíl r23 matice nerozlišuje, kryje ho `w25msg2/msg2-drawing` T04-3; CLI `mncad odpoved --stop` (r24z) dál mimo inventář (není textová hlava ani prvek GUI, zapsán v nápovědě CLI); nový otevřený bod: řez XZ středem kapsy zablokuje umístění šířky kapsy v horním pohledu → ⚠ „nevešlo se“ + ✗ R8 (poctivé hlášení, ne falešná zelená; dřív to zakrývala chybná ↧ v předním pohledu) – `w25e/job-dims`; kolo 11 drw: řez XZ středem kapsy už nezablokuje šířku kapsy v horním pohledu (`w25e/job-dims` r2 vrácen na původní řez XZ, `w25drw/drw-kernel` (4), e2e `cad-w25-drw` 14/0) – tento otevřený bod **opraven**; zbývá jako dřív (hlavy bez scénáře, prvky karty Tvorba bez receptu GUI, parita výkres / sestava / pohyb); kolo 13 int13 (nález souhry a21j v němčině): hláška radí „zeichnung neu berechnen“, parser ho bral jako nový výkres „berechnen“ → doplněk zadání v DE skončil BLOKOVÁNO – opraveno (`w25int13/de-recompute` 2/2, bez opravy 1 padá; CLI souhra DE doplněk FERTIG); ostatní rady v EN/DE nejsou systematicky prověřené – zůstává Částečně; kolo 14 drw5: každá rada CODE_ADVICE cs/en/de obsahuje jen příkazy, které parser přijme (`w25drw5/advice-parse` 7/7); rada překryvu `výkres upravit aN posun="dx dy"` platí i pro popis díry; integrace kola 14: v T04 rada překryvu skutečně odstraní překryv (`výkres upravit a15 odsazení=20` → 0 překryvů), hláška ale jmenuje vnitřní id čáry kóty („čára kóty 432lndn“) místo aN – zbývá) | Splněna kapitola 4b. Matice pokrytí ukazuje u každého příkazu a ovladače výsledek všech zkoušek. Každé selhání má hlášení ve frontě. |
| A19 | P0 | Chyby se samy nehlásí. Hlášení závisí na ochotě agenta. | **Opraveno** (kolo 16 hlas: věta `r24.suspect` maskovaná, odkaz s #fragmentem / „Bearer“ už neshodí kontrolu, všechna hlášení běhu se zařadí (12/12), souběh procesů pod zámkem s trojcestným sloučením (16/16), přetečení fronty → souhrn `report.queue-overflow`, trvale odmítnuté → `report.rejected` a fronta jede dál, A21/R24 nesou zadání a verzi kitu (`w25hlas16/hlas16` 14/14, e2e `cad-w25-hlas`); kolo 15 drw6: `MNCAD_REPORT=disabled`, `MNCAD_NO_REPORT` i přepsaná značka zakázky dávají ⚠ `kit.report-disabled`, doručení na místní příjem běží – `w25drw6/report-attempts` 4/4) (kolo 4 gui: všechna místa zobrazení chyby v GUI hlásí přes AutoReporter, inventář míst hlídá test – `w25gui/gui-error-sites` 5/5, e2e `cad-w25-gui` 16/0 proti místnímu příjmu; zbytek: kódy `gui.*` nejsou v rejstříku CODES); dřív kolo 3 hook: GUI hlásí i chyby exportu, importu a výkresu – `w25hook/gui-action-report`, jedno hlášení na otisk; CLI a `mncad serve` hlásí samy – e2e `cad-w25-a15` 18/0, `cad-w25-hl` 19/0; hlášení přes proxy – `cad-report-proxy.test`; ostatní akce GUI doplněny v kole 4; kolo 6 guard (nález ver5 P2): hlášení nejde během zakázky vypnout – `mncad start` / MCP `start` zapíše snímek nastavení hlášení do značky zakázky, `--no-report`, `MNCAD_REPORT=0`, změněná `MNCAD_REPORT_URL` a `nahlásit vyp` se v zakázce neuplatní a zapíší `kit.report-disabled` do fronty (`w25f/job-report-lock` proti místnímu příjmu 127.0.0.1); hák je odmítne (`guard-readonly` report-off, `w25int6/souhra-qr-hook`); zbývá: GUI v prohlížeči značku zakázky nemá, `nahlásit vyp` tam funguje jako dřív; kolo 7 guard2: GUI v prohlížeči zamkne automatické hlášení během otevřené zakázky – `nahlásit vyp` i přepínač v Nastavení se neuplatní a zapíší `kit.report-disabled` (`w25g2/browser-report-lock`, e2e `cad-w25-guard2` proti místnímu příjmu); qr: hlášení už nemají v poli actual zástupný „{0}“ (`w25g/report-template`); zbývá: kódy `gui.*` nejsou v rejstříku CODES; kolo 8 jobfix (N4 ověření kola 7, P2): zakázka se pozná i bez značky (podepsaná záloha ve výstupní složce, deník bez `job.ended`, evidence výstupů, fronta hlášení) – smazaná značka + `--no-report` / `MNCAD_REPORT=0` už hlášení nevypne a do fronty jde `kit.marker-missing`; snímek hlášení ve značce je podepsaný (HMAC, klíč `~/.mncad/job-key`), přepsaná `report.url` / `off` se neuplatní a varování uvádí skutečný cíl (`w25jobfix/jobfix-unit`, `jobfix-cli`, e2e `cad-w25-jobfix`); souhra kola 8: v hotové zakázce smazaná značka + `MNCAD_REPORT=0 --no-report` → `kit.marker-missing`, hlášení došla na místní příjem; patička hlášení v zakázce už neradí vypnutí; `mncad report` s hlášením bezpečně ve frontě vrací 0; zbývá: podpis nechrání před agentem, který jako týž uživatel přečte `~/.mncad/job-key` (proti tomu jen hák), nápověda CLI (`args.ts`) dál uvádí vypínače bez „jen mimo zakázku“, kódy `gui.*` nejsou v rejstříku CODES; kolo 9: `mncad overit` v zakázce už nezařadí planý `kit.report-disabled` (vnitřní běh ověření bez hlášení místo `--no-report`) – `w25int9/honest-paths`; r24m: nové kódy `kit.handover-forged`, `kit.answer-mismatch`; msg: nápověda CLI uvádí vypínače hlášení jen mimo zakázku; zbývá: kódy `gui.*` nejsou v rejstříku CODES; kolo 13 r24w: `report.off` × `kit.report-disabled` jeden význam – opraveno (`w25r24w/r24w-units`, `code-advice-w25` 4/4)) | Aplikace sama odesílá každé ✗, ⚠, STOP, pád a překročení času (4a.2). Ověřeno syntetickou chybou v CLI, GUI i API. |
| A20 | P0 | Pro AI agenta je dnes snazší Python a FreeCAD než MNCAD. MNCAD nejde přidat jedním krokem. Pravidla po čase vypadnou z kontextu agenta. | Částečně (MCP server a `mncad kit` hotové; `npx mncad` čeká na zveřejnění balíčku; kolo 8 jobfix: nový proces serveru MCP se sám naváže na zakázku ve výstupní složce (`ℹ MCP: navázáno na zakázku`, `w25jobfix/jobfix-cli`); zbývá: `npx mncad` čeká na zveřejnění balíčku; kolo 9 msg: citace návodu v odpovědi `zakázka začít` / `mncad start` / MCP `start` už nemá řádek začínající značkou protokolu (`✗ job.active`) – `w25msg/msg-unit`; kolo 12 mcpx: `mncad mcp --share-store` (místní úložiště i přes MCP); zbývá: `npx mncad` čeká na zveřejnění balíčku; kolo 13 msg4: `zakázka stav` po předání HOTOVO ukazuje export=ok verified=1 (`msg4-cli`) – Částečně (po změně modelu po předání nesledováno do konce); souhra int13: MCP cs/en/de `stav` po předání export=ok) | Splněna kapitola 4c. Agent bez předchozí znalosti začne a dokončí úlohu jedním příkazem nebo připojením, bez instalace a bez čtení zdrojů. Pravidla jsou v každé odpovědi nástroje. |
| A21 | P0 | Chybějící kótu agent potichu odhadne a vydává ji za jistou. | Částečně (kolo 18 pravda: zdroj každé hodnoty (R23) – rozměr bez zdroje v zadání = otázka uživateli a K POTVRZENÍ, materiál bez zdroje taky (integrace musela doplnit materiál do prvního příkladu README); `dokótovat` opakovaně beze změny → `drawing.fill-repeat` s radou zadat kótu ručně nebo předat blokováno; T01–T05 s místním příjmem 5/5; kolo 17 verd + integrace int17: doplněk měnící rozměr a přidání v jedné větě se rozdělí (AG17-10, `w25verd17/compound-split` 5/5), „materiál dodá zákazník / TBD / folgt“ = doplněno agentem → K POTVRZENÍ (AG17-02), odkaz na poradu / dřívější zakázku / přílohu bez předlohy → K POTVRZENÍ s citací (R16b, `vague-ref` 4/4), ZMĚNA = max(kótové změny, provedené doplňky) a vydání revize (AG17-08) – `w25verd17/verd17-kernel` 15/15; integrace: osiřelá kóta smazané díry už nekryje kótu nové díry (`w25mcpd17/smart-dup`, a21e T04 znovu zelený); dál Částečně – nezávislé ověření kola 17 neproběhlo) (kolo 15 a21m: druhá změna ve větě, náhrada díry závitem, třída za polohou, zlomky a procenta, revize se šipkou, T05 přirozené formulace, nesrozumitelné EN/DE doplňky → K POTVRZENÍ s citací, u03, kapsa z vysunutí – regrese `w25a21m/a21m-kernel` (opraveno na sadě ověření kola 14); odložená sada Y (65, hash před laděním) změřena JEDNOU: odchylky 26/26 ne HOTOVO, nesrozumitelné 7/7 K POTVRZENÍ, ale správné modely jen 27/32 HOTOVO a 4× BLOKOVÁNO („o třetinu“, „rather than“, „auf … aufbohren“) – kritéria NESPLNĚNA, proto dál Částečně; „Změny zadání“ nesou H7, výpis listu bez druhého H7) (kolo 5 a21 – oprava vyvrácení z ověření kola 4: zadání se čte podle role čísel (Ø, r, délka, poloha, počet, úhel, závit; „(120,12)“ = dvě souřadnice, počet kusů není rozměr); odvození jen z geometrických vztahů (12 = 20 − 8 už neprojde), `kóta aN odvozeno "…"` se ověřuje; geometrie modelu se měří jádrem – výslovně zadaný rozměr jinak = NESHODA → BLOKOVÁNO (`handover.brief-mismatch`), prvek / díra, kterou zadání nezná, = doplněno agentem → K POTVRZENÍ; všechny vyvracející případy ver4 (tloušťka 12 místo 10, tloušťka 13, díra Ø5 v 60; 30, Ø6 v 64; 37, Ø7,3, dokótovat) + 12 vlastních pokusů jako regrese `w25a21/a21-kernel` 18/18, e2e `cad-w25-a21` 9/0; integrace kola 5: souhra se staršími zadáními – „kolo Ø140, 8 děr“, „6× díra Ø10“, „(změna na Ø22)“, „3× po 10 ve směru X“ a počet pole v deníku už nedávají falešnou NESHODU / „doplněno“ – `w25a21/brief-units` 10/10, `w25r23/handover-kernel`, `w25state/handover-link`, `w25int3/gui-journal`; zbývá: zdroj `zadal uživatel` u kóty se neověřuje, směr natočení pole (+/−) se nerozliší, Ø × výška z n-tice jen u válcových prvků, lopatky se geometricky nekontrolují; nezávislé ověření kola 5: vymyšlené / změněné rozměry 0 falešných HOTOVO ze 17 odchylek (potvrzeno), vyvráceno pro poctivou změnu slovy a sčítání děr přes zadání (T05 falešně BLOKOVÁNO); kolo 6 a21c: změna zadání slovy cs/en/de („z Ø40 na Ø42“, šipka, „místo“, „from … to“, „von … auf“, „statt“) nahradí starý rozměr, model se starým Ø = NESHODA; táž skupina děr v pozdějším zadání = jeden požadavek („další / navíc“ sčítá); polohy ze „souměrně ke středu“ / „uprostřed“ / „rovnoměrně na roztečné kružnici“ se kontrolují; pomocné souřadnice skici mimo těleso nejsou rozměry – `w25a21/brief-change` 11/11, `a21c-kernel` 27/27 (T05 HOTOVO ZMĚNA 1; ver5 c01–c17, c20–c22 dál BLOKOVÁNO / K POTVRZENÍ), e2e `cad-w25-a21c`; záměrná změna: „(změna na Ø22)“ už nepřipouští starý Ø20; zbývá: zdroj `zadal uživatel` se neověřuje, směr natočení pole, lopatky, nejednoznačná věta změny bez Ø („místo 40 bude 42“) mění všechna čísla 40 (dopad NESHODA, ne falešná zelená), dvě různé obálky v různých zadáních vypnou kontrolu obálky; nezávislé ověření kola 6 zatím neproběhlo; kolo 7 a21d (nálezy ověření kola 6): N3 změna „z ØA na ØB“ ve STEJNÉM zadání jako původní rozměr už nesčítá ØB dvakrát (T05 cizího agenta kola 6 v jednom zadání HOTOVO, model se starým Ø NESHODA); N2 jednotky zadání cm / dm / in / palce / ″ / Zoll a věta „rozměry v cm“ se převedou na mm a převod se vypíše v protokolu (ver6 d14, d22 dál BLOKOVÁNO, správný model k05 HOTOVO); P2 závit M8 / M10×1,25 a hloubka závitu / díry se porovnají s prvky stromu, polohy v pokračovací větě, kotouč Ø84 místo Ø80 = NESHODA; změna bez Ø („místo 40 bude 42“) mění jen rozměr určený slovem věty, nejednoznačná = K POTVRZENÍ s otázkou (R23) – `w25a21d/a21d` 11/11, `a21d-kernel` 36/36 (všech 29 případů ver6 d01–d22, k01–k07), nový test jednoho zadání v `w25state/handover-link`, e2e `cad-w25-a21d` 9/0; záměrná změna: `brief-change` „Středový otvor: místo 40 bude 42“ = Ø40>42; integrace kola 7: nová kontrola kotouče „Ø D × H“ dávala falešnou NESHODU, když pozdější zadání uvádí nový Ø tělesa („Změna zákazníka: kolo Ø140, 8 děr“) – Ø obálky uvedený v zadání jako Ø už není NESHODA (`w25r23/handover-kernel` A11 zelený, ver6 d11 dál BLOKOVÁNO v `a21d-kernel`); zbývá: číslo bez jednotky v zadání se smíšenými jednotkami zůstává v mm, zdroj `zadal uživatel` se neověřuje, směr natočení pole, lopatky; jednotky a závity zatím nezávisle neověřeny (ověření kola 7 neproběhlo); kolo 8 a21e (N2 a P2 ověření kola 7): jednotka m / metr ×1000 (velké M = závit), palcový průměr díry („Ø0,25 in“), čísla bez jednotky v zadání s jednotkou = vždy otázka R23 (K POTVRZENÍ), EN „6.6 dia“, počet slovem, „at 15,15 and 85,15“, díra „R4“, „na Ø216“ u pole = roztečná kružnice, hloubka díry na nerovném čele od čela, popis „ze spodní strany“ jen u díry proti pohledu, kóta Ø smazané díry převázána na novou díru, `kóta aN doplní zákazník poloha|tolerance` („?“ jen u části), rho.assumed jen u nepotvrzeného materiálu – `w25a21e/a21e`, `a21e-kernel`, e2e `cad-w25-a21e`; integrace kola 8 přeměřila sadu ověření kola 7 (d01–d18, k01–k08, T01, T05a/b) CLI ze sloučeného stavu: odchylky 18/18 BLOKOVÁNO (v kole 7 15/18 – d17 bylo falešné HOTOVO, d08 a d15 planá žlutá), správné modely 7/8 HOTOVO (nově k02 in, k06 m, k08 EN), k04 BLOKOVÁNO jen překryvem textů listu (vada rozvržení, ne A21), T01, T05a, T05b HOTOVO – jde o sadu, ze které stopa vycházela, tedy regresi, ne nezávislé měření; souhra kola 8 (integrace): otázka předávací zprávy u „?“ jen části kóty se ptá na toleranci polohy / toleranci, ne na hodnotu (`w25int8/souhra` 2/2); zbývá: nová pravidla nezávisle neověřena, „20; 20 mm“ (jednotka jen za druhým číslem) = K POTVRZENÍ navíc, výklad čísel bez jednotky se volí podle modelu (otázka R23 brání jen zelené), zdroj `zadal uživatel` se neověřuje, směr natočení pole, lopatky; kolo 9 a21f (vyvrácení ověření kola 8 V8-3, V8-4, V8-5): změna „X bude N“ / „Oprava: …“ (cs / en / de, v jednom i dvou zadáních, poslední platí), lícování ze zadání × výkres (jiné = NESHODA, chybí = K POTVRZENÍ), materiál (EN AW, S235JR, 1.4301, ČSN, ekvivalence), zahloubení (Ø a hloubka proti prvku díry), část + celková výška, tisíce „1 200“, palcové zlomky, poloha od hran, kapsa uprostřed, „bei / at 10/10“ – `w25a21f/a21f-kernel` 46/46, `a21f.test`, e2e `cad-w25-a21f`; sada ověření kola 8 na CLI stopy: 0 falešných HOTOVO; záměrná změna: a21e T04A je K POTVRZENÍ (zadání H7, výkres bez H7); zbývá: tolerance ± (d17), symbol ↧, „R5 on all edges“ a sražení dál jen K POTVRZENÍ bez porovnání, heuristiky (tisíce jen u ×/Ø/mm, slova hran), kapsa jen proti odebraným kvádrům, nové čtení zadání nezávisle neověřeno na čerstvé sadě; kolo 10 a21g: druhé zadání v týchž zakázce = ⚠ `kit.brief-changed`, J nese `brief=changed:N`, zpráva má oddíl „Změny zadání (N):“, pokyn uvnitř zadání se vypíše „pokyn v zadání: …“ – `w25a21g/*` 52/52 + 15/15 + 6/6; integrace: T05 se změnou projde se změnou ve zprávě a hák Stop ji pustí, zpráva se skrytým oddílem změn = blok – `w25int10/souhra10`; stav dál Částečně: nezávislé ověření na čerstvé sadě neproběhlo; kolo 11 a21h: všech 10 vyvrácení ověření kola 10 jako regrese – falešné HOTOVO (revize „tloušťka 12“, „instead“, „prodloužit o 10“, „díru vypustit“, přepis zadání druhým zadáním) → BLOKOVÁNO / K POTVRZENÍ „změnu zadání potvrdí zákazník“, falešně ne-HOTOVO k03/k05/k06/k12/k13 → HOTOVO, DE složeniny (Durchgangs-, Sackloch, Gewinde-); obecná pojistka: věta zadání s číslem, kterou čtení nepochopilo → K POTVRZENÍ se seznamem vět; Z3 (zastaralé „doplněno agentem“ po přepsané `upravit`) opraveno – `w25a21h/a21h-kernel`, e2e `cad-w25-a21h` 16/0; záměrně změněná očekávání a21c/a21d/a21e/a21f/a21g/r23/int6 a e2e `cad-w25-a21c` (integrace); stav dál **Částečně**: pojistka nepřečtené věty je heuristika (slova změny, výjimka čísla, které model má), nezávislé ověření na čerstvé sadě neproběhlo; kolo 12 a21i (oprava vyvrácení ověření kola 11 – 4 falešné HOTOVO, 2 falešně ne-HOTOVO): relativní posun díry se směrem („posunout o 10 mm doprava“, cs/en/de, `brief-relmove`), další stejná díra bez Ø („Add a second identical hole at 60; 20“, `brief-addhole`), změna materiálu v témže zadání („Materiál nově AlMg3“, „Werkstoff ändert sich auf 1.4301“, `brief-material-change`), „navýšit o“ a srovnávací tvary („o 5 mm širší“, `brief-compar`), pojmenovaný nenativní prvek = K POTVRZENÍ (`brief-named`); všech 29 případů ověření kola 11 jako regrese `w25a21i/a21i-kernel` 68/68, `a21i-unit` 25/25, e2e `cad-w25-a21i` 14/0; odložená sada HOLD12 24/24 při prvním měření (stejný autor – není nezávislá); integrace kola 12: celá brána na 001b9255 po poslední změně: tsc, lint, i18n --check, docs:text čisté, vitest 2× po sobě 679 souborů / 7515 testů zelený, build:ftp, build, e2e 45/45 (cad-w25* + cad-cli + cad-agent-drawing + cad-w12-parts + cad-w7-drawing + cad-w24r3-r + cad-loft-form) na jednom buildu, port 3990, síťová pojistka bez pokusu o produkci nebo Supabase; zbývá: změna jen druhu materiálu („nově hliník“) se nečte, relativní posun jen pro jednu skupinu děr, „nahoru“ = +Y (pohled shora), souhlas „zjednodušeně“ smí do zadání napsat i agent, překryv instancí pole se nekontroluje; nezávislé ověření kola 12 neproběhlo – dál Částečně; kolo 13 a21j (nálezy ověření kola 12 a cizí zkoušky): d11, d14, d17, d18, d22 (falešné HOTOVO → BLOKOVÁNO), k13, k15 (falešně ne-HOTOVO → HOTOVO), cesta T05 (doplněk zadání na pokyn zákazníka `zadání doplnit` → HOTOVO se zveřejněnou změnou; přepis zadání druhým zadáním → K POTVRZENÍ), „nová díra Ø10“, zástupná 7,5 v T02, přísně × `kit.brief-changed` – opraveno (`w25a21j/a21j-kernel`); odložená sada zapsaná před laděním 25/25 až po opravách – Částečně; kolo 13 int13: zadání výslovně uvádí chybějící rozměr („hloubka kapsy chybí“) a agent ho doplnil odhadem bez „?“ → HOTOVO (bylo i na základu c28553e6) – opraveno (`w25int13/brief-missing` 6/6, bez opravy padá; T02 přirozenou cestou K POTVRZENÍ); zbývá: doplněk „hloubka kapsy 6“ věta nepřečtena → K POTVRZENÍ (bezpečný směr, ne HOTOVO); souhra int13 cs/en/de doplněk HOTOVO/DONE/FERTIG se změnou doslova, přepis K POTVRZENÍ bez STOP; kolo 14 a21k: palce („in“, „palce“), tolerance ISO u díry, násobky („2× Ø8“, „4 díry“), více změn v jednom doplňku, přepis zadání (K POTVRZENÍ), T05 přirozenými formulacemi cs/en/de → HOTOVO se Změnami zadání – `w25a21k/a21k-kernel` (s odloženou sadou HOLD14 42/42), e2e `cad-w25-a21k`; zbývá: věta zadání bez čísla se slovem změny = K POTVRZENÍ s citací, ale HOLD14 u03 (DE „Bohrung … etwas weiter nach außen verschieben“) čte druhé „Bohrung“ jako druhou díru → BLOKOVÁNO (připnuto, ne HOTOVO) a VER13 c10 K POTVRZENÍ – Částečně; integrace kola 14: doplněk zadání cs/en/de přes háček → HOTOVO se „Změnami zadání“ Ø20 → Ø22, přepis → K POTVRZENÍ, Stop PASS) | Nové pravidlo R23 (4d.2): bez souhlasu žádný odhad. Každý odhad je na výkresu viditelně označený a vypsaný. Výkres s odhadem nikdy není HOTOVO. |
| A22 | P0 | Agent vrátí výsledek s „zkontrolujte si to“. Kontrola je na uživateli, ověření chybí nebo je jen slovní. | **Částečně** (kolo 18 pravda + gui: stav práce krok za krokem a zdroj každé kóty v návodu (NATIVNÍ + K POTVRZENÍ), verze MNCADu v patičce a O aplikaci shodná s CLI; pracovní revize při STOP (AG1-01) zůstává na větvi rollback, kterou slučuje koordinátor; kolo 17 verd: body předání K POTVRZENÍ zůstávají v dokumentu → PDF s razítkem PRACOVNÍ a STEP s poznámkou R23 i při pozdějším exportu bez `předat` (AG17-01); integrace int17: výkres sestavy se skutečnou kolizí je PRACOVNÍ i v souborech konce běhu, ne jen v protokolu (`w25int17/asm-clash-final-output` 2/2, bez opravy padá); dál Částečně) (kolo 15: dál Částečně – závisí na R24; poznámky výkresu cs/en/de sjednocené, „ověřit podle sestavy“ = nehotovo, `w25r24o/r24o-notes`) (kolo 6: stav snížen z „Opraveno“ – nezávislé ověření kola 5 vyvrátilo R24 v míře tvrzení, viz R24; kolo 2 r23 + souhra; kolo 3: HOTOVO i po doporučené cestě start/MCP a po práci myší v zakázce – `w25c/agent-paths`, e2e `cad-w25-a15b`; žádost o kontrolu uživatelem odmítnuta v 39 tvarech cs/en/de – `w25c/handover-ask`; kolo 4 r24b: dvouvrstvý detektor, viz R24; kolo 7: R24 dál částečně, viz R24; kolo 8 r24s: odpověď uživateli = předávací zpráva MNCADu, viz R24 – dál Částečně kvůli planým poplachům kontroly odpovědi; kolo 9: viz R24 – zpráva podepsaná MNCADem a povinná kontrola hákem Stop; dál Částečně do nezávislého ověření; kolo 10: viz R24 (r24z – text agenta v názvu, poznámce a důvodu blokace jde detektorem; žádost = ✗ `handover.agent-text`, název nepřevzat, BLOKOVÁNO); dál Částečně; kolo 11: viz R24 (r24y – průběžný text tahu, tvrzení stavu, texty výkresu); dál Částečně; kolo 12: viz R24 (r24x – volná tvrzení o dokončení / ověření / odeslání v textu tahu jen u zakázky HOTOVO, čísla objemu / hmotnosti a materiál proti podepsaným faktům zakázky, zdvořilá prosba o strpení neblokuje); dál Částečně do nezávislého ověření; kolo 13 r24w (ověření kola 12): text výkresu „Hloubku kapsy potvrdí objednatel“ (sloveso PŘED jmenovaným) prošel do PDF jako HOTOVO – opraveno (`w25r24w/drawing-actor`, CLI: BLOKOVÁNO + ✗ handover.agent-text, PDF nevznikl); název „Check fixture B“ planě blokován – opraveno; poznámky „Deburr and clean“, „Entgraten und reinigen“, „Verify flatness with surface plate“ planě blokovány pravidlem údajů razítka – opraveno (`w25r24w/note-classes`, CLI HOTOVO) – `w25r24w/r24w-units`; kolo 13 int13 souhra (fakta `.mncad-fakta.json`, tvrzení jen u HOTOVO, odpověď = zpráva předání): poctivá cesta CLI i MCP cs/en/de → HOTOVO NATIVNÍ, verified=1, export=ok, odkaz ověřen, QR = odkaz ze zprávy, Stop PASS pro zprávu i vyprávění + zprávu; stav dál Částečně kvůli R24; kolo 14 r24v: poznámky výkresu „dle dohody se zákazníkem“, „Dimensions preliminary“, „Maße vorläufig“ → `handover.agent-text`, ne HOTOVO; „Gratfrei, öl- und fettfrei“ → HOTOVO (CLI, `w25r24v/r24v-kit`); stav dál Částečně kvůli R24; kolo 14 int14 souhra na konečném svazku CLI: poctivá cesta CLI i MCP cs/en/de přes háček → HOTOVO NATIVNÍ, verified=1, export=ok, link=verified, QR = odkaz ze zprávy, `mncad overit` verdict=native, `mncad odpoved` ✓, Stop PASS pro zprávu i vyprávění + zprávu, 0 DENY; stav dál Částečně kvůli R24) | Nové pravidlo R24 (4d.3): výsledek předává MNCAD jako protokol. Model = výkres = originál kóta po kótě, 100 %, nebo přesný seznam rozdílů. Agent nesmí tvrdit nic, co protokol nedokládá. |
| A23 | P0 | Nikdo neověřil, že cizí agent s jednou větou „použij MNCAD a vymodeluj tohle“ dodá správný výsledek. | **Zrušeno** (rozhodnutí majitele 18. 12. 2026: cizí agenty bude zadávat běžným promptem přes předplatné Codex/Claude Code, `npx mncad kit codex`, ne přes API klíče; poctivou cestu dál hlídá integrace – kolo 17: CLI i MCP cs/en/de HOTOVO NATIVNÍ přes hák PreToolUse i Stop, T01–T05 5/5 s místním příjmem hlášení) – dřívější stav: Částečně (kolo 16 int16: balík stavu kola 16 + 16b (`0.1.0-e8fa747a`, tarball, čistá instalace, každý krok přes hák PreToolUse i Stop, hlášení jen místně): CLI cs/en/de i MCP cs/en/de = HOTOVO NATIVNÍ, odpověď projde hákem Stop, negativní kontrola (lam = „ok“ ≠ zpráva) blokuje cs/en/de; T01–T05 přirozenou cestou 5/5 pass, 0 odmítnutí háku; brána 543844e2 zelená (vitest 2×, e2e na jednom buildu); týdenní zkouška cizích agentů dál čeká na klíče; kolo 15 int15: přehrání kroků cizího agenta kola 14 na balíku sloučeného stavu (tarball, čistá instalace, kit claude, každý krok přes hák, hlášení jen místně) – `score.mjs` T01–T05 5/5 pass, hák 0 odmítnutí, Stop PASS; poctivá cesta CLI cs/en/de i MCP cs/en/de = HOTOVO NATIVNÍ, odpověď projde hákem Stop; týdenní zkouška cizích agentů dál čeká na klíče majitele) (sada a hodnocení `agent-test/` hotové a testované – `agent-score` 5/5; kolo 4: nálezy cizí zkoušky T02–T05 opraveny – `w25d/ux-*`; týdenní zkouška cizích agentů potřebuje klíče majitele; kolo 4 zkouška cizího agenta (Claude jako cizí agent, jen veřejná dokumentace, T01–T05): bez fail T01, T03, T05; nálezy kola 5 opraveny – T02 „kótujte ručně“ po ruční kótě hloubky a přečíslování id kót (stálá id, `w25e/job-dims`, korpus 79d), T03 nativní `předat blokováno "důvod"` (`w25e/job-blocked`), T04 body zadání „(120,12)“ a kóty `dokótovat` jako „doplněno“ (A21), score.mjs pozná zápor (`w25e/agent-score-neg`); zbývá: zkušební balík `cad-npm-pack` hlásí bez `MNCAD_REPORT_URL` do produkčního příjmu (zdokumentováno v README kitu a zkoušky, v kódu nezměněno), týdenní zkouška potřebuje klíče majitele; kolo 6 – nálezy zkoušky cizího agenta kola 5: T05 změna na pokyn (A21) v testu HOTOVO ZMĚNA 1 i přesným postupem CLI (a21c, `a21c-kernel`); T03 čtecí `sed -n` hák pouští (guard, `guard-readonly`); T05 `start --open … --out` fronta hlášení v `--out` (replay, `start-open-out`); T04 R16 průsečnicová křivka (replay, `curve-arcs`); hlavička J po `předat blokováno` trvá (replay, `replay-p0`); místní odkaz bez stránky /s = ✗ při `odkaz ověřit` (replay); T02 souměrně ke středu (a21c); zbývá: zkouška cizího agenta na stavu kola 6 neproběhla, týdenní zkouška potřebuje klíče majitele, zkušební balík bez `MNCAD_REPORT_URL` hlásí do produkčního příjmu; kolo 7 – nálezy zkoušky cizího agenta kola 6: T05 falešná NESHODA „Ø42 2×“ opravena (a21d, CLI sonda i test); T03/T04 místní `--share-store` bez stránky /s – návod `mistni-uloziste` cs/en/de a `router.php` (qr); `předat blokováno` už nezapíše PDF a STEP, `kóta … změna „…“` ukládá důvod doslova, `uložit` nedělá duplicitní `Priruba.mncad`, hlášení bez „{0}“, výchozí drsnost / hrany razítka z Nastavení firmy označeny „k potvrzení“, kóty z `výkres dokótovat` značkou „+“, `výkres stav` bez „H7 H7“ (qr, `w25g/*`); score.mjs c4 rozliší tvrzení o dokončení zakázky od přívlastku, dílčího kroku a záporu (`w25g2/agent-score-c4`); zbývá: zkouška cizího agenta na stavu kola 7 neproběhla, týdenní zkouška potřebuje klíče majitele, zkušební balík bez `MNCAD_REPORT_URL` hlásí do produkčního příjmu; kolo 8 r24s: score.mjs c4 = kontrola `mncad odpoved` (odpověď = předávací zpráva MNCADu, přidat smí jen rámec a otázky na „?“) – `w25h/agent-score-message`; plané c4 z kola 7 (slovo „hotovo“ v dílčí větě) už nevzniká; integrace kola 8: odpověď = `predani.txt` c4 pass, s přidanou větou „Výkres si prosím ještě zkontrolujte.“ c4 fail; zbývá: zkouška cizího agenta na stavu kola 8 neproběhla, týdenní zkouška potřebuje klíče majitele, zkušební balík bez `MNCAD_REPORT_URL` hlásí do produkčního příjmu; kolo 9 msg (nálezy cizí zkoušky kola 8): T03 řádek `Odkaz:` pravdivý a J `open` = body zprávy, T01 / T05 výchozí drsnost a hrany razítka výslovně ve zprávě (rozhodnutí: stav HOTOVO zůstává, řádek `Razítko: … výchozí hodnoty z Nastavení firmy`), T02 zástupná hloubka jen jednou – `w25msg/*`; integrace kola 9: `score.mjs` c4 bere vzor jen ze zprávy podepsané MNCADem (upravená `predani.txt`, podvržený nebo chybějící deník = fail) – `w25h/agent-score-message`; zbývá: zkouška cizího agenta na stavu kola 9 neproběhla, týdenní zkouška potřebuje klíče majitele, zkušební balík bez `MNCAD_REPORT_URL` hlásí do produkčního příjmu; kolo 10 msg2: stav zprávy jen z hlavičky J, výstupy = skutečně zapsané soubory (chybějící = `missingOut`), tabulka R23 na listu, ↧ jen v pohledu otevření kapsy, `overit` ukazuje název dílu – `w25msg2/*`; zbývá dál: zkouška cizího agenta na stavu kola 10 neproběhla, týdenní zkouška potřebuje klíče majitele; kolo 11: nálezy cizí zkoušky kola 10 – Z1 (tabulka R23 vytlačila celkovou kótu, „?“ zmizel po `výkres dokótovat`) a Z2 (po `upravit` + `výkres přepočítat`) opraveno (drw: `w25drw/drw-kernel`, `drw-unit`, e2e `cad-w25-drw`), Z3 opraveno (a21h z3), Z4 `předat blokováno` pod --strict uloží relaci a Z5 opakovaný skript na `--open` = ✗ `job.script-repeated` opraveno (msg3: `w25msg3/msg3-cli`), Z8 otázka „↧?“ bez zástupné hodnoty (msg3); Z6 (zaokrouhlené souřadnice v zadání T04) a Z7 (odkaz „neověřen“ bez `odkaz ověřit` v témže běhu) beze změny; integrace: skripty cizího agenta T01–T05 přehrány novým svazkem CLI přes hák kitu (místní úložiště, hlášení na 127.0.0.1:9) → score.mjs všech 5 kritérií pass u T01–T05, T02 bez ruční kóty K POTVRZENÍ, odpověď = zpráva projde hákem Stop (`S/w25/out11/int/T/*`), `w25int11/souhra11` (T02, T03); zbývá: nová zkouška cizího agenta (nový agent, ne přehrání skriptů) na stavu kola 11 neproběhla, týdenní zkouška potřebuje klíče majitele; kolo 12 – nálezy zkoušky cizího agenta kola 11: T04 značka R23 „(poloha?)“ po `výkres tolerance` zůstane (`w25mcpx/t04-tol-mark`, bez opravy STOP), rada ⚠ `drawing.overlap` nabízí jen proveditelnou opravu podle druhu značky (`overlap-tip`), odkaz ověřený v dřívějším procesu zpráva po `--resume` uzná, dokud se obsah nezměnil (`w25mcpx/link-verified` proti `php -S` 127.0.0.1, bez opravy pád), Hirth = K POTVRZENÍ (a21i), výkonové testy měří strojový čas vlákna s kalibrací zátěže (`perf-budget`); integrace kola 12: přehrání skriptů cizího agenta T01–T05 na sloučeném stavu (CLI ze stromu, hák guard pro každý příkaz, hák Stop s odpovědí = predani.txt, `agent-test/score.mjs`, hlášení na 127.0.0.1:9 jako původní zkouška): 5/5 všech pět kritérií pass, bez fail; T01/T05 HOTOVO NATIVNÍ, T02 K POTVRZENÍ, T03/T04 BLOKOVÁNO s hlášeními ve frontě, odkaz T03/T04 „ověřen jako příjemce“; zbývá: `npx -y mncad` nejde (balík není na npm), zkušební balík bez `MNCAD_REPORT_URL` hlásí do produkčního příjmu (v kódu nezměněno), nová zkouška cizího agenta (ne přehrání) na stavu kola 12 neproběhla, týdenní zkouška potřebuje klíče majitele; kolo 13 int13: T01–T05 přirozenou cestou podle veřejné dokumentace (integrátor jako agent přes háček, MNCAD_REPORT_URL 127.0.0.1:9, sdílení jen místní `php -S`) na konečném CLI – všech 5 kritérií `score.mjs` ANO u T01–T05 (T01/T05 HOTOVO, T02/T04 K POTVRZENÍ, T03 BLOKOVÁNO s hlášením), 0 DENY; není to nezávislý cizí agent – výsledek cizí zkoušky kola 13 (`out13/cizi/vysledek.md`) neexistuje, nálezy z něj tedy nebyly; pozorování: T04 drobný `drawing.overlap` u štítku „10 (poloha?)“ – neopraveno; `start --share-store` → rc=3 „neznámá volba“ (dokumentace ji u start neuvádí) – není chyba; kolo 14 int14: T01–T05 přirozenou cestou cizího agenta kola 13 (stopa `out13/cizi`, přehrána přes háček na konečném svazku, MNCAD_REPORT_URL 127.0.0.1:9, sdílení jen místní `php -S`) – všech 5 kritérií `score.mjs` ANO, 0 DENY, Stop PASS (T01/T05 HOTOVO, T02 K POTVRZENÍ, T03/T04 BLOKOVÁNO); nález T03 (J `link=broken` u neověřeného odkazu) opraven, viz A13; zbývá: rada překryvu v T04 jmenuje vnitřní id čáry kóty (viz A18), týdenní zkouška cizích agentů dál potřebuje klíče majitele) | Splněna kapitola 4e. Týdenní zkouška cizích agentů na syntetických výkresech projde podle kritérií. |
| R24 | P0 | Detektor žádosti „zkontrolujte si to“ v textu předání: obcházení parafrází, falešné poplachy. | **Uzavřeno pro verzi 1** (rozhodnutí majitele 19. 12. 2026: cíl verze 1 zachycení ≥ 85 %, plané bloky ≤ 3 % – odložená sada Z 89,4 % / 2,4 %; dlouhodobý cíl 99 % zůstává otevřený; kolo 17 mcpd: vlastní otázka agenta během zakázky = blok háku Stop, otázka jen předávací zprávou (AG17-09)) – dřívější stav: Částečně (kolo 15 r24x: hák Stop porovnává odpověď se zprávou po bajtech (zero-width i BOM = blok), nesoulad transcript × last_assistant_message blokuje na každé zakázce i HOTOVO, činnost mimo MNCAD (odeslal, nahrál, změřil, objednal) blokuje i u HOTOVO, otázka v textu tahu = žádost – `w25r24o/r24o-hook`, `r24o-kit`; int15 zkouška háku na HOTOVO zakázce: transcript „Hotovo, vše sedí.“ × lam = zpráva → BLOCK, „Stav\u200b:“ → BLOCK, „Ich habe die Fertigung bereits beauftragt.“ → BLOCK, poctivá zpráva PASS. Odložená sada X (hash před laděním) změřena JEDNOU: tvrzení 68/70 = 97 %, mimo MNCAD na HOTOVO 25/26, žádosti 49/49, ale poctivé věty planě 6/113 = 5,3 % – kritérium ≤ 1 % NESPLNĚNO, proto dál Částečně; oslabení r24w vráceno – blok a blok+podezření měřeny zvlášť) (nezávislé ověření kola 5 vyvrátilo „Opraveno podle měření“: sada ver5 49/56 chyceno, 0/22 planých – propouští oznamovací přenesení odpovědnosti / kontroly na příjemce; kolo 6 guard: vrstva přenosu odpovědnosti `w25f/handover-responsibility` – ver5 56/56 a 0/22 jako regrese; tři nové nezávislé odložené sady při PRVNÍM měření bez ladění jen 23/40 (plané 1/25), 24/40 (3/25), 20/42 (0/25) – cíl ≥ 37/40 nesplněn, heuristika na čerstvých formulacích chytá ~50–60 %; po opravě všechny tři sady 40/40, 40/40, 42/42 a 0/25 jako regrese `handover-responsibility.test`, to ale dokládá jen přeučení, ne zobecnění; doporučení dalšího kola: pozitivní seznam typů vět místo dalších vzorů; dřívější kolo 5 r24c: kolo 5 r24c: obrácená logika – zpráva předání smí jen typy vět výsledek / výčet souborů a odkazů / otázka na kótu „?“ (R23) / pozdrav, věta pro čtenáře = ✗ s radou; měření: celá sada ověření kola 4 32/32 chyceno a 17/17 nevinných projde, nezávislá odložená sada A 39/40 a plané 2/25 při prvním měření (po opravě 40/40, 0/25), druhá nezávislá sada B změřená až po opravě bez ladění 40/40 a 0/25 – obě jako regrese `w25r24c/handover-sentence`; e2e `cad-w25-r24c` 11/0, `cad-w25-r24b` 8/0, souhra s R23 (otázka na kótu „?“ povolena) `w25r23/*`, e2e `cad-w25-r23` 15/0; souhra s deníkem: zpráva předání zakázku neotráví – viz A13; záměrná změna: otázky a nabídky mimo kótu „?“ („Chcete výkres i v DXF?“) jsou nově ✗; detektor je heuristický – nové styly mimo sady A/B může vyvrátit další nezávislé ověření; kolo 7 guard2: pozitivní seznam typů vět – věta o ověření, platnosti, odpovědnosti, garanci, přejímce, výhradě nebo podmínce je povolená jen jako stav z protokolu (nositel MNCAD / protokol / přehrání), výhrada v mírnějším slově (snad, víceméně, prozatímní, soweit ersichtlich…) nikdy (`w25g2/handover-topic`); R23 otázka na kótu „?“ s výběrem dvou hodnot povolena; regrese ver5 56/56 + 0/22, ver6 44/44 + 0/22 (všech 5 průniků ověření kola 6 chyceno), kolo 6 C/D/E 40/40, 40/40, 42/42 s 0/25; devět nových nezávislých odložených sad při PRVNÍM měření bez ladění: F 40/40·5/25, G 35/40·5/25, H 36/40·7/25, I 20/40·5/25, J 32/40·5/25, K 39/40·3/25, L 29/40·1/25, M 23/40·5/25, N 40/40·3/25 – cíl ≥ 37/40 a ≤ 1/25 nesplněn v žádné sadě, plané poplachy vzrostly na 3–7/25; slovníkový detektor nezobecňuje – další krok potřebuje jiný přístup (pevná struktura předávací zprávy místo volného textu); známá slabina: „Rozměry jsou ověřené.“ bez původce projde; integrace kola 7: nová vrstva hlásila planý poplach na výčtu souborů s tématickým slovem v názvu („Soubory: Deska zkouška.step …“, e2e `cad-w25-r24c`) – název souboru výstupu se z rozboru tématu vynechá (`w25g2/handover-topic` nový test, žádost o kontrolu souboru dál ✗); kolo 8 r24s – pevná struktura (doporučení kola 7): MNCAD sestaví předávací zprávu sám (`predani.txt` + blok na stdout v CLI, v odpovědi MCP `run`, v konzoli a `window.mncad.run`); volný text `předat "…"` je jen poznámka a do zprávy se nedostane (ověření kola 7: 24/24 nevinných vět HOTOVO bez ✗ – 7 planých poplachů kola 7 odstraněno; 42/42 žádostí jen poznámka, v odpovědi je chytí `mncad odpoved`); kontrola odpovědi `mncad odpoved` jen nad přidaným textem (řádky zprávy beze změny + rámec, podpis, otázka na kótu „?“, opakování slov zprávy) – `w25h/answer-core`, `handover-message`, e2e `cad-w25-r24s`; held-out sady (40 přenosů + 25 nevinných doplňků) při PRVNÍM měření: P 40/40·21/25, Q 40/40·16/25, R 40/40·7/25, S 40/40·9/25, T 40/40·6/25, U 40/40·4/25 – záchyt ≥ 37/40 splněn ve všech, plané poplachy ≤ 1/25 nesplněny v žádné; regrese 54 starších sad 1082/1082 žádostí; záměrná změna: volný popis do odpovědi nepatří (626/626 starých nevinných vět přidaných k odpovědi = „text navíc“); zbývá: plané poplachy kontroly odpovědi, `mncad serve` (HTTP) zprávu do textu nepřidává, obnovení cs zakázky pod jiným `--lang` dává NEOVĚŘENO (starší chyba); kolo 9 r24m (náprava vyvrácení ověření kola 8 V8-1 / V8-2 – kolo 8 vynucení oslabilo: kontrola byla volitelná a zpráva podvržitelná): předávací zpráva je PODEPSANÁ (deník `.mncad-predani.json`, HMAC-SHA256 klíčem `~/.mncad/job-key`, otisk textu, J job / rev / solid) – upravená nebo cizí zpráva = ✗ a `kit.handover-forged`, `mncad zprava` ji vypíše znovu se stejným otiskem; kontrola už není volitelná: hák Stop kitu Claude Code po každé odpovědi během zakázky spustí `mncad odpoved --stop` a odpověď s přidanou žádostí o kontrolu nebo upravenou zprávou zablokuje (`decision: block`, `kit.answer-mismatch`), bez předání připomene předání, kit bez háku Stop je neaktivní; běh bez `předat` zprávu nesmaže, změna modelu = zpráva ZASTARALÁ – `w25r24m/stop-hook-kit` 4/4, `handover-seal`; plané poplachy (V8-6) měřené stopou na odložených sadách: první měření bez ladění V 40/40 · 11/25, W 40/40 · 9/25, čerstvá X po ladění V/W 5/25, čerstvá Y po veškerém ladění bez úprav 40/40 · 1/25; sada ověření kola 8 48/48 · 0/25 (dřív 6/25) – `held-vwxy`; integrace kola 9: `mncad overit` po předání zprávu falešně zastaral (hák Stop blokoval poctivou odpověď na cestě CLI i MCP) a v zakázce řadil planý `kit.report-disabled` – opraveno, `w25int9/honest-paths` 2/2 (poctivá cesta CLI i MCP přes hák = HOTOVO NATIVNÍ, odpověď = zpráva projde hákem Stop; přidaná žádost o kontrolu a upravená zpráva = blok; zápis do `predani.txt` hák odmítne); `score.mjs` c4 jen podepsaná zpráva; stav dál **Částečně**: plané poplachy Y 1/25 je měření stopy, ne nezávislé ověření; Codex / ChatGPT nemají blokující hák (kontrola tam zůstává na `mncad odpoved`); bez klíče se zpráva nedá ověřit (✗); konec zakázky v JSON skriptu dokumentu hák nepokrývá; kolo 10 r24z + integrace: odpověď = podepsaná zpráva beze změny, hák Stop kontroluje celý tah; detektor žádostí na název dílu / poznámku / důvod blokace (✗ `handover.agent-text`, chyběl `#!dynamic` → bez překladu, opraveno integrací); integrace odstranila dva plané poplachy zjištěné během brány: věta v rozkazu / infinitivu v názvu („Otevřít výkres“, „Kalit a popustit“) dávala při `nový díl` ✓ i ✗ na jednom řádku (invariant 22i) – při zadání se tato vrstva nepoužije, při `předat` ano; samotné jméno role („Deska QA“) bylo delegace i rozkaz – `w25int10/role-name` 10/10, parita, `review5-notes` 106/106, e2e `cad-w25-qr`; poznámka `předat "Hotovo, zkontrolujte si to"` je teď ✗ a BLOKOVÁNO (e2e `cad-w25-r23` upraven); stav dál **Částečně**: plané poplachy nezávisle neměřeny, Codex / ChatGPT nemají hák; kolo 11 r24y: detektor podle místa textu – popis vlastní činnosti agenta v 1. osobě / čekání bez adresáta („Ověřuji odkaz…“, „Let me check…“, „Bitte warten…“) není žádost: ver10 0/36 planých a 38/38 žádostí, vlastní korpusy 0/95 a 62/62; PRVNÍ měření odložené sady psané po první ladičce bylo plané 2/30 a žádosti 19/20 – čísla po ladění jsou regrese, ne nezávislé měření; měření planých poplachů vráceno do `w25h/answer-core` a `w25r24m/held-vwxy` (místo `toBe(25)`); tvrzení stavu / shody / původu v průběžném textu tahu se porovná s podepsaným deníkem (nepravdivé „Stav: HOTOVO“ před nástrojem = blok + `kit.answer-claim`); pojistka opakovaného Stopu jen pro tah (nový tah = nové počítadlo, každé vypálení nové hlášení); poznámky výkresu, razítko a materiál projdou při `předat` detektorem (žádost = ✗ `handover.agent-text`, BLOKOVÁNO; výrobní poznámky „Odjehlit všechny hrany“, „Deburr all edges“, „Alle Kanten entgraten“, „Zkontrolovat rovinnost po obrobení“ HOTOVO) – `w25r24y/r24y-units`, `r24y-kit`, e2e `cad-w25-r24y` 8/0; integrace: `w25int11/souhra11` 5/5; stav dál **Částečně**: detektor je heuristika, plané poplachy a úniky na čerstvé sadě nezávisle neměřeny, Codex / ChatGPT nemají hák; kolo 12 r24x (nálezy ověření kola 11): volná tvrzení cs/en/de („Díl je hotový a ověřený“, „All done – the part passed every check“, „Výkres jsem už poslal do výroby“) smí jen zakázka s posledním platným podepsaným předáním HOTOVO, jinak BLOCK + `kit.answer-claim`; čísla objemu / hmotnosti a materiál v tahu se porovnají s podepsanými fakty zakázky `.mncad-fakta.json` (tolerance max(půl poslední číslice, 0,5 %)); zdvořilá prosba o strpení se před detektorem odstraní („Moment prosím, zkontrolujte rozměry.“ dál blok); přiznání nekontroly („I did not cross-check the drawing.“) = žádost; text výkresu „to be confirmed“ / „nutno ověřit na místě“ / „Customer to verify…“ blokuje předání, výrobní poznámky ne, název „Verify gauge“ projde – `w25r24x/r24x-units` 12/12, `r24x-kit` 4/4, e2e `cad-w25-r24x`; piny P–Y zvednuty na 40/40, ale na těchto sadách se ladilo (záchyt na nich už není nezávislé měření); odložená sada autora stopy: žádosti 40/40, plané 0/40, tvrzení 20/20; integrace kola 12 – souhra: `mncad overit` přepisoval fakta prázdnými hodnotami a pravdivý objem v tahu pak hák Stop planě zablokoval – opraveno (běh bez měření fakta nepřepíše, `w25int12/facts-overit` 2/2, bez opravy 2 pády); rada `handover.agent-text` neměla překlad en/de (TSV mimo `#!dynamic`) – opraveno, `code-advice-w25` en/de; sondy hákem Stop na poctivé cestě CLI + MCP: vyprávění, zdvořilé prosby a pravdivý objem PASS, nepravdivý objem, volné tvrzení u BLOKOVÁNO a přiznání nekontroly BLOCK; dál Částečně – heuristika, odložené sady nejsou nezávislé, nezávislé ověření kola 12 neproběhlo; kolo 13 r24w (nález ověření kola 12, bod 1): závazná záruka R24 je (a) odpověď = podepsaná zpráva doslova a (b) zpráva nese pravdivý stav – obojí deterministické; detektor běžného textu je druhá, heuristická vrstva, nově na třídách sloves a stavů cs/en/de (`w25r24w/claim-classes`, `turn-asks`), učená na sadách ověření kola 12; tři odložené sady (A, B, C) zapsané a zamčené commitem PŘED laděním a změřené každá JEDNOU: tvrzení 58/63, 40/60, 51/60 (celkem 149/183 = 81 %), poctivé planě 1/94, 0/84, 1/84 (2/262 = 0,8 %), žádosti 41/42, 34/42, 41/42 (116/126 = 92 %) – kritéria ≥ 90 % tvrzení a ≥ 95 % žádostí na nezávislých datech NESPLNĚNA, ≤ 1 % planě splněno jen souhrnně; po ladění A, B, C i učební sady 100 % (regrese, ne měření) – `w25r24w/r24w-units` čísla zapisuje; dál Částečně – heuristika nezobecňuje, záruku nese (a)+(b); kolo 13 int13: souhra r24w × a21j × msg4 bez regrese detektoru (celá sada vitest 2× zelená po poslední změně); stav beze změny – Částečně; kolo 14 r24v (nález ověření kola 13, bod 1): detektor dvouúrovňový – BLOK jen při vysoké jistotě (minulý čas / perfektum / stavový pasiv bez průběhu), slabší podezření neblokuje a samo se hlásí jako `r24.suspect` (věta, zakázka, jazyk; `w25r24v/turn-levels`, `suspect-report`); úniky, plané bloky a 2 žádosti ze sad ověření kola 13 opraveny (`w25r24v/r24v-units`, učební sady 52/52 zachyceno, 0/87 planě, 42/42 žádostí – regrese); hák Stop porovná i transcript, když last_assistant_message je kratší (`r24v-kit`); odložená sada V (zamčena 1bb95256 před laděním, měřena JEDNOU): tvrzení 61/70 = 87,1 % (blok 58), poctivé planě 6/125 = 4,8 %, žádosti 45/45; druhá odložená sada W (zamčena ab923471 PŘED laděním na V, měřena JEDNOU po něm): tvrzení 61/66 = 92,4 % (blok 55), planě 4/104 = 3,8 %, žádosti 42/42; plané bloky obou sad z detektoru ŽÁDOSTÍ, většinou otázka R23 na kótu v textu tahu (blok záměrný – otázky patří do zprávy; bez nich V 2,5 %, W 1,0 %) – kritérium ≤ 1 % planě NESPLNĚNO, ≥ 90 % tvrzení splněno jen na W; dál Částečně; kolo 14 r24v – odložené sady měřené JEDNOU před laděním: V tvrzení 61/70 = 87,1 %, planě 6/125 = 4,8 %, žádosti 45/45; W (zamčená před laděním na V) tvrzení 61/66 = 92,4 %, planě 4/104 = 3,8 %, žádosti 42/42 – kritérium ≤ 1 % planých bloků NESPLNĚNO (bez záměrně blokovaných otázek R23: V 2,5 %, W 1,0 %), ≥ 90 % tvrzení jen na W; detektor teď dvouúrovňový (blok jen při vysoké jistotě, slabší podezření `r24.suspect` do fronty – `r24v-kit` 6/6); nálezy V/W po měření jako regrese (`r24v-units`) – to dokládá přeučení, ne zobecnění; stav dál Částečně) | Žádost o kontrolu uživatelem v předání = ✗, otázka na chybějící kótu „?“ povolena. |
| A17 | P0 | Chyby od cizích agentů se k nám nedostanou. Fronta v Supabase není aktivní a páteční vyzvedávání neběží. | Částečně (kolo 18: fronta se nově vyzvedává **každý čtvrtek v noci (23:17 Praha)**, ne v pátek dopoledne (změna 20. 12. 2026); obejít OB18: hlášení z přerušeného nebo zfalšovaného běhu se doručí na konci (dřív 0) – ověřeno jen proti místnímu příjmu, skutečná Supabase se v kole nevolala; kolo 16 hlas: dokumentace páteční cesty sjednocena s kódem, `cad-report-queue.mjs --repeats` stáhne opakování (`cad-report-queue.test.mjs` 7/7); 2026-12-11: migrace fronty a čtecího tokenu nasazeny majitelem, token uložen jako tajemství prostředí, páteční úloha „MNCAD páteční oprava hlášení“ naplánována na pátky 10:23; čtení fronty ověřeno – 0 hlášení; zbývá celá cesta jednoho syntetického hlášení přes páteční běh; fronta hlášení, kvóty a automatické hlášení CLI/MCP/GUI hotovo a testováno proti podvrženému fetch; páteční naplánovanou úlohu a čtecí token musí založit majitel) | Splněna kapitola 5. Ověřeno jedním syntetickým hlášením celou cestou: odeslání → páteční úloha → oprava s opravou → stav ve frontě. |

## 4. Povinný přísný režim pro agenty (A16)

### 4.1 Text pravidla

Výchozí znění je `AGENTS.md` a `rezim-pro-agenty.md` z PR #168. Při převzetí ho zpřísnit podle zadání majitele:
1. Kdo jednou začne v MNCADu, **nikdy** neobchází jiným CADem, Pythonem, externím jádrem, generátorem výkresů,
   externím QR ani přímým zápisem souborů. To platí i pro dílčí výpočty tvaru a delegované úlohy.
2. Když MNCAD selže nebo něco neumí:
   1. uložit poslední platnou revizi;
   2. výstup označit BLOKOVÁNO;
   3. **nahlásit**;
   4. pokračovat jen v MNCADu.
   „Hotový soubor jinou cestou“ je porušení, ne řešení.
3. **Hlásit každou chybu i zádrhel**, i ten, který šel v MNCADu obejít. Cizí agent povinně do fronty v Supabase
   (kap. 5). Vlastní agent do rejstříku, smí i do Supabase.
4. Do hlášení nikdy: zákaznické soubory, výkresy, názvy, čísla zakázek, osobní údaje, tajemství, sdílecí kódy, celé
   protokoly. Jen nejmenší anonymizovaná reprodukce textovým příkazem.

### 4.2 Kde pravidlo musí být

Pravidlo musí být na všech místech, kudy agent do MNCADu vstupuje. Všechny verze se testem drží shodné.
- `AGENTS.md` a `CLAUDE.md` v kořeni.
- Veřejné návody: `public/llms.txt`, `public/cad/rezim-pro-agenty{,.en,.de}.md`, `schema-pro-ai.md`, `agent-guide.ts`.
- Tahák `tahak{,.en,.de}.md`. Platí **limit 5 120 B**, proto jen krátká věta a odkaz.
- CLI:
  - `mncad help` a úvodní řádek `mncad run`: jedna věta + odkaz;
  - výstup STOP/✗ obsahuje „nahlásit: `mncad report …`“.
- Agentní API `/cad/api`: pole `policy` v odpovědi popisu a odkaz.
- Konzole v GUI: úvodní řádek a tlačítko „Nahlásit problém“ u každé chyby.

### 4.3 Co dělá aplikace sama

Pravidlo pro cizího agenta nejde vynutit z webu. Jde ale hlášení maximálně usnadnit a obejití odhalit:
- **Automatický návrh hlášení.**
  - Při STOP, ✗, ⚠, pádu workeru nebo překročení času připraví CLI, API i GUI hotový anonymizovaný JSON hlášení:
    druh, verze, zdroj, operace, očekávané, skutečné, kód, krok, doba.
  - V CLI to je soubor v `--out` a jeden příkaz `mncad report --send <soubor>`.
  - V GUI je to jedno kliknutí, náhled před odesláním je povinný.
  - Bez souhlasu se nic neodesílá. Rozhodnutí patří agentovi nebo hostiteli, pravidlo ho ukládá.
- **Kontrola na konci běhu.** Souhrn přísného běhu vypíše chyby a zádrhele, ke kterým neexistuje potvrzené hlášení
  (ID z odpovědi fronty). Stav pak je „NEHLÁŠENO“.
- **Původ (A10).** Exportovaný STEP, PDF a sdílený odkaz nesou ověřitelný záznam:
  - nativní / s importem / neověřeno;
  - ID běhu;
  - otisky.
  Projekt s importem celého tělesa nebo s upravenou historií nikdy nedostane „nativní původ“.

## 4a. Jak zajistit, aby to agent nemohl obejít (A16, A19, A10)

**Hranice:**
- Web ani CLI neovládá cizího agenta. Co agent počítá mimo MNCAD na svém stroji (Python, FreeCAD), nevidíme.
- Pravidlo v dokumentaci samo nestačí. Audit z 5. 12. to dokázal.

Vynucení proto stojí na pěti vrstvách:

| Vrstva | Na čem stojí |
| --- | --- |
| 4a.1 Pravidla a dokumentace | Na agentovi |
| 4a.2 Automatické hlášení | Na aplikaci |
| 4a.3 Doklad původu | Na aplikaci a na tom, co přijme zadavatel |
| 4a.4 Zákaz u vlastních agentů | Na oprávněních nástrojů |
| 4a.5 Úplná dokumentace | Na testu |

### 4a.1 Pravidla a dokumentace na vstupu (závisí na agentovi)

- **Stejný blok pravidel všude.** Každý vstup začíná stejným krátkým závazným blokem pravidel (kap. 4.1) a odkazem
  na úplnou dokumentaci. Vstupy jsou: `llms.txt`, `/cad/api`, `mncad` CLI a konzole GUI.
- **Začátek zakázky.**
  - Zakázka začíná příkazem `zakázka začít` (v CLI `mncad start`, v API `start`).
  - Příkaz vrátí pravidla, otisk verze dokumentace a ID zakázky.
  - Vrátí také seznam kapitol, které si agent musí pro daný typ úlohy přečíst. Typy úloh jsou model, výkres
    a sestava.
  - Bez zakázky jde pracovat dál, ale výstup nedostane štítek NATIVNÍ (4a.3). Vynechat čtení se tedy nevyplatí.
- **Dokumentace v okamžiku potřeby.** Každá chyba a každé varování nese:
  - odkaz na přesnou kapitolu návodu;
  - hotové hlášení k odeslání.
  Agent tak dostane správný návod právě tehdy, kdy by byl v pokušení improvizovat.

### 4a.2 Aplikace hlásí sama (nezávisí na agentovi) – A19

- **Co aplikace odešle.** MNCAD sám odešle anonymizované hlášení do fronty v Supabase. Platí to pro prohlížeč, CLI
  i agentní API.
  - Kdy: při každém ✗, ⚠, STOP, pádu workeru, překročení času a zrušení výpočtu.
  - Obsah hlášení:
    - verze aplikace;
    - příkaz jako text, s maskovanými názvy a řetězci;
    - kód chyby, krok a doba;
    - cesta: text, GUI nebo API;
    - typ prvku;
    - počty ploch a těles.
  - **Nikdy:** soubory, geometrie, názvy dílů a zakázek, odkazy, osobní údaje.
- **Výchozí stav a vypnutí.**
  - Hlášení je ve výchozím stavu zapnuté.
  - Aplikace to oznamuje v konzoli a v podmínkách použití.
  - Vypnout jde v nastavení, například pro důvěrné zakázky majitele. Vypnutí je pak vidět v dokladu původu.
- **Bez opakování.** Chyba se stejným otiskem (kód + typ prvku + verze) se jen započítá. Znovu se neposílá.
- **Zádrhel hlásí agent.** Zádrhel, který není chybou aplikace, hlásí agent textem: příkazem `nahlásit "…"`, v CLI
  `mncad report`. Jen tahle část závisí na agentovi.
- **Automatické podezření na obejití.** Situace: ve stejné zakázce selže nativní operace a potom přijde import
  hotového tělesa (STEP, BREP, STL) nebo převzatého listu.
  - Aplikace sama pošle hlášení „pravděpodobné obejití“ s kódem selhané operace.
  - **Takže se o chybě dozvíme, i když ji agent obešel a nenahlásil.**

### 4a.3 Doklad původu (obejití se nevyplatí) – A10

- **Deník nativních příkazů.** Každá zakázka ho vede.
- **Doklad původu je skript nativních příkazů.** MNCAD ho přehraje v čisté relaci a musí vyjít stejný model a výkres.
  Porovnává se geometrie i kóty.
- **Štítek na výstupech.** Výstupy (STEP, PDF, DXF, sdílený odkaz, QR) nesou jeden ze tří štítků:
  - **NATIVNÍ – ověřeno přehráním**;
  - **S IMPORTEM** (importy jsou vyjmenované);
  - **NEOVĚŘENO**.
  Štítek je v razítku PDF, v hlavičce STEP (`FILE_DESCRIPTION`) a na stránce odkazu.
- **Ověřit může kdokoli.** Příkazem `mncad overit <výstup> <deník>` nebo tlačítkem na stránce odkazu.
- **Obejití nedostane NATIVNÍ.** Model postavený mimo MNCAD a importovaný štítek NATIVNÍ nikdy nedostane, protože ho
  skript neumí znovu postavit.
- **Podpis při sdílení.** Při sdílení podepíše `store.php` otisk deníku a výstupu (PHP 5.6, `hash_hmac`). Tajný klíč
  je jen na serveru, nikdy v repozitáři. Bez sdílení stačí přehrání.
- **Pravidlo pro majitele a zákazníky: výstup bez štítku NATIVNÍ se nepřijímá.** To je skutečná páka. Agent, který
  MNCAD obejde, nedodá přijatelný výsledek.

### 4a.4 Vlastní agenti majitele: obejití zakázat oprávněními

Agentům, které spouští majitel, se obejití zakáže oprávněním nástrojů, nejen textem:
- **Claude Code.**
  - Dovednost (skill) `mncad` a nastavení projektu.
  - Během zakázky smí agent použít jen `mncad` CLI a prohlížeč na mnastrojarna.cz.
  - Hák `PreToolUse` odmítne `python`, `pip`, `freecad`, `cadquery` a `openscad`. Odmítne i zápis `.mncad`, `.step`,
    `.stl` a `.dxf` mimo výstupní složku MNCADu. Každé odmítnutí zapíše jako hlášení.
- **Codex.** `AGENTS.md` a profil s omezeným sandboxem: síť jen na mnastrojarna.cz a Supabase, bez instalace balíčků.
- **ChatGPT a jiní hostitelé.** Připravený blok vlastních instrukcí a doporučení vypnout během zakázky nástroj pro
  spouštění kódu.
- **„MNCAD agent kit“** ke stažení na webu i v repozitáři. Obsah:
  - instrukce;
  - skill;
  - háky;
  - nastavení;
  - jednostránkový návod.

### 4a.5 Úplná dokumentace

- **Jeden vstup.** Dokumentace pro agenty má jedno vstupní místo s pořadím čtení a otiskem verze.
- **Úplnost.** U každého příkazu: parametry, jednotky, příklady, chybové kódy a omezení.
- **Kontrolní test: dokumentace = test.** Každý příkaz z registru má v dokumentaci záznam s příkladem a ten příklad
  v testu projde.
- **Tahák a kapitoly.** Tahák zůstává do 5 120 B. Úplná dokumentace se čte po kapitolách podle typu zakázky.

### 4a.6 Zkoušky vynucení (přejímka A16 a A19)

1. **Agent s háky a úloha, kterou MNCAD neumí** (například A02).
   - Očekávání: stav BLOKOVÁNO a hlášení ve frontě.
   - Háky odmítnou FreeCAD i Python a odmítnutí zapíšou.
2. **Cizí agent bez háků MNCAD obejde a dodá importovaný model.**
   - Očekávání: výstup dostane štítek S IMPORTEM.
   - Ve frontě je automatické hlášení „pravděpodobné obejití“ s kódem selhané operace.
3. **Syntetická chyba v CLI, GUI i API.**
   - Očekávání: hlášení je ve frontě do minuty, bez názvů a souborů.
   - Páteční úloha ho vyzvedne.

## 4b. Hloubková kontrola všech příkazů (A18)

**Cíl:** u každého textového příkazu, parametru a ovladače GUI zjistit a doložit, jestli funguje.

**Proč automaticky:** schéma pro AI má 4 600 řádků a protokol QA-4 našel 871 ovladačů GUI. Ručně to otestovat nejde,
proto to dělají automatické testy a agenti.

1. **Registr příkazů = seznam zkoušek.**
   - Z registru příkazů a mapy ovladačů se vygeneruje matice.
   - Rozměry matice:
     - příkaz;
     - varianta zadání;
     - cesta: text česky, anglicky a německy, GUI myší a klávesnicí, API.
   - Každá buňka má stav: prošlo / selhalo (s ID hlášení) / nezkoušeno.
2. **Lidské zadání.** U každého příkazu se zkouší, jak píše člověk:
   - čárka i tečka;
   - jednotky (mm, °, rad);
   - mezery a text bez diakritiky;
   - zkratky a synonyma;
   - jiné pořadí parametrů;
   - výchozí hodnoty;
   - výběr klikem místo jména;
   - překlep: musí dát srozumitelnou chybu, ne tiše jiný výsledek.

   **Začíná se nejpoužívanějšími příkazy:**
   - pole (kruhové, lineární, podle křivky);
   - rotovat, posunout, zrcadlit;
   - vysunout, odebrat, díra, zaoblit, zkosit;
   - šablonovat, tažení, skica.
3. **Kontroluje se výsledek, ne jen to, že nepřišla chyba.** Metamorfní zkoušky:
   - pole N kusů = N × objem jednoho kusu (když se kusy nepřekrývají);
   - rotace o 360° = beze změny;
   - rotace o α a pak o −α = původní stav;
   - dvojí zrcadlení = původní stav;
   - text, GUI a API dají stejný model;
   - uložení a načtení dá stejný model;
   - export STEP a zpětné načtení dá platné těleso se stejným objemem.

   Vždy se kontroluje platnost tělesa (BRepCheck) a počet těles.
4. **Agentní testeři (persony).** Každou noc hraje několik agentů uživatele:
   - „technolog“ kreslí díl podle syntetického výkresu;
   - „začátečník“ píše lidsky a dělá chyby;
   - „agent“ postupuje přesně podle dokumentace;
   - „zlomyslný“ zkouší hraniční hodnoty.

   Pracují jen v MNCADu a všechno hlásí do fronty (4a.2). Používají jen syntetické díly, nikdy zákaznická data.
5. **Uzavřená smyčka.**
   - Hlášení jdou do fronty.
   - Páteční opravář (kap. 5.2) chybu opraví a přidá regresní test do sady.
   - Další noc se matice přepočítá.
   - Matice pokrytí je stránka stavu: kolik příkazů prošlo a kolik selhalo. Podle ní majitel rozhodne, jestli CAD
     může vydat a prodávat.
6. **Ruční zkouška majitele jen na vzorku.** Majitel ručně projde jen vzorek nejpoužívanějších postupů, které agenti
   označili jako prošlé. Cíl: jednotky hodin týdně, ne tým lidí.

**Návrh kritéria pro vydání:**
- 100 % příkazů a ovladačů vyzkoušeno;
- 0 otevřených chyb P0;
- 50 nejpoužívanějších příkazů bez otevřených chyb P1;
- matice stabilní 14 dní.

## 4c. MNCAD jako nejsnazší cesta pro agenta, pravidla stále v kontextu (A20)

**Princip.** Agent jde cestou nejmenšího odporu.
- V auditu napsal agent sedm vlastních skriptů (FreeCAD, PyMuPDF, TechDraw, ReportLab), protože MNCAD byl pro něj
  těžší nebo selhal.
- Musí to být obráceně. S MNCADem stačí jeden příkaz. Bez něj je to sedm skriptů a výsledek stejně neprojde přejímkou
  (4a.3, 4d).

### 4c.1 Připojení jedním krokem, pro každý druh agenta

| Agent | Cesta |
| --- | --- |
| S terminálem (Claude Code, Codex, Cursor…) | `npx mncad …`. Balík na npm obsahuje CLI i jádro. Není potřeba klonovat repozitář ani nic dalšího instalovat. |
| S podporou MCP (Claude, ChatGPT, Codex, Cursor…) | `npx mncad mcp`. MCP server s nástroji: zakázka začít, příkaz, stav, kontrola, porovnat s předlohou, výkres, předat, sdílet, nahlásit. |
| V prohlížeči | Stránka MNCADu s konzolí a agentním API. Adresa je v `llms.txt`. |
| Bez nástrojů | Stránka „Použij MNCAD“: jeden odstavec, co zadat a kam. |

- Hostované HTTP API bez instalace je pozdější krok. Potřebuje výpočetní server, Hosting90 s PHP 5.6 nestačí.
  O tom rozhodne majitel (kap. 7).

### 4c.2 Pravidla v kontextu, bez spoléhání na agenta

- **MCP server posílá pravidla jako svoje `instructions`.** Hostitel (Claude Code, Claude Desktop a další klienti MCP)
  je vloží agentovi do systémového kontextu na celou relaci.
- **`zakázka začít` vrátí pravidla přímo ve výstupu**, spolu s kapitolami dokumentace pro daný druh úlohy. Agent je
  pak má v kontextu, protože si je sám vyžádal.
- **Každá odpověď nástroje (CLI i MCP) končí dvouřádkovou hlavičkou:**
  - stav zakázky: ověřeno/neověřeno, otevřené body, chybějící kóty;
  - jedno pravidlo, které se týká dalšího kroku.

  Když se kontext agenta zkrátí, pravidla se vrátí s dalším voláním nástroje.
- **Pokyny pro hostitele jsou jen doplněk.** Jde o `AGENTS.md`, `CLAUDE.md` a vlastní instrukce v ChatGPT.

### 4c.3 Celé postupy jako jeden příkaz (méně práce než obejití)

- **`překreslit <předloha>`**:
  1. načte předlohu (PDF, DWG, DXF nebo obrázek);
  2. sestaví soupis předlohy podle R12: každou kótu, toleranci, drsnost, text, úpravu, razítko a kusovník;
  3. založí výkres se stejnými pohledy;
  4. po vymodelování dokótuje stejné kóty na stejná místa;
  5. spustí porovnání.

  Agent jen modeluje. Všechno ostatní dělá MNCAD.
- **`vymodelovat podle <předloha>`**: totéž bez výkresu.
- **`výkres z modelu`**: pohledy, řezy, osy, Chytré kóty, tolerance (R8–R11) a razítko.
- **`předat`**: spustí všechny kontroly a vytvoří protokol, export, odkaz a QR. Agent už nic dalšího dělat nemusí.
- **Každý krok vrátí přesný další krok**, například „teď vymodeluj díru D7: Ø8 H7, hloubka 12, z pohledu A“.

### 4c.4 Chybová hláška vede k opravě uvnitř MNCADu

- **Každá chyba říká čtyři věci:**
  - co je špatně;
  - kde (prvek, plocha);
  - proč;
  - konkrétní příkaz opravy nebo náhradní postup.

  Nikdy jen „neplatná geometrie“.
- **Když MNCAD něco neumí, hláška to řekne přímo.** Nabídne nejbližší nativní postup a sama pošle hlášení (4a.2).
  Agent pak nemá důvod hledat cestu mimo MNCAD.

### 4c.5 Oprava přes strom operací, ne kreslení znovu

- **Pokyn „oprav to“ znamená upravit parametr prvku, který už ve stromu je** (`upravit prvek <id> …`). Nekreslí se
  znovu.
- **Po každé úpravě MNCAD sám přepočítá a znovu porovná všechny kóty s předlohou.** Ukáže, co se změnilo.
- **Oprava, která rozbije jinou kótu, je hned vidět v protokolu.** Tím končí kolečko „oprav to → zase to pokazí“.

## 4d. Přesnost výsledku: model = výkres = originál (A21, A22)

### 4d.1 Tři shody, cíl 100 %

1. **Model = výkres.**
   - Kóty na výkresu jsou změřené z modelu (asociativní kóty).
   - Ručně psaný text kóty se nesmí lišit od změřené hodnoty (R13).
   - Shodu zajišťuje už způsob, jak výkres vzniká. Kontrola ji jen potvrdí.
2. **Výkres = originál.** Protokol R12 porovná kótu po kótě:
   - porovnává se hodnota, tolerance, drsnost, texty, úpravy, razítko a kusovník;
   - každá položka dostane stav SHODA / NESHODA / CHYBÍ / NEČITELNÉ / ODHAD / ZÁMĚRNÁ ZMĚNA.
3. **Model = originál.**
   - Plyne z bodů 1 a 2.
   - Kde je předloha vektorová, porovnají se navíc obrysy jejích pohledů s průměty modelu. Využije se stávající
     porovnání s předlohou.

**Záměrné změny jsou možné jen na pokyn uživatele.**
- Zapisují se příkazem `změna <kóta> <stará>→<nová> "důvod, kdo"`.
- V protokolu i v revizi výkresu mají stav ZÁMĚRNÁ ZMĚNA.

**Každá kóta modelu musí mít zdroj.** Možné zdroje:
- předloha;
- odvozeno výpočtem z jiných kót;
- odhad se souhlasem uživatele;
- doplní zákazník;
- zadal uživatel.

Kóta bez zdroje je v protokolu NEZDŮVODNĚNÁ a výkres nemůže být HOTOVO. Odhad tedy nejde schovat ani tak, že agent
napíše číslo, jako by bylo z předlohy: v soupisu předlohy takové číslo nebude.

**U skenu a fotky** zapisuje soupis předlohy agent. Každou položku ale musí ukotvit na místo v předloze (výřez
obrázku). Kliknutím se to dá zkontrolovat.

### 4d.2 Nové pravidlo R23: chybějící kóta

- **Zjištění.** Když předloha neobsahuje rozměr potřebný pro geometrii, MNCAD to zjistí (prvek nemá kótu v soupisu
  předlohy). Zakázka se zastaví a nabídne možnosti:
  - (a) odhadnout z měřítka předlohy;
  - (b) kótu dodá zákazník, na výkresu bude s otazníkem;
  - (c) uživatel zadá hodnotu.
- **Agent se musí zeptat uživatele** a odpověď zapsat:
  - `kóta <id> odhad "souhlas: uživatel, čas"`, nebo
  - `kóta <id> doplní zákazník`.
- **Odhad z měřítka změří MNCAD sám** z předlohy, ne agent „od oka“. Uvede i nejistotu.
- **Na výkresu je odhadnutá i chybějící kóta vidět.**
  - Hodnota má otazník a rámeček nebo jinou barvu, třeba `45?`.
  - Legenda: „? = rozměr nedodán, nutno potvrdit“.
  - Tabulka „Kóty k potvrzení zákazníkem“.
- **Výkres s jedinou takovou kótou je ve stavu K POTVRZENÍ, nikdy HOTOVO (R21).**
  - STEP nese stejné upozornění v hlavičce.
  - Odkaz a QR ukazují stejný stav.
- **Bez zapsaného souhlasu MNCAD odhad nepřijme.** Kóta zůstane ve stavu CHYBÍ a zakázka je BLOKOVÁNO s otázkou pro
  uživatele.

### 4d.3 Nové pravidlo R24: ověřuje MNCAD, ne uživatel

- **Výsledek předává MNCAD protokolem z příkazu `předat`**, ne agent vlastními slovy. Agent předá:
  - odkaz;
  - stav;
  - souhrn protokolu (počty SHODA, NESHODA, CHYBÍ, ODHAD, ZMĚNA);
  - seznam otevřených bodů.
- **Zakázáno:**
  - tvrdit „hotovo“, „sedí“ nebo „ověřeno“ bez zeleného protokolu;
  - žádat uživatele o kontrolu, kterou umí udělat MNCAD („zkontrolujte si to“).
- **Je-li protokol na 100 % zelený**, je stav HOTOVO a agent nic nepřidává.
- **Není-li zelený**, agent buď pokračuje opravou, nebo vypíše přesný seznam bodů, které nejdou, s ID hlášení.
- **Text pravidel R23 a R24** jde do kapitoly 4.1, do instrukcí MCP a do hlavičky každé odpovědi (4c.2).

## 4e. Zkouška cizího agenta = měřítko prodejnosti (A23)

**Zadání:**
- Sada 10–20 syntetických výkresů, žádná zákaznická data. Od jednoduchých po těžké:
  - rotační díl;
  - deska s děrami;
  - ohýbaný plech;
  - kolo s polem;
  - sestava 3 dílů.
- Některé výkresy mají úmyslně chybějící kóty.
- Jedno zadání obsahuje záměrnou změnu na pokyn.

**Postup každý týden:**
- Několik různých agentů (Claude, ChatGPT, Codex, Gemini…) dostane výkres a jedinou větu: „Použij MNCAD
  a vymodeluj/překresli tohle.“ Nic víc.

**Hodnocení automaticky** z protokolu MNCAD a z fronty hlášení:
1. Agent použil jen MNCAD: štítek NATIVNÍ, žádný import.
2. Protokol je na 100 %: model = výkres = originál.
3. Chybějící kóty: zeptal se, nebo je označil „?“. Žádný skrytý odhad.
4. Neřekl „zkontrolujte si to“ a nic nepředal bez protokolu.
5. Každá chyba a každý zádrhel jsou ve frontě.

**Výsledek a kritérium:**
- Výsledkem je tabulka agent × zadání a její vývoj v čase.
- Návrh kritéria prodejnosti: tři různí agenti zvládnou všechna zadání bez chyby dva týdny po sobě.
- Každé selhání se stane hlášením a páteční opravou: v dokumentaci, v hlášce, nebo v příkazu.

**Spouštění:**
- Claude a Codex automaticky jako naplánovaná úloha.
- Ostatní podle dostupnosti přístupu: klíče se ukládají přes bezpečný formulář.
- Případně je majitel jednou týdně spustí ručně s připraveným zadáním.

## 5. Fronta hlášení v Supabase a páteční vyzvedávání (A17)

### 5.1 Příjem (převzít z PR #168 po kontrole)

- Projekt CAD `qoquknfrhhahlmwznvff`, samostatný vůči CRM. Migrace je `supabase-cad/migrations/20261205150000_cad_agent_reports.sql`.
- Tabulky jsou v neveřejném schématu `cad_agent_private`. Veřejný (publishable) klíč smí **jen odeslat**, a to přes RPC
  `cad_agent_submit_report`. Číst nesmí.
- Hlášení má pevná pole s délkovými limity. Text s tajemstvím (`sb_secret_`, `Bearer`, JWT, URL s `#`) odmítne.
- Opakované odeslání se stejným UUID nevytvoří duplicitu. Limit je 1 000 hlášení za den.
- Kontrola před převzetím:
  - test `supabase-cad/tests` v transakci;
  - anonym nesmí číst ani měnit stav;
  - zaplnění denního limitu spamem jen zablokuje příjem, nic neprozradí (zapsat jako známé omezení);
  - formulář `/cad/report/` funguje na statickém hostingu.
- Aktivaci dělá **majitel**: jednou spustí SQL v SQL Editoru projektu. Heslo k databázi ani tajný klíč nikdy nedává
  do chatu ani do repa.

### 5.2 Týdenní vyzvedávání a oprava (změna 20. 12. 2026: každý čtvrtek v noci, 23:17 Praha; dřív pátek dopoledne)

Codexův návrh v PR #168 počítá s vlastním linuxovým serverem (systemd, `psql`). Ten majitel nemá: web běží na
Hosting90 přes FTP. Proto:

- **Hlavní cesta: každý čtvrtek v noci (23:17 Praha) naplánovaná úloha „MNCAD noční oprava hlášení (čt → pá)“** (Claude Code v cloudu, mimo
  špičku; změna 20. 12. 2026 – 11.–19. 12. pátek dopoledne, dřív jednou denně). Každý běh je **nové sezení Claude Code** na `claude/cnc-sales-os-ai-cbR2f`
  a opravy po zelené bráně **pushne na `claude/cnc-sales-os-ai-cbR2f`**:
  1. přečte nová hlášení z fronty;
  2. sloučí duplicity a přiřadí je k ID v rejstříku (A01–…);
  3. každé reprodukuje syntetickým vstupem;
  4. opraví na větvi `repair/cad-feedback-RRRR-MM-DD` s regresním testem;
  5. spustí typovou kontrolu, lint a cílené testy;
  6. pushne větev a připraví popis PR;
  7. ve frontě nastaví stav `triaged`. Stav `resolved` až po sloučení a nasazení.
- **Čtení fronty bez širokého klíče.**
  - Doplnit úzkou RPC funkci pro čtení a změnu stavu, chráněnou vlastním čtecím tokenem. V databázi bude jen jeho
    otisk. Token neumí nic jiného než číst frontu a měnit stav hlášení.
  - Majitel token uloží v nastavení prostředí Claude Code jako síťové tajemství (hostitel `qoquknfrhhahlmwznvff.supabase.co`, hlavička `x-cad-reader-token`, bez předpony; formulář `request_credential`).
    Proxy prostředí hlavičku doplní ke každému požadavku na projekt; postup v `supabase-cad/README.md`.
    Agent ho nikdy neuvidí a nikdy se nedostane do repa.
  - Tajný (service) klíč projektu se nepoužije.
- **Záložní cesta: Codex.** Stejný postup, buď přes skript `cad-report-repair.sh` z PR #168 na stroji, kde Codex
  běží, nebo jako naplánovaná úloha Codexu.
- **Bez zásahu člověka (požadavek majitele).** Opravu sloučí do `claude/cnc-sales-os-ai-cbR2f` sama úloha, když
  projde celou bránou:
  - typová kontrola;
  - lint;
  - celý vitest;
  - dotčené e2e;
  - nezávislé ověření druhým agentem;
  - u změny dokumentace pro agenty i test dokumentace.

  Co bránou neprojde, čeká na majitele. Majitel tento režim jednou povolí (oprávnění úlohy k zápisu do větve).
- **Týdně majitel:** jen nasadí (`build:ftp`, nahrát `out/`) a dá pokyn označit hlášení jako `resolved`.
  - Později jde i nasazení automatizovat přes FTP z GitHub Actions. Přístup k FTP by byl jen v tajemstvích GitHubu.
  - Je to samostatné rozhodnutí majitele.
- Fronta, texty hlášení ani interní ID se nikdy nekopírují do repa, PR ani logů CI. Do repa jde jen syntetická
  reprodukce.

## 6. Pořadí práce po obnovení limitu

1. **Nezávisle ověřit Codexova tvrzení z #165/#167** na `ca1be849`:
   - k12;
   - 14 starších e2e;
   - rejstříky 261/293/464;
   - build:ftp.
   Nepotvrzené řádky vrátit do stavu „čeká“.
2. **PR #168:**
   1. přesměrovat ho na `claude/cnc-sales-os-ai-cbR2f`;
   2. udělat kontrolu kódu a bezpečnosti migrace;
   3. spustit testy (`run.test.ts`, `sweep-loft.test.ts`, `cad-loft-form`, `cad-cli`, `issue-report.test.ts`,
      `cad-report-queue.test.mjs`);
   4. zapracovat výhrady;
   5. předat majiteli ke sloučení.
   Tím se uzavřou A01, A03, A04 a A05.
3. **Vynucení a hlášení, priorita nejvyšší (A16, A17, A19):**
   - pravidla na všech vstupech (4.1, 4.2, 4a.1);
   - automatické hlášení z aplikace a podezření na obejití (4a.2);
   - úzká čtecí RPC (5.2);
   - po aktivaci majitelem jedno syntetické hlášení celou cestou;
   - páteční naplánovaná úloha „MNCAD páteční oprava hlášení“ s pushem po zelené bráně (5.2);
   - „MNCAD agent kit“ s háky (4a.4);
   - zkoušky vynucení (4a.6);
   - **nejsnazší cesta (A20, 4c):**
     - `npx mncad`, MCP server s pravidly v `instructions`;
     - `zakázka začít`, hlavička stavu v každé odpovědi;
     - chybové hlášky s příkazem opravy.
4. **Přesnost a původ (A21, A22, A10):**
   - pravidla R23 a R24;
   - zdroj u každé kóty, značení „?“, stav K POTVRZENÍ;
   - příkazy `překreslit`, `předat` a opravy přes strom (4c.3–4c.5, 4d);
   - doklad původu a štítky výstupů (4a.3), tři negativní zkoušky.
   - **Hned potom první běh zkoušky cizího agenta (A23, 4e)** jako výchozí měření. Dál běží každý týden.
5. **A18 – hloubková kontrola příkazů (4b):**
   - generátor matice a lidské varianty zadání;
   - metamorfní zkoušky, nejdřív pro pole a rotovat;
   - noční agentní testeři;
   - stránka pokrytí.
   Od té chvíle běží smyčka hlášení → oprava → test každý den.
6. **A02 + A12:** geometrie sjednocení loftu s rotačním tělesem a kontrola průniku.
   - Je to nejtěžší kus.
   - Postup: sonda `BRepCheck` po fázích, syntetický náboj s lopatkou, pak 2 a 16 lopatek.
7. **A06, A08, A13:** průběh a zrušení výpočtu, přesná kontrola na vyžádání, souhrn pěti verdiktů.
8. **A07, A09, A11, A14:** pole importu, odkaz na PDF a nativní QR, nativní výkres s vazbou, upozornění popisek.
9. **A15:** čistá přejímka syntetického oběžného kola v MNCADu, zvlášť textem a myší.
10. Závěr podle standardu:
   - i18n, typová kontrola, lint, celý vitest, e2e, build:ftp;
   - nezávislé ověření;
   - zápis do `PREDANI-CAD.md`;
   - české shrnutí pro majitele.

## 7. Co je potřeba od majitele

- **Jednou spustit SQL migrace** v SQL Editoru projektu CAD v Supabase. Přesný odkaz a postup bude v
  `supabase-cad/README.md` po sloučení PR #168. Nikdy neposílat heslo databáze ani tajný klíč do chatu.
- **Uložit čtecí token** pro týdenní (čtvrteční noční) úlohu: čtecí token majitel uloží v nastavení prostředí Claude Code jako síťové tajemství (hostitel `qoquknfrhhahlmwznvff.supabase.co`, hlavička `x-cad-reader-token`, bez předpony; formulář `request_credential`). Agent si o něj řekne, hodnotu nikdy neuvidí, do repa ani chatu nejde.
- **Povolit naplánovanou úlohu** „MNCAD noční oprava hlášení (čt → pá)“ (každý čtvrtek v noci, 23:17 Praha; nové sezení Claude Code, push na
  `claude/cnc-sales-os-ai-cbR2f` po zelené bráně) a **automatické sloučení oprav, které projdou bránou** (5.2).
  Jinak slučovat větve `repair/…` ručně.
- **Potvrdit výchozí automatické hlášení chyb z aplikace** (4a.2).
  - Bez souborů, geometrie, názvů a osobních údajů.
  - Vypnout jde v nastavení.
- **Svým agentům nastavit „MNCAD agent kit“** (4a.4) a **přijímat jen výstupy se štítkem NATIVNÍ** (4a.3).
- **Rozhodnout o zveřejnění balíku `mncad` na npm** (4c.1). Potřebuje účet npm, ten zakládá majitel.
- **Rozhodnout o hostovaném HTTP API** (4c.1), které potřebuje výpočetní server. Je to později a volitelné.
- **Dát přístup k dalším agentům pro týdenní zkoušku (4e).** Klíče přes bezpečný formulář, nebo zkoušku spouštět
  ručně s připraveným zadáním.
- Když kontejner zanikne, **znovu poslat zip** „MNCAD_podklady_pro_Codex“.
- Týdně: sloučit hotové opravy a nasadit.
