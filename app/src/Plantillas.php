<?php
declare(strict_types=1);

namespace Yv;

/**
 * Textos que ve o envía el paciente. Se editan acá. Variables entre llaves:
 * {nombre} {codigo} {modalidad} {cuando} ("jueves 17/12 a las 18:00") {monto} ("$50.000") {direccion} {link} {vence}.
 */
final class Plantillas
{
  public const WHATSAPP = [
    // Del paciente a la profesional, desde la ventana "Turno reservado".
    'reservado_presencial' => 'Hola Yamila, reservé un turno presencial para el {cuando}. Código {codigo}',
    'reservado_virtual' => 'Hola Yamila, reservé un turno virtual para el {cuando}. Te envío el comprobante de la transferencia de {monto}. Código {codigo}',
    // De la profesional al paciente, desde el panel.
    'reprogramado' => 'Hola {nombre}, te escribo para avisarte que tu turno {modalidad} pasó al {cuando}. Si ese horario no te queda bien, respondeme por acá y lo vemos. Código {codigo}',
    'pago_confirmado' => 'Hola {nombre}, recibí tu pago. Tu sesión virtual del {cuando} quedó confirmada. Este es el enlace para la videollamada: {link}',
    'cancelado' => 'Hola {nombre}, te aviso que el turno {modalidad} del {cuando} quedó cancelado. Si querés coordinar otro día, escribime por acá. Código {codigo}',
  ];

  public static function texto(string $plantilla, array $turno, array $config): string
  {
    $inicio = Tiempo::desdeDb($turno['inicio']);
    $variables = [
      '{nombre}' => $turno['nombre'],
      '{codigo}' => $turno['codigo'],
      '{modalidad}' => strtolower($turno['modalidad']),
      '{cuando}' => Tiempo::cuando($inicio),
      '{monto}' => self::pesos((int) $turno['monto']),
      '{direccion}' => $config['direccion'],
      '{link}' => $config['link_videollamada'],
      '{vence}' => $turno['vence_en'] ? Tiempo::cuando(Tiempo::desdeDb($turno['vence_en'])) : '',
    ];
    return strtr($plantilla, $variables);
  }

  public static function pesos(int $monto): string
  {
    return '$' . number_format($monto, 0, ',', '.');
  }
}
