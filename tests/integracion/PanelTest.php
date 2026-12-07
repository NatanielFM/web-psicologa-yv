<?php
declare(strict_types=1);

use Yv\Disponibilidad;
use Yv\ErrorHttp;
use Yv\Notificar\WhatsAppEnlace;
use Yv\Tiempo;
use Yv\Turnos;

require_once __DIR__ . '/BaseIntegracion.php';

/** Operaciones del panel con la hora fija de BaseIntegracion (lunes 7/12/2026 09:00 AR). */
final class PanelTest extends BaseIntegracion
{
  private function cargar(string $fecha, string $hora, string $nombre, string $modalidad = 'PRESENCIAL', bool $pagado = false): array
  {
    return Turnos::crearDesdePanel($this->pdo, [
      'modalidad' => $modalidad, 'inicio' => Tiempo::iso(Tiempo::local($fecha, $hora)), 'nombre' => $nombre,
      'telefono' => '3764' . random_int(100000, 999999), 'pagado' => $pagado,
    ], self::ahora(), true);
  }

  private static function mov(array $turno, string $fecha, string $hora): array
  {
    return ['id' => $turno['id'], 'inicio' => Tiempo::iso(Tiempo::local($fecha, $hora))];
  }

  private function rechazo(callable $f): ErrorHttp
  {
    try {
      $f();
    } catch (ErrorHttp $e) {
      return $e;
    }
    $this->fail('Se esperaba un rechazo');
  }

  private function horasLibres(string $fecha, string $modalidad = 'PRESENCIAL'): array
  {
    return array_column(Turnos::disponibilidad($this->pdo, $fecha, $fecha)->libres($modalidad, self::ahora(), $fecha, $fecha)[$fecha] ?? [], 'hora');
  }

  private function horaDe(int $id): string
  {
    return Tiempo::enArgentina(Tiempo::desdeDb(Turnos::buscar($this->pdo, $id)['inicio']), 'd H:i');
  }

  public function testCriterioDeMauroEnElServidor(): void
  {
    $mauro = $this->cargar('2026-12-12', '18:00', 'Mauro');
    $this->assertNotContains('18:00', $this->horasLibres('2026-12-12'));
    $this->assertContains('18:00', $this->horasLibres('2026-12-13'));

    Turnos::mover($this->pdo, [self::mov($mauro, '2026-12-13', '18:00')], self::ahora(), false);

    $this->assertContains('18:00', $this->horasLibres('2026-12-12'));
    $this->assertNotContains('18:00', $this->horasLibres('2026-12-13'));
  }

  public function testUnConflictoNoAplicaNingunCambio(): void
  {
    $a = $this->cargar('2026-12-10', '10:00', 'Ana');
    $b = $this->cargar('2026-12-10', '11:00', 'Beto');
    $c = $this->cargar('2026-12-10', '12:00', 'Carla');
    $e = $this->rechazo(fn () => Turnos::mover($this->pdo, [self::mov($a, '2026-12-11', '10:00'), self::mov($b, '2026-12-10', '12:00')], self::ahora(), true));
    $this->assertSame(409, $e->estado);
    $this->assertSame('conflictos', $e->datos['error']);
    $this->assertSame($b['id'], $e->datos['conflictos'][0]['id']);
    $this->assertStringContainsString('ya está el turno de Carla', $e->datos['conflictos'][0]['mensaje']);
    $this->assertSame(['10 10:00', '10 11:00', '10 12:00'], [$this->horaDe($a['id']), $this->horaDe($b['id']), $this->horaDe($c['id'])]);
  }

  public function testSeSuperponeAunqueNoEmpieceALaMismaHora(): void
  {
    $a = $this->cargar('2026-12-10', '10:00', 'Ana');
    $this->cargar('2026-12-10', '11:00', 'Beto');
    $e = $this->rechazo(fn () => Turnos::mover($this->pdo, [self::mov($a, '2026-12-10', '10:30')], self::ahora(), true));
    $this->assertSame('conflictos', $e->datos['error']);
  }

