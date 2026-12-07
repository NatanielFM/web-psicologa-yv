// Decode the Astro island props (Hostinger site JSON) from a saved page into reference/raw/site-data.json
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(process.argv[2], 'utf8');
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
// Astro serializes props as [type, value]: 0 = plain value/object, 1 = array; others (dates, maps...) are unlikely here.
const dec = (v) => {
  if (!Array.isArray(v)) return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dec(x)])) : v;
  const [t, x] = v;
  if (t === 1) return x.map(dec);
  if (t === 0) return dec(x);
  return x;
};
const islands = [...html.matchAll(/<astro-island[^>]*component-url="([^"]*)"[^>]*props="([^"]*)"/g)];
const out = {};
for (const [, url, props] of islands) {
  const raw = JSON.parse(unesc(props));
  out[path.basename(url)] = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, dec(v)]));
}
const dest = path.join(path.dirname(process.argv[2]), 'site-data.json');
fs.writeFileSync(dest, JSON.stringify(out, null, 1));
console.log(Object.keys(out), fs.statSync(dest).size);
