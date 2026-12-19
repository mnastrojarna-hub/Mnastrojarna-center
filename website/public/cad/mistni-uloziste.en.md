# MNCAD – local link store for trials (`--share-store`)

Trials and agents outside production share only to a **local** short-link store – never to mnastrojarna.cz or Supabase.

1. Web folder: copy `public/cad/share/` (files `index.php`, `store.php`, `router.php`) to `<web>/cad/share/`.
2. Start the PHP built-in server **with the router** `router.php`:

   ```
   php -S 127.0.0.1:8099 -t <web> <web>/cad/share/router.php
   ```

   The router serves the recipient page `/s` (short link `http://127.0.0.1:8099/s#CODE`), `/l` and `/cad` (if the app `cad/index.html` – static export – is in the folder, `/s` and `/l` redirect to the CAD like on the web host); the store
   `/cad/share/` and all other files are served unchanged. On a web host `router.php` does nothing (404).
3. Share with the store: `mncad run script.txt --share-store http://127.0.0.1:8099/cad/share/ --out output`
   (reports always to a local sink: `MNCAD_REPORT_URL=http://127.0.0.1:<port>/`).
4. `link verify` (and `deliver … link`) opens the link as a recipient: the `/s` page, download from the store,
   decryption and the document – result `= … link … ok=1` and `J … link=verified` in the header.

Without the router (`php -S … -t <web>` without `router.php`) the `/s` page does not exist (HTTP 404) and `link verify`
correctly reports ✗ `share.link-broken` – a recipient could not open the link. A QR code on the sheet that leads to such
a link blocks `předat` (✗ `handover.qr-mismatch`).
