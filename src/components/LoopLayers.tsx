import type { LayerView } from '../hooks/loopEngine';
import { Waveform } from './Waveform';
import './LoopLayers.css';

type Props = {
  layers: LayerView[];
  onMute: (id: string) => void;
  onRemove: (id: string) => void;
  onExport: (id: string) => void;
};

// The loop's layers, oldest first: the first take, then one per overdub. Each
// can be muted, downloaded as WAV or removed.
export function LoopLayers({ layers, onMute, onRemove, onExport }: Props) {
  if (layers.length === 0) return null;
  return (
    <ul className="loop-layers" data-testid="loop-layers">
      {layers.map((layer) => (
        <li
          key={layer.id}
          className={`loop-layers__item${layer.muted ? ' loop-layers__item--muted' : ''}`}
          data-testid="loop-layer"
          data-recording={layer.recording}
        >
          <span className="loop-layers__name">{layer.name}</span>
          <div className="loop-layers__wave">
            {layer.recording ? (
              <span className="loop-layers__rec">nimmt auf …</span>
            ) : (
              // Keyed on the version: a changed layer remounts and redraws.
              <Waveform key={`${layer.id}-${layer.version}`} buffer={layer.samples} />
            )}
          </div>
          <button
            type="button"
            className="loop-layers__btn"
            aria-pressed={layer.muted}
            aria-label={`${layer.name} stumm`}
            data-testid="loop-layer-mute"
            onClick={() => onMute(layer.id)}
          >
            M
          </button>
          <button
            type="button"
            className="loop-layers__btn"
            aria-label={`${layer.name} als WAV herunterladen`}
            disabled={layer.recording}
            onClick={() => onExport(layer.id)}
          >
            ↓
          </button>
          <button
            type="button"
            className="loop-layers__btn"
            aria-label={`${layer.name} löschen`}
            data-testid="loop-layer-remove"
            onClick={() => onRemove(layer.id)}
          >
            ×
          </button>
        </li>
      ))}
    </ul>
  );
}
