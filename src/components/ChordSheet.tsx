import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStrum } from '../hooks/useStrum';
import {
  formatChordSymbol,
  parseChordSymbol,
  voicingsFor,
  type GuitarVoicing,
  type Notation,
  type VoicingsResult,
} from '../lib/chordLibrary';
import ChordDiagram from './ChordDiagram';
import './ChordSheet.css';

// Bottom sheet of the song view: how to play the tapped chord. Same data as
// the Griffe segment (lib/chordLibrary), shown over the song so the reader does
// not lose their place. It is rendered into <body>: inside the song view it would
// sit in that view's stacking context, below the tab bar.

type Props = {
  symbol: string;
  notation: Notation;
  onClose: () => void;
};

type Loaded = { key: string; result: VoicingsResult | null };

export function ChordSheet({ symbol, notation, onClose }: Props) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [pager, setPager] = useState({ key: '', index: 0 });
  const { play, stop } = useStrum();

  const key = `${notation}:${symbol}`;
  const parsed = parseChordSymbol(symbol, { notation });
  const heading = parsed ? formatChordSymbol(parsed, notation) : symbol;

  useEffect(() => {
    let cancelled = false;
    voicingsFor(symbol, { notation }).then(
      (result) => !cancelled && setLoaded({ key, result }),
      () => !cancelled && setLoaded({ key, result: null }),
    );
    return () => {
      cancelled = true;
    };
  }, [symbol, notation, key]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const isLoading = loaded?.key !== key;
  const result = isLoading ? null : loaded.result;
  const voicings: GuitarVoicing[] =
    result && (result.kind === 'exact' || result.kind === 'bass-hint') ? result.voicings : [];
  const index = pager.key === key ? Math.min(pager.index, voicings.length - 1) : 0;
  const voicing = voicings[index] as GuitarVoicing | undefined;

  const go = (delta: number) => {
    stop();
    setPager({ key, index: (index + delta + voicings.length) % voicings.length });
  };

  return createPortal(
    <div className="chord-sheet" data-testid="chord-sheet">
      <button
        type="button"
        className="chord-sheet__backdrop"
        aria-label="Griffbild schließen"
        data-testid="chord-sheet-backdrop"
        onClick={onClose}
      />
      <div className="chord-sheet__panel" role="dialog" aria-label={`Griffbild ${heading}`}>
        <div className="chord-sheet__head">
          <h2 className="chord-sheet__title" data-testid="chord-sheet-title">
            {heading}
          </h2>
          <button
            type="button"
            className="chord-sheet__close"
            aria-label="Schließen"
            data-testid="chord-sheet-close"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {isLoading && <p className="chord-sheet__status">Griffe werden geladen …</p>}
        {!isLoading && !result && (
          <p className="chord-sheet__status" data-testid="chord-sheet-error">
            Die Griffdaten konnten nicht geladen werden. Bitte prüfe die Verbindung.
          </p>
        )}
        {result?.kind === 'none' && (
          <p className="chord-sheet__status" data-testid="chord-sheet-message">
            Kein Griffbild: {result.message}
          </p>
        )}
        {result?.kind === 'bass-hint' && (
          <p className="chord-sheet__status" data-testid="chord-sheet-hint">
            {result.hint}. Griffe für {result.baseSymbol}, die Bassnote spielst du dazu.
          </p>
        )}

        {voicing && (
          <>
            <div className="chord-sheet__diagram" data-testid="chord-sheet-diagram">
              <ChordDiagram voicing={voicing} name={heading} size="lg" />
            </div>
            <div className="chord-sheet__pager">
              <button
                type="button"
                className="chord-sheet__btn"
                aria-label="Voriger Griff"
                data-testid="chord-sheet-prev"
                disabled={voicings.length < 2}
                onClick={() => go(-1)}
              >
                ‹
              </button>
              <span data-testid="chord-sheet-pager">
                {index + 1} / {voicings.length}
              </span>
              <button
                type="button"
                className="chord-sheet__btn"
                aria-label="Nächster Griff"
                data-testid="chord-sheet-next"
                disabled={voicings.length < 2}
                onClick={() => go(1)}
              >
                ›
              </button>
            </div>
            <button
              type="button"
              className="chord-sheet__play"
              data-testid="chord-sheet-play"
              onClick={() => play(voicing)}
            >
              Anhören
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
