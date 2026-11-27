import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Checkpoint, RouteResult } from '../types/api';
import { DetailsPanel } from './DetailsPanel';
import { FindingsAssistant } from './FindingsAssistant';
import { HeatmapDock } from './HeatmapDock';
import { RiskBar } from './RiskBar';
import { Sidebar } from './Sidebar';
import { TripForm } from './TripForm';

vi.mock('../api/endpoints', () => ({
  searchPlaces: vi.fn(async (q: string) => [
    { label: `${q} City, Nebraska`, lat: 41.2, lon: -96 },
    { label: `${q} Falls, Iowa`, lat: 42.5, lon: -92.4 },
  ]),
}));

const wrap = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

describe('RiskBar', () => {
  it('describes miles per level for assistive tech and skips empty levels', () => {
    render(<RiskBar milesByLevel={{ low: 300, moderate: 0, high: 40, severe: 10, no_travel: 0 }} />);
    expect(screen.getByRole('img')).toHaveAccessibleName(/Low 300 mi, High 40 mi, Severe 10 mi/);
    expect(document.querySelectorAll('.riskbar__seg')).toHaveLength(3);
  });
});

describe('TripForm', () => {
  it('shows validation errors and does not submit an empty form', async () => {
    const onSubmit = vi.fn();
    wrap(<TripForm onSubmit={onSubmit} loading={false} />);
    await userEvent.click(screen.getByRole('button', { name: /find safest route/i }));
    expect(screen.getByText(/choose a starting point/i)).toBeInTheDocument();
    expect(screen.getByText(/choose a destination/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits a typed request once both places are chosen from suggestions', async () => {
    const onSubmit = vi.fn();
    wrap(<TripForm onSubmit={onSubmit} loading={false} />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('From'), 'Omaha');
    await user.click(await screen.findByRole('option', { name: /Omaha City/ }));
    await user.type(screen.getByLabelText('To'), 'Des');
    await user.click(await screen.findByRole('option', { name: /Des Falls/ }));
    await user.click(screen.getByRole('radio', { name: '50 mi' }));
    await user.click(screen.getByRole('button', { name: '35k' }));
    await user.click(screen.getByRole('button', { name: /find safest route/i }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      origin: { label: 'Omaha City, Nebraska' },
      destination: { label: 'Des Falls, Iowa' },
      load_weight_lb: 35000,
      interval_miles: 50,
    });
  });

  it('prevents native form navigation and retains the departure while planning', () => {
    const { rerender } = wrap(<TripForm onSubmit={vi.fn()} loading={false} />);
    const departure = screen.getByLabelText('Departure');
    fireEvent.change(departure, { target: { value: '2030-01-02T13:45' } });

    const form = departure.closest('form');
    expect(form).not.toBeNull();
    const submitEvent = new Event('submit', { bubbles: true, cancelable: true });
    act(() => form?.dispatchEvent(submitEvent));

    expect(submitEvent.defaultPrevented).toBe(true);
    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <TripForm onSubmit={vi.fn()} loading />
      </QueryClientProvider>,
    );
    expect(screen.getByLabelText('Departure')).toHaveValue('2030-01-02T13:45');
  });

  it('disables submit while loading', () => {
    wrap(<TripForm onSubmit={vi.fn()} loading />);
    expect(screen.getByRole('button', { name: /checking forecasts/i })).toBeDisabled();
  });
});

const cp = (index: number, risk: Checkpoint['risk']): Checkpoint => ({
  index, distance_mi: index * 25, lat: 40, lon: -100, eta: '2030-01-01T15:00:00Z', wind_mph: 20, rain_in_hr: 0,
  snow_in_hr: 0, risk, risk_label: risk, reasons: [], forecast_clamped: false,
});
const route: RouteResult = {
  id: 'r1', label: 'Route A', tags: ['Fastest'], distance_mi: 300, duration_s: 18000,
  departure_time: '2030-01-01T10:00:00Z', arrival_time: '2030-01-01T15:00:00Z', polyline: '',
  risk: { max_level: 'high', avg_score: 0.5, blocked: false, miles_by_level: { low: 250, moderate: 0, high: 50, severe: 0, no_travel: 0 } },
  segments: [], checkpoints: [cp(0, 'low'), cp(1, 'high'), cp(2, 'low')],
};

describe('DetailsPanel', () => {
  it('lists checkpoints, can filter to elevated risk, and reports clicks', async () => {
    const onCheckpoint = vi.fn();
    render(<DetailsPanel route={route} loadWeightLb={40000} activeIndex={null} onCheckpoint={onCheckpoint} onClose={vi.fn()} />);
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(4); // header + 3
    await userEvent.click(screen.getByLabelText(/elevated risk only/i));
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    await userEvent.click(within(table).getByRole('button', { name: '25' }));
    expect(onCheckpoint).toHaveBeenCalledWith(expect.objectContaining({ index: 1 }));
  });

  it('lets the route details card collapse independently', async () => {
    const onClose = vi.fn();
    render(<DetailsPanel route={route} loadWeightLb={40000} activeIndex={null} onCheckpoint={vi.fn()} onClose={onClose} />);

    await userEvent.click(screen.getByRole('button', { name: 'Collapse route details' }));

    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('Sidebar', () => {
  it('lets the trip planner card collapse independently', async () => {
    const onClose = vi.fn();
    wrap(<Sidebar plan={undefined} loading={false} error={null} selectedId={null} onSubmit={vi.fn()} onSelect={vi.fn()} onClose={onClose} />);

    await userEvent.click(screen.getByRole('button', { name: 'Collapse trip planner' }));

    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('HeatmapDock', () => {
  const props = { start: '2030-01-01T10:00:00Z', maxHour: 48, hour: 6, onHour: vi.fn(), onVisible: vi.fn(), visible: true, playing: false, onPlaying: vi.fn(), status: 'ready' as const, mapOnly: false };

  it('drives the hour from the slider', () => {
    const onHour = vi.fn();
    render(<HeatmapDock {...props} onHour={onHour} />);
    const slider = screen.getByRole('slider', { name: /forecast hour/i });
    expect(slider).toHaveAttribute('max', '48');
    expect(screen.getByText('+6h after departure')).toBeInTheDocument();
    expect(screen.getByText('Colors show wind, rain, or snow risk along your route at the selected time')).toBeInTheDocument();
    fireEvent.change(slider, { target: { value: '7' } });
    expect(onHour).toHaveBeenCalledWith(7);
  });

  it('shows the heatmap legend only when panels are collapsed in map-only mode', () => {
    const { rerender } = render(<HeatmapDock {...props} />);
    expect(screen.queryByLabelText('Heatmap legend')).not.toBeInTheDocument();
    rerender(<HeatmapDock {...props} mapOnly />);
    expect(screen.getByLabelText('Heatmap legend')).toBeInTheDocument();
    rerender(<HeatmapDock {...props} mapOnly={false} />);
    expect(screen.queryByLabelText('Heatmap legend')).not.toBeInTheDocument();
  });

  it('shows loading and error states without a slider', () => {
    const { rerender } = render(<HeatmapDock {...props} status="loading" />);
    expect(screen.getByText(/loading 48-hour forecast/i)).toBeInTheDocument();
    rerender(<HeatmapDock {...props} status="error" />);
    expect(screen.getByText(/unavailable/i)).toBeInTheDocument();
    expect(screen.queryByRole('slider')).toBeNull();
  });
});

describe('FindingsAssistant', () => {
  it('explains the selected route risk and points to a notable checkpoint', async () => {
    render(
      <FindingsAssistant
        route={route}
        recommendation={{ route_id: 'r1', reasons: ['Fewer high-risk miles than Route B.'], warnings: ['Forecast coverage is limited.'] }}
        recommendedRouteLabel="Route A"
        isRecommended
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Explain route findings' }));

    expect(screen.getByRole('heading', { name: 'Why this route?' })).toBeInTheDocument();
    expect(
      screen.getByText((_text, element) => element?.tagName === 'P' && Boolean(element.textContent?.includes('Route A has a high peak risk'))),
    ).toBeInTheDocument();
    expect(screen.getByText(/Mile 25 · high/)).toBeInTheDocument();
    expect(screen.getByText(/50 mi at high risk/)).toBeInTheDocument();
    expect(screen.getByText('Fewer high-risk miles than Route B.')).toBeInTheDocument();
    expect(screen.getByText('Forecast coverage is limited.')).toBeInTheDocument();
  });

  it('warns when the route contains no-travel conditions', async () => {
    const blockedRoute: RouteResult = {
      ...route,
      risk: {
        ...route.risk,
        max_level: 'no_travel',
        blocked: true,
        miles_by_level: { ...route.risk.miles_by_level, no_travel: 10 },
      },
      checkpoints: [cp(1, 'no_travel')],
    };
    render(
      <FindingsAssistant
        route={blockedRoute}
        recommendation={{ route_id: 'r1', reasons: [], warnings: [] }}
        isRecommended={false}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Explain route findings' }));

    expect(screen.getByText(/No-travel weather is forecast along this route/)).toBeInTheDocument();
  });
});