  public function testIntercambiarDosTurnosEnUnSoloGuardado(): void
  {
    $a = $this->cargar('2026-12-10', '10:00', 'Ana');
    $b = $this->cargar('2026-12-10', '11:00', 'Beto');
    Turnos::mover($this->pdo, [self::mov($a, '2026-12-10', '11:00'), self::mov($b, '2026-12-10', '10:00')], self::ahora(), false);
    $this->assertSame(['10 11:00', '10 10:00'], [$this->horaDe($a['id']), $this->horaDe($b['id'])]);
  }

  public function testFueraDeLaDisponibilidadPideConfirmacion(): void
  {
    $a = $this->cargar('2026-12-10', '10:00', 'Ana');
    $e = $this->rechazo(fn () => Turnos::mover($this->pdo, [self::mov($a, '2026-12-10', '21:00')], self::ahora(), false));
    $this->assertSame([409, 'fuera_de_disponibilidad'], [$e->estado, $e->datos['error']]);
    $this->assertSame('10 10:00', $this->horaDe($a['id']), 'sin confirmar no se aplica');
    Turnos::mover($this->pdo, [self::mov($a, '2026-12-10', '21:00')], self::ahora(), true);
    $this->assertSame('10 21:00', $this->horaDe($a['id']));
  }

  public function testUnBloqueoTambienQuedaFueraDeLaDisponibilidad(): void
  {
    $a = $this->cargar('2026-12-10', '10:00', 'Ana');
    $this->pdo->exec("INSERT INTO bloqueos (inicio, fin) VALUES ('2026-12-11 03:00:00', '2026-12-12 03:00:00')");
    $e = $this->rechazo(fn () => Turnos::mover($this->pdo, [self::mov($a, '2026-12-11', '10:00')], self::ahora(), false));
    $this->assertSame('fuera_de_disponibilidad', $e->datos['error']);
  }

  public function testNoSeMueveAlPasadoNiUnTurnoInactivo(): void
  {
    $a = $this->cargar('2026-12-10', '10:00', 'Ana');
    $this->assertSame('conflictos', $this->rechazo(fn () => Turnos::mover($this->pdo, [self::mov($a, '2026-12-07', '08:00')], self::ahora(), true))->datos['error']);
    Turnos::cambiarEstado($this->pdo, $a['id'], 'CANCELADO', self::ahora());
    $e = $this->rechazo(fn () => Turnos::mover($this->pdo, [self::mov($a, '2026-12-10', '11:00')], self::ahora(), true));
    $this->assertStringContainsString('ya no está activo', $e->datos['conflictos'][0]['mensaje']);
  }

  public function testMoverUnPendienteAntesDeSuPlazoAcortaElPlazo(): void
  {
    $t = Turnos::reservar($this->pdo, self::reserva('2026-12-10', '10:00'), self::ahora(), 'ip');
    $this->assertSame('2026-12-08 00:00:00', $t['vence_en']);
    $this->pdo->exec('UPDATE configuracion SET anticipacion_min_h = 0');
    Turnos::mover($this->pdo, [self::mov($t, '2026-12-07', '17:00')], self::ahora(), true);
    $this->assertSame('2026-12-07 20:00:00', Turnos::buscar($this->pdo, $t['id'])['vence_en']);
  }

  public function testPagoRecibidoConfirmaYArmaElAvisoConLaVideollamada(): void
  {
    $t = Turnos::reservar($this->pdo, self::reserva('2026-12-10', '10:00'), self::ahora(), 'ip');
    $ok = Turnos::marcarPagoRecibido($this->pdo, $t['id'], self::ahora('+1 hour'));
    $this->assertSame('CONFIRMADO', $ok['estado']);
    $this->assertSame('2026-12-07 13:00:00', $ok['pago_recibido_en']);
    $aviso = rawurldecode((new WhatsAppEnlace())->avisar('pago_confirmado', $ok, Turnos::config($this->pdo)));
    $this->assertStringStartsWith('https://wa.me/5493764111111?text=Hola Paciente de Prueba, recibí tu pago.', $aviso);
    $this->assertStringContainsString('https://meet.example/abc', $aviso);
    $this->assertSame('CONFIRMADO', Turnos::marcarPagoRecibido($this->pdo, $t['id'], self::ahora('+2 hours'))['estado'], 'repetirlo no cambia nada');
  }

