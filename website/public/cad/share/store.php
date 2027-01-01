<?php
/**
 * Mnástrojárna CAD – úložiště sdílených odkazů – LOGIKA (spouští ji jen zavaděč index.php vedle, sám o sobě vrátí 404) (krátký odkaz  https://mnastrojarna.cz/s#<KÓD>, starší …/cad#q=<id>.<klíč>).
 *
 * Prohlížeč dokument zašifruje (AES-GCM) klíčem, který se odvozuje z kódu JEN v odkazu za „#“ (ta část se na server
 * nikdy neposílá). Sem se nahrává jen neprůhledný šifrovaný blob – server ho nedokáže přečíst. U odkazu s kódem
 * prohlížeč z kódu pomalým výpočtem (PBKDF2, 1 200 000 iterací) odvodí i id, pod kterým blob uloží – server zná jen
 * id, z něhož kód ani klíč rychle zjistit nejde.
 *
 *   GET    ?ping                                  → {"ok":true,"v":4,"max_bytes":…,"chunk_bytes":…,"max_days":90,"perm":true,
 *                                                 "rights":true}
 *   POST   ?days=0..90&total=<bajtů>[&id=<id>]  (tělo = blob nebo jeho 1. část, Content-Type: application/octet-stream)
 *                                                 days=0 = trvalé uložení (bez vypršení; v = 3, "perm":true) – meta
 *                                                 exp = 0, perm = true; úklid ho nemaže, zneplatnit jde tokenem smazání
 *                                                 → 201 {"id","del","exp","size","done"}
 *                                                 id = 11 znaků base58 odvozených prohlížečem z kódu; 409 id_taken, když
 *                                                 už existuje NEBO kdykoli dřív existovalo (prohlížeč vylosuje nový kód).
 *                                                 Bez id ho přidělí server (10 znaků base62 – starší stránky
 *                                                 v mezipaměti, odkaz #q=); obě řady id se délkou liší a nepřekrývají se.
 *   POST   ?id=<id>&offset=<bajtů>     (další část; hlavička X-Delete-Token) → {"id","size","done"}
 *   GET    ?id=<id>                               → blob | 404 neexistuje | 410 vypršel (expired) nebo ho odesílatel
 *                                                 zneplatnil (revoked) | 403 dotaz z cizí stránky | 429 příliš mnoho
 *                                                 neúspěšných dotazů
 *   DELETE ?id=<id>                    (hlavička X-Delete-Token nebo ?del=) → {"ok":true}
 *   GET    ?origin=<id>                           → {"ok":true,"signed":false} | {"ok":true,"signed":true,"valid",
 *                                                 "origin","sha","at"[,"why"]} – podpis štítku původu (vlna 25, A10):
 *                                                 POST nového sdílení s hlavičkou X-MNCAD-Origin (strojový štítek) se
 *                                                 po dokončení podepíše HMAC-SHA256 (štítek + SHA-256 uložených bajtů);
 *                                                 klíč .origin-key vznikne v datové složce při prvním použití
 *   GET    ?rights=<id>                           → {"ok":true,"r":"<záznam>"} – co smí příjemce omezeného odkazu (SO28;
 *                                                 "" = nic nepovoleno) | 404 | 410 jako u stažení
 *   POST   ?rights=<id>                (hlavička X-Delete-Token, tělo = záznam „<pořadí>.<práva>.<podpis>“, octet-stream)
 *                                                 → {"ok":true} | 409 stale (starší pořadí, než je uložené). Záznam
 *                                                 podepisuje prohlížeč majitele; veřejný klíč je v zašifrovaném obsahu
 *                                                 odkazu, takže ho server ani příjemce nemůže napsat sám
 *
 * Data: přednostně MIMO webový kořen (o úroveň výš: <rodič DOCUMENT_ROOT>/cad-share-data), jinak složka „data“ vedle
 * tohoto skriptu chráněná .htaccess (Require all denied / Deny from all) + index.html. Soubory nikdy nejsou spustitelné
 * (.bin / .json). Vypršelá data se mažou průběžně při požadavcích (nejvýš jednou za 10 minut, omezená dávka).
 * Ochrana: limit velikosti, počet nových sdílení a objem dat za hodinu z jedné IP (IP se neukládá, jen její otisk se
 * solí), celková kvóta, jen POST/GET/DELETE, zápis jen ze stejného původu (Origin / Sec-Fetch-Site), žádné CORS.
 * Hádání odkazů: dotazy na neexistující id se počítají (120 za hodinu z jedné IP; u IPv6 z jedné sítě /64, protože
 * jedna přípojka má 2^64 adres); po překročení dostane tato IP na každý dotaz podle id odpověď 429 s Retry-After až do
 * konce hodiny. Nepočítají se úspěšná stažení, dotazy na vypršelé a zneplatněné odkazy a požadavky se správným tokenem
 * (zneplatnění a doplnění nahrávání projdou i po překročení limitu). Dotaz na id vložený do CIZÍ stránky (obrázek,
 * rámec, fetch – hlavička Sec-Fetch-Site) se odmítne 403 a nepočítá se, takže cizí web nemůže návštěvníkovi limit
 * vyčerpat.
 * Jednou použité id se už nikdy nepřidělí: po zneplatnění, vypršení i úklidu zůstane „náhrobek“ (složka dead/, řádek
 * s id), takže pod id odvozeným z kódu nejde po smazání nahrát jiný obsah – odkaz, který přestal platit, už nikdo
 * (ani ten, kdo ho zná) neoživí s jiným dokumentem.
 *
 * Funguje na PHP 5.6 až 8.x bez rozšíření (jen standardní funkce) i se zakázanými volitelnými funkcemi (viz náhrady níže).
 * Proto záměrně BEZ syntaxe PHP 7 (typy parametrů a návratových hodnot, ??, <=>, …) a bez funkcí PHP 7 (random_bytes jen
 * přes mn_random_bytes) – hlídá to test share-php56.test.ts (statická kontrola a php -l na PHP 5.6 v Dockeru).
 * Nastavení níže lze měnit.
 */
namespace Mn\Share;

// Spouští se jen přes zavaděč index.php (ten hlídá verzi PHP, zakázané funkce a fatální chyby vrací jako JSON).
if (!\defined('MN_SHARE_BOOT')) {
    \http_response_code(404);
    exit;
}

/*
 * Sdílené hostingy často zakazují jednotlivé funkce (disable_functions). V PHP 8 pak volání zakázané funkce skončí
 * fatální chybou (dřív: prázdná odpověď 500 a „úložiště neodpovídá“). Skript je ve jmenném prostoru, takže volání bez
 * „\\“ hledá funkci nejdřív tady: pro každou VOLITELNOU funkci, která chybí, se níže definuje náhrada se stejným
 * významem (nebo bezpečné „neumím“). Funkce, bez kterých úložiště fungovat nemůže, hlídá zavaděč a řekne které.
 */
if (!\function_exists('ini_set')) { function ini_set($k, $v) { return false; } }
if (!\function_exists('ini_get')) { function ini_get($k) { return false; } }
if (!\function_exists('getenv')) { function getenv($k = null) { return false; } }
if (!\function_exists('realpath')) { function realpath($p) { return false; } }
if (!\function_exists('flock')) { function flock($h, $op, &$wb = null) { return true; } }
if (!\function_exists('header_remove')) { function header_remove($n = null) {} }
if (!\function_exists('inet_ntop')) { function inet_ntop($b) { return false; } }
if (!\function_exists('microtime')) { function microtime($asFloat = false) { return $asFloat ? (float)\time() : '0 ' . \time(); } }
if (!\function_exists('touch')) { function touch($f, $t = null, $a = null) { return @\file_put_contents($f, '') !== false; } }
if (!\function_exists('filemtime')) { function filemtime($f) { return false; } }
if (!\function_exists('clearstatcache')) { function clearstatcache($c = false, $f = '') {} }
if (!\function_exists('opendir')) { function opendir($d, $c = null) { return false; } }
if (!\function_exists('readdir')) { function readdir($h = null) { return false; } }
if (!\function_exists('closedir')) { function closedir($h = null) {} }
if (!\function_exists('fflush')) { function fflush($h) { return true; } }
if (!\function_exists('ftruncate')) { function ftruncate($h, $size) { return false; } }
if (!\function_exists('is_writable')) { function is_writable($f) { return true; } }
if (!\function_exists('fstat')) {
    function fstat($h)
    {
        $pos = @\ftell($h);
        @\fseek($h, 0, \SEEK_END);
        $size = @\ftell($h);
        @\fseek($h, (int)$pos);
        return $size === false ? false : ['size' => (int)$size];
    }
}
if (!\function_exists('stream_get_contents')) {
    function stream_get_contents($h, $max = null, $off = -1)
    {
        $s = '';
        while (!\feof($h)) {
            $b = \fread($h, 65536);
            if ($b === false || $b === '') break;
            $s .= $b;
        }
        return $s;
    }
}
if (!\function_exists('readfile')) {
    function readfile($f, $inc = false, $ctx = null)
    {
        $h = @\fopen($f, 'rb');
        if (!$h) return false;
        $n = 0;
        while (!\feof($h)) {
            $b = \fread($h, 65536);
            if ($b === false || $b === '') break;
            echo $b;
            $n += \strlen($b);
        }
        \fclose($h);
        return $n;
    }
}
if (!\function_exists('hash_equals')) {
    function hash_equals($a, $b)
    {
        $a = (string)$a;
        $b = (string)$b;
        if (\strlen($a) !== \strlen($b)) return false;
        $r = 0;
        for ($i = 0; $i < \strlen($a); $i++) $r |= \ord($a[$i]) ^ \ord($b[$i]);
        return $r === 0;
    }
}
if (!\function_exists('ctype_digit')) { function ctype_digit($s) { return \is_string($s) && (bool)\preg_match('/^[0-9]+$/D', $s); } }
if (!\function_exists('parse_url')) {
    function parse_url($u, $c = -1)
    {
        if (!\preg_match('~^([a-z][a-z0-9+.-]*)://([^/:?#]+)(?::([0-9]+))?~i', (string)$u, $m)) return false;
        $r = ['scheme' => $m[1], 'host' => $m[2]];
        if (isset($m[3]) && $m[3] !== '') $r['port'] = (int)$m[3];
        return $r;
    }
}
/**
 * Náhodné bajty z nejlepšího dostupného SILNÉHO zdroje: random_bytes (PHP 7+), openssl_random_pseudo_bytes jen se
 * zárukou kryptografické síly ($strong === true – cesta pro PHP 5.6), /dev/urandom. Vrátí [jméno zdroje, bajty];
 * bez silného zdroje ['weak', null]. Jméno zdroje ukáže ?diag (random).
 */
