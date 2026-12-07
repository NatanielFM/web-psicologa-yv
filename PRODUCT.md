# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Pacientes** (principal): adultos que buscan empezar o seguir terapia con Yamila Volpe. Presencial: viven en Posadas, Misiones. Virtual: cualquier ciudad. Llegan casi siempre desde el celular, desde Instagram o WhatsApp; desktop es secundario. Su tarea: elegir modalidad, día y horario, dejar sus datos y saber exactamente qué sigue (dónde ir, o cómo y hasta cuándo pagar).
- **La profesional** (panel `/admin`): una sola administradora, psicóloga, no programadora. Usa el panel desde la computadora o el celular para enterarse de reservas nuevas, verificar transferencias, mover y cancelar turnos y cargar su disponibilidad.

## Product Purpose

Sitio profesional de la psicóloga Yamila Volpe (TCC, psicología de la nutrición) con un sistema propio de turnos que reemplaza a Google Calendar. Éxito: el paciente reserva solo, sin idas y vueltas por WhatsApp, y la profesional nunca tiene dos turnos superpuestos ni pierde una reserva o un pago.

## Operating Context

- No hay emails todavía: el canal con el paciente es WhatsApp (enlaces con mensaje precargado). La ventana "Turno reservado" es la única confirmación que recibe el paciente.
- Sesiones virtuales: se cobran por transferencia manual a Mercado Pago (alias/CVU); el turno queda pendiente hasta que la profesional verifica el pago. Presenciales: se pagan en el consultorio.
- Hosting compartido de Hostinger (plan Single): PHP + MySQL, sin procesos en segundo plano.

## Capabilities and Constraints

- Una sola profesional. Zona horaria America/Argentina/Buenos_Aires.
- Modalidades: presencial y virtual. Estados del turno: PENDIENTE_PAGO, CONFIRMADO, VENCIDO, CANCELADO, REALIZADO, AUSENTE.
- Al reservar se piden solo nombre y apellido, WhatsApp y email, más aceptación de la política de privacidad (Ley 25.326). No se pide el motivo de consulta.

## Brand Commitments

- Voz: primera persona de Yamila, voseo rioplatense, cálida y cercana ("Escribime", "Agendá tu sesión", "Te espero el jueves 17/12").
- Identidad visual existente: la del sitio original (Crimson Pro / Poppins / Inter, violeta #572d69, lila, celeste, texto #302727, botones pill). Lo nuevo la extiende, no la reemplaza.

## Evidence on Hand

- Textos, fotos, testimonios y datos de pago reales en `public/` (copiados del sitio original). No inventar testimonios, precios ni datos de contacto.

## Product Principles

1. Que reservar sea obvio para alguien con poca práctica digital: un paso por vez, textos claros, nada que dependa de saber usar apps.
2. Después de reservar, el paciente sabe exactamente qué sigue y tiene todo para hacerlo (copiar alias, escribir por WhatsApp, agendar en su calendario).
3. La agenda nunca miente: lo que se ofrece como libre está libre.
4. El panel es para una psicóloga, no para un programador: pocas decisiones por pantalla y lenguaje de consultorio.

## Accessibility & Inclusion

- Público con poca práctica digital: pasos muy claros, textos grandes y legibles, objetivos táctiles amplios, errores explicados en lenguaje simple junto al campo.
- WCAG 2.1 AA como piso (teclado, lector de pantalla, contraste).
