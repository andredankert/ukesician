import { useEffect, useState } from 'react';
import { clamp } from '../lib/songUtils';

interface SpeedControlProps {
  /** Playback rate multiplier (1 = 100%) */
  speed: number;
  onChange: (speed: number) => void;
  minPct?: number;
  maxPct?: number;
}

export function SpeedControl({
  speed,
  onChange,
  minPct = 25,
  maxPct = 200,
}: SpeedControlProps) {
  const pct = Math.round(speed * 100);
  const [draft, setDraft] = useState(String(pct));

  useEffect(() => {
    setDraft(String(pct));
  }, [pct]);

  const commitPct = (value: number) => {
    const next = clamp(Math.round(value), minPct, maxPct);
    onChange(next / 100);
  };

  return (
    <div className="speed-control" title="Playback speed">
      <button
        type="button"
        className="speed-step"
        aria-label="Slower"
        onClick={() => commitPct(pct - 1)}
      >
        −
      </button>
      <input
        className="speed-slider"
        type="range"
        min={minPct}
        max={maxPct}
        step={1}
        value={pct}
        onChange={(e) => commitPct(Number(e.target.value))}
        aria-label="Speed percent"
      />
      <button
        type="button"
        className="speed-step"
        aria-label="Faster"
        onClick={() => commitPct(pct + 1)}
      >
        +
      </button>
      <label className="speed-input-wrap">
        <input
          className="speed-input"
          type="number"
          min={minPct}
          max={maxPct}
          step={1}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            const n = Number(draft);
            if (Number.isFinite(n)) commitPct(n);
            else setDraft(String(pct));
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              (e.target as HTMLInputElement).blur();
            }
          }}
          aria-label="Speed percent value"
        />
        <span>%</span>
      </label>
    </div>
  );
}
