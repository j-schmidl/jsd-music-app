import { useDeferredValue, useMemo, useState, type FormEvent } from 'react';
import { songChords } from '../lib/songSheet';
import {
  newSong,
  type SongFormatChoice,
  type SongNotationChoice,
  type SongRecord,
} from '../lib/songStorage';
import { describeSong, parseRecord, songHead } from '../lib/songView';
import { SongSheet } from './SongSheet';
import './SongEditor.css';

// Add a song or change one: title, artist, the pasted text, format and
// notation (both detected unless forced), and a live preview of the start of
// the sheet in the same renderer the song view uses.

const PREVIEW_LINES = 14;
const PREVIEW_FONT = 13;

type Props = {
  song?: SongRecord;
  onSave: (song: SongRecord) => void;
  onCancel: () => void;
};

export function SongEditor({ song, onSave, onCancel }: Props) {
  const [title, setTitle] = useState(song?.title ?? '');
  const [artist, setArtist] = useState(song?.artist ?? '');
  const [text, setText] = useState(song?.text ?? '');
  const [format, setFormat] = useState<SongFormatChoice>(song?.format ?? 'auto');
  const [notation, setNotation] = useState<SongNotationChoice>(song?.notation ?? 'auto');

  const deferred = useDeferredValue({ text, format, notation });
  const parsed = useMemo(() => parseRecord(deferred), [deferred]);
  const chordCount = useMemo(() => songChords(parsed).length, [parsed]);
  const preview = useMemo(() => songHead(parsed, PREVIEW_LINES), [parsed]);

  // A title or artist in the text ({title: ...}) fills a field left empty.
  const finalTitle = title.trim() || parsed.title?.trim() || '';
  const finalArtist = artist.trim() || parsed.artist?.trim() || '';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!finalTitle) return;
    const fields = { title: finalTitle, artist: finalArtist, text, format, notation };
    if (!song) {
      onSave(newSong(fields));
      return;
    }
    const { artist: _drop, ...rest } = song;
    void _drop;
    onSave({
      ...rest,
      ...(finalArtist ? { artist: finalArtist } : {}),
      title: finalTitle,
      text,
      format,
      notation,
      updatedAt: Date.now(),
    });
  };

  return (
    <form className="song-editor" data-testid="song-editor" onSubmit={submit}>
      <h2 className="song-editor__heading">{song ? 'Lied bearbeiten' : 'Neues Lied'}</h2>

      <label className="song-editor__field">
        <span className="song-editor__label">Titel</span>
        <input
          className="song-editor__input"
          data-testid="song-title"
          value={title}
          maxLength={120}
          aria-required="true"
          placeholder={parsed.title ?? ''}
          autoComplete="off"
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label className="song-editor__field">
        <span className="song-editor__label">Interpret (optional)</span>
        <input
          className="song-editor__input"
          data-testid="song-artist"
          value={artist}
          maxLength={120}
          placeholder={parsed.artist ?? ''}
          autoComplete="off"
          onChange={(e) => setArtist(e.target.value)}
        />
      </label>
      <label className="song-editor__field">
        <span className="song-editor__label">Text mit Akkorden</span>
        <textarea
          className="song-editor__text"
          data-testid="song-text"
          value={text}
          rows={12}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          placeholder={
            'Hier einfügen, zum Beispiel:\n\n G      C\nAmazing grace\n\noder ChordPro: A[G]mazing [C]grace'
          }
          onChange={(e) => setText(e.target.value)}
        />
      </label>

      <div className="song-editor__selects">
        <label className="song-editor__field">
          <span className="song-editor__label">Format</span>
          <select
            className="song-editor__input"
            data-testid="song-format"
            value={format}
            onChange={(e) => setFormat(e.target.value as SongFormatChoice)}
          >
            <option value="auto">Automatisch</option>
            <option value="chords-over-lyrics">Akkorde über dem Text</option>
            <option value="chordpro">ChordPro</option>
          </select>
        </label>
        <label className="song-editor__field">
          <span className="song-editor__label">Notation</span>
          <select
            className="song-editor__input"
            data-testid="song-notation"
            value={notation}
            onChange={(e) => setNotation(e.target.value as SongNotationChoice)}
          >
            <option value="auto">Automatisch</option>
            <option value="english">Englisch (B, Bb)</option>
            <option value="german">Deutsch (H, B)</option>
          </select>
        </label>
      </div>

      {text.trim() && (
        <>
          <p className="song-editor__info" data-testid="song-info">
            {describeSong(parsed, chordCount)}
          </p>
          <div className="song-editor__preview" data-testid="song-preview">
            <SongSheet song={preview} fontSize={PREVIEW_FONT} />
          </div>
        </>
      )}

      <div className="song-editor__actions">
        <button
          type="button"
          className="song-editor__cancel"
          data-testid="song-cancel"
          onClick={onCancel}
        >
          Abbrechen
        </button>
        <button
          type="submit"
          className="song-editor__save"
          data-testid="song-save"
          disabled={!finalTitle}
        >
          Speichern
        </button>
      </div>
    </form>
  );
}
