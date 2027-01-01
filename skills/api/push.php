<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, max-age=0');
header('Access-Control-Allow-Origin: *');
header('X-Content-Type-Options: nosniff');

function respond(array $payload, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function clean_text(string $text, int $limit = 0): string
{
    $text = html_entity_decode(strip_tags($text), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $text = preg_replace('/\s+/u', ' ', $text) ?? $text;
    $text = trim($text);
    $text = preg_replace('/…\s*阅读更多\s*$/u', '', $text) ?? $text;
    $text = preg_replace('/\.\.\.\s*Read more\s*$/iu', '', $text) ?? $text;
    if ($limit > 0 && mb_strlen($text, 'UTF-8') > $limit) {
        $text = rtrim(mb_substr($text, 0, $limit, 'UTF-8'), " \t\n\r\0\x0B，。；、：,;:") . '…';
    }
    return $text;
}

function source_of(string $url): string
{
    $host = parse_url($url, PHP_URL_HOST);
    if (!$host) {
        return '网络资料';
    }
    return preg_replace('/^www\./i', '', $host) ?? $host;
}

function is_blocked_host(string $host): bool
{
    $host = strtolower(preg_replace('/^www\./i', '', $host) ?? $host);
    $blocked = [
        'bing.com', 'microsoft.com', 'youtube.com', 'youtu.be', 'bilibili.com', 'b23.tv',
        'v.qq.com', 'youku.com', 'iqiyi.com', 'ixigua.com', 'douyin.com', 'tiktok.com',
    ];
    foreach ($blocked as $name) {
        if ($host === $name || str_ends_with($host, '.' . $name)) {
            return true;
        }
    }
    return false;
}

function fetch_text(string $url, int $timeout = 10): ?string
{
    $headers = [
        'Accept: text/html,application/xhtml+xml,application/json;q=0.8,*/*;q=0.5',
        'Accept-Language: zh-CN,zh;q=0.9,en;q=0.8',
    ];
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        if ($ch === false) {
            return null;
        }
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS => 3,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_USERAGENT => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_ENCODING => '',
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
        ]);
        $data = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        if ($data === false || $status < 200 || $status >= 400) {
            return null;
        }
        return (string) $data;
    }

    $context = stream_context_create([
        'http' => [
            'timeout' => $timeout,
            'header' => "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64)\r\nAccept-Language: zh-CN,zh;q=0.9,en;q=0.8\r\n",
            'ignore_errors' => true,
        ],
    ]);
    $data = @file_get_contents($url, false, $context);
    return $data === false ? null : (string) $data;
}

function fetch_bing(string $query): array
{
    $url = 'https://cn.bing.com/search?q=' . rawurlencode($query) . '&setlang=zh-Hans&cc=CN';
    $html = fetch_text($url);
    if ($html === null || $html === '') {
        return [];
    }

    $previous = libxml_use_internal_errors(true);
    $dom = new DOMDocument();
    $loaded = @$dom->loadHTML('<?xml encoding="utf-8"?>' . $html, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
    libxml_clear_errors();
    libxml_use_internal_errors($previous);
    if (!$loaded) {
        return [];
    }

    $xpath = new DOMXPath($dom);
    $nodes = $xpath->query('//li[contains(concat(" ", normalize-space(@class), " "), " b_algo ")]');
    if ($nodes === false) {
        return [];
    }

    $results = [];
    $seen = [];
    foreach ($nodes as $node) {
        if (count($results) >= 10) {
            break;
        }
        $titleNode = $xpath->query('.//h2/a', $node)->item(0);
        if (!$titleNode) {
            $titleNode = $xpath->query('.//h2//a', $node)->item(0);
        }
        if (!$titleNode) {
            continue;
        }
        $href = trim($titleNode->getAttribute('href'));
        if (!preg_match('#^https?://#i', $href)) {
            continue;
        }
        $host = parse_url($href, PHP_URL_HOST);
        if (!$host || is_blocked_host($host)) {
            continue;
        }
        $title = clean_text($titleNode->textContent, 180);
        if ($title === '') {
            continue;
        }

        $snippetNode = $xpath->query('.//div[contains(@class,"b_caption")]//p', $node)->item(0);
        if (!$snippetNode) {
            $snippetNode = $xpath->query('.//p', $node)->item(0);
        }
        $preview = $snippetNode ? clean_text($snippetNode->textContent, 280) : '';
        if ($preview === '') {
            $preview = $title;
        }

        $key = strtolower($href);
        if (isset($seen[$key])) {
            continue;
        }
        $seen[$key] = true;
        $results[] = [
            'title' => $title,
            'url' => $href,
            'source' => source_of($href),
            'preview' => $preview,
            'kind' => '网页',
        ];
    }
    return $results;
}

function fetch_baike(string $keyword): ?array
{
    $url = 'https://baike.baidu.com/api/openapi/BaikeLemmaCardApi?scope=103&format=json&appid=379020&bk_key='
        . rawurlencode($keyword) . '&bk_length=600';
    $raw = fetch_text($url, 8);
    if ($raw === null) {
        return null;
    }
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        return null;
    }
    $title = clean_text((string) ($data['title'] ?? ''), 180);
    $abstract = clean_text((string) ($data['abstract'] ?? ''), 300);
    $link = trim((string) ($data['url'] ?? ''));
    if ($title === '' || $abstract === '' || !preg_match('#^https?://#i', $link)) {
        return null;
    }
    if (str_starts_with($link, 'http://')) {
        $link = 'https://' . substr($link, 7);
    }
    return [
        'title' => $title,
        'url' => $link,
        'source' => '百度百科',
        'preview' => $abstract,
        'kind' => '百科',
    ];
}