function mn_random_strong($n)
{
    if (\function_exists('random_bytes')) {
        try {
            $s = \random_bytes($n);
            if (\is_string($s) && \strlen($s) === $n) return ['random_bytes', $s];
        } catch (\Exception $e) {
            // PHP 7+: bez zdroje náhody výjimka – zkusit další zdroj
        }
    }
    if (\function_exists('openssl_random_pseudo_bytes')) {
        $strong = false;
        $s = @\openssl_random_pseudo_bytes($n, $strong);
        if ($strong === true && \is_string($s) && \strlen($s) === $n) return ['openssl', $s];
    }
    $h = @\fopen('/dev/urandom', 'rb');
    if ($h) {
        $s = '';
        while (\strlen($s) < $n) {
            $b = \fread($h, $n - \strlen($s));
            if ($b === false || $b === '') break;
            $s .= $b;
        }
        \fclose($h);
        if (\strlen($s) === $n) return ['urandom', $s];
    }
    return ['weak', null];
}
/**
 * Náhodné bajty. Tajné hodnoty ($secret – token zneplatnění, id přidělené serverem, sůl počítadel IP) jen ze silného
 * zdroje, jinak odpověď 503 random_unavailable – slabý mt_rand se pro ně nikdy nepoužije. Netajné hodnoty (jména
 * dočasných souborů) vezmou bez silného zdroje mt_rand.
 */
function mn_random_bytes($n, $secret = true)
{
    $r = mn_random_strong($n);
    if ($r[1] !== null) return $r[1];
    if ($secret) mn_fail(503, 'random_unavailable');
    $s = '';
    for ($i = 0; $i < $n; $i++) $s .= \chr(\mt_rand(0, 255));
    return $s;
}

@ini_set('display_errors', '0'); // varování nesmí rozbít binární odpověď
@ini_set('zlib.output_compression', '0'); // délka odpovědi = velikost obsahu (Content-Length)

// ───────── nastavení ─────────
const MN_MAX_BYTES = 200 * 1024 * 1024;  // největší sdílený (šifrovaný) dokument (env MN_SHARE_MAX_BYTES)
const MN_MAX_DAYS = 90;                  // nejdelší omezená platnost (days=0 = trvale, bez vypršení)
const MN_CHUNK_MAX = 8 * 1024 * 1024;    // největší část jednoho požadavku (menší, je-li post_max_size menší)
const MN_RATE_COUNT = 40;                // nových sdílení za hodinu z jedné IP
const MN_RATE_BYTES = 500 * 1024 * 1024; // nahraných bajtů za hodinu z jedné IP
const MN_RATE_WINDOW = 3600;
const MN_MISS_COUNT = 120;               // dotazů na neexistující id za hodinu z jedné IP (hádání odkazů)
const MN_QUOTA_BYTES = 3 * 1024 * 1024 * 1024; // celkem uložených dat
const MN_PARTIAL_TTL = 3600;             // nedokončené nahrávání se zahodí po hodině
const MN_GC_INTERVAL = 600;              // úklid nejvýš jednou za 10 minut
const MN_GC_BATCH = 3000;                // a nejvýš tolik souborů najednou
const MN_GC_RL_SECONDS = 1.5;            // úklid počítadel IP: nejdéle tolik sekund na jeden úklid
const MN_ID_LEN = 10;                    // délka id přiděleného serverem (base62, ~59,5 bitu)
const MN_CLIENT_ID_LEN = 11;             // délka id odvozeného prohlížečem z kódu (base58, ~64 bitů) – JINÁ než u id od
                                         // serveru, takže id starších odkazů (#q=) nejde přes ?id= nikdy založit znovu

const MN_B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/** nastavení z prostředí (jen pro testy / vlastní server; na sdíleném hostingu není nastaveno) */
function mn_env_int($name, $def)
{
    $v = getenv($name);
    return ($v !== false && $v !== '' && ctype_digit($v)) ? (int)$v : $def;
}
function mn_max_bytes() { return mn_env_int('MN_SHARE_MAX_BYTES', MN_MAX_BYTES); }
function mn_rate_count() { return mn_env_int('MN_SHARE_RATE', MN_RATE_COUNT); }
function mn_miss_count() { return mn_env_int('MN_SHARE_MISS', MN_MISS_COUNT); }
function mn_quota() { return mn_env_int('MN_SHARE_QUOTA', MN_QUOTA_BYTES); }
/** Vypršel záznam? Trvalé sdílení (days=0: perm, exp 0) nevyprší nikdy – zmizí jen zneplatněním tokenem smazání. */
function mn_expired($m, $now)
{
    if (!\is_array($m)) return true;
    if (!empty($m['perm'])) return false;
    return (int)(isset($m['exp']) ? $m['exp'] : 0) < $now;
}

// ───────── odpovědi ─────────
function mn_json($status, array $data, array $extra = [])
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    foreach ($extra as $h) header($h);
    echo json_encode($data, JSON_UNESCAPED_SLASHES);
    exit;
}
function mn_fail($status, $error, array $more = [], array $extra = [])
{
    if ($status >= 500 && \function_exists('mn_boot_report')) \mn_boot_report($error, ''); // porucha serveru, ne chyba volajícího
    mn_json($status, ['ok' => false, 'error' => $error] + $more, $extra);
}

// ───────── úložiště ─────────
function mn_protect($dir)
{
    $ht = $dir . '/.htaccess';
    if (!is_file($ht)) {
        @file_put_contents($ht, "# Mnástrojárna CAD – šifrovaná data sdílených odkazů: nikdy nezveřejňovat\n"
            . "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n"
            . "<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n"
            . "<IfModule mod_php.c>\n  php_flag engine off\n</IfModule>\n"
            . "<IfModule mod_php7.c>\n  php_flag engine off\n</IfModule>\n");
    }
    if (!is_file($dir . '/index.html')) @file_put_contents($dir . '/index.html', '');
    if (!is_file($dir . '/web.config')) {
        // IIS (pro jistotu): zakázat vše
        @file_put_contents($dir . '/web.config', "<?xml version=\"1.0\"?>\n<configuration><system.webServer><authorization><deny users=\"*\" /></authorization></system.webServer></configuration>\n");
    }
}

function mn_data_dir()
{
    static $dir = null;
    if ($dir !== null) return $dir;
    $env = getenv('MN_SHARE_DATA');
    $cands = [];
    if ($env !== false && $env !== '' && $env !== 'local') $cands[] = rtrim($env, '/');
    if ($env !== 'local') {
        $root = (string)(isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : '');
        $real = $root !== '' ? @realpath($root) : false;
        if ($real && dirname($real) !== $real) $cands[] = dirname($real) . '/cad-share-data';
    }
    $cands[] = __DIR__ . '/data';
    foreach ($cands as $c) {
        if (@is_dir($c)) {
            if (!@is_writable($c)) continue;
        } elseif (!@is_writable(dirname($c)) || !@mkdir($c, 0700)) {
            continue;
        }
        mn_protect($c);
        if (!@is_dir($c . '/rl')) @mkdir($c . '/rl', 0700);
        if (!@is_dir($c . '/dead')) @mkdir($c . '/dead', 0700);
        return $dir = $c;
    }
    mn_fail(503, 'storage_unavailable');
    return '';
}

