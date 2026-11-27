import type { RiskLevelKey } from '../types/api';

export const RISK_ORDER: readonly RiskLevelKey[] = ['low', 'moderate', 'high', 'severe', 'no_travel'];

export const RISK_META: Record<RiskLevelKey, { label: string; color: string; rank: number }> = {
  low: { label: 'Low', color: '#2e9e6a', rank: 0 },
  moderate: { label: 'Moderate', color: '#e2c02e', rank: 1 },
  high: { label: 'High', color: '#f08a24', rank: 2 },
  severe: { label: 'Severe', color: '#e03e3e', rank: 3 },
  no_travel: { label: 'No travel', color: '#6d1f4f', rank: 4 },
};

export const riskColor = (k: RiskLevelKey): string => RISK_META[k].color;
export const riskLabel = (k: RiskLevelKey): string => RISK_META[k].label;

/** Nearest risk level for a 0-4 average score. */
export function scoreToLevel(score: number): RiskLevelKey {
  const idx = Math.min(4, Math.max(0, Math.round(score)));
  return RISK_ORDER[idx] ?? 'low';
}
