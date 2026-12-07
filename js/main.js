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
