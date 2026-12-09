// AudioWorklet module for the Loopstation (see loopCapture.ts). Plain JS that
// runs as-is in the AudioWorkletGlobalScope; Vite ships it as a hashed asset
// from this origin, so a strict CSP (`script-src 'self'`) can load it.
/* global AudioWorkletProcessor, registerProcessor, currentFrame */

const CHUNK_FRAMES = 2048;

class LoopCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(CHUNK_FRAMES * 2);
    this.n = 0;
    this.start = 0;
  }

  flush() {
    if (this.n === 0) return;
    const samples = this.buf.slice(0, this.n);
    this.port.postMessage({ frame: this.start, samples }, [samples.buffer]);
    this.n = 0;
  }

  process(inputs) {
    const input = inputs[0];
    const ch = input && input.length > 0 ? input[0] : null;
    const len = ch ? ch.length : 128;
    if (this.n > 0 && (currentFrame !== this.start + this.n || this.n + len > this.buf.length)) {
      this.flush();
    }
    if (len > this.buf.length) this.buf = new Float32Array(len * 2);
    if (this.n === 0) this.start = currentFrame;
    if (ch) this.buf.set(ch, this.n);
    else this.buf.fill(0, this.n, this.n + len);
    this.n += len;
    if (this.n >= CHUNK_FRAMES) this.flush();
    return true;
  }
}

registerProcessor('jsd-loop-capture', LoopCapture);