function mn_valid_id($id)
{
    return (bool)preg_match('/^[0-9A-Za-z]{8,12}$/D', $id);
}
/** id odvozené prohlížečem z kódu odkazu: právě 11 znaků base58 (bez 0 O I l) */
function mn_valid_client_id($id)
{
    return (bool)preg_match('/^[1-9A-HJ-NP-Za-km-z]{' . MN_CLIENT_ID_LEN . '}$/D', $id);
}
/** $n znaků base62; $secret = tajná hodnota (token, id od serveru) – jen ze silného zdroje náhody (viz mn_random_bytes) */
function mn_rand62($n, $secret = true)
{
    $abc = MN_B62;
    $out = '';
    while (strlen($out) < $n) {
        $bytes = str_split(mn_random_bytes($n * 2, $secret));
        // PHP < 8: zakázaná funkce (disable_functions) jen varuje a vrátí null – bez této kontroly nekonečná smyčka
        if (!is_array($bytes)) mn_fail(500, 'php_functions_disabled', ['php' => \PHP_VERSION, 'missing' => ['str_split']]);
        foreach ($bytes as $ch) {
            $b = ord($ch);
            if ($b < 248) $out .= $abc[$b % 62]; // 248 = 4 × 62: bez zkreslení
            if (strlen($out) === $n) break;
        }
    }
    return $out;
}
function mn_paths($id)
{
    $d = mn_data_dir();
    return ['meta' => "$d/$id.json", 'bin' => "$d/$id.bin", 'part' => "$d/$id.part"];
}
function mn_read_meta($file)
{
    $s = @file_get_contents($file);
    if ($s === false) return null;
    $m = json_decode($s, true);
    return is_array($m) ? $m : null;
}
function mn_write_meta($file, array $m)
{
    $tmp = $file . '.' . mn_rand62(6, false) . '.tmp';
    if (@file_put_contents($tmp, json_encode($m)) === false) return false;
    return @rename($tmp, $file);
}
/**
 * Náhrobky: id, pod kterým už jednou byl hotový obsah, se nesmí přidělit znovu – jinak by ten, kdo zná odkaz (a tím
 * id i klíč), mohl po zneplatnění nebo vypršení nahrát pod stejný odkaz jiný dokument. Soubory dead/<první 2 znaky
 * id> (nejvýš pár tisíc souborů), v nich řádky „<id> <druh><čas>“: x = vypršel (čas = konec platnosti), r = zneplatněn
 * odesílatelem (čas smazání). Náhrobky se nemažou (asi 25 bajtů na sdílení). Nedokončené nahrávání náhrobek nemá –
 * odkaz k němu nikdy nevznikl.
 */
function mn_dead_file($id)
{
    return mn_data_dir() . '/dead/' . substr($id, 0, 2);
}
/** náhrobek id: ['k' => druh, 't' => čas] nebo null */
function mn_dead($id)
{
    $s = @file_get_contents(mn_dead_file($id));
    if ($s === false || $s === '') return null;
    $i = strpos("\n" . $s, "\n" . $id . ' ');
    if ($i === false) return null;
    $rest = substr($s, $i + strlen($id) + 1, 24);
    return ['k' => (string)substr($rest, 0, 1), 't' => (int)substr($rest, 1)];
}
function mn_bury($id, $kind, $t)
{
    if (mn_dead($id) !== null) return true;
    return @file_put_contents(mn_dead_file($id), $id . ' ' . $kind . $t . "\n", FILE_APPEND | LOCK_EX) !== false;
}
/**
 * Odstraní obsah; s $kind (x vypršel, r zneplatněn) id navíc pohřbí – tak se maže vše, co už bylo hotové. Náhrobek se
 * zapisuje PŘED odstraněním záznamu (zakládání ho kontroluje až po výhradním založení záznamu – souběh tak id nikdy
 * neuvolní); když náhrobek zapsat nejde (plný disk), záznam zůstane a id je dál obsazené. Bez $kind (nedokončené
 * nahrávání, ke kterému odkaz nikdy nevznikl) se id jen uvolní.
 */
function mn_remove($id, $kind = '', $t = 0)
{
    $p = mn_paths($id);
    @unlink($p['bin']);
    @unlink($p['part']);
    if ($kind === '' || mn_bury($id, $kind, $t > 0 ? $t : time())) @unlink($p['meta']);
}

// ───────── úklid vypršelých dat (líně, omezená dávka) ─────────
function mn_gc($force = false)
{
    $d = mn_data_dir();
    $stamp = "$d/.gc";
    $now = time();
    $last = @filemtime($stamp);
    if (!$force && $last !== false && $now - $last < MN_GC_INTERVAL) return;
    @touch($stamp);
    $h = @opendir($d);
    if (!$h) return;
    $seen = 0;
    $usage = 0;
    $complete = true;
    while (($f = readdir($h)) !== false) {
        if ($seen >= MN_GC_BATCH) {
            $complete = false;
            break;
        }
        if (substr($f, -5) === '.json') {
            $seen++;
            $id = substr($f, 0, -5);
            if (!mn_valid_id($id)) continue;
            $m = mn_read_meta("$d/$f");
            // právě zakládaný záznam (soubor už existuje, obsah se teprve zapisuje) není poškozený – nechat být
            if (!$m && ($t = @filemtime("$d/$f")) !== false && $now - $t < 60) continue;
            $dead = !$m || mn_expired($m, $now) || (empty($m['done']) && (isset($m['created']) ? $m['created'] : 0) + MN_PARTIAL_TTL < $now);
            // hotový obsah po vypršení → náhrobek „vypršel“; poškozený záznam s obsahem → „zneplatněn“; nedokončené bez náhrobku
            if ($dead) mn_remove($id, $m ? (!empty($m['done']) ? 'x' : '') : (is_file("$d/$id.bin") ? 'r' : ''), (int)(isset($m['exp']) ? $m['exp'] : 0));
            else $usage += (int)(isset($m['total']) ? $m['total'] : 0);
        } elseif (substr($f, -4) === '.tmp' && ($t = @filemtime("$d/$f")) !== false && $now - $t > 600) {
            @unlink("$d/$f");
        }
    }
    closedir($h);
    if ($complete) @file_put_contents("$d/.usage", (string)$usage);
    // počítadla IP po uplynutí okna: projde se celá složka (ne jen prvních pár tisíc souborů – střídáním adres by
    // jinak rostla bez omezení), nejdéle MN_GC_RL_SECONDS
    mn_live_gc($now); // živá relace: témata bez dotazu hodinu, vypršelé sloty
    $rl = @opendir("$d/rl");
    if ($rl) {
        $n = 0;
        $t0 = microtime(true);
        while (($f = readdir($rl)) !== false) {
            if ($f[0] === '.') continue;
            if ((++$n & 255) === 0 && microtime(true) - $t0 > MN_GC_RL_SECONDS) break;
            $t = @filemtime("$d/rl/$f");
            if ($t !== false && $now - $t > MN_RATE_WINDOW) @unlink("$d/rl/$f");
        }
        closedir($rl);
    }
}

// ───────── ochrana proti zneužití ─────────
function mn_secret()
{
    $f = mn_data_dir() . '/.secret';
    $s = @file_get_contents($f);
    if ($s === false || strlen($s) < 32) {
        $s = bin2hex(mn_random_bytes(32));
        @file_put_contents($f, $s);
    }
    return $s;
}
/**
 * Podpis štítku původu (vlna 25, A10): klíč HMAC vznikne na serveru při prvním použití (náhodných 32 bajtů – openssl,
 * mn_random_bytes) v datové složce chráněné .htaccess (mn_protect); v repozitáři ani v odpovědích nikdy není.
 */
function mn_origin_key()
{
    $f = mn_data_dir() . '/.origin-key';
    $s = @file_get_contents($f);
    if ($s === false || strlen($s) < 64) {
        $s = bin2hex(mn_random_bytes(32));
        $fh = @fopen($f, 'x');
        if ($fh) {
            fwrite($fh, $s);
            fclose($fh);
            @chmod($f, 0600);
        } else {
            // souběh dvou prvních nahrání: platí klíč, který se zapsal první
            $t = @file_get_contents($f);
            if ($t !== false && strlen($t) >= 64) $s = $t;
            else @file_put_contents($f, $s, LOCK_EX);
        }
    }
    return $s;
}
/** štítek z hlavičky X-MNCAD-Origin: jen strojový tvar `origin=… job=… journal=… …` v ASCII, nejvýš 600 znaků */
function mn_origin_header()
{
    $o = trim((string)(isset($_SERVER['HTTP_X_MNCAD_ORIGIN']) ? $_SERVER['HTTP_X_MNCAD_ORIGIN'] : ''));
    if ($o === '' || strlen($o) > 600) return '';
    if (!preg_match('/^origin=(native|imported|undetermined) job=\S+ journal=\S+ n=\d+ geo=\S+ dims=\S+ rev=\S+ imports=[\x21-\x7e]+$/D', $o)) return '';
    return $o;
}
/** podpis: id záznamu, štítek, SHA-256 uložených bajtů a čas podpisu */
function mn_origin_mac($id, $origin, $sha, $at)
{
    return hash_hmac('sha256', "mncad-origin-v1\n" . $id . "\n" . $origin . "\n" . $sha . "\n" . $at, mn_origin_key());
}
/** po dokončení nahrávání: podepíše štítek s otiskem uložených bajtů (záznam bez štítku zůstane beze změny) */
function mn_origin_seal(array $m, $id, $bin)
{
    if (empty($m['origin'])) return $m;
    $sha = hash_file('sha256', $bin);
    if ($sha === false) return $m;
    $at = time();
    $m['osha'] = $sha;
    $m['oat'] = $at;
    $m['osig'] = mn_origin_mac($id, (string)$m['origin'], $sha, $at);
    return $m;
}

