<?php
/**
 * Počítadlo skutečného používání MCADu (PO28). Syntaxe PHP 5.6 (hosting má 5.6.40).
 *
 *   POST {"kdo":"clovek"|"agent","cim":"prohlizec"|"cli"|"mcp"}  – někdo opravdu něco nakreslil (ne pouhá návštěva) → 204
 *   POST {"kdo":"navsteva","cim":"prohlizec"}                    – někdo otevřel stránku webu; počítá se zvlášť
 *   GET ?stav  s hlavičkou X-Klic                                 – součty pro majitele (JSON)
 *   GET                                                           – stránka přehledu; klíč je v adrese za „#“, na server jde jen hlavičkou
 *
 * Různí lidé a agenti se poznají otiskem adresy sítě a prohlížeče. Otisk má náhodnou sůl pro každý den, týden a měsíc
 * zvlášť; po skončení období se sůl i otisky smažou a zůstane jen počet. Adresa se neukládá, cookies se nepoužívají.
 */
error_reporting(0);
@ini_set('display_errors', '0');

define('PC_KEY', '582473c3cf51178bea454d4d9ca09c8e0111c80e6a505937cbe956e882c19bc6'); // SHA-256 tajného klíče přehledu
define('PC_MAX', 20000); // různých otisků na období: zaplavení nesmí zaplnit disk
define('PC_KEEP', 800); // dnů v souhrnu

function pc_out($status, $v)
{
    http_response_code($status);
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    if ($v === null) return;
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($v);
}
/** složka dat: mimo web, jinak vedle skriptu se zákazem čtení */
function pc_dir()
{
    $test = getenv('MN_POCITADLO_DATA'); // jen pro zkoušky
    $root = isset($_SERVER['DOCUMENT_ROOT']) ? rtrim((string)$_SERVER['DOCUMENT_ROOT'], '/') : '';
    $list = $test ? array($test) : array($root !== '' ? dirname($root) . '/cad-pocitadlo-data' : '', __DIR__ . '/data');
    foreach ($list as $d) {
        if ($d === '') continue;
        if (!@is_dir($d)) @mkdir($d, 0700, true);
        if (!@is_dir($d) || !@is_writable($d)) continue;
        if (!@is_file($d . '/.htaccess')) {
            @file_put_contents($d . '/.htaccess', "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n");
            @file_put_contents($d . '/index.html', '');
        }
        return $d;
    }
    return null;
}
function pc_periods($t)
{
    return array('d' => gmdate('Y-m-d', $t), 't' => gmdate('o-\WW', $t), 'm' => gmdate('Y-m', $t));
}
function pc_read($f)
{
    $j = @is_file($f) ? json_decode((string)@file_get_contents($f), true) : null;
    return is_array($j) ? $j : array();
}
function pc_write($f, $v)
{
    $tmp = $f . '.tmp';
    return @file_put_contents($tmp, json_encode($v)) !== false && @rename($tmp, $f);
}
function pc_count($p)
{
    $r = array('lide' => 0, 'agenti' => 0, 'navstevy' => 0, 'stranky' => isset($p['z']) ? (int)$p['z'] : 0, 'spusteni' => isset($p['n']) ? (int)$p['n'] : 0, 'cim' => array());
    foreach (isset($p['kdo']) ? $p['kdo'] : array() as $x) {
        if ($x[0] === 'n') {
            $r['navstevy']++;
            continue;
        }
        $r[$x[0] === 'c' ? 'lide' : 'agenti']++;
        $c = substr($x, 1);
        $r['cim'][$c] = (isset($r['cim'][$c]) ? $r['cim'][$c] : 0) + 1;
    }
    return $r;
}
/** skončená období: jen počty, sůl a otisky pryč */
function pc_fold(&$s, $now)
{
    $changed = false;
    foreach (array('d', 't', 'm') as $k) {
        if (!isset($s['ted'][$k]) || $s['ted'][$k]['id'] === $now[$k]) continue;
        $s['hotovo'][$k][$s['ted'][$k]['id']] = pc_count($s['ted'][$k]);
        if (count($s['hotovo'][$k]) > PC_KEEP) $s['hotovo'][$k] = array_slice($s['hotovo'][$k], -PC_KEEP, null, true);
        unset($s['ted'][$k]);
        $changed = true;
    }
    return $changed;
}
function pc_locked($dir, $fn)
{
    $h = @fopen($dir . '/zamek', 'c');
    if (!$h || !@flock($h, LOCK_EX)) {
        if ($h) fclose($h);
        return null;
    }
    $r = $fn();
    flock($h, LOCK_UN);
    fclose($h);
    return $r;
}
function pc_who($salt)
{
    $ip = isset($_SERVER['REMOTE_ADDR']) ? (string)$_SERVER['REMOTE_ADDR'] : '0';
    $bin = function_exists('inet_pton') ? @inet_pton($ip) : false;
    if ($bin !== false && strlen($bin) === 16 && substr($bin, 0, 12) !== "\0\0\0\0\0\0\0\0\0\0\xff\xff") $ip = bin2hex(substr($bin, 0, 8)); // IPv6: jedna přípojka = /64
    $ua = isset($_SERVER['HTTP_USER_AGENT']) ? substr((string)$_SERVER['HTTP_USER_AGENT'], 0, 300) : '';
    return substr(hash_hmac('sha256', $ip . '|' . $ua, $salt), 0, 20);
}

