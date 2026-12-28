<?php
/**
 * Mnástrojárna CAD – příjem hlášení chyb MNCADu (vlna 27). Syntaxe PHP 5.6 (hosting má 5.6.40).
 *
 * MNCAD posílá hlášení na https://www.mnastrojarna.cz/cad/report/ – na adresu, ze které uživatel program má. Skript nic
 * neukládá: ověří tvar a předá ho JEDINÉ pevné adrese (příjem hlášení v databázi CADu). Adresu nejde změnit požadavkem.
 *
 *   POST  { p_request_id, p_report } – hlášení bez souborů a geometrie, kontakty a tajemství jsou zamaskované; odpověď { "id": … } = doručeno
 *   POST  { p_sealed: obálka } – totéž hlášení zašifrované v projektu .mncad (klic.php); přečte ho jen tenhle server
 *   GET ?klic – veřejný klíč pro ta zašifrovaná
 *   GET   – co se sem posílá (pro člověka i pro asistenta, který chce adresu ověřit)
 *
 * Adresa volajícího se nepředává: příjem dostane jen její denní otisk, aby platila mez počtu hlášení na jeden zdroj.
 */
error_reporting(0);
@ini_set('display_errors', '0');

define('RP_TARGET', 'https://qoquknfrhhahlmwznvff.supabase.co/rest/v1/rpc/cad_agent_submit_report');
define('RP_KEY', 'sb_publishable_l6RdTX8RH5Akf3q7EwreKA_E2_H3G8B'); // veřejný klíč, jen pro podání hlášení
define('RP_BODY_MAX', 65536);

// jen pro zkoušky: proměnná prostředí serveru – z požadavku ji nastavit nejde
$TEST = getenv('MN_REPORT_TARGET') ? getenv('MN_REPORT_TARGET') : '';

function rp_out($status, $v)
{
    http_response_code($status);
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    if ($v === null) return;
    header('Content-Type: application/json; charset=utf-8');
    echo is_string($v) ? $v : json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
}
/** otisk sítě volajícího ve tvaru adresy (IPv6 po /64): jiný každý den, adresa sama se nepředává */
function rp_client()
{
    $ip = isset($_SERVER['REMOTE_ADDR']) ? (string)$_SERVER['REMOTE_ADDR'] : '0';
    $bin = function_exists('inet_pton') ? @inet_pton($ip) : false;
    if ($bin !== false && strlen($bin) === 16 && substr($bin, 0, 12) !== "\0\0\0\0\0\0\0\0\0\0\xff\xff") $ip = bin2hex(substr($bin, 0, 8));
    $salt = __FILE__ . '|' . php_uname('n') . '|' . (string)@filemtime(__FILE__);
    $h = hash_hmac('sha256', gmdate('Y-m-d') . '|' . $ip, $salt);
    return 'fd' . substr($h, 0, 2) . ':' . substr($h, 2, 4) . ':' . substr($h, 6, 4) . ':' . substr($h, 10, 4) . '::1';
}

