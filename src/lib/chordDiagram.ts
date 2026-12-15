// Pure helpers for the guitar chord diagram: geometry (barre spans, number of
// frets shown) and the German screen-reader label. Semantics follow the open
// dataset @tombatossals/chords-db: six strings, low E first; `frets` are
// relative to `baseFret` (-1 = muted, 0 = open, n >= 1 = n-th fret of the
// window); `fingers` 0-4 (0 = none); `barres` are relative fret numbers.

import type { GuitarVoicing } from '../data/guitarChords';

/** The database voicing; a type-only import, so the data chunk stays lazy. */
export type ChordDiagramVoicing = GuitarVoicing;

export interface BarreSpan {
  /** Relative fret (1 = first fret of the window). */
  fret: number;
  /** First and last string index (0 = low E) fretted at that fret. */
  from: number;
  to: number;
}

const MIN_FRETS_SHOWN = 4;

const STRING_NAMES = ['tiefe E', 'A', 'D', 'G', 'H', 'hohe E'] as const;
const FINGER_NAMES = ['', 'Zeigefinger', 'Mittelfinger', 'Ringfinger', 'kleiner Finger'] as const;

/** Barre fret numbers to draw; a `capo` flag without a barre falls back to the lowest fretted fret. */
function barreFrets(v: ChordDiagramVoicing): number[] {
  if (v.barres.length > 0) return [...new Set(v.barres)].sort((a, b) => a - b);
  if (!v.capo) return [];
  const fretted = v.frets.filter((f) => f > 0);
  return fretted.length > 0 ? [Math.min(...fretted)] : [];
}

/** A barre spans from the first to the last string fretted at its fret. */
export function barreSpans(v: ChordDiagramVoicing): BarreSpan[] {
  const spans: BarreSpan[] = [];
  for (const fret of barreFrets(v)) {
    const idx = v.frets.flatMap((f, i) => (f === fret ? [i] : []));
    if (idx.length > 1) spans.push({ fret, from: idx[0], to: idx[idx.length - 1] });
  }
  return spans;
}

/** Whether string `i` is fretted at a barre's fret inside its span (drawn by the bar, not a dot). */
export function isCoveredByBarre(v: ChordDiagramVoicing, i: number): boolean {
  return barreSpans(v).some((b) => b.fret === v.frets[i] && i >= b.from && i <= b.to);
}

/** Frets drawn: at least 4, more if the voicing reaches further. */
export function fretsShown(v: ChordDiagramVoicing): number {
  return Math.max(MIN_FRETS_SHOWN, ...v.frets);
}

const fretText = (v: ChordDiagramVoicing, rel: number) => `${v.baseFret + rel - 1}. Bund`;

export function chordDiagramLabel(v: ChordDiagramVoicing, name?: string): string {
  const parts: string[] = [];
  const spans = barreSpans(v);
  for (const b of spans) {
    const finger = v.fingers[b.from] > 0 ? ` ${FINGER_NAMES[v.fingers[b.from]]}` : '';
    parts.push(
      `Barré im ${fretText(v, b.fret)} (${STRING_NAMES[b.from]}- bis ${STRING_NAMES[b.to]}-Saite)${finger}`,
    );
  }
  const muted: string[] = [];
  const open: string[] = [];
  v.frets.forEach((f, i) => {
    if (f === -1) muted.push(STRING_NAMES[i]);
    else if (f === 0) open.push(STRING_NAMES[i]);
    else if (!isCoveredByBarre(v, i)) {
      const finger = v.fingers[i] > 0 ? ` ${FINGER_NAMES[v.fingers[i]]}` : '';
      parts.push(`${STRING_NAMES[i]}-Saite ${fretText(v, f)}${finger}`);
    }
  });
  if (open.length > 0) parts.push(`leer: ${open.join(', ')}`);
  if (muted.length > 0) parts.push(`gedämpft: ${muted.join(', ')}`);
  const body = parts.join('; ');
  return name ? `${name}: ${body}` : body;
}
