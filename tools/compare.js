// Visual comparison original vs clone: full-page + per-section pixel diff at every width.
// Usage: node tools/compare.js [cloneBase=http://127.0.0.1:8080] [pages=home,herramientas,escribime] [widths=1440,...]
// Output: reference/diff/*.png (diff images), reference/diff/results.json, reference/clone-screenshots/*.png
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const pixelmatch = require('pixelmatch').default || require('pixelmatch');
const { launch, settle, ORIGIN, PAGES, WIDTHS } = require('./lib');

const CLONE = process.argv[2] || 'http://127.0.0.1:8080';
const pages = (process.argv[3] || Object.keys(PAGES).join(',')).split(',');
const widths = (process.argv[4] || WIDTHS.join(',')).split(',').map(Number);
const ROOT = path.join(__dirname, '..');
const DIFF = path.join(ROOT, 'reference', 'diff');
const SHOTS = path.join(ROOT, 'reference', 'clone-screenshots');
const ORIG = path.join(ROOT, 'reference', 'screenshots', 'frozen');
[DIFF, SHOTS, ORIG].forEach((d) => fs.mkdirSync(d, { recursive: true }));

// Freeze the testimonial slideshow on slide 1 and park the mouse, so both sides are deterministic.
const FREEZE = {
  orig: `.slideshow .slide{display:none!important;transition:none!important}.slideshow .slide:first-of-type{display:block!important;transform:scale(1.01)!important}
         .slideshow__dots .dot{opacity:.5!important}.slideshow__dots .dot:first-child{opacity:1!important}`,
  clone: `.slideshow__slide{display:none!important;transition:none!important}.slideshow picture:first-of-type .slideshow__slide{display:block!important;translate:none!important}
          .slideshow__dot{opacity:.5!important}.slideshow__dot:first-child{opacity:1!important}`,
};
// Section boxes in document order: header, then each top-level block.
const SECTIONS = {
  orig: () => [document.querySelector('header'), ...document.querySelectorAll('main section.block, section.block')].filter((e, i, a) => a.indexOf(e) === i),
  clone: () => [document.querySelector('header'), ...document.querySelectorAll('main > section, body footer')],
};

async function capture(page, url, kind) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: FREEZE[kind] });
  await page.mouse.move(0, 0);
  await settle(page);
  await page.waitForTimeout(700);
  const boxes = await page.evaluate(`(${SECTIONS[kind]})().map((e) => { const b = e.getBoundingClientRect(); return { name: (e.id || e.className || e.tagName).toString().split(' ')[0], y: Math.round(b.top + scrollY), yRaw: b.top + scrollY, h: Math.round(b.height) }; })`);
  const buf = await page.screenshot({ fullPage: true, animations: 'disabled' });
  return { png: PNG.sync.read(buf), boxes, buf };
}

function crop(png, y, h, w) {
  const out = new PNG({ width: w, height: h });
  for (let row = 0; row < h; row++) {
    const sy = y + row;
    if (sy >= png.height) break;
    png.data.copy(out.data, row * w * 4, sy * png.width * 4, sy * png.width * 4 + w * 4);
  }
  return out;
}

function diff(a, b, file) {
  const w = Math.min(a.width, b.width);
  const h = Math.min(a.height, b.height);
  const A = crop(a, 0, h, w);
  const B = crop(b, 0, h, w);
  const out = new PNG({ width: w, height: h });
  const n = pixelmatch(A.data, B.data, out.data, w, h, { threshold: 0.1 });
  if (file) fs.writeFileSync(file, PNG.sync.write(out));
  return +(100 * n / (w * h)).toFixed(2);
}

(async () => {
  const browser = await launch();
  const resultsFile = path.join(DIFF, 'results.json');
  const results = fs.existsSync(resultsFile) ? JSON.parse(fs.readFileSync(resultsFile, 'utf8')) : {};
  for (const w of widths) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
    const page = await ctx.newPage();
    for (const name of pages) {
      const p = PAGES[name];
      const o = await capture(page, ORIGIN + p, 'orig');
      const c = await capture(page, CLONE + p, 'clone');
      fs.writeFileSync(path.join(ORIG, `${name}-${w}.png`), o.buf);
      fs.writeFileSync(path.join(SHOTS, `${name}-${w}.png`), c.buf);
      const key = `${name}@${w}`;
      const r = { heightOrig: o.png.height, heightClone: c.png.height, full: diff(o.png, c.png, path.join(DIFF, `${name}-${w}-full.png`)), sections: [] };
      o.boxes.forEach((ob, i) => {
        const cb = c.boxes[i];
        if (!cb) { r.sections.push({ name: ob.name, missing: true }); return; }
        const h = Math.min(ob.h, cb.h);
        const W = Math.min(o.png.width, c.png.width);
        const a = crop(o.png, ob.y, h, W);
        // Same crop origin when positions match within 1px (avoids a 1px offset from independent rounding).
        const b = crop(c.png, Math.abs(cb.y - ob.y) <= 1 ? ob.y : cb.y, h, W);
        const pct = diff(a, b, path.join(DIFF, `${name}-${w}-${i}-${cb.name}.png`));
        r.sections.push({ name: cb.name, orig: ob.name, yOrig: ob.y, yClone: cb.y, hOrig: ob.h, hClone: cb.h, diff: pct });
      });
      results[key] = r;
      console.log(key, `h ${r.heightOrig}/${r.heightClone}`, `full ${r.full}%`, r.sections.map((s) => `${s.name}:${s.diff}%(${s.hOrig}/${s.hClone})`).join(' '));
    }
    await ctx.close();
  }
  fs.writeFileSync(resultsFile, JSON.stringify(results, null, 1));
  await browser.close();
})();
