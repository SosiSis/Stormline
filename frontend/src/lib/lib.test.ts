import { describe, expect, it } from 'vitest';
import { addHours, formatDuration, formatMiles, nextQuarterHour, toLocalInputValue } from './format';
import { cumulativeMiles, haversineMiles, pointAt, slicePath } from './geo';
import { heatPointsAtHour, heatRadiusPx } from './heatmap';
import { decodePolyline } from './polyline';
import { scoreToLevel } from './risk';
import { buildColoredPaths } from './segments';

describe('decodePolyline', () => {
  it('decodes the canonical Google example', () => {
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
      [38.5, -120.2],
      [40.7, -120.95],
      [43.252, -126.453],
    ]);
  });
  it('returns [] for an empty string', () => {
    expect(decodePolyline('')).toEqual([]);
  });
});

describe('geo', () => {
  it('matches the backend: 1 degree of latitude ≈ 69.09 mi', () => {
    expect(haversineMiles([40, -100], [41, -100])).toBeCloseTo(69.09, 1);
  });
  const path: [number, number][] = [[0, 0], [0, 1], [0, 2]];
  const cum = cumulativeMiles(path);
  it('interpolates points along the path and clamps at the ends', () => {
    const mid = pointAt(path, cum, (cum[2] as number) / 2);
    expect(mid[1]).toBeCloseTo(1, 5);
    expect(pointAt(path, cum, -1)).toEqual([0, 0]);
    expect(pointAt(path, cum, 1e6)).toEqual([0, 2]);
  });
  it('slices a sub-path with interpolated endpoints', () => {
    const total = cum[2] as number;
    const s = slicePath(path, cum, total * 0.25, total * 0.75);
    expect(s).toHaveLength(3);
    expect(s[0]?.[1]).toBeCloseTo(0.5, 5);
    expect(s[2]?.[1]).toBeCloseTo(1.5, 5);
  });
  it('builds one coloured path per risk segment, tiling the route', () => {
    const total = cum[2] as number;
    const out = buildColoredPaths(path, cum, [
      { start_mi: 0, end_mi: total / 2, risk: 'low' },
      { start_mi: total / 2, end_mi: total, risk: 'severe' },
    ]);
    expect(out.map((o) => o.risk)).toEqual(['low', 'severe']);
    expect(out[0]?.positions.at(-1)).toEqual(out[1]?.positions[0]);
  });
});

describe('format', () => {
  it('formats durations', () => {
    expect(formatDuration(45 * 60)).toBe('45m');
    expect(formatDuration(2 * 3600)).toBe('2h');
    expect(formatDuration(6 * 3600 + 12 * 60)).toBe('6h 12m');
  });
  it('formats miles', () => {
    expect(formatMiles(1234.4)).toBe('1,234 mi');
    expect(formatMiles(7.26)).toBe('7.3 mi');
  });
  it('rounds departure up to the next quarter hour', () => {
    const d = nextQuarterHour(new Date(2030, 0, 1, 10, 2, 30));
    expect([d.getHours(), d.getMinutes()]).toEqual([10, 15]);
    expect(toLocalInputValue(d)).toBe('2030-01-01T10:15');
  });
  it('adds hours', () => {
    expect(addHours('2030-01-01T00:00:00Z', 5).toISOString()).toBe('2030-01-01T05:00:00.000Z');
  });
});

describe('heatmap helpers', () => {
  const points = [
    { lat: 1, lon: 2, v: [0, 50, 100] },
    { lat: 3, lon: 4, v: [0, 0, 20] },
  ];
  it('returns only non-zero intensities scaled to 0-1', () => {
    expect(heatPointsAtHour(points, 0)).toEqual([]);
    expect(heatPointsAtHour(points, 1)).toEqual([[1, 2, 0.5]]);
    expect(heatPointsAtHour(points, 2)).toEqual([[1, 2, 1], [3, 4, 0.2]]);
  });
  it('clamps an out-of-range hour to the last value', () => {
    expect(heatPointsAtHour(points, 99)).toHaveLength(2);
  });
  it('grows the radius with zoom within sane bounds', () => {
    expect(heatRadiusPx(8, 40)).toBeGreaterThan(heatRadiusPx(5, 40));
    expect(heatRadiusPx(3, 40)).toBeGreaterThanOrEqual(14);
    expect(heatRadiusPx(18, 40)).toBeLessThanOrEqual(90);
  });
});

describe('risk', () => {
  it('maps a 0-4 score to the nearest level', () => {
    expect(scoreToLevel(0.2)).toBe('low');
    expect(scoreToLevel(1.6)).toBe('high');
    expect(scoreToLevel(9)).toBe('no_travel');
  });
});
