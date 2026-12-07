// Compact blueprint of each page (from the 1440 layout dump): section vars + element placement + content.
const fs = require('fs');
const path = require('path');
const R = path.join(__dirname, '..', 'reference', 'raw');
const vars = (s) => Object.fromEntries((s || '').split(/;(?![^(]*\))/).map((x) => x.split(/:(.*)/s)).filter((x) => x[0] && x[0].trim().startsWith('--')).map(([k, v]) => [k.trim(), v.trim()]));
const KEEP = /^--(grid-row|grid-column|m-grid-row|m-grid-column|z-index|text|m-text|align|justify|rotation-|m-rotation-|element-rotation|m-element-rotation|v72f86ff9|v4c707db6|icon|space-between|m-element-margin)/;

for (const page of ['home', 'herramientas', 'escribime']) {
  const d = JSON.parse(fs.readFileSync(path.join(R, `${page}.layout-1440.json`), 'utf8'));
  let out = '';
  for (const b of d.blocks.filter((x) => x.tag === 'SECTION')) {
    out += `\n## ${b.id}  block=${JSON.stringify(vars(b.style))}\n bg=${b.bg.map((g) => g.css['background-color']).join()}\n`;
    for (const l of b.layout) {
      const v = vars(l.style);
      out += ` cols=${v['--grid-template-columns']}\n mcols=${v['--m-grid-template-columns']}\n rows=${v['--grid-template-rows']}\n sdrows=${v['--small-desktop-grid-template-rows']}\n trows=${v['--t-grid-template-rows']}\n mrows=${v['--m-grid-template-rows']}\n minh=${v['--block-min-height']} t=${v['--t-block-min-height']} sd=${v['--small-desktop-block-min-height']} m=${v['--m-block-min-height']} pad=${v['--v66d5c4a6']} tpad=${v['--v1984096a']}\n`;
    }
    for (const e of b.elements) {
      const v = Object.fromEntries(Object.entries(vars(e.style)).filter(([k]) => KEEP.test(k)));
      const type = e.comp.replace(/.*--/, '');
      out += ` - ${type} ${JSON.stringify(v).replace(/"--/g, '"')} cls=[${e.cls.replace(/layout-element\s?/g, '').trim()}]\n`;
      if (type === 'GridImage') {
        const imgs = [...e.html.matchAll(/<div[^>]*style="([^"]*)"[^>]*class="([^"]*)"[^>]*>\s*<img[^>]*src="([^"]*)"/g)].map((m) => ({ cls: m[2].replace(/image--grid|image /g, '').trim(), vars: vars(m[1]), src: m[3].replace(/.*\//, '') }));
        const wrap = (e.html.match(/class="image-wrapper[^"]*"[^>]*style="([^"]*)"/) || [])[1];
        out += `     wrap=${JSON.stringify(vars(wrap))}\n`;
        imgs.forEach((i) => (out += `     ${i.cls} ${i.src} ${JSON.stringify(i.vars)}\n`));
      } else if (type === 'GridButton') {
        out += `     ${e.html.replace(/<!---->/g, '').slice(0, 1500)}\n`;
      } else if (type !== 'GridEmbed' && type !== 'GridSocialIcons') {
        out += `     ${e.html.replace(/^<div[^>]*>/, '').replace(/<\/div>$/, '').replace(/ dir="auto"/g, '')}\n`;
      } else if (type === 'GridSocialIcons') {
        out += `     ${e.html.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').slice(0, 1500)}\n`;
      } else {
        out += `     ${e.html.replace(/srcdoc="[^"]*"/, 'srcdoc=…').slice(0, 800)}\n`;
      }
    }
  }
  fs.writeFileSync(path.join(R, `${page}.blueprint.txt`), out);
  console.log(page, out.length);
}
