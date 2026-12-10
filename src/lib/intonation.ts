// Pure tuning theory for the tuner's intonation mode.
//
// Equal temperament splits the octave into twelve identical 100-cent steps, so
// every key sounds equally (slightly) out of tune. Just intonation tunes each
// note to a small whole-number ratio above the key's tonic instead — a pure
// major third is 5/4 (386 cents, 14 cents below the equal-tempered 400), a
// pure minor third 6/5 (16 cents above). Chords in that key then ring without
// beating. The tonic itself stays at its equal-tempered pitch (A4 = 440 Hz), so
// switching keys only moves the other notes.

import { NOTE_NAMES, type GuitarString, type NoteName } from './tuning';

export type KeyMode = 'major' | 'minor';

export type Temperament =
  | { readonly kind: 'equal' }
  | { readonly kind: 'just'; readonly tonic: NoteName; readonly mode: KeyMode };

export const EQUAL_TEMPERAMENT: Temperament = { kind: 'equal' };

type Ratio = readonly [number, number];

// 5-limit just ratios for each semitone above the tonic. Major and minor differ
// only in the minor seventh: 16/9 keeps the fourth-degree chord pure in major
// (C-Dur: F–Bb is a pure fourth), 9/5 keeps the third-degree chord pure in
// natural minor (a-Moll: C–G is a pure fifth).
const RATIOS: Record<KeyMode, readonly Ratio[]> = {
  major: [
    [1, 1],
    [16, 15],
    [9, 8],
    [6, 5],
    [5, 4],
    [4, 3],
    [45, 32],
    [3, 2],
    [8, 5],
    [5, 3],
    [16, 9],
    [15, 8],
  ],
  minor: [
    [1, 1],
    [16, 15],
    [9, 8],
    [6, 5],
    [5, 4],
    [4, 3],
    [45, 32],
    [3, 2],
    [8, 5],
    [5, 3],
    [9, 5],
    [15, 8],
  ],
};

function semitone(note: NoteName): number {
  return NOTE_NAMES.indexOf(note);
}

/** Cents by which the just-intoned `note` differs from equal temperament in the
 *  given key (negative = lower). The tonic is always 0. */
export function justOffsetCents(note: NoteName, tonic: NoteName, mode: KeyMode): number {
  const interval = (semitone(note) - semitone(tonic) + 12) % 12;
  const [num, den] = RATIOS[mode][interval];
  return 1200 * Math.log2(num / den) - interval * 100;
}

/** Re-targets one string or note for the temperament. Equal temperament returns
 *  it unchanged; just intonation moves `freq` and records `offsetCents`. */
export function temperString(target: GuitarString, temperament: Temperament): GuitarString {
  if (temperament.kind === 'equal') return target;
  const offsetCents = justOffsetCents(target.name, temperament.tonic, temperament.mode);
  return { ...target, freq: target.freq * Math.pow(2, offsetCents / 1200), offsetCents };
}

// Conventional spelling of each key for display (Db-Dur but C#-Moll).
const MAJOR_SPELLING: Record<NoteName, string> = {
  C: 'C',
  'C#': 'Db',
  D: 'D',
  'D#': 'Eb',
  E: 'E',
  F: 'F',
  'F#': 'F#',
  G: 'G',
  'G#': 'Ab',
  A: 'A',
  'A#': 'Bb',
  B: 'B',
};

const MINOR_SPELLING: Record<NoteName, string> = {
  ...MAJOR_SPELLING,
  'C#': 'C#',
  'D#': 'Eb',
  'G#': 'G#',
};

/** 'E-Dur', 'Bb-Dur', 'C#-Moll'. */
export function keyName(tonic: NoteName, mode: KeyMode): string {
  const spelled = mode === 'major' ? MAJOR_SPELLING[tonic] : MINOR_SPELLING[tonic];
  return `${spelled}-${mode === 'major' ? 'Dur' : 'Moll'}`;
}

/** Cents as shown in the UI: rounded, typographic minus, '±0' for zero. */
export function formatCents(cents: number): string {
  const r = Math.round(cents);
  if (r === 0) return '±0';
  return r > 0 ? `+${r}` : `−${Math.abs(r)}`;
}

// Serialisation for the <select> value and localStorage: 'equal' or
// 'just:<mode>:<tonic>', e.g. 'just:major:E'.
export function encodeTemperament(t: Temperament): string {
  return t.kind === 'equal' ? 'equal' : `just:${t.mode}:${t.tonic}`;
}

export function decodeTemperament(value: string | null | undefined): Temperament {
  if (!value) return EQUAL_TEMPERAMENT;
  const [kind, mode, tonic] = value.split(':');
  if (
    kind === 'just' &&
    (mode === 'major' || mode === 'minor') &&
    (NOTE_NAMES as readonly string[]).includes(tonic)
  ) {
    return { kind: 'just', mode, tonic: tonic as NoteName };
  }
  return EQUAL_TEMPERAMENT;
}

const STORAGE_KEY = 'musik-temperament';

export function loadTemperament(): Temperament {
  if (typeof window === 'undefined') return EQUAL_TEMPERAMENT;
  try {
    return decodeTemperament(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return EQUAL_TEMPERAMENT;
  }
}

export function saveTemperament(t: Temperament): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, encodeTemperament(t));
  } catch {
    /* storage unavailable — ignore */
  }
}
