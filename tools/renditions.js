// Download the CDN renditions the original actually displays (1x and 2x picks of its srcset)
// and rewrite index.html images as <picture> with the same srcset/sizes, so rendering is identical.
// Full-resolution originals stay as the <img> fallback (non-AVIF browsers) and in the lightbox.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'img', 'r');
fs.mkdirSync(OUT, { recursive: true });
const ACCEPT = 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'; // what Chrome sends

const NAMES = {
  'imagen_hero-93QxVM6oBIZOmrSL.png': 'hero',
  'recurso-1-3x-8-oeMLymGqMZUM6ZCh.png': 'nota-1-miras-alrededor',
  'recurso-3-3x-uFlEYwYmLwRykJhD.png': 'nota-2-mas-seguro',
  'recurso-2-3x-HgRrzn0yUiAGIEQP.png': 'nota-3-la-comida',
  'mesa-de-trabajo-12-cgaIQ3tN6ROo4iDW.png': 'foto-2021',
  'mesa-de-trabajo-22-4xREWn9tOPAYzZV8.png': 'foto-2024',
  'mesa-de-trabajo-32-Ed1utBBOkLH8zWlS.png': 'foto-2026-auditorio',
  'mesa-de-trabajo-321-2UGxwVnH5OqVY3c4.png': 'foto-2026-sillon',
  'recurso-7-3x-4HmhapUoLtJ0kDV4.png': 'burbuja-sillon',
  'recurso-6-3x-cOAnUsO7I46NpVr3.png': 'burbuja-nube',
  'recurso-5-3x-fDoyV1WR1quT02nT.png': 'burbuja-plato',
};

// Same pick rule as the browser: smallest density >= DPR, else the largest.
function pick(entries, sizePx, dpr) {
  const withD = entries.map((e) => ({ ...e, d: e.w / sizePx }));
  const ok = withD.filter((e) => e.d >= dpr).sort((a, b) => a.d - b.d);
  return ok[0] || withD.sort((a, b) => b.d - a.d)[0];
}

// The CDN answers AVIF or WebP depending on the rendition; keep whatever Chrome would get.
// Returns the saved file name (extension from the real content type).
async function download(url, base) {
  const existing = ['avif', 'webp', 'png', 'jpeg'].map((x) => `${base}.${x}`).find((f) => fs.existsSync(path.join(OUT, f)));
  if (existing) return existing;
  const res = await fetch(url, { headers: { Accept: ACCEPT } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const ext = res.headers.get('content-type').split('/')[1];
  fs.writeFileSync(path.join(OUT, `${base}.${ext}`), Buffer.from(await res.arrayBuffer()));
  return `${base}.${ext}`;
}
const typeOf = (files) => (files.some((f) => f.endsWith('.avif')) ? 'image/avif' : files.every((f) => f.endsWith('.webp')) ? 'image/webp' : '');

(async () => {
  const html = fs.readFileSync(path.join(ROOT, 'reference', 'raw', 'home.html'), 'utf8');
  const imgs = [...html.matchAll(/<img[^>]*>/g)].map((m) => m[0]).filter((t) => /srcset=/.test(t));
  const plan = {};
  const manifest = [];
  for (const tag of imgs) {
    const get = (re) => (tag.match(re) || [])[1];
    const file = get(/ src="[^"]*\/([^/"]+)"/);
    const name = NAMES[file];
    const sizes = get(/sizes="([^"]*)"/);
    const entries = get(/srcset="([^"]*)"/).split(/,(?=https:)/).map((s) => {
      const [url, w] = s.trim().split(/\s+/);
      const [, cw, ch] = url.match(/w=(\d+),h=(\d+)/);
      return { url, w: parseInt(w, 10), base: `${name}-${cw}x${ch}` };
    });
    plan[name] ||= {};
    const variant = plan[name].desktop ? 'mobile' : 'desktop'; // original lists desktop first, then mobile
    const sizePx = variant === 'desktop' ? +sizes.match(/(\d+)px,/)[1] : +sizes.match(/,\s*(\d+)px/)[1];
    const chosen = [...new Map([1, 2].map((d) => pick(entries, sizePx, d)).map((e) => [e.url, e])).values()];
    for (const e of chosen) {
      e.file = await download(e.url, e.base);
      manifest.push({ file: `assets/img/r/${e.file}`, source: e.url });
    }
    plan[name][variant] = { sizes, type: typeOf(chosen.map((e) => e.file)), srcset: chosen.map((e) => `/assets/img/r/${e.file} ${e.w}w`).join(', '), w: get(/ width="(\d+)"/), h: get(/ height="(\d+)"/) };
  }

  // Testimonials: the original shows the 1920px rendition (no srcset).
  const slides = [['mesa-de-trabajo-4231-lkPBEN7gbjU6I4bx.jpg', 1], ['mesa-de-trabajo-3231-4XNLOmWr6wrtFCz4.jpg', 2], ['mesa-de-trabajo-2231-5l9dLkfYeZe9slfM.jpg', 3], ['mesa-de-trabajo-1231-Rw54sQyagMfEuVJd.jpg', 4]];
  for (const [f, i] of slides) {
    const url = `https://assets.zyrosite.com/cdn-cgi/image/format=auto,w=1920,fit=crop/ikNzv8EcjYeqo3H4/${f}`;
    const file = await download(url, `testimonio-${i}-1920`);
    manifest.push({ file: `assets/img/r/${file}`, source: url });
    slides[i - 1].push(file);
  }

  // Rewrite index.html: each grid <img> becomes <picture> (AVIF sources + full-res fallback).
  const page = path.join(ROOT, 'index.html');
  let s = fs.readFileSync(page, 'utf8');
  for (const [name, v] of Object.entries(plan)) {
    const re = new RegExp(`<img src="/assets/img/${name}\\.png" alt="" ([^>]*)>`);
    const m = s.match(re);
    if (!m) throw new Error(`img not found: ${name}`);
    const pic = `<picture><source type="${v.mobile.type}" media="(max-width: 920px)" srcset="${v.mobile.srcset}" sizes="${v.mobile.sizes}" width="${v.mobile.w}" height="${v.mobile.h}">`
      + `<source type="${v.desktop.type}" srcset="${v.desktop.srcset}" sizes="${v.desktop.sizes}" width="${v.desktop.w}" height="${v.desktop.h}">`
      + `<img src="/assets/img/${name}.png" alt="" ${m[1]}></picture>`;
    s = s.replace(re, pic);
  }
  for (const [, i, file] of slides) {
    const re = new RegExp(`<img class="slideshow__slide" src="/assets/img/testimonio-${i}\\.jpg"([^>]*)>`);
    if (!re.test(s)) throw new Error(`slide ${i}`);
    s = s.replace(re, `<picture><source type="${typeOf([file])}" srcset="/assets/img/r/${file}"><img class="slideshow__slide" src="/assets/img/testimonio-${i}.jpg"$1></picture>`);
  }
  fs.writeFileSync(page, s);
  fs.writeFileSync(path.join(ROOT, 'reference', 'renditions-manifest.json'), JSON.stringify(manifest, null, 1));
  console.log(Object.keys(plan).length, 'images,', manifest.length, 'renditions');
})();
