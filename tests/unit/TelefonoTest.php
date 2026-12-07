<?php
declare(strict_types=1);

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Yv\Telefono;

final class TelefonoTest extends TestCase
{
  public static function casos(): array
  {
    return [
      'celular local' => ['376 4882213', '5493764882213'],
      'con 0 y 15' => ['0376 15 488-2213', '5493764882213'],
      'CABA con 011 y 15' => ['011 15 1234-5678', '5491112345678'],
      'CABA sin 15' => ['11 1234 5678', '5491112345678'],
      'internacional completo' => ['+54 9 376 488 2213', '5493764882213'],
      'internacional sin 9' => ['+54 376 4882213', '5493764882213'],
      'internacional con 15' => ['+54 9 376 15 4882213', '5493764882213'],
      '549 sin más' => ['5493764882213', '5493764882213'],
      'con paréntesis' => ['(0376) 154-882213', '5493764882213'],
      'exterior' => ['+1 (555) 123-4567', '15551234567'],
      'exterior España' => ['+34 612 34 56 78', '34612345678'],
      'muy corto' => ['4882213', null],
      'vacío' => ['', null],
      'letras' => ['mi número', null],
      'exterior muy corto' => ['+1 555', null],
    ];
  }

  #[DataProvider('casos')]
  public function testNormaliza(string $entrada, ?string $esperado): void
  {
    $this->assertSame($esperado, Telefono::normalizar($entrada));
  }
}
