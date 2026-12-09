// Pure content + helpers for the "Akkord-Varianten" learning game.
// Everything happens in C major: the white keys. A chord variation (sus2, sus4,
// 7, 7sus4) just picks different white keys; if a chord name needs a black key
// it leaves the key.

import { buildChord, chordName, chordTypeById, type ChordType } from './chords';
import { noteSemi } from './scales';

// D7sus4 is not part of CHORD_TYPES (that would change the ChordGame's levels),
// so it lives here: root, 4th, 5th, minor 7th.
export const SUS7_TYPE: ChordType = {
  id: '7sus4',
  suffix: '7sus4',
  label: '7sus4',
  tones: [
    { letterStep: 0, semitones: 0 },
    { letterStep: 3, semitones: 5 },
    { letterStep: 4, semitones: 7 },
    { letterStep: 6, semitones: 10 },
  ],
};

export function variationType(typeId: string): ChordType {
  const type = typeId === SUS7_TYPE.id ? SUS7_TYPE : chordTypeById(typeId);
  if (!type) throw new Error(`Unknown chord type: ${typeId}`);
  return type;
}

// The seven white keys of C major, ascending.
export const WHITE_NOTES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const C_MAJOR_PITCHES = new Set(WHITE_NOTES.map(noteSemi));

// True for a note that is part of C major (a white key).
export function isWhiteKey(note: string): boolean {
  return C_MAJOR_PITCHES.has(noteSemi(note));
}

// ---- Build phase ----------------------------------------------------------

export type BuildStep = {
  id: string;
  root: string;
  typeId: string;
  title: string;
  prompt: string;
  hint: string;
  success: string;
  start: string[];
  target: string[];
};

export const BUILD_STEPS: readonly BuildStep[] = [
  {
    id: 'dm',
    root: 'D',
    typeId: 'minor',
    title: 'Dm – der Grundakkord',
    prompt: 'Bau D-Moll: Start auf D, dann immer eine weiße Taste überspringen. Drei Töne.',
    hint: 'D – (E) – F – (G) – A: jede zweite weiße Taste.',
    success: 'D – F – A = Dm, die Töne 1 – 3 – 5. So entsteht jeder Akkord der Tonart.',
    start: [],
    target: ['D', 'F', 'A'],
  },
  {
    id: 'g',
    root: 'G',
    typeId: 'major',
    title: 'G – gleiches Rezept',
    prompt: 'Bau G-Dur genauso: Start auf G, jede zweite weiße Taste.',
    hint: 'G – (A) – B – (C) – D.',
    success: 'G – B – D = G-Dur. Ob Dur oder Moll, ergibt sich von selbst aus den weißen Tasten.',
    start: [],
    target: ['G', 'B', 'D'],
  },
  {
    id: 'dsus4',
    root: 'D',
    typeId: 'sus4',
    title: 'Dsus4 – die Mitte hoch',
    prompt: 'Die 3 in der Mitte macht Dur oder Moll. Ersetz sie durch die 4: F weg, G dazu.',
    hint: 'Tippe F an (aus) und G an (an). D und A bleiben.',
    success:
      'D – G – A = Dsus4, die Töne 1 – 4 – 5. Klingt offen und hängend, will zurück zu D oder Dm.',
    start: ['D', 'F', 'A'],
    target: ['D', 'G', 'A'],
  },
  {
    id: 'dsus2',
    root: 'D',
    typeId: 'sus2',
    title: 'Dsus2 – die Mitte runter',
    prompt: 'Jetzt die 3 durch die 2 ersetzen: F weg, E dazu.',
    hint: 'Tippe F an (aus) und E an (an).',
    success: 'D – E – A = Dsus2, die Töne 1 – 2 – 5. Auch offen, aber heller und luftiger.',
    start: ['D', 'F', 'A'],
    target: ['D', 'E', 'A'],
  },
  {
    id: 'dm7',
    root: 'D',
    typeId: 'min7',
    title: 'Dm7 – einer oben drauf',
    prompt: 'Die 7 kommt dazu: nach A noch eine weiße Taste überspringen.',
    hint: 'Nach A kommt (B), dann C. C dazu.',
    success: 'D – F – A – C = Dm7, die Töne 1 – 3 – 5 – 7. Klingt weicher, ein bisschen jazzig.',
    start: ['D', 'F', 'A'],
    target: ['D', 'F', 'A', 'C'],
  },
  {
    id: 'd7sus4',
    root: 'D',
    typeId: '7sus4',
    title: 'D7sus4 – „D sus 7“',
    prompt: 'Jetzt beides: die 3 durch die 4 ersetzen und die 7 oben drauf.',
    hint: 'F → G, und C dazu.',
    success: 'D – G – A – C = D7sus4. Alles weiße Tasten, also mitten in C-Dur.',
    start: ['D', 'F', 'A'],
    target: ['D', 'G', 'A', 'C'],
  },
  {
    id: 'g7',
    root: 'G',
    typeId: 'dom7',
    title: 'G7 – die Dominante',
    prompt: 'Auf G-Dur kommt die 7 oben drauf.',
    hint: 'Nach D kommt (E), dann F.',
    success: 'G – B – D – F = G7. Er zieht am stärksten zurück nach C.',
    start: ['G', 'B', 'D'],
    target: ['G', 'B', 'D', 'F'],
  },
];

