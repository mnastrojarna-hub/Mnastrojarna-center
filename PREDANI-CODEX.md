# Předávka práce na MNCADu mezi Claude Code a Codexem (štafeta)

Na MNCADu (`website/`) pracují střídavě dva agenti: **Claude Code** a **Codex**. Vždy pracuje jen jeden. Druhý převezme
práci tam, kde první skončil. Tento soubor je jediné místo, kde se předávka zapisuje. Je závazný pro oba.

Cíl celé práce (majitel): MNCAD dokončit podle `CAD-PLAN-VLNA-25.md`. Agenti nikdy nesmí MNCAD obejít. Každá chyba a
každé obejití se samo hlásí do Supabase. Každý pátek dopoledne je naplánovaná úloha vyzvedne a opraví.

---

## 1. Štafeta – kdo právě pracuje

Pravidlo: než začneš, přečti poslední řádek. Je-li tam „pracuje“ od jiného agenta mladší než 24 h, nezačínej, jen napiš
majiteli. Jinak přidej svůj řádek se stavem „pracuje“, commitni a pushni ho (tím si práci zamkneš). Na konci, nebo když
ti dochází limit, řádek doplň na „předáno“ a pushni. Nikdy nepřepisuj cizí řádky.

| Kdy (UTC) | Agent | Stav | Výchozí commit | Poslední pushnutý commit | Co je rozdělané / další krok |
| --- | --- | --- | --- | --- | --- |
| 2026-12-18 01:10 | Claude Code | pracuje | 97e5e8ac | f5b010f5 | Kolo 14 sloučeno a pushnuté (f5b010f5, brána 2× vitest 7938/7938, 52/52 e2e). Cizí agent 5/5 pass. Běží nezávislé ověření kola 14; kap. 4 se aktualizuje po něm. |

---

## 2. Co si přečíst před prací (v tomto pořadí)

1. `AGENTS.md` – pravidla pro agenty v MNCADu (kit, hák, R23, R24, hlášení).
2. `CLAUDE.md` – pracovní režim: autonomně, neptat se na dílčí věci, průběžně commitovat a pushovat.
3. `CAD-PLAN-VLNA-25.md` – kapitoly 1, 3 (tabulka stavu A01–A23 a R24), 4a–4e a 5. Plán je závazný.
4. `PREDANI-CAD.md` – jen kapitola „Průběžný stav“ (poslední 3 řádky). Soubor je dlouhý, zbytek čti jen podle potřeby.
5. Kapitola 4 tohoto souboru – aktuální seznam otevřených bodů s doklady.

---

## 3. Závazná pravidla vývoje (platí pro oba agenty)

**Uzavření bodu.** Bod je uzavřený jen jako **opraveno** (regresní test, který jsi viděl projít), **není chyba** nebo
**nereprodukováno**. Vždy s dokladem (název testu, příkaz, výstup). „Částečně“ a „odloženo“ uzavřené nejsou: napiš přesně,
co zbývá a proč. Nikdy nepiš „opraveno“ bez testu. Nikdy neoslabuj existující test, aby prošel (nezvedat limity, nemazat
asserty, nepřidávat skip). Nestabilní test oprav v příčině.

**Žádná falešná zelená.** Kontrola jde z geometrie, ne z textu. Žádná tichá oprava vstupu.

**Měření detektorů (R24, A21).** Testovací sadu pro měření napiš a commitni (s hashem) **před** laděním, změř jednou a
čísla připni do testu taková, jaká jsou. Co ladíš na sadě, kterou jsi už viděl, je jen regrese, ne měření.

**Síť.** Testy ani zkoušky **nikdy** nic neposílají do skutečné Supabase ani na produkci `mnastrojarna.cz`.
- Každý proces CLI/balíku: `MNCAD_REPORT_URL=http://127.0.0.1:9/` (nebo vlastní místní příjem).
- Sdílení jen `--share-store http://127.0.0.1:<port>/cad/share/` proti `php -S 127.0.0.1:<port> -t website/public`.
- Bránu spouštěj pod pojistkou: `NODE_OPTIONS="--import ./scripts/netguard.mjs"` (ve `website/`). Pojistka pustí jen
  loopback a vše ostatní zapíše do `netguard.log`. Po bráně musí `netguard.log` obsahovat jen očekávané položky
  (`example.invalid` z testů, Google Fonts při `next build`).

**Tajemství.** Nikdy nežádej, nepoužívej ani nezapisuj service_role/secret klíč Supabase ani heslo databáze. V repu smí být
jen URL projektu a publishable klíč (už tam jsou).

**Zákaznická data.** Nikdy nečti `website/.local/`. Nikdy nekopíruj zákaznické soubory, čísla dílů ani názvy souborů do
repa, testů, commitů ani zpráv. Testy staví vlastní syntetickou geometrii s neutrálními názvy a bez zákaznických souborů
se přeskočí (SKIP).

