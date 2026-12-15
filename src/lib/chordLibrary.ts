// Guitar chord library: chord-symbol parsing, formatting, transposition and voicing lookup.
//
// Pure TypeScript, no React. The voicing data (src/data/guitarChords.ts, generated from
// @tombatossals/chords-db, ~250 kB) is NOT imported statically: voicingsFor() loads it with a
// dynamic import() so Vite puts it in its own chunk. Only `import type` may touch that file here.
import type { GuitarKey, GuitarVoicing } from '../data/guitarChords';

export type { GuitarVoicing };

// ---------------------------------------------------------------------------
// Roots
// ---------------------------------------------------------------------------

/**
 * The 12 roots, indexed by pitch class (C = 0). These are exactly the keys of the chord database
 * and also the "conventional" spelling used when transposing: Eb, Ab, Bb but C#, F#. English
 * letter names, as everywhere else in the app (see LETTERS in scales.ts).
 */
export const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, H: 11 };

/** A note as it appears in a chord symbol: the name as written and its pitch class (0-11). */
export interface NoteRef {
  name: string;
  pc: number;
}

/**
 * How the letter B is read: English sheets write B for B natural, German ones write H for B natural
 * and B for B-flat. H is accepted as B natural in both modes.
 */
export type Notation = 'english' | 'german';

/**
 * null if the letter/accidental pair is no note: Hb (there is no H-flat) and, in German, B#.
 * German B alone is B-flat; German "Bb" is accepted too (leniently) and means the same.
 */
function noteFromParts(letter: string, accidental: string, notation: Notation): NoteRef | null {
  const sharp = accidental === '#' || accidental === '♯';
  if (letter === 'H' && accidental && !sharp) return null;
  if (notation === 'german' && letter === 'B') {
    if (sharp) return null;
    return { name: letter + accidental, pc: 10 };
  }
  const shift = sharp ? 1 : accidental ? -1 : 0;
  return { name: letter + accidental, pc: (LETTER_PC[letter] + shift + 12) % 12 };
}

/**
 * The note name with ASCII accidentals, in the requested notation. English: German "H" -> B and
 * German "B" (pitch class 10) -> Bb. German: B natural -> H, B-flat -> B. Other names are kept.
 */
function displayName(note: NoteRef, notation: Notation): string {
  const name = note.name.replace('♯', '#').replace('♭', 'b');
  const isBFamily = name === 'H' || name === 'B' || name === 'Bb';
  if (!isBFamily) return name;
  if (notation === 'german') return note.pc === 11 ? 'H' : 'B';
  return note.pc === 11 ? 'B' : 'Bb';
}

// ---------------------------------------------------------------------------
// Suffix catalog
// ---------------------------------------------------------------------------

export interface SuffixGroup {
  id: string;
  /** German label for a picker. */
  label: string;
}

/** Picker groups, in the order a guitarist looks things up. */
export const SUFFIX_GROUPS: readonly SuffixGroup[] = [
  { id: 'major', label: 'Dur' },
  { id: 'minor', label: 'Moll' },
  { id: 'seventh', label: 'Septakkorde' },
  { id: 'sus', label: 'Sus' },
  { id: 'extended', label: 'Erweitert (6, 9, 11, 13)' },
  { id: 'dimaug', label: 'Vermindert/Übermäßig' },
  { id: 'altered', label: 'Alteriert' },
  { id: 'slash', label: 'Mit Bassnote' },
];

export interface SuffixInfo {
  /** The database suffix id ("major", "m7b5", "/E", ...). */
  id: string;
  /** Display symbol appended to the root: "" for major, "m" for minor, "maj7", "/E", ... */
  symbol: string;
  group: string;
  /** Id of the chord without the bass note ("major" for "/E", "7" for "7sg"; otherwise own id). */
  quality: string;
  /** Set for slash entries: the bass note the database entry is built around. */
  bass?: NoteRef;
}