  public function testPagoDeUnTurnoVencidoSoloSiElHorarioSigueLibre(): void
  {
    $t = Turnos::reservar($this->pdo, self::reserva('2026-12-10', '10:00'), self::ahora(), 'ip');
    $this->assertSame('CONFIRMADO', Turnos::marcarPagoRecibido($this->pdo, $t['id'], self::ahora('+13 hours'))['estado'], 'venció pero nadie lo tomó');

    $u = Turnos::reservar($this->pdo, self::reserva('2026-12-10', '11:00', 'VIRTUAL', '3764222222'), self::ahora(), 'ip');
    Turnos::reservar($this->pdo, self::reserva('2026-12-10', '11:00', 'VIRTUAL', '3764333333'), self::ahora('+13 hours'), 'ip-2');
    $e = $this->rechazo(fn () => Turnos::marcarPagoRecibido($this->pdo, $u['id'], self::ahora('+14 hours')));
    $this->assertSame('horario_ocupado', $e->datos['error']);
    $this->assertSame('VENCIDO', Turnos::buscar($this->pdo, $u['id'])['estado']);
  }

  public function testPresencialNoEsperaPago(): void
  {
    $t = $this->cargar('2026-12-10', '10:00', 'Ana');
    $this->assertSame('estado_invalido', $this->rechazo(fn () => Turnos::marcarPagoRecibido($this->pdo, $t['id'], self::ahora()))->datos['error']);
  }

  public function testExtenderPlazoSinPasarseDelInicioYReactivandoUnVencido(): void
  {
    $t = Turnos::reservar($this->pdo, self::reserva('2026-12-08', '10:00'), self::ahora(), 'ip');
    $this->assertSame('2026-12-08 00:00:00', $t['vence_en']);
    $this->assertSame('2026-12-08 12:00:00', Turnos::extenderPlazo($this->pdo, $t['id'], 12, self::ahora())['vence_en']);
    $this->assertSame('2026-12-08 13:00:00', Turnos::extenderPlazo($this->pdo, $t['id'], 48, self::ahora())['vence_en'], 'tope: el inicio de la sesión');

    $u = Turnos::reservar($this->pdo, self::reserva('2026-12-10', '10:00', 'VIRTUAL', '3764222222'), self::ahora(), 'ip');
    $r = Turnos::extenderPlazo($this->pdo, $u['id'], 6, self::ahora('+13 hours'));
    $this->assertSame(['PENDIENTE_PAGO', '2026-12-08 07:00:00'], [$r['estado'], $r['vence_en']]);
  }

  public function testCancelarLiberaElHorarioYQuedaEnElHistorial(): void
  {
    $t = $this->cargar('2026-12-10', '10:00', 'Ana');
    $this->assertNotContains('10:00', $this->horasLibres('2026-12-10'));
    $c = Turnos::cambiarEstado($this->pdo, $t['id'], 'CANCELADO', self::ahora());
    $this->assertSame(['CANCELADO', self::AHORA], [$c['estado'], $c['cancelado_en']]);
    $this->assertContains('10:00', $this->horasLibres('2026-12-10'));
    $this->assertSame('CONFIRMADO', Turnos::reservar($this->pdo, self::reserva('2026-12-10', '10:00', 'PRESENCIAL'), self::ahora(), 'ip')['estado']);
    $this->assertSame(2, (int) $this->pdo->query('SELECT COUNT(*) FROM turnos')->fetchColumn());
    $this->assertSame('estado_invalido', $this->rechazo(fn () => Turnos::cambiarEstado($this->pdo, $t['id'], 'CANCELADO', self::ahora()))->datos['error']);
  }

