import { describe, expect, it } from 'vitest';
import { validateTrip, type TripFormValues } from './validation';

const NOW = new Date('2030-01-01T12:00:00Z');
const base: TripFormValues = {
  origin: { label: 'A', lat: 40, lon: -100 },
  destination: { label: 'B', lat: 41, lon: -90 },
  departure: '2030-01-01T14:00',
  loadWeightLb: '42000',
  intervalMiles: 25,
};

describe('validateTrip', () => {
  it('builds an API body for valid input', () => {
    const r = validateTrip(base, NOW);
    expect(r.errors).toEqual({});
    expect(r.body).toMatchObject({ load_weight_lb: 42000, interval_miles: 25 });
    expect(r.body?.departure_time).toMatch(/Z$/);
  });
  it('requires both places', () => {
    const r = validateTrip({ ...base, origin: null, destination: null }, NOW);
    expect(r.body).toBeNull();
    expect(Object.keys(r.errors)).toEqual(['origin', 'destination']);
  });
  it('rejects identical places', () => {
    expect(validateTrip({ ...base, destination: base.origin }, NOW).errors.destination).toMatch(/differ/);
  });
  it.each([['0'], ['-5'], ['12.5'], [''], ['abc']])('rejects weight %j', (w) => {
    expect(validateTrip({ ...base, loadWeightLb: w }, NOW).errors.loadWeightLb).toBeDefined();
  });
  it('rejects absurd weights', () => {
    expect(validateTrip({ ...base, loadWeightLb: '250000' }, NOW).errors.loadWeightLb).toMatch(/Maximum/);
  });
  it('limits departure to the forecast window', () => {
    expect(validateTrip({ ...base, departure: '2029-12-30T10:00' }, NOW).errors.departure).toMatch(/past/);
    expect(validateTrip({ ...base, departure: '2030-02-20T10:00' }, NOW).errors.departure).toMatch(/14 days/);
    expect(validateTrip({ ...base, departure: '' }, NOW).errors.departure).toBeDefined();
  });
});
