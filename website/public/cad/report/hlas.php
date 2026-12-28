<?php
/**
 * Mnástrojárna – vlastní chyby serverových skriptů webu (sdílení, aktualizace webu) → příjem hlášení CADu (HL28-03).
 * Syntaxe PHP 5.6. Vkládá se přes is_file + require; přímé otevření adresy nic neudělá.
 *
 * Posílá jen jméno skriptu, náš kód chyby a místo v našem skriptu: žádný obsah požadavku, adresu návštěvníka ani data odkazu.
 * Tentýž kód nejvýš jednou za 6 hodin. Co nešlo odeslat, čeká ve frontě a jde ven s dalším hlášením.
 * Mimo ostrý web se posílá jen na zkušební adresu MN_REPORT_TARGET – zkoušky ani cizí kopie ostrý příjem nezatíží.
 */
function mncad_hlas_target()
{
    $t = function_exists('getenv') ? getenv('MN_REPORT_TARGET') : false;
    if ($t) return $t;
    $h = isset($_SERVER['HTTP_HOST']) ? strtolower((string)$_SERVER['HTTP_HOST']) : '';
    return preg_match('/^(?:www\.)?mnastrojarna\.cz$/D', $h) ? 'https://qoquknfrhhahlmwznvff.supabase.co/rest/v1/rpc/cad_agent_submit_report' : '';
}
/** zařadí hlášení a po odeslání odpovědi zkusí frontu odeslat; nikdy nevyhodí výjimku a nezmění odpověď */
function mncad_hlas($service, $code, $detail = '')
{
    static $armed = false;
    if (mncad_hlas_target() === '' || !function_exists('openssl_random_pseudo_bytes')) return;
    $b = bin2hex(openssl_random_pseudo_bytes(16));
    $id = substr($b, 0, 8) . '-' . substr($b, 8, 4) . '-4' . substr($b, 13, 3) . '-a' . substr($b, 17, 3) . '-' . substr($b, 20, 12);
    $code = substr(preg_replace('/[^a-z0-9_.-]/i', '', (string)$code), 0, 50);
    $detail = substr(preg_replace(array('~(?:[A-Za-z]:)?[\\\\/][^\s:\'"]*[\\\\/]~', '/[\x00-\x1f]+/', '/[^\x20-\x7e]/'), array('', ' ', '?'), (string)$detail), 0, 300);
    $item = array('p_request_id' => $id, 'p_report' => array(
        'kind' => 'blocker', 'source' => 'http', 'version' => 'web-php 1', 'operation' => $service,
        'expected' => 'the server script answers', 'actual' => $code . ($detail === '' ? '' : ' - ' . $detail) . ' - PHP ' . PHP_VERSION, 'code' => 'server.' . $service . '.' . $code,
    ));
    $key = $service . '.' . $code;
    mncad_hlas_store(function ($j) use ($key, $item) {
        if (isset($j['seen'][$key]) && time() - $j['seen'][$key] < 21600) return null;
        $j['seen'][$key] = time();
        $j['wait'][] = $item;
        return array('seen' => array_slice($j['seen'], -100, null, true), 'wait' => array_slice($j['wait'], -50), 'next' => $j['next']);
    });
    if ($armed) return;
    $armed = true;
    register_shutdown_function('mncad_hlas_flush');
}
/** změní frontu pod zámkem (dočasná složka serveru, mimo web) */
function mncad_hlas_store($f)
{
    $h = @fopen(rtrim(sys_get_temp_dir(), '/\\') . '/mncad-hlas-' . substr(hash('sha256', __FILE__ . mncad_hlas_target()), 0, 20) . '.json', 'c+');
    if (!$h) return;
    if (@flock($h, LOCK_EX)) {
        $j = json_decode((string)stream_get_contents($h, 1048576), true);
        $n = call_user_func($f, array(
            'seen' => isset($j['seen']) && is_array($j['seen']) ? $j['seen'] : array(),
            'wait' => isset($j['wait']) && is_array($j['wait']) ? $j['wait'] : array(),
            'next' => isset($j['next']) ? (int)$j['next'] : 0,
        ));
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
/** odešle nejvýš 3 čekající hlášení; po nezdaru další pokus nejdřív za 5 minut */
function mncad_hlas_flush()
{
    $url = mncad_hlas_target();
    if ($url === '' || !function_exists('curl_init')) return;
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request(); // volající na hlášení nečeká
    for ($i = 0; $i < 3; $i++) {
        $item = null;
        mncad_hlas_store(function ($j) use (&$item) {
            if (!$j['wait'] || $j['next'] > time()) return null;
            $item = $j['wait'][0];
            $j['next'] = time() + 300;
            return $j;
        });
        if (!$item) return;
        $https = defined('CURLPROTO_HTTPS') ? CURLPROTO_HTTPS : 2;
        $c = curl_init($url);
        $opt = array(
            CURLOPT_POST => true, CURLOPT_POSTFIELDS => json_encode($item), CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 2, CURLOPT_TIMEOUT => 4, CURLOPT_USERAGENT => 'mncad-web-php/1',
            CURLOPT_PROTOCOLS => getenv('MN_REPORT_TARGET') ? ($https | 1) : $https, CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_HTTPHEADER => array('Content-Type: application/json', 'Accept: application/json', 'apikey: sb_publishable_l6RdTX8RH5Akf3q7EwreKA_E2_H3G8B', 'Expect:'),
        );
        $ca = dirname(dirname(__DIR__)) . '/nasazeni/cacert.pem';
        if (is_file($ca)) $opt[CURLOPT_CAINFO] = $ca;
        curl_setopt_array($c, $opt);
        curl_exec($c);
        $s = (int)curl_getinfo($c, CURLINFO_HTTP_CODE);
        curl_close($c);
        if ($s < 200 || $s >= 500 || $s === 429) return;
        $id = $item['p_request_id'];
        mncad_hlas_store(function ($j) use ($id) {
            $j['wait'] = array_values(array_filter($j['wait'], function ($x) use ($id) { return $x['p_request_id'] !== $id; }));
            $j['next'] = 0;
            return $j;
        });
    }
}
