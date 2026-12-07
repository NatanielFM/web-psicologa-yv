<?php
// Configuración de la app. Copiá este archivo como config.php y completalo.
// - En local: config.php va en la raíz del repo (está en .gitignore). `php dev/preparar.php` lo crea solo.
// - En Hostinger: config.php va en domains/<dominio>/config.php, FUERA de public_html. Nunca se sube al repo.
// Los valores del negocio (duración, precios, alias, etc.) NO van acá: se editan desde el panel /admin.
return [
  // local | test | produccion. En produccion no se muestran errores y el seed se niega a correr.
  'entorno' => 'local',

  // Dirección pública del sitio, sin barra final (se usa en enlaces y en el .ics).
  'public_url' => 'http://localhost:8080',

  // Base de datos. En Hostinger: hPanel → Bases de datos → Administración (host suele ser "localhost").
  'db' => [
    'host' => '127.0.0.1',
    'puerto' => 3307,
    'nombre' => 'yv_dev',
    'nombre_test' => 'yv_test', // solo local: base que usan los tests
    'usuario' => 'yv',
    'clave' => '',
  ],

  // Hash de la contraseña del panel. Generalo con:  php app/scripts/hash-password.php
  // En local, dev/preparar.php la deja en "panel-local-2026" (solo para tu computadora; en Hostinger poné otra).
  'admin_password_hash' => '',
  // Solo local: contraseña que usan los tests ("panel-test-2026", ver tests/datos-test.php).
  'admin_password_hash_test' => '',

  // Texto aleatorio largo (64+ caracteres). Se usa para hashear IPs. Generalo con:
  //   php -r "echo bin2hex(random_bytes(32));"
  'app_secret' => '',

  // Carpeta para las sesiones del panel, fuera de public_html. Vacío = carpeta "sesiones" junto a config.php.
  'sesiones_dir' => '',

  // Emails: preparados pero desactivados. Ver README → "Activar los emails".
  'email' => [
    'enabled' => false,
    'smtp_host' => '',
    'smtp_puerto' => 465,
    'smtp_usuario' => '',
    'smtp_clave' => '',
    'remitente' => '',       // ej. turnos@yamilavolpepsico.com
    'profesional' => '',     // a quién avisar de turnos nuevos
  ],
];
