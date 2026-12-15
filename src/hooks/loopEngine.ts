// The Loopstation's audio engine: a plain class (no React) that owns the
// AudioContext, the mic capture, the playback scheduler and the loop layers.
// useLoopStation wraps it for the UI; the timing and DSP math it relies on is
// pure and tested in lib/loop, lib/timeStretch and lib/onset.
//
// Time base: sample frames of the AudioContext. "Now" is the current context
// frame. A sample scheduled at frame s is heard at s + out (output latency); a
// sound played at frame p reaches the capture worklet at p + in (input latency
// plus the user's fine-tune). Loop position 0 is heard at `anchor`, so a
// captured sample lands at mod(frame − in − anchor, length) — see lib/loop.
//
// Playback is scheduled a little ahead in short segments: one
// AudioBufferSourceNode per layer and segment, copied from the layer at
// scheduling time. That is what makes overdubs sound-on-sound (what was
// recorded on one pass is heard on the next), and every layer plays through
// its own GainNode, so muting is instant.

import {
  captureDone,
  foldChunk,
  loopFrames,
  measureRoundTrip,
  mixLayers,
  mod,
  normalizeLoopSettings,
  peakOf,
  renderClick,
  renderClickTrack,
  rescaleBeats,
  resample,
  tempoForLoop,
  type CaptureWindow,
  type LoopMode,
  type LoopSettings,
  type LoopTempo,
} from '../lib/loop';
import type { SavedLoop } from '../lib/loopStorage';
import { estimateBpm } from '../lib/onset';
import { stretchLoops } from '../lib/timeStretch';
import { createCaptureNode, type CaptureChunk } from './loopCapture';

type LoopStatus = 'empty' | 'countin' | 'recording' | 'playing' | 'paused';
type MicStatus = 'idle' | 'starting' | 'listening' | 'error';

export type LayerView = {
  id: string;
  name: string;
  muted: boolean;
  samples: Float32Array;
  /** Bumped whenever the audio changed, to redraw its waveform. */
  version: number;
  /** A capture is still writing into this layer. */
  recording: boolean;
};

export type LoopView = {
  status: LoopStatus;
  /** An overdub is open: pressed, not yet ended. */
  overdubbing: boolean;
  /** A take or overdub has ended and is still capturing its Ausklang. */
  ringing: boolean;
  layers: LayerView[];
  /** Loop length in frames; 0 while empty or while a free take is open. */
  length: number;
  sampleRate: number;
  tempo: LoopTempo | null;
  /** A tempo asked for with −/+ that is not applied yet. */
  pendingBpm: number | null;
  /** Tempo changes need a quiet loop: no take, overdub or Ausklang running. */
  canChangeTempo: boolean;
  settings: LoopSettings;
  micStatus: MicStatus;
  micError: string | null;
  activeDeviceId: string | null;
  calibrating: boolean;
  /** The latest message for the player ("Zu kurz", "Kein Klick gehört", …). */
  notice: string | null;
  /** Changed since it was last saved or loaded. */
  dirty: boolean;
};

export type LoopPosition = {
  status: LoopStatus;
  /** Frames into the loop; for an open free take, frames since its start. */
  pos: number;
  length: number;
  sampleRate: number;
  /** The count-in beat being heard (1…beatsPerBar), 0 outside the count-in. */
  countIn: number;
  /** Frames of Ausklang still to capture (0 if none). */
  tail: number;
  /** Peak of the master output right now. */
  outLevel: number;
};

type Layer = {
  id: string;
  name: string;
  muted: boolean;
  samples: Float32Array;
  gain: GainNode | null;
  version: number;
};

/** A take or overdub writing into a layer. */
type Capture = { layer: Layer; anchor: number; window: CaptureWindow; overdub: boolean };

/** A free take before its end is set: the loop length is still unknown. */
type OpenTake = { start: number; click: boolean; chunks: CaptureChunk[] };

/** Clicks that are not part of the loop: the count-in and a free take's click. */
type BeatClock = {
  next: number;
  step: number;
  index: number;
  countIn: number;
  beatsPerBar: number;
  until: number | null;
};

type Mic = {
  stream: MediaStream;
  source: MediaStreamAudioSourceNode;
  node: AudioWorkletNode;
  sink: GainNode;
  analyser: AnalyserNode;
};

type Calibration = { chunks: CaptureChunk[]; until: number; done: () => void };

const SEGMENT_SEC = 0.5;
const LOOKAHEAD_SEC = 0.3;
const TICK_MS = 25;
const LEAD_SEC = 0.05;
const MIN_TAKE_SEC = 0.5;
const MAX_TAKE_SEC = 120;
const FADE_IN_SEC = 0.004;
/** Keep attacks played just before a press. */
const PRE_ROLL_SEC = 0.03;
/** Keep a pickup played just before a counted downbeat. */
const PRE_ROLL_COUNTED_SEC = 0.12;
const TEMPO_CONFIDENCE = 0.15;
const STRETCH_DELAY_MS = 450;
const SILENT = 1e-4;
/** How much mic history is kept for pre-rolls. */
const RECENT_SEC = 0.5;
const DECLICK_SEC = 0.005;

const CAL_CLICKS = 6;
const CAL_LEAD_SEC = 0.4;
const CAL_STEP_SEC = 0.4;
const CAL_MAX_DELAY_SEC = 0.6;
const CAL_TOLERANCE_SEC = 0.004;

