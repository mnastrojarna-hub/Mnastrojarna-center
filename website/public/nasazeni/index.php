<?php
/**
 * Mnástrojárna – automatická aktualizace webu z GitHubu (PHP 5.6+).
 *
 * GitHub Action (.github/workflows/web-deploy.yml) sestaví web a vydá ho jako release: manifest.json + pack-NNN.bin.
 * Tento skript si poslední vydání stáhne přes HTTPS, ověří otisk SHA-256 každého souboru a soubory vymění. Zdroj je
 * napevno: jediný repozitář níže. Adresu proto může zavolat kdokoli – nejvýš spustí instalaci posledního vydání, nic
 * jiného sem dostat nejde. Hesla ani tokeny nejsou potřeba.
 *
 *   ?stav  – nainstalovaná verze a průběh (nic nemění)
 *   ?krok  – udělá nejvýš ~20 s práce a vrátí stav; volá se opakovaně, dokud state není "hotovo" nebo "aktualni"
 *   ?krok=auto – totéž z prohlížeče návštěvníka (src/components/web-update.tsx); nové vydání hledá nejvýš jednou za 10 minut
 *
 * Nikdy nemaže cizí soubory (data sdílených odkazů, soubory nahrané ručně): uklízí jen to, co sám nahrál a co už není
 * v posledních dvou vydáních. Navíc ve složkách, které vyrábí jen sestavení webu (uklid_starych), odstraní i zbytky starých
 * ručně nahraných verzí starší než 7 dní. Stránky (HTML) mění až po všech ostatních souborech.
 */
error_reporting(0);
@ini_set('display_errors', '0');
@set_time_limit(120);
@ignore_user_abort(true);

define('MN_DEPLOY_REPO', 'https://github.com/mnastrojarna-hub/mnastrojarna-center/releases');
define('MN_DEPLOY_BUDGET', 20);

$override = getenv('MN_DEPLOY_SOURCE'); // jen pro testy: proměnná prostředí serveru, z požadavku ji nastavit nejde
$SOURCE = $override ? rtrim($override, '/') : MN_DEPLOY_REPO;
$TEST = (bool)$override;
$T0 = microtime(true);

function out($status, $data)
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}
function fail($error, $detail = '')
{
    $f = dirname(__DIR__) . '/cad/report/hlas.php'; // porucha aktualizace webu se sama nahlásí
    if (@is_file($f)) {
        require_once $f;
        mcad_hlas('nasazeni', $error, $detail);
    }
    out(500, array('ok' => false, 'error' => $error, 'detail' => $detail));
}
function time_left()
{
    global $T0;
    return MN_DEPLOY_BUDGET - (microtime(true) - $T0);
}
function read_json($f)
{
    $s = @file_get_contents($f);
    $j = $s === false ? null : json_decode($s, true);
    return is_array($j) ? $j : null;
}
function write_json($f, $data)
{
    $tmp = $f . '.tmp';
    $s = json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    if ($s === false || @file_put_contents($tmp, $s) !== strlen($s) || !@rename($tmp, $f)) fail('state_write');
}

$root = @realpath(isset($_SERVER['DOCUMENT_ROOT']) && $_SERVER['DOCUMENT_ROOT'] !== '' ? $_SERVER['DOCUMENT_ROOT'] : dirname(__DIR__));
if (!$root || @realpath($root . '/nasazeni') !== @realpath(__DIR__)) $root = dirname(@realpath(__DIR__));

/** pracovní složka mimo web, nejde-li to, chráněná složka vedle skriptu */
function data_dir($root)
{
    foreach (array(dirname($root) . '/web-nasazeni-data', __DIR__ . '/data') as $d) {
        if (!@is_dir($d) && !@mkdir($d, 0700)) continue;
        if (!@is_writable($d)) continue;
        if (!is_file($d . '/.htaccess')) @file_put_contents($d . '/.htaccess', "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n");
        if (!@is_dir($d . '/blob')) @mkdir($d . '/blob', 0700);
        return $d;
    }
    fail('storage_unavailable');
    return '';
}
$D = data_dir($root);

