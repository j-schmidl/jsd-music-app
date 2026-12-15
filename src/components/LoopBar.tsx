import { useEffect, useRef } from 'react';
import type { LoopPosition } from '../hooks/loopEngine';
import { formatLoopLength } from '../lib/loop';
import './LoopBar.css';

export type LoopBarTone = 'idle' | 'rec' | 'play' | 'dub';

type Props = {
  read: () => LoopPosition;
  /** Beats in the loop (0 while unknown): drawn as ticks, bars bolder. */
  beats: number;
  beatsPerBar: number;
  tone: LoopBarTone;
  /** A free take is running: its end is not known yet. */
  open: boolean;
  /** Share of the loop the Ausklang lands on, shown while it is captured. */
  ringFrac: number;
};

// The loop at a glance: how far the current pass is, its beats and the marked
// end; the count-in and the Ausklang show on top. Like <LiveWaveform> it runs
// its own rAF and writes to the DOM directly, so the Loopstation never
// re-renders at frame rate. The output level goes onto `data-out-level` for
// E2E assertions.
export function LoopBar({ read, beats, beatsPerBar, tone, open, ringFrac }: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLSpanElement | null>(null);
  const countRef = useRef<HTMLSpanElement | null>(null);
  const timeRef = useRef<HTMLSpanElement | null>(null);
  const beatRef = useRef<HTMLSpanElement | null>(null);
  const tailRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const p = read();
      const sr = p.sampleRate;
      const running = p.status === 'playing' || p.status === 'recording';
      // An open free take has no length yet: the bar is full and breathes.
      const frac =
        p.length > 0 ? (running ? p.pos / p.length : 0) : p.status === 'recording' ? 1 : 0;
      rootRef.current?.setAttribute('data-out-level', p.outLevel.toFixed(3));
      if (fillRef.current) fillRef.current.style.transform = `scaleX(${frac})`;
      if (headRef.current) headRef.current.style.left = `${frac * 100}%`;
      if (countRef.current) countRef.current.textContent = p.countIn > 0 ? String(p.countIn) : '';
      if (timeRef.current) {
        timeRef.current.textContent =
          p.length > 0
            ? `${formatLoopLength(running ? p.pos / sr : 0)} / ${formatLoopLength(p.length / sr)}`
            : p.status === 'recording'
              ? formatLoopLength(p.pos / sr)
              : '';
      }
      if (beatRef.current) {
        let text = '';
        if (beats > 0 && p.length > 0 && running) {
          const beat = Math.floor((p.pos * beats) / p.length);
          text = `Takt ${Math.floor(beat / beatsPerBar) + 1} · ${(beat % beatsPerBar) + 1}`;
        }
        beatRef.current.textContent = text;
      }
      if (tailRef.current) {
        tailRef.current.textContent = p.tail > 0 ? `Ausklang ${formatLoopLength(p.tail / sr)}` : '';
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [read, beats, beatsPerBar]);

  const ticks = beats > 1 && beats <= 64 ? Array.from({ length: beats - 1 }, (_, i) => i + 1) : [];

  return (
    <div
      ref={rootRef}
      className={`loop-bar loop-bar--${tone}${open ? ' loop-bar--open' : ''}`}
      data-testid="loop-bar"
      data-out-level="0"
    >
      <div className="loop-bar__track">
        <div ref={fillRef} className="loop-bar__fill" />
        {ringFrac > 0 && (
          <span className="loop-bar__ring" style={{ width: `${ringFrac * 100}%` }} />
        )}
        {ticks.map((b) => (
          <span
            key={b}
            className={`loop-bar__tick${b % beatsPerBar === 0 ? ' loop-bar__tick--bar' : ''}`}
            style={{ left: `${(b / beats) * 100}%` }}
          />
        ))}
        <span ref={headRef} className="loop-bar__head" />
        <span className="loop-bar__end" aria-hidden="true">
          Ende
        </span>
        <span ref={countRef} className="loop-bar__count" data-testid="loop-countin" />
      </div>
      <div className="loop-bar__readout">
        <span ref={timeRef} className="loop-bar__time" data-testid="loop-time" />
        <span ref={beatRef} className="loop-bar__beat" />
        <span ref={tailRef} className="loop-bar__tail" data-testid="loop-tail" />
      </div>
    </div>
  );
}
