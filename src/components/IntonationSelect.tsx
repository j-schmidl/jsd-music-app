import {
  decodeTemperament,
  encodeTemperament,
  keyName,
  type KeyMode,
  type Temperament,
} from '../lib/intonation';
import { NOTE_NAMES } from '../lib/tuning';
import './IntonationSelect.css';

type Props = {
  value: Temperament;
  onChange: (t: Temperament) => void;
};

const GROUPS: { mode: KeyMode; label: string }[] = [
  { mode: 'major', label: 'Rein in Dur' },
  { mode: 'minor', label: 'Rein in Moll' },
];

// The tuner's intonation switch: equal temperament (the default 100-cent grid)
// or just intonation for a chosen key. A native <select> so phones show their
// own picker.
export function IntonationSelect({ value, onChange }: Props) {
  const isJust = value.kind === 'just';
  return (
    <label className={`intonation-select${isJust ? ' intonation-select--just' : ''}`}>
      <span className="intonation-select__label">Intonation</span>
      <select
        className="intonation-select__select"
        data-testid="intonation-select"
        value={encodeTemperament(value)}
        onChange={(e) => onChange(decodeTemperament(e.target.value))}
      >
        <option value="equal">Gleichstufig</option>
        {GROUPS.map((g) => (
          <optgroup key={g.mode} label={g.label}>
            {NOTE_NAMES.map((tonic) => (
              <option key={tonic} value={encodeTemperament({ kind: 'just', tonic, mode: g.mode })}>
                Rein in {keyName(tonic, g.mode)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
