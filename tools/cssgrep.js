// Print CSS rules (with their @media wrapper, if any) whose selector matches a pattern.
// Usage: node tools/cssgrep.js <css file> <pattern> [maxRules]
const css = require('fs').readFileSync(process.argv[2], 'utf8');
const pat = new RegExp(process.argv[3]);
const max = Number(process.argv[4] || 40);
let depth = 0, media = '', sel = '', i = 0, n = 0, start = 0;
const out = [];
while (i < css.length && n < max) {
  const ch = css[i];
  if (ch === '{') {
    const s = css.slice(start, i).trim();
    if (s.startsWith('@media') || s.startsWith('@supports')) { media = s; depth++; start = i + 1; }
    else if (s.startsWith('@keyframes')) { const end = css.indexOf('}}', i); if (pat.test(s)) { out.push(css.slice(start, end + 2)); n++; } i = end + 2; start = i; continue; }
    else { sel = s; const end = css.indexOf('}', i); if (pat.test(sel)) { out.push((depth ? media + ' → ' : '') + sel + css.slice(i, end + 1)); n++; } i = end + 1; start = i; continue; }
  } else if (ch === '}') { depth = Math.max(0, depth - 1); if (!depth) media = ''; start = i + 1; }
  i++;
}
console.log(out.join('\n'));
