// Print a compact view of a layout JSON: per section grid vars and elements.
const d = require(require('path').resolve(process.argv[2]));
const only = process.argv[3];
const varsOf = (s) => Object.fromEntries((s || '').split(/;(?![^(]*\))/).map((x) => x.split(/:(.*)/s)).filter((x) => x[0] && x[0].trim().startsWith('--')).map(([k, v]) => [k.trim(), v.trim()]));
for (const b of d.blocks.filter((b) => b.tag === 'SECTION' || b.tag === 'HEADER')) {
  if (only && b.id !== only) continue;
  console.log(`\n### ${b.tag}#${b.id} box=${b.box} bg=${b.css['background-color']} cls=${b.cls}`);
  console.log(' blockstyle:', b.style);
  b.bg.forEach((g) => console.log(' bg:', g.style, g.css['background-color'], g.html.slice(0, 200)));
  b.layout.forEach((l) => console.log(' layout:', JSON.stringify(varsOf(l.style)), '\n  computed:', JSON.stringify(l.css), 'box', l.box));
  for (const e of b.elements) {
    if (b.tag === 'HEADER') continue;
    const v = varsOf(e.style);
    console.log(` - ${e.visible ? 'V' : 'h'} ${e.comp.replace('layout-element__component ', '').replace('layout-element__component--', '')} box=${e.box} ${JSON.stringify(v)} cls=${e.cls.replace(/layout-element\s?/g, '')}`);
    for (const t of e.texts) console.log(`     ${t.tag} [${t.box}] ${JSON.stringify(t.text)} ${t.css['font-family']}|${t.css['font-size']}|${t.css['font-weight']}|${t.css['font-style']}|lh ${t.css['line-height']}|ls ${t.css['letter-spacing']}|${t.css.color}|${t.css['text-align']}|m ${t.css.margin}|p ${t.css.padding}|bg ${t.css['background-color']}|bd ${t.css.border}|r ${t.css['border-radius']}`);
  }
}
