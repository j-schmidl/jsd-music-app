// Renders the jsd home-screen icons to PNG via Playwright.
// Usage: npm run icons   (needs network once, for the Space Mono web font)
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
const LIGHT = '#EBF0EB';
const ACCENT = '#92A0F8';
const WAVE = {
  file: resolve(ROOT, 'public', 'waves', 'element_19.svg'),
  stroke: ACCENT,
  strokeWidth: 7,
  opacity: 0.42,
  box: { width: 760, height: 800, left: -150, top: 70 },
};
const TEXT = { fontSize: 230, letterSpacing: -10, centerX: 256, baseline: 300 };
// Maskable icons: text must sit inside the central 80% safe-zone circle.
const SAFE_RADIUS = 512 * 0.4;

// The brand key-visual wave with its hardcoded stroke recoloured.
const waveSvg = readFileSync(WAVE.file, 'utf8')
  .replace(/<\?xml[^>]*>/, '')
  .replace(/stroke:\s*#1e0032;/i, `stroke: ${WAVE.stroke};`)
  .replace(/stroke-width:\s*3px;/, `stroke-width: ${WAVE.strokeWidth}px;`);

// One self-contained page per icon: jsd wordmark over the Musik wave.
function iconHtml({ size, maskable, withWave }) {
  const { box } = WAVE;
  const design = { TEXT, maskable, SAFE_RADIUS, LIGHT, ACCENT };
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <link href="https://fonts.googleapis.com/css2?family=Space+Mono:wght@700&display=block" rel="stylesheet" />
  <style>
    html, body { margin: 0; padding: 0; }
    body { width: ${size}px; height: ${size}px; overflow: hidden; background: ${BG}; }
    #root { position: relative; overflow: hidden; width: 512px; height: 512px;
            transform: scale(${size / 512}); transform-origin: 0 0; }
    #wave svg { position: absolute; opacity: ${WAVE.opacity};
                width: ${box.width}px; height: ${box.height}px; left: ${box.left}px; top: ${box.top}px; }
    #mark { position: absolute; inset: 0; }
  </style>
</head>
<body>
  <div id="root">
    <div id="wave">${withWave ? waveSvg : ''}</div>
    <svg id="mark" viewBox="0 0 512 512" width="512" height="512"></svg>
  </div>
  <script>
    const D = ${JSON.stringify(design)};
    (async () => {
      await document.fonts.load('700 200px "Space Mono"');
      await document.fonts.ready;
      const NS = 'http://www.w3.org/2000/svg';
      const svg = document.getElementById('mark');
      const t = document.createElementNS(NS, 'text');
      t.setAttribute('font-family', 'Space Mono');
      t.setAttribute('font-weight', '700');
      t.setAttribute('font-size', D.TEXT.fontSize);
      t.setAttribute('letter-spacing', D.TEXT.letterSpacing);
      for (const [txt, fill] of [['js', D.LIGHT], ['d', D.ACCENT]]) {
        const s = document.createElementNS(NS, 'tspan');
        s.textContent = txt;
        s.setAttribute('fill', fill);
        t.appendChild(s);
      }
      svg.appendChild(t);
      // Centre horizontally by the glyph bounding box.
      const bb = t.getBBox();
      t.setAttribute('x', D.TEXT.centerX - bb.width / 2 - bb.x);
      t.setAttribute('y', D.TEXT.baseline);
      if (D.maskable) {
        // Shrink about the box centre until its corners fit the safe circle,
        // then move the centre to the middle of the icon.
        const b = t.getBBox();
        const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
        const k = Math.min(1, D.SAFE_RADIUS / Math.hypot(b.width / 2, b.height / 2));
        t.setAttribute('transform',
          'translate(256 256) scale(' + k + ') translate(' + -cx + ' ' + -cy + ')');
      }
      document.body.dataset.ready = '1';
    })();
  </script>
</body>
</html>`;
}

const targets = [
  { name: 'apple-touch-icon.png', size: 180 },
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-512.png', size: 512 },
  { name: 'icon-maskable-512.png', size: 512, maskable: true },
  { name: 'favicon-32.png', size: 32 },
];

const browser = await chromium.launch();
try {
  for (const { name, size, maskable = false, withWave = true } of targets) {
    const ctx = await browser.newContext({
      viewport: { width: size, height: size },
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();
    await page.setContent(iconHtml({ size, maskable, withWave }), { waitUntil: 'networkidle' });
    await page.waitForSelector('body[data-ready="1"]');
    await page.screenshot({ path: resolve(OUT_DIR, name), type: 'png', omitBackground: false });
    await ctx.close();
    console.log(`wrote ${name} (${size}x${size}${maskable ? ' maskable' : ''})`);
  }
} finally {
  await browser.close();
}
