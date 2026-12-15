import { describe, expect, it } from 'vitest';
import { strumFrequencies, voicingMidi } from './guitarStrum';

describe('voicingMidi', () => {
  it('plays open C major (x32010) from A2 up, skipping the muted string', () => {
    const c = { frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0], baseFret: 1, barres: [] };
    expect(voicingMidi(c)).toEqual([null, 48, 52, 55, 60, 64]);
  });

  it('adds baseFret - 1 to fretted strings only (F barre chord at fret 1 vs. B at fret 2)', () => {
    const f = { frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1], baseFret: 1, barres: [1] };
    expect(voicingMidi(f)).toEqual([41, 48, 53, 57, 60, 65]);
    const shifted = { frets: [1, 3, 3, 2, 1, 1], fingers: [], baseFret: 2, barres: [1] };
    expect(voicingMidi(shifted)).toEqual([42, 49, 54, 58, 61, 66]);
  });

  it('keeps open strings open even when baseFret is above 1', () => {
    const v = { frets: [0, 2, 2, 0, 0, 0], fingers: [], baseFret: 5, barres: [] };
    expect(voicingMidi(v)).toEqual([40, 51, 56, 55, 59, 64]);
  });
});

describe('strumFrequencies', () => {
  it('has one frequency per sounding string, low to high, A at 440 Hz', () => {
    const am = { frets: [-1, 0, 2, 2, 1, 0], fingers: [], baseFret: 1, barres: [] };
    const freqs = strumFrequencies(am);
    expect(freqs).toHaveLength(5);
    expect(freqs[0]).toBeCloseTo(110, 3); // A2
    expect([...freqs].sort((a, b) => a - b)).toEqual(freqs);
  });
});
