// Pure helpers of the song view: what the chords look like after transposing
// and capo, how a chord row is cut into text and chord buttons, and the limits
// of the view controls.

import type { ParseOptions, Song } from './songSheet';
import { layoutChords, parseSongSheet, transposeSong, type ChordPlacement } from './songSheet';
import { VIEW_LIMITS, type SongRecord, type SongViewSettings } from './songStorage';

/**
 * Capo rule: the sheet shows the chords as they SOUND. With a capo on fret n the player
 * fingers shapes n semitones lower, so the shown shapes are `transpose - capo` semitones
 * from the sheet. (Capo 2 and transpose 0 turns A into G, the shape to play.)
 */
export function shapeShift(view: Pick<SongViewSettings, 'transpose' | 'capo'>): number {
  return view.transpose - (view.capo ?? 0);
}

export function shapesFor(song: Song, view: Pick<SongViewSettings, 'transpose' | 'capo'>): Song {
  const shift = shapeShift(view);
  return shift === 0 ? song : transposeSong(song, shift);
}

/** The parser options a record stands for ('auto' = let the parser decide). */
export function parseOptionsFor(record: Pick<SongRecord, 'format' | 'notation'>): ParseOptions {
  return {
    ...(record.format !== 'auto' ? { format: record.format } : {}),
    ...(record.notation !== 'auto' ? { notation: record.notation } : {}),
  };
}

export function parseRecord(record: Pick<SongRecord, 'text' | 'format' | 'notation'>): Song {
  return parseSongSheet(record.text, parseOptionsFor(record));
}

/** "+2", "−3" (a real minus sign) or "0". */
export function formatOffset(n: number): string {
  if (n === 0) return '0';
  return n > 0 ? `+${n}` : `−${Math.abs(n)}`;
}

export type ViewKey = keyof typeof VIEW_LIMITS;

/** `value` moved by `delta`, kept inside the limits of `key`. */
export function stepView(key: ViewKey, value: number, delta: number): number {
  const { min, max } = VIEW_LIMITS[key];
  return Math.min(max, Math.max(min, value + delta));
}

/** A chord row cut into runs of spaces and chords: `pad` spaces, then the chord. */
export interface RowSegment {
  pad: number;
  chord: ChordPlacement;
}

/** Uses layoutChords, so transposed (longer) chords never overlap. */
export function rowSegments(chords: readonly ChordPlacement[]): RowSegment[] {
  let cursor = 0;
  return layoutChords(chords).map((chord) => {
    const pad = Math.max(0, chord.column - cursor);
    cursor = Math.max(cursor, chord.column) + chord.symbol.length;
    return { pad, chord };
  });
}

/** Auto-scroll speed in CSS px per second for a level 1..10. */
export function pixelsPerSecond(level: number): number {
  return level * 8;
}

/** The first `maxLines` lines of a song (whole sections are cut at the line), for a preview. */
export function songHead(song: Song, maxLines: number): Song {
  let left = maxLines;
  const sections: Song['sections'] = [];
  for (const section of song.sections) {
    if (left <= 0) break;
    const lines = section.lines.slice(0, left);
    left -= lines.length + (section.label ? 1 : 0);
    sections.push({ ...section, lines });
  }
  return { ...song, sections };
}

/** The editor's info line, e.g. "Erkannt: Akkorde über dem Text · englische Notation · 12 Akkorde". */
export function describeSong(song: Song, chordCount: number): string {
  const format = song.format === 'chordpro' ? 'ChordPro' : 'Akkorde über dem Text';
  const notation = song.notation === 'german' ? 'deutsche Notation' : 'englische Notation';
  if (chordCount === 0) return `Erkannt: keine Akkorde · ${notation}`;
  const count = `${chordCount} ${chordCount === 1 ? 'Akkord' : 'Akkorde'}`;
  return `Erkannt: ${format} · ${notation} · ${count}`;
}
