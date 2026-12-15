import { describe, expect, it } from 'vitest';
import {
  GUITAR_CHORDS,
  GUITAR_KEYS,
  GUITAR_SUFFIXES,
  type GuitarKey,
  type GuitarSuffix,
} from '../data/guitarChords';
import {
  ROOTS,
  SUFFIX_CATALOG,
  SUFFIX_GROUPS,
  type Notation,
  detectNotation,
  entryFor,
  entrySymbol,
  formatChordSymbol,
  parseChordSymbol,
  transposeChordSymbol,
  suffixesWithVoicings,
  voicingsFor,
} from './chordLibrary';

/** Compact view of a parse result: "root|quality|bass" with pitch classes where useful. */
function summary(input: string): string | null {
  const parsed = parseChordSymbol(input);
  if (!parsed) return null;
  const bass = parsed.bass ? `/${parsed.bass.name}` : '';
  return `${parsed.root.name}:${parsed.root.pc}|${parsed.quality}${bass}`;
}

const ENTRIES: { key: GuitarKey; suffix: GuitarSuffix }[] = GUITAR_KEYS.flatMap((key) =>
  (Object.keys(GUITAR_CHORDS[key]) as GuitarSuffix[]).map((suffix) => ({ key, suffix })),
);

describe('chord data module', () => {
  it('holds the numbers the generator reported', () => {
    expect(GUITAR_KEYS).toHaveLength(12);
    expect(GUITAR_SUFFIXES).toHaveLength(63);
    expect(ENTRIES).toHaveLength(529);
    const voicings = ENTRIES.reduce(
      (sum, { key, suffix }) => sum + GUITAR_CHORDS[key][suffix]!.length,
      0,
    );
    // 2069 in the source package, minus 91 excluded voicings, plus 8 derived ones.
    expect(voicings).toBe(1986);
  });

  it('keeps the voicing shape of the database: 6 strings, no midi', () => {
    for (const { key, suffix } of ENTRIES) {
      for (const voicing of GUITAR_CHORDS[key][suffix]!) {
        expect(voicing.frets).toHaveLength(6);
        expect(voicing.fingers).toHaveLength(6);
        expect(
          Object.keys(voicing).every((k) =>
            ['frets', 'fingers', 'baseFret', 'barres', 'capo'].includes(k),
          ),
        ).toBe(true);
      }
    }
  });
});

describe('suffix catalog', () => {
  it('lists every database suffix exactly once', () => {
    const ids = SUFFIX_CATALOG.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...GUITAR_SUFFIXES].sort());
  });

  it('puts every suffix into a known group, and no group is empty', () => {
    const groups = new Set(SUFFIX_GROUPS.map((g) => g.id));
    for (const s of SUFFIX_CATALOG) expect(groups.has(s.group)).toBe(true);
    for (const g of SUFFIX_GROUPS) expect(SUFFIX_CATALOG.some((s) => s.group === g.id)).toBe(true);
  });

  it('uses the database keys as roots, indexed by pitch class', () => {
    expect([...ROOTS]).toEqual([...GUITAR_KEYS]);
  });

  it('displays the common types the way a guitarist writes them', () => {
    const symbol = (id: string) => SUFFIX_CATALOG.find((s) => s.id === id)!.symbol;
    expect(symbol('major')).toBe('');
    expect(symbol('minor')).toBe('m');
    expect(symbol('maj7')).toBe('maj7');
    expect(symbol('m7b5')).toBe('m7b5');
    expect(symbol('/E')).toBe('/E');
    expect(symbol('7sg')).toBe('7/G');
  });
});

describe('every database entry is reachable by its symbol', () => {
  it('parse(format(entry)) resolves back to the same entry, for all 529', () => {
    for (const { key, suffix } of ENTRIES) {
      const symbol = entrySymbol(ROOTS.indexOf(key), suffix);
      const parsed = parseChordSymbol(symbol);
      expect(parsed, symbol).not.toBeNull();
      expect(entryFor(parsed!), symbol).toEqual({ key, suffix });
      expect(formatChordSymbol(parsed!), symbol).toBe(symbol);
    }
  });

  it('every catalog suffix is parseable on its own root too (also where the data has no entry)', () => {
    for (const s of SUFFIX_CATALOG) {
      // C/C is just C, so slash entries over C are tried on a C# root.
      const root = s.bass?.pc === 0 ? 'C#' : 'C';
      const parsed = parseChordSymbol(`${root}${s.symbol}`);
      expect(parsed, s.id).not.toBeNull();
      expect(entryFor(parsed!), s.id).toEqual({ key: root, suffix: s.id });
    }
  });
});

