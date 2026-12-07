// v0.1: HTML testimonials vs the original images.
//  - nativo: each card rendered at 3840×1600 (u = 1) vs the original JPG, plus per-line ink boxes.
//  - in situ: the carousel at 1440/768/390 vs reference/v0.1/antes/testimonio-N-W.png.
// Usage: node tools/v01-testimonios.js [base=http://127.0.0.1:8080]
// The original JPGs were deleted in v0.1; they are read from the initial commit (fb343bb).
// Output: reference/v0.1/diff/testimonio-N-{nativo,W}.png (+ -lado.png: original | nuevo | diff)
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const pixelmatch = require('pixelmatch').default || require('pixelmatch');
const { launch } = require('./lib');

const ROOT = path.join(__dirname, '..');
const BASE = process.argv[2] || 'http://127.0.0.1:8080';
const jpg = (n) => require('child_process').execFileSync('git', ['show', `fb343bb:assets/img/testimonio-${n}.jpg`], { cwd: ROOT, maxBuffer: 1 << 26 });
const OUT = path.join(ROOT, 'reference', 'v0.1', 'diff');
const ANTES = path.join(ROOT, 'reference', 'v0.1', 'antes');
fs.mkdirSync(OUT, { recursive: true });

// Ink boxes per text line: rows with pixels much darker than the background.
function ink(png) {
  const L = (i) => 0.299 * png.data[i] + 0.587 * png.data[i + 1] + 0.114 * png.data[i + 2];
  const bg = L(0);
  const lines = [];
  let cur = null;
  for (let y = 0; y < png.height; y++) {
    let l = -1, r = -1;
    for (let x = 0; x < png.width; x++) if (L((y * png.width + x) * 4) < bg - 60) { if (l < 0) l = x; r = x; }
    if (l < 0) continue;
    if (!cur || y - cur.b > 1) lines.push((cur = { t: y, b: y, l, r }));
    else Object.assign(cur, { b: y, l: Math.min(cur.l, l), r: Math.max(cur.r, r) });
  }
  return lines.filter((x) => x.b - x.t > 3);
}

// Most frequent dark color (stem interiors) = the real text color, without JPEG ringing.
function inkColor(png) {
  const count = {};
  for (let i = 0; i < png.data.length; i += 4) {
    const [r, g, b] = [png.data[i], png.data[i + 1], png.data[i + 2]];
    if (0.299 * r + 0.587 * g + 0.114 * b < 70) count[`${r},${g},${b}`] = (count[`${r},${g},${b}`] || 0) + 1;
  }
  return Object.entries(count).sort((x, y) => y[1] - x[1]).slice(0, 3).map((e) => e[0]).join(' | ');
}

// Ink pixels of one image with no ink in the other within ±1px: real misplacement, not antialiasing.
function inkOutside(a, b) {
  const mask = (png) => {
    const bg = 0.299 * png.data[0] + 0.587 * png.data[1] + 0.114 * png.data[2];
    const m = new Uint8Array(png.width * png.height);
    for (let i = 0; i < m.length; i++) m[i] = 0.299 * png.data[i * 4] + 0.587 * png.data[i * 4 + 1] + 0.114 * png.data[i * 4 + 2] < bg - 60 ? 1 : 0;
    return m;
  };
  const [A, B] = [mask(a), mask(b)];
  const W = a.width, H = a.height;
  const near = (M, x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && M[Y * W + X]) return true; } return false; };
  let ink = 0, out = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (A[y * W + x]) { ink++; if (!near(B, x, y)) out++; }
    if (B[y * W + x]) { ink++; if (!near(A, x, y)) out++; }
  }
  return +((100 * out) / Math.max(1, ink)).toFixed(2);
}

