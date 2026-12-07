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
  scripts/                  migrar, seed, hash-password (solo línea de comandos)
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

1. **Botones de turnos** (`index.html`, sección `#agendar`): "Agendar sesión presencial" y "Agendar sesión virtual" son `<button type="button">` con `data-booking="presencial"` / `data-booking="virtual"`, sin acción. Se ven igual que en el original, incluido el hover. Hay que conectarlos al sistema de turnos por WhatsApp. Se eliminó todo lo de Google Calendar.
   ```js
   document.querySelectorAll('[data-booking]').forEach((btn) => {
     btn.addEventListener('click', () => { /* btn.dataset.booking → 'presencial' | 'virtual' */ });
   });
   ```
2. **Backend del formulario** (`escribime/index.html` y `js/main.js`, búsqueda `TODO`): hoy valida en el navegador los campos obligatorios y el formato del mail, con los mismos mensajes que el original, pero **no envía nada**. Antes lo procesaba Hostinger.
3. Los textos de la sección `#agendar` todavía mencionan "el calendario" y "Reservar" (flujo de Google Calendar). Se dejaron igual a propósito y hay que actualizarlos junto con el nuevo sistema de turnos.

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
