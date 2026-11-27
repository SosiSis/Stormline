import type { PlanRequestBody, PlanResponse } from '../types/api';
import { Logo } from './Logo';
import { RouteCard } from './RouteCard';
import { TripForm } from './TripForm';

interface Props {
  plan: PlanResponse | undefined;
  loading: boolean;
  error: string | null;
  selectedId: string | null;
  onSubmit: (body: PlanRequestBody) => void;
  onSelect: (id: string) => void;
  onClose: () => void;
}

export function Sidebar({ plan, loading, error, selectedId, onSubmit, onSelect, onClose }: Props) {
  const recommended = plan?.routes.find((r) => r.id === plan.recommended_route_id);
  return (
    <aside className="sidebar" aria-label="Trip planner">
      <header className="brand">
        <Logo />
        <div>
          <h1 className="brand__name">Stormline</h1>
          <p className="brand__sub">Weather-aware truck routing</p>
        </div>
        <button type="button" className="panel-close panel-close--dark" aria-label="Collapse trip planner" onClick={onClose}>
          ×
        </button>
      </header>

      <div className="sidebar__scroll">
        <TripForm onSubmit={onSubmit} loading={loading} />

        {error && (
          <div className="notice notice--error" role="alert">
            {error}
          </div>
        )}

        {loading && (
          <div className="skeletons" aria-live="polite" aria-busy="true">
            <span className="sr-only">Finding routes and checking forecasts</span>
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton" />
            ))}
          </div>
        )}

        {plan && !loading && (
          <section className="results" aria-label="Route options">
            {recommended && (
              <div className="reco">
                <h2 className="reco__title">Best route: {recommended.label}</h2>
                <ul className="reco__list">
                  {plan.recommendation.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
                {plan.recommendation.warnings.map((w) => (
                  <p key={w} className="reco__warn">
                    {w}
                  </p>
                ))}
              </div>
            )}
            {plan.routes.map((route) => (
              <RouteCard
                key={route.id}
                route={route}
                recommended={route.id === plan.recommended_route_id}
                selected={route.id === selectedId}
                onSelect={() => onSelect(route.id)}
              />
            ))}
          </section>
        )}

        {!plan && !loading && !error && (
          <p className="hint">
            Enter a trip to compare three routes by the weather your truck will actually meet, hour by hour.
          </p>
        )}
      </div>
    </aside>
  );
}
