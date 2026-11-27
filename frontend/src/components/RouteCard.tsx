import { formatDateTime, formatDuration, formatMiles } from '../lib/format';
import { RISK_META } from '../lib/risk';
import type { RouteResult } from '../types/api';
import { RiskBar } from './RiskBar';
import { RiskChip } from './RiskChip';

interface Props {
  route: RouteResult;
  recommended: boolean;
  selected: boolean;
  onSelect: () => void;
}

export function RouteCard({ route, recommended, selected, onSelect }: Props) {
  const { miles_by_level: miles } = route.risk;
  return (
    <button type="button" className="route-card" aria-pressed={selected} onClick={onSelect}>
      <span className="route-card__head">
        <span className="route-card__name">{route.label}</span>
        {recommended && <span className="tag tag--accent">Recommended</span>}
        {route.tags.map((t) => (
          <span key={t} className="tag">
            {t}
          </span>
        ))}
        <span className="route-card__risk">
          <RiskChip level={route.risk.max_level} label={`Peak ${RISK_META[route.risk.max_level].label.toLowerCase()}`} />
        </span>
      </span>
      <span className="route-card__main">
        <strong>{formatDuration(route.duration_s)}</strong>
        <span>{formatMiles(route.distance_mi)}</span>
        <span>Arrive {formatDateTime(route.arrival_time)}</span>
      </span>
      <RiskBar milesByLevel={miles} />
      <span className="route-card__foot">
        <span>
          Severe <b>{formatMiles(miles.severe + miles.no_travel)}</b>
        </span>
        <span>
          High <b>{formatMiles(miles.high)}</b>
        </span>
        <span>
          Avg risk <b>{route.risk.avg_score.toFixed(2)}</b>
        </span>
      </span>
    </button>
  );
}
