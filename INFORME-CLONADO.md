# Informe de clonado — yamilavolpepsico.com

**Fecha:** 2 de diciembre de 2026
**Original:** https://yamilavolpepsico.com (Hostinger AI Builder / Zyro)
**Clon:** HTML + CSS + JS vanilla, sin dependencias ni build (ver [README.md](README.md))

## 1. Cómo se verificó

- **Herramienta:** Playwright con Chrome del sistema, en modo visible y en el segundo monitor. El Chromium que trae Playwright no arranca en esta PC (error de configuración en paralelo de Windows).
- **Capturas:** página completa del original y del clon en 1440, 1280, 1024, 768, 390 y 360 px, en las mismas condiciones.
  - El carrusel de testimonios se congela en la primera imagen en ambos lados.
  - El mouse queda fuera de la página.
  - Se hace scroll hasta el final para que carguen todas las imágenes y animaciones.
- **Diff:** `pixelmatch` (umbral 0,1) sobre la página completa y por sección. Las imágenes de diferencias están en `reference/diff/`, las capturas del clon en `reference/clone-screenshots/` y las del original congelado en `reference/screenshots/frozen/`.
- **Estados interactivos:** se compararon aparte (`reference/diff/states/`).
- **Pruebas funcionales:** 49 de 49 pasan (`tools/check.js`).
- **Seguridad:** en todo momento el sitio real fue de solo lectura. En las pruebas contra el original se bloquearon todos los pedidos que no son GET, así que el formulario nunca pudo enviarse.

## 2. Diferencia de píxeles por página, sección y ancho

### Home (`/`)

| Sección | 1440 px | 1280 px | 1024 px | 768 px | 390 px | 360 px |
|---|---:|---:|---:|---:|---:|---:|
| Header | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % |
| Hero | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % |
| Tal vez llegaste… | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % |
| Sobre mí | 0.00 % | 0.00 % | 0.13 % | 0.00 % | 0.00 % | 0.00 % |
| Cómo trabajo | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % |
| Agendá tu sesión | 0.06 % | 0.06 % | 0.13 % | 0.02 % | 0.05 % | 0.42 % |
| Testimonios | 0.03 % | 0.03 % | 0.04 % | 0.08 % | 0.15 % | 0.17 % |
| Footer | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % |
| **Página completa** | **0.01 %** | **0.01 %** | **0.05 %** | **0.01 %** | **0.01 %** | **0.04 %** |
| Alto original / clon (px) | 4775 / 4775 | 4775 / 4775 | 4664 / 4664 | 6162 / 6162 | 6162 / 6162 | 5832 / 5832 |

### Herramientas (`/herramientas`)

| Sección | 1440 px | 1280 px | 1024 px | 768 px | 390 px | 360 px |
|---|---:|---:|---:|---:|---:|---:|
| Header | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % |
| Libros, series y películas | 0.00 % | 0.00 % | 0.00 % | 0.57 % | 1.14 % | 1.24 % |
| Footer | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % |
| **Página completa** | **0.00 %** | **0.00 %** | **0.00 %** | **0.47 %** | **0.94 %** | **1.00 %** |
| Alto original / clon (px) | 1529 / 1529 | 1529 / 1529 | 1539 / 1539 | 1993 / 1993 | 1993 / 1993 | 2030 / 2030 |

### Escríbime (`/escribime`)

| Sección | 1440 px | 1280 px | 1024 px | 768 px | 390 px | 360 px |
|---|---:|---:|---:|---:|---:|---:|
| Header | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % |
| Escríbime (formulario) | 0.04 % | 0.05 % | 0.06 % | 0.09 % | 0.18 % | 0.20 % |
| Footer | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % | 0.00 % |
| **Página completa** | **0.03 %** | **0.04 %** | **0.05 %** | **0.06 %** | **0.13 %** | **0.14 %** |
| Alto original / clon (px) | 1213 / 1213 | 1213 / 1213 | 1235 / 1235 | 1278 / 1278 | 1278 / 1278 | 1305 / 1305 |

