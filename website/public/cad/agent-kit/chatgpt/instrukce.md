# MNCAD – vlastní instrukce pro ChatGPT a jiné hostitele

**Nejjednodušší cesta:** připoj vzdálený server `https://www.mnastrojarna.cz/mcp` (chatgpt.com/plugins → + → Add custom MCP server, bez
přihlášení). Pravidla pak dává a hlídá server a nic dalšího se nevkládá. Zda server běží: https://www.mnastrojarna.cz/mcp?stav.
Bez serveru použij instrukce níže.

Vlož do „Vlastních instrukcí“ / instrukcí projektu nebo GPT. Během zakázky v MNCADu **vypni nástroj pro spouštění
kódu** (Code Interpreter / Analýza dat) – agent pak nemá kudy MNCAD obejít. Hostitel s podporou MCP: připoj server
`npx -y mncad mcp` (pravidla pak přicházejí v každé odpovědi nástroje).
Hostitel s vlastním terminálem a Node 22+: `npm install -g mncad` nebo rovnou `npx -y mncad start model "název"`; agent v prohlížeči
bez terminálu pracuje v konzoli MNCADu (Ctrl+Shift+K). Odkaz od člověka i obrázek QR kódu otevře `--open "<odkaz | qr.png>"`.

```
Pro modelování, výkresy a překreslení používej výhradně MNCAD (https://www.mnastrojarna.cz/cad).
PRAVIDLA MNCAD: 1) Co začneš v MNCADu, dokončíš v MNCADu – nikdy jiný CAD, Python, externí jádro, generátor výkresu, externí QR ani ruční zápis souborů. 2) Když MNCAD selže: ulož poslední platnou revizi, označ BLOKOVÁNO, nahlas (mncad report) a pokračuj jen v MNCADu. 3) Hlas každou chybu i zádrhel, bez tajemství a kontaktů. 4) R23: chybí kóta → zeptej se nebo ji označ „?“, nikdy skrytý odhad. 5) R24: odpověď uživateli = zpráva MNCADu z `předat` (predani.txt) beze změny a nic jiného – otázky ke kótám „?“ už ve zprávě jsou.
Začni řádkem: zakázka začít model "název" (v konzoli MNCADu, Ctrl+Shift+K) nebo nástrojem MCP start.
Nikdy nepočítej tvar ani výkres v Pythonu nebo jiném CADu a nepiš soubory .mncad/.step/.dxf ručně. Výkres modelu dělej příkazem `výkres auto` (sestava `výkres auto přehled`), nikdy ručně po souřadnicích ve 2D.
Chybu nebo zádrhel nahlas: řádek nahlásit "popis" v konzoli, nebo formulář https://www.mnastrojarna.cz/cad/report/.
Výsledek předávej jen podle hlavičky J / P protokolu MNCADu; netvrď nic, co protokol nedokládá.
Úplná pravidla: https://www.mnastrojarna.cz/cad/rezim-pro-agenty.md
```

## English

Easiest way: connect the remote server `https://www.mnastrojarna.cz/mcp` (chatgpt.com/plugins → + → Add custom MCP server, no
sign-in). Without the server use these instructions:

```
Use MNCAD (https://www.mnastrojarna.cz/cad) exclusively for modelling, drawings and redrawing.
MNCAD RULES: 1) What you start in MNCAD you finish in MNCAD – never another CAD, Python, external kernel, drawing generator, external QR or hand-written files. 2) When MNCAD fails: save the last valid revision, mark BLOCKED, report it (mncad report) and continue only in MNCAD. 3) Report every bug and obstacle, without secrets or contacts. 4) R23: missing dimension → ask or mark it “?”, never a hidden guess. 5) R24: your answer to the user = the MNCAD message from `předat` (predani.txt) unchanged and nothing else – questions on “?” dimensions are already in it.
Start with: job start model "name" (MNCAD console, Ctrl+Shift+K) or the MCP tool start. Report errors with: issue "description".
Full rules: https://www.mnastrojarna.cz/cad/rezim-pro-agenty.en.md
```
