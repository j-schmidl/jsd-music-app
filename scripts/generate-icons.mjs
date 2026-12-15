// Renders the jsd home-screen icons to PNG via Playwright.
// Usage: npm run icons   (offline: Space Mono comes from the local @fontsource package)
//
// The whole design lives in `iconHtml()` below: swapping the icon design means
// editing that one function (and the constants above it), nothing else.
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const OUT_DIR = resolve(ROOT, 'public', 'icons');
mkdirSync(OUT_DIR, { recursive: true });

// ---- Design parameters (512x512 coordinate space, scaled per output size) ----
const BG = '#1E0032';
const INK = '#92A0F8';
const WAVE = {
  file: resolve(ROOT, 'public', 'waves', 'element_13.svg'),
  stroke: '#7A7AB0',
  strokeWidth: 7,
  opacity: 0.8,
  box: { size: 820, left: -190, top: 130 },
};
// Poster style: each line is cut `solid` px above its baseline; from there down
// it dissolves into horizontal wave stripes (`stripe` px apart).
// `sy` stretches the line vertically; `cx` centres it by its glyph box.
const STRIPE = { gap: 12, width: 7, amplitude: 3, wavelength: 170, phase: 0.35 };
const FONT = { letterSpacing: -12 };
const POSTER = {
  lines: [
    { text: 'Mu', fontSize: 215, sy: 1.2, cx: 206, baseline: 250, solid: 44 },
    { text: 'sik', fontSize: 205, sy: 1, cx: 272, baseline: 408, solid: 40 },
  ],
  waveTop: WAVE.box.top,
};
// 32 px cannot carry "Mu/sik": the favicon keeps the first letter only.
const FAVICON = {
  lines: [{ text: 'M', fontSize: 400, sy: 1.1, cx: 256, baseline: 380, solid: 90 }],
  waveTop: WAVE.box.top,
};
// Maskable icons: ink must sit inside the central 80% safe-zone circle.
const SAFE_RADIUS = 512 * 0.4;

// The brand key-visual wave with its hardcoded stroke recoloured.
const waveSvg = readFileSync(WAVE.file, 'utf8')
  .replace(/<\?xml[^>]*>/, '')
  .replace(/stroke:\s*#1e0032;/i, `stroke: ${WAVE.stroke};`)
  .replace(/stroke-width:\s*3px;/, `stroke-width: ${WAVE.strokeWidth}px;`);

// Space Mono Bold from the local @fontsource package, inlined so the page needs no network.
const fontFile = resolve(
  ROOT,
  'node_modules/@fontsource/space-mono/files/space-mono-latin-700-normal.woff2',
);
const fontData = readFileSync(fontFile).toString('base64');

// One self-contained page per icon.
function iconHtml({ size, maskable, poster }) {
  const { box } = WAVE;
  const design = { poster, maskable, SAFE_RADIUS, STRIPE, FONT, INK };
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @font-face { font-family: "Space Mono"; font-weight: 700;
                 src: url(data:font/woff2;base64,${fontData}) format("woff2"); }
    html, body { margin: 0; padding: 0; }
    body { width: ${size}px; height: ${size}px; overflow: hidden; background: ${BG}; }
    #root { position: relative; overflow: hidden; width: 512px; height: 512px;
            transform: scale(${size / 512}); transform-origin: 0 0; }
    #wave svg { position: absolute; opacity: ${WAVE.opacity};
                width: ${box.size}px; height: ${box.size}px; left: ${box.left}px; top: ${poster.waveTop}px; }
    #mark { position: absolute; inset: 0; }
  </style>
</head>
<body>
  <div id="root">
    <div id="wave">${waveSvg}</div>
    <svg id="mark" viewBox="0 0 512 512" width="512" height="512"><defs></defs><g id="lines"></g></svg>
  </div>
  <script>
    const D = ${JSON.stringify(design)};
    const NS = 'http://www.w3.org/2000/svg';
    const el = (name, attrs) => {
      const e = document.createElementNS(NS, name);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      return e;
    };
    (async () => {
      await document.fonts.load('700 200px "Space Mono"');
      if (!document.fonts.check('700 200px "Space Mono"')) {
        throw new Error('Space Mono 700 did not load');
      }
      const svg = document.getElementById('mark');
      const defs = svg.querySelector('defs');
      const lines = document.getElementById('lines');
      D.poster.lines.forEach((L, i) => {
        const g = el('g', { mask: 'url(#cut' + i + ')' });
        const t = el('text', {
          'font-family': 'Space Mono', 'font-weight': 700, 'font-size': L.fontSize,
          'letter-spacing': D.FONT.letterSpacing, fill: D.INK,
          transform: 'scale(1,' + L.sy + ')',
        });
        t.textContent = L.text;
        g.appendChild(t);
        lines.appendChild(g);
        // Centre horizontally by the glyph box, baseline in unscaled units.
        const bb = t.getBBox();
        t.setAttribute('x', L.cx - bb.width / 2 - bb.x);
        t.setAttribute('y', L.baseline / L.sy);

        // Mask: solid above the cut, wave stripes below it.
        const cut = L.baseline - L.solid;
        const mask = el('mask', { id: 'cut' + i, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 512, height: 512 });
        mask.appendChild(el('rect', { width: 512, height: cut, fill: '#fff' }));
        const S = D.STRIPE;
        for (let y = cut + S.gap / 2, k = 0; y < 512; y += S.gap, k++) {
          let d = '';
          for (let x = -10; x <= 522; x += 4) {
            const yy = y + S.amplitude * Math.sin((2 * Math.PI * x) / S.wavelength + k * S.phase);
            d += (d ? ' L' : 'M') + x + ' ' + yy.toFixed(1);
          }
          mask.appendChild(el('path', { d, stroke: '#fff', 'stroke-width': S.width, fill: 'none' }));
        }
        defs.appendChild(mask);
      });
      if (D.maskable) {
        // Shrink about the ink centre until its box corners fit the safe circle.
        const b = lines.getBBox();
        const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
        const k = Math.min(1, D.SAFE_RADIUS / Math.hypot(b.width / 2, b.height / 2));
        lines.setAttribute('transform',
          'translate(256 256) scale(' + k + ') translate(' + -cx + ' ' + -cy + ')');
      }
      document.body.dataset.ready = '1';
    })();
  </script>
</body>
</html>`;
}

const targets = [
  { name: 'apple-touch-icon.png', size: 180, poster: POSTER },
  { name: 'icon-192.png', size: 192, poster: POSTER },
  { name: 'icon-512.png', size: 512, poster: POSTER },
  { name: 'icon-maskable-512.png', size: 512, poster: POSTER, maskable: true },
  { name: 'favicon-32.png', size: 32, poster: FAVICON },
];

const browser = await chromium.launch();
try {
  for (const { name, size, poster, maskable = false } of targets) {
    const ctx = await browser.newContext({
      viewport: { width: size, height: size },
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();
    await page.setContent(iconHtml({ size, maskable, poster }), { waitUntil: 'load' });
    await page.waitForSelector('body[data-ready="1"]', { timeout: 10000 });
    await page.screenshot({ path: resolve(OUT_DIR, name), type: 'png', omitBackground: false });
    await ctx.close();
    console.log(`wrote ${name} (${size}x${size}${maskable ? ' maskable' : ''})`);
  }
} finally {
  await browser.close();
}