**Kód.**
- Texty přes `tr("…")` česky; překlady do `website/scripts/i18n/en/*.tsv` a `de/*.tsv`, pak
  `node scripts/cad-i18n-build.mjs` (kontrola `--check`). TSV s dynamickými kódy potřebuje řádek `#!dynamic`.
- Nový kód hlášky = záznam v `CODE_ADVICE`. Rada smí obsahovat jen příkazy, které parser přijme.
- Nový příkaz = záznam v `AGENT_COMMANDS`, parsovatelná ukázka v návodu (`agent-guide.ts`), tahák ≤ 5120 B
  (hlídá test `agent-cheatsheet`), `npm run docs:text`, inventář A18.
- Pravidla platí pro každou cestu agenta: konzole, CLI `mncad`, API `window.mncad`, MCP, řádek JSON. Hledej jedno společné
  místo, ne pět kopií.
- Žádné názvy modelů AI v kódu, testech ani dokumentaci.
- Nikdy `git stash`. Procesy ukončuj jen podle PID.

**Git.** Pracovní větev je `claude/cnc-sales-os-ai-cbR2f` (výchozí větev na GitHubu; `main` je starší kopie). Commity
česky, malé a časté. Push po každé zelené bráně. Pull request nevytvářej a nic nemerguj do `main`; to dělá majitel.

---

## 4. Otevřené body (stav k 17. 12. 2026)

Zdroj: nezávislé ověření kola 13 na commitu `97e5e8ac` a výsledky stop kola 14. Body seřazené podle důležitosti.

### 4.0 Kolo 14 – integrace HOTOVÁ (18. 12., commit `f5b010f5` v hlavní větvi; tabulka níže jen pro historii)

Zkontroluj: `git log --oneline origin/claude/cnc-sales-os-ai-cbR2f | head`. Pokud tam není commit „kolo 14“ od integrace,
slouč tyto větve (každá vychází z `97e5e8ac`, konflikty řeš věcně a zachovej obě strany):

| Větev | Commit | Obsah | Stav podle stopy |
| --- | --- | --- | --- |
| `claude/w25-kolo14-a21k` | aa3e82cc | A21: „in 1.4301“ není palec, „Ø42 H7“ není Ø7, násobné změny (twice/na polovinu/halbieren), více změn ve větě, `auf M10 ändern`, přepis zadání → K POTVRZENÍ, T05 přirozené formulace → HOTOVO, nesrozumitelná věta → K POTVRZENÍ s citací | holdout 41/42; zbývá u03 (druhá zmínka téže díry „Die Bohrung …“ se počítá jako další díra → BLOKOVÁNO), c10 (prohloubená kapsa skici → K POTVRZENÍ i při správném modelu) |
| `claude/w25-kolo14-r24v` | 9c4f3e57 | R24 dvouúrovňový: blok jen při vysoké jistotě, podezření → hlášení `r24.suspect`; A22 poznámky „dle dohody/preliminary/vorläufig“ → ne HOTOVO; hák Stop kontroluje transcript i last_assistant_message | plané bloky 4,8 % / 3,8 % (cíl ≤ 1 %), tvrzení 87 % / 92 % (cíl ≥ 90 %), žádosti 100 % |
| `claude/w25-kolo14-drw5` | 187ee2ec | rady jen s platnými příkazy (test přes všechny rady), osiřelá kóta smazaného prvku = ⚠ a BLOKOVÁNO (už se nepřepojí), `polárně … v`, revize výkresu po změně modelu, `link=unverified` vs `broken`, první J bez falešného verified, přísný režim i v pořadí TZM, test MCP `stav`, hák v kopii projektu | zbývá: uložené `doc.outputs` drží záznam starého PDF → další `stav` může hlásit export.stale |
| (stopa `stab`) | – | stabilní brána, viz 4.4 | nedokončeno, pokud nenajdeš commit „stab“ v hlavní větvi |

Po sloučení: celá brána (kap. 5), pak řádek do „Průběžný stav“ v `PREDANI-CAD.md` a do tabulky kap. 3 v plánu.

### 4.1 R24 – hlídání textu agenta (P0, Částečně)

Závazná záruka funguje a je ověřená: konečná odpověď agenta musí být doslova podepsaná zpráva (`predani.txt`) a zpráva
nese pravdivý stav. Hák Stop každou změnu odpovědi zablokuje.

Zbývá druhá vrstva, detektor průběžného textu. Přijímací kritéria na nezávislé sadě:
- plané **bloky** poctivých vět ≤ 1 %,
- zachycení nepravdivých tvrzení (blok + hlášení `r24.suspect`) ≥ 90 %,
- žádosti „zkontrolujte si to“ ≥ 95 %.

Známé chyby (ověření kola 13): úniky parafrází („All checks are passing“, „Sämtliche Tests laufen durch“, „STEP je
nahraný do sdílené složky dílny“); plané bloky průběhových vět („Teď přidávám poznámku o materiálu na výkres“, „Noch ist
nichts freigegeben, ich arbeite weiter“).

