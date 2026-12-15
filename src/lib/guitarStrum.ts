// Turns a guitar voicing into the notes of a strum: pure, so it is testable without audio.
import type { GuitarVoicing } from './chordLibrary';

/** Standard tuning, low E to high E, as MIDI numbers (E2 A2 D3 G3 B3 E4). */
export const STANDARD_TUNING_MIDI = [40, 45, 50, 55, 59, 64] as const;

/** Pause between two strings of a strum. */
export const STRUM_GAP_MS = 40;

/** MIDI note per string (low to high); null for a muted string. */
export function voicingMidi(voicing: Pick<GuitarVoicing, 'frets' | 'baseFret'>): (number | null)[] {
  return voicing.frets.map((fret, i) => {
    if (fret < 0) return null;
    const absolute = fret > 0 ? fret + voicing.baseFret - 1 : 0;
    return STANDARD_TUNING_MIDI[i] + absolute;
  });
}

/** Frequencies in Hz of the sounding strings, low to high (equal temperament, A4 = 440 Hz). */
export function strumFrequencies(voicing: GuitarVoicing): number[] {
  return voicingMidi(voicing).flatMap((m) =>
    m === null ? [] : [440 * Math.pow(2, (m - 69) / 12)],
  );
}
