<?php
declare(strict_types=1);

// Ayuda de los tests e2e para tocar la base de tests (yv_test):
//   php tests/e2e/base.php reset          deja la base en el estado conocido de tests/datos-test.php
//   php tests/e2e/base.php sql "<SQL>"    ejecuta una consulta y devuelve las filas en JSON
if (PHP_SAPI !== 'cli') exit;
putenv('YV_ENTORNO=test');
require __DIR__ . '/../../app/bootstrap.php';
require __DIR__ . '/../datos-test.php';

$pdo = Yv\Db::conectar();
match ($argv[1] ?? '') {
  'reset' => prepararBaseDeTest($pdo),
  'sql' => print(json_encode($pdo->query($argv[2])->fetchAll() ?: [], JSON_UNESCAPED_UNICODE)),
  default => throw new InvalidArgumentException('Uso: base.php reset | sql "<SQL>"'),
};