// The seven white keys counted from `root` (1 = root), wrapping past B to C.
export function degreeChips(root: string): { note: string; degree: number }[] {
  const from = WHITE_NOTES.findIndex((n) => n === root);
  return WHITE_NOTES.map((_, i) => ({ note: WHITE_NOTES[(from + i) % 7], degree: i + 1 }));
}

// Toggles one pitch class in the selection (matched by pitch, not spelling).
export function toggleNote(selection: readonly string[], note: string): string[] {
  const pitch = noteSemi(note);
  return selection.some((n) => noteSemi(n) === pitch)
    ? selection.filter((n) => noteSemi(n) !== pitch)
    : [...selection, note];
}

// Degrees (1-7, counted from `root` over the white keys) of the selected white
// notes, ascending, plus how many selected keys are black.
export function selectionDegrees(
  root: string,
  selection: readonly string[],
): { degrees: number[]; black: number } {
  const degrees = degreeChips(root)
    .filter((c) => selection.includes(c.note))
    .map((c) => c.degree);
  return { degrees, black: selection.filter((n) => !isWhiteKey(n)).length };
}

// "1 – 4 – 5", black keys appended as "schwarz"; "nichts" for an empty selection.
export function describeSelection(root: string, selection: readonly string[]): string {
  const { degrees, black } = selectionDegrees(root, selection);
  const parts = [...degrees.map(String), ...Array<string>(black).fill('schwarz')];
  return parts.length === 0 ? 'nichts' : parts.join(' – ');
}

// First selected note whose pitch is not part of the target, or null.
export function firstWrongNote(
  selection: readonly string[],
  target: readonly string[],
): string | null {
  const pitches = new Set(target.map(noteSemi));
  return selection.find((n) => !pitches.has(noteSemi(n))) ?? null;
}

// Feedback text for a wrong check. `attempt` counts the wrong checks so far on
// this step (1-based); from the 2nd on the solution is revealed.
export function wrongFeedback(
  step: BuildStep,
  selection: readonly string[],
  attempt: number,
): string {
  const black = selection.some((n) => !isWhiteKey(n))
    ? 'Schwarze Tasten gehören nicht zu C-Dur. '
    : '';
  const solution = attempt >= 2 ? ` Lösung: ${step.target.join(' – ')}.` : '';
  return `${black}Noch nicht. ${step.hint}${solution}`;
}

// ---- Quiz phase -----------------------------------------------------------

export type QuizChord = {
  name: string;
  root: string;
  notes: string[];
  inKey: boolean;
  // Notes of the chord that are not in C major, in chord order.
  outside: string[];
  // Why the chord leaves the key (out-of-key only).
  why: string;
};

