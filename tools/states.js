// Compare interactive states (original vs clone) with viewport screenshots + pixel diff.
// Safety: every non-GET request is aborted on both sides (the real form can never be submitted).
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const pixelmatch = require('pixelmatch').default || require('pixelmatch');
const { launch, settle, ORIGIN } = require('./lib');

const CLONE = process.argv[2] || 'http://127.0.0.1:8080';
const OUT = path.join(__dirname, '..', 'reference', 'diff', 'states');
fs.mkdirSync(OUT, { recursive: true });

const S = (orig, clone) => ({ orig, clone });
// Each state: width, path, then per-side selectors to act on and region to capture.
const STATES = [
  { name: 'menu-mobile-abierto', w: 390, p: '/', act: S('.burger', '.burger'), click: true, wait: 1000 },
  { name: 'hover-boton-header', w: 1440, p: '/', act: S('.block-header-layout-desktop a[href="/#agendar"]', '.btn-header'), hover: true, clip: [1100, 15, 230, 70] },
  { name: 'hover-nav-sobre-mi', w: 1440, p: '/', act: S('.block-header-layout-desktop a[href="/#sobre-mi"]', '.nav a[href="/#sobre-mi"]'), hover: true, clip: [620, 25, 500, 50] },
  { name: 'hover-conoce-como-trabajo', w: 1440, p: '/', act: S('#sobre-mi a.grid-button', '.sobre__btn .btn'), hover: true, scroll: true },
  { name: 'hover-foto-zoom', w: 1440, p: '/', act: S('#sobre-mi img[src*="mesa-de-trabajo-12"]', '.sobre__foto--2021 .img'), hover: true, scroll: true, wait: 900 },
  { name: 'acordeon-presencial-abierto', w: 1440, p: '/', frame: S('#agendar iframe', null), act: S('details.presencial summary', '.acc__item--presencial summary'), click: true, scroll: true, region: S('#agendar', '#agendar') },
  { name: 'acordeon-virtual-abierto-mobile', w: 390, p: '/', frame: S('#agendar iframe', null), act: S('details.virtual summary', '.acc__item--virtual summary'), click: true, scroll: true, region: S('#agendar', '#agendar') },
  { name: 'lightbox-foto', w: 1440, p: '/', act: S('#sobre-mi img[src*="mesa-de-trabajo-12"]', '.sobre__foto--2021 .img'), click: true, scroll: true, wait: 1200 },
  { name: 'repisa-modal', w: 1440, p: '/herramientas', frame: S('iframe', null), act: S('.rl-libro >> nth=1', '.repisa__libro >> nth=1'), click: true, scroll: true, wait: 900 },
  { name: 'form-errores', w: 1440, p: '/escribime', act: S('form button[type=submit]', 'form button[type=submit]'), click: true, wait: 900, region: S('form', 'form') },
  { name: 'form-errores-mobile', w: 390, p: '/escribime', act: S('form button[type=submit]', 'form button[type=submit]'), click: true, wait: 900, region: S('form', 'form') },
];

async function run(browser, st, side) {
  const ctx = await browser.newContext({ viewport: { width: st.w, height: 900 } });
  await ctx.route('**/*', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  await page.goto((side === 'orig' ? ORIGIN : CLONE) + st.p, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '.slideshow .slide,.slideshow__slide{transition:none!important}' });
  await settle(page);
  const root = st.frame && st.frame[side] ? page.frameLocator(st.frame[side]) : page;
  const el = root.locator(st.act[side]).first();
  if (st.scroll) { await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(800); }
  await page.mouse.move(0, 0);
  if (st.hover) await el.hover({ force: true });
  if (st.click) await el.click({ force: true });
  await page.waitForTimeout(st.wait || 700);
  let buf;
  if (st.region) buf = await page.locator(st.region[side]).first().screenshot();
  else if (st.clip) buf = await page.screenshot({ clip: { x: st.clip[0], y: st.clip[1], width: st.clip[2], height: st.clip[3] } });
  else buf = await page.screenshot();
  await ctx.close();
  return PNG.sync.read(buf);
}

(async () => {
  const browser = await launch();
  const results = {};
  for (const st of STATES) {
    const o = await run(browser, st, 'orig');
    const c = await run(browser, st, 'clone');
    fs.writeFileSync(path.join(OUT, `${st.name}-orig.png`), PNG.sync.write(o));
    fs.writeFileSync(path.join(OUT, `${st.name}-clone.png`), PNG.sync.write(c));
    const w = Math.min(o.width, c.width);
    const h = Math.min(o.height, c.height);
    const cut = (img) => { const out = new PNG({ width: w, height: h }); for (let y = 0; y < h; y++) img.data.copy(out.data, y * w * 4, y * img.width * 4, y * img.width * 4 + w * 4); return out; };
    const d = new PNG({ width: w, height: h });
    const n = pixelmatch(cut(o).data, cut(c).data, d.data, w, h, { threshold: 0.1 });
    fs.writeFileSync(path.join(OUT, `${st.name}-diff.png`), PNG.sync.write(d));
    results[st.name] = { size: `${o.width}x${o.height} / ${c.width}x${c.height}`, diff: +(100 * n / (w * h)).toFixed(2) };
    console.log(st.name, results[st.name]);
  }
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  await browser.close();
})();
