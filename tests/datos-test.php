<?php
declare(strict_types=1);

/** Contraseña del panel en los tests (su hash está en config.php → admin_password_hash_test, lo pone dev/preparar.php). */
const CLAVE_PANEL_TEST = 'panel-test-2026';

/**
 * Deja la base de tests (yv_test) en un estado conocido: sin turnos ni bloqueos, configuración fija
 * y todos los días de 08:00 a 20:00 en las dos modalidades. Lo usan los tests de integración y los e2e.
 */
function prepararBaseDeTest(PDO $pdo): void
{
  if (Yv\Config::get()['entorno'] !== 'test') throw new RuntimeException('Solo se puede resetear la base de tests');
  Yv\Migraciones::aplicar($pdo);
  $pdo->exec('DELETE FROM turnos');
  $pdo->exec('DELETE FROM franjas');
  $pdo->exec('DELETE FROM bloqueos');
  $pdo->exec('DELETE FROM login_intentos');
  $pdo->exec("UPDATE configuracion SET duracion_min = 50, pausa_min = 10, anticipacion_min_h = 24, ventana_dias = 30,
    precio_virtual = 50000, precio_presencial = 45000, plazo_pago_h = 12, transf_alias = 'alias.prueba',
    transf_cvu = '0000003100000000000001', transf_titular = 'Titular Prueba', direccion = 'Calle Falsa 123',
    link_videollamada = 'https://meet.example/abc', whatsapp = '5493764000000'");
  $st = $pdo->prepare("INSERT INTO franjas (dia_semana, desde, hasta) VALUES (?, '08:00', '20:00')");
  foreach (range(1, 7) as $dia) $st->execute([$dia]);
}
