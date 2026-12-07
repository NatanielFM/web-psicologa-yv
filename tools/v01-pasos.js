// v0.1: spacing check of "Conocé cómo trabajo" with getBoundingClientRect.
// Number box = glyph box of its text (Range), text box = the <p>. Fails (exit 1) if any spread > 1px.
// Usage: node tools/v01-pasos.js [base=http://127.0.0.1:8080] [widths=1440,768,390]
const { launch } = require('./lib');
const BASE = process.argv[2] || 'http://127.0.0.1:8080';
const WIDTHS = (process.argv[3] || '1440,768,390').split(',').map(Number);

(async () => {
  const browser = await launch();
  let ok = true;
  for (const w of WIDTHS) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.evaluate(() => document.querySelectorAll('.reveal').forEach((e) => e.classList.add('is-visible')));
    await page.waitForTimeout(1000);
    const m = await page.evaluate(() => {
      const r2 = (n) => Math.round(n * 100) / 100;
      const items = [...document.querySelectorAll('.pasos__item')];
      const stacked = getComputedStyle(items[0]).gridTemplateColumns.split(' ').length === 1;
      const rows = items.map((li) => {
        const range = document.createRange();
        range.selectNodeContents(li.querySelector('.pasos__num'));
        const n = range.getBoundingClientRect();
        const t = li.querySelector('.pasos__texto').getBoundingClientRect();
        const cs = getComputedStyle(li.querySelector('.pasos__texto'));
        return {
          li: li.getBoundingClientRect(),
          // side by side: gap from the number glyph to the text; stacked: from the number box to the text
          numToText: r2(stacked ? t.top - li.querySelector('.pasos__num').getBoundingClientRect().bottom : t.left - n.right),
          textTopVsNum: r2(t.top - n.top),
          textIndent: r2(t.left - li.getBoundingClientRect().left),
          lineHeight: cs.lineHeight, fontSize: cs.fontSize,
        };
      });
      const between = rows.slice(1).map((r, i) => r2(stacked ? r.li.top - rows[i].li.bottom : r.li.left - rows[i].li.right));
      return { stacked, rows: rows.map(({ li, ...x }) => x), between };
    });
    const spread = (a) => Math.max(...a) - Math.min(...a);
    const checks = {
      numToText: spread(m.rows.map((r) => r.numToText)),
      textTopVsNum: spread(m.rows.map((r) => r.textTopVsNum)),
      textIndent: spread(m.rows.map((r) => r.textIndent)),
      between: spread(m.between),
      lineHeights: new Set(m.rows.map((r) => r.lineHeight + '/' + r.fontSize)).size,
    };
    const pass = checks.numToText <= 1 && checks.textTopVsNum <= 1 && checks.textIndent <= 1 && checks.between <= 1 && checks.lineHeights === 1;
    ok = ok && pass;
    console.log(`\n${w}px (${m.stacked ? 'apilado' : 'en fila'}) ${pass ? 'OK' : 'FALLA'}`);
    console.table(m.rows);
    console.log('entre pasos:', m.between, 'spreads:', JSON.stringify(checks));
    await page.close();
  }
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
