<?php
declare(strict_types=1);

namespace Yv;

use DateTimeImmutable;

/**
 * Cálculo de horarios libres. Lógica pura: recibe las filas tal como vienen de la base y no consulta nada.
 * Libres = grilla de la semana tipo − bloqueos − turnos que ocupan horario − anticipación mínima − ventana.
 */
final class Disponibilidad
{
  public const PRESENCIAL = 'PRESENCIAL';
  public const VIRTUAL = 'VIRTUAL';

  private int $duracion;
  private int $pausa;

  /**
   * @param array $config   fila de `configuracion` (duracion_min, pausa_min, anticipacion_min_h, ventana_dias)
   * @param list<array> $franjas  filas de `franjas` (dia_semana 1..7, desde, hasta, acepta_presencial, acepta_virtual)
   * @param list<array> $bloqueos filas de `bloqueos` (inicio, fin en UTC, intervalo [inicio, fin))
   * @param list<array> $turnos   filas de `turnos` (inicio, fin, estado, vence_en en UTC)
   */
  public function __construct(
    private array $config,
    private array $franjas,
    private array $bloqueos,
    private array $turnos,
  ) {
    $this->duracion = (int) $config['duracion_min'];
    $this->pausa = (int) $config['pausa_min'];
  }

  /** Un turno ocupa horario si está confirmado, o pendiente de pago con el plazo sin vencer. No depende del cron. */
  public static function ocupaHorario(array $turno, DateTimeImmutable $ahora): bool
  {
    return match ($turno['estado']) {
      'CONFIRMADO' => true,
      'PENDIENTE_PAGO' => $turno['vence_en'] !== null && Tiempo::desdeDb($turno['vence_en']) > $ahora,
      default => false,
    };
  }

  /**
   * Inicios que ofrece la semana tipo en una fecha argentina, sin mirar ocupación ni anticipación.
   * Dentro de cada franja: desde el inicio, de a (duración + pausa), mientras la sesión termine dentro de la franja.
   * @param string|null $modalidad PRESENCIAL, VIRTUAL o null (cualquiera)
   * @return list<DateTimeImmutable> instantes ordenados y sin repetir
   */
  public function grillaDelDia(string $fecha, ?string $modalidad = null): array
  {
    $diaSemana = (int) Tiempo::local($fecha)->format('N');
    $paso = $this->duracion + $this->pausa;
    $inicios = [];
    foreach ($this->franjas as $f) {
      if ((int) $f['dia_semana'] !== $diaSemana || !$this->aceptaModalidad($f, $modalidad)) continue;
      $t = Tiempo::local($fecha, $f['desde']);
      $finFranja = Tiempo::local($fecha, $f['hasta']);
      while ($t->modify("+{$this->duracion} minutes") <= $finFranja) {
        $inicios[$t->getTimestamp()] = $t->setTimezone(Tiempo::utc());
        $t = $t->modify("+$paso minutes");
      }
    }
    ksort($inicios);
    return array_values($inicios);
  }

  /**
   * Horarios libres por fecha argentina. Solo incluye los días con al menos un horario.
   * @return array<string, list<array{hora: string, inicio: string}>> ej. ['2026-12-12' => [['hora' => '18:00', 'inicio' => '2026-12-12T21:00:00Z']]]
   */
  public function libres(string $modalidad, DateTimeImmutable $ahora, ?string $desde = null, ?string $hasta = null): array
  {
    $hoy = Tiempo::enArgentina($ahora, 'Y-m-d');
    $ultimo = Tiempo::local($hoy)->modify('+' . (int) $this->config['ventana_dias'] . ' days')->format('Y-m-d');
    $desde = max($desde ?? $hoy, $hoy);
    $hasta = min($hasta ?? $ultimo, $ultimo);
    $minimo = $ahora->modify('+' . (int) $this->config['anticipacion_min_h'] . ' hours');
    $ocupados = $this->intervalosOcupados($ahora);
    $bloqueos = array_map(fn ($b) => [Tiempo::desdeDb($b['inicio']), Tiempo::desdeDb($b['fin'])], $this->bloqueos);

    $resultado = [];
    for ($fecha = $desde; $fecha <= $hasta; $fecha = Tiempo::local($fecha)->modify('+1 day')->format('Y-m-d')) {
      $dia = [];
      foreach ($this->grillaDelDia($fecha, $modalidad) as $inicio) {
        if ($inicio < $minimo) continue;
        $fin = $inicio->modify("+{$this->duracion} minutes");
        if (self::seSuperpone($inicio, $fin, $bloqueos, 0)) continue;
        if (self::seSuperpone($inicio, $fin, $ocupados, $this->pausa)) continue;
        $dia[] = ['hora' => Tiempo::enArgentina($inicio, 'H:i'), 'inicio' => Tiempo::iso($inicio)];
      }
      if ($dia) $resultado[$fecha] = $dia;
    }
    return $resultado;
  }

  /** ¿Este inicio es un horario libre para la modalidad? Es la validación del servidor al reservar. */
  public function estaLibre(DateTimeImmutable $inicio, string $modalidad, DateTimeImmutable $ahora): bool
  {
    $fecha = Tiempo::enArgentina($inicio, 'Y-m-d');
    foreach ($this->libres($modalidad, $ahora, $fecha, $fecha)[$fecha] ?? [] as $h) {
      if ($h['inicio'] === Tiempo::iso($inicio)) return true;
    }
    return false;
  }

  /**
   * ¿El horario coincide con la semana tipo para esa modalidad y no cae en un bloqueo?
   * Sin mirar ocupación ni anticipación: es la advertencia del panel al mover o crear un turno a mano.
   */
  public function dentroDeDisponibilidad(DateTimeImmutable $inicio, DateTimeImmutable $fin, string $modalidad): bool
  {
    $enGrilla = in_array($inicio->getTimestamp(), array_map(
      fn (DateTimeImmutable $t) => $t->getTimestamp(),
      $this->grillaDelDia(Tiempo::enArgentina($inicio, 'Y-m-d'), $modalidad),
    ), true);
    $bloqueos = array_map(fn ($b) => [Tiempo::desdeDb($b['inicio']), Tiempo::desdeDb($b['fin'])], $this->bloqueos);
    return $enGrilla && !self::seSuperpone($inicio, $fin, $bloqueos, 0);
  }

  /** @return list<array{0: DateTimeImmutable, 1: DateTimeImmutable}> */
  private function intervalosOcupados(DateTimeImmutable $ahora): array
  {
    $out = [];
    foreach ($this->turnos as $t) {
      if (self::ocupaHorario($t, $ahora)) $out[] = [Tiempo::desdeDb($t['inicio']), Tiempo::desdeDb($t['fin'])];
    }
    return $out;
  }

  /** [inicio, fin) se superpone con algún intervalo, dejando `$margen` minutos libres a cada lado (la pausa). */
  private static function seSuperpone(DateTimeImmutable $inicio, DateTimeImmutable $fin, array $intervalos, int $margen): bool
  {
    foreach ($intervalos as [$a, $b]) {
      if ($inicio < $b->modify("+$margen minutes") && $a < $fin->modify("+$margen minutes")) return true;
    }
    return false;
  }

  private function aceptaModalidad(array $franja, ?string $modalidad): bool
  {
    return match ($modalidad) {
      null => true,
      self::PRESENCIAL => (bool) $franja['acepta_presencial'],
      self::VIRTUAL => (bool) $franja['acepta_virtual'],
      default => throw new \InvalidArgumentException("Modalidad inválida: $modalidad"),
    };
  }
}
