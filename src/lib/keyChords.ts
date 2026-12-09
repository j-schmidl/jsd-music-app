// Pure music theory: the diatonic ("leitereigene") chords of a key.
//
// Every major/minor scale has seven notes, and stacking two thirds from the
// scale on each of them gives seven triads — the Stufenakkorde 1–7. Because the
// chord tones are taken straight from the scale, they are spelled correctly for
// the key (F# major's seventh degree is E# dim, not F dim).

import { chordName, chordTypeById, type ChordType } from './chords';
import { KEYS, MINOR_KEYS, buildMajorScale, buildMinorScale, noteSemi } from './scales';

export type KeyMode = 'major' | 'minor';

export const KEY_MODES: readonly { id: KeyMode; label: string }[] = [
  { id: 'major', label: 'Dur' },
  { id: 'minor', label: 'Moll' },
];

// The selectable tonics for a mode, in the app's conventional spelling.
export function keysFor(mode: KeyMode): readonly string[] {
  return mode === 'major' ? KEYS : MINOR_KEYS;
}

// Human-readable key name, e.g. 'C-Dur', 'F#-Moll'.
export function keyLabel(tonic: string, mode: KeyMode): string {
  return `${tonic}-${mode === 'major' ? 'Dur' : 'Moll'}`;
}

export type DiatonicChord = {
  // Scale degree, 1–7.
  degree: number;
  // Roman numeral: upper case for major, lower case for minor, ° for
  // diminished — e.g. 'I', 'ii', 'vii°'.
  roman: string;
  root: string;
  type: ChordType;
  // Display name, e.g. 'C', 'Dm', 'Bdim'.
  name: string;
  // Correctly spelled chord tones, root first.
  notes: string[];
  // Harmonic function in German, e.g. 'Tonika', 'Dominante'.
  func: string;
};

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;

const FUNCTIONS: Record<KeyMode, readonly string[]> = {
  major: [
    'Tonika',
    'Subdominantparallele',
    'Dominantparallele',
    'Subdominante',
    'Dominante',
    'Tonikaparallele',
    'Leittonakkord',
  ],
  // Natural minor.
  minor: [
    'Tonika',
    'Verminderte Stufe',
    'Tonikaparallele',
    'Subdominante',
    'Moll-Dominante',
    'Subdominantparallele',
    'Dominantparallele',
  ],
};

// Triad quality from the two intervals above the root (in semitones).
function triadTypeId(third: number, fifth: number): string {
  if (third === 4 && fifth === 7) return 'major';
  if (third === 3 && fifth === 7) return 'minor';
  if (third === 3 && fifth === 6) return 'dim';
  return 'aug';
}

function romanFor(index: number, typeId: string): string {
  const numeral = ROMAN[index];
  if (typeId === 'minor') return numeral.toLowerCase();
  if (typeId === 'dim') return `${numeral.toLowerCase()}°`;
  if (typeId === 'aug') return `${numeral}+`;
  return numeral;
}

// The seven triads of a key, degree 1 first. Minor keys use the natural minor
// scale (the same notes as the relative major).
export function diatonicChords(tonic: string, mode: KeyMode): DiatonicChord[] {
  const scale = mode === 'major' ? buildMajorScale(tonic) : buildMinorScale(tonic, 'natural');
  return scale.map((root, i) => {
    const notes = [root, scale[(i + 2) % 7], scale[(i + 4) % 7]];
    const rootSemi = noteSemi(root);
    const third = (noteSemi(notes[1]) - rootSemi + 12) % 12;
    const fifth = (noteSemi(notes[2]) - rootSemi + 12) % 12;
    const type = chordTypeById(triadTypeId(third, fifth))!;
    return {
      degree: i + 1,
      roman: romanFor(i, type.id),
      root,
      type,
      name: chordName(root, type),
      notes,
      func: FUNCTIONS[mode][i],
    };
  });
}

// Well-known chord progressions per mode, as 1-based scale degrees.
export const COMMON_PROGRESSIONS: Record<KeyMode, readonly (readonly number[])[]> = {
  major: [
    [1, 4, 5],
    [1, 5, 6, 4],
    [2, 5, 1],
    [1, 6, 4, 5],
  ],
  minor: [
    [1, 4, 5],
    [1, 6, 3, 7],
    [1, 7, 6, 7],
  ],
};

// Renders a degree sequence for a key both ways: 'I – V – vi – IV' and
// 'C – G – Am – F'.
export function describeProgression(
  chords: readonly DiatonicChord[],
  degrees: readonly number[],
): { romans: string; names: string } {
  const picked = degrees.map((d) => chords[d - 1]);
  return {
    romans: picked.map((c) => c.roman).join(' – '),
    names: picked.map((c) => c.name).join(' – '),
  };
}
