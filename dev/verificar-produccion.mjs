// Chequeo de humo del sitio publicado. SOLO LECTURA: no reserva ni modifica nada.
// Uso:  node dev/verificar-produccion.mjs https://yamilavolpepsico.com
// En local (php -S no lee .htaccess) fallan las cabeceras y la redirección a https: es esperable.
const base = (process.argv[2] || 'https://yamilavolpepsico.com').replace(/\/$/, '');
let fallas = 0;
const ok = (nombre, cumple, detalle = '') => {
  if (!cumple) fallas++;
  console.log(`${cumple ? 'OK   ' : 'FALLA'}  ${nombre}${detalle ? ' · ' + detalle : ''}`);
};
const pedir = (ruta, opciones = {}) => fetch(base + ruta, { redirect: 'manual', ...opciones });
const sinErroresPhp = (texto) => !/(Fatal error|Parse error|Warning: |Notice: |Deprecated: |Stack trace)/.test(texto);

for (const ruta of ['/', '/herramientas', '/escribime', '/privacidad']) {
  const r = await pedir(ruta);
  const texto = await r.text();
  ok(`página ${ruta}`, r.status === 200 && sinErroresPhp(texto), `HTTP ${r.status}`);
}

const inicio = await pedir('/');
ok('cabecera X-Content-Type-Options en el sitio', inicio.headers.get('x-content-type-options') === 'nosniff');
ok('cabecera X-Frame-Options en el sitio', !!inicio.headers.get('x-frame-options'));
ok('la home carga la reserva', (await inicio.text()).includes('/js/reserva.js'));

const salud = await pedir('/api/salud');
const s = await salud.json().catch(() => ({}));
ok('API y base de datos', salud.status === 200 && s.ok === true, JSON.stringify(s));

const reserva = await pedir('/api/reserva');
const c = await reserva.json().catch(() => ({}));
ok('configuración pública', reserva.status === 200, `HTTP ${reserva.status}`);
ok('hay horarios cargados (Horarios en el panel)', Array.isArray(c.modalidades) && c.modalidades.length > 0, JSON.stringify(c.modalidades));
ok('WhatsApp de la profesional cargado (Ajustes)', !!c.whatsapp);

for (const ruta of ['/app/bootstrap.php', '/config.php', '/app/', '/.htaccess', '/index.php', '/admin/.htaccess', '/instalacion.sql']) {
  const r = await pedir(ruta);
  ok(`no se puede abrir ${ruta}`, r.status !== 200, `HTTP ${r.status}`);
}

const admin = await pedir('/admin/');
const htmlAdmin = await admin.text();
ok('panel /admin responde', admin.status === 200, `HTTP ${admin.status}`);
ok('panel no indexable (cabecera)', (admin.headers.get('x-robots-tag') || '').includes('noindex'), admin.headers.get('x-robots-tag') || 'sin cabecera');
ok('panel no indexable (meta)', htmlAdmin.includes('noindex'));
ok('panel con Content-Security-Policy', !!admin.headers.get('content-security-policy'));
ok('panel sin caché', (admin.headers.get('cache-control') || '').includes('no-store'));
const semana = await pedir('/api/admin/semana');
ok('la API del panel pide sesión', semana.status === 401, `HTTP ${semana.status}`);

const robots = await (await pedir('/robots.txt')).text();
ok('robots.txt excluye /admin', robots.includes('Disallow: /admin'));

if (base.startsWith('https://')) {
  const http = await fetch(base.replace('https://', 'http://') + '/', { redirect: 'manual' }).catch(() => null);
  ok('http redirige a https', !!http && [301, 302, 307, 308].includes(http.status) && (http.headers.get('location') || '').startsWith('https://'), http ? `HTTP ${http.status}` : 'sin respuesta');
}

console.log(fallas ? `\n${fallas} chequeo(s) con FALLA.` : '\nTodo OK.');
process.exit(fallas ? 1 : 0);
