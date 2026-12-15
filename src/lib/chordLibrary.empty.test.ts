import { describe, expect, it, vi } from 'vitest';

// An entry whose voicings all failed the build's check is shipped empty; the lookup must say so
// instead of answering with an exact match that has nothing to draw.
vi.mock('../data/guitarChords', async (importOriginal) => {
  const real = await importOriginal<typeof import('../data/guitarChords')>();
  return {
    ...real,
    GUITAR_CHORDS: {
      ...real.GUITAR_CHORDS,
      E: { ...real.GUITAR_CHORDS.E, madd9: [], '/G#': [] },
    },
  };
});

const { voicingsFor } = await import('./chordLibrary');

describe('voicingsFor with an entry that has no voicing', () => {
  it('answers "none" with a German message instead of an exact empty list', async () => {
    const result = await voicingsFor('Emadd9');
    expect(result).toMatchObject({ kind: 'none', reason: 'no-voicing', symbol: 'Emadd9' });
    expect(result.kind === 'none' && result.message).toBe(
      'Für Emadd9 gibt es keinen geprüften Griff.',
    );
  });

  it('falls back to the chord without its bass note when only the slash entry is empty', async () => {
    const result = await voicingsFor('E/G#');
    expect(result.kind).toBe('bass-hint');
    expect(result.kind === 'bass-hint' && result.voicings.length).toBeGreaterThan(0);
  });
});
