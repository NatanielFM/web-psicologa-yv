<?php
declare(strict_types=1);

use PHPUnit\Framework\TestCase;
use Yv\Notificar\EmailNotificador;

final class EmailNotificadorTest extends TestCase
{
  private const CONFIG = [
    'direccion' => 'Calle Falsa 123', 'transf_alias' => 'alias.prueba', 'transf_cvu' => '0000003100000000000001',
    'transf_titular' => 'Titular Prueba', 'link_videollamada' => 'https://meet.example/abc',
  ];

  private static function turno(array $cambios = []): array
  {
    return $cambios + [
      'codigo' => 'YV-4821', 'modalidad' => 'PRESENCIAL', 'estado' => 'CONFIRMADO', 'nombre' => 'Lucía <b>Pérez</b>',
      'telefono' => '5493764123456', 'email' => 'lucia@example.com', 'monto' => 50000,
      'inicio' => '2026-12-17 21:00:00', 'fin' => '2026-12-17 21:50:00', 'vence_en' => null,
    ];
  }

  /** @return array{0: list<array>, 1: list<string>} mensajes enviados y líneas de log */
  private static function avisar(bool $activo, string $evento, array $turno, string $profesional = 'yamila@example.com'): array
  {
    $enviados = [];
    $log = [];
    (new EmailNotificador(['enabled' => $activo, 'profesional' => $profesional], function (array $m) use (&$enviados) { $enviados[] = $m; }, function (string $l) use (&$log) { $log[] = $l; }))
      ->avisar($evento, $turno, self::CONFIG);
    return [$enviados, $log];
  }

  public function testDesactivadoNoEnviaNadaYSoloDejaUnLogSinDatosPersonales(): void
  {
    [$enviados, $log] = self::avisar(false, 'reservado', self::turno());
    $this->assertSame([], $enviados);
    $this->assertSame([
      '[email desactivado] reservado YV-4821 → paciente: no se envió',
      '[email desactivado] reservado YV-4821 → profesional: no se envió',
    ], $log);
    $this->assertStringNotContainsString('lucia@', implode("\n", $log));
  }

  public function testReservaPresencial(): void
  {
    [$enviados] = self::avisar(true, 'reservado', self::turno());
    $this->assertSame(['lucia@example.com', 'yamila@example.com'], array_column($enviados, 'para'));
    $this->assertSame('Tu turno del jueves 17/12 a las 18:00 está confirmado', $enviados[0]['asunto']);
    $this->assertStringContainsString('Calle Falsa 123', $enviados[0]['html']);
    $this->assertStringContainsString('Lucía &lt;b&gt;Pérez&lt;/b&gt;', $enviados[0]['html'], 'los datos se escapan en el HTML');
    $this->assertStringStartsWith('Nuevo turno: Lucía <b>Pérez</b> · jueves 17/12', $enviados[1]['asunto']);
  }

  public function testReservaVirtualPendienteLlevaLosDatosDePago(): void
  {
    [$enviados] = self::avisar(true, 'reservado', self::turno(['modalidad' => 'VIRTUAL', 'estado' => 'PENDIENTE_PAGO', 'vence_en' => '2026-12-17 03:00:00']), '');
    $this->assertCount(1, $enviados, 'sin email de la profesional configurado, solo al paciente');
    $this->assertSame('Reservaste tu turno del jueves 17/12 a las 18:00: falta el pago', $enviados[0]['asunto']);
    foreach (['$50.000', 'alias.prueba', '0000003100000000000001', 'jueves 17/12 a las 00:00', 'YV-4821'] as $dato) {
      $this->assertStringContainsString($dato, $enviados[0]['texto']);
    }
  }

  public function testPagoReprogramacionYCancelacion(): void
  {
    $this->assertStringContainsString('https://meet.example/abc', self::avisar(true, 'pago_confirmado', self::turno(['modalidad' => 'VIRTUAL']))[0][0]['texto']);
    $this->assertSame('Cambié tu turno al jueves 17/12 a las 18:00', self::avisar(true, 'reprogramado', self::turno())[0][0]['asunto']);
    $this->assertSame('Tu turno del jueves 17/12 a las 18:00 fue cancelado', self::avisar(true, 'cancelado', self::turno())[0][0]['asunto']);
  }

  public function testSinEmailDelPacienteNoSeLeEscribe(): void
  {
    $this->assertSame([], self::avisar(true, 'cancelado', self::turno(['email' => '']))[0]);
  }

  public function testUnErrorDeEnvioSeRegistraYNoCortaElPedido(): void
  {
    $log = [];
    (new EmailNotificador(['enabled' => true], fn () => throw new RuntimeException('SMTP caído'), function (string $l) use (&$log) { $log[] = $l; }))
      ->avisar('cancelado', self::turno(), self::CONFIG);
    $this->assertSame(['[email] ERROR cancelado YV-4821 → paciente: SMTP caído'], $log);
  }
}
