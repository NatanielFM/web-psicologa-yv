<?php
declare(strict_types=1);

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Yv\Disponibilidad;
use Yv\Tiempo;

/**
 * Referencias: el lunes 2026-12-07 a las 09:00 en Argentina (12:00 UTC) es "ahora".
 * El lunes 2026-12-14 queda dentro de la anticipación mínima (24 h) y de la ventana (30 días).
 */
final class DisponibilidadTest extends TestCase
{
  private const AHORA = '2026-12-07 12:00:00';
  private const LUNES = '2026-12-14';
  private const CONFIG = ['duracion_min' => 50, 'pausa_min' => 10, 'anticipacion_min_h' => 24, 'ventana_dias' => 30];

  private static function franja(int $dia, string $desde, string $hasta, bool $presencial = true, bool $virtual = true): array
  {
    return ['dia_semana' => $dia, 'desde' => "$desde:00", 'hasta' => "$hasta:00", 'acepta_presencial' => (int) $presencial, 'acepta_virtual' => (int) $virtual];
  }

  /** Turno en hora argentina, guardado en UTC como en la base. */
  private static function turno(string $fecha, string $hora, string $estado = 'CONFIRMADO', ?string $venceEn = null, int $duracion = 50): array
  {
    $inicio = Tiempo::local($fecha, $hora);
    return ['inicio' => Tiempo::aDb($inicio), 'fin' => Tiempo::aDb($inicio->modify("+$duracion minutes")), 'estado' => $estado, 'vence_en' => $venceEn];
  }

  private static function bloqueo(string $desde, string $hasta): array
  {
    [$fd, $hd] = explode(' ', $desde);
    [$fh, $hh] = explode(' ', $hasta);
    return ['inicio' => Tiempo::aDb(Tiempo::local($fd, $hd)), 'fin' => Tiempo::aDb(Tiempo::local($fh, $hh))];
  }

  private static function horas(array $franjas, array $bloqueos = [], array $turnos = [], array $config = [], string $modalidad = 'VIRTUAL', string $ahora = self::AHORA, string $fecha = self::LUNES): array
  {
    $d = new Disponibilidad($config + self::CONFIG, $franjas, $bloqueos, $turnos);
    return array_column($d->libres($modalidad, Tiempo::desdeDb($ahora), $fecha, $fecha)[$fecha] ?? [], 'hora');
  }

  public function testFranjaGeneraHorariosConDuracionYPausa(): void
  {
    $this->assertSame(['09:00', '10:00', '11:00', '12:00'], self::horas([self::franja(1, '09:00', '13:00')]));
  }

  public function testSinPausaLosHorariosQuedanPegados(): void
  {
    // 12:20 no entra: terminaría 13:10, después del fin de la franja.
    $this->assertSame(['09:00', '09:50', '10:40', '11:30'], self::horas([self::franja(1, '09:00', '13:00')], config: ['pausa_min' => 0]));
  }

  public function testSesionQueNoEntraEnLaFranjaNoSeOfrece(): void
  {
    $this->assertSame([], self::horas([self::franja(1, '09:00', '09:40')]));
  }

  public function testFiltraPorModalidad(): void
  {
    $franjas = [self::franja(1, '09:00', '11:00', presencial: false), self::franja(1, '16:00', '18:00', virtual: false)];
    $this->assertSame(['09:00', '10:00'], self::horas($franjas, modalidad: 'VIRTUAL'));
    $this->assertSame(['16:00', '17:00'], self::horas($franjas, modalidad: 'PRESENCIAL'));
  }

  public function testFranjasSuperpuestasNoDuplicanHorarios(): void
  {
    $d = new Disponibilidad(self::CONFIG, [self::franja(1, '09:00', '11:00', virtual: false), self::franja(1, '09:00', '11:00', presencial: false)], [], []);
    $this->assertCount(2, $d->grillaDelDia(self::LUNES));
  }

  public function testOtroDiaDeLaSemanaNoTieneHorarios(): void
  {
    $this->assertSame([], self::horas([self::franja(2, '09:00', '13:00')]));
  }

  public function testAnticipacionMinimaIncluyeElLimiteExacto(): void
  {
    $franjas = [self::franja(1, '09:00', '11:00')];
    // Domingo 13 a las 09:00 AR: el lunes 09:00 está a 24 h justas → se puede.
    $this->assertSame(['09:00', '10:00'], self::horas($franjas, ahora: '2026-12-13 12:00:00'));
    // Un minuto después ya no.
    $this->assertSame(['10:00'], self::horas($franjas, ahora: '2026-12-13 12:01:00'));
  }

  public function testHoyDentroDeLaAnticipacionNoSeOfrece(): void
  {
    $this->assertSame([], self::horas([self::franja(1, '09:00', '20:00')], fecha: '2026-12-07'));
  }

  public function testVentanaDeDiasHaciaAdelante(): void
  {
    $d = new Disponibilidad(['ventana_dias' => 7] + self::CONFIG, [self::franja(1, '09:00', '10:00')], [], []);
    // Hoy (lunes 7) queda afuera por anticipación, el 14 es el último día de la ventana, el 21 ya no.
    $this->assertSame(['2026-12-14'], array_keys($d->libres('VIRTUAL', Tiempo::desdeDb(self::AHORA))));
  }

  public function testBloqueoDeDiaCompleto(): void
  {
    $this->assertSame([], self::horas([self::franja(1, '09:00', '13:00')], [self::bloqueo('2026-12-14 00:00', '2026-12-15 00:00')]));
  }

