// Pure logic for the Loopstation: where captured audio lands in the loop, how
// the end of a take rings over into the next pass, mixing, tempo and clicks.
//
// Time model. Everything is counted in sample frames of the AudioContext.
// "Player time" is when a sound was actually played (for captured audio: the
// frame it reached the mic minus the input latency; for playback: the frame it
// leaves the speaker). A running loop has an `anchorFrame`: loop position 0 is
// heard at anchorFrame + k·length for every pass k. A captured sample played at
// player frame f therefore belongs at loop position mod(f − anchorFrame, length)
// — which is what makes overdubs line up and lets a ringing note that crosses
// the loop end wrap around onto the loop start.
//
// Framework-free and side-effect-free; see loop.test.ts.

export function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/** The player-time window a capture keeps, with its fades. */
export type CaptureWindow = {
  /** Player frame where the take starts (the press, or the first downbeat). */
  startFrame: number;
  /** Player frame where the take was ended; null while it is still running. */
  endFrame: number | null;
  /** How long the take keeps capturing after its end ("Ausklang"). */
  tailFrames: number;
  /** Audio kept from before startFrame (a pickup / "Auftakt"). */
  preRollFrames: number;
  /** Short linear fade-in at the very beginning of the kept audio. */
  fadeInFrames: number;
};

// The tail holds full level for the first part, then fades out with a raised
// cosine, so a note that is still ringing keeps most of its natural decay.
const TAIL_HOLD = 0.6;

/** Gain (0..1) a capture applies to the sample played at player frame `f`. */
export function captureGain(f: number, w: CaptureWindow): number {
  const first = w.startFrame - w.preRollFrames;
  if (f < first) return 0;
  let g = 1;
  if (w.fadeInFrames > 0 && f < first + w.fadeInFrames) g = (f - first) / w.fadeInFrames;
  if (w.endFrame === null || f < w.endFrame) return g;
  const t = f - w.endFrame;
  if (t >= w.tailFrames) return 0;
  const hold = w.tailFrames * TAIL_HOLD;
  if (t < hold) return g;
  const x = (t - hold) / (w.tailFrames - hold);
  return g * 0.5 * (1 + Math.cos(Math.PI * x));
}

/** True once a capture has seen every frame it will ever keep. */
export function captureDone(lastFrame: number, w: CaptureWindow): boolean {
  return w.endFrame !== null && lastFrame >= w.endFrame + w.tailFrames;
}

/**
 * Adds a captured chunk into a loop-length buffer. `chunkFrame` is the player
 * frame of chunk[0]. Each sample is weighted by the capture window and summed
 * at its loop position, wrapping around the loop end — so a take that runs
 * past the end (or an overdub over several passes) folds onto the loop.
 */
export function foldChunk(
  target: Float32Array,
  chunk: ArrayLike<number>,
  chunkFrame: number,
  anchorFrame: number,
  w: CaptureWindow,
): void {
  const length = target.length;
  if (length === 0) return;
  let pos = mod(chunkFrame - anchorFrame, length);
  for (let i = 0; i < chunk.length; i++) {
    const g = captureGain(chunkFrame + i, w);
    if (g > 0) target[pos] += chunk[i] * g;
    pos++;
    if (pos === length) pos = 0;
  }
}

/** Sum of the given layers (same length), skipping muted ones. */
export function mixLayers(
  layers: readonly { samples: Float32Array; muted?: boolean }[],
  length: number,
): Float32Array {
  const out = new Float32Array(length);
  for (const layer of layers) {
    if (layer.muted) continue;
    const n = Math.min(length, layer.samples.length);
    for (let i = 0; i < n; i++) out[i] += layer.samples[i];
  }
  return out;
}

export function peakOf(samples: ArrayLike<number>): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  return peak;
}

/** Frames of a loop of `beats` beats at `bpm`. */
export function loopFrames(bpm: number, beats: number, sampleRate: number): number {
  return Math.round((beats * 60 * sampleRate) / bpm);
}

export type LoopTempo = { bpm: number; beats: number };