/** stažení do souboru; vrací '' nebo text chyby */
function fetch($url, $dest, $max)
{
    global $TEST;
    $h = @fopen($dest, 'wb');
    if (!$h) return 'zápis';
    if (function_exists('curl_init')) {
        $c = curl_init($url);
        $https = defined('CURLPROTO_HTTPS') ? CURLPROTO_HTTPS : 2;
        $proto = $TEST ? ($https | 1) : $https;
        curl_setopt_array($c, array(
            CURLOPT_FILE => $h, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 5, CURLOPT_FAILONERROR => true,
            CURLOPT_CONNECTTIMEOUT => 15, CURLOPT_TIMEOUT => 90, CURLOPT_USERAGENT => 'web-nasazeni/1',
            CURLOPT_PROTOCOLS => $proto, CURLOPT_REDIR_PROTOCOLS => $proto,
            CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2, CURLOPT_NOPROGRESS => false,
            CURLOPT_PROGRESSFUNCTION => function ($x, $total, $now) use ($max) { return $now > $max ? 1 : 0; },
        ));
        if (is_file(__DIR__ . '/cacert.pem')) curl_setopt($c, CURLOPT_CAINFO, __DIR__ . '/cacert.pem');
        $ok = curl_exec($c);
        $err = $ok ? '' : ('curl ' . curl_errno($c) . ' ' . curl_error($c));
        curl_close($c);
        fclose($h);
        return $err;
    }
    $ssl = array('verify_peer' => true, 'verify_peer_name' => true);
    if (is_file(__DIR__ . '/cacert.pem')) $ssl['cafile'] = __DIR__ . '/cacert.pem';
    $r = @fopen($url, 'rb', false, stream_context_create(array('http' => array('timeout' => 60, 'user_agent' => 'web-nasazeni/1'), 'ssl' => $ssl)));
    if (!$r) { fclose($h); return 'stažení (bez curl)'; }
    $n = stream_copy_to_stream($r, $h, $max + 1);
    fclose($r);
    fclose($h);
    return $n === false || $n > $max ? 'velikost' : '';
}

/** cesta z manifestu smí mířit jen dovnitř webu a nikdy do dat úložišť */
function safe_path($p)
{
    if (!is_string($p) || $p === '' || strlen($p) > 400 || $p[0] === '/' || strpos($p, "\0") !== false || strpos($p, '\\') !== false || strpos($p, '//') !== false) return false;
    foreach (explode('/', $p) as $x) if ($x === '..' || $x === '.' || $x === '') return false;
    return !preg_match('#^(cad/share/data|cad/pocitadlo/data|nasazeni/data)(/|$)#i', $p);
}
function is_sha($h)
{
    return is_string($h) && preg_match('/^[0-9a-f]{64}$/D', $h);
}
function check_manifest($m)
{
    if (!is_array($m) || !isset($m['format'], $m['tag'], $m['version'], $m['files'], $m['packs']) || $m['format'] !== 1) return 'formát';
    if (!preg_match('/^web-[0-9A-Za-z.-]{1,60}$/D', (string)$m['tag']) || !preg_match('/^[0-9a-f]{40}$/D', (string)$m['version'])) return 'verze';
    if (count($m['files']) < 5 || count($m['files']) > 20000 || count($m['packs']) > 500) return 'počet souborů';
    foreach ($m['packs'] as $p) if (!preg_match('/^pack-[0-9]{3}\.bin$/D', $p['name']) || !is_int($p['size']) || !is_sha($p['sha256'])) return 'balík';
    $have = array();
    foreach ($m['files'] as $f) {
        if (!safe_path($f['p']) || !is_int($f['s']) || !is_sha($f['h']) || !is_int($f['o']) || !is_int($f['k']) || !isset($m['packs'][$f['k']])) return 'soubor ' . (is_string($f['p']) ? $f['p'] : '?');
        if ($f['s'] < 0 || $f['o'] < 0 || $f['o'] + $f['s'] > $m['packs'][$f['k']]['size']) return 'rozsah ' . $f['p'];
        $have[$f['p']] = 1;
    }
    foreach (array('index.html', '.htaccess', 'nasazeni/index.php') as $must) if (!isset($have[$must])) return 'chybí ' . $must;
    return '';
}
function brief($installed, $job)
{
    $r = array('ok' => true, 'installed' => $installed ? $installed['version'] : null, 'cli' => $installed && isset($installed['cli']) ? $installed['cli'] : null, 'installed_at' => $installed ? $installed['at'] : null);
    if ($job) $r += array('state' => $job['phase'], 'target' => $job['version'], 'done' => $job['i'], 'total' => $job['n']);
    return $r;
}

$installed = read_json($D . '/installed.json');
$job = read_json($D . '/job.json');
if (!isset($_GET['krok'])) {
    out(200, brief($installed, $job) + array('state' => 'klid', 'php' => PHP_VERSION, 'curl' => function_exists('curl_init'), 'ca' => is_file(__DIR__ . '/cacert.pem'), 'writable' => is_writable($root) && is_writable($root . '/index.html')));
}

