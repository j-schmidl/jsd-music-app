// Loads the Loopstation's AudioWorklet (loopCaptureWorklet.js), which hands the
// mic signal to the main thread in chunks tagged with the context frame of
// their first sample: the timestamp the Loopstation needs to place every
// captured sample in the loop. A gap in the frame count (the context was
// suspended) flushes the chunk early, so a chunk is always contiguous.

const PROCESSOR = 'jsd-loop-capture';
const WORKLET_URL = new URL('./loopCaptureWorklet.js', import.meta.url).href;

const loaded = new WeakSet<BaseAudioContext>();

export type CaptureChunk = { frame: number; samples: Float32Array<ArrayBuffer> };

/** A mono capture node; `onChunk` receives every chunk on the main thread. */
export async function createCaptureNode(
  ctx: AudioContext,
  onChunk: (chunk: CaptureChunk) => void,
): Promise<AudioWorkletNode> {
  if (!loaded.has(ctx)) {
    await ctx.audioWorklet.addModule(WORKLET_URL);
    loaded.add(ctx);
  }
  const node = new AudioWorkletNode(ctx, PROCESSOR, {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    channelCount: 1,
    channelCountMode: 'explicit',
  });
  node.port.onmessage = (e: MessageEvent<CaptureChunk>) => onChunk(e.data);
  return node;
}
