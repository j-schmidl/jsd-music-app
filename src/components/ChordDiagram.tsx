import {
  barreSpans,
  chordDiagramLabel,
  fretsShown,
  isCoveredByBarre,
  type ChordDiagramVoicing,
} from '../lib/chordDiagram';
import './ChordDiagram.css';

export type { ChordDiagramVoicing };

// Guitar chord diagram as inline SVG. Drawn in a fixed 90-unit-wide viewBox and
// scaled by CSS width, so `sm` and `lg` share one geometry. All colours, fonts
// and line widths come from CSS custom properties (ChordDiagram.css).

const STRING_X0 = 28; // low E
const STRING_GAP = 10;
const GRID_TOP = 20;
const FRET_H = 13;
const DOT_R = 4.6;
const VIEW_W = 90;
const stringX = (i: number) => STRING_X0 + i * STRING_GAP;
const fretY = (rel: number) => GRID_TOP + (rel - 0.5) * FRET_H;

type Props = {
  voicing: ChordDiagramVoicing;
  name?: string;
  size?: 'sm' | 'lg';
};

export default function ChordDiagram({ voicing, name, size = 'lg' }: Props) {
  const rows = fretsShown(voicing);
  const gridBottom = GRID_TOP + rows * FRET_H;
  const viewH = gridBottom + 6;
  const label = chordDiagramLabel(voicing, name);
  const spans = barreSpans(voicing);
  const gridRight = stringX(5);

  return (
    <svg
      className={`chord-diagram chord-diagram--${size}`}
      viewBox={`0 0 ${VIEW_W} ${viewH}`}
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      {/* fret lines (the first one is the nut when baseFret is 1) */}
      {Array.from({ length: rows }, (_, k) => k + 1).map((r) => (
        <line
          key={r}
          className="chord-diagram__fret"
          x1={STRING_X0}
          x2={gridRight}
          y1={GRID_TOP + r * FRET_H}
          y2={GRID_TOP + r * FRET_H}
        />
      ))}
      {voicing.baseFret === 1 ? (
        <line
          className="chord-diagram__nut"
          x1={STRING_X0}
          x2={gridRight}
          y1={GRID_TOP}
          y2={GRID_TOP}
        />
      ) : (
        <>
          <line
            className="chord-diagram__fret"
            x1={STRING_X0}
            x2={gridRight}
            y1={GRID_TOP}
            y2={GRID_TOP}
          />
          <text
            className="chord-diagram__basefret"
            x={STRING_X0 - 8}
            y={fretY(1)}
            textAnchor="end"
            dominantBaseline="central"
          >
            {voicing.baseFret}fr
          </text>
        </>
      )}
      {voicing.frets.map((_, i) => (
        <line
          key={i}
          className="chord-diagram__string"
          x1={stringX(i)}
          x2={stringX(i)}
          y1={GRID_TOP}
          y2={gridBottom}
        />
      ))}
      {spans.map((b) => (
        <rect
          key={b.fret}
          className="chord-diagram__barre"
          x={stringX(b.from) - DOT_R}
          y={fretY(b.fret) - DOT_R}
          width={stringX(b.to) - stringX(b.from) + 2 * DOT_R}
          height={2 * DOT_R}
          rx={DOT_R}
        />
      ))}
      {voicing.frets.map((f, i) => {
        const x = stringX(i);
        if (f === -1) {
          return (
            <path
              key={i}
              className="chord-diagram__mute"
              d={`M${x - 3} ${GRID_TOP - 13}l6 6m0 -6l-6 6`}
            />
          );
        }
        if (f === 0) {
          return (
            <circle key={i} className="chord-diagram__open" cx={x} cy={GRID_TOP - 10} r={3.2} />
          );
        }
        if (isCoveredByBarre(voicing, i)) return null;
        return (
          <g key={i} className="chord-diagram__dot">
            <circle cx={x} cy={fretY(f)} r={DOT_R} />
            {voicing.fingers[i] > 0 && (
              <text x={x} y={fretY(f)} textAnchor="middle" dominantBaseline="central">
                {voicing.fingers[i]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
