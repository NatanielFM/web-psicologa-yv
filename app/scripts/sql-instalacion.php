<?php
declare(strict_types=1);

// Imprime todas las migraciones juntas, más su registro en schema_migraciones, para importar
// en phpMyAdmin cuando no hay SSH. Uso: php app/scripts/sql-instalacion.php > instalacion.sql
// Solo para una base VACÍA: en una base con datos, aplicar solo las migraciones nuevas.
if (PHP_SAPI !== 'cli') exit;
require __DIR__ . '/../bootstrap.php';

echo "-- Instalación del sistema de turnos. Importar en phpMyAdmin sobre la base vacía.\n\n";
foreach (Yv\Migraciones::archivos() as $version => $ruta) {
  echo "-- ===== $version =====\n" . trim(file_get_contents($ruta)) . "\n\n";
}
echo "CREATE TABLE IF NOT EXISTS schema_migraciones (\n  version VARCHAR(100) NOT NULL PRIMARY KEY,\n  aplicada_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;\n\n";
foreach (array_keys(Yv\Migraciones::archivos()) as $version) {
  echo "INSERT IGNORE INTO schema_migraciones (version) VALUES ('$version');\n";
}
