// Debug helper: load a clone page, optionally inject CSS, then evaluate an expression.
// Usage: node tools/probe.js <path> <width> "<css or ->" "<js expression>"
const { launch, settle } = require('./lib');
const [, , p = '/', w = '1440', css = '-', expr = 'document.title'] = process.argv;
(async () => {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: +w, height: 900 } });
  const base = p.startsWith('http') ? '' : 'http://127.0.0.1:8080';
  await page.goto(base + p, { waitUntil: 'domcontentloaded' });
  if (css !== '-') await page.addStyleTag({ content: css });
  await settle(page);
  console.log(JSON.stringify(await page.evaluate(expr), null, 1));
  await browser.close();
})();
