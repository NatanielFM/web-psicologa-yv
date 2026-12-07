<?php
declare(strict_types=1);

use Yv\Ajustes;
use Yv\ErrorHttp;
use Yv\Tiempo;
use Yv\Turnos;

require_once __DIR__ . '/BaseIntegracion.php';

final class AjustesTest extends BaseIntegracion
{
  private function rechazo(callable $f): ErrorHttp
  {
    try {
      $f();
    } catch (ErrorHttp $e) {
      return $e;
    }
    $this->fail('Se esperaba un rechazo');
  }

  private static function franja(int $dia, string $desde, string $hasta, bool $p = true, bool $v = true): array
  {
    return ['dia_semana' => $dia, 'desde' => $desde, 'hasta' => $hasta, 'acepta_presencial' => $p, 'acepta_virtual' => $v];
  }

  private function libres(string $fecha, string $modalidad = 'PRESENCIAL'): array
  {
    return array_column(Turnos::disponibilidad($this->pdo, $fecha, $fecha)->libres($modalidad, self::ahora(), $fecha, $fecha)[$fecha] ?? [], 'hora');
  }

  public function testCambiarLaSemanaTipoCambiaLoQueSeOfreceSinTocarLosTurnos(): void
  {
    $t = Turnos::reservar($this->pdo, self::reserva('2026-12-10', '10:00', 'PRESENCIAL'), self::ahora(), 'ip'); // jueves
    Ajustes::guardarFranjas($this->pdo, [self::franja(4, '16:00', '18:00', true, false), self::franja(1, '09:00', '11:00')]);
    $this->assertSame(['16:00', '17:00'], $this->libres('2026-12-10'));
    $this->assertSame([], $this->libres('2026-12-10', 'VIRTUAL'));
    $this->assertSame([], $this->libres('2026-12-11'), 'el viernes ya no tiene franjas');
    $this->assertSame('CONFIRMADO', Turnos::buscar($this->pdo, $t['id'])['estado'], 'el turno sigue ahí');
    $fuera = Ajustes::turnosFueraDeDisponibilidad($this->pdo, self::ahora());
    $this->assertSame([$t['id']], array_map(fn ($x) => (int) $x['id'], $fuera));
    $this->assertSame([['dia_semana' => 1, 'desde' => '09:00', 'hasta' => '11:00'], ['dia_semana' => 4, 'desde' => '16:00', 'hasta' => '18:00']],
      array_map(fn ($f) => ['dia_semana' => (int) $f['dia_semana'], 'desde' => $f['desde'], 'hasta' => $f['hasta']], Ajustes::franjas($this->pdo)));
  }

  public function testFranjasInvalidasNoCambianNada(): void
  {
    $antes = Ajustes::franjas($this->pdo);
    $e = $this->rechazo(fn () => Ajustes::guardarFranjas($this->pdo, [self::franja(1, '09:00', '13:00'), self::franja(1, '12:00', '15:00')]));
    $this->assertStringContainsString('El lunes tiene dos franjas que se pisan (09:00–13:00 y 12:00–15:00)', $e->datos['mensaje']);
    $this->assertSame(1, $e->datos['errores'][0]['indice']);
    $this->assertStringContainsString('el inicio tiene que ser antes del fin', $this->rechazo(fn () => Ajustes::guardarFranjas($this->pdo, [self::franja(2, '13:00', '09:00')]))->datos['mensaje']);
    $this->assertStringContainsString('al menos una modalidad', $this->rechazo(fn () => Ajustes::guardarFranjas($this->pdo, [self::franja(2, '09:00', '13:00', false, false)]))->datos['mensaje']);
    $this->assertSame($antes, Ajustes::franjas($this->pdo));
  }

  public function testSemanaVaciaEsValida(): void
  {
    Ajustes::guardarFranjas($this->pdo, []);
    $this->assertSame([], $this->libres('2026-12-10'));
  }

  public function testBloqueoDeDiasCompletosYDeUnasHoras(): void
  {
    Ajustes::crearBloqueo($this->pdo, ['desde' => '2026-12-10', 'hasta' => '2026-12-11', 'motivo' => 'Congreso'], self::ahora());
    $this->assertSame([], $this->libres('2026-12-10'));
    $this->assertSame([], $this->libres('2026-12-11'));
    $this->assertNotSame([], $this->libres('2026-12-12'));

    $b = Ajustes::crearBloqueo($this->pdo, ['desde' => '2026-12-14', 'hora_desde' => '14:00', 'hora_hasta' => '18:00'], self::ahora());
    $this->assertSame(['2026-12-14 17:00:00', '2026-12-14 21:00:00', null], [$b['inicio'], $b['fin'], $b['motivo']]);
    $libres = $this->libres('2026-12-14');
    $this->assertContains('13:00', $libres);
    $this->assertNotContains('14:00', $libres);
    $this->assertNotContains('17:00', $libres);
    $this->assertContains('18:00', $libres);

    Ajustes::borrarBloqueo($this->pdo, (int) $b['id']);
    $this->assertContains('14:00', $this->libres('2026-12-14'));
    $this->assertCount(1, Ajustes::bloqueos($this->pdo, self::ahora()));
  }

