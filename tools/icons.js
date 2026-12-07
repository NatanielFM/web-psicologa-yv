// Save the inline social-icon SVGs of the original footer to assets/icons/.
const fs = require('fs');
const path = require('path');
const h = fs.readFileSync(path.join(__dirname, '..', 'reference', 'raw', 'home.html'), 'utf8');
const names = { instagram: 'instagram', linkedin: 'linkedin', whatsapp: 'whatsapp' };
for (const m of h.matchAll(/<a[^>]*href="([^"]*)"[^>]*class="social-icons__link[^"]*"[^>]*>([\s\S]*?)<\/a>/g)) {
  const key = Object.keys(names).find((k) => m[1].includes(k === 'whatsapp' ? 'whatsapp' : k));
  const svg = (m[2].match(/<svg[\s\S]*?<\/svg>/) || [])[0];
  if (!key || !svg) continue;
  const clean = svg.replace(/ data-v-[a-z0-9]+=""/g, '').replace(/<svg /, '<svg xmlns="http://www.w3.org/2000/svg" ');
  fs.writeFileSync(path.join(__dirname, '..', 'assets', 'icons', `${key}.svg`), clean + '\n');
  console.log(key, clean.length, clean.slice(0, 160));
  delete names[key];
}
