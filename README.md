# Yamila Volpe — Psicóloga

Sitio de [yamilavolpepsico.com](https://yamilavolpepsico.com/) en **HTML + CSS + JS vanilla** (réplica fiel del original hecho con Hostinger AI Builder) más un **sistema de turnos en PHP + MySQL** que está en construcción (v0.1). Sin frameworks ni Composer en el servidor: corre en el hosting compartido de Hostinger (plan Single).

El resultado de la verificación visual del clon está en [INFORME-CLONADO.md](INFORME-CLONADO.md).

## Arquitectura

- **Sitio**: HTML + CSS + JS sin build en `public/` (en Hostinger, `public_html`). La ventana de reserva es `public/js/reserva.js`; el panel, `public/admin/`.
- **Backend**: PHP 8.3 sin framework ni Composer en `app/` (fuera de la raíz web). `public/index.php` es la única puerta a PHP y solo atiende `/api/*`.
- **Base**: MySQL/MariaDB con PDO y consultas preparadas. Todo en UTC; se muestra en hora argentina.
- **Turnos sin superposiciones**: cada reserva o movimiento corre en una transacción que bloquea la fila única de `agenda_lock`, vence los pendientes con el plazo cumplido y verifica contra la disponibilidad antes de escribir; un índice único sobre la columna generada `slot_activo` es la segunda barrera.
- **Disponibilidad calculada**: semana tipo − bloqueos − turnos que ocupan (confirmados y pendientes con el plazo vigente, evaluado en cada consulta, sin depender del cron).
- **Cobro y avisos detrás de interfaces**: `MetodoPago` (hoy `TransferenciaManual`) y `Notificador` (hoy `WhatsAppEnlace`; `EmailNotificador` listo y desactivado).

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

## Configuración (`config.php`)

Un solo archivo, **fuera de `public_html`** y fuera del repositorio. La plantilla documentada es [config.example.php](config.example.php):

| Clave | Qué es |
|---|---|
| `entorno` | `produccion` en Hostinger: oculta errores, cookie `Secure` y exige un `app_secret` de 32+ caracteres |
| `public_url` | `https://yamilavolpepsico.com` |
| `db` | Host (en Hostinger suele ser `localhost`), puerto 3306, nombre, usuario y contraseña de la base |
| `admin_password_hash` | Hash de la contraseña del panel: `php app/scripts/hash-password.php` |
| `app_secret` | Texto aleatorio largo: `php -r "echo bin2hex(random_bytes(32));"` |
| `sesiones_dir` | Vacío = carpeta `sesiones` al lado de `config.php` |
| `email` | Desactivado (`enabled => false`). Ver "Emails" |

Los valores del negocio (horarios, duración, precios, alias, CVU, plazo, dirección, enlace de la videollamada, WhatsApp) **no** van acá: se cargan desde el panel (Horarios y Ajustes) y viven en la base.

## Despliegue en Hostinger (plan Single)

El plan Single permite **un solo sitio web** y hoy lo ocupa el sitio del Creador con IA. Por eso no hay entorno de prueba en Hostinger: todo se prueba en local y el lanzamiento **reemplaza** el sitio del Creador. Mientras ese sitio exista, hPanel no muestra Archivos, Bases de datos, PHP ni Cron: aparecen recién cuando el sitio pasa a ser PHP/HTML.

Datos de la cuenta (relevados el 7/12/2026): plan Single Web Hosting (vence el 3/7/2027); el dominio `yamilavolpepsico.com` está registrado en **otro proveedor**, pero usa los **nameservers de Hostinger**, así que el DNS se maneja desde hPanel y el dominio no se pierde al cambiar el sitio. El correo ya apunta a Hostinger (MX). Si se entra como **colaborador**, algunas acciones (eliminar el sitio, comprar) pueden requerir a la titular de la cuenta.

### 0. Antes del día del lanzamiento (sin tocar Hostinger)

1. Que la profesional apruebe cómo queda (ver "Mostrar el sitio antes de lanzar" más abajo) y el texto de `/privacidad`.
2. Todo en verde en local: `php tools/phpunit.phar` y `npm run e2e`.
3. Preguntar al chat de soporte de Hostinger (sin cambiar nada) si el plan Single tiene **SSH**, **cron jobs** y cuántas **bases MySQL** permite, y qué versiones de PHP ofrece. Esto no bloquea: el método del zip funciona sin SSH y el sistema funciona sin cron.
4. Armar el paquete: `.\dev\empaquetar.ps1` → `dist\yv-deploy.zip` (contiene `public_html/`, `app/` e `instalacion.sql`; nunca `config.php`).
5. Preparar en un archivo local (que **no** se sube al repo) el `config.php` de producción: `entorno` = `produccion`, `public_url`, `app_secret` nuevo y el `admin_password_hash` de una contraseña **nueva** (no la de local). Los datos de la base se completan en el paso 4 de abajo.
6. Tener a mano lo que va a cargar la profesional en el panel: su semana tipo, precios, alias, CVU y titular, dirección del consultorio, enlace de la videollamada y su WhatsApp.

### 1 a 9. Día del lanzamiento

Elegir un horario de poco movimiento. Entre el paso 1 y el 6 el dominio no muestra el sitio (unos 30 a 60 minutos).

1. **Eliminar el sitio del Creador.** hPanel → Sitios web → `yamilavolpepsico.com` → menú (⋮) → eliminar sitio. Antes de confirmar, leer qué dice hPanel sobre el dominio: tiene que quedar en la cuenta (los nameservers son de Hostinger). El contenido del Creador ya está copiado en este repositorio; no hay vuelta atrás en el Creador.
2. **Crear el sitio PHP/HTML con el mismo dominio.** Sitios web → Agregar sitio web → sitio vacío / PHP-HTML (sin WordPress ni Creador) → usar el dominio existente `yamilavolpepsico.com`.
3. **PHP.** En el panel del sitio nuevo → Avanzado → Configuración de PHP: elegir **8.3** y verificar que estén activas las extensiones `pdo_mysql`, `mbstring` y `openssl` (suelen estarlo).
4. **Base de datos.** Bases de datos → Administración → crear base y usuario (contraseña fuerte, generada). Anotar nombre (con el prefijo `u123456789_`), usuario y host (normalmente `localhost`). Completar la sección `db` del `config.php` de producción.
5. **Subir el código.** Archivos → Administrador de archivos → entrar a `domains/yamilavolpepsico.com/` (la carpeta que **contiene** a `public_html`):
   1. Borrar lo que Hostinger haya puesto en `public_html` (por ejemplo `default.php` o `index.php`).
   2. Subir `yv-deploy.zip` acá y extraerlo: tiene que quedar `domains/yamilavolpepsico.com/public_html/…` y `domains/yamilavolpepsico.com/app/…`. Si el extractor crea una carpeta intermedia, mover su contenido un nivel arriba.
   3. Subir `config.php` a `domains/yamilavolpepsico.com/config.php` (al lado de `app/`, **no** dentro de `public_html`).
   4. Borrar el zip del servidor.
6. **Crear las tablas** (una sola vez). Sin SSH: Bases de datos → phpMyAdmin → elegir la base → Importar → `instalacion.sql` (está en `domains/yamilavolpepsico.com/`; después borrarlo del servidor). Con SSH: `php ~/domains/yamilavolpepsico.com/app/scripts/migrar.php`. Abrir `https://yamilavolpepsico.com/api/salud`: tiene que decir `"ok":true`.
7. **HTTPS.** Seguridad → SSL: el certificado gratuito suele instalarse solo en minutos; activar **Forzar HTTPS**.
8. **Cron.** Avanzado → Cron Jobs → personalizado, cada 15 minutos: `/usr/bin/php /home/<usuario>/domains/yamilavolpepsico.com/app/scripts/vencer.php` (hPanel muestra la ruta real de la carpeta).
9. **Cargar la información real y verificar.**
   1. La profesional entra a `https://yamilavolpepsico.com/admin` con la contraseña nueva y completa **Ajustes** (precios, alias, CVU, titular, dirección, enlace, WhatsApp) y **Horarios** (semana tipo). Sin horarios cargados, la reserva dice que no hay lugar.
   2. Desde una computadora: `node dev/verificar-produccion.mjs https://yamilavolpepsico.com` → tiene que terminar en "Todo OK" (páginas, API, archivos protegidos, cabeceras, `noindex`, https).
   3. Hacer una reserva de prueba presencial desde el celular, verla en el panel y **eliminarla** (Eliminar definitivamente). Probar arrastrar un turno con el dedo en el celular.

### Si algo sale mal

- **La API responde "mantenimiento"**: faltan migraciones (paso 6).
- **Error 500 o "no disponible"**: revisar `config.php` (ruta, datos de la base, `app_secret` de 32+ caracteres) y el registro de errores (Avanzado → registros / `error_log`).
- **Volver atrás sin el sistema de turnos**: el sitio público funciona solo con los archivos de `public_html` (es HTML); si la base o PHP fallan, los botones de reservar muestran un mensaje amable con el WhatsApp. Lo que no se puede recuperar es el sitio del Creador eliminado.

### Actualizaciones posteriores

Volver a correr `.\dev\empaquetar.ps1`, subir el zip y extraerlo encima (pisa `public_html/` y `app/`; `config.php` y `sesiones/` no están en el zip y no se tocan). Si la actualización trae migraciones nuevas, aplicarlas con `migrar.php` (SSH o un cron puntual) o importando solo los archivos nuevos de `app/migrations/` en phpMyAdmin **y** registrando su versión en `schema_migraciones`; mientras tanto la API muestra "mantenimiento" en vez de guardar mal. Con SSH se puede automatizar con `git pull` desde el repositorio.

### Mostrar el sitio antes de lanzar

Como el plan permite un solo sitio, la vista previa no puede vivir en Hostinger sin borrar el del Creador. Opciones:

- **En vivo desde esta computadora**: levantar el entorno local (`.\dev\mysql.ps1` + `php -S localhost:8080 -t public dev/router.php`) y mostrarlo compartiendo pantalla, con los datos de ejemplo del seed.
- **Desde su celular**: exponer temporalmente el servidor local con un túnel (por ejemplo, `cloudflared tunnel --url http://localhost:8080`) y pasarle el enlace mientras dura la prueba. Usar solo datos de ejemplo y cortarlo al terminar.

## Pendientes (TODO)

Guía para la profesional: [docs/GUIA-PANEL.md](docs/GUIA-PANEL.md). Lo que quedó fuera de la v0.1 y las mejoras sugeridas: [docs/PENDIENTES.md](docs/PENDIENTES.md).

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
- `check`: pruebas funcionales del clon (navegación, anclas, menú, carrusel, formulario sin envío, consola sin errores, sin 404). **Desactualizado** desde los cambios de v0.1 (falla también antes del sistema de turnos); lo funcional del sitio nuevo lo cubren los tests e2e de `tests/e2e`.

Los scripts abren Chrome visible en el segundo monitor (`tools/lib.js`, `--window-position=-1920,0`). Si cambia la disposición de monitores, ajustá esa línea. Contra el original solo leen: los pedidos que no son GET se bloquean.
