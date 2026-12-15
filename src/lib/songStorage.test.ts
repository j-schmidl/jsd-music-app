import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VIEW,
  importMessage,
  newSong,
  parseSongRecord,
  parseSongsBundle,
  serializeSongs,
  sortByTitle,
  splitDuplicates,
} from './songStorage';

const sample = () =>
  newSong({
    title: ' Amazing Grace ',
    artist: ' ',
    text: ' G   C\nAmazing grace\r\n\tkept verbatim  ',
    format: 'auto',
    notation: 'auto',
  });

describe('newSong', () => {
  it('trims the title, drops an empty artist and keeps the text verbatim', () => {
    const song = sample();
    expect(song.title).toBe('Amazing Grace');
    expect(song).not.toHaveProperty('artist');
    expect(song.text).toBe(' G   C\nAmazing grace\r\n\tkept verbatim  ');
    expect(song.view).toEqual(DEFAULT_VIEW);
    expect(song.id).not.toBe(sample().id);
  });
});

describe('export / import round trip', () => {
  it('returns the same songs, text and view settings', () => {
    const a = sample();
    const b = { ...newSong({ title: 'B', text: 'x', format: 'chordpro', notation: 'german' }) };
    b.view = { transpose: -3, capo: 2, fontSize: 18, scrollSpeed: 7 };
    b.artist = 'Someone';
    const parsed = parseSongsBundle(serializeSongs([a, b]));
    expect(parsed).toEqual({ ok: true, songs: [a, b], skipped: 0 });
  });

  it('rejects text that is no songbook', () => {
    for (const bad of ['', 'not json', '[]', '{"songs":[]}', '{"kind":"other","songs":[]}']) {
      expect(parseSongsBundle(bad).ok, bad).toBe(false);
    }
  });

  it('counts unusable entries instead of failing', () => {
    const json = JSON.stringify({
      kind: 'jsd-songbook',
      version: 1,
      songs: [sample(), null, { id: 'x' }, { id: 'y', title: ' ', text: '' }, 'str'],
    });
    const parsed = parseSongsBundle(json);
    expect(parsed.ok && parsed.songs.length).toBe(1);
    expect(parsed.ok && parsed.skipped).toBe(4);
  });
});

describe('parseSongRecord', () => {
  it('clamps view settings and falls back to defaults', () => {
    const song = parseSongRecord({
      id: 'a',
      title: 'T',
      text: '',
      format: 'nonsense',
      view: { transpose: 99, capo: 40, fontSize: 'big', scrollSpeed: -4 },
    });
    expect(song?.format).toBe('auto');
    expect(song?.view).toEqual({ transpose: 11, capo: 12, fontSize: 14, scrollSpeed: 1 });
  });

  it('leaves capo out when it is 0', () => {
    const song = parseSongRecord({ id: 'a', title: 'T', text: '', view: { capo: 0 } });
    expect(song?.view).not.toHaveProperty('capo');
  });
});

describe('splitDuplicates', () => {
  it('skips songs whose id exists, also twice inside the file', () => {
    const a = sample();
    const b = sample();
    const { fresh, duplicates } = splitDuplicates([{ id: a.id }], [a, b, b]);
    expect(fresh).toEqual([b]);
    expect(duplicates).toBe(2);
  });
});

describe('sortByTitle / importMessage', () => {
  it('sorts German titles case-insensitively', () => {
    const titles = sortByTitle([{ title: 'zebra' }, { title: 'Ärger' }, { title: 'apfel' }]);
    expect(titles.map((t) => t.title)).toEqual(['apfel', 'Ärger', 'zebra']);
  });

  it('reports the counts', () => {
    expect(importMessage({ added: 1, duplicates: 0, skipped: 0 })).toBe('1 Lied importiert');
    expect(importMessage({ added: 2, duplicates: 1, skipped: 3 })).toBe(
      '2 Lieder importiert, 1 schon vorhanden, 3 unbrauchbar',
    );
  });
});
