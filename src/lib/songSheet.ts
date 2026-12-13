// Song sheet parser: turns a chord sheet the user pasted into a structured song model.
//
// Pure TypeScript, no React, no dependency. Chord symbols are judged and transposed by
// chordLibrary.ts; this module only decides WHICH tokens of a text are chords and where they sit.
//
// Two formats are read (auto-detected, or forced with `opts.format`):
//   - ChordPro: `{title: ...}` directives and inline chords `[G]Amazing [C]grace`.
//   - Chords over lyrics, as Ultimate Guitar and most sites show it: a chord line above the lyric
//     line, the chord's column is where it sits in the text. UG raw markup `[ch]C[/ch]` and
//     `[tab]...[/tab]` is understood.
// Both end up in the same model: a `pair` line carries chords with columns plus the lyric line,
// so a renderer needs one code path.
//
// A line of a chords-over-lyrics sheet is a CHORD LINE when
//   1. it is not empty, not inside a tab block and not a section header, and
//   2. every whitespace-separated token is a chord (parseChordSymbol in the song's notation) or a
//      decoration (| || |: :| bar lines, x2 (x2) 2x repeat marks, N.C., -, /, ~, %), and
//   3. at least one token is a chord.
// So "Am I wrong", "A man of constant sorrow" and "Em, wait" stay lyrics: one word that is not a
// chord (I, man, wait) is enough. A trailing comma disqualifies a token ("Em," is a chord to the
// library, but it is a lyric here). Bar lines and repeat marks glued to a chord ("|Am", "G(x2)")
// are split off first. The notation (English or German, where H is B natural and B is B-flat) is
// decided ONCE per song from every candidate chord token, then all lines are judged with it.

import {
  detectNotation,
  formatChordSymbol,
  parseChordSymbol,
  transposeChordSymbol,
  type Notation,
} from './chordLibrary';

export type { Notation };

// ---------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------

export type SongFormat = 'chordpro' | 'chords-over-lyrics';

/**
 * One chord (or decoration) sitting at a character `column` above/inside a lyric line.
 * `symbol` is kept EXACTLY as written ("Am7", "(Bb)", "D/F#"); resolve diagrams via chordLibrary.
 * `decoration` marks everything that is no chord but part of a chord row: bar lines, repeat marks,
 * N.C., dashes and slashes. They are laid out like chords but are not tappable and never
 * transposed.
 * `column` is a 0-based UTF-16 offset into the normalised line. It may be larger than the lyric
 * line's length (a chord over the end of a short lyric, or a ChordPro chord at the line end); the
 * renderer pads. Two chords may share a column or overlap: use layoutChords/layoutChordRow.
 */
export interface ChordPlacement {
  symbol: string;
  column: number;
  decoration?: boolean;
}

export type Line =
  /** Chords above a lyric line (chords-over-lyrics) or inline in it (ChordPro). */
  | { kind: 'pair'; chords: ChordPlacement[]; lyrics: string }
  /** A chord row without lyrics: intro, instrumental, "Intro: Am G". */
  | { kind: 'chords'; chords: ChordPlacement[] }
  | { kind: 'lyrics'; text: string }
  /** Monospace tab text, from [tab]...[/tab], {sot}...{eot} or recognisable e|---- lines. */
  | { kind: 'tab'; text: string }
  /** A {comment: ...} directive. */
  | { kind: 'comment'; text: string }
  /** A single blank line between stanzas (runs of blank lines are collapsed to one). */
  | { kind: 'empty' };

/**
 * `label` is the header as written without brackets and trailing colon ("Verse 2", "Chorus",
 * "Strophe 1"). Text before the first header forms an unlabelled section. A header without lines
 * under it is a section with `lines: []`. Leading and trailing `empty` lines are removed.
 */
export interface Section {
  label?: string;
  lines: Line[];
}

export interface Song {
  title?: string;
  artist?: string;
  /** As written in the sheet ("G", "Am"); transposeSong transposes it. */
  key?: string;
  /** Capo fret from a `Capo 3` line or `{capo: 3}`; 0 = explicitly no capo. Metadata only. */
  capo?: number;
  notation: Notation;
  format: SongFormat;
  sections: Section[];
}

