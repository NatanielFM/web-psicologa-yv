<?php
declare(strict_types=1);

namespace Yv\Notificar;

use Yv\Plantillas;
use Yv\Tiempo;

/**
 * Emails (HTML + texto). Se editan acá. Hoy están desactivados (config email.enabled = false).
 * Cada mensaje: ['para' => email, 'destinatario' => 'paciente'|'profesional', 'asunto', 'html', 'texto'].
 */
final class PlantillasEmail
{
  /** @return list<array{para: string, destinatario: string, asunto: string, html: string, texto: string}> */
  public static function mensajes(string $evento, array $turno, array $config, string $emailProfesional): array
  {
    $cuando = Tiempo::cuando(Tiempo::desdeDb($turno['inicio']));
    $virtual = $turno['modalidad'] === 'VIRTUAL';
    $datos = [
      'Cuándo' => ucfirst($cuando),
      'Modalidad' => $virtual ? 'Virtual (videollamada)' : 'Presencial',
      'Código de turno' => $turno['codigo'],
    ];
    if (!$virtual && $config['direccion']) $datos['Dirección'] = $config['direccion'];
    $mensajes = [];
    $paciente = fn (string $asunto, array $parrafos, array $filas) => $turno['email'] === '' ? null : self::armar($turno['email'], 'paciente', $asunto, $parrafos, $filas);

    switch ($evento) {
      case 'reservado':
        if ($virtual && $turno['estado'] === 'PENDIENTE_PAGO') {
          $mensajes[] = $paciente("Reservaste tu turno del $cuando: falta el pago", [
            "Hola {$turno['nombre']}, reservaste una sesión virtual para el $cuando.",
            'Para confirmarla, transferí ' . Plantillas::pesos((int) $turno['monto']) . ' antes del ' . Tiempo::cuando(Tiempo::desdeDb($turno['vence_en'])) . '. Si no se abona en ese plazo, el horario se libera.',
            'Cuando verifique el pago te confirmo y te mando el enlace de la videollamada.',
          ], $datos + [
            'Monto' => Plantillas::pesos((int) $turno['monto']),
            'Alias' => $config['transf_alias'],
            'CVU' => $config['transf_cvu'],
            'Titular' => $config['transf_titular'],
            'Concepto' => $turno['codigo'],
          ]);
        } else {
          $mensajes[] = $paciente("Tu turno del $cuando está confirmado", [
            "Hola {$turno['nombre']}, tu turno quedó confirmado. Te espero el $cuando.",
            'Si necesitás cancelar o reprogramar, avisame con al menos 24 horas de anticipación.',
          ], $datos);
        }
        if ($emailProfesional !== '') {
          $mensajes[] = self::armar($emailProfesional, 'profesional', "Nuevo turno: {$turno['nombre']} · $cuando", [
            "{$turno['nombre']} reservó un turno " . ($virtual ? 'virtual (esperando pago)' : 'presencial') . " para el $cuando.",
          ], $datos + ['WhatsApp' => '+' . $turno['telefono'], 'Email' => $turno['email'] ?: '—']);
        }
        break;
      case 'pago_confirmado':
        $mensajes[] = $paciente("Tu sesión del $cuando está confirmada", [
          "Hola {$turno['nombre']}, recibí tu pago. Tu sesión virtual del $cuando quedó confirmada.",
          $config['link_videollamada'] ? "Este es el enlace para la videollamada: {$config['link_videollamada']}" : 'Antes de la sesión te mando el enlace de la videollamada.',
        ], $datos);
        break;
      case 'reprogramado':
        $mensajes[] = $paciente("Cambié tu turno al $cuando", [
          "Hola {$turno['nombre']}, tu turno pasó al $cuando.",
          'Si ese horario no te queda bien, respondeme y lo vemos.',
        ], $datos);
        break;
      case 'cancelado':
        $mensajes[] = $paciente("Tu turno del $cuando fue cancelado", [
          "Hola {$turno['nombre']}, te aviso que el turno del $cuando quedó cancelado.",
          'Si querés coordinar otro día, escribime.',
        ], $datos);
        break;
    }
    return array_values(array_filter($mensajes));
  }

  private static function armar(string $para, string $destinatario, string $asunto, array $parrafos, array $filas): array
  {
    $e = fn ($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
    $html = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>' . $e($asunto) . '</title></head>'
      . '<body style="margin:0;padding:24px;background:#f7f4f4;font-family:Arial,Helvetica,sans-serif;color:#302727;">'
      . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e4dddd;border-radius:16px;">'
      . '<tr><td style="padding:28px 28px 8px;font-family:Georgia,serif;font-style:italic;font-weight:bold;font-size:26px;color:#572d69;">Yamila Volpe · Psicóloga</td></tr>'
      . '<tr><td style="padding:8px 28px 0;font-size:16px;line-height:1.55;">'
      . implode('', array_map(fn ($p) => '<p style="margin:0 0 14px;">' . $e($p) . '</p>', $parrafos))
      . '</td></tr><tr><td style="padding:4px 28px 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;">'
      . implode('', array_map(fn ($k, $v) => '<tr><td style="padding:8px 12px 8px 0;border-top:1px solid #e4dddd;color:#5f5555;width:38%;">' . $e($k) . '</td>'
        . '<td style="padding:8px 0;border-top:1px solid #e4dddd;font-weight:bold;">' . $e($v) . '</td></tr>', array_keys($filas), $filas))
      . '</table></td></tr></table></body></html>';
    $texto = implode("\n\n", $parrafos) . "\n\n" . implode("\n", array_map(fn ($k, $v) => "$k: $v", array_keys($filas), $filas));
    return ['para' => $para, 'destinatario' => $destinatario, 'asunto' => $asunto, 'html' => $html, 'texto' => $texto];
  }
}
