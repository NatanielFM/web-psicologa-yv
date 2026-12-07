<?php
declare(strict_types=1);

// Única puerta de entrada a PHP: el .htaccess manda acá solo las rutas /api/*.
// El código vive fuera de la raíz web: en Hostinger, domains/<dominio>/app (al lado de public_html).
require __DIR__ . '/../app/bootstrap.php';

use Yv\Db;
use Yv\Http;
use Yv\Migraciones;

$http = new Http();

$http->ruta('GET', '/api/salud', static function (): array {
  $pendientes = Migraciones::pendientes(Db::pdo());
  return ['ok' => $pendientes === [], 'migraciones_pendientes' => $pendientes];
});

$http->despachar($_SERVER['REQUEST_METHOD'], parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/');