/**
 * The tempo of a recorded loop. A loop always holds a whole number of beats,
 * so the tempo follows from its length once the beat count is known:
 *
 * - With a `priorBpm` (a detected tempo, or the tempo the player set and played
 *   to), the beat count is the one closest to that tempo — preferring whole
 *   bars when that changes the tempo by less than 8 %. The result is the
 *   adapted tempo the player actually played.
 * - Without one, assume 1, 2, 4, 8 or 16 bars, whichever lands closest to
 *   100 BPM inside 70–140.
 */
export function tempoForLoop(
  loopSec: number,
  beatsPerBar: number,
  priorBpm: number | null,
): LoopTempo {
  if (loopSec <= 0) return { bpm: 0, beats: beatsPerBar };
  if (priorBpm !== null && priorBpm > 0) {
    const raw = (loopSec * priorBpm) / 60;
    let beats = Math.max(1, Math.round(raw));
    const barBeats = Math.max(beatsPerBar, Math.round(raw / beatsPerBar) * beatsPerBar);
    if (Math.abs(barBeats - raw) / raw < 0.08) beats = barBeats;
    return { bpm: (60 * beats) / loopSec, beats };
  }
  let best: LoopTempo = { bpm: (60 * beatsPerBar) / loopSec, beats: beatsPerBar };
  let bestScore = Infinity;
  for (const bars of [1, 2, 4, 8, 16]) {
    const beats = bars * beatsPerBar;
    const bpm = (60 * beats) / loopSec;
    const distance = Math.abs(Math.log2(bpm / 100));
    const score = bpm >= 70 && bpm < 140 ? distance : 10 + distance;
    if (score < bestScore) {
      bestScore = score;
      best = { bpm, beats };
    }
  }
  return best;
}

/** Halve or double the counted beats (same audio, different pulse). */
export function rescaleBeats(tempo: LoopTempo, factor: 0.5 | 2, loopSec: number): LoopTempo {
  const beats = Math.max(1, Math.round(tempo.beats * factor));
  return { bpm: (60 * beats) / loopSec, beats };
}

const CLICK_SEC = 0.035;

/** One metronome click: a short decaying sine burst (accent = higher, louder). */
export function renderClick(sampleRate: number, accent: boolean): Float32Array {
  const n = Math.round(CLICK_SEC * sampleRate);
  const out = new Float32Array(n);
  const freq = accent ? 1500 : 1000;
  const amp = accent ? 0.7 : 0.45;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    out[i] = Math.sin(2 * Math.PI * freq * t) * amp * Math.exp(-t * 90);
  }
  return out;
}

/** A loop-length click track: `beats` evenly spaced clicks, accent on each bar. */
export function renderClickTrack(
  length: number,
  beats: number,
  beatsPerBar: number,
  sampleRate: number,
): Float32Array {
  const out = new Float32Array(length);
  if (beats <= 0 || length === 0) return out;
  const accent = renderClick(sampleRate, true);
  const plain = renderClick(sampleRate, false);
  for (let b = 0; b < beats; b++) {
    const at = Math.round((b * length) / beats);
    const click = b % beatsPerBar === 0 ? accent : plain;
    for (let i = 0; i < click.length && at + i < length; i++) out[at + i] += click[i];
  }
  return out;
}

/** Linear resampling, used when a saved loop was recorded at another rate. */
export function resample(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate || input.length === 0) return input;
  const outLength = Math.max(1, Math.round((input.length * toRate) / fromRate));
  const out = new Float32Array(outLength);
  const step = fromRate / toRate;
  for (let i = 0; i < outLength; i++) {
    const x = i * step;
    const i0 = Math.floor(x);
    const frac = x - i0;
    const a = input[i0 % input.length];
    const b = input[(i0 + 1) % input.length];
    out[i] = a + (b - a) * frac;
  }
  return out;
}

/**
 * Round-trip latency from a calibration take: clicks were played at
 * `clickFrames` (as frames of `recording`) and picked up by the mic. A click
 * arrives at the first sample within `maxDelay` frames that rises clearly above
 * the noise floor measured before the first click. Returns the mean delay of
 * the arrivals that agree with the median (within `tolerance` frames), or null
 * when fewer than half of the clicks were heard consistently.
 */
