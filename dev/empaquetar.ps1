# Arma dist\yv-deploy.zip para subir a Hostinger con el Administrador de archivos (sin SSH).
# Adentro:  public_html\  (lo de public\)   app\  (código, fuera de la raíz web)   instalacion.sql
# No incluye config.php (se crea una sola vez en el servidor), tests, dev, tools ni reference.
# Uso:  .\dev\empaquetar.ps1
$ErrorActionPreference = 'Stop'
$raiz = Split-Path $PSScriptRoot
$paquete = Join-Path $raiz 'dist\paquete'
$zip = Join-Path $raiz 'dist\yv-deploy.zip'

if (Test-Path $paquete) { Remove-Item -Recurse -Force $paquete }
if (Test-Path $zip) { Remove-Item -Force $zip }
New-Item -ItemType Directory -Force $paquete | Out-Null

Copy-Item -Recurse (Join-Path $raiz 'public') (Join-Path $paquete 'public_html')
Copy-Item -Recurse (Join-Path $raiz 'app') (Join-Path $paquete 'app')
& php (Join-Path $raiz 'app\scripts\sql-instalacion.php') | Out-File -Encoding utf8 (Join-Path $paquete 'instalacion.sql')
if ($LASTEXITCODE -ne 0) { throw 'No se pudo generar instalacion.sql' }

# tar de Windows arma zip e incluye los .htaccess
tar -a -c -f $zip -C $paquete public_html app instalacion.sql
if ($LASTEXITCODE -ne 0) { throw 'No se pudo armar el zip' }
Remove-Item -Recurse -Force $paquete
Write-Host "Listo: $zip ($([math]::Round((Get-Item $zip).Length / 1MB, 1)) MB)"
