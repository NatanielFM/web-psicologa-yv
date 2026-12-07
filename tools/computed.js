// Computed styles of specific components (header, nav, header button, burger, form) at 1440 and 390.
const fs = require('fs');
const path = require('path');
const { launch, settle, ORIGIN } = require('./lib');

const PROPS = ['display', 'position', 'width', 'height', 'padding', 'margin', 'gap', 'column-gap', 'row-gap', 'grid-template-columns', 'grid-template-areas', 'justify-content', 'align-items', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'color', 'background-color', 'border', 'border-radius', 'box-shadow', 'text-align', 'white-space', 'z-index', 'top', 'left', 'max-height', 'visibility', 'transition'];
const SELS = {
  header: 'header', headerDesk: 'header > div:not([style*="display: none"])', layoutDesk: '.block-header-layout-desktop', layoutMob: '.block-header-layout-mobile',
  logoDesk: '.block-header-layout-desktop .block-header-logo', logoMob: '.block-header-layout-mobile .block-header-logo',
  navUlDesk: '.block-header-layout-desktop ul', navLi: '.block-header-layout-desktop li', navA: '.block-header-layout-desktop li a',
  btnDesk: '.block-header-layout-desktop a[href="/#agendar"]', rightSide: '.block-header-layout-desktop__right-side',
  burger: '.burger', burgerBun: '.burger__bun', dropdown: '.block-header-layout-mobile__dropdown', navUlMob: '.block-header-layout-mobile ul', btnMob: '.block-header-layout-mobile a[href="/#agendar"]', navAMob: '.block-header-layout-mobile li a',
};
const FORM = { form: 'form', formWrap: '.form', label: '.input__label', input: '#Nombre', textarea: '#Mensaje', submit: 'form button', waP: 'main p.body-large', waA: 'main p.body-large a' };

(async () => {
  const browser = await launch();
  const out = {};
  for (const w of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    await page.route('**/*', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
    for (const [pg, sels] of [['/', SELS], ['/escribime', FORM]]) {
      await page.goto(ORIGIN + pg, { waitUntil: 'domcontentloaded' });
      await settle(page);
      if (w === 390 && pg === '/') { await page.locator('.burger').click(); await page.waitForTimeout(900); }
      out[`${pg}@${w}`] = await page.evaluate(([sels, props]) => Object.fromEntries(Object.entries(sels).map(([k, s]) => {
        const el = [...document.querySelectorAll(s)].find((e) => e.getBoundingClientRect().width > 0) || document.querySelector(s);
        if (!el) return [k, null];
        const cs = getComputedStyle(el); const b = el.getBoundingClientRect();
        return [k, { box: [b.x, b.y, b.width, b.height].map((n) => +n.toFixed(2)), style: el.getAttribute('style'), cls: el.className.toString(), ...Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)])), placeholder: el.placeholder && getComputedStyle(el, '::placeholder').color }];
      })), [sels, PROPS]);
    }
    await page.close();
  }
  fs.writeFileSync(path.join(__dirname, '..', 'reference', 'raw', 'computed.json'), JSON.stringify(out, null, 1));
  await browser.close();
})();