export function measureRoundTrip(
  recording: Float32Array,
  clickFrames: readonly number[],
  maxDelay: number,
  tolerance: number,
): number | null {
  if (clickFrames.length === 0) return null;
  const quietEnd = Math.max(0, Math.min(recording.length, clickFrames[0]));
  const threshold = Math.max(0.02, 3 * peakOf(recording.subarray(0, quietEnd)));
  const delays: number[] = [];
  for (const click of clickFrames) {
    const to = Math.min(recording.length, click + maxDelay);
    for (let j = Math.max(0, click); j < to; j++) {
      if (Math.abs(recording[j]) > threshold) {
        delays.push(j - click);
        break;
      }
    }
  }
  const needed = Math.ceil(clickFrames.length / 2);
  if (delays.length < needed) return null;
  const median = [...delays].sort((a, b) => a - b)[Math.floor(delays.length / 2)];
  const agreeing = delays.filter((d) => Math.abs(d - median) <= tolerance);
  if (agreeing.length < needed) return null;
  return Math.round(agreeing.reduce((sum, d) => sum + d, 0) / agreeing.length);
}

export type LoopMode = 'free' | 'fixed';

/** The Loopstation's persisted settings. */
export type LoopSettings = {
  /** 'free': the first take sets the length; 'fixed': exactly `bars` bars. */
  mode: LoopMode;
  /** Preset tempo: the fixed-mode tempo and the click tempo of a free take. */
  bpm: number;
  beatsPerBar: number;
  /** Fixed-mode loop length in bars. */
  bars: number;
  click: boolean;
  /** Ausklang: how long a take keeps capturing after its end (0 = cut hard). */
  tailSec: number;
  /** Extra latency compensation on top of what the browser reports. */
  latencyMs: number;
};

export const BAR_OPTIONS = [1, 2, 4, 8, 16] as const;
export const METER_OPTIONS = [2, 3, 4, 6] as const;
export const TAIL_OPTIONS = [0, 1, 2, 4] as const;

export const DEFAULT_LOOP_SETTINGS: LoopSettings = {
  mode: 'free',
  bpm: 100,
  beatsPerBar: 4,
  bars: 4,
  click: false,
  tailSec: 2,
  latencyMs: 0,
};

/** Settings from untrusted storage: unknown or out-of-range values fall back. */
export function normalizeLoopSettings(value: unknown): LoopSettings {
  const v = (value !== null && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const d = DEFAULT_LOOP_SETTINGS;
  const num = (x: unknown, lo: number, hi: number, fallback: number) =>
    typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : fallback;
  const oneOf = (x: unknown, options: readonly number[], fallback: number) =>
    typeof x === 'number' && options.includes(x) ? x : fallback;
  return {
    mode: v.mode === 'fixed' ? 'fixed' : 'free',
    bpm: Math.round(num(v.bpm, 40, 240, d.bpm)),
    beatsPerBar: oneOf(v.beatsPerBar, METER_OPTIONS, d.beatsPerBar),
    bars: oneOf(v.bars, BAR_OPTIONS, d.bars),
    click: typeof v.click === 'boolean' ? v.click : d.click,
    tailSec: oneOf(v.tailSec, TAIL_OPTIONS, d.tailSec),
    latencyMs: Math.round(num(v.latencyMs, -200, 400, d.latencyMs)),
  };
}

/** '100' / '92,4' — a tempo as shown in the UI (one decimal at most). */
export function formatBpm(bpm: number): string {
  const tenths = Math.round(bpm * 10);
  return tenths % 10 === 0 ? String(tenths / 10) : (tenths / 10).toFixed(1).replace('.', ',');
}

/** '9,6 s' / '1:04,0' — loop lengths as shown in the UI. */
export function formatLoopLength(sec: number): string {
  const tenths = Math.round(sec * 10);
  const s = Math.floor(tenths / 10);
  const frac = tenths % 10;
  if (s < 60) return `${s},${frac} s`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')},${frac}`;
}