$lock = @fopen($D . '/lock', 'c');
if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) out(200, array('ok' => true, 'state' => 'bezi'));
$installed = read_json($D . '/installed.json');
$job = read_json($D . '/job.json');

function clear_blobs($D)
{
    foreach ((array)@glob($D . '/blob/*') as $f) @unlink($f);
}
/**
 * Zbytky starých verzí webu: jen složky, jejichž obsah vyrábí výhradně sestavení (soubory s otiskem nebo číslem verze
 * v názvu). Jinde na webu se neznámé soubory nechávají – mohly být nahrané ručně. Odkazy (symlink) se nenásledují.
 */
function uklid_starych($root, $keep)
{
    $dirs = array('_next');
    foreach (array('cad/cli' => '/^\d+\.\d+\.\d+-[0-9a-f]{8}$/D', 'vendor' => '/^(occt|pdfjs|libredwg)-[0-9][0-9.]*$/D') as $d => $re) {
        foreach ((array)@scandir($root . '/' . $d) as $x) if (is_string($x) && preg_match($re, $x)) $dirs[] = $d . '/' . $x;
    }
    $n = 0;
    foreach ($dirs as $d) if (is_dir($root . '/' . $d) && !is_link($root . '/' . $d)) $n += uklid_slozky($root, $d, $keep, time() - 7 * 86400);
    return $n;
}
function uklid_slozky($root, $dir, $keep, $before)
{
    $n = 0;
    foreach ((array)@scandir($root . '/' . $dir) as $x) {
        if (!is_string($x) || $x === '.' || $x === '..') continue;
        $p = $dir . '/' . $x;
        $f = $root . '/' . $p;
        if (is_link($f)) continue;
        if (is_dir($f)) { $n += uklid_slozky($root, $p, $keep, $before); continue; }
        $t = @filemtime($f);
        if (!isset($keep[$p]) && $t !== false && $t < $before && @unlink($f)) $n++;
    }
    @rmdir($root . '/' . $dir); // odstraní se jen prázdná složka
    return $n;
}
/** přerušení úlohy: smaže rozdělaná data, web zůstává */
function abort_job($D, $error, $detail)
{
    @unlink($D . '/job.json');
    clear_blobs($D);
    @unlink($D . '/pack.tmp');
    fail($error, $detail);
}

if (!$job) {
    $last = (int)@file_get_contents($D . '/checked');
    $pauza = $_GET['krok'] === 'auto' ? 600 : ($TEST ? 0 : 15);
    if (time() - $last < $pauza) out(200, brief($installed, null) + array('state' => 'klid', 'wait' => $pauza));
    @file_put_contents($D . '/checked', (string)time());
    $e = fetch($SOURCE . '/latest/download/manifest.json', $D . '/manifest.new', 8 * 1048576);
    if ($e !== '') fail('manifest_download', $e);
    $m = read_json($D . '/manifest.new');
    $bad = check_manifest($m);
    if ($bad !== '') fail('manifest_invalid', $bad);
    if ($installed && $installed['version'] === $m['version'] && $installed['tag'] === $m['tag']) out(200, brief($installed, null) + array('state' => 'aktualni'));
    if (!@rename($D . '/manifest.new', $D . '/manifest.json')) fail('state_write');
    clear_blobs($D);
    $job = array('tag' => $m['tag'], 'version' => $m['version'], 'phase' => 'porovnani', 'i' => 0, 'n' => count($m['files']), 'need' => array());
    write_json($D . '/job.json', $job);
}
$m = read_json($D . '/manifest.json');
if (check_manifest($m) !== '' || $m['tag'] !== $job['tag']) abort_job($D, 'manifest_lost', '');
$files = $m['files'];

// 1) porovnání: které soubory na webu chybí nebo se liší
if ($job['phase'] === 'porovnani') {
    for (; $job['i'] < count($files) && time_left() > 0; $job['i']++) {
        $f = $files[$job['i']];
        $t = $root . '/' . $f['p'];
        if (!is_file($t) || filesize($t) !== $f['s'] || hash_file('sha256', $t) !== $f['h']) $job['need'][] = $job['i'];
    }
    if ($job['i'] >= count($files)) {
        $packs = array();
        foreach ($job['need'] as $i) $packs[$files[$i]['k']] = 1;
        ksort($packs);
        $job['packs'] = array_keys($packs);
        $job['phase'] = 'stahovani';
        $job['i'] = 0;
        $job['n'] = count($job['packs']);
    }
    write_json($D . '/job.json', $job);
}