/**
 * Klíč klienta pro počítadla: IPv4 celá adresa; IPv6 jen předpona /64 – jedna přípojka (domácí linka, VPS) má celou
 * síť /64, tedy 2^64 adres, a s limitem na adresu by žádný limit neměla. IPv4 zapsaná jako IPv6 (::ffff:a.b.c.d) se
 * počítá jako táž IPv4.
 */
function mn_client_net()
{
    $ip = (string)(isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '0');
    $bin = function_exists('inet_pton') ? @inet_pton($ip) : false;
    if ($bin === false || strlen($bin) !== 16) return $ip;
    if (substr($bin, 0, 12) === "\0\0\0\0\0\0\0\0\0\0\xff\xff") return (string)inet_ntop(substr($bin, 12));
    return bin2hex(substr($bin, 0, 8)) . '/64';
}
/** počet nových sdílení a bajtů z této IP v aktuálním okně; $add = započítat nahrání */
function mn_rate($addBytes, $newShare)
{
    $ip = mn_client_net();
    $f = mn_data_dir() . '/rl/' . substr(hash('sha256', mn_secret() . '|' . $ip), 0, 32);
    $fh = @fopen($f, 'c+');
    if (!$fh) return null; // bez počítadla raději nahrát než odmítnout
    flock($fh, LOCK_EX);
    $raw = stream_get_contents($fh);
    $st = json_decode($raw ?: '', true);
    $now = time();
    if (!is_array($st) || $now - (int)(isset($st['t']) ? $st['t'] : 0) > MN_RATE_WINDOW) $st = ['t' => $now, 'n' => 0, 'b' => 0];
    $err = null;
    if ($newShare && $st['n'] >= mn_rate_count()) $err = 'rate_limited';
    elseif ($st['b'] + $addBytes > MN_RATE_BYTES) $err = 'rate_limited';
    else {
        if ($newShare) $st['n']++;
        $st['b'] += $addBytes;
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, json_encode($st));
    }
    flock($fh, LOCK_UN);
    fclose($fh);
    if ($err) return (string)max(1, MN_RATE_WINDOW - ($now - (int)$st['t']));
    return null;
}
/**
 * Hádání odkazů: počítadlo dotazů na neexistující id z této IP (u IPv6 sítě /64) v aktuálním okně (soubor s otiskem
 * IP, IP se neukládá). $add = započítat další neúspěšný dotaz. Vrátí počet sekund do konce okna, je-li limit překročen
 * (→ 429), jinak null. Po překročení se odmítají VŠECHNA stažení podle id z této IP (jinak by 429 × 200 samo
 * prozradilo, které id existuje); úspěšné dotazy se nepočítají. Požadavek, který se prokáže správným tokenem (smazání,
 * další část nahrávání), limitem neprochází – kdo token má, nic nehádá.
 */
