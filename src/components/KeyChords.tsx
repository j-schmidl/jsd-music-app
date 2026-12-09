import { useEffect, useMemo, useState } from 'react';
import {
  COMMON_PROGRESSIONS,
  KEY_MODES,
  describeProgression,
  diatonicChords,
  keyLabel,
  keysFor,
  type DiatonicChord,
  type KeyMode,
} from '../lib/keyChords';
import { playNote, octaveAbove } from '../lib/tone';
import './KeyChords.css';

// Lernen → "Akkorde nach Tonart": an explainer (no scoring) that shows the
// seven chords of any major or minor key, numbered by scale degree (Stufe 1–7),
// with their roman numerals, tones and harmonic function. Tap a row to hear it.

const STORAGE_KEY = 'musik-keychords-settings';
const CHORD_GAP_MS = 750;

type Settings = { mode: KeyMode; tonic: string };

function loadSettings(): Settings {
  const fallback: Settings = { mode: 'major', tonic: 'C' };
  if (typeof window === 'undefined') return fallback;
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? 'null',
    ) as Partial<Settings> | null;
    if (!parsed) return fallback;
    const mode = parsed.mode === 'minor' ? 'minor' : 'major';
    const tonic =
      typeof parsed.tonic === 'string' && keysFor(mode).includes(parsed.tonic)
        ? parsed.tonic
        : keysFor(mode)[0];
    return { mode, tonic };
  } catch {
    return fallback;
  }
}

// Strums a chord: every tone, low to high, a few ms apart.
function playChord(chord: DiatonicChord) {
  chord.notes.forEach((note, i) => {
    window.setTimeout(() => playNote(note, octaveAbove(chord.root, note)), i * 35);
  });
}

export function KeyChords() {
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [active, setActive] = useState<number | null>(null);
  const { mode, tonic } = settings;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* storage unavailable — ignore */
    }
  }, [settings]);

  const chords = useMemo(() => diatonicChords(tonic, mode), [tonic, mode]);
  // The relative key shares all seven chords: vi of a major key, III of a minor one.
  const relative =
    mode === 'major' ? keyLabel(chords[5].root, 'minor') : keyLabel(chords[2].root, 'major');

  const setMode = (next: KeyMode) => {
    if (next === mode) return;
    // Keep the tonic when the other mode has it too (C-Dur → C-Moll).
    const keepTonic = keysFor(next).includes(tonic);
    setSettings({ mode: next, tonic: keepTonic ? tonic : keysFor(next)[0] });
    setActive(null);
  };

  const highlight = (degree: number, ms: number) => {
    setActive(degree);
    window.setTimeout(() => setActive((cur) => (cur === degree ? null : cur)), ms);
  };

  const playDegree = (chord: DiatonicChord) => {
    playChord(chord);
    highlight(chord.degree, 900);
  };

  const playProgression = (degrees: readonly number[]) => {
    degrees.forEach((d, i) => {
      window.setTimeout(() => {
        playChord(chords[d - 1]);
        highlight(d, CHORD_GAP_MS);
      }, i * CHORD_GAP_MS);
    });
  };

  return (
    <section className="key-chords" data-testid="key-chords">
      <h2 className="key-chords__title">Akkorde nach Tonart</h2>
      <p className="key-chords__sub">
        Jeder Ton der Tonleiter trägt einen Dreiklang aus Tönen derselben Tonleiter. So entstehen
        die sieben Akkorde einer Tonart, die Stufen 1 bis 7.
      </p>

      <div className="key-chords__modes" role="tablist" aria-label="Tongeschlecht">
        {KEY_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            data-testid={`key-mode-${m.id}`}
            className={`key-chords__mode${mode === m.id ? ' key-chords__mode--active' : ''}`}
            onClick={() => setMode(m.id)}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="key-chords__tonics" role="group" aria-label="Grundton der Tonart">
        {keysFor(mode).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={tonic === k}
            data-testid={`key-tonic-${k}`}
            className={`key-chords__tonic${tonic === k ? ' key-chords__tonic--active' : ''}`}
            onClick={() => {
              setSettings({ mode, tonic: k });
              setActive(null);
            }}
          >
            {k}
          </button>
        ))}
      </div>

      <div className="key-chords__key">
        <span className="key-chords__key-name" data-testid="key-title">
          {keyLabel(tonic, mode)}
        </span>
        <span className="key-chords__scale" data-testid="key-scale">
          {chords.map((c) => c.root).join(' ')}
        </span>
      </div>

      <ol className="key-chords__list" data-testid="key-chord-list">
        {chords.map((c) => (
          <li key={c.degree}>
            <button
              type="button"
              data-testid={`chord-row-${c.degree}`}
              data-name={c.name}
              className={`key-chords__row key-chords__row--${c.type.id}${
                active === c.degree ? ' key-chords__row--active' : ''
              }`}
              onClick={() => playDegree(c)}
              aria-label={`Stufe ${c.degree}: ${c.name}, ${c.type.label}, ${c.func}. Anhören`}
            >
              <span className="key-chords__degree">{c.degree}</span>
              <span className="key-chords__roman">{c.roman}</span>
              <span className="key-chords__name">{c.name}</span>
              <span className="key-chords__meta">
                <span className="key-chords__notes">{c.notes.join(' ')}</span>
                <span className="key-chords__func">
                  {c.type.label} · {c.func}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="key-chords__info" data-testid="key-pattern">
        <p>
          <b>Das Muster</b>{' '}
          {mode === 'major'
            ? 'gilt in jeder Dur-Tonart: Dur – Moll – Moll – Dur – Dur – Moll – vermindert. Die Hauptakkorde sind die Stufen 1, 4 und 5.'
            : 'gilt in jeder (natürlichen) Moll-Tonart: Moll – vermindert – Dur – Moll – Moll – Dur – Dur. Die Hauptakkorde sind die Stufen 1, 4 und 5.'}
        </p>
        <p>
          <b>Paralleltonart:</b> {keyLabel(tonic, mode)} hat dieselben sieben Akkorde wie {relative}
          , nur mit einem anderen Grundton als Zuhause.
        </p>
        <p>
          <b>Warum nur bis 7?</b> Eine Tonleiter hat sieben Töne. Die 8 ist der Grundton eine Oktave
          höher, also wieder Stufe 1. Zahlen wie 9, 11 oder 13 gibt es bei Akkorden als Zusatztöne
          (Cadd9 ist C mit der None D), aber nicht als eigene Stufen.
        </p>
        <p>
          <b>Schreibweise:</b> Große römische Zahlen stehen für Dur, kleine für Moll, ° für
          vermindert.
        </p>
      </div>

      <h3 className="key-chords__subtitle">Typische Akkordfolgen</h3>
      <ul className="key-chords__progressions">
        {COMMON_PROGRESSIONS[mode].map((degrees, i) => {
          const p = describeProgression(chords, degrees);
          return (
            <li key={p.romans}>
              <button
                type="button"
                className="key-chords__progression"
                data-testid={`progression-${i}`}
                onClick={() => playProgression(degrees)}
                aria-label={`Akkordfolge ${p.names} anhören`}
              >
                <span className="key-chords__progression-play" aria-hidden="true">
                  ▶
                </span>
                <span className="key-chords__progression-text">
                  <span className="key-chords__progression-names">{p.names}</span>
                  <span className="key-chords__progression-romans">{p.romans}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