/** Ids per group; the order inside a group is the picker order. */
const PLAIN_GROUPS: Record<string, readonly string[]> = {
  major: ['major', 'add9'],
  minor: ['minor', 'madd9'],
  seventh: ['7', 'maj7', 'm7', 'm7b5', 'mmaj7'],
  sus: ['sus2', 'sus4', '7sus4'],
  extended: [
    '6',
    'm6',
    '69',
    'm69',
    '9',
    'maj9',
    'm9',
    'mmaj9',
    '11',
    'maj11',
    'm11',
    'mmaj11',
    '13',
    'maj13',
  ],
  dimaug: ['dim', 'dim7', 'aug', 'aug7', 'aug9'],
  altered: ['7b5', '9b5', '7b9', '7#9', '9#11', 'alt', 'maj7b5', 'maj7#5', 'mmaj7b5'],
};

/** Display symbols that differ from the id. Everything else displays as its id. */
const SYMBOL_OVERRIDES: Record<string, string> = { major: '', minor: 'm', alt: '7alt' };

/**
 * Slash entries of the database. "/E" is the major chord over E, "m/B" the minor chord over B
 * (minor slash entries exist for every bass note except A and Bb).
 * "7sg" is the database's name for C7/G (the only 7th chord with a bass note it has).
 */
const SLASH_NOTES = ['E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B', 'C', 'C#', 'D', 'D#'] as const;
const SLASH_IDS: readonly { id: string; quality: string; bass: string }[] = [
  ...SLASH_NOTES.map((bass) => ({ id: `/${bass}`, quality: 'major', bass })),
  ...SLASH_NOTES.filter((bass) => bass !== 'A' && bass !== 'Bb').map((bass) => ({
    id: `m/${bass}`,
    quality: 'minor',
    bass,
  })),
  { id: '7sg', quality: '7', bass: 'G' },
];

function buildCatalog(): SuffixInfo[] {
  const out: SuffixInfo[] = [];
  for (const group of SUFFIX_GROUPS) {
    for (const id of PLAIN_GROUPS[group.id] ?? []) {
      out.push({ id, symbol: SYMBOL_OVERRIDES[id] ?? id, group: group.id, quality: id });
    }
  }
  for (const { id, quality, bass } of SLASH_IDS) {
    const note = noteFromParts(bass[0], bass.slice(1), 'english')!;
    const base = out.find((s) => s.id === quality)!;
    out.push({ id, symbol: `${base.symbol}/${bass}`, group: 'slash', quality, bass: note });
  }
  return out;
}

/**
 * Every suffix of the chord database, grouped and ordered for a picker. Slash entries that exist
 * only for some roots (e.g. "/E" for C, F, G, A) are all listed; whether a root has one is a
 * question for the data (see voicingsFor).
 */
export const SUFFIX_CATALOG: readonly SuffixInfo[] = buildCatalog();

const SUFFIX_BY_ID = new Map(SUFFIX_CATALOG.map((s) => [s.id, s]));

