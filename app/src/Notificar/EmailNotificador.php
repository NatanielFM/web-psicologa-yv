<?php
declare(strict_types=1);

namespace Yv\Notificar;

use Yv\Config;

/**
 * Avisos por email por SMTP (cuenta de email de Hostinger, Resend, etc.).
 * Con email.enabled = false no se envía nada: solo queda una línea en el log (sin datos del paciente).
 * Nunca corta el pedido: si el envío falla, se registra y sigue.
 */
final class EmailNotificador implements Notificador
{
  /** @var callable(array): void */
  private $enviar;
  /** @var callable(string): void */
  private $log;

  /**
   * @param array $opciones la sección 'email' de config.php
   * @param callable|null $enviar para tests: recibe cada mensaje en lugar de mandarlo por SMTP
   * @param callable|null $log para tests: recibe cada línea de log
   */
  public function __construct(private array $opciones, ?callable $enviar = null, ?callable $log = null)
  {
    $this->enviar = $enviar ?? fn (array $m) => $this->enviarSmtp($m);
    $this->log = $log ?? fn (string $linea) => error_log($linea);
  }

  public static function desdeConfig(): self
  {
    return new self(Config::get()['email'] ?? ['enabled' => false]);
  }

  public function avisar(string $evento, array $turno, array $config): ?string
  {
    foreach (PlantillasEmail::mensajes($evento, $turno, $config, (string) ($this->opciones['profesional'] ?? '')) as $m) {
      $resumen = "$evento {$turno['codigo']} → {$m['destinatario']}";
      if (($this->opciones['enabled'] ?? false) !== true) {
        ($this->log)("[email desactivado] $resumen: no se envió");
        continue;
      }
      try {
        ($this->enviar)($m);
        ($this->log)("[email] enviado $resumen");
      } catch (\Throwable $e) {
        ($this->log)("[email] ERROR $resumen: " . $e->getMessage());
      }
    }
    return null;
  }

  private function enviarSmtp(array $m): void
  {
    $base = dirname(__DIR__, 2) . '/vendor/PHPMailer/';
    require_once $base . 'Exception.php';
    require_once $base . 'PHPMailer.php';
    require_once $base . 'SMTP.php';
    $o = $this->opciones;
    $mail = new \PHPMailer\PHPMailer\PHPMailer(true);
    $mail->isSMTP();
    $mail->Host = $o['smtp_host'];
    $mail->Port = (int) $o['smtp_puerto'];
    $mail->SMTPAuth = true;
    $mail->Username = $o['smtp_usuario'];
    $mail->Password = $o['smtp_clave'];
    $mail->SMTPSecure = (int) $o['smtp_puerto'] === 465 ? \PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_SMTPS : \PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_STARTTLS;
    $mail->Timeout = 15; // que un SMTP lento no deje colgada la reserva
    $mail->CharSet = 'UTF-8';
    $mail->setFrom($o['remitente'], 'Yamila Volpe · Psicóloga');
    $mail->addAddress($m['para']);
    $mail->Subject = $m['asunto'];
    $mail->isHTML(true);
    $mail->Body = $m['html'];
    $mail->AltBody = $m['texto'];
    $mail->send();
  }
}
