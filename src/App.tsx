import { useEffect, useMemo, useState } from 'react';
import './App.css';
import { AutoSwitch } from './components/AutoSwitch';
import { BottomNav } from './components/BottomNav';
import { ChordGame } from './components/ChordGame';
import { CustomTuningEditor } from './components/CustomTuningEditor';
import { Headstock } from './components/Headstock';
import { IntonationSelect } from './components/IntonationSelect';
import { ChordVariations } from './components/ChordVariations';
import { KeyChords } from './components/KeyChords';
import { MajorScales } from './components/MajorScales';
import { Metronome } from './components/Metronome';
import { MicButton } from './components/MicButton';
import { MinorScales } from './components/MinorScales';
import { Loopstation } from './components/Loopstation';
import { SongsTab } from './components/SongsTab';
import { ThemeToggle } from './components/ThemeToggle';
import { Tuner } from './components/Tuner';
import { TuningSelector } from './components/TuningSelector';
import { UpdatePrompt } from './components/UpdatePrompt';
import { WaveBackground } from './components/WaveBackground';
import { Wordmark } from './components/Wordmark';
import { usePitchDetection } from './hooks/usePitchDetection';
import { useTheme } from './hooks/useTheme';
import {
  formatCents,
  keyName,
  loadTemperament,
  saveTemperament,
  temperString,
  type Temperament,
} from './lib/intonation';
import { CHROMATIC_MIN_FREQ, lowFreqFloor } from './lib/pitch';
import {
  CUSTOM_TUNING_ID,
  TUNINGS,
  loadCustomTuning,
  nearestNote,
  nearestString,
  saveCustomTuning,
  type GuitarString,
  type Tuning,
} from './lib/tuning';