/** The database entry for a root pitch class + suffix id: its key, suffix and canonical symbol. */
export function entrySymbol(pc: number, suffixId: string): string {
  return ROOTS[pc] + (SUFFIX_BY_ID.get(suffixId)?.symbol ?? '');
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

export interface ParsedChord {
  /** Opening brackets the token was wrapped in, as written ("[" in "[Am7]"), else "". */
  open: string;
  /** Closing brackets, as written. */
  close: string;
  root: NoteRef;
  /**
   * Id of the chord without its bass note ("major", "m7", "maj7", ...), i.e. a database suffix
   * that is not a slash entry. null: the symbol is a well-formed chord (e.g. C7b13, Cmaj7#11,
   * C5) but the database has no such type.
   */
  quality: string | null;
  /** The text between root and bass exactly as written ("" for a plain major chord). */
  qualityText: string;
  bass?: NoteRef;
}

const NOTE_RE = /^([A-GH])([#b♯♭]?)$/;
const ROOT_RE = /^([A-GH])([#b♯♭]?)/;

/**
 * Well-formed chord-type text after normalisation (see normalizeQuality): an optional base
 * (maj/m/dim/aug), an optional number, an optional maj7/9/11/13, then sus, add, no and
 * alteration parts. Anything else ("men" in Amen, "xyz" in Dm7xyz) is not a chord.
 */
const QUALITY_GRAMMAR =
  /^(?:maj|m|dim|aug)?(?:5|6|69|7|9|11|13)?(?:maj(?:7|9|11|13))?(?:sus[24]?)*(?:add(?:2|4|6|9|11|13))*(?:no(?:3|5))*(?:[#b](?:5|9|11|13))*(?:alt)?$/;

/**
 * Rewrites the text after the root into one canonical spelling, or returns null if it cannot be
 * a chord type. Handles the spellings of real chord sheets:
 *   maj / M -> major triad          M7 maj7 7M Δ Δ7 -> maj7       m min - -> minor
 *   m7 min7 -7 -> m7                mM7 m(maj7) -maj7 mΔ -> mmaj7 dim ° -> dim, dim7 °7 -> dim7
 *   ø ø7 m7b5 m7-5 -> m7b5          aug + -> aug, +7 7+ 7#5 -> aug7, +9 9#5 -> aug9
 *   sus -> sus4                     2 add2 -> add9 (the database has no 2/add2; add2 is the same notes)
 *   6/9 6(9) -> 69                  7alt -> alt                   ♯ ♭ -> # b
 * Parentheses and commas are dropped: C(add9), C7(b9), Cm7(b5) = Cadd9, C7b9, Cm7b5.
 */
function normalizeQuality(raw: string): string | null {
  let s = raw.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/[−–—]/g, '-');
  let depth = 0;
  for (const ch of s) {
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    if (depth < 0) return null;
  }
  if (depth !== 0) return null;
  s = s.replace(/[(),]/g, '');
  s = s.replace(/[øØ]7?/g, 'm7b5').replace(/°/g, 'dim');
  s = s.replace(/[Δ△∆](?=\d)/g, 'maj').replace(/[Δ△∆]/g, 'maj7');
  s = s.replace(/maj|min|dim|aug|sus|add|alt/gi, (word) => word.toLowerCase());
  s = s
    .replace(/^7M/, 'maj7')
    .replace(/M(?=\d|$)/g, 'maj')
    .replace(/min/g, 'm');
  s = s.replace(/^-/, 'm').replace(/(\d)-(\d)/g, '$1b$2');
  s = s
    .replace(/^\+/, 'aug')
    .replace(/(\d)\+(\d)/g, '$1#$2')
    .replace(/^([79])\+$/, 'aug$1');
  s = s.replace(/^([79])#5$/, 'aug$1');
  s = s
    .replace(/sus(?!\d)/g, 'sus4')
    .replace(/add2/g, 'add9')
    .replace(/^2$/, 'add9');
  s = s.replace(/6\/9|6add9/g, '69').replace(/^7alt$/, 'alt');
  if (s === 'maj') s = '';
  return s;
}

/** Database suffix ids a normalised quality text can name directly (non-slash entries). */
const QUALITY_ID: ReadonlyMap<string, string> = new Map(
  SUFFIX_CATALOG.filter((s) => !s.bass).map((s) => [normalizedForm(s.id), s.id]),
);

/** The form normalizeQuality produces for a database suffix id. */
function normalizedForm(id: string): string {
  return id === 'major' ? '' : id === 'minor' ? 'm' : id;
}

/** string = a database suffix id, null = well-formed but not in the database, undefined = not a chord type. */
function resolveQuality(text: string): string | null | undefined {
  const normalized = normalizeQuality(text);
  if (normalized === null) return undefined;
  const id = QUALITY_ID.get(normalized);
  if (id !== undefined) return id;
  return QUALITY_GRAMMAR.test(normalized) ? null : undefined;
}

/**
 * Parses ONE chord token such as "Am7", "D/F#", "[Cmaj7]", "(Bb)" or "C(add9)".
 *
 * Returns null if the token is not a chord symbol ("Amen", "Bad", "Chorus", "Dm7xyz", "am").
 * Root letters are upper case A-G or H; accidentals can be written # b ♯ ♭. `notation` (default
 * "english") decides what a plain B means: B natural in English, B-flat in German, where H is B
 * natural (English mode takes H as B natural too, leniently). "Hb" is never a note, nor is
 * "B#" in German mode. A well-formed chord whose type the database lacks still parses, with
 * `quality: null`. Surrounding brackets/parentheses are kept in `open`/`close`. Judging whether
 * a word on a lyrics line is a chord ("A", "Am" in "Am I wrong") is the caller's business.
 */
export function parseChordSymbol(
  input: string,
  opts: { notation?: Notation } = {},
): ParsedChord | null {
  const notation = opts.notation ?? 'english';
  const token = input.trim();
  if (!token || /\s/.test(token)) return null;

  let open = '';
  let close = '';
  let body = token;
  const opening = /^[([{<]+/.exec(body);
  if (opening) {
    open = opening[0];
    body = body.slice(open.length);
    const closing = /[)\]}>]+$/.exec(body);
    if (!closing || closing[0].length < open.length) return null;
    close = closing[0].slice(closing[0].length - open.length);
    body = body.slice(0, body.length - open.length);
  }

  let bass: NoteRef | undefined;
  const slash = body.lastIndexOf('/');
  if (slash > 0) {
    const bassMatch = NOTE_RE.exec(body.slice(slash + 1));
    if (bassMatch) {
      bass = noteFromParts(bassMatch[1], bassMatch[2], notation) ?? undefined;
      if (!bass) return null;
      body = body.slice(0, slash);
    }
  }

  const rootMatch = ROOT_RE.exec(body);
  if (!rootMatch) return null;
  const root = noteFromParts(rootMatch[1], rootMatch[2], notation);
  if (!root) return null;
  const qualityText = body.slice(rootMatch[0].length);
  const quality = resolveQuality(qualityText);
  if (quality === undefined) return null;

  return {
    open,
    close,
    root,
    quality,
    qualityText,
    bass,
  };
}

// ---------------------------------------------------------------------------
// Formatting and transposition
// ---------------------------------------------------------------------------

/**
 * Canonical display string without brackets: root + catalog symbol + optional "/bass". Notes are
 * spelled in `notation` (default English: H -> B, German B -> Bb; German: B -> H, Bb -> B).
 */
export function formatChordSymbol(
  parsed: Pick<ParsedChord, 'root' | 'quality' | 'qualityText' | 'bass'>,
  notation: Notation = 'english',
): string {
  const symbol =
    parsed.quality === null ? parsed.qualityText : (SUFFIX_BY_ID.get(parsed.quality)?.symbol ?? '');
  const bass = parsed.bass ? `/${displayName(parsed.bass, notation)}` : '';
  return `${displayName(parsed.root, notation)}${symbol}${bass}`;
}

export interface TransposeOptions {
  /**
   * true: spell black keys with flats (Db Eb Gb Ab Bb). false: with sharps (C# D# F# G# A#).
   * Omitted: keep the style the symbol was written in (any flat in root/bass -> flats, any sharp
   * -> sharps); a symbol with only natural notes gets the conventional key spelling Eb, Ab, Bb
   * but C#, F#. The one exception: a minor chord on pitch class 8 is G#m, not Abm.
   */
  preferFlats?: boolean;
  /**
   * Notation of the input and the output (default "english"). German: "B" in the input is B-flat,
   * and the result writes B natural as H and B-flat as B (A#, with sharps preferred, stays A#).
   */
  notation?: Notation;
}

const MINOR_QUALITIES = /^m(?!aj)/;

/**
 * Transposes root and bass by `semitones` (any integer, negative = down). The chord-type text is
 * kept exactly as written ("Fmaj7" +2 -> "Gmaj7", "D/F#" +2 -> "E/G#", "C(add9)" +1 ->
 * "C#(add9)", "H7" +1 -> "C7"), as are surrounding brackets. A shift of 0 (mod 12) returns the
 * input untouched, as does a token that is not a chord symbol or a shift that is not a finite
 * number. The result uses English letters (H becomes B) unless `opts.notation` is "german".
 *
 * Accidentals: see TransposeOptions.preferFlats.
 */
export function transposeChordSymbol(
  symbol: string,
  semitones: number,
  opts: TransposeOptions = {},
): string {
  const notation = opts.notation ?? 'english';
  const parsed = parseChordSymbol(symbol, { notation });
  const shift = ((Math.round(semitones) % 12) + 12) % 12;
  if (!parsed || !Number.isFinite(shift) || shift === 0) return symbol;

  const style = accidentalStyle(parsed, opts.preferFlats);
  const minor = parsed.quality !== null && MINOR_QUALITIES.test(parsed.quality);
  const root = spellPitchClass((parsed.root.pc + shift) % 12, style, minor);
  // The bass uses the family of the root's accidental, so "Am/G" +1 is "Bbm/Ab", not "Bbm/G#".
  // With a natural root the bass keeps the conventional spelling. The G# rule is about the
  // chord's name (G#m), never about its bass.
  const bassStyle: AccidentalStyle =
    style !== 'conventional'
      ? style
      : root.name.includes('#')
        ? 'sharp'
        : root.name.slice(1) === 'b'
          ? 'flat'
          : style;
  const bass = parsed.bass
    ? `/${displayName(spellPitchClass((parsed.bass.pc + shift) % 12, bassStyle, false), notation)}`
    : '';
  return `${parsed.open}${displayName(root, notation)}${parsed.qualityText}${bass}${parsed.close}`;
}

type AccidentalStyle = 'flat' | 'sharp' | 'conventional';

function accidentalStyle(parsed: ParsedChord, preferFlats: boolean | undefined): AccidentalStyle {
  if (preferFlats !== undefined) return preferFlats ? 'flat' : 'sharp';
  for (const note of [parsed.root, parsed.bass]) {
    if (!note) continue;
    if (note.name === 'B' && note.pc === 10) return 'flat'; // German B is B-flat
    if (/[b♭]/.test(note.name.slice(1))) return 'flat';
    if (/[#♯]/.test(note.name.slice(1))) return 'sharp';
  }
  return 'conventional';
}

function spellPitchClass(pc: number, style: AccidentalStyle, minor: boolean): NoteRef {
  const name =
    style === 'flat'
      ? FLAT_NAMES[pc]
      : style === 'sharp'
        ? SHARP_NAMES[pc]
        : minor && pc === 8
          ? 'G#'
          : ROOTS[pc];
  return { name, pc };
}

/**
 * Guesses the notation of a song from its chord tokens: "german" if any chord has H as its root
 * or bass (only German sheets write H), otherwise "english". Tokens that are no chords are ignored.
 */
export function detectNotation(chordTokens: readonly string[]): Notation {
  for (const token of chordTokens) {
    const parsed = parseChordSymbol(token);
    if (parsed && (parsed.root.name[0] === 'H' || parsed.bass?.name[0] === 'H')) return 'german';
  }
  return 'english';
}

// ---------------------------------------------------------------------------
// Database entries and voicings
// ---------------------------------------------------------------------------

/** Address of an entry in the chord database. */
export interface ChordEntryRef {
  key: GuitarKey;
  suffix: string;
}

/**
 * The database entry that holds exactly this chord: root key + suffix id, using the slash entry
 * ("/E", "m/B", "7sg") when the chord has a bass note the database knows about for that quality.
 * Does not check that the entry exists for this key (slash entries are sparse). null if the chord
 * type is not in the database, or if it has a bass note no slash entry exists for (Am7/G).
 */
export function entryFor(parsed: ParsedChord): ChordEntryRef | null {
  if (parsed.quality === null) return null;
  const key = ROOTS[parsed.root.pc];
  if (parsed.bass && parsed.bass.pc !== parsed.root.pc) {
    const slash = SUFFIX_CATALOG.find(
      (s) => s.bass && s.quality === parsed.quality && s.bass.pc === parsed.bass!.pc,
    );
    return slash ? { key, suffix: slash.id } : null;
  }
  return { key, suffix: parsed.quality };
}

export type VoicingsResult =
  /** The database holds this exact chord. */
  | { kind: 'exact'; symbol: string; voicings: GuitarVoicing[] }
  /** A slash chord the database lacks: the voicings of the chord without bass, plus a hint. */
  | {
      kind: 'bass-hint';
      symbol: string;
      baseSymbol: string;
      voicings: GuitarVoicing[];
      bass: NoteRef;
      hint: string;
    }
  /** No diagram: `reason` is machine readable, `message` is German text for the screen. */
  | {
      kind: 'none';
      symbol: string;
      reason: 'not-a-chord' | 'unknown-suffix' | 'no-voicing';
      message: string;
    };

let dataPromise: Promise<typeof import('../data/guitarChords')> | undefined;

function loadData() {
  dataPromise ??= import('../data/guitarChords').catch((error: unknown) => {
    dataPromise = undefined; // do not cache a failed (offline) load
    throw error;
  });
  return dataPromise;
}

/**
 * Looks up the voicings of a chord symbol (`opts.notation` as for parseChordSymbol). Lazily loads
 * the chord data (own chunk).
 *
 * - Exact database entry (including slash entries such as C/E): kind "exact".
 * - Slash chord without an entry (C/D, Am7/G): the voicings of the chord without its bass note,
 *   kind "bass-hint", with `hint` such as "Bass: G".
 * - Unknown chord type (C5, C7b13), not a chord, or an entry without any voicing: kind "none" with
 *   the reason.
 */
export async function voicingsFor(
  symbol: string,
  opts: { notation?: Notation } = {},
): Promise<VoicingsResult> {
  const parsed = parseChordSymbol(symbol, opts);
  if (!parsed) {
    return {
      kind: 'none',
      symbol,
      reason: 'not-a-chord',
      message: `„${symbol}“ ist kein Akkordsymbol.`,
    };
  }
  const canonical = formatChordSymbol(parsed);
  if (parsed.quality === null) {
    return {
      kind: 'none',
      symbol: canonical,
      reason: 'unknown-suffix',
      message: `Für ${canonical} gibt es kein Diagramm: Der Akkordtyp „${parsed.qualityText}“ ist nicht in der Akkorddatenbank.`,
    };
  }

  const { GUITAR_CHORDS } = await loadData();
  const table: Record<string, GuitarVoicing[] | undefined> = GUITAR_CHORDS[ROOTS[parsed.root.pc]];
  const entry = entryFor(parsed);
  const exact = entry && table[entry.suffix];
  if (exact?.length) return { kind: 'exact', symbol: canonical, voicings: exact };

  const base = table[parsed.quality];
  if (!base?.length) {
    // No entry at all (every plain type exists for all 12 roots in the data, so this is a guard for
    // future data), or an entry the build left empty because none of its voicings passed the check.
    return {
      kind: 'none',
      symbol: canonical,
      reason: base ? 'no-voicing' : 'unknown-suffix',
      message: base
        ? `Für ${canonical} gibt es keinen geprüften Griff.`
        : `Für ${canonical} gibt es kein Diagramm.`,
    };
  }
  if (!parsed.bass || parsed.bass.pc === parsed.root.pc) {
    return { kind: 'exact', symbol: canonical, voicings: base };
  }
  const baseSymbol = formatChordSymbol({ ...parsed, bass: undefined });
  return {
    kind: 'bass-hint',
    symbol: canonical,
    baseSymbol,
    voicings: base,
    bass: parsed.bass,
    hint: `Bass: ${displayName(parsed.bass, 'english')}`,
  };
}

/**
 * The catalog suffix ids a picker may offer for this root: those for which voicingsFor has
 * something to show (an entry the build left empty, such as every "alt", is not among them; a
 * slash chord without an entry of its own still is, it shows the chord without its bass note).
 */
export async function suffixesWithVoicings(rootPc: number): Promise<Set<string>> {
  const results = await Promise.all(
    SUFFIX_CATALOG.map(async ({ id }) => ({
      id,
      result: await voicingsFor(entrySymbol(rootPc, id)),
    })),
  );
  return new Set(results.filter(({ result }) => result.kind !== 'none').map(({ id }) => id));
}