function mn_miss($add)
{
    $ip = mn_client_net();
    $f = mn_data_dir() . '/rl/' . substr(hash('sha256', mn_secret() . '|miss|' . $ip), 0, 32);
    $limit = mn_miss_count();
    $now = time();
    if (!$add) {
        $st = json_decode((string)@file_get_contents($f), true);
        if (!is_array($st) || $now - (int)(isset($st['t']) ? $st['t'] : 0) > MN_RATE_WINDOW) return null;
        return (int)(isset($st['m']) ? $st['m'] : 0) > $limit ? max(1, MN_RATE_WINDOW - ($now - (int)$st['t'])) : null;
    }
    $fh = @fopen($f, 'c+');
    if (!$fh) return null; // bez počítadla raději odpovědět než odmítnout
    flock($fh, LOCK_EX);
    $st = json_decode(stream_get_contents($fh) ?: '', true);
    if (!is_array($st) || $now - (int)(isset($st['t']) ? $st['t'] : 0) > MN_RATE_WINDOW) $st = ['t' => $now, 'm' => 0];
    $st['m'] = (int)(isset($st['m']) ? $st['m'] : 0) + 1;
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, json_encode($st));
    flock($fh, LOCK_UN);
    fclose($fh);
    return $st['m'] > $limit ? max(1, MN_RATE_WINDOW - ($now - (int)$st['t'])) : null;
}
/** odpověď 429 po překročení limitu neúspěšných dotazů */
function mn_miss_fail($retry)
{
    mn_fail(429, 'rate_limited', [], ['Retry-After: ' . $retry]);
}
/** neexistující (nebo cizí) id: započítat a odpovědět – 429 po překročení limitu, jinak daná chyba */
function mn_miss_reply($status, $error)
{
    if (($retry = mn_miss(true)) !== null) mn_miss_fail($retry);
    mn_fail($status, $error);
}
/** ?rights=<id>: přečte nebo (s tokenem smazání) přepíše podepsaný záznam práv; obsahu záznamu server nerozumí */
function mn_rights($method, $id)
{
    if (!mn_valid_id($id)) mn_fail(400, 'invalid_id');
    if (!mn_same_origin()) mn_fail(403, 'cross_origin');
    $p = mn_paths($id);
    $m = mn_read_meta($p['meta']);
    $tok = $method === 'POST' ? mn_token() : '';
    $own = $m && $tok !== '' && hash_equals((string)(isset($m['del']) ? $m['del'] : ''), hash('sha256', $tok));
    if (!$own && ($retry = mn_miss(false)) !== null) mn_miss_fail($retry);
    if (!$m || empty($m['done']) || !is_file($p['bin'])) {
        $dead = $m ? null : mn_dead($id);
        if ($dead) mn_fail(410, $dead['k'] === 'r' ? 'revoked' : 'expired');
        mn_miss_reply(404, 'not_found');
    }
    if (mn_expired($m, time())) mn_fail(410, 'expired');
    if ($method === 'GET') mn_json(200, ['ok' => true, 'r' => (string)(isset($m['rights']) ? $m['rights'] : '')]);
    if (!$own) mn_miss_reply(403, 'bad_token');
    $r = (string)@file_get_contents('php://input', false, null, 0, 200);
    if (!preg_match('/^(\d{13})\.\d{1,3}\.[A-Za-z0-9_-]{86}$/D', $r, $new)) mn_fail(400, 'invalid_rights');
    // dvě okna majitele: čtení, porovnání pořadí a zápis pod zámkem – pozdě doručená starší změna novější nepřepíše
    $lock = @fopen(mn_data_dir() . '/.rights-lock', 'c');
    if ($lock) flock($lock, LOCK_EX);
    $m = mn_read_meta($p['meta']);
    if (!$m) mn_fail(410, 'revoked');
    $old = explode('.', (string)(isset($m['rights']) ? $m['rights'] : '0'));
    if (strcmp(str_pad($old[0], 13, '0', STR_PAD_LEFT), $new[1]) > 0) mn_fail(409, 'stale');
    $m['rights'] = $r;
    $ok = mn_write_meta($p['meta'], $m);
    if ($lock) {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
    if (!$ok) mn_fail(503, 'storage_unavailable');
    clearstatcache(true, $p['bin']);
    if (!is_file($p['bin'])) {
        @unlink($p['meta']); // odkaz mezitím někdo zneplatnil – záznam se neoživí
        mn_fail(410, 'revoked');
    }
    mn_json(200, ['ok' => true]);
}
function mn_same_origin()
{
    $site = (isset($_SERVER['HTTP_SEC_FETCH_SITE']) ? $_SERVER['HTTP_SEC_FETCH_SITE'] : '');
    if ($site !== '' && $site !== 'same-origin' && $site !== 'none') return false;
    $origin = (isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '');
    if ($origin === '' || $origin === 'null') return $origin === '';
    $u = parse_url($origin);
    if (!$u || empty($u['host'])) return false;
    $host = strtolower($u['host'] . (isset($u['port']) ? ':' . $u['port'] : ''));
    $self = strtolower((string)(isset($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : ''));
    // výchozí porty se v Host neuvádějí
    $self = preg_replace('/:(80|443)$/', '', $self);
    $host = preg_replace('/:(80|443)$/', '', $host);
    return $self !== '' && hash_equals($self, $host);
}
function mn_post_max()
{
    $v = trim((string)ini_get('post_max_size'));
    if ($v === '' || $v === '0') return 0;
    $n = (int)$v;
    $u = strtolower(substr($v, -1));
    if ($u === 'g') $n *= 1024 ** 3;
    elseif ($u === 'm') $n *= 1024 ** 2;
    elseif ($u === 'k') $n *= 1024;
    return $n;
}
function mn_chunk_bytes()
{
    $c = mn_env_int('MN_SHARE_CHUNK', MN_CHUNK_MAX);
    $pm = mn_post_max();
    if ($pm > 0) $c = min($c, max(256 * 1024, $pm - 64 * 1024));
    return $c;
}
function mn_token()
{
    $t = (string)(isset($_SERVER['HTTP_X_DELETE_TOKEN']) ? $_SERVER['HTTP_X_DELETE_TOKEN'] : '');
    if ($t === '') $t = mn_str_param('del');
    return preg_match('/^[0-9A-Za-z]{16,64}$/D', $t) ? $t : '';
}
function mn_str_param($k)
{
    $v = (isset($_GET[$k]) ? $_GET[$k] : '');
    return is_string($v) ? $v : '';
}
function mn_int_param($k)
{
    $v = (isset($_GET[$k]) ? $_GET[$k] : null);
    if (!is_string($v) || !preg_match('/^\d{1,12}$/D', $v)) return null;
    return (int)$v;
}

/**
 * Připojí tělo požadavku k souboru. Pozice se ověří pod zámkem: soubor musí mít právě $offset bajtů.
 * Vrátí počet zapsaných bajtů, -1 při překročení $limit, -2 při nesouhlasné pozici.
 */
function mn_store_body($file, $limit, $offset)
{
    $in = fopen('php://input', 'rb');
    $out = @fopen($file, 'cb');
    if (!$in || !$out) mn_fail(503, 'storage_unavailable');
    flock($out, LOCK_EX);
    $st = fstat($out);
    if (!$st || (int)$st['size'] !== $offset) {
        flock($out, LOCK_UN);
        fclose($out);
        fclose($in);
        return -2;
    }
    fseek($out, 0, SEEK_END);
    $n = 0;
    $over = false;
    while (!feof($in)) {
        $buf = fread($in, 65536);
        if ($buf === false || $buf === '') {
            if ($buf === false) break;
            continue;
        }
        $n += strlen($buf);
        if ($n > $limit) {
            $over = true;
            break;
        }
        fwrite($out, $buf);
    }
    fflush($out);
    flock($out, LOCK_UN);
    fclose($out);
    fclose($in);
    return $over ? -1 : $n;
}

// ───────── živá relace: nouzový přenos a průběžné snímky (vlna 24, kolo 5 – K13) ─────────
/*
 * Nouzový režim „omezené spojení“ živého sdíleného odkazu (/l#KÓD), když služba Supabase Realtime nejde (firemní síť bez
 * WebSocketu, výpadek služby): prohlížeče se dotazují po ~1 s. Zprávy jsou šifrované už v prohlížeči (AES-GCM klíčem,
 * který je jen v odkazu) – server vidí jen náhodná témata a šifrový text, nic nečte ani neověřuje.
 *
 *   POST ?live=<téma>&k=<účastník>   tělo JSON {"c": kurzor|null, "s": [zprávy…], "tr": presence|null, "v": "sb"|"php", "bye": 1}
 *        → {"ok":true,"c":"<generace>.<bajt>","m":[zprávy ostatních od kurzoru…],"p":{účastník:{"m":presence,"v":…}},"more":bool,"gap":bool}
 *        jeden požadavek = odeslání dávky + presence (živý účastník) + příjem; bez kurzoru se začíná od konce (jako
 *        broadcast – pozdě příchozí dostane stav od ostatních, ne historii). Téma bez zpráv a presence se nezakládá.
 *   GET  ?live=slot&t=<téma>          → uložený šifrovaný blob (obálka pozvánky / průběžný snímek) | 404
 *   POST ?live=slot&t=<téma>&days=1..10   (hlavička X-Live-Token, tělo application/octet-stream) → {"ok":true,"size"}
 *        první zápis určí token (uloží se jen jeho otisk), další zápisy musí mít stejný – token zná jen ten, kdo smí
 *        zapisovat (zakladatel u obálky, upravující u snímku: odvozený z jejich klíče, nahlížející ho nemá)
 *        &only=1 = jen přepsat platný slot a jeho platnost neprodloužit; jinak 404 (výsledek skriptu vzdáleného MCP)
 *   POST ?live=slot&t=<téma>&del=1     (X-Live-Token) → smazání
 * Log zpráv tématu je soubor po řádcích (generace po 2 MB, drží se aktuální a předchozí), presence s časem posledního
 * dotazu (bez dotazu 12 s = odešel). Úklid: téma bez dotazu hodinu, sloty po vypršení (mn_gc). Ochrana: stejný původ,
 * objem dat z IP (mn_rate), počet nových témat z IP za hodinu, neexistující slot = neúspěšný dotaz (mn_miss).
 */
const MN_LIVE_LOG_MAX = 2097152;   // log zpráv tématu: po 2 MB nová generace (drží se aktuální + předchozí)
const MN_LIVE_MSG_MAX = 262144;    // jedna zpráva (část šifrového textu ≤ 96 kB base64 + obálka)
const MN_LIVE_POST_MAX = 1048576;  // jeden požadavek s dávkou zpráv
const MN_LIVE_READ_MAX = 1572864;  // nejvýš tolik bajtů zpráv v jedné odpovědi (zbytek v další, "more")
const MN_LIVE_PRES_TTL = 12;       // presence bez dotazu déle = účastník odešel
const MN_LIVE_IDLE = 3600;         // téma bez dotazu hodinu → úklid
const MN_LIVE_SLOT_DAYS = 10;      // nejdelší platnost slotu (platnost pozvánky)
const MN_LIVE_TOPICS = 400;        // nových témat / slotů za hodinu z jedné IP

function mn_live_dir()
{
    $d = mn_data_dir() . '/live';
    if (!@is_dir($d)) @mkdir($d, 0700);
    return $d;
}
function mn_live_topic_ok($t)
{
    return is_string($t) && (bool)preg_match('/^[a-z]-[A-Za-z0-9_-]{6,64}$/D', $t);
}
function mn_live_key_ok($k)
{
    return is_string($k) && (bool)preg_match('/^[A-Za-z0-9_-]{4,40}$/D', $k);
}
/** soubory tématu: otisk názvu (název se na disk nezapisuje) */
function mn_live_base($t)
{
    return mn_live_dir() . '/' . substr(hash('sha256', 'mn-live|' . $t), 0, 40);
}
/** nové téma / slot z této IP: počítadlo za hodinu; vrátí sekundy do konce okna po překročení, jinak null */
function mn_live_new_topic()
{
    $f = mn_data_dir() . '/rl/' . substr(hash('sha256', mn_secret() . '|live|' . mn_client_net()), 0, 32);
    $fh = @fopen($f, 'c+');
    if (!$fh) return null;
    flock($fh, LOCK_EX);
    $st = json_decode(stream_get_contents($fh) ?: '', true);
    $now = time();
    if (!is_array($st) || $now - (int)(isset($st['t']) ? $st['t'] : 0) > MN_RATE_WINDOW) $st = ['t' => $now, 'n' => 0];
    $over = (int)$st['n'] >= mn_env_int('MN_LIVE_TOPICS', MN_LIVE_TOPICS);
    if (!$over) {
        $st['n'] = (int)$st['n'] + 1;
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, json_encode($st));
    }
    flock($fh, LOCK_UN);
    fclose($fh);
    return $over ? max(1, MN_RATE_WINDOW - ($now - (int)$st['t'])) : null;
}
/** přečte řádky logu od pozice $off (bez zpráv účastníka $key); vrací [zprávy JSON, nová pozice, víc?] */
function mn_live_read($file, $off, $key, &$budget)
{
    $out = [];
    $h = @fopen($file, 'rb');
    if (!$h) return [$out, $off, false];
    $st = fstat($h);
    $size = $st ? (int)$st['size'] : 0;
    if ($off > $size) $off = $size;
    fseek($h, $off);
    $pos = $off;
    $more = false;
    while ($pos < $size) {
        $line = fgets($h);
        if ($line === false) break;
        $len = strlen($line);
        if (substr($line, -1) !== "\n") break; // nedopsaný řádek (nemělo by nastat – zápis je pod zámkem)
        if ($budget - $len < 0 && $out) {
            $more = true;
            break;
        }
        $pos += $len;
        $tab = strpos($line, "\t");
        if ($tab === false) continue;
        if (substr($line, 0, $tab) === $key) continue; // vlastní zprávy se nevracejí
        $budget -= $len;
        $out[] = rtrim(substr($line, $tab + 1), "\n");
    }
    fclose($h);
    return [$out, $pos, $more];
}
function mn_live_json_out($status, $raw)
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo $raw;
    exit;
}
/** jeden dotaz účastníka: odeslání dávky, presence, příjem zpráv ostatních od kurzoru */
function mn_live_room($topic)
{
    $key = mn_str_param('k');
    if (!mn_live_topic_ok($topic) || !mn_live_key_ok($key)) mn_fail(400, 'invalid_topic');
    $ct = strtolower(trim(explode(';', (string)(isset($_SERVER['CONTENT_TYPE']) ? $_SERVER['CONTENT_TYPE'] : ''))[0]));
    if ($ct !== 'application/json' && $ct !== 'text/plain') mn_fail(415, 'content_type');
    $raw = (string)file_get_contents('php://input', false, null, 0, MN_LIVE_POST_MAX + 1);
    if (strlen($raw) > MN_LIVE_POST_MAX) mn_fail(413, 'too_large');
    $req = json_decode($raw, true);
    if (!is_array($req)) mn_fail(400, 'invalid_json');
    if (($retry = mn_rate(strlen($raw), false)) !== null) mn_fail(429, 'rate_limited', [], ['Retry-After: ' . $retry]);
    $send = isset($req['s']) && is_array($req['s']) ? $req['s'] : [];
    $bye = !empty($req['bye']);
    $via = isset($req['v']) && $req['v'] === 'sb' ? 'sb' : 'php';
    $base = mn_live_base($topic);
    $now = time();
    $ttl = mn_env_int('MN_LIVE_PRES_TTL', MN_LIVE_PRES_TTL);
    $exists = is_file($base . '.st');
    if (!$exists && !$send && !isset($req['tr'])) {
        // téma bez zpráv a bez presence se nezakládá (dotaz na neexistující relaci nic nevytvoří)
        mn_live_json_out(200, '{"ok":true,"c":"1.0","m":[],"p":{},"more":false,"gap":false}');
    }
    if (!$exists && !$bye && ($retry = mn_live_new_topic()) !== null) mn_fail(429, 'rate_limited', [], ['Retry-After: ' . $retry]);
    $lock = @fopen($base . '.lock', 'c');
    if (!$lock) mn_fail(503, 'storage_unavailable');
    flock($lock, LOCK_EX);
    $st = $exists ? json_decode((string)@file_get_contents($base . '.st'), true) : null;
    if (!is_array($st)) $st = ['g' => 1, 'p' => []];
    $g = max(1, (int)$st['g']);
    $pres = isset($st['p']) && is_array($st['p']) ? $st['p'] : [];
    $dirty = !$exists;
    // presence: kdo se ptá, žije; bez dotazu MN_LIVE_PRES_TTL s = odešel
    foreach ($pres as $pk => $pv) {
        if (!is_array($pv) || (int)(isset($pv['t']) ? $pv['t'] : 0) < $now - $ttl) {
            unset($pres[$pk]);
            $dirty = true;
        }
    }
    if ($bye) {
        if (isset($pres[$key])) {
            unset($pres[$key]);
            $dirty = true;
        }
    } else {
        $old = isset($pres[$key]) ? $pres[$key] : null;
        $meta = array_key_exists('tr', $req) ? $req['tr'] : ($old ? $old['m'] : null);
        if ($meta !== null && (!is_array($meta) || strlen(json_encode($meta)) > 8192)) $meta = null;
        if (!$old || $old['m'] !== $meta || $old['v'] !== $via || (int)$old['t'] < $now - max(1, (int)($ttl / 4))) {
            $pres[$key] = ['m' => $meta, 'v' => $via, 't' => $now];
            $dirty = true;
        }
    }
    // zprávy na konec logu aktuální generace (po MN_LIVE_LOG_MAX nová generace, předchozí zůstane pro opožděné kurzory)
    $log = $base . '.' . $g . '.log';
    if ($send) {
        $buf = '';
        foreach ($send as $m) {
            if (!is_array($m)) continue;
            $j = json_encode($m, JSON_UNESCAPED_SLASHES);
            if ($j === false || strlen($j) > MN_LIVE_MSG_MAX) continue;
            $buf .= $key . "\t" . $j . "\n";
        }
        if ($buf !== '') {
            clearstatcache(true, $log);
            $size = is_file($log) ? (int)filesize($log) : 0;
            if ($size > 0 && $size + strlen($buf) > mn_env_int('MN_LIVE_LOG_MAX', MN_LIVE_LOG_MAX)) {
                @unlink($base . '.' . ($g - 1) . '.log');
                $g++;
                $log = $base . '.' . $g . '.log';
                $dirty = true;
            }
            if (@file_put_contents($log, $buf, FILE_APPEND) === false) {
                flock($lock, LOCK_UN);
                fclose($lock);
                mn_fail(503, 'storage_unavailable');
            }
        }
    }
    if ($dirty) {
        $st = ['g' => $g, 'p' => $pres];
        $tmp = $base . '.st.' . mn_rand62(6, false) . '.tmp';
        if (@file_put_contents($tmp, json_encode($st)) !== false) @rename($tmp, $base . '.st');
    }
    // příjem od kurzoru „<generace>.<bajt>“; bez kurzoru od konce (jen nové zprávy)
    clearstatcache(true, $log);
    $end = is_file($log) ? (int)filesize($log) : 0;
    $cur = isset($req['c']) && is_string($req['c']) && preg_match('/^(\d{1,9})\.(\d{1,12})$/D', $req['c'], $mm) ? [(int)$mm[1], (int)$mm[2]] : null;
    $msgs = [];
    $more = false;
    $gap = false;
    $budget = MN_LIVE_READ_MAX;
    $cg = $g;
    $pos = $end;
    if ($cur !== null) {
        if ($cur[0] === $g) {
            list($msgs, $pos, $more) = mn_live_read($log, $cur[1], $key, $budget);
        } elseif ($cur[0] === $g - 1) {
            list($msgs, $p1, $more) = mn_live_read($base . '.' . ($g - 1) . '.log', $cur[1], $key, $budget);
            if ($more) {
                $cg = $g - 1;
                $pos = $p1;
            } else {
                list($m2, $pos, $more) = mn_live_read($log, 0, $key, $budget);
                $msgs = array_merge($msgs, $m2);
            }
        } else {
            // kurzor z dávno odrotované generace (nebo z jiného běhu): mezera – relace si chybějící vyžádá sama
            $gap = true;
            list($msgs, $pos, $more) = mn_live_read($log, 0, $key, $budget);
        }
    }
    flock($lock, LOCK_UN);
    fclose($lock);
    $p = [];
    foreach ($pres as $pk => $pv) $p[$pk] = ['m' => $pv['m'], 'v' => $pv['v']];
    $pj = $p ? json_encode($p, JSON_UNESCAPED_SLASHES) : '{}';
    mn_live_json_out(200, '{"ok":true,"c":"' . $cg . '.' . $pos . '","m":[' . implode(',', $msgs) . '],"p":' . $pj . ',"more":' . ($more ? 'true' : 'false') . ',"gap":' . ($gap ? 'true' : 'false') . '}');
}
/** slot tématu: uložený šifrovaný blob (obálka pozvánky, průběžný snímek relace) */
function mn_live_slot($method)
{
    $topic = mn_str_param('t');
    if (!mn_live_topic_ok($topic)) mn_fail(400, 'invalid_topic');
    $base = mn_live_base($topic);
    $bin = $base . '.slot';
    $metaFile = $base . '.slotm';
    $now = time();
    if ($method === 'GET') {
        if (($retry = mn_miss(false)) !== null) mn_miss_fail($retry);
        $m = mn_read_meta($metaFile);
        if (!$m || !is_file($bin)) mn_miss_reply(404, 'not_found');
        if ((int)$m['exp'] < $now) {
            @unlink($bin);
            @unlink($metaFile);
            mn_miss_reply(404, 'not_found');
        }
        $size = filesize($bin);
        http_response_code(200);
        header('Content-Type: application/octet-stream');
        header('Content-Length: ' . $size);
        header('Cache-Control: no-store');
        header("Content-Security-Policy: default-src 'none'; sandbox");
        readfile($bin);
        exit;
    }
    $tok = (string)(isset($_SERVER['HTTP_X_LIVE_TOKEN']) ? $_SERVER['HTTP_X_LIVE_TOKEN'] : '');
    if (!preg_match('/^[0-9a-f]{64}$/D', $tok)) mn_fail(403, 'bad_token');
    $lock = @fopen($base . '.slotl', 'c');
    if (!$lock) mn_fail(503, 'storage_unavailable');
    flock($lock, LOCK_EX);
    $m = mn_read_meta($metaFile);
    if ($m && (int)$m['exp'] < $now) $m = null;
    if ($m && !hash_equals((string)$m['tok'], hash('sha256', $tok))) {
        flock($lock, LOCK_UN);
        fclose($lock);
        mn_fail(403, 'bad_token');
    }
    if (isset($_GET['del'])) {
        @unlink($bin);
        @unlink($metaFile);
        flock($lock, LOCK_UN);
        fclose($lock);
        mn_json(200, ['ok' => true]);
    }
    $only = isset($_GET['only']);
    if ($only && !$m) {
        flock($lock, LOCK_UN);
        fclose($lock);
        @unlink($base . '.slotl');
        mn_miss_reply(404, 'not_found');
    }
    $ct = strtolower(trim(explode(';', (string)(isset($_SERVER['CONTENT_TYPE']) ? $_SERVER['CONTENT_TYPE'] : ''))[0]));
    $days = mn_int_param('days');
    $len = isset($_SERVER['CONTENT_LENGTH']) && ctype_digit((string)$_SERVER['CONTENT_LENGTH']) ? (int)$_SERVER['CONTENT_LENGTH'] : -1;
    $max = min(mn_max_bytes(), mn_chunk_bytes());
    $err = null;
    if ($ct !== 'application/octet-stream') $err = [415, 'content_type'];
    elseif ($days === null || $days < 1 || $days > MN_LIVE_SLOT_DAYS) $err = [400, 'invalid_days'];
    elseif ($len > $max) $err = [413, 'too_large'];
    elseif (($retry = mn_rate(max(0, $len), false)) !== null) $err = [429, 'rate_limited'];
    elseif (!$m && ($retry = mn_live_new_topic()) !== null) $err = [429, 'rate_limited'];
    if ($err) {
        flock($lock, LOCK_UN);
        fclose($lock);
        mn_fail($err[0], $err[1], $err[0] === 413 ? ['max_bytes' => $max] : []);
    }
    $tmp = $bin . '.' . mn_rand62(6, false) . '.tmp';
    $n = mn_store_body($tmp, $max, 0);
    if ($n <= 0) {
        @unlink($tmp);
        flock($lock, LOCK_UN);
        fclose($lock);
        mn_fail($n === 0 ? 400 : 413, $n === 0 ? 'empty_body' : 'too_large');
    }
    @rename($tmp, $bin);
    mn_write_meta($metaFile, ['exp' => $only ? (int)$m['exp'] : $now + $days * 86400, 'tok' => $m ? $m['tok'] : hash('sha256', $tok), 'size' => $n]);
    flock($lock, LOCK_UN);
    fclose($lock);
    mn_json(200, ['ok' => true, 'size' => $n]);
}
/** úklid živých témat (bez dotazu hodinu) a vypršelých slotů – volá mn_gc */
function mn_live_gc($now)
{
    $d = mn_data_dir() . '/live';
    $h = @opendir($d);
    if (!$h) return;
    $n = 0;
    $t0 = microtime(true);
    while (($f = readdir($h)) !== false) {
        if ($f[0] === '.') continue;
        if ((++$n & 255) === 0 && microtime(true) - $t0 > MN_GC_RL_SECONDS) break;
        $p = "$d/$f";
        if (substr($f, -6) === '.slotm') {
            $m = mn_read_meta($p);
            if (!$m || (int)$m['exp'] < $now) {
                @unlink(substr($p, 0, -1));
                @unlink($p);
                @unlink(substr($p, 0, -1) . 'l');
            }
            continue;
        }
        if (substr($f, -6) === '.slotl') continue;
        // slot bez záznamu o platnosti (přerušený zápis) by jinak zůstal navždy
        if (substr($f, -5) === '.slot' && is_file($p . 'm')) continue;
        $t = @filemtime($p);
        if ($t !== false && $now - $t > MN_LIVE_IDLE) @unlink($p);
    }
    closedir($h);
}
function mn_live_handle($method)
{
    mn_data_dir();
    // stránka CADu volá vždy ze stejného původu; cizí stránka nesmí zapisovat ani číst (ani počítat neúspěšné dotazy)
    if (!mn_same_origin()) mn_fail(403, 'cross_origin');
    mn_gc();
    $live = mn_str_param('live');
    if ($live === 'slot') {
        if ($method !== 'GET' && $method !== 'POST') mn_fail(405, 'method_not_allowed', [], ['Allow: GET, POST']);
        mn_live_slot($method);
    }
    if ($method !== 'POST') mn_fail(405, 'method_not_allowed', [], ['Allow: POST']);
    mn_live_room($live);
}

