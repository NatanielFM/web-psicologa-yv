<?php
declare(strict_types=1);

// Prepara el entorno local una sola vez (con .\dev\mysql.ps1 corriendo):
// crea las bases yv_dev y yv_test, el usuario "yv" con permisos solo sobre ellas, y config.php si no existe.
// Uso: php dev/preparar.php
if (PHP_SAPI !== 'cli') exit;

$raiz = dirname(__DIR__);
$rutaConfig = "$raiz/config.php";
$clave = bin2hex(random_bytes(16));

if (is_file($rutaConfig)) {
  $clave = (require $rutaConfig)['db']['clave'];
  echo "config.php ya existe: uso su contraseña de base.\n";
} else {
  $texto = file_get_contents("$raiz/config.example.php");
  $texto = str_replace("'clave' => '',\n  ],\n\n  // Hash", "'clave' => '$clave',\n  ],\n\n  // Hash", $texto);
  $texto = str_replace("'app_secret' => '',", "'app_secret' => '" . bin2hex(random_bytes(32)) . "',", $texto);
  file_put_contents($rutaConfig, $texto);
  echo "Creado config.php\n";
}

// Contraseñas del panel para local y tests (valores de prueba, nunca los de producción).
$texto = file_get_contents($rutaConfig);
if (!str_contains($texto, "'admin_password_hash_test'")) {
  $texto = str_replace("  'admin_password_hash' => '',\n", "  'admin_password_hash' => '',\n  'admin_password_hash_test' => '',\n", $texto);
}
$texto = str_replace("'admin_password_hash' => '',", "'admin_password_hash' => '" . password_hash('panel-local-2026', PASSWORD_DEFAULT) . "',", $texto);
$texto = str_replace("'admin_password_hash_test' => '',", "'admin_password_hash_test' => '" . password_hash('panel-test-2026', PASSWORD_DEFAULT) . "',", $texto);
file_put_contents($rutaConfig, $texto);

// root sin contraseña solo existe en la instancia local de dev/mysql.ps1
$root = new PDO('mysql:host=127.0.0.1;port=3307', 'root', '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$root->exec("CREATE USER IF NOT EXISTS 'yv'@'127.0.0.1' IDENTIFIED BY " . $root->quote($clave));
$root->exec("ALTER USER 'yv'@'127.0.0.1' IDENTIFIED BY " . $root->quote($clave));
foreach (['yv_dev', 'yv_test'] as $base) {
  $root->exec("CREATE DATABASE IF NOT EXISTS $base CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
  // Mismos permisos que da Hostinger sobre su base: todo dentro de la base, nada global.
  $root->exec("GRANT ALL PRIVILEGES ON $base.* TO 'yv'@'127.0.0.1'");
}
echo "Bases yv_dev y yv_test listas. Siguiente: php app/scripts/migrar.php && php app/scripts/seed.php\n";
