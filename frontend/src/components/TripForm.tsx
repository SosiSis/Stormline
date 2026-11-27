import { useId, useState, type FormEvent } from 'react';
import { nextQuarterHour, toLocalInputValue } from '../lib/format';
import { validateTrip, type TripFormErrors, type TripFormValues } from '../lib/validation';
import type { IntervalMiles, PlanRequestBody } from '../types/api';
import { PlaceInput } from './PlaceInput';

const INTERVALS: readonly IntervalMiles[] = [10, 25, 50];
const WEIGHT_PRESETS = [20_000, 35_000, 45_000, 80_000] as const;

interface Props {
  onSubmit: (body: PlanRequestBody) => void;
  loading: boolean;
}

export function TripForm({ onSubmit, loading }: Props) {
  const uid = useId();
  const [values, setValues] = useState<TripFormValues>(() => ({
    origin: null,
    destination: null,
    departure: toLocalInputValue(nextQuarterHour()),
    loadWeightLb: '40000',
    intervalMiles: 25,
  }));
  const [errors, setErrors] = useState<TripFormErrors>({});
  const [swaps, setSwaps] = useState(0);

  const set = <K extends keyof TripFormValues>(key: K, value: TripFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key === 'loadWeightLb' ? 'loadWeightLb' : key]: undefined }));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const result = validateTrip(values);
    setErrors(result.errors);
    if (result.body) onSubmit(result.body);
  };

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <div className="form__places">
        <PlaceInput
          key={`from-${swaps}`}
          label="From"
          placeholder="City, address or place"
          value={values.origin}
          onChange={(p) => set('origin', p)}
          error={errors.origin}
        />
        <button
          type="button"
          className="icon-btn form__swap"
          aria-label="Swap origin and destination"
          onClick={() => {
            setValues((v) => ({ ...v, origin: v.destination, destination: v.origin }));
            setSwaps((n) => n + 1);
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" />
          </svg>
        </button>
        <PlaceInput
          key={`to-${swaps}`}
          label="To"
          placeholder="City, address or place"
          value={values.destination}
          onChange={(p) => set('destination', p)}
          error={errors.destination}
        />
      </div>

      <div className="field">
        <label htmlFor={`${uid}-dep`} className="field__label">
          Departure
        </label>
        <input
          id={`${uid}-dep`}
          type="datetime-local"
          className="input"
          value={values.departure}
          aria-invalid={Boolean(errors.departure)}
          onChange={(e) => set('departure', e.target.value)}
        />
        {errors.departure && (
          <p className="field__error" role="alert">
            {errors.departure}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor={`${uid}-w`} className="field__label">
          Load weight (lb)
        </label>
        <input
          id={`${uid}-w`}
          type="number"
          inputMode="numeric"
          min={1}
          step={500}
          className="input"
          value={values.loadWeightLb}
          aria-invalid={Boolean(errors.loadWeightLb)}
          onChange={(e) => set('loadWeightLb', e.target.value)}
        />
        <div className="presets">
          {WEIGHT_PRESETS.map((w) => (
            <button
              key={w}
              type="button"
              className="preset"
              aria-pressed={Number(values.loadWeightLb) === w}
              onClick={() => set('loadWeightLb', String(w))}
            >
              {w / 1000}k
            </button>
          ))}
        </div>
        {errors.loadWeightLb && (
          <p className="field__error" role="alert">
            {errors.loadWeightLb}
          </p>
        )}
      </div>

      <fieldset className="field segmented-field">
        <legend className="field__label">Check weather every</legend>
        <div className="segmented" role="radiogroup">
          {INTERVALS.map((mi) => (
            <label key={mi} className="segmented__opt">
              <input
                type="radio"
                name={`${uid}-interval`}
                value={mi}
                checked={values.intervalMiles === mi}
                onChange={() => set('intervalMiles', mi)}
              />
              <span>{mi} mi</span>
            </label>
          ))}
        </div>
      </fieldset>

      <button type="submit" className="btn btn--primary" disabled={loading}>
        {loading ? 'Checking forecasts…' : 'Find safest route'}
      </button>
    </form>
  );
}
