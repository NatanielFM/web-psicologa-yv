<?php
declare(strict_types=1);

// Cron de hPanel (cada 15 minutos, por ejemplo):
//   /usr/bin/php /home/<usuario>/domains/<dominio>/app/scripts/vencer.php
// Pasa a VENCIDO los turnos virtuales cuyo plazo para pagar terminó y limpia intentos de login viejos.
// Es solo orden: la disponibilidad ya ignora los pendientes vencidos aunque este script no corra.
if (PHP_SAPI !== 'cli') exit;
require __DIR__ . '/../bootstrap.php';

$pdo = Yv\Db::pdo();
$ahora = Yv\Tiempo::ahora();
$vencidos = Yv\Turnos::vencerPendientes($pdo, $ahora);
$pdo->prepare('DELETE FROM login_intentos WHERE creado_en < ?')->execute([Yv\Tiempo::aDb($ahora->modify('-1 day'))]);
$sesiones = Yv\Auth::limpiarSesiones();
echo Yv\Tiempo::iso($ahora) . " · turnos vencidos: $vencidos · sesiones viejas borradas: $sesiones" . PHP_EOL;
