// Generates src/data/guitarChords.ts from the guitar chord database of the npm
// package `@tombatossals/chords-db` (MIT, copyright David Rubert 2016).
//
// Usage:
//   npm pack @tombatossals/chords-db@0.5.1   (in a scratch directory, then untar)
//   node scripts/build-chord-data.mjs <path-to>/package/lib/guitar.json
//
// The licence text is read from the LICENSE file next to the package's `lib/`
// directory and copied verbatim into the header of the generated module. The
// per-voicing `midi` arrays are dropped (the app derives pitches from frets);
// everything else is kept. The output is formatted with the repo's Prettier
// config, so `npm run format:check` passes without an ignore entry.
//
// Every voicing is checked with src/lib/chordTones.ts (Node strips the types): the sounding
// notes must belong to the chord, the root must sound, a slash chord's bass must be its lowest
// note. The source fails that for a few dozen voicings; EXCLUDED lists them, and an entry left
// with no voicing gets derived ones (see deriveVoicings). The build refuses to write a file in
// which any voicing still fails the check, or in which an EXCLUDED row no longer matches.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';
import { analyzeVoicing } from '../src/lib/chordTones.ts';

const PACKAGE_NAME = '@tombatossals/chords-db';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'src', 'data', 'guitarChords.ts');

const input = process.argv[2];
if (!input) {
  console.error('Usage: node scripts/build-chord-data.mjs <path-to-guitar.json>');
  process.exit(2);
}
const jsonPath = resolve(input);
const pkgDir = resolve(dirname(jsonPath), '..');
const db = JSON.parse(readFileSync(jsonPath, 'utf8'));
const pkg = JSON.parse(readFileSync(resolve(pkgDir, 'package.json'), 'utf8'));
const licence = readFileSync(resolve(pkgDir, 'LICENSE'), 'utf8').trim();

if (pkg.name !== PACKAGE_NAME) fail(`package.json names "${pkg.name}", expected ${PACKAGE_NAME}`);
if (pkg.license !== 'MIT' || !licence.startsWith('MIT License') || !/Copyright/.test(licence)) {
  fail('The package is not MIT licensed or ships no licence text; refusing to vendor its data.');
}
const version = pkg.version;

const keys = db.keys;
const suffixes = db.suffixes;
const byKey = {};
let entries = 0;
let positions = 0;
const pcOf = (key) => keys.indexOf(key);
const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
for (const group of Object.values(db.chords)) {
  for (const { key: root, suffix, positions: voicings } of group) {
    if (!keys.includes(root)) fail(`Unknown key ${root}`);
    if (!suffixes.includes(suffix)) fail(`Unknown suffix ${suffix}`);
    byKey[root] ??= {};
    if (byKey[root][suffix]) fail(`Duplicate entry ${root} ${suffix}`);
    byKey[root][suffix] = voicings.map(voicing);
    entries += 1;
    positions += voicings.length;
  }
}

function voicing({ frets, fingers, baseFret, barres, capo }) {
  if (frets.length !== 6 || fingers.length !== 6) fail('Expected 6 strings per voicing');
  const out = { frets, fingers, baseFret, barres };
  if (capo === true) out.capo = true;
  return out;
}

/**
 * Source voicings that do not sound the chord they are named after, found with the checker and
 * left out. `index` is the position in the SOURCE list of the entry (not in the generated one).
 * Rows with a note list say what actually sounds ("sounds C-F-G-Ab"); "rootless" means the root
 * of the chord does not sound at all, so played alone the grip is another chord.
 */
