/* Panel de turnos /admin (vanilla JS + SortableJS). Una sola administradora.
   Vistas: login, semana (tablero con arrastrar y soltar y cambios pendientes) y lista de turnos.
   Todo lo que modifica datos manda el token CSRF; el servidor valida cada cambio. */
(function () {
  'use strict';

  /* ---------- Textos ---------- */
  var T = {
    titulo: 'Turnos',
    entrar: 'Entrar',
    entrando: 'Entrando…',
    clave: 'Contraseña',
    loginSub: 'Panel de turnos de Yamila Volpe.',
    salir: 'Salir',
    semana: 'Semana',
    lista: 'Lista',
    hoy: 'Hoy',
    semanaAnterior: 'Semana anterior',
    semanaSiguiente: 'Semana siguiente',
    nuevoTurno: 'Nuevo turno',
    nuevos: '{n} nuevo{s}',
    pagos: '{n} pago{s} por verificar',
    libre: 'Libre',
    sinHorarios: 'Sin horarios',
    bloqueado: 'Bloqueado',
    esperandoPago: 'Esperando pago',
    venceEn: 'vence en {t}',
    vencido: 'plazo vencido',
    nuevo: 'Nuevo',
    sinGuardar: 'Sin guardar',
    cambios: 'Tenés {n} cambio{s} sin guardar',
    guardar: 'Guardar cambios',
    guardando: 'Guardando…',
    descartar: 'Descartar',
    presencial: 'Presencial',
    virtual: 'Virtual',
    errorConexion: 'No hay conexión con el servidor. Revisá internet y probá de nuevo.',
    errorGeneral: 'Algo salió mal. Probá de nuevo.'
  };
  var ESTADOS = {
    PENDIENTE_PAGO: 'Esperando pago', CONFIRMADO: 'Confirmado', VENCIDO: 'Vencido sin pagar',
    CANCELADO: 'Cancelado', REALIZADO: 'Realizado', AUSENTE: 'Ausente'
  };
  var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var ACTIVOS = ['PENDIENTE_PAGO', 'CONFIRMADO'];

  var ICO = {
    atras: '<path d="M15 5l-7 7 7 7"/>',
    sig: '<path d="m9 5 7 7-7 7"/>',
    cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
    mas: '<path d="M12 5v14M5 12h14"/>',
    presencial: '<path d="M5 20v-8.5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2V20"/><path d="M3 20h18M8 9.5V7a4 4 0 0 1 8 0v2.5M8 14h8"/>',
    virtual: '<rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="m16 10.5 5-3v9l-5-3"/>',
    reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    buscar: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    wa: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.2 9.2 0 0 1-3.6-.7L3 21l1.6-4.3A8 8 0 0 1 3 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5Z"/>',
    salir: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4"/>'
  };
  function ico(nombre, clase) {
    return '<svg class="ico' + (clase ? ' ' + clase : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + ICO[nombre] + '</svg>';
  }

  /* ---------- Utilidades ---------- */
  function t(clave, vars) {
    return T[clave].replace(/\{(\w+)\}/g, function (_, k) { return vars && vars[k] != null ? vars[k] : ''; });
  }
  function plural(n) { return n === 1 ? '' : 's'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pesos(n) { return n == null ? '—' : '$' + Number(n).toLocaleString('es-AR', { maximumFractionDigits: 0 }); }
  function mayus(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  // shortcut: Argentina está en UTC−3 fijo (sin horario de verano desde 2009); si vuelve a cambiar, usar Intl con timeZone.
  var OFFSET_H = 3;
  function isoDesdeLocal(fecha, hora) {
    var p = fecha.split('-'), h = hora.split(':');
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], +h[0] + OFFSET_H, +h[1])).toISOString().replace('.000Z', 'Z');
  }
  function localDesdeIso(iso) {
    var d = new Date(new Date(iso).getTime() - OFFSET_H * 3600e3).toISOString();
    return { fecha: d.slice(0, 10), hora: d.slice(11, 16) };
  }
  function sumarDias(fecha, n) {
    var p = fecha.split('-');
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)).toISOString().slice(0, 10);
  }
  function diaSemana(fecha) { var p = fecha.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay(); }
  function fechaLarga(fecha) { var p = fecha.split('-'); return DIAS[diaSemana(fecha)] + ' ' + (+p[2]) + ' de ' + MESES[+p[1] - 1]; }
  function cuando(fecha, hora) { var p = fecha.split('-'); return DIAS[diaSemana(fecha)] + ' ' + p[2] + '/' + p[1] + ' a las ' + hora; }
  function hoyLocal() { return localDesdeIso(new Date().toISOString()).fecha; }
  function minutos(iso) { return new Date(iso).getTime() / 60000; }
  function restante(iso) {
    var m = Math.round(minutos(iso) - Date.now() / 60000);
    if (m <= 0) return null;
    if (m < 60) return m + ' min';
    var h = Math.floor(m / 60);
    return h < 48 ? h + ' h' + (m % 60 && h < 6 ? ' ' + (m % 60) + ' min' : '') : Math.round(h / 24) + ' días';
  }

  /* ---------- Estado ---------- */
  var s = {
    csrf: null, config: null, vista: 'semana', desde: null, semana: null,
    pendientes: {}, // id → turno con su nueva posición (inicio, fin, fecha, hora) y la original en .antes
    contadores: { nuevos: 0, pagos: 0 }, filtro: 'proximos', q: '', lista: null
  };
  var app = document.getElementById('app');
  var sortables = [];

  /* ---------- API ---------- */
  function api(metodo, ruta, cuerpo) {
    var opciones = { method: metodo, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } };
    if (s.csrf) opciones.headers['X-CSRF'] = s.csrf;
    if (cuerpo) opciones.body = JSON.stringify(cuerpo);
    return fetch('/api' + ruta, opciones).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (datos) {
        if (r.status === 401 && datos.error === 'sin_sesion') { mostrarLogin(datos.mensaje); }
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

  /* ---------- Login ---------- */
  function mostrarLogin(aviso) {
    cerrarDialogos();
    app.className = 'app app--login';
    app.innerHTML =
      '<main class="login">' +
        '<h1 class="login__titulo">' + T.titulo + '</h1>' +
        '<p class="login__sub">' + T.loginSub + '</p>' +
        '<form class="login__form" novalidate>' +
          '<label for="clave">' + T.clave + '</label>' +
          '<input id="clave" name="clave" type="password" autocomplete="current-password" required>' +
          '<p class="alerta" role="alert"' + (aviso ? '' : ' hidden') + '>' + esc(aviso || '') + '</p>' +
          '<button class="boton boton--primario" type="submit">' + T.entrar + '</button>' +
        '</form>' +
      '</main>';
    var form = app.querySelector('form');
    var alerta = form.querySelector('.alerta');
    form.clave.focus();
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.clave.value) { alerta.textContent = 'Escribí la contraseña.'; alerta.hidden = false; return form.clave.focus(); }
      var boton = form.querySelector('button');
      boton.disabled = true;
      boton.textContent = T.entrando;
      api('POST', '/admin/login', { clave: form.clave.value }).then(function (r) {
        s.csrf = r.csrf;
        s.config = r.config;
        mostrarPanel();
      }, function (err) {
        boton.disabled = false;
        boton.textContent = T.entrar;
        alerta.textContent = err.message;
        alerta.hidden = false;
        form.clave.select();
      });
    });
  }

  /* ---------- Marco del panel ---------- */
  function mostrarPanel() {
    app.className = 'app';
    app.innerHTML =
      '<header class="barra">' +
        '<div class="barra__fila">' +
          '<h1 class="barra__titulo">' + T.titulo + '</h1>' +
          '<nav class="pestanas" aria-label="Vistas">' +
            '<button type="button" class="pestana" data-accion="vista" data-vista="semana">' + T.semana + '</button>' +
            '<button type="button" class="pestana" data-accion="vista" data-vista="lista">' + T.lista + '</button>' +
            '<button type="button" class="pestana" data-accion="vista" data-vista="horarios">Horarios</button>' +
            '<button type="button" class="pestana" data-accion="vista" data-vista="ajustes">Ajustes</button>' +
          '</nav>' +
          '<div class="contadores" data-contadores></div>' +
          '<button type="button" class="boton boton--primario boton--nuevo" data-accion="nuevo">' + ico('mas') + '<span>' + T.nuevoTurno + '</span></button>' +
          '<button type="button" class="boton boton--icono" data-accion="salir" aria-label="' + T.salir + '" title="' + T.salir + '">' + ico('salir') + '</button>' +
        '</div>' +
      '</header>' +
      '<main class="contenido" id="contenido" tabindex="-1"></main>' +
      '<div class="pendientes" data-pendientes hidden></div>' +
      '<p class="aviso" role="status" aria-live="polite" data-aviso></p>';
    irA(s.vista);
  }

  function irA(vista, filtro) {
    if (s.franjasSucias && vista !== 'horarios' && !confirm('Tenés cambios en tus horarios sin guardar. ¿Salir igual?')) return;
    s.franjasSucias = false;
    s.vista = vista;
    if (filtro) { s.filtro = filtro; s.q = ''; }
    app.querySelectorAll('.pestana').forEach(function (b) {
      b.setAttribute('aria-current', b.dataset.vista === vista ? 'page' : 'false');
    });
    var contenido = app.querySelector('#contenido');
    if (vista !== 'lista') contenido.innerHTML = '';
    if (vista !== 'semana') { var barra = app.querySelector('[data-pendientes]'); barra.hidden = true; document.body.classList.remove('con-pendientes'); }
    if (vista === 'semana') { s.semana = null; cargarSemana(s.desde || hoyLocal()); }
    else if (vista === 'lista') cargarLista();
    else if (vista === 'horarios') cargarHorarios();
    else cargarAjustes();
  }

  function pintarContadores() {
    var c = s.contadores;
    var cont = app.querySelector('[data-contadores]');
    if (!cont) return;
    cont.innerHTML =
      (c.nuevos ? '<button type="button" class="chip chip--nuevo" data-accion="filtro" data-filtro="nuevos">' + esc(t('nuevos', { n: c.nuevos, s: plural(c.nuevos) })) + '</button>' : '') +
      (c.pagos ? '<button type="button" class="chip chip--pago" data-accion="filtro" data-filtro="pagos">' + esc(t('pagos', { n: c.pagos, s: plural(c.pagos) })) + '</button>' : '');
  }

  function avisar(texto) {
    var a = app.querySelector('[data-aviso]');
    if (!a) return;
    a.textContent = texto;
    a.classList.add('is-visible');
    clearTimeout(avisar.timer);
    avisar.timer = setTimeout(function () { a.classList.remove('is-visible'); }, 4000);
  }

  /* ---------- Semana ---------- */
  function cargarSemana(fecha) {
    var contenido = app.querySelector('#contenido');
    if (!s.semana) contenido.innerHTML = '<p class="cargando">Cargando la semana…</p>';
    return api('GET', '/admin/semana?desde=' + fecha).then(function (r) {
      s.semana = r;
      s.desde = r.desde;
      s.contadores = r.contadores;
      pintarContadores();
      if (s.vista === 'semana') pintarSemana();
    }, function (e) { if (e.estado !== 401) contenido.innerHTML = '<p class="alerta">' + esc(e.message) + '</p>'; });
  }

  /** Turnos de la semana visible, con los cambios pendientes aplicados. */
  function turnosVisibles() {
    var dentro = function (fecha) { return fecha >= s.semana.desde && fecha <= sumarDias(s.semana.desde, 6); };
    var lista = s.semana.turnos.filter(function (x) { return !s.pendientes[x.id]; });
    Object.keys(s.pendientes).forEach(function (id) { if (dentro(s.pendientes[id].fecha)) lista.push(s.pendientes[id]); });
    return lista;
  }

  function ocupa(x) { return ACTIVOS.indexOf(x.estado) !== -1 || x.estado === 'REALIZADO' || x.estado === 'AUSENTE'; }
  function seSuperponen(a1, b1, a2, b2) { return a1 < b2 && a2 < b1; }

  /** ¿Hay lugar para `turno` empezando en `inicio`? (sin contar al propio turno) */
  function hayLugar(turno, inicio, turnos) {
    var dur = minutos(turno.fin) - minutos(turno.inicio);
    var a = minutos(inicio), b = a + dur;
    return !turnos.some(function (x) {
      return x.id !== turno.id && ocupa(x) && seSuperponen(a, b, minutos(x.inicio), minutos(x.fin));
    });
  }

  function etiquetaSemana(desde) {
    var hasta = sumarDias(desde, 6);
    var p = desde.split('-'), q = hasta.split('-');
    return p[1] === q[1] ? (+p[2]) + ' – ' + (+q[2]) + ' de ' + MESES[+q[1] - 1] + ' ' + q[0]
      : (+p[2]) + ' de ' + MESES[+p[1] - 1] + ' – ' + (+q[2]) + ' de ' + MESES[+q[1] - 1] + ' ' + q[0];
  }

  function pintarSemana() {
    var r = s.semana;
    var turnos = turnosVisibles();
    var dur = s.config.duracion_min;
    var columnas = r.dias.map(function (dia) {
      var delDia = turnos.filter(function (x) { return x.fecha === dia.fecha; });
      var items = delDia.map(function (x) { return { inicio: x.inicio, turno: x }; });
      dia.horarios.forEach(function (h) {
        var a = minutos(h.inicio), b = a + dur;
        var tapado = delDia.some(function (x) { return ocupa(x) && seSuperponen(a, b, minutos(x.inicio), minutos(x.fin)); });
        if (!tapado) items.push({ inicio: h.inicio, libre: h });
      });
      items.sort(function (x, y) { return x.inicio < y.inicio ? -1 : x.inicio > y.inicio ? 1 : 0; });
      var bloqueo = dia.bloqueos[0];
      var esHoy = dia.fecha === r.hoy;
      var pasado = dia.fecha < r.hoy;
      var p = dia.fecha.split('-');
      return '<section class="dia' + (esHoy ? ' dia--hoy' : '') + (pasado ? ' dia--pasado' : '') + (bloqueo ? ' dia--bloqueado' : '') + '" aria-label="' + esc(mayus(fechaLarga(dia.fecha))) + '">' +
        '<div class="dia__cab" data-fecha="' + dia.fecha + '">' +
          '<span class="dia__nombre">' + DIAS_CORTOS[diaSemana(dia.fecha)] + '</span> <span class="dia__num">' + (+p[2]) + '</span>' +
          (esHoy ? '<span class="dia__hoy">' + T.hoy + '</span>' : '') +
          (bloqueo ? '<span class="dia__bloqueo">' + T.bloqueado + (bloqueo.motivo ? ': ' + esc(bloqueo.motivo) : '') + '</span>' : '') +
        '</div>' +
        '<div class="dia__cuerpo">' +
          (items.length ? items.map(function (it) { return it.turno ? tarjeta(it.turno) : zonaLibre(dia.fecha, it.libre, pasado); }).join('')
            : '<p class="dia__vacio">' + (bloqueo ? T.bloqueado : T.sinHorarios) + '</p>') +
        '</div>' +
      '</section>';
    }).join('');

    app.querySelector('#contenido').innerHTML =
      '<div class="semana-barra">' +
        '<div class="semana-nav">' +
          '<button type="button" class="boton boton--icono" data-accion="semana" data-delta="-7" aria-label="' + T.semanaAnterior + '">' + ico('atras') + '</button>' +
          '<h2 class="semana-titulo">' + etiquetaSemana(r.desde) + '</h2>' +
          '<button type="button" class="boton boton--icono" data-accion="semana" data-delta="7" aria-label="' + T.semanaSiguiente + '">' + ico('sig') + '</button>' +
          '<button type="button" class="boton boton--borde" data-accion="hoy">' + T.hoy + '</button>' +
        '</div>' +
        '<p class="leyenda"><span class="leyenda__item leyenda__item--presencial">' + T.presencial + '</span><span class="leyenda__item leyenda__item--virtual">' + T.virtual + '</span><span class="leyenda__item leyenda__item--pago">' + T.esperandoPago + '</span></p>' +
      '</div>' +
      '<p class="ayuda-arrastre">Para mover un turno, arrastralo a un horario libre o al nombre de otro día' + (matchMedia('(pointer: coarse)').matches ? ' (mantenelo apretado para levantarlo)' : '') + '. También podés tocarlo y elegir «Mover a…».</p>' +
      '<div class="tablero">' + columnas + '</div>';
    activarArrastre();
    pintarPendientes();
    desplazarAHoy();
  }

  function desplazarAHoy() {
    var hoy = app.querySelector('.dia--hoy');
    var tablero = app.querySelector('.tablero');
    if (hoy && tablero && tablero.scrollWidth > tablero.clientWidth && !desplazarAHoy.hecho) {
      tablero.scrollLeft = hoy.offsetLeft - tablero.offsetLeft;
      desplazarAHoy.hecho = true;
    }
  }

  function tarjeta(x) {
    var activo = ACTIVOS.indexOf(x.estado) !== -1;
    var pasado = minutos(x.inicio) < Date.now() / 60000;
    var movible = activo && !pasado;
    var vence = x.estado === 'PENDIENTE_PAGO' && x.vence_en ? restante(x.vence_en) : null;
    var etiqueta = x.hora + ', ' + x.nombre + ', ' + (x.modalidad === 'VIRTUAL' ? 'virtual' : 'presencial') + ', ' + ESTADOS[x.estado] + (s.pendientes[x.id] ? ', cambio sin guardar' : '');
    return '<div class="zona zona--ocupada">' +
      '<button type="button" class="tarjeta tarjeta--' + x.modalidad.toLowerCase() +
        (x.estado === 'PENDIENTE_PAGO' ? ' tarjeta--pago' : '') + (!activo ? ' tarjeta--cerrada' : '') +
        (s.pendientes[x.id] ? ' tarjeta--movida' : '') + (movible ? ' es-movible' : '') +
        '" data-accion="detalle" data-id="' + x.id + '" aria-label="' + esc(etiqueta) + '">' +
        '<span class="tarjeta__fila"><span class="tarjeta__hora">' + x.hora + '</span>' + ico(x.modalidad === 'VIRTUAL' ? 'virtual' : 'presencial', 'tarjeta__ico') +
          (x.nuevo ? '<span class="pill pill--nuevo">' + T.nuevo + '</span>' : '') + '</span>' +
        '<span class="tarjeta__nombre">' + esc(x.nombre) + '</span>' +
        (x.estado === 'PENDIENTE_PAGO' ? '<span class="tarjeta__pago">' + T.esperandoPago + ' · ' + (vence ? t('venceEn', { t: vence }) : T.vencido) + '</span>' : '') +
        (!activo ? '<span class="tarjeta__estado">' + ESTADOS[x.estado] + '</span>' : '') +
        (s.pendientes[x.id] ? '<span class="tarjeta__cambio">' + T.sinGuardar + '</span>' : '') +
      '</button></div>';
  }

  function zonaLibre(fecha, h, pasado) {
    var modos = h.presencial && h.virtual ? '' : h.presencial ? ' · solo presencial' : ' · solo virtual';
    return '<div class="zona zona--libre' + (pasado ? ' zona--pasada' : '') + '" data-fecha="' + fecha + '" data-inicio="' + h.inicio + '">' +
      '<span class="zona__hora">' + h.hora + '</span><span class="zona__txt">' + T.libre + modos + '</span></div>';
  }

  /* ---------- Arrastrar y soltar ---------- */
  function activarArrastre() {
    sortables.forEach(function (x) { x.destroy(); });
    sortables = [];
    if (!window.Sortable) return;
    var comunes = { sort: false, animation: 150, delay: 180, delayOnTouchOnly: true, touchStartThreshold: 4, ghostClass: 'es-fantasma', chosenClass: 'es-elegida', dragClass: 'es-arrastrada', fallbackOnBody: true, forceFallback: false };
    app.querySelectorAll('.zona--ocupada').forEach(function (z) {
      if (!z.querySelector('.es-movible')) return;
      sortables.push(Sortable.create(z, Object.assign({}, comunes, {
        group: { name: 'turnos', pull: true, put: false },
        draggable: '.es-movible',
        onStart: function () { document.body.classList.add('arrastrando'); },
        onEnd: function () { document.body.classList.remove('arrastrando'); }
      })));
    });
    app.querySelectorAll('.zona--libre:not(.zona--pasada), .dia__cab').forEach(function (z) {
      sortables.push(Sortable.create(z, Object.assign({}, comunes, {
        group: { name: 'turnos', pull: false, put: true },
        draggable: '.nada',
        onAdd: function (ev) {
          var id = +ev.item.dataset.id;
          var destino = ev.to;
          // Sortable ya movió el nodo: se redibuja todo desde el estado.
          setTimeout(function () { soltar(id, destino); }, 0);
        }
      })));
    });
  }

  function buscarTurno(id) {
    return s.pendientes[id] || s.semana.turnos.filter(function (x) { return x.id === id; })[0];
  }

  function soltar(id, destino) {
    var turno = buscarTurno(id);
    if (!turno) return pintarSemana();
    if (destino.classList.contains('zona--libre')) return moverPendiente(turno, destino.dataset.inicio);
    // Soltado sobre el encabezado de un día: misma hora si está libre; si no, elegir otra.
    var fecha = destino.dataset.fecha;
    var hora = (s.pendientes[id] || turno).hora;
    var inicio = isoDesdeLocal(fecha, hora);
    if (minutos(inicio) > Date.now() / 60000 && hayLugar(turno, inicio, turnosVisibles())) return moverPendiente(turno, inicio);
    pintarSemana();
    elegirHorario(turno, fecha, 'A las ' + hora + ' ya hay otro turno (o ya pasó). Elegí otro horario para ' + fechaLarga(fecha) + '.');
  }

  function moverPendiente(turno, inicio) {
    var original = turno.antes || turno;
    if (inicio === original.inicio) {
      delete s.pendientes[turno.id];
    } else {
      var dur = minutos(original.fin) - minutos(original.inicio);
      var l = localDesdeIso(inicio);
      s.pendientes[turno.id] = Object.assign({}, original, {
        inicio: inicio, fin: new Date((minutos(inicio) + dur) * 60000).toISOString().replace('.000Z', 'Z'),
        fecha: l.fecha, hora: l.hora, cuando: cuando(l.fecha, l.hora), antes: original
      });
    }
    if (s.semana && s.vista === 'semana') pintarSemana(); // si la semana se está cargando, la pinta al llegar
    var n = Object.keys(s.pendientes).length;
    if (n) avisar(turno.nombre + ' → ' + cuando(localDesdeIso(inicio).fecha, localDesdeIso(inicio).hora) + '. Falta guardar.');
  }

  function pintarPendientes() {
    var barra = app.querySelector('[data-pendientes]');
    var n = Object.keys(s.pendientes).length;
    barra.hidden = !n;
    document.body.classList.toggle('con-pendientes', !!n);
    if (!n) return;
    barra.innerHTML =
      '<p class="pendientes__txt"><strong>' + esc(t('cambios', { n: n, s: plural(n) })) + '</strong></p>' +
      '<div class="pendientes__acciones">' +
        '<button type="button" class="boton boton--borde-claro" data-accion="descartar">' + T.descartar + '</button>' +
        '<button type="button" class="boton boton--claro" data-accion="guardar">' + T.guardar + '</button>' +
      '</div>';
  }

  function guardar(aceptarFuera) {
    var ids = Object.keys(s.pendientes);
    var boton = app.querySelector('[data-accion="guardar"]');
    if (boton) { boton.disabled = true; boton.textContent = T.guardando; }
    api('POST', '/admin/turnos/mover', {
      movimientos: ids.map(function (id) { return { id: +id, inicio: s.pendientes[id].inicio }; }),
      aceptar_fuera: !!aceptarFuera
    }).then(function (r) {
      s.pendientes = {};
      cargarSemana(s.desde);
      dialogo('Cambios guardados',
        '<p>Los turnos ya quedaron en su nuevo horario. Avisales a tus pacientes:</p>' +
        '<ul class="avisos">' + r.turnos.map(function (x) {
          return '<li><span><strong>' + esc(x.nombre) + '</strong> · ' + esc(x.cuando) + '</span>' + botonWhatsApp(x.aviso_whatsapp, 'Avisar por WhatsApp', x.nombre) + '</li>';
        }).join('') + '</ul>',
        '<button type="button" class="boton boton--borde" data-cerrar>Listo</button>');
    }, function (e) {
      pintarPendientes();
      if (e.estado === 409 && e.datos.error === 'fuera_de_disponibilidad') {
        return dialogo('Fuera de tu disponibilidad', lista(e.datos.advertencias) + '<p>Podés guardarlos igual: el sistema solo evita que se pisen dos turnos.</p>',
          '<button type="button" class="boton boton--borde" data-cerrar>Volver</button><button type="button" class="boton boton--primario" data-accion="guardar-igual">Guardar igual</button>');
      }
      if (e.estado === 409 && e.datos.conflictos) {
        return dialogo('No se pudieron guardar los cambios', lista(e.datos.conflictos) + '<p>No se guardó ningún cambio. Corregí estos y volvé a guardar.</p>',
          '<button type="button" class="boton boton--primario" data-cerrar>Entendido</button>');
      }
      dialogo('No se pudieron guardar los cambios', '<p>' + esc(e.message) + '</p>', '<button type="button" class="boton boton--primario" data-cerrar>Entendido</button>');
    });
  }

  function lista(items) {
    return '<ul class="lista-avisos">' + items.map(function (i) { return '<li>' + esc(i.mensaje) + '</li>'; }).join('') + '</ul>';
  }

  function botonWhatsApp(url, texto, nombre) {
    if (!url) return '';
    return '<a class="boton boton--wa" href="' + esc(url) + '" target="_blank" rel="noopener">' + ico('wa') + esc(texto) +
      '<span class="visually-hidden"> a ' + esc(nombre || '') + ' (se abre en una pestaña nueva)</span></a>';
  }

  /* ---------- Diálogos ---------- */
  var abierto = null;
  function dialogo(titulo, cuerpo, pie, clase) {
    cerrarDialogos();
    var d = document.createElement('dialog');
    d.className = 'dlg' + (clase ? ' ' + clase : '');
    d.setAttribute('aria-labelledby', 'dlg-titulo');
    d.innerHTML =
      '<div class="dlg__cab"><h2 class="dlg__titulo" id="dlg-titulo" tabindex="-1">' + esc(titulo) + '</h2>' +
      '<button type="button" class="boton boton--icono" data-cerrar aria-label="Cerrar">' + ico('cerrar') + '</button></div>' +
      '<div class="dlg__cuerpo">' + cuerpo + '</div>' + (pie ? '<div class="dlg__pie">' + pie + '</div>' : '');
    document.body.appendChild(d);
    var foco = document.activeElement;
    d.addEventListener('close', function () { d.remove(); if (abierto === d) abierto = null; if (foco && foco.isConnected) foco.focus(); });
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-cerrar]')) d.close();
    });
    d.addEventListener('click', manejarClick);
    d.showModal();
    d.querySelector('#dlg-titulo').focus();
    abierto = d;
    return d;
  }
  function cerrarDialogos() { if (abierto && abierto.open) abierto.close(); }

  /* ---------- Detalle ---------- */
  function abrirDetalle(id) {
    var d = dialogo('Turno', '<p class="cargando">Cargando…</p>', '', 'dlg--detalle');
    api('GET', '/admin/turnos/' + id).then(function (r) {
      if (!d.open) return;
      var x = r.turno;
      pintarDetalle(d, x);
      if (x.nuevo) api('POST', '/admin/turnos/' + id + '/visto', {}).then(function (v) {
        actualizarTurnoLocal(v.turno);
        s.contadores.nuevos = Math.max(0, s.contadores.nuevos - 1);
        pintarContadores();
      }, function () {});
    }, function (e) { d.querySelector('.dlg__cuerpo').innerHTML = '<p class="alerta">' + esc(e.message) + '</p>'; });
  }

  function dato(etiqueta, valor) { return '<div class="ficha__fila"><dt>' + etiqueta + '</dt><dd>' + valor + '</dd></div>'; }

  function pintarDetalle(d, x) {
    var p = s.pendientes[x.id];
    var activo = ACTIVOS.indexOf(x.estado) !== -1;
    var empezo = minutos(x.inicio) <= Date.now() / 60000;
    var vence = x.vence_en ? restante(x.vence_en) : null;
    var acciones = [];
    if (x.estado === 'PENDIENTE_PAGO' || (x.estado === 'VENCIDO' && x.modalidad === 'VIRTUAL' && !empezo)) {
      acciones.push('<button type="button" class="boton boton--primario" data-accion="pago" data-id="' + x.id + '">Marcar pago recibido</button>');
      acciones.push('<div class="extender"><label for="horas-extra">Extender el plazo</label><select id="horas-extra"><option value="6">6 horas más</option><option value="12" selected>12 horas más</option><option value="24">24 horas más</option></select><button type="button" class="boton boton--borde" data-accion="extender" data-id="' + x.id + '">Extender</button></div>');
    }
    if (activo && !empezo) acciones.push('<button type="button" class="boton boton--borde" data-accion="mover-a" data-id="' + x.id + '">Mover a…</button>');
    if ((x.estado === 'CONFIRMADO' || x.estado === 'AUSENTE') && empezo) acciones.push('<button type="button" class="boton boton--borde" data-accion="estado" data-estado="REALIZADO" data-id="' + x.id + '">Marcar como realizado</button>');
    if ((x.estado === 'CONFIRMADO' || x.estado === 'REALIZADO') && empezo) acciones.push('<button type="button" class="boton boton--borde" data-accion="estado" data-estado="AUSENTE" data-id="' + x.id + '">Marcar ausente</button>');
    if (activo) acciones.push('<button type="button" class="boton boton--peligro-borde" data-accion="cancelar" data-id="' + x.id + '">Cancelar turno</button>');
    var titulo = d.querySelector('#dlg-titulo');
    titulo.textContent = x.nombre;
    d.querySelector('.dlg__cuerpo').innerHTML =
      '<p class="ficha__estado"><span class="pill pill--' + x.estado.toLowerCase() + '">' + ESTADOS[x.estado] + '</span>' +
        (x.estado === 'PENDIENTE_PAGO' ? ' <span class="ficha__vence">' + (vence ? 'El plazo ' + t('venceEn', { t: vence }) + ' (' + esc(x.vence_cuando) + ')' : 'El plazo ya venció') + '</span>' : '') + '</p>' +
      (p ? '<p class="alerta alerta--info">Tiene un cambio sin guardar: pasa al <strong>' + esc(p.cuando) + '</strong>. <button type="button" class="enlace" data-accion="deshacer" data-id="' + x.id + '">Deshacer</button></p>' : '') +
      '<dl class="ficha">' +
        dato('Cuándo', esc(mayus(x.cuando))) +
        dato('Modalidad', x.modalidad === 'VIRTUAL' ? T.virtual : T.presencial) +
        dato('WhatsApp', '<a href="' + esc(x.whatsapp) + '" target="_blank" rel="noopener">+' + esc(x.telefono) + '</a>') +
        (x.email ? dato('Email', '<a href="mailto:' + esc(x.email) + '">' + esc(x.email) + '</a>') : '') +
        dato('Monto', pesos(x.monto) + (x.modalidad === 'VIRTUAL' ? (x.pagado ? ' · pagado' : ' · sin pagar') : ' · se abona en el consultorio')) +
        dato('Código', esc(x.codigo)) +
        dato('Reservado', x.origen === 'WEB' ? 'Desde la web' : 'Cargado en el panel') +
      '</dl>' +
      (acciones.length ? '<div class="acciones">' + acciones.join('') + '</div>' : '') +
      (x.pagado ? '' : '<button type="button" class="enlace enlace--peligro" data-accion="eliminar" data-id="' + x.id + '">Eliminar definitivamente (solo para pruebas o spam)</button>');
    d.dataset.turno = JSON.stringify(x);
  }

  function turnoDelDialogo() { return abierto && abierto.dataset.turno ? JSON.parse(abierto.dataset.turno) : null; }

  function actualizarTurnoLocal(x) {
    if (!s.semana) return;
    s.semana.turnos = s.semana.turnos.map(function (y) { return y.id === x.id ? x : y; });
    if (s.vista === 'semana') pintarSemana();
  }

  /** Resultado de una acción: mensaje + botón de WhatsApp opcional, en el mismo diálogo. */
  function resultado(titulo, texto, aviso, nombre) {
    var d = dialogo(titulo, '<p>' + texto + '</p>', botonWhatsApp(aviso, 'Avisar por WhatsApp', nombre) + '<button type="button" class="boton boton--borde" data-cerrar>Listo</button>');
    return d;
  }

  function accionTurno(ruta, cuerpo, alTerminar) {
    var x = turnoDelDialogo();
    api('POST', '/admin/turnos/' + x.id + '/' + ruta, cuerpo || {}).then(function (r) {
      recargar();
      alTerminar(r, x);
    }, function (e) { errorEnDialogo(e.message); });
  }

  function errorEnDialogo(mensaje) {
    if (!abierto) return avisar(mensaje);
    var a = abierto.querySelector('.dlg__error');
    if (!a) {
      a = document.createElement('p');
      a.className = 'alerta dlg__error';
      a.setAttribute('role', 'alert');
      abierto.querySelector('.dlg__cuerpo').prepend(a);
    }
    a.textContent = mensaje;
  }

  function recargar() {
    if (s.vista === 'semana') cargarSemana(s.desde); else cargarLista();
  }

  /* ---------- Elegir día y horario (mover o soltar sobre un día ocupado) ---------- */
  function elegirHorario(turno, fecha, nota) {
    var d = dialogo('Mover el turno de ' + turno.nombre,
      (nota ? '<p class="alerta alerta--info">' + esc(nota) + '</p>' : '') +
      '<div class="campo"><label for="mover-fecha">Día</label><input id="mover-fecha" type="date" value="' + fecha + '" min="' + hoyLocal() + '"></div>' +
      '<p class="campo__titulo" id="mover-libres-titulo">Horarios libres</p><div class="horas" data-libres aria-labelledby="mover-libres-titulo"></div>' +
      '<div class="campo campo--linea"><label for="mover-hora">Otro horario</label><input id="mover-hora" type="time" step="300"><button type="button" class="boton boton--borde" data-accion="mover-hora">Usar este horario</button></div>' +
      '<p class="ayuda">Un horario fuera de tu disponibilidad se puede usar: al guardar te pido confirmación.</p>',
      '');
    d.dataset.turno = JSON.stringify(turno);
    var input = d.querySelector('#mover-fecha');
    var pintar = function () { horariosLibres(input.value, turno).then(function (libres) {
      var cont = d.querySelector('[data-libres]');
      cont.innerHTML = libres.length ? libres.map(function (h) {
        return '<button type="button" class="hora" data-accion="mover-elegido" data-inicio="' + h.inicio + '">' + h.hora + '</button>';
      }).join('') : '<p class="ayuda">No hay horarios libres de tu semana tipo ese día.</p>';
    }); };
    input.addEventListener('change', pintar);
    pintar();
  }

  /** Horarios de la grilla libres en una fecha, contando los cambios pendientes. */
  function horariosLibres(fecha, turno) {
    var obtener = s.semana && fecha >= s.semana.desde && fecha <= sumarDias(s.semana.desde, 6)
      ? Promise.resolve(s.semana) : api('GET', '/admin/semana?desde=' + fecha);
    return obtener.then(function (sem) {
      var dia = sem.dias.filter(function (x) { return x.fecha === fecha; })[0];
      if (!dia) return [];
      var otros = sem.turnos.filter(function (x) { return !s.pendientes[x.id]; });
      Object.keys(s.pendientes).forEach(function (id) { otros.push(s.pendientes[id]); });
      return dia.horarios.filter(function (h) {
        return minutos(h.inicio) > Date.now() / 60000 && hayLugar(turno.antes || turno, h.inicio, otros) && (turno.modalidad === 'VIRTUAL' ? h.virtual : h.presencial);
      });
    });
  }

  /* ---------- Nuevo turno ---------- */
  function nuevoTurno() {
    var manana = sumarDias(hoyLocal(), 1);
    var d = dialogo('Nuevo turno',
      '<form class="form" novalidate>' +
        '<fieldset class="campo"><legend>Modalidad</legend><div class="segmentos">' +
          '<label><input type="radio" name="modalidad" value="PRESENCIAL" checked> ' + T.presencial + '</label>' +
          '<label><input type="radio" name="modalidad" value="VIRTUAL"> ' + T.virtual + '</label></div></fieldset>' +
        '<div class="campo"><label for="n-fecha">Día</label><input id="n-fecha" name="fecha" type="date" value="' + manana + '" min="' + hoyLocal() + '" required></div>' +
        '<p class="campo__titulo">Horarios libres</p><div class="horas" data-libres></div>' +
        '<div class="campo"><label for="n-hora">Horario</label><input id="n-hora" name="hora" type="time" step="300" required></div>' +
        '<div class="campo"><label for="n-nombre">Nombre y apellido</label><input id="n-nombre" name="nombre" autocomplete="off" required></div>' +
        '<div class="campo"><label for="n-telefono">WhatsApp</label><input id="n-telefono" name="telefono" type="tel" inputmode="tel" autocomplete="off" required><p class="ayuda">Con código de área, por ejemplo 376 4123456.</p></div>' +
        '<div class="campo"><label for="n-email">Email <span class="opcional">(opcional)</span></label><input id="n-email" name="email" type="email" autocomplete="off"></div>' +
        '<div class="campo"><label for="n-monto">Monto</label><input id="n-monto" name="monto" type="number" min="0" step="100" inputmode="numeric" value="' + s.config.precio_presencial + '"></div>' +
        '<label class="check" data-pagado hidden><input type="checkbox" name="pagado"> Ya pagó (queda confirmado)</label>' +
        '<p class="alerta" role="alert" hidden data-error></p>' +
      '</form>',
      '<button type="button" class="boton boton--borde" data-cerrar>Cancelar</button><button type="button" class="boton boton--primario" data-accion="crear">Guardar turno</button>');
    var f = d.querySelector('form');
    var refrescar = function () {
      var m = f.modalidad.value;
      d.querySelector('[data-pagado]').hidden = m !== 'VIRTUAL';
      f.monto.value = m === 'VIRTUAL' ? s.config.precio_virtual : s.config.precio_presencial;
      horariosLibres(f.fecha.value, { id: 0, modalidad: m, inicio: '2000-01-01T00:00:00Z', fin: new Date(Date.UTC(2000, 0, 1, 0, s.config.duracion_min)).toISOString() }).then(function (libres) {
        d.querySelector('[data-libres]').innerHTML = libres.length ? libres.map(function (h) {
          return '<button type="button" class="hora" data-accion="hora-nueva" data-hora="' + h.hora + '">' + h.hora + '</button>';
        }).join('') : '<p class="ayuda">No hay horarios libres de tu semana tipo ese día. Podés escribir otro horario.</p>';
      });
    };
    f.addEventListener('change', function (e) { if (e.target.name === 'modalidad' || e.target.name === 'fecha') refrescar(); });
    f.addEventListener('submit', function (e) { e.preventDefault(); crearTurno(false); });
    refrescar();
  }

  function crearTurno(aceptarFuera) {
    var f = abierto.querySelector('form');
    var error = abierto.querySelector('[data-error]');
    var faltan = ['fecha', 'hora', 'nombre', 'telefono'].filter(function (k) { return !f[k].value.trim(); });
    if (faltan.length) {
      error.textContent = 'Completá el día, el horario, el nombre y el WhatsApp.';
      error.hidden = false;
      return f[faltan[0]].focus();
    }
    var cuerpo = {
      modalidad: f.modalidad.value, inicio: isoDesdeLocal(f.fecha.value, f.hora.value), nombre: f.nombre.value,
      telefono: f.telefono.value, email: f.email.value, monto: f.monto.value === '' ? null : +f.monto.value,
      pagado: f.pagado.checked, aceptar_fuera: aceptarFuera
    };
    api('POST', '/admin/turnos', cuerpo).then(function (r) {
      cerrarDialogos();
      s.desde = r.turno.fecha;
      irA('semana');
      avisar('Turno cargado: ' + r.turno.nombre + ', ' + r.turno.cuando + '.');
    }, function (e) {
      if (e.estado === 409 && e.datos.error === 'fuera_de_disponibilidad') {
        error.innerHTML = esc(e.datos.advertencias[0].mensaje) + ' <button type="button" class="enlace" data-accion="crear-igual">Guardarlo igual</button>';
      } else if (e.datos && e.datos.conflictos) {
        error.textContent = e.datos.conflictos[0].mensaje;
      } else if (e.datos && e.datos.campos) {
        error.textContent = Object.keys(e.datos.campos).map(function (k) { return e.datos.campos[k]; }).join(' ');
      } else {
        error.textContent = e.message;
      }
      error.hidden = false;
    });
  }

  /* ---------- Lista ---------- */
  function cargarLista() {
    var contenido = app.querySelector('#contenido');
    var filtros = [['proximos', 'Próximos'], ['nuevos', 'Nuevos'], ['pagos', 'Pagos por verificar']];
    if (!contenido.querySelector('.lista-barra')) {
      contenido.innerHTML =
        '<div class="lista-barra">' +
          '<div class="buscador">' + ico('buscar') + '<label class="visually-hidden" for="buscar">Buscar por nombre</label>' +
            '<input id="buscar" type="search" placeholder="Buscar por nombre" autocomplete="off"></div>' +
          '<div class="filtros" role="group" aria-label="Mostrar">' + filtros.map(function (f) {
            return '<button type="button" class="filtro" data-accion="filtro" data-filtro="' + f[0] + '">' + f[1] + '</button>';
          }).join('') + '</div>' +
        '</div><div data-resultados><p class="cargando">Cargando…</p></div>';
      var buscar = contenido.querySelector('#buscar');
      buscar.addEventListener('input', function () {
        clearTimeout(cargarLista.timer);
        cargarLista.timer = setTimeout(function () { s.q = buscar.value.trim(); cargarLista(); }, 250);
      });
    }
    contenido.querySelector('#buscar').value = s.q;
    contenido.querySelectorAll('.filtro').forEach(function (b) { b.setAttribute('aria-pressed', String(!s.q && b.dataset.filtro === s.filtro)); });
    var ruta = s.q ? '/admin/turnos?q=' + encodeURIComponent(s.q) : '/admin/turnos?filtro=' + s.filtro;
    api('GET', ruta).then(function (r) {
      s.contadores = r.contadores;
      pintarContadores();
      pintarLista(r.turnos);
    }, function (e) { contenido.querySelector('[data-resultados]').innerHTML = '<p class="alerta">' + esc(e.message) + '</p>'; });
  }

  function pintarLista(turnos) {
    var cont = app.querySelector('[data-resultados]');
    if (!turnos.length) {
      cont.innerHTML = '<p class="vacio">' + (s.q ? 'No encontré turnos con ese nombre.' : { proximos: 'No hay turnos próximos.', nuevos: 'No hay reservas nuevas sin ver.', pagos: 'No hay pagos por verificar.' }[s.filtro]) + '</p>';
      return;
    }
    var grupos = [];
    turnos.forEach(function (x) {
      var g = grupos[grupos.length - 1];
      if (!g || g.fecha !== x.fecha) grupos.push(g = { fecha: x.fecha, items: [] });
      g.items.push(x);
    });
    cont.innerHTML = grupos.map(function (g) {
      return '<section class="grupo"><h2 class="grupo__titulo">' + mayus(fechaLarga(g.fecha)) + '</h2><ul class="filas">' + g.items.map(function (x) {
        return '<li><button type="button" class="fila fila--' + x.modalidad.toLowerCase() + '" data-accion="detalle" data-id="' + x.id + '">' +
          '<span class="fila__hora">' + x.hora + '</span>' + ico(x.modalidad === 'VIRTUAL' ? 'virtual' : 'presencial', 'fila__ico') +
          '<span class="fila__nombre">' + esc(x.nombre) + (x.nuevo ? ' <span class="pill pill--nuevo">' + T.nuevo + '</span>' : '') +
            (s.pendientes[x.id] ? ' <span class="pill pill--cambio">' + T.sinGuardar + ': ' + esc(s.pendientes[x.id].cuando) + '</span>' : '') + '</span>' +
          '<span class="pill pill--' + x.estado.toLowerCase() + '">' + ESTADOS[x.estado] + '</span>' +
        '</button></li>';
      }).join('') + '</ul></section>';
    }).join('');
  }

  /* ---------- Horarios: semana tipo y bloqueos ---------- */
  var DIAS_SEMANA = [null, 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

  function cargarHorarios() {
    var contenido = app.querySelector('#contenido');
    contenido.innerHTML = '<p class="cargando">Cargando tus horarios…</p>';
    api('GET', '/admin/disponibilidad').then(function (r) {
      s.disp = r;
      s.franjas = r.franjas.map(function (f) { return Object.assign({}, f); });
      s.franjasSucias = false;
      pintarHorarios();
    }, function (e) { contenido.innerHTML = '<p class="alerta">' + esc(e.message) + '</p>'; });
  }

  function avisoFuera(fuera, intro) {
    if (!fuera || !fuera.length) return '';
    return '<div class="alerta alerta--info" role="status"><p><strong>' + esc(intro || 'Hay turnos fuera de tu disponibilidad.') + '</strong> No se borró ni se movió ninguno: si hace falta, movelos o cancelalos desde la semana.</p>' +
      '<ul class="lista-avisos">' + fuera.map(function (x) {
        return '<li><button type="button" class="enlace" data-accion="detalle" data-id="' + x.id + '">' + esc(x.nombre) + '</button> · ' + esc(x.cuando) + ' (' + (x.modalidad === 'VIRTUAL' ? 'virtual' : 'presencial') + ')</li>';
      }).join('') + '</ul></div>';
  }

  function pintarHorarios(error) {
    var dias = [1, 2, 3, 4, 5, 6, 7].map(function (dia) {
      var filas = s.franjas.map(function (f, i) { return { f: f, i: i }; }).filter(function (x) { return x.f.dia_semana === dia; });
      return '<section class="dia-tipo" aria-labelledby="dia-tipo-' + dia + '">' +
        '<h3 class="dia-tipo__nombre" id="dia-tipo-' + dia + '">' + DIAS_SEMANA[dia] + '</h3>' +
        '<div class="dia-tipo__franjas">' + (filas.length ? filas.map(function (x) {
          var f = x.f, i = x.i, nombre = DIAS_SEMANA[dia].toLowerCase();
          return '<div class="franja' + (error && error.indice === i ? ' is-invalida' : '') + '" data-i="' + i + '">' +
            '<label class="franja__hora"><span>Desde</span><input type="time" step="300" value="' + f.desde + '" data-campo="desde"></label>' +
            '<label class="franja__hora"><span>Hasta</span><input type="time" step="300" value="' + (f.hasta === '24:00' ? '23:59' : f.hasta) + '" data-campo="hasta"></label>' +
            '<label class="check"><input type="checkbox" data-campo="acepta_presencial"' + (f.acepta_presencial ? ' checked' : '') + '> Presencial</label>' +
            '<label class="check"><input type="checkbox" data-campo="acepta_virtual"' + (f.acepta_virtual ? ' checked' : '') + '> Virtual</label>' +
            '<button type="button" class="boton boton--icono" data-accion="quitar-franja" data-i="' + i + '" aria-label="Quitar el horario de ' + f.desde + ' a ' + f.hasta + ' del ' + nombre + '">' + ico('cerrar') + '</button>' +
          '</div>';
        }).join('') : '<p class="dia-tipo__vacio">Sin atención</p>') + '</div>' +
        '<button type="button" class="enlace" data-accion="agregar-franja" data-dia="' + dia + '">+ Agregar horario<span class="visually-hidden"> el ' + DIAS_SEMANA[dia].toLowerCase() + '</span></button>' +
      '</section>';
    }).join('');
    var hoy = hoyLocal();
    app.querySelector('#contenido').innerHTML =
      '<section class="seccion" aria-labelledby="titulo-semana-tipo">' +
        '<h2 class="seccion__titulo" id="titulo-semana-tipo">Tu semana tipo</h2>' +
        '<p class="ayuda">Los horarios en los que los pacientes pueden reservar, para cada modalidad. Cambiarlos no borra ningún turno.</p>' +
        avisoFuera(s.disp.fuera, 'Estos turnos quedan fuera de tu disponibilidad actual.') +
        '<div class="semana-tipo">' + dias + '</div>' +
        '<div class="seccion__pie">' +
          (error ? '<p class="alerta" role="alert">' + esc(error.mensaje) + '</p>' : '<p class="seccion__estado" data-estado-franjas>' + (s.franjasSucias ? 'Tenés cambios sin guardar.' : '') + '</p>') +
          '<button type="button" class="boton boton--primario" data-accion="guardar-franjas">Guardar horarios</button>' +
        '</div>' +
      '</section>' +
      '<section class="seccion" aria-labelledby="titulo-bloqueos">' +
        '<h2 class="seccion__titulo" id="titulo-bloqueos">Días bloqueados</h2>' +
        '<p class="ayuda">Vacaciones, feriados o una tarde libre: en esos días no se ofrecen horarios para reservar.</p>' +
        '<form class="bloqueo-form" novalidate>' +
          '<div class="campo"><label for="b-desde">Desde</label><input id="b-desde" name="desde" type="date" min="' + hoy + '" value="' + hoy + '" required></div>' +
          '<div class="campo"><label for="b-hasta">Hasta (inclusive)</label><input id="b-hasta" name="hasta" type="date" min="' + hoy + '" value="' + hoy + '" required></div>' +
          '<label class="check bloqueo-form__horas-toggle"><input type="checkbox" name="con_horas"> Solo algunas horas de ese día</label>' +
          '<div class="bloqueo-form__horas" hidden>' +
            '<div class="campo"><label for="b-hora-desde">De</label><input id="b-hora-desde" name="hora_desde" type="time" step="300" value="14:00"></div>' +
            '<div class="campo"><label for="b-hora-hasta">A</label><input id="b-hora-hasta" name="hora_hasta" type="time" step="300" value="20:00"></div>' +
          '</div>' +
          '<div class="campo bloqueo-form__motivo"><label for="b-motivo">Motivo <span class="opcional">(opcional, solo lo ves vos)</span></label><input id="b-motivo" name="motivo" maxlength="200" placeholder="Vacaciones, feriado…"></div>' +
          '<p class="alerta" role="alert" hidden data-error-bloqueo></p>' +
          '<button type="submit" class="boton boton--primario">Bloquear</button>' +
        '</form>' +
        (s.disp.bloqueos.length ? '<ul class="bloqueos">' + s.disp.bloqueos.map(function (b) {
          return '<li class="bloqueo"><span><strong>' + esc(b.texto) + '</strong>' + (b.motivo ? ' · ' + esc(b.motivo) : '') + '</span>' +
            '<button type="button" class="boton boton--borde" data-accion="quitar-bloqueo" data-id="' + b.id + '">Quitar<span class="visually-hidden"> el bloqueo ' + esc(b.texto) + '</span></button></li>';
        }).join('') + '</ul>' : '<p class="vacio vacio--chico">No hay días bloqueados.</p>') +
      '</section>';
    var form = app.querySelector('.bloqueo-form');
    form.addEventListener('submit', function (e) { e.preventDefault(); crearBloqueo(form); });
  }

  function cambiarFranja(input) {
    var fila = input.closest('.franja');
    var f = s.franjas[+fila.dataset.i];
    var campo = input.dataset.campo;
    f[campo] = input.type === 'checkbox' ? input.checked : input.value;
    s.franjasSucias = true;
    var estado = app.querySelector('[data-estado-franjas]');
    if (estado) estado.textContent = 'Tenés cambios sin guardar.';
  }

  function guardarFranjas() {
    var boton = app.querySelector('[data-accion="guardar-franjas"]');
    boton.disabled = true;
    api('PUT', '/admin/franjas', { franjas: s.franjas }).then(function (r) {
      s.disp = r;
      s.franjas = r.franjas.map(function (f) { return Object.assign({}, f); });
      s.franjasSucias = false;
      pintarHorarios();
      avisar('Horarios guardados.');
    }, function (e) {
      boton.disabled = false;
      pintarHorarios(e.datos && e.datos.errores ? e.datos.errores[0] : { mensaje: e.message });
    });
  }

  function crearBloqueo(form) {
    var error = form.querySelector('[data-error-bloqueo]');
    var cuerpo = { desde: form.desde.value, hasta: form.hasta.value, motivo: form.motivo.value };
    if (form.con_horas.checked) { cuerpo.hasta = cuerpo.desde; cuerpo.hora_desde = form.hora_desde.value; cuerpo.hora_hasta = form.hora_hasta.value; }
    api('POST', '/admin/bloqueos', cuerpo).then(function (r) {
      s.disp = r;
      pintarHorarios();
      avisar('Bloqueo guardado: esos horarios ya no se ofrecen.');
    }, function (e) { error.textContent = e.message; error.hidden = false; });
  }

  /* ---------- Ajustes ---------- */
  var CAMPOS_AJUSTES = [
    ['Sesiones', [
      ['duracion_min', 'Duración de la sesión', 'number', 'minutos'],
      ['pausa_min', 'Pausa entre sesiones', 'number', 'minutos'],
    ]],
    ['Reservas', [
      ['anticipacion_min_h', 'Anticipación mínima para reservar', 'number', 'horas', 'Por ejemplo, con 24 nadie puede reservar para dentro de menos de un día.'],
      ['ventana_dias', 'Se puede reservar hasta', 'number', 'días hacia adelante'],
    ]],
    ['Precios', [
      ['precio_virtual', 'Sesión virtual', 'number', 'pesos', 'Es lo que se pide transferir para confirmar.'],
      ['precio_presencial', 'Sesión presencial', 'number', 'pesos', 'Solo se informa al reservar: se abona en el consultorio.'],
    ]],
    ['Cobro de las sesiones virtuales', [
      ['transf_alias', 'Alias', 'text'],
      ['transf_cvu', 'CVU', 'text', null, '22 números.'],
      ['transf_titular', 'Titular de la cuenta', 'text'],
      ['plazo_pago_h', 'Plazo para pagar', 'number', 'horas', 'El horario queda reservado este tiempo; nunca más allá del inicio de la sesión.'],
    ]],
    ['Contacto y lugar', [
      ['direccion', 'Dirección del consultorio', 'text', null, 'Se muestra al reservar una sesión presencial.'],
      ['link_videollamada', 'Enlace de la videollamada', 'url', null, 'Se manda cuando confirmás el pago de una sesión virtual.'],
      ['whatsapp', 'Tu WhatsApp', 'tel', null, 'Al que te escriben los pacientes después de reservar.'],
    ]]
  ];

  function cargarAjustes() {
    var contenido = app.querySelector('#contenido');
    contenido.innerHTML = '<p class="cargando">Cargando…</p>';
    api('GET', '/admin/configuracion').then(function (r) { pintarAjustes(r.config); }, function (e) { contenido.innerHTML = '<p class="alerta">' + esc(e.message) + '</p>'; });
  }

  function pintarAjustes(c, fuera) {
    app.querySelector('#contenido').innerHTML =
      '<form class="ajustes" novalidate>' +
        avisoFuera(fuera, 'Con estos valores, algunos turnos quedan fuera de tu disponibilidad.') +
        CAMPOS_AJUSTES.map(function (grupo) {
          return '<fieldset class="seccion"><legend class="seccion__titulo">' + grupo[0] + '</legend><div class="ajustes__campos">' + grupo[1].map(function (k) {
            var id = 'a-' + k[0];
            var ayuda = k[4] ? '<p class="ayuda" id="' + id + '-ayuda">' + k[4] + '</p>' : '';
            var valor = k[0] === 'whatsapp' && c.whatsapp ? '+' + c.whatsapp : c[k[0]];
            return '<div class="campo"><label for="' + id + '">' + k[1] + '</label>' +
              '<div class="campo__control"><input id="' + id + '" name="' + k[0] + '" type="' + k[2] + '"' + (k[2] === 'number' ? ' inputmode="numeric" min="0" step="1"' : '') +
                ' value="' + esc(valor) + '"' + (k[4] ? ' aria-describedby="' + id + '-ayuda"' : '') + '>' + (k[3] ? '<span class="campo__unidad">' + k[3] + '</span>' : '') + '</div>' +
              ayuda + '</div>';
          }).join('') + '</div></fieldset>';
        }).join('') +
        '<div class="seccion__pie"><p class="alerta" role="alert" hidden data-error-ajustes></p><button type="submit" class="boton boton--primario">Guardar ajustes</button></div>' +
      '</form>';
    var form = app.querySelector('.ajustes');
    form.addEventListener('submit', function (e) { e.preventDefault(); guardarAjustes(form); });
  }

  function guardarAjustes(form) {
    var cuerpo = {};
    CAMPOS_AJUSTES.forEach(function (g) { g[1].forEach(function (k) { cuerpo[k[0]] = k[2] === 'number' ? (form[k[0]].value === '' ? null : +form[k[0]].value) : form[k[0]].value; }); });
    form.querySelectorAll('.campo').forEach(function (c) { c.classList.remove('is-invalido'); var e = c.querySelector('.campo__error'); if (e) e.remove(); });
    var error = form.querySelector('[data-error-ajustes]');
    error.hidden = true;
    api('PUT', '/admin/configuracion', cuerpo).then(function (r) {
      s.config = r.config ? Object.assign(s.config, { duracion_min: r.config.duracion_min, precio_presencial: r.config.precio_presencial, precio_virtual: r.config.precio_virtual, plazo_pago_h: r.config.plazo_pago_h }) : s.config;
      pintarAjustes(r.config, r.fuera);
      avisar('Ajustes guardados.');
    }, function (e) {
      var campos = (e.datos && e.datos.campos) || {};
      var primero = null;
      Object.keys(campos).forEach(function (k) {
        var input = form[k];
        if (!input) return;
        var caja = input.closest('.campo');
        caja.classList.add('is-invalido');
        var p = document.createElement('p');
        p.className = 'campo__error';
        p.textContent = campos[k];
        caja.appendChild(p);
        primero = primero || input;
      });
      error.textContent = e.message;
      error.hidden = false;
      if (primero) primero.focus();
    });
  }

  /* ---------- Clics ---------- */
  var ACCIONES = {
    vista: function (el) { irA(el.dataset.vista); },
    filtro: function (el) { irA('lista', el.dataset.filtro); },
    semana: function (el) { cargarSemana(sumarDias(s.desde, +el.dataset.delta)); },
    hoy: function () { desplazarAHoy.hecho = false; cargarSemana(hoyLocal()); },
    nuevo: nuevoTurno,
    salir: function () {
      if (Object.keys(s.pendientes).length && !confirm('Tenés cambios sin guardar. ¿Salir igual?')) return;
      api('POST', '/admin/logout', {}).then(function () { s.csrf = null; s.pendientes = {}; s.semana = null; mostrarLogin(); });
    },
    detalle: function (el) { abrirDetalle(+el.dataset.id); },
    guardar: function () { guardar(false); },
    'guardar-igual': function () { cerrarDialogos(); guardar(true); },
    descartar: function () { s.pendientes = {}; pintarSemana(); avisar('Cambios descartados.'); },
    deshacer: function (el) { delete s.pendientes[+el.dataset.id]; cerrarDialogos(); pintarSemana(); },
    pago: function () {
      accionTurno('pago-recibido', null, function (r, x) {
        resultado('Pago registrado', 'El turno de <strong>' + esc(x.nombre) + '</strong> quedó confirmado. Mandale la confirmación con el enlace de la videollamada:', r.aviso_whatsapp, x.nombre);
      });
    },
    extender: function () {
      var horas = +abierto.querySelector('#horas-extra').value;
      accionTurno('extender-plazo', { horas: horas }, function (r) {
        avisar('Nuevo plazo: hasta el ' + r.turno.vence_cuando + '.');
        pintarDetalle(abierto, r.turno);
      });
    },
    estado: function (el) {
      accionTurno('estado', { estado: el.dataset.estado }, function (r) {
        avisar('Turno de ' + r.turno.nombre + ': ' + ESTADOS[r.turno.estado].toLowerCase() + '.');
        pintarDetalle(abierto, r.turno);
      });
    },
    cancelar: function () {
      var x = turnoDelDialogo();
      var d = dialogo('¿Cancelar este turno?',
        '<p>Se cancela el turno de <strong>' + esc(x.nombre) + '</strong> del ' + esc(x.cuando) + '. El horario queda libre y el turno queda en el historial.</p>' +
        (x.pagado ? '<p class="alerta alerta--info">Este turno estaba <strong>pagado</strong>: acordate de hacer la devolución a mano.</p>' : ''),
        '<button type="button" class="boton boton--borde" data-cerrar>Volver</button><button type="button" class="boton boton--peligro" data-accion="confirmar-cancelar">Sí, cancelar</button>');
      d.dataset.turno = JSON.stringify(x);
    },
    'confirmar-cancelar': function () {
      accionTurno('estado', { estado: 'CANCELADO' }, function (r, x) {
        delete s.pendientes[x.id];
        resultado('Turno cancelado', 'Avisale a <strong>' + esc(x.nombre) + '</strong>:' + (x.pagado ? ' (y acordate de la devolución)' : ''), r.aviso_whatsapp, x.nombre);
      });
    },
    eliminar: function () {
      var x = turnoDelDialogo();
      var d = dialogo('¿Eliminar definitivamente?',
        '<p>El turno de <strong>' + esc(x.nombre) + '</strong> se borra para siempre y no queda en el historial. Usalo solo para pruebas o reservas falsas; para todo lo demás, cancelá el turno.</p>',
        '<button type="button" class="boton boton--borde" data-cerrar>Volver</button><button type="button" class="boton boton--peligro" data-accion="confirmar-eliminar">Eliminar</button>');
      d.dataset.turno = JSON.stringify(x);
    },
    'confirmar-eliminar': function () {
      var x = turnoDelDialogo();
      api('DELETE', '/admin/turnos/' + x.id).then(function () {
        delete s.pendientes[x.id];
        cerrarDialogos();
        recargar();
        avisar('Turno eliminado.');
      }, function (e) { errorEnDialogo(e.message); });
    },
    'mover-a': function () { var x = turnoDelDialogo(); elegirHorario(s.pendientes[x.id] || x, (s.pendientes[x.id] || x).fecha); },
    'mover-elegido': function (el) {
      var x = turnoDelDialogo();
      cerrarDialogos();
      if (s.vista !== 'semana') irA('semana');
      moverPendiente(x, el.dataset.inicio);
    },
    'mover-hora': function () {
      var x = turnoDelDialogo();
      var fecha = abierto.querySelector('#mover-fecha').value;
      var hora = abierto.querySelector('#mover-hora').value;
      if (!fecha || !hora) return errorEnDialogo('Elegí el día y escribí el horario.');
      var inicio = isoDesdeLocal(fecha, hora);
      if (minutos(inicio) <= Date.now() / 60000) return errorEnDialogo('Ese horario ya pasó.');
      cerrarDialogos();
      if (s.vista !== 'semana') irA('semana');
      moverPendiente(x, inicio);
    },
    'agregar-franja': function (el) {
      var dia = +el.dataset.dia;
      var delDia = s.franjas.filter(function (f) { return f.dia_semana === dia; });
      var ultima = delDia[delDia.length - 1];
      s.franjas.push(ultima ? { dia_semana: dia, desde: ultima.hasta, hasta: ultima.hasta < '20:00' ? '20:00' : '23:59', acepta_presencial: true, acepta_virtual: true }
        : { dia_semana: dia, desde: '09:00', hasta: '13:00', acepta_presencial: true, acepta_virtual: true });
      s.franjasSucias = true;
      pintarHorarios();
      var filas = app.querySelectorAll('.franja[data-i="' + (s.franjas.length - 1) + '"] input');
      if (filas[0]) filas[0].focus();
    },
    'quitar-franja': function (el) { s.franjas.splice(+el.dataset.i, 1); s.franjasSucias = true; pintarHorarios(); },
    'guardar-franjas': guardarFranjas,
    'quitar-bloqueo': function (el) {
      api('DELETE', '/admin/bloqueos/' + el.dataset.id).then(function (r) { s.disp = r; pintarHorarios(); avisar('Bloqueo quitado.'); }, function (e) { avisar(e.message); });
    },
    crear: function () { crearTurno(false); },
    'crear-igual': function () { crearTurno(true); },
    'hora-nueva': function (el) { abierto.querySelector('#n-hora').value = el.dataset.hora; abierto.querySelectorAll('.hora').forEach(function (b) { b.setAttribute('aria-pressed', String(b === el)); }); }
  };

  function manejarClick(e) {
    var el = e.target.closest('[data-accion]');
    if (!el || el.disabled || !ACCIONES[el.dataset.accion]) return;
    e.stopPropagation();
    ACCIONES[el.dataset.accion](el);
  }
  app.addEventListener('click', manejarClick);
  app.addEventListener('change', function (e) {
    if (e.target.closest('.franja')) cambiarFranja(e.target);
    if (e.target.name === 'con_horas') {
      e.target.form.querySelector('.bloqueo-form__horas').hidden = !e.target.checked;
      e.target.form.querySelector('#b-hasta').closest('.campo').hidden = e.target.checked;
    }
  });
  app.addEventListener('input', function (e) { if (e.target.closest('.franja')) cambiarFranja(e.target); });

  window.addEventListener('beforeunload', function (e) {
    if (Object.keys(s.pendientes).length || s.franjasSucias) { e.preventDefault(); e.returnValue = ''; }
  });

  // Las reservas nuevas aparecen solas: se refresca la semana cada minuto si no hay nada a medio hacer.
  setInterval(function () {
    if (s.csrf && s.vista === 'semana' && !abierto && !Object.keys(s.pendientes).length && !document.body.classList.contains('arrastrando') && !document.hidden) cargarSemana(s.desde);
  }, 60000);

  /* ---------- Arranque ---------- */
  api('GET', '/admin/sesion').then(function (r) {
    if (!r.autenticada) return mostrarLogin();
    s.csrf = r.csrf;
    s.config = r.config;
    mostrarPanel();
  }, function (e) { app.innerHTML = '<p class="alerta">' + esc(e.message) + '</p>'; });
})();
