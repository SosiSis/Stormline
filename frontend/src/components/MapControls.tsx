import type { Map as LeafletMap } from 'leaflet';

interface Props {
  map: LeafletMap | null;
  focus: boolean;
  onToggleFocus: () => void;
  fullscreen: { active: boolean; supported: boolean; toggle: () => void };
}

const icon = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

export function MapControls({ map, focus, onToggleFocus, fullscreen }: Props) {
  return (
    <div className="map-controls">
      <div className="map-controls__group">
        <button type="button" className="map-btn" aria-label="Zoom in" onClick={() => map?.zoomIn()}>
          <svg {...icon}><path d="M12 5v14M5 12h14" /></svg>
        </button>
        <button type="button" className="map-btn" aria-label="Zoom out" onClick={() => map?.zoomOut()}>
          <svg {...icon}><path d="M5 12h14" /></svg>
        </button>
      </div>
      <div className="map-controls__group">
        <button
          type="button"
          className="map-btn"
          aria-pressed={focus}
          aria-label={focus ? 'Show panels' : 'Hide panels (map only)'}
          title={focus ? 'Show panels' : 'Map only'}
          onClick={onToggleFocus}
        >
          <svg {...icon}><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16" /></svg>
        </button>
        {fullscreen.supported && (
          <button
            type="button"
            className="map-btn"
            aria-pressed={fullscreen.active}
            aria-label={fullscreen.active ? 'Exit full screen' : 'Enter full screen'}
            onClick={fullscreen.toggle}
          >
            {fullscreen.active ? (
              <svg {...icon}><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /></svg>
            ) : (
              <svg {...icon}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
