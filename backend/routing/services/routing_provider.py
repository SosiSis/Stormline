"""Route generation via OSRM, with a via-point fallback so we reliably return 3 options.

OSRM's `alternatives` often returns fewer than three routes. When that happens we probe
detours through points pushed sideways from the route's midpoint, keep the ones that are
geometrically distinct and not absurdly slower, and use them to fill the gap.
"""

from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Protocol

import polyline
import requests

from ..domain.geometry import (
    bearing_deg,
    cumulative_miles,
    decimate,
    grid_key,
    offset_point,
    point_at,
)
from ..domain.types import LatLon, RouteGeometry
from .errors import NoRouteError, UpstreamError

log = logging.getLogger(__name__)

METERS_PER_MILE = 1609.344
MAX_DETOUR_SLOWDOWN = 1.6
DISTINCT_OVERLAP = 0.9


class RouteProvider(Protocol):
    def routes(
        self, origin: LatLon, destination: LatLon, count: int = 3
    ) -> list[RouteGeometry]: ...


def route_overlap(a: RouteGeometry, b: RouteGeometry) -> float:
    """Share of the shorter route's ~0.7-mile grid cells that the other route also visits."""
    ca = {grid_key(lat, lon, 0.01) for lat, lon in a.points}
    cb = {grid_key(lat, lon, 0.01) for lat, lon in b.points}
    return len(ca & cb) / max(1, min(len(ca), len(cb)))


def distinct_routes(routes: list[RouteGeometry], limit: int) -> list[RouteGeometry]:
    kept: list[RouteGeometry] = []
    for route in sorted(routes, key=lambda r: r.duration_s):
        if all(route_overlap(route, k) < DISTINCT_OVERLAP for k in kept):
            kept.append(route)
        if len(kept) == limit:
            break
    return kept


class OsrmProvider:
    def __init__(self, base_url: str, session: requests.Session, timeout: float = 25.0) -> None:
        self._base = base_url.rstrip("/")
        self._session = session
        self._timeout = timeout

    def routes(self, origin: LatLon, destination: LatLon, count: int = 3) -> list[RouteGeometry]:
        primary = self._fetch([origin, destination], alternatives=True)
        if not primary:
            raise NoRouteError("No drivable route found between those places.")
        chosen = distinct_routes(primary, count)
        if len(chosen) < count:
            chosen = distinct_routes(chosen + self._detours(origin, destination, chosen[0]), count)
        return chosen

    # -- internals ---------------------------------------------------------
    def _detours(self, origin: LatLon, dest: LatLon, base: RouteGeometry) -> list[RouteGeometry]:
        cum = cumulative_miles(base.points)
        total = cum[-1]
        mid = point_at(base.points, cum, total * 0.5)
        heading = bearing_deg(
            point_at(base.points, cum, total * 0.45), point_at(base.points, cum, total * 0.55)
        )
        vias = [
            offset_point(mid, (heading + side) % 360, min(max(total * frac, 3.0), 120.0))
            for frac in (0.08, 0.16)
            for side in (90, -90)
        ]

        def probe(via: LatLon) -> list[RouteGeometry]:
            try:
                return self._fetch([origin, via, dest], alternatives=False)[:1]
            except (NoRouteError, UpstreamError) as exc:
                log.info("detour via %s failed: %s", via, exc)
                return []

        with ThreadPoolExecutor(max_workers=len(vias)) as pool:
            found = [r for batch in pool.map(probe, vias) for r in batch]
        limit = base.duration_s * MAX_DETOUR_SLOWDOWN
        return [r for r in found if r.duration_s <= limit]

    def _fetch(self, coords: list[LatLon], alternatives: bool) -> list[RouteGeometry]:
        path = ";".join(f"{lon:.5f},{lat:.5f}" for lat, lon in coords)
        params = {
            "alternatives": "3" if alternatives else "false",
            "overview": "full",
            "geometries": "polyline",
            "steps": "false",
        }
        try:
            resp = self._session.get(
                f"{self._base}/route/v1/driving/{path}", params=params, timeout=self._timeout
            )
            payload: dict[str, Any] = resp.json()
        except (requests.RequestException, ValueError) as exc:
            raise UpstreamError(f"Routing service unavailable: {exc}") from exc
        code = payload.get("code")
        if code in ("NoRoute", "NoSegment"):
            raise NoRouteError("No drivable route found between those places.")
        if resp.status_code >= 400 or code != "Ok":
            raise UpstreamError(f"Routing service error: {payload.get('message', code)}")
        return [self._parse(r) for r in payload.get("routes", [])]

    @staticmethod
    def _parse(raw: dict[str, Any]) -> RouteGeometry:
        pts = [(float(a), float(b)) for a, b in polyline.decode(raw["geometry"], 5)]
        return RouteGeometry(
            points=decimate(pts, 0.02),
            distance_mi=raw["distance"] / METERS_PER_MILE,
            duration_s=float(raw["duration"]),
        )