**El alto total de las 18 combinaciones de página y ancho coincide al píxel.** Ninguna sección supera el 1,3 %.

### Estados interactivos

| Estado | Diferencia |
|---|---:|
| Menú mobile abierto (390 px) | 0.00 % |
| Hover botón "Agendar sesión" del header | 0.00 % |
| Hover link del menú (subrayado) | 0.00 % |
| Hover botón "Conocé cómo trabajo" | 0.00 % |
| Hover foto de "Sobre mí" (zoom 1.06) | 0.00 % |
| Lightbox de foto abierto | 0.00 % |
| Acordeón "Sesión Presencial" abierto (1440 px) | 0.74 % |
| Acordeón "Sesión Virtual" abierto (390 px) | 0.98 % |
| Modal de libro en /herramientas | 0.15 % |
| Formulario con errores (1440 px) | 0.21 % |
| Formulario con errores (390 px) | 0.39 % |

## 3. Lo que se encontró además de lo pedido

- **Carrusel de testimonios** (entre "Agendá tu sesión" y el footer): 4 imágenes JPG con el texto incluido. Avanza solo cada 4 s, da la vuelta al llegar al final y tiene flechas y puntos. Está replicado.
- **Lightbox:** las 4 fotos de "Sobre mí" se abren a pantalla completa al hacer clic (fondo oscuro, botón de cerrar, cierre con Esc). Está replicado y muestra la foto en máxima resolución.
- **Modal de libros** en /herramientas, con botón "Ver recurso" a Google Drive en "Recurso 1" y "Recurso 2". Está replicado.
- **Validación del formulario:** "Este campo es requerido" para campos vacíos y "Por favor ingresa una dirección de correo válida" para mails inválidos. Los textos se copiaron literales.
- **`/sesion-1x1`:** producto de reserva de Hostinger sin terminar ("Free", "50 min", "Book now", sin imagen), indexado en el sitemap. **No se clonó** (decisión acordada).
- **Página 404** genérica de Hostinger, en inglés. **No se clonó** (decisión acordada): queda la 404 del hosting que se use.

### Cómo estaba armada la sección `#agendar`

No usaba un iframe de Google Calendar. Era un **bloque de "código incrustado"** (iframe con `srcdoc`) con:
- Dos acordeones `<details name="sesion">`: "Sesión Presencial" y "Sesión Virtual". Se abre uno por vez.
- Dentro de cada uno, las condiciones, el precio y los medios de pago.
- Debajo, un enlace `<a class="btn">` hacia una página de reservas de Google Calendar (`calendar.google.com/calendar/u/0/appointments/schedules/...`), con hover `brightness(.95)`.

En el clon:
- El bloque pasó a ser HTML propio dentro de la página.
- Los enlaces son `<button type="button" data-booking="presencial|virtual">` con el comentario `<!-- TODO: conectar al sistema de turnos por WhatsApp -->`.
- No queda ningún rastro de Google Calendar.

## 4. Diferencias conocidas que no se pudieron eliminar

1. **Repisa de libros en mobile (0,6–1,2 %):**
   - En el original la repisa era un iframe, y el navegador alinea el contenido de un iframe a píxel entero.
   - En el clon está integrada a la página y en mobile cae en una coordenada fraccionaria (≈42,5 px), así que los bordes de los lomos y de la repisa se suavizan distinto.
   - Posición y tamaños son idénticos.
2. **Acordeones abiertos (0,7–1 %):**
   - Por el mismo motivo (antes iframe, ahora en la página), las líneas de texto internas caen en posiciones de subpíxel distintas.
   - Además, el iframe cargaba Inter desde Google Fonts y el resto del sitio la cargaba desde el CDN de Zyro (archivos de versiones distintas). El clon usa un solo archivo de Inter.
   - Cerrados, los acordeones coinciden (0,02–0,4 %).
