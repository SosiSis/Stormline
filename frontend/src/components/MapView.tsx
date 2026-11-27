import L from 'leaflet';
import 'leaflet.heat';
import { maplibreGL } from '@maplibre/maplibre-gl-leaflet';
import { setWorkerUrl, type Map as MapLibreMap } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, Marker, Pane, Polyline, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import type { DecodedRoute } from '../hooks/useDecodedRoutes';
import { formatDateTime, formatDuration } from '../lib/format';
import { heatPointsAtHour, heatRadiusPx } from '../lib/heatmap';
import type { LatLng } from '../lib/polyline';
import { riskColor } from '../lib/risk';
import type { Checkpoint, HeatPoint } from '../types/api';

setWorkerUrl(workerUrl);

export interface FitPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface Props {
  routes: DecodedRoute[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  fitKey: string | undefined;
  padding: FitPadding;
  heatPoints: HeatPoint[] | undefined;
  heatHour: number;
  heatVisible: boolean;
  activeCheckpoint: { routeId: string; index: number; nonce: number } | null;
  onCheckpoint: (cp: Checkpoint) => void;
  endpointLabels: { origin: string; destination: string } | null;
  onMapReady: (map: L.Map) => void;
}

const HEAT_GRADIENT = {
  0.0: 'rgba(46,158,106,0)',
  0.15: 'rgba(46,158,106,0.55)',
  0.3: '#e2c02e',
  0.55: '#f08a24',
  0.75: '#e03e3e',
  1.0: '#6d1f4f',
};

const pin = (kind: 'origin' | 'dest') =>
  L.divIcon({
    className: 'pin-wrap',
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    html: `<span class="pin pin--${kind}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${
      kind === 'origin' ? 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8' : 'M5 21V4M5 4h12l-2 4 2 4H5'
    }"/></svg></span>`,
  });
const ORIGIN_ICON = pin('origin');
const DEST_ICON = pin('dest');
const BASEMAP_ATTRIBUTION =
  '&copy; <a href="https://openfreemap.org/">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function containsNameProperty(value: unknown): boolean {
  if (typeof value === 'string') return value === 'name' || value.startsWith('name:');
  return Array.isArray(value) && value.some(containsNameProperty);
}

function EnglishBasemap() {
  const map = useMap();

  useEffect(() => {
    const layer = maplibreGL({
      style: 'https://tiles.openfreemap.org/styles/liberty',
      interactive: false,
      attributionControl: false,
    });
    layer.addTo(map);
    map.attributionControl?.addAttribution(BASEMAP_ATTRIBUTION);

    const maplibreMap: MapLibreMap = layer.getMaplibreMap();
    const setEnglishLabels = () => {
      for (const styleLayer of maplibreMap.getStyle().layers) {
        if (styleLayer.type !== 'symbol') continue;
        const textField = styleLayer.layout?.['text-field'];
        if (textField !== undefined && containsNameProperty(textField)) {
          maplibreMap.setLayoutProperty(styleLayer.id, 'text-field', [
            'coalesce',
            ['get', 'name:en'],
            ['get', 'name:latin'],
          ]);
        }
      }
    };

    if (maplibreMap.isStyleLoaded()) setEnglishLabels();
    else maplibreMap.once('load', setEnglishLabels);

    return () => {
      maplibreMap.off('load', setEnglishLabels);
      layer.remove();
      map.attributionControl?.removeAttribution(BASEMAP_ATTRIBUTION);
    };
  }, [map]);

  return null;
}

function MapBridge({ onReady }: { onReady: (m: L.Map) => void }) {
  const map = useMap();
  useEffect(() => onReady(map), [map, onReady]);
  return null;
}

function FitToRoutes({ routes, fitKey, padding }: Pick<Props, 'routes' | 'fitKey' | 'padding'>) {
  const map = useMap();
  const paddingRef = useRef(padding);
  paddingRef.current = padding;
  const routesRef = useRef(routes);
  routesRef.current = routes;

  useEffect(() => {
    if (!fitKey || routesRef.current.length === 0) return;
    const bounds = L.latLngBounds(routesRef.current.flatMap((r) => r.path));
    const size = map.getSize();
    if (!bounds.isValid() || size.x <= 0 || size.y <= 0) return;
    const p = paddingRef.current;
    const scale = Math.min(1, (size.x * 0.8) / (p.left + p.right), (size.y * 0.8) / (p.top + p.bottom));
    map.fitBounds(bounds, {
      paddingTopLeft: [p.left * scale, p.top * scale],
      paddingBottomRight: [p.right * scale, p.bottom * scale],
      animate: true,
    });
  }, [map, fitKey]);
  return null;
}

function FlyToCheckpoint({ target, routes }: { target: Props['activeCheckpoint']; routes: DecodedRoute[] }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    const cp = routes.find((r) => r.route.id === target.routeId)?.route.checkpoints[target.index];
    if (cp) map.flyTo([cp.lat, cp.lon], Math.max(map.getZoom(), 8), { duration: 0.7 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to a new selection (nonce)
  }, [map, target?.nonce]);
  return null;
}

