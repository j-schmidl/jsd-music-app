// Changes a loop's tempo without changing its pitch — so a loop recorded at 96
// BPM can be set to 100 BPM afterwards.
//
// Method: WSOLA (waveform-similarity overlap-add). The output is built from
// Hann-windowed grains overlapping by half. Each grain is read from the input
// near the position the new tempo asks for, nudged by up to ±SEARCH samples to
// where the waveform best continues the previous grain — which avoids the
// phasey smearing of plain overlap-add. Two loop-specific twists:
//   - Everything is circular: grains read across the loop end and the output
//     wraps, so the stretched loop is seamless again.
//   - All layers share one grain plan, found on their mix, so they stay in
//     sync with each other after stretching.
//
// Pure and deterministic; see timeStretch.test.ts.

const MAX_FRAME = 2048;
const MIN_FRAME = 64;
const SEARCH = 256;
const SEARCH_STEP = 2;
const CORR_STEP = 4;

function frameSizeFor(length: number): number {
  let frame = MAX_FRAME;
  while (frame > MIN_FRAME && frame * 2 > length) frame /= 2;
  return frame;
}

/**
 * Stretches every layer (all the same length) to `outLength` samples. Longer
 * output = slower tempo; the pitch stays the same.
 */
export function stretchLoops(layers: readonly Float32Array[], outLength: number): Float32Array[] {
  if (layers.length === 0) return [];
  const inLength = layers[0].length;
  const target = Math.max(0, Math.round(outLength));
  if (inLength === 0 || target === 0) return layers.map(() => new Float32Array(target));
  if (target === inLength) return layers.map((l) => l.slice());

  const frame = frameSizeFor(Math.min(inLength, target));
  const half = frame / 2;
  const grains = Math.max(1, Math.round(target / half));
  const synthHop = target / grains; // exact circular cover of the output
  const anaHop = inLength / grains; // the whole input is consumed once per loop

  // Alignment guide: the mix of all layers.
  const guide = new Float32Array(inLength);
  for (const layer of layers) for (let i = 0; i < inLength; i++) guide[i] += layer[i];
  const at = (i: number) => guide[((i % inLength) + inLength) % inLength];

  // Grain plan: where each grain reads from in the input.
  const positions = new Int32Array(grains);
  positions[0] = 0;
  const search = Math.min(SEARCH, Math.floor(inLength / 4));
  for (let k = 1; k < grains; k++) {
    const natural = positions[k - 1] + Math.round(synthHop);
    const nominal = Math.round(k * anaHop);
    let bestDelta = 0;
    let bestScore = -Infinity;
    for (let delta = -search; delta <= search; delta += SEARCH_STEP) {
      let score = 0;
      for (let i = 0; i < half; i += CORR_STEP) score += at(nominal + delta + i) * at(natural + i);
      if (score > bestScore) {
        bestScore = score;
        bestDelta = delta;
      }
    }
    positions[k] = (((nominal + bestDelta) % inLength) + inLength) % inLength;
  }

  // Periodic Hann window; the summed weights normalise the overlap-add.
  const window = new Float32Array(frame);
  for (let i = 0; i < frame; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / frame);
  const weight = new Float32Array(target);
  for (let k = 0; k < grains; k++) {
    const start = Math.round(k * synthHop);
    for (let i = 0; i < frame; i++) weight[(start + i) % target] += window[i];
  }

  return layers.map((layer) => {
    const out = new Float32Array(target);
    for (let k = 0; k < grains; k++) {
      const start = Math.round(k * synthHop);
      const from = positions[k];
      for (let i = 0; i < frame; i++) {
        out[(start + i) % target] += layer[(from + i) % inLength] * window[i];
      }
    }
    for (let j = 0; j < target; j++) if (weight[j] > 1e-6) out[j] /= weight[j];
    return out;
  });
}
