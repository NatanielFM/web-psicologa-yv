<?php
declare(strict_types=1);

// Endpoints del panel /admin. Todos exigen sesión; los que modifican datos, además el token CSRF (cabecera X-CSRF).

use Yv\Ajustes;
use Yv\Auth;
use Yv\Config;
use Yv\Db;
use Yv\Disponibilidad;
use Yv\ErrorHttp;
use Yv\Http;
use Yv\Notificar\EmailNotificador;
use Yv\Notificar\WhatsAppEnlace;
use Yv\Tiempo;
use Yv\Turnos;

/** @var Http $http */

$http->ruta('POST', '/api/admin/login', static function (): array {
  $clave = (string) (Http::cuerpo()['clave'] ?? '');
  $ip = hash_hmac('sha256', $_SERVER['REMOTE_ADDR'] ?? '', Config::get()['app_secret']);
  $csrf = Auth::login(Db::pdo(), $clave, $ip, Tiempo::ahora());
  return ['csrf' => $csrf] + datosDelPanel();
});

$http->ruta('POST', '/api/admin/logout', static function (): array {
  Auth::logout();
  return ['ok' => true];
});

$http->ruta('GET', '/api/admin/sesion', static function (): array {
  if (!Auth::autenticada()) return ['autenticada' => false];
  return ['autenticada' => true, 'csrf' => Auth::csrf()] + datosDelPanel();
});

