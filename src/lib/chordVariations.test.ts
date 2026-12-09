import { describe, expect, it } from 'vitest';
import { buildChord, sameChordPitches } from './chords';
import {
  BUILD_STEPS,
  IN_KEY_POOL,
  OUT_OF_KEY_POOL,
  degreeChips,
  describeSelection,
  firstWrongNote,
  isWhiteKey,
  pickQuiz,
  quizExplanation,
  selectionDegrees,
  toggleNote,
  variationType,
  wrongFeedback,
} from './chordVariations';

// Small deterministic rng (mulberry32).
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('build steps', () => {
  it('has 7 steps whose target is the chord built by buildChord', () => {
    expect(BUILD_STEPS).toHaveLength(7);
    for (const step of BUILD_STEPS) {
      const built = buildChord(step.root, variationType(step.typeId));
      expect(sameChordPitches(step.target, built)).toBe(true);
    }
  });

  it('uses only white keys and never starts on the target', () => {
    for (const step of BUILD_STEPS) {
      for (const n of [...step.start, ...step.target]) expect(isWhiteKey(n)).toBe(true);
      expect(sameChordPitches(step.start, step.target)).toBe(false);
    }
  });

  it('builds D7sus4 as D G A C without touching CHORD_TYPES', () => {
    expect(buildChord('D', variationType('7sus4'))).toEqual(['D', 'G', 'A', 'C']);
  });
});

