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
      $existe = false;
      foreach ($this->rutas as [$m, $patron, $accion]) {
        if (!preg_match('#^' . $patron . '$#', $ruta, $p)) continue;
        $existe = true;
        if ($m !== $metodo) continue;
        self::json(200, $accion(...array_filter($p, 'is_string', ARRAY_FILTER_USE_KEY)));
        return;
      }
      throw $existe
        ? new ErrorHttp(405, ['error' => 'metodo_no_permitido'])
        : new ErrorHttp(404, ['error' => 'no_encontrado']);
    } catch (ErrorHttp $e) {
      self::json($e->estado, $e->datos);
    } catch (\Throwable $e) {
      error_log((string) $e);
      $detalle = Config::get()['entorno'] === 'produccion' ? [] : ['detalle' => $e->getMessage()];
      self::json(500, ['error' => 'error_interno', 'mensaje' => 'Algo salió mal de nuestro lado. Probá de nuevo en unos minutos.'] + $detalle);
    }
  }

  /** Cuerpo JSON de la solicitud. Exigir application/json evita que un formulario de otro sitio pueda postear. */
  public static function cuerpo(): array
  {
    if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) {
      throw new ErrorHttp(415, ['error' => 'tipo_no_soportado']);
    }
    $crudo = file_get_contents('php://input', length: 16_384 + 1);
    $datos = strlen($crudo) > 16_384 ? null : json_decode($crudo, true);
    if (!is_array($datos)) throw new ErrorHttp(400, ['error' => 'solicitud_invalida', 'mensaje' => 'No pudimos leer los datos enviados.']);
    return $datos;
  }

  public static function json(int $estado, mixed $datos): void
  {
    http_response_code($estado);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('X-Robots-Tag: noindex');
    $cuerpo = json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    // Con largo declarado, los proxys saben dónde termina la respuesta (sin él, el túnel de VS Code quedaba esperando).
    header('Content-Length: ' . strlen($cuerpo));
    echo $cuerpo;
  }
}
