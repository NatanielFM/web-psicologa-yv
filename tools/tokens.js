// Build reference/design-tokens.json from the extracted layout JSONs + interactions.
const fs = require('fs');
const path = require('path');
const R = path.join(__dirname, '..', 'reference');
const raw = (f) => JSON.parse(fs.readFileSync(path.join(R, 'raw', f), 'utf8'));
const vars = (s) => Object.fromEntries((s || '').split(/;(?![^(]*\))/).map((x) => x.split(/:(.*)/s)).filter((x) => x[0] && x[0].trim().startsWith('--')).map(([k, v]) => [k.trim(), v.trim()]));

const pages = ['home', 'herramientas', 'escribime'];
const widths = [1440, 1280, 1024, 768, 390, 360];
const typo = new Map();
const colors = new Map();
const sections = {};

for (const p of pages) {
  for (const w of widths) {
    const d = raw(`${p}.layout-${w}.json`);
    for (const b of d.blocks.filter((x) => x.tag === 'SECTION')) {
      const key = `${p}#${b.id}`;
      sections[key] ||= { page: p, id: b.id, blockVars: vars(b.style), background: b.bg.map((g) => g.css['background-color']), layoutVars: b.layout.map((l) => vars(l.style)), heightByWidth: {}, computedGrid: {}, elements: [] };
      sections[key].heightByWidth[w] = b.box[3];
      sections[key].computedGrid[w] = b.layout.map((l) => l.css);
      if (w === 1440) sections[key].elements = b.elements.map((e) => ({ type: e.comp.replace(/.*--/, ''), vars: vars(e.style), box1440: e.box, texts: e.texts.filter((t) => t.text).map((t) => ({ tag: t.tag, text: t.text, ...t.css })) }));
      if (w === 390) sections[key].elements.forEach((el, i) => { const e = b.elements[i]; if (e) { el.box390 = e.box; el.texts390 = e.texts.filter((t) => t.text).map((t) => ({ tag: t.tag, text: t.text, 'font-size': t.css['font-size'], 'line-height': t.css['line-height'], 'text-align': t.css['text-align'] })); } });
      for (const g of b.bg) colors.set(g.css['background-color'], (colors.get(g.css['background-color']) || 0) + 1);
      for (const e of b.elements) for (const t of e.texts) {
        const k = [t.css['font-family'], t.css['font-size'], t.css['font-weight'], t.css['font-style'], t.css['line-height'], t.css['letter-spacing']].join(' | ');
        typo.set(k, (typo.get(k) || 0) + 1);
        colors.set(t.css.color, (colors.get(t.css.color) || 0) + 1);
      }
    }
  }
}

const home = raw('home.layout-1440.json');
const header = home.blocks.find((b) => b.tag === 'HEADER');
const tokens = {
  source: 'https://yamilavolpepsico.com (Hostinger AI Builder), relevado 2026-12-02 con Playwright + Chrome',
  breakpoints: {
    mobile: 'max-width: 920px (layout mobile: grilla de 360px centrada + 16px de padding)',
    tabletRows: '361px–920px usa --t-grid-template-rows (px)',
    smallMobileRows: '≤360px usa --m-grid-template-rows (vw)',
    smallDesktop: '921px–1224px usa --small-desktop-grid-template-rows (vw)',
    desktop: '>1224px usa --grid-template-rows (px), contenedor max 1224px',
  },
  fonts: {
    'Crimson Pro Regular': 'assets/fonts/crimson-pro-regular.woff2 (archivo subido al builder)',
    'Crimson Pro Bold Italic': 'assets/fonts/crimson-pro-bold-italic.woff2 (archivo subido al builder)',
    Poppins: '400/500/600/700 (Google Fonts vía cdn.zyrosite.com)',
    Inter: '300/400/700 (Google Fonts vía cdn.zyrosite.com)',
    note: 'Social icons usan font-family "DM Sans" heredado pero no renderizan texto.',
  },
  siteTypographyVars: vars(home.rootVars['MAIN.page'] || Object.values(home.rootVars)[0]),
  header: { vars: vars(header.style), heightDesktop: 98, heightMobile: 119, sticky: false },
  colorsByUse: Object.fromEntries([...colors].sort((a, b) => b[1] - a[1])),
  typographyCombos: Object.fromEntries([...typo].sort((a, b) => b[1] - a[1])),
  sections,
  interactions: JSON.parse(fs.readFileSync(path.join(R, 'interactions', 'interactions.json'), 'utf8')),
  hostingerCssRules: {
    entrance: '.transition--slide: opacity 0 + translateY(20%) → opacity 1 + translate(0) al entrar al viewport; .65s ease, delay .1s',
    imageHoverZoom: '.image--hover-zoom:hover img { transform: scale(1.06) } transition transform .6s cubic-bezier(.16,1,.3,1) (solo fotos/notas, no hero)',
    navLinkHover: 'underline, text-underline-offset 7px; link activo siempre subrayado',
    socialHover: 'color rgb(58,58,58), transition color .2s',
    burger: '24x18, 3 barras 2px, abre con rotate(±45deg) .25s ease-in-out .1s',
  },
};
fs.writeFileSync(path.join(R, 'design-tokens.json'), JSON.stringify(tokens, null, 1));
console.log('sections', Object.keys(sections).length);
console.log('colors', tokens.colorsByUse);
console.log('typo', tokens.typographyCombos);
for (const [k, s] of Object.entries(sections)) console.log(k, JSON.stringify(s.heightByWidth), s.background.join());
