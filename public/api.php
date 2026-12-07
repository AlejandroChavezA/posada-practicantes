<?php

declare(strict_types=1);

/*
 * API de la posada. Un solo archivo, SQLite en ../datos/posada.sqlite (se crea solo).
 * Rutas: api.php?accion=...   Todas responden JSON.
 *
 * Públicas: estado, registrar, mi, actualizar, baja
 * Admin (requieren encabezado X-Admin-Pin): admin_ver, admin_evento, admin_categorias,
 *   admin_borrar, admin_sorteo, admin_deshacer_sorteo
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$config = require __DIR__.'/../config.php';

function responder(array $datos, int $codigo = 200): never
{
    http_response_code($codigo);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

function fallar(string $mensaje, int $codigo = 422): never
{
    responder(['error' => $mensaje], $codigo);
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo) {
        return $pdo;
    }

    $dir = __DIR__.'/../datos';
    if (! is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    $pdo = new PDO('sqlite:'.$dir.'/posada.sqlite', null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA foreign_keys = ON');
    $pdo->exec('PRAGMA busy_timeout = 4000');

    $pdo->exec('CREATE TABLE IF NOT EXISTS evento (clave TEXT PRIMARY KEY, valor TEXT NOT NULL)');
    $pdo->exec('CREATE TABLE IF NOT EXISTS categorias (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        cupo INTEGER NOT NULL DEFAULT 0,
        orden INTEGER NOT NULL DEFAULT 0
    )');
    $pdo->exec('CREATE TABLE IF NOT EXISTS personas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        codigo TEXT NOT NULL,
        intercambio INTEGER NOT NULL DEFAULT 1,
        pista TEXT NOT NULL DEFAULT \'\',
        categoria_id INTEGER NULL REFERENCES categorias(id) ON DELETE SET NULL,
        platillo TEXT NOT NULL DEFAULT \'\',
        regala_a INTEGER NULL,
        creado TEXT NOT NULL
    )');

    if ((int) $pdo->query('SELECT COUNT(*) FROM evento')->fetchColumn() === 0) {
        $ins = $pdo->prepare('INSERT INTO evento (clave, valor) VALUES (?, ?)');
        foreach (EVENTO_INICIAL as $clave => $valor) {
            $ins->execute([$clave, $valor]);
        }
        $cat = $pdo->prepare('INSERT INTO categorias (nombre, cupo, orden) VALUES (?, ?, ?)');
        foreach ([['Plato fuerte', 4], ['Guarniciones', 3], ['Postres', 3], ['Bebidas', 4], ['Botanas', 3], ['Desechables', 2]] as $i => [$n, $c]) {
            $cat->execute([$n, $c, $i]);
        }
    }

    return $pdo;
}

const EVENTO_INICIAL = [
    'titulo' => 'Posada de Practicantes',
    'fecha' => '2026-12-11',
    'hora' => '18:00',
    'lugar' => 'Casa de Eliel',
    'direccion' => '',
    'mapa' => '',
    'invitacion' => 'Cerramos el año juntos: comida e intercambio de tazas. Apúntate, dinos qué vas a llevar y prepárate para la sorpresa.',
    'presupuesto' => '150',
    'reglas' => "Envuélvela y ponle el nombre de quien la recibe.\nPuede llevar algo adentro: café, dulces o una planta.\nSe entrega el día de la posada.",
    'limite' => '2026-12-10',
    'limite_tazas' => '2026-12-08',
    'sorteo' => '0',
];

function entrada(): array
{
    $json = json_decode(file_get_contents('php://input') ?: '[]', true);

    return is_array($json) ? $json : [];
}

function texto(array $in, string $campo, int $max, bool $requerido = false): string
{
    $valor = trim((string) ($in[$campo] ?? ''));
    $valor = preg_replace('/\s+/u', ' ', $valor) ?? '';
    if ($requerido && mb_strlen($valor) < 2) {
        fallar("Falta el dato: {$campo}.");
    }
    if (mb_strlen($valor) > $max) {
        fallar("El dato {$campo} es muy largo (máximo {$max} caracteres).");
    }

    return $valor;
}

function evento(): array
{
    return db()->query('SELECT clave, valor FROM evento')->fetchAll(PDO::FETCH_KEY_PAIR) + EVENTO_INICIAL;
}

function categorias(): array
{
    $filas = db()->query('SELECT c.id, c.nombre, c.cupo, COUNT(p.id) AS ocupados
        FROM categorias c LEFT JOIN personas p ON p.categoria_id = c.id
        GROUP BY c.id ORDER BY c.orden, c.id')->fetchAll();

    return array_map(fn ($c) => ['id' => (int) $c['id'], 'nombre' => $c['nombre'], 'cupo' => (int) $c['cupo'], 'ocupados' => (int) $c['ocupados']], $filas);
}

/** Valida la categoría elegida; si se llena, no deja entrar a nadie más (excepto a quien ya estaba). */
function validarCategoria(mixed $id, ?int $personaId = null): ?int
{
    if ($id === null || $id === '' || $id === 0) {
        return null;
    }
    foreach (categorias() as $c) {
        if ($c['id'] === (int) $id) {
            $yaEstaba = $personaId && (int) db()->query('SELECT COUNT(*) FROM personas WHERE id = '.(int) $personaId.' AND categoria_id = '.(int) $id)->fetchColumn() > 0;
            if ($c['cupo'] > 0 && $c['ocupados'] >= $c['cupo'] && ! $yaEstaba) {
                fallar("Ya se llenó «{$c['nombre']}». Elige otra cosa para llevar.");
            }

            return $c['id'];
        }
    }
    fallar('Esa categoría ya no existe. Recarga la página.');
}

