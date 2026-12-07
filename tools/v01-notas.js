// v0.1: geometry check of the "porque" notes (overlap, overflow, gap to title) at several widths.
// Usage: node tools/v01-notas.js [extraCss] [base=http://127.0.0.1:8080]
const { launch } = require('./lib');
const css = process.argv[2] || '';
const BASE = process.argv[3] || 'http://127.0.0.1:8080';

(async () => {
  const browser = await launch();
  for (const w of [1440, 1280, 1024, 921, 920, 768, 390, 375, 360, 320]) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    await page.goto(BASE + '/', { waitUntil: 'load' });
    if (css) await page.addStyleTag({ content: css });
    await page.evaluate(() => document.querySelectorAll('.reveal').forEach((e) => e.classList.add('is-visible')));
    await page.waitForTimeout(900);
    const r = await page.evaluate(() => {
      const box = (el) => { const b = el.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top + scrollY), b: Math.round(b.bottom + scrollY), w: Math.round(b.width) }; };
      const notes = [1, 2, 3].map((n) => box(document.querySelector(`.porque__nota--${n} .frame`)));
      const img = [1, 2, 3].map((n) => { const i = document.querySelector(`.porque__nota--${n} img`); return `${i.currentSrc.split('/').pop()}@${Math.round(i.getBoundingClientRect().width)}`; });
      const ov = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) && Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
      return {
        notes, img,
        title: box(document.querySelector('.porque__title')).b,
        section: box(document.querySelector('.porque')),
        overlap12: ov(notes[0], notes[1]), overlap23: ov(notes[1], notes[2]), overlap13: ov(notes[0], notes[2]),
        hscroll: document.documentElement.scrollWidth - innerWidth,
      };
    });
    console.log(w, JSON.stringify(r));
    if (process.env.SHOT) await page.locator('.porque').screenshot({ path: `${process.env.SHOT}/porque-${w}.png` });
    await page.close();
  }
  await browser.close();
})();