describe('parseChordSymbol — spellings from real chord sheets', () => {
  // [input, expected "root:pc|quality[/bass]"]
  const table: [string, string][] = [
    // major family
    ['C', 'C:0|major'],
    ['Cmaj', 'C:0|major'],
    ['CM', 'C:0|major'],
    ['Cmaj7', 'C:0|maj7'],
    ['CM7', 'C:0|maj7'],
    ['C7M', 'C:0|maj7'],
    ['CΔ', 'C:0|maj7'],
    ['CΔ7', 'C:0|maj7'],
    ['Cmaj9', 'C:0|maj9'],
    ['CM9', 'C:0|maj9'],
    ['Cmaj13', 'C:0|maj13'],
    // minor family
    ['Cm', 'C:0|minor'],
    ['Cmin', 'C:0|minor'],
    ['C-', 'C:0|minor'],
    ['Cm7', 'C:0|m7'],
    ['Cmin7', 'C:0|m7'],
    ['C-7', 'C:0|m7'],
    ['Cm6', 'C:0|m6'],
    ['Cm9', 'C:0|m9'],
    ['Cm11', 'C:0|m11'],
    ['Cm69', 'C:0|m69'],
    ['CmM7', 'C:0|mmaj7'],
    ['Cm(maj7)', 'C:0|mmaj7'],
    ['C-maj7', 'C:0|mmaj7'],
    ['CmΔ7', 'C:0|mmaj7'],
    ['Cm(add9)', 'C:0|madd9'],
    ['Cmadd9', 'C:0|madd9'],
    // diminished, half-diminished, augmented
    ['Cdim', 'C:0|dim'],
    ['C°', 'C:0|dim'],
    ['Cdim7', 'C:0|dim7'],
    ['C°7', 'C:0|dim7'],
    ['Cø', 'C:0|m7b5'],
    ['Cø7', 'C:0|m7b5'],
    ['Cm7b5', 'C:0|m7b5'],
    ['Cm7(b5)', 'C:0|m7b5'],
    ['Cm7-5', 'C:0|m7b5'],
    ['Caug', 'C:0|aug'],
    ['C+', 'C:0|aug'],
    ['C+7', 'C:0|aug7'],
    ['C7+', 'C:0|aug7'],
    ['C7#5', 'C:0|aug7'],
    ['Caug7', 'C:0|aug7'],
    ['C9#5', 'C:0|aug9'],
    // sus and add
    ['Csus', 'C:0|sus4'],
    ['Csus4', 'C:0|sus4'],
    ['Csus2', 'C:0|sus2'],
    ['C7sus', 'C:0|7sus4'],
    ['C7sus4', 'C:0|7sus4'],
    ['C2', 'C:0|add9'],
    ['Cadd2', 'C:0|add9'],
    ['Cadd9', 'C:0|add9'],
    ['C(add9)', 'C:0|add9'],
    ['CADD9', 'C:0|add9'],
    // sixths, ninths, elevenths, thirteenths, alterations
    ['C6', 'C:0|6'],
    ['C69', 'C:0|69'],
    ['C6/9', 'C:0|69'],
    ['C7', 'C:0|7'],
    ['C9', 'C:0|9'],
    ['C11', 'C:0|11'],
    ['C13', 'C:0|13'],
    ['C7b9', 'C:0|7b9'],
    ['C7#9', 'C:0|7#9'],
    ['C7(b9)', 'C:0|7b9'],
    ['C7-9', 'C:0|7b9'],
    ['C7b5', 'C:0|7b5'],
    ['C9#11', 'C:0|9#11'],
    ['C7alt', 'C:0|alt'],
    ['Calt', 'C:0|alt'],
    // well-formed chords the database lacks: quality null, still a chord
    ['C5', 'C:0|null'],
    ['C7b13', 'C:0|null'],
    ['Cmaj7#11', 'C:0|null'],
    ['C9sus4', 'C:0|null'],
    ['Cm7add11', 'C:0|null'],
    // slash chords
    ['C/G', 'C:0|major/G'],
    ['Am/G', 'A:9|minor/G'],
    ['D/F#', 'D:2|major/F#'],
    ['G/B', 'G:7|major/B'],
    ['Am7/G', 'A:9|m7/G'],
    ['C7/G', 'C:0|7/G'],
    ['C/Bb', 'C:0|major/Bb'],
    ['C/A♯', 'C:0|major/A♯'],
    // accidentals
    ['C#', 'C#:1|major'],
    ['C♯m', 'C♯:1|minor'],
    ['Db', 'Db:1|major'],
    ['D♭maj7', 'D♭:1|maj7'],
    ['F#m7', 'F#:6|m7'],
    ['Bb', 'Bb:10|major'],
    ['Bbm7', 'Bb:10|m7'],
    ['Ab', 'Ab:8|major'],
    ['Ebdim', 'Eb:3|dim'],
    ['Cb', 'Cb:11|major'],
    ['B', 'B:11|major'],
    ['E#', 'E#:5|major'],
    // German H = B natural
    ['H', 'H:11|major'],
    ['H7', 'H:11|7'],
    ['Hm', 'H:11|minor'],
    // brackets and parentheses as sheet formats use them
    ['[Am]', 'A:9|minor'],
    ['[C]', 'C:0|major'],
    ['(G7)', 'G:7|7'],
    ['(C(add9))', 'C:0|add9'],
    ['{Dm}', 'D:2|minor'],
    ['<F>', 'F:5|major'],
    ['[[Em]]', 'E:4|minor'],
  ];

  it.each(table)('%s -> %s', (input, expected) => {
    expect(summary(input)).toBe(expected);
  });

  it('has at least 60 spellings', () => {
    expect(table.length).toBeGreaterThanOrEqual(60);
  });

  const rejected = [
    '',
    ' ',
    'Amen',
    'Bad',
    'Chorus',
    'Dm7xyz',
    'Dim',
    'Add9',
    'Verse',
    'Intro',
    '[Verse]',
    'Hello',
    'Ebony',
    'Gone',
    'Be',
    'Dead',
    'Fade',
    'am',
    'c',
    'cm',
    'Cmajor',
    'Cminor',
    'Cmm',
    'Emm',
    'Cadd',
    'Csus3',
    'C7xyz',
    'C/',
    '/G',
    'C/g',
    'C/X',
    'C G',
    'Am I',
    '(C',
    'C)',
    '[C',
    'C]',
    '[[C]',
    'C(add9',
    'C)add9(',
    'N.C.',
    'NC',
    'x',
    '1',
    '|',
    'C#b',
    'Cbb',
    'I',
    'J',
    'Z7',
    'Cm7b5x',
    'C99',
    'C14',
  ];
  it.each(rejected)('rejects %j', (input) => {
    expect(parseChordSymbol(input)).toBeNull();
  });

  it('keeps the text as written and the surrounding brackets', () => {
    const parsed = parseChordSymbol('[Cmaj7/E]')!;
    expect(parsed.open).toBe('[');
    expect(parsed.close).toBe(']');
    expect(parsed.root).toEqual({ name: 'C', pc: 0 });
    expect(parsed.qualityText).toBe('maj7');
    expect(parsed.bass).toEqual({ name: 'E', pc: 4 });
    expect(parseChordSymbol('C(add9)')!.qualityText).toBe('(add9)');
    expect(parseChordSymbol('  Am  ')!.root.name).toBe('A');
  });

  it('formats canonically: ASCII accidentals, H as B, catalog symbols', () => {
    const fmt = (s: string) => formatChordSymbol(parseChordSymbol(s)!);
    expect(fmt('C♯m')).toBe('C#m');
    expect(fmt('D♭maj7')).toBe('Dbmaj7');
    expect(fmt('H7')).toBe('B7');
    expect(fmt('CM7')).toBe('Cmaj7');
    expect(fmt('C-7')).toBe('Cm7');
    expect(fmt('CΔ')).toBe('Cmaj7');
    expect(fmt('Cadd2')).toBe('Cadd9');
    expect(fmt('C6/9')).toBe('C69');
    expect(fmt('C7alt')).toBe('C7alt');
    expect(fmt('[Am/G]')).toBe('Am/G');
    expect(fmt('C7b13')).toBe('C7b13');
    expect(fmt('C5')).toBe('C5');
  });
});

