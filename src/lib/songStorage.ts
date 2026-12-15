// The song book lives in the browser's IndexedDB (no backend): one record per
// song with the pasted text kept verbatim and the song's own view settings.
// Everything that does not touch IndexedDB (defaults, validation, the export
// bundle and its import) is pure so it can be unit-tested.

import type { SongFormat } from './songSheet';
import type { Notation } from './chordLibrary';

export type SongFormatChoice = 'auto' | SongFormat;
export type SongNotationChoice = 'auto' | Notation;

/** How a song is shown; saved per song. */
export interface SongViewSettings {
  /** Semitones, -11..11. */
  transpose: number;
  /** Capo fret, 0..12; absent = no capo. */
  capo?: number;
  /** Font size in px. */
  fontSize: number;
  /** Auto-scroll speed level, 1..10. */
  scrollSpeed: number;
}

export interface SongRecord {
  id: string;
  title: string;
  artist?: string;
  /** The pasted text, exactly as the user pasted it. */
  text: string;
  format: SongFormatChoice;
  notation: SongNotationChoice;
  createdAt: number;
  updatedAt: number;
  view: SongViewSettings;
}

export const VIEW_LIMITS = {
  transpose: { min: -11, max: 11 },
  capo: { min: 0, max: 12 },
  fontSize: { min: 10, max: 26 },
  scrollSpeed: { min: 1, max: 10 },
} as const;

export const DEFAULT_VIEW: SongViewSettings = { transpose: 0, fontSize: 14, scrollSpeed: 3 };

