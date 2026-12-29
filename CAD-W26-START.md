# CAD vlna 26 – stopa start (UI26-09: úvodní obrazovka)

| Bod | Stav | GUI: cesta v menu + e2e | Soubory |
| --- | --- | --- | --- |
| Hlavní akce jako velké obrázkové karty (styl B) | hotovo | /cad → Nový díl, Nová sestava, Nový výkres, Nový 2D výkres, Otevřít / importovat; `cad-w26-start` „akce“ | `start-screen.tsx`, `start-screen.module.css`, `public/cad/start/` |
| Vedlejší nástroje s velkými ikonami (8) | hotovo | /cad → pruh pod kartami; `cad-w26-start` „akce“ | totéž, `cad-app.tsx` (blok StartScreen) |
| Ukázkové modely s obrázkem skutečného modelu z jádra | hotovo | /cad → Ukázkové modely | `scripts/cad-start-thumbs.mjs`, `scripts/cad-harness/start-examples.ts` |
| Nedávné s náhledem, zamčené úložiště, ochrana dokumentace | hotovo | /cad → Nedávné; `cad-w26-start` „nedavne“ | `start-screen.tsx`, `cad-app.tsx` |
| Kód sdíleného dokumentu | hotovo (výběr obrázku s QR přijde sloučením s `claude/w26-gui`) | /cad → Máte kód sdíleného dokumentu? | `start-screen.tsx` |
| PC, tablet, telefon, zvětšení 200 %, světlý / tmavý, klávesnice, cs / en / de | hotovo | `cad-w26-start` | `scripts/i18n/{en,de}/61-w26-start.tsv` |

## Opravené chyby, které obrazovka odhalila

- **Esc** úvodní obrazovku zavře (dřív to jen psala vysvětlivka tlačítka).
- **Náhledy v Nedávných byly prázdné obdélníky**: okno se fotilo 0,6 s po otevření, dřív než se model postavil. Nyní až z hotového
  modelu právě tohoto dokumentu (`cad-app.tsx`). Už uložené prázdné náhledy se opraví dalším otevřením souboru.
- **Po F5 se odemčené úložiště hlásilo jako zamčené** a Nedávné byly prázdné (`restoreSession` v `start-screen.tsx`).

## Testy

- `src/cad/w26start/art.test.ts` 3/3; `e2e/cad-w26-start.e2e.cjs` (část: `ONLY=telefon|akce|klavesy|nedavne|preklad`).
- Dotčené e2e zelené: `cad-human`, `cad-agent`, `cad-import-persist`, `docs-nav`, `cad-w19-ui`, `cad-w9-core`, `cad-w16-short`.
- `cad-share`: 1 FAIL „neplatný odkaz: srozumitelné hlášení“ – padá stejně i na sestavení se starou obrazovkou, neopraveno.
- Upravené e2e (očekávání beze změny): `cad-human`, `cad-agent`, `cad-share` čekají na úvodní obrazovku přes `waitFor`;
  `isVisible({ timeout })` nečeká a test závodil se startem. `cad-share` navíc vynechává `role=status` („Počítám…“) ze hledání dialogu.

## Při slučování

- `src/cad/i18n/{en,de}.ts` znovu vygenerovat: `node scripts/cad-i18n-build.mjs`.
- Blok `<StartScreen …>` v `cad-app.tsx` a `start-screen.tsx` mění i `claude/w26-gui` (názvy ikon): platí verze této stopy.
  `askJoin` v `live/use-live.ts` je shodné s `claude/w26-gui`.
- Obrázky znovu: `node scripts/cad-start-thumbs.mjs` (soubory vznikají v `public/cad/start/`).
