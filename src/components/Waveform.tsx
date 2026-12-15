import { useEffect, useRef } from 'react';
import { computePeaks } from '../lib/waveform';
import './Waveform.css';

type Props = {
  buffer: Float32Array;
};

// Static waveform of one loop layer, drawn once per buffer.
export function Waveform({ buffer }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssWidth = canvas.clientWidth || 280;
    const cssHeight = canvas.clientHeight || 48;
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    const buckets = Math.max(1, Math.floor(cssWidth));
    const peaks = computePeaks(buffer, buckets);
    const mid = cssHeight / 2;

    const accent = getComputedStyle(canvas).getPropertyValue('--wave-color').trim() || '#92a0f8';

    ctx.fillStyle = accent;
    for (let x = 0; x < buckets; x++) {
      const h = Math.max(1, peaks[x] * (cssHeight - 4));
      ctx.fillRect(x, mid - h / 2, 1, h);
    }
  }, [buffer]);

  return <canvas ref={canvasRef} className="waveform" aria-hidden="true" />;
}
