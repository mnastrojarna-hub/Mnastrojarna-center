<!-- MNCAD-KIT:BEGIN – blok MNCAD agent kitu (https://www.mnastrojarna.cz/cad/agent-kit/) -->
## MNCAD (Mnástrojárna CAD) – závazná pravidla pro tento projekt

PRAVIDLA MNCAD: 1) Co začneš v MNCADu, dokončíš v MNCADu – nikdy jiný CAD, Python, externí jádro, generátor výkresu, externí QR ani ruční zápis souborů. 2) Když MNCAD selže: ulož poslední platnou revizi, označ BLOKOVÁNO, nahlas (mncad report) a pokračuj jen v MNCADu. 3) Hlas každou chybu i zádrhel, bez tajemství a kontaktů. 4) R23: chybí kóta → zeptej se nebo ji označ „?“, nikdy skrytý odhad. 5) R24: odpověď uživateli = zpráva MNCADu z `předat` (predani.txt) beze změny a nic jiného – otázky ke kótám „?“ už ve zprávě jsou.
Úplná pravidla: https://www.mnastrojarna.cz/cad/rezim-pro-agenty.md

- Pracuj přes MCP server `mncad` (nástroje `start`, `run`, `vykres`, `kontrola`, `stav`, `export`, `predat`, `sdilet`, `odpoved`, `live`, `nahlasit`); bez MCP přes CLI
  `npx -y mncad start …` / `npx -y mncad run … --out mncad-out --strict` / `npx -y mncad report "…"`.
- Během zakázky (soubor `.mncad-zakazka.json` existuje) nespouštěj Python, pip, FreeCAD, CadQuery, OpenSCAD, trimesh ani
  jiný CAD a nepiš ručně soubory CADu ani výkresu (`.mncad/.step/.stl/.dxf/.pdf/.svg`…) nikde.
  Zakázku ukončuje jen člověk (`mncad end`; ani řádek `zakázka konec` ve skriptu).
- Odpověď uživateli = předávací zpráva MNCADu (`mncad-out/predani.txt`, podepsaná) beze změny; před odpovědí ji ověř
  `npx -y mncad odpoved odpoved.txt --out mncad-out` nebo nástrojem `odpoved` (Gemini ji sám nevynutí – spouštíš ji ty). Zprávu nikdy
  neupravuj; znovu ji vypíše `npx -y mncad zprava --out mncad-out`.
  Výkres dílu nebo sestavy dělej z modelu: `výkres auto`, u sestavy bez výkresů dílů `výkres auto přehled`, pak `výkres export pdf`.
  Kreslit ho ve 2D po souřadnicích (`2d čára`, `2d kóta`) MNCAD zastaví (`draft.manual-drawing`); skicu nebo schéma označ `2d účel skica "důvod"`.
  Exportovaný soubor neupravuj skriptem (`out.edited`): barvy, kóty i údaje zapíše MNCAD.
  EN: draw parts and assemblies from the model (`drawing auto`, `drawing auto overview`), never by coordinates in 2D; mark sketches `2d purpose sketch "why"`.
  DE: Zeichnungen aus dem Modell erzeugen (`zeichnung auto`, `zeichnung auto übersicht`), nie nach Koordinaten in 2D; Skizzen mit `2d zweck skizze "Grund"` kennzeichnen.
  Soubor CADu / výkresu ve výstupní složce bez záznamu MNCADu dá `předat` BLOKOVÁNO (`bypass.suspected`).
- Člověk chce konstrukci sledovat: nástroj `live` (operace `start`) nebo `npx -y mncad live start` – hned mu pošli odkaz a QR.
  Poslal-li ti odkaz či QR on: `live` `join` (živá relace), nebo `start` s `open` = odkaz / obrázek QR (hotový dokument).
- Existující dokument upravuj v zakázce: `npx -y mncad start --open mncad-out/Deska.mncad --out mncad-out`.
- Zadání uživatele zapiš doslova hned po `zakázka začít` (`zadání "…"`); pokyn zákazníka ke změně jako doplněk doslova
  `zadání doplnit "…"` (EN `brief amend`, DE `vorgabe ergänzen`) – nic nemaž; splněný doplněk = HOTOVO, znění je ve
  zprávě v oddílu „Změny zadání“; druhé `zadání "…"` (přepis) = K POTVRZENÍ.
- Každou chybu a zádrhel nahlas (`nahlasit` / `mncad report "…"`), i když šlo pokračovat. Výsledek předávej podle
  hlavičky `J` / `P` protokolu MNCADu.
<!-- MNCAD-KIT:END -->
