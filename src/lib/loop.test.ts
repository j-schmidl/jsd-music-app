import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOOP_SETTINGS,
  captureDone,
  captureGain,
  foldChunk,
  formatBpm,
  formatLoopLength,
  loopFrames,
  measureRoundTrip,
  mixLayers,
  mod,
  normalizeLoopSettings,
  peakOf,
  renderClickTrack,
  rescaleBeats,
  resample,
  tempoForLoop,
  type CaptureWindow,
} from './loop';

const win = (over: Partial<CaptureWindow> = {}): CaptureWindow => ({
  startFrame: 100,
  endFrame: 200,
  tailFrames: 50,
  preRollFrames: 0,
  fadeInFrames: 0,
  ...over,
});

describe('mod', () => {
  it('wraps negative numbers into [0, m)', () => {
    expect(mod(-1, 10)).toBe(9);
    expect(mod(23, 10)).toBe(3);
  });
});

describe('captureGain', () => {
  it('is 0 before the start and 1 inside the take', () => {
    expect(captureGain(99, win())).toBe(0);
    expect(captureGain(100, win())).toBe(1);
    expect(captureGain(199, win())).toBe(1);
  });

  it('keeps the first 60 % of the tail at full level, then fades to 0', () => {
    expect(captureGain(200, win())).toBe(1);
    expect(captureGain(229, win())).toBe(1);
    const mid = captureGain(240, win());
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(captureGain(249, win())).toBeLessThan(0.05);
    expect(captureGain(250, win())).toBe(0);
  });

  it('stays open while the take has no end yet', () => {
    expect(captureGain(10_000, win({ endFrame: null }))).toBe(1);
  });

  it('keeps a pre-roll (pickup) and fades it in', () => {
    const w = win({ preRollFrames: 20, fadeInFrames: 10 });
    expect(captureGain(79, w)).toBe(0);
    expect(captureGain(80, w)).toBe(0);
    expect(captureGain(85, w)).toBeCloseTo(0.5, 5);
    expect(captureGain(90, w)).toBe(1);
  });

  it('reports a capture done only after its tail', () => {
    expect(captureDone(249, win())).toBe(false);
    expect(captureDone(250, win())).toBe(true);
    expect(captureDone(1e9, win({ endFrame: null }))).toBe(false);
  });
});

describe('foldChunk', () => {
  it('places audio at its loop position relative to the anchor', () => {
    const loop = new Float32Array(10);
    // Player frames 1003..1005 with anchor 1000 → loop positions 3..5.
    foldChunk(loop, [1, 2, 3], 1003, 1000, win({ startFrame: 0, endFrame: null }));
    expect(Array.from(loop)).toEqual([0, 0, 0, 1, 2, 3, 0, 0, 0, 0]);
  });

  it('wraps what rings past the loop end onto the loop start', () => {
    const loop = new Float32Array(10);
    const w = win({ startFrame: 0, endFrame: 10, tailFrames: 100 });
    // Frames 8..12: the last two land at 8, 9 and the ring-out at 0, 1, 2.
    foldChunk(loop, [1, 1, 1, 1, 1], 8, 0, w);
    expect(Array.from(loop)).toEqual([1, 1, 1, 0, 0, 0, 0, 0, 1, 1]);
  });

  it('sums an overdub that runs over several passes (sound on sound)', () => {
    const loop = new Float32Array(4);
    const w = win({ startFrame: 0, endFrame: null });
    foldChunk(loop, new Array(12).fill(0.25), 0, 0, w);
    expect(Array.from(loop)).toEqual([0.75, 0.75, 0.75, 0.75]);
  });

  it('applies the window: nothing before the start, faded tail', () => {
    const loop = new Float32Array(100);
    const w = win({ startFrame: 10, endFrame: 20, tailFrames: 10 });
    foldChunk(loop, new Array(40).fill(1), 0, 0, w);
    expect(loop[9]).toBe(0);
    expect(loop[10]).toBe(1);
    expect(loop[19]).toBe(1);
    expect(loop[25]).toBe(1); // still in the held part of the tail
    expect(loop[29]).toBeGreaterThan(0);
    expect(loop[29]).toBeLessThan(0.2);
    expect(loop[30]).toBe(0);
  });
});

describe('mixLayers / peakOf', () => {
  it('sums unmuted layers', () => {
    const a = { samples: new Float32Array([0.5, 0.5]) };
    const b = { samples: new Float32Array([0.25, -0.5]) };
    const c = { samples: new Float32Array([1, 1]), muted: true };
    expect(Array.from(mixLayers([a, b, c], 2))).toEqual([0.75, 0]);
  });

  it('finds the absolute peak', () => {
    expect(peakOf([0.1, -0.8, 0.3])).toBeCloseTo(0.8, 6);
  });
});

describe('loopFrames', () => {
  it('16 beats at 120 BPM are 8 s', () => {
    expect(loopFrames(120, 16, 48000)).toBe(384000);
  });
});

