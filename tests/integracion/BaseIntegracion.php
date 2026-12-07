<?php
declare(strict_types=1);

use PHPUnit\Framework\TestCase;
use Yv\Db;
use Yv\Migraciones;
use Yv\Tiempo;

/** Tests contra la base yv_test (MySQL local en el puerto 3307). Cada test arranca con la agenda vacía. */
abstract class BaseIntegracion extends TestCase
{
  /** Lunes 7/12/2026 09:00 en Argentina. */
  protected const AHORA = '2026-12-07 12:00:00';

  protected PDO $pdo;

  public static function setUpBeforeClass(): void
  {
    Migraciones::aplicar(Db::conectar());
  }

  protected function setUp(): void
  {
    $this->pdo = Db::conectar();
    $this->pdo->exec('DELETE FROM turnos');
    $this->pdo->exec('DELETE FROM franjas');
    $this->pdo->exec('DELETE FROM bloqueos');
    $this->pdo->exec('DELETE FROM login_intentos');
    $this->pdo->exec("UPDATE configuracion SET duracion_min = 50, pausa_min = 10, anticipacion_min_h = 24, ventana_dias = 30,
      precio_virtual = 50000, precio_presencial = 45000, plazo_pago_h = 12, transf_alias = 'alias.prueba',
      transf_cvu = '0000003100000000000001', transf_titular = 'Titular Prueba', direccion = 'Calle Falsa 123',
      link_videollamada = 'https://meet.example/abc', whatsapp = '5493764000000'");
    // Todos los días, 08:00 a 20:00, las dos modalidades.
    $st = $this->pdo->prepare("INSERT INTO franjas (dia_semana, desde, hasta) VALUES (?, '08:00', '20:00')");
    foreach (range(1, 7) as $dia) $st->execute([$dia]);
  }

  protected static function ahora(string $mas = '+0 minutes'): DateTimeImmutable
  {
    return Tiempo::desdeDb(self::AHORA)->modify($mas);
  }

  /** Datos de reserva válidos para un horario argentino. */
  protected static function reserva(string $fecha, string $hora, string $modalidad = 'VIRTUAL', string $telefono = '3764111111'): array
  {
    return [
      'modalidad' => $modalidad,
      'inicio' => Tiempo::iso(Tiempo::local($fecha, $hora)),
      'nombre' => 'Paciente de Prueba',
      'telefono' => $telefono,
      'email' => 'paciente@example.com',
      'acepta_privacidad' => true,
    ];
  }

  protected function estado(string $codigo): string
  {
    $st = $this->pdo->prepare('SELECT estado FROM turnos WHERE codigo = ?');
    $st->execute([$codigo]);
    return $st->fetchColumn();
  }
}
