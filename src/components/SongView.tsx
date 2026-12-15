import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAutoScroll } from '../hooks/useAutoScroll';
import { useWakeLock } from '../hooks/useWakeLock';
import { songChords } from '../lib/songSheet';
import type { SongRecord, SongViewSettings } from '../lib/songStorage';
import { formatOffset, parseRecord, pixelsPerSecond, shapesFor, stepView } from '../lib/songView';
import { ChordSheet } from './ChordSheet';
import { SongSheet } from './SongSheet';
import './SongView.css';

// The song view: the pasted sheet rendered for reading and playing, with
// transpose, capo, font size and auto-scroll. The view settings belong to the
// song and are saved on every change (onViewChange).

type Props = {
  song: SongRecord;
  onBack: () => void;
  onEdit: () => void;
  onViewChange: (view: SongViewSettings) => void;
};

export function SongView({ song, onBack, onEdit, onViewChange }: Props) {
  const view = song.view;
  const [scrolling, setScrolling] = useState(false);
  const [more, setMore] = useState(false);
  const [chord, setChord] = useState<string | null>(null);

  const { text, format, notation } = song;
  const parsed = useMemo(() => parseRecord({ text, format, notation }), [text, format, notation]);
  const shown = useMemo(() => shapesFor(parsed, view), [parsed, view]);
  const chords = useMemo(() => songChords(shown), [shown]);

  const change = (patch: Partial<SongViewSettings>) => onViewChange({ ...view, ...patch });
  const capo = view.capo ?? 0;

  const stopScroll = useCallback(() => setScrolling(false), []);
  useAutoScroll(scrolling && !chord, pixelsPerSecond(view.scrollSpeed), stopScroll);
  useWakeLock(scrolling && !chord);

  // The fixed toolbar must not cover the tab bar at the end of the page.
  useEffect(() => {
    document.documentElement.classList.add('song-view-open');
    return () => document.documentElement.classList.remove('song-view-open');
  }, []);

  return (
    <div className="song-view" data-testid="song-view">
      <div className="song-view__bar">
        <button type="button" className="song-view__btn" data-testid="song-back" onClick={onBack}>
          ‹ Liste
        </button>
        <button type="button" className="song-view__btn" data-testid="song-edit" onClick={onEdit}>
          Bearbeiten
        </button>
      </div>

      <header className="song-view__head">
        <h2 className="song-view__title" data-testid="song-view-title">
          {song.title}
        </h2>
        {song.artist && <p className="song-view__artist">{song.artist}</p>}
        {capo > 0 && (
          <p className="song-view__capo" data-testid="song-capo-label">
            Capo {capo}
          </p>
        )}
      </header>

      {chords.length > 0 && (
        <div className="song-view__strip" data-testid="chord-strip">
          {chords.map((symbol) => (
            <button
              key={symbol}
              type="button"
              className="song-view__strip-chord"
              data-testid="strip-chord"
              onClick={() => setChord(symbol)}
            >
              {symbol}
            </button>
          ))}
        </div>
      )}

      <SongSheet song={shown} fontSize={view.fontSize} onChord={setChord} />

      {createPortal(
        <div className="song-view__toolbar" data-testid="song-toolbar">
          {more && (
            <div className="song-view__more" data-testid="song-more">
              <Stepper
                label="Capo"
                value={capo === 0 ? 'aus' : String(capo)}
                testId="capo"
                onMinus={() => change({ capo: stepView('capo', capo, -1) })}
                onPlus={() => change({ capo: stepView('capo', capo, 1) })}
              />
              <Stepper
                label="Tempo"
                value={String(view.scrollSpeed)}
                testId="speed"
                onMinus={() =>
                  change({ scrollSpeed: stepView('scrollSpeed', view.scrollSpeed, -1) })
                }
                onPlus={() => change({ scrollSpeed: stepView('scrollSpeed', view.scrollSpeed, 1) })}
              />
              <Stepper
                label="Schrift"
                value="Aa"
                testId="font"
                onMinus={() => change({ fontSize: stepView('fontSize', view.fontSize, -1) })}
                onPlus={() => change({ fontSize: stepView('fontSize', view.fontSize, 1) })}
              />
            </div>
          )}
          <div className="song-view__controls">
            <Stepper
              label="Transponieren"
              value={formatOffset(view.transpose)}
              testId="transpose"
              onMinus={() => change({ transpose: stepView('transpose', view.transpose, -1) })}
              onPlus={() => change({ transpose: stepView('transpose', view.transpose, 1) })}
            />
            <button
              type="button"
              className="song-view__ctl song-view__ctl--play"
              aria-pressed={scrolling}
              aria-label={scrolling ? 'Auto-Scroll anhalten' : 'Auto-Scroll starten'}
              data-testid="scroll-toggle"
              onClick={() => setScrolling((on) => !on)}
            >
              {scrolling ? '❚❚' : '▶'}
            </button>
            <button
              type="button"
              className="song-view__ctl"
              aria-expanded={more}
              aria-label="Capo, Tempo und Schrift"
              data-testid="song-more-toggle"
              onClick={() => setMore((on) => !on)}
            >
              ⋯
            </button>
          </div>
        </div>,
        document.body,
      )}

      {chord && (
        <ChordSheet symbol={chord} notation={parsed.notation} onClose={() => setChord(null)} />
      )}
    </div>
  );
}

function Stepper(props: {
  label: string;
  value: string;
  testId: string;
  onMinus: () => void;
  onPlus: () => void;
}) {
  const { label, value, testId, onMinus, onPlus } = props;
  return (
    <div className="song-view__stepper" role="group" aria-label={label}>
      <button
        type="button"
        className="song-view__ctl"
        aria-label={`${label} verringern`}
        data-testid={`${testId}-minus`}
        onClick={onMinus}
      >
        −
      </button>
      <span className="song-view__value" data-testid={`${testId}-value`}>
        {value}
      </span>
      <button
        type="button"
        className="song-view__ctl"
        aria-label={`${label} erhöhen`}
        data-testid={`${testId}-plus`}
        onClick={onPlus}
      >
        +
      </button>
    </div>
  );
}
