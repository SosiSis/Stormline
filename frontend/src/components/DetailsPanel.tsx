import { useMemo, useState } from 'react';
import { formatDateTime, formatDuration, formatMiles, formatTime } from '../lib/format';
import { RISK_META, RISK_ORDER, scoreToLevel } from '../lib/risk';
import type { Checkpoint, RouteResult } from '../types/api';
import { RiskChip } from './RiskChip';

interface Props {
  route: RouteResult;
  loadWeightLb: number;
  activeIndex: number | null;
  onCheckpoint: (cp: Checkpoint) => void;
  onClose: () => void;
}

export function DetailsPanel({ route, loadWeightLb, activeIndex, onCheckpoint, onClose }: Props) {
  const [onlyElevated, setOnlyElevated] = useState(false);
  const rows = useMemo(
    () => (onlyElevated ? route.checkpoints.filter((c) => c.risk !== 'low') : route.checkpoints),
    [onlyElevated, route.checkpoints],
  );
  const total = RISK_ORDER.reduce((s, k) => s + route.risk.miles_by_level[k], 0) || 1;

  return (
    <aside className="details" aria-label={`${route.label} details`}>
      <header className="details__head">
        <h2>{route.label}</h2>
        {route.tags.map((t) => (
          <span key={t} className="tag">
            {t}
          </span>
        ))}
        <span className="details__risk">
          <RiskChip level={scoreToLevel(route.risk.avg_score)} label={`Avg ${route.risk.avg_score.toFixed(2)}`} />
        </span>
        <button type="button" className="panel-close panel-close--light" aria-label="Collapse route details" onClick={onClose}>
          ×
        </button>
      </header>

      <dl className="stats">
        <div className="stat">
          <dt>Distance</dt>
          <dd>{formatMiles(route.distance_mi)}</dd>
        </div>
        <div className="stat">
          <dt>Drive time</dt>
          <dd>{formatDuration(route.duration_s)}</dd>
        </div>
        <div className="stat">
          <dt>Departs</dt>
          <dd>{formatDateTime(route.departure_time)}</dd>
        </div>
        <div className="stat">
          <dt>Arrives</dt>
          <dd>{formatDateTime(route.arrival_time)}</dd>
        </div>
      </dl>

      <section aria-label="Risk by distance" className="breakdown">
        <h3>Miles by risk level</h3>
        {RISK_ORDER.map((k) => (
          <div key={k} className="breakdown__row">
            <span className="breakdown__label">
              <i style={{ background: RISK_META[k].color }} />
              {RISK_META[k].label}
            </span>
            <span className="breakdown__bar">
              <b style={{ width: `${(route.risk.miles_by_level[k] / total) * 100}%`, background: RISK_META[k].color }} />
            </span>
            <span className="breakdown__val">{formatMiles(route.risk.miles_by_level[k])}</span>
          </div>
        ))}
        <p className="breakdown__note">
          Rules applied for a {loadWeightLb.toLocaleString('en-US')} lb load.
        </p>
      </section>

      <section className="checkpoints" aria-label="Checkpoints">
        <div className="checkpoints__bar">
          <h3>Checkpoints</h3>
          <label className="switch-label">
            <input type="checkbox" checked={onlyElevated} onChange={(e) => setOnlyElevated(e.target.checked)} />
            Elevated risk only
          </label>
        </div>
        <div className="checkpoints__scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Mile</th>
                <th scope="col">ETA</th>
                <th scope="col">Wind</th>
                <th scope="col">Rain</th>
                <th scope="col">Snow</th>
                <th scope="col">Risk</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.index} data-active={c.index === activeIndex} title={c.reasons.join('\n') || undefined}>
                  <th scope="row">
                    <button type="button" className="link-btn" onClick={() => onCheckpoint(c)}>
                      {Math.round(c.distance_mi)}
                    </button>
                  </th>
                  <td>
                    {formatTime(c.eta)}
                    {c.forecast_clamped && <abbr title="Beyond forecast window; nearest hour used"> *</abbr>}
                  </td>
                  <td>{Math.round(c.wind_mph)}</td>
                  <td>{c.rain_in_hr.toFixed(2)}</td>
                  <td>{c.snow_in_hr.toFixed(1)}</td>
                  <td>
                    <RiskChip level={c.risk} />
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="checkpoints__empty">
                    No elevated-risk checkpoints on this route.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="checkpoints__units">Wind mph, rain and snow in/hr.</p>
      </section>
    </aside>
  );
}
