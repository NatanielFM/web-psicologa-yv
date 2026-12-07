<?php
// Router para el servidor de desarrollo de PHP, imita public/.htaccess:
//   php -S localhost:8080 -t public dev/router.php
$ruta = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';

if (str_starts_with($ruta, '/api/')) {
  require __DIR__ . '/../public/index.php';
  return true;
}
// Como en producción: index.php no se llama directo y los archivos ocultos no se sirven.
if ($ruta === '/index.php' || preg_match('#/\.#', $ruta)) {
  http_response_code(404);
  return true;
}
// php -S prefiere index.php en las carpetas; en producción DirectoryIndex es solo index.html.
$carpeta = __DIR__ . '/../public' . $ruta;
if (is_dir($carpeta) && is_file("$carpeta/index.html")) {
  header('Content-Type: text/html; charset=UTF-8');
  // Sin Content-Length, php -S cierra la conexión para marcar el fin y algunos proxys (el túnel de VS Code) se quedan esperando.
  header('Content-Length: ' . filesize("$carpeta/index.html"));
  readfile("$carpeta/index.html");
  return true;
}
return false; // archivo estático: lo sirve php -S
