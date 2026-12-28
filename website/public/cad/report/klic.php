<?php
/**
 * Mnástrojárna CAD – klíč pro zašifrovaná hlášení v projektech (vlna 28, HL28-02). Syntaxe PHP 5.6. Přímé otevření nic neudělá.
 *
 * Neodeslaná hlášení jedou v souboru .mncad zašifrovaná: přečte je jen tenhle server. Pár klíčů si vyrobí sám při prvním
 * dotazu, soukromý klíč nikdy neopustí server a v repozitáři není. Leží mimo web; nejde-li to, vedle skriptu jako .php
 * soubor, který na dotaz neodpoví ničím. Aktualizace webu ho nemaže (není v seznamu vydaných souborů).
 * Obálka: { v:1, id, k: otisk klíče, e: RSA-OAEP(32 B AES + 32 B HMAC), i: IV, d: AES-256-CBC, m: HMAC-SHA256(i+d) }, vše base64.
 */
function mn_klic_soubor()
{
    $t = getenv('MN_REPORT_KEYDIR'); // jen zkoušky
    $root = @realpath(isset($_SERVER['DOCUMENT_ROOT']) && $_SERVER['DOCUMENT_ROOT'] !== '' ? $_SERVER['DOCUMENT_ROOT'] : dirname(dirname(__DIR__)));
    foreach ($t ? array($t) : array(dirname($root) . '/cad-report-klic', __DIR__ . '/data') as $d) {
        if (is_file($d . '/klic.php')) return $d . '/klic.php';
    }
    foreach ($t ? array($t) : array(dirname($root) . '/cad-report-klic', __DIR__ . '/data') as $d) {
        if ((@is_dir($d) || @mkdir($d, 0700)) && @is_writable($d)) return $d . '/klic.php';
    }
    return '';
}
/** soukromý klíč; `$make` = vyrobit, když ještě není. Zámek: dva první dotazy naráz nesmí vyrobit dva klíče */
function mn_klic($make)
{
    if (!function_exists('openssl_pkey_new') || !function_exists('hash_hmac')) return null;
    $f = mn_klic_soubor();
    if ($f === '' || (!$make && !is_file($f))) return null;
    $h = @fopen($f, 'c+');
    if (!$h) return null;
    @flock($h, LOCK_EX);
    $head = "<?php exit; ?>\n";
    $s = (string)stream_get_contents($h);
    if ($s === '' && $make) {
        $cfg = array('private_key_bits' => 3072, 'private_key_type' => OPENSSL_KEYTYPE_RSA);
        $pem = '';
        $k = @openssl_pkey_new($cfg);
        if ($k && @openssl_pkey_export($k, $pem) && $pem !== '') {
            $s = $head . $pem;
            if (fwrite($h, $s) !== strlen($s)) { ftruncate($h, 0); $s = ''; }
            fflush($h);
            @chmod($f, 0600);
        }
    }
    flock($h, LOCK_UN);
    fclose($h);
    $k = strpos($s, $head) === 0 ? @openssl_pkey_get_private(substr($s, strlen($head))) : false;
    if (!$k) return null;
    $d = openssl_pkey_get_details($k);
    $spki = preg_replace('/-----[^-]+-----|\s+/', '', $d['key']);
    return array('priv' => $k, 'spki' => $spki, 'k' => substr(hash('sha256', base64_decode($spki)), 0, 16));
}
/** rozbalí obálku na tělo { p_request_id, p_report }; jinak kód chyby */
function mn_klic_otevri($q)
{
    foreach (array('id', 'k', 'e', 'i', 'd', 'm') as $n) if (!isset($q[$n]) || !is_string($q[$n])) return array(null, 'shape');
    if (!isset($q['v']) || $q['v'] !== 1) return array(null, 'version');
    $key = mn_klic(false);
    if (!$key) return array(null, 'no-key');
    if ($q['k'] !== $key['k']) return array(null, 'other-key');
    $b = array();
    foreach (array('e', 'i', 'd', 'm') as $n) {
        $b[$n] = base64_decode($q[$n], true);
        if ($b[$n] === false) return array(null, 'shape');
    }
    $ks = '';
    $ok = @openssl_private_decrypt($b['e'], $ks, $key['priv'], OPENSSL_PKCS1_OAEP_PADDING);
    while (openssl_error_string()) {
    }
    if (!$ok || strlen($ks) !== 64 || strlen($b['i']) !== 16 || !hash_equals(hash_hmac('sha256', $b['i'] . $b['d'], substr($ks, 32), true), $b['m'])) return array(null, 'damaged');
    $s = openssl_decrypt($b['d'], 'aes-256-cbc', substr($ks, 0, 32), OPENSSL_RAW_DATA, $b['i']);
    $j = is_string($s) ? json_decode($s, true) : null;
    return is_array($j) && isset($j['p_request_id']) && $j['p_request_id'] === $q['id'] ? array($s, '') : array(null, 'damaged');
}