const NO_B7 = 'kein b7: klingt als Dreiklang mit b5, nicht als alterierter Dominantseptakkord';
const EXCLUDED = [
  { key: 'C', suffix: 'alt', index: 0, reason: NO_B7 },
  { key: 'C', suffix: 'alt', index: 1, reason: NO_B7 },
  { key: 'C', suffix: 'alt', index: 2, reason: NO_B7 },
  { key: 'C', suffix: 'alt', index: 3, reason: NO_B7 },
  { key: 'C#', suffix: 'alt', index: 0, reason: NO_B7 },
  { key: 'C#', suffix: 'alt', index: 1, reason: NO_B7 },
  { key: 'C#', suffix: 'alt', index: 2, reason: NO_B7 },
  { key: 'C#', suffix: 'alt', index: 3, reason: NO_B7 },
  { key: 'D', suffix: 'alt', index: 0, reason: NO_B7 },
  { key: 'D', suffix: 'alt', index: 1, reason: NO_B7 },
  { key: 'D', suffix: 'alt', index: 2, reason: NO_B7 },
  { key: 'D', suffix: 'alt', index: 3, reason: NO_B7 },
  { key: 'Eb', suffix: 'alt', index: 0, reason: NO_B7 },
  { key: 'Eb', suffix: 'alt', index: 1, reason: NO_B7 },
  { key: 'Eb', suffix: 'alt', index: 2, reason: NO_B7 },
  { key: 'Eb', suffix: 'alt', index: 3, reason: NO_B7 },
  { key: 'E', suffix: 'alt', index: 0, reason: NO_B7 },
  { key: 'E', suffix: 'alt', index: 1, reason: NO_B7 },
  { key: 'E', suffix: 'alt', index: 2, reason: NO_B7 },
  { key: 'E', suffix: 'alt', index: 3, reason: NO_B7 },
  { key: 'F', suffix: 'alt', index: 0, reason: NO_B7 },
  { key: 'F', suffix: 'alt', index: 1, reason: NO_B7 },
  { key: 'F', suffix: 'alt', index: 2, reason: NO_B7 },
  { key: 'F', suffix: 'alt', index: 3, reason: NO_B7 },
  { key: 'F#', suffix: 'alt', index: 0, reason: NO_B7 },
  { key: 'F#', suffix: 'alt', index: 1, reason: NO_B7 },
  { key: 'F#', suffix: 'alt', index: 2, reason: NO_B7 },
  { key: 'F#', suffix: 'alt', index: 3, reason: NO_B7 },
  { key: 'G', suffix: 'alt', index: 0, reason: NO_B7 },
  { key: 'G', suffix: 'alt', index: 1, reason: NO_B7 },
  { key: 'G', suffix: 'alt', index: 2, reason: NO_B7 },
  { key: 'G', suffix: 'alt', index: 3, reason: NO_B7 },
  { key: 'Ab', suffix: 'alt', index: 0, reason: NO_B7 },
  { key: 'Ab', suffix: 'alt', index: 1, reason: NO_B7 },
  { key: 'Ab', suffix: 'alt', index: 2, reason: NO_B7 },
  { key: 'Ab', suffix: 'alt', index: 3, reason: NO_B7 },
  { key: 'A', suffix: 'alt', index: 0, reason: NO_B7 },
  { key: 'A', suffix: 'alt', index: 1, reason: NO_B7 },
  { key: 'A', suffix: 'alt', index: 2, reason: NO_B7 },
  { key: 'A', suffix: 'alt', index: 3, reason: NO_B7 },
  { key: 'Bb', suffix: 'alt', index: 0, reason: NO_B7 },
  { key: 'Bb', suffix: 'alt', index: 1, reason: NO_B7 },
  { key: 'Bb', suffix: 'alt', index: 2, reason: NO_B7 },
  { key: 'Bb', suffix: 'alt', index: 3, reason: NO_B7 },
  { key: 'B', suffix: 'alt', index: 0, reason: NO_B7 },
  { key: 'B', suffix: 'alt', index: 1, reason: NO_B7 },
  { key: 'B', suffix: 'alt', index: 2, reason: NO_B7 },
  { key: 'B', suffix: 'alt', index: 3, reason: NO_B7 },
  { key: 'C', suffix: '9', index: 0, reason: 'no 7th, sounds C-D-E-G: a Cadd9' },
  { key: 'C', suffix: '9', index: 3, reason: 'no 3rd, sounds C-D-G-Bb: neither major nor minor' },
  { key: 'C#', suffix: 'aug', index: 0, reason: 'sounds C#-F#-B: no 3rd, no #5' },
  { key: 'C#', suffix: 'aug', index: 1, reason: 'sounds C#-F#-G#-B: F# and B are no aug tones' },
  { key: 'C#', suffix: '7b5', index: 3, reason: 'rootless, sounds C-D-F#-G#' },
  { key: 'C#', suffix: '7b9', index: 3, reason: 'rootless, sounds D-F-G#-B' },
  { key: 'C#', suffix: '11', index: 0, reason: 'G natural against the 5th G#, no 11th (F#)' },
  { key: 'C#', suffix: '11', index: 1, reason: 'G natural against the 5th G#, no 11th (F#)' },
  { key: 'C#', suffix: '11', index: 2, reason: 'G natural against the 5th G#, no 11th (F#)' },
  { key: 'C#', suffix: '11', index: 3, reason: 'G natural against the 5th G#, no 11th (F#)' },
  { key: 'C#', suffix: '9#11', index: 0, reason: 'rootless, sounds C-E-G-B' },
  { key: 'D', suffix: '7#9', index: 1, reason: 'E (natural 9th) sounds against the #9 (F)' },
  { key: 'D', suffix: 'maj9', index: 1, reason: 'Eb (b9) in place of the 9th E' },
  {
    key: 'D',
    suffix: 'mmaj7',
    index: 1,
    reason: 'sounds D-F-A-C#-E: a Dmmaj9, which the data has',
  },
  { key: 'D', suffix: 'mmaj11', index: 2, reason: 'F# is a major 3rd in a minor chord' },
  { key: 'Eb', suffix: '7b5', index: 2, reason: 'natural 5th (Bb) sounds with the b5 (A)' },
  { key: 'Eb', suffix: '11', index: 2, reason: 'E natural (b9) is no tone of Eb11' },
  { key: 'Eb', suffix: 'maj7b5', index: 1, reason: 'natural 5th (Bb) sounds with the b5 (A)' },
  { key: 'Eb', suffix: 'maj9', index: 3, reason: 'rootless, sounds D-F-G-Bb' },
  { key: 'Eb', suffix: 'm9', index: 1, reason: 'rootless, sounds C#-F-F#-Bb' },
  { key: 'Eb', suffix: 'm69', index: 2, reason: 'sounds C-C#-Eb-F-F#-G#: C# and G# are no tones' },
  { key: 'Eb', suffix: 'mmaj9', index: 1, reason: 'rootless, sounds D-F-F#-Bb' },
  { key: 'E', suffix: 'maj9', index: 3, reason: 'rootless, sounds Eb-F#-G#-B' },
  { key: 'E', suffix: 'madd9', index: 0, reason: 'an Fmadd9 shape: sounds C-F-G-G#, no E' },
  { key: 'E', suffix: 'madd9', index: 1, reason: 'an Fmadd9 shape: sounds C-F-G-G#, no E' },
  { key: 'E', suffix: 'madd9', index: 2, reason: 'an Fmadd9 shape: sounds C-F-G-G#, no E' },
  { key: 'E', suffix: 'madd9', index: 3, reason: 'an Fmadd9 shape: sounds C-F-G-G#, no E' },
  { key: 'F', suffix: 'maj9', index: 1, reason: 'rootless, sounds C-E-G-A' },
  { key: 'F', suffix: 'maj9', index: 3, reason: 'rootless, sounds C-E-G-A' },
  { key: 'F', suffix: '/A', index: 2, reason: 'E (major 7th) sounds: an Fmaj7/A' },
  { key: 'F#', suffix: 'm9', index: 3, reason: 'rootless, sounds C#-E-G#-A' },
  { key: 'G', suffix: 'maj9', index: 2, reason: 'rootless, sounds D-F#-A-B' },
  { key: 'G', suffix: 'm11', index: 2, reason: 'sounds C-F#-G-B: B and F# are no Gm11 tones' },
  { key: 'G', suffix: 'add9', index: 1, reason: 'rootless, sounds C-F-G#-A' },
  { key: 'Ab', suffix: 'aug9', index: 2, reason: 'rootless, sounds C-E-F#-Bb' },
  { key: 'Ab', suffix: '7b9', index: 1, reason: 'rootless, sounds C-Eb-F#-A' },
  { key: 'Ab', suffix: 'maj7b5', index: 2, reason: 'E (#5) and A (b9) are no maj7b5 tones' },
  { key: 'A', suffix: 'dim', index: 1, reason: 'sounds C-D-A-B: D and B are no dim tones' },
  { key: 'A', suffix: 'm/G#', index: 0, reason: 'bass is F#, not G#' },
  { key: 'Bb', suffix: '6', index: 3, reason: 'sounds C#-F#-A-Bb: no D, F or G' },
  { key: 'Bb', suffix: 'm9', index: 0, reason: 'rootless, sounds C-C#-F-G#' },
  { key: 'B', suffix: 'aug', index: 3, reason: 'E natural is no aug tone' },
  { key: 'B', suffix: 'maj9', index: 1, reason: 'rootless, sounds C#-Eb-F#-Bb' },
];

