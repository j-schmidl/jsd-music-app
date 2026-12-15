import { useEffect, useMemo, useState } from 'react';
import {
  COMMON_PROGRESSIONS,
  KEY_MODES,
  KEY_VARIANTS,
  chordsForVariant,
  describeProgression,
  keyLabel,
  keysFor,
  parseKeySettings,
  type DiatonicChord,
  type KeyMode,
  type KeySettings,
  type KeyVariant,
} from '../lib/keyChords';
import { playNote, octaveAbove } from '../lib/tone';
import './KeyChords.css';

// Lernen → "Akkorde nach Tonart": an explainer (no scoring) that shows the
// seven chords of any major or minor key, numbered by scale degree (Stufe 1–7),
// with their roman numerals, tones and harmonic function. Tap a row to hear it.

const STORAGE_KEY = 'musik-keychords-settings';
const CHORD_GAP_MS = 750;

type Settings = KeySettings;

function loadSettings(): Settings {
  if (typeof window === 'undefined') return parseKeySettings(null);
  try {
    return parseKeySettings(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return parseKeySettings(null);
  }
}

// The explanatory "Das Muster" line per mode and variant.
const PATTERN: Record<KeyVariant, Record<KeyMode, string>> = {
  triads: {
    major:
      'gilt in jeder Dur-Tonart: Dur – Moll – Moll – Dur – Dur – Moll – vermindert. Die Hauptakkorde sind die Stufen 1, 4 und 5.',
    minor:
      'gilt in jeder (natürlichen) Moll-Tonart: Moll – vermindert – Dur – Moll – Moll – Dur – Dur. Die Hauptakkorde sind die Stufen 1, 4 und 5.',
  },
  sevenths: {
    major:
      'gilt in jeder Dur-Tonart: maj7 – m7 – m7 – maj7 – 7 – m7 – m7b5. Nur die Stufe 5 trägt die Dominantsept, sie zieht am stärksten zurück zur Tonika.',
    minor:
      'gilt in jeder (natürlichen) Moll-Tonart: m7 – m7b5 – maj7 – m7 – m7 – maj7 – 7. Die Dominantsept steckt hier auf Stufe 7.',
  },
  sus: {
    major:
      'Bei sus ersetzt die 2 (sus2) oder die 4 (sus4) die Terz. Nur Akkorde, deren Töne alle in der Tonart liegen, werden gezeigt: sus2 ist heller und luftiger, sus4 klingt offen und hängend und will zurück zum Dur-Akkord.',
    minor:
      'Bei sus ersetzt die 2 (sus2) oder die 4 (sus4) die Terz. Nur Akkorde, deren Töne alle in der Tonart liegen, werden gezeigt: sus2 ist heller und luftiger, sus4 klingt offen und hängend und will zurück zum Akkord auf derselben Stufe.',
  },
};

// Strums a chord: every tone, low to high, a few ms apart.
function playChord(chord: DiatonicChord) {
  chord.notes.forEach((note, i) => {
    window.setTimeout(() => playNote(note, octaveAbove(chord.root, note)), i * 35);
  });
}

export function KeyChords() {
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [active, setActive] = useState<number | null>(null);
  const { mode, tonic, variant } = settings;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* storage unavailable — ignore */
    }
  }, [settings]);

  const chords = useMemo(() => chordsForVariant(tonic, mode, variant), [tonic, mode, variant]);
  // Progressions need all seven degrees: sevenths follow the toggle, sus has
  // no chord on every degree, so those stay on the triads.
  const progressionChords = useMemo(
    () => chordsForVariant(tonic, mode, variant === 'sevenths' ? 'sevenths' : 'triads'),
    [tonic, mode, variant],
  );
  // Degrees without any in-key sus chord, e.g. [7] in C major (B).
  const missingSus = useMemo(() => {
    if (variant !== 'sus') return [];
    const have = new Set(chords.map((c) => c.degree));
    return progressionChords.filter((c) => !have.has(c.degree));
  }, [variant, chords, progressionChords]);
  // The relative key shares all seven chords: vi of a major key, III of a minor one.
  const relative =
    mode === 'major'
      ? keyLabel(progressionChords[5].root, 'minor')
      : keyLabel(progressionChords[2].root, 'major');

  const setMode = (next: KeyMode) => {
    if (next === mode) return;
    // Keep the tonic when the other mode has it too (C-Dur → C-Moll).
    const keepTonic = keysFor(next).includes(tonic);
    setSettings({ mode: next, tonic: keepTonic ? tonic : keysFor(next)[0], variant });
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
        playChord(progressionChords[d - 1]);
        highlight(d, CHORD_GAP_MS);
      }, i * CHORD_GAP_MS);
    });
  };

  return (
    <section className="key-chords" data-testid="key-chords">
      <h2 className="key-chords__title">Akkorde nach Tonart</h2>
      <p className="key-chords__sub">
        Jeder Ton der Tonleiter trägt einen Dreiklang aus Tönen derselben Tonleiter. So entstehen
        die sieben Akkorde einer Tonart, die Stufen 1 bis 7. Mit dem Umschalter siehst du dieselben
        Stufen auch als Septakkorde oder als sus-Akkorde.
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

      <div
        className="key-chords__modes key-chords__variants"
        role="radiogroup"
        aria-label="Akkordart"
      >
        {KEY_VARIANTS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="radio"
            aria-checked={variant === v.id}
            data-testid={`key-variant-${v.id}`}
            className={`key-chords__mode${variant === v.id ? ' key-chords__mode--active' : ''}`}
            onClick={() => {
              setSettings({ mode, tonic, variant: v.id });
              setActive(null);
            }}
          >
            {v.label}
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
              setSettings({ mode, tonic: k, variant });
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
          {progressionChords.map((c) => c.root).join(' ')}
        </span>
      </div>

      <ol className="key-chords__list" data-testid="key-chord-list">
        {chords.map((c) => (
          <li key={`${c.degree}-${c.type.id}`}>
            <button
              type="button"
              data-testid={
                variant === 'sus' ? `chord-row-${c.degree}-${c.type.id}` : `chord-row-${c.degree}`
              }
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
          <b>{variant === 'sus' ? 'sus2 und sus4' : 'Das Muster'}</b> {PATTERN[variant][mode]}
        </p>
        {variant === 'sus' && (
          <p data-testid="key-sus-missing">
            {missingSus.length === 0
              ? 'Auf jeder Stufe gibt es mindestens einen sus-Akkord in dieser Tonart.'
              : `Ohne sus-Akkord in dieser Tonart: Stufe ${missingSus
                  .map((c) => `${c.degree} (${c.root})`)
                  .join(
                    ', ',
                  )}. Ihre Terz-Ersatztöne lägen außerhalb der Tonart. Die Akkordfolgen unten bleiben bei den Dreiklängen.`}
          </p>
        )}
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
          vermindert, ø7 für halbvermindert (m7b5).
        </p>
      </div>

      <h3 className="key-chords__subtitle">Typische Akkordfolgen</h3>
      <ul className="key-chords__progressions">
        {COMMON_PROGRESSIONS[mode].map((degrees, i) => {
          const p = describeProgression(progressionChords, degrees);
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
