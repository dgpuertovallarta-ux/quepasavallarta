<?php
/**
 * Plugin Name: QPV Juegos
 * Description: Tienda de juegos instalables de Qué Pasa Vallarta, con cobro por Mercado Pago. Página /juegos/ y pestaña "Juegos" en el menú.
 * Version: 1.0.0
 * Author: Qué Pasa Vallarta
 */
if (!defined('ABSPATH')) exit;

/*
 * Cómo funciona
 * 1. /juegos/                  catálogo con botón "Comprar".
 * 2. /juegos/comprar/<juego>/  crea el cobro en Mercado Pago (Checkout Pro) y manda al cliente a pagar.
 * 3. /juegos/gracias/          Mercado Pago regresa aquí. Se consulta el pago a Mercado Pago; si está
 *                              aprobado y es de ese juego, se entrega el enlace personal para instalar.
 * 4. /juegos/<juego>/          el juego. Abre solo con la llave de una compra (cookie o ?k= en el enlace).
 *
 * Para agregar un juego: copia su carpeta a juegos/<nombre>/ (index.html, sw.js, íconos) y
 * agrégalo a qpv_juegos_catalogo(). El manifest.json lo genera este plugin.
 */

function qpv_juegos_catalogo(): array
{
    $precios = (array) get_option('qpv_juegos_precios', []);
    $juegos = [
        'billetes' => [
            'nombre' => 'Atrapa los billetes',
            'corto' => 'Billetes',
            'desc' => 'Muévete por el malecón y atrapa los fajos de billetes que caen de la nube. Se instala en tu celular y se juega sin internet.',
            'precio' => 29,
            'color' => '#0d3b52',
        ],
        'baches' => [
            'nombre' => 'Bache Wars Vallarta',
            'corto' => 'Bache Wars',
            'desc' => 'Recorre en scooter el Malecón, la Zona Romántica, el Centro, El Pitillal y la Marina. Esquiva baches, conos y la obra eterna mientras los camiones de campaña te avientan promesas.',
            'precio' => 29,
            'color' => '#1b2a4a',
            'demo' => 25,
            'capturas' => ['captura-1.jpg', 'captura-2.jpg', 'captura-3.jpg'],
        ],
        'abduccion' => [
            'nombre' => 'Abducción Vallarta',
            'corto' => 'Abducción',
            'desc' => 'Eres un extraterrestre en su ovni: usa el rayo para llevarte a los políticos de cinco barrios del puerto sin tocar a los vecinos, y esquiva cohetes y chanclas.',
            'precio' => 29,
            'color' => '#0a0628',
            'demo' => 25,
            'capturas' => ['captura-1.jpg', 'captura-2.jpg', 'captura-3.jpg'],
        ],
    ];
    foreach ($juegos as $slug => &$j) {
        if (!empty($precios[$slug]) && (float) $precios[$slug] > 0) $j['precio'] = (float) $precios[$slug];
    }
    return $juegos;
}

function qpv_juegos_dir(string $slug): string
{
    return plugin_dir_path(__FILE__) . 'juegos/' . $slug . '/';
}

function qpv_juegos_url(string $ruta = ''): string
{
    return home_url('/juegos/' . ltrim($ruta, '/'));
}

/* ---------- Llaves de compra ---------- */

function qpv_juegos_firma(string $slug, string $pago): string
{
    return substr(hash_hmac('sha256', $slug . '|' . $pago, wp_salt('auth') . 'qpv-juegos'), 0, 32);
}

function qpv_juegos_llave(string $slug, string $pago): string
{
    return $pago . '.' . qpv_juegos_firma($slug, $pago);
}

function qpv_juegos_llave_valida(string $slug, string $llave): bool
{
    if (!preg_match('/^([A-Za-z0-9]{6,64})\.([a-f0-9]{32})$/', $llave, $m)) return false;
    if (in_array($m[1], (array) get_option('qpv_juegos_revocados', []), true)) return false;
    return hash_equals(qpv_juegos_firma($slug, $m[1]), $m[2]);
}

