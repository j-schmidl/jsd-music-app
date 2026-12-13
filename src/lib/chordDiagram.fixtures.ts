// Real voicings from @tombatossals/chords-db, shared by the chord-diagram tests.
import type { ChordDiagramVoicing } from './chordDiagram';

export const C_OPEN: ChordDiagramVoicing = {
  frets: [-1, 3, 2, 0, 1, 0],
  fingers: [0, 3, 2, 0, 1, 0],
  baseFret: 1,
  barres: [],
};
export const F_BARRE: ChordDiagramVoicing = {
  frets: [1, 3, 3, 2, 1, 1],
  fingers: [1, 3, 4, 2, 1, 1],
  baseFret: 1,
  barres: [1],
  capo: true,
};
export const C_HIGH: ChordDiagramVoicing = {
  frets: [-1, -1, 1, 1, 1, 4],
  fingers: [0, 0, 1, 1, 1, 4],
  baseFret: 5,
  barres: [1],
};
// capo flag, but the low E is muted: the bar spans only strings 1-2 (real data)
export const F_CAPO_MUTED: ChordDiagramVoicing = {
  frets: [-1, 1, 1, 3, 4, 3],
  fingers: [0, 1, 1, 2, 4, 3],
  baseFret: 3,
  barres: [1],
  capo: true,
};
export const BM_BARRE2: ChordDiagramVoicing = {
  frets: [2, 2, 4, 4, 3, 2],
  fingers: [1, 1, 3, 4, 2, 1],
  baseFret: 1,
  barres: [2],
  capo: true,
};
