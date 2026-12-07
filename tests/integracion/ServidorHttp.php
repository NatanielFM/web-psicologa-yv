<?php
declare(strict_types=1);

/** Levanta `php -S` contra la base de tests y hace pedidos HTTP con cookies. Para tests que usan la hora real. */
trait ServidorHttp
{
  /** @var resource|null */
  private static $servidor = null;
  private static string $cookies = '';

  private static function levantarServidor(): void
  {
    $raiz = dirname(__DIR__, 2);
    self::$servidor = proc_open(
      [PHP_BINARY, '-S', '127.0.0.1:' . self::PUERTO, '-t', "$raiz/public", "$raiz/dev/router.php"],
      [1 => ['file', 'NUL', 'w'], 2 => ['file', 'NUL', 'w']], $tubos, $raiz, ['YV_ENTORNO' => 'test'] + getenv(),
    );
    for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', self::PUERTO); $i++) usleep(100_000);
  }

  private static function bajarServidor(): void
  {
    if (self::$servidor) proc_terminate(self::$servidor);
    if (self::$cookies && is_file(self::$cookies)) unlink(self::$cookies);
  }

  /** Pedidos sin la sesión del panel (otro "navegador"). */
  private static function olvidarCookies(): void
  {
    if (self::$cookies && is_file(self::$cookies)) unlink(self::$cookies);
    self::$cookies = tempnam(sys_get_temp_dir(), 'yv-cookies');
  }

  /** @return array{0: int, 1: array} estado y JSON */
  private static function pedir(string $metodo, string $ruta, ?array $json = null, string $tipo = 'application/json', array $cabeceras = []): array
  {
    if (!self::$cookies) self::olvidarCookies();
    $c = curl_init('http://127.0.0.1:' . self::PUERTO . $ruta);
    curl_setopt_array($c, [
      CURLOPT_CUSTOMREQUEST => $metodo,
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_HTTPHEADER => array_merge(["Content-Type: $tipo"], $cabeceras),
      CURLOPT_COOKIEJAR => self::$cookies,
      CURLOPT_COOKIEFILE => self::$cookies,
    ]);
    if ($json !== null) curl_setopt($c, CURLOPT_POSTFIELDS, json_encode($json));
    $cuerpo = curl_exec($c);
    return [curl_getinfo($c, CURLINFO_RESPONSE_CODE), json_decode((string) $cuerpo, true) ?? ['crudo' => $cuerpo]];
  }
}
