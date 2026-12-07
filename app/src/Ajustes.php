<?php
declare(strict_types=1);

namespace Yv;

use DateTimeImmutable;
use PDO;

/**
 * Disponibilidad (semana tipo y bloqueos) y configuración del negocio, editables desde el panel.
 * Cambiar la disponibilidad nunca toca los turnos: solo informa cuáles quedan afuera.
 */
final class Ajustes
{
  /** Campos de `configuracion` editables: nombre => [mínimo, máximo] para números, null para textos. */
  private const NUMEROS = [
    'duracion_min' => [10, 240, 'La duración va de 10 a 240 minutos.'],
    'pausa_min' => [0, 120, 'La pausa va de 0 a 120 minutos.'],
    'anticipacion_min_h' => [0, 720, 'La anticipación va de 0 a 720 horas.'],
    'ventana_dias' => [1, 365, 'Los días hacia adelante van de 1 a 365.'],
    'precio_virtual' => [0, 10_000_000, 'Revisá el precio.'],
    'precio_presencial' => [0, 10_000_000, 'Revisá el precio.'],
    'plazo_pago_h' => [1, 168, 'El plazo para pagar va de 1 a 168 horas.'],
  ];

  /** @return list<array> franjas ordenadas como las devuelve la base */
  public static function franjas(PDO $pdo): array
  {
    return $pdo->query('SELECT id, dia_semana, TIME_FORMAT(desde, "%H:%i") AS desde, TIME_FORMAT(hasta, "%H:%i") AS hasta,
      acepta_presencial, acepta_virtual FROM franjas ORDER BY dia_semana, desde')->fetchAll();
  }

  /**
   * Reemplaza la semana tipo completa.
   * @param list<array{dia_semana: int, desde: string, hasta: string, acepta_presencial: bool, acepta_virtual: bool}> $franjas
   */
  public static function guardarFranjas(PDO $pdo, array $franjas): void
  {
    $errores = [];
    $limpias = [];
    foreach (array_values($franjas) as $i => $f) {
      $dia = (int) ($f['dia_semana'] ?? 0);
      $desde = (string) ($f['desde'] ?? '');
      $hasta = (string) ($f['hasta'] ?? '');
      $p = ($f['acepta_presencial'] ?? false) === true;
      $v = ($f['acepta_virtual'] ?? false) === true;
      $nombre = Tiempo::DIAS[$dia] ?? 'un día';
      if ($dia < 1 || $dia > 7) $errores[] = ['indice' => $i, 'mensaje' => 'Día inválido.'];
      elseif (!self::esHora($desde) || !self::esHora($hasta) || $desde >= $hasta) $errores[] = ['indice' => $i, 'mensaje' => "Revisá el horario del $nombre: el inicio tiene que ser antes del fin."];
      elseif (!$p && !$v) $errores[] = ['indice' => $i, 'mensaje' => "Elegí al menos una modalidad para la franja del $nombre de $desde a $hasta."];
      else $limpias[] = [$dia, $desde, $hasta, (int) $p, (int) $v, $i];
    }
    // Dos franjas del mismo día que se pisan confunden: se pide unirlas.
    usort($limpias, fn ($a, $b) => [$a[0], $a[1]] <=> [$b[0], $b[1]]);
    for ($k = 1; $k < count($limpias); $k++) {
      [$diaAnterior, $desdeAnterior, $hastaAnterior] = $limpias[$k - 1];
      [$dia, $desde, $hasta, , , $indice] = $limpias[$k];
      if ($dia === $diaAnterior && $desde < $hastaAnterior) {
        $errores[] = ['indice' => $indice, 'mensaje' => 'El ' . Tiempo::DIAS[$dia] . " tiene dos franjas que se pisan ({$desdeAnterior}–{$hastaAnterior} y {$desde}–{$hasta}). Unilas en una sola."];
      }
    }
    if ($errores) throw new ErrorHttp(422, ['error' => 'datos_invalidos', 'mensaje' => $errores[0]['mensaje'], 'errores' => $errores]);

    $pdo->beginTransaction();
    try {
      $pdo->exec('DELETE FROM franjas');
      $st = $pdo->prepare('INSERT INTO franjas (dia_semana, desde, hasta, acepta_presencial, acepta_virtual) VALUES (?, ?, ?, ?, ?)');
      foreach ($limpias as [$dia, $desde, $hasta, $p, $v]) $st->execute([$dia, $desde, $hasta, $p, $v]);
      $pdo->commit();
    } catch (\Throwable $e) {
      $pdo->rollBack();
      throw $e;
    }
  }

  /** @return list<array> bloqueos que todavía no terminaron */
  public static function bloqueos(PDO $pdo, DateTimeImmutable $ahora): array
  {
    $st = $pdo->prepare('SELECT * FROM bloqueos WHERE fin > ? ORDER BY inicio');
    $st->execute([Tiempo::aDb($ahora)]);
    return $st->fetchAll();
  }

  /**
   * Bloquea días completos (desde–hasta, inclusive) o, si se indican horas, un tramo de un solo día.
   * @param array $e desde, hasta (AAAA-MM-DD), hora_desde?, hora_hasta? (HH:MM), motivo?
   */
  public static function crearBloqueo(PDO $pdo, array $e, DateTimeImmutable $ahora): array
  {
    $desde = (string) ($e['desde'] ?? '');
    $hasta = (string) ($e['hasta'] ?? '') ?: $desde;
    $horaDesde = (string) ($e['hora_desde'] ?? '');
    $horaHasta = (string) ($e['hora_hasta'] ?? '');
    $motivo = trim((string) ($e['motivo'] ?? ''));
    $campos = [];
    if (!self::esFecha($desde)) $campos['desde'] = 'Elegí desde qué día.';
    if (!self::esFecha($hasta) || (self::esFecha($desde) && $hasta < $desde)) $campos['hasta'] = 'El último día tiene que ser igual o posterior al primero.';
    $conHoras = $horaDesde !== '' || $horaHasta !== '';
    if ($conHoras) {
      if (!self::esHora($horaDesde) || !self::esHora($horaHasta) || $horaDesde >= $horaHasta) $campos['horas'] = 'Revisá las horas: el inicio tiene que ser antes del fin.';
      elseif ($desde !== $hasta) $campos['horas'] = 'Para bloquear solo unas horas, elegí un solo día.';
    }
    if (mb_strlen($motivo) > 200) $campos['motivo'] = 'El motivo puede tener hasta 200 caracteres.';
    if ($campos) throw new ErrorHttp(422, ['error' => 'datos_invalidos', 'mensaje' => reset($campos), 'campos' => $campos]);

    $inicio = $conHoras ? Tiempo::local($desde, $horaDesde) : Tiempo::local($desde);
    $fin = $conHoras ? Tiempo::local($desde, $horaHasta) : Tiempo::local($hasta)->modify('+1 day');
    if ($fin <= $ahora) throw new ErrorHttp(422, ['error' => 'datos_invalidos', 'mensaje' => 'Ese período ya pasó.', 'campos' => ['desde' => 'Ese período ya pasó.']]);
    $pdo->prepare('INSERT INTO bloqueos (inicio, fin, motivo) VALUES (?, ?, ?)')
      ->execute([Tiempo::aDb($inicio), Tiempo::aDb($fin), $motivo === '' ? null : $motivo]);
    $st = $pdo->prepare('SELECT * FROM bloqueos WHERE id = ?');
    $st->execute([(int) $pdo->lastInsertId()]);
    return $st->fetch();
  }

  public static function borrarBloqueo(PDO $pdo, int $id): void
  {
    $pdo->prepare('DELETE FROM bloqueos WHERE id = ?')->execute([$id]);
  }

  /** Valida y guarda los valores del negocio. @return array la configuración guardada */
  public static function guardarConfig(PDO $pdo, array $e): array
  {
    $campos = [];
    $valores = [];
    foreach (self::NUMEROS as $campo => [$min, $max, $mensaje]) {
      $v = $e[$campo] ?? null;
      if (!is_numeric($v) || (int) $v != $v || (int) $v < $min || (int) $v > $max) $campos[$campo] = $mensaje;
      else $valores[$campo] = (int) $v;
    }
    $alias = strtolower(trim((string) ($e['transf_alias'] ?? '')));
    if ($alias !== '' && !preg_match('/^[a-z0-9.\-]{6,20}$/', $alias)) $campos['transf_alias'] = 'El alias tiene de 6 a 20 caracteres: letras, números, puntos o guiones.';
    $cvu = preg_replace('/\D/', '', (string) ($e['transf_cvu'] ?? ''));
    if ($cvu !== '' && strlen($cvu) !== 22) $campos['transf_cvu'] = 'El CVU tiene 22 números.';
    $titular = trim((string) ($e['transf_titular'] ?? ''));
    if (mb_strlen($titular) > 120) $campos['transf_titular'] = 'Hasta 120 caracteres.';
    $direccion = trim((string) ($e['direccion'] ?? ''));
    if (mb_strlen($direccion) > 200) $campos['direccion'] = 'Hasta 200 caracteres.';
    $link = trim((string) ($e['link_videollamada'] ?? ''));
    if ($link !== '' && (mb_strlen($link) > 300 || !preg_match('#^https://[^\s<>"]+$#', $link))) $campos['link_videollamada'] = 'Pegá el enlace completo, que empiece con https://';
    $whatsapp = trim((string) ($e['whatsapp'] ?? ''));
    $whatsappNormal = $whatsapp === '' ? '' : Telefono::normalizar($whatsapp);
    if ($whatsappNormal === null) $campos['whatsapp'] = 'Revisá el número: código de área y número, por ejemplo 376 4882213.';
    if ($campos) throw new ErrorHttp(422, ['error' => 'datos_invalidos', 'mensaje' => 'Revisá los datos marcados.', 'campos' => $campos]);

    $valores += [
      'transf_alias' => $alias, 'transf_cvu' => $cvu, 'transf_titular' => $titular,
      'direccion' => $direccion, 'link_videollamada' => $link, 'whatsapp' => $whatsappNormal,
    ];
    $sets = implode(', ', array_map(fn ($k) => "$k = ?", array_keys($valores)));
    $pdo->prepare("UPDATE configuracion SET $sets WHERE id = 1")->execute(array_values($valores));
    return Turnos::config($pdo);
  }

  /**
   * Turnos activos por venir que no coinciden con la disponibilidad actual (semana tipo + bloqueos).
   * No se tocan: el panel solo avisa.
   * @return list<array> filas de turnos
   */
  public static function turnosFueraDeDisponibilidad(PDO $pdo, DateTimeImmutable $ahora): array
  {
    $st = $pdo->prepare("SELECT * FROM turnos WHERE estado IN ('PENDIENTE_PAGO', 'CONFIRMADO') AND inicio > ? ORDER BY inicio LIMIT 500");
    $st->execute([Tiempo::aDb($ahora)]);
    $turnos = $st->fetchAll();
    if (!$turnos) return [];
    $primero = Tiempo::enArgentina(Tiempo::desdeDb($turnos[0]['inicio']), 'Y-m-d');
    $ultimo = Tiempo::enArgentina(Tiempo::desdeDb(end($turnos)['inicio']), 'Y-m-d');
    $disp = Turnos::disponibilidad($pdo, $primero, $ultimo);
    return array_values(array_filter($turnos, fn ($t) => !$disp->dentroDeDisponibilidad(Tiempo::desdeDb($t['inicio']), Tiempo::desdeDb($t['fin']), $t['modalidad'])));
  }

  private static function esHora(string $h): bool
  {
    return (bool) preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $h) || $h === '24:00';
  }

  private static function esFecha(string $f): bool
  {
    $d = DateTimeImmutable::createFromFormat('!Y-m-d', $f);
    return $d !== false && $d->format('Y-m-d') === $f;
  }
}
