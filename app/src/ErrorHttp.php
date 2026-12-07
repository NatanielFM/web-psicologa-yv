<?php
declare(strict_types=1);

namespace Yv;

/** Rechazo esperado (datos inválidos, horario ocupado, límite): se responde con su estado y su JSON. */
final class ErrorHttp extends \RuntimeException
{
  public function __construct(public readonly int $estado, public readonly array $datos)
  {
    parent::__construct($datos['mensaje'] ?? $datos['error'] ?? 'error');
  }
}
