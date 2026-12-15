import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  layoutChordRow,
  layoutChords,
  normalizeSheetText,
  parseSongSheet,
  songChords,
  transposeSong,
  type ChordPlacement,
  type Line,
  type Song,
} from './songSheet';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../../tests/fixtures/songs');

/** The `# ...` source header of a .txt fixture is not part of the pasted sheet. */
function fixture(name: string): string {
  const text = readFileSync(join(FIXTURES, name), 'utf8');
  return name.endsWith('.cho') ? text : text.replace(/^(?:# .*\n)+/, '');
}

const NBSP = String.fromCharCode(0xa0);
const ZWSP = String.fromCharCode(0x200b);
const BOM = String.fromCharCode(0xfeff);
const THIN = String.fromCharCode(0x2009);

/** "G@0" style summary of a chord row. */
const at = (chords: ChordPlacement[]) => chords.map((c) => `${c.symbol}@${c.column}`);
const kinds = (lines: Line[]) => lines.map((l) => l.kind);
const labels = (song: Song) => song.sections.map((s) => s.label);

/** The placements of the only chord row of a one-line sheet. */
function rowOf(text: string): string[] {
  const line = parseSongSheet(text).sections[0].lines[0];
  if (line.kind !== 'pair' && line.kind !== 'chords')
    throw new Error(`not a chord row: ${line.kind}`);
  return at(line.chords);
}

describe('normalizeSheetText', () => {
  it('turns CRLF, CR and Unicode line separators into LF', () => {
    const ls = String.fromCharCode(0x2028);
    expect(normalizeSheetText(`a\r\nb\rc${ls}d`)).toBe('a\nb\nc\nd');
  });

  it('turns NBSP and other Unicode spaces into plain spaces', () => {
    expect(normalizeSheetText(`C${NBSP}${NBSP}G${THIN}D`)).toBe('C  G D');
  });

  it('removes zero-width characters and a BOM', () => {
    expect(normalizeSheetText(`${BOM}Am${ZWSP}7`)).toBe('Am7');
  });

  it('expands tabs to the next multiple of 4 and trims trailing whitespace', () => {
    expect(normalizeSheetText('\tC\t\tG  \t')).toBe('    C       G');
    expect(normalizeSheetText('ab\tc')).toBe('ab  c');
  });
});

describe('Amazing Grace (public domain fixtures)', () => {
  const cho = parseSongSheet(fixture('amazing-grace.cho'));
  const over = parseSongSheet(fixture('amazing-grace.txt'));

  it('reads ChordPro directives', () => {
    expect(cho.format).toBe('chordpro');
    expect(cho.title).toBe('Amazing Grace');
    expect(cho.artist).toBe('John Newton');
    expect(cho.key).toBe('G');
    expect(cho.capo).toBe(2);
    expect(cho.notation).toBe('english');
    expect(labels(cho)).toEqual(['Verse 1', 'Verse 2', undefined]);
    expect(cho.sections[2].lines).toEqual([
      { kind: 'comment', text: 'Repeat the first verse softly' },
    ]);
  });

  it('turns ChordPro inline chords into pair lines with columns from the lyric offsets', () => {
    const [first, , , last] = cho.sections[0].lines;
    expect(first).toEqual({
      kind: 'pair',
      lyrics: 'Amazing grace, how sweet the sound',
      chords: [
        { symbol: 'G', column: 1 },
        { symbol: 'G7', column: 8 },
        { symbol: 'C', column: 19 },
        { symbol: 'G', column: 29 },
      ],
    });
    // "see[D]": a chord at the very end of the line sits at lyrics.length
    expect(last.kind === 'pair' && at(last.chords)).toEqual(['Em@4', 'D@15', 'G@21', 'D@24']);
    expect(last.kind === 'pair' && last.lyrics.length).toBe(24);
  });

  it('reads the chords-over-lyrics version: header lines, sections, capo, key', () => {
    expect(over.format).toBe('chords-over-lyrics');
    expect(over.capo).toBe(2);
    expect(over.key).toBe('G');
    expect(over.notation).toBe('english');
    expect(labels(over)).toEqual(['Intro', 'Verse 1', 'Verse 2']);
    expect(over.sections[0].lines).toEqual([
      {
        kind: 'chords',
        chords: [
          { symbol: 'G', column: 0 },
          { symbol: 'C', column: 3 },
          { symbol: 'G', column: 6 },
        ],
      },
    ]);
    expect(kinds(over.sections[1].lines)).toEqual(['pair', 'pair', 'pair', 'pair']);
  });

  it('puts chords over the right words', () => {
    const line = over.sections[1].lines[0];
    if (line.kind !== 'pair') throw new Error('pair expected');
    const cols = line.chords.map((c) => c.column);
    expect(cols).toEqual([
      line.lyrics.indexOf('mazing'),
      line.lyrics.indexOf('grace'),
      line.lyrics.indexOf('sweet'),
      line.lyrics.indexOf('sound'),
    ]);
  });

  it('both formats give the same verses', () => {
    expect(over.sections.slice(1)).toEqual(cho.sections.slice(0, 2));
  });

  it('lists the distinct chords in order of appearance', () => {
    expect(songChords(cho)).toEqual(['G', 'G7', 'C', 'Em', 'D']);
    expect(songChords(over)).toEqual(['G', 'C', 'G7', 'Em', 'D']);
  });
});

describe('Oh! Susanna (Ultimate Guitar raw markup)', () => {
  const song = parseSongSheet(fixture('oh-susanna.txt'));

  it('detects chords over lyrics and strips [ch] marks', () => {
    expect(song.format).toBe('chords-over-lyrics');
    expect(song.notation).toBe('english');
    expect(labels(song)).toEqual(['Intro', 'Verse', 'Chorus']);
    expect(JSON.stringify(song)).not.toMatch(/\[\/?ch\]/);
  });

  it('keeps [tab] content as tab lines and reads the chord row with decorations', () => {
    const intro = song.sections[0].lines;
    expect(kinds(intro)).toEqual(['tab', 'tab', 'tab', 'tab', 'tab', 'tab', 'chords']);
    expect(intro[0]).toEqual({ kind: 'tab', text: 'e|-----------0-----------|' });
    expect(intro[5]).toEqual({ kind: 'tab', text: 'E|-3---------------------|' });
    expect(intro[6]).toEqual({
      kind: 'chords',
      chords: [
        { symbol: 'G', column: 0 },
        { symbol: '|', column: 4, decoration: true },
        { symbol: 'D', column: 8 },
        { symbol: '|', column: 12, decoration: true },
        { symbol: 'G', column: 16 },
        { symbol: 'x2', column: 20, decoration: true },
      ],
    });
  });

  it('pairs each verse line with the chords above it', () => {
    const verse = song.sections[1].lines;
    expect(kinds(verse)).toEqual(['pair', 'pair', 'empty', 'pair', 'pair']);
    const first = verse[0];
    if (first.kind !== 'pair') throw new Error('pair expected');
    expect(first.lyrics).toBe('I come from Alabama with my banjo on my knee,');
    expect(first.chords.map((c) => c.symbol)).toEqual(['G', 'C', 'D', 'G']);
    expect(first.chords.map((c) => c.column)).toEqual([
      first.lyrics.indexOf('come'),
      first.lyrics.indexOf('bama'),
      first.lyrics.indexOf('banjo'),
      first.lyrics.indexOf('knee'),
    ]);
  });

  it('chorus has two pairs and the chord strip skips decorations', () => {
    expect(kinds(song.sections[2].lines)).toEqual(['pair', 'pair']);
    expect(songChords(song)).toEqual(['G', 'D', 'C']);
  });
});

describe('Kein schöner Land (German notation)', () => {
  const song = parseSongSheet(fixture('kein-schoener-land.txt'));

  it('detects German notation from H, reads Kapo/Tonart and the German headers', () => {
    expect(song.notation).toBe('german');
    expect(song.capo).toBe(2);
    expect(song.key).toBe('D');
    expect(labels(song)).toEqual(['Einleitung', 'Strophe 1', 'Strophe 2']);
  });

  it('reads "Einleitung: D A D" as a header plus a chord row', () => {
    expect(song.sections[0].lines).toEqual([
      {
        kind: 'chords',
        chords: [
          { symbol: 'D', column: 12 },
          { symbol: 'A', column: 14 },
          { symbol: 'D', column: 16 },
        ],
      },
    ]);
  });

  it('keeps Hm as written and pairs the chord rows', () => {
    const lines = song.sections[1].lines;
    expect(kinds(lines)).toEqual(['pair', 'pair', 'pair', 'pair', 'pair']);
    const second = lines[1];
    expect(second.kind === 'pair' && second.chords.map((c) => c.symbol)).toEqual(['Hm', 'E7', 'A']);
    expect(songChords(song)).toEqual(['D', 'A', 'G', 'Hm', 'E7']);
  });

  it('transposes in German: A +2 is H, Hm +2 is C#m, key follows', () => {
    const up = transposeSong(song, 2);
    expect(up.notation).toBe('german');
    expect(up.key).toBe('E');
    expect(songChords(up)).toEqual(['E', 'H', 'A', 'C#m', 'F#7']);
  });
});

describe('German B is B-flat', () => {
  const sheet = 'Hm   B   F\nla la la la la\n';

  it('reads B as B-flat once an H shows the sheet is German', () => {
    const song = parseSongSheet(sheet);
    expect(song.notation).toBe('german');
    expect(transposeSong(song, 2).sections[0].lines[0]).toMatchObject({
      chords: [{ symbol: 'C#m' }, { symbol: 'C' }, { symbol: 'G' }],
    });
  });

  it('the same B in a sheet without H is B natural', () => {
    const song = parseSongSheet('Em   B   F\nla la la la la\n');
    expect(song.notation).toBe('english');
    expect(songChords(transposeSong(song, 1))).toEqual(['Fm', 'C', 'F#']);
  });

  it('opts.notation overrides detection', () => {
    const song = parseSongSheet('Em   B   F\nla la la la la\n', { notation: 'german' });
    expect(song.notation).toBe('german');
    expect(songChords(transposeSong(song, 2))).toEqual(['F#m', 'C', 'G']);
  });
});

describe('chord-line detection: lyrics that look like chords stay lyrics', () => {
  it.each([
    'Am I wrong',
    'A man of constant sorrow',
    'Em, wait',
    'A, B, C and D',
    'Bad Dm',
    'Dm7xyz',
    'Amen',
    'C is for cookie',
  ])('"%s" is not a chord line', (text) => {
    const song = parseSongSheet(`${text}\nsomething else here`);
    expect(song.sections[0].lines).toEqual([
      { kind: 'lyrics', text },
      { kind: 'lyrics', text: 'something else here' },
    ]);
  });

  it('lets a lyric that starts with a chord word sit under a real chord line', () => {
    const song = parseSongSheet('C        G\nAm I wrong\n');
    expect(song.sections[0].lines).toEqual([
      {
        kind: 'pair',
        chords: [
          { symbol: 'C', column: 0 },
          { symbol: 'G', column: 9 },
        ],
        lyrics: 'Am I wrong',
      },
    ]);
  });

  it('a chord row followed by another chord row is two chord-only lines', () => {
    const song = parseSongSheet('C G\nAm F\nla la la');
    expect(kinds(song.sections[0].lines)).toEqual(['chords', 'pair']);
  });

  it('a lone lyric line without chords stays lyrics', () => {
    expect(kinds(parseSongSheet('Just words, no music').sections[0].lines)).toEqual(['lyrics']);
  });
});

describe('decorations on chord lines', () => {
  it('reads bar lines and repeat marks', () => {
    expect(rowOf('| Am | G | x2')).toEqual(['|@0', 'Am@2', '|@5', 'G@7', '|@9', 'x2@11']);
  });

  it('splits bar lines and (x2) glued to chords', () => {
    expect(rowOf('|Am|G|')).toEqual(['|@0', 'Am@1', '|@3', 'G@4', '|@5']);
    expect(rowOf('Am G(x2)')).toEqual(['Am@0', 'G@3', '(x2)@4']);
    expect(rowOf('||: C G :||')).toEqual(['||:@0', 'C@4', 'G@6', ':||@8']);
  });

  it('reads N.C., dashes and slashes', () => {
    expect(rowOf('C - G - N.C.')).toEqual(['C@0', '-@2', 'G@4', '-@6', 'N.C.@8']);
    expect(rowOf('C / / G /')).toEqual(['C@0', '/@2', '/@4', 'G@6', '/@8']);
  });

  it('marks decorations and never transposes them', () => {
    const song = parseSongSheet('| Am | N.C. x2\nla la');
    const line = transposeSong(song, 2).sections[0].lines[0];
    expect(line.kind === 'pair' && line.chords).toEqual([
      { symbol: '|', column: 0, decoration: true },
      { symbol: 'Bm', column: 2 },
      { symbol: '|', column: 5, decoration: true },
      { symbol: 'N.C.', column: 7, decoration: true },
      { symbol: 'x2', column: 12, decoration: true },
    ]);
  });

  it('a line of decorations only is not a chord line', () => {
    expect(parseSongSheet('| | |\nla').sections[0].lines[0]).toEqual({
      kind: 'lyrics',
      text: '| | |',
    });
  });

  it('keeps bracketed chords, slash chords and odd suffixes as written', () => {
    expect(rowOf('(Bb) D/F# Cmaj7 C7b9 Asus')).toEqual([
      '(Bb)@0',
      'D/F#@5',
      'Cmaj7@10',
      'C7b9@16',
      'Asus@21',
    ]);
  });
});

describe('section headers', () => {
  it.each([
    ['[Verse]', 'Verse'],
    ['[Verse 2]', 'Verse 2'],
    ['[Chorus]', 'Chorus'],
    ['[Pre-Chorus]', 'Pre-Chorus'],
    ['[Intro]', 'Intro'],
    ['[Bridge]', 'Bridge'],
    ['[Outro]', 'Outro'],
    ['[Solo]', 'Solo'],
    ['[Guitar Solo]', 'Guitar Solo'],
    ['[Verse 1: Jane]', 'Verse 1: Jane'],
    ['Chorus:', 'Chorus'],
    ['Refrain:', 'Refrain'],
    ['Strophe 1:', 'Strophe 1'],
    ['Verse 3', 'Verse 3'],
    ['  Chorus: (x2)', 'Chorus'],
  ])('%s -> label "%s"', (header, label) => {
    const song = parseSongSheet(`${header}\nC   G\nla la\n`);
    expect(song.sections).toHaveLength(1);
    expect(song.sections[0].label).toBe(label);
    expect(kinds(song.sections[0].lines)).toEqual(['pair']);
  });

  it('a bracketed chord alone on a line is a chord row, not a header', () => {
    const song = parseSongSheet('[Am]\nla la');
    expect(song.sections[0].label).toBeUndefined();
    expect(song.sections[0].lines[0]).toMatchObject({ kind: 'pair', chords: [{ symbol: '[Am]' }] });
  });

  it('keeps empty sections and drops stray blank lines', () => {
    const song = parseSongSheet('\n\n[Verse]\n\n[Chorus]\nC\nla\n\n\n\n[Outro]\n\n');
    expect(song.sections).toEqual([
      { label: 'Verse', lines: [] },
      {
        label: 'Chorus',
        lines: [{ kind: 'pair', chords: [{ symbol: 'C', column: 0 }], lyrics: 'la' }],
      },
      { label: 'Outro', lines: [] },
    ]);
  });

  it('keeps one blank line between stanzas of a section, collapsing runs', () => {
    const song = parseSongSheet('[Verse]\nC\nla\n\n\n\nG\nlo');
    expect(kinds(song.sections[0].lines)).toEqual(['pair', 'empty', 'pair']);
  });

  it('text before the first header is an unlabelled section', () => {
    const song = parseSongSheet('C\nla\n[Chorus]\nG\nlo');
    expect(labels(song)).toEqual([undefined, 'Chorus']);
  });
});

describe('capo and key header lines', () => {
  it.each([
    ['Capo: 2nd fret', 2],
    ['Capo 3', 3],
    ['capo on 4th fret', 4],
    ['Capo: 1st fret', 1],
    ['Capo 7', 7],
    ['Kapo 2. Bund', 2],
    ['No capo', 0],
  ])('"%s" -> capo %i and the line is consumed', (header, capo) => {
    const song = parseSongSheet(`${header}\nC\nla`);
    expect(song.capo).toBe(capo);
    expect(song.sections[0].lines).toHaveLength(1);
  });

  it('"Capo 15" is no capo (not a guitar fret) and stays a lyric', () => {
    const song = parseSongSheet('Capo 15\nla');
    expect(song.capo).toBeUndefined();
    expect(kinds(song.sections[0].lines)).toEqual(['lyrics', 'lyrics']);
  });

  it('reads "Key: Am"', () => {
    expect(parseSongSheet('Key: Am\nC\nla').key).toBe('Am');
  });
});

describe('copy-paste noise', () => {
  it('reads NBSP between chords, zero-width marks and CRLF like plain text', () => {
    const text = `[Verse]\r\nC${NBSP}${NBSP}${NBSP}G${ZWSP}\r\nHello${NBSP}wor${ZWSP}ld\r\n`;
    const song = parseSongSheet(text);
    expect(song.sections[0].lines).toEqual([
      {
        kind: 'pair',
        chords: [
          { symbol: 'C', column: 0 },
          { symbol: 'G', column: 4 },
        ],
        lyrics: 'Hello world',
      },
    ]);
  });

  it('keeps columns right when chord and lyric lines are indented with tabs', () => {
    const song = parseSongSheet('\tC\t\tG\n\tHello there');
    expect(song.sections[0].lines).toEqual([
      {
        kind: 'pair',
        chords: [
          { symbol: 'C', column: 4 },
          { symbol: 'G', column: 12 },
        ],
        lyrics: '    Hello there',
      },
    ]);
  });

  it('removes a BOM at the start of the sheet', () => {
    expect(parseSongSheet(`${BOM}[Verse]\nC\nla`).sections[0].label).toBe('Verse');
  });
});

describe('sheets without chords and edge shapes', () => {
  it('a sheet with no chords at all is plain lyrics in one section', () => {
    const song = parseSongSheet('Twinkle twinkle little star\nHow I wonder what you are\n');
    expect(song).toEqual({
      notation: 'english',
      format: 'chords-over-lyrics',
      sections: [
        {
          lines: [
            { kind: 'lyrics', text: 'Twinkle twinkle little star' },
            { kind: 'lyrics', text: 'How I wonder what you are' },
          ],
        },
      ],
    });
    expect(songChords(song)).toEqual([]);
  });

  it('empty and whitespace-only input give a song without sections', () => {
    expect(parseSongSheet('').sections).toEqual([]);
    expect(parseSongSheet(' \n\t\n').sections).toEqual([]);
  });

  it('a chord row at the end of the sheet is chord-only', () => {
    const song = parseSongSheet('[Outro]\nC  G');
    expect(song.sections[0].lines).toEqual([
      {
        kind: 'chords',
        chords: [
          { symbol: 'C', column: 0 },
          { symbol: 'G', column: 3 },
        ],
      },
    ]);
  });

  it('recognises tab lines without [tab] markers', () => {
    const song = parseSongSheet('[Riff]\ne|---0---3---|\nB|---1---0---|\nC\nla');
    expect(kinds(song.sections[0].lines)).toEqual(['tab', 'tab', 'pair']);
  });

  it('a header word on the line under a chord row starts a section instead of being its lyric', () => {
    const song = parseSongSheet('C\nChorus\nla');
    expect(labels(song)).toEqual([undefined, 'Chorus']);
    expect(kinds(song.sections[0].lines)).toEqual(['chords']);
  });
});

describe('ChordPro details', () => {
  const cho = (body: string) => parseSongSheet(`{title: T}\n${body}`);

  it('detects ChordPro from inline chords without any directive', () => {
    const song = parseSongSheet('[G]Amazing [C]grace');
    expect(song.format).toBe('chordpro');
    expect(song.sections[0].lines[0]).toEqual({
      kind: 'pair',
      chords: [
        { symbol: 'G', column: 0 },
        { symbol: 'C', column: 8 },
      ],
      lyrics: 'Amazing grace',
    });
  });

  it('puts chords at the line end on lyrics.length and stacked chords on one column', () => {
    const line = cho('Hello [C]world[G]\nA[D][A]b').sections[0].lines;
    expect(line[0]).toEqual({
      kind: 'pair',
      chords: [
        { symbol: 'C', column: 6 },
        { symbol: 'G', column: 11 },
      ],
      lyrics: 'Hello world',
    });
    expect(at((line[1] as { chords: ChordPlacement[] }).chords)).toEqual(['D@1', 'A@1']);
  });

  it('a chord-only row [G] [C] [D] reads "G C D"', () => {
    const line = cho('[G] [C]  [D]').sections[0].lines[0];
    if (line.kind !== 'chords') throw new Error('chords expected');
    expect(layoutChordRow(line.chords)).toBe('G C  D');
  });

  it('reads sections, comments, tab blocks and ignores unknown directives and # comments', () => {
    const song = parseSongSheet(
      [
        '# a comment',
        '{t: Song}',
        '{st: Someone}',
        '{tempo: 120}',
        '{soc}',
        '[C]Chorus [G]line',
        '{eoc}',
        '',
        '{c: Bridge next}',
        '{start_of_bridge: Middle}',
        '[Am]bridge',
        '{end_of_bridge}',
        '{sot}',
        'e|---0---|',
        '',
        'B|---1---|',
        '{eot}',
        '[Em]after',
      ].join('\n'),
    );
    expect(song.title).toBe('Song');
    expect(song.artist).toBe('Someone');
    expect(labels(song)).toEqual(['Chorus', undefined, 'Middle', undefined]);
    expect(kinds(song.sections[1].lines)).toEqual(['comment']);
    expect(kinds(song.sections[3].lines)).toEqual(['tab', 'empty', 'tab', 'pair']);
  });

  it('{artist} wins over {subtitle}, {title}/{t} and {key}/{capo} are read', () => {
    const song = parseSongSheet('{st: Sub}\n{artist: Real}\n{key: Bb}\n{capo: 3}\n[C]x');
    expect(song).toMatchObject({ artist: 'Real', key: 'Bb', capo: 3 });
  });

  it('keeps a bracket that is no chord ([*Fine]) in the lyrics and reads section headers', () => {
    const song = parseSongSheet('[Verse 1]\n[C]Hello [*Fine]there');
    expect(song.sections[0].label).toBe('Verse 1');
    expect(song.sections[0].lines[0]).toEqual({
      kind: 'pair',
      chords: [{ symbol: 'C', column: 0 }],
      lyrics: 'Hello [*Fine]there',
    });
  });

  it('format override: the same text read as chords over lyrics keeps brackets in the text', () => {
    const song = parseSongSheet('[G]Amazing [C]grace', { format: 'chords-over-lyrics' });
    expect(song.format).toBe('chords-over-lyrics');
    expect(song.sections[0].lines[0]).toEqual({ kind: 'lyrics', text: '[G]Amazing [C]grace' });
  });

  it('an UG sheet with [Verse] headers and no chord in brackets is not mistaken for ChordPro', () => {
    expect(parseSongSheet('[Verse]\nC G\nla la\n[Chorus]\nF\nlo').format).toBe(
      'chords-over-lyrics',
    );
  });
});

describe('transposeSong', () => {
  const song = parseSongSheet(fixture('amazing-grace.cho'));

  it('moves every chord and the key, keeps suffix, capo, lyrics and columns', () => {
    const up = transposeSong(song, 2);
    expect(songChords(up)).toEqual(['A', 'A7', 'D', 'F#m', 'E']);
    expect(up.key).toBe('A');
    expect(up.capo).toBe(2);
    const line = up.sections[0].lines[0];
    expect(line).toEqual({
      kind: 'pair',
      lyrics: 'Amazing grace, how sweet the sound',
      chords: [
        { symbol: 'A', column: 1 },
        { symbol: 'A7', column: 8 },
        { symbol: 'D', column: 19 },
        { symbol: 'A', column: 29 },
      ],
    });
  });

  it('is pure and round-trips', () => {
    const before = JSON.stringify(song);
    const up = transposeSong(song, 5);
    expect(JSON.stringify(song)).toBe(before);
    expect(transposeSong(up, -5)).toEqual(song);
    expect(transposeSong(song, 12)).toEqual(song);
  });

  it('keeps flat spelling and slash chords', () => {
    const flat = parseSongSheet('Bb   Eb/G\nla la');
    expect(songChords(transposeSong(flat, 2))).toEqual(['C', 'F/A']);
    expect(songChords(transposeSong(flat, -1))).toEqual(['A', 'D/Gb']);
  });

  it('leaves tab, lyrics and comments alone', () => {
    const s = parseSongSheet('{c: hi}\n[tab]e|---0---|[/tab]\nplain words');
    expect(transposeSong(s, 3).sections).toEqual(s.sections);
  });
});

describe('songChords', () => {
  it('lists each chord once in order of appearance, without brackets', () => {
    const song = parseSongSheet('C (Am) G\nla la la\nAm C/G Amin F\nla la la');
    expect(songChords(song)).toEqual(['C', 'Am', 'G', 'C/G', 'F']);
  });

  it('is empty for a song without chords', () => {
    expect(songChords(parseSongSheet('just lyrics'))).toEqual([]);
  });
});

describe('layoutChords / layoutChordRow', () => {
  const c = (symbol: string, column: number): ChordPlacement => ({ symbol, column });

  it('leaves chords with room between them where they are', () => {
    expect(layoutChords([c('C', 0), c('G', 5)])).toEqual([c('C', 0), c('G', 5)]);
    expect(layoutChordRow([c('C', 0), c('G', 5)])).toBe('C    G');
  });

  it('pushes a chord right so that one space remains between neighbours', () => {
    expect(layoutChords([c('F#m7', 0), c('G', 2)]).map((x) => x.column)).toEqual([0, 5]);
    expect(layoutChordRow([c('F#m7', 0), c('G', 2)])).toBe('F#m7 G');
  });

  it('cascades to the right but never moves a chord left', () => {
    const cols = layoutChords([c('Am7', 0), c('Dm', 1), c('G7', 2), c('C', 20)]).map(
      (x) => x.column,
    );
    expect(cols).toEqual([0, 4, 7, 20]);
  });

  it('sorts by column and keeps input order for equal columns', () => {
    expect(layoutChords([c('G', 4), c('D', 0), c('A', 0)]).map((x) => x.symbol)).toEqual([
      'D',
      'A',
      'G',
    ]);
    expect(layoutChordRow([c('G', 4), c('D', 0), c('A', 0)])).toBe('D A G');
  });

  it('honours a custom gap and does not mutate its input', () => {
    const input = [c('C', 0), c('G', 1)];
    expect(layoutChordRow(input, 3)).toBe('C   G');
    expect(input).toEqual([c('C', 0), c('G', 1)]);
  });

  it('transposition that lengthens symbols never makes chords touch', () => {
    const song = parseSongSheet('C G Am F\nla la la la');
    const line = transposeSong(song, 1).sections[0].lines[0];
    if (line.kind !== 'pair') throw new Error('pair expected');
    const placed = layoutChords(line.chords);
    for (let i = 1; i < placed.length; i++) {
      const prev = placed[i - 1];
      expect(placed[i].column).toBeGreaterThanOrEqual(prev.column + prev.symbol.length + 1);
    }
    expect(layoutChordRow(line.chords)).toBe('C# Ab Bbm F#');
  });
});

describe('performance', () => {
  // Wall-clock limits measure the machine as much as the parser: the same tree took about
  // 3 ms here and 10.6 ms (best of 7) on a GitHub runner. So this pins the two properties
  // that matter on any device: parsing grows linearly with the sheet, and a long song stays
  // far inside an interactive budget (50 ms, three frames at 60 Hz).
  const sheetOf = (minLines: number) => {
    const block = fixture('amazing-grace.txt') + '\n' + fixture('oh-susanna.txt') + '\n';
    let text = '';
    while (text.split('\n').length < minLines) text += block;
    return text;
  };
  const bestOf7 = (text: string) => {
    parseSongSheet(text); // warm up
    let best = Infinity;
    for (let run = 0; run < 7; run++) {
      const t0 = performance.now();
      parseSongSheet(text);
      best = Math.min(best, performance.now() - t0);
    }
    return best;
  };

  it('parses a 500-line sheet within an interactive budget', () => {
    const text = sheetOf(500);
    expect(text.split('\n').length).toBeGreaterThanOrEqual(500);
    const best = bestOf7(text);
    console.info(`parseSongSheet: 500+ lines in ${best.toFixed(2)} ms (best of 7)`);
    expect(best).toBeLessThan(50);
  });

  it('scales linearly: eight times the lines take well under sixteen times as long', () => {
    const small = bestOf7(sheetOf(500));
    const large = bestOf7(sheetOf(4000));
    console.info(
      `parseSongSheet: 500 -> 4000 lines: ${small.toFixed(2)} -> ${large.toFixed(2)} ms`,
    );
    // Linear is about 8x, quadratic would be about 64x.
    expect(large).toBeLessThan(small * 16);
  });
});
