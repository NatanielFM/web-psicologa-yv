<?php
declare(strict_types=1);

// Proceso aparte para el test de concurrencia: espera un instante común y reserva.
// Uso: php trabajador-reserva.php <inicio ISO> <telefono> <arranque microtime> <ahora UTC 'Y-m-d H:i:s'>
// Imprime el código del turno o el error.
require __DIR__ . '/../../app/bootstrap.php';

[, $inicio, $telefono, $arranque, $ahora] = $argv;
$pdo = Yv\Db::conectar(); // conectar antes de esperar, para que la carrera sea solo la reserva
while (microtime(true) < (float) $arranque) usleep(100);

try {
  $t = Yv\Turnos::reservar($pdo, [
    'modalidad' => 'VIRTUAL', 'inicio' => $inicio, 'nombre' => 'Carrera Prueba', 'telefono' => $telefono,
    'email' => 'carrera@example.com', 'acepta_privacidad' => true,
  ], Yv\Tiempo::desdeDb($ahora), "ip-$telefono");
  echo $t['codigo'];
} catch (Yv\ErrorHttp $e) {
  echo $e->datos['error'];
}