describe('selection helpers', () => {
  it('toggles by pitch class', () => {
    expect(toggleNote(['D', 'F'], 'A')).toEqual(['D', 'F', 'A']);
    expect(toggleNote(['D', 'F', 'A'], 'F')).toEqual(['D', 'A']);
    expect(toggleNote(['Bb'], 'A#')).toEqual([]);
  });

  it('counts the white keys from the root', () => {
    expect(degreeChips('D').map((c) => c.note)).toEqual(['D', 'E', 'F', 'G', 'A', 'B', 'C']);
    expect(degreeChips('D').map((c) => c.degree)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(degreeChips('C')[6].note).toBe('B');
  });

  it('gives the degree of G counted from D as 4', () => {
    expect(selectionDegrees('D', ['G']).degrees).toEqual([4]);
  });

  it('describes a selection ascending, black keys as schwarz', () => {
    expect(describeSelection('D', ['A', 'D', 'G'])).toBe('1 – 4 – 5');
    expect(describeSelection('D', ['C', 'D', 'A'])).toBe('1 – 5 – 7');
    expect(describeSelection('D', ['D', 'F#'])).toBe('1 – schwarz');
    expect(describeSelection('D', [])).toBe('nichts');
  });

  it('finds the first selected note outside the target', () => {
    expect(firstWrongNote(['D', 'G', 'A'], ['D', 'F', 'A'])).toBe('G');
    expect(firstWrongNote(['D', 'A'], ['D', 'F', 'A'])).toBeNull();
  });

  it('reveals the solution from the 2nd wrong check, and flags black keys', () => {
    const step = BUILD_STEPS[2];
    expect(wrongFeedback(step, ['D'], 1)).toBe(`Noch nicht. ${step.hint}`);
    expect(wrongFeedback(step, ['D'], 2)).toBe(`Noch nicht. ${step.hint} Lösung: D – G – A.`);
    expect(wrongFeedback(step, ['F#'], 1)).toMatch(
      /^Schwarze Tasten gehören nicht zu C-Dur\. Noch nicht\./,
    );
  });
});

// Written by hand, not derived from the code under test.
const EXPECTED: Record<string, { notes: string[]; inKey: boolean; outside: string[] }> = {
  Dsus4: { notes: ['D', 'G', 'A'], inKey: true, outside: [] },
  Dsus2: { notes: ['D', 'E', 'A'], inKey: true, outside: [] },
  Gsus4: { notes: ['G', 'C', 'D'], inKey: true, outside: [] },
  Asus2: { notes: ['A', 'B', 'E'], inKey: true, outside: [] },
  Esus4: { notes: ['E', 'A', 'B'], inKey: true, outside: [] },
  Fsus2: { notes: ['F', 'G', 'C'], inKey: true, outside: [] },
  Dm7: { notes: ['D', 'F', 'A', 'C'], inKey: true, outside: [] },
  Am7: { notes: ['A', 'C', 'E', 'G'], inKey: true, outside: [] },
  Cmaj7: { notes: ['C', 'E', 'G', 'B'], inKey: true, outside: [] },
  Fmaj7: { notes: ['F', 'A', 'C', 'E'], inKey: true, outside: [] },
  G7: { notes: ['G', 'B', 'D', 'F'], inKey: true, outside: [] },
  D7sus4: { notes: ['D', 'G', 'A', 'C'], inKey: true, outside: [] },
  G7sus4: { notes: ['G', 'C', 'D', 'F'], inKey: true, outside: [] },
  A7sus4: { notes: ['A', 'D', 'E', 'G'], inKey: true, outside: [] },
  D7: { notes: ['D', 'F#', 'A', 'C'], inKey: false, outside: ['F#'] },
  A7: { notes: ['A', 'C#', 'E', 'G'], inKey: false, outside: ['C#'] },
  E7: { notes: ['E', 'G#', 'B', 'D'], inKey: false, outside: ['G#'] },
  C7: { notes: ['C', 'E', 'G', 'Bb'], inKey: false, outside: ['Bb'] },
  Gmaj7: { notes: ['G', 'B', 'D', 'F#'], inKey: false, outside: ['F#'] },
  Esus2: { notes: ['E', 'F#', 'B'], inKey: false, outside: ['F#'] },
  Fsus4: { notes: ['F', 'Bb', 'C'], inKey: false, outside: ['Bb'] },
  Bsus4: { notes: ['B', 'E', 'F#'], inKey: false, outside: ['F#'] },
  C7sus4: { notes: ['C', 'F', 'G', 'Bb'], inKey: false, outside: ['Bb'] },
};

describe('quiz pools', () => {
  const all = [...IN_KEY_POOL, ...OUT_OF_KEY_POOL];

  it('covers exactly the hand-written table', () => {
    expect(all.map((c) => c.name).sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  it.each(Object.entries(EXPECTED))('%s has the expected notes and key membership', (name, exp) => {
    const chord = all.find((c) => c.name === name)!;
    expect(chord.notes).toEqual(exp.notes);
    expect(chord.inKey).toBe(exp.inKey);
    expect(chord.outside).toEqual(exp.outside);
  });

  it('keeps in-key chords in IN_KEY_POOL and gives every out-of-key chord a reason', () => {
    expect(IN_KEY_POOL.every((c) => c.inKey)).toBe(true);
    expect(OUT_OF_KEY_POOL.every((c) => !c.inKey && c.why.length > 0)).toBe(true);
  });

  it('explains in-key and out-of-key chords', () => {
    const byName = (n: string) => all.find((c) => c.name === n)!;
    expect(quizExplanation(byName('Dsus4'))).toBe(
      'Dsus4 = D – G – A: alles weiße Tasten. Bleibt in C-Dur.',
    );
    expect(quizExplanation(byName('G7'))).toMatch(/die Dominante\.$/);
    expect(quizExplanation(byName('D7'))).toBe(
      'D7 = D – F# – A – C: F# ist eine schwarze Taste. Verlässt C-Dur. Ohne „m“ ist der Akkord Dur – und D-Dur braucht F# statt F.',
    );
  });

  it('needs exactly one black key per out-of-key chord, the one the piano marks', () => {
    expect(OUT_OF_KEY_POOL.every((c) => c.outside.length === 1)).toBe(true);
  });
});

describe('pickQuiz', () => {
  it('gives 3 in-key and 3 out-of-key chords, unique, for any seed', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const quiz = pickQuiz(seeded(seed), 6);
      expect(quiz).toHaveLength(6);
      expect(quiz.filter((c) => c.inKey)).toHaveLength(3);
      expect(quiz.filter((c) => !c.inKey)).toHaveLength(3);
      expect(new Set(quiz.map((c) => c.name)).size).toBe(6);
    }
  });

  it('is deterministic for a seed and varies between seeds', () => {
    const names = (s: number) =>
      pickQuiz(seeded(s))
        .map((c) => c.name)
        .join();
    expect(names(7)).toBe(names(7));
    expect(new Set([1, 2, 3, 4, 5].map(names)).size).toBeGreaterThan(1);
  });
});
