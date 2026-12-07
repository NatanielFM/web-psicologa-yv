// Record interactive states of the original (read-only). Outputs to reference/interactions/
// Safety: every non-GET request is aborted, so nothing (form, booking) can ever be submitted.
const fs = require('fs');
const path = require('path');
const { launch, settle, ORIGIN } = require('./lib');

const OUT = path.join(__dirname, '..', 'reference', 'interactions');
fs.mkdirSync(OUT, { recursive: true });
const log = {};
const STY = ['color', 'background-color', 'border-color', 'border-width', 'text-decoration-line', 'text-underline-offset', 'transform', 'scale', 'filter', 'box-shadow', 'opacity', 'transition', 'cursor', 'outline'];

async function styleOf(page, sel, frame) {
  const ctx = frame || page;
  return ctx.$eval(sel, (el, props) => { const cs = getComputedStyle(el); return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)])); }, STY);
}

(async () => {
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route('**/*', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  const page = await ctx.newPage();

  // ---------- Desktop home ----------
  await page.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' });
  await settle(page);
  log.header = await page.evaluate(() => {
    const h = document.querySelector('header'); const cs = getComputedStyle(h);
    return { position: cs.position, top: cs.top, zIndex: cs.zIndex, bg: cs.backgroundColor, htmlScrollBehavior: getComputedStyle(document.documentElement).scrollBehavior, html: h.outerHTML.replace(/ data-v-[a-z0-9]+=""/g, '').slice(0, 6000) };
  });
  const hovers = {
    navLink: 'header nav a[href="/#sobre-mi"]', navActive: 'header nav a[href="/"]', headerBtn: 'header a[href="/#agendar"]',
    conoceBtn: 'main a[href="/#como-trabajo"]', social: 'a[href*="instagram"]', email: 'main a[href^="mailto"]', heroImg: 'section img[src*="imagen_hero"]', sobreImg: '#sobre-mi img[src*="mesa-de-trabajo-12"]',
  };
  log.hover = {};
  for (const [k, sel] of Object.entries(hovers)) {
    const el = page.locator(sel).filter({ visible: true }).first();
    const target = sel;
    await el.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0); await page.waitForTimeout(700);
    const before = await el.evaluate((e, p) => { const cs = getComputedStyle(e); return Object.fromEntries(p.map((x) => [x, cs.getPropertyValue(x)])); }, STY);
    await el.screenshot({ path: path.join(OUT, `hover-${k}-before.png`) });
    await el.hover({ force: true }); await page.waitForTimeout(900);
    const after = await el.evaluate((e, p) => { const cs = getComputedStyle(e); return Object.fromEntries(p.map((x) => [x, cs.getPropertyValue(x)])); }, STY);
    await el.screenshot({ path: path.join(OUT, `hover-${k}-after.png`) });
    log.hover[k] = { sel: target, changed: Object.fromEntries(Object.keys(after).filter((p) => after[p] !== before[p]).map((p) => [p, [before[p], after[p]]])), before };
  }
  await page.mouse.move(0, 0);

  // Agendar embed: closed/open states and the booking button hover.
  const agendar = page.locator('#agendar');
  await agendar.scrollIntoViewIfNeeded(); await page.waitForTimeout(800);
  await agendar.screenshot({ path: path.join(OUT, 'agendar-closed.png') });
  const fr = page.frameLocator('#agendar iframe');
  log.agendar = { closed: await fr.locator('details.presencial').evaluate((d) => ({ open: d.open, h: d.getBoundingClientRect().height })) };
  await fr.locator('details.presencial summary').hover(); await page.waitForTimeout(400);
  await agendar.screenshot({ path: path.join(OUT, 'agendar-summary-hover.png') });
  await fr.locator('details.presencial summary').click(); await page.waitForTimeout(800);
  await agendar.screenshot({ path: path.join(OUT, 'agendar-presencial-open.png') });
  await page.screenshot({ path: path.join(OUT, 'agendar-presencial-open-full.png'), fullPage: true });
  log.agendar.openPresencial = await page.evaluate(() => ({ iframeH: document.querySelector('#agendar iframe').getBoundingClientRect().height, sectionH: document.querySelector('#agendar').getBoundingClientRect().height }));
  const btn = fr.locator('details.presencial .btn');
  const bBefore = await btn.evaluate((e) => getComputedStyle(e).filter);
  await btn.hover(); await page.waitForTimeout(500);
  log.agendar.btnHoverFilter = [bBefore, await btn.evaluate((e) => getComputedStyle(e).filter)];
  await btn.screenshot({ path: path.join(OUT, 'agendar-btn-hover.png') });
  await fr.locator('details.virtual summary').click(); await page.waitForTimeout(800);
  await agendar.screenshot({ path: path.join(OUT, 'agendar-virtual-open.png') });
  log.agendar.afterVirtual = await fr.locator('details').evaluateAll((ds) => ds.map((d) => d.open));

  // Slideshow: DOM + autoplay timing.
  const slide = page.locator('#zpnwny');
  await slide.scrollIntoViewIfNeeded(); await page.mouse.move(0, 0);
  log.slideshow = await slide.evaluate((s) => s.outerHTML.replace(/ data-v-[a-z0-9]+=""/g, '').replace(/ srcset="[^"]*"/g, '').slice(0, 5000));
  const active = () => slide.evaluate((s) => { const imgs = [...s.querySelectorAll('img')]; return imgs.findIndex((i) => { const r = i.getBoundingClientRect(); return r.width > 0 && r.left > -10 && r.left < 50 && getComputedStyle(i).opacity !== '0'; }); });
  const ticks = [];
  for (let t = 0; t < 26; t++) { ticks.push([t * 500, await active()]); await page.waitForTimeout(500); }
  log.slideshow_ticks = ticks;
  await slide.screenshot({ path: path.join(OUT, 'slideshow.png') });
  const slideBtns = await slide.evaluate((s) => [...s.querySelectorAll('button')].map((b) => ({ aria: b.getAttribute('aria-label'), cls: b.className, box: b.getBoundingClientRect().toJSON() })));
  log.slideshow_buttons = slideBtns;

  // Smooth scroll: click nav anchor and sample scrollY.
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(500);
  await page.locator('header nav a[href="/#como-trabajo"]').filter({ visible: true }).click();
  const samples = [];
  for (let i = 0; i < 12; i++) { samples.push(await page.evaluate(() => Math.round(scrollY))); await page.waitForTimeout(80); }
  log.anchorScroll = { samples, url: page.url(), target: await page.evaluate(() => Math.round(document.querySelector('#como-trabajo').getBoundingClientRect().top + scrollY)) };

  // ---------- Herramientas: book hover + modal ----------
  await page.goto(ORIGIN + '/herramientas', { waitUntil: 'domcontentloaded' });
  await settle(page);
  const hf = page.frameLocator('iframe');
  const book = hf.locator('.rl-libro').first();
  await book.scrollIntoViewIfNeeded(); await page.mouse.move(0, 0); await page.waitForTimeout(500);
  const shelf = page.locator('iframe');
  await shelf.screenshot({ path: path.join(OUT, 'repisa.png') });
  await book.hover(); await page.waitForTimeout(700);
  await shelf.screenshot({ path: path.join(OUT, 'repisa-hover.png') });
  log.repisa = await hf.locator('#repisa-libros').evaluate((c) => ({ rows: c.querySelectorAll('.rl-fila').length, perRow: [...c.querySelectorAll('.rl-estante')].map((e) => e.children.length), h: c.getBoundingClientRect().height }));
  await hf.locator('.rl-libro').nth(1).click(); await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, 'repisa-modal.png') });
  log.repisaModal = await hf.locator('.rl-fondo-modal').evaluate((m) => ({ cls: m.className, box: m.getBoundingClientRect().toJSON(), modal: m.querySelector('.rl-modal').getBoundingClientRect().toJSON() }));
  await hf.locator('.rl-cerrar').click(); await page.waitForTimeout(500);

  // ---------- Escribime: focus + empty-submit validation (network blocked for non-GET) ----------
  await page.goto(ORIGIN + '/escribime', { waitUntil: 'domcontentloaded' });
  await settle(page);
  const form = page.locator('form').first();
  log.form = await form.evaluate((f) => ({ html: f.outerHTML.replace(/ data-v-[a-z0-9]+=""/g, ''), required: [...f.elements].map((e) => [e.id, e.required, e.type]) }));
  const nombre = page.locator('#Nombre');
  const fBefore = await nombre.evaluate((e, p) => { const cs = getComputedStyle(e); return Object.fromEntries(p.concat(['border', 'padding', 'font', 'height', 'border-radius']).map((x) => [x, cs.getPropertyValue(x)])); }, STY);
  await nombre.focus(); await page.waitForTimeout(400);
  const fAfter = await nombre.evaluate((e, p) => { const cs = getComputedStyle(e); return Object.fromEntries(p.concat(['border', 'padding', 'font', 'height', 'border-radius']).map((x) => [x, cs.getPropertyValue(x)])); }, STY);
  log.formFocus = { before: fBefore, changed: Object.fromEntries(Object.keys(fAfter).filter((p) => fAfter[p] !== fBefore[p]).map((p) => [p, [fBefore[p], fAfter[p]]])) };
  await form.screenshot({ path: path.join(OUT, 'form-focus.png') });
  const sub = page.locator('form button[type=submit]');
  const sBefore = await sub.evaluate((e) => getComputedStyle(e).backgroundColor);
  await sub.hover(); await page.waitForTimeout(500);
  log.submitHover = [sBefore, await sub.evaluate((e) => getComputedStyle(e).backgroundColor)];
  const posts = [];
  page.on('request', (r) => { if (r.method() !== 'GET') posts.push(r.url()); });
  await page.locator('body').click({ position: { x: 5, y: 500 } });
  await sub.click(); await page.waitForTimeout(1200);
  await form.screenshot({ path: path.join(OUT, 'form-empty-submit.png') });
  log.formValidation = { blockedNonGet: posts, text: await form.innerText(), errors: await form.evaluate((f) => [...f.querySelectorAll('*')].filter((e) => /error/i.test(e.className)).map((e) => ({ cls: e.className, text: e.innerText, color: getComputedStyle(e).color, border: getComputedStyle(e).borderColor }))) };

  // ---------- Mobile: hamburger ----------
  const m = await ctx.newPage();
  await m.setViewportSize({ width: 390, height: 844 });
  await m.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' });
  await settle(m);
  await m.screenshot({ path: path.join(OUT, 'mobile-menu-closed.png') });
  const burger = m.locator('header button').filter({ visible: true }).first();
  await burger.click(); await m.waitForTimeout(900);
  await m.screenshot({ path: path.join(OUT, 'mobile-menu-open.png') });
  log.mobileMenu = await m.evaluate(() => {
    const h = document.querySelector('header'); const nav = [...h.querySelectorAll('nav')].find((n) => n.offsetParent !== null);
    const b = (e) => e && e.getBoundingClientRect().toJSON();
    return { headerH: b(h).height, nav: b(nav), navParentCss: nav && getComputedStyle(nav.parentElement).cssText.slice(0, 10), bodyOverflow: getComputedStyle(document.body).overflow, mobileHtml: h.outerHTML.replace(/ data-v-[a-z0-9]+=""/g, '').slice(-5000) };
  });
  await m.locator('header nav a[href="/#sobre-mi"]').filter({ visible: true }).click(); await m.waitForTimeout(1200);
  log.mobileMenuAfterLink = await m.evaluate(() => ({ url: location.href, scrollY: Math.round(scrollY), navVisible: [...document.querySelectorAll('header nav')].some((n) => n.offsetParent !== null && n.getBoundingClientRect().height > 0) }));
  await m.screenshot({ path: path.join(OUT, 'mobile-after-link.png') });

  fs.writeFileSync(path.join(OUT, 'interactions.json'), JSON.stringify(log, null, 1));
  await browser.close();
  console.log('ok');
})();
