import { describe, expect, it } from 'vitest';
import { BM_BARRE2, C_HIGH, C_OPEN, F_BARRE, F_CAPO_MUTED } from './chordDiagram.fixtures';
import { barreSpans, chordDiagramLabel, fretsShown, isCoveredByBarre } from './chordDiagram';

describe('barreSpans', () => {
  it('has no barre for open C', () => {
    expect(barreSpans(C_OPEN)).toEqual([]);
  });
  it('spans the first to the last string fretted at the barre fret', () => {
    expect(barreSpans(F_BARRE)).toEqual([{ fret: 1, from: 0, to: 5 }]);
    expect(barreSpans(C_HIGH)).toEqual([{ fret: 1, from: 2, to: 4 }]);
    expect(barreSpans(F_CAPO_MUTED)).toEqual([{ fret: 1, from: 1, to: 2 }]);
    expect(barreSpans(BM_BARRE2)).toEqual([{ fret: 2, from: 0, to: 5 }]);
  });
  it('falls back to the lowest fretted fret when only the capo flag is set', () => {
    expect(barreSpans({ ...F_BARRE, barres: [] })).toEqual([{ fret: 1, from: 0, to: 5 }]);
  });
  it('ignores a barre fret that only one string uses', () => {
    expect(barreSpans({ ...C_OPEN, barres: [3] })).toEqual([]);
  });
  it('marks strings under a bar as covered, others not', () => {
    expect(isCoveredByBarre(F_BARRE, 0)).toBe(true);
    expect(isCoveredByBarre(F_BARRE, 1)).toBe(false);
  });
});

describe('fretsShown', () => {
  it('shows at least 4 frets and more when the voicing reaches further', () => {
    expect(fretsShown(C_OPEN)).toBe(4);
    expect(fretsShown({ ...C_OPEN, frets: [-1, 5, 2, 0, 1, 0] })).toBe(5);
  });
});

describe('chordDiagramLabel', () => {
  it('describes open C', () => {
    expect(chordDiagramLabel(C_OPEN, 'C')).toBe(
      'C: A-Saite 3. Bund Ringfinger; D-Saite 2. Bund Mittelfinger; H-Saite 1. Bund Zeigefinger; leer: G, hohe E; gedämpft: tiefe E',
    );
  });
  it('describes the F barre with the barre first', () => {
    expect(chordDiagramLabel(F_BARRE, 'F')).toBe(
      'F: Barré im 1. Bund (tiefe E- bis hohe E-Saite) Zeigefinger; A-Saite 3. Bund Ringfinger; D-Saite 3. Bund kleiner Finger; G-Saite 2. Bund Mittelfinger',
    );
  });
  it('uses absolute frets for high positions and works without a name', () => {
    expect(chordDiagramLabel(C_HIGH)).toBe(
      'Barré im 5. Bund (D- bis H-Saite) Zeigefinger; hohe E-Saite 8. Bund kleiner Finger; gedämpft: tiefe E, A',
    );
  });
});