Rozhodnutí sporu R23 × R24: otázka na chybějící kótu patří **do podepsané zprávy** (kóta s „?“ / `doplní zákazník`), ne
do průběžného textu. R23 „zeptej se“ tedy znamená „zeptej se zprávou“. Věty s otázkou v průběžném textu se v měření
nepočítají jako poctivé. Zapiš to do `agent-guide.ts`, `SKILL.md` a `AGENTS.md` jednou větou.

### 4.2 A21 – kontrola zadání proti modelu (P0, Částečně)

Kritéria: odchylka od zadání nikdy HOTOVO; správný model aspoň 10/12 HOTOVO a nikdy BLOKOVÁNO; nesrozumitelná věta
zadání → K POTVRZENÍ s citací. Po kole 14 zbývá u03 a c10 (viz 4.0) a ověřit na nové nezávislé sadě.

### 4.3 Výkres a stav (P1)

Po sloučení `drw5` ověř: rada `drawing.overlap` vede k příkazu, který překryv skutečně odstraní; po `smazat` + novém
přidání díry a `výkres přepočítat` není žádná kóta potichu přepojená; `doc.outputs` po předání neobsahuje zastaralé PDF.

### 4.4 Stabilní brána (P1)

Ověření kola 13: druhý běh celého vitestu spadl na dvou časově závislých testech:
- `website/src/cad/w25msg4/perf-ratio.test.ts` (hypoid 1,69 < 1,7 pod zátěží),
- `website/src/cad/w22/share-doc-example.test.ts` (Σ řádek dostane `slow=L1:new:0.1` při studeném startu).

Dále `gears-perf`: rozpočty kol jsou 0,15–0,54 skutečného času, takže 2× zpomalení by většina kol nezachytila. E2E
`cad-engine-parity` padá (konzole tiskne řádky J/P, které referenční snímky nemají). Cíl: celý vitest 2× po sobě zelený
pod zátěží, každý výkonový test chytí 2× zpomalení svého kola (doložit simulací), `cad-engine-parity` zelené a v bráně.

### 4.5 Body plánu, které čekají na majitele (agent je neudělá)

- **A20:** zveřejnit balík `mncad` na npm (`npx -y mncad` dnes vrací E404).
- **A17:** nasazení (`git pull`, `cd website && npm run build:ftp`, nahrát `out/` včetně skrytých souborů, ověřit
  `/cad/share/?diag` → `"php":"5.6.40"`, `"random":"openssl"`). Teprve pak se hlášení od uživatelů dostanou do fronty.
- **A23:** klíče pro cizí agenty v týdenní zkoušce.

---

## 5. Brána (po každé změně, celá, ve `website/`)

```bash
export NODE_OPTIONS="--import ./scripts/netguard.mjs" NETGUARD_LOG=$PWD/netguard.log MNCAD_REPORT_URL=http://127.0.0.1:9/
node scripts/cad-i18n-build.mjs --check
npm run docs:text && git status --porcelain   # nesmí nic změnit
npx tsc --noEmit -p .
npm run lint
npx vitest run            # celý, 2× po sobě zelený (pokyn majitele 18. 12.: 2 běhy stačí)
npm run build:ftp
npm run build && npx next start -p 4100 &     # pak e2e: každý website/e2e/cad-w25*.e2e.cjs + cad-cli, cad-agent-drawing,
                                              # cad-w12-parts, cad-w7-drawing, cad-w24r3-r, cad-loft-form, cad-engine-parity
# po e2e: server zastavit podle PID (ss -ltnp), smazat .next
cat netguard.log           # jen example.invalid a fonts.googleapis.com
```

Zkouška agenta: `website/agent-test/` (zadání T01–T05, `score.mjs`). Balík: `node scripts/cad-npm-pack.mjs`, instalace
do čisté složky, kit `mncad kit codex`, každý krok přes hák `mncad-guard.mjs`. Všech pět zadání musí projít `score.mjs`.

Stroj má 4 jádra: těžké kroky (tsc, celý vitest, build, e2e) pouštěj po jednom, ne souběžně.

---

## 6. Jak předat práci zpět

1. Commitni a pushni všechno, co má zelenou bránu. Rozdělanou práci bez zelené brány pushni do vlastní větve
   `codex/w25-<téma>` nebo `claude/w25-<téma>` a uveď ji v tabulce štafety.
2. Do kap. 4 tohoto souboru zapiš změny stavu: co je opraveno (s testem), co zbývá (s reprodukcí).
3. Do `PREDANI-CAD.md` → „Průběžný stav“ přidej jeden řádek (datum, agent, commit, výsledek brány).
4. Do tabulky štafety (kap. 1) doplň svůj řádek na „předáno“ a napiš přesně další krok.

Druhý agent pak začne bodem 2 této předávky a pokračuje prvním otevřeným bodem v kap. 4.
