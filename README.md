# Yamila Volpe — Psicóloga (sitio estático)

Réplica fiel de [yamilavolpepsico.com](https://yamilavolpepsico.com/) (hecho originalmente con Hostinger AI Builder), reescrita en **HTML + CSS + JS vanilla**, sin frameworks ni paso de build. Es la **etapa 1 (clon)**: no hay cambios de diseño ni de textos. Las mejoras van sobre esta base.

El resultado de la verificación visual está en [INFORME-CLONADO.md](INFORME-CLONADO.md).

## Cómo levantarlo

Las rutas son absolutas (`/css/...`, `/herramientas`), igual que en el original, así que hay que servir la carpeta raíz con un servidor (abrir `index.html` con doble clic no funciona).

```powershell
python -m http.server 8080
```

o

```powershell
npx serve .
```

Después abrí <http://localhost:8080>. `/herramientas` y `/escribime` funcionan con o sin barra final.

## Estructura

```
/index.html                 Home (Inicio, Sobre mí, Cómo trabajo, Agendá tu sesión, Testimonios)
/herramientas/index.html    Libros, series y películas (repisa de libros)
/escribime/index.html       Formulario de contacto
/css/styles.css             Todo el CSS. Tokens (colores, fuentes) al principio
/js/main.js                 Menú mobile, animaciones de entrada, carrusel, lightbox, validación del formulario
/js/repisa.js               Repisa de /herramientas (la lista de libros se edita acá)
/assets/img/                Imágenes originales en máxima resolución
/assets/img/r/              Versiones redimensionadas (las mismas que servía el CDN del original)
/assets/img/libros/         Lomos de libros y repisa
/assets/icons/              Íconos de redes (SVG)
/assets/fonts/              Crimson Pro, Poppins e Inter (servidas localmente)
/reference/                 Relevamiento del original: capturas, tokens, diffs (NO se despliega)
/tools/                     Scripts de Playwright para relevar y comparar (NO se despliega)
```

**Para publicar** se suben `index.html`, `herramientas/`, `escribime/`, `css/`, `js/` y `assets/`. `reference/` y `tools/` quedan fuera.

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