function qpv_juegos_llave_de_la_visita(string $slug): ?string
{
    $k = isset($_GET['k']) ? sanitize_text_field(wp_unslash($_GET['k'])) : '';
    if ($k && qpv_juegos_llave_valida($slug, $k)) return $k;
    $c = isset($_COOKIE['qpv_j_' . $slug]) ? sanitize_text_field(wp_unslash($_COOKIE['qpv_j_' . $slug])) : '';
    if ($c && qpv_juegos_llave_valida($slug, $c)) return $c;
    return null;
}

function qpv_juegos_guardar_cookie(string $slug, string $llave): void
{
    setcookie('qpv_j_' . $slug, $llave, [
        'expires' => time() + 10 * YEAR_IN_SECONDS,
        'path' => '/juegos/' . $slug . '/',
        'secure' => is_ssl(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

/* ---------- Mercado Pago ---------- */

function qpv_juegos_token(): string
{
    return trim((string) get_option('qpv_juegos_mp_token', ''));
}

function qpv_juegos_mp(string $metodo, string $ruta, ?array $cuerpo = null)
{
    $args = [
        'method' => $metodo,
        'timeout' => 20,
        'headers' => ['Authorization' => 'Bearer ' . qpv_juegos_token(), 'Content-Type' => 'application/json'],
    ];
    if ($cuerpo !== null) {
        $args['body'] = wp_json_encode($cuerpo);
        $args['headers']['X-Idempotency-Key'] = wp_generate_uuid4();
    }
    $r = wp_remote_request('https://api.mercadopago.com' . $ruta, $args);
    if (is_wp_error($r)) return $r;
    $code = wp_remote_retrieve_response_code($r);
    $json = json_decode(wp_remote_retrieve_body($r), true);
    if ($code < 200 || $code >= 300 || !is_array($json)) {
        return new WP_Error('mp', 'Mercado Pago respondió ' . $code . ': ' . substr(wp_remote_retrieve_body($r), 0, 300));
    }
    return $json;
}

/* ---------- Rutas ---------- */

add_action('parse_request', function () {
    $ruta = trim((string) parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH), '/');
    $base = trim((string) parse_url(home_url('/'), PHP_URL_PATH), '/');
    if ($base !== '' && strpos($ruta, $base . '/') === 0) $ruta = substr($ruta, strlen($base) + 1);
    if ($ruta !== 'juegos' && strpos($ruta, 'juegos/') !== 0) return;
    // Nada de /juegos/ pasa por el caché de páginas (el juego y las compras son personales).
    if (!defined('DONOTCACHEPAGE')) define('DONOTCACHEPAGE', true);

    $partes = explode('/', $ruta);
    $catalogo = qpv_juegos_catalogo();
    $p1 = $partes[1] ?? '';

    if ($p1 === '') qpv_juegos_pagina_catalogo($catalogo);
    if ($p1 === 'gracias') qpv_juegos_pagina_gracias($catalogo);
    if ($p1 === 'comprar' && isset($catalogo[$partes[2] ?? ''])) qpv_juegos_comprar($partes[2], $catalogo[$partes[2]]);
    if (isset($catalogo[$p1])) {
        // /juegos/billetes → /juegos/billetes/ (las rutas del juego son relativas)
        if (count($partes) === 2 && substr((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), -1) !== '/') {
            $q = $_SERVER['QUERY_STRING'] ?? '';
            wp_safe_redirect(qpv_juegos_url($p1 . '/') . ($q ? '?' . $q : ''), 301);
            exit;
        }
        qpv_juegos_servir($p1, $catalogo[$p1], $partes[2] ?? '');
    }
}, 1);

/* ---------- El juego ---------- */

function qpv_juegos_servir(string $slug, array $juego, string $archivo): void
{
    $archivo = $archivo === '' ? 'index.html' : $archivo;
    $publicos = ['sw.js' => 'application/javascript', 'icon-180.png' => 'image/png', 'icon-192.png' => 'image/png', 'icon-512.png' => 'image/png'];
    foreach ((array) ($juego['capturas'] ?? []) as $cap) $publicos[$cap] = 'image/jpeg';

    // Demo gratis: el juego completo, pero se corta a los N segundos y manda a comprar.
    if ($archivo === 'demo' || $archivo === 'demo/') {
        if (empty($juego['demo'])) { status_header(404); exit; }
        $html = (string) file_get_contents(qpv_juegos_dir($slug) . 'index.html');
        $html = preg_replace('#<link rel="manifest"[^>]*>#', '', $html);
        $html = str_replace('<title>', '<base href="' . esc_url(qpv_juegos_url($slug . '/')) . '"><title>', $html);
        $cfg = '<script>window.QPV_DEMO=' . wp_json_encode([
            'seg' => (int) $juego['demo'],
            'precio' => number_format((float) $juego['precio'], 0),
            'comprar' => qpv_juegos_url() . '#' . $slug,
        ]) . ';</script>';
        $html = preg_replace('#<script>#', $cfg . '<script>', $html, 1);
        header('Content-Type: text/html; charset=utf-8');
        header('Cache-Control: public, max-age=600');
        echo $html;
        exit;
    }

    if ($archivo === 'manifest.json') {
        $llave = qpv_juegos_llave_de_la_visita($slug);
        nocache_headers();
        header('Content-Type: application/manifest+json; charset=utf-8');
        echo wp_json_encode([
            'name' => $juego['nombre'], 'short_name' => $juego['corto'], 'lang' => 'es',
            'start_url' => './' . ($llave ? '?k=' . rawurlencode($llave) : ''), 'scope' => './',
            'display' => 'standalone', 'orientation' => 'portrait',
            'background_color' => $juego['color'], 'theme_color' => $juego['color'],
            'icons' => [
                ['src' => 'icon-192.png', 'sizes' => '192x192', 'type' => 'image/png', 'purpose' => 'any'],
                ['src' => 'icon-512.png', 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'any'],
            ],
        ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        exit;
    }

    if (isset($publicos[$archivo])) {
        $ruta = qpv_juegos_dir($slug) . $archivo;
        if (!is_file($ruta)) { status_header(404); exit; }
        header('Content-Type: ' . $publicos[$archivo]);
        if ($archivo === 'sw.js') { header('Service-Worker-Allowed: ./'); header('Cache-Control: no-cache'); }
        else header('Cache-Control: public, max-age=604800');
        readfile($ruta);
        exit;
    }

    if ($archivo !== 'index.html') { status_header(404); exit; }

    $llave = qpv_juegos_llave_de_la_visita($slug);
    if (!$llave) {
        wp_safe_redirect(qpv_juegos_url() . '#' . $slug, 302);
        exit;
    }
    qpv_juegos_guardar_cookie($slug, $llave);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: private, no-cache');
    header('X-Robots-Tag: noindex');
    readfile(qpv_juegos_dir($slug) . 'index.html');
    exit;
}

/* ---------- Comprar ---------- */

function qpv_juegos_comprar(string $slug, array $juego): void
{
    if (!qpv_juegos_token()) {
        wp_die('La tienda todavía no está conectada a Mercado Pago. Vuelve a intentarlo más tarde.', 'Juegos', ['response' => 503, 'back_link' => true]);
    }
    $correo = sanitize_email(wp_unslash($_REQUEST['correo'] ?? ''));
    if (!is_email($correo)) {
        wp_safe_redirect(qpv_juegos_url() . '?falta_correo=1#' . $slug, 302);
        exit;
    }
    $ref = wp_generate_password(20, false);
    $monto = number_format((float) $juego['precio'], 2, '.', '');
    $volver = qpv_juegos_url('gracias/') . '?ref=' . $ref;
    $orden = qpv_juegos_mp('POST', '/v1/orders', [
        'type' => 'online',
        'processing_mode' => 'manual',
        'total_amount' => $monto,
        'external_reference' => $slug . '-' . $ref,
        'description' => $juego['nombre'] . ' (juego para celular)',
        'payer' => ['email' => $correo],
        'items' => [['title' => $juego['nombre'] . ' (juego para celular)', 'quantity' => 1, 'unit_price' => $monto]],
        'config' => ['online' => [
            'success_url' => $volver, 'pending_url' => $volver, 'failure_url' => $volver, 'auto_return' => 'approved',
        ]],
    ]);
    if (is_wp_error($orden) || empty($orden['checkout_url']) || empty($orden['id'])) {
        error_log('[qpv-juegos] order: ' . (is_wp_error($orden) ? $orden->get_error_message() : 'sin checkout_url'));
        wp_die('No pudimos abrir el pago en este momento. Intenta de nuevo en unos minutos.', 'Juegos', ['response' => 502, 'back_link' => true]);
    }
    add_option('qpv_jref_' . $ref, ['orden' => (string) $orden['id'], 'juego' => $slug, 'en' => time()], '', 'no');
    wp_redirect($orden['checkout_url'], 302);
    exit;
}

/* ---------- Gracias ---------- */

function qpv_juegos_pagina_gracias(array $catalogo): void
{
    $ref = isset($_GET['ref']) ? preg_replace('/[^A-Za-z0-9]/', '', (string) $_GET['ref']) : '';
    $dato = $ref !== '' ? get_option('qpv_jref_' . $ref) : false;

    $estado = 'sin-pago';
    $slug = '';
    $llave = '';
    $pago = $ref;
    if (is_array($dato) && qpv_juegos_token()) {
        $o = qpv_juegos_mp('GET', '/v1/orders/' . rawurlencode($dato['orden']));
        if (is_wp_error($o)) {
            $estado = 'error';
            error_log('[qpv-juegos] consulta de order: ' . $o->get_error_message());
        } else {
            $slug = $dato['juego'];
            $ok = isset($catalogo[$slug])
                && (string) ($o['external_reference'] ?? '') === $slug . '-' . $ref
                && (float) ($o['total_amount'] ?? 0) + 0.001 >= (float) $catalogo[$slug]['precio'];
            $st = (string) ($o['status'] ?? '');
            if (!$ok) $estado = 'no-coincide';
            elseif ($st === 'processed' && (float) ($o['total_paid_amount'] ?? 0) + 0.001 >= (float) $catalogo[$slug]['precio']) {
                $estado = 'aprobado';
                $llave = qpv_juegos_llave($slug, preg_replace('/[^A-Za-z0-9]/', '', (string) $o['id']));
                qpv_juegos_guardar_cookie($slug, $llave);
            } elseif (in_array($st, ['created', 'processing', 'action_required'], true)) $estado = 'pendiente';
            else $estado = 'rechazado';
        }
    }

    qpv_juegos_layout('Tu compra', function () use ($estado, $slug, $llave, $pago, $catalogo) {
        echo '<div class="article-head"><span class="chip chip-sponsor">Juegos</span>';
        if ($estado === 'aprobado') {
            $j = $catalogo[$slug];
            $enlace = qpv_juegos_url($slug . '/') . '?k=' . rawurlencode($llave);
            echo '<h1>¡Listo! Ya es tuyo: ' . esc_html($j['nombre']) . '</h1>';
            echo '<p class="article-dek">Este es tu enlace personal. Guárdalo: con él puedes volver a instalar el juego cuando quieras.</p>';
            echo '<a class="btn btn-primary" href="' . esc_url($enlace) . '" style="margin-top:6px">Abrir el juego</a></div>';
            echo '<div class="panel" style="max-width:720px;margin-top:16px"><h3 style="margin-top:0">Instálalo en tu celular</h3><ul style="line-height:1.8">';
            echo '<li><strong>Android (Chrome):</strong> abre el juego, toca el menú ⋮ y elige <em>Instalar app</em> o <em>Agregar a pantalla principal</em>.</li>';
            echo '<li><strong>iPhone (Safari):</strong> abre el juego, toca <em>Compartir</em> y luego <em>Agregar a inicio</em>.</li></ul>';
            echo '<p style="font-size:13.5px;color:var(--text-muted)">Tu enlace: <a href="' . esc_url($enlace) . '">' . esc_html($enlace) . '</a></p></div>';
        } elseif ($estado === 'pendiente') {
            $volver = qpv_juegos_url('gracias/') . '?ref=' . rawurlencode($pago);
            echo '<h1>Tu pago está en proceso</h1><p class="article-dek">Si pagaste en OXXO o por transferencia, puede tardar unas horas en acreditarse. Guarda este enlace y ábrelo cuando Mercado Pago te avise que se acreditó:</p>';
            echo '<p><a class="btn btn-primary" href="' . esc_url($volver) . '">Revisar mi pago</a></p></div>';
        } elseif ($estado === 'rechazado') {
            echo '<h1>El pago no se completó</h1><p class="article-dek">No se hizo ningún cargo. Puedes intentarlo otra vez con otro medio de pago.</p>';
            echo '<p><a class="btn btn-primary" href="' . esc_url(qpv_juegos_url()) . '">Volver a los juegos</a></p></div>';
        } else {
            echo '<h1>No encontramos tu pago</h1><p class="article-dek">Si ya pagaste, abre el enlace que te mandó Mercado Pago o escríbenos por WhatsApp con tu número de operación y te ayudamos.</p>';
            echo '<p><a class="btn btn-primary" href="' . esc_url(qpv_juegos_url()) . '">Volver a los juegos</a></p></div>';
        }
    });
}

/* ---------- Catálogo ---------- */

function qpv_juegos_pagina_catalogo(array $catalogo): void
{
    qpv_juegos_layout('Juegos', function () use ($catalogo) {
        echo '<div class="article-head"><span class="chip chip-sponsor">Nuevo</span><h1>Juegos de Qué Pasa Vallarta</h1>';
        echo '<p class="article-dek">Juegos hechos en Vallarta para tu celular. Los compras una vez, los instalas y se juegan sin internet.</p></div>';
        if (!empty($_GET['falta_correo'])) echo '<p class="panel" role="alert" style="max-width:720px">Escribe tu correo para continuar con el pago.</p>';
        echo '<div class="grid grid-4" style="margin-bottom:30px">';
        foreach ($catalogo as $slug => $j) {
            $icono = qpv_juegos_url($slug . '/icon-512.png');
            echo '<div class="panel" id="' . esc_attr($slug) . '" style="display:flex;flex-direction:column;gap:10px">';
            if (!empty($j['capturas'])) {
                echo '<div style="display:flex;gap:6px;overflow-x:auto;scroll-snap-type:x mandatory">';
                foreach ($j['capturas'] as $n => $cap) echo '<img src="' . esc_url(qpv_juegos_url($slug . '/' . $cap)) . '" alt="Captura ' . ($n + 1) . ' de ' . esc_attr($j['nombre']) . '" loading="lazy" width="540" height="960" style="width:62%;flex:none;height:auto;border-radius:14px;scroll-snap-align:start">';
                echo '</div>';
            } else {
                echo '<img src="' . esc_url($icono) . '" alt="" width="512" height="512" style="width:100%;height:auto;border-radius:18px;background:' . esc_attr($j['color']) . '">';
            }
            echo '<h3 style="margin:0;font-size:18px">' . esc_html($j['nombre']) . '</h3>';
            echo '<p style="font-size:13.5px;color:var(--text-muted);margin:0">' . esc_html($j['desc']) . '</p>';
            echo '<form method="post" action="' . esc_url(qpv_juegos_url('comprar/' . $slug . '/')) . '" style="display:flex;flex-direction:column;gap:8px;margin:0">';
            echo '<label style="font-size:13px">Tu correo (para tu recibo)<input type="email" name="correo" required maxlength="120" autocomplete="email" class="search-input-lg" style="width:100%;margin-top:4px"></label>';
            echo '<button class="btn btn-primary" type="submit">Comprar · $' . esc_html(number_format((float) $j['precio'], 0)) . ' MXN</button></form>';
            if (!empty($j['demo'])) echo '<a class="btn" href="' . esc_url(qpv_juegos_url($slug . '/demo/')) . '" style="text-align:center">▶ Probar gratis (' . (int) $j['demo'] . ' segundos)</a>';
            echo '<span style="font-size:12px;color:var(--text-muted)">Pago seguro con Mercado Pago: tarjeta, OXXO o transferencia.</span>';
            echo '</div>';
        }
        echo '</div>';
        echo '<div class="panel" style="max-width:720px"><h3 style="margin-top:0">¿Cómo funciona?</h3><ol style="line-height:1.8">';
        echo '<li>Toca <strong>Comprar</strong> y paga en Mercado Pago.</li><li>Al terminar, regresas aquí con tu enlace personal del juego.</li>';
        echo '<li>Ábrelo en tu celular e instálalo: en Android desde el menú ⋮ → <em>Instalar app</em>; en iPhone desde <em>Compartir</em> → <em>Agregar a inicio</em>.</li></ol></div>';
    });
}

function qpv_juegos_layout(string $titulo, callable $cuerpo): void
{
    global $wp_query;
    if ($wp_query) $wp_query->is_404 = false;
    status_header(200);
    nocache_headers();
    add_filter('pre_get_document_title', fn() => $titulo . ' | Qué Pasa Vallarta');
    get_header();
    echo '<div class="container section"><div class="breadcrumbs"><a href="' . esc_url(home_url('/')) . '">Inicio</a> / <a href="' . esc_url(qpv_juegos_url()) . '">Juegos</a></div>';
    $cuerpo();
    echo '</div>';
    get_footer();
    exit;
}

/* ---------- Pestaña "Juegos" en el menú del sitio ---------- */

add_action('wp_footer', function () {
    $url = esc_url(qpv_juegos_url());
    ?>
<script>
(function(){var u=<?= wp_json_encode($url) ?>;document.querySelectorAll('.primary-nav,.compact-nav,.site-menu-list').forEach(function(n){
if(n.querySelector('a[href="'+u+'"]'))return;var a=document.createElement('a');a.href=u;a.textContent='Juegos';
if(location.pathname.indexOf('/juegos/')===0)a.className='active';var b=n.querySelector('button[data-qpv-menu-open]');n.insertBefore(a,b||null);});})();
</script>
    <?php
});

/* ---------- Ajustes (WordPress → Ajustes → Juegos QPV) ---------- */

add_action('admin_menu', function () {
    add_options_page('Juegos QPV', 'Juegos QPV', 'manage_options', 'qpv-juegos', 'qpv_juegos_ajustes');
});

function qpv_juegos_ajustes(): void
{
    if (!current_user_can('manage_options')) return;
    $catalogo = qpv_juegos_catalogo();
    if (isset($_POST['qpv_juegos_guardar']) && check_admin_referer('qpv_juegos')) {
        $t = trim(sanitize_text_field(wp_unslash($_POST['mp_token'] ?? '')));
        if ($t !== '') update_option('qpv_juegos_mp_token', $t, false);
        $precios = [];
        foreach ($catalogo as $slug => $j) {
            $v = (float) ($_POST['precio_' . $slug] ?? 0);
            if ($v > 0) $precios[$slug] = $v;
        }
        update_option('qpv_juegos_precios', $precios, false);
        $rev = array_filter(array_map(fn($x) => preg_replace('/[^A-Za-z0-9]/', '', $x), explode(',', (string) ($_POST['revocados'] ?? ''))));
        update_option('qpv_juegos_revocados', array_values($rev), false);
        echo '<div class="notice notice-success"><p>Guardado.</p></div>';
        $catalogo = qpv_juegos_catalogo();
    }
    $hay = qpv_juegos_token() !== '';
    ?>
<div class="wrap"><h1>Juegos QPV</h1>
<p>Tienda: <a href="<?= esc_url(qpv_juegos_url()) ?>" target="_blank"><?= esc_html(qpv_juegos_url()) ?></a></p>
<form method="post"><?php wp_nonce_field('qpv_juegos'); ?>
<table class="form-table">
<tr><th>Access Token de Mercado Pago</th><td>
<input type="password" name="mp_token" class="regular-text" autocomplete="off" placeholder="<?= $hay ? 'Ya guardado (escribe uno nuevo para cambiarlo)' : 'APP_USR-…' ?>">
<p class="description">Mercado Pago → Tus integraciones → tu aplicación → (tipo de API: Orders) → Credenciales → Producción → <strong>Access Token</strong> (el de producción; el de prueba no cobra de verdad).
<?= $hay ? ' Conectado.' : ' <strong>Sin conectar: la tienda no puede cobrar.</strong>' ?></p></td></tr>
<?php foreach ($catalogo as $slug => $j): ?>
<tr><th>Precio de «<?= esc_html($j['nombre']) ?>» (MXN)</th><td><input type="number" min="1" step="1" name="precio_<?= esc_attr($slug) ?>" value="<?= esc_attr((string) $j['precio']) ?>"></td></tr>
<?php endforeach; ?>
<tr><th>Pagos bloqueados</th><td><input type="text" name="revocados" class="regular-text" value="<?= esc_attr(implode(',', (array) get_option('qpv_juegos_revocados', []))) ?>">
<p class="description">Números de orden de Mercado Pago (empiezan con ORD) separados por coma (por ejemplo, si devolviste el dinero). Su enlace deja de abrir el juego.</p></td></tr>
</table>
<p><button class="button button-primary" name="qpv_juegos_guardar" value="1">Guardar</button></p>
</form></div>
    <?php
}
