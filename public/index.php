<?php
declare(strict_types=1);

// Única puerta de entrada a PHP: el .htaccess manda acá solo las rutas /api/*.
// El código vive fuera de la raíz web: en Hostinger, domains/<dominio>/app (al lado de public_html).
require __DIR__ . '/../app/bootstrap.php';

use Yv\Db;
use Yv\Http;
use Yv\Migraciones;

$ruta = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';

// Si el código es más nuevo que la base, mejor no atender que guardar mal.
try {
  $pendientes = Migraciones::pendientes(Db::pdo());
} catch (\Throwable $e) {
  error_log((string) $e);
  Http::json(503, ['error' => 'sin_base', 'mensaje' => 'El sistema de turnos no está disponible en este momento. Probá de nuevo en unos minutos o escribime por WhatsApp.']);
  exit;
}
if ($pendientes && $ruta !== '/api/salud') {
  Http::json(503, ['error' => 'mantenimiento', 'mensaje' => 'Estamos actualizando el sistema de turnos. Probá de nuevo en unos minutos.']);
  exit;
}

$http = new Http();
$http->ruta('GET', '/api/salud', static fn (): array => ['ok' => $pendientes === [], 'migraciones_pendientes' => $pendientes]);
require __DIR__ . '/../app/api/publica.php';
require __DIR__ . '/../app/api/admin.php';
$http->despachar($_SERVER['REQUEST_METHOD'], $ruta);