// Tablero: la semana que contiene ?desde=AAAA-MM-DD (lunes a domingo, hora argentina).
$http->ruta('GET', '/api/admin/semana', static function (): array {
  Auth::requerir(false);
  $pdo = Db::pdo();
  $ahora = Tiempo::ahora();
  Turnos::vencerPendientes($pdo, $ahora);
  $base = (string) ($_GET['desde'] ?? Tiempo::enArgentina($ahora, 'Y-m-d'));
  $lunes = Tiempo::local(fechaAdmin($base))->modify('monday this week')->format('Y-m-d');
  $domingo = Tiempo::local($lunes)->modify('+6 days')->format('Y-m-d');
  $config = Turnos::config($pdo);
  $disp = Turnos::disponibilidad($pdo, $lunes, $domingo, $config);

  $bloqueos = $pdo->prepare('SELECT inicio, fin, motivo FROM bloqueos WHERE inicio < ? AND fin > ? ORDER BY inicio');
  $dias = [];
  for ($i = 0; $i < 7; $i++) {
    $fecha = Tiempo::local($lunes)->modify("+$i days")->format('Y-m-d');
    $presencial = array_map(fn ($t) => $t->getTimestamp(), $disp->grillaDelDia($fecha, Disponibilidad::PRESENCIAL));
    $virtual = array_map(fn ($t) => $t->getTimestamp(), $disp->grillaDelDia($fecha, Disponibilidad::VIRTUAL));
    $bloqueos->execute([Tiempo::aDb(Tiempo::local($fecha)->modify('+1 day')), Tiempo::aDb(Tiempo::local($fecha))]);
    $dias[] = [
      'fecha' => $fecha,
      'horarios' => array_map(fn ($t) => [
        'inicio' => Tiempo::iso($t),
        'hora' => Tiempo::enArgentina($t, 'H:i'),
        'presencial' => in_array($t->getTimestamp(), $presencial, true),
        'virtual' => in_array($t->getTimestamp(), $virtual, true),
      ], $disp->grillaDelDia($fecha)),
      'bloqueos' => array_map(fn ($b) => [
        'desde' => Tiempo::iso(Tiempo::desdeDb($b['inicio'])),
        'hasta' => Tiempo::iso(Tiempo::desdeDb($b['fin'])),
        'motivo' => $b['motivo'],
      ], $bloqueos->fetchAll()),
    ];
  }
  $turnos = $pdo->prepare("SELECT * FROM turnos WHERE inicio >= ? AND inicio < ?
    AND estado IN ('PENDIENTE_PAGO', 'CONFIRMADO', 'REALIZADO', 'AUSENTE') ORDER BY inicio");
  $turnos->execute([Tiempo::aDb(Tiempo::local($lunes)), Tiempo::aDb(Tiempo::local($domingo)->modify('+1 day'))]);
  return [
    'desde' => $lunes,
    'hoy' => Tiempo::enArgentina($ahora, 'Y-m-d'),
    'dias' => $dias,
    'turnos' => array_map(fn ($t) => turnoJson($t, $config), $turnos->fetchAll()),
    'contadores' => contadores($pdo, $ahora),
  ];
});

// Lista: ?filtro=proximos|nuevos|pagos (por defecto próximos) o ?q=nombre (busca en todo el historial).
$http->ruta('GET', '/api/admin/turnos', static function (): array {
  Auth::requerir(false);
  $pdo = Db::pdo();
  $ahora = Tiempo::ahora();
  Turnos::vencerPendientes($pdo, $ahora);
  $q = trim((string) ($_GET['q'] ?? ''));
  $ya = Tiempo::aDb($ahora);
  if ($q !== '') {
    $st = $pdo->prepare('SELECT * FROM turnos WHERE nombre LIKE ? ORDER BY inicio DESC LIMIT 100');
    $st->execute(['%' . addcslashes($q, '%_\\') . '%']);
  } else {
    $filtro = (string) ($_GET['filtro'] ?? 'proximos');
    $sql = [
      'proximos' => "SELECT * FROM turnos WHERE estado IN ('PENDIENTE_PAGO', 'CONFIRMADO') AND fin > ? ORDER BY inicio LIMIT 200",
      'nuevos' => "SELECT * FROM turnos WHERE origen = 'WEB' AND visto_en IS NULL AND estado IN ('PENDIENTE_PAGO', 'CONFIRMADO') AND fin > ? ORDER BY inicio",
      'pagos' => "SELECT * FROM turnos WHERE estado = 'PENDIENTE_PAGO' AND vence_en > ? ORDER BY vence_en",
    ][$filtro] ?? throw new ErrorHttp(400, ['error' => 'filtro_invalido']);
    $st = $pdo->prepare($sql);
    $st->execute([$ya]);
  }
  $config = Turnos::config($pdo);
  return ['turnos' => array_map(fn ($t) => turnoJson($t, $config), $st->fetchAll()), 'contadores' => contadores($pdo, $ahora)];
});

$http->ruta('GET', '/api/admin/turnos/(?<id>\d+)', static function (string $id): array {
  Auth::requerir(false);
  $pdo = Db::pdo();
  $t = Turnos::buscar($pdo, (int) $id) ?? throw new ErrorHttp(404, ['error' => 'no_encontrado', 'mensaje' => 'Ese turno no existe.']);
  return ['turno' => turnoJson($t, Turnos::config($pdo))];
});

$http->ruta('POST', '/api/admin/turnos', static function (): array {
  Auth::requerir(true);
  $pdo = Db::pdo();
  $e = Http::cuerpo();
  $t = Turnos::crearDesdePanel($pdo, $e, Tiempo::ahora(), ($e['aceptar_fuera'] ?? false) === true);
  return ['turno' => turnoJson($t, Turnos::config($pdo))];
});

$http->ruta('POST', '/api/admin/turnos/mover', static function (): array {
  Auth::requerir(true);
  $pdo = Db::pdo();
  $e = Http::cuerpo();
  $movidos = Turnos::mover($pdo, (array) ($e['movimientos'] ?? []), Tiempo::ahora(), ($e['aceptar_fuera'] ?? false) === true);
  $config = Turnos::config($pdo);
  foreach ($movidos as $t) EmailNotificador::desdeConfig()->avisar('reprogramado', $t, $config);
  return ['turnos' => array_map(fn ($t) => turnoJson($t, $config) + ['aviso_whatsapp' => (new WhatsAppEnlace())->avisar('reprogramado', $t, $config)], $movidos)];
});

$http->ruta('POST', '/api/admin/turnos/(?<id>\d+)/(?<accion>[a-z-]+)', static function (string $id, string $accion): array {
  Auth::requerir(true);
  $pdo = Db::pdo();
  $ahora = Tiempo::ahora();
  $aviso = null;
  $e = $accion === 'visto' || $accion === 'pago-recibido' ? [] : Http::cuerpo();
  switch ($accion) {
    case 'visto':
      Turnos::marcarVisto($pdo, (int) $id, $ahora);
      $t = Turnos::buscar($pdo, (int) $id);
      break;
    case 'pago-recibido':
      $t = Turnos::marcarPagoRecibido($pdo, (int) $id, $ahora);
      $aviso = 'pago_confirmado';
      break;
    case 'extender-plazo':
      $t = Turnos::extenderPlazo($pdo, (int) $id, (int) ($e['horas'] ?? 0), $ahora);
      break;
    case 'estado':
      $t = Turnos::cambiarEstado($pdo, (int) $id, strtoupper((string) ($e['estado'] ?? '')), $ahora);
      if ($t['estado'] === 'CANCELADO') $aviso = 'cancelado';
      break;
    default:
      throw new ErrorHttp(404, ['error' => 'no_encontrado']);
  }
  $config = Turnos::config($pdo);
  if ($aviso) EmailNotificador::desdeConfig()->avisar($aviso, $t, $config);
  return ['turno' => turnoJson($t, $config), 'aviso_whatsapp' => $aviso ? (new WhatsAppEnlace())->avisar($aviso, $t, $config) : null];
});

$http->ruta('DELETE', '/api/admin/turnos/(?<id>\d+)', static function (string $id): array {
  Auth::requerir(true);
  Turnos::eliminar(Db::pdo(), (int) $id);
  return ['ok' => true];
});

/* ---------- Disponibilidad y configuración ---------- */

$http->ruta('GET', '/api/admin/disponibilidad', static function (): array {
  Auth::requerir(false);
  return datosDisponibilidad(Db::pdo());
});

$http->ruta('PUT', '/api/admin/franjas', static function (): array {
  Auth::requerir(true);
  $pdo = Db::pdo();
  Ajustes::guardarFranjas($pdo, (array) (Http::cuerpo()['franjas'] ?? []));
  return datosDisponibilidad($pdo);
});

$http->ruta('POST', '/api/admin/bloqueos', static function (): array {
  Auth::requerir(true);
  $pdo = Db::pdo();
  Ajustes::crearBloqueo($pdo, Http::cuerpo(), Tiempo::ahora());
  return datosDisponibilidad($pdo);
});

$http->ruta('DELETE', '/api/admin/bloqueos/(?<id>\d+)', static function (string $id): array {
  Auth::requerir(true);
  $pdo = Db::pdo();
  Ajustes::borrarBloqueo($pdo, (int) $id);
  return datosDisponibilidad($pdo);
});

$http->ruta('GET', '/api/admin/configuracion', static function (): array {
  Auth::requerir(false);
  return ['config' => configEditable(Turnos::config(Db::pdo()))];
});

$http->ruta('PUT', '/api/admin/configuracion', static function (): array {
  Auth::requerir(true);
  $pdo = Db::pdo();
  $config = Ajustes::guardarConfig($pdo, Http::cuerpo());
  return ['config' => configEditable($config), 'fuera' => fueraJson($pdo)] + datosDelPanel();
});

function datosDisponibilidad(PDO $pdo): array
{
  $ahora = Tiempo::ahora();
  return [
    'franjas' => array_map(fn ($f) => [
      'dia_semana' => (int) $f['dia_semana'], 'desde' => $f['desde'], 'hasta' => $f['hasta'],
      'acepta_presencial' => (bool) $f['acepta_presencial'], 'acepta_virtual' => (bool) $f['acepta_virtual'],
    ], Ajustes::franjas($pdo)),
    'bloqueos' => array_map(fn ($b) => bloqueoJson($b), Ajustes::bloqueos($pdo, $ahora)),
    'fuera' => fueraJson($pdo),
  ];
}

/** Turnos activos por venir que quedaron fuera de la disponibilidad (se avisan, no se tocan). */
function fueraJson(PDO $pdo): array
{
  $config = Turnos::config($pdo);
  return array_map(fn ($t) => turnoJson($t, $config), Ajustes::turnosFueraDeDisponibilidad($pdo, Tiempo::ahora()));
}

function bloqueoJson(array $b): array
{
  $inicio = Tiempo::desdeDb($b['inicio']);
  $fin = Tiempo::desdeDb($b['fin']);
  $diasCompletos = Tiempo::enArgentina($inicio, 'H:i') === '00:00' && Tiempo::enArgentina($fin, 'H:i') === '00:00';
  $ultimo = $fin->modify('-1 minute');
  $dia = fn (DateTimeImmutable $t) => Tiempo::DIAS[(int) Tiempo::enArgentina($t, 'N')] . ' ' . Tiempo::enArgentina($t, 'd/m');
  $texto = match (true) {
    !$diasCompletos => ucfirst($dia($inicio)) . ' de ' . Tiempo::enArgentina($inicio, 'H:i') . ' a ' . Tiempo::enArgentina($fin, 'H:i'),
    Tiempo::enArgentina($inicio, 'Y-m-d') === Tiempo::enArgentina($ultimo, 'Y-m-d') => ucfirst($dia($inicio)),
    default => 'Del ' . $dia($inicio) . ' al ' . $dia($ultimo),
  };
  return ['id' => (int) $b['id'], 'inicio' => Tiempo::iso($inicio), 'fin' => Tiempo::iso($fin), 'motivo' => $b['motivo'], 'texto' => $texto];
}

function configEditable(array $c): array
{
  $claves = ['duracion_min', 'pausa_min', 'anticipacion_min_h', 'ventana_dias', 'precio_virtual', 'precio_presencial', 'plazo_pago_h',
    'transf_alias', 'transf_cvu', 'transf_titular', 'direccion', 'link_videollamada', 'whatsapp'];
  $out = array_intersect_key($c, array_flip($claves));
  foreach (['duracion_min', 'pausa_min', 'anticipacion_min_h', 'ventana_dias', 'precio_virtual', 'precio_presencial', 'plazo_pago_h'] as $n) $out[$n] = (int) $out[$n];
  return $out;
}

/** Lo que el panel necesita saber de la configuración (precios, duración, plazo). */
function datosDelPanel(): array
{
  $c = Turnos::config(Db::pdo());
  return ['config' => [
    'duracion_min' => (int) $c['duracion_min'],
    'precio_presencial' => (int) $c['precio_presencial'],
    'precio_virtual' => (int) $c['precio_virtual'],
    'plazo_pago_h' => (int) $c['plazo_pago_h'],
  ]];
}

function contadores(PDO $pdo, DateTimeImmutable $ahora): array
{
  $st = $pdo->prepare("SELECT
      SUM(origen = 'WEB' AND visto_en IS NULL AND estado IN ('PENDIENTE_PAGO', 'CONFIRMADO') AND fin > ?) AS nuevos,
      SUM(estado = 'PENDIENTE_PAGO' AND vence_en > ?) AS pagos
    FROM turnos");
  $ya = Tiempo::aDb($ahora);
  $st->execute([$ya, $ya]);
  $r = $st->fetch();
  return ['nuevos' => (int) $r['nuevos'], 'pagos' => (int) $r['pagos']];
}

function turnoJson(array $t, array $config): array
{
  $inicio = Tiempo::desdeDb($t['inicio']);
  $vence = $t['vence_en'] ? Tiempo::desdeDb($t['vence_en']) : null;
  return [
    'id' => (int) $t['id'],
    'codigo' => $t['codigo'],
    'modalidad' => $t['modalidad'],
    'estado' => $t['estado'],
    'nombre' => $t['nombre'],
    'telefono' => $t['telefono'],
    'email' => $t['email'],
    'monto' => $t['monto'] === null ? null : (int) $t['monto'],
    'inicio' => Tiempo::iso($inicio),
    'fin' => Tiempo::iso(Tiempo::desdeDb($t['fin'])),
    'fecha' => Tiempo::enArgentina($inicio, 'Y-m-d'),
    'hora' => Tiempo::enArgentina($inicio, 'H:i'),
    'cuando' => Tiempo::cuando($inicio),
    'vence_en' => $vence ? Tiempo::iso($vence) : null,
    'vence_cuando' => $vence ? Tiempo::cuando($vence) : null,
    'origen' => $t['origen'],
    'nuevo' => $t['origen'] === 'WEB' && $t['visto_en'] === null,
    'pagado' => $t['pago_recibido_en'] !== null,
    'creado_en' => Tiempo::iso(Tiempo::desdeDb($t['creado_en'])),
    'whatsapp' => WhatsAppEnlace::enlace($t['telefono'], ''),
  ];
}

function fechaAdmin(string $valor): string
{
  $f = DateTimeImmutable::createFromFormat('!Y-m-d', $valor);
  if (!$f || $f->format('Y-m-d') !== $valor) throw new ErrorHttp(400, ['error' => 'fecha_invalida']);
  return $valor;
}