$method = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET';
if ($method === 'POST') {
    $origin = isset($_SERVER['HTTP_ORIGIN']) ? (string)$_SERVER['HTTP_ORIGIN'] : null;
    if ($origin !== null && !preg_match('#^https://(?:www\.)?mnastrojarna\.cz$|^http://(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$#D', $origin)) {
        pc_out(403, array('error' => 'origin'));
        exit;
    }
    $in = @fopen('php://input', 'rb');
    $j = json_decode($in ? (string)stream_get_contents($in, 513) : '', true);
    $who = is_array($j) && isset($j['kdo']) ? $j['kdo'] : null;
    $via = is_array($j) && isset($j['cim']) ? $j['cim'] : null;
    if (!is_array($j) || count($j) !== 2 || !in_array($who, array('clovek', 'agent', 'navsteva'), true) || ($who === 'navsteva' && $via !== 'prohlizec') || !in_array($via, array('prohlizec', 'cli', 'mcp'), true)) {
        pc_out(400, array('error' => 'shape'));
        exit;
    }
    $dir = pc_dir();
    $ok = $dir === null ? false : pc_locked($dir, function () use ($dir, $who, $via) {
        $f = $dir . '/pocty.json';
        $s = pc_read($f);
        if (!$s && @filesize($f) > 0) return false; // poškozený soubor nepřepisovat prázdným
        if (!isset($s['od'])) $s = array('od' => gmdate('Y-m-d'), 'ted' => array(), 'hotovo' => array('d' => array(), 't' => array(), 'm' => array()));
        $now = pc_periods(time());
        pc_fold($s, $now);
        foreach ($now as $k => $id) {
            if (!isset($s['ted'][$k])) $s['ted'][$k] = array('id' => $id, 'sul' => bin2hex(openssl_random_pseudo_bytes(16)), 'n' => 0, 'z' => 0, 'kdo' => array());
            $h = pc_who($s['ted'][$k]['sul'] . '|' . $who . $via);
            $s['ted'][$k][$who === 'navsteva' ? 'z' : 'n']++;
            // návštěvy nesmí vzít místo těm, kdo kreslí
            $max = $who === 'navsteva' ? (int)(PC_MAX * 0.75) : PC_MAX;
            if (count($s['ted'][$k]['kdo']) < $max) $s['ted'][$k]['kdo'][$h] = $who[0] . $via;
        }
        return pc_write($f, $s);
    });
    if (!$ok) {
        if (is_file(dirname(__DIR__) . '/report/hlas.php')) {
            require_once dirname(__DIR__) . '/report/hlas.php';
            mcad_hlas('pocitadlo', $dir === null ? 'no-dir' : 'write');
        }
        pc_out(503, array('error' => 'store'));
        exit;
    }
    pc_out(204, null);
    exit;
}
if ($method !== 'GET') {
    header('Allow: GET, POST');
    pc_out(405, array('error' => 'method'));
    exit;
}
if (isset($_GET['stav'])) {
    $key = isset($_SERVER['HTTP_X_KLIC']) ? (string)$_SERVER['HTTP_X_KLIC'] : '';
    if (!hash_equals(PC_KEY, hash('sha256', $key))) {
        usleep(300000);
        pc_out(403, array('error' => 'key'));
        exit;
    }
    $dir = pc_dir();
    $r = $dir === null ? null : pc_locked($dir, function () use ($dir) {
        $f = $dir . '/pocty.json';
        $s = pc_read($f);
        if (!$s && @filesize($f) > 0) return null;
        $now = pc_periods(time());
        if ($s && pc_fold($s, $now)) pc_write($f, $s);
        $out = array('od' => isset($s['od']) ? $s['od'] : null, 'dnes' => $now);
        foreach (array('d', 't', 'm') as $k) {
            $list = isset($s['hotovo'][$k]) ? $s['hotovo'][$k] : array();
            $list[$now[$k]] = pc_count(isset($s['ted'][$k]) ? $s['ted'][$k] : array());
            $out[$k] = $list;
        }
        return $out;
    });
    pc_out($r === null ? 503 : 200, $r === null ? array('error' => 'store') : $r);
    exit;
}
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
?><!doctype html>
<html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Kdo používá MCAD</title><link rel="stylesheet" href="prehled.css"></head>
<body><main><h1>Kdo používá MCAD</h1>
<p class="pod">Počítá se, kdo v MCADu opravdu něco udělal: nakreslil, převedl nebo exportoval. Kdo web jen otevřel, je zvlášť malým písmem.</p>
<p id="stav" role="status">Načítám…</p>
<div id="obsah" hidden>
<section class="karty" id="karty"></section>
<section><h2>Posledních 30 dnů</h2><p class="legenda"><i class="c"></i> lidé <i class="a"></i> agenti</p><div id="graf"></div></section>
<section><h2>Po měsících</h2><table id="mesice"></table></section>
<p class="pod">Počty jsou přibližné. Lidé v jedné firmě se stejným prohlížečem se můžou sečíst do jednoho, člověk na mobilu i počítači se počítá dvakrát. Agent bez internetu (například ChatGPT bez pluginu) se započítat nedá.</p>
<label class="ja"><input type="checkbox" id="ja"> Mě v tomhle prohlížeči nepočítat</label>
</div></main><script src="prehled.js"></script></body></html>
