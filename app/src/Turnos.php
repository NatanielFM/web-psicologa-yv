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

  /* ---------------------------------------------------------------------------
     Operaciones del panel. Con turnos cargados o movidos a mano, la profesional decide:
     se puede salir de la disponibilidad (con advertencia), nunca pisar otro turno activo.
     --------------------------------------------------------------------------- */

  /**
   * Turno cargado a mano (por ejemplo, pedido por WhatsApp).
   * @param array $e modalidad, inicio (ISO UTC), nombre, telefono, email?, monto?, pagado? (virtual)
   */
  public static function crearDesdePanel(PDO $pdo, array $e, DateTimeImmutable $ahora, bool $aceptarFuera): array
  {
    $campos = [];
    $modalidad = strtoupper((string) ($e['modalidad'] ?? ''));
    if (!in_array($modalidad, [Disponibilidad::PRESENCIAL, Disponibilidad::VIRTUAL], true)) $campos['modalidad'] = 'Elegí la modalidad.';
    $inicio = Tiempo::desdeIso($e['inicio'] ?? null);
    if (!$inicio) $campos['inicio'] = 'Elegí el día y el horario.';
    $nombre = preg_replace('/\s+/u', ' ', trim((string) ($e['nombre'] ?? '')));
    if (mb_strlen($nombre) < 2 || mb_strlen($nombre) > 120) $campos['nombre'] = 'Escribí el nombre del paciente.';
    $telefono = Telefono::normalizar((string) ($e['telefono'] ?? ''));
    if (!$telefono) $campos['telefono'] = 'Revisá el WhatsApp: código de área y número, por ejemplo 376 4123456.';
    $email = trim((string) ($e['email'] ?? ''));
    if ($email !== '' && (mb_strlen($email) > 160 || !filter_var($email, FILTER_VALIDATE_EMAIL))) $campos['email'] = 'Revisá el email o dejalo vacío.';
    $monto = $e['monto'] ?? null;
    if ($monto !== null && $monto !== '' && (!is_numeric($monto) || (int) $monto < 0 || (int) $monto > 10_000_000)) $campos['monto'] = 'Revisá el monto.';
    if ($campos) throw new ErrorHttp(422, ['error' => 'datos_invalidos', 'mensaje' => 'Revisá los datos marcados.', 'campos' => $campos]);

    return self::enTransaccion($pdo, function () use ($pdo, $modalidad, $inicio, $nombre, $telefono, $email, $monto, $e, $ahora, $aceptarFuera): array {
      self::vencerPendientes($pdo, $ahora);
      $config = self::config($pdo);
      $fin = $inicio->modify('+' . (int) $config['duracion_min'] . ' minutes');
      $etiqueta = Tiempo::cuando($inicio);
      if ($inicio < $ahora) throw self::conflictos([['id' => null, 'mensaje' => "El $etiqueta ya pasó."]]);
      if ($choque = self::turnoQuePisa($pdo, $inicio, $fin, [])) {
        throw self::conflictos([['id' => null, 'mensaje' => "El $etiqueta ya está el turno de {$choque['nombre']}."]]);
      }
      $fecha = Tiempo::enArgentina($inicio, 'Y-m-d');
      if (!$aceptarFuera && !self::disponibilidad($pdo, $fecha, $fecha, $config)->dentroDeDisponibilidad($inicio, $fin, $modalidad)) {
        throw self::fueraDeDisponibilidad([['id' => null, 'mensaje' => "El $etiqueta queda fuera de tu disponibilidad para sesiones " . strtolower($modalidad) . '.']]);
      }
      $virtual = $modalidad === Disponibilidad::VIRTUAL;
      $pagado = !$virtual || ($e['pagado'] ?? false) === true;
      $id = self::insertar($pdo, [
        'modalidad' => $modalidad,
        'inicio' => Tiempo::aDb($inicio),
        'fin' => Tiempo::aDb($fin),
        'estado' => $pagado ? 'CONFIRMADO' : 'PENDIENTE_PAGO',
        'nombre' => $nombre,
        'telefono' => $telefono,
        'email' => $email,
        'monto' => $monto === null || $monto === '' ? (int) ($virtual ? $config['precio_virtual'] : $config['precio_presencial']) : (int) $monto,
        'vence_en' => $pagado ? null : Tiempo::aDb(min($ahora->modify('+' . (int) $config['plazo_pago_h'] . ' hours'), $inicio)),
        'origen' => 'PANEL',
        'visto_en' => Tiempo::aDb($ahora),
        'pago_recibido_en' => $virtual && $pagado ? Tiempo::aDb($ahora) : null,
        'creado_en' => Tiempo::aDb($ahora),
      ]);
      return self::buscar($pdo, $id);
    });
  }

  /**
   * Aplica en una sola transacción los movimientos del tablero. Todo o nada.
   * @param list<array{id: int, inicio: string}> $movimientos inicio en ISO UTC
   * @throws ErrorHttp 409 'conflictos' (pisa otro turno, ya pasó, el turno cambió) · 409 'fuera_de_disponibilidad' si no se aceptó
   * @return list<array> los turnos movidos, ya actualizados
   */
  public static function mover(PDO $pdo, array $movimientos, DateTimeImmutable $ahora, bool $aceptarFuera): array
  {
    $pedidos = [];
    foreach ($movimientos as $m) {
      $id = (int) ($m['id'] ?? 0);
      $inicio = Tiempo::desdeIso($m['inicio'] ?? null);
      if ($id <= 0 || !$inicio) throw new ErrorHttp(422, ['error' => 'datos_invalidos', 'mensaje' => 'Los cambios no tienen el formato esperado.']);
      $pedidos[$id] = $inicio;
    }
    if (!$pedidos || count($pedidos) > 100) throw new ErrorHttp(422, ['error' => 'datos_invalidos', 'mensaje' => 'No hay cambios para guardar.']);

    return self::enTransaccion($pdo, function () use ($pdo, $pedidos, $ahora, $aceptarFuera): array {
      self::vencerPendientes($pdo, $ahora);
      $config = self::config($pdo);
      $conflictos = [];
      $fuera = [];
      $nuevos = [];
      $turnos = [];
      foreach ($pedidos as $id => $inicio) {
        $t = self::buscar($pdo, $id);
        if (!$t || !in_array($t['estado'], self::ACTIVOS, true)) {
          $conflictos[] = ['id' => $id, 'mensaje' => ($t ? "El turno de {$t['nombre']}" : 'Un turno') . ' ya no está activo (se canceló o venció). Actualizá la página.'];
          continue;
        }
        $duracion = Tiempo::desdeDb($t['fin'])->getTimestamp() - Tiempo::desdeDb($t['inicio'])->getTimestamp();
        $turnos[$id] = $t;
        $nuevos[$id] = [$inicio, $inicio->modify("+$duracion seconds")];
      }
      foreach ($nuevos as $id => [$a, $b]) {
        $t = $turnos[$id];
        $destino = "{$t['nombre']} → " . Tiempo::cuando($a);
        if ($a < $ahora) {
          $conflictos[] = ['id' => $id, 'mensaje' => "$destino: ese horario ya pasó."];
          continue;
        }
        // Otro turno activo en ese horario, contando dónde quedan los que también se mueven.
        $choque = self::turnoQuePisa($pdo, $a, $b, array_keys($nuevos));
        foreach ($nuevos as $otro => [$oa, $ob]) {
          if ($otro !== $id && $a < $ob && $oa < $b) $choque = $turnos[$otro];
        }
        if ($choque) {
          $conflictos[] = ['id' => $id, 'mensaje' => "$destino: ya está el turno de {$choque['nombre']}."];
          continue;
        }
        $fecha = Tiempo::enArgentina($a, 'Y-m-d');
        if (!self::disponibilidad($pdo, $fecha, $fecha, $config)->dentroDeDisponibilidad($a, $b, $t['modalidad'])) {
          $fuera[] = ['id' => $id, 'mensaje' => "$destino queda fuera de tu disponibilidad para sesiones " . strtolower($t['modalidad']) . '.'];
        }
      }
      if ($conflictos) throw self::conflictos($conflictos);
      if ($fuera && !$aceptarFuera) throw self::fueraDeDisponibilidad($fuera);

      // Dos pasadas: primero se corren lejos, así intercambiar dos turnos no choca con el índice único.
      $apartar = $pdo->prepare('UPDATE turnos SET inicio = inicio - INTERVAL 500 YEAR, fin = fin - INTERVAL 500 YEAR WHERE id = ?');
      foreach (array_keys($nuevos) as $id) $apartar->execute([$id]);
      $ubicar = $pdo->prepare('UPDATE turnos SET inicio = ?, fin = ?, vence_en = IF(vence_en > ?, ?, vence_en) WHERE id = ?');
      foreach ($nuevos as $id => [$a, $b]) $ubicar->execute([Tiempo::aDb($a), Tiempo::aDb($b), Tiempo::aDb($a), Tiempo::aDb($a), $id]);
      return array_map(fn ($id) => self::buscar($pdo, $id), array_keys($nuevos));
    });
  }

  /** Pago verificado: el turno virtual pasa a CONFIRMADO. Si había vencido, solo si el horario sigue libre. */
  public static function marcarPagoRecibido(PDO $pdo, int $id, DateTimeImmutable $ahora): array
  {
    return self::enTransaccion($pdo, function () use ($pdo, $id, $ahora): array {
      self::vencerPendientes($pdo, $ahora);
      $t = self::buscarOFallar($pdo, $id);
      if ($t['estado'] === 'CONFIRMADO' && $t['pago_recibido_en']) return $t;
      if ($t['modalidad'] !== Disponibilidad::VIRTUAL || !in_array($t['estado'], ['PENDIENTE_PAGO', 'VENCIDO'], true)) {
        throw new ErrorHttp(409, ['error' => 'estado_invalido', 'mensaje' => 'Este turno no está esperando un pago.']);
      }
      self::exigirHorarioLibre($pdo, $t);
      $pdo->prepare("UPDATE turnos SET estado = 'CONFIRMADO', pago_recibido_en = ? WHERE id = ?")->execute([Tiempo::aDb($ahora), $id]);
      return self::buscar($pdo, $id);
    });
  }

  /** Más tiempo para pagar (nunca más allá del inicio). Reactiva un pendiente vencido si el horario sigue libre. */
  public static function extenderPlazo(PDO $pdo, int $id, int $horas, DateTimeImmutable $ahora): array
  {
    if ($horas < 1 || $horas > 168) throw new ErrorHttp(422, ['error' => 'datos_invalidos', 'mensaje' => 'Elegí entre 1 y 168 horas.']);
    return self::enTransaccion($pdo, function () use ($pdo, $id, $horas, $ahora): array {
      self::vencerPendientes($pdo, $ahora);
      $t = self::buscarOFallar($pdo, $id);
      if (!in_array($t['estado'], ['PENDIENTE_PAGO', 'VENCIDO'], true)) {
        throw new ErrorHttp(409, ['error' => 'estado_invalido', 'mensaje' => 'Este turno no está esperando un pago.']);
      }
      $inicio = Tiempo::desdeDb($t['inicio']);
      $base = max($t['vence_en'] ? Tiempo::desdeDb($t['vence_en']) : $ahora, $ahora);
      $vence = min($base->modify("+$horas hours"), $inicio);
      if ($vence <= $ahora) throw new ErrorHttp(409, ['error' => 'ya_empezo', 'mensaje' => 'La sesión ya empezó: no hay plazo para extender.']);
      if ($t['estado'] === 'VENCIDO') self::exigirHorarioLibre($pdo, $t);
      $pdo->prepare("UPDATE turnos SET estado = 'PENDIENTE_PAGO', vence_en = ? WHERE id = ?")->execute([Tiempo::aDb($vence), $id]);
      return self::buscar($pdo, $id);
    });
  }

  /** CANCELADO (baja lógica, libera el horario), REALIZADO o AUSENTE. */
  public static function cambiarEstado(PDO $pdo, int $id, string $estado, DateTimeImmutable $ahora): array
  {
    $t = self::buscarOFallar($pdo, $id);
    $permitidos = [
      'CANCELADO' => ['PENDIENTE_PAGO', 'CONFIRMADO'],
      'REALIZADO' => ['CONFIRMADO', 'AUSENTE'],
      'AUSENTE' => ['CONFIRMADO', 'REALIZADO'],
    ];
    if (!isset($permitidos[$estado])) throw new ErrorHttp(422, ['error' => 'datos_invalidos', 'mensaje' => 'Estado inválido.']);
    if (!in_array($t['estado'], $permitidos[$estado], true)) {
      throw new ErrorHttp(409, ['error' => 'estado_invalido', 'mensaje' => 'Este turno ya no se puede cambiar a ese estado. Actualizá la página.']);
    }
    if ($estado !== 'CANCELADO' && Tiempo::desdeDb($t['inicio']) > $ahora) {
      throw new ErrorHttp(409, ['error' => 'todavia_no', 'mensaje' => 'La sesión todavía no empezó.']);
    }
    $st = $pdo->prepare('UPDATE turnos SET estado = ?, cancelado_en = IF(? = \'CANCELADO\', ?, cancelado_en) WHERE id = ? AND estado = ?');
    $st->execute([$estado, $estado, Tiempo::aDb($ahora), $id, $t['estado']]);
    if ($st->rowCount() !== 1) throw new ErrorHttp(409, ['error' => 'cambio_simultaneo', 'mensaje' => 'El turno cambió mientras tanto. Actualizá la página.']);
    return self::buscar($pdo, $id);
  }

  /** Borrado definitivo: solo para spam o pruebas, nunca un turno con pago registrado. */
  public static function eliminar(PDO $pdo, int $id): void
  {
    self::buscarOFallar($pdo, $id);
    $st = $pdo->prepare('DELETE FROM turnos WHERE id = ? AND pago_recibido_en IS NULL');
    $st->execute([$id]);
    if ($st->rowCount() !== 1) {
      throw new ErrorHttp(409, ['error' => 'pagado', 'mensaje' => 'Este turno tiene un pago registrado: no se elimina, se cancela (queda en el historial).']);
    }
  }

  public static function marcarVisto(PDO $pdo, int $id, DateTimeImmutable $ahora): void
  {
    $pdo->prepare('UPDATE turnos SET visto_en = ? WHERE id = ? AND visto_en IS NULL')->execute([Tiempo::aDb($ahora), $id]);
  }

  private static function buscarOFallar(PDO $pdo, int $id): array
  {
    return self::buscar($pdo, $id) ?? throw new ErrorHttp(404, ['error' => 'no_encontrado', 'mensaje' => 'Ese turno no existe (puede que se haya eliminado).']);
  }

  /** Turno activo que se superpone con [inicio, fin), sin contar los ids indicados. */
  private static function turnoQuePisa(PDO $pdo, DateTimeImmutable $inicio, DateTimeImmutable $fin, array $excluir): ?array
  {
    $st = $pdo->prepare("SELECT * FROM turnos WHERE estado IN ('PENDIENTE_PAGO', 'CONFIRMADO') AND inicio < ? AND fin > ? ORDER BY inicio");
    $st->execute([Tiempo::aDb($fin), Tiempo::aDb($inicio)]);
    foreach ($st->fetchAll() as $t) {
      if (!in_array((int) $t['id'], $excluir, true)) return $t;
    }
    return null;
  }

  private static function exigirHorarioLibre(PDO $pdo, array $t): void
  {
    $choque = self::turnoQuePisa($pdo, Tiempo::desdeDb($t['inicio']), Tiempo::desdeDb($t['fin']), [(int) $t['id']]);
    if ($choque) {
      throw new ErrorHttp(409, ['error' => 'horario_ocupado', 'mensaje' => "Mientras tanto ese horario lo tomó {$choque['nombre']}. Mové este turno a otro horario primero."]);
    }
  }

  private static function conflictos(array $lista): ErrorHttp
  {
    return new ErrorHttp(409, ['error' => 'conflictos', 'mensaje' => 'Hay cambios que no se pueden guardar.', 'conflictos' => $lista]);
  }

  private static function fueraDeDisponibilidad(array $lista): ErrorHttp
  {
    return new ErrorHttp(409, ['error' => 'fuera_de_disponibilidad', 'mensaje' => 'Hay turnos que quedan fuera de tu disponibilidad. ¿Guardar igual?', 'advertencias' => $lista]);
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
