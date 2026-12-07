# Yamila Volpe — Psicóloga

Sitio de [yamilavolpepsico.com](https://yamilavolpepsico.com/) en **HTML + CSS + JS vanilla** (réplica fiel del original hecho con Hostinger AI Builder) más un **sistema de turnos en PHP + MySQL** que está en construcción (v0.1). Sin frameworks ni Composer en el servidor: corre en el hosting compartido de Hostinger (plan Single).

El resultado de la verificación visual del clon está en [INFORME-CLONADO.md](INFORME-CLONADO.md).

## Cómo levantarlo en local

Hace falta **PHP 8.3** (con `pdo_mysql`, `mbstring`, `openssl`) y **MySQL 8** instalado (no hace falta que tenga servicio: se usa una instancia propia en el puerto 3307).

1. Base de datos (dejar esta consola abierta; la primera vez inicializa la carpeta de datos en `%LOCALAPPDATA%\yv-mysql`):

   ```powershell
   .\dev\mysql.ps1
   ```

2. En otra consola, una sola vez: crea las bases `yv_dev` y `yv_test`, el usuario `yv` y `config.php`:

   ```powershell
   php dev/preparar.php
   ```

3. Migraciones y datos de ejemplo (el seed borra turnos, franjas y bloqueos de `yv_dev`):

   ```powershell
   php app/scripts/migrar.php; php app/scripts/seed.php
   ```

4. Servidor:

   ```powershell
   php -S localhost:8080 -t public dev/router.php
   ```

   Abrí <http://localhost:8080>. <http://localhost:8080/api/salud> responde `{"ok":true,...}` si la base está al día.

### Tests

```powershell
curl.exe -sSfL -o tools/phpunit.phar https://phar.phpunit.de/phpunit-12.phar
```

```powershell
php tools/phpunit.phar --testdox
```

Corre los tests unitarios (sin base) y los de integración (`tests/integracion`, contra `yv_test`: necesitan `.\dev\mysql.ps1` corriendo). Los de integración migran la base solos, levantan su propio servidor en el puerto 8098 e incluyen la prueba de concurrencia: seis procesos reservan el mismo horario al mismo tiempo y solo uno lo consigue. Solo los rápidos: `php tools/phpunit.phar --testsuite unit`.

### Tests e2e (Playwright)

Necesitan Node, el Chrome instalado y `dev/mysql.ps1` corriendo. Levantan su propio servidor de PHP en el puerto 8097 contra la base de tests (`yv_test`) y corren en desktop (1440 px) y mobile (Pixel 7):

```powershell
npm install
```

```powershell
npm run e2e
```

## Reserva de turnos (paciente)

La ventana la arma [public/js/reserva.js](public/js/reserva.js) en la home, con los botones `data-booking="presencial|virtual"` y `data-action="agendar"`: modalidad → día → horario → datos → "Turno reservado". **Todos los textos están al principio de ese archivo** (objeto `T`), para editarlos sin tocar la lógica; los de WhatsApp están en [app/src/Plantillas.php](app/src/Plantillas.php). Como no hay emails, la confirmación queda guardada en el navegador del paciente hasta que pasa el turno ("Ya reservaste un turno…").

## Panel de administración (`/admin`)

Se entra escribiendo `/admin` en la dirección del sitio, con la contraseña del panel. En local: `panel-local-2026` (la pone `dev/preparar.php`; en Hostinger se genera otra con `php app/scripts/hash-password.php` y su hash va en `config.php`).

- **Semana**: una columna por día con los horarios de la semana tipo. Los turnos son tarjetas (lila presencial, celeste virtual; ámbar si esperan el pago, con lo que falta para que venza). Se mueven arrastrándolos a un horario libre o al encabezado de otro día (misma hora si está libre; si no, pide elegir), o con «Mover a…» en el detalle. Los movimientos quedan **pendientes** hasta «Guardar cambios»: el servidor los aplica todos juntos en una transacción o ninguno. Después ofrece «Avisar por WhatsApp» a cada paciente.
- **Detalle de un turno**: datos de contacto, estado y acciones: marcar pago recibido (con el aviso de confirmación y el enlace de la videollamada), extender el plazo, mover, marcar realizado o ausente, cancelar (baja lógica, recuerda la devolución si estaba pagado) y eliminar definitivamente (solo sin pago).
- **Lista**: próximos turnos, reservas nuevas sin ver, pagos por verificar y búsqueda por nombre en todo el historial.
- **Nuevo turno**: para cargar a mano un turno pedido por WhatsApp. Se puede salir de la disponibilidad (pide confirmación); nunca pisar otro turno.
- **Horarios**: la semana tipo (franjas por día, cada una con las modalidades que acepta) y los días bloqueados (vacaciones, feriados o unas horas de un día). Cambiarlos no borra turnos: el panel lista los que quedan fuera de la nueva disponibilidad.
- **Ajustes**: duración y pausa, anticipación mínima, días hacia adelante, precios, datos de transferencia (alias, CVU, titular), plazo para pagar, dirección, enlace de la videollamada y WhatsApp.

- La semana se actualiza sola cada minuto si no hay cambios a medio guardar.

Seguridad: sesión nativa de PHP guardada fuera de `public_html` (cookie `HttpOnly`, `SameSite=Strict`, `Secure` en producción, 12 h), 5 intentos fallidos por conexión cada 15 minutos (y un tope global por hora), token CSRF en todo lo que modifica datos, `noindex` (meta, `robots.txt` y cabecera en `public/admin/.htaccess`, que además manda CSP y prohíbe incrustarlo).

## Cron de vencimientos

`app/scripts/vencer.php` pasa a `VENCIDO` los turnos virtuales cuyo plazo para pagar terminó y limpia intentos de login viejos. Es solo orden: la disponibilidad ya ignora los pendientes vencidos aunque el cron no corra, y la reserva los vence dentro de su transacción. En hPanel → Avanzado → Cron Jobs, cada 15 minutos:

```
/usr/bin/php /home/<usuario>/domains/<dominio>/app/scripts/vencer.php
```

(La ruta exacta de PHP y de la carpeta se ve en hPanel; si no hay cron, el sistema funciona igual.)

## Emails (preparados, desactivados)

Los avisos por email están implementados en [app/src/Notificar/EmailNotificador.php](app/src/Notificar/EmailNotificador.php), con sus plantillas HTML en [PlantillasEmail.php](app/src/Notificar/PlantillasEmail.php): confirmación al paciente (o "falta el pago" con los datos de transferencia), aviso de turno nuevo a la profesional, pago confirmado (con el enlace de la videollamada), reprogramación y cancelación. Con `'enabled' => false` (como está) **no se envía nada**, no aparece ninguna opción de email en la interfaz y solo queda una línea en el log de PHP (`[email desactivado] reservado YV-4821 → paciente: no se envió`, sin datos personales).

Para activarlos, en `config.php` (sección `email`):

1. **Con una cuenta de email de Hostinger** (el plan incluye email gratis; hPanel → Emails → crear, por ejemplo, `turnos@yamilavolpepsico.com`): `smtp_host` = `smtp.hostinger.com`, `smtp_puerto` = `465`, `smtp_usuario` = la dirección completa, `smtp_clave` = su contraseña, `remitente` = la misma dirección.
2. **Con Resend** (mejor entrega a Gmail/Outlook): verificá el dominio en resend.com (registros DNS en hPanel), creá una API key y usá `smtp_host` = `smtp.resend.com`, `smtp_puerto` = `465`, `smtp_usuario` = `resend`, `smtp_clave` = la API key, `remitente` = una dirección del dominio verificado.
3. Completá `profesional` (a dónde llegan los avisos de turnos nuevos) y poné `'enabled' => true`.

El envío usa PHPMailer (incluido en `app/vendor/PHPMailer`, sin Composer). Si el servidor de email falla, la reserva no se corta: el error queda en el log.

## API pública (reserva)

| Método y ruta | Qué hace |
|---|---|
| `GET /api/reserva` | Modalidades disponibles, precios, duración, ventana de días, plazo de pago y WhatsApp de la profesional |
| `GET /api/disponibilidad?modalidad=VIRTUAL&desde=AAAA-MM-DD&hasta=AAAA-MM-DD` | Horarios libres por fecha argentina: `{"dias": {"2026-12-12": [{"hora": "18:00", "inicio": "2026-12-12T21:00:00Z"}]}}` |
| `POST /api/turnos` (JSON) | Reserva. `200` con los datos de la ventana "Turno reservado"; `409 horario_ocupado` con los horarios del día; `422` errores por campo; `429` límite por teléfono (3 activos) o por conexión (5 por día) |

Los textos de los mensajes de WhatsApp están en [app/src/Plantillas.php](app/src/Plantillas.php).

## Estructura

```
/public/                    → public_html en Hostinger (lo único accesible desde la web)
  index.html, herramientas/, escribime/   Páginas
  css/styles.css            Todo el CSS. Tokens (colores, fuentes) al principio
  js/main.js, js/repisa.js  Menú mobile, animaciones, carrusel, lightbox, formulario; repisa de libros
  assets/                   Imágenes (originales y redimensionadas en r/), íconos y fuentes
  index.php                 Única entrada a PHP: solo atiende /api/* (ver .htaccess)
/app/                       → al lado de public_html, FUERA de la raíz web
  bootstrap.php             Autoload y zona horaria (todo en UTC)
  src/                      Config, Db (PDO), Tiempo (UTC ↔ Argentina), Disponibilidad (cálculo de horarios), Http
  migrations/               SQL numerado (MySQL 8 y MariaDB)
  scripts/                  migrar, seed, hash-password, vencer (cron) — solo línea de comandos
  api/                      Endpoints: publica.php (reserva) y admin.php (panel)
  vendor/PHPMailer/         Envío de emails por SMTP (incluido, sin Composer)
/config.example.php         Plantilla de config.php (secretos; nunca va al repo ni dentro de public_html)
/dev/                       Solo local: MySQL en el puerto 3307, preparar.php, router para php -S
/tests/                     PHPUnit (unit/); más adelante integración y e2e con Playwright
/reference/, /tools/        Relevamiento y scripts de comparación del clon (NO se despliegan)
```

### Cómo está armado el CSS

- Cada sección usa la misma grilla que el builder original: columnas en % y filas por rango de ancho (`--rows`, `--rows-sd`, `--rows-t`, `--rows-m`). Cada elemento se ubica con `--r`/`--c` en desktop y `--r-m`/`--c-m` en mobile. Así el clon coincide píxel a píxel en cualquier ancho.
- Breakpoints (los del original): mobile ≤ 920px; desktop chico 920–1224px; mobile con filas en px 361–920px; mobile chico ≤ 360px.
- Los textos usan `--fs`/`--lh` (desktop) y `--fs-m`/`--lh-m` (mobile) por elemento.

### Imágenes

Cada foto es un `<picture>`:
- Fuentes AVIF/WebP con el mismo `srcset`/`sizes` que el original, así el navegador elige la misma versión y el resultado es idéntico. Para pantallas de alta densidad (2x) hay candidatos de mayor resolución.
- `<img>` de respaldo con el archivo original en máxima resolución, para navegadores sin AVIF.
- El lightbox muestra siempre el original en máxima resolución.

## Pendientes (TODO)

1. **Backend del formulario** (`public/escribime/index.html` y `public/js/main.js`, búsqueda `TODO`): hoy valida en el navegador los campos obligatorios y el formato del mail, con los mismos mensajes que el original, pero **no envía nada**. Antes lo procesaba Hostinger.
2. **Política de privacidad** (`/privacidad`): es un **borrador** marcado como tal y con `noindex`. Cuando la profesional (o su abogado/a) lo apruebe, sacar el aviso de borrador y el `<meta name="robots" content="noindex">`.
3. Los textos de `#agendar` mencionan "24 horas" de anticipación y "12 horas" de plazo para pagar: si se cambian esos valores en el panel, actualizar también el texto.

## Verificación (opcional)

En `tools/` están los scripts usados para comparar con el original (necesitan Node y Chrome instalado):

```powershell
cd tools; npm install
```

```powershell
npm run compare
```

```powershell
npm run check
```

- `compare`: capturas de página completa del original y del clon en 1440/1280/1024/768/390/360 px y diff de píxeles por sección (`reference/diff/`).
- `states`: compara estados interactivos (menú mobile, hovers, acordeones, lightbox, modal, errores del formulario).
- `v01-*.js` (v0.1): `v01-shoot.js antes|despues` (capturas en `reference/v0.1/`), `v01-regresion.js` (diff sección por sección), `v01-pasos.js` (medidas de "Cómo trabajo"), `v01-testimonios.js` (testimonios HTML vs. las imágenes originales del commit inicial), `v01-notas.js` (geometría de las notas).
- `check`: pruebas funcionales del clon (navegación, anclas, menú, carrusel, botones sin acción, formulario sin envío, consola sin errores, sin 404 y sin pedidos a otros dominios).

Los scripts abren Chrome visible en el segundo monitor (`tools/lib.js`, `--window-position=-1920,0`). Si cambia la disposición de monitores, ajustá esa línea. Contra el original solo leen: los pedidos que no son GET se bloquean.
