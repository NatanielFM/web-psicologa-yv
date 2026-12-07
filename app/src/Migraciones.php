<?php
declare(strict_types=1);

namespace Yv;

use PDO;

/** Aplica app/migrations/NNN_nombre.sql en orden y las anota en schema_migraciones. */
final class Migraciones
{
  /** @return array<string, string> versión ('001_inicial') => ruta */
  public static function archivos(): array
  {
    $out = [];
    foreach (glob(dirname(__DIR__) . '/migrations/*.sql') as $ruta) $out[basename($ruta, '.sql')] = $ruta;
    ksort($out);
    return $out;
  }

  /** @return list<string> versiones sin aplicar */
  public static function pendientes(PDO $pdo): array
  {
    try {
      $aplicadas = $pdo->query('SELECT version FROM schema_migraciones')->fetchAll(PDO::FETCH_COLUMN);
    } catch (\PDOException $e) {
      if ($e->getCode() !== '42S02') throw $e; // la tabla todavía no existe: base vacía
      $aplicadas = [];
    }
    return array_values(array_diff(array_keys(self::archivos()), $aplicadas));
  }

  /** @return list<string> versiones aplicadas en esta corrida */
  public static function aplicar(PDO $pdo): array
  {
    $pdo->exec('CREATE TABLE IF NOT EXISTS schema_migraciones (
      version VARCHAR(100) NOT NULL PRIMARY KEY,
      aplicada_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
    $hechas = [];
    foreach (self::pendientes($pdo) as $version) {
      foreach (self::sentencias(file_get_contents(self::archivos()[$version])) as $sql) $pdo->exec($sql);
      $pdo->prepare('INSERT INTO schema_migraciones (version) VALUES (?)')->execute([$version]);
      $hechas[] = $version;
    }
    return $hechas;
  }

  /**
   * shortcut: separa por ";" al final de línea y descarta líneas "--"; alcanza para DDL simple,
   * si una migración necesita procedimientos o ";" dentro de textos, cambiar a un separador explícito.
   */
  private static function sentencias(string $sql): array
  {
    $sinComentarios = preg_replace('/^\s*--.*$/m', '', $sql);
    return array_values(array_filter(array_map('trim', preg_split('/;\s*$/m', $sinComentarios))));
  }
}
