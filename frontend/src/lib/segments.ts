import type { RiskLevelKey, RiskSegment } from '../types/api';
import { slicePath } from './geo';
import type { LatLng } from './polyline';

export interface ColoredPath {
  risk: RiskLevelKey;
  positions: LatLng[];
}

export function buildColoredPaths(
  path: readonly LatLng[],
  cum: readonly number[],
  segments: readonly RiskSegment[],
): ColoredPath[] {
  return segments.map((s) => ({ risk: s.risk, positions: slicePath(path, cum, s.start_mi, s.end_mi) }));
}