export interface ParseOptions {
  /** Default 'auto'. */
  format?: SongFormat | 'auto';
  /** Default: detected from the chords (H anywhere = German). */
  notation?: Notation;
}

// ---------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------

/** Tabs expand to the next multiple of this many columns. Any stop works as long as it is the
 * same for the chord line and its lyric line; 4 is what most editors and sites use. */
export const TAB_STOP = 4;

function expandTabs(line: string): string {
  if (!line.includes('\t')) return line;
  let out = '';
  for (const ch of line) {
    out += ch === '\t' ? ' '.repeat(TAB_STOP - (out.length % TAB_STOP)) : ch;
  }
  return out;
}

/**
 * Cleans text copied from a website: CRLF/CR and the Unicode line/paragraph separators -> LF,
 * NBSP and every other Unicode space separator (category Zs) and form feeds -> space, invisible
 * format characters (category Cf: zero-width space/joiner, directional marks, word joiner, BOM,
 * soft hyphen) removed, tabs expanded to TAB_STOP columns, trailing whitespace trimmed per line.
 * Leading whitespace is kept: it is part of the columns.
 */
export function normalizeSheetText(text: string): string {
  return text
    .replace(/\r\n?|[\p{Zl}\p{Zp}]/gu, '\n')
    .replace(/\p{Cf}/gu, '')
    .replace(/[\p{Zs}\v\f]/gu, ' ')
    .split('\n')
    .map((line) => expandTabs(line).trimEnd())
    .join('\n');
}

interface RawLine {
  text: string;
  /** Inside a [tab] block. */
  tab: boolean;
}

