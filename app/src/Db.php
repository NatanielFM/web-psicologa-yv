<?php
declare(strict_types=1);

namespace Yv;

use PDO;

final class Db
{
  private static ?PDO $pdo = null;

  /** Conexión compartida del request. */
  public static function pdo(): PDO
  {
    return self::$pdo ??= self::conectar();
  }

  /** Conexión nueva (para tests de concurrencia y scripts). */
  public static function conectar(?string $baseDeDatos = null): PDO
  {
    $d = Config::get()['db'];
    $nombre = $baseDeDatos ?? $d['nombre'];
    $dsn = "mysql:host={$d['host']};port={$d['puerto']};charset=utf8mb4" . ($nombre === '' ? '' : ";dbname=$nombre");
    $pdo = new PDO($dsn, $d['usuario'], $d['clave'], [
      PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
      PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
      PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    // Todas las fechas de la base están en UTC, también CURRENT_TIMESTAMP.
    $pdo->exec("SET time_zone = '+00:00'");
    return $pdo;
  }
}
