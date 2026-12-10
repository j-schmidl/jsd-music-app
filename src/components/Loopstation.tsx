import type { LoopView } from '../hooks/loopEngine';
import { useLoopStation } from '../hooks/useLoopStation';
import { BAR_OPTIONS, METER_OPTIONS, TAIL_OPTIONS, formatBpm, formatLoopLength } from '../lib/loop';
import { LiveWaveform } from './LiveWaveform';
import { LoopBar, type LoopBarTone } from './LoopBar';
import { LoopLayers } from './LoopLayers';
import { MicButton } from './MicButton';
import { SavedLoops } from './SavedLoops';
import './Loopstation.css';

const METER_LABELS: Record<number, string> = { 2: '2/4', 3: '3/4', 4: '4/4', 6: '6/8' };

type MainAction = {
  icon: string;
  label: string;
  hint: string;
  tone: 'rec' | 'rec-on' | 'dub' | 'dub-on' | 'play' | 'wait';
  disabled?: boolean;
};

function barsText(bars: number): string {
  return `${bars} ${bars === 1 ? 'Takt' : 'Takte'}`;
}

// What the big button does right now — the whole loop station in one button.
function mainAction(v: LoopView): MainAction {
  const s = v.settings;
  switch (v.status) {
    case 'empty':
      return {
        icon: '●',
        label: 'Aufnehmen',
        tone: 'rec',
        hint:
          s.mode === 'fixed'
            ? `${barsText(s.bars)} in ${s.bpm} BPM, nach einem Takt Einzähler`
            : s.click
              ? `Klick in ${s.bpm} BPM, nach einem Takt Einzähler`
              : 'Startet sofort. Tippe noch einmal, wenn der Loop zu Ende ist.',
      };
    case 'countin':
      return { icon: '✕', label: 'Abbrechen', tone: 'wait', hint: 'Einzähler …' };
    case 'recording':
      return v.length === 0
        ? {
            icon: '■',
            label: 'Loop schließen',
            tone: 'rec-on',
            hint: 'Tippe am Ende. Der letzte Ton darf ausklingen.',
          }
        : {
            icon: '●',
            label: 'Nimmt auf',
            tone: 'rec-on',
            hint: 'Endet von selbst am markierten Ende',
            disabled: true,
          };
    case 'playing':
      return v.overdubbing
        ? {
            icon: '■',
            label: 'Overdub beenden',
            tone: 'dub-on',
            hint: 'Die neue Spur läuft weiter mit',
          }
        : { icon: '+', label: 'Overdub', tone: 'dub', hint: 'Eine neue Spur darüber aufnehmen' };
    case 'paused':
      return { icon: '▶', label: 'Abspielen', tone: 'play', hint: 'Spielt den Loop von vorn' };
  }
}

function barTone(v: LoopView): LoopBarTone {
  if (v.status === 'countin' || v.status === 'recording') return 'rec';
  if (v.status === 'playing') return v.overdubbing || v.ringing ? 'dub' : 'play';
  return 'idle';
}

function tempoInfo(v: LoopView): string {
  const s = v.settings;
  if (v.length === 0) {
    if (v.status !== 'empty') return 'Aufnahme läuft …';
    if (s.mode === 'fixed') {
      const beats = s.bars * s.beatsPerBar;
      return `${barsText(s.bars)} · ${beats} Schläge · ${formatLoopLength((beats * 60) / s.bpm)}`;
    }
    return s.click
      ? 'Die Länge rastet auf die Schläge des Klicks ein.'
      : 'Ohne Klick ergeben sich Länge und Tempo aus der ersten Aufnahme.';
  }
  const seconds = formatLoopLength(v.length / v.sampleRate);
  if (!v.tempo) return `${seconds} · Tempo wird erkannt …`;
  const bars = v.tempo.beats / s.beatsPerBar;
  const barPart = Number.isInteger(bars) ? `${barsText(bars)} · ` : '';
  return `${barPart}${v.tempo.beats} Schläge · ${seconds}`;
}