export default function App() {
  const { theme, toggle } = useTheme();
  const [mode, setMode] = useState<'auto' | 'manual'>('auto');
  // 'guitar' = string-based tuner with a headstock; 'chromatic' = free
  // 12-tone detection with no preselected string and no guitar graphic.
  const [tunerMode, setTunerMode] = useState<'guitar' | 'chromatic'>('guitar');
  const [tuning, setTuning] = useState<Tuning>(TUNINGS[0]);
  // The user's own tuning, restored from localStorage. Kept separate from
  // `tuning` so it survives even while a preset is selected.
  const [customTuning, setCustomTuning] = useState<Tuning>(() => loadCustomTuning());
  const [pinned, setPinned] = useState<GuitarString | null>(null);
  // Equal temperament (default) or just intonation in a chosen key; moves every
  // target a few cents so the strings fit that key (see lib/intonation).
  const [temperament, setTemperamentState] = useState<Temperament>(() => loadTemperament());
  const setTemperament = (t: Temperament) => {
    setTemperamentState(t);
    saveTemperament(t);
  };
  const [activeTab, setActiveTab] = useState('stimmen');
  const [lernenScreen, setLernenScreen] = useState<LernenScreen>('menu');
  // Reject phantom sub-bass the detector finds in near-silence by flooring
  // detection a few semitones below the lowest string of the active tuning
  // (chromatic mode has no fixed string, so it uses a fixed low floor).
  const minFreq =
    tunerMode === 'chromatic'
      ? CHROMATIC_MIN_FREQ
      : lowFreqFloor(Math.min(...tuning.strings.map((s) => s.freq)));
  const pitch = usePitchDetection({ minFreq });
  const demoFrequency = useDemoFrequency();

  const effectiveFrequency = demoFrequency ?? pitch.frequency;
  const isChromatic = tunerMode === 'chromatic';

  // The active tuning with every string re-targeted for the temperament. Ids
  // are unchanged, so pinned strings and the headstock keep matching.
  const activeTuning = useMemo<Tuning>(
    () => ({ ...tuning, strings: tuning.strings.map((s) => temperString(s, temperament)) }),
    [tuning, temperament],
  );

  const detected = useMemo<GuitarString | null>(() => {
    if (effectiveFrequency === null) return null;
    return isChromatic
      ? temperString(nearestNote(effectiveFrequency), temperament)
      : nearestString(effectiveFrequency, activeTuning.strings);
  }, [effectiveFrequency, activeTuning, isChromatic, temperament]);

  // The pinned string, resolved against the current temperament so a key
  // change re-targets it immediately.
  const pinnedString = pinned
    ? (activeTuning.strings.find((s) => s.id === pinned.id) ?? null)
    : null;

  // Chromatic mode always tracks whatever is detected — there is no manual
  // string to pin.
  const target = isChromatic ? detected : mode === 'auto' ? detected : pinnedString;

  // Deliberate derived-state sync: pinned is recomputed when mode/detection
  // changes, which inherently means setState inside an effect.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    // When flipping auto → manual, seed pinned from the last detection so the UI stays anchored.
    if (mode === 'manual' && !pinned) {
      setPinned(detected ?? tuning.strings[0]);
    }
    if (mode === 'auto' && pinned) {
      setPinned(null);
    }
  }, [mode, pinned, detected, tuning]);

  // Switching tunings invalidates any pinned string from the previous preset.
  useEffect(() => {
    if (pinned && !tuning.strings.some((s) => s.id === pinned.id)) {
      setPinned(null);
    }
  }, [tuning, pinned]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // The tuner listens while its tab is open, starting the microphone by itself
  // so the user does not have to tap "start" first, and lets go of it on the
  // other tabs (the Loopstation needs it, and it saves battery). If the browser
  // blocks (permission denied, no mic), the MicButton in the header stays
  // available for the user to retry.
  const isTuner = activeTab === 'stimmen';
  const { start: startPitch, stop: stopPitch, refreshDevices: refreshPitchDevices } = pitch;
  useEffect(() => {
    if (!isTuner) return;
    void startPitch();
    // Refresh the device list too, so the picker is populated even if the
    // user never grants permission (labels will be empty placeholders).
    void refreshPitchDevices();
    return () => stopPitch();
  }, [isTuner, startPitch, stopPitch, refreshPitchDevices]);

  const handleSelectString = (s: GuitarString) => {
    if (mode === 'manual') setPinned(s);
  };

  // Persist an edited custom tuning and keep it active so the tuner updates
  // immediately as the user changes a string.
  const handleCustomTuningChange = (next: Tuning) => {
    setCustomTuning(next);
    saveCustomTuning(next);
    setTuning(next);
    setPinned(null); // the pinned string may no longer exist in the new tuning
  };

  const isCustomTuning = tuning.id === CUSTOM_TUNING_ID;

  const handleTabChange = (id: string) => {
    setActiveTab(id);
    if (id === 'lernen') setLernenScreen('menu');
  };

  const isMetronom = activeTab === 'metronom';
  const isLoopstation = activeTab === 'loopstation';
  const isLernen = activeTab === 'lernen';
  const isSongs = activeTab === 'songs';

  return (
    <div className="app" data-theme-current={theme}>
      <WaveBackground />

      <header className="app__header">
        <ThemeToggle theme={theme} onToggle={toggle} />
        <div className="app__wordmark-slot">
          <Wordmark />
        </div>
        <div className="app__header-actions">
          {isTuner && (
            <>
              {/* Auto/manual only applies to the guitar tuner — chromatic
                  mode always auto-detects. */}
              {!isChromatic && <AutoSwitch mode={mode} onChange={setMode} />}
              <MicButton
                status={pitch.status}
                devices={pitch.devices}
                activeDeviceId={pitch.activeDeviceId}
                onRetrigger={() => void pitch.start(pitch.activeDeviceId ?? undefined)}
                onSelect={(id) => void pitch.start(id)}
              />
            </>
          )}
        </div>
      </header>

      {isTuner && (
        <div className="app__subtitle">
          <div className="app__tuner-mode" role="tablist" aria-label="Tuner-Modus">
            <button
              type="button"
              role="tab"
              aria-selected={!isChromatic}
              data-testid="tuner-mode-guitar"
              className={`app__tuner-mode-btn${!isChromatic ? ' app__tuner-mode-btn--active' : ''}`}
              onClick={() => setTunerMode('guitar')}
            >
              Gitarre
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isChromatic}
              data-testid="tuner-mode-chromatic"
              className={`app__tuner-mode-btn${isChromatic ? ' app__tuner-mode-btn--active' : ''}`}
              onClick={() => setTunerMode('chromatic')}
            >
              Chromatisch
            </button>
          </div>
          {!isChromatic && (
            <TuningSelector active={tuning} onChange={setTuning} custom={customTuning} />
          )}
          <IntonationSelect value={temperament} onChange={setTemperament} />
        </div>
      )}

      {isTuner && temperament.kind === 'just' && (
        <p className="app__intonation-hint" data-testid="intonation-hint">
          Reine Stimmung in {keyName(temperament.tonic, temperament.mode)}: Jeder Ton ist auf ein
          reines Verhältnis zum Grundton gestimmt, die große Terz z. B. {formatCents(-13.69)} Cent.
          Akkorde dieser Tonart klingen dann ohne Schwebung.
        </p>
      )}

      {isTuner && !isChromatic && isCustomTuning && (
        <CustomTuningEditor tuning={customTuning} onChange={handleCustomTuningChange} />
      )}

      <main className="app__main">
        {isTuner && (
          <>
            <Tuner
              frequency={effectiveFrequency}
              target={target}
              listening={pitch.status === 'listening' || demoFrequency !== null}
              error={demoFrequency !== null ? null : pitch.error}
              stalled={pitch.stalled && demoFrequency === null}
              onRestart={() => void pitch.start(pitch.activeDeviceId ?? undefined)}
              onStart={() => void pitch.start()}
              justIntonation={temperament.kind === 'just'}
              prompt={
                isChromatic
                  ? 'Spiele einen Ton — er wird erkannt'
                  : 'Spiele eine Saite — sie wird automatisch erkannt'
              }
            />
            {!isChromatic && (
              <Headstock
                tuning={activeTuning}
                mode={mode}
                target={target}
                detected={detected}
                onSelect={handleSelectString}
              />
            )}
          </>
        )}
        {isMetronom && <Metronome />}
        {isLoopstation && <Loopstation />}
        {isSongs && <SongsTab />}
        {isLernen && lernenScreen === 'menu' && <LernenMenu onOpen={setLernenScreen} />}
        {isLernen && lernenScreen !== 'menu' && (
          <>
            <button
              type="button"
              className="app__back"
              data-testid="lernen-back"
              onClick={() => setLernenScreen('menu')}
              aria-label="Zurück zum Menü"
            >
              ‹ Lernen
            </button>
            {lernenScreen === 'major-scales' && <MajorScales />}
            {lernenScreen === 'minor-scales' && <MinorScales />}
            {lernenScreen === 'chord-game' && <ChordGame />}
            {lernenScreen === 'key-chords' && <KeyChords />}
            {lernenScreen === 'chord-variations' && <ChordVariations />}
          </>
        )}
      </main>

      <BottomNav active={activeTab} onChange={handleTabChange} />
      <UpdatePrompt />
    </div>
  );
}

