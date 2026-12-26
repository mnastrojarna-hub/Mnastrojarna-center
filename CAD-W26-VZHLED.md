# CAD vlna 26 – stopa vzhled (větev `claude/w26-vzhled`)

Stav k 26. 12. 2026. Hotovo = kód i test v této větvi. Majitelem schválený styl ikon B, velké ikony a posuvný pás se neměnily.

| Bod | Stav | Kde v programu | Testy a hlavní soubory |
|---|---|---|---|
| UI26-04 celkový vzhled | hotovo | celý CAD, světlý i tmavý motiv: Nastavení › Zobrazení › Motiv aplikace, Pozadí pracovní plochy › Podle motivu; text `zobraz pozadí motiv` | `look.test.ts`; e2e `cad-w26-vzhled` A. `scripts/cad-light-theme.mjs` → `src/app/cad-light.css`, ručně `src/app/cad-ui.css`, tmavý motiv `src/cad/w25gui216/dark-theme.ts` |
| UI26-05 přístupnost a výkon ikon | hotovo | telefon 390 × 844: plochy pro prst aspoň 44 × 44 px; názvy pro čtečky, klávesnice | `look.test.ts` (sada 680 ikon, 54 kB komprimovaně); e2e `cad-w26-vzhled` B, C |
| PL26-08 stránka pro asistenty | hotovo | úvodní obrazovka › Pro AI asistenty; Nápověda › MNCAD pro AI asistenty; paleta; text `program asistenti`. Web `/cad/asistenti`, `/en/cad/assistants`, `/de/cad/assistenten` | `web-icons.test.ts`; e2e `cad-w26-vzhled` D. `src/content/cad-assistants.ts`, `src/views/cad-assistants.tsx` |
| UI26-06 ikony v návodu a taháku | hotovo | `/cad/dokumentace` (kapitoly, oddíly, tabulky), tahák s ikonami na stránce pro asistenty | `web-icons.test.ts`; `src/content/cad-docs-icons.ts` |
| PL26-02 Claude Desktop | částečně | stažení na stránce pro asistenty | nasazený balík prošel `mcpb validate`; nepodepsaný, v aplikaci nezkoušený |

## Co zbývá

- **PL26-02:** podpis balíku (certifikát majitele), zkouška v Claude Desktop, žádost o zařazení do adresáře.
- **PL26-08:** zkouška přímo v Codexu, Gemini CLI a Antigravity. Stránka je do té doby označuje „V aplikaci zatím nevyzkoušeno“. Po zkoušce stačí změnit `tested` v `cad-assistants.ts` a test.
- **npm:** 26. 12. byla na npm verze `0.1.0-6d361579`, která `kit install` ještě nezná. Stránka proto dává příkaz s adresou balíku nasazeného na webu, ten byl ověřen spuštěním pro všechny asistenty.
- Tahák `tahak.md` pro agenty zůstává čistý text do 5 kB, ikony v něm nejsou.
- Hlavička firemního webu (mimo CAD) má místy kontrast 3,6 až 4,4; do této stopy nepatří.

## Změny chování

- Výchozí pozadí 3D okna se řídí motivem. Uložená dřívější výchozí modrošedá se jednou převede na „Podle motivu“; kdo ji chce, vybere ji znovu.
- Na telefonu jsou lišty, záložky a tlačítka vyšší, Nastavení má záložky nahoře a tlačítka vždy na obrazovce.
- Štítky a stavový řádek používají Roboto se stejně širokými číslicemi místo strojového písma.
- Kontaktní stín pod modelem se nepřidával, aby se kreslení scény nezpomalilo.
