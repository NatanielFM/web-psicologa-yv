<?php
declare(strict_types=1);

namespace Yv;

use DateTimeImmutable;
use PDO;

/**
 * Sesión de la administradora: sesiones nativas de PHP guardadas fuera de public_html,
 * cookie HttpOnly + SameSite=Strict (+ Secure en producción), vencimiento a las 12 h,
 * límite de intentos por IP y token CSRF obligatorio en todo lo que modifica datos.
 */
final class Auth
{
  public const DURACION_S = 12 * 3600;
  public const MAX_INTENTOS_IP = 5;
  public const VENTANA_MIN = 15;
  public const MAX_INTENTOS_HORA = 50; // tope global: frena un ataque desde muchas IPs

  public static function iniciarSesion(): void
  {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $c = Config::get();
    $dir = self::dirSesiones();
    if (!is_dir($dir)) mkdir($dir, 0700, true);
    session_save_path($dir);
    session_name('yv_admin');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.gc_maxlifetime', (string) self::DURACION_S);
    session_set_cookie_params([
      'lifetime' => 0,
      'path' => '/',
      'secure' => $c['entorno'] === 'produccion' || (($_SERVER['HTTPS'] ?? '') !== '' && $_SERVER['HTTPS'] !== 'off'),
      'httponly' => true,
      'samesite' => 'Strict',
    ]);
    session_start();
  }

  /** Borra archivos de sesión vencidos (por si el hosting tiene apagada la limpieza automática de PHP). */
  public static function limpiarSesiones(): int
  {
    $dir = self::dirSesiones();
    $borrados = 0;
    foreach (glob($dir . '/sess_*') ?: [] as $archivo) {
      if (filemtime($archivo) < time() - self::DURACION_S && @unlink($archivo)) $borrados++;
    }
    return $borrados;
  }

  /** Fuera de public_html: config `sesiones_dir` o una carpeta "sesiones" junto a config.php. */
  private static function dirSesiones(): string
  {
    return Config::get()['sesiones_dir'] ?: dirname(getenv('YV_CONFIG') ?: dirname(__DIR__, 2) . '/config.php') . '/sesiones';
  }

  public static function autenticada(): bool
  {
    self::iniciarSesion();
    return ($_SESSION['admin'] ?? false) === true && ($_SESSION['expira'] ?? 0) > time();
  }

  public static function csrf(): string
  {
    return $_SESSION['csrf'] ?? '';
  }

  /** @return string token CSRF de la sesión nueva */
  public static function login(PDO $pdo, string $clave, string $ipHash, DateTimeImmutable $ahora): string
  {
    $hash = Config::get()['admin_password_hash'] ?? '';
    if ($hash === '') {
      throw new ErrorHttp(503, ['error' => 'sin_clave', 'mensaje' => 'Falta configurar la contraseña del panel (admin_password_hash en config.php).']);
    }
    $desde = Tiempo::aDb($ahora->modify('-' . self::VENTANA_MIN . ' minutes'));
    $porIp = $pdo->prepare('SELECT COUNT(*), MIN(creado_en) FROM login_intentos WHERE ip_hash = ? AND creado_en > ?');
    $porIp->execute([$ipHash, $desde]);
    [$intentos, $primero] = $porIp->fetch(PDO::FETCH_NUM);
    $global = $pdo->prepare('SELECT COUNT(*) FROM login_intentos WHERE creado_en > ?');
    $global->execute([Tiempo::aDb($ahora->modify('-1 hour'))]);
    if ((int) $intentos >= self::MAX_INTENTOS_IP || (int) $global->fetchColumn() >= self::MAX_INTENTOS_HORA) {
      $libre = $primero ? Tiempo::desdeDb($primero)->modify('+' . self::VENTANA_MIN . ' minutes') : $ahora->modify('+' . self::VENTANA_MIN . ' minutes');
      $minutos = max(1, (int) ceil(($libre->getTimestamp() - $ahora->getTimestamp()) / 60));
      throw new ErrorHttp(429, ['error' => 'demasiados_intentos', 'mensaje' => "Demasiados intentos fallidos. Probá de nuevo en $minutos " . ($minutos === 1 ? 'minuto' : 'minutos') . '.']);
    }
    if (!password_verify($clave, $hash)) {
      $pdo->prepare('INSERT INTO login_intentos (ip_hash, creado_en) VALUES (?, ?)')->execute([$ipHash, Tiempo::aDb($ahora)]);
      $quedan = self::MAX_INTENTOS_IP - (int) $intentos - 1;
      throw new ErrorHttp(401, ['error' => 'clave_incorrecta', 'mensaje' => 'La contraseña no es correcta.' . ($quedan > 0 && $quedan <= 2 ? " Te quedan $quedan intentos." : '')]);
    }
    $pdo->prepare('DELETE FROM login_intentos WHERE ip_hash = ?')->execute([$ipHash]);
    self::iniciarSesion();
    session_regenerate_id(true);
    $_SESSION = ['admin' => true, 'expira' => time() + self::DURACION_S, 'csrf' => bin2hex(random_bytes(32))];
    return $_SESSION['csrf'];
  }

  public static function logout(): void
  {
    self::iniciarSesion();
    $_SESSION = [];
    $p = session_get_cookie_params();
    setcookie(session_name(), '', ['expires' => time() - 3600] + array_intersect_key($p, array_flip(['path', 'domain', 'secure', 'httponly', 'samesite'])));
    session_destroy();
  }

  /** Corta el pedido si no hay sesión válida; si el pedido modifica datos, exige además el token CSRF. */
  public static function requerir(bool $modifica): void
  {
    if (!self::autenticada()) {
      throw new ErrorHttp(401, ['error' => 'sin_sesion', 'mensaje' => 'Tu sesión se cerró. Volvé a entrar.']);
    }
    if ($modifica && !hash_equals(self::csrf(), (string) ($_SERVER['HTTP_X_CSRF'] ?? ''))) {
      throw new ErrorHttp(403, ['error' => 'csrf', 'mensaje' => 'Recargá la página y probá de nuevo.']);
    }
    // Para que una pestaña abierta no tenga la sesión bloqueada mientras atiende otros pedidos.
    session_write_close();
  }
}
