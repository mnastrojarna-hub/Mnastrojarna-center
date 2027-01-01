<?php
/**
 * Mnástrojárna – předání vzdáleného MCP serveru MCADu (vlna 27, PL26-01). Syntaxe PHP 5.6 (hosting má 5.6.40).
 *
 * Adresa pro asistenty je https://www.mnastrojarna.cz/mcp; pravidlo v .htaccess ji vede sem. Skript nic nepočítá: požadavek
 * předá JEDINÉ pevné adrese (funkce mcad-mcp v Supabase projektu CADu) a vrátí odpověď. Adresu nejde změnit požadavkem,
 * předávají se jen vyjmenované hlavičky, nikdy cookies ani Authorization, a přesměrování se nesleduje.
 *
 *   POST        – zpráva MCP (JSON), odpověď JSON; server je bezstavový a proud SSE nepoužívá
 *   GET ?stav   – běží předání a server? (čte stránka MCAD pro AI asistenty)
 *   GET         – prohlížeč → stránka MCAD pro AI asistenty, klient MCP → 405 (proud ze serveru se nenabízí)
 *
 * Výpadek serveru: klient dostane srozumitelnou chybu JSON-RPC a do příjmu hlášení CADu jde jedno hlášení bez obsahu
 * požadavku (kód a stav HTTP); když neběží ani příjem, počká v souboru a odejde s dalším voláním.
 */
error_reporting(0);
@ini_set('display_errors', '0');
@set_time_limit(90);

define('MCP_TARGET', 'https://qoquknfrhhahlmwznvff.supabase.co/functions/v1/mcad-mcp');
define('MCP_REPORT', 'https://qoquknfrhhahlmwznvff.supabase.co/rest/v1/rpc/cad_agent_submit_report');
define('MCP_REPORT_KEY', 'sb_publishable_l6RdTX8RH5Akf3q7EwreKA_E2_H3G8B'); // veřejný klíč, jen pro podání hlášení
define('MCP_BODY_MAX', 524288);
define('MCP_REPLY_MAX', 8388608);
define('MCP_TIMEOUT', 60);
define('MCP_PER_MINUTE', 300); // z jedné sítě; cloudové služby asistentů volají mnoho lidí ze stejných adres

// jen pro zkoušky: proměnné prostředí serveru – z požadavku je nastavit nejde
$TEST = getenv('MN_MCP_TARGET') ? true : false;
$TARGET = $TEST ? getenv('MN_MCP_TARGET') : MCP_TARGET;
$REPORT = $TEST ? getenv('MN_MCP_REPORT') : MCP_REPORT;

function mcp_head($k)
{
    $n = 'HTTP_' . strtoupper(str_replace('-', '_', $k));
    if ($k === 'Content-Type') $n = isset($_SERVER['CONTENT_TYPE']) ? 'CONTENT_TYPE' : 'HTTP_CONTENT_TYPE';
    $v = isset($_SERVER[$n]) ? (string)$_SERVER[$n] : '';
    // jen tisknutelné ASCII a rozumná délka – žádné vložení další hlavičky
    return $v !== '' && strlen($v) <= 1024 && !preg_match('/[^\x20-\x7e]/', $v) ? $v : null;
}
/** weby, ze kterých smí volat přímo prohlížeč (stejný seznam jako server) */
function mcp_origin_ok($o)
{
    return (bool)preg_match('#^https://(?:(?:www\.)?mnastrojarna\.cz|(?:[a-z0-9-]+\.)?(?:claude\.ai|claude\.com|chatgpt\.com|openai\.com))$|^https?://(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$#D', $o);
}
function mcp_out($status, $body, $type = 'application/json')
{
    http_response_code($status);
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    if ($body !== null) {
        header('Content-Type: ' . $type);
        header('Content-Length: ' . strlen($body));
        echo $body;
    }
}
function mcp_json($v)
{
    return json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
}
function mcp_error($status, $code, $message, $id = null)
{
    mcp_out($status, mcp_json(array('jsonrpc' => '2.0', 'id' => $id, 'error' => array('code' => $code, 'message' => $message))));
}

