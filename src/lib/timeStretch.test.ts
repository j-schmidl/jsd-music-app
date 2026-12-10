import { describe, expect, it } from 'vitest';
import { stretchLoops } from './timeStretch';

const SR = 8000;

function sine(freq: number, length: number, amp = 0.5): Float32Array {
  return new Float32Array(length).map((_, i) => amp * Math.sin((2 * Math.PI * freq * i) / SR));
}

// Frequency from rising zero crossings over a stretch of samples.
function measureFreq(buf: Float32Array, from: number, to: number): number {
  let crossings = 0;
  for (let i = from + 1; i < to; i++) if (buf[i - 1] < 0 && buf[i] >= 0) crossings++;
  return (crossings * SR) / (to - from);
}

function rms(buf: Float32Array): number {
  let s = 0;
  for (const v of buf) s += v * v;
  return Math.sqrt(s / buf.length);
}

describe('stretchLoops', () => {
  // 220 Hz for exactly 1 s: a seamless loop (220 whole cycles).
  const loop = sine(220, SR);

  it('returns exactly the requested length', () => {
    expect(stretchLoops([loop], 10000)[0].length).toBe(10000);
    expect(stretchLoops([loop], 6400)[0].length).toBe(6400);
  });

  it('keeps the pitch when slowing down and speeding up', () => {
    for (const outLength of [10000, 6400]) {
      const [out] = stretchLoops([loop], outLength);
      const f = measureFreq(out, Math.round(outLength * 0.1), Math.round(outLength * 0.9));
      expect(Math.abs(f - 220) / 220).toBeLessThan(0.02);
    }
  });

  it('keeps the loudness', () => {
    const [out] = stretchLoops([loop], 10000);
    expect(rms(out) / rms(loop)).toBeGreaterThan(0.85);
    expect(rms(out) / rms(loop)).toBeLessThan(1.15);
  });

  it('stays seamless across the loop end', () => {
    const [out] = stretchLoops([loop], 10000);
    // The step across the seam is no bigger than a normal step of the sine.
    const maxStep = (2 * Math.PI * 220 * 0.5) / SR;
    expect(Math.abs(out[0] - out[out.length - 1])).toBeLessThan(maxStep * 2);
  });

  it('moves all layers by the same plan so they stay in sync', () => {
    const a = sine(220, SR);
    const b = a.map((v) => v * 0.5);
    const [outA, outB] = stretchLoops([a, b], 9000);
    for (let i = 0; i < outA.length; i += 97) expect(outB[i]).toBeCloseTo(outA[i] * 0.5, 5);
  });

  it('copies unchanged at the same length and handles empty input', () => {
    const [same] = stretchLoops([loop], SR);
    expect(same).not.toBe(loop);
    expect(Array.from(same.subarray(0, 50))).toEqual(Array.from(loop.subarray(0, 50)));
    expect(stretchLoops([], 100)).toEqual([]);
    expect(stretchLoops([new Float32Array(0)], 100)[0].length).toBe(100);
  });

  it('never produces NaN', () => {
    const [out] = stretchLoops([new Float32Array(3000)], 4100);
    expect(out.every((v) => Number.isFinite(v))).toBe(true);
  });
});
