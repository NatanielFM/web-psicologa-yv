// Generate the section-grid + element-placement CSS from the measured layout dumps.
// Output: tools/out/grid.css (pasted into css/styles.css). Run once; kept for traceability.
const fs = require('fs');
const path = require('path');
const R = path.join(__dirname, '..', 'reference', 'raw');
const vars = (s) => Object.fromEntries((s || '').split(/;(?![^(]*\))/).map((x) => x.split(/:(.*)/s)).filter((x) => x[0] && x[0].trim().startsWith('--')).map(([k, v]) => [k.trim(), v.trim()]));
const r2 = (v) => v.replace(/(\d+\.\d{3,})/g, (n) => String(+(+n).toFixed(2))); // trim float noise

// Section id in the original → our section selector + element class names in DOM order.
const MAP = {
  home: {
    'z-PPbh': ['.hero', ['hero__title', 'hero__text', 'hero__img']],
    zByssN: ['.porque', ['porque__title', 'porque__nota--1', 'porque__nota--2', 'porque__nota--3']],
    'sobre-mi': ['.sobre', ['sobre__title', 'sobre__foto--2021', 'sobre__foto--2024', 'sobre__foto--auditorio', 'sobre__text--1', 'sobre__text--2', 'sobre__foto--sillon', 'sobre__burbuja--sillon', 'sobre__burbuja--nube', 'sobre__burbuja--plato', 'sobre__btn']],
    'como-trabajo': ['.trabajo', ['trabajo__title', 'trabajo__paso--1', 'trabajo__paso--2', 'trabajo__paso--3', 'trabajo__paso--4', 'trabajo__num--1', 'trabajo__num--2', 'trabajo__num--3', 'trabajo__num--4']],
    agendar: ['.agendar', ['agendar__title', 'agendar__text', 'agendar__opciones']],
    zj4k7H: ['.site-footer', ['footer__email', 'footer__redes', 'footer__contacto-title', 'footer__redes-title']],
  },
  herramientas: { zS9ZqX: ['.herramientas', ['herramientas__repisa', 'herramientas__title', 'herramientas__text']] },
  escribime: { zcgDoP: ['.escribime', ['escribime__form', 'escribime__title', 'escribime__text']] },
};

const EL_VARS = { '--grid-row': '--r', '--grid-column': '--c', '--m-grid-row': '--r-m', '--m-grid-column': '--c-m', '--z-index': '--z', '--text': '--ta', '--m-text': '--ta-m',
  '--rotation-left': '--fl', '--rotation-top': '--ft', '--rotation-width': '--fw', '--rotation-height': '--fh', '--element-rotation': '--rot',
  '--m-rotation-left': '--fl-m', '--m-rotation-top': '--ft-m', '--m-rotation-width': '--fw-m', '--m-rotation-height': '--fh-m', '--m-element-rotation': '--rot-m' };

let css = '';
for (const [page, sections] of Object.entries(MAP)) {
  const d = JSON.parse(fs.readFileSync(path.join(R, `${page}.layout-1440.json`), 'utf8'));
  for (const [id, [sel, names]] of Object.entries(sections)) {
    if (page !== 'home' && id === 'zj4k7H') continue;
    const b = d.blocks.find((x) => x.tag === 'SECTION' && x.id === id);
    const l = vars(b.layout[0].style);
    css += `\n/* ${sel} (original #${id}) */\n${sel} {\n  --bg: ${b.bg[0].css['background-color']};\n`
      + `  --cols: ${l['--grid-template-columns']};\n  --cols-m: ${l['--m-grid-template-columns']};\n`
      + `  --rows: ${r2(l['--grid-template-rows'])};\n  --rows-sd: ${l['--small-desktop-grid-template-rows']};\n`
      + `  --rows-t: ${r2(l['--t-grid-template-rows'])};\n  --rows-m: ${l['--m-grid-template-rows']};\n`
      + `  --minh: ${l['--block-min-height']};\n  --minh-t: ${l['--t-block-min-height']};\n}\n`;
    b.elements.forEach((e, i) => {
      const v = vars(e.style);
      const decl = Object.entries(EL_VARS).filter(([k]) => v[k]).map(([k, n]) => `${n}: ${v[k]};`);
      if (e.comp.includes('GridImage')) {
        const wrap = vars((e.html.match(/class="image-wrapper[^"]*"[^>]*style="([^"]*)"/) || [])[1]);
        const imgs = [...e.html.matchAll(/<div[^>]*style="([^"]*)"[^>]*class="([^"]*)"[^>]*>\s*<img/g)].map((m) => ({ cls: m[2], v: vars(m[1]) }));
        const dk = imgs.find((x) => x.cls.includes('wrapper--desktop')).v;
        const mb = imgs.find((x) => x.cls.includes('wrapper--mobile')).v;
        decl.push(`--h: ${wrap['--v47470dc6']};`, `--h-m: ${wrap['--v6aead284']};`,
          `--w-sd: ${r2(dk['--v3f28ffbc'])};`, `--h-sd: ${r2(dk['--v21b35439'])};`,
          `--w-xs: ${r2(mb['--v6dfc834f'])};`, `--h-xs: ${r2(mb['--v655f79f4'])};`);
      }
      css += `.${names[i]} { ${decl.join(' ')} }\n`;
    });
  }
}
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out', 'grid.css'), css);
console.log(css);