function HeatLayer({ points, hour, visible }: { points: HeatPoint[] | undefined; hour: number; visible: boolean }) {
  const map = useMap();
  const layer = useRef<L.HeatLayer | null>(null);
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });

  useEffect(() => {
    layer.current = L.heatLayer([], { max: 1, maxZoom: 1, minOpacity: 0.05, gradient: HEAT_GRADIENT });
    return () => {
      layer.current?.remove();
      layer.current = null;
    };
  }, []);

  const tuples = useMemo(() => (points ? heatPointsAtHour(points, hour) : []), [points, hour]);

  useEffect(() => {
    const l = layer.current;
    if (!l) return;
    if (!points) {
      if (map.hasLayer(l)) map.removeLayer(l);
      return;
    }
    if (!map.hasLayer(l)) map.addLayer(l);
    const radius = heatRadiusPx(zoom, map.getCenter().lat);
    l.setOptions({ radius, blur: Math.round(radius * 0.8) });
    l.setLatLngs(visible ? tuples : []);
  }, [map, visible, points, tuples, zoom]);

  return null;
}

export function MapView(props: Props) {
  const { routes, selectedId, onSelect, heatPoints, heatHour, heatVisible, activeCheckpoint, onCheckpoint } = props;
  const selected = routes.find((r) => r.route.id === selectedId);
  const first = routes[0];
  const endpoints = first ? { start: first.path[0] as LatLng, end: first.path[first.path.length - 1] as LatLng } : null;

  return (
    <MapContainer
      className="map"
      center={[39.5, -98.35]}
      zoom={4}
      minZoom={3}
      zoomControl={false}
      preferCanvas
      worldCopyJump
    >
      <EnglishBasemap />
      <MapBridge onReady={props.onMapReady} />
      <FitToRoutes routes={routes} fitKey={props.fitKey} padding={props.padding} />
      <FlyToCheckpoint target={activeCheckpoint} routes={routes} />
      <HeatLayer points={heatPoints} hour={heatHour} visible={heatVisible} />

      <Pane name="routes" style={{ zIndex: 450 }}>
        {routes
          .filter((r) => r.route.id !== selectedId)
          .map((r) => (
            <Polyline
              key={`${r.route.id}-alt`}
              pane="routes"
              positions={r.path}
              pathOptions={{ color: '#7b818a', weight: 5, opacity: 0.8, lineCap: 'round' }}
              eventHandlers={{ click: () => onSelect(r.route.id) }}
            >
              <Tooltip sticky>
                {r.route.label}: {formatDuration(r.route.duration_s)}. Click to compare.
              </Tooltip>
            </Polyline>
          ))}

        {selected && (
          <>
            <Polyline
              key={`${selected.route.id}-casing`}
              pane="routes"
              positions={selected.path}
              interactive={false}
              pathOptions={{ color: '#ffffff', weight: 11, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }}
            />
            {selected.colored.map((c, i) => (
              <Polyline
                key={`${selected.route.id}-seg-${i}`}
                pane="routes"
                positions={c.positions}
                interactive={false}
                pathOptions={{ color: riskColor(c.risk), weight: 6, opacity: 1, lineCap: 'butt', lineJoin: 'round' }}
              />
            ))}
          </>
        )}
      </Pane>

      {selected?.route.checkpoints.map((cp) => {
        const active = activeCheckpoint?.routeId === selected.route.id && activeCheckpoint.index === cp.index;
        return (
          <CircleMarker
            key={`${selected.route.id}-${cp.index}`}
            center={[cp.lat, cp.lon]}
            radius={active ? 9 : 5.5}
            pathOptions={{ color: '#ffffff', weight: 2, fillColor: riskColor(cp.risk), fillOpacity: 1 }}
            eventHandlers={{ click: () => onCheckpoint(cp) }}
          >
            <Tooltip direction="top" offset={[0, -6]}>
              <strong>
                Mile {Math.round(cp.distance_mi)}: {cp.risk_label}
              </strong>
              <br />
              {formatDateTime(cp.eta)}
              <br />
              Wind {Math.round(cp.wind_mph)} mph, rain {cp.rain_in_hr.toFixed(2)}, snow {cp.snow_in_hr.toFixed(1)} in/hr
            </Tooltip>
          </CircleMarker>
        );
      })}

      {endpoints && (
        <Marker position={endpoints.start} icon={ORIGIN_ICON}>
          <Tooltip direction="top" offset={[0, -16]} className="endpoint-tooltip">
            <strong>Start</strong>
            <span>{props.endpointLabels?.origin ?? 'Origin'}</span>
          </Tooltip>
        </Marker>
      )}
      {endpoints && (
        <Marker position={endpoints.end} icon={DEST_ICON}>
          <Tooltip direction="top" offset={[0, -16]} className="endpoint-tooltip">
            <strong>Destination</strong>
            <span>{props.endpointLabels?.destination ?? 'Destination'}</span>
          </Tooltip>
        </Marker>
      )}
    </MapContainer>
  );
}
