import { describe, expect, it } from 'vitest';
import {
  COMMON_PROGRESSIONS,
  chordsForVariant,
  describeProgression,
  diatonicChords,
  diatonicSevenths,
  diatonicSus,
  keyLabel,
  keysFor,
  parseKeySettings,
} from './keyChords';
import { KEYS, MINOR_KEYS, noteSemi } from './scales';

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

const sevenths = (tonic: string, mode: 'major' | 'minor') => diatonicSevenths(tonic, mode);
const susNames = (tonic: string, mode: 'major' | 'minor') =>
  diatonicSus(tonic, mode).map((c) => c.name);

describe('diatonicSevenths', () => {
  it('C major: Cmaj7 Dm7 Em7 Fmaj7 G7 Am7 Bm7b5 with the roman numerals Imaj7 … viiø7', () => {
    const c = sevenths('C', 'major');
    expect(c.map((x) => x.name)).toEqual(['Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7', 'Am7', 'Bm7b5']);
    expect(c.map((x) => x.roman)).toEqual(['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viiø7']);
    expect(c[4].notes).toEqual(['G', 'B', 'D', 'F']);
    expect(c[6].notes).toEqual(['B', 'D', 'F', 'A']);
    expect(c.map((x) => x.degree)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('A minor: Am7 Bm7b5 Cmaj7 Dm7 Em7 Fmaj7 G7 with i7 iiø7 IIImaj7 iv7 v7 VImaj7 VII7', () => {
    const c = sevenths('A', 'minor');
    expect(c.map((x) => x.name)).toEqual(['Am7', 'Bm7b5', 'Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7']);
    expect(c.map((x) => x.roman)).toEqual(['i7', 'iiø7', 'IIImaj7', 'iv7', 'v7', 'VImaj7', 'VII7']);
  });

  it('Eb major (flat key) spells with flats', () => {
    const c = sevenths('Eb', 'major');
    expect(c.map((x) => x.name)).toEqual(['Ebmaj7', 'Fm7', 'Gm7', 'Abmaj7', 'Bb7', 'Cm7', 'Dm7b5']);
    expect(c[0].notes).toEqual(['Eb', 'G', 'Bb', 'D']);
    expect(c[4].notes).toEqual(['Bb', 'D', 'F', 'Ab']);
    expect(c[6].notes).toEqual(['D', 'F', 'Ab', 'C']);
  });

  it('E major (sharp key) spells with sharps', () => {
    const c = sevenths('E', 'major');
    expect(c.map((x) => x.name)).toEqual([
      'Emaj7',
      'F#m7',
      'G#m7',
      'Amaj7',
      'B7',
      'C#m7',
      'D#m7b5',
    ]);
    expect(c[4].notes).toEqual(['B', 'D#', 'F#', 'A']);
    expect(c[6].notes).toEqual(['D#', 'F#', 'A', 'C#']);
  });

  it('has exactly one dominant seventh and one half-diminished chord in every key', () => {
    for (const mode of ['major', 'minor'] as const) {
      for (const tonic of keysFor(mode)) {
        const types = sevenths(tonic, mode).map((c) => c.type.id);
        expect(types.filter((t) => t === 'dom7')).toHaveLength(1);
        expect(types.filter((t) => t === 'm7b5')).toHaveLength(1);
        expect(types.filter((t) => t === 'maj7')).toHaveLength(2);
        expect(types.filter((t) => t === 'min7')).toHaveLength(3);
      }
    }
  });
});

describe('diatonicSus — only chords whose notes are all in the key', () => {
  it('C major keeps Esus4 and Fsus2, drops Esus2, Fsus4 and both Bsus', () => {
    const n = susNames('C', 'major');
    expect(n).toEqual([
      'Csus2',
      'Csus4',
      'Dsus2',
      'Dsus4',
      'Esus4',
      'Fsus2',
      'Gsus2',
      'Gsus4',
      'Asus2',
      'Asus4',
    ]);
    expect(n).not.toContain('Esus2');
    expect(n).not.toContain('Fsus4');
    expect(n.some((x) => x.startsWith('B'))).toBe(false);
  });

  it('A minor: the same notes, shifted (Bsus has none, Fsus4 and Esus2 are out)', () => {
    expect(susNames('A', 'minor')).toEqual([
      'Asus2',
      'Asus4',
      'Csus2',
      'Csus4',
      'Dsus2',
      'Dsus4',
      'Esus4',
      'Fsus2',
      'Gsus2',
      'Gsus4',
    ]);
  });

  it('Eb major (flat key)', () => {
    expect(susNames('Eb', 'major')).toEqual([
      'Ebsus2',
      'Ebsus4',
      'Fsus2',
      'Fsus4',
      'Gsus4',
      'Absus2',
      'Bbsus2',
      'Bbsus4',
      'Csus2',
      'Csus4',
    ]);
    const bb = diatonicSus('Eb', 'major').find((c) => c.name === 'Bbsus4')!;
    expect(bb.notes).toEqual(['Bb', 'Eb', 'F']);
  });

  it('E major (sharp key)', () => {
    expect(susNames('E', 'major')).toEqual([
      'Esus2',
      'Esus4',
      'F#sus2',
      'F#sus4',
      'G#sus4',
      'Asus2',
      'Bsus2',
      'Bsus4',
      'C#sus2',
      'C#sus4',
    ]);
    const cs = diatonicSus('E', 'major').find((c) => c.name === 'C#sus2')!;
    expect(cs.notes).toEqual(['C#', 'D#', 'G#']);
  });

  it('labels sus chords with their degree and keeps the degree function', () => {
    const c = diatonicSus('C', 'major');
    const esus4 = c.find((x) => x.name === 'Esus4')!;
    expect(esus4.degree).toBe(3);
    expect(esus4.roman).toBe('IIIsus4');
    expect(esus4.func).toBe('Dominantparallele');
  });

  it('every shown note is a note of the key, in every key', () => {
    for (const mode of ['major', 'minor'] as const) {
      for (const tonic of keysFor(mode)) {
        const scale = diatonicChords(tonic, mode).map((c) => noteSemi(c.root));
        for (const c of diatonicSus(tonic, mode)) {
          for (const n of c.notes) expect(scale).toContain(noteSemi(n));
        }
      }
    }
  });
});

describe('chordsForVariant and parseKeySettings', () => {
  it('picks the list for the variant', () => {
    expect(chordsForVariant('C', 'major', 'triads').map((c) => c.name)[0]).toBe('C');
    expect(chordsForVariant('C', 'major', 'sevenths').map((c) => c.name)[0]).toBe('Cmaj7');
    expect(chordsForVariant('C', 'major', 'sus').map((c) => c.name)[0]).toBe('Csus2');
  });

  it('loads settings saved before the variant existed with Dreiklänge', () => {
    expect(parseKeySettings('{"mode":"minor","tonic":"A"}')).toEqual({
      mode: 'minor',
      tonic: 'A',
      variant: 'triads',
    });
  });

  it('keeps a stored variant and rejects unknown ones', () => {
    expect(parseKeySettings('{"mode":"major","tonic":"E","variant":"sevenths"}').variant).toBe(
      'sevenths',
    );
    expect(parseKeySettings('{"mode":"major","tonic":"E","variant":"nope"}').variant).toBe(
      'triads',
    );
  });

  it('falls back to C major / Dreiklänge for missing or broken storage', () => {
    const fallback = { mode: 'major', tonic: 'C', variant: 'triads' };
    expect(parseKeySettings(null)).toEqual(fallback);
    expect(parseKeySettings('not json')).toEqual(fallback);
    expect(parseKeySettings('42')).toEqual(fallback);
  });
});