function stopTracks(stream: MediaStream) {
  stream.getTracks().forEach((t) => t.stop());
}

function stopSource(src: AudioBufferSourceNode) {
  try {
    src.stop();
  } catch {
    // never started
  }
  src.disconnect();
}

export class LoopEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private clickGain: GainNode | null = null;
  private meter: AnalyserNode | null = null;
  private meterBuf = new Float32Array(1024);
  private waveBuf = new Float32Array(1024);
  private clickBufs: { accent: AudioBuffer; plain: AudioBuffer } | null = null;

  private mic: Mic | null = null;
  private micStart: Promise<void> | null = null;
  private micGen = 0;
  private inLatency = 0;
  private micStatus: MicStatus = 'idle';
  private micError: string | null = null;
  private activeDeviceId: string | null = null;

  private settings: LoopSettings;
  private readonly persist: (settings: LoopSettings) => void;
  private layers: Layer[] = [];
  private layerNumber = 0;
  private captures: Capture[] = [];
  private take: OpenTake | null = null;
  private takeMode: LoopMode | null = null;
  private status: LoopStatus = 'empty';
  /** Sample rate the layers are stored at. */
  private rate = 0;
  private length = 0;
  private anchor = 0;
  private out = 0;
  private tempo: LoopTempo | null = null;
  private beatsPerBar: number;
  private clickTrack: Float32Array | null = null;
  private beatClock: BeatClock | null = null;
  private countInStep = 0;

  private playing = false;
  /** First pass whose layers are heard (1 while a counted take records pass 0). */
  private layersFrom = 0;
  private nextPass = 0;
  private nextSegment = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private beatSources = new Map<AudioBufferSourceNode, number>();
  private timer: ReturnType<typeof setInterval> | null = null;

  /** Unstretched audio that tempo changes start from, so they never stack up. */
  private tempoSource: {
    length: number;
    tempo: LoopTempo;
    samples: Map<string, Float32Array>;
  } | null = null;
  private pendingBpm: number | null = null;
  private stretchTimer: ReturnType<typeof setTimeout> | null = null;

  /** The last moments of mic audio (player frames), for pre-rolls. */
  private recent: CaptureChunk[] = [];
  private calibration: Calibration | null = null;
  private notice: string | null = null;
  private dirty = false;

  private view: LoopView;
  private listeners = new Set<() => void>();

  constructor(settings: LoopSettings, persist: (settings: LoopSettings) => void) {
    this.settings = settings;
    this.persist = persist;
    this.beatsPerBar = settings.beatsPerBar;
    this.view = this.buildView();
  }

  // ── Subscription (useSyncExternalStore) ──────────────────────────────────
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getView = (): LoopView => this.view;

  private emit() {
    this.view = this.buildView();
    this.listeners.forEach((l) => l());
  }

  private buildView(): LoopView {
    const recording = new Set(this.captures.map((c) => c.layer.id));
    if (this.take && this.layers[0]) recording.add(this.layers[0].id);
    return {
      status: this.status,
      overdubbing: this.captures.some((c) => c.overdub && c.window.endFrame === null),
      ringing: this.ctx !== null && this.isRinging(this.now()),
      layers: this.layers.map((l) => ({
        id: l.id,
        name: l.name,
        muted: l.muted,
        samples: l.samples,
        version: l.version,
        recording: recording.has(l.id),
      })),
      length: this.length,
      sampleRate: this.rate || this.ctx?.sampleRate || 48000,
      tempo: this.tempo,
      pendingBpm: this.pendingBpm,
      canChangeTempo: this.canChangeTempo(),
      settings: this.settings,
      micStatus: this.micStatus,
      micError: this.micError,
      activeDeviceId: this.activeDeviceId,
      calibrating: this.calibration !== null,
      notice: this.notice,
      dirty: this.dirty,
    };
  }

  // ── Audio context ────────────────────────────────────────────────────────
  private ensureContext(): AudioContext {
    let ctx = this.ctx;
    if (!ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) throw new Error('Web Audio wird hier nicht unterstützt');
      ctx = new Ctor({ latencyHint: 'interactive' });
      this.ctx = ctx;
      const master = ctx.createGain();
      master.connect(ctx.destination);
      const meter = ctx.createAnalyser();
      meter.fftSize = this.meterBuf.length;
      master.connect(meter);
      const clickGain = ctx.createGain();
      clickGain.gain.value = this.settings.click ? 1 : 0;
      clickGain.connect(master);
      this.master = master;
      this.meter = meter;
      this.clickGain = clickGain;
      this.clickBufs = {
        accent: this.bufferOf(renderClick(ctx.sampleRate, true)),
        plain: this.bufferOf(renderClick(ctx.sampleRate, false)),
      };
      for (const layer of this.layers) layer.gain = null;
      if (this.length > 0 && this.rate !== ctx.sampleRate) this.convertRate(ctx.sampleRate);
      this.rate = ctx.sampleRate;
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    return ctx;
  }

  /** Revive a context the OS suspended (screen lock, call, background tab). */
  resumeAudio = (): void => {
    if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
  };

  private bufferOf(samples: Float32Array): AudioBuffer {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, Math.max(1, samples.length), ctx.sampleRate);
    buffer.getChannelData(0).set(samples);
    return buffer;
  }

  private convertRate(to: number) {
    for (const layer of this.layers) layer.samples = resample(layer.samples, this.rate, to);
    this.length = this.layers[0]?.samples.length ?? 0;
    this.tempoSource = null;
    if (this.tempo && this.length > 0) {
      this.clickTrack = renderClickTrack(this.length, this.tempo.beats, this.beatsPerBar, to);
    }
  }

  private now(): number {
    const ctx = this.ctx!;
    return Math.round(ctx.currentTime * ctx.sampleRate);
  }

  private measureOut(): number {
    const ctx = this.ctx!;
    return Math.round(((ctx.outputLatency || 0) + (ctx.baseLatency || 0)) * ctx.sampleRate);
  }

  private inFrames(): number {
    return Math.round((this.inLatency + this.settings.latencyMs / 1000) * this.ctx!.sampleRate);
  }

  private tailFrames(length: number): number {
    const sr = this.ctx!.sampleRate;
    const tail = Math.min(Math.round(this.settings.tailSec * sr), Math.floor(length / 2));
    // Even "Aus" lets a take ring for a few ms, so the cut does not click.
    return Math.max(Math.round(DECLICK_SEC * sr), tail);
  }

  private gainFor(layer: Layer): GainNode {
    if (!layer.gain) {
      const gain = this.ctx!.createGain();
      gain.gain.value = layer.muted ? 0 : 1;
      gain.connect(this.master!);
      layer.gain = gain;
    }
    return layer.gain;
  }

  // ── Mic ──────────────────────────────────────────────────────────────────
  startMic = (deviceId?: string): Promise<void> => {
    let ctx: AudioContext;
    try {
      ctx = this.ensureContext();
    } catch (err) {
      this.micStatus = 'error';
      this.micError = err instanceof Error ? err.message : 'Web Audio nicht verfügbar';
      this.emit();
      return Promise.resolve();
    }
    const gen = ++this.micGen;
    this.releaseMic();
    this.micStatus = 'starting';
    this.micError = null;
    this.emit();
    const run = this.openMic(ctx, gen, deviceId).finally(() => {
      if (this.micGen === gen) this.micStart = null;
    });
    this.micStart = run;
    return run;
  };

  private async openMic(ctx: AudioContext, gen: number, deviceId?: string): Promise<void> {
    const current = () => gen === this.micGen && this.ctx === ctx;
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        },
      });
      if (!current()) return stopTracks(stream);
      const node = await createCaptureNode(ctx, (chunk) => this.onChunk(chunk));
      if (!current()) return stopTracks(stream);
      const settings = (stream.getAudioTracks()[0]?.getSettings() ?? {}) as MediaTrackSettings & {
        latency?: number;
      };
      const latency = settings.latency;
      this.inLatency = typeof latency === 'number' && latency >= 0 && latency < 1 ? latency : 0;
      this.activeDeviceId = settings.deviceId ?? deviceId ?? null;
      const source = ctx.createMediaStreamSource(stream);
      // The worklet only runs while connected towards the destination; route
      // it through a silent gain so the dry mic is never monitored.
      const sink = ctx.createGain();
      sink.gain.value = 0;
      source.connect(node);
      node.connect(sink).connect(ctx.destination);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = this.waveBuf.length;
      source.connect(analyser);
      this.mic = { stream, source, node, sink, analyser };
      this.micStatus = 'listening';
    } catch (err) {
      // A step after the mic opened failed (say the capture module did not
      // load): close it, or every retry leaves one more stream running.
      if (stream) stopTracks(stream);
      if (!current()) return;
      this.micStatus = 'error';
      this.micError = err instanceof Error ? err.message : 'Mikrofon nicht verfügbar';
    }
    this.emit();
  }

  private releaseMic() {
    const mic = this.mic;
    if (!mic) return;
    mic.node.port.onmessage = null;
    mic.source.disconnect();
    mic.node.disconnect();
    mic.sink.disconnect();
    mic.analyser.disconnect();
    stopTracks(mic.stream);
    this.mic = null;
    this.recent = [];
  }

  private async ensureMic(): Promise<boolean> {
    if (!this.mic) await (this.micStart ?? this.startMic(this.activeDeviceId ?? undefined));
    return this.mic !== null;
  }

  /** The latest mic waveform and its peak, for the live input display. */
  readInputWave = (): { wave: Float32Array; peak: number } | null => {
    const analyser = this.mic?.analyser;
    if (!analyser) return null;
    analyser.getFloatTimeDomainData(this.waveBuf);
    return { wave: this.waveBuf, peak: peakOf(this.waveBuf) };
  };

  getPosition = (): LoopPosition => {
    const ctx = this.ctx;
    const position: LoopPosition = {
      status: this.status,
      pos: 0,
      length: this.length,
      sampleRate: ctx?.sampleRate ?? 48000,
      countIn: 0,
      tail: 0,
      outLevel: 0,
    };
    if (!ctx) return position;
    const now = this.now();
    if (this.status === 'countin' && this.countInStep > 0) {
      const left = Math.ceil((this.anchor - now) / this.countInStep);
      position.countIn = Math.min(this.beatsPerBar, Math.max(1, this.beatsPerBar - left + 1));
    } else if (this.take) {
      position.pos = Math.max(0, now - this.take.start);
    } else if (this.length > 0 && (this.playing || this.status === 'recording')) {
      position.pos = mod(now - this.anchor, this.length);
    }
    for (const c of this.captures) {
      const end = c.window.endFrame;
      if (end !== null && now >= end) {
        position.tail = Math.max(position.tail, end + c.window.tailFrames - now);
      }
    }
    if (this.meter) {
      this.meter.getFloatTimeDomainData(this.meterBuf);
      position.outLevel = peakOf(this.meterBuf);
    }
    return position;
  };

  // ── The big button ───────────────────────────────────────────────────────
  /** Record → close the loop → overdub on/off → … (and play when paused). */
  press = async (): Promise<void> => {
    if (this.calibration) return;
    try {
      this.ensureContext();
    } catch {
      return;
    }
    this.notice = null;
    switch (this.status) {
      case 'empty':
        return this.startTake();
      case 'countin':
        return this.reset();
      case 'recording':
        // A counted (fixed) take ends by itself; a free take ends on the press.
        if (this.take) this.closeTake();
        return;
      case 'playing':
        return this.toggleOverdub();
      case 'paused':
        return this.play();
    }
  };

  private async startTake(): Promise<void> {
    if (!(await this.ensureMic())) {
      this.notice = 'Ohne Mikrofon kann nichts aufgenommen werden.';
      this.emit();
      return;
    }
    if (this.status !== 'empty') return; // pressed again while the mic started
    const ctx = this.ensureContext();
    const sr = ctx.sampleRate;
    const s = this.settings;
    this.out = this.measureOut();
    this.beatsPerBar = s.beatsPerBar;
    this.takeMode = s.mode;
    this.layerNumber = 0;
    const layer = this.newLayer();
    this.layers = [layer];
    const counted = s.mode === 'fixed' || s.click;
    const now = this.now();
    const step = (60 * sr) / s.bpm;
    const countStart = now + this.out + Math.round(LEAD_SEC * sr);
    const start = counted ? Math.round(countStart + s.beatsPerBar * step) : now;
    this.anchor = start;
    this.countInStep = step;
    if (counted) {
      this.beatClock = {
        next: countStart,
        step,
        index: 0,
        countIn: s.beatsPerBar,
        beatsPerBar: s.beatsPerBar,
        until: s.mode === 'fixed' ? start : null,
      };
    }
    if (s.mode === 'fixed') {
      const beats = s.bars * s.beatsPerBar;
      const length = loopFrames(s.bpm, beats, sr);
      layer.samples = new Float32Array(length);
      this.length = length;
      this.tempo = { bpm: (60 * beats * sr) / length, beats };
      this.clickTrack = renderClickTrack(length, beats, s.beatsPerBar, sr);
      this.captures = [
        {
          layer,
          anchor: start,
          overdub: false,
          window: {
            startFrame: start,
            endFrame: start + length,
            tailFrames: this.tailFrames(length),
            preRollFrames: Math.round(PRE_ROLL_COUNTED_SEC * sr),
            fadeInFrames: Math.round(FADE_IN_SEC * sr),
          },
        },
      ];
      // Pass 0 is the take itself: only its click plays, the loop starts at pass 1.
      this.beginPlayback(0, 1);
    } else {
      this.take = { start, click: s.click, chunks: [...this.recent] };
      this.length = 0;
      this.tempo = null;
      this.clickTrack = null;
    }
    this.status = counted ? 'countin' : 'recording';
    this.dirty = true;
    this.startTimer();
    this.emit();
  }

  /** Ends a free take: its length (and maybe its tempo) is now known. */
  private closeTake(): void {
    const take = this.take;
    const ctx = this.ctx;
    if (!take || !ctx) return;
    const sr = ctx.sampleRate;
    const now = this.now();
    let end = now;
    let tempo: LoopTempo | null = null;
    if (take.click) {
      // Played to the click: snap the end to its beat grid (whole bars when close).
      const step = (60 * sr) / this.settings.bpm;
      const { beats } = tempoForLoop((now - take.start) / sr, this.beatsPerBar, this.settings.bpm);
      end = take.start + Math.round(beats * step);
      tempo = { bpm: (60 * beats * sr) / (end - take.start), beats };
    }
    const length = end - take.start;
    if (length < MIN_TAKE_SEC * sr) {
      this.notice = 'Zu kurz: spiel mindestens eine halbe Sekunde.';
      this.emit();
      return;
    }
    const layer = this.layers[0];
    layer.samples = new Float32Array(length);
    const window: CaptureWindow = {
      startFrame: take.start,
      endFrame: end,
      tailFrames: this.tailFrames(length),
      preRollFrames: Math.round(PRE_ROLL_SEC * sr),
      fadeInFrames: Math.round(FADE_IN_SEC * sr),
    };
    for (const chunk of take.chunks) {
      foldChunk(layer.samples, chunk.samples, chunk.frame, take.start, window);
    }
    this.captures = [{ layer, anchor: take.start, window, overdub: false }];
    this.take = null;
    this.length = length;
    this.tempo = tempo;
    this.clickTrack = tempo ? renderClickTrack(length, tempo.beats, this.beatsPerBar, sr) : null;
    if (this.beatClock) {
      // The loop's own click track takes over at the end.
      this.beatClock.until = end;
      this.cancelBeatsFrom(end);
    }
    this.beginPlayback(1, 0);
    if (now >= end) this.status = 'playing';
    if (!tempo) setTimeout(() => this.detectTempo(), 0);
    this.emit();
  }

  /** Tempo of a free take played without click: onset analysis + bar heuristic. */
  private detectTempo(): void {
    const ctx = this.ctx;
    const samples = this.layers[0]?.samples;
    if (this.tempo || !ctx || !samples || this.length === 0) return;
    const sr = ctx.sampleRate;
    const length = this.length;
    // Repeat the loop to at least 8 s so the autocorrelation sees enough beats.
    const reps = Math.max(1, Math.ceil((8 * sr) / length));
    const audio = new Float32Array(length * reps);
    for (let r = 0; r < reps; r++) audio.set(samples.subarray(0, length), r * length);
    const estimate = estimateBpm(audio, sr);
    const prior = estimate && estimate.confidence >= TEMPO_CONFIDENCE ? estimate.bpm : null;
    this.tempo = tempoForLoop(length / sr, this.beatsPerBar, prior);
    this.clickTrack = renderClickTrack(length, this.tempo.beats, this.beatsPerBar, sr);
    this.emit();
  }

  private toggleOverdub(): void {
    const ctx = this.ctx;
    if (!ctx || this.length === 0) return;
    const now = this.now();
    const open = this.captures.find((c) => c.overdub && c.window.endFrame === null);
    if (open) {
      open.window.endFrame = now; // the Ausklang keeps capturing after this
      this.emit();
      return;
    }
    if (!this.mic) {
      this.notice = 'Das Mikrofon ist aus.';
      this.emit();
      return;
    }
    const sr = ctx.sampleRate;
    const layer = this.newLayer();
    layer.samples = new Float32Array(this.length);
    this.layers.push(layer);
    const capture: Capture = {
      layer,
      anchor: this.anchor,
      overdub: true,
      window: {
        startFrame: now,
        endFrame: null,
        tailFrames: this.tailFrames(this.length),
        preRollFrames: Math.round(PRE_ROLL_SEC * sr),
        fadeInFrames: Math.round(FADE_IN_SEC * sr),
      },
    };
    for (const r of this.recent) {
      foldChunk(layer.samples, r.samples, r.frame, capture.anchor, capture.window);
    }
    this.captures.push(capture);
    this.tempoSource = null;
    this.dirty = true;
    this.emit();
  }

  private newLayer(): Layer {
    this.layerNumber++;
    return {
      id: `spur-${Date.now().toString(36)}-${this.layerNumber}`,
      name: `Spur ${this.layerNumber}`,
      muted: false,
      samples: new Float32Array(0),
      gain: null,
      version: 0,
    };
  }

  // ── Capture ──────────────────────────────────────────────────────────────
  private onChunk(chunk: CaptureChunk): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const calibration = this.calibration;
    if (calibration) {
      calibration.chunks.push(chunk);
      if (chunk.frame + chunk.samples.length >= calibration.until) calibration.done();
    }
    const frame = chunk.frame - this.inFrames();
    const last = frame + chunk.samples.length - 1;
    // Audio from just before a press arrives before the press itself, so a
    // short history is kept for the pre-roll of the next take or overdub.
    this.recent.push({ frame, samples: chunk.samples });
    const keepFrom = frame - Math.round(RECENT_SEC * ctx.sampleRate);
    while (
      this.recent.length > 0 &&
      this.recent[0].frame + this.recent[0].samples.length < keepFrom
    ) {
      this.recent.shift();
    }
    let changed = false;
    for (const c of this.captures)
      foldChunk(c.layer.samples, chunk.samples, frame, c.anchor, c.window);
    const finished = this.captures.filter((c) => captureDone(last, c.window));
    if (finished.length > 0) {
      this.captures = this.captures.filter((c) => !finished.includes(c));
      for (const c of finished) c.layer.version++;
      changed = true;
    }
    const take = this.take;
    if (take) {
      if (last >= take.start - Math.round(PRE_ROLL_SEC * ctx.sampleRate)) {
        take.chunks.push({ frame, samples: chunk.samples });
      }
      if (last - take.start >= MAX_TAKE_SEC * ctx.sampleRate) {
        this.closeTake();
        return;
      }
    }
    if (changed) this.emit();
  }

  private isRinging(now: number): boolean {
    return this.captures.some(
      (c) => c.window.endFrame !== null && c.window.tailFrames > 0 && now >= c.window.endFrame,
    );
  }

  // ── Scheduler ────────────────────────────────────────────────────────────
  private startTimer() {
    if (this.timer === null) this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  private stopTimer() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  private tick(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = this.now();
    let changed = this.isRinging(now) !== this.view.ringing;
    if (this.status === 'countin' && now >= this.anchor) {
      this.status = 'recording';
      changed = true;
    }
    if (
      this.status === 'recording' &&
      !this.take &&
      this.length > 0 &&
      now >= this.anchor + this.length
    ) {
      this.status = 'playing';
      changed = true;
    }
    this.schedule(now);
    if (changed) this.emit();
  }

  private beginPlayback(pass: number, layersFrom: number) {
    this.playing = true;
    this.nextPass = pass;
    this.nextSegment = 0;
    this.layersFrom = layersFrom;
  }

  private schedule(now: number): void {
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const horizon = now + this.out + Math.round(LOOKAHEAD_SEC * sr);
    const clock = this.beatClock;
    if (clock) {
      while (clock.next < horizon) {
        const heard = Math.round(clock.next);
        if (clock.until !== null && heard >= clock.until) {
          this.beatClock = null;
          break;
        }
        const countIn = clock.index < clock.countIn;
        this.playClick(heard, clock.index % clock.beatsPerBar === 0, countIn);
        clock.index++;
        clock.next += clock.step;
      }
    }
    if (!this.playing || this.length === 0) return;
    const segment = Math.round(SEGMENT_SEC * sr);
    for (;;) {
      const pos = this.nextSegment * segment;
      const heard = this.anchor + this.nextPass * this.length + pos;
      if (heard >= horizon) break;
      const len = Math.min(segment, this.length - pos);
      this.scheduleSegment(heard, pos, len, this.nextPass >= this.layersFrom);
      this.nextSegment++;
      if (this.nextSegment * segment >= this.length) {
        this.nextSegment = 0;
        this.nextPass++;
      }
    }
  }

  private scheduleSegment(heard: number, pos: number, len: number, withLayers: boolean): void {
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    let when = (heard - this.out) / sr;
    let offset = 0;
    if (when < ctx.currentTime) {
      // Late (a loop closed just now, a tempo change): start partway in.
      offset = ctx.currentTime - when;
      when = ctx.currentTime;
      if (offset >= len / sr) return;
    }
    if (withLayers) {
      for (const layer of this.layers) {
        if (layer.samples.length !== this.length) continue;
        this.playSlice(layer.samples.subarray(pos, pos + len), this.gainFor(layer), when, offset);
      }
    }
    if (this.clickTrack) {
      this.playSlice(this.clickTrack.subarray(pos, pos + len), this.clickGain!, when, offset);
    }
  }

  private playSlice(slice: Float32Array, dest: AudioNode, when: number, offset: number) {
    if (peakOf(slice) < SILENT) return;
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.bufferOf(slice);
    src.connect(dest);
    src.start(when, offset);
    this.sources.add(src);
    src.onended = () => {
      this.sources.delete(src);
      src.disconnect();
    };
  }

  private playClick(heard: number, accent: boolean, countIn: boolean) {
    const ctx = this.ctx!;
    const at = (heard - this.out) / ctx.sampleRate;
    if (at < ctx.currentTime) return; // too late: skip rather than click off the beat
    const src = ctx.createBufferSource();
    src.buffer = accent ? this.clickBufs!.accent : this.clickBufs!.plain;
    // The count-in is always heard; the click after it follows the Klick switch.
    src.connect(countIn ? this.master! : this.clickGain!);
    src.start(at);
    this.beatSources.set(src, heard);
    src.onended = () => {
      this.beatSources.delete(src);
      src.disconnect();
    };
  }

  private stopSources() {
    this.sources.forEach(stopSource);
    this.sources.clear();
  }

  private cancelBeatsFrom(heard: number) {
    for (const [src, at] of this.beatSources) {
      if (at >= heard) {
        stopSource(src);
        this.beatSources.delete(src);
      }
    }
  }

  // ── Transport ────────────────────────────────────────────────────────────
  play = (): void => {
    if (this.status !== 'paused' || this.length === 0) return;
    const ctx = this.ensureContext();
    this.out = this.measureOut();
    this.anchor = this.now() + this.out + Math.round(LEAD_SEC * ctx.sampleRate);
    this.beginPlayback(0, 0);
    this.status = 'playing';
    this.startTimer();
    this.emit();
  };

  /** Stops playback. An unfinished take is dropped; overdubs end right here. */
  stop = (): void => {
    if (!this.ctx) return;
    const unfinishedTake =
      this.status === 'countin' ||
      this.take !== null ||
      (this.status === 'recording' && this.takeMode === 'fixed');
    if (unfinishedTake) return this.reset();
    if (!this.playing) return;
    const now = this.now();
    for (const c of this.captures) {
      const end = c.window.endFrame;
      c.window.endFrame = end === null ? now : Math.min(end, now);
      c.window.tailFrames =
        end === null ? 0 : Math.max(0, Math.min(c.window.tailFrames, now - end));
    }
    this.playing = false;
    this.beatClock = null;
    this.stopSources();
    this.cancelBeatsFrom(-Infinity);
    this.stopTimer();
    this.status = 'paused';
    this.emit();
  };

  togglePlay = (): void => {
    if (this.status === 'paused') this.play();
    else this.stop();
  };

  /** Throws the whole loop away (settings stay). */
  reset = (): void => {
    this.stopSources();
    this.cancelBeatsFrom(-Infinity);
    this.clearStretch();
    for (const layer of this.layers) layer.gain?.disconnect();
    this.layers = [];
    this.captures = [];
    this.take = null;
    this.takeMode = null;
    this.beatClock = null;
    this.length = 0;
    this.tempo = null;
    this.clickTrack = null;
    this.playing = false;
    this.tempoSource = null;
    this.status = 'empty';
    this.dirty = false;
    this.stopTimer();
    this.emit();
  };

  /** Removes the newest layer (the first one takes the whole loop with it). */
  undo = (): void => {
    const last = this.layers[this.layers.length - 1];
    if (last) this.removeLayer(last.id);
  };

  removeLayer = (id: string): void => {
    const layer = this.layers.find((l) => l.id === id);
    if (!layer) return;
    if (this.layers.length === 1) return this.reset();
    this.layers = this.layers.filter((l) => l !== layer);
    this.captures = this.captures.filter((c) => c.layer !== layer);
    layer.gain?.disconnect();
    this.tempoSource?.samples.delete(id);
    this.dirty = true;
    this.emit();
  };

  toggleMute = (id: string): void => {
    const layer = this.layers.find((l) => l.id === id);
    if (!layer) return;
    layer.muted = !layer.muted;
    if (layer.gain && this.ctx) {
      layer.gain.gain.setTargetAtTime(layer.muted ? 0 : 1, this.ctx.currentTime, 0.01);
    }
    this.dirty = true;
    this.emit();
  };

  updateSettings = (patch: Partial<LoopSettings>): void => {
    this.settings = normalizeLoopSettings({ ...this.settings, ...patch });
    if (this.clickGain && this.ctx) {
      this.clickGain.gain.setTargetAtTime(this.settings.click ? 1 : 0, this.ctx.currentTime, 0.01);
    }
    if (this.status === 'empty') {
      this.beatsPerBar = this.settings.beatsPerBar;
    } else if (patch.beatsPerBar !== undefined && this.tempo && this.length > 0 && this.ctx) {
      this.beatsPerBar = this.settings.beatsPerBar;
      this.clickTrack = renderClickTrack(
        this.length,
        this.tempo.beats,
        this.beatsPerBar,
        this.ctx.sampleRate,
      );
    }
    this.persist(this.settings);
    this.emit();
  };

  // ── Tempo after the fact ─────────────────────────────────────────────────
  private canChangeTempo(): boolean {
    return (
      this.tempo !== null &&
      this.length > 0 &&
      this.take === null &&
      this.captures.length === 0 &&
      (this.status === 'playing' || this.status === 'paused')
    );
  }

  /** Same audio, half or double the counted beats. */
  scaleBeats = (factor: 0.5 | 2): void => {
    const ctx = this.ctx;
    if (!ctx || !this.tempo || this.length === 0) return;
    const sr = ctx.sampleRate;
    this.tempo = rescaleBeats(this.tempo, factor, this.length / sr);
    if (this.tempoSource) {
      const source = this.tempoSource;
      source.tempo = rescaleBeats(source.tempo, factor, source.length / sr);
    }
    this.clickTrack = renderClickTrack(this.length, this.tempo.beats, this.beatsPerBar, sr);
    this.dirty = true;
    this.emit();
  };

  /** Plays the loop at another tempo (time-stretched, pitch kept). */
  setLoopBpm = (bpm: number): void => {
    if (!this.canChangeTempo()) return;
    this.pendingBpm = Math.min(240, Math.max(40, bpm));
    this.clearStretch(true);
    this.stretchTimer = setTimeout(() => this.applyStretch(), STRETCH_DELAY_MS);
    this.emit();
  };

  private clearStretch(keepPending = false) {
    if (this.stretchTimer !== null) clearTimeout(this.stretchTimer);
    this.stretchTimer = null;
    if (!keepPending) this.pendingBpm = null;
  }

  private applyStretch(): void {
    this.stretchTimer = null;
    const bpm = this.pendingBpm;
    const ctx = this.ctx;
    this.pendingBpm = null;
    if (bpm === null || !ctx || !this.tempo || !this.canChangeTempo()) return this.emit();
    const sr = ctx.sampleRate;
    const known = this.tempoSource;
    const source =
      known && this.layers.every((l) => known.samples.has(l.id))
        ? known
        : {
            length: this.length,
            tempo: this.tempo,
            samples: new Map(this.layers.map((l) => [l.id, l.samples])),
          };
    this.tempoSource = source;
    const length = Math.max(
      Math.round(MIN_TAKE_SEC * sr),
      Math.round((source.length * source.tempo.bpm) / bpm),
    );
    const originals = this.layers.map((l) => source.samples.get(l.id)!);
    const stretched =
      length === source.length ? originals.map((s) => s.slice()) : stretchLoops(originals, length);
    const now = this.now();
    const pos = this.playing ? mod(now - this.anchor, this.length) : 0;
    this.stopSources();
    this.layers.forEach((layer, i) => {
      layer.samples = stretched[i];
      layer.version++;
    });
    const newPos = Math.round((pos * length) / this.length);
    this.length = length;
    this.tempo = { bpm: (60 * source.tempo.beats * sr) / length, beats: source.tempo.beats };
    this.clickTrack = renderClickTrack(length, this.tempo.beats, this.beatsPerBar, sr);
    if (this.playing) {
      // Carry on from the same musical position.
      this.anchor = now - newPos;
      this.beginPlayback(0, 0);
      this.nextSegment = Math.floor(newPos / Math.round(SEGMENT_SEC * sr));
      this.schedule(this.now());
    }
    this.dirty = true;
    this.emit();
  }

  // ── Latency calibration ──────────────────────────────────────────────────
  /** Plays a few clicks through the speaker and times them at the mic. */
  calibrate = async (): Promise<void> => {
    if (this.calibration || (this.status !== 'empty' && this.status !== 'paused')) return;
    if (!(await this.ensureMic())) return;
    const ctx = this.ensureContext();
    const sr = ctx.sampleRate;
    const out = this.measureOut();
    const start = this.now();
    const first = start + Math.round(CAL_LEAD_SEC * sr);
    const clicks = Array.from(
      { length: CAL_CLICKS },
      (_, k) => first + Math.round(k * CAL_STEP_SEC * sr),
    );
    const until = clicks[clicks.length - 1] + Math.round(CAL_MAX_DELAY_SEC * sr);
    const chunks: CaptureChunk[] = [];
    this.notice = null;
    await new Promise<void>((resolve) => {
      this.calibration = { chunks, until, done: resolve };
      this.emit();
      for (const frame of clicks) {
        const src = ctx.createBufferSource();
        src.buffer = this.clickBufs!.accent;
        src.connect(this.master!);
        src.start(frame / sr);
        src.onended = () => src.disconnect();
      }
      // In case the mic stops delivering.
      setTimeout(resolve, ((until - start) / sr) * 1000 + 1500);
    });
    this.calibration = null;
    const from = chunks[0]?.frame ?? start;
    const recording = new Float32Array(Math.max(0, until - from));
    for (const chunk of chunks) {
      const at = chunk.frame - from;
      if (at < recording.length)
        recording.set(chunk.samples.subarray(0, recording.length - at), at);
    }
    const roundTrip = measureRoundTrip(
      recording,
      clicks.map((f) => f - from),
      Math.round(CAL_MAX_DELAY_SEC * sr),
      Math.round(CAL_TOLERANCE_SEC * sr),
    );
    if (roundTrip === null) {
      this.notice = 'Kein Klick gehört. Bitte ohne Kopfhörer, etwas lauter und leise drumherum.';
      this.emit();
      return;
    }
    const extra = roundTrip - out - Math.round(this.inLatency * sr);
    this.notice = `Gemessen: ${Math.round((roundTrip / sr) * 1000)} ms hin und zurück.`;
    this.updateSettings({ latencyMs: Math.round((extra / sr) * 1000) });
  };

  // ── Save, load, export ───────────────────────────────────────────────────
  /** The loop as it can be saved; null while a take or overdub is running. */
  snapshot = (name: string): SavedLoop | null => {
    if (this.length === 0 || this.take || this.captures.length > 0 || this.status === 'countin') {
      return null;
    }
    const sr = this.rate;
    const tempo = this.tempo ?? tempoForLoop(this.length / sr, this.beatsPerBar, null);
    return {
      id: `loop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      createdAt: Date.now(),
      sampleRate: sr,
      length: this.length,
      bpm: tempo.bpm,
      beats: tempo.beats,
      beatsPerBar: this.beatsPerBar,
      layerCount: this.layers.length,
      layers: this.layers.map((l) => ({
        id: l.id,
        name: l.name,
        muted: l.muted,
        samples: l.samples.slice(),
      })),
    };
  };

  markSaved = (): void => {
    this.dirty = false;
    this.emit();
  };

  load = (loop: SavedLoop): void => {
    this.reset();
    if (loop.layers.length === 0) return;
    const ctx = this.ensureContext();
    const sr = ctx.sampleRate;
    const layers = loop.layers.map((saved, i) => ({
      id: `spur-${Date.now().toString(36)}-${i + 1}`,
      name: saved.name,
      muted: saved.muted,
      samples: resample(saved.samples, loop.sampleRate, sr),
      gain: null,
      version: 0,
    }));
    const length = layers[0].samples.length;
    if (layers.some((l) => l.samples.length !== length) || length === 0) {
      this.notice = 'Dieser Loop ist beschädigt und lässt sich nicht laden.';
      this.emit();
      return;
    }
    this.layers = layers;
    this.layerNumber = layers.length;
    this.rate = sr;
    this.length = length;
    this.beatsPerBar = loop.beatsPerBar;
    this.tempo = { bpm: (60 * loop.beats * sr) / length, beats: loop.beats };
    this.clickTrack = renderClickTrack(length, loop.beats, this.beatsPerBar, sr);
    this.status = 'paused';
    this.dirty = false;
    this.emit();
  };

  /** All audible layers summed, scaled down if the sum would clip. */
  mixdown = (): { samples: Float32Array; sampleRate: number } | null => {
    if (this.length === 0) return null;
    const mix = mixLayers(this.layers, this.length);
    const peak = peakOf(mix);
    if (peak > 0.99) for (let i = 0; i < mix.length; i++) mix[i] *= 0.99 / peak;
    return { samples: mix, sampleRate: this.rate };
  };

  layerAudio = (id: string): { samples: Float32Array; sampleRate: number; name: string } | null => {
    const layer = this.layers.find((l) => l.id === id);
    return layer ? { samples: layer.samples, sampleRate: this.rate, name: layer.name } : null;
  };

  // ── Lifecycle ────────────────────────────────────────────────────────────
  /**
   * The Loopstation tab was left: keep the loop, but stop playback, drop an
   * unfinished take and release the mic and the audio hardware.
   */
  suspend = (): void => {
    this.stop();
    for (const c of this.captures) c.layer.version++;
    this.captures = [];
    this.clearStretch();
    this.stopTimer();
    this.calibration?.done();
    this.micGen++;
    this.micStart = null;
    this.releaseMic();
    this.micStatus = 'idle';
    for (const layer of this.layers) layer.gain = null;
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    this.clickGain = null;
    this.meter = null;
    this.clickBufs = null;
    void ctx?.close().catch(() => undefined);
    this.emit();
  };
}
