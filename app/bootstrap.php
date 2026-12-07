<?php
declare(strict_types=1);

// Punto de arranque común (web, scripts y tests). Todo en UTC; la hora argentina es solo para mostrar.
date_default_timezone_set('UTC');

spl_autoload_register(static function (string $clase): void {
  if (str_starts_with($clase, 'Yv\\')) {
    $archivo = __DIR__ . '/src/' . str_replace('\\', '/', substr($clase, 3)) . '.php';
    if (is_file($archivo)) require $archivo;
  }
});
