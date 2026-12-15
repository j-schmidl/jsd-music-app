import { useState } from 'react';
import { formatBpm, formatLoopLength } from '../lib/loop';
import type { SavedLoopInfo } from '../lib/loopStorage';
import './SavedLoops.css';

type Props = {
  saved: SavedLoopInfo[];
  canSave: boolean;
  error: string | null;
  onSave: (name: string) => void;
  onLoad: (id: string) => void;
  onDelete: (id: string) => void;
};

function savedAt(ms: number): string {
  return new Date(ms).toLocaleString('de-DE', {
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// Loops saved in this browser (IndexedDB): save the current one under a name,
// load or delete older ones.
export function SavedLoops({ saved, canSave, error, onSave, onLoad, onDelete }: Props) {
  const [name, setName] = useState('');
  const fallbackName = `Loop ${saved.length + 1}`;

  return (
    <section className="saved-loops" data-testid="saved-loops">
      <h3 className="saved-loops__title">Gespeicherte Loops</h3>
      <form
        className="saved-loops__form"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(name.trim() || fallbackName);
          setName('');
        }}
      >
        <input
          className="saved-loops__name"
          value={name}
          maxLength={60}
          placeholder={fallbackName}
          aria-label="Name des Loops"
          data-testid="loop-save-name"
          onChange={(e) => setName(e.target.value)}
        />
        <button
          type="submit"
          className="saved-loops__save"
          disabled={!canSave}
          data-testid="loop-save"
        >
          Speichern
        </button>
      </form>
      {error && (
        <p className="saved-loops__error" role="alert">
          {error}
        </p>
      )}
      {saved.length === 0 ? (
        <p className="saved-loops__empty">
          Noch nichts gespeichert. Gespeicherte Loops bleiben in diesem Browser auf diesem Gerät.
        </p>
      ) : (
        <ul className="saved-loops__list">
          {saved.map((loop) => (
            <li key={loop.id} className="saved-loops__item" data-testid="saved-loop">
              <div className="saved-loops__info">
                <span className="saved-loops__item-name">{loop.name}</span>
                <span className="saved-loops__meta">
                  {formatBpm(loop.bpm)} BPM · {formatLoopLength(loop.length / loop.sampleRate)} ·{' '}
                  {loop.layerCount} {loop.layerCount === 1 ? 'Spur' : 'Spuren'} ·{' '}
                  {savedAt(loop.createdAt)}
                </span>
              </div>
              <button
                type="button"
                className="saved-loops__btn"
                data-testid="saved-loop-load"
                onClick={() => onLoad(loop.id)}
              >
                Laden
              </button>
              <button
                type="button"
                className="saved-loops__btn saved-loops__btn--icon"
                aria-label={`${loop.name} löschen`}
                data-testid="saved-loop-delete"
                onClick={() => onDelete(loop.id)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