function personaConClave(array $in): array
{
    $st = db()->prepare('SELECT * FROM personas WHERE id = ?');
    $st->execute([(int) ($in['id'] ?? 0)]);
    $p = $st->fetch();
    if (! $p || ! hash_equals($p['codigo'], (string) ($in['codigo'] ?? ''))) {
        fallar('Nombre o clave incorrectos.', 403);
    }

    return $p;
}

function publica(array $p): array
{
    return [
        'id' => (int) $p['id'],
        'nombre' => $p['nombre'],
        'intercambio' => (bool) $p['intercambio'],
        'categoria_id' => $p['categoria_id'] !== null ? (int) $p['categoria_id'] : null,
        'platillo' => $p['platillo'],
        'en_sorteo' => $p['regala_a'] !== null,
    ];
}

function propia(array $p): array
{
    $datos = publica($p) + ['pista' => $p['pista'], 'codigo' => $p['codigo']];
    $datos['amigo'] = null;
    if ($p['regala_a'] !== null) {
        $st = db()->prepare('SELECT nombre, pista FROM personas WHERE id = ?');
        $st->execute([(int) $p['regala_a']]);
        $datos['amigo'] = $st->fetch() ?: null;
    }

    return $datos;
}

function exigirAdmin(array $config): void
{
    $pin = (string) ($_SERVER['HTTP_X_ADMIN_PIN'] ?? '');
    if ($pin === '' || ! hash_equals((string) $config['pin_admin'], $pin)) {
        fallar('PIN de organizador incorrecto.', 403);
    }
}

$accion = (string) ($_GET['accion'] ?? 'estado');
$in = $_SERVER['REQUEST_METHOD'] === 'POST' ? entrada() : [];
if ($accion !== 'estado' && $_SERVER['REQUEST_METHOD'] !== 'POST') {
    fallar('Usa POST.', 405);
}