$item = trim((string) ($_GET['item'] ?? ''));
$group = trim((string) ($_GET['group'] ?? ''));
$item = clean_text($item, 120);
$group = clean_text($group, 80);

if ($item === '' || mb_strlen($item, 'UTF-8') > 120 || mb_strlen($group, 'UTF-8') > 80) {
    respond(['ok' => false, 'error' => 'invalid item'], 400);
}

$hasCjk = preg_match('/\p{Han}/u', $item) === 1;
$contextUsed = !$hasCjk && $group !== '';
$query = $contextUsed ? ($item . ' ' . $group) : $item;

$cacheDir = __DIR__ . '/cache';
if (!is_dir($cacheDir)) {
    @mkdir($cacheDir, 0775, true);
}
$cacheKey = sha1($query . '|' . ($hasCjk ? 'cjk' : 'latin'));
$cacheFile = $cacheDir . '/' . $cacheKey . '.json';
$ttl = 6 * 3600;
$what = 'bing';

if (is_file($cacheFile)) {
    $cachedRaw = @file_get_contents($cacheFile);
    $cached = $cachedRaw ? json_decode($cachedRaw, true) : null;
    if (is_array($cached) && isset($cached['ts'], $cached['items']) && time() - (int) $cached['ts'] < $ttl) {
        respond([
            'ok' => true,
            'cached' => true,
            'item' => $item,
            'group' => $group,
            'query' => $query,
            'source' => $cached['source'] ?? 'bing',
            'items' => $cached['items'],
        ]);
    }
}

$items = fetch_bing($query);

if (!$hasCjk && count($items) < 3) {
    $fallback = fetch_bing($item);
    $known = [];
    foreach ($items as $result) {
        $known[$result['url']] = true;
    }
    foreach ($fallback as $result) {
        if (!isset($known[$result['url']])) {
            $items[] = $result;
            $known[$result['url']] = true;
        }
        if (count($items) >= 3) {
            break;
        }
    }
}

if ($hasCjk && count($items) < 3) {
    $baike = fetch_baike($item);
    if ($baike) {
        $items[] = $baike;
        $what = 'bing+baike';
    }
}

// Keep a compact, stable response.
$items = array_slice($items, 0, 12);
$payload = [
    'ok' => true,
    'cached' => false,
    'item' => $item,
    'group' => $group,
    'query' => $query,
    'source' => $what,
    'items' => $items,
];

if (count($items) > 0 && is_dir($cacheDir) && is_writable($cacheDir)) {
    @file_put_contents(
        $cacheFile,
        json_encode(['ts' => time(), 'source' => $what, 'items' => $items], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        LOCK_EX
    );
}

respond($payload);
