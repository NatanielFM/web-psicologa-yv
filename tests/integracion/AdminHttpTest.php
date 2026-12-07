<?php
declare(strict_types=1);

require_once __DIR__ . '/BaseIntegracion.php';
require_once __DIR__ . '/ServidorHttp.php';

/** Acceso al panel por HTTP: contraseña, bloqueo por intentos, sesión con cookie y CSRF. */
final class AdminHttpTest extends BaseIntegracion
{
  use ServidorHttp;

  private const PUERTO = 8096;

  public static function setUpBeforeClass(): void
  {
    parent::setUpBeforeClass();
    self::levantarServidor();
  }

  public static function tearDownAfterClass(): void
  {
    self::bajarServidor();
  }

  protected function setUp(): void
  {
    parent::setUp();
    self::olvidarCookies();
  }

  private static function entrar(): string
  {
    [$estado, $r] = self::pedir('POST', '/api/admin/login', ['clave' => CLAVE_PANEL_TEST]);
    self::assertSame(200, $estado, json_encode($r));
    return $r['csrf'];
  }

  public function testSinSesionNoHayDatos(): void
  {
    $this->assertSame(401, self::pedir('GET', '/api/admin/semana')[0]);
    $this->assertSame(401, self::pedir('GET', '/api/admin/turnos')[0]);
    $this->assertSame(['autenticada' => false], self::pedir('GET', '/api/admin/sesion')[1]);
  }

  public function testContraseniaIncorrectaYBloqueoTrasVariosIntentos(): void
  {
    [$estado, $r] = self::pedir('POST', '/api/admin/login', ['clave' => 'otra']);
    $this->assertSame([401, 'clave_incorrecta'], [$estado, $r['error']]);
    for ($i = 0; $i < 4; $i++) self::pedir('POST', '/api/admin/login', ['clave' => 'otra']);
    [$estado, $r] = self::pedir('POST', '/api/admin/login', ['clave' => CLAVE_PANEL_TEST]);
    $this->assertSame(429, $estado, 'bloqueada aunque ahora la contraseña sea correcta');
    $this->assertMatchesRegularExpression('/Probá de nuevo en \d+ minutos?\./', $r['mensaje']);
    $this->assertSame(401, self::pedir('GET', '/api/admin/semana')[0]);
  }

  public function testUnLoginCorrectoBorraLosIntentosFallidos(): void
  {
    for ($i = 0; $i < 4; $i++) self::pedir('POST', '/api/admin/login', ['clave' => 'otra']);
    self::entrar();
    $this->assertSame(0, (int) $this->pdo->query('SELECT COUNT(*) FROM login_intentos')->fetchColumn());
  }

  public function testCookieDeSesionProtegida(): void
  {
    $c = curl_init('http://127.0.0.1:' . self::PUERTO . '/api/admin/login');
    curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => json_encode(['clave' => CLAVE_PANEL_TEST]), CURLOPT_HTTPHEADER => ['Content-Type: application/json'], CURLOPT_RETURNTRANSFER => true, CURLOPT_HEADER => true]);
    $respuesta = curl_exec($c);
    $this->assertMatchesRegularExpression('/^Set-Cookie: yv_admin=[^;]+;.*HttpOnly; SameSite=Strict/mi', $respuesta);
  }

  public function testSesionCsrfYSalir(): void
  {
    $csrf = self::entrar();
    [$estado, $semana] = self::pedir('GET', '/api/admin/semana');
    $this->assertSame(200, $estado);
    $this->assertCount(7, $semana['dias']);
    $this->assertSame(['nuevos' => 0, 'pagos' => 0], $semana['contadores']);
    $this->assertSame(['autenticada' => true, 'csrf' => $csrf], array_intersect_key(self::pedir('GET', '/api/admin/sesion')[1], ['autenticada' => 1, 'csrf' => 1]));

    $nuevo = ['modalidad' => 'PRESENCIAL', 'inicio' => $semana['dias'][6]['horarios'][0]['inicio'] ?? '2030-01-01T12:00:00Z', 'nombre' => 'Por WhatsApp', 'telefono' => '3764123456', 'aceptar_fuera' => true];
    $this->assertSame(403, self::pedir('POST', '/api/admin/turnos', $nuevo)[0], 'sin token CSRF');
    $this->assertSame(403, self::pedir('POST', '/api/admin/turnos', $nuevo, cabeceras: ['X-CSRF: otro'])[0]);

    self::pedir('POST', '/api/admin/logout', []);
    $this->assertSame(401, self::pedir('GET', '/api/admin/semana')[0]);
  }

  public function testReservaWebApareceComoNuevaHastaQueSeAbre(): void
  {
    $csrf = self::entrar();
    [, $disp] = self::pedir('GET', '/api/disponibilidad?modalidad=VIRTUAL');
    $inicio = reset($disp['dias'])[0]['inicio'];
    self::pedir('POST', '/api/turnos', ['modalidad' => 'VIRTUAL', 'inicio' => $inicio, 'nombre' => 'Nueva Paciente', 'telefono' => '3764111222', 'email' => 'n@example.com', 'acepta_privacidad' => true]);

    [, $lista] = self::pedir('GET', '/api/admin/turnos?filtro=nuevos');
    $this->assertSame(['nuevos' => 1, 'pagos' => 1], $lista['contadores']);
    $id = $lista['turnos'][0]['id'];
    $this->assertTrue($lista['turnos'][0]['nuevo']);

    [$estado, $r] = self::pedir('POST', "/api/admin/turnos/$id/visto", [], cabeceras: ["X-CSRF: $csrf"]);
    $this->assertSame(200, $estado);
    $this->assertFalse($r['turno']['nuevo']);

    [$estado, $r] = self::pedir('POST', "/api/admin/turnos/$id/pago-recibido", [], cabeceras: ["X-CSRF: $csrf"]);
    $this->assertSame([200, 'CONFIRMADO'], [$estado, $r['turno']['estado']]);
    $this->assertStringContainsString(rawurlencode('https://meet.example/abc'), $r['aviso_whatsapp']);
    $this->assertSame(['nuevos' => 0, 'pagos' => 0], self::pedir('GET', '/api/admin/turnos')[1]['contadores']);

    [, $busqueda] = self::pedir('GET', '/api/admin/turnos?q=' . rawurlencode('nueva'));
    $this->assertSame('Nueva Paciente', $busqueda['turnos'][0]['nombre']);
    $this->assertSame([], self::pedir('GET', '/api/admin/turnos?q=' . rawurlencode('%'))[1]['turnos'], 'el % se busca literal');
  }
}
