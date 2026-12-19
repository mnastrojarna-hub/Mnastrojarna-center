# MNCAD – místní úložiště odkazů pro zkoušky (`--share-store`)

Zkoušky a agenti mimo produkci sdílejí jen do **místního** úložiště krátkých odkazů – nikdy na mnastrojarna.cz ani do Supabase.

1. Složka webu: zkopíruj `public/cad/share/` (soubory `index.php`, `store.php`, `router.php`) do `<web>/cad/share/`.
2. Spusť vestavěný server PHP **se směrovačem** `router.php`:

   ```
   php -S 127.0.0.1:8099 -t <web> <web>/cad/share/router.php
   ```

   Směrovač obslouží stránku příjemce `/s` (krátký odkaz `http://127.0.0.1:8099/s#KÓD`), `/l` a `/cad` (je-li ve složce aplikace `cad/index.html` – statický export –, přesměruje `/s` a `/l` na CAD jako hosting); úložiště
   `/cad/share/` a ostatní soubory vrací server beze změny. Na hostingu `router.php` nic nedělá (404).
3. Sdílej s úložištěm: `mncad run skript.txt --share-store http://127.0.0.1:8099/cad/share/ --out výstup`
   (hlášení vždy na místní příjem: `MNCAD_REPORT_URL=http://127.0.0.1:<port>/`).
4. `odkaz ověřit` (i `předat … odkaz`) otevře odkaz jako příjemce: stránku `/s`, stažení z úložiště, dešifrování
   a dokument – výsledek `= … link … ok=1` a v hlavičce `J … link=verified`.

Bez směrovače (`php -S … -t <web>` bez `router.php`) stránka `/s` neexistuje (HTTP 404) a `odkaz ověřit` správně
hlásí ✗ `share.link-broken` – příjemce by odkaz neotevřel. QR na listu, který vede na takový odkaz, `předat`
zablokuje (✗ `handover.qr-mismatch`).
