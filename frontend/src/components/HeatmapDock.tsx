import { useEffect } from 'react';
import { addHours, formatDateTime } from '../lib/format';

interface Props {
  start: string | undefined;
  maxHour: number;
  hour: number;
  onHour: (h: number) => void;
  visible: boolean;
  onVisible: (v: boolean) => void;
  playing: boolean;
  onPlaying: (p: boolean) => void;
  status: 'loading' | 'error' | 'ready';
  mapOnly: boolean;
}

export function HeatmapDock({ start, maxHour, hour, onHour, visible, onVisible, playing, onPlaying, status, mapOnly }: Props) {
  useEffect(() => {
    if (!playing || !visible || status !== 'ready') return;
    const id = setTimeout(() => onHour(hour >= maxHour ? 0 : hour + 1), 450);
    return () => clearTimeout(id);
  }, [playing, visible, status, hour, maxHour, onHour]);

  const ready = status === 'ready' && start;
  return (
    <section className="dock" aria-label="Weather heatmap">
      <label className="toggle">
        <input type="checkbox" checked={visible} onChange={(e) => onVisible(e.target.checked)} />
        <span className="toggle__track" aria-hidden="true" />
        <span className="dock__toggle-copy">
          <span>Weather heatmap</span>
          <small>Colors show wind, rain, or snow risk along your route at the selected time</small>
        </span>
      </label>

      {status === 'loading' && <p className="dock__msg">Loading 48-hour forecast…</p>}
      {status === 'error' && <p className="dock__msg dock__msg--error">Forecast heatmap is unavailable right now.</p>}

      {ready && (
        <>
          <button
            type="button"
            className="icon-btn icon-btn--accent"
            aria-label={playing ? 'Pause forecast' : 'Play forecast'}
            disabled={!visible}
            onClick={() => onPlaying(!playing)}
          >
            {playing ? (
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 2h3v10H3zM8 2h3v10H8z" fill="currentColor" /></svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5v11l9-5.5z" fill="currentColor" /></svg>
            )}
          </button>
          <div className="dock__slider">
            <div className="dock__time">
              <b>{hour === 0 ? 'At departure' : `+${hour}h after departure`}</b>
              <span>{formatDateTime(addHours(start, hour))}</span>
            </div>
            <input
              type="range"
              min={0}
              max={maxHour}
              step={1}
              value={hour}
              disabled={!visible}
              aria-label="Forecast hour after departure"
              aria-valuetext={`${hour} hours after departure`}
              onChange={(e) => onHour(Number(e.target.value))}
            />
            <div className="dock__ticks" aria-hidden="true">
              <span>0h</span>
              <span>12h</span>
              <span>24h</span>
              <span>36h</span>
              <span>48h</span>
            </div>
          </div>
          {mapOnly && (
            <div className="legend" aria-label="Heatmap legend">
              <span className="legend__bar" />
              <span className="legend__labels">
                <span>Calm</span>
                <span>Severe</span>
                <span>No travel</span>
              </span>
            </div>
          )}
        </>
      )}
    </section>
  );
}
