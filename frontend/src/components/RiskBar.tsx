import { RISK_META, RISK_ORDER } from '../lib/risk';
import { formatMiles } from '../lib/format';
import type { RiskLevelKey } from '../types/api';

interface Props {
  milesByLevel: Record<RiskLevelKey, number>;
}

/** Stacked bar: share of the route's miles at each risk level. */
export function RiskBar({ milesByLevel }: Props) {
  const total = RISK_ORDER.reduce((sum, k) => sum + milesByLevel[k], 0) || 1;
  const summary = RISK_ORDER.filter((k) => milesByLevel[k] > 0)
    .map((k) => `${RISK_META[k].label} ${formatMiles(milesByLevel[k])}`)
    .join(', ');
  return (
    <div className="riskbar" role="img" aria-label={`Miles by risk: ${summary}`}>
      {RISK_ORDER.map((k) =>
        milesByLevel[k] > 0 ? (
          <span
            key={k}
            className="riskbar__seg"
            data-level={k}
            style={{ flexGrow: milesByLevel[k] / total, background: RISK_META[k].color }}
            title={`${RISK_META[k].label}: ${formatMiles(milesByLevel[k])}`}
          />
        ) : null,
      )}
    </div>
  );
}
