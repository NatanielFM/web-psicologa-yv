# MySQL local del proyecto: usa los binarios de MySQL 8 ya instalados, con una carpeta de datos
# propia (fuera del repo) y el puerto 3307, sin servicio de Windows ni permisos de administrador.
# Uso:  .\dev\mysql.ps1            (inicializa la primera vez y deja el servidor corriendo en esta consola)
#       .\dev\mysql.ps1 detener
param([ValidateSet('iniciar', 'detener')][string]$accion = 'iniciar')

$bin = 'C:\Program Files\MySQL\MySQL Server 8.0\bin'
$datos = Join-Path $env:LOCALAPPDATA 'yv-mysql\data'
$puerto = 3307

if ($accion -eq 'detener') {
  & "$bin\mysqladmin.exe" -h 127.0.0.1 -P $puerto -u root shutdown
  exit $LASTEXITCODE
}

if (-not (Test-Path $datos)) {
  New-Item -ItemType Directory -Force (Split-Path $datos) | Out-Null
  # root sin contraseña: solo para desarrollo y solo escuchando en 127.0.0.1
  & "$bin\mysqld.exe" --initialize-insecure "--datadir=$datos"
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo inicializar la carpeta de datos de MySQL' }
}

& "$bin\mysqld.exe" "--datadir=$datos" "--port=$puerto" --bind-address=127.0.0.1 --mysqlx=0 `
  --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci --default-time-zone=+00:00 --console