/** složka pro počítadla a neodeslaná hlášení: mimo web, jinak chráněná vedle skriptu; '' = nejde zapisovat (běží se dál) */
function mcp_dir()
{
    static $dir = null;
    if ($dir !== null) return $dir;
    $env = getenv('MN_MCP_DATA');
    $root = isset($_SERVER['DOCUMENT_ROOT']) ? @realpath($_SERVER['DOCUMENT_ROOT']) : false;
    $try = $env ? array($env) : array($root ? dirname($root) . '/mcp-predani-data' : '', __DIR__ . '/data');
    foreach ($try as $d) {
        if ($d === '' || (!@is_dir($d) && !@mkdir($d, 0700)) || !@is_writable($d)) continue;
        if (!is_file($d . '/.htaccess')) @file_put_contents($d . '/.htaccess', "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n");
        return $dir = $d;
    }
    return $dir = '';
}
/** náhodná sůl otisků adres (sama adresa se nikam neukládá ani neposílá) */
function mcp_salt()
{
    $d = mcp_dir();
    if ($d === '') return MCP_REPORT_KEY . gmdate('Y-m-d');
    $s = @file_get_contents($d . '/sul.php');
    if (is_string($s) && strlen($s) > 40) return $s;
    $s = '<?php exit; //' . bin2hex(openssl_random_pseudo_bytes(24));
    $h = @fopen($d . '/sul.php', 'x');
    if ($h) {
        fwrite($h, $s);
        fclose($h);
        return $s;
    }
    $s = @file_get_contents($d . '/sul.php');
    return is_string($s) && $s !== '' ? $s : MCP_REPORT_KEY;
}
/** otisk sítě volajícího (IPv6 po /64) */
function mcp_source()
{
    $ip = isset($_SERVER['REMOTE_ADDR']) ? (string)$_SERVER['REMOTE_ADDR'] : '0';
    $bin = function_exists('inet_pton') ? @inet_pton($ip) : false;
    if ($bin !== false && strlen($bin) === 16 && substr($bin, 0, 12) !== "\0\0\0\0\0\0\0\0\0\0\xff\xff") $ip = bin2hex(substr($bin, 0, 8));
    return substr(hash('sha256', mcp_salt() . '|' . $ip), 0, 16);
}
/** změní soubor s JSON polem pod zámkem; $f dostane pole a vrátí nové (null = beze změny) */
function mcp_store($name, $f)
{
    $d = mcp_dir();
    if ($d === '') return;
    $h = @fopen($d . '/' . $name, 'c+');
    if (!$h) return;
    if (flock($h, LOCK_EX)) {
        $j = json_decode((string)stream_get_contents($h, 1048576), true);
        $n = call_user_func($f, is_array($j) ? $j : array());
        if ($n !== null) {
            rewind($h);
            ftruncate($h, 0);
            fwrite($h, json_encode($n));
            fflush($h);
        }
        flock($h, LOCK_UN);
    }
    fclose($h);
}
/** true = z této sítě je v této minutě volání příliš mnoho */
function mcp_limited($src)
{
    $over = false;
    $min = (int)floor(time() / 60);
    $max = getenv('MN_MCP_TARGET') && getenv('MN_MCP_LIMIT') ? (int)getenv('MN_MCP_LIMIT') : MCP_PER_MINUTE;
    mcp_store('limit.json', function ($j) use ($src, $min, $max, &$over) {
        if (!isset($j['m']) || $j['m'] !== $min || !isset($j['n']) || !is_array($j['n'])) $j = array('m' => $min, 'n' => array());
        $c = isset($j['n'][$src]) ? (int)$j['n'][$src] : 0;
        $over = $c >= $max;
        if ($over || count($j['n']) > 5000) return null;
        $j['n'][$src] = $c + 1;
        return $j;
    });
    return $over;
}