function quizChord(root: string, typeId: string, why = ''): QuizChord {
  const type = variationType(typeId);
  const notes = buildChord(root, type);
  const outside = notes.filter((n) => !isWhiteKey(n));
  return { name: chordName(root, type), root, notes, inKey: outside.length === 0, outside, why };
}

export const IN_KEY_POOL: readonly QuizChord[] = [
  quizChord('D', 'sus4'),
  quizChord('D', 'sus2'),
  quizChord('G', 'sus4'),
  quizChord('A', 'sus2'),
  quizChord('E', 'sus4'),
  quizChord('F', 'sus2'),
  quizChord('D', 'min7'),
  quizChord('A', 'min7'),
  quizChord('C', 'maj7'),
  quizChord('F', 'maj7'),
  quizChord('G', 'dom7'),
  quizChord('D', '7sus4'),
  quizChord('G', '7sus4'),
  quizChord('A', '7sus4'),
];

export const OUT_OF_KEY_POOL: readonly QuizChord[] = [
  quizChord('D', 'dom7', 'Ohne „m“ ist der Akkord Dur – und D-Dur braucht F# statt F.'),
  quizChord('A', 'dom7', 'Ohne „m“ ist der Akkord Dur – und A-Dur braucht C# statt C.'),
  quizChord('E', 'dom7', 'Ohne „m“ ist der Akkord Dur – und E-Dur braucht G# statt G.'),
  quizChord(
    'C',
    'dom7',
    'Eine „7“ ohne „maj“ ist die kleine Sept: bei C das Bb, nicht B. Mit B wäre es Cmaj7.',
  ),
  quizChord('G', 'maj7', '„maj7“ ist die große Sept: bei G das F#, nicht F. Mit F wäre es G7.'),
  quizChord('D', 'maj7', 'D-Dur braucht F#, und die große Sept auf D ist C#.'),
  quizChord(
    'E',
    'sus2',
    '„sus2“ heißt: ein Ganzton über dem Grundton. Von E aus ist das F# – die weiße Taste F liegt nur einen Halbton drüber.',
  ),
  quizChord(
    'F',
    'sus4',
    '„sus4“ heißt: fünf Halbtöne über dem Grundton. Von F aus ist das Bb – die weiße Taste B ist einen Halbton zu hoch.',
  ),
  quizChord('B', 'sus4', 'Die 4 (E) passt, aber die Quinte über B ist F#, nicht F.'),
  quizChord('C', '7sus4', 'Wie bei C7: Die „7“ ist bei C das Bb, nicht B.'),
];

function shuffled<T>(list: readonly T[], rng: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// n rounds, half in-key and half out-of-key (in-key gets the odd one), unique
// chords, shuffled. The rng is injectable for tests.
export function pickQuiz(rng: () => number = Math.random, n = 6): QuizChord[] {
  const inCount = Math.ceil(n / 2);
  return shuffled(
    [
      ...shuffled(IN_KEY_POOL, rng).slice(0, inCount),
      ...shuffled(OUT_OF_KEY_POOL, rng).slice(0, n - inCount),
    ],
    rng,
  );
}

// Explanation shown after answering (without the "Richtig!" / "Nicht ganz." lead).
export function quizExplanation(chord: QuizChord): string {
  const head = `${chord.name} = ${chord.notes.join(' – ')}:`;
  if (chord.inKey) {
    const extra =
      chord.name === 'G7'
        ? ' G7 ist der einzige „7“ ohne m oder maj, der ganz in C-Dur bleibt: die Dominante.'
        : '';
    return `${head} alles weiße Tasten. Bleibt in C-Dur.${extra}`;
  }
  const verb = chord.outside.length > 1 ? 'sind schwarze Tasten' : 'ist eine schwarze Taste';
  return `${head} ${chord.outside.join(' und ')} ${verb}. Verlässt C-Dur. ${chord.why}`;
}
