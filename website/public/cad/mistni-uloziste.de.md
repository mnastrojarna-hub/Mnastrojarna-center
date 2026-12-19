# MNCAD – lokaler Link-Speicher für Tests (`--share-store`)

Tests und Agenten außerhalb der Produktion teilen nur in einen **lokalen** Kurzlink-Speicher – nie nach mnastrojarna.cz oder Supabase.

1. Web-Ordner: `public/cad/share/` (Dateien `index.php`, `store.php`, `router.php`) nach `<web>/cad/share/` kopieren.
2. Den eingebauten PHP-Server **mit dem Router** `router.php` starten:

   ```
   php -S 127.0.0.1:8099 -t <web> <web>/cad/share/router.php
   ```

   Der Router bedient die Empfängerseite `/s` (Kurzlink `http://127.0.0.1:8099/s#CODE`), `/l` und `/cad` (liegt die App `cad/index.html` – statischer Export – im Ordner, leiten `/s` und `/l` wie auf dem Webhosting zum CAD weiter); den Speicher
   `/cad/share/` und alle anderen Dateien liefert der Server unverändert. Auf dem Webhosting tut `router.php` nichts (404).
3. Mit dem Speicher teilen: `mncad run skript.txt --share-store http://127.0.0.1:8099/cad/share/ --out ausgabe`
   (Meldungen immer an einen lokalen Empfänger: `MNCAD_REPORT_URL=http://127.0.0.1:<port>/`).
4. `link prüfen` (auch `předat … odkaz`) öffnet den Link wie ein Empfänger: Seite `/s`, Download aus dem Speicher,
   Entschlüsselung und Dokument – Ergebnis `= … link … ok=1` und `J … link=verified` in der Kopfzeile.

Ohne Router (`php -S … -t <web>` ohne `router.php`) gibt es die Seite `/s` nicht (HTTP 404) und `link prüfen` meldet
korrekt ✗ `share.link-broken` – ein Empfänger könnte den Link nicht öffnen. Ein QR-Code auf dem Blatt, der zu einem
solchen Link führt, blockiert `předat` (✗ `handover.qr-mismatch`).