function diff(a, b, file) {
  const { width: w, height: h } = a;
  if (b.width !== w || b.height !== h) throw new Error(`size ${w}x${h} vs ${b.width}x${b.height}`);
  const out = new PNG({ width: w, height: h });
  const n = pixelmatch(a.data, b.data, out.data, w, h, { threshold: 0.1, includeAA: false });
  fs.writeFileSync(file, PNG.sync.write(out));
  // original | nuevo | diff, stacked, for a quick look
  const side = new PNG({ width: w, height: h * 3 });
  [a, b, out].forEach((img, k) => img.data.copy(side.data, k * w * h * 4));
  fs.writeFileSync(file.replace('.png', '-lado.png'), PNG.sync.write(side));
  return { px: n, pct: +((100 * n) / (w * h)).toFixed(3), tintaFueraPct: inkOutside(a, b) };
}

const show = (page, i) => page.evaluate((i) => {
  document.querySelectorAll('.slideshow__slide').forEach((s, j) => { s.hidden = j !== i; });
  document.querySelectorAll('.slideshow__dot').forEach((d, j) => (j === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
}, i);

(async () => {
  const browser = await launch();
  const report = {};

  // Native size
  const ctx = await browser.newContext({ viewport: { width: 3840, height: 1700 } });
  await ctx.addInitScript(() => { window.setInterval = () => 0; });
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.addStyleTag({ content: 'html{scrollbar-width:none}.slideshow{min-height:1600px!important;height:1600px}.slideshow__nav,.slideshow__dots{display:none!important}.slideshow__slide{transform:none!important}' });
  await page.evaluate(() => document.fonts.ready);
  for (let i = 0; i < 4; i++) {
    const n = i + 1;
    await show(page, i);
    await page.waitForTimeout(200);
    await page.locator('.slideshow').scrollIntoViewIfNeeded();
    const bb = await page.locator('.slideshow').boundingBox();
    const nuevo = PNG.sync.read(await page.screenshot({ clip: { x: 0, y: Math.round(bb.y), width: 3840, height: 1600 } }));
    const b64 = await page.evaluate(async (src) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      return c.toDataURL('image/png').split(',')[1];
    }, 'data:image/jpeg;base64,' + jpg(n).toString('base64'));
    const orig = PNG.sync.read(Buffer.from(b64, 'base64'));
    const a = ink(orig), b = ink(nuevo);
    report[`${n}-nativo`] = {
      ...diff(orig, nuevo, path.join(OUT, `testimonio-${n}-nativo.png`)),
      lineas: a.map((x, k) => { const y = b[k] || {}; return `t${y.t - x.t} b${y.b - x.b} l${y.l - x.l} r${y.r - x.r}`; }),
      lineasOrig: a.length, lineasNuevo: b.length,
      tinta: `${inkColor(orig)}  vs  ${inkColor(nuevo)}`,
    };
  }
  await ctx.close();

  // In situ, against the "antes" captures (same capture method as v01-shoot.js)
  for (const w of [1440, 768, 390]) {
    const c2 = await browser.newContext({ viewport: { width: w, height: 900 } });
    await c2.addInitScript(() => { window.setInterval = () => 0; });
    const p = await c2.newPage();
    await p.goto(BASE + '/', { waitUntil: 'load' });
    await p.addStyleTag({ content: 'html{scrollbar-width:none}' }); // the "antes" captures have no scrollbar
    await p.evaluate(() => document.fonts.ready);
    await p.mouse.move(0, 0);
    for (let i = 0; i < 4; i++) {
      const n = i + 1;
      const antes = path.join(ANTES, `testimonio-${n}-${w}.png`);
      if (!fs.existsSync(antes)) continue;
      await show(p, i);
      await p.waitForTimeout(300);
      const nuevo = PNG.sync.read(await p.locator('.slideshow').screenshot({ animations: 'disabled' }));
      report[`${n}-${w}`] = diff(PNG.sync.read(fs.readFileSync(antes)), nuevo, path.join(OUT, `testimonio-${n}-${w}.png`));
    }
    await c2.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'testimonios.json'), JSON.stringify(report, null, 2));
  for (const [k, v] of Object.entries(report)) console.log(k, JSON.stringify(v));
})();
