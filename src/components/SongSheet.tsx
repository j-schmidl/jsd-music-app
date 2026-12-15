import { rowSegments } from '../lib/songView';
import type { ChordPlacement, Line, Song } from '../lib/songSheet';
import './SongSheet.css';

// Renders a parsed song the way a printed chord sheet looks: monospace, chord
// rows above the lyrics, section labels as headers. Used by the editor preview
// (no `onChord`: chords are plain text) and by the song view (chords are buttons).
//
// Long lines do not wrap: wrapping would tear a chord away from its syllable.
// The whole sheet scrolls sideways as one block instead, so every line keeps
// its alignment while you move.

type Props = {
  song: Song;
  fontSize: number;
  /** Makes every chord (not decorations) a button. */
  onChord?: (symbol: string) => void;
};

function ChordRow({ chords, onChord }: { chords: ChordPlacement[]; onChord?: Props['onChord'] }) {
  return (
    <div className="song-sheet__chords" data-testid="song-chord-row">
      {rowSegments(chords).map(({ pad, chord }, i) => (
        <span key={i}>
          {' '.repeat(pad)}
          {onChord && !chord.decoration ? (
            <button
              type="button"
              className="song-sheet__chord"
              data-testid="song-chord"
              onClick={() => onChord(chord.symbol)}
            >
              {chord.symbol}
            </button>
          ) : (
            <span
              className={chord.decoration ? 'song-sheet__mark' : 'song-sheet__chord-text'}
              data-testid={chord.decoration ? undefined : 'song-chord-text'}
            >
              {chord.symbol}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}

function SheetLine({ line, onChord }: { line: Line; onChord?: Props['onChord'] }) {
  switch (line.kind) {
    case 'pair':
      return (
        <div className="song-sheet__pair">
          <ChordRow chords={line.chords} onChord={onChord} />
          <div className="song-sheet__lyrics">{line.lyrics}</div>
        </div>
      );
    case 'chords':
      return <ChordRow chords={line.chords} onChord={onChord} />;
    case 'lyrics':
      return <div className="song-sheet__lyrics">{line.text}</div>;
    case 'tab':
      return <pre className="song-sheet__tab">{line.text}</pre>;
    case 'comment':
      return <div className="song-sheet__comment">{line.text}</div>;
    case 'empty':
      return <div className="song-sheet__gap" aria-hidden="true" />;
  }
}

export function SongSheet({ song, fontSize, onChord }: Props) {
  return (
    <div
      className="song-sheet"
      data-testid="song-sheet"
      style={{ '--song-font': `${fontSize}px` } as React.CSSProperties}
    >
      <div className="song-sheet__body">
        {song.sections.map((section, s) => (
          <section key={s} className="song-sheet__section">
            {section.label && <h3 className="song-sheet__label">{section.label}</h3>}
            {section.lines.map((line, l) => (
              <SheetLine key={l} line={line} onChord={onChord} />
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