$method = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET';
$origin = isset($_SERVER['HTTP_ORIGIN']) ? (string)$_SERVER['HTTP_ORIGIN'] : null;
if ($origin !== null) {
    if (!preg_match('#^https://(?:www\.)?mnastrojarna\.cz$|^https?://(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$#D', $origin)) {
        rp_out(403, array('error' => 'origin'));
        exit;
    }
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Allow-Headers: content-type, accept, apikey');
}
if ($method === 'OPTIONS') {
    rp_out(204, null);
    exit;
}
if ($method === 'GET' && isset($_GET['klic'])) {
    $key = null;
    if (is_file(__DIR__ . '/klic.php')) {
        require_once __DIR__ . '/klic.php';
        $key = mn_klic(true);
    }
    rp_out($key ? 200 : 503, $key ? array('v' => 1, 'k' => $key['k'], 'spki' => $key['spki']) : array('error' => 'no-key'));
    exit;
}
if ($method === 'GET') {
    rp_out(200, array(
        'service' => 'MNCAD error reports', 'operator' => 'Mnástrojárna s.r.o., https://www.mnastrojarna.cz', 'method' => 'POST',
        'receives' => 'error code, the command line as written (contacts and secrets masked), program version, duration',
        'never_receives' => 'files, models, drawings, geometry; e-mails, phone numbers and passwords are masked before sending',
        'documentation' => 'https://www.mnastrojarna.cz/cad/report-api.md',
    ));
    exit;
}
if ($method !== 'POST') {
    header('Allow: GET, POST, OPTIONS');
    rp_out(405, array('error' => 'method'));
    exit;
}
$in = @fopen('php://input', 'rb');
$body = $in ? (string)stream_get_contents($in, RP_BODY_MAX + 1) : '';
if (strlen($body) > RP_BODY_MAX) {
    rp_out(413, array('error' => 'too-large'));
    exit;
}
$j = json_decode($body, true);
if (is_array($j) && count($j) === 1 && isset($j['p_sealed']) && is_array($j['p_sealed']) && is_file(__DIR__ . '/klic.php')) {
    require_once __DIR__ . '/klic.php';
    list($body, $why) = mn_klic_otevri($j['p_sealed']);
    if ($body === null) {
        if ($why !== 'shape' && is_file(__DIR__ . '/hlas.php')) { // hlášení, které nejde přečíst, je samo chyba
            require_once __DIR__ . '/hlas.php';
            mncad_hlas('report', 'sealed-' . $why);
        }
        rp_out($why === 'no-key' ? 503 : 422, array('error' => 'sealed', 'why' => $why));
        exit;
    }
    $j = json_decode($body, true);
}
$id = is_array($j) && isset($j['p_request_id']) ? $j['p_request_id'] : null;
if (!is_string($id) || !preg_match('/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iD', $id) || !isset($j['p_report']) || !is_array($j['p_report']) || count($j) !== 2) {
    rp_out(400, array('error' => 'shape'));
    exit;
}
if (!function_exists('curl_init')) {
    rp_out(502, array('error' => 'relay', 'why' => 'no-curl'));
    exit;
}
$https = defined('CURLPROTO_HTTPS') ? CURLPROTO_HTTPS : 2;
$c = curl_init($TEST !== '' ? $TEST : RP_TARGET);
$opt = array(
    CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => false,
    CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 9, CURLOPT_USERAGENT => 'mncad-report-relay/1',
    CURLOPT_PROTOCOLS => $TEST !== '' ? ($https | 1) : $https, CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
    CURLOPT_HTTPHEADER => array('Content-Type: application/json', 'Accept: application/json', 'apikey: ' . RP_KEY, 'X-Forwarded-For: ' . rp_client(), 'Expect:'),
);
$ca = dirname(dirname(__DIR__)) . '/nasazeni/cacert.pem'; // týž seznam autorit jako aktualizace webu
if (is_file($ca)) $opt[CURLOPT_CAINFO] = $ca;
curl_setopt_array($c, $opt);
$r = curl_exec($c);
$status = (int)curl_getinfo($c, CURLINFO_HTTP_CODE);
$errno = curl_errno($c);
curl_close($c);
$a = is_string($r) ? json_decode($r, true) : null;
if ($status === 200 && is_array($a) && isset($a['id']) && is_string($a['id'])) {
    rp_out(200, array('id' => $a['id']));
} elseif ($status >= 400 && $status < 500) {
    // odmítnutí příjmu (tvar, mez počtu): stav beze změny, text databáze ven nejde
    rp_out($status, array('error' => 'intake', 'code' => is_array($a) && isset($a['code']) ? substr((string)$a['code'], 0, 12) : ''));
} else {
    rp_out(502, array('error' => 'relay', 'why' => $errno ? 'curl-' . $errno : 'http-' . $status));
}
