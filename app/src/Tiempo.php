<?php
declare(strict_types=1);

namespace Yv;

use DateTimeImmutable;
use DateTimeZone;

/** Conversión entre UTC (base de datos) y hora argentina (lo que ve la gente). */
final class Tiempo
{
  public const ZONA = 'America/Argentina/Buenos_Aires';

  public static function zona(): DateTimeZone
  {
    static $z;
    return $z ??= new DateTimeZone(self::ZONA);
  }

  public static function utc(): DateTimeZone
  {
    static $z;
    return $z ??= new DateTimeZone('UTC');
  }

  public static function ahora(): DateTimeImmutable
  {
    return new DateTimeImmutable('now', self::utc());
  }

  /** 'Y-m-d H:i:s' de la base (UTC) → instante. */
  public static function desdeDb(string $valor): DateTimeImmutable
  {
    return new DateTimeImmutable($valor, self::utc());
  }

  /** Instante → 'Y-m-d H:i:s' en UTC para guardar. */
  public static function aDb(DateTimeImmutable $t): string
  {
    return $t->setTimezone(self::utc())->format('Y-m-d H:i:s');
  }

  /** Fecha y hora argentinas ('2026-12-12', '18:00') → instante. */
  public static function local(string $fecha, string $hora = '00:00'): DateTimeImmutable
  {
    return new DateTimeImmutable("$fecha $hora", self::zona());
  }

  /** Instante → texto en hora argentina con el formato pedido. */
  public static function enArgentina(DateTimeImmutable $t, string $formato): string
  {
    return $t->setTimezone(self::zona())->format($formato);
  }

  /** Instante → ISO 8601 en UTC ('2026-12-12T21:00:00Z'), para la API. */
  public static function iso(DateTimeImmutable $t): string
  {
    return $t->setTimezone(self::utc())->format('Y-m-d\TH:i:s\Z');
  }
}
