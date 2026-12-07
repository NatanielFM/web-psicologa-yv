<?php
declare(strict_types=1);

// Aplica las migraciones pendientes.  Uso: php app/scripts/migrar.php   (YV_ENTORNO=test para la base de tests)
if (PHP_SAPI !== 'cli') exit;
require __DIR__ . '/../bootstrap.php';

$hechas = Yv\Migraciones::aplicar(Yv\Db::pdo());
echo $hechas ? 'Aplicadas: ' . implode(', ', $hechas) . PHP_EOL : 'La base ya estaba al día.' . PHP_EOL;