describe('transposeChordSymbol: the bass follows the accidental style of the root', () => {
  const english = 'english';
  const german = 'german';

  // [symbol, semitones, notation, expected]
  const table: [string, number, Notation, string][] = [
    // natural symbols: the root takes the conventional spelling, the bass the same family
    ['Am/G', 1, english, 'Bbm/Ab'],
    ['F/A', 1, english, 'F#/A#'],
    ['F/G', 1, english, 'F#/G#'],
    ['Dm/F', 8, english, 'Bbm/Db'],
    ['Am/G', -1, english, 'G#m/F#'],
    ['G/B', 1, english, 'Ab/C'],
    ['G/B', -1, english, 'F#/A#'],
    // a natural root keeps the conventional spelling for a bass on a black key
    ['C/E', 3, english, 'Eb/G'],
    ['D/A', 1, english, 'Eb/Bb'],
    // written accidentals decide for both notes, as before
    ['D/F#', 1, english, 'D#/G'],
    ['D/F#', -1, english, 'C#/F'],
    ['D/Gb', 1, english, 'Eb/G'],
    ['D/Gb', -1, english, 'Db/F'],
    // German: B is B-flat, H is B natural, same rule
    ['Am/G', 1, german, 'Bm/Ab'],
    ['F/A', 1, german, 'F#/A#'],
    ['G/B', 1, german, 'Ab/H'],
    ['G/H', 1, german, 'Ab/C'],
    ['G/H', -1, german, 'F#/A#'],
    ['Hm/D', 1, german, 'Cm/Eb'],
    ['Dm/F', 8, german, 'Bm/Db'],
  ];
  it.each(table)('%s %i (%s) -> %s', (symbol, shift, notation, expected) => {
    expect(transposeChordSymbol(symbol, shift, { notation })).toBe(expected);
  });

  it('lets preferFlats decide for root and bass alike', () => {
    expect(transposeChordSymbol('F/A', 1, { preferFlats: true })).toBe('Gb/Bb');
    expect(transposeChordSymbol('F/A', 1, { preferFlats: false })).toBe('F#/A#');
    expect(transposeChordSymbol('Am/G', 1, { preferFlats: false })).toBe('A#m/G#');
    expect(transposeChordSymbol('Am/G', 1, { preferFlats: true })).toBe('Bbm/Ab');
    expect(transposeChordSymbol('F/A', 1, { notation: 'german', preferFlats: true })).toBe('Gb/B');
    expect(transposeChordSymbol('F/A', 1, { notation: 'german', preferFlats: false })).toBe(
      'F#/A#',
    );
  });

  it('never mixes sharps and flats between root and bass, for any chord and shift', () => {
    const accidental = (name: string) => (/#/.test(name) ? '#' : /^[A-G]b$/.test(name) ? 'b' : '');
    for (const symbol of ['C/E', 'Am/G', 'F/A', 'Dm/F', 'G/B', 'Em/G', 'Bb/D', 'Fm/Ab']) {
      for (let n = 1; n <= 11; n += 1) {
        const [root, bass] = transposeChordSymbol(symbol, n).split('/');
        const rootName = /^[A-G][#b]?/.exec(root)![0];
        const styles = new Set([accidental(rootName), accidental(bass)].filter(Boolean));
        expect(styles.size, `${symbol} ${n} -> ${root}/${bass}`).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('transposeChordSymbol', () => {
  const table: [string, number, string][] = [
    ['Fmaj7', 2, 'Gmaj7'],
    ['D/F#', 2, 'E/G#'],
    ['C', 1, 'C#'],
    ['C', -1, 'B'],
    ['C', 12, 'C'],
    ['C', -12, 'C'],
    ['C', 14, 'D'],
    ['Am', 3, 'Cm'],
    ['G', 5, 'C'],
    ['E', -2, 'D'],
    ['Bb', 2, 'C'],
    ['C(add9)', 1, 'C#(add9)'],
    ['[Am7]', 2, '[Bm7]'],
    ['Cmaj7', 7, 'Gmaj7'],
    ['C6/9', 2, 'D6/9'],
    ['CM7', 2, 'DM7'],
    ['C°7', 2, 'D°7'],
    ['Cm7-5', 2, 'Dm7-5'],
    ['H7', 1, 'C7'],
    ['Hm', 0, 'Hm'],
    ['Amen', 2, 'Amen'],
    // style kept from the original
    ['Bb', 1, 'B'],
    ['Bb', 3, 'Db'],
    ['Bb', -1, 'A'],
    ['Ebm', 1, 'Em'],
    ['Ebm', 6, 'Am'],
    ['Eb', 4, 'G'],
    ['A#', 3, 'C#'],
    ['C#', 2, 'D#'],
    ['F#m7', 3, 'Am7'],
    ['C#m', 5, 'F#m'],
    ['G♯', 1, 'A'],
    ['C/Bb', 2, 'D/C'],
    ['C/Bb', 4, 'E/D'],
    ['C/F#', 1, 'C#/G'],
    ['A/C#', 1, 'A#/D'],
    // conventional spelling for natural-only symbols
    ['C', 3, 'Eb'],
    ['C', 6, 'F#'],
    ['C', 8, 'Ab'],
    ['C', 10, 'Bb'],
    ['A', 1, 'Bb'],
    ['Cm', 8, 'G#m'],
    ['Cmaj7', 8, 'Abmaj7'],
    ['Cm7', 1, 'C#m7'],
    ['C/E', 1, 'C#/F'],
  ];

  it.each(table)('%s %i -> %s', (symbol, shift, expected) => {
    expect(transposeChordSymbol(symbol, shift)).toBe(expected);
  });

  it('honours preferFlats explicitly, over the written style', () => {
    expect(transposeChordSymbol('C', 1, { preferFlats: true })).toBe('Db');
    expect(transposeChordSymbol('C', 1, { preferFlats: false })).toBe('C#');
    expect(transposeChordSymbol('C', 3, { preferFlats: false })).toBe('D#');
    expect(transposeChordSymbol('C', 6, { preferFlats: true })).toBe('Gb');
    expect(transposeChordSymbol('Bb', 1, { preferFlats: false })).toBe('B');
    expect(transposeChordSymbol('F#', 1, { preferFlats: true })).toBe('G');
    expect(transposeChordSymbol('D', 1, { preferFlats: true })).toBe('Eb');
    expect(transposeChordSymbol('Am/C', 1, { preferFlats: true })).toBe('Bbm/Db');
    expect(transposeChordSymbol('Am/C', 1, { preferFlats: false })).toBe('A#m/C#');
  });

  it('round-trips: +n then -n gives the same chord for all 529 entries and 11 shifts', () => {
    for (const { key, suffix } of ENTRIES) {
      const symbol = entrySymbol(ROOTS.indexOf(key), suffix);
      const original = parseChordSymbol(symbol)!;
      for (let n = 1; n <= 11; n += 1) {
        const there = transposeChordSymbol(symbol, n);
        expect(there).not.toBe(symbol);
        const back = parseChordSymbol(transposeChordSymbol(there, -n))!;
        expect(back.root.pc, `${symbol} ${n}`).toBe(original.root.pc);
        expect(back.bass?.pc, `${symbol} ${n}`).toBe(original.bass?.pc);
        expect(back.qualityText, `${symbol} ${n}`).toBe(original.qualityText);
      }
    }
  });

  it('round-trips to the identical string for conventionally spelled chords', () => {
    for (const symbol of ['C', 'Am', 'Bb', 'F#m7', 'Eb/G', 'D/F#', 'Cmaj7', 'Gsus4']) {
      for (let n = 1; n <= 11; n += 1) {
        expect(transposeChordSymbol(transposeChordSymbol(symbol, n), -n), `${symbol} ${n}`).toBe(
          symbol,
        );
      }
    }
  });

  it('round-trips flat and sharp spellings with an explicit preference', () => {
    for (const n of [1, 2, 5, 7, 11]) {
      const flats = { preferFlats: true };
      const sharps = { preferFlats: false };
      expect(transposeChordSymbol(transposeChordSymbol('Db/Ab', n, flats), -n, flats)).toBe(
        'Db/Ab',
      );
      expect(transposeChordSymbol(transposeChordSymbol('C#m/G#', n, sharps), -n, sharps)).toBe(
        'C#m/G#',
      );
    }
  });

  it('keeps the chord type text byte for byte', () => {
    for (const text of [
      'maj7',
      'M7',
      'Δ7',
      '(add9)',
      '7(b9)',
      'm7-5',
      '6/9',
      'sus',
      '°7',
      'ø',
      '5',
    ]) {
      const symbol = `C${text}`;
      expect(transposeChordSymbol(symbol, 2)).toBe(`D${text}`);
    }
  });

  it('returns a non-chord and a zero shift unchanged', () => {
    expect(transposeChordSymbol('Chorus', 3)).toBe('Chorus');
    expect(transposeChordSymbol('C', NaN)).toBe('C');
    expect(transposeChordSymbol('C', Infinity)).toBe('C');
    expect(transposeChordSymbol('C♯m', 0)).toBe('C♯m');
    expect(transposeChordSymbol('C♯m', 12)).toBe('C♯m');
  });
});

describe('voicingsFor', () => {
  const counts = (key: GuitarKey, suffix: GuitarSuffix) => GUITAR_CHORDS[key][suffix]!.length;

  it('returns the exact entry: C major has 4 positions, F major 4, Bm7 4', async () => {
    for (const [symbol, key, suffix, expected] of [
      ['C', 'C', 'major', 4],
      ['F', 'F', 'major', 4],
      ['Bm7', 'B', 'm7', 4],
      ['G7', 'G', '7', 4],
      ['Em', 'E', 'minor', 4],
      ['F#m7b5', 'F#', 'm7b5', 4],
    ] as const) {
      const result = await voicingsFor(symbol);
      expect(result.kind, symbol).toBe('exact');
      if (result.kind !== 'exact') throw new Error('unreachable');
      expect(result.voicings, symbol).toHaveLength(expected);
      expect(result.voicings, symbol).toEqual(GUITAR_CHORDS[key][suffix]);
      expect(counts(key, suffix)).toBe(expected);
    }
  });

  it('understands the alternative spellings: CM7, Cmin, Dsus, [Am]', async () => {
    const a = await voicingsFor('CM7');
    const b = await voicingsFor('Cmaj7');
    expect(a).toEqual(b);
    expect((await voicingsFor('[Am]')).kind).toBe('exact');
    const dsus = await voicingsFor('Dsus');
    expect(dsus.kind === 'exact' && dsus.voicings).toEqual(GUITAR_CHORDS.D.sus4);
  });

  it('uses slash entries when the database has them (C/E, Am/G, D/F#, C7/G)', async () => {
    for (const [symbol, key, suffix] of [
      ['C/E', 'C', '/E'],
      ['Am/G', 'A', 'm/G'],
      ['D/F#', 'D', '/F#'],
      ['C7/G', 'C', '7sg'],
    ] as const) {
      const result = await voicingsFor(symbol);
      expect(result.kind, symbol).toBe('exact');
      expect(result.kind === 'exact' && result.voicings, symbol).toEqual(
        GUITAR_CHORDS[key][suffix],
      );
    }
  });

  it('falls back to the chord without bass plus a hint for a slash chord not in the database', async () => {
    const cOverD = await voicingsFor('C/D');
    expect(cOverD.kind).toBe('bass-hint');
    if (cOverD.kind !== 'bass-hint') throw new Error('unreachable');
    expect(cOverD.voicings).toEqual(GUITAR_CHORDS.C.major);
    expect(cOverD.hint).toBe('Bass: D');
    expect(cOverD.bass.pc).toBe(2);
    expect(cOverD.baseSymbol).toBe('C');
    expect(cOverD.symbol).toBe('C/D');

    const am7 = await voicingsFor('Am7/G');
    expect(am7.kind === 'bass-hint' && am7.voicings).toEqual(GUITAR_CHORDS.A.m7);
    expect(am7.kind === 'bass-hint' && am7.hint).toBe('Bass: G');

    const flat = await voicingsFor('Cm/Bb');
    expect(flat.kind === 'bass-hint' && flat.hint).toBe('Bass: Bb');
    expect(flat.kind === 'bass-hint' && flat.baseSymbol).toBe('Cm');
  });

  it('treats a bass equal to the root as the plain chord', async () => {
    const result = await voicingsFor('C/C');
    expect(result.kind === 'exact' && result.voicings).toEqual(GUITAR_CHORDS.C.major);
  });

  it('answers "no diagram" with a reason for unknown suffixes and non-chords', async () => {
    for (const symbol of ['C5', 'C7b13', 'Cmaj7#11/E']) {
      const result = await voicingsFor(symbol);
      expect(result.kind, symbol).toBe('none');
      if (result.kind !== 'none') throw new Error('unreachable');
      expect(result.reason).toBe('unknown-suffix');
      expect(result.message).toContain('kein Diagramm');
    }
    const word = await voicingsFor('Chorus');
    expect(word.kind).toBe('none');
    expect(word.kind === 'none' && word.reason).toBe('not-a-chord');
  });

  it('has voicings for every entry symbol of the database, except the entries left empty', async () => {
    for (const { key, suffix } of ENTRIES) {
      const result = await voicingsFor(entrySymbol(ROOTS.indexOf(key), suffix));
      if (GUITAR_CHORDS[key][suffix]!.length === 0) {
        expect(result.kind, `${key} ${suffix}`).toBe('none');
      } else {
        expect(result.kind, `${key} ${suffix}`).toBe('exact');
        expect(result.kind === 'exact' && result.voicings).toEqual(GUITAR_CHORDS[key][suffix]);
      }
    }
  });

  it('leaves exactly the alt entries empty: the source has no altered dominant in it', async () => {
    const empty = ENTRIES.filter(({ key, suffix }) => GUITAR_CHORDS[key][suffix]!.length === 0);
    expect(empty.map(({ suffix }) => suffix)).toEqual(Array(12).fill('alt'));
    const result = await voicingsFor('C7alt');
    expect(result).toMatchObject({ kind: 'none', reason: 'no-voicing', symbol: 'C7alt' });
    expect(result.kind === 'none' && result.message).toBe(
      'Für C7alt gibt es keinen geprüften Griff.',
    );
  });
});

describe('suffixesWithVoicings (the chips a picker offers)', () => {
  it('offers every type that has voicings and hides alt, for all 12 roots', async () => {
    for (const root of ROOTS) {
      const ids = await suffixesWithVoicings(ROOTS.indexOf(root));
      expect(ids.has('alt'), root).toBe(false);
      expect(ids.size, root).toBe(SUFFIX_CATALOG.length - 1);
      for (const id of ['major', 'minor', '7', '7b5', 'madd9', '11'])
        expect(ids.has(id)).toBe(true);
    }
  });

  it('keeps slash chips that fall back to the chord without its bass', async () => {
    // The data has no "/G#" entry for D; the lookup still answers with a bass hint.
    const ids = await suffixesWithVoicings(ROOTS.indexOf('D'));
    expect(ids.has('/G#')).toBe(true);
  });
});

describe('German notation (H = B natural, B = B-flat)', () => {
  const pcOf = (input: string, notation: Notation) => {
    const parsed = parseChordSymbol(input, { notation });
    return parsed ? [parsed.root.pc, parsed.quality, parsed.bass?.pc] : null;
  };

  // [input, expected in english mode, expected in german mode]; [root pc, quality, bass pc]
  const table: [string, unknown, unknown][] = [
    ['H', [11, 'major', undefined], [11, 'major', undefined]],
    ['Hm', [11, 'minor', undefined], [11, 'minor', undefined]],
    ['H7', [11, '7', undefined], [11, '7', undefined]],
    ['B', [11, 'major', undefined], [10, 'major', undefined]],
    ['Bm', [11, 'minor', undefined], [10, 'minor', undefined]],
    ['B7', [11, '7', undefined], [10, '7', undefined]],
    ['Bmaj7', [11, 'maj7', undefined], [10, 'maj7', undefined]],
    ['Hm/D', [11, 'minor', 2], [11, 'minor', 2]],
    ['D/H', [2, 'major', 11], [2, 'major', 11]],
    ['D/B', [2, 'major', 11], [2, 'major', 10]],
    ['Bm/D', [11, 'minor', 2], [10, 'minor', 2]],
    ['Bb', [10, 'major', undefined], [10, 'major', undefined]],
    ['Bbm7', [10, 'm7', undefined], [10, 'm7', undefined]],
    ['A#', [10, 'major', undefined], [10, 'major', undefined]],
    ['H#', [0, 'major', undefined], [0, 'major', undefined]],
    ['B#', [0, 'major', undefined], null],
    ['Hb', null, null],
    ['Hbm', null, null],
    ['D/Hb', null, null],
    ['[B7]', [11, '7', undefined], [10, '7', undefined]],
    ['Cis', null, null],
  ];

  it.each(table)('%s', (input, english, german) => {
    expect(pcOf(input, 'english')).toEqual(english);
    expect(pcOf(input, 'german')).toEqual(german);
  });

  it('defaults to English', () => {
    expect(parseChordSymbol('B')!.root.pc).toBe(11);
  });

  it('formats German chords in either notation', () => {
    const fmt = (s: string, from: Notation, to: Notation) =>
      formatChordSymbol(parseChordSymbol(s, { notation: from })!, to);
    expect(fmt('H7', 'german', 'english')).toBe('B7');
    expect(fmt('B7', 'german', 'english')).toBe('Bb7');
    expect(fmt('Bb7', 'german', 'english')).toBe('Bb7');
    expect(fmt('Bm/D', 'german', 'english')).toBe('Bbm/D');
    expect(fmt('B7', 'english', 'german')).toBe('H7');
    expect(fmt('Bb', 'english', 'german')).toBe('B');
    expect(fmt('D/B', 'english', 'german')).toBe('D/H');
    expect(fmt('Hm', 'german', 'german')).toBe('Hm');
    expect(fmt('Bm', 'german', 'german')).toBe('Bm');
  });

  // [symbol, semitones, expected], all with notation: 'german'
  const shifts: [string, number, string][] = [
    ['H', 1, 'C'],
    ['B', 2, 'C'],
    ['C', -1, 'H'],
    ['A', 1, 'B'],
    ['H', 0, 'H'],
    ['B', 1, 'H'],
    ['H', -1, 'B'],
    ['Hm', 2, 'C#m'],
    ['Bm', 1, 'Hm'],
    ['B7', 4, 'D7'],
    ['C', 10, 'B'],
    ['D/H', 3, 'F/D'],
    ['D/B', 3, 'F/Db'],
    ['Hm/D', 1, 'Cm/Eb'],
    ['A7', 2, 'H7'],
    ['Am', 2, 'Hm'],
    ['E', 3, 'G'],
    ['[H7]', 1, '[C7]'],
    ['F#m', 3, 'Am'],
    ['F#m', 5, 'Hm'],
  ];
  it.each(shifts)('german %s %i -> %s', (symbol, shift, expected) => {
    expect(transposeChordSymbol(symbol, shift, { notation: 'german' })).toBe(expected);
  });

  it('keeps English behaviour for the same symbols without the German option', () => {
    expect(transposeChordSymbol('H', 1)).toBe('C');
    expect(transposeChordSymbol('B', 1)).toBe('C');
    expect(transposeChordSymbol('C', -1)).toBe('B');
    expect(transposeChordSymbol('A', 1)).toBe('Bb');
  });

  it('honours preferFlats / sharps together with the German notation', () => {
    expect(transposeChordSymbol('C', 10, { notation: 'german', preferFlats: true })).toBe('B');
    expect(transposeChordSymbol('C', 10, { notation: 'german', preferFlats: false })).toBe('A#');
    expect(transposeChordSymbol('C', 11, { notation: 'german', preferFlats: false })).toBe('H');
    expect(transposeChordSymbol('B', 1, { notation: 'german', preferFlats: false })).toBe('H');
  });

  it('round-trips in German notation', () => {
    for (const symbol of ['H', 'B', 'Hm', 'Bm', 'B7', 'H7', 'D/H', 'Am', 'G/H', 'Em7']) {
      for (let n = 1; n <= 11; n += 1) {
        const opts = { notation: 'german' } as const;
        const back = transposeChordSymbol(transposeChordSymbol(symbol, n, opts), -n, opts);
        expect(back, `${symbol} ${n}`).toBe(symbol);
      }
    }
  });

  it('detectNotation: german if any chord has H as root or bass, else english', () => {
    expect(detectNotation(['C', 'G', 'Am', 'F'])).toBe('english');
    expect(detectNotation(['C', 'H7', 'Em'])).toBe('german');
    expect(detectNotation(['Hm'])).toBe('german');
    expect(detectNotation(['[Hm7]'])).toBe('german');
    expect(detectNotation(['D/H'])).toBe('german');
    expect(detectNotation(['B', 'Bb', 'Bm'])).toBe('english');
    expect(detectNotation([])).toBe('english');
    expect(detectNotation(['Hello', 'Verse', 'Am'])).toBe('english');
    expect(detectNotation(['Hello', 'Hm'])).toBe('german');
  });

  it('looks up German symbols by their meaning: B in German is B-flat', async () => {
    const german = await voicingsFor('B', { notation: 'german' });
    const english = await voicingsFor('B');
    expect(german.kind === 'exact' && german.voicings).toEqual(GUITAR_CHORDS.Bb.major);
    expect(english.kind === 'exact' && english.voicings).toEqual(GUITAR_CHORDS.B.major);
    const h = await voicingsFor('Hm', { notation: 'german' });
    expect(h.kind === 'exact' && h.voicings).toEqual(GUITAR_CHORDS.B.minor);
    const hint = await voicingsFor('C/B', { notation: 'german' });
    expect(hint.kind === 'bass-hint' && hint.hint).toBe('Bass: Bb');
  });
});