  public function testBloqueoInvalido(): void
  {
    $this->assertArrayHasKey('hasta', $this->rechazo(fn () => Ajustes::crearBloqueo($this->pdo, ['desde' => '2026-12-12', 'hasta' => '2026-12-10'], self::ahora()))->datos['campos']);
    $this->assertArrayHasKey('horas', $this->rechazo(fn () => Ajustes::crearBloqueo($this->pdo, ['desde' => '2026-12-12', 'hasta' => '2026-12-13', 'hora_desde' => '10:00', 'hora_hasta' => '12:00'], self::ahora()))->datos['campos']);
    $this->assertSame('Ese período ya pasó.', $this->rechazo(fn () => Ajustes::crearBloqueo($this->pdo, ['desde' => '2026-12-01', 'hasta' => '2026-12-02'], self::ahora()))->datos['mensaje']);
  }

  public function testUnTurnoDentroDeUnBloqueoQuedaFueraYSeAvisa(): void
  {
    $t = Turnos::reservar($this->pdo, self::reserva('2026-12-10', '10:00', 'PRESENCIAL'), self::ahora(), 'ip');
    Ajustes::crearBloqueo($this->pdo, ['desde' => '2026-12-10', 'hasta' => '2026-12-10'], self::ahora());
    $this->assertSame([$t['id']], array_map(fn ($x) => (int) $x['id'], Ajustes::turnosFueraDeDisponibilidad($this->pdo, self::ahora())));
  }

  public function testConfiguracion(): void
  {
    $config = Ajustes::guardarConfig($this->pdo, [
      'duracion_min' => 45, 'pausa_min' => 15, 'anticipacion_min_h' => 12, 'ventana_dias' => 60, 'precio_virtual' => 55000,
      'precio_presencial' => 52000, 'plazo_pago_h' => 6, 'transf_alias' => 'Mi.Alias-Nuevo', 'transf_cvu' => '0000 0031 0000 0000 0000 02',
      'transf_titular' => 'Yamila Volpe', 'direccion' => 'Calle Nueva 456', 'link_videollamada' => 'https://meet.google.com/abc-defg-hij',
      'whatsapp' => '376 4882213',
    ]);
    $this->assertSame([45, 15, 55000, 'mi.alias-nuevo', '0000003100000000000002', '5493764882213'],
      [(int) $config['duracion_min'], (int) $config['pausa_min'], (int) $config['precio_virtual'], $config['transf_alias'], $config['transf_cvu'], $config['whatsapp']]);
    // Con sesiones de 45 + 15 de pausa, de 08 a 20 entran 12 horarios por día.
    $this->assertCount(12, $this->libres('2026-12-10'));
    $t = Turnos::reservar($this->pdo, self::reserva('2026-12-10', '10:00'), self::ahora(), 'ip');
    $this->assertSame(['2026-12-10 13:45:00', '2026-12-07 18:00:00', 55000], [$t['fin'], $t['vence_en'], (int) $t['monto']]);
  }

  public function testConfiguracionInvalida(): void
  {
    $antes = Turnos::config($this->pdo);
    $e = $this->rechazo(fn () => Ajustes::guardarConfig($this->pdo, [
      'duracion_min' => 5, 'pausa_min' => -1, 'anticipacion_min_h' => 'mucho', 'ventana_dias' => 0, 'precio_virtual' => 1.5,
      'precio_presencial' => 0, 'plazo_pago_h' => 500, 'transf_alias' => 'no', 'transf_cvu' => '123', 'link_videollamada' => 'javascript:alert(1)', 'whatsapp' => '12',
    ]));
    $this->assertSame(['duracion_min', 'pausa_min', 'anticipacion_min_h', 'ventana_dias', 'precio_virtual', 'plazo_pago_h', 'transf_alias', 'transf_cvu', 'link_videollamada', 'whatsapp'], array_keys($e->datos['campos']));
    $this->assertEquals($antes, Turnos::config($this->pdo));
  }

  public function testElCronVenceLosPendientes(): void
  {
    $t = Turnos::reservar($this->pdo, self::reserva('2026-12-20', '10:00'), Tiempo::ahora()->modify('-13 hours'), 'ip');
    $salida = shell_exec(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg(dirname(__DIR__, 2) . '/app/scripts/vencer.php') . ' 2>&1');
    $this->assertStringContainsString('turnos vencidos: 1', (string) $salida);
    $this->assertSame('VENCIDO', Turnos::buscar($this->pdo, $t['id'])['estado']);
  }
}
