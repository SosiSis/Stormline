import type { IntervalMiles, Place, PlanRequestBody } from '../types/api';

export const MAX_LOAD_LB = 100_000;
export const MAX_FUTURE_DAYS = 14;

export interface TripFormValues {
  origin: Place | null;
  destination: Place | null;
  departure: string; // datetime-local value
  loadWeightLb: string;
  intervalMiles: IntervalMiles;
}

export type TripFormErrors = Partial<Record<'origin' | 'destination' | 'departure' | 'loadWeightLb', string>>;

export interface ValidationResult {
  errors: TripFormErrors;
  body: PlanRequestBody | null;
}

export function validateTrip(v: TripFormValues, now: Date = new Date()): ValidationResult {
  const errors: TripFormErrors = {};

  if (!v.origin) errors.origin = 'Choose a starting point from the list.';
  if (!v.destination) errors.destination = 'Choose a destination from the list.';
  if (v.origin && v.destination && v.origin.lat === v.destination.lat && v.origin.lon === v.destination.lon) {
    errors.destination = 'Destination must differ from the starting point.';
  }

  const departure = new Date(v.departure);
  if (!v.departure || Number.isNaN(departure.getTime())) {
    errors.departure = 'Enter a departure date and time.';
  } else if (departure.getTime() < now.getTime() - 6 * 3_600_000) {
    errors.departure = 'Departure is in the past.';
  } else if (departure.getTime() > now.getTime() + MAX_FUTURE_DAYS * 86_400_000) {
    errors.departure = `Forecasts only reach ${MAX_FUTURE_DAYS} days ahead.`;
  }

  const weight = Number(v.loadWeightLb);
  if (!v.loadWeightLb.trim() || !Number.isInteger(weight) || weight < 1) {
    errors.loadWeightLb = 'Enter the load weight in whole pounds.';
  } else if (weight > MAX_LOAD_LB) {
    errors.loadWeightLb = `Maximum is ${MAX_LOAD_LB.toLocaleString('en-US')} lb.`;
  }

  if (Object.keys(errors).length > 0 || !v.origin || !v.destination) return { errors, body: null };
  return {
    errors,
    body: {
      origin: v.origin,
      destination: v.destination,
      departure_time: departure.toISOString(),
      load_weight_lb: weight,
      interval_miles: v.intervalMiles,
    },
  };
}
