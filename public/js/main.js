/* Yamila Volpe — comportamiento del sitio (vanilla JS, sin dependencias). */
(function () {
  'use strict';

  /* ---------- Menú mobile ---------- */
  var header = document.querySelector('.site-header');
  var burger = header && header.querySelector('.burger');
  if (burger) {
    var setMenu = function (open) {
      header.classList.toggle('is-menu-open', open);
      document.body.classList.toggle('no-scroll', open);
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    };
    burger.addEventListener('click', function () {
      setMenu(!header.classList.contains('is-menu-open'));
    });
    header.querySelectorAll('.site-header__menu a').forEach(function (a) {
      a.addEventListener('click', function () { setMenu(false); });
    });
    window.matchMedia('(min-width: 921px)').addEventListener('change', function (e) {
      if (e.matches) setMenu(false);
    });
  }

  /* ---------- Animación de entrada al hacer scroll ---------- */
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ---------- Carrusel de testimonios: autoplay cada 4 s, en loop ---------- */
  var show = document.querySelector('.slideshow');
  if (show) {
    var slides = show.querySelectorAll('.slideshow__slide');
    var dots = show.querySelectorAll('.slideshow__dot');
    var current = 0;
    var busy = false;
    var interval = Number(show.dataset.interval) || 4000;
    var timer;

    var go = function (next, dir) {
      if (busy || next === current) return;
      busy = true;
      var from = slides[current];
      var to = slides[next];
      to.hidden = false;
      to.style.translate = dir > 0 ? '100% 0' : '-100% 0';
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          from.classList.add('is-leaving');
          to.classList.add('is-entering');
          from.style.translate = dir > 0 ? '-100% 0' : '100% 0';
          to.style.translate = '0 0';
        });
      });
      setTimeout(function () {
        from.hidden = true;
        from.classList.remove('is-leaving');
        to.classList.remove('is-entering');
        from.style.translate = '';
        to.style.translate = '';
        busy = false;
      }, 650);
      dots[current].removeAttribute('aria-current');
      dots[next].setAttribute('aria-current', 'true');
      current = next;
    };
    var step = function (dir) { go((current + dir + slides.length) % slides.length, dir); };
    var restart = function () {
      clearInterval(timer);
      timer = setInterval(function () { step(1); }, interval);
    };

    show.querySelector('.slideshow__nav--next').addEventListener('click', function () { step(1); restart(); });
    show.querySelector('.slideshow__nav--prev').addEventListener('click', function () { step(-1); restart(); });
    dots.forEach(function (dot, i) {
      dot.addEventListener('click', function () { go(i, i > current ? 1 : -1); restart(); });
    });
    restart();
  }

  /* ---------- Lightbox de fotos ---------- */
  var lightbox = document.querySelector('.lightbox');
  if (lightbox) {
    var big = document.createElement('img');
    big.className = 'lightbox__img';
    big.alt = '';
    lightbox.appendChild(big);
    var lastFocus = null;
    var close = function () {
      lightbox.hidden = true;
      document.body.classList.remove('no-scroll');
      if (lastFocus) lastFocus.focus();
    };
    document.querySelectorAll('.img--lightbox').forEach(function (box) {
      box.setAttribute('role', 'button');
      box.setAttribute('tabindex', '0');
      box.setAttribute('aria-label', 'Ampliar foto');
      var open = function () {
        lastFocus = box;
        big.src = box.querySelector('img').src;
        lightbox.hidden = false;
        document.body.classList.add('no-scroll');
        lightbox.querySelector('.lightbox__close').focus();
      };
      box.addEventListener('click', open);
      box.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
      });
    });
    lightbox.addEventListener('click', function (e) {
      if (e.target !== big) close();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !lightbox.hidden) close();
    });
  }

  /* ---------- Botón flotante "Consultas" (todas las páginas) ----------
     Patrón disclosure: el foco queda en el botón, Tab entra al panel,
     Escape lo cierra y devuelve el foco; clic afuera o salir con Tab también lo cierran. */
  var WA_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.4054 3.4875C18.1607 1.2375 15.1714 0 11.9946 0C5.4375 0 0.101786 5.33571 0.101786 11.8929C0.101786 13.9875 0.648214 16.0339 1.6875 17.8393L0 24L6.30536 22.3446C8.04107 23.2929 9.99643 23.7911 11.9893 23.7911H11.9946C18.5464 23.7911 24 18.4554 24 11.8982C24 8.72143 22.65 5.7375 20.4054 3.4875ZM11.9946 21.7875C10.2161 21.7875 8.475 21.3107 6.95893 20.4107L6.6 20.1964L2.86071 21.1768L3.85714 17.5286L3.62143 17.1536C2.63036 15.5786 2.11071 13.7625 2.11071 11.8929C2.11071 6.44464 6.54643 2.00893 12 2.00893C14.6411 2.00893 17.1214 3.0375 18.9857 4.90714C20.85 6.77679 21.9964 9.25714 21.9911 11.8982C21.9911 17.3518 17.4429 21.7875 11.9946 21.7875ZM17.4161 14.3839C17.1214 14.2339 15.6589 13.5161 15.3857 13.4196C15.1125 13.3179 14.9143 13.2696 14.7161 13.5696C14.5179 13.8696 13.95 14.5339 13.7732 14.7375C13.6018 14.9357 13.425 14.9625 13.1304 14.8125C11.3839 13.9393 10.2375 13.2536 9.08571 11.2768C8.78036 10.7518 9.39107 10.7893 9.95893 9.65357C10.0554 9.45536 10.0071 9.28393 9.93214 9.13393C9.85714 8.98393 9.2625 7.52143 9.01607 6.92679C8.775 6.34821 8.52857 6.42857 8.34643 6.41786C8.175 6.40714 7.97679 6.40714 7.77857 6.40714C7.58036 6.40714 7.25893 6.48214 6.98571 6.77679C6.7125 7.07679 5.94643 7.79464 5.94643 9.25714C5.94643 10.7196 7.0125 12.1339 7.15714 12.3321C7.30714 12.5304 9.25179 15.5304 12.2357 16.8214C14.1214 17.6357 14.8607 17.7054 15.8036 17.5661C16.3768 17.4804 17.5607 16.8482 17.8071 16.1518C18.0536 15.4554 18.0536 14.8607 17.9786 14.7375C17.9089 14.6036 17.7107 14.5286 17.4161 14.3839Z"/></svg>';
  var STROKE = ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  var consultas = document.createElement('div');
  consultas.className = 'consultas';
  consultas.innerHTML =
    '<button class="consultas__btn" type="button" aria-expanded="false" aria-controls="consultas-panel" aria-label="Consultas">' +
      '<svg class="consultas__ico consultas__ico--chat"' + STROKE + '><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.2 9.2 0 0 1-3.6-.7L3 21l1.6-4.3A8 8 0 0 1 3 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5Z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01" stroke-width="2.4"/></svg>' +
      '<svg class="consultas__ico consultas__ico--cerrar"' + STROKE + '><path d="M6 6l12 12M18 6 6 18"/></svg>' +
      '<span class="consultas__txt" aria-hidden="true">Consultas</span>' +
    '</button>' +
    '<div class="consultas__panel" id="consultas-panel">' +
      '<ul class="consultas__lista">' +
        '<li><a class="consultas__op" href="https://api.whatsapp.com/send?phone=543764882213&amp;text=Hola%20Yamila%2C%20quer%C3%ADa%20hacerte%20una%20consulta." target="_blank" rel="noopener"><span class="consultas__op-ico">' + WA_ICON + '</span><span>Escribime por WhatsApp<span class="visually-hidden"> (se abre en una pestaña nueva)</span></span></a></li>' +
        '<li><a class="consultas__op" href="/escribime"><span class="consultas__op-ico"><svg' + STROKE + '><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg></span><span>Enviar un mensaje</span></a></li>' +
        '<li><a class="consultas__op" href="mailto:yamilamicaelavolpe@gmail.com"><span class="consultas__op-ico"><svg' + STROKE + '><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/></svg></span><span>Email<small class="consultas__op-sub">yamilamicaelavolpe@gmail.com</small></span></a></li>' +
      '</ul>' +
    '</div>';
  document.body.appendChild(consultas);

  var cBtn = consultas.querySelector('.consultas__btn');
  var setConsultas = function (open, returnFocus) {
    consultas.classList.toggle('is-open', open);
    cBtn.setAttribute('aria-expanded', String(open));
    if (!open && returnFocus) cBtn.focus();
  };
  cBtn.addEventListener('click', function () { setConsultas(!consultas.classList.contains('is-open')); });
  consultas.querySelectorAll('.consultas__op').forEach(function (a) {
    a.addEventListener('click', function () { setConsultas(false); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && consultas.classList.contains('is-open')) setConsultas(false, true);
  });
  document.addEventListener('pointerdown', function (e) {
    if (!consultas.contains(e.target)) setConsultas(false);
  });
  consultas.addEventListener('focusout', function (e) {
    if (e.relatedTarget && !consultas.contains(e.relatedTarget)) setConsultas(false);
  });

  // En pantallas chicas se corre mientras los botones de contacto del hero están a la vista (CSS)
  var heroCta = document.querySelector('.hero__cta');
  if (heroCta && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      consultas.classList.toggle('is-tucked', entries[0].isIntersecting);
    }).observe(heroCta);
  }

  /* ---------- Formulario de contacto ---------- */
  var form = document.querySelector('form.form');
  if (form) {
    var REQUIRED_MSG = 'Este campo es requerido';
    var fieldError = function (input) {
      if (input.validity.valueMissing) return REQUIRED_MSG;
      if (input.validity.typeMismatch) return 'Por favor ingresa una dirección de correo válida'; // texto del original
      return '';
    };
    var paint = function (input) {
      var msg = fieldError(input);
      var holder = input.parentNode;
      var el = holder.querySelector('.form__error');
      input.classList.toggle('is-invalid', Boolean(msg));
      input.setAttribute('aria-invalid', String(Boolean(msg)));
      if (msg && !el) {
        el = document.createElement('span');
        el.className = 'form__error';
        el.id = input.id + '-error';
        input.setAttribute('aria-describedby', el.id);
        holder.appendChild(el);
      }
      if (el) {
        if (msg) el.textContent = msg; else el.remove();
      }
      return !msg;
    };
    var inputs = form.querySelectorAll('.form__input');
    inputs.forEach(function (input) {
      input.addEventListener('input', function () {
        if (input.classList.contains('is-invalid')) paint(input);
      });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = true;
      inputs.forEach(function (input) { ok = paint(input) && ok; });
      if (!ok) {
        form.querySelector('.is-invalid').focus();
        return;
      }
      // TODO: enviar el formulario a un backend propio (antes lo procesaba Hostinger).
    });
  }
})();
