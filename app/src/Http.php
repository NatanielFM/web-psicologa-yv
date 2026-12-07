<?php
declare(strict_types=1);

namespace Yv;

/** Enrutador mínimo de la API: [método, patrón] → función. Responde siempre JSON. */
final class Http
{
  /** @var list<array{0: string, 1: string, 2: callable}> */
  private array $rutas = [];

  public function ruta(string $metodo, string $patron, callable $accion): void
  {
    $this->rutas[] = [$metodo, $patron, $accion];
  }

  public function despachar(string $metodo, string $ruta): void
  {
    try {
      foreach ($this->rutas as [$m, $patron, $accion]) {
        if (preg_match('#^' . $patron . '$#', $ruta, $p)) {
          if ($m !== $metodo) continue;
          self::json(200, $accion(...array_filter($p, 'is_string', ARRAY_FILTER_USE_KEY)));
          return;
        }
      }
      self::json(404, ['error' => 'no_encontrado']);
    } catch (\Throwable $e) {
      error_log((string) $e);
      $detalle = Config::get()['entorno'] === 'produccion' ? [] : ['detalle' => $e->getMessage()];
      self::json(500, ['error' => 'error_interno', 'mensaje' => 'Algo salió mal. Probá de nuevo en un rato.'] + $detalle);
    }
  }

  public static function json(int $estado, mixed $datos): void
  {
    http_response_code($estado);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
  }
}
