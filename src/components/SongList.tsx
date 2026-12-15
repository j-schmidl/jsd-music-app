import { useRef, useState } from 'react';
import type { SongRecord } from '../lib/songStorage';
import './SongList.css';

// The song book list: open a song, add one, delete one (after a confirmation),
// export all songs to a file and import such a file.

type Props = {
  songs: SongRecord[];
  message: string | null;
  error: string | null;
  canShare: boolean;
  onOpen: (song: SongRecord) => void;
  onNew: () => void;
  onDelete: (song: SongRecord) => void;
  onExport: () => void;
  onShare: () => void;
  onImport: (file: File) => void;
};

export function SongList(props: Props) {
  const { songs, message, error, canShare, onOpen, onNew, onDelete } = props;
  const [confirming, setConfirming] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  return (
    <section className="song-list" data-testid="song-list">
      <button type="button" className="song-list__new" data-testid="song-new" onClick={onNew}>
        Neues Lied
      </button>

      {songs.length === 0 ? (
        <p className="song-list__empty" data-testid="song-empty">
          Noch keine Lieder. Tippe auf „Neues Lied“, gib Titel ein und füge einen Text mit Akkorden
          ein, zum Beispiel von einer Webseite kopiert (Akkorde über dem Text) oder im
          ChordPro-Format.
        </p>
      ) : (
        <ul className="song-list__items">
          {songs.map((song) => (
            <li key={song.id} className="song-list__item" data-testid="song-item">
              {confirming === song.id ? (
                <div className="song-list__confirm" role="alert">
                  <span className="song-list__confirm-text">„{song.title}“ löschen?</span>
                  <button
                    type="button"
                    className="song-list__btn song-list__btn--danger"
                    data-testid="song-delete-confirm"
                    onClick={() => {
                      setConfirming(null);
                      onDelete(song);
                    }}
                  >
                    Löschen
                  </button>
                  <button
                    type="button"
                    className="song-list__btn"
                    data-testid="song-delete-cancel"
                    onClick={() => setConfirming(null)}
                  >
                    Abbrechen
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className="song-list__open"
                    data-testid="song-open"
                    onClick={() => onOpen(song)}
                  >
                    <span className="song-list__title">{song.title}</span>
                    {song.artist && <span className="song-list__artist">{song.artist}</span>}
                  </button>
                  <button
                    type="button"
                    className="song-list__btn"
                    aria-label={`${song.title} löschen`}
                    data-testid="song-delete"
                    onClick={() => setConfirming(song.id)}
                  >
                    ✕
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="song-list__tools">
        <button
          type="button"
          className="song-list__tool"
          data-testid="song-export"
          disabled={songs.length === 0}
          onClick={props.onExport}
        >
          Exportieren
        </button>
        {canShare && (
          <button
            type="button"
            className="song-list__tool"
            data-testid="song-share"
            disabled={songs.length === 0}
            onClick={props.onShare}
          >
            Teilen
          </button>
        )}
        <button
          type="button"
          className="song-list__tool"
          data-testid="song-import"
          onClick={() => fileInput.current?.click()}
        >
          Importieren
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          data-testid="song-import-file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) props.onImport(file);
          }}
        />
      </div>
      {message && (
        <p className="song-list__message" role="status" data-testid="song-message">
          {message}
        </p>
      )}
      {error && (
        <p className="song-list__error" role="alert" data-testid="song-error">
          {error}
        </p>
      )}
    </section>
  );
}
