import { useCallback, useEffect, useState } from 'react';
import {
  canShareSongs,
  deleteSong,
  downloadSongs,
  importMessage,
  importSongsFile,
  listSongs,
  putSong,
  shareSongs,
  type SongRecord,
  type SongViewSettings,
} from '../lib/songStorage';
import { SongEditor } from './SongEditor';
import { SongList } from './SongList';
import { SongView } from './SongView';
import './SongsPanel.css';

// The "Songs" segment of the Songs tab: the song list, the editor and the song
// view are three screens of one panel. The songs live in IndexedDB
// (lib/songStorage); this component loads them and routes between the screens.

type Screen =
  | { kind: 'list' }
  | { kind: 'view'; song: SongRecord }
  | { kind: 'edit'; song?: SongRecord };

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Das hat nicht geklappt.');

export function SongsPanel() {
  const [screen, setScreen] = useState<Screen>({ kind: 'list' });
  const [songs, setSongs] = useState<SongRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setSongs(await listSongs());
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    listSongs().then(
      (all) => {
        if (cancelled) return;
        setSongs(all);
        setLoaded(true);
      },
      (e: unknown) => {
        if (cancelled) return;
        setError(errorText(e));
        setLoaded(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const run = async (action: () => Promise<string | void>) => {
    setMessage(null);
    setError(null);
    try {
      const done = await action();
      if (done) setMessage(done);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const save = (song: SongRecord) =>
    run(async () => {
      await putSong(song);
      await refresh();
      setScreen({ kind: 'view', song });
    });

  // The view settings are saved with every change and kept in the open screen.
  const changeView = (song: SongRecord, view: SongViewSettings) => {
    const next = { ...song, view };
    setScreen({ kind: 'view', song: next });
    void run(async () => {
      await putSong(next);
    });
  };

  const list = () => {
    void refresh();
    setScreen({ kind: 'list' });
  };

  return (
    <section className="songs-panel" data-testid="songs-panel">
      {screen.kind === 'list' && loaded && (
        <SongList
          songs={songs}
          message={message}
          error={error}
          canShare={canShareSongs()}
          onOpen={(song) => setScreen({ kind: 'view', song })}
          onNew={() => setScreen({ kind: 'edit' })}
          onDelete={(song) =>
            run(async () => {
              await deleteSong(song.id);
              await refresh();
            })
          }
          onExport={() => run(async () => downloadSongs(songs))}
          onShare={() => run(() => shareSongs(songs))}
          onImport={(file) =>
            run(async () => {
              const result = await importSongsFile(await file.text());
              await refresh();
              return importMessage(result);
            })
          }
        />
      )}
      {screen.kind === 'edit' && (
        <SongEditor
          song={screen.song}
          onSave={(song) => void save(song)}
          onCancel={() => (screen.song ? setScreen({ kind: 'view', song: screen.song }) : list())}
        />
      )}
      {screen.kind === 'view' && (
        <SongView
          key={screen.song.id}
          song={screen.song}
          onBack={list}
          onEdit={() => setScreen({ kind: 'edit', song: screen.song })}
          onViewChange={(view) => changeView(screen.song, view)}
        />
      )}
      {screen.kind !== 'list' && error && (
        <p className="songs-panel__error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