// Every learning game reachable from the Lernen menu. Add a tile here and a
// render branch in <main> to wire up a new game — no other plumbing needed.
type LernenScreen =
  | 'menu'
  | 'major-scales'
  | 'minor-scales'
  | 'chord-game'
  | 'key-chords'
  | 'chord-variations';

const LERNEN_GAMES: { id: Exclude<LernenScreen, 'menu'>; title: string; sub: string }[] = [
  { id: 'major-scales', title: 'Dur-Tonleitern', sub: 'Major Scales üben' },
  { id: 'minor-scales', title: 'Moll-Tonleitern', sub: 'Minor Scales üben' },
  { id: 'chord-game', title: 'Akkorde erkennen', sub: 'Akkorde benennen & bauen' },
  { id: 'key-chords', title: 'Akkorde nach Tonart', sub: 'Stufen 1–7 jeder Tonart erklärt' },
  { id: 'chord-variations', title: 'Akkord-Varianten', sub: 'sus, 7 & Co. als Spiel erklärt' },
];

function LernenMenu({ onOpen }: { onOpen: (screen: LernenScreen) => void }) {
  return (
    <section className="lernen-menu" data-testid="lernen-menu">
      <h2 className="lernen-menu__title">Lernen</h2>
      <p className="lernen-menu__sub">Wähle ein Spiel.</p>
      <ul className="lernen-menu__list">
        {LERNEN_GAMES.map((game) => (
          <li key={game.id}>
            <button
              type="button"
              className="lernen-menu__tile"
              data-testid={`lernen-tile-${game.id}`}
              onClick={() => onOpen(game.id)}
            >
              <span className="lernen-menu__tile-title">{game.title}</span>
              <span className="lernen-menu__tile-sub">{game.sub}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Returns a sine-wave frequency when the URL contains `?demo` — used for
 * visual QA of the tuning display without needing microphone input. Returns
 * null otherwise. The base note is A2 (110 Hz) and the sine ramps ±30 cents.
 */
function useDemoFrequency(): number | null {
  const [freq, setFreq] = useState<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!new URLSearchParams(window.location.search).has('demo')) return;

    const start = performance.now();
    let raf = 0;
    const tick = () => {
      const t = (performance.now() - start) / 1000;
      const cents = Math.sin(t * 1.6) * 30;
      setFreq(110 * Math.pow(2, cents / 1200));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return freq;
}
