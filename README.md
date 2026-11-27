# Stormline — weather-aware truck routing

React + TypeScript frontend, Django + DRF backend. Enter origin, destination, departure time and load weight;
Stormline generates three routes, forecasts the weather **at the time the truck reaches each checkpoint**,
scores every checkpoint with the brief's risk rules, recommends the best route, and shows a 0–48 h weather
heatmap along the trip corridor on a full-screen map.

```
backend/    Django API (stateless, no database)
  routing/domain/     pure logic: risk rules, checkpoints, metrics, recommendation, geometry
  routing/services/   OSRM routes, Open-Meteo weather, Photon geocoding, planner (orchestration)
  routing/tests/      92 tests
frontend/   Vite + React 18 + TypeScript (strict) + Leaflet
  src/lib/            pure helpers (polyline, geo, validation, heatmap)    src/components/   UI
  src/api/ hooks/ types/                                                  37 tests (Vitest + Testing Library)
```

## Run locally
```bash
# API  (http://localhost:8000)
cd backend && python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
DJANGO_DEBUG=1 python manage.py runserver

# UI   (http://localhost:5173, proxies /api to :8000)
cd frontend && npm install && npm run dev
```
Or `docker compose up --build` → http://localhost:8080.

Tests / quality: `cd backend && pytest && ruff check . && mypy routing config` · `cd frontend && npm test && npm run typecheck && npm run lint`.

## Third-party services (no API keys needed)
| Need | Service | Notes |
|---|---|---|
| Routing | OSRM (`router.project-osrm.org`) | Public demo server: fine for review, self-host or swap for production (`OSRM_BASE_URL`). |
| Weather | Open-Meteo hourly forecast | wind (mph), rain+showers (in/hr), snowfall (in/hr); multi-location batching; 15 min cache. |
| Geocoding | Photon (OSM) | Built for search-as-you-type. |

Each sits behind a `Protocol` (`RouteProvider`, `WeatherProvider`, `Geocoder`), so swapping providers touches one file.

## How it works
1. **Three routes.** OSRM `alternatives` first. If it returns fewer than three, the provider probes via-point detours
   pushed sideways from the route midpoint, discards near-duplicates (>90 % shared grid cells) and detours >1.6× slower.
2. **Checkpoints** every 10 / 25 / 50 mi (user's choice) plus the destination. ETA = departure + duration × fraction of
   distance (route duration × 1.1 truck factor, configurable).
3. **Weather at ETA.** One batched forecast call per trip; each checkpoint takes the nearest forecast hour to *its own ETA*.
   ETAs beyond the forecast window are clamped and flagged.
4. **Risk** (`domain/risk.py`): wind / rain / snow classified independently; checkpoint risk = worst of the three, then load rules:
   ≥55 mph → No Travel; 45–54 mph and >30,000 lb → No Travel; 35–44 mph and >40,000 lb → Severe.
   Band edges are lower-inclusive (a value exactly on a shared edge takes the higher risk); No Travel is `>=55` for wind and
   `>1.00` / `>3.0` for rain / snow, as written.
5. **Miles per level.** Each checkpoint owns the stretch halfway to its neighbours, so segments tile the route exactly.
6. **Recommendation** (`domain/recommend.py`): lexicographic on fewest Severe miles → fewest High miles → lowest
   distance-weighted average risk → shortest time. Routes crossing No-Travel conditions rank behind any route that avoids
   them. Each criterion is bucketed (1 mi, 0.05 risk points, 5 min) so sub-mile noise doesn't override a large time
   saving; the API returns a plain-English reason per alternative.
7. **Heatmap.** `POST /api/heatmap` samples a corridor (every ≥20 mi along each route, ±15 mi either side, capped at 320
   points) and returns 49 hourly intensities per point. Intensity is the worst parameter, continuous across the same risk
   bands. The slider only swaps data on a canvas layer, so scrubbing never hits the network.

## API
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/geocode?q=` | place suggestions |
| POST | `/api/plan` | `{origin, destination, departure_time, load_weight_lb, interval_miles}` → routes, checkpoints, risk, recommendation |
| POST | `/api/heatmap` | `{polylines[], departure_time, hours}` → hourly corridor intensities |
| GET | `/api/health` | liveness |

Errors: `400` field validation, `422 no_route`, `502 upstream_error`.

## UI notes
Map is full-viewport; the dark planner rail, route details card and heatmap dock float over it. **Map only** hides the
panels; the corner button uses the browser Fullscreen API. Selected route is coloured by risk with checkpoint dots
(hover for ETA and weather); other routes are grey and clickable. Geometry is decoded once, drawn on canvas.

## Deploy
Backend: any WSGI host (`render.yaml` blueprint and `backend/Dockerfile` included). Set `DJANGO_SECRET_KEY`,
`DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`. Frontend: static host (Vercel/Netlify/Render) with `VITE_API_URL`
pointing at the API, build `npm run build`, output `dist`.

## Assumptions and limits
- Constant average speed per route; no traffic, hours-of-service or truck restrictions (OSRM uses a car profile).
- Times display in the browser's time zone; the API speaks UTC.
- Departure window: 6 h ago to 14 days ahead (forecast horizon). Load limit 100,000 lb.
- Wind uses sustained speed; set `WEATHER_WIND_FIELD=wind_gusts_10m` for a more conservative reading.
- Heatmap intensity is weather-only (not load-adjusted); checkpoint risk is load-adjusted.
- Mobile layout is functional (stacked panels, details card hidden) but desktop is the primary target.

