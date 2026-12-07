<?php
declare(strict_types=1);

// Genera el hash de la contraseña del panel para pegarlo en config.php (admin_password_hash).
// Uso: php app/scripts/hash-password.php   (la contraseña se ve mientras se escribe: hacelo sin nadie mirando)
if (PHP_SAPI !== 'cli') exit;

fwrite(STDOUT, 'Contraseña nueva (mínimo 12 caracteres): ');
$clave = rtrim((string) fgets(STDIN), "\r\n");
if (mb_strlen($clave) < 12) {
  fwrite(STDERR, "Muy corta: usá al menos 12 caracteres.\n");
  exit(1);
}
echo password_hash($clave, PASSWORD_DEFAULT) . PHP_EOL;