// 2) stažení balíků a rozbalení ověřených souborů do pracovní složky (web se zatím nemění)
if ($job['phase'] === 'stahovani') {
    while ($job['i'] < count($job['packs']) && time_left() > 0) {
        $k = $job['packs'][$job['i']];
        $p = $m['packs'][$k];
        $tmp = $D . '/pack.tmp';
        $e = fetch($SOURCE . '/download/' . $m['tag'] . '/' . $p['name'], $tmp, $p['size']);
        if ($e !== '') fail('pack_download', $p['name'] . ': ' . $e); // úloha zůstává, příští krok to zkusí znovu
        if (filesize($tmp) !== $p['size'] || hash_file('sha256', $tmp) !== $p['sha256']) { @unlink($tmp); fail('pack_hash', $p['name']); }
        $in = fopen($tmp, 'rb');
        foreach ($job['need'] as $i) {
            $f = $files[$i];
            $b = $D . '/blob/' . $f['h'];
            if ($f['k'] !== $k || is_file($b)) continue;
            $o = fopen($b . '.tmp', 'wb');
            fseek($in, $f['o']);
            $n = $o && $f['s'] > 0 ? stream_copy_to_stream($in, $o, $f['s']) : 0;
            if (!$o || !fclose($o) || $n !== $f['s'] || hash_file('sha256', $b . '.tmp') !== $f['h'] || !rename($b . '.tmp', $b)) { fclose($in); abort_job($D, 'file_hash', $f['p']); }
        }
        fclose($in);
        @unlink($tmp);
        $job['i']++;
        write_json($D . '/job.json', $job);
    }
    if ($job['i'] >= count($job['packs'])) {
        // pořadí výměny: data a skripty → stránky → .htaccess → ukazatel verze CLI
        $rank = array();
        foreach ($job['need'] as $i) {
            $p = $files[$i]['p'];
            $rank[$i] = $p === 'cad/cli/latest.json' ? 3 : (basename($p) === '.htaccess' ? 2 : (preg_match('/\.(html|txt)$/', $p) ? 1 : 0));
        }
        asort($rank);
        $job['need'] = array_keys($rank);
        $job['phase'] = 'vymena';
        $job['i'] = 0;
        $job['n'] = count($job['need']);
        write_json($D . '/job.json', $job);
    }
}

// 3) výměna: každý soubor atomicky přes přejmenování
if ($job['phase'] === 'vymena') {
    for (; $job['i'] < count($job['need']) && time_left() > 0; $job['i']++) {
        $f = $files[$job['need'][$job['i']]];
        $t = $root . '/' . $f['p'];
        $b = $D . '/blob/' . $f['h'];
        if (is_file($t) && filesize($t) === $f['s'] && hash_file('sha256', $t) === $f['h']) continue;
        if (!is_file($b)) abort_job($D, 'blob_missing', $f['p']);
        if (!is_dir(dirname($t)) && !@mkdir(dirname($t), 0755, true)) { write_json($D . '/job.json', $job); fail('mkdir', $f['p']); }
        $n = $t . '.nova';
        if (!@copy($b, $n) || filesize($n) !== $f['s'] || !@chmod($n, 0644) || !@rename($n, $t)) { @unlink($n); write_json($D . '/job.json', $job); fail('write', $f['p']); }
        if (function_exists('opcache_invalidate') && substr($t, -4) === '.php') @opcache_invalidate($t, true);
    }
    write_json($D . '/job.json', $job);
    if ($job['i'] >= count($job['need'])) {
        // úklid: jen soubory z dřívějších vydání tohoto skriptu, které nejsou ani v tomto, ani v předchozím
        $paths = array();
        foreach ($files as $f) $paths[] = $f['p'];
        $prev = $installed && isset($installed['paths']) ? $installed['paths'] : array();
        $old = $installed && isset($installed['old']) ? $installed['old'] : array();
        $keep = array_flip($paths) + array_flip($prev);
        foreach ($old as $p) if (!isset($keep[$p]) && safe_path($p)) @unlink($root . '/' . $p);
        $removed = uklid_starych($root, $keep);
        write_json($D . '/installed.json', array('version' => $m['version'], 'tag' => $m['tag'], 'cli' => isset($m['cli']) ? $m['cli'] : null, 'at' => gmdate('c'), 'paths' => $paths, 'old' => array_values(array_diff($prev, $paths))));
        @unlink($D . '/job.json');
        clear_blobs($D);
        out(200, brief(read_json($D . '/installed.json'), null) + array('state' => 'hotovo', 'changed' => count($job['need']), 'removed' => $removed));
    }
}
out(200, brief($installed, $job));