/**
 * The checker's verdict on one voicing of the entry `key` `suffix`: null if it passes, else a
 * description. `lacking` (a tone the chord needs does not sound) counts, see chordTones.ts.
 */
function problem(key, suffix, voicing) {
  const a = analyzeVoicing(pcOf(key), suffix, voicing);
  const found = [];
  if (a.foreign.length) found.push(`foreign ${a.foreign.map((pc) => NOTE_NAMES[pc]).join(',')}`);
  if (!a.rootPresent) found.push('rootless');
  if (a.bassCorrect === false) found.push(`bass ${NOTE_NAMES[a.lowest]}`);
  if (a.lacking.length) found.push(`lacking ${a.lacking.join(',')}`);
  return found.length ? found.join('; ') : null;
}

/** Absolute fret of every string, or -1 for a muted one. */
const absoluteFrets = (v) => v.frets.map((f) => (f > 0 ? f + v.baseFret - 1 : f));

/**
 * `voicing` moved by `delta` frets (+1 up the neck, -1 down), or null if that is not possible:
 * only a shape without open strings moves, and no string may end below fret 1. baseFret carries the
 * shift; when baseFret is already 1 and the shape moves down, the relative frets (and barres) do.
 */
function moved(voicing, delta) {
  if (voicing.frets.includes(0)) return null;
  const baseFret = voicing.baseFret + delta;
  if (baseFret >= 1) return { ...voicing, baseFret };
  if (Math.min(...voicing.frets.filter((f) => f > 0)) + delta < 1) return null;
  return {
    ...voicing,
    frets: voicing.frets.map((f) => (f > 0 ? f + delta : f)),
    barres: voicing.barres.map((f) => f + delta),
  };
}

