// v0.1 parte 2: pruebas de los botones de contacto del hero y del botón flotante "Consultas".
// Usage: node tools/v01-contacto.js [base=http://127.0.0.1:8080]
// Capturas: reference/v0.1/contacto/despues/consultas-<page>-<w>.png (panel abierto) y fin-<page>-<w>.png (final de página)
const path = require('path');
const { launch, settle } = require('./lib');

const BASE = process.argv[2] || 'http://127.0.0.1:8080';
const OUT = path.join(__dirname, '..', 'reference', 'v0.1', 'contacto', 'despues');
const PAGES = { home: '/', herramientas: '/herramientas', escribime: '/escribime' };
const WIDTHS = [1440, 768, 390, 360];
const WA = 'https://api.whatsapp.com/send?phone=543764882213&text=Hola%20Yamila%2C%20quer%C3%ADa%20hacerte%20una%20consulta.';

let fails = 0;
const check = (ok, msg) => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); };
const overlap = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

(async () => {
  const browser = await launch();
  for (const w of WIDTHS) {
    const mobile = w <= 920;
    const ctx = await browser.newContext({ viewport: { width: w, height: mobile ? 800 : 900 }, hasTouch: mobile });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
    // No seguir enlaces externos: solo interesa que estén bien armados
    await ctx.route(/whatsapp\.com/, (r) => r.abort());

    for (const [name, p] of Object.entries(PAGES)) {
      const tag = `${w} ${name}:`;
      await page.goto(BASE + p, { waitUntil: 'domcontentloaded' });
      await page.addStyleTag({ content: 'html{scrollbar-width:none}' });
      await settle(page);
      const fab = page.locator('.consultas');
      const btn = fab.locator('.consultas__btn');
      const panel = fab.locator('.consultas__panel');
      const isOpen = () => btn.getAttribute('aria-expanded').then((v) => v === 'true');

      check(await page.locator('.consultas').count() === 1, `${tag} un solo componente`);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${tag} sin scroll horizontal`);
      check(await btn.getAttribute('aria-label') === 'Consultas', `${tag} aria-label`);
      const box = await btn.boundingBox();
      check(box && box.height >= 44 && box.width >= 44, `${tag} botón ≥44px (${box && Math.round(box.width)}×${box && Math.round(box.height)})`);

      // Enlaces del panel
      const hrefs = await panel.locator('a').evaluateAll((as) => as.map((a) => [a.href, a.target, a.rel, a.textContent.trim()]));
      check(hrefs[0][0] === WA && hrefs[0][1] === '_blank' && hrefs[0][2] === 'noopener', `${tag} panel: WhatsApp`);
      check(hrefs[1][0] === BASE + '/escribime', `${tag} panel: /escribime`);
      check(hrefs[2][0] === 'mailto:yamilamicaelavolpe@gmail.com', `${tag} panel: mailto`);

      // Hero
      if (name === 'home') {
        const cta = page.locator('.hero__cta a');
        const [wa, ag] = [await cta.nth(0).evaluate((a) => [a.href, a.target, a.rel]), await cta.nth(1).evaluate((a) => [a.getAttribute('href'), a.dataset.action])];
        check(wa[0] === WA && wa[1] === '_blank' && wa[2] === 'noopener', `${tag} hero WhatsApp`);
        check(ag[0] === '#agendar' && ag[1] === 'agendar', `${tag} hero Agendar`);
        const hs = await cta.evaluateAll((as) => as.map((a) => a.getBoundingClientRect().height));
        check(hs.every((h) => h >= 44), `${tag} hero ≥44px (${hs})`);
        // Arriba de todo: el flotante no puede pisar los botones del hero
        const fabVisible = await fab.evaluate((el) => getComputedStyle(el).visibility === 'visible');
        const heroBoxes = [await cta.nth(0).boundingBox(), await cta.nth(1).boundingBox()];
        check(!fabVisible || !heroBoxes.some((b) => overlap(b, box)), `${tag} flotante no tapa el hero (visible=${fabVisible})`);
        // Scroll hasta que los botones del hero queden a la altura del flotante
        await page.evaluate(() => { const r = document.querySelector('.hero__cta').getBoundingClientRect(); window.scrollBy(0, r.bottom - innerHeight + 40); });
        await page.waitForTimeout(500);
        const fv = await fab.evaluate((el) => getComputedStyle(el).visibility === 'visible');
        const hb = [await cta.nth(0).boundingBox(), await cta.nth(1).boundingBox()];
        const fb = await btn.boundingBox();
        check(!fv || !hb.some((b) => overlap(b, fb)), `${tag} flotante no choca con el hero al bajar (visible=${fv})`);
        // Agendar: scroll suave hasta #agendar
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(300);
        await cta.nth(1).click();
        await page.waitForTimeout(1200);
        const top = await page.locator('#agendar').evaluate((el) => Math.round(el.getBoundingClientRect().top));
        check(Math.abs(top) <= 2, `${tag} Agendar lleva a #agendar (top=${top})`);
        await page.evaluate(() => { history.replaceState(null, '', '/'); window.scrollTo(0, document.body.scrollHeight / 2); });
        await page.waitForTimeout(500);
      }

      // Mouse / touch: abrir, cerrar con el botón, cerrar con clic afuera
      const tap = async (loc) => (mobile ? loc.tap() : loc.click());
      await tap(btn);
      await page.waitForTimeout(350);
      check(await isOpen() && await panel.isVisible(), `${tag} abre con ${mobile ? 'touch' : 'mouse'}`);
      if (name !== 'herramientas') await page.screenshot({ path: path.join(OUT, `consultas-${name}-${w}.png`) });
      const pb = await panel.boundingBox();
      check(pb.x >= 0 && pb.x + pb.width <= w && pb.y >= 0, `${tag} panel dentro de la pantalla`);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${tag} sin scroll horizontal (abierto)`);
      await tap(btn);
      await page.waitForTimeout(350);
      check(!(await isOpen()) && !(await panel.isVisible()), `${tag} cierra tocando el botón`);
      await tap(btn);
      await page.waitForTimeout(350);
      if (mobile) await page.touchscreen.tap(20, 300); else await page.mouse.click(20, 300);
      await page.waitForTimeout(350);
      check(!(await isOpen()), `${tag} cierra con clic afuera`);

      // Teclado: Enter abre, Tab recorre las 3 opciones, Escape cierra y devuelve el foco
      await btn.focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(300);
      check(await isOpen(), `${tag} abre con Enter`);
      const order = [];
      for (let i = 0; i < 3; i++) {
        await page.keyboard.press('Tab');
        order.push(await page.evaluate(() => document.activeElement.textContent.trim().slice(0, 12)));
      }
      check(order.join('|') === 'Escribime po|Enviar un me|Emailyamilam', `${tag} Tab recorre el panel (${order.join(' / ')})`);
      const ring = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
      check(ring === 'solid', `${tag} foco visible en opciones`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      check(!(await isOpen()) && await page.evaluate(() => document.activeElement.classList.contains('consultas__btn')), `${tag} Escape cierra y devuelve el foco`);
      await page.keyboard.press('Space');
      await page.waitForTimeout(300);
      check(await isOpen(), `${tag} abre con Espacio`);
      // El componente es lo último del body: se sale hacia atrás, al contenido de la página
      await page.keyboard.press('Shift+Tab');
      await page.waitForTimeout(300);
      check(!(await isOpen()), `${tag} salir del componente con Shift+Tab lo cierra`);
      // Elegir una opción cierra el panel (la de /escribime navega; se prueba sin navegar)
      await btn.focus();
      await page.keyboard.press('Enter');
      await panel.locator('a').nth(2).evaluate((a) => a.addEventListener('click', (e) => e.preventDefault(), { once: true }));
      await tap(panel.locator('a').nth(2));
      await page.waitForTimeout(300);
      check(!(await isOpen()), `${tag} elegir una opción cierra el panel`);

      // Final de la página: el flotante no tapa el footer ni el formulario
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(800);
      const fb = await btn.boundingBox();
      const targets = await page.evaluate(() => [...document.querySelectorAll('.site-footer a, .site-footer h2, .form .btn, .form__input')]
        .map((el) => { const r = el.getBoundingClientRect(); return { sel: el.className || el.tagName, x: r.x, y: r.y, width: r.width, height: r.height }; }));
      const hit = targets.filter((t) => overlap(t, fb));
      check(hit.length === 0, `${tag} flotante no tapa footer/formulario al final${hit.length ? ' → ' + hit.map((t) => t.sel).join(', ') : ''}`);
      await page.screenshot({ path: path.join(OUT, `fin-${name}-${w}.png`) });
      if (name === 'escribime') {
        // Formulario en mobile: botón Enviar a la vista sobre el flotante
        const send = page.locator('.form .btn');
        await send.scrollIntoViewIfNeeded();
        await page.evaluate(() => { const r = document.querySelector('.form .btn').getBoundingClientRect(); window.scrollBy(0, r.bottom - innerHeight + 8); });
        await page.waitForTimeout(400);
        const sb = await send.boundingBox();
        check(!overlap(sb, await btn.boundingBox()), `${tag} flotante no tapa "Enviar" al pie de la pantalla`);
      }
    }
    check(errors.length === 0, `${w} consola/red sin errores${errors.length ? ': ' + errors.join(' | ') : ''}`);
    await ctx.close();
  }

  // prefers-reduced-motion: sin transform en el panel
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(BASE + '/escribime');
  await page.click('.consultas__btn');
  const rm = await page.locator('.consultas__panel').evaluate((el) => [getComputedStyle(el).translate, getComputedStyle(el).scale, getComputedStyle(el).transitionProperty]);
  check(!/translate|scale|transform|all/.test(rm[2]), `reduced-motion: solo opacidad (${rm.join(' ; ')})`);
  await ctx.close();

  await browser.close();
  console.log(fails ? `\n${fails} FALLAS` : '\nTodo ok');
  process.exit(fails ? 1 : 0);
})();
