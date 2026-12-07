/* Reserva de turnos: ventana paso a paso sobre la home (vanilla JS, sin dependencias).
   Se abre con los botones [data-booking="presencial|virtual"] y [data-action="agendar"].
   Pasos: modalidad → día → horario → datos → turno reservado. Todo lo valida también el servidor. */
(function () {
  'use strict';

  /* ---------- Textos: se editan acá ({variables} entre llaves) ---------- */
  var T = {
    pasoDe: 'Paso {n} de 4',
    volver: 'Volver',
    cerrar: 'Cerrar',
    cargando: 'Buscando horarios libres…',

    modalidadTitulo: '¿Cómo querés que sea la sesión?',
    modalidadSub: 'Elegí una opción. Después vas a ver los días y horarios libres.',
    presencial: 'Presencial',
    presencialDesc: 'En mi consultorio, en el centro de Posadas.',
    presencialPrecio: '{monto} · se abona en el consultorio',
    virtual: 'Virtual',
    virtualDesc: 'Por videollamada, desde donde estés.',
    virtualPrecio: '{monto} · se abona por transferencia para confirmar',
    ultimoTurno: 'Ya reservaste un turno para el {cuando}.',
    ultimoTurnoVer: 'Ver los datos de ese turno',

    diaTitulo: 'Elegí el día',
    diaSub: 'Sesión {modalidad}. Los días resaltados tienen horarios libres.',
    mesAnterior: 'Mes anterior',
    mesSiguiente: 'Mes siguiente',
    diaConLugar: '{fecha}, hay horarios libres',
    diaSinLugar: '{fecha}, sin horarios libres',
    sinHorarios: 'Por ahora no tengo horarios libres para sesiones {modalidad}. Escribime por WhatsApp y lo coordinamos.',
    escribirme: 'Escribirme por WhatsApp',

    horaTitulo: 'Elegí el horario',
    horaSub: '{fecha} · la sesión dura {duracion} minutos',
    horaOcupada: 'Ese horario se acaba de ocupar. Elegí otro de la lista actualizada.',
    diaOcupado: 'Los horarios de ese día se acaban de ocupar. Elegí otro día.',

    datosTitulo: 'Tus datos',
    datosSub: 'Los uso solo para coordinar la sesión.',
    cambiar: 'Cambiar',
    nombre: 'Nombre y apellido',
    telefono: 'WhatsApp',
    telefonoAyuda: 'Con código de área, sin 0 ni 15. Por ejemplo: 376 4123456. Si es del exterior, empezá con +.',
    email: 'Email',
    emailAyuda: 'Por ahora no te va a llegar nada por mail: lo guardo por si más adelante hace falta.',
    privacidad: 'Leí y acepto la <a href="/privacidad" target="_blank" rel="noopener">política de privacidad<span class="visually-hidden"> (se abre en una pestaña nueva)</span></a>.',
    requerido: 'Completá este dato.',
    emailInvalido: 'Revisá el email, por ejemplo nombre@gmail.com.',
    privacidadRequerida: 'Para reservar necesitás aceptar la política de privacidad.',
    reservar: 'Reservar turno',
    reservando: 'Reservando…',

    okPresencial: 'Turno reservado',
    okPresencialSub: 'Te espero en el consultorio.',
    okVirtual: 'Turno reservado: pendiente de pago',
    okVirtualSub: 'Para confirmarlo, transferí {monto}. Tenés hasta el {vence}.',
    modalidadDato: 'Modalidad',
    codigo: 'Código de turno',
    direccion: 'Dirección',
    monto: 'Monto',
    alias: 'Alias',
    cvu: 'CVU',
    titular: 'Titular',
    concepto: 'Concepto',
    copiar: 'Copiar',
    copiado: 'Copiado',
    copiadoAviso: '{dato} copiado.',
    seConfirma: 'El turno se confirma cuando verifico el pago. Ahí te escribo por WhatsApp con el enlace de la videollamada.',
    whatsappPresencial: 'Avisame por WhatsApp',
    whatsappVirtual: 'Enviar el comprobante por WhatsApp',
    calendario: 'Agregar a mi calendario',
    guardar: 'Guardá esta información (por ejemplo, con una captura de pantalla): por ahora no envío confirmaciones por email.',
    listo: 'Listo',

    errorConexion: 'No pude conectarme. Revisá tu conexión a internet y probá de nuevo.',
    errorGeneral: 'Algo salió mal. Probá de nuevo en unos minutos o escribime por WhatsApp.',
    reintentar: 'Probar de nuevo',

    icsTitulo: 'Sesión {modalidad} con Yamila Volpe',
    icsDescripcion: 'Código de turno: {codigo}'
  };

  var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var GUARDADO = 'yv-ultimo-turno';
  var WA = 'https://wa.me/';
  var WHATSAPP_RESPALDO = '543764882213'; // el mismo del sitio, para ofrecerlo aunque la API no responda

  var openers = document.querySelectorAll('[data-booking], [data-action="agendar"]');
  if (!openers.length || !window.fetch || typeof HTMLDialogElement !== 'function') return; // sin JS moderno: el botón sigue siendo un enlace a #agendar

  /* ---------- Utilidades ---------- */
  function t(clave, vars) {
    return T[clave].replace(/\{(\w+)\}/g, function (_, k) { return vars && vars[k] != null ? vars[k] : ''; });
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pesos(n) { return '$' + Number(n).toLocaleString('es-AR', { maximumFractionDigits: 0 }); }
  function nombreModalidad(m) { return m === 'PRESENCIAL' ? 'presencial' : 'virtual'; }
  // Las fechas que manda la API ya son fechas argentinas ('2026-12-17'): no hace falta convertir zonas.
  function partes(fecha) { var p = fecha.split('-'); return { y: +p[0], m: +p[1], d: +p[2] }; }
  function diaSemana(fecha) { var p = partes(fecha); return DIAS[new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()]; }
  function fechaLarga(fecha) { var p = partes(fecha); return diaSemana(fecha) + ' ' + p.d + ' de ' + MESES[p.m - 1]; }
  function fechaCorta(fecha) { var p = partes(fecha); return diaSemana(fecha) + ' ' + ('0' + p.d).slice(-2) + '/' + ('0' + p.m).slice(-2); }
  function mayuscula(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function hoyArgentina() { return new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10); } // Argentina: UTC−3 sin horario de verano

  var ICO = {
    atras: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    cerrar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    sig: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
    presencial: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20v-8.5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2V20"/><path d="M3 20h18M8 9.5V7a4 4 0 0 1 8 0v2.5M8 14h8"/></svg>',
    virtual: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="m16 10.5 5-3v9l-5-3"/></svg>',
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    reloj: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    calendario: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M12 13v4M10 15h4"/></svg>',
    wa: '<svg viewBox="0 0 24 24" aria-hidden="true" class="reserva__wa"><path fill="currentColor" stroke="none" d="M20.4 3.5A11.8 11.8 0 0 0 12 0C5.4 0 .1 5.3.1 11.9c0 2.1.6 4.1 1.6 5.9L0 24l6.3-1.7c1.7 1 3.7 1.5 5.7 1.5 6.6 0 12-5.3 12-11.9 0-3.2-1.4-6.2-3.6-8.4ZM12 21.8c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4a9.8 9.8 0 0 1-1.5-5.3C2.1 6.4 6.5 2 12 2c2.6 0 5.1 1 7 2.9a9.8 9.8 0 0 1 3 7c0 5.4-4.6 9.9-10 9.9Zm5.4-7.4c-.3-.2-1.8-.9-2-1-.3-.1-.5-.1-.7.2l-.9 1.2c-.2.2-.4.2-.7.1-1.7-.9-2.9-1.6-4-3.5-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5 1.9.8 2.6.9 3.6.7.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.3Z"/></svg>'
  };

  /* ---------- Estado ---------- */
  var s = {};
  function reiniciar(modalidad) {
    s = { paso: 'modalidad', modalidad: modalidad || null, config: null, dias: null, mes: null, fecha: null, horario: null, datos: {}, confirmacion: null, aviso: '' };
  }

  /* ---------- Ventana ---------- */
  var dlg = document.createElement('dialog');
  dlg.className = 'reserva';
  dlg.setAttribute('aria-labelledby', 'reserva-titulo');
  dlg.innerHTML =
    '<div class="reserva__barra">' +
      '<button class="reserva__icono reserva__atras" type="button" data-accion="atras" aria-label="' + T.volver + '">' + ICO.atras + '</button>' +
      '<p class="reserva__paso"></p>' +
      '<button class="reserva__icono reserva__cerrar" type="button" data-accion="cerrar" aria-label="' + T.cerrar + '">' + ICO.cerrar + '</button>' +
    '</div>' +
    '<div class="reserva__cuerpo"></div>' +
    '<p class="visually-hidden" aria-live="polite" data-anuncio></p>';
  document.body.appendChild(dlg);
  var cuerpo = dlg.querySelector('.reserva__cuerpo');
  var anuncio = dlg.querySelector('[data-anuncio]');
  var pasoTxt = dlg.querySelector('.reserva__paso');
  var btnAtras = dlg.querySelector('.reserva__atras');
  var abridor = null;

  function abrir(modalidad, desde) {
    abridor = desde;
    reiniciar(modalidad);
    dlg.showModal();
    document.body.classList.add('no-scroll');
    cargarConfig();
  }
  function cerrar() { if (dlg.open) dlg.close(); }
  dlg.addEventListener('close', function () {
    document.body.classList.remove('no-scroll');
    if (abridor) abridor.focus();
  });
  // Clic en el fondo oscuro (fuera del panel) cierra, salvo en el formulario, para no perder lo escrito.
  dlg.addEventListener('click', function (e) {
    if (e.target === dlg && s.paso !== 'datos') cerrar();
  });

  openers.forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      var m = (btn.dataset.booking || '').toUpperCase();
      abrir(m === 'PRESENCIAL' || m === 'VIRTUAL' ? m : null, btn);
    });
  });

  /* ---------- API ---------- */
  function api(ruta, opciones) {
    return fetch('/api' + ruta, opciones).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (datos) {
        if (!r.ok) {
          var e = new Error(datos.mensaje || T.errorGeneral);
          e.estado = r.status;
          e.datos = datos;
          throw e;
        }
        return datos;
      });
    }, function () { throw new Error(T.errorConexion); });
  }

  function cargarConfig() {
    pintarCargando();
    api('/reserva').then(function (c) {
      s.config = c;
      if (s.modalidad && c.modalidades.indexOf(s.modalidad) === -1) s.modalidad = null;
      if (!s.modalidad && c.modalidades.length === 1) s.modalidad = c.modalidades[0];
      if (s.modalidad) cargarDias(); else ir('modalidad');
    }, function (e) { pintarError(e.message, cargarConfig); });
  }

  function cargarDias(despues) {
    pintarCargando();
    api('/disponibilidad?modalidad=' + s.modalidad).then(function (r) {
      s.dias = r.dias;
      var fechas = Object.keys(s.dias);
      if (!s.mes || !fechas.some(function (f) { return f.slice(0, 7) === s.mes; })) s.mes = fechas.length ? fechas[0].slice(0, 7) : hoyArgentina().slice(0, 7);
      (despues || function () { ir('dia'); })();
    }, function (e) { pintarError(e.message, function () { cargarDias(despues); }); });
  }

  /* ---------- Pintado ---------- */
  var NUM = { modalidad: 1, dia: 2, hora: 3, datos: 4 };
  function ir(paso) {
    s.paso = paso;
    dlg.classList.toggle('reserva--virtual', s.modalidad === 'VIRTUAL');
    pasoTxt.textContent = NUM[paso] ? t('pasoDe', { n: NUM[paso] }) : '';
    btnAtras.hidden = !(NUM[paso] > 1);
    cuerpo.innerHTML = PASOS[paso]();
    cuerpo.scrollTop = 0;
    var titulo = cuerpo.querySelector('#reserva-titulo');
    if (titulo) titulo.focus({ preventScroll: true });
    if (paso === 'datos') restaurarFormulario();
  }

  function pintarCargando() {
    pasoTxt.textContent = '';
    btnAtras.hidden = true;
    cuerpo.innerHTML = '<div class="reserva__estado" role="status"><span class="reserva__spinner" aria-hidden="true"></span><p id="reserva-titulo" tabindex="-1">' + T.cargando + '</p></div>';
  }

  function pintarError(mensaje, reintento) {
    pasoTxt.textContent = '';
    btnAtras.hidden = true;
    cuerpo.innerHTML =
      '<div class="reserva__estado reserva__estado--error" role="alert">' +
        '<p id="reserva-titulo" tabindex="-1">' + esc(mensaje) + '</p>' +
        '<div class="reserva__acciones">' +
          '<button class="cta cta--primary" type="button" data-accion="reintentar">' + T.reintentar + '</button>' +
          botonWhatsApp('Hola Yamila, quería reservar un turno pero la página me dio un error.', T.escribirme, 'secondary') +
        '</div>' +
      '</div>';
    reintentar = reintento;
  }
  var reintentar = null;

  function titulo(texto, sub) {
    return '<h2 class="reserva__titulo" id="reserva-titulo" tabindex="-1">' + texto + '</h2>' + (sub ? '<p class="reserva__sub">' + sub + '</p>' : '');
  }

  function botonWhatsApp(texto, etiqueta, variante) {
    var numero = (s.config && s.config.whatsapp) || WHATSAPP_RESPALDO;
    if (!numero) return '';
    return '<a class="cta cta--' + (variante || 'primary') + '" href="' + WA + encodeURIComponent(numero) + '?text=' + encodeURIComponent(texto) + '" target="_blank" rel="noopener">' +
      ICO.wa + esc(etiqueta) + '<span class="visually-hidden"> (se abre en una pestaña nueva)</span></a>';
  }

  var PASOS = {
    modalidad: function () {
      var c = s.config;
      var previo = turnoGuardado();
      var ops = c.modalidades.map(function (m) {
        var p = m === 'PRESENCIAL';
        return '<li><button class="reserva__op reserva__op--' + nombreModalidad(m) + '" type="button" data-accion="modalidad" data-valor="' + m + '">' +
          '<span class="reserva__op-ico">' + (p ? ICO.presencial : ICO.virtual) + '</span>' +
          '<span class="reserva__op-txt"><strong>' + (p ? T.presencial : T.virtual) + '</strong>' +
            '<span>' + (p ? T.presencialDesc : T.virtualDesc) + '</span>' +
            '<span class="reserva__op-precio">' + t(p ? 'presencialPrecio' : 'virtualPrecio', { monto: pesos(p ? c.precio_presencial : c.precio_virtual) }) + '</span></span>' +
          '<span class="reserva__op-sig">' + ICO.sig + '</span></button></li>';
      }).join('');
      return titulo(T.modalidadTitulo, T.modalidadSub) +
        (previo ? '<p class="reserva__previo">' + esc(t('ultimoTurno', { cuando: previo.cuando })) +
          ' <button class="reserva__link" type="button" data-accion="ver-guardado">' + T.ultimoTurnoVer + '</button></p>' : '') +
        '<ul class="reserva__ops" role="list">' + ops + '</ul>';
    },

    dia: function () {
      var nombre = nombreModalidad(s.modalidad);
      var fechas = Object.keys(s.dias);
      if (!fechas.length) {
        return titulo(T.diaTitulo) + '<div class="reserva__vacio"><p>' + t('sinHorarios', { modalidad: nombre }) + '</p>' +
          botonWhatsApp('Hola Yamila, quería reservar una sesión ' + nombre + ' pero no encontré horarios libres.', T.escribirme) + '</div>';
      }
      var p = partes(s.mes + '-01');
      var primero = new Date(Date.UTC(p.y, p.m - 1, 1));
      var diasMes = new Date(Date.UTC(p.y, p.m, 0)).getUTCDate();
      var hueco = (primero.getUTCDay() + 6) % 7; // semana que empieza el lunes
      var celdas = '';
      for (var i = 0; i < hueco; i++) celdas += '<span aria-hidden="true"></span>';
      var hoy = hoyArgentina();
      for (var d = 1; d <= diasMes; d++) {
        var f = s.mes + '-' + ('0' + d).slice(-2);
        var hay = !!s.dias[f];
        celdas += '<button class="cal__dia' + (f === hoy ? ' cal__dia--hoy' : '') + (f === s.fecha ? ' is-elegido' : '') + '" type="button"' +
          (hay ? ' data-accion="dia" data-fecha="' + f + '"' : ' disabled') +
          ' aria-label="' + t(hay ? 'diaConLugar' : 'diaSinLugar', { fecha: fechaLarga(f) }) + '"' + (f === hoy ? ' aria-current="date"' : '') + '>' + d + '</button>';
      }
      var meses = mesesConLugar();
      var idx = meses.indexOf(s.mes);
      return titulo(T.diaTitulo, t('diaSub', { modalidad: nombre })) +
        '<div class="cal">' +
          '<div class="cal__cab">' +
            '<button class="reserva__icono" type="button" data-accion="mes" data-delta="-1" aria-label="' + T.mesAnterior + '"' + (idx <= 0 ? ' disabled' : '') + '>' + ICO.atras + '</button>' +
            '<p class="cal__mes" tabindex="-1">' + mayuscula(MESES[p.m - 1]) + ' ' + p.y + '</p>' +
            '<button class="reserva__icono" type="button" data-accion="mes" data-delta="1" aria-label="' + T.mesSiguiente + '"' + (idx === -1 || idx >= meses.length - 1 ? ' disabled' : '') + '>' + ICO.sig + '</button>' +
          '</div>' +
          '<div class="cal__semana" aria-hidden="true"><span>L</span><span>M</span><span>M</span><span>J</span><span>V</span><span>S</span><span>D</span></div>' +
          '<div class="cal__dias">' + celdas + '</div>' +
        '</div>' +
        (s.aviso ? '<p class="reserva__alerta" role="alert">' + esc(s.aviso) + '</p>' : '');
    },

    hora: function () {
      var horas = (s.dias[s.fecha] || []).map(function (h) {
        return '<li><button class="reserva__hora" type="button" data-accion="hora" data-inicio="' + h.inicio + '" data-hora="' + h.hora + '">' + h.hora + '</button></li>';
      }).join('');
      return titulo(T.horaTitulo, esc(t('horaSub', { fecha: mayuscula(fechaLarga(s.fecha)), duracion: s.config.duracion_min }))) +
        (s.aviso ? '<p class="reserva__alerta" role="alert">' + esc(s.aviso) + '</p>' : '') +
        '<ul class="reserva__horas" role="list">' + horas + '</ul>';
    },

    datos: function () {
      var campo = function (id, etiqueta, tipo, extra, ayuda) {
        return '<div class="reserva__campo">' +
          '<label for="r-' + id + '">' + etiqueta + '</label>' +
          (ayuda ? '<p class="reserva__ayuda" id="r-' + id + '-ayuda">' + ayuda + '</p>' : '') +
          '<input id="r-' + id + '" name="' + id + '" type="' + tipo + '" ' + extra + (ayuda ? ' aria-describedby="r-' + id + '-ayuda"' : '') + '>' +
        '</div>';
      };
      return titulo(T.datosTitulo, T.datosSub) +
        '<p class="reserva__resumen"><span>' + ICO.reloj + '<span>' + mayuscula(nombreModalidad(s.modalidad)) + ' · ' + esc(fechaCorta(s.fecha)) + ' a las ' + esc(s.horario.hora) + '</span></span>' +
          '<button class="reserva__link" type="button" data-accion="ir" data-paso="dia">' + T.cambiar + '<span class="visually-hidden"> el día y horario</span></button></p>' +
        '<form class="reserva__form" novalidate>' +
          campo('nombre', T.nombre, 'text', 'autocomplete="name" maxlength="120" required') +
          campo('telefono', T.telefono, 'tel', 'autocomplete="tel" inputmode="tel" maxlength="30" required', T.telefonoAyuda) +
          campo('email', T.email, 'email', 'autocomplete="email" maxlength="160" required', T.emailAyuda) +
          '<div class="reserva__trampa" aria-hidden="true"><label for="r-sitio_web">Sitio web</label><input id="r-sitio_web" name="sitio_web" type="text" tabindex="-1" autocomplete="off"></div>' +
          '<div class="reserva__campo reserva__campo--check"><input id="r-acepta_privacidad" name="acepta_privacidad" type="checkbox" required><label for="r-acepta_privacidad">' + T.privacidad + '</label></div>' +
          '<p class="reserva__alerta" role="alert" data-error-general hidden></p>' +
          '<button class="cta cta--primary reserva__enviar" type="submit">' + T.reservar + '</button>' +
        '</form>';
    },

    listo: function () {
      var c = s.confirmacion;
      var virtual = c.modalidad === 'VIRTUAL';
      var fila = function (etiqueta, valor, copiable) {
        return '<div class="reserva__fila"><dt>' + etiqueta + '</dt><dd><span>' + esc(valor) + '</span>' +
          (copiable ? '<button class="reserva__copiar" type="button" data-accion="copiar" data-valor="' + esc(valor) + '" data-dato="' + etiqueta + '">' + T.copiar + '<span class="visually-hidden"> ' + etiqueta + '</span></button>' : '') +
          '</dd></div>';
      };
      var pago = c.pago;
      return '<div class="reserva__ok">' +
          '<span class="reserva__ok-ico">' + (virtual ? ICO.reloj : ICO.ok) + '</span>' +
          titulo(virtual ? T.okVirtual : T.okPresencial) +
          '<p class="reserva__cuando">' + esc(mayuscula(c.cuando)) + '</p>' +
          '<p class="reserva__sub">' + (virtual ? esc(t('okVirtualSub', { monto: pesos(pago.monto), vence: pago.vence_cuando })) : T.okPresencialSub) + '</p>' +
        '</div>' +
        '<dl class="reserva__datos">' +
          fila(T.modalidadDato, mayuscula(nombreModalidad(c.modalidad))) +
          fila(T.codigo, c.codigo) +
          (virtual ? '' : (c.direccion ? fila(T.direccion, c.direccion) : '') + fila(T.monto, pesos(c.monto) + ' (se abona en el consultorio)')) +
        '</dl>' +
        (virtual ?
          '<div class="reserva__pago"><dl class="reserva__datos">' +
            fila(T.monto, pesos(pago.monto)) +
            fila(T.alias, pago.alias, true) +
            fila(T.cvu, pago.cvu, true) +
            fila(T.titular, pago.titular) +
            fila(T.concepto, pago.concepto, true) +
          '</dl><p>' + T.seConfirma + '</p></div>' : '') +
        '<div class="reserva__acciones">' +
          (c.whatsapp_url ? '<a class="cta cta--primary" href="' + esc(c.whatsapp_url) + '" target="_blank" rel="noopener">' + ICO.wa + (virtual ? T.whatsappVirtual : T.whatsappPresencial) + '<span class="visually-hidden"> (se abre en una pestaña nueva)</span></a>' : '') +
          '<button class="cta cta--secondary" type="button" data-accion="ics">' + ICO.calendario + T.calendario + '</button>' +
        '</div>' +
        '<p class="reserva__guardar">' + T.guardar + '</p>' +
        '<button class="reserva__link reserva__listo" type="button" data-accion="cerrar">' + T.listo + '</button>';
    }
  };

  function mesesConLugar() {
    var vistos = {};
    Object.keys(s.dias).forEach(function (f) { vistos[f.slice(0, 7)] = true; });
    return Object.keys(vistos).sort();
  }

  /* ---------- Acciones ---------- */
  var ACCIONES = {
    cerrar: cerrar,
    reintentar: function () { if (reintentar) reintentar(); },
    atras: function () {
      s.aviso = '';
      if (s.paso === 'datos') { guardarFormulario(); ir('hora'); }
      else if (s.paso === 'hora') ir('dia');
      else ir('modalidad');
    },
    ir: function (el) { if (s.paso === 'datos') guardarFormulario(); s.aviso = ''; ir(el.dataset.paso); },
    modalidad: function (el) {
      if (s.modalidad !== el.dataset.valor) { s.fecha = null; s.horario = null; s.mes = null; }
      s.modalidad = el.dataset.valor;
      cargarDias();
    },
    mes: function (el) {
      var meses = mesesConLugar();
      var i = meses.indexOf(s.mes) + Number(el.dataset.delta);
      if (meses[i]) { s.mes = meses[i]; ir('dia'); cuerpo.querySelector('.cal__mes').focus(); }
    },
    dia: function (el) { s.fecha = el.dataset.fecha; s.aviso = ''; ir('hora'); },
    hora: function (el) { s.horario = { inicio: el.dataset.inicio, hora: el.dataset.hora }; s.aviso = ''; ir('datos'); },
    copiar: function (el) { copiar(el); },
    ics: function () { descargarIcs(s.confirmacion); },
    'ver-guardado': function () { s.confirmacion = turnoGuardado(); ir('listo'); }
  };
  dlg.addEventListener('click', function (e) {
    var el = e.target.closest('[data-accion]');
    if (el && !el.disabled && ACCIONES[el.dataset.accion]) ACCIONES[el.dataset.accion](el);
  });

  /* ---------- Formulario ---------- */
  function form() { return cuerpo.querySelector('.reserva__form'); }
  function guardarFormulario() {
    var f = form();
    if (!f) return;
    s.datos = { nombre: f.nombre.value, telefono: f.telefono.value, email: f.email.value, acepta_privacidad: f.acepta_privacidad.checked };
  }
  function restaurarFormulario() {
    var f = form();
    f.nombre.value = s.datos.nombre || '';
    f.telefono.value = s.datos.telefono || '';
    f.email.value = s.datos.email || '';
    f.acepta_privacidad.checked = !!s.datos.acepta_privacidad;
    f.addEventListener('submit', enviar);
    f.addEventListener('input', function (e) { if (e.target.getAttribute('aria-invalid') === 'true') marcar(e.target, ''); });
    f.addEventListener('change', function (e) { if (e.target.type === 'checkbox' && e.target.checked) marcar(e.target, ''); });
  }

  function marcar(input, mensaje) {
    var caja = input.closest('.reserva__campo');
    var el = caja.querySelector('.reserva__error');
    var ayuda = caja.querySelector('.reserva__ayuda');
    input.setAttribute('aria-invalid', String(!!mensaje));
    caja.classList.toggle('is-invalido', !!mensaje);
    if (mensaje && !el) {
      el = document.createElement('p');
      el.className = 'reserva__error';
      el.id = input.id + '-error';
      caja.appendChild(el);
    }
    if (el) { if (mensaje) el.textContent = mensaje; else el.remove(); }
    input.setAttribute('aria-describedby', [ayuda && ayuda.id, mensaje && input.id + '-error'].filter(Boolean).join(' '));
  }

  function validarLocal(f) {
    var errores = {};
    ['nombre', 'telefono', 'email'].forEach(function (k) { if (!f[k].value.trim()) errores[k] = T.requerido; });
    if (!errores.email && f.email.validity.typeMismatch) errores.email = T.emailInvalido;
    if (!f.acepta_privacidad.checked) errores.acepta_privacidad = T.privacidadRequerida;
    return errores;
  }

  function mostrarErrores(f, errores) {
    var primero = null;
    ['nombre', 'telefono', 'email', 'acepta_privacidad'].forEach(function (k) {
      marcar(f[k], errores[k] || '');
      if (errores[k] && !primero) primero = f[k];
    });
    if (primero) primero.focus();
  }

  function enviar(e) {
    e.preventDefault();
    var f = form();
    var general = f.querySelector('[data-error-general]');
    general.hidden = true;
    var errores = validarLocal(f);
    if (Object.keys(errores).length) return mostrarErrores(f, errores);

    var boton = f.querySelector('.reserva__enviar');
    boton.disabled = true;
    boton.setAttribute('aria-busy', 'true');
    boton.textContent = T.reservando;
    guardarFormulario();
    api('/turnos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        modalidad: s.modalidad, inicio: s.horario.inicio, nombre: s.datos.nombre, telefono: s.datos.telefono,
        email: s.datos.email, acepta_privacidad: s.datos.acepta_privacidad, sitio_web: f.sitio_web.value
      })
    }).then(function (c) {
      s.confirmacion = c;
      try { localStorage.setItem(GUARDADO, JSON.stringify(c)); } catch (_) { /* modo privado: no pasa nada */ }
      ir('listo');
    }, function (err) {
      boton.disabled = false;
      boton.removeAttribute('aria-busy');
      boton.textContent = T.reservar;
      if (err.estado === 409) return horarioOcupado(err.datos.horarios || []);
      if (err.estado === 422 && err.datos.campos) {
        var c = err.datos.campos;
        if (c.inicio || c.modalidad) return horarioOcupado([]);
        return mostrarErrores(f, c);
      }
      general.textContent = err.message;
      general.hidden = false;
      general.setAttribute('tabindex', '-1');
      general.focus();
    });
  }

  // Otra persona reservó el horario mientras completaban los datos: se vuelve a la lista actualizada.
  function horarioOcupado(horariosDelDia) {
    s.horario = null;
    cargarDias(function () {
      if (horariosDelDia.length) s.dias[s.fecha] = horariosDelDia;
      if (s.dias[s.fecha]) { s.aviso = T.horaOcupada; ir('hora'); }
      else { s.aviso = T.diaOcupado; ir('dia'); }
    });
  }

  /* ---------- Copiar, calendario y turno guardado ---------- */
  function copiar(btn) {
    var valor = btn.dataset.valor;
    var hecho = function () {
      btn.classList.add('is-copiado');
      btn.firstChild.textContent = T.copiado;
      anuncio.textContent = t('copiadoAviso', { dato: btn.dataset.dato });
      setTimeout(function () { btn.classList.remove('is-copiado'); btn.firstChild.textContent = T.copiar; }, 2000);
    };
    var aMano = function () {
      var area = document.createElement('textarea');
      area.value = valor;
      area.setAttribute('readonly', '');
      area.className = 'visually-hidden';
      dlg.appendChild(area);
      area.select();
      try { document.execCommand('copy'); hecho(); } finally { area.remove(); }
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(valor).then(hecho, aMano);
    else aMano();
  }

  function descargarIcs(c) {
    var f = function (iso) { return iso.replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
    var texto = function (v) { return String(v).replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n'); };
    var lineas = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Yamila Volpe//Turnos//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:' + c.codigo + '-' + f(c.inicio) + '@yamilavolpepsico.com',
      'DTSTAMP:' + f(new Date().toISOString()),
      'DTSTART:' + f(c.inicio),
      'DTEND:' + f(c.fin),
      'SUMMARY:' + texto(t('icsTitulo', { modalidad: nombreModalidad(c.modalidad) })),
      c.direccion ? 'LOCATION:' + texto(c.direccion) : null,
      'DESCRIPTION:' + texto(t('icsDescripcion', { codigo: c.codigo }) + (c.pago ? '\n' + t('okVirtualSub', { monto: pesos(c.pago.monto), vence: c.pago.vence_cuando }) : '')),
      'END:VEVENT', 'END:VCALENDAR'
    ].filter(Boolean);
    var url = URL.createObjectURL(new Blob([lineas.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = 'turno-' + c.codigo + '.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // Sin emails, la ventana "Turno reservado" es la única confirmación: se guarda en este dispositivo hasta que pase el turno.
  function turnoGuardado() {
    try {
      var c = JSON.parse(localStorage.getItem(GUARDADO));
      if (c && c.inicio > new Date().toISOString()) return c;
      localStorage.removeItem(GUARDADO);
    } catch (_) { /* sin localStorage */ }
    return null;
  }
})();
