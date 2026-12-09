import { describe, expect, it } from 'vitest';
import {
  EQUAL_TEMPERAMENT,
  decodeTemperament,
  encodeTemperament,
  formatCents,
  justOffsetCents,
  keyName,
  temperString,
  type Temperament,
} from './intonation';
import { NOTE_NAMES, TUNINGS, makeString } from './tuning';

describe('justOffsetCents — C major', () => {
  const cases: [Parameters<typeof justOffsetCents>[0], number][] = [
    ['C', 0],
    ['D', 3.91], // 9/8
    ['E', -13.69], // 5/4: the pure major third sits 14 cents low
    ['F', -1.96], // 4/3
    ['G', 1.96], // 3/2
    ['A', -15.64], // 5/3: the pure major sixth sits 16 cents low
    ['B', -11.73], // 15/8
  ];
  for (const [note, cents] of cases) {
    it(`${note} is ${cents} cents from equal temperament`, () => {
      expect(justOffsetCents(note, 'C', 'major')).toBeCloseTo(cents, 2);
    });
  }
});

describe('justOffsetCents — key handling', () => {
  it('leaves the tonic at 0 in every key and mode', () => {
    for (const tonic of NOTE_NAMES) {
      expect(justOffsetCents(tonic, tonic, 'major')).toBeCloseTo(0, 9);
      expect(justOffsetCents(tonic, tonic, 'minor')).toBeCloseTo(0, 9);
    }
  });

  it('depends only on the interval above the tonic', () => {
    // The major third of E is G#, of A is C#: both 14 cents low.
    expect(justOffsetCents('G#', 'E', 'major')).toBeCloseTo(-13.69, 2);
    expect(justOffsetCents('C#', 'A', 'major')).toBeCloseTo(-13.69, 2);
  });

  it('tunes the minor seventh as 16/9 in major and 9/5 in minor', () => {
    expect(justOffsetCents('A#', 'C', 'major')).toBeCloseTo(-3.91, 2);
    expect(justOffsetCents('G', 'A', 'minor')).toBeCloseTo(17.6, 2);
  });

  it('keeps the minor third of a minor key 16 cents high (6/5)', () => {
    expect(justOffsetCents('C', 'A', 'minor')).toBeCloseTo(15.64, 2);
  });

  it('never moves a note by more than 18 cents', () => {
    for (const tonic of NOTE_NAMES) {
      for (const note of NOTE_NAMES) {
        for (const mode of ['major', 'minor'] as const) {
          expect(Math.abs(justOffsetCents(note, tonic, mode))).toBeLessThan(18);
        }
      }
    }
  });
});

describe('temperString', () => {
  const eMajor: Temperament = { kind: 'just', tonic: 'E', mode: 'major' };

  it('returns the string unchanged in equal temperament', () => {
    const a2 = makeString('A', 2);
    expect(temperString(a2, EQUAL_TEMPERAMENT)).toBe(a2);
  });

  it('retunes standard tuning for E major: G string +16, B string +2 cents', () => {
    const tuned = TUNINGS[0].strings.map((s) => temperString(s, eMajor));
    expect(tuned.map((s) => Math.round(s.offsetCents!))).toEqual([0, -2, -4, 16, 2, 0]);
    // Ids stay the same so a pinned string keeps matching.
    expect(tuned.map((s) => s.id)).toEqual(TUNINGS[0].strings.map((s) => s.id));
  });

  it('moves the frequency by exactly the offset', () => {
    const gSharp = makeString('G#', 3);
    const tuned = temperString(gSharp, eMajor);
    expect(1200 * Math.log2(tuned.freq / gSharp.freq)).toBeCloseTo(-13.69, 2);
  });
});

describe('labels and storage format', () => {
  it('spells keys conventionally', () => {
    expect(keyName('E', 'major')).toBe('E-Dur');
    expect(keyName('A#', 'major')).toBe('Bb-Dur');
    expect(keyName('C#', 'major')).toBe('Db-Dur');
    expect(keyName('C#', 'minor')).toBe('C#-Moll');
  });

  it('formats cents with sign and typographic minus', () => {
    expect(formatCents(-13.69)).toBe('−14');
    expect(formatCents(15.64)).toBe('+16');
    expect(formatCents(0.2)).toBe('±0');
  });

  it('round-trips through encode/decode', () => {
    const t: Temperament = { kind: 'just', tonic: 'F#', mode: 'minor' };
    expect(decodeTemperament(encodeTemperament(t))).toEqual(t);
    expect(decodeTemperament(encodeTemperament(EQUAL_TEMPERAMENT))).toEqual(EQUAL_TEMPERAMENT);
  });

  it('falls back to equal temperament for anything unknown', () => {
    for (const bad of [null, '', 'just', 'just:major:H', 'just:dorian:C', 'pythagorean']) {
      expect(decodeTemperament(bad)).toEqual(EQUAL_TEMPERAMENT);
    }
  });
});
