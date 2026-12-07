<?php
declare(strict_types=1);

namespace Yv\Notificar;

/** Avisos de un turno. Hoy: WhatsApp por enlace. A futuro: email (EMAIL_ENABLED). */
interface Notificador
{
  /**
   * @param string $evento 'reservado' (paciente → profesional), 'reprogramado', 'pago_confirmado' o 'cancelado' (profesional → paciente)
   * @return string|null enlace si el aviso lo termina de mandar una persona (WhatsApp), null si ya se envió o no aplica
   */
  public function avisar(string $evento, array $turno, array $config): ?string;
}