try {
    switch ($accion) {
        case 'estado':
            $personas = db()->query('SELECT * FROM personas ORDER BY nombre COLLATE NOCASE')->fetchAll();
            responder([
                'evento' => evento(),
                'categorias' => categorias(),
                'personas' => array_map('publica', $personas),
            ]);

        case 'registrar':
            $nombre = texto($in, 'nombre', 60, true);
            $st = db()->prepare('SELECT COUNT(*) FROM personas WHERE lower(nombre) = lower(?)');
            $st->execute([$nombre]);
            if ((int) $st->fetchColumn() > 0) {
                fallar('Ya hay alguien registrado con ese nombre. Agrega tu apellido o entra a «Mi registro».');
            }
            $codigo = str_pad((string) random_int(0, 9999), 4, '0', STR_PAD_LEFT);
            db()->beginTransaction();
            $cat = validarCategoria($in['categoria_id'] ?? null);
            $ins = db()->prepare('INSERT INTO personas (nombre, codigo, intercambio, pista, categoria_id, platillo, creado) VALUES (?, ?, ?, ?, ?, ?, ?)');
            $ins->execute([$nombre, $codigo, ! empty($in['intercambio']) ? 1 : 0, texto($in, 'pista', 200), $cat, $cat ? texto($in, 'platillo', 80) : '', date('c')]);
            $id = (int) db()->lastInsertId();
            db()->commit();
            responder(['id' => $id, 'codigo' => $codigo, 'nombre' => $nombre]);

        case 'mi':
            responder(propia(personaConClave($in)));

        case 'actualizar':
            $p = personaConClave($in);
            db()->beginTransaction();
            $cat = validarCategoria($in['categoria_id'] ?? null, (int) $p['id']);
            $intercambio = ! empty($in['intercambio']) ? 1 : 0;
            if ($p['regala_a'] !== null && ! $intercambio) {
                fallar('El sorteo ya se hizo contigo adentro. Si ya no participas, avísale a quien organiza.');
            }
            db()->prepare('UPDATE personas SET intercambio = ?, pista = ?, categoria_id = ?, platillo = ? WHERE id = ?')
                ->execute([$intercambio, texto($in, 'pista', 200), $cat, $cat ? texto($in, 'platillo', 80) : '', $p['id']]);
            db()->commit();
            responder(propia(personaConClave($in)));

        case 'baja':
            $p = personaConClave($in);
            if ($p['regala_a'] !== null) {
                fallar('Ya estás en el sorteo de tazas. Avísale a quien organiza para que te dé de baja y repita el sorteo.');
            }
            db()->prepare('DELETE FROM personas WHERE id = ?')->execute([$p['id']]);
            responder(['ok' => true]);

        case 'admin_ver':
            exigirAdmin($config);
            $personas = db()->query('SELECT p.*, r.nombre AS regala_a_nombre FROM personas p LEFT JOIN personas r ON r.id = p.regala_a ORDER BY p.nombre COLLATE NOCASE')->fetchAll();
            responder(['personas' => array_map(fn ($p) => publica($p) + [
                'codigo' => $p['codigo'],
                'pista' => $p['pista'],
                'regala_a' => $p['regala_a_nombre'],
                'creado' => $p['creado'],
            ], $personas)]);

        case 'admin_evento':
            exigirAdmin($config);
            $campos = ['titulo' => 60, 'fecha' => 10, 'hora' => 5, 'lugar' => 100, 'direccion' => 200, 'mapa' => 500, 'invitacion' => 600, 'presupuesto' => 10, 'limite' => 10, 'limite_tazas' => 10];
            $up = db()->prepare('INSERT INTO evento (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor');
            foreach ($campos as $campo => $max) {
                if (array_key_exists($campo, $in)) {
                    $up->execute([$campo, texto($in, $campo, $max)]);
                }
            }
            if (array_key_exists('reglas', $in)) {   // conserva los saltos de línea
                $up->execute(['reglas', mb_substr(trim((string) $in['reglas']), 0, 800)]);
            }
            $e = evento();
            if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $e['fecha']) || ! preg_match('/^\d{2}:\d{2}$/', $e['hora'])) {
                fallar('Revisa la fecha y la hora.');
            }
            if ($e['mapa'] !== '' && ! preg_match('#^https?://#i', $e['mapa'])) {
                fallar('El enlace del mapa debe empezar con https://');
            }
            responder(['evento' => $e]);

        case 'admin_categorias':
            exigirAdmin($config);
            $lista = is_array($in['categorias'] ?? null) ? $in['categorias'] : fallar('Faltan las categorías.');
            db()->beginTransaction();
            $vivos = [];
            foreach (array_values($lista) as $orden => $c) {
                $nombre = texto($c, 'nombre', 40, true);
                $cupo = max(0, min(99, (int) ($c['cupo'] ?? 0)));
                if (! empty($c['id'])) {
                    db()->prepare('UPDATE categorias SET nombre = ?, cupo = ?, orden = ? WHERE id = ?')->execute([$nombre, $cupo, $orden, (int) $c['id']]);
                    $vivos[] = (int) $c['id'];
                } else {
                    db()->prepare('INSERT INTO categorias (nombre, cupo, orden) VALUES (?, ?, ?)')->execute([$nombre, $cupo, $orden]);
                    $vivos[] = (int) db()->lastInsertId();
                }
            }
            $marcas = implode(',', array_fill(0, count($vivos), '?')) ?: 'NULL';
            db()->prepare("UPDATE personas SET platillo = '' WHERE categoria_id IS NOT NULL AND categoria_id NOT IN ($marcas)")->execute($vivos);
            db()->prepare("DELETE FROM categorias WHERE id NOT IN ($marcas)")->execute($vivos);
            db()->commit();
            responder(['categorias' => categorias()]);

        case 'admin_borrar':
            exigirAdmin($config);
            $id = (int) ($in['id'] ?? 0);
            db()->beginTransaction();
            $st = db()->prepare('SELECT regala_a FROM personas WHERE id = ?');
            $st->execute([$id]);
            $estaba = $st->fetch();
            db()->prepare('DELETE FROM personas WHERE id = ?')->execute([$id]);
            if ($estaba && $estaba['regala_a'] !== null) {   // quien le regalaba a esta persona ahora le regala a quien ella tenía: el círculo se cierra
                db()->prepare('UPDATE personas SET regala_a = ? WHERE regala_a = ?')->execute([$estaba['regala_a'], $id]);
                db()->exec('UPDATE personas SET regala_a = NULL WHERE regala_a = id');
            }
            db()->commit();
            responder(['ok' => true]);

        case 'admin_sorteo':
            exigirAdmin($config);
            $ids = db()->query('SELECT id FROM personas WHERE intercambio = 1')->fetchAll(PDO::FETCH_COLUMN);
            if (count($ids) < 3) {
                fallar('Se necesitan al menos 3 personas en el intercambio para sortear.');
            }
            // Barajar y cerrar un solo círculo: cada quien le regala al siguiente. Nadie se toca a sí mismo.
            for ($i = count($ids) - 1; $i > 0; $i--) {
                $j = random_int(0, $i);
                [$ids[$i], $ids[$j]] = [$ids[$j], $ids[$i]];
            }
            db()->beginTransaction();
            db()->exec('UPDATE personas SET regala_a = NULL');
            $up = db()->prepare('UPDATE personas SET regala_a = ? WHERE id = ?');
            foreach ($ids as $i => $id) {
                $up->execute([$ids[($i + 1) % count($ids)], $id]);
            }
            db()->exec("UPDATE evento SET valor = '1' WHERE clave = 'sorteo'");
            db()->commit();
            responder(['ok' => true, 'participantes' => count($ids)]);

        case 'admin_deshacer_sorteo':
            exigirAdmin($config);
            db()->exec('UPDATE personas SET regala_a = NULL');
            db()->exec("UPDATE evento SET valor = '0' WHERE clave = 'sorteo'");
            responder(['ok' => true]);

        default:
            fallar('Acción desconocida.', 404);
    }
} catch (PDOException $e) {
    if (db()->inTransaction()) {
        db()->rollBack();
    }
    error_log('[posada] '.$e->getMessage());
    fallar('No se pudo guardar. Intenta de nuevo.', 500);
}