// The "Loopstation" tab: record a loop (free length or a fixed number of
// bars), let its last note ring into the next pass, layer overdubs on top,
// change the tempo afterwards, save and export. The audio engine lives in
// hooks/loopEngine; this component only renders its state.
export function Loopstation() {
  const ls = useLoopStation();
  const { view: v, engine } = ls;
  const s = v.settings;
  const empty = v.status === 'empty';
  const loopReady = v.length > 0 && (v.status === 'playing' || v.status === 'paused');
  const running = v.status === 'countin' || v.status === 'recording' || v.status === 'playing';
  const action = mainAction(v);
  const shownBpm = empty ? s.bpm : (v.pendingBpm ?? v.tempo?.bpm ?? null);
  const tempoEditable = empty || v.canChangeTempo;
  const ringFrac =
    v.ringing && v.length > 0 ? Math.min(0.5, (s.tailSec * v.sampleRate) / v.length) : 0;

  const stepBpm = (direction: 1 | -1) => {
    if (empty) {
      engine.updateSettings({ bpm: s.bpm + direction });
    } else if (v.tempo) {
      const current = v.pendingBpm ?? v.tempo.bpm;
      // Step to the next whole tempo, so 92,4 goes to 93 or 92.
      engine.setLoopBpm(
        direction > 0 ? Math.floor(current + 1e-6) + 1 : Math.ceil(current - 1e-6) - 1,
      );
    }
  };

  const confirmDiscard = () =>
    !v.dirty || window.confirm('Der aktuelle Loop ist nicht gespeichert. Verwerfen?');

  return (
    <section
      className="loopstation"
      data-testid="loopstation"
      data-status={v.status}
      data-overdub={v.overdubbing}
      data-ringing={v.ringing}
    >
      <div className="loopstation__top">
        <div className="loopstation__modes" role="tablist" aria-label="Aufnahme-Modus">
          {(['free', 'fixed'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={s.mode === mode}
              disabled={!empty}
              data-testid={`loop-mode-${mode}`}
              className={`loopstation__mode${s.mode === mode ? ' loopstation__mode--active' : ''}`}
              onClick={() => engine.updateSettings({ mode })}
            >
              {mode === 'free' ? 'Frei' : 'Takte'}
            </button>
          ))}
        </div>
        <MicButton
          status={v.micStatus}
          devices={ls.devices}
          activeDeviceId={v.activeDeviceId}
          onSelect={(id) => void ls.selectMic(id)}
          onRetrigger={() => void ls.selectMic(v.activeDeviceId ?? undefined)}
        />
      </div>

      {v.micError && (
        <p className="loopstation__notice" role="alert">
          Mikrofon: {v.micError}
        </p>
      )}

      <LoopBar
        read={engine.getPosition}
        beats={v.length > 0 ? (v.tempo?.beats ?? 0) : 0}
        beatsPerBar={s.beatsPerBar}
        tone={barTone(v)}
        open={v.status === 'recording' && v.length === 0}
        ringFrac={ringFrac}
      />

      <div className="loopstation__main-row">
        <button
          type="button"
          className={`loopstation__main loopstation__main--${action.tone}`}
          data-testid="loop-main"
          disabled={action.disabled || v.calibrating}
          onClick={() => void engine.press()}
        >
          <span className="loopstation__main-icon" aria-hidden="true">
            {action.icon}
          </span>
          <span className="loopstation__main-label">{action.label}</span>
        </button>
        <p className="loopstation__hint">{action.hint}</p>
      </div>

      <div className="loopstation__transport">
        <button
          type="button"
          className="loopstation__btn"
          data-testid="loop-play"
          disabled={!running && !loopReady}
          aria-label={running ? 'Stopp' : 'Abspielen'}
          onClick={engine.togglePlay}
        >
          {running ? '■ Stopp' : '▶ Abspielen'}
        </button>
        <button
          type="button"
          className="loopstation__btn"
          data-testid="loop-undo"
          disabled={v.layers.length === 0}
          onClick={engine.undo}
        >
          ↶ Rückgängig
        </button>
        <button
          type="button"
          className="loopstation__btn"
          data-testid="loop-reset"
          disabled={empty}
          onClick={() => confirmDiscard() && engine.reset()}
        >
          Neu
        </button>
      </div>

      {v.notice && (
        <p className="loopstation__notice" role="status" data-testid="loop-notice">
          {v.notice}
        </p>
      )}

      <div className="loopstation__tempo">
        <button
          type="button"
          className="loopstation__step"
          aria-label="Langsamer"
          data-testid="loop-bpm-down"
          disabled={!tempoEditable || shownBpm === null}
          onClick={() => stepBpm(-1)}
        >
          −
        </button>
        <div className="loopstation__bpm" data-testid="loop-bpm">
          {shownBpm === null ? '–' : formatBpm(shownBpm)}
          <span className="loopstation__bpm-unit">BPM</span>
        </div>
        <button
          type="button"
          className="loopstation__step"
          aria-label="Schneller"
          data-testid="loop-bpm-up"
          disabled={!tempoEditable || shownBpm === null}
          onClick={() => stepBpm(1)}
        >
          +
        </button>
        {loopReady && v.tempo && (
          <>
            <button
              type="button"
              className="loopstation__small"
              aria-label="Halbes Tempo zählen"
              data-testid="loop-half"
              onClick={() => engine.scaleBeats(0.5)}
            >
              ½×
            </button>
            <button
              type="button"
              className="loopstation__small"
              aria-label="Doppeltes Tempo zählen"
              data-testid="loop-double"
              onClick={() => engine.scaleBeats(2)}
            >
              2×
            </button>
          </>
        )}
        <button
          type="button"
          className={`loopstation__small${s.click ? ' loopstation__small--on' : ''}`}
          aria-pressed={s.click}
          data-testid="loop-click"
          onClick={() => engine.updateSettings({ click: !s.click })}
        >
          Klick
        </button>
      </div>
      <p className="loopstation__info" data-testid="loop-info">
        {tempoInfo(v)}
        {v.pendingBpm !== null && ' · Tempo wird angepasst …'}
      </p>

      {empty && s.mode === 'fixed' && (
        <div className="loopstation__chips" role="group" aria-label="Loop-Länge">
          {BAR_OPTIONS.map((bars) => (
            <button
              key={bars}
              type="button"
              aria-pressed={s.bars === bars}
              data-testid={`loop-bars-${bars}`}
              className={`loopstation__chip${s.bars === bars ? ' loopstation__chip--active' : ''}`}
              onClick={() => engine.updateSettings({ bars })}
            >
              {barsText(bars)}
            </button>
          ))}
        </div>
      )}

      <LiveWaveform active={v.micStatus === 'listening'} read={engine.readInputWave} />

      <LoopLayers
        layers={v.layers}
        onMute={engine.toggleMute}
        onRemove={engine.removeLayer}
        onExport={ls.exportLayer}
      />

      {loopReady && (
        <button
          type="button"
          className="loopstation__export"
          data-testid="loop-export-mix"
          onClick={ls.exportMix}
        >
          ↓ Mix als WAV
        </button>
      )}

      <p className="loopstation__help">
        Tipp: Mit Kopfhörern nimmt das Mikrofon beim Overdub den Loop nicht noch einmal auf.
      </p>

      <details className="loopstation__settings" data-testid="loop-settings">
        <summary className="loopstation__settings-summary">Einstellungen</summary>

        <div className="loopstation__field">
          <span className="loopstation__label">Taktart</span>
          <div className="loopstation__chips" role="group" aria-label="Taktart">
            {METER_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={s.beatsPerBar === n}
                className={`loopstation__chip${s.beatsPerBar === n ? ' loopstation__chip--active' : ''}`}
                onClick={() => engine.updateSettings({ beatsPerBar: n })}
              >
                {METER_LABELS[n]}
              </button>
            ))}
          </div>
        </div>

        <div className="loopstation__field">
          <span className="loopstation__label">Ausklang ins nächste Mal</span>
          <div className="loopstation__chips" role="group" aria-label="Ausklang">
            {TAIL_OPTIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                aria-pressed={s.tailSec === sec}
                data-testid={`loop-tail-${sec}`}
                className={`loopstation__chip${s.tailSec === sec ? ' loopstation__chip--active' : ''}`}
                onClick={() => engine.updateSettings({ tailSec: sec })}
              >
                {sec === 0 ? 'Aus' : `${sec} s`}
              </button>
            ))}
          </div>
          <p className="loopstation__help">
            Nach dem Ende nimmt die Loopstation so lange weiter auf und legt den ausklingenden Ton
            auf den Anfang des Loops. „Aus“ schneidet genau am Ende.
          </p>
        </div>

        <div className="loopstation__field">
          <label className="loopstation__label" htmlFor="loop-latency">
            Latenz-Ausgleich: {s.latencyMs} ms
          </label>
          <input
            id="loop-latency"
            type="range"
            min={-200}
            max={400}
            step={5}
            value={s.latencyMs}
            data-testid="loop-latency"
            onChange={(e) => engine.updateSettings({ latencyMs: Number(e.target.value) })}
          />
          <button
            type="button"
            className="loopstation__btn"
            data-testid="loop-calibrate"
            disabled={v.calibrating || !(empty || v.status === 'paused')}
            onClick={() => void engine.calibrate()}
          >
            {v.calibrating ? 'Misst …' : 'Latenz messen'}
          </button>
          <p className="loopstation__help">
            Liegen Overdubs hinter dem Loop, den Wert erhöhen. Zum Messen: Kopfhörer ab,
            Lautsprecher an und drei Sekunden leise sein.
          </p>
        </div>
      </details>

      <SavedLoops
        saved={ls.saved}
        canSave={loopReady && !v.ringing && !v.overdubbing}
        error={ls.storageError}
        onSave={(name) => void ls.save(name)}
        onLoad={(id) => confirmDiscard() && void ls.load(id)}
        onDelete={(id) => {
          const loop = ls.saved.find((l) => l.id === id);
          if (window.confirm(`„${loop?.name ?? 'Loop'}“ löschen?`)) void ls.remove(id);
        }}
      />
    </section>
  );
}