const FORMATS: readonly SongFormatChoice[] = ['auto', 'chordpro', 'chords-over-lyrics'];
const NOTATIONS: readonly SongNotationChoice[] = ['auto', 'english', 'german'];

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `song-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function newSong(fields: {
  title: string;
  artist?: string;
  text: string;
  format: SongFormatChoice;
  notation: SongNotationChoice;
}): SongRecord {
  const now = Date.now();
  const artist = fields.artist?.trim();
  return {
    id: newId(),
    title: fields.title.trim(),
    ...(artist ? { artist } : {}),
    text: fields.text,
    format: fields.format,
    notation: fields.notation,
    createdAt: now,
    updatedAt: now,
    view: { ...DEFAULT_VIEW },
  };
}

// ---------------------------------------------------------------------------
// Export / import
// ---------------------------------------------------------------------------

export const BUNDLE_KIND = 'jsd-songbook';
const BUNDLE_VERSION = 1;

/** All songs as one JSON file (text and view settings round-trip exactly). */
export function serializeSongs(songs: readonly SongRecord[]): string {
  return JSON.stringify({ kind: BUNDLE_KIND, version: BUNDLE_VERSION, songs }, null, 2);
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  return finite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;
}

/** One record from untrusted JSON; null when it is not a usable song. */
export function parseSongRecord(value: unknown): SongRecord | null {
  if (!isObject(value)) return null;
  const { id, title, artist, text } = value;
  if (typeof id !== 'string' || !id || typeof title !== 'string' || !title.trim()) return null;
  if (typeof text !== 'string') return null;
  const v = isObject(value.view) ? value.view : {};
  const L = VIEW_LIMITS;
  const view: SongViewSettings = {
    transpose: clampInt(v.transpose, L.transpose.min, L.transpose.max, 0),
    fontSize: clampInt(v.fontSize, L.fontSize.min, L.fontSize.max, DEFAULT_VIEW.fontSize),
    scrollSpeed: clampInt(
      v.scrollSpeed,
      L.scrollSpeed.min,
      L.scrollSpeed.max,
      DEFAULT_VIEW.scrollSpeed,
    ),
  };
  if (finite(v.capo) && v.capo > 0) view.capo = clampInt(v.capo, L.capo.min, L.capo.max, 0);
  const now = Date.now();
  return {
    id,
    title: title.trim(),
    ...(typeof artist === 'string' && artist.trim() ? { artist: artist.trim() } : {}),
    text,
    format: FORMATS.includes(value.format as SongFormatChoice)
      ? (value.format as SongFormatChoice)
      : 'auto',
    notation: NOTATIONS.includes(value.notation as SongNotationChoice)
      ? (value.notation as SongNotationChoice)
      : 'auto',
    createdAt: finite(value.createdAt) ? value.createdAt : now,
    updatedAt: finite(value.updatedAt) ? value.updatedAt : now,
    view,
  };
}

export type ParsedBundle =
  | { ok: true; songs: SongRecord[]; skipped: number }
  | { ok: false; error: string };

/** Reads an export file. Unusable entries are counted in `skipped`, not fatal. */
export function parseSongsBundle(json: string): ParsedBundle {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, error: 'Die Datei ist keine gültige Songsammlung.' };
  }
  if (!isObject(data) || data.kind !== BUNDLE_KIND || !Array.isArray(data.songs)) {
    return { ok: false, error: 'Die Datei ist keine gültige Songsammlung.' };
  }
  const songs: SongRecord[] = [];
  let skipped = 0;
  for (const entry of data.songs) {
    const song = parseSongRecord(entry);
    if (song) songs.push(song);
    else skipped += 1;
  }
  return { ok: true, songs, skipped };
}

/** Splits imported songs into new ones and duplicates (same id as an existing song). */
export function splitDuplicates(
  existing: readonly Pick<SongRecord, 'id'>[],
  incoming: readonly SongRecord[],
): { fresh: SongRecord[]; duplicates: number } {
  const known = new Set(existing.map((s) => s.id));
  const fresh: SongRecord[] = [];
  for (const song of incoming) {
    if (known.has(song.id)) continue;
    known.add(song.id);
    fresh.push(song);
  }
  return { fresh, duplicates: incoming.length - fresh.length };
}

export function sortByTitle<T extends Pick<SongRecord, 'title'>>(songs: readonly T[]): T[] {
  return [...songs].sort((a, b) => a.title.localeCompare(b.title, 'de', { sensitivity: 'base' }));
}

// ---------------------------------------------------------------------------
// IndexedDB
// ---------------------------------------------------------------------------

const DB_NAME = 'musik-songs';
const DB_VERSION = 1;
const STORE = 'songs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Speichern ist in diesem Browser nicht verfügbar.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB nicht verfügbar'));
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB-Fehler'));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Speichern fehlgeschlagen'));
    tx.onabort = () => reject(tx.error ?? new Error('Speichern abgebrochen'));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, mode);
    const completed = done(tx);
    const result = await run(tx.objectStore(STORE));
    await completed;
    return result;
  } finally {
    db.close();
  }
}

/** All songs, sorted by title. */
export async function listSongs(): Promise<SongRecord[]> {
  const all = await withStore('readonly', (s) => request(s.getAll()));
  return sortByTitle(all as SongRecord[]);
}

export async function getSong(id: string): Promise<SongRecord | null> {
  const song = await withStore('readonly', (s) => request(s.get(id)));
  return (song as SongRecord | undefined) ?? null;
}

export async function putSong(song: SongRecord): Promise<void> {
  await withStore('readwrite', (s) => request(s.put(song)).then(() => undefined));
}

export async function deleteSong(id: string): Promise<void> {
  await withStore('readwrite', (s) => request(s.delete(id)).then(() => undefined));
}

/** Writes the new songs of an import in one transaction. */
export async function putSongs(songs: readonly SongRecord[]): Promise<void> {
  if (songs.length === 0) return;
  await withStore('readwrite', async (s) => {
    await Promise.all(songs.map((song) => request(s.put(song))));
  });
}

/** Result of an import, for the message on screen. */
export interface ImportResult {
  added: number;
  duplicates: number;
  skipped: number;
}

export async function importSongsFile(json: string): Promise<ImportResult> {
  const parsed = parseSongsBundle(json);
  if (!parsed.ok) throw new Error(parsed.error);
  const { fresh, duplicates } = splitDuplicates(await listSongs(), parsed.songs);
  await putSongs(fresh);
  return { added: fresh.length, duplicates, skipped: parsed.skipped };
}

export function importMessage(r: ImportResult): string {
  const parts = [`${r.added} ${r.added === 1 ? 'Lied' : 'Lieder'} importiert`];
  if (r.duplicates) parts.push(`${r.duplicates} schon vorhanden`);
  if (r.skipped) parts.push(`${r.skipped} unbrauchbar`);
  return parts.join(', ');
}

// ---------------------------------------------------------------------------
// Export download
// ---------------------------------------------------------------------------

export const EXPORT_FILENAME = 'songs.json';

/** Starts a download of all songs through a Blob and an `a[download]` link. */
export function downloadSongs(songs: readonly SongRecord[]): void {
  const blob = new Blob([serializeSongs(songs)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = EXPORT_FILENAME;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function exportFile(songs: readonly SongRecord[]): File {
  return new File([serializeSongs(songs)], EXPORT_FILENAME, { type: 'application/json' });
}

/** Whether the share sheet (iOS: "In Dateien sichern") can take the export file. */
export function canShareSongs(): boolean {
  try {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      typeof navigator.share === 'function' &&
      navigator.canShare({ files: [new File([''], EXPORT_FILENAME, { type: 'application/json' })] })
    );
  } catch {
    return false;
  }
}

/** Opens the share sheet with the export file. A dismissed sheet is not an error. */
export async function shareSongs(songs: readonly SongRecord[]): Promise<void> {
  try {
    await navigator.share({ files: [exportFile(songs)], title: 'Songs' });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
    throw error;
  }
}
