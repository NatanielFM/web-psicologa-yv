<?php
declare(strict_types=1);

// Datos de ejemplo para desarrollo: semana tipo, configuración y algunos turnos la semana que viene.
// BORRA turnos, franjas y bloqueos. Se niega a correr en producción.
// Uso: php app/scripts/seed.php   (YV_ENTORNO=test para la base de tests)
if (PHP_SAPI !== 'cli') exit;
require __DIR__ . '/../bootstrap.php';

use Yv\Db;
use Yv\Tiempo;

if (Yv\Config::get()['entorno'] === 'produccion') {
  fwrite(STDERR, "El seed no corre en producción.\n");
  exit(1);
}

$pdo = Db::pdo();
$pdo->exec('DELETE FROM turnos');
$pdo->exec('DELETE FROM franjas');
$pdo->exec('DELETE FROM bloqueos');

$pdo->prepare('UPDATE configuracion SET duracion_min = 50, pausa_min = 10, anticipacion_min_h = 24, ventana_dias = 30,
  precio_virtual = 50000, precio_presencial = 50000, plazo_pago_h = 12,
  transf_alias = ?, transf_cvu = ?, transf_titular = ?, direccion = ?, link_videollamada = ?, whatsapp = ? WHERE id = 1')
  ->execute([
    'licyamilamicaela', '0000003100051994416612', 'Yamila Volpe',
    'Consultorio en el centro de Posadas, Misiones (dirección de ejemplo)',
    'https://meet.google.com/ejemplo-de-enlace',
    '543764882213',
  ]);

// Semana tipo de ejemplo: [día, desde, hasta, presencial, virtual]
$franjas = [
  [1, '09:00', '13:00', 1, 1], [1, '16:00', '20:00', 1, 0],
  [2, '16:00', '20:00', 0, 1],
  [3, '09:00', '13:00', 1, 1], [3, '16:00', '20:00', 1, 0],
  [4, '16:00', '20:00', 1, 1],
  [5, '09:00', '13:00', 0, 1],
];
$insFranja = $pdo->prepare('INSERT INTO franjas (dia_semana, desde, hasta, acepta_presencial, acepta_virtual) VALUES (?, ?, ?, ?, ?)');
foreach ($franjas as $f) $insFranja->execute($f);

$ahora = Tiempo::ahora();
$lunes = Tiempo::local(Tiempo::enArgentina($ahora, 'Y-m-d'))->modify('next monday')->format('Y-m-d');
$dia = fn (int $mas) => Tiempo::local($lunes)->modify("+$mas days")->format('Y-m-d');
$db = fn (string $fecha, string $hora) => Tiempo::aDb(Tiempo::local($fecha, $hora));
$fin = fn (string $fecha, string $hora) => Tiempo::aDb(Tiempo::local($fecha, $hora)->modify('+50 minutes'));

$turnos = [
  // codigo, modalidad, fecha, hora, estado, nombre, telefono, email, monto, vence_en, visto, pagado
  ['YV-1001', 'PRESENCIAL', $dia(3), '18:00', 'CONFIRMADO', 'Mauro Gómez', '5493764000001', 'mauro@example.com', 50000, null, true, false],
  ['YV-1002', 'VIRTUAL', $dia(1), '17:00', 'PENDIENTE_PAGO', 'Lucía Fernández', '5493764000002', 'lucia@example.com', 50000, Tiempo::aDb($ahora->modify('+10 hours')), false, false],
  ['YV-1003', 'VIRTUAL', $dia(0), '10:00', 'CONFIRMADO', 'Sofía Benítez', '5491150000003', 'sofia@example.com', 50000, null, true, true],
  ['YV-1004', 'PRESENCIAL', $dia(2), '16:00', 'CANCELADO', 'Martín Acosta', '5493764000004', 'martin@example.com', 50000, null, true, false],
  ['YV-1005', 'PRESENCIAL', $dia(-7), '09:00', 'REALIZADO', 'Carla Duarte', '5493764000005', 'carla@example.com', 50000, null, true, false],
];
$insTurno = $pdo->prepare('INSERT INTO turnos (codigo, modalidad, inicio, fin, estado, nombre, telefono, email, monto, vence_en,
  origen, privacidad_aceptada_en, visto_en, pago_recibido_en, cancelado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
$ya = Tiempo::aDb($ahora);
foreach ($turnos as [$codigo, $modalidad, $fecha, $hora, $estado, $nombre, $tel, $email, $monto, $vence, $visto, $pagado]) {
  $insTurno->execute([
    $codigo, $modalidad, $db($fecha, $hora), $fin($fecha, $hora), $estado, $nombre, $tel, $email, $monto, $vence,
    'WEB', $ya, $visto ? $ya : null, $pagado ? $ya : null, $estado === 'CANCELADO' ? $ya : null,
  ]);
}

// Feriado de ejemplo: el viernes de la semana que viene, todo el día.
$pdo->prepare('INSERT INTO bloqueos (inicio, fin, motivo) VALUES (?, ?, ?)')
  ->execute([$db($dia(4), '00:00'), $db($dia(5), '00:00'), 'Feriado (ejemplo)']);

echo "Seed listo: semana tipo, configuración, 5 turnos desde el lunes $lunes y un feriado el {$dia(4)}.\n";
