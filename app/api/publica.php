<?php
declare(strict_types=1);

// Endpoints públicos del flujo de reserva.

use Yv\Config;
use Yv\Db;
use Yv\Disponibilidad;
use Yv\ErrorHttp;
use Yv\Http;
use Yv\Notificar\EmailNotificador;
use Yv\Notificar\WhatsAppEnlace;
use Yv\Pago\TransferenciaManual;
use Yv\Tiempo;
use Yv\Turnos;

/** @var Http $http */

$http->ruta('GET', '/api/reserva', static function (): array {
  $pdo = Db::pdo();
  $c = Turnos::config($pdo);
  $modalidades = $pdo->query('SELECT MAX(acepta_presencial) AS p, MAX(acepta_virtual) AS v FROM franjas')->fetch();
  return [
    'modalidades' => array_values(array_filter([
      $modalidades['p'] ? Disponibilidad::PRESENCIAL : null,
      $modalidades['v'] ? Disponibilidad::VIRTUAL : null,
    ])),
    'duracion_min' => (int) $c['duracion_min'],
    'ventana_dias' => (int) $c['ventana_dias'],
    'precio_presencial' => (int) $c['precio_presencial'],
    'precio_virtual' => (int) $c['precio_virtual'],
    'plazo_pago_h' => (int) $c['plazo_pago_h'],
    'whatsapp' => $c['whatsapp'],
  ];
});

// ?modalidad=VIRTUAL&desde=2026-12-01&hasta=2026-12-31 (fechas argentinas; por defecto, toda la ventana)
$http->ruta('GET', '/api/disponibilidad', static function (): array {
  $modalidad = strtoupper((string) ($_GET['modalidad'] ?? ''));
  if (!in_array($modalidad, [Disponibilidad::PRESENCIAL, Disponibilidad::VIRTUAL], true)) {
    throw new ErrorHttp(400, ['error' => 'modalidad_invalida']);
  }
  $ahora = Tiempo::ahora();
  $hoy = Tiempo::enArgentina($ahora, 'Y-m-d');
  $desde = fecha($_GET['desde'] ?? $hoy);
  $hasta = fecha($_GET['hasta'] ?? Tiempo::local($hoy)->modify('+120 days')->format('Y-m-d'));
  if ($hasta < $desde) throw new ErrorHttp(400, ['error' => 'rango_invalido']);
  $pdo = Db::pdo();
  return [
    'modalidad' => $modalidad,
    'dias' => (object) Turnos::disponibilidad($pdo, $desde, $hasta)->libres($modalidad, $ahora, $desde, $hasta),
  ];
});

$http->ruta('POST', '/api/turnos', static function (): array {
  $pdo = Db::pdo();
  $ip = $_SERVER['REMOTE_ADDR'] ?? '';
  $turno = Turnos::reservar($pdo, Http::cuerpo(), Tiempo::ahora(), hash_hmac('sha256', $ip, Config::get()['app_secret']));
  $config = Turnos::config($pdo);
  EmailNotificador::desdeConfig()->avisar('reservado', $turno, $config);
  return confirmacion($turno, $config);
});

/** Lo que muestra la ventana "Turno reservado". */
function confirmacion(array $t, array $config): array
{
  $presencial = $t['modalidad'] === Disponibilidad::PRESENCIAL;
  return [
    'codigo' => $t['codigo'],
    'modalidad' => $t['modalidad'],
    'estado' => $t['estado'],
    'nombre' => $t['nombre'],
    'inicio' => Tiempo::iso(Tiempo::desdeDb($t['inicio'])),
    'fin' => Tiempo::iso(Tiempo::desdeDb($t['fin'])),
    'cuando' => Tiempo::cuando(Tiempo::desdeDb($t['inicio'])),
    'monto' => (int) $t['monto'],
    'direccion' => $presencial ? $config['direccion'] : null,
    'pago' => $t['estado'] === 'PENDIENTE_PAGO' ? (new TransferenciaManual())->instrucciones($t, $config) : null,
    'whatsapp_url' => (new WhatsAppEnlace())->avisar('reservado', $t, $config),
  ];
}

function fecha(mixed $valor): string
{
  $f = is_string($valor) ? DateTimeImmutable::createFromFormat('!Y-m-d', $valor) : false;
  if (!$f || $f->format('Y-m-d') !== $valor) throw new ErrorHttp(400, ['error' => 'fecha_invalida']);
  return $valor;
}