describe('tempoForLoop', () => {
  it('adapts a set tempo to what was actually played (whole bars)', () => {
    // Player set 100 BPM but the 4-bar loop took 10 s → 96 BPM.
    expect(tempoForLoop(10, 4, 100)).toEqual({ bpm: 96, beats: 16 });
  });

  it('uses a detected tempo to count the beats', () => {
    const t = tempoForLoop(6.4, 4, 74);
    expect(t.beats).toBe(8);
    expect(t.bpm).toBeCloseTo(75, 6);
  });

  it('keeps an odd beat count when whole bars would be too far off', () => {
    const t = tempoForLoop(6, 4, 100); // 10 beats; 8 or 12 would be 20 % off
    expect(t.beats).toBe(10);
    expect(t.bpm).toBeCloseTo(100, 6);
  });

  it('without a prior picks 1/2/4/8/16 bars landing near 100 BPM', () => {
    const t = tempoForLoop(9.6, 4, null);
    expect(t.beats).toBe(16);
    expect(t.bpm).toBeCloseTo(100, 6);
    const short = tempoForLoop(3.2, 4, null); // 4 beats → 75 BPM, 8 beats → 150
    expect(short.beats).toBe(4);
    expect(short.bpm).toBeCloseTo(75, 6);
  });

  it('halves and doubles the counted pulse', () => {
    const doubled = rescaleBeats({ bpm: 75, beats: 8 }, 2, 6.4);
    expect(doubled.beats).toBe(16);
    expect(doubled.bpm).toBeCloseTo(150, 6);
    const halved = rescaleBeats({ bpm: 75, beats: 8 }, 0.5, 6.4);
    expect(halved.beats).toBe(4);
    expect(halved.bpm).toBeCloseTo(37.5, 6);
  });
});

describe('renderClickTrack', () => {
  it('puts one click per beat, accent louder on the bar', () => {
    const sr = 8000;
    const track = renderClickTrack(sr * 2, 4, 2, sr); // 4 beats in 2 s
    const at = (b: number) => Math.round((b * sr * 2) / 4);
    for (let b = 0; b < 4; b++) {
      expect(peakOf(track.subarray(at(b), at(b) + 300))).toBeGreaterThan(0.2);
    }
    // Silence between clicks.
    expect(peakOf(track.subarray(at(0) + 2000, at(1) - 10))).toBe(0);
    expect(peakOf(track.subarray(at(0), at(0) + 300))).toBeGreaterThan(
      peakOf(track.subarray(at(1), at(1) + 300)),
    );
  });
});

describe('resample', () => {
  it('converts length and keeps a slow ramp intact', () => {
    const input = new Float32Array(441).map((_, i) => i / 441);
    const out = resample(input, 44100, 48000);
    expect(out.length).toBe(480);
    expect(out[240]).toBeCloseTo(0.5, 2);
  });

  it('returns the input untouched at the same rate', () => {
    const input = new Float32Array([1, 2, 3]);
    expect(resample(input, 48000, 48000)).toBe(input);
  });
});

describe('formatBpm', () => {
  it('shows whole tempos plainly and others with one decimal comma', () => {
    expect(formatBpm(100)).toBe('100');
    expect(formatBpm(92.44)).toBe('92,4');
    expect(formatBpm(119.97)).toBe('120');
  });
});

describe('formatLoopLength', () => {
  it('formats seconds with a decimal comma', () => {
    expect(formatLoopLength(9.6)).toBe('9,6 s');
    expect(formatLoopLength(64)).toBe('1:04,0');
  });
});

describe('measureRoundTrip', () => {
  // A quiet, deterministic noise floor with short clicks `delay` frames after
  // each scheduled click frame.
  const take = (length: number, clicks: number[], delay: number, missing: number[] = []) => {
    const rec = new Float32Array(length);
    let seed = 1;
    for (let i = 0; i < length; i++) {
      seed = (seed * 16807) % 2147483647;
      rec[i] = ((seed / 2147483647) * 2 - 1) * 0.005;
    }
    clicks.forEach((c, k) => {
      if (missing.includes(k)) return;
      for (let i = 0; i < 40; i++) rec[c + delay + i] += 0.3 * Math.exp(-i / 10);
    });
    return rec;
  };
  const clicks = [4000, 8000, 12000, 16000, 20000];

  it('finds the delay between the played and the recorded clicks', () => {
    expect(measureRoundTrip(take(24000, clicks, 1234), clicks, 3000, 100)).toBe(1234);
  });

  it('copes with a click that was not heard', () => {
    expect(measureRoundTrip(take(24000, clicks, 800, [2]), clicks, 3000, 100)).toBe(800);
  });

  it('gives up when most clicks are missing', () => {
    expect(measureRoundTrip(take(24000, clicks, 800, [0, 1, 3]), clicks, 3000, 100)).toBeNull();
  });

  it('gives up on silence', () => {
    expect(measureRoundTrip(new Float32Array(24000), clicks, 3000, 100)).toBeNull();
  });
});

describe('normalizeLoopSettings', () => {
  it('falls back to the defaults for garbage', () => {
    expect(normalizeLoopSettings(null)).toEqual(DEFAULT_LOOP_SETTINGS);
    expect(normalizeLoopSettings('x')).toEqual(DEFAULT_LOOP_SETTINGS);
  });

  it('keeps valid values and clamps or rejects the rest', () => {
    const s = normalizeLoopSettings({
      mode: 'fixed',
      bpm: 500,
      beatsPerBar: 5,
      bars: 8,
      click: true,
      tailSec: 4,
      latencyMs: -999,
    });
    expect(s).toEqual({
      mode: 'fixed',
      bpm: 240,
      beatsPerBar: 4,
      bars: 8,
      click: true,
      tailSec: 4,
      latencyMs: -200,
    });
  });
});
