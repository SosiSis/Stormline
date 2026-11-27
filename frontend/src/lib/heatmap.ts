import type { HeatPoint } from '../types/api';

export type HeatTuple = [number, number, number];

/** Intensity (0-1) of every corridor point at an hour offset. */
export function heatPointsAtHour(points: readonly HeatPoint[], hour: number): HeatTuple[] {
  const out: HeatTuple[] = [];
  for (const p of points) {
    const v = p.v[Math.min(hour, p.v.length - 1)] ?? 0;
    if (v > 0) out.push([p.lat, p.lon, v / 100]);
  }
  return out;
}

/**
 * Pixel radius so neighbouring samples (~`spacingMi` apart) blend into one surface at any zoom.
 * Web-mercator metres per pixel = 156543 * cos(lat) / 2^zoom.
 */
export function heatRadiusPx(zoom: number, latitude: number, spacingMi = 20): number {
  const metresPerPx = (156543.03 * Math.cos((latitude * Math.PI) / 180)) / 2 ** zoom;
  const px = (spacingMi * 1609.344 * 1.3) / metresPerPx;
  return Math.round(Math.min(90, Math.max(14, px)));
}