/** jedno volání pevné adresy; vrací array(stav, typ, tělo, chyba) */
function mcp_call($url, $method, $headers, $body, $timeout, $max)
{
    if (!function_exists('curl_init')) return array(0, '', '', 'no-curl');
    $c = curl_init($url);
    $https = defined('CURLPROTO_HTTPS') ? CURLPROTO_HTTPS : 2;
    $buf = '';
    $big = false;
    $opt = array(
        CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => $headers, CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_TIMEOUT => $timeout, CURLOPT_USERAGENT => 'mcad-mcp-relay/1',
        CURLOPT_PROTOCOLS => getenv('MN_MCP_TARGET') ? ($https | 1) : $https,
        CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2, CURLOPT_ENCODING => '',
        CURLOPT_WRITEFUNCTION => function ($x, $part) use (&$buf, &$big, $max) {
            if (strlen($buf) + strlen($part) > $max) {
                $big = true;
                return 0;
            }
            $buf .= $part;
            return strlen($part);
        },
    );
    if ($body !== null) $opt[CURLOPT_POSTFIELDS] = $body;
    $ca = dirname(__DIR__) . '/nasazeni/cacert.pem'; // týž seznam autorit jako aktualizace webu (sestavení)
    if (is_file($ca)) $opt[CURLOPT_CAINFO] = $ca;
    curl_setopt_array($c, $opt);
    $ok = curl_exec($c);
    $r = array((int)curl_getinfo($c, CURLINFO_HTTP_CODE), (string)curl_getinfo($c, CURLINFO_CONTENT_TYPE), $buf, $ok === false ? ($big ? 'too-big' : 'curl-' . curl_errno($c)) : '');
    curl_close($c);
    return $r;
}

/** hlášení výpadku: jedno na kód za 6 hodin, bez obsahu požadavku */
function mcp_note($code, $actual)
{
    $b = bin2hex(openssl_random_pseudo_bytes(16));
    $id = substr($b, 0, 8) . '-' . substr($b, 8, 4) . '-4' . substr($b, 13, 3) . '-a' . substr($b, 17, 3) . '-' . substr($b, 20, 12);
    $item = array('p_request_id' => $id, 'p_report' => array(
        'kind' => 'blocker', 'source' => 'http', 'version' => 'mcp-relay 1', 'operation' => 'POST /mcp',
        'expected' => 'server MCP odpoví', 'actual' => $actual, 'code' => 'mcp.relay.' . $code,
    ));
    mcp_store('hlaseni.json', function ($j) use ($code, $item) {
        $seen = isset($j['seen']) && is_array($j['seen']) ? $j['seen'] : array();
        $wait = isset($j['wait']) && is_array($j['wait']) ? $j['wait'] : array();
        if (isset($seen[$code]) && time() - $seen[$code] < 21600) return null;
        $seen[$code] = time();
        $wait[] = $item;
        return array('seen' => array_slice($seen, -50, null, true), 'wait' => array_slice($wait, -20), 'next' => isset($j['next']) ? $j['next'] : 0);
    });
}
/** odešle nejvýš jedno čekající hlášení; po nezdaru další pokus nejdřív za 5 minut */
function mcp_flush($url)
{
    if (!$url || mcp_dir() === '' || !is_file(mcp_dir() . '/hlaseni.json')) return;
    $item = null;
    mcp_store('hlaseni.json', function ($j) use (&$item) {
        if (empty($j['wait']) || (isset($j['next']) && $j['next'] > time())) return null;
        $item = $j['wait'][0];
        $j['next'] = time() + 300;
        return $j;
    });
    if (!$item) return;
    $r = mcp_call($url, 'POST', array('Content-Type: application/json', 'apikey: ' . MCP_REPORT_KEY, 'Expect:'), json_encode($item), 6, 65536);
    if ($r[3] !== '' || $r[0] >= 500 || $r[0] === 429 || $r[0] < 200) return;
    $id = $item['p_request_id'];
    mcp_store('hlaseni.json', function ($j) use ($id) {
        $j['wait'] = array_values(array_filter($j['wait'], function ($x) use ($id) { return $x['p_request_id'] !== $id; }));
        $j['next'] = 0;
        return $j;
    });
}
/** odpověď už je celá – klient nečeká na hlášení */
function mcp_finish($report)
{
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
    else {
        while (ob_get_level() > 0) @ob_end_flush();
        flush();
    }
    mcp_flush($report);
}

