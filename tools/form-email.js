// What does the original form show for an invalid email? Every non-GET request is aborted (nothing can be sent).
const { launch, settle, ORIGIN } = require('./lib');
(async () => {
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const attempts = [];
  await ctx.route('**/*', (r) => { if (r.request().method() === 'GET') return r.continue(); attempts.push(r.request().url()); return r.abort(); });
  const page = await ctx.newPage();
  await page.goto(ORIGIN + '/escribime', { waitUntil: 'domcontentloaded' });
  await settle(page);
  await page.fill('#Nombre', 'x');
  await page.fill('[id="Tu correo"]', 'correo-invalido');
  await page.fill('#Mensaje', 'x');
  await page.locator('form button[type=submit]').click();
  await page.waitForTimeout(1500);
  console.log(JSON.stringify({ text: await page.locator('form').innerText(), blockedRequests: attempts }, null, 1));
  await browser.close();
})();
