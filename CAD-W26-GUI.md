# CAD vlna 26 – stopa gui (větev `claude/w26-gui`)

Stav k 25. 12. 2026. Hotovo = kód i test v této větvi. Nic není zveřejněné v cizích obchodech ani na npm.

| Bod | Stav | GUI: cesta v menu + e2e | Testy a hlavní soubory |
|---|---|---|---|
| M26-01 živý odkaz, agent → člověk | hotovo | Člověk otevře odkaz nebo QR a sleduje v telefonu i na PC. e2e `cad-w26-live` (2 běhy po sobě, výpadek přenosu, zabitý držitel relace, konec) | `live-agent.test.ts`; `src/cad/w26gui/live-*.ts` |
| M26-01 živý odkaz, člověk → agent | hotovo | Soubor › Živá relace – založit (odkaz a QR) › Pokyn pro agenta; Soubor › Připojit se k živé relaci. e2e `cad-w26-live` | `live-agent.test.ts`; `mncad live join`, MCP `live` |
| Pevný odkaz a QR oběma směry | hotovo | Soubor › Sdílet odkazem (Kopírovat obrázek, PNG); Soubor › Otevřít sdílený dokument › Obrázek QR kódu. e2e `cad-w26-live` | `share-both.test.ts`, `qr-image.test.ts`; `--open "<odkaz, kód, qr.png>"`, MCP `sdilet` |
| M26-02 verze web × git × npm | hotovo mimo krok workflow | Klik na verzi v patičce; Nápověda › O aplikaci. e2e `cad-w26-gui` F | `app-version.test.ts`; `scripts/cad-version.mjs` |
| M26-03 GUI u každého hlášení | hotovo (dokumentace) | – | `AGENTS.md`, `website/docs/cad-report-operations.md`, `cad-report-repair-task.md` |
| M26-07 mez ochrany proti obejití | hotovo (dokumentace) | – (hák a CLI, v menu nic není) | tytéž soubory |
| UI26-01 návrh stylu | hotovo, majitel vybral B | – | – |
| UI26-02 sada ikon B | hotovo, 672 ikon, 177 kB nekomprimovaně | celý pás, nabídky, strom, telefon. e2e `cad-w26-gui` A | `icons-b.test.ts`, `icon-set.test.ts`; kresby `website/scripts/cad-icons/` |
| UI26-03 tlačítka a pás | hotovo | hlavní ikony 48 px, vedlejší 32 px, popisek 13 px, posuvný pás; Nastavení › Velikost ikon. e2e A, B, snímky E | `ribbon.tsx` |
| UI26-07 seskupení | hotovo | šipka, podržení, pravé tlačítko, šipka dolů; pamatuje poslední variantu. e2e C | `variants.test.ts`; `src/cad/w26gui/variants.ts` |
| UI26-08 vysvětlivky všude | hotovo | každý viditelný prvek na kartách, ve formuláři a v Nastavení, cs, en, de. e2e D (do 0,52 s, nabídku nezakrývá) | `tips-coverage.test.ts`; `help-layer.tsx`, `control-help.ts` |
| Desetinná čárka i tečka | hotovo | všechna pole; e2e E (23,5 na PC, 23.5 v telefonu) | `decimal-comma.test.ts`, `num-lists.test.ts` |
| PL26-01 plugin Claude Code | hotovo, ověřeno instalací skutečným `claude` | – (instalace asistenta) | `kit-hosts.test.ts`; `.claude-plugin/marketplace.json`, `agent-kit/claude/` |
| PL26-02 Claude Desktop | částečně: balík `.mcpb` funguje, chybí podpis a zkouška v aplikaci | – | `kit-hosts.test.ts`; `scripts/cad-mcpb-build.mjs`, `agent-kit/claude-desktop/` |
| PL26-03 Codex a ChatGPT místně | hotovo, v aplikaci Codex nezkoušeno | – | `kit-hosts.test.ts`; `mncad kit install codex` |
| PL26-04 Gemini CLI a Antigravity | hotovo, v aplikaci Gemini nezkoušeno | – | `kit-hosts.test.ts`; `agent-kit/gemini/` |
| PL26-05 sjednocený MCP | hotovo | stejné příkazy jako menu a konzole | `mcp-extra.test.ts`, `kit-hosts.test.ts`; `src/cad/w26gui/mcp-extra.ts` |
| M26-05 odkaz nad 200 MB | zbývá; dnes pravdivá hláška s velikostí a limitem | Soubor › Sdílet odkazem | `share-both.test.ts` |

## Co zbývá

- **M26-02, workflow (hlavní sezení):** krok „verze v gitu“ má místo `public/cad/cli/latest.json` (je v `.gitignore`) volat `node scripts/cad-version.mjs --json` ve složce `website`. Kód 0 = shoda, 1 = rozdíl, 2 = web nebo npm nejde zjistit.
- **M26-05:** krátký odkaz s QR i nad 200 MB přes úložiště Supabase. Potřebuje rozhodnutí o úložišti a mazání.
- **PL26-02:** podpis `.mcpb` (certifikát majitele), zkouška dvojklikem v Claude Desktop, žádost o zařazení do adresáře.
- **PL26-03:** novější Codex umí háky; kit je zatím nepoužívá, proto tam konec tahu bez předání nic nezastaví.
- **PL26-01:** test instalace pluginu v CI patří do workflow (hlavní sezení).

## Změny chování

- Pás se při úzkém okně nezmenšuje ani nezalamuje, posouvá se. Podobné příkazy jsou pod jedním tlačítkem se šipkou.
- Desetinná čárka v psaných souřadnicích: ve skice je `30,20` číslo 30,2. Dvojice se píše `30;20`, `30 20`, `30, 20` nebo `30.5,20`. Ve 2D výkresu je `10,5,20,25` bod 10,5 / 20,25.
- Esc v rozbalené nabídce pásu zavře jen nabídku; výběr a rozdělaný příkaz zůstanou.
- Esc zavře úvodní obrazovku (jak slibuje tlačítko „Pokračovat v práci“); ve 2D výkresu Esc v nabídce pásu nechá výběr. e2e `cad-w26-gui` G, `cad-w24r4-d2`.
- Text `výkres` ve stejném běhu jako nový díl výkres opravdu otevře (dřív hlásil ✓ a neotevřel nic). e2e `cad-w26-gui` G, `cad-w25-gui`.
- Živá relace: poslední změna agenta se sledujícímu neztratí, když hned po ní přijde přepnutí záložky (dřív asi v polovině zkoušek po pádu držitele). e2e `cad-w26-live` 3.
- Uchopení ve skice je jedna nabídka se zaškrtávacími políčky.
- `mncad kit codex` píše `.codex/config.toml` do projektu (dřív profil k ručnímu vložení).
- Starší e2e otevírají skupiny pásu přes `website/e2e/lib/ribbon.cjs`.
