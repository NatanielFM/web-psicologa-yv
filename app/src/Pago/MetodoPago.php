<?php
declare(strict_types=1);

namespace Yv\Pago;

/** Cómo paga el paciente un turno pendiente. Hoy: transferencia manual. A futuro: Checkout de Mercado Pago. */
interface MetodoPago
{
  /** Datos que se le muestran al paciente para pagar el turno (fila de `turnos` + fila de `configuracion`). */
  public function instrucciones(array $turno, array $config): array;
}
