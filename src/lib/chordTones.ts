// Checks a guitar voicing against the chord it claims to be: which pitch classes sound, which of
// them do not belong to the chord, whether the root (or, for a slash chord, the bass) is right.
//
// Pure TypeScript with no React and no data import. It is also loaded by scripts/build-chord-data.mjs
// (Node strips the types), so it only uses erasable syntax and explicit ".ts" import paths.
import { voicingMidi } from './guitarStrum.ts';

/** The part of a voicing the check needs; `GuitarVoicing` satisfies it. */
export interface VoicingShape {
  frets: number[];
  baseFret: number;
}

// ---------------------------------------------------------------------------
// Tone definitions
// ---------------------------------------------------------------------------

/** Chord degrees as semitones above the root. 9/2, 11/4 and 13/6 are the same pitch class. */
const DEGREE: Readonly<Record<string, number>> = {
  '1': 0,
  b9: 1,
  '9': 2,
  b3: 3,
  '#9': 3,
  '3': 4,
  '11': 5,
  b5: 6,
  '#11': 6,
  '5': 7,
  '#5': 8,
  '6': 9,
  '13': 9,
  bb7: 9,
  b7: 10,
  '7': 11,
};

export interface ToneSpec {
  /** Every pitch class (semitones above the root) that belongs to the chord. */
  tones: readonly number[];
  /** The subset of `tones` that may be left out of a voicing; the rest must sound. */
  omittable: readonly number[];
}

const degrees = (list: string): number[] => (list ? list.split(' ').map((d) => DEGREE[d]) : []);
const spec = (tones: string, omittable = ''): ToneSpec => ({
  tones: degrees(tones),
  omittable: degrees(omittable),
});

/**
 * Chord tones per database suffix (without bass note), and which of them a voicing may omit.
 *
 * Tolerance rules, each with its reason:
 * - The 5th may be left out of every chord where it is a plain perfect 5th. Guitarists drop it
 *   all the time and it neither names nor colours the chord. An altered 5th (dim, aug, 7b5,
 *   m7b5, maj7#5, ...) defines the chord and must sound.
 * - 11 chords (11, m11, maj11, mmaj11) may also leave out the 9th and the 3rd: with only six
 *   strings the usual voicing is root, 7th, 11th plus a few notes, and a major 3rd would clash with
 *   the 11th, so players drop it. The 11th itself is what names the chord and must sound.
 * - 13 chords may leave out the 9th and the 11th (a 13 grip is root, 3rd, 7th, 13th), and
 *   the 11th is also allowed to sound (a chord of this family may contain the extensions below it).
 *   The 3rd and 7th must sound.
 * - Every other tone must sound: the 3rd (or the sus tone), the 7th, the 6th/9th/alteration the
 *   suffix names. A voicing without them is a different chord.
 * - The root must sound in every voicing (see `rootPresent`); the database has no rootless ones.
 *
 * - 9#11 may leave out the 9th: it is a colour tone and the major 3rd, #11 and b7 carry the sound;
 *   25 of the database's 48 9#11 voicings drop it. The #11 itself must sound.
 * - `alt` is the altered dominant. Root and major 3rd must sound; the altered tones b9, #9, b5
 *   (= #11) and #5 (= b13) are allowed but each optional, and so is the b7: the database's alt
 *   entries are b5 triads (47 of 48 voicings sound only root, 3rd and b5), so requiring the 7th
 *   would reject the whole entry (an open question, see the story report). The natural 5th, natural
 *   9th, 11th and 13th are NOT part of it (they are what "altered" replaces), so a voicing with
 *   one of them counts as foreign.
 * - A natural 5th next to an altered 5th (b5, #5) is foreign: a diminished, augmented or b5 chord
 *   with the plain 5th sounding is another chord (a 7#11 or maj7#11, or just a major triad).
 */
