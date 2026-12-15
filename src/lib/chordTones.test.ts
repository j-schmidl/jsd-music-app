import { describe, expect, it } from 'vitest';
import { GUITAR_CHORDS, GUITAR_KEYS, type GuitarSuffix } from '../data/guitarChords';
import { analyzeVoicing, suffixTones } from './chordTones';
import { ROOTS, SUFFIX_CATALOG } from './chordLibrary';

const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const names = (pcs: number[]) => pcs.map((pc) => NAMES[pc]).join(',');

describe('suffixTones', () => {
  it('defines the tones of the common chords', () => {
    expect(suffixTones('major').tones).toEqual([0, 4, 7]);
    expect(suffixTones('m7b5').tones).toEqual([0, 3, 6, 10]);
    expect(suffixTones('13').tones).toEqual([0, 4, 7, 10, 2, 5, 9]);
  });

  it('gives slash entries the bass of the suffix and the tones of the chord without it', () => {
    expect(suffixTones('/E')).toMatchObject({ tones: [0, 4, 7], bass: 4 });
    expect(suffixTones('m/G#')).toMatchObject({ tones: [0, 3, 7], bass: 8 });
    expect(suffixTones('7sg')).toMatchObject({ tones: [0, 4, 7, 10], bass: 7 });
  });

  it('knows every catalog suffix and rejects others', () => {
    for (const s of SUFFIX_CATALOG) expect(() => suffixTones(s.id), s.id).not.toThrow();
    expect(() => suffixTones('nope')).toThrow();
    expect(() => suffixTones('/H')).toThrow();
  });
});

describe('analyzeVoicing', () => {
  const openC = { frets: [-1, 3, 2, 0, 1, 0], baseFret: 1 };

  it('accepts open C major: C E G, no foreign tone, root present, 5th not needed', () => {
    const a = analyzeVoicing(0, 'major', openC);
    expect(names(a.sounding)).toBe('C,E,G');
    expect(a).toMatchObject({ foreign: [], rootPresent: true, lacking: [], lowest: 0 });
  });

  it('reports the tones outside the chord: the upstream "Emadd9" grip sounds F-Ab-C-G', () => {
    const a = analyzeVoicing(4, 'madd9', { frets: [-1, -1, 3, 1, 1, 3], baseFret: 1 });
    expect(names(a.sounding)).toBe('C,F,G,Ab');
    expect(names(a.foreign)).toBe('C,F,Ab');
    expect(a.rootPresent).toBe(false);
  });

  it('reads relative frets from baseFret: A major barre at fret 5', () => {
    const a = analyzeVoicing(9, 'major', { frets: [1, 3, 3, 2, 1, 1], baseFret: 5 });
    expect(names(a.sounding)).toBe('C#,E,A');
    expect(a.foreign).toEqual([]);
  });

  it('reports a missing root and a missing required tone, tolerating the omitted 5th', () => {
    // Fmaj7 without its root and without its 5th: A C E (the notes of Am).
    const rootless = analyzeVoicing(5, 'maj7', { frets: [-1, -1, -1, 2, 1, 0], baseFret: 1 });
    expect(rootless.rootPresent).toBe(false);
    expect(rootless.missing).toContain(0);
    expect(rootless.lacking).toContain(0);
    // C E Bb G without the 5th is fine for C7; without the 7th it lacks one.
    expect(analyzeVoicing(0, '7', { frets: [-1, 3, 2, 3, 1, 0], baseFret: 1 }).lacking).toEqual([]);
    expect(analyzeVoicing(0, '7', openC).lacking).toEqual([10]);
  });

  it('checks the lowest note of a slash chord', () => {
    // C/E with E in the bass, then the same notes with the C in the bass.
    expect(analyzeVoicing(0, '/E', { frets: [0, 3, 2, 0, 1, 0], baseFret: 1 }).bassCorrect).toBe(
      true,
    );
    expect(analyzeVoicing(0, '/E', openC).bassCorrect).toBe(false);
    expect(analyzeVoicing(0, 'major', openC).bassCorrect).toBeUndefined();
  });

  it('allows a bass note that is no tone of the chord (C/D) and calls it foreign elsewhere', () => {
    expect(analyzeVoicing(0, '/D', { frets: [-1, -1, 0, 0, 1, 0], baseFret: 1 }).foreign).toEqual(
      [],
    );
    expect(
      analyzeVoicing(0, 'major', { frets: [-1, -1, 0, 0, 1, 0], baseFret: 1 }).foreign,
    ).toEqual([2]);
  });
});

describe('alt is an altered dominant: the b7 must sound', () => {
  it('rejects the b5 triad the upstream data holds under alt (C E F#)', () => {
    const a = analyzeVoicing(0, 'alt', { frets: [-1, 2, 1, 4, 4, 1], baseFret: 2 });
    expect(names(a.sounding)).toBe('C,E,F#');
    expect(a.foreign).toEqual([]);
    expect(a.lacking).toEqual([10]);
  });

  it('accepts C E Bb F# (3rd, b7 and b5) and calls the natural 5th foreign', () => {
    const altered = analyzeVoicing(0, 'alt', { frets: [-1, 3, 4, 3, 5, -1], baseFret: 1 });
    expect(names(altered.sounding)).toBe('C,E,F#,Bb');
    expect(altered.foreign).toEqual([]);
    expect(altered.lacking).toEqual([]);
    const withFifth = analyzeVoicing(0, 'alt', { frets: [-1, 3, 4, 3, 5, 3], baseFret: 1 });
    expect(names(withFifth.foreign)).toBe('G');
  });
});

describe('every voicing of the chord data sounds the chord it is named after', () => {
  const all = GUITAR_KEYS.flatMap((key) =>
    (Object.keys(GUITAR_CHORDS[key]) as GuitarSuffix[]).flatMap((suffix) =>
      GUITAR_CHORDS[key][suffix]!.map((voicing, index) => ({ key, suffix, index, voicing })),
    ),
  );
  const offenders = (reason: (a: ReturnType<typeof analyzeVoicing>) => string | false) =>
    all.flatMap(({ key, suffix, index, voicing }) => {
      const found = reason(analyzeVoicing(ROOTS.indexOf(key), suffix, voicing));
      return found
        ? [
            `${key} ${suffix} #${index} (frets ${voicing.frets.join(',')} at ${voicing.baseFret}): ${found}`,
          ]
        : [];
    });

  it('covers every voicing of the module', () => {
    expect(all.length).toBeGreaterThan(1900);
  });

  it('has no sounding tone outside the chord', () => {
    expect(offenders((a) => a.foreign.length > 0 && `foreign ${names(a.foreign)}`)).toEqual([]);
  });

  it('sounds the root in every voicing (there are no rootless voicings)', () => {
    expect(offenders((a) => !a.rootPresent && 'root does not sound')).toEqual([]);
  });

  it('has the bass of a slash chord as its lowest note', () => {
    expect(
      offenders((a) => a.bassCorrect === false && `lowest note is ${NAMES[a.lowest ?? 0]}`),
    ).toEqual([]);
  });

  it('leaves out no tone the chord needs (only the tolerated omissions, see chordTones.ts)', () => {
    expect(
      offenders(
        (a) =>
          a.lacking.length > 0 &&
          `lacks the degrees ${a.lacking.join(',')} (semitones above the root)`,
      ),
    ).toEqual([]);
  });
});