/**
 * Replacement voicings for an entry that lost all of its own: the checked voicings of the entry
 * with the same suffix on the key one semitone below (moved one fret up) and one semitone above
 * (moved one fret down). Only movable shapes count and every result must pass the checker for
 * the new key. Returns [{ voicing, from }], at most MAX_DERIVED, lowest position first.
 */
const MAX_DERIVED = 4;
function deriveVoicings(key, suffix, checked) {
  const pc = pcOf(key);
  const found = [];
  const seen = new Set();
  for (const [neighbourPc, delta, direction] of [
    [(pc + 11) % 12, 1, 'up'],
    [(pc + 1) % 12, -1, 'down'],
  ]) {
    const neighbour = keys[neighbourPc];
    (checked[neighbour]?.[suffix] ?? []).forEach(({ voicing: source, index }) => {
      const voicing = moved(source, delta);
      if (!voicing || problem(key, suffix, voicing)) return;
      const signature = absoluteFrets(voicing).join(',');
      if (seen.has(signature)) return;
      seen.add(signature);
      found.push({ voicing, from: `${neighbour} ${suffix} #${index} moved one fret ${direction}` });
    });
  }
  const lowest = (v) => Math.min(...absoluteFrets(v).filter((f) => f > 0));
  return found.slice(0, MAX_DERIVED).sort((a, b) => lowest(a.voicing) - lowest(b.voicing));
}

function fail(message) {
  console.error(`build-chord-data: ${message}`);
  process.exit(1);
}

// Check the source, apply EXCLUDED, derive voicings for entries left empty.
const excluded = new Set();
for (const { key, suffix, index, reason } of EXCLUDED) {
  const id = `${key} ${suffix} #${index}`;
  const source = byKey[key]?.[suffix]?.[index];
  if (!source) fail(`EXCLUDED row ${id} does not exist in the source`);
  if (!reason) fail(`EXCLUDED row ${id} has no reason`);
  if (excluded.has(id)) fail(`EXCLUDED row ${id} is listed twice`);
  if (!problem(key, suffix, source)) fail(`EXCLUDED row ${id} passes the check; remove the row`);
  excluded.add(id);
}
const checked = {};
for (const key of keys) {
  checked[key] = {};
  for (const [suffix, voicings] of Object.entries(byKey[key] ?? {})) {
    // Kept with their source index, which derived voicings cite as their origin.
    checked[key][suffix] = voicings
      .map((voicing, index) => ({ voicing, index }))
      .filter(({ index }) => !excluded.has(`${key} ${suffix} #${index}`));
  }
}
const shipped = {};
const derived = [];
for (const key of keys) {
  shipped[key] = {};
  for (const [suffix, voicings] of Object.entries(checked[key])) {
    if (voicings.length > 0) {
      shipped[key][suffix] = voicings.map((c) => c.voicing);
      continue;
    }
    const replacements = deriveVoicings(key, suffix, checked);
    shipped[key][suffix] = replacements.map((r) => r.voicing);
    replacements.forEach((r, index) => derived.push({ key, suffix, index, from: r.from }));
  }
}
const failures = [];
for (const key of keys) {
  for (const [suffix, voicings] of Object.entries(shipped[key])) {
    voicings.forEach((v, index) => {
      const found = problem(key, suffix, v);
      if (found) failures.push(`${key} ${suffix} #${index}: ${found}`);
    });
  }
}
if (failures.length)
  fail(`Voicings that fail the check and are not in EXCLUDED:\n${failures.join('\n')}`);
