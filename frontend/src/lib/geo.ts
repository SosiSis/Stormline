import type { LatLng } from './polyline';

export const EARTH_RADIUS_MI = 3958.7613; // keep in sync with backend/routing/domain/geometry.py

const rad = (d: number): number => (d * Math.PI) / 180;

export function haversineMiles(a: LatLng, b: LatLng): number {
  const dLat = rad(b[0] - a[0]);
  const dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_MI * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function cumulativeMiles(path: readonly LatLng[]): number[] {
  const cum: number[] = [0];
  for (let i = 1; i < path.length; i++) {
    cum.push((cum[i - 1] ?? 0) + haversineMiles(path[i - 1] as LatLng, path[i] as LatLng));
  }
  return cum;
}

/** Position `miles` along the path (clamped to its ends). */
export function pointAt(path: readonly LatLng[], cum: readonly number[], miles: number): LatLng {
  const last = path.length - 1;
  if (miles <= 0) return path[0] as LatLng;
  if (miles >= (cum[last] ?? 0)) return path[last] as LatLng;
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((cum[mid] ?? 0) <= miles) lo = mid;
    else hi = mid;
  }
  const a = path[lo] as LatLng;
  const b = path[hi] as LatLng;
  const span = (cum[hi] ?? 0) - (cum[lo] ?? 0);
  const t = span > 0 ? (miles - (cum[lo] ?? 0)) / span : 0;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Sub-path between two distances along the route. */
export function slicePath(
  path: readonly LatLng[],
  cum: readonly number[],
  startMi: number,
  endMi: number,
): LatLng[] {
  const out: LatLng[] = [pointAt(path, cum, startMi)];
  for (let i = 0; i < path.length; i++) {
    const d = cum[i] ?? 0;
    if (d > startMi && d < endMi) out.push(path[i] as LatLng);
  }
  out.push(pointAt(path, cum, endMi));
  return out;
}