/** Strips [ch] marks, then splits into lines and marks the lines of [tab] blocks. */
function toRawLines(normalized: string): RawLine[] {
  const text = normalized.replace(/\[ch\]([\s\S]*?)\[\/ch\]/gi, '$1');
  const out: RawLine[] = [];
  let inTab = false;
  for (const line of text.split('\n')) {
    let rest = line;
    for (;;) {
      if (!inTab) {
        const open = /\[tab\]/i.exec(rest);
        if (!open) {
          out.push({ text: rest, tab: false });
          break;
        }
        const before = rest.slice(0, open.index).trimEnd();
        if (before.trim()) out.push({ text: before, tab: false });
        inTab = true;
        rest = rest.slice(open.index + open[0].length);
        if (!rest.trim()) break;
      } else {
        const close = /\[\/tab\]/i.exec(rest);
        if (!close) {
          out.push({ text: rest, tab: true });
          break;
        }
        const inside = rest.slice(0, close.index).trimEnd();
        if (inside.trim()) out.push({ text: inside, tab: true });
        inTab = false;
        rest = rest.slice(close.index + close[0].length);
        if (!rest.trim()) break;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Tokens, chord lines, headers
// ---------------------------------------------------------------------------

/** Bar lines (| || |: :|), slash/backslash, dashes, ~, %, "...", x2 (x2) 2x (2x), N.C. (N.C.). */
const DECORATION_RE =
  /^(?:[|:]*\|[|:]*|[/\\]|[-–—]+|~+|%|\.{2,}|\(?x\d+\)?|\(?\d+x\)?|\(?N\.?C\.?\)?)$/i;
const BAR_RUN_RE = /([|:]*\|[|:]*)/;
const REPEAT_SUFFIX_RE = /^(.+?)(\(x\d+\)|\(\d+x\))$/i;

interface Token {
  text: string;
  column: number;
}

/** Whitespace-separated tokens with their columns; bar lines and "(x2)" are split off chords. */
function tokenize(line: string): Token[] {
  const out: Token[] = [];
  for (const run of line.matchAll(/\S+/g)) {
    if (DECORATION_RE.test(run[0])) {
      out.push({ text: run[0], column: run.index });
      continue;
    }
    let column = run.index;
    for (const part of run[0].split(BAR_RUN_RE)) {
      if (!part) continue;
      const repeat = REPEAT_SUFFIX_RE.exec(part);
      if (repeat) {
        out.push({ text: repeat[1], column });
        out.push({ text: repeat[2], column: column + repeat[1].length });
      } else {
        out.push({ text: part, column });
      }
      column += part.length;
    }
  }
  return out;
}

function isChordToken(text: string, notation: Notation): boolean {
  return !/[,;]$/.test(text) && parseChordSymbol(text, { notation }) !== null;
}

/** The placements of a chord line, or null if the line is not one (see the rule at the top). */
function chordLine(line: string, notation: Notation): ChordPlacement[] | null {
  const chords: ChordPlacement[] = [];
  let anyChord = false;
  for (const token of tokenize(line)) {
    if (DECORATION_RE.test(token.text)) {
      chords.push({ symbol: token.text, column: token.column, decoration: true });
    } else if (isChordToken(token.text, notation)) {
      chords.push({ symbol: token.text, column: token.column });
      anyChord = true;
    } else {
      return null;
    }
  }
  return anyChord ? chords : null;
}

/** Section words, English and German. Matched as a whole line, so a lyric "Verse" is the cost. */
const SECTION_WORDS =
  '(?:guitar\\s+)?(?:intro|verse|vers|chorus|pre-?\\s?chorus|post-?\\s?chorus|bridge|outro|solo|interlude|instrumental|refrain|strophe|breakdown|coda|zwischenspiel|einleitung|schluss)(?:\\s*\\d+)?';
const SECTION_LINE_RE = new RegExp(`^\\s*(${SECTION_WORDS})\\s*:?\\s*(?:\\(?x\\d+\\)?)?\\s*$`, 'i');
const SECTION_WITH_CHORDS_RE = new RegExp(`^(\\s*(${SECTION_WORDS})\\s*:\\s*)(\\S.*)$`, 'i');
const BRACKET_LINE_RE = /^\s*\[([^\]]+)\]\s*:?$/;

/** Label of a header line ("[Verse 2]", "Chorus:", "Strophe 1:"), else null. */
function sectionLabel(line: string): string | null {
  const bracket = BRACKET_LINE_RE.exec(line);
  if (bracket) {
    const inner = bracket[1].trim();
    // `[Am]` alone on a line is a chord row, not a header.
    if (DECORATION_RE.test(inner) || parseChordSymbol(inner) !== null) return null;
    return inner;
  }
  const word = SECTION_LINE_RE.exec(line);
  return word ? word[1].trim() : null;
}

const CAPO_RE =
  /^\s*(?:capo|kapo|kapodaster)\b[\s:.]*(?:on\s+|at\s+|auf\s+)?(?:fret\s+|bund\s+)?(\d{1,2})(?:st|nd|rd|th|\.)?(?:\s*(?:fret|bund))?\s*$/i;
const NO_CAPO_RE = /^\s*(?:no\s+capo|ohne\s+kapo(?:daster)?|capo\s*:?\s*(?:none|no|off))\s*$/i;
const KEY_RE = /^\s*(?:key|tonart)\s*:\s*(\S.*)$/i;

function capoOf(line: string): number | null {
  if (NO_CAPO_RE.test(line)) return 0;
  const m = CAPO_RE.exec(line);
  if (!m) return null;
  const fret = Number(m[1]);
  return fret <= 12 ? fret : null;
}

/** A line of e|---3---| style: string letter, bar, at least three dashes, only tab characters. */
const TAB_LINE_RE = /^\s*[A-Ga-g]{1,2}\s*\|[-\d|hpbrx/\\~()^*<>.\s]*-{3}[-\d|hpbrx/\\~()^*<>.\s]*$/;

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

class SongBuilder {
  private readonly sections: Section[] = [];
  private current: Section | null = null;

  startSection(label: string | undefined): void {
    this.current = label === undefined ? { lines: [] } : { label, lines: [] };
    this.sections.push(this.current);
  }

  endSection(): void {
    this.current = null;
  }

  add(line: Line): void {
    if (line.kind === 'empty') {
      const last = this.current?.lines.at(-1);
      if (!last || last.kind === 'empty') return;
    }
    if (!this.current) this.startSection(undefined);
    this.current!.lines.push(line);
  }

  finish(): Section[] {
    for (const section of this.sections) {
      while (section.lines.at(-1)?.kind === 'empty') section.lines.pop();
    }
    return this.sections.filter((s) => s.label !== undefined || s.lines.length > 0);
  }
}

interface Meta {
  title?: string;
  artist?: string;
  subtitle?: string;
  key?: string;
  capo?: number;
}

function keyFrom(value: string): string {
  const first = value.trim().split(/\s+/)[0];
  return parseChordSymbol(first) ? first : value.trim();
}

// ---------------------------------------------------------------------------
// Format detection
// ---------------------------------------------------------------------------

const DIRECTIVE_RE = /^\s*\{\s*([A-Za-z_]+)(?:\s*:\s*|\s+)?([^}]*?)\s*\}\s*$/;
const INLINE_RE = /\[([^\]]*)\]/g;

function detectFormat(lines: readonly RawLine[]): SongFormat {
  for (const { text, tab } of lines) {
    if (tab) continue;
    if (DIRECTIVE_RE.test(text)) return 'chordpro';
    let hasChord = false;
    for (const m of text.matchAll(INLINE_RE)) {
      const inner = m[1].trim();
      if (DECORATION_RE.test(inner) || parseChordSymbol(inner) !== null) hasChord = true;
    }
    // A chord in brackets with lyrics around it; `[Am]  [G]` alone is a chord row in both formats.
    if (hasChord && text.replace(INLINE_RE, '').trim() !== '') return 'chordpro';
  }
  return 'chords-over-lyrics';
}

/** Every chord-looking token of the sheet, read in English, to decide the notation once. */
function candidateChords(lines: readonly RawLine[], format: SongFormat): string[] {
  const out: string[] = [];
  for (const { text, tab } of lines) {
    if (tab) continue;
    if (format === 'chordpro') {
      for (const m of text.matchAll(INLINE_RE)) {
        const inner = m[1].trim();
        if (parseChordSymbol(inner) !== null) out.push(inner);
      }
    } else {
      const chords = chordLine(text, 'english');
      if (chords) for (const c of chords) if (!c.decoration) out.push(c.symbol);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

/** Parses a pasted sheet. Never throws; text without chords becomes lyrics-only sections. */
export function parseSongSheet(text: string, opts: ParseOptions = {}): Song {
  const lines = toRawLines(normalizeSheetText(text));
  const format = opts.format && opts.format !== 'auto' ? opts.format : detectFormat(lines);
  const notation = opts.notation ?? detectNotation(candidateChords(lines, format));
  const builder = new SongBuilder();
  const meta: Meta = {};
  if (format === 'chordpro') parseChordPro(lines, notation, builder, meta);
  else parseChordsOverLyrics(lines, notation, builder, meta);

  const song: Song = { notation, format, sections: builder.finish() };
  if (meta.title) song.title = meta.title;
  const artist = meta.artist ?? meta.subtitle;
  if (artist) song.artist = artist;
  if (meta.key) song.key = meta.key;
  if (meta.capo !== undefined) song.capo = meta.capo;
  return song;
}

/** Lines shared by both formats: blank, tab block, capo, key. Returns true if consumed. */
function commonLine(raw: RawLine, builder: SongBuilder, meta: Meta): boolean {
  if (!raw.text.trim()) {
    builder.add({ kind: 'empty' });
    return true;
  }
  if (raw.tab || TAB_LINE_RE.test(raw.text)) {
    builder.add({ kind: 'tab', text: raw.text });
    return true;
  }
  const capo = capoOf(raw.text);
  if (capo !== null) {
    meta.capo = capo;
    return true;
  }
  const key = KEY_RE.exec(raw.text);
  if (key) {
    meta.key = keyFrom(key[1]);
    return true;
  }
  return false;
}

function parseChordsOverLyrics(
  lines: readonly RawLine[],
  notation: Notation,
  builder: SongBuilder,
  meta: Meta,
): void {
  const chordsAt = (i: number): ChordPlacement[] | null => {
    const raw = lines[i];
    if (!raw || raw.tab || !raw.text.trim()) return null;
    if (sectionLabel(raw.text) !== null || capoOf(raw.text) !== null) return null;
    if (KEY_RE.test(raw.text) || TAB_LINE_RE.test(raw.text)) return null;
    return chordLine(raw.text, notation);
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.tab) {
      const label = sectionLabel(raw.text);
      if (label !== null) {
        builder.startSection(label);
        continue;
      }
      const inline = SECTION_WITH_CHORDS_RE.exec(raw.text);
      if (inline) {
        const rest = chordLine(inline[3], notation);
        if (rest) {
          builder.startSection(inline[2].trim());
          const offset = inline[1].length;
          builder.add({
            kind: 'chords',
            chords: rest.map((c) => ({ ...c, column: c.column + offset })),
          });
          continue;
        }
      }
    }
    if (commonLine(raw, builder, meta)) continue;
    const chords = chordsAt(i);
    if (!chords) {
      builder.add({ kind: 'lyrics', text: raw.text });
      continue;
    }
    const next = lines[i + 1];
    const pairs =
      next !== undefined &&
      !next.tab &&
      next.text.trim() !== '' &&
      sectionLabel(next.text) === null &&
      capoOf(next.text) === null &&
      !KEY_RE.test(next.text) &&
      !TAB_LINE_RE.test(next.text) &&
      chordsAt(i + 1) === null;
    if (pairs) {
      builder.add({ kind: 'pair', chords, lyrics: next.text });
      i += 1;
    } else {
      builder.add({ kind: 'chords', chords });
    }
  }
}

const SECTION_DIRECTIVES: Record<string, string> = {
  start_of_chorus: 'Chorus',
  soc: 'Chorus',
  start_of_verse: 'Verse',
  sov: 'Verse',
  start_of_bridge: 'Bridge',
  sob: 'Bridge',
};
const END_DIRECTIVES = new Set([
  'end_of_chorus',
  'eoc',
  'end_of_verse',
  'eov',
  'end_of_bridge',
  'eob',
]);
const COMMENT_DIRECTIVES = new Set(['comment', 'c', 'comment_italic', 'ci', 'comment_box', 'cb']);

function parseChordPro(
  lines: readonly RawLine[],
  notation: Notation,
  builder: SongBuilder,
  meta: Meta,
): void {
  let inTab = false;
  for (const raw of lines) {
    const text = raw.text;
    const directive = raw.tab ? null : DIRECTIVE_RE.exec(text);
    const name = directive?.[1].toLowerCase();
    if (inTab && name !== 'end_of_tab' && name !== 'eot') {
      builder.add(text.trim() ? { kind: 'tab', text } : { kind: 'empty' });
      continue;
    }
    if (directive && name) {
      const arg = directive[2].trim();
      if (name === 'title' || name === 't') meta.title = arg || meta.title;
      else if (name === 'artist') meta.artist = arg || meta.artist;
      else if (name === 'subtitle' || name === 'st') meta.subtitle = arg || meta.subtitle;
      else if (name === 'key') meta.key = arg ? keyFrom(arg) : meta.key;
      else if (name === 'capo') meta.capo = /^\d{1,2}$/.test(arg) && +arg <= 12 ? +arg : meta.capo;
      else if (COMMENT_DIRECTIVES.has(name)) {
        if (arg) builder.add({ kind: 'comment', text: arg });
      } else if (name in SECTION_DIRECTIVES) builder.startSection(arg || SECTION_DIRECTIVES[name]);
      else if (END_DIRECTIVES.has(name)) builder.endSection();
      else if (name === 'start_of_tab' || name === 'sot') inTab = true;
      else if (name === 'end_of_tab' || name === 'eot') inTab = false;
      // Everything else ({define}, {tempo}, {columns}, {new_page}, ...) has no place in the model.
      continue;
    }
    if (!raw.tab && text.trimStart().startsWith('#')) continue; // ChordPro comment
    if (!raw.tab) {
      const label = sectionLabel(text);
      if (label !== null) {
        builder.startSection(label);
        continue;
      }
    }
    if (commonLine(raw, builder, meta)) continue;
    builder.add(chordProLine(text, notation));
  }
}

function chordProLine(text: string, notation: Notation): Line {
  const chords: ChordPlacement[] = [];
  let lyrics = '';
  let last = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    lyrics += text.slice(last, m.index);
    last = m.index + m[0].length;
    const inner = m[1].trim();
    if (DECORATION_RE.test(inner)) {
      chords.push({ symbol: inner, column: lyrics.length, decoration: true });
    } else if (isChordToken(inner, notation)) {
      chords.push({ symbol: inner, column: lyrics.length });
    } else {
      lyrics += m[0]; // an annotation like [*Fine]: not a chord, stays in the text
    }
  }
  lyrics += text.slice(last);
  if (chords.length === 0) return { kind: 'lyrics', text: lyrics };
  if (lyrics.trim() !== '') return { kind: 'pair', chords, lyrics };
  // A chord-only row `[G] [C]`: the gaps between the brackets are the only spacing, so each
  // column also counts the symbols before it. `[G] [C]` then reads "G C".
  let width = 0;
  return {
    kind: 'chords',
    chords: chords.map((c) => {
      const placed = { ...c, column: c.column + width };
      width += c.symbol.length;
      return placed;
    }),
  };
}

// ---------------------------------------------------------------------------
// Operations
// ---------------------------------------------------------------------------

/**
 * A new song with every chord moved by `semitones` (negative = down). Pure. Keeps the song's
 * notation (a German sheet stays German) and the suffix as written, via transposeChordSymbol;
 * decorations, tab text, lyrics and the capo are untouched, `key` is transposed when it is a chord.
 * Columns stay as parsed: transposing there and back restores the sheet exactly; use
 * layoutChords to place the changed symbols without overlaps.
 */
export function transposeSong(song: Song, semitones: number): Song {
  const move = (symbol: string) =>
    transposeChordSymbol(symbol, semitones, { notation: song.notation });
  const moveChords = (chords: ChordPlacement[]): ChordPlacement[] =>
    chords.map((c) => (c.decoration ? { ...c } : { ...c, symbol: move(c.symbol) }));
  const next: Song = {
    ...song,
    sections: song.sections.map((section) => ({
      ...section,
      lines: section.lines.map((line): Line => {
        if (line.kind === 'pair' || line.kind === 'chords') {
          return { ...line, chords: moveChords(line.chords) };
        }
        return { ...line };
      }),
    })),
  };
  if (song.key !== undefined) next.key = move(song.key);
  return next;
}

/**
 * The distinct chords of the song in order of first appearance, for a chord strip. Brackets are
 * removed ("(Am)" -> "Am") and chords that differ only in spelling ("Am", "Amin", "(Am)") count
 * once; the first spelling wins. Decorations are skipped.
 */
export function songChords(song: Song): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const section of song.sections) {
    for (const line of section.lines) {
      if (line.kind !== 'pair' && line.kind !== 'chords') continue;
      for (const placement of line.chords) {
        if (placement.decoration) continue;
        const parsed = parseChordSymbol(placement.symbol, { notation: song.notation });
        const symbol = parsed
          ? placement.symbol.slice(
              parsed.open.length,
              placement.symbol.length - parsed.close.length,
            )
          : placement.symbol;
        const key = parsed ? formatChordSymbol(parsed, song.notation) : symbol;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(symbol);
      }
    }
  }
  return out;
}

/**
 * Moves chords right so that no two touch. Rule: sort by column (stable for equal columns), then
 * place left to right; a chord starts at its own column, or one column after the end of the
 * previous chord if that is further right (`gap` spaces, default 1). Moves cascade to the right,
 * never to the left, and always start from the stored columns, so changing symbol lengths by
 * transposing never accumulates drift. Decorations take part like chords. Returns new objects.
 */
export function layoutChords(chords: readonly ChordPlacement[], gap = 1): ChordPlacement[] {
  const sorted = chords
    .map((chord, index) => ({ chord, index }))
    .sort((a, b) => a.chord.column - b.chord.column || a.index - b.index);
  const out: ChordPlacement[] = [];
  let free = 0;
  for (const { chord } of sorted) {
    const column = Math.max(chord.column, free, 0);
    out.push({ ...chord, column });
    free = column + chord.symbol.length + gap;
  }
  return out;
}

/** The chord row as text: the symbols at their layoutChords columns, padded with spaces. */
export function layoutChordRow(chords: readonly ChordPlacement[], gap = 1): string {
  let row = '';
  for (const { symbol, column } of layoutChords(chords, gap)) {
    row = row.padEnd(column, ' ') + symbol;
  }
  return row;
}
