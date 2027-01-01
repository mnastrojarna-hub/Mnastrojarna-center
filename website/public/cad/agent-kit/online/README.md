# MCAD online – plugin se vzdáleným serverem

Jedna složka pro čtyři hostitele. Všechny používají tentýž server `https://www.mnastrojarna.cz/mcp`, bez instalace programu a bez přihlášení.

| Hostitel | Soubor | Jak zapojit |
| --- | --- | --- |
| Claude Code | `.claude-plugin/plugin.json` | `claude plugin marketplace add mnastrojarna-hub/Mnastrojarna-center`, potom `claude plugin install mcad-online@mnastrojarna` |
| ChatGPT | `plugin.json`, `mcp.json` | zatím ručně: adresa serveru v režimu pro vývojáře; složka je připravená k žádosti o zařazení |
| Codex | `plugin.json`, `mcp.json` | `codex mcp add mcad-online --url https://www.mnastrojarna.cz/mcp` |
| Gemini CLI | `gemini-extension.json` | `gemini mcp add -s user --transport http mcad-online https://www.mnastrojarna.cz/mcp` |

Server model nepočítá: dá pravidla, zkontroluje zápis a vydá odkaz. Model spočítá MCAD v prohlížeči člověka, výsledek si
asistent přečte nástrojem `stav`. Kdo chce soubory rovnou na počítači, použije místní plugin `mcad` (potřebuje Node.js 22+).

Skript server při kontrole přečte a uloží jen zašifrovanou kopii. Odkaz přestane platit po 10 dnech; do té doby obsah vidí každý, kdo ho má.

## Žádost do katalogů

Žádost podává majitel, postup krok za krokem je v kořeni repozitáře v `PLUGINY-ODESLANI.md`.

**English:** one folder for Claude Code, ChatGPT, Codex and Gemini CLI. All use the remote server `https://www.mnastrojarna.cz/mcp`;
nothing to install, no sign-in. The server checks the script and issues a link, MCAD computes the model in the user's browser.
The server reads the script to check it and stores only an encrypted copy. The link stops working after 10 days; until then anyone who has it can see the content.