const QUALITY_TONES: Readonly<Record<string, ToneSpec>> = {
  major: spec('1 3 5', '5'),
  minor: spec('1 b3 5', '5'),
  '7': spec('1 3 5 b7', '5'),
  maj7: spec('1 3 5 7', '5'),
  m7: spec('1 b3 5 b7', '5'),
  m7b5: spec('1 b3 b5 b7'),
  mmaj7: spec('1 b3 5 7', '5'),
  sus2: spec('1 9 5', '5'),
  sus4: spec('1 11 5', '5'),
  '7sus4': spec('1 11 5 b7', '5'),
  '6': spec('1 3 5 6', '5'),
  m6: spec('1 b3 5 6', '5'),
  '69': spec('1 3 5 6 9', '5'),
  m69: spec('1 b3 5 6 9', '5'),
  add9: spec('1 3 5 9', '5'),
  madd9: spec('1 b3 5 9', '5'),
  '9': spec('1 3 5 b7 9', '5'),
  maj9: spec('1 3 5 7 9', '5'),
  m9: spec('1 b3 5 b7 9', '5'),
  mmaj9: spec('1 b3 5 7 9', '5'),
  '11': spec('1 3 5 b7 9 11', '3 5 9'),
  maj11: spec('1 3 5 7 9 11', '3 5 9'),
  m11: spec('1 b3 5 b7 9 11', 'b3 5 9'),
  mmaj11: spec('1 b3 5 7 9 11', 'b3 5 9'),
  '13': spec('1 3 5 b7 9 11 13', '5 9 11'),
  maj13: spec('1 3 5 7 9 11 13', '5 9 11'),
  dim: spec('1 b3 b5'),
  dim7: spec('1 b3 b5 bb7'),
  aug: spec('1 3 #5'),
  aug7: spec('1 3 #5 b7'),
  aug9: spec('1 3 #5 b7 9'),
  '7b5': spec('1 3 b5 b7'),
  '9b5': spec('1 3 b5 b7 9'),
  '7b9': spec('1 3 5 b7 b9', '5'),
  '7#9': spec('1 3 5 b7 #9', '5'),
  '9#11': spec('1 3 5 b7 9 #11', '5 9'),
  alt: spec('1 3 b9 #9 b5 #5 b7', 'b9 #9 b5 #5 b7'),
  maj7b5: spec('1 3 b5 7'),
  'maj7#5': spec('1 3 #5 7'),
  mmaj7b5: spec('1 b3 b5 7'),
};

/** Bass note names of the slash entries ("/E", "m/F#", ...) as pitch classes. */
const BASS_PC: Readonly<Record<string, number>> = {
  C: 0,
  'C#': 1,
  D: 2,
  'D#': 3,
  E: 4,
  F: 5,
  'F#': 6,
  G: 7,
  'G#': 8,
  A: 9,
  Bb: 10,
  B: 11,
};

export interface SuffixTones extends ToneSpec {
  /** Slash entries only: the pitch class the lowest sounding note must have. */
  bass?: number;
}

/**
 * Tone definition of a database suffix id. Slash entries ("/E" = major over E, "m/B" = minor over
 * B, "7sg" = C7/G) use the tones of the chord without bass; the bass note itself is allowed even
 * where it is not a chord tone (C/D) and must be the lowest sounding note. Throws for an unknown id.
 */
export function suffixTones(suffixId: string): SuffixTones {
  const slash = /^(m?)\/(.+)$/.exec(suffixId);
  if (slash) {
    const bass = BASS_PC[slash[2]];
    if (bass === undefined) throw new Error(`Unknown bass note in suffix "${suffixId}"`);
    return { ...QUALITY_TONES[slash[1] ? 'minor' : 'major'], bass };
  }
  if (suffixId === '7sg') return { ...QUALITY_TONES['7'], bass: BASS_PC.G };
  const found = QUALITY_TONES[suffixId];
  if (!found) throw new Error(`Unknown chord suffix "${suffixId}"`);
  return found;
}

// ---------------------------------------------------------------------------
// Checking a voicing
// ---------------------------------------------------------------------------

export interface VoicingAnalysis {
  /** Sounding pitch classes (0-11, C = 0), ascending. */
  sounding: number[];
  /** Pitch class of the lowest sounding note; null if every string is muted. */
  lowest: number | null;
  /** Sounding pitch classes that are not a tone of the chord (the bass note counts as one). */
  foreign: number[];
  /** The root sounds somewhere in the voicing. */
  rootPresent: boolean;
  /** Slash entries only: the lowest sounding note is the bass. Undefined for plain chords. */
  bassCorrect?: boolean;
  /** Chord tones (semitones above the root) that do not sound. */
  missing: number[];
  /** The part of `missing` that the tolerance rules do not allow. */
  lacking: number[];
}

/** Analyses `voicing` as the chord with root pitch class `rootPc` (C = 0) and database suffix `suffixId`. */
export function analyzeVoicing(
  rootPc: number,
  suffixId: string,
  voicing: VoicingShape,
): VoicingAnalysis {
  const { tones, omittable, bass } = suffixTones(suffixId);
  const notes = voicingMidi(voicing).filter((n): n is number => n !== null);
  const sounding = [...new Set(notes.map((n) => n % 12))].sort((a, b) => a - b);
  const lowest = notes.length ? Math.min(...notes) % 12 : null;

  const allowed = new Set(tones.map((t) => (rootPc + t) % 12));
  if (bass !== undefined) allowed.add(bass);
  const foreign = sounding.filter((pc) => !allowed.has(pc));

  const missing = tones.filter((t) => !sounding.includes((rootPc + t) % 12));
  return {
    sounding,
    lowest,
    foreign,
    rootPresent: sounding.includes(rootPc),
    bassCorrect: bass === undefined ? undefined : lowest === bass,
    missing,
    lacking: missing.filter((t) => !omittable.includes(t)),
  };
}
