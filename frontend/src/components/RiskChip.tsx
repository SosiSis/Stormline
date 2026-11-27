import { RISK_META } from '../lib/risk';
import type { RiskLevelKey } from '../types/api';

export function RiskChip({ level, label }: { level: RiskLevelKey; label?: string }) {
  const meta = RISK_META[level];
  return (
    <span className="chip" style={{ ['--chip' as string]: meta.color }}>
      <span className="chip__dot" aria-hidden="true" />
      {label ?? meta.label}
    </span>
  );
}
