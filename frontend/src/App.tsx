import type { Map as LeafletMap } from 'leaflet';
import { useCallback, useMemo, useState } from 'react';
import { ApiError } from './api/client';
import { DetailsPanel } from './components/DetailsPanel';
import { FindingsAssistant } from './components/FindingsAssistant';
import { HeatmapDock } from './components/HeatmapDock';
import { MapControls } from './components/MapControls';
import { MapView, type FitPadding } from './components/MapView';
import { Sidebar } from './components/Sidebar';
import { HEATMAP_HOURS, useHeatmap } from './hooks/useHeatmap';
import { useDecodedRoutes } from './hooks/useDecodedRoutes';
import { useFullscreen } from './hooks/useFullscreen';
import { usePlanTrip } from './hooks/usePlanTrip';
import type { Checkpoint, PlanRequestBody } from './types/api';

const SIDEBAR_INSET = 404; // sidebar width + gutters
const DETAILS_INSET = 424;

export default function App() {
  const planMutation = usePlanTrip();
  const plan = planMutation.data;
  const routes = useDecodedRoutes(plan);
  const heat = useHeatmap(plan);
  const fullscreen = useFullscreen();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [map, setMap] = useState<LeafletMap | null>(null);
  const [focus, setFocus] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [detailsCollapsed, setDetailsCollapsed] = useState(false);
  const [heatVisible, setHeatVisible] = useState(true);
  const [hour, setHour] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState<{ routeId: string; index: number; nonce: number } | null>(null);
  const [tripPlaces, setTripPlaces] = useState<{ origin: string; destination: string } | null>(null);

  const submit = useCallback(
    (body: PlanRequestBody) => {
      setPlaying(false);
      setActive(null);
      planMutation.mutate(body, {
        onSuccess: (data) => {
          setSelectedId(data.recommended_route_id);
          setHour(0);
          setTripPlaces({ origin: body.origin.label, destination: body.destination.label });
        },
      });
    },
    [planMutation],
  );

  const selected = useMemo(() => routes.find((r) => r.route.id === selectedId), [routes, selectedId]);
  const detailsOpen = Boolean(selected) && !focus && !detailsCollapsed;

  const padding: FitPadding = {
    top: 40,
    bottom: 130,
    left: focus || sidebarCollapsed ? 60 : SIDEBAR_INSET + 20,
    right: detailsOpen ? DETAILS_INSET + 20 : 60,
  };

  const error =
    planMutation.error instanceof ApiError
      ? planMutation.error.message
      : planMutation.error
        ? 'Something went wrong while planning the trip. Please try again.'
        : null;

  const heatStatus = heat.isError ? 'error' : heat.data ? 'ready' : 'loading';

  const selectCheckpoint = useCallback(
    (cp: Checkpoint) => {
      if (selectedId) setActive({ routeId: selectedId, index: cp.index, nonce: Date.now() });
    },
    [selectedId],
  );

  const togglePanels = () => {
    if (focus) {
      setSidebarCollapsed(false);
      setDetailsCollapsed(false);
    }
    setFocus((value) => !value);
  };

  return (
    <div className={`app${focus ? ' app--focus' : ''}${sidebarCollapsed ? ' app--sidebar-collapsed' : ''}${detailsOpen ? ' app--details' : ''}`}>
      <div className="map-layer">
        <MapView
          routes={routes}
          selectedId={selectedId}
          onSelect={setSelectedId}
          fitKey={plan?.id}
          padding={padding}
          heatPoints={heat.data?.points}
          heatHour={hour}
          heatVisible={heatVisible}
          activeCheckpoint={active}
          onCheckpoint={selectCheckpoint}
          endpointLabels={tripPlaces}
          onMapReady={setMap}
        />
      </div>

      <Sidebar
        plan={plan}
        loading={planMutation.isPending}
        error={error}
        selectedId={selectedId}
        onSubmit={submit}
        onClose={() => setSidebarCollapsed(true)}
        onSelect={(id) => {
          setSelectedId(id);
          setActive(null);
        }}
      />

      {detailsOpen && selected && plan && (
        <DetailsPanel
          route={selected.route}
          loadWeightLb={plan.request.load_weight_lb}
          activeIndex={active?.routeId === selected.route.id ? active.index : null}
          onCheckpoint={selectCheckpoint}
          onClose={() => setDetailsCollapsed(true)}
        />
      )}

      <MapControls map={map} focus={focus} onToggleFocus={togglePanels} fullscreen={fullscreen} />

      {focus && selected && plan && (
        <FindingsAssistant
          key={plan.id}
          route={selected.route}
          recommendation={plan.recommendation}
          recommendedRouteLabel={plan.routes.find((route) => route.id === plan.recommended_route_id)?.label}
          isRecommended={selectedId === plan.recommended_route_id}
        />
      )}

      {plan && (
        <HeatmapDock
          start={heat.data?.start}
          maxHour={HEATMAP_HOURS}
          hour={hour}
          onHour={setHour}
          visible={heatVisible}
          onVisible={setHeatVisible}
          playing={playing}
          onPlaying={setPlaying}
          status={heatStatus}
          mapOnly={focus}
        />
      )}
    </div>
  );
}
