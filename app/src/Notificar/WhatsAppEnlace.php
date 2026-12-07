<?php
declare(strict_types=1);

namespace Yv\Notificar;

use Yv\Plantillas;

/** Arma un enlace wa.me con el mensaje precargado; el envío lo hace la persona que lo toca. */
final class WhatsAppEnlace implements Notificador
{
  public function avisar(string $evento, array $turno, array $config): ?string
  {
    return match ($evento) {
      // El paciente le escribe a la profesional.
      'reservado' => self::enlace(
        $config['whatsapp'],
        Plantillas::texto(Plantillas::WHATSAPP['reservado_' . strtolower($turno['modalidad'])], $turno, $config),
      ),
      default => null,
    };
  }

  public static function enlace(string $numero, string $texto): ?string
  {
    return $numero === '' ? null : 'https://wa.me/' . $numero . '?text=' . rawurlencode($texto);
  }
}
