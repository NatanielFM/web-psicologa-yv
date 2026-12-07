/* Repisa de libros de /herramientas.
   Basado en el código del embed original. Para editar los libros, cambiá la lista LIBROS.
   titulo / autor / descripcion: textos de la ventana
   enlace + textoBoton (opcional): botón que abre el recurso en otra pestaña
   lomo: imagen del lomo · fondo: color detrás del lomo · alto / ancho: tamaño del lomo en px (misma proporción que la imagen) */
(function () {
  'use strict';

  var LIBROS = [
    {
      titulo: 'La palabra mágica: una vida escrita', autor: 'Isabel Allende',
      descripcion: 'Me interesa cómo presenta la escritura como un proceso de revisión y transformación: mientras escribimos, las ideas pueden cambiar, aparecen nuevas preguntas y se hace visible un camino interno. Resuena con algo que también hacemos en terapia: poner en palabras lo vivido, reflexionar y encontrar nuevas maneras de comprender nuestra historia.',
      lomo: '/assets/img/libros/lomo-1-la-palabra-magica.png', fondo: '#f0e7da', alto: 330, ancho: 52
    },
    {
      titulo: 'Recurso 1', autor: 'Lic. Yamila Volpe',
      descripcion: 'Accede a este recurso haciendo clic en el botón.',
      enlace: 'https://drive.google.com/file/d/1PyIf3JM79Ks2yjwbOsgCBDcmq9ETrBtU/view?usp=sharing', textoBoton: 'Ver recurso',
      lomo: '/assets/img/libros/lomo-2-recurso-1.png', fondo: '#e9a9f0', alto: 330, ancho: 52
    },
    {
      titulo: 'Recurso 2', autor: 'Lic. Yamila Volpe',
      descripcion: 'Accede a este recurso haciendo clic en el botón.',
      enlace: 'https://drive.google.com/file/d/1n8wXmquqOAwY4gdGegXlwtjhI4Qom08V/view?usp=sharing', textoBoton: 'Ver recurso',
      lomo: '/assets/img/libros/lomo-3-recurso-2.png', fondo: '#2f5fd6', alto: 330, ancho: 52
    },
    {
      titulo: 'Antes de que se enfríe el café', autor: 'Toshikazu Kawaguchi',
      descripcion: 'A través de encuentros con el pasado, invita a pensar en las conversaciones pendientes, las decisiones y aquello que podemos aceptar aunque no podamos cambiarlo.',
      lomo: '/assets/img/libros/lomo-4-antes-de-que-se-enfrie.png', fondo: '#e2501a', alto: 360, ancho: 48
    },
    {
      titulo: 'Las cosas por limpiar', autor: 'Molly Smith Metzler',
      descripcion: 'La recomiendo por su retrato de una mujer que intenta construir una vida nueva para ella y su hija después de una relación abusiva. Invita a pensar en la autonomía, las redes de apoyo y las barreras que pueden aparecer al pedir ayuda. Es una historia intensa que aborda violencia de pareja.',
      lomo: '/assets/img/libros/lomo-5-las-cosas-por-limpiar.png', fondo: '#e6e6e3', alto: 470, ancho: 52
    },
    {
      titulo: 'Días sin ti', autor: 'Elvira Sastre',
      descripcion: 'Una novela sobre el amor, la memoria y la pérdida, narrada a través del vínculo entre una abuela y su nieto.',
      lomo: '/assets/img/libros/lomo-6-dias-sin-ti.png', fondo: '#5b4a42', alto: 400, ancho: 52
    },
    {
      titulo: 'Romper el círculo', autor: 'Colleen Hoover',
      // Texto igual al original (parece un texto de ejemplo que quedó sin reemplazar).
      descripcion: 'Séptimo libro de ejemplo, con letras en negrita.',
      lomo: '/assets/img/libros/lomo-7-romper-el-circulo.png', fondo: '#f26b2b', alto: 470, ancho: 52
    },
    {
      titulo: 'Hábitos atómicos', autor: 'James Clear',
      descripcion: 'Propone pensar cómo las pequeñas acciones cotidianas, sostenidas en el tiempo, pueden acompañar cambios más amplios. Lo recomiendo como una lectura práctica para revisar rutinas y pensar pasos posibles, sin exigir transformaciones de un día para otro.',
      lomo: '/assets/img/libros/lomo-8-habitos-atomicos.png', fondo: '#1c2aa6', alto: 300, ancho: 52
    }
  ];

  var MAX_MOVIL = 4; // máximo de libros por repisa en celular
  var HUECO = 3;     // separación entre lomos (igual al gap del CSS)

  var cont = document.getElementById('repisa-libros');
  if (!cont) return;

  // ---------- Ventana (contenida dentro de la repisa, como en el original) ----------
  var fondo = document.createElement('div');
  fondo.className = 'repisa__fondo';
  fondo.innerHTML =
    '<div class="repisa__modal" role="dialog" aria-modal="true" aria-labelledby="repisa-titulo">' +
      '<button class="repisa__cerrar" type="button" aria-label="Cerrar">&times;</button>' +
      '<h2 id="repisa-titulo"></h2><p class="repisa__autor"></p><p class="repisa__desc"></p>' +
      '<a class="repisa__enlace" target="_blank" rel="noopener noreferrer" hidden></a>' +
    '</div>';
  var tit = fondo.querySelector('h2');
  var aut = fondo.querySelector('.repisa__autor');
  var des = fondo.querySelector('.repisa__desc');
  var enl = fondo.querySelector('.repisa__enlace');
  var ultimo = null;

  function abrir(libro, boton) {
    ultimo = boton;
    tit.textContent = libro.titulo;
    aut.textContent = libro.autor || '';
    aut.hidden = !libro.autor;
    des.textContent = libro.descripcion || '';
    if (libro.enlace) {
      enl.href = libro.enlace;
      enl.textContent = libro.textoBoton || 'Ver recurso';
      enl.hidden = false;
    } else {
      enl.removeAttribute('href');
      enl.hidden = true;
    }
    fondo.classList.add('is-open');
    fondo.querySelector('.repisa__cerrar').focus();
  }
  function cerrar() {
    fondo.classList.remove('is-open');
    if (ultimo) ultimo.focus();
  }
  fondo.addEventListener('click', function (e) {
    if (e.target === fondo || e.target.classList.contains('repisa__cerrar')) cerrar();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && fondo.classList.contains('is-open')) cerrar();
  });

  function crearLomo(libro, k) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'repisa__libro';
    b.setAttribute('aria-label', 'Ver libro: ' + libro.titulo);
    b.style.height = Math.round(libro.alto * k) + 'px';
    b.style.width = Math.round(libro.ancho * k) + 'px';
    b.style.backgroundColor = libro.fondo;
    b.style.backgroundImage = 'url("' + libro.lomo + '")';
    b.addEventListener('click', function () { abrir(libro, b); });
    return b;
  }

  function nuevaFila() {
    var fila = document.createElement('div');
    fila.className = 'repisa__fila';
    var estante = document.createElement('div');
    estante.className = 'repisa__estante';
    var tabla = document.createElement('div');
    tabla.className = 'repisa__tabla';
    fila.appendChild(estante);
    fila.appendChild(tabla);
    cont.appendChild(fila);
    return estante;
  }

  // Arma los estantes según el ancho disponible (en celular, máximo 4 libros por estante).
  function dibujar() {
    var cs = getComputedStyle(cont);
    var esc = parseFloat(cs.getPropertyValue('--esc')) || 0.625;
    var disponible = cont.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2 * 100 * esc;
    var movil = cont.clientWidth <= 640;
    var k = movil ? 0.8 : 1;
    var maxFila = movil ? MAX_MOVIL : Infinity;

    cont.querySelectorAll('.repisa__fila').forEach(function (f) { f.remove(); });
    var estante = null;
    var usado = 0;
    LIBROS.forEach(function (libro) {
      var w = Math.round(libro.ancho * k);
      var lleno = estante && estante.children.length > 0 && (estante.children.length >= maxFila || usado + w > disponible);
      if (!estante || lleno) { estante = nuevaFila(); usado = 0; }
      estante.appendChild(crearLomo(libro, k));
      usado += w + HUECO;
    });
    cont.insertBefore(fondo, cont.firstChild); // primero en el DOM, así la última fila sigue siendo :last-child
  }

  dibujar();
  var anchoAnterior = cont.clientWidth;
  var temporizador;
  window.addEventListener('resize', function () {
    clearTimeout(temporizador);
    temporizador = setTimeout(function () {
      if (cont.clientWidth !== anchoAnterior) {
        anchoAnterior = cont.clientWidth;
        dibujar();
      }
    }, 150);
  });
})();
