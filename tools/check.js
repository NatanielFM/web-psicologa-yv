// Functional checks of the clone (never touches the original site).
const assert = require('assert');
const { launch, settle } = require('./lib');
const BASE = process.argv[2] || 'http://127.0.0.1:8080';
const results = [];
const ok = (name, cond, info = '') => { results.push([cond ? 'OK  ' : 'FAIL', name, info]); };

(async () => {
  const browser = await launch();

  // 1) Every page/width: no console errors, no failed/404 requests, no foreign hosts.
  for (const w of [1440, 390]) {
    for (const p of ['/', '/herramientas', '/escribime']) {
      const page = await browser.newPage({ viewport: { width: w, height: 900 } });
      const errors = []; const bad = []; const foreign = [];
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('requestfailed', (r) => bad.push(r.url()));
      page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
      page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) foreign.push(r.url()); });
      await page.goto(BASE + p, { waitUntil: 'networkidle' });
      await settle(page);
      ok(`${p} @${w} sin errores de consola`, errors.length === 0, errors.join(' | '));
      ok(`${p} @${w} sin recursos fallidos / 404`, bad.length === 0, bad.join(' | '));
      ok(`${p} @${w} sin pedidos a otros dominios`, foreign.length === 0, foreign.join(' | '));
      await page.close();
    }
  }

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const sent = [];
  page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.method() + ' ' + r.url()); });

  // 2) Desktop navigation and anchors (smooth scroll lands on the section).
  for (const [label, url, target] of [['Sobre mí', '/#sobre-mi', '#sobre-mi'], ['Cómo trabajo', '/#como-trabajo', '#como-trabajo']]) {
    await page.goto(BASE + '/herramientas', { waitUntil: 'networkidle' });
    await page.locator('.nav a', { hasText: label }).click();
    await page.waitForURL(BASE + url);
    await page.waitForTimeout(1500);
    const top = await page.evaluate((t) => Math.round(document.querySelector(t).getBoundingClientRect().top), target);
    ok(`nav "${label}" desde /herramientas → ${url} y scroll a la sección`, Math.abs(top) <= 2, `top=${top}`);
  }
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.locator('.btn-header').click();
  await page.waitForTimeout(1500);
  ok('botón "Agendar sesión" del header → #agendar', page.url().endsWith('/#agendar') && Math.abs(await page.evaluate(() => Math.round(document.querySelector('#agendar').getBoundingClientRect().top))) <= 2);
  for (const [label, url] of [['Herramientas', '/herramientas'], ['Escríbime', '/escribime'], ['Inicio', '/']]) {
    await page.locator('.nav a', { hasText: label }).click();
    await page.waitForLoadState('networkidle');
    ok(`nav "${label}" → ${url}`, new URL(page.url()).pathname.replace(/\/$/, '') === url.replace(/\/$/, ''), page.url());
    const current = await page.locator('.nav a[aria-current="page"]').innerText();
    ok(`link activo en ${url} = "${label}"`, current === label, current);
  }

  // 3) Booking buttons: look like buttons, have data-booking, do nothing.
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  for (const kind of ['presencial', 'virtual']) {
    await page.locator(`.acc__item--${kind} summary`).click();
    const btn = page.locator(`[data-booking="${kind}"]`);
    const before = page.url();
    await btn.click();
    await page.waitForTimeout(500);
    ok(`botón "Agendar sesión ${kind}" sin acción`, page.url() === before && (await btn.evaluate((b) => b.tagName === 'BUTTON' && b.type === 'button' && !b.disabled)));
  }
  ok('acordeones exclusivos (solo uno abierto)', (await page.locator('details[open]').count()) === 1);
  ok('sin rastros de Google Calendar en la home', !(await page.content()).includes('calendar.google'));

  // 4) Slideshow: autoplay, arrows, dots.
  const active = () => page.evaluate(() => [...document.querySelectorAll('.slideshow__dot')].findIndex((d) => d.getAttribute('aria-current') === 'true'));
  const a0 = await active();
  await page.waitForTimeout(4600);
  ok('carrusel avanza solo cada 4 s', (await active()) === (a0 + 1) % 4, `${a0}→${await active()}`);
  await page.locator('.slideshow__nav--prev').click(); await page.waitForTimeout(800);
  ok('flecha anterior', (await active()) === a0);
  await page.locator('.slideshow__dot').nth(3).click(); await page.waitForTimeout(800);
  ok('punto 4 lleva al testimonio 4', (await active()) === 3);

  // 5) Lightbox: opens with full-res photo, closes with Esc and with the button.
  const foto = page.locator('.sobre__foto--2021 .img');
  await foto.scrollIntoViewIfNeeded(); await page.waitForTimeout(1000);
  await foto.click({ force: true });
  const abierto = await page.locator('.lightbox:not([hidden]) .lightbox__img[src*="foto-2021.png"]').waitFor({ timeout: 3000 }).then(() => true, () => false);
  ok('lightbox abre la foto en alta resolución', abierto);
  await page.keyboard.press('Escape');
  ok('lightbox cierra con Esc', await page.locator('.lightbox').isHidden());
  await page.locator('.sobre__foto--2024 .img').click({ force: true });
  await page.locator('.lightbox__close').click();
  ok('lightbox cierra con el botón', await page.locator('.lightbox').isHidden());

  // 6) External links: exact hrefs and targets.
  const links = await page.evaluate(() => [...document.querySelectorAll('footer a')].map((a) => [a.href, a.target]));
  const expected = [
    ['mailto:yamilamicaelavolpe@gmail.com', ''],
    ['https://www.instagram.com/yamilavolpe.psico/', '_blank'],
    ['https://www.linkedin.com/in/yamilavolpe', '_blank'],
    ['https://api.whatsapp.com/send?phone=543764882213&text=Hola!%20Quiero%20agendar%20una%20sesi%C3%B3n%20%2F%20consultar%20por%20tus%20servicios.%20%C2%BFMe%20indicas%20c%C3%B3mo%20podemos%20coordinar%3F', '_blank'],
  ];
  ok('links del footer idénticos al original (mail, Instagram, LinkedIn, WhatsApp con mensaje)', JSON.stringify(links) === JSON.stringify(expected), JSON.stringify(links));

  // 7) Repisa: 8 books, modal opens/closes; Drive links only on "Recurso" books.
  await page.goto(BASE + '/herramientas', { waitUntil: 'networkidle' });
  ok('repisa con 8 libros', (await page.locator('.repisa__libro').count()) === 8);
  await page.locator('.repisa__libro').nth(1).click();
  await page.waitForTimeout(500);
  const titulo = await page.locator('.repisa__fondo.is-open h2').textContent();
  ok('modal "Recurso 1" con botón a Drive', titulo === 'Recurso 1' && (await page.locator('.repisa__enlace').getAttribute('href')).includes('drive.google.com'), titulo);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  ok('modal cierra con Esc', !(await page.locator('.repisa__fondo').evaluate((e) => e.classList.contains('is-open'))));
  await page.locator('.repisa__libro').nth(0).click();
  ok('libro sin enlace no muestra botón', await page.locator('.repisa__enlace').isHidden());

  // 8) Form: required validation, no request sent.
  await page.goto(BASE + '/escribime', { waitUntil: 'networkidle' });
  await page.locator('form button[type=submit]').click();
  ok('form vacío muestra 3 errores "Este campo es requerido"', (await page.locator('.form__error', { hasText: 'Este campo es requerido' }).count()) === 3);
  await page.fill('#nombre', 'Prueba'); await page.fill('#correo', 'prueba@example.com'); await page.fill('#mensaje', 'Hola');
  ok('los errores se limpian al completar', (await page.locator('.form__error').count()) === 0);
  await page.locator('form button[type=submit]').click(); await page.waitForTimeout(500);
  ok('el formulario no envía nada (sin backend, TODO)', sent.length === 0 && new URL(page.url()).pathname.startsWith('/escribime'), sent.join(' | '));

  // 9) Mobile menu: opens, locks scroll, link closes it and scrolls to the section.
  const m = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await m.goto(BASE + '/', { waitUntil: 'networkidle' });
  await m.locator('.burger').click(); await m.waitForTimeout(700);
  ok('menú mobile abre', await m.locator('.site-header__menu .nav').isVisible() && (await m.locator('.burger').getAttribute('aria-expanded')) === 'true');
  ok('menú mobile bloquea el scroll', (await m.evaluate(() => getComputedStyle(document.body).overflow)) === 'hidden');
  await m.locator('.nav a', { hasText: 'Sobre mí' }).click(); await m.waitForTimeout(1500);
  ok('link del menú mobile cierra el menú y va a #sobre-mi', !(await m.locator('.site-header').evaluate((h) => h.classList.contains('is-menu-open'))) && m.url().endsWith('#sobre-mi'));
  await m.locator('.burger').click(); await m.waitForTimeout(500);
  await m.locator('.burger').click(); await m.waitForTimeout(800);
  ok('hamburguesa cierra el menú', (await m.locator('.burger').getAttribute('aria-expanded')) === 'false');

  await browser.close();
  for (const r of results) console.log(r.join('  '));
  const failed = results.filter((r) => r[0] !== 'OK  ').length;
  console.log(`\n${results.length - failed}/${results.length} OK`);
  assert.strictEqual(failed, 0, `${failed} checks fallaron`);
})();