const shippedCount = Object.values(shipped).reduce(
  (sum, chords) => sum + Object.values(chords).reduce((n, v) => n + v.length, 0),
  0,
);
const emptyEntries = keys.flatMap((key) =>
  Object.entries(shipped[key])
    .filter(([, v]) => v.length === 0)
    .map(([suffix]) => `${key} ${suffix}`),
);

const q = (s) => JSON.stringify(s).replace(/^"|"$/g, "'").replace(/\\"/g, '"');
const prop = (name) => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : q(name));
const fmt = (v) => JSON.stringify(v).replace(/"(\w+)":/g, '$1: ');
const body = keys
  .map((root) => {
    const chords = Object.entries(shipped[root] ?? {})
      .map(([suffix, voicings]) => `${prop(suffix)}: [${voicings.map(fmt).join(',')}]`)
      .join(',');
    return `${prop(root)}: {${chords}}`;
  })
  .join(',');

const header = `/*
 * Guitar chord voicings.
 *
 * Generated by scripts/build-chord-data.mjs from ${PACKAGE_NAME} ${version} — do not edit.
 * Regenerate: see "Chord data" in docs/development.md.
 *
 * Source: ${PACKAGE_NAME} ${version}: ${positions} voicings in ${entries} key/suffix entries
 * (${keys.length} keys, ${suffixes.length} suffixes). The \`midi\` arrays of the source are left out.
 *
 * Checked: every voicing sounds only tones of its chord, with the root (for a slash chord the
 * bass is the lowest note). ${excluded.size} source voicings failed that and are left out (the
 * EXCLUDED table of the script lists each with its reason); ${derived.length} voicings were derived
 * for entries that lost all of theirs. This file holds ${shippedCount} voicings in ${entries} entries.
 * Derived (#n = position in this file's list; the source is the neighbouring key's entry, #n = source position):
${derived.length ? derived.map((d) => ` *   ${d.key} ${d.suffix} #${d.index}: ${d.from}`).join('\n') : ' *   none'}
${emptyEntries.length ? ` * Entries with no voicing: ${emptyEntries.join(', ')}.` : ' * Entries with no voicing: none.'}
 *
${licence
  .split('\n')
  .map((line) => (line ? ` * ${line}` : ' *'))
  .join('\n')}
 */
`;

const source = `${header}
/**
 * One way to play a chord. \`frets\` has one entry per string, low E to high E:
 * -1 = muted, 0 = open, n >= 1 = fret n counted from \`baseFret\` (absolute fret
 * = n + baseFret - 1). \`fingers\`: 0 = none, 1-4 = index to pinky. \`barres\` lists
 * relative fret numbers that are barred. \`capo\` marks a barre across the neck.
 */
export interface GuitarVoicing {
  frets: number[];
  fingers: number[];
  baseFret: number;
  barres: number[];
  capo?: boolean;
}

/** The 12 root keys of the database (flats for Eb, Ab, Bb; sharps for C#, F#). */
export const GUITAR_KEYS = [${keys.map(q).join(',')}] as const;

/** All chord suffix ids of the database; the slash entries are "/E", "m/B", "7sg" and so on. */
export const GUITAR_SUFFIXES = [${suffixes.map(q).join(',')}] as const;

export type GuitarKey = (typeof GUITAR_KEYS)[number];
export type GuitarSuffix = (typeof GUITAR_SUFFIXES)[number];

/** Voicings per key and suffix. Not every key has every suffix (slash chords are sparse). */
export const GUITAR_CHORDS: Record<GuitarKey, Partial<Record<GuitarSuffix, GuitarVoicing[]>>> = {${body}};
`;

const config = await prettier.resolveConfig(OUT);
const formatted = await prettier.format(source, { ...config, filepath: OUT });
writeFileSync(OUT, formatted);
console.log(
  `Wrote ${OUT}: ${entries} entries, ${shippedCount} voicings (${positions} in the source, ${excluded.size} excluded, ${derived.length} derived), ${Buffer.byteLength(formatted)} bytes`,
);