$method = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET';
$origin = isset($_SERVER['HTTP_ORIGIN']) ? (string)$_SERVER['HTTP_ORIGIN'] : null;
if ($origin !== null) {
    if (!mcp_origin_ok($origin)) {
        mcp_error(403, -32600, 'Origin not allowed');
        exit;
    }
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Allow-Headers: content-type, accept, mcp-protocol-version, mcp-method, mcp-name');
}
if ($method === 'OPTIONS') {
    mcp_out(204, null);
    exit;
}
if ($method === 'GET' && isset($_GET['stav'])) {
    $r = mcp_call($TARGET . '?stav', 'GET', array('Accept: application/json'), null, 10, 65536);
    $j = $r[3] === '' && $r[0] === 200 ? json_decode($r[2], true) : null;
    $ok = is_array($j) && !empty($j['ok']);
    mcp_out(200, mcp_json(array(
        'ok' => $ok, 'relay' => true, 'php' => PHP_VERSION, 'http' => $r[0], 'error' => $ok ? '' : ($r[3] !== '' ? $r[3] : 'http-' . $r[0]),
        'version' => $ok && isset($j['version']) ? (string)$j['version'] : null, 'tools' => $ok && isset($j['tools']) ? (int)$j['tools'] : 0,
    )));
    exit;
}
if ($method !== 'POST') {
    $accept = isset($_SERVER['HTTP_ACCEPT']) ? (string)$_SERVER['HTTP_ACCEPT'] : '';
    if ($method === 'GET' && strpos($accept, 'text/html') !== false && strpos($accept, 'text/event-stream') === false) {
        header('Location: /cad/asistenti/');
        mcp_out(302, null);
        exit;
    }
    header('Allow: POST, OPTIONS');
    mcp_error(405, -32600, 'Method not allowed: this MCP endpoint accepts only POST');
    exit;
}

if (isset($_SERVER['CONTENT_LENGTH']) && (int)$_SERVER['CONTENT_LENGTH'] > MCP_BODY_MAX) {
    mcp_error(413, -32600, 'Request body too large (max 512 KiB)');
    exit;
}
$src = mcp_source();
if (mcp_limited($src)) {
    header('Retry-After: 60');
    mcp_error(429, -32000, 'Too many requests, retry in 60 s');
    exit;
}
$in = @fopen('php://input', 'rb');
$body = $in ? stream_get_contents($in, MCP_BODY_MAX + 1) : '';
if ($in) fclose($in);
if (strlen($body) > MCP_BODY_MAX) {
    mcp_error(413, -32600, 'Request body too large (max 512 KiB)');
    exit;
}
$send = array('X-Mcad-Source: ' . $src, 'Expect:');
foreach (array('Content-Type', 'Accept', 'Accept-Language', 'MCP-Protocol-Version', 'Mcp-Method', 'Mcp-Name') as $k) {
    $v = mcp_head($k);
    if ($v !== null) $send[] = $k . ': ' . $v;
}
if ($origin !== null) $send[] = 'Origin: ' . $origin;
$r = mcp_call($TARGET, 'POST', $send, $body, MCP_TIMEOUT, MCP_REPLY_MAX);
// jméno serveru se nepřeložilo nebo spojení nevzniklo: požadavek nikam neodešel, jeden další pokus nic nezopakuje dvakrát
if ($r[0] === 0 && in_array($r[3], array('curl-5', 'curl-6', 'curl-7'), true)) {
    usleep(400000);
    $r = mcp_call($TARGET, 'POST', $send, $body, MCP_TIMEOUT, MCP_REPLY_MAX);
}

// odpověď serveru MCP je vždy JSON, nebo prázdná (202); cokoli jiného je chyba cesty (brána, údržba, nenasazená funkce)
$json = $r[2] !== '' ? json_decode($r[2], true) : null;
$mine = $r[3] === '' && (($r[2] === '' && $r[0] === 202) || (is_array($json) && (isset($json['jsonrpc']) || isset($json[0]['jsonrpc']))));
if ($mine) {
    mcp_out($r[0], $r[2] === '' ? null : $r[2]);
} else {
    $why = $r[3] !== '' ? $r[3] : 'http-' . $r[0];
    $req = json_decode($body, true);
    $id = is_array($req) && isset($req['id']) && (is_int($req['id']) || (is_string($req['id']) && strlen($req['id']) <= 200)) ? $req['id'] : null;
    header('Retry-After: 60');
    mcp_error(503, -32000, 'The MCAD MCP server is not available right now (' . $why . '). Retry in a minute, or use MCAD directly at https://www.mnastrojarna.cz/cad', $id);
    mcp_note($why, 'server MCP neodpověděl: ' . $why);
}
mcp_finish($REPORT);