  public function testRealizadoOAusenteSoloDespuesDeEmpezar(): void
  {
    $t = $this->cargar('2026-12-10', '10:00', 'Ana');
    $this->assertSame('todavia_no', $this->rechazo(fn () => Turnos::cambiarEstado($this->pdo, $t['id'], 'REALIZADO', self::ahora()))->datos['error']);
    $despues = Tiempo::local('2026-12-10', '11:00');
    $this->assertSame('AUSENTE', Turnos::cambiarEstado($this->pdo, $t['id'], 'AUSENTE', $despues)['estado']);
    $this->assertSame('REALIZADO', Turnos::cambiarEstado($this->pdo, $t['id'], 'REALIZADO', $despues)['estado'], 'se puede corregir');
  }

  public function testEliminarSoloSinPagoRegistrado(): void
  {
    $sin = $this->cargar('2026-12-10', '10:00', 'Spam');
    $con = $this->cargar('2026-12-10', '11:00', 'Pagó', 'VIRTUAL', true);
    Turnos::eliminar($this->pdo, $sin['id']);
    $this->assertNull(Turnos::buscar($this->pdo, $sin['id']));
    $this->assertSame('pagado', $this->rechazo(fn () => Turnos::eliminar($this->pdo, $con['id']))->datos['error']);
  }

  public function testTurnoCargadoAMano(): void
  {
    $p = $this->cargar('2026-12-10', '10:00', 'Presencial Uno');
    $this->assertSame(['CONFIRMADO', 'PANEL', 45000], [$p['estado'], $p['origen'], $p['monto']]);
    $this->assertNotNull($p['visto_en'], 'no cuenta como nuevo');
    $v = $this->cargar('2026-12-10', '11:00', 'Virtual Dos', 'VIRTUAL');
    $this->assertSame(['PENDIENTE_PAGO', '2026-12-08 00:00:00'], [$v['estado'], $v['vence_en']]);
    $w = $this->cargar('2026-12-10', '12:00', 'Virtual Pagado', 'VIRTUAL', true);
    $this->assertSame('CONFIRMADO', $w['estado']);
    $this->assertNotNull($w['pago_recibido_en']);

    $pisa = $this->rechazo(fn () => $this->cargar('2026-12-10', '10:30', 'Pisa'));
    $this->assertSame('conflictos', $pisa->datos['error']);
    $fuera = $this->rechazo(fn () => Turnos::crearDesdePanel($this->pdo, ['modalidad' => 'PRESENCIAL', 'inicio' => Tiempo::iso(Tiempo::local('2026-12-10', '21:00')), 'nombre' => 'Tarde', 'telefono' => '3764555555'], self::ahora(), false));
    $this->assertSame('fuera_de_disponibilidad', $fuera->datos['error']);
    $invalido = $this->rechazo(fn () => Turnos::crearDesdePanel($this->pdo, ['modalidad' => 'X'], self::ahora(), true));
    $this->assertSame(['modalidad', 'inicio', 'nombre', 'telefono'], array_keys($invalido->datos['campos']));
  }

  public function testElTableroNoOfreceComoLibreUnTurnoCargadoFueraDeGrilla(): void
  {
    $this->cargar('2026-12-10', '10:30', 'Fuera de grilla');
    // 10:00 termina 10:50 y 11:00 empieza antes de que termine + pausa: ninguno de los dos se ofrece.
    $libres = $this->horasLibres('2026-12-10');
    $this->assertNotContains('10:00', $libres);
    $this->assertNotContains('11:00', $libres);
    $this->assertContains('12:00', $libres);
    $this->assertTrue((new Disponibilidad(['duracion_min' => 50, 'pausa_min' => 10, 'anticipacion_min_h' => 0, 'ventana_dias' => 30], [], [], []))->grillaDelDia('2026-12-10') === []);
  }
}
