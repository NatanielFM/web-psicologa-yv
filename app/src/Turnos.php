<?php
declare(strict_types=1);

namespace Yv;

use DateTimeImmutable;
use PDO;
use PDOException;

/**
 * Turnos en la base. Toda creación o movimiento:
 *   1. abre una transacción READ COMMITTED y bloquea la única fila de agenda_lock (SELECT … FOR UPDATE),
 *   2. vence los pendientes con el plazo cumplido (si no, su slot_activo seguiría trabando el índice único),
 *   3. verifica contra la disponibilidad recién leída y recién entonces escribe.
 * El índice único sobre slot_activo es la segunda barrera.
 */
final class Turnos
{
  public const ACTIVOS = ['PENDIENTE_PAGO', 'CONFIRMADO'];
  public const MAX_ACTIVOS_POR_TELEFONO = 3;
  public const MAX_RESERVAS_POR_IP_POR_DIA = 5;

  public static function config(PDO $pdo): array
  {
    return $pdo->query('SELECT * FROM configuracion WHERE id = 1')->fetch();
  }

  /** Disponibilidad con los datos de la base necesarios para un rango de fechas argentinas. */
  public static function disponibilidad(PDO $pdo, string $desde, string $hasta, ?array $config = null): Disponibilidad
  {
    // Un día de margen a cada lado alcanza para cualquier turno que roce el rango.
    $ini = Tiempo::aDb(Tiempo::local($desde)->modify('-1 day'));
    $fin = Tiempo::aDb(Tiempo::local($hasta)->modify('+2 days'));
    $bloqueos = $pdo->prepare('SELECT inicio, fin FROM bloqueos WHERE inicio < ? AND fin > ?');
    $bloqueos->execute([$fin, $ini]);
    $turnos = $pdo->prepare("SELECT inicio, fin, estado, vence_en FROM turnos
      WHERE estado IN ('PENDIENTE_PAGO', 'CONFIRMADO') AND inicio < ? AND fin > ?");
    $turnos->execute([$fin, $ini]);
    return new Disponibilidad(
      $config ?? self::config($pdo),
      $pdo->query('SELECT dia_semana, desde, hasta, acepta_presencial, acepta_virtual FROM franjas')->fetchAll(),
      $bloqueos->fetchAll(),
      $turnos->fetchAll(),
    );
  }

  /** Pasa a VENCIDO los pendientes cuyo plazo ya pasó. La disponibilidad no depende de esto (lo filtra sola). */
  public static function vencerPendientes(PDO $pdo, DateTimeImmutable $ahora): int
  {
    $st = $pdo->prepare("UPDATE turnos SET estado = 'VENCIDO' WHERE estado = 'PENDIENTE_PAGO' AND vence_en <= ?");
    $st->execute([Tiempo::aDb($ahora)]);
    return $st->rowCount();
  }

  public static function buscar(PDO $pdo, int $id): ?array
  {
    $st = $pdo->prepare('SELECT * FROM turnos WHERE id = ?');
    $st->execute([$id]);
    return $st->fetch() ?: null;
  }

  /**
   * Reserva desde la web. Presencial queda CONFIRMADO; virtual queda PENDIENTE_PAGO hasta
   * min(ahora + plazo para pagar, inicio de la sesión).
   * @param array $entrada modalidad, inicio (ISO UTC), nombre, telefono, email, acepta_privacidad
   * @throws ErrorHttp 422 datos inválidos · 409 horario_ocupado (con los horarios libres del día) · 429 límite
   * @return array la fila del turno creado
   */
  public static function reservar(PDO $pdo, array $entrada, DateTimeImmutable $ahora, ?string $ipHash): array
  {
    $d = self::validarReserva($entrada);

    return self::enTransaccion($pdo, function () use ($pdo, $d, $ahora, $ipHash): array {
      self::vencerPendientes($pdo, $ahora);
      $config = self::config($pdo);
      $fecha = Tiempo::enArgentina($d['inicio'], 'Y-m-d');
      $disp = self::disponibilidad($pdo, $fecha, $fecha, $config);
      if (!$disp->estaLibre($d['inicio'], $d['modalidad'], $ahora)) {
        throw self::ocupado($disp->libres($d['modalidad'], $ahora, $fecha, $fecha)[$fecha] ?? []);
      }
      self::controlarLimites($pdo, $d['telefono'], $ipHash, $ahora);

      $virtual = $d['modalidad'] === Disponibilidad::VIRTUAL;
      $venceEn = $virtual ? min($ahora->modify('+' . (int) $config['plazo_pago_h'] . ' hours'), $d['inicio']) : null;
      $id = self::insertar($pdo, [
        'modalidad' => $d['modalidad'],
        'inicio' => Tiempo::aDb($d['inicio']),
        'fin' => Tiempo::aDb($d['inicio']->modify('+' . (int) $config['duracion_min'] . ' minutes')),
        'estado' => $virtual ? 'PENDIENTE_PAGO' : 'CONFIRMADO',
        'nombre' => $d['nombre'],
        'telefono' => $d['telefono'],
        'email' => $d['email'],
        'monto' => (int) ($virtual ? $config['precio_virtual'] : $config['precio_presencial']),
        'vence_en' => $venceEn ? Tiempo::aDb($venceEn) : null,
        'origen' => 'WEB',
        'ip_hash' => $ipHash,
        'privacidad_aceptada_en' => Tiempo::aDb($ahora),
        'creado_en' => Tiempo::aDb($ahora),
      ]);
      return self::buscar($pdo, $id);
    });
  }

  /** @return array{modalidad: string, inicio: DateTimeImmutable, nombre: string, telefono: string, email: string} */
  public static function validarReserva(array $e): array
  {
    if (trim((string) ($e['sitio_web'] ?? '')) !== '') {
      // Honeypot: un campo oculto que solo completan los bots.
      throw new ErrorHttp(400, ['error' => 'solicitud_invalida', 'mensaje' => 'No pudimos procesar la reserva.']);
    }
    $campos = [];
    $modalidad = strtoupper((string) ($e['modalidad'] ?? ''));
    if (!in_array($modalidad, [Disponibilidad::PRESENCIAL, Disponibilidad::VIRTUAL], true)) $campos['modalidad'] = 'Elegí si la sesión es presencial o virtual.';
    $inicio = Tiempo::desdeIso($e['inicio'] ?? null);
    if (!$inicio) $campos['inicio'] = 'Elegí un horario.';
    $nombre = preg_replace('/\s+/u', ' ', trim((string) ($e['nombre'] ?? '')));
    if (mb_strlen($nombre) < 3 || mb_strlen($nombre) > 120 || !str_contains($nombre, ' ')) $campos['nombre'] = 'Escribí tu nombre y apellido.';
    $telefono = Telefono::normalizar((string) ($e['telefono'] ?? ''));
    if (!$telefono) $campos['telefono'] = 'Revisá el número: código de área sin 0 y número sin 15, por ejemplo 376 4123456. Si es del exterior, empezá con +.';
    $email = trim((string) ($e['email'] ?? ''));
    if (mb_strlen($email) > 160 || !filter_var($email, FILTER_VALIDATE_EMAIL)) $campos['email'] = 'Revisá el email, por ejemplo nombre@gmail.com.';
    if (($e['acepta_privacidad'] ?? false) !== true) $campos['acepta_privacidad'] = 'Para reservar necesitás aceptar la política de privacidad.';

    if ($campos) {
      throw new ErrorHttp(422, ['error' => 'datos_invalidos', 'mensaje' => 'Revisá los datos marcados.', 'campos' => $campos]);
    }
    return ['modalidad' => $modalidad, 'inicio' => $inicio, 'nombre' => $nombre, 'telefono' => $telefono, 'email' => $email];
  }

  private static function controlarLimites(PDO $pdo, string $telefono, ?string $ipHash, DateTimeImmutable $ahora): void
  {
    $porTelefono = $pdo->prepare("SELECT COUNT(*) FROM turnos WHERE telefono = ? AND estado IN ('PENDIENTE_PAGO', 'CONFIRMADO') AND inicio > ?");
    $porTelefono->execute([$telefono, Tiempo::aDb($ahora)]);
    if ((int) $porTelefono->fetchColumn() >= self::MAX_ACTIVOS_POR_TELEFONO) {
      throw new ErrorHttp(429, ['error' => 'limite_telefono', 'mensaje' => 'Ya tenés ' . self::MAX_ACTIVOS_POR_TELEFONO . ' turnos reservados con este número. Si necesitás otro, escribime por WhatsApp.']);
    }
    if ($ipHash === null) return;
    $porIp = $pdo->prepare("SELECT COUNT(*) FROM turnos WHERE ip_hash = ? AND creado_en > ?");
    $porIp->execute([$ipHash, Tiempo::aDb($ahora->modify('-1 day'))]);
    if ((int) $porIp->fetchColumn() >= self::MAX_RESERVAS_POR_IP_POR_DIA) {
      throw new ErrorHttp(429, ['error' => 'limite_ip', 'mensaje' => 'Se hicieron demasiadas reservas desde esta conexión. Probá mañana o escribime por WhatsApp.']);
    }
  }

  /** Inserta con un código YV-NNNN nuevo. */
  private static function insertar(PDO $pdo, array $fila): int
  {
    $columnas = implode(', ', array_keys($fila));
    $marcas = implode(', ', array_fill(0, count($fila), '?'));
    $st = $pdo->prepare("INSERT INTO turnos (codigo, $columnas) VALUES (?, $marcas)");
    // shortcut: 9.000 códigos posibles y se reintenta si se repite; si algún día hay miles de turnos, pasar a 5 dígitos.
    for ($intento = 1; ; $intento++) {
      try {
        $st->execute(['YV-' . random_int(1000, 9999), ...array_values($fila)]);
        return (int) $pdo->lastInsertId();
      } catch (PDOException $e) {
        if ($intento < 30 && self::esDuplicado($e, 'turnos_codigo')) continue;
        throw $e;
      }
    }
  }

  /** Corre $trabajo con la agenda bloqueada. Un choque con el índice único se informa como horario ocupado. */
  private static function enTransaccion(PDO $pdo, callable $trabajo): mixed
  {
    $pdo->exec('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    $pdo->beginTransaction();
    try {
      $pdo->query('SELECT id FROM agenda_lock WHERE id = 1 FOR UPDATE')->fetchAll();
      $resultado = $trabajo();
      $pdo->commit();
      return $resultado;
    } catch (\Throwable $e) {
      $pdo->rollBack();
      if ($e instanceof PDOException && self::esDuplicado($e, 'turnos_slot_activo')) throw self::ocupado([]);
      throw $e;
    }
  }

  private static function ocupado(array $horariosDelDia): ErrorHttp
  {
    return new ErrorHttp(409, [
      'error' => 'horario_ocupado',
      'mensaje' => 'Ese horario se acaba de ocupar. Elegí otro de la lista actualizada.',
      'horarios' => $horariosDelDia,
    ]);
  }

  private static function esDuplicado(PDOException $e, string $indice): bool
  {
    return ($e->errorInfo[1] ?? null) === 1062 && str_contains($e->getMessage(), $indice);
  }
}
