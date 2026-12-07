<?php
declare(strict_types=1);

require_once __DIR__ . '/../datos-test.php';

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
    prepararBaseDeTest($this->pdo);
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
