<?php
declare(strict_types=1);

namespace Yv;

/** Lee config.php (fuera de la raíz web). YV_CONFIG permite otra ruta; YV_ENTORNO=test usa la base de tests. */
final class Config
{
  private static ?array $valores = null;

  public static function get(): array
  {
    if (self::$valores === null) {
      $ruta = getenv('YV_CONFIG') ?: dirname(__DIR__, 2) . '/config.php';
      if (!is_file($ruta)) {
        throw new \RuntimeException("Falta el archivo de configuración: $ruta (copiá config.example.php)");
      }
      $c = require $ruta;
      if (getenv('YV_ENTORNO') === 'test') {
        if (($c['entorno'] ?? '') === 'produccion') throw new \RuntimeException('YV_ENTORNO=test no se usa en producción');
        $c['entorno'] = 'test';
        $c['db']['nombre'] = $c['db']['nombre_test'] ?? 'yv_test';
        $c['admin_password_hash'] = $c['admin_password_hash_test'] ?? '';
      }
      if ($c['entorno'] === 'produccion') {
        ini_set('display_errors', '0');
        ini_set('log_errors', '1');
      }
      self::$valores = $c;
    }
    return self::$valores;
  }
}
