import { useState } from 'react';
import { formatTime } from '../lib/format';
import { RISK_META, RISK_ORDER } from '../lib/risk';
import type { PlanResponse, RouteResult } from '../types/api';

interface Props {
  route: RouteResult;
  recommendation: PlanResponse['recommendation'];
  recommendedRouteLabel?: string;
  isRecommended: boolean;
}

export function FindingsAssistant({ route, recommendation, recommendedRouteLabel, isRecommended }: Props) {
  const [open, setOpen] = useState(false);
  const notableCheckpoint = route.checkpoints
    .filter((checkpoint) => checkpoint.risk !== 'low')
    .sort((a, b) => RISK_META[b.risk].rank - RISK_META[a.risk].rank || a.distance_mi - b.distance_mi)[0];
  const highestMileageLevel = [...RISK_ORDER].reverse().find((level) => route.risk.miles_by_level[level] > 0);
  const elevatedMiles = RISK_ORDER.slice(2).reduce((total, level) => total + route.risk.miles_by_level[level], 0);

  return (
    <aside className={`assistant${open ? ' assistant--open' : ''}`} aria-label="Route findings assistant">
      {open && (
        <section className="assistant__panel" aria-labelledby="assistant-title">
          <header className="assistant__head">
            <div>
              <span className="assistant__eyebrow">Route explanation</span>
              <h2 id="assistant-title">Why this route?</h2>
            </div>
            <button type="button" className="assistant__close" aria-label="Close route guide" onClick={() => setOpen(false)}>
              ×
            </button>
          </header>
          <p>
            <strong>{route.label}</strong> has a {RISK_META[route.risk.max_level].label.toLowerCase()} peak risk.
            {' '}About {elevatedMiles.toLocaleString('en-US')} mi are rated high risk or worse.
            {route.risk.blocked
              ? ' No-travel weather is forecast along this route; consider another route or departure time.'
              : ' No no-travel conditions were found for this route.'}
          </p>
          {recommendation.reasons.length > 0 && (
            <div className="assistant__finding">
              <span className="assistant__finding-title">
                {isRecommended ? 'Why this route was recommended' : `Why ${recommendedRouteLabel ?? 'the recommended route'} was recommended`}
              </span>
              <ul>
                {recommendation.reasons.map((reason) => <li key={reason}>{reason}</li>)}
              </ul>
            </div>
          )}
          {recommendation.warnings.map((warning) => (
            <p key={warning} className="assistant__note">{warning}</p>
          ))}
          {highestMileageLevel && (
            <p>
              The most serious conditions cover {route.risk.miles_by_level[highestMileageLevel].toLocaleString('en-US')} mi
              {' '}at {RISK_META[highestMileageLevel].label.toLowerCase()} risk.
            </p>
          )}
          {notableCheckpoint ? (
            <div className="assistant__finding">
              <span className="assistant__finding-title">
                Mile {Math.round(notableCheckpoint.distance_mi)} · {notableCheckpoint.risk_label}
              </span>
              <span>ETA {formatTime(notableCheckpoint.eta)}</span>
              {notableCheckpoint.reasons.length > 0 ? (
                <ul>
                  {notableCheckpoint.reasons.slice(0, 3).map((reason) => <li key={reason}>{reason}</li>)}
                </ul>
              ) : (
                <span>Weather risk is elevated at this checkpoint.</span>
              )}
            </div>
          ) : (
            <p>No elevated-risk checkpoints were found. Continue monitoring the forecast before departure.</p>
          )}
          <p className="assistant__note">Risk levels reflect forecast wind, rain, snow, and your truck's load.</p>
        </section>
      )}
      <button
        type="button"
        className="assistant__trigger"
        aria-expanded={open}
        aria-label={open ? 'Close route findings assistant' : 'Explain route findings'}
        onClick={() => setOpen((value) => !value)}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3a8 8 0 0 0-4.5 14.6V21l4.5-2 4.5 2v-3.4A8 8 0 0 0 12 3Z" />
          <path d="M9.5 9.5a2.5 2.5 0 1 1 4.2 1.8c-1 .9-1.7 1.1-1.7 2.7M12 17h.01" />
        </svg>
        <span>{open ? 'Hide guide' : 'Explain findings'}</span>
      </button>
    </aside>
  );
}
