<?php
declare(strict_types=1);

use Yv\ErrorHttp;
use Yv\Tiempo;
use Yv\Turnos;

require_once __DIR__ . '/BaseIntegracion.php';

final class ReservaTest extends BaseIntegracion
{
  private function reservar(array $datos, ?DateTimeImmutable $ahora = null, ?string $ip = 'ip-1'): array
  {
    return Turnos::reservar($this->pdo, $datos, $ahora ?? self::ahora(), $ip);
  }

  /** Corre la reserva esperando un rechazo y devuelve su estado HTTP y datos. */
  private function rechazo(array $datos, ?DateTimeImmutable $ahora = null, ?string $ip = 'ip-1'): ErrorHttp
  {
    try {
      $this->reservar($datos, $ahora, $ip);
    } catch (ErrorHttp $e) {
      return $e;
    }
    $this->fail('Se esperaba un rechazo');
  }

  public function testPresencialQuedaConfirmadoSinPlazo(): void
  {
    $t = $this->reservar(self::reserva('2026-12-10', '18:00', 'PRESENCIAL'));
    $this->assertSame('CONFIRMADO', $t['estado']);
    $this->assertMatchesRegularExpression('/^YV-\d{4}$/', $t['codigo']);
    $this->assertSame('2026-12-10 21:00:00', $t['inicio'], 'se guarda en UTC');
    $this->assertSame('2026-12-10 21:50:00', $t['fin']);
    $this->assertNull($t['vence_en']);
    $this->assertSame(45000, $t['monto'], 'precio presencial informativo');
    $this->assertSame('5493764111111', $t['telefono']);
    $this->assertSame(self::AHORA, $t['privacidad_aceptada_en']);
    $this->assertSame('WEB', $t['origen']);
    $this->assertNull($t['visto_en'], 'cuenta como turno nuevo en el panel');
  }

  public function testVirtualQuedaPendienteConPlazoDeDoceHoras(): void
  {
    $t = $this->reservar(self::reserva('2026-12-10', '18:00'));
    $this->assertSame('PENDIENTE_PAGO', $t['estado']);
    $this->assertSame('2026-12-08 00:00:00', $t['vence_en']);
    $this->assertSame(50000, $t['monto']);
  }

  public function testPlazoNuncaPasaDelInicioDeLaSesion(): void
  {
    $this->pdo->exec('UPDATE configuracion SET anticipacion_min_h = 1');
    // Sesión hoy a las 14:00 AR (17:00 UTC), reservada a las 09:00: el plazo de 12 h terminaría a las 21:00.
    $t = $this->reservar(self::reserva('2026-12-07', '14:00'));
    $this->assertSame('2026-12-07 17:00:00', $t['vence_en']);
  }

  public function testHorarioOcupadoDevuelveLosHorariosDelDia(): void
  {
    $this->reservar(self::reserva('2026-12-10', '18:00', 'PRESENCIAL'));
    $e = $this->rechazo(self::reserva('2026-12-10', '18:00', 'VIRTUAL', '3764222222'));
    $this->assertSame(409, $e->estado);
    $this->assertSame('horario_ocupado', $e->datos['error']);
    $horas = array_column($e->datos['horarios'], 'hora');
    $this->assertNotContains('18:00', $horas);
    $this->assertContains('17:00', $horas);
    $this->assertCount(1, $this->pdo->query('SELECT * FROM turnos')->fetchAll());
  }

  public function testHorarioFueraDeLaGrillaOFueraDeLaDisponibilidadSeRechaza(): void
  {
    $this->assertSame(409, $this->rechazo(self::reserva('2026-12-10', '18:15'))->estado, 'fuera de la grilla');
    $this->assertSame(409, $this->rechazo(self::reserva('2026-12-10', '21:00'))->estado, 'fuera de la franja');
    $this->assertSame(409, $this->rechazo(self::reserva('2026-12-07', '18:00'))->estado, 'dentro de la anticipación');
    $this->assertSame(409, $this->rechazo(self::reserva('2027-02-01', '10:00'))->estado, 'fuera de la ventana');
    $this->pdo->exec("UPDATE franjas SET acepta_virtual = 0 WHERE dia_semana = 4");
    $this->assertSame(409, $this->rechazo(self::reserva('2026-12-10', '18:00', 'VIRTUAL'))->estado, 'modalidad no aceptada ese día');
  }

