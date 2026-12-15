import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { layoutChordRow, songChords, type ChordPlacement } from './songSheet';
import {
  describeSong,
  formatOffset,
  parseOptionsFor,
  parseRecord,
  rowSegments,
  shapeShift,
  shapesFor,
  songHead,
  stepView,
} from './songView';

const fixture = (name: string) => readFileSync(`tests/fixtures/songs/${name}`, 'utf8');
const record = (text: string, format = 'auto', notation = 'auto') =>
  ({ text, format, notation }) as Parameters<typeof parseRecord>[0];

describe('capo and transpose', () => {
  it('shows the shapes transpose - capo semitones from the sheet', () => {
    expect(shapeShift({ transpose: 0 })).toBe(0);
    expect(shapeShift({ transpose: 2 })).toBe(2);
    expect(shapeShift({ transpose: 0, capo: 2 })).toBe(-2);
    expect(shapeShift({ transpose: 2, capo: 2 })).toBe(0);
  });

  it('returns the song itself for a shift of 0 and transposes otherwise', () => {
    const song = parseRecord(record(fixture('amazing-grace.cho')));
    expect(shapesFor(song, { transpose: 0 })).toBe(song);
    expect(songChords(shapesFor(song, { transpose: 2 }))).toEqual(['A', 'A7', 'D', 'F#m', 'E']);
    // capo 2 cancels transpose +2
    expect(songChords(shapesFor(song, { transpose: 2, capo: 2 }))).toEqual(songChords(song));
  });

  it('keeps a German sheet German (H stays H)', () => {
    const song = parseRecord(record(fixture('kein-schoener-land.txt')));
    expect(song.notation).toBe('german');
    expect(songChords(song)).toContain('Hm');
    expect(songChords(shapesFor(song, { transpose: 0, capo: 2 }))).toContain('Am');
    expect(songChords(shapesFor(song, { transpose: 1 }))).toContain('Cm');
  });
});

describe('controls', () => {
  it('formats the offset with a real minus', () => {
    expect([formatOffset(0), formatOffset(3), formatOffset(-4)]).toEqual(['0', '+3', '−4']);
  });

  it('keeps steps inside the limits', () => {
    expect(stepView('transpose', 11, 1)).toBe(11);
    expect(stepView('transpose', -11, -1)).toBe(-11);
    expect(stepView('capo', 0, -1)).toBe(0);
    expect(stepView('capo', 12, 1)).toBe(12);
    expect(stepView('fontSize', 14, 1)).toBe(15);
    expect(stepView('scrollSpeed', 1, -1)).toBe(1);
  });
});

describe('rowSegments', () => {
  const chords = (...cols: [string, number][]): ChordPlacement[] =>
    cols.map(([symbol, column]) => ({ symbol, column }));

  it('places chords at their columns', () => {
    expect(rowSegments(chords(['G', 1], ['C', 8]))).toEqual([
      { pad: 1, chord: { symbol: 'G', column: 1 } },
      { pad: 6, chord: { symbol: 'C', column: 8 } },
    ]);
  });

  it('matches layoutChordRow once transposed chords grow and would overlap', () => {
    const wide = chords(['C', 0], ['D', 2], ['E', 4]);
    const grown = wide.map((c) => ({ ...c, symbol: `${c.symbol}#m7` }));
    const text = rowSegments(grown)
      .map(({ pad, chord }) => ' '.repeat(pad) + chord.symbol)
      .join('');
    expect(text).toBe(layoutChordRow(grown));
    expect(text).toBe('C#m7 D#m7 E#m7');
  });

  it('never lets two chords touch', () => {
    const song = parseRecord(record(fixture('amazing-grace.txt')));
    const shown = shapesFor(song, { transpose: 6 });
    for (const section of shown.sections) {
      for (const line of section.lines) {
        if (line.kind !== 'pair') continue;
        const row = rowSegments(line.chords);
        let end = -1;
        for (const { pad, chord } of row) {
          const start = end < 0 ? pad : end + pad;
          if (end >= 0) expect(pad).toBeGreaterThanOrEqual(1);
          end = start + chord.symbol.length;
        }
      }
    }
  });
});

describe('record helpers', () => {
  it('passes only forced options to the parser', () => {
    expect(parseOptionsFor({ format: 'auto', notation: 'auto' })).toEqual({});
    expect(parseOptionsFor({ format: 'chordpro', notation: 'german' })).toEqual({
      format: 'chordpro',
      notation: 'german',
    });
  });

  it('describes what was detected', () => {
    const grace = parseRecord(record(fixture('amazing-grace.txt')));
    expect(describeSong(grace, songChords(grace).length)).toBe(
      'Erkannt: Akkorde über dem Text · englische Notation · 5 Akkorde',
    );
    const cho = parseRecord(record(fixture('amazing-grace.cho')));
    expect(describeSong(cho, 1)).toBe('Erkannt: ChordPro · englische Notation · 1 Akkord');
    const de = parseRecord(record(fixture('kein-schoener-land.txt')));
    expect(describeSong(de, 4)).toContain('deutsche Notation');
    expect(describeSong(parseRecord(record('nur Text')), 0)).toBe(
      'Erkannt: keine Akkorde · englische Notation',
    );
  });

  it('cuts a preview at the line limit', () => {
    const song = parseRecord(record(fixture('amazing-grace.txt')));
    const total = song.sections.reduce((n, s) => n + s.lines.length, 0);
    const head = songHead(song, 5);
    const kept = head.sections.reduce((n, s) => n + s.lines.length, 0);
    expect(total).toBeGreaterThan(5);
    expect(kept).toBeLessThanOrEqual(5);
    expect(kept).toBeGreaterThan(0);
  });
});
