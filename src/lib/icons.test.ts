import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..', '..');
const ICONS = resolve(ROOT, 'public', 'icons');

// PNG layout: 8-byte signature, then the IHDR chunk (length, type, data).
function ihdr(file: string) {
  const buf = readFileSync(resolve(ICONS, file));
  expect(buf.subarray(1, 4).toString('latin1')).toBe('PNG');
  expect(buf.subarray(12, 16).toString('latin1')).toBe('IHDR');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), colorType: buf[25] };
}

describe('home-screen icons', () => {
  const sizes: Record<string, number> = {
    'apple-touch-icon.png': 180,
    'icon-192.png': 192,
    'icon-512.png': 512,
    'icon-maskable-512.png': 512,
    'favicon-32.png': 32,
  };

  it.each(Object.entries(sizes))('%s is a %ipx square', (file, size) => {
    const { width, height } = ihdr(file);
    expect({ width, height }).toEqual({ width: size, height: size });
  });

  it('apple-touch-icon has no alpha channel (iOS paints transparency black)', () => {
    // PNG colour type 4 = grey+alpha, 6 = RGBA.
    expect([4, 6]).not.toContain(ihdr('apple-touch-icon.png').colorType);
  });

  it('every icon link in index.html points at an existing file under public/', () => {
    const html = readFileSync(resolve(ROOT, 'index.html'), 'utf8');
    const hrefs = [...html.matchAll(/<link\s[^>]*rel="(?:apple-touch-icon|icon)"[^>]*>/g)].map(
      (m) => /href="([^"]+)"/.exec(m[0])?.[1],
    );
    expect(hrefs.length).toBeGreaterThanOrEqual(2);
    for (const href of hrefs) {
      expect(href, 'link without href').toBeTruthy();
      expect(existsSync(resolve(ROOT, 'public', href!.replace(/^\//, ''))), href).toBe(true);
    }
  });
});
