<?php
declare(strict_types=1);

require_once __DIR__ . '/BaseIntegracion.php';

/** La API por HTTP, con el servidor de PHP apuntando a la base de tests. Usa la hora real. */
final class ApiTest extends BaseIntegracion
{
  private const PUERTO = 8098;
  /** @var resource|null */
  private static $servidor = null;

  public static function setUpBeforeClass(): void
  {
    parent::setUpBeforeClass();
    $raiz = dirname(__DIR__, 2);
    self::$servidor = proc_open(
      [PHP_BINARY, '-S', '127.0.0.1:' . self::PUERTO, '-t', "$raiz/public", "$raiz/dev/router.php"],
      [1 => ['file', 'NUL', 'w'], 2 => ['file', 'NUL', 'w']], $tubos, $raiz, ['YV_ENTORNO' => 'test'] + getenv(),
    );
    for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', self::PUERTO); $i++) usleep(100_000);
  }

  public static function tearDownAfterClass(): void
  {
    if (self::$servidor) proc_terminate(self::$servidor);
  }

  /** @return array{0: int, 1: array} estado y JSON */
  private static function pedir(string $metodo, string $ruta, ?array $json = null, string $tipo = 'application/json'): array
  {
    $c = curl_init('http://127.0.0.1:' . self::PUERTO . $ruta);
    curl_setopt_array($c, [CURLOPT_CUSTOMREQUEST => $metodo, CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => ["Content-Type: $tipo"]]);
    if ($json !== null) curl_setopt($c, CURLOPT_POSTFIELDS, json_encode($json));
    $cuerpo = curl_exec($c);
    return [curl_getinfo($c, CURLINFO_RESPONSE_CODE), json_decode((string) $cuerpo, true) ?? ['crudo' => $cuerpo]];
  }

  /** Primer horario libre que ofrece la API (como lo elegiría el paciente). */
  private static function primerHorario(string $modalidad): array
  {
    [, $r] = self::pedir('GET', "/api/disponibilidad?modalidad=$modalidad");
    $fecha = array_key_first($r['dias']);
    return [$fecha, $r['dias'][$fecha][0]];
  }

  private static function datos(string $modalidad, string $inicio, string $telefono = '3764111111'): array
  {
    return ['modalidad' => $modalidad, 'inicio' => $inicio, 'nombre' => 'Paciente Http', 'telefono' => $telefono, 'email' => 'http@example.com', 'acepta_privacidad' => true];
  }

  public function testConfiguracionPublica(): void
  {
    [$estado, $r] = self::pedir('GET', '/api/reserva');
    $this->assertSame(200, $estado);
    $this->assertSame(['PRESENCIAL', 'VIRTUAL'], $r['modalidades']);
    $this->assertSame(50000, $r['precio_virtual']);
    $this->assertArrayNotHasKey('transf_cvu', $r, 'los datos de pago se muestran recién al reservar');
  }

  public function testReservaVirtualYElHorarioDesapareceDeLaDisponibilidad(): void
  {
    [$fecha, $horario] = self::primerHorario('virtual');
    [$estado, $r] = self::pedir('POST', '/api/turnos', self::datos('virtual', $horario['inicio']));
    $this->assertSame(200, $estado, json_encode($r));
    $this->assertSame('PENDIENTE_PAGO', $r['estado']);
    $this->assertSame(['tipo', 'monto', 'alias', 'cvu', 'titular', 'concepto', 'vence_en', 'vence_cuando'], array_keys($r['pago']));
    $this->assertSame($r['codigo'], $r['pago']['concepto']);
    $this->assertStringStartsWith('https://wa.me/5493764000000?text=', $r['whatsapp_url']);
    $this->assertStringContainsString(rawurlencode($r['codigo']), $r['whatsapp_url']);
    $this->assertStringContainsString(rawurlencode('$50.000'), $r['whatsapp_url']);

    [, $despues] = self::pedir('GET', "/api/disponibilidad?modalidad=presencial&desde=$fecha&hasta=$fecha");
    $this->assertNotContains($horario['inicio'], array_column($despues['dias'][$fecha] ?? [], 'inicio'), 'tampoco se ofrece en la otra modalidad');
  }

  public function testReservaPresencialTraeDireccionYSinPago(): void
  {
    [, $horario] = self::primerHorario('PRESENCIAL');
    [$estado, $r] = self::pedir('POST', '/api/turnos', self::datos('PRESENCIAL', $horario['inicio']));
    $this->assertSame(200, $estado);
    $this->assertSame('CONFIRMADO', $r['estado']);
    $this->assertSame('Calle Falsa 123', $r['direccion']);
    $this->assertNull($r['pago']);
    $this->assertSame(45000, $r['monto']);
  }

  public function testMismoHorarioDosVecesDa409ConLaListaActualizada(): void
  {
    [, $horario] = self::primerHorario('VIRTUAL');
    self::pedir('POST', '/api/turnos', self::datos('VIRTUAL', $horario['inicio']));
    [$estado, $r] = self::pedir('POST', '/api/turnos', self::datos('VIRTUAL', $horario['inicio'], '3764222222'));
    $this->assertSame(409, $estado);
    $this->assertSame('horario_ocupado', $r['error']);
    $this->assertNotContains($horario['inicio'], array_column($r['horarios'], 'inicio'));
  }

  public function testErroresDeEntrada(): void
  {
    $this->assertSame(422, self::pedir('POST', '/api/turnos', ['modalidad' => 'VIRTUAL'])[0]);
    $this->assertSame(415, self::pedir('POST', '/api/turnos', ['a' => 1], 'application/x-www-form-urlencoded')[0], 'un formulario de otro sitio no puede postear');
    $this->assertSame(400, self::pedir('GET', '/api/disponibilidad?modalidad=otra')[0]);
    $this->assertSame(400, self::pedir('GET', '/api/disponibilidad?modalidad=VIRTUAL&desde=2026-13-45')[0]);
    $this->assertSame(405, self::pedir('DELETE', '/api/turnos')[0]);
    $this->assertSame(404, self::pedir('GET', '/api/nada')[0]);
  }
}
