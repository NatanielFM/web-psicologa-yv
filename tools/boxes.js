// Compare element boxes (original layout-element vs clone .el, same DOM order) for one page/width.
// Usage: node tools/boxes.js <page> <width> [cloneBase] [minDelta=0.5]
const { launch, settle, ORIGIN, PAGES } = require('./lib');
const [, , name = 'home', w = '1440', CLONE = 'http://127.0.0.1:8080', min = '0.5'] = process.argv;

const grab = (sel) => `[...document.querySelectorAll(${JSON.stringify(sel)})].map((e) => {
  const b = e.getBoundingClientRect();
  const t = e.querySelector('h1,h2,h3,p,a,.h,img,.acc,.repisa,form');
  const tb = t ? t.getBoundingClientRect() : null;
  const sec = e.closest('section, footer');
  return { sec: sec ? (sec.id || sec.className).toString().split(' ')[0] : '', box: [b.x, b.y + scrollY, b.width, b.height], inner: tb && [tb.x, tb.y + scrollY, tb.width, tb.height] };
})`;

(async () => {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: +w, height: 900 } });
  await page.goto(ORIGIN + PAGES[name], { waitUntil: 'domcontentloaded' });
  await settle(page);
  const o = (await page.evaluate(grab('section.block .layout-element'))).filter((x) => x.box[2] > 0);
  await page.goto(CLONE + PAGES[name], { waitUntil: 'domcontentloaded' });
  await settle(page);
  const c = await page.evaluate(grab('.grid > .el'));
  const f = (a) => a ? a.map((n) => n.toFixed(1)).join(',') : '-';
  o.forEach((ob, i) => {
    const cb = c[i];
    if (!cb) return console.log(i, 'missing in clone', ob.sec);
    const d = ob.box.map((v, k) => Math.abs(v - cb.box[k]));
    const di = ob.inner && cb.inner ? ob.inner.map((v, k) => Math.abs(v - cb.inner[k])) : [0];
    if (Math.max(...d, ...di) >= +min) console.log(i, ob.sec, '| orig', f(ob.box), 'clone', f(cb.box), '| inner', f(ob.inner), 'vs', f(cb.inner));
  });
  console.log('orig', o.length, 'clone', c.length);
  await browser.close();
})();