// ───────── požadavek ─────────
header_remove('X-Powered-By');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: no-referrer');
header('Vary: Origin');

$method = strtoupper((string)(isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET'));
$allow = ['Allow: GET, POST, DELETE'];

// živá relace (/l#KÓD): nouzový přenos a sloty snímků – vlastní větev (mn_live_handle výše)
if (isset($_GET['live'])) mn_live_handle($method);

if ($method === 'GET' && isset($_GET['diag'])) {
    // diagnostika pro správce webu: verze PHP, kam se ukládá, co hosting zakázal (bez cest a bez tajných údajů)
    $optional = ['ini_set', 'ini_get', 'getenv', 'realpath', 'flock', 'header_remove', 'inet_pton', 'inet_ntop', 'microtime', 'touch',
        'filemtime', 'clearstatcache', 'opendir', 'readdir', 'closedir', 'fflush', 'ftruncate', 'is_writable', 'fstat',
        'stream_get_contents', 'readfile', 'hash_equals', 'ctype_digit', 'parse_url'];
    // random_bytes je až od PHP 7.0 – na PHP 5.6 nechybí kvůli hostingu, náhodu tam dá openssl (viz random níže)
    if (\PHP_VERSION_ID >= 70000) $optional[] = 'random_bytes';
    $off = [];
    foreach ($optional as $f) {
        if (!\function_exists($f)) $off[] = $f;
    }
    $rnd = mn_random_strong(16);
    $d = mn_data_dir();
    $where = $d === __DIR__ . '/data' ? 'local' : (\strpos($d, '/cad-share-data') !== false ? 'outside' : 'env');
    $probe = $d . '/.diag-' . mn_rand62(6, false);
    $writable = @\file_put_contents($probe, 'x') === 1;
    @\unlink($probe);
    mn_json(200, [
        'ok' => $writable && $rnd[0] !== 'weak',
        'v' => 4,
        'php' => \PHP_VERSION,
        'sapi' => \PHP_SAPI,
        'storage' => $where,
        'writable' => $writable,
        // zdroj náhody pro tajné hodnoty: random_bytes | openssl | urandom; weak = žádný silný → nová sdílení odmítnuta (503)
        'random' => $rnd[0],
        'disabled' => $off,
        'post_max' => mn_post_max(),
    ]);
}

if ($method === 'GET' && isset($_GET['ping'])) {
    mn_data_dir();
    mn_gc();
    // v = 2: POST přijme id odvozené prohlížečem z kódu odkazu (?id=, 11 znaků base58)
    // v = 3: days=0 = trvalé uložení bez vypršení (perm)
    // v = 4: práva příjemce omezeného odkazu (?rights=)
    mn_json(200, ['ok' => true, 'v' => 4, 'max_bytes' => mn_max_bytes(), 'chunk_bytes' => mn_chunk_bytes(), 'max_days' => MN_MAX_DAYS, 'perm' => true, 'rights' => true]);
}

// ověření podpisu štítku původu (vlna 25, A10): platí jen s nezměněnými uloženými bajty a nezměněným štítkem
if ($method === 'GET' && isset($_GET['origin'])) {
    $id = mn_str_param('origin');
    if (!mn_valid_id($id)) mn_fail(400, 'invalid_id');
    if (!mn_same_origin()) mn_fail(403, 'cross_origin');
    if (($retry = mn_miss(false)) !== null) mn_miss_fail($retry);
    $p = mn_paths($id);
    $m = mn_read_meta($p['meta']);
    if (!$m || empty($m['done']) || !is_file($p['bin'])) mn_miss_reply(404, 'not_found');
    if (mn_expired($m, time())) mn_fail(410, 'expired');
    if (empty($m['origin']) || empty($m['osig'])) mn_json(200, ['ok' => true, 'signed' => false]);
    $sha = hash_file('sha256', $p['bin']);
    $why = '';
    if ($sha !== (string)$m['osha']) $why = 'content_changed';
    elseif (!hash_equals((string)$m['osig'], mn_origin_mac($id, (string)$m['origin'], (string)$sha, (int)$m['oat']))) $why = 'signature_invalid';
    $out = ['ok' => true, 'signed' => true, 'valid' => $why === '', 'origin' => (string)$m['origin'], 'sha' => (string)$sha, 'at' => (int)$m['oat']];
    if ($why !== '') $out['why'] = $why;
    mn_json(200, $out);
}

// práva příjemce omezeného odkazu (SO28): čte kdokoli s odkazem, mění jen majitel tokenu smazání
if (($method === 'GET' || $method === 'POST') && isset($_GET['rights'])) mn_rights($method, mn_str_param('rights'));

if ($method === 'GET') {
    $id = mn_str_param('id');
    if (!mn_valid_id($id)) mn_fail(400, 'invalid_id');
    // Stránka CADu stahuje obsah vždy ze stejného původu. Dotaz vložený do cizí stránky (<img>, rámec, fetch) se odmítne
    // a NEPOČÍTÁ – jinak by libovolný web mohl návštěvníkovi vyčerpat limit neúspěšných dotazů a odkazy by mu nešly otevřít.
    if (!mn_same_origin()) mn_fail(403, 'cross_origin');
    mn_gc();
    if (($retry = mn_miss(false)) !== null) mn_miss_fail($retry);
    $p = mn_paths($id);
    $m = mn_read_meta($p['meta']);
    if (!$m || empty($m['done']) || !is_file($p['bin'])) {
        // id, které už platit přestalo (náhrobek): příjemce má správný odkaz – řekne se mu proč a dotaz se nepočítá
        $dead = $m ? null : mn_dead($id);
        if ($dead && $dead['k'] === 'x') mn_fail(410, 'expired', ['exp' => $dead['t']]);
        if ($dead && $dead['k'] === 'r') mn_fail(410, 'revoked');
        mn_miss_reply(404, 'not_found');
    }
    $now = time();
    if (mn_expired($m, $now)) {
        mn_remove($id, 'x', (int)$m['exp']);
        mn_fail(410, 'expired', ['exp' => (int)$m['exp']]);
    }
    $size = filesize($p['bin']);
    http_response_code(200);
    header('Content-Type: application/octet-stream');
    header('Content-Length: ' . $size);
    header('Content-Disposition: attachment; filename="mncad-share.bin"');
    header('Cache-Control: private, max-age=' . (!empty($m['perm']) ? 3600 : max(0, min(3600, (int)$m['exp'] - $now))));
    header('X-Share-Expires: ' . (!empty($m['perm']) ? 0 : (int)$m['exp']));
    header("Content-Security-Policy: default-src 'none'; sandbox");
    // velký obsah (stovky MB) se posílá proudem po částech – žádná vyrovnávací paměť výstupu, žádný časový limit skriptu;
    // readfile soubor do paměti PHP nenačítá (memory_limit hostingu stačí i na 200 MB)
    if (\function_exists('ob_get_level')) {
        while (\ob_get_level() > 0) @\ob_end_clean();
    }
    if (\function_exists('set_time_limit')) @\set_time_limit(0);
    readfile($p['bin']);
    exit;
}

if ($method === 'POST') {
    if (!mn_same_origin()) mn_fail(403, 'cross_origin');
    $ct = strtolower(trim(explode(';', (string)(isset($_SERVER['CONTENT_TYPE']) ? $_SERVER['CONTENT_TYPE'] : ''))[0]));
    if ($ct !== 'application/octet-stream') mn_fail(415, 'content_type');
    $len = isset($_SERVER['CONTENT_LENGTH']) && ctype_digit((string)$_SERVER['CONTENT_LENGTH']) ? (int)$_SERVER['CONTENT_LENGTH'] : -1;
    $chunkMax = mn_chunk_bytes();
    if ($len > $chunkMax) mn_fail(413, 'chunk_too_large', ['chunk_bytes' => $chunkMax]);
    mn_gc();

    // nové sdílení s id od prohlížeče má vedle id i days / total (a nemá offset); samotné id = další část nahrávání
    $clientId = mn_str_param('id');
    $creating = $clientId === '' || (!isset($_GET['offset']) && (isset($_GET['days']) || isset($_GET['total'])));

    // další část rozpracovaného nahrávání
    if (!$creating) {
        $id = $clientId;
        if (!mn_valid_id($id)) mn_fail(400, 'invalid_id');
        $tok = mn_token();
        $offset = mn_int_param('offset');
        $p = mn_paths($id);
        $m = mn_read_meta($p['meta']);
        // poslední část už dorazila, jen se cestou ztratila odpověď: vlastníkovi se řekne, že je hotovo (opakovaný pokus není chyba)
        if ($m && !empty($m['done']) && $tok !== '' && hash_equals((string)(isset($m['del']) ? $m['del'] : ''), hash('sha256', $tok)) && is_file($p['bin']) && $offset !== null && $offset < (int)filesize($p['bin'])) {
            mn_json(200, ['id' => $id, 'size' => (int)filesize($p['bin']), 'done' => true]);
        }
        // správný token = vlastník nahrávání: pokračuje i tehdy, když je z jeho IP vyčerpaný limit neúspěšných dotazů
        if (!$m || !empty($m['done']) || $tok === '' || !hash_equals((string)(isset($m['del']) ? $m['del'] : ''), hash('sha256', $tok))) {
            if (($retry = mn_miss(false)) !== null) mn_miss_fail($retry);
            mn_miss_reply(!$m || !empty($m['done']) ? 404 : 403, !$m || !empty($m['done']) ? 'not_found' : 'bad_token');
        }
        if ((int)$m['created'] + MN_PARTIAL_TTL < time()) {
            mn_remove($id);
            mn_fail(410, 'expired');
        }
        clearstatcache(true, $p['part']);
        $have = is_file($p['part']) ? (int)filesize($p['part']) : 0;
        if ($offset === null || $offset !== $have) mn_fail(409, 'offset', ['size' => $have]);
        $total = (int)$m['total'];
        if ($len >= 0 && $have + $len > $total) mn_fail(413, 'too_large', ['max_bytes' => mn_max_bytes()]);
        if (($retry = mn_rate(max(0, $len), false)) !== null) mn_fail(429, 'rate_limited', [], ['Retry-After: ' . $retry]);
        $n = mn_store_body($p['part'], $total - $have, $have);
        if ($n === -2) {
            clearstatcache(true, $p['part']);
            mn_fail(409, 'offset', ['size' => (int)@filesize($p['part'])]);
        }
        if ($n < 0) {
            mn_remove($id);
            mn_fail(413, 'too_large', ['max_bytes' => mn_max_bytes()]);
        }
        clearstatcache(true, $p['part']);
        $size = filesize($p['part']);
        $done = $size === $total;
        if ($done) {
            @rename($p['part'], $p['bin']);
            $m['done'] = true;
            $m = mn_origin_seal($m, $id, $p['bin']);
            mn_write_meta($p['meta'], $m);
        }
        mn_json(200, ['id' => $id, 'size' => $size, 'done' => $done]);
    }

    // nové sdílení
    if ($clientId !== '' && !mn_valid_client_id($clientId)) mn_fail(400, 'invalid_id');
    $days = mn_int_param('days');
    $total = mn_int_param('total');
    if ($days === null || $days < 0 || $days > MN_MAX_DAYS) mn_fail(400, 'invalid_days', ['max_days' => MN_MAX_DAYS]);
    if ($total === null || $total < 1) mn_fail(400, 'invalid_total');
    if ($total > mn_max_bytes()) mn_fail(413, 'too_large', ['max_bytes' => mn_max_bytes()]);
    if ($len > $total) mn_fail(413, 'too_large', ['max_bytes' => mn_max_bytes()]);
    $d = mn_data_dir();
    $usage = (int)@file_get_contents("$d/.usage");
    if ($usage + $total > mn_quota()) {
        mn_gc(true);
        $usage = (int)@file_get_contents("$d/.usage");
        if ($usage + $total > mn_quota()) mn_fail(507, 'storage_full');
    }
    if (($retry = mn_rate(max(0, $len), true)) !== null) mn_fail(429, 'rate_limited', [], ['Retry-After: ' . $retry]);
    $tok = mn_rand62(24);
    $now = time();
    $m = ['v' => 1, 'exp' => $days === 0 ? 0 : $now + $days * 86400, 'del' => hash('sha256', $tok), 'total' => $total, 'created' => $now, 'done' => false];
    if ($days === 0) $m['perm'] = true; // trvale: bez vypršení, úklid ho nemaže
    $origin = mn_origin_header();
    if ($origin !== '') $m['origin'] = $origin;
    if ($clientId !== '') {
        // id od prohlížeče: záznam se založí výhradně (fopen „x“) – existující id se nikdy nepřepíše. Dotaz se počítá
        // do limitu nových sdílení (výše), takže se tudy nedá levně zjišťovat, která id existují.
        // Id, které už jednou existovalo (náhrobek po zneplatnění / vypršení), se nepřidělí nikdy – kdo zná odkaz, nesmí
        // pod něj nahrát jiný obsah.
        $id = $clientId;
        $p = mn_paths($id);
        if (mn_dead($id) !== null) mn_fail(409, 'id_taken');
        $fh = @fopen($p['meta'], 'x');
        if (!$fh) mn_fail(file_exists($p['meta']) ? 409 : 503, file_exists($p['meta']) ? 'id_taken' : 'storage_unavailable');
        $okMeta = fwrite($fh, json_encode($m)) !== false;
        fclose($fh);
        if (!$okMeta) {
            @unlink($p['meta']);
            mn_fail(503, 'storage_unavailable');
        }
        // souběh se smazáním téhož id: náhrobek se píše před odstraněním záznamu, takže je teď už vidět
        if (mn_dead($id) !== null) {
            @unlink($p['meta']);
            mn_fail(409, 'id_taken');
        }
    } else {
        do {
            $id = mn_rand62(MN_ID_LEN);
            $p = mn_paths($id);
        } while (file_exists($p['meta']) || mn_dead($id) !== null);
        if (!mn_write_meta($p['meta'], $m)) mn_fail(503, 'storage_unavailable');
    }
    $n = mn_store_body($p['part'], $total, 0);
    if ($n < 0) {
        mn_remove($id);
        mn_fail(413, 'too_large', ['max_bytes' => mn_max_bytes()]);
    }
    if ($n === 0) {
        mn_remove($id);
        mn_fail(400, 'empty_body');
    }
    clearstatcache(true, $p['part']);
    $size = filesize($p['part']);
    $done = $size === $total;
    if ($done) {
        @rename($p['part'], $p['bin']);
        $m['done'] = true;
        $m = mn_origin_seal($m, $id, $p['bin']);
        mn_write_meta($p['meta'], $m);
    }
    @file_put_contents("$d/.usage", (string)($usage + $total), LOCK_EX);
    mn_json(201, ['id' => $id, 'del' => $tok, 'exp' => $m['exp'], 'size' => $size, 'done' => $done]);
}

if ($method === 'DELETE') {
    if (!mn_same_origin()) mn_fail(403, 'cross_origin');
    $id = mn_str_param('id');
    if (!mn_valid_id($id)) mn_fail(400, 'invalid_id');
    $tok = mn_token();
    $p = mn_paths($id);
    $m = mn_read_meta($p['meta']);
    // správný token = odesílatel: odkaz zneplatní i tehdy, když je z jeho IP vyčerpaný limit neúspěšných dotazů
    if (!$m || $tok === '' || !hash_equals((string)(isset($m['del']) ? $m['del'] : ''), hash('sha256', $tok))) {
        if (($retry = mn_miss(false)) !== null) mn_miss_fail($retry);
        if (!$m && mn_dead($id) !== null) mn_fail(404, 'not_found'); // už smazáno dřív – nic se nehádá, nepočítá se
        mn_miss_reply($m ? 403 : 404, $m ? 'bad_token' : 'not_found');
    }
    mn_remove($id, 'r');
    mn_json(200, ['ok' => true]);
}

mn_fail(405, 'method_not_allowed', [], $allow);
