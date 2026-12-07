// Print computed grid rows of each section, original vs clone. Usage: node tools/rows.js <page> <width>
const { launch, settle, ORIGIN, PAGES } = require('./lib');
const [, , name = 'home', w = '1440', CLONE = 'http://127.0.0.1:8080'] = process.argv;

(async () => {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: +w, height: 900 } });
  await page.goto(ORIGIN + PAGES[name], { waitUntil: 'domcontentloaded' });
  await settle(page);
  const o = await page.evaluate(() => [...document.querySelectorAll('.block-layout')].filter((l) => l.offsetParent).map((l) => getComputedStyle(l).gridTemplateRows));
  await page.goto(CLONE + PAGES[name], { waitUntil: 'domcontentloaded' });
  await settle(page);
  const c = await page.evaluate(() => [...document.querySelectorAll('.grid')].map((l) => getComputedStyle(l).gridTemplateRows));
  o.forEach((rows, i) => {
    const a = rows.split(' ').map(parseFloat);
    const b = (c[i] || '').split(' ').map(parseFloat);
    const bad = a.map((v, k) => [k + 1, v, b[k]]).filter(([, v, x]) => Math.abs(v - x) > 0.02);
    console.log(`#${i}`, bad.length ? bad.map(([k, v, x]) => `r${k}:${v}/${x}`).join(' ') : 'ok');
  });
  await browser.close();
})();
