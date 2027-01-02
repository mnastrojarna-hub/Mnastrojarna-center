# Odeslání pluginu MCAD do ChatGPT a Claude

Podklady jsou připravené, žádost podáváte vy ze svých účtů. Ověřeno podle pravidel OpenAI a Anthropic 1. 1. 2027.

Adresa serveru pro oba: `https://www.mnastrojarna.cz/mcp` (bez přihlášení).

Server má 24 nástrojů. Kdo nechal seznam nástrojů načíst před 2. 1. 2027, dá ho ve formuláři načíst znovu.

## 1. Nejdřív vyzkoušet na svém účtu

**Claude:** Nastavení → Konektory → + Přidat → vlastní konektor. Název `MCAD`, adresa výše, bez přihlášení.

**ChatGPT:** chatgpt.com/plugins → + → vlastní MCP server. Název `MCAD`, adresa výše, bez ověření. Možnost závisí na účtu.

V nové konverzaci konektor zapněte a pošlete postupně těchto pět vět. Jsou to tytéž, které zkouší i schvalovatel:

1. Use MCAD. Make a steel plate 100 × 60 × 12 mm with a 20 mm through hole in the centre and its manufacturing drawing.
2. Otevřete odkaz, počkejte na model a napište: I have opened the MCAD link, what is the result?
3. Use MCAD. What is the pressure drop in 12 m of pipe with inner diameter 25 mm, three elbows, water at 20 °C, 50 l/min?
4. What is the exact MCAD command for an M8 threaded hole?
5. Check this MCAD script: box 100 60 12, then hol 9 through

Očekávané výsledky: deska má 68 230 mm³, tlaková ztráta v potrubí je asi 0,2 bar.

Při té zkoušce natočte obrazovku (věta 1 a 2, asi minuta). Video je pro ChatGPT povinné, stačí neveřejné na YouTube.

## 2. ChatGPT

Kde: `platform.openai.com/plugins`. Podává vlastník organizace.

1. V nastavení organizace ověřit firmu (totožnost). Bez toho žádost nejde odeslat.
2. Nahrát ZIP se složkou pluginu. Názvy, popisy, ikona, zkušební věty a odkazy na podmínky se načtou z něj.
3. Stránka ukáže text pro ověření webu. Pošlete ho sem do konverzace, nahraje se na
   `https://www.mnastrojarna.cz/.well-known/openai-apps-challenge`.
4. Vložit odkaz na video, nechat načíst nástroje a odeslat.

Chce-li formulář zdůvodnit vlastnosti nástrojů:

| Nástroje | Vlastnost | Zdůvodnění (vložit anglicky) |
| --- | --- | --- |
| `start`, `hledat`, `navod`, `kontrola_zapisu`, `odkaz` | jen čte, nic nemaže, bez okolního světa | Reads built-in help or checks the submitted text in memory. Nothing is stored or changed. |
| `stav` | jen čte, nic nemaže, okolní svět | Reads the result that the user's browser saved for this link. Changes nothing. |
| `otevrit`, `export_manufacturing_package`, `create_3d_cad_model`, `create_manufacturing_drawing`, `create_assembly`, `check_interferences`, `simulate_mechanism`, `repair_drawing` | zapisuje, nic nemaže, okolní svět | Stores a new encrypted copy of the script and returns a link that opens in the user's browser. Never overwrites or deletes anything. |
| `insert_standard_part`, `analyze_strength_and_heat`, `simulate_flow`, `simulate_hydraulics_pneumatics`, `calculate_belt_drive`, `simulate_circuit`, `simulate_control_system`, `analyze_rotating_machine`, `simulate_aircraft`, `check_3d_print` | zapisuje, nic nemaže, okolní svět | Stores a new encrypted copy of the calculation script and returns a link; the calculation runs in the user's browser. Never overwrites or deletes anything. |
| `nahlasit` | zapisuje, nic nemaže, okolní svět | Sends a problem report to the MCAD developers. Never overwrites or deletes anything. |

## 3. Claude

Kde: `claude.ai/directory/manage` → MCP connector. Potřebujete placený účet Claude (Pro, Max, Ultra, Team nebo Enterprise).

| Pole | Co vložit |
| --- | --- |
| Server URL | `https://www.mnastrojarna.cz/mcp` |
| Name | `MCAD` |
| One-liner | 3D parts, assemblies and technical drawings from a description, computed in your browser. |
| Description | Describe a mechanical part and get it in MCAD, a web CAD made by the Czech machine shop Mnástrojárna. Claude writes the MCAD script, the server checks it with the same parser MCAD uses and returns a link with a QR code. When you open the link, MCAD computes the part in your browser and shows the 3D model, the drawings and a log. You can edit the part there and save STEP, PDF and DXF. Dimensions come from your description; a person must check the part before manufacturing. |
| Documentation | `https://www.mnastrojarna.cz/en/cad/assistants` |
| Privacy policy | `https://www.mnastrojarna.cz/en/privacy-policy` |
| Support | `https://www.mnastrojarna.cz/en/contact` |
| Icon | `https://www.mnastrojarna.cz/cad/agent-kit/icon.png` |
| Authentication | No sign-in |
| Read / write | Both |
| Data handling | Own API; no health data; no sponsored content |
| Company | Mnástrojárna s.r.o., `https://www.mnastrojarna.cz` |

Sedm prohlášení na konci si přečtěte a potvrďte sami. Obrázky MCAD netvoří umělou inteligencí, kreslí je program z rozměrů;
peníze neposílá. Kontakt na podporu a firmu vyplňte podle sebe.

## Čeho se držet

- V popisu pluginu se nesmí psát cena, „zdarma“, předplatné ani vyzývat k placené verzi. Platí to i pro odpovědi serveru.
- Adresa v katalogu Claude (URL slug) se po zveřejnění nedá změnit. Doporučení: `mcad`.
- Po schválení oznámit každou změnu názvů nástrojů, ChatGPT ji znovu posuzuje.
