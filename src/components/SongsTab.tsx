import { useEffect, useState } from 'react';
import { ChordLibrary } from './ChordLibrary';
import { SongsPanel } from './SongsPanel';
import './SongsTab.css';

// The Songs tab: a segmented control switches between the song book ("Songs")
// and the chord library ("Griffe"). The last segment is remembered; it opens
// on "Griffe" until the song book exists.

const STORAGE_KEY = 'musik-songs-settings';

type Segment = 'songs' | 'griffe';

const SEGMENTS: { id: Segment; label: string }[] = [
  { id: 'songs', label: 'Songs' },
  { id: 'griffe', label: 'Griffe' },
];

function loadSegment(): Segment {
  if (typeof window === 'undefined') return 'griffe';
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as {
      segment?: unknown;
    } | null;
    return parsed?.segment === 'songs' ? 'songs' : 'griffe';
  } catch {
    return 'griffe';
  }
}

export function SongsTab() {
  const [segment, setSegment] = useState<Segment>(() => loadSegment());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ segment }));
    } catch {
      /* storage unavailable — ignore */
    }
  }, [segment]);

  return (
    <section className="songs-tab" data-testid="songs-tab">
      <div className="songs-tab__segments" role="tablist" aria-label="Songs oder Griffe">
        {SEGMENTS.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            id={`songs-segment-${s.id}`}
            aria-selected={segment === s.id}
            aria-controls="songs-segment-panel"
            data-testid={`songs-segment-${s.id}`}
            className={`songs-tab__segment${segment === s.id ? ' songs-tab__segment--active' : ''}`}
            onClick={() => setSegment(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div
        id="songs-segment-panel"
        role="tabpanel"
        aria-labelledby={`songs-segment-${segment}`}
        className="songs-tab__panel"
      >
        {segment === 'songs' ? <SongsPanel /> : <ChordLibrary />}
      </div>
    </section>
  );
}
