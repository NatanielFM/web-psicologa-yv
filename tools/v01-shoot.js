// v0.1: full-page + per-section captures of the clone, with the slideshow frozen on each slide.
// Usage: node tools/v01-shoot.js <antes|despues> [base=http://127.0.0.1:8080]
// Output: reference/v0.1/<tag>/<page>-<w>.png, <section>-<w>.png, testimonio-<n>-<w>.png
const fs = require('fs');
const path = require('path');
const { launch, settle } = require('./lib');

const tag = process.argv[2];
if (!['antes', 'despues'].includes(tag)) throw new Error('tag must be antes|despues');
const BASE = process.argv[3] || 'http://127.0.0.1:8080';
const OUT = path.join(__dirname, '..', 'reference', 'v0.1', tag);
fs.mkdirSync(OUT, { recursive: true });
const WIDTHS = [1440, 768, 390];
const PAGES = { home: '/', herramientas: '/herramientas', escribime: '/escribime' };
const SECTIONS = { home: { porque: '.porque', trabajo: '.trabajo', testimonios: '.testimonios' }, escribime: { escribime: '.escribime' } };

(async () => {
  const browser = await launch();
  const errors = [];
  for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
    // No autoplay: the carousel must stay on the slide we pick.
    await ctx.addInitScript(() => { window.setInterval = () => 0; });
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && errors.push(`${w} ${page.url()} ${m.text()}`));
    page.on('pageerror', (e) => errors.push(`${w} ${page.url()} ${e.message}`));
    for (const [name, p] of Object.entries(PAGES)) {
      await page.goto(BASE + p, { waitUntil: 'domcontentloaded' });
      await page.addStyleTag({ content: 'html{scrollbar-width:none}' }); // same width in every capture
      await page.mouse.move(0, 0);
      await settle(page);
      await page.screenshot({ path: path.join(OUT, `${name}-${w}.png`), fullPage: true, animations: 'disabled' });
      for (const [sec, sel] of Object.entries(SECTIONS[name] || {})) {
        await page.locator(sel).screenshot({ path: path.join(OUT, `${sec}-${w}.png`), animations: 'disabled' });
      }
      // Every block of the page, for the regression check (tools/v01-regresion.js)
      fs.mkdirSync(path.join(OUT, 'secciones'), { recursive: true });
      const blocks = page.locator('body > .page > header, main > section, body > .page > footer');
      for (let i = 0, n = await blocks.count(); i < n; i++) {
        const cls = ((await blocks.nth(i).getAttribute('class')) || 'x').split(' ').filter((c) => c !== 'section')[0];
        await blocks.nth(i).screenshot({ path: path.join(OUT, 'secciones', `${name}-${i}-${cls}-${w}.png`), animations: 'disabled' });
      }
      if (name !== 'home') continue;
      const n = await page.locator('.slideshow__slide').count();
      for (let i = 0; i < n; i++) {
        await page.evaluate((i) => {
          document.querySelectorAll('.slideshow__slide').forEach((s, j) => { s.hidden = j !== i; });
          document.querySelectorAll('.slideshow__dot').forEach((d, j) => (j === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
        }, i);
        await page.waitForTimeout(300);
        await page.locator('.slideshow').screenshot({ path: path.join(OUT, `testimonio-${i + 1}-${w}.png`), animations: 'disabled' });
      }
    }
    await ctx.close();
  }
  await browser.close();
  console.log(errors.length ? 'CONSOLE ERRORS:\n' + errors.join('\n') : 'console: no errors');
})();
