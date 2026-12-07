# Fuera de la v0.1 y mejoras sugeridas

## Quedó fuera de la v0.1

| Tema | Hoy | Sugerencia |
|---|---|---|
| **Cobro automático** | Transferencia manual: la profesional verifica cada pago y lo marca en el panel. | Checkout de Mercado Pago como un nuevo `MetodoPago` (ya existe la interfaz). Un webhook confirma el turno solo. Requiere credenciales de MP y una URL pública para notificaciones. |
| **Emails** | Implementados y desactivados (`email.enabled = false`). | Activarlos con la cuenta de email de Hostinger o con Resend (ver README → Emails). Antes, verificar SPF/DKIM del dominio en el DNS de hPanel. |
| **Recordatorios** | No hay. | Recordatorio 24 h antes por email (con el cron que ya existe) y, en el panel, una lista de "turnos de mañana" con botones de WhatsApp precargados. |
| **Cancelación o reprogramación por el paciente** | Solo por WhatsApp; la profesional lo hace desde el panel. | Enlace único por turno (token largo y secreto, no el código `YV-NNNN`, que se puede adivinar) para cancelar hasta 24 h antes. |
| **Enlaces de videollamada únicos** | Un enlace fijo para todas las sesiones (Ajustes). | Generar un enlace por turno (Google Meet o Jitsi vía API) y guardarlo en el turno. |
| **Formulario de "Escribime"** | Valida, pero no envía nada (como en la etapa de clonado). | Guardarlo en la base y mostrarlo en el panel, o mandarlo por email cuando se activen los emails. |
| **Textos de "Agendá tu sesión"** | Mencionan "24 horas" y "12 horas" fijos. | Inyectar esos valores desde la configuración con JS, o generarlos al desplegar. |
| **Política de privacidad** | Borrador con `noindex`. | Revisión de la profesional o de un abogado; inscripción de la base ante la AAIP (la gestiona ella). |
| **Cambio de contraseña** | Hay que generar un hash nuevo y editar `config.php`. | Pantalla "Cambiar contraseña" en Ajustes (pidiendo la actual), con el hash guardado en la base. |
| **Pacientes** | Los datos de contacto viven en cada turno. | Tabla de pacientes (historial por persona, ver todos sus turnos, notas administrativas sin datos clínicos). |
| **Varias profesionales o consultorios** | Una sola profesional. | Fuera del alcance actual. |

## Mejoras técnicas sugeridas

- **Arrastrar con el dedo en teléfonos reales**: probado en Chrome con mouse y con «Mover a…» en el celular emulado. Antes del lanzamiento conviene probarlo en un iPhone y en un Android.
- **Safari (iPhone)**: probar la descarga del `.ics` y el botón Copiar del alias o CVU.
- **Cabeceras y CSP en producción**: el servidor local no aplica `.htaccess`. Correr `node dev/verificar-produccion.mjs` después de cada despliegue.
- **Límite por IP detrás de un proxy**: si Hostinger agrega un proxy o CDN delante, `REMOTE_ADDR` podría ser el del proxy y los límites de login y reservas se compartirían entre todos. Verificarlo en producción.
- **HSTS**: activar `Strict-Transport-Security` cuando el HTTPS esté confirmado y estable.
- **Despliegue automático**: con SSH, `git pull` + `migrar.php` en un script; o la integración de Git de hPanel con una rama que solo tenga `public/` y `app/`.
- **Respaldo de la base**: exportar la base desde phpMyAdmin con regularidad (no está confirmado qué copias de seguridad automáticas incluye el plan Single).
- **Panel**: en columnas angostas, el texto "Libre · solo presencial" se corta. Se podría reemplazar por un ícono.
- **WhatsApp del sitio**: el sitio original usa `543764882213`, sin el 9 de celular. Al guardar Ajustes se normaliza a `5493764882213`. Conviene actualizar también los enlaces fijos del sitio (botón Consultas, hero y pie).