  public function testBloqueoParcialSoloSacaLosHorariosQuePisa(): void
  {
    $this->assertSame(['09:00', '12:00'], self::horas([self::franja(1, '09:00', '13:00')], [self::bloqueo('2026-12-14 10:30', '2026-12-14 11:30')]));
  }

  public function testTurnoConfirmadoOcupaSuHorario(): void
  {
    $this->assertSame(['09:00', '11:00', '12:00'], self::horas([self::franja(1, '09:00', '13:00')], turnos: [self::turno(self::LUNES, '10:00')]));
  }

  public function testTurnoFueraDeLaGrillaRespetaLaPausa(): void
  {
    // Turno movido a mano a las 10:55–11:45. Las 10:00 terminan 10:50: no se pisan, pero quedarían 5 min de pausa
    // en vez de 10, así que no se ofrece. Las 12:00 sí: quedan 15 min después del turno.
    $this->assertSame(['09:00', '12:00'], self::horas([self::franja(1, '09:00', '13:00')], turnos: [self::turno(self::LUNES, '10:55')]));
  }

  public function testPendienteDePagoVigenteOcupaYVencidoLibera(): void
  {
    $franjas = [self::franja(1, '09:00', '11:00')];
    $vigente = self::turno(self::LUNES, '09:00', 'PENDIENTE_PAGO', '2026-12-07 13:00:00');
    $vencido = self::turno(self::LUNES, '09:00', 'PENDIENTE_PAGO', '2026-12-07 11:59:00');
    $venceJusto = self::turno(self::LUNES, '09:00', 'PENDIENTE_PAGO', self::AHORA);
    $this->assertSame(['10:00'], self::horas($franjas, turnos: [$vigente]));
    $this->assertSame(['09:00', '10:00'], self::horas($franjas, turnos: [$vencido]), 'el vencimiento se evalúa al consultar, sin cron');
    $this->assertSame(['09:00', '10:00'], self::horas($franjas, turnos: [$venceJusto]), 'vence_en tiene que ser mayor que ahora');
  }

  public static function estadosQueNoOcupan(): array
  {
    return [['VENCIDO'], ['CANCELADO'], ['REALIZADO'], ['AUSENTE']];
  }

  #[DataProvider('estadosQueNoOcupan')]
  public function testEstadosQueNoOcupanHorario(string $estado): void
  {
    $this->assertSame(['09:00', '10:00'], self::horas([self::franja(1, '09:00', '11:00')], turnos: [self::turno(self::LUNES, '09:00', $estado)]));
  }

  public function testHorarioArgentinoSeDevuelveEnUtc(): void
  {
    $d = new Disponibilidad(self::CONFIG, [self::franja(1, '09:00', '10:00')], [], []);
    $this->assertSame([['hora' => '09:00', 'inicio' => '2026-12-14T12:00:00Z']], $d->libres('VIRTUAL', Tiempo::desdeDb(self::AHORA), self::LUNES, self::LUNES)[self::LUNES]);
  }

  public function testHorarioNocturnoQuedaEnSuDiaArgentinoAunqueEnUtcSeaElSiguiente(): void
  {
    $franjas = [self::franja(1, '21:00', '23:59')];
    $d = new Disponibilidad(self::CONFIG, $franjas, [], []);
    $lunes = $d->libres('VIRTUAL', Tiempo::desdeDb(self::AHORA), self::LUNES, '2026-12-15');
    $this->assertSame(['2026-12-14'], array_keys($lunes), 'el martes no tiene franjas');
    $this->assertSame(['21:00', '22:00', '23:00'], array_column($lunes['2026-12-14'], 'hora'));
    $this->assertSame('2026-12-15T01:00:00Z', $lunes['2026-12-14'][1]['inicio']);
    // Un turno guardado el 15 en UTC (01:00) ocupa las 22:00 del lunes 14.
    $this->assertSame(['21:00', '23:00'], self::horas($franjas, turnos: [['inicio' => '2026-12-15 01:00:00', 'fin' => '2026-12-15 01:50:00', 'estado' => 'CONFIRMADO', 'vence_en' => null]]));
  }

  public function testEstaLibreSoloParaHorariosDeLaGrillaSinOcupar(): void
  {
    $d = new Disponibilidad(self::CONFIG, [self::franja(1, '09:00', '13:00')], [], [self::turno(self::LUNES, '11:00')]);
    $ahora = Tiempo::desdeDb(self::AHORA);
    $this->assertTrue($d->estaLibre(Tiempo::local(self::LUNES, '10:00'), 'VIRTUAL', $ahora));
    $this->assertFalse($d->estaLibre(Tiempo::local(self::LUNES, '10:15'), 'VIRTUAL', $ahora), 'fuera de la grilla');
    $this->assertFalse($d->estaLibre(Tiempo::local(self::LUNES, '11:00'), 'VIRTUAL', $ahora), 'ocupado');
    $this->assertFalse($d->estaLibre(Tiempo::local(self::LUNES, '10:00'), 'PRESENCIAL', Tiempo::desdeDb('2026-12-14 12:00:00')), 'dentro de la anticipación');
  }

  public function testModalidadInvalidaFalla(): void
  {
    $this->expectException(InvalidArgumentException::class);
    (new Disponibilidad(self::CONFIG, [self::franja(1, '09:00', '10:00')], [], []))->grillaDelDia(self::LUNES, 'TELEFONICA');
  }
}