  public function testBloqueoImpideReservar(): void
  {
    $this->pdo->exec("INSERT INTO bloqueos (inicio, fin, motivo) VALUES ('2026-12-10 03:00:00', '2026-12-11 03:00:00', 'Feriado')");
    $this->assertSame(409, $this->rechazo(self::reserva('2026-12-10', '18:00'))->estado);
  }

  public function testPendienteVigenteRetieneElHorario(): void
  {
    $this->reservar(self::reserva('2026-12-10', '18:00'));
    $this->assertSame(409, $this->rechazo(self::reserva('2026-12-10', '18:00', 'VIRTUAL', '3764222222'), self::ahora('+11 hours'))->estado);
  }

  public function testPendienteVencidoLiberaElHorarioYQuedaVencido(): void
  {
    $primero = $this->reservar(self::reserva('2026-12-10', '18:00'));
    // 12 h después el plazo venció: otra persona puede reservar aunque el cron no haya corrido.
    $segundo = $this->reservar(self::reserva('2026-12-10', '18:00', 'VIRTUAL', '3764222222'), self::ahora('+12 hours'), 'ip-2');
    $this->assertSame('PENDIENTE_PAGO', $segundo['estado']);
    $this->assertSame('VENCIDO', $this->estado($primero['codigo']));
  }

  public function testVencerPendientesSoloTocaLosVencidos(): void
  {
    $vence = $this->reservar(self::reserva('2026-12-10', '18:00'));
    $vigente = $this->reservar(self::reserva('2026-12-10', '10:00', 'VIRTUAL', '3764222222'), self::ahora('+2 hours'));
    $presencial = $this->reservar(self::reserva('2026-12-10', '11:00', 'PRESENCIAL', '3764333333'));
    $this->assertSame(1, Turnos::vencerPendientes($this->pdo, self::ahora('+12 hours')));
    $this->assertSame('VENCIDO', $this->estado($vence['codigo']));
    $this->assertSame('PENDIENTE_PAGO', $this->estado($vigente['codigo']));
    $this->assertSame('CONFIRMADO', $this->estado($presencial['codigo']));
  }

  public function testLimiteDeTurnosActivosPorTelefono(): void
  {
    foreach (['10:00', '11:00', '12:00'] as $i => $hora) $this->reservar(self::reserva('2026-12-10', $hora), ip: "ip-$i");
    $e = $this->rechazo(self::reserva('2026-12-10', '13:00'), ip: 'ip-9');
    $this->assertSame([429, 'limite_telefono'], [$e->estado, $e->datos['error']]);
    // El mismo número escrito distinto cuenta igual.
    $this->assertSame(429, $this->rechazo(self::reserva('2026-12-10', '13:00', 'VIRTUAL', '0376 15 411-1111'), ip: 'ip-9')->estado);
  }

  public function testLimiteDeReservasPorIpPorDia(): void
  {
    foreach (['09:00', '10:00', '11:00', '12:00', '13:00'] as $i => $hora) {
      $this->reservar(self::reserva('2026-12-10', $hora, 'VIRTUAL', '376400000' . $i));
    }
    $e = $this->rechazo(self::reserva('2026-12-10', '14:00', 'VIRTUAL', '3764999999'));
    $this->assertSame([429, 'limite_ip'], [$e->estado, $e->datos['error']]);
    // Al día siguiente vuelve a poder.
    $this->assertSame('PENDIENTE_PAGO', $this->reservar(self::reserva('2026-12-10', '14:00', 'VIRTUAL', '3764999999'), self::ahora('+1 day +1 minute'))['estado']);
  }

