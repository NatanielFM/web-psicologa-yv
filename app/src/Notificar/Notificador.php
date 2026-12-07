<?php
declare(strict_types=1);

namespace Yv\Notificar;

/** Avisos de un turno. Hoy: WhatsApp por enlace. A futuro: email (EMAIL_ENABLED). */
interface Notificador
{
  /**
   * @param string $evento 'reservado' (por ahora; reprogramado, pago_confirmado y cancelado llegan con el panel)
   * @return string|null enlace si el aviso lo termina de mandar una persona (WhatsApp), null si ya se envió o no aplica
   */
  public function avisar(string $evento, array $turno, array $config): ?string;
}
