import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ROOTS,
  SUFFIX_CATALOG,
  SUFFIX_GROUPS,
  entryFor,
  entrySymbol,
  formatChordSymbol,
  parseChordSymbol,
  voicingsFor,
  type GuitarVoicing,
  type VoicingsResult,
} from '../lib/chordLibrary';
import { STRUM_GAP_MS, strumFrequencies } from '../lib/guitarStrum';
import { playFrequency } from '../lib/tone';
import ChordDiagram from './ChordDiagram';
import './ChordLibrary.css';

// Songs → "Griffe": look up how to play any chord. Pick a root and a chord
// type, or type a symbol ("F#m7", "D/F#", "H7"); the voicings come from the
// lazily loaded chord database (lib/chordLibrary). The picked chord is the
// `query` symbol; everything on screen is derived from it.

const DEFAULT_CHORD = 'C';
const STRUM_NOTE_MS = 1600;

type Loaded = { query: string; result: VoicingsResult | null };

export function ChordLibrary() {
  const [query, setQuery] = useState(DEFAULT_CHORD);
  const [search, setSearch] = useState('');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [pager, setPager] = useState({ query: DEFAULT_CHORD, index: 0 });
  const strumTimers = useRef<number[]>([]);

  const parsed = useMemo(() => parseChordSymbol(query), [query]);
  const rootPc = parsed?.root.pc ?? null;
  const entry = parsed ? entryFor(parsed) : null;
  const suffixId = entry?.suffix ?? parsed?.quality ?? null;
  const heading = parsed ? formatChordSymbol(parsed) : query;

  // null result = the data chunk could not be loaded (offline, first visit).
  useEffect(() => {
    let cancelled = false;
    voicingsFor(query).then(
      (result) => !cancelled && setLoaded({ query, result }),
      () => !cancelled && setLoaded({ query, result: null }),
    );
    return () => {
      cancelled = true;
    };
  }, [query]);

  const stopStrum = () => {
    strumTimers.current.forEach((id) => window.clearTimeout(id));
    strumTimers.current = [];
  };
  useEffect(() => stopStrum, []);

  const isLoading = loaded?.query !== query;
  const result = isLoading ? null : loaded.result;
  const voicings: GuitarVoicing[] =
    result && (result.kind === 'exact' || result.kind === 'bass-hint') ? result.voicings : [];
  const index = pager.query === query ? Math.min(pager.index, voicings.length - 1) : 0;
  const voicing = voicings[index] as GuitarVoicing | undefined;

  const select = (next: string) => {
    stopStrum();
    setQuery(next);
  };

  const pickRoot = (pc: number) => {
    setSearch('');
    select(entrySymbol(pc, suffixId ?? 'major'));
  };
  const pickSuffix = (id: string) => {
    setSearch('');
    select(entrySymbol(rootPc ?? 0, id));
  };

  const onSearchChange = (text: string) => {
    setSearch(text);
    const trimmed = text.trim();
    if (trimmed && parseChordSymbol(trimmed)) select(trimmed);
  };
  // Enter/blur on something that is no chord shows the "not a chord" message.
  const commitSearch = (event?: FormEvent) => {
    event?.preventDefault();
    const trimmed = search.trim();
    if (trimmed) select(trimmed);
  };

  const go = (delta: number) => {
    stopStrum();
    setPager({ query, index: (index + delta + voicings.length) % voicings.length });
  };

  // Strums low to high. The first string starts inside the tap (iOS only lets
  // audio start in a user gesture); the rest follow on timers.
  const play = () => {
    if (!voicing) return;
    stopStrum();
    strumFrequencies(voicing).forEach((freq, i) => {
      if (i === 0) playFrequency(freq, STRUM_NOTE_MS);
      else {
        strumTimers.current.push(
          window.setTimeout(() => playFrequency(freq, STRUM_NOTE_MS), i * STRUM_GAP_MS),
        );
      }
    });
  };

  return (
    <section className="chord-library" data-testid="chord-library">
      <form className="chord-library__search" role="search" onSubmit={commitSearch}>
        <label className="chord-library__search-label" htmlFor="chord-search">
          Akkord suchen
        </label>
        <input
          id="chord-search"
          className="chord-library__input"
          data-testid="chord-search"
          type="text"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="z. B. F#m7, Cadd9, D/F#, H7"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          onBlur={() => commitSearch()}
        />
      </form>

      <div className="chord-library__roots" role="group" aria-label="Grundton">
        {ROOTS.map((root, pc) => (
          <button
            key={root}
            type="button"
            className={`chord-library__chip${rootPc === pc ? ' chord-library__chip--active' : ''}`}
            aria-pressed={rootPc === pc}
            data-testid={`chord-root-${root}`}
            onClick={() => pickRoot(pc)}
          >
            {root}
          </button>
        ))}
      </div>

      <div className="chord-library__result" aria-live="polite">
        <h2 className="chord-library__heading" data-testid="chord-heading">
          {heading}
        </h2>

        {isLoading && (
          <p className="chord-library__status" data-testid="chord-loading">
            Griffe werden geladen …
          </p>
        )}
        {!isLoading && !result && (
          <p className="chord-library__status" data-testid="chord-error">
            Die Griffdaten konnten nicht geladen werden. Bitte prüfe die Verbindung und versuche es
            erneut.
          </p>
        )}
        {result?.kind === 'none' && (
          <p className="chord-library__status" data-testid="chord-message">
            {result.message}
          </p>
        )}
        {result?.kind === 'bass-hint' && (
          <p className="chord-library__status" data-testid="chord-hint">
            {result.hint}. Griffe für {result.baseSymbol}, die Bassnote spielst du dazu.
          </p>
        )}

        {voicing && (
          <>
            <div className="chord-library__diagram" data-testid="chord-diagram">
              <ChordDiagram voicing={voicing} name={heading} size="lg" />
            </div>
            <div className="chord-library__pager">
              <button
                type="button"
                className="chord-library__pager-btn"
                data-testid="chord-prev"
                aria-label="Voriger Griff"
                disabled={voicings.length < 2}
                onClick={() => go(-1)}
              >
                ‹
              </button>
              <span className="chord-library__pager-count" data-testid="chord-pager">
                {index + 1} / {voicings.length}
              </span>
              <button
                type="button"
                className="chord-library__pager-btn"
                data-testid="chord-next"
                aria-label="Nächster Griff"
                disabled={voicings.length < 2}
                onClick={() => go(1)}
              >
                ›
              </button>
            </div>
            <button
              type="button"
              className="chord-library__play"
              data-testid="chord-play"
              onClick={play}
            >
              Anhören
            </button>
          </>
        )}
      </div>

      <div className="chord-library__types">
        {SUFFIX_GROUPS.map((group) => (
          <div
            key={group.id}
            role="group"
            aria-label={group.label}
            className="chord-library__group"
          >
            <h3 className="chord-library__group-title">{group.label}</h3>
            <div className="chord-library__group-chips">
              {SUFFIX_CATALOG.filter((s) => s.group === group.id).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`chord-library__chip${suffixId === s.id ? ' chord-library__chip--active' : ''}`}
                  aria-pressed={suffixId === s.id}
                  data-testid={`chord-suffix-${s.id}`}
                  onClick={() => pickSuffix(s.id)}
                >
                  {ROOTS[rootPc ?? 0]}
                  {s.symbol}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <p className="chord-library__credit">Griffdaten: chords-db von David Rubert (MIT-Lizenz)</p>
    </section>
  );
}
