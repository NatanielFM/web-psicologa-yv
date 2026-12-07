<?php
declare(strict_types=1);

namespace Yv;

/**
 * Normaliza un WhatsApp al formato internacional que usa wa.me (solo dígitos).
 * Argentina por defecto: "0376 15 488-2213" → "5493764882213". Del exterior: empezar con "+".
 */
final class Telefono
{
  public static function normalizar(string $entrada): ?string
  {
    $texto = trim($entrada);
    $d = preg_replace('/\D/', '', $texto);
    $conMas = str_starts_with($texto, '+');

    if ($conMas && !str_starts_with($d, '54')) {
      return strlen($d) >= 8 && strlen($d) <= 15 ? $d : null;
    }
    if (str_starts_with($d, '54') && ($conMas || strlen($d) >= 12)) {
      $d = substr($d, 2);
      if (str_starts_with($d, '9')) $d = substr($d, 1);
    }
    $d = ltrim($d, '0');
    // Con 12 dígitos sobra el "15" de celular después del código de área (2 a 4 dígitos).
    if (strlen($d) === 12) {
      foreach ([2, 3, 4] as $i) {
        if (substr($d, $i, 2) === '15') {
          $d = substr($d, 0, $i) . substr($d, $i + 2);
          break;
        }
      }
    }
    return strlen($d) === 10 ? "549$d" : null;
  }
}
