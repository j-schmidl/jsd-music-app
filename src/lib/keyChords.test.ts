import { describe, expect, it } from 'vitest';
import {
  COMMON_PROGRESSIONS,
  describeProgression,
  diatonicChords,
  keyLabel,
  keysFor,
} from './keyChords';
import { KEYS, MINOR_KEYS } from './scales';

const names = (tonic: string, mode: 'major' | 'minor') =>
  diatonicChords(tonic, mode).map((c) => c.name);
const romans = (tonic: string, mode: 'major' | 'minor') =>
  diatonicChords(tonic, mode).map((c) => c.roman);

describe('diatonicChords — major keys', () => {
  it('C major = C Dm Em F G Am Bdim', () => {
    expect(names('C', 'major')).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);
  });

  it('numbers the degrees 1–7 and labels them I ii iii IV V vi vii°', () => {
    const chords = diatonicChords('C', 'major');
    expect(chords.map((c) => c.degree)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(chords.map((c) => c.roman)).toEqual(['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']);
  });

  it('spells the chord tones from the scale (G major: D = D F# A)', () => {
    const chords = diatonicChords('G', 'major');
    expect(chords.map((c) => c.name)).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim']);
    expect(chords[4].notes).toEqual(['D', 'F#', 'A']);
    expect(chords[6].notes).toEqual(['F#', 'A', 'C']);
  });

  it('keeps key-correct spelling in sharp keys (F# major ends on E# dim)', () => {
    const chords = diatonicChords('F#', 'major');
    expect(chords[6].name).toBe('E#dim');
    expect(chords[6].notes).toEqual(['E#', 'G#', 'B']);
  });

  it('uses flats in flat keys (Bb major = Bb Cm Dm Eb F Gm Adim)', () => {
    expect(names('Bb', 'major')).toEqual(['Bb', 'Cm', 'Dm', 'Eb', 'F', 'Gm', 'Adim']);
  });

  it('every major key follows the Dur–Moll–Moll–Dur–Dur–Moll–vermindert pattern', () => {
    for (const key of KEYS) {
      expect(romans(key, 'major')).toEqual(['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']);
    }
  });

  it('names the main functions', () => {
    const chords = diatonicChords('C', 'major');
    expect(chords[0].func).toBe('Tonika');
    expect(chords[3].func).toBe('Subdominante');
    expect(chords[4].func).toBe('Dominante');
    expect(chords[5].func).toBe('Tonikaparallele');
  });
});

describe('diatonicChords — minor keys (natural minor)', () => {
  it('A minor = Am Bdim C Dm Em F G', () => {
    expect(names('A', 'minor')).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G']);
  });

  it('labels the degrees i ii° III iv v VI VII in every minor key', () => {
    for (const key of MINOR_KEYS) {
      expect(romans(key, 'minor')).toEqual(['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII']);
    }
  });

  it('a minor key shares its chords with the relative major', () => {
    const minor = names('E', 'minor');
    const major = names('G', 'major');
    expect([...minor].sort()).toEqual([...major].sort());
  });
});

describe('keys and labels', () => {
  it('offers the major tonics for Dur and the minor tonics for Moll', () => {
    expect(keysFor('major')).toBe(KEYS);
    expect(keysFor('minor')).toBe(MINOR_KEYS);
  });

  it('formats the key name in German', () => {
    expect(keyLabel('C', 'major')).toBe('C-Dur');
    expect(keyLabel('F#', 'minor')).toBe('F#-Moll');
  });
});

describe('describeProgression', () => {
  it('renders I–V–vi–IV in C major as C – G – Am – F', () => {
    const chords = diatonicChords('C', 'major');
    expect(describeProgression(chords, [1, 5, 6, 4])).toEqual({
      romans: 'I – V – vi – IV',
      names: 'C – G – Am – F',
    });
  });

  it('only references degrees 1–7', () => {
    for (const list of Object.values(COMMON_PROGRESSIONS)) {
      for (const degrees of list) {
        for (const d of degrees) {
          expect(d).toBeGreaterThanOrEqual(1);
          expect(d).toBeLessThanOrEqual(7);
        }
      }
    }
  });
});
