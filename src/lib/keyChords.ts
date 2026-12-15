// Pure music theory: the diatonic ("leitereigene") chords of a key.
//
// Every major/minor scale has seven notes, and stacking two thirds from the
// scale on each of them gives seven triads — the Stufenakkorde 1–7. Because the
// chord tones are taken straight from the scale, they are spelled correctly for
// the key (F# major's seventh degree is E# dim, not F dim).

import { buildChord, chordName, chordTypeById, type ChordType } from './chords';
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

// Which chords the explainer shows per degree.
//   triads   — the seven Dreiklänge (default).
//   sevenths — the seven diatonic Septakkorde (one per degree).
//   sus      — sus2 / sus4 on a degree, but only where ALL their notes are in
//              the key. Out-of-key sus chords are omitted, not shown greyed
//              out, so a degree can have zero, one or two sus chords
//              (C major: Bsus has none, Esus4 and Fsus2 have one each).
export type KeyVariant = 'triads' | 'sevenths' | 'sus';

export const KEY_VARIANTS: readonly { id: KeyVariant; label: string }[] = [
  { id: 'triads', label: 'Dreiklänge' },
  { id: 'sevenths', label: 'Septakkorde' },
  { id: 'sus', label: 'sus' },
];

// Half-diminished seventh (m7b5, written ø7 in roman numerals). Local, like
// SUS7_TYPE in chordVariations: CHORD_TYPES stays as the ChordGame needs it.
const HALF_DIM7: ChordType = {
  id: 'm7b5',
  suffix: 'm7b5',
  label: 'halbverm. Sept',
  tones: [
    { letterStep: 0, semitones: 0 },
    { letterStep: 2, semitones: 3 },
    { letterStep: 4, semitones: 6 },
    { letterStep: 6, semitones: 10 },
  ],
};

// Seventh-chord quality from the three intervals above the root (semitones).
function seventhTypeId(third: number, fifth: number, seventh: number): string {
  if (third === 4 && fifth === 7 && seventh === 11) return 'maj7';
  if (third === 4 && fifth === 7 && seventh === 10) return 'dom7';
  if (third === 3 && fifth === 7 && seventh === 10) return 'min7';
  if (third === 3 && fifth === 6 && seventh === 10) return 'm7b5';
  throw new Error(`Not a diatonic seventh chord: ${third}/${fifth}/${seventh}`);
}

function scaleFor(tonic: string, mode: KeyMode): string[] {
  return mode === 'major' ? buildMajorScale(tonic) : buildMinorScale(tonic, 'natural');
}

// The seven diatonic seventh chords (four stacked thirds from the scale).
// Roman numerals: Imaj7 ii7 iii7 IVmaj7 V7 vi7 viiø7 in major,
// i7 iiø7 IIImaj7 iv7 v7 VImaj7 VII7 in natural minor.
export function diatonicSevenths(tonic: string, mode: KeyMode): DiatonicChord[] {
  const scale = scaleFor(tonic, mode);
  return scale.map((root, i) => {
    const notes = [root, scale[(i + 2) % 7], scale[(i + 4) % 7], scale[(i + 6) % 7]];
    const rootSemi = noteSemi(root);
    const [third, fifth, seventh] = [1, 2, 3].map((k) => (noteSemi(notes[k]) - rootSemi + 12) % 12);
    const typeId = seventhTypeId(third, fifth, seventh);
    const type = typeId === 'm7b5' ? HALF_DIM7 : chordTypeById(typeId)!;
    const numeral = third === 3 ? ROMAN[i].toLowerCase() : ROMAN[i];
    const suffix = typeId === 'maj7' ? 'maj7' : typeId === 'm7b5' ? 'ø7' : '7';
    return {
      degree: i + 1,
      roman: `${numeral}${suffix}`,
      root,
      type,
      name: chordName(root, type),
      notes,
      func: FUNCTIONS[mode][i],
    };
  });
}

// The in-key sus2 / sus4 chords, ordered by degree (sus2 before sus4). A sus
// chord is kept only if every one of its notes (root, 2nd or 4th, 5th) is a
// note of the scale — checked by pitch, not by a hand-written table.
export function diatonicSus(tonic: string, mode: KeyMode): DiatonicChord[] {
  const scale = scaleFor(tonic, mode);
  const pitches = new Set(scale.map(noteSemi));
  const out: DiatonicChord[] = [];
  scale.forEach((root, i) => {
    for (const id of ['sus2', 'sus4']) {
      const type = chordTypeById(id)!;
      const notes = buildChord(root, type);
      if (!notes.every((n) => pitches.has(noteSemi(n)))) continue;
      out.push({
        degree: i + 1,
        roman: `${ROMAN[i]}${id}`,
        root,
        type,
        name: chordName(root, type),
        notes,
        func: FUNCTIONS[mode][i],
      });
    }
  });
  return out;
}

// The chords the explainer lists for the chosen variant.
export function chordsForVariant(
  tonic: string,
  mode: KeyMode,
  variant: KeyVariant,
): DiatonicChord[] {
  if (variant === 'sevenths') return diatonicSevenths(tonic, mode);
  if (variant === 'sus') return diatonicSus(tonic, mode);
  return diatonicChords(tonic, mode);
}

export type KeySettings = { mode: KeyMode; tonic: string; variant: KeyVariant };

// Parses the stored settings JSON. Anything missing or invalid falls back to
// C major / Dreiklänge, so settings saved before `variant` existed still load.
export function parseKeySettings(raw: string | null): KeySettings {
  const fallback: KeySettings = { mode: 'major', tonic: 'C', variant: 'triads' };
  try {
    const parsed = JSON.parse(raw ?? 'null') as Partial<KeySettings> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const mode = parsed.mode === 'minor' ? 'minor' : 'major';
    const tonic =
      typeof parsed.tonic === 'string' && keysFor(mode).includes(parsed.tonic)
        ? parsed.tonic
        : keysFor(mode)[0];
    const variant = KEY_VARIANTS.some((v) => v.id === parsed.variant)
      ? (parsed.variant as KeyVariant)
      : 'triads';
    return { mode, tonic, variant };
  } catch {
    return fallback;
  }
}

// The seven triads of a key, degree 1 first. Minor keys use the natural minor
// scale (the same notes as the relative major).
export function diatonicChords(tonic: string, mode: KeyMode): DiatonicChord[] {
  const scale = scaleFor(tonic, mode);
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