  public function testDatosInvalidosSeInformanPorCampo(): void
  {
    $e = $this->rechazo(['modalidad' => 'telefonica', 'inicio' => '2026-12-10 18:00', 'nombre' => 'Ana', 'telefono' => '123', 'email' => 'ana@', 'acepta_privacidad' => 'si']);
    $this->assertSame(422, $e->estado);
    $this->assertSame(['modalidad', 'inicio', 'nombre', 'telefono', 'email', 'acepta_privacidad'], array_keys($e->datos['campos']));
  }

  public function testHoneypotRechazaSinGuardar(): void
  {
    $this->assertSame(400, $this->rechazo(self::reserva('2026-12-10', '18:00') + ['sitio_web' => 'http://spam.example'])->estado);
    $this->assertSame(0, (int) $this->pdo->query('SELECT COUNT(*) FROM turnos')->fetchColumn());
  }

  public function testIndiceUnicoEsLaSegundaBarrera(): void
  {
    $t = $this->reservar(self::reserva('2026-12-10', '18:00', 'PRESENCIAL'));
    try {
      $this->pdo->prepare("INSERT INTO turnos (codigo, modalidad, inicio, fin, estado, nombre, telefono, origen)
        VALUES ('YV-0001', 'VIRTUAL', ?, ?, 'CONFIRMADO', 'Otra', '1', 'PANEL')")->execute([$t['inicio'], $t['fin']]);
      $this->fail('MySQL tendría que haber rechazado el duplicado');
    } catch (PDOException $e) {
      $this->assertSame(1062, $e->errorInfo[1]);
    }
    // Inactivo en el mismo horario sí se puede (historial).
    $this->pdo->prepare("INSERT INTO turnos (codigo, modalidad, inicio, fin, estado, nombre, telefono, origen)
      VALUES ('YV-0002', 'VIRTUAL', ?, ?, 'CANCELADO', 'Otra', '1', 'PANEL')")->execute([$t['inicio'], $t['fin']]);
    $this->addToAssertionCount(1);
  }

  public function testChoqueConElIndiceSeInformaComoHorarioOcupado(): void
  {
    // Dato inconsistente: pendiente sin plazo. La disponibilidad no lo cuenta, pero el índice único sí.
    $this->pdo->exec("INSERT INTO turnos (codigo, modalidad, inicio, fin, estado, nombre, telefono, origen)
      VALUES ('YV-0003', 'VIRTUAL', '2026-12-10 21:00:00', '2026-12-10 21:50:00', 'PENDIENTE_PAGO', 'Raro', '1', 'PANEL')");
    $this->assertSame(409, $this->rechazo(self::reserva('2026-12-10', '18:00'))->estado);
  }

  public function testDosReservasSimultaneasDelMismoHorarioSoloUnaSeConcreta(): void
  {
    $procesos = [];
    $arranque = microtime(true) + 1.5; // todos esperan este instante y salen juntos
    $inicio = Tiempo::iso(Tiempo::local('2026-12-10', '18:00'));
    foreach (range(1, 6) as $i) {
      $comando = [PHP_BINARY, __DIR__ . '/trabajador-reserva.php', $inicio, "376450000$i", (string) $arranque, self::AHORA];
      $procesos[] = proc_open($comando, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $tubos, null, ['YV_ENTORNO' => 'test'] + getenv());
      $salidas[] = $tubos;
    }
    $resultados = [];
    foreach ($procesos as $i => $p) {
      $resultados[] = trim(stream_get_contents($salidas[$i][1])) . trim(stream_get_contents($salidas[$i][2]));
      proc_close($p);
    }
    sort($resultados);
    $this->assertSame(5, count(array_filter($resultados, fn ($r) => $r === 'horario_ocupado')), implode("\n", $resultados));
    $this->assertSame(1, count(array_filter($resultados, fn ($r) => str_starts_with($r, 'YV-'))), implode("\n", $resultados));
    $this->assertSame(1, (int) $this->pdo->query('SELECT COUNT(*) FROM turnos')->fetchColumn());
  }
}
