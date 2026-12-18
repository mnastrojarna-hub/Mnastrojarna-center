<?php
/**
 * Mnástrojárna CAD – směrovač MÍSTNÍHO zkušebního serveru úložiště krátkých odkazů (vlna 25 kolo 7).
 *
 * Jen pro vestavěný server PHP (`php -S`), na hostingu nic nedělá (404). Krátký odkaz z místního úložiště vede na
 * `http://127.0.0.1:<port>/s#KÓD` – na webu je `/s` přesměrování na stránku CADu (je-li aplikace ve složce, dělá ho i směrovač), jinak `odkaz ověřit`
 * (příjemce otevře stránku odkazu) by proto vždy hlásil ✗ share.link-broken. Směrovač stránku příjemce `/s`, `/l` (a `/cad`,
 * když ve složce není) obslouží zástupnou stránkou; vše ostatní (úložiště `/cad/share/`, soubory) vrátí server jako dřív.
 * Obsah odkazu dál ověřuje `odkaz ověřit` stažením a dešifrováním z úložiště – směrovač nic nepředstírá o obsahu.
 *
 * Spuštění (složka webu = kořen, ve kterém je cad/share/index.php a store.php):
 *   php -S 127.0.0.1:8099 -t <web> <web>/cad/share/router.php
 *   mncad run skript.txt --share-store http://127.0.0.1:8099/cad/share/ --out výstup
 */
if (PHP_SAPI !== 'cli-server') {
    http_response_code(404);
    exit;
}
$path = (string)parse_url(isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '/', PHP_URL_PATH);
$root = isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : __DIR__ . '/../..';
// vlna 25 kolo 16 (GUI16-06): je-li ve složce aplikace (statický export: <web>/cad/index.html), obslouží se `/s` a `/l`
// stejně jako `.htaccess` na hostingu – přesměrováním na stránku CADu (`/s` → `/cad/?kod=1`, `/l` → `/cad/?zive=1`);
// část za # prohlížeč při přesměrování zachová. Zástupná stránka jen tam, kde aplikace ve složce není.
if (preg_match('#^/((?:en|de)/)?(s|l)/?$#', $path, $m) === 1) {
    $cad = '/' . $m[1] . 'cad';
    $to = is_file($root . $cad . '/index.html') ? $cad . '/' : (is_file($root . $cad . '.html') ? $cad . '.html' : null);
    if ($to !== null) {
        header('Cache-Control: no-store');
        header('Location: ' . $to . '?' . ($m[2] === 's' ? 'kod=1' : 'zive=1'), true, 302);
        exit;
    }
}
$page = preg_match('#^/(?:(?:en|de)/)?(?:s|l)/?$#', $path) === 1
    || (preg_match('#^/(?:(?:en|de)/)?cad/?$#', $path) === 1 && !is_file($root . rtrim($path, '/') . '/index.html'));
if (!$page) {
    return false;
}
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
echo '<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>MNCAD – sdílený odkaz (místní úložiště)</title></head><body style="font-family:sans-serif;max-width:40rem;margin:2rem auto;padding:0 1rem">',
    '<h1>MNCAD – sdílený odkaz</h1>',
    '<p>Místní zkušební úložiště (php -S). Obsah odkazu ověří <code>mncad run</code> příkazem <code>odkaz ověřit</code> – stažení a dešifrování z úložiště <code>/cad/share/</code>.</p>',
    '<p>Kód odkazu: <code id="k">—</code></p>',
    '<script>document.getElementById("k").textContent=location.hash.slice(1)||"—"</script>',
    '</body></html>';
