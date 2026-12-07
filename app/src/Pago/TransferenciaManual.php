<?php
declare(strict_types=1);

namespace Yv\Pago;

use Yv\Tiempo;

/** Transferencia a la cuenta de Mercado Pago de la profesional; ella confirma el pago desde el panel. */
final class TransferenciaManual implements MetodoPago
{
  public function instrucciones(array $turno, array $config): array
  {
    $vence = Tiempo::desdeDb($turno['vence_en']);
    return [
      'tipo' => 'transferencia',
      'monto' => (int) $turno['monto'],
      'alias' => $config['transf_alias'],
      'cvu' => $config['transf_cvu'],
      'titular' => $config['transf_titular'],
      'concepto' => $turno['codigo'],
      'vence_en' => Tiempo::iso($vence),
      'vence_cuando' => Tiempo::cuando($vence),
    ];
  }
}