3. **Formulario y testimonios (< 0,4 %):** suavizado de bordes de los campos y de los puntos del carrusel.
4. **Lo que no se ve en una captura:**
   - El lightbox del original podría tener un fundido breve al abrirse (transición del framework). En el clon se abre al instante.
   - La animación de entrada al hacer scroll es la misma (sube 20 %, .65 s, ease, .1 s de demora), pero el momento exacto en que se dispara puede variar unos píxeles, porque el original usa su propio observador.
   - El modal de libros se replicó **contenido dentro de la repisa**, como en el original (allí quedaba encerrado en el iframe y no cubre toda la pantalla). Fue decisión acordada.
5. **Cambios invisibles hechos a propósito:**
   - HTML semántico (`header`, `nav`, `main`, `section`, `footer`).
   - Un solo `h1` por página; el original usaba `h1` para casi todo.
   - El campo de correo es `type="email"`.
   - El menú hamburguesa y el lightbox son accesibles con teclado.
   - Se quitaron los scripts de Hostinger: Astro/Vue, API de e-commerce, `traffic.txt` y `meta generator`.

## 5. Errores de ortografía o de contenido en el original

Se mantuvieron **idénticos** en el clon. Queda a tu criterio corregirlos.

| Dónde | Texto actual | Observación |
|---|---|---|
| Menú, título de página y h1 de /escribime | "Escríbime" | Sin tilde: "Escribime". |
| Footer (todas las páginas) | "Contácto" | Sin tilde: "Contacto". |
| Home, "Agendá tu sesión" | "Seleccioná **unas** de las opciones" | "una de las opciones". |
| Acordeón presencial | "**Reserva** tu sesión haciendo clic…" | Usa "tú" (Reserva) y el resto del sitio usa "vos" (Reservá). |
| Acordeón virtual | "Hacé **click**…" y luego "hacé **clic**" | Mezcla "click" y "clic". |
| Modal de /herramientas, "Recurso 1/2" | "**Accede** a este recurso…" | Usa "tú" (Accedé). |
| Modal de "Romper el círculo" | "Séptimo libro de ejemplo, con letras en negrita." | **Texto de relleno** que quedó de la plantilla; falta la reseña real. |
| Lomo "Romper el círculo" | "Película \| Romper el círculo" | El modal lo presenta como libro (autora Colleen Hoover). Conviene unificar. |
| Footer, íconos de redes | title "Go to Instagram page", "Go to Linkedin-in page", "Go to Whatsapp page" | Tooltips en inglés generados por el builder. |
| Sobre mí, primer párrafo | "So" en gris (#323232) y el resto en violeta | Diferencia de color en las dos primeras letras, seguramente sin querer. |
| Sobre mí | "con el tiempo entendí que, muchas personas…" | Coma sobrante después de "que". |
| Sobre mí | "Soy psicóloga…" aparece dos veces en párrafos cercanos | Repetición. |
| `<title>` de la home | "Psicólogo TCC: …" | En masculino; el resto del sitio dice "Psicóloga". |
| `<html lang>` y JSON-LD | `lang="en"`, `inLanguage: "en"` | El sitio está en español: debería ser `es` / `es-AR`. |
| /escribime | `http://wa.link/e45cbq` | Link a un acortador, sin https. Es distinto del link de WhatsApp del footer (no verifiqué si ambos llevan al mismo número, para no abrir conversaciones). |
| Metadatos | `og:image` vacío y favicon vacío (PNG de 8 bytes) | Al compartir en redes no aparece imagen, y la pestaña no tiene ícono. |
| Sitemap | Incluye `/sesion-1x1` | Página de prueba en inglés, indexable. |
| Textos de `#agendar` | "acceder al calendario", "hacé clic en 'Reservar'" | Describen el flujo de Google Calendar. Hay que reescribirlos al conectar los turnos por WhatsApp. |

## 6. Recursos descargados y su origen

Todos se bajaron en su **máxima resolución** desde el CDN del builder. Son imágenes subidas por la clienta, más las fuentes con licencia OFL.

| Archivo | Origen | Tamaño |
|---|---|---:|
| `assets/img/logo.svg` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/recurso-1-RK8UIjldJgWgBzv7.svg | 2 KB |
| `assets/img/hero.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/imagen_hero-93QxVM6oBIZOmrSL.png | 1337 KB |
| `assets/img/nota-1-miras-alrededor.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/recurso-1-3x-8-oeMLymGqMZUM6ZCh.png | 1079 KB |
| `assets/img/nota-2-mas-seguro.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/recurso-3-3x-uFlEYwYmLwRykJhD.png | 1084 KB |
| `assets/img/nota-3-la-comida.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/recurso-2-3x-HgRrzn0yUiAGIEQP.png | 1088 KB |
| `assets/img/foto-2021.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/mesa-de-trabajo-12-cgaIQ3tN6ROo4iDW.png | 1827 KB |
| `assets/img/foto-2024.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/mesa-de-trabajo-22-4xREWn9tOPAYzZV8.png | 1313 KB |
| `assets/img/foto-2026-auditorio.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/mesa-de-trabajo-32-Ed1utBBOkLH8zWlS.png | 1784 KB |
| `assets/img/foto-2026-sillon.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/mesa-de-trabajo-321-2UGxwVnH5OqVY3c4.png | 1657 KB |
| `assets/img/burbuja-plato.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/recurso-5-3x-fDoyV1WR1quT02nT.png | 74 KB |
| `assets/img/burbuja-nube.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/recurso-6-3x-cOAnUsO7I46NpVr3.png | 53 KB |
| `assets/img/burbuja-sillon.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/recurso-7-3x-4HmhapUoLtJ0kDV4.png | 45 KB |
| `assets/img/testimonio-1.jpg` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/mesa-de-trabajo-4231-lkPBEN7gbjU6I4bx.jpg | 338 KB |
| `assets/img/testimonio-2.jpg` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/mesa-de-trabajo-3231-4XNLOmWr6wrtFCz4.jpg | 386 KB |
| `assets/img/testimonio-3.jpg` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/mesa-de-trabajo-2231-5l9dLkfYeZe9slfM.jpg | 208 KB |
| `assets/img/testimonio-4.jpg` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/mesa-de-trabajo-1231-Rw54sQyagMfEuVJd.jpg | 315 KB |
| `assets/img/libros/repisa.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/repisa_3-y5L2ExwR26vLFCft.png | 160 KB |
| `assets/img/libros/lomo-1-la-palabra-magica.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/lomo_libro1-F1C8gDHcpUZpnSOY.png | 99 KB |
| `assets/img/libros/lomo-2-recurso-1.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/lomo_libro_2-lOMp31igvr4Quqmz.png | 31 KB |
| `assets/img/libros/lomo-3-recurso-2.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/lomo_libro_3-hdbAL4s4HNFWloDM.png | 25 KB |
| `assets/img/libros/lomo-4-antes-de-que-se-enfrie.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/lomo_libro_4-fFgEzW1HwW9zx9bE.png | 45 KB |
| `assets/img/libros/lomo-5-las-cosas-por-limpiar.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/lomo_libro_5-euBrU0kfA0LGPx3n.png | 15 KB |
| `assets/img/libros/lomo-6-dias-sin-ti.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/lomo_libro_6-OxoscwNbjMVYpjz6.png | 6 KB |
| `assets/img/libros/lomo-7-romper-el-circulo.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/lomo_libro_7-AFzk5VtfrR1ODBxp.png | 9 KB |
| `assets/img/libros/lomo-8-habitos-atomicos.png` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/lomo_libro_8-tjbkqUbVs4I9ObO1.png | 7 KB |
| `assets/fonts/crimson-pro-regular.woff2` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/Crimson%20Pro%20Regular.woff2 (Crimson Pro, Google Fonts, OFL) | 84 KB |
| `assets/fonts/crimson-pro-bold-italic.woff2` | assets.zyrosite.com/ikNzv8EcjYeqo3H4/Crimson%20Pro%20Bold%20Italic.woff2 (Crimson Pro, OFL) | 38 KB |
| `assets/fonts/poppins-{400,500,600,700}-latin.woff2` | cdn.zyrosite.com/u1/google-fonts/font-file?family=Poppins:wght@…&subset=latin (Google Fonts, OFL) | 8 KB c/u |
| `assets/fonts/inter-{300,400,700}-latin.woff2` | cdn.zyrosite.com/u1/google-fonts/font-file?family=Inter:wght@…&subset=latin (Google Fonts, OFL) | 23–24 KB c/u |
| `assets/icons/instagram.svg`, `linkedin.svg`, `whatsapp.svg` | SVG en línea del footer del original | — |

**Versiones redimensionadas** (`assets/img/r/`, 38 archivos, 1,6 MB en total):
- Son las mismas versiones AVIF/WebP que el CDN del original le servía a Chrome (`assets.zyrosite.com/cdn-cgi/image/format=auto,w=…,h=…,fit=crop/…`), para pantallas 1x y 2x.
- Se usan con el mismo `srcset`/`sizes` que el original, para que la imagen sea idéntica píxel a píxel (con el archivo en máxima resolución, el reescalado del navegador daba hasta un 7,6 % de diferencia en el hero).
- El detalle de cada archivo está en `reference/renditions-manifest.json`.

## 7. Sugerencias para la próxima etapa (no implementadas)

**Contenido y SEO**
- Corregir los errores de la sección 5.
- Poner `lang="es-AR"`, título de la home en femenino, `og:image` real, favicon y meta description en /herramientas y /escribime.
- Quitar `/sesion-1x1` del sitemap y generar un sitemap/robots propios.
- Agregar datos estructurados de profesional de la salud (`Psychologist`/`LocalBusiness`) con la zona (Posadas, Misiones).

**Accesibilidad**
- Textos `alt` en todas las imágenes. Hoy están vacíos, y las notas y los testimonios son **texto dentro de imágenes**: un lector de pantalla no los lee y tampoco los indexa Google. Conviene pasar ese texto a HTML.
- El contraste del texto de ayuda y los placeholders del formulario (#888 al 50 % sobre #f1f1f1) no cumple WCAG AA.
- El carrusel avanza solo y no tiene pausa: agregar pausa y respetar `prefers-reduced-motion`.
- Etiquetas `aria-label` en español para las redes; hoy el título está en inglés.

**Rendimiento**
- Los originales en alta resolución pesan 1–1,8 MB cada uno. Solo se descargan como respaldo y en el lightbox, pero conviene pasar los respaldos a WebP/AVIF optimizados.
- Las notas y los testimonios en texto HTML pesarían mucho menos que en imagen.

**Funcionalidad**
- Conectar los botones `data-booking` al sistema de turnos por WhatsApp (mensaje precargado según presencial/virtual).
- Backend para el formulario: Formspree, Netlify Forms, una función serverless o directamente WhatsApp/mail.
- Unificar los dos links de WhatsApp (`api.whatsapp.com/send?phone=543764882213…` en el footer y `wa.link/e45cbq` en /escribime).
- Que el modal de libros cubra toda la pantalla; hoy queda encerrado en la repisa, igual que en el original.
- Revisar el link "Romper el círculo" (¿libro o película?) y completar su reseña.

**Mantenimiento**
- Si se van a seguir agregando páginas, conviene un generador estático simple (Eleventy, Astro) para no repetir el header y el footer en cada HTML. Hoy están duplicados en los 3 archivos.
- La grilla del clon copia la del builder (porcentajes y filas medidas). Si se rediseña, conviene simplificarla a un layout fluido propio.
