"""Orchestrates routing + weather + risk. Providers are injected, so it is trivially testable."""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from ..domain import risk
from ..domain.checkpoints import checkpoint_distances, eta_at
from ..domain.geometry import corridor_points, cumulative_miles, grid_key, point_at
from ..domain.metrics import compute_metrics, risk_segments
from ..domain.recommend import Candidate, RankingConfig, explain, rank
from ..domain.types import (
    Checkpoint,
    LatLon,
    RiskLevel,
    RiskSegment,
    RouteGeometry,
    RouteMetrics,
)
from ..domain.weather import HourlySeries, sample_at
from .routing_provider import RouteProvider
from .weather_provider import WeatherProvider


@dataclass(frozen=True)
class PlannerSettings:
    truck_duration_factor: float = 1.1
    route_count: int = 3
    ranking: RankingConfig = field(default_factory=RankingConfig)
    heatmap_spacing_mi: float = 20.0
    heatmap_half_width_mi: float = 15.0
    heatmap_max_points: int = 320


@dataclass(frozen=True)
class PlanRequest:
    origin: LatLon
    destination: LatLon
    departure: datetime  # tz-aware
    load_weight_lb: int
    interval_mi: int


@dataclass(frozen=True)
class RouteResult:
    id: str
    label: str
    geometry: RouteGeometry
    duration_s: float  # adjusted for trucks
    departure: datetime
    arrival: datetime
    checkpoints: tuple[Checkpoint, ...]
    metrics: RouteMetrics
    segments: tuple[RiskSegment, ...]
    tags: tuple[str, ...]


@dataclass(frozen=True)
class TripPlan:
    request: PlanRequest
    routes: tuple[RouteResult, ...]
    recommended_id: str
    reasons: tuple[str, ...]
    warnings: tuple[str, ...]


@dataclass(frozen=True)
class HeatmapRequest:
    paths: tuple[tuple[LatLon, ...], ...]
    departure: datetime
    hours: int


@dataclass(frozen=True)
class HeatPoint:
    lat: float
    lon: float
    values: tuple[int, ...]  # intensity 0-100 for each hour offset 0..hours


@dataclass(frozen=True)
class Heatmap:
    start: datetime
    points: tuple[HeatPoint, ...]


def _key(p: LatLon) -> tuple[float, float]:
    return (round(p[0], 2), round(p[1], 2))


class TripPlanner:
    def __init__(
        self,
        routes: RouteProvider,
        weather: WeatherProvider,
        settings: PlannerSettings | None = None,
    ) -> None:
        self._routes = routes
        self._weather = weather
        self._s = settings or PlannerSettings()

    def plan(self, req: PlanRequest) -> TripPlan:
        geoms = self._routes.routes(req.origin, req.destination, self._s.route_count)

        drafts = []
        for g in geoms:
            cum = cumulative_miles(g.points)
            total = cum[-1]
            duration = g.duration_s * self._s.truck_duration_factor
            dists = checkpoint_distances(total, req.interval_mi)
            coords = [point_at(g.points, cum, d) for d in dists]
            etas = [eta_at(req.departure, d, total, duration) for d in dists]
            drafts.append((g, total, duration, dists, coords, etas))

        all_coords = [c for d in drafts for c in d[4]]
        latest = max(e for d in drafts for e in d[5])
        unique = list(dict.fromkeys(_key(c) for c in all_coords))
        series_by_key = dict(
            zip(unique, self._weather.hourly(unique, req.departure, latest), strict=True)
        )

        results: list[RouteResult] = []
        for i, (g, total, duration, dists, coords, etas) in enumerate(drafts):
            checkpoints = tuple(
                Checkpoint(
                    index=j,
                    distance_mi=d,
                    lat=c[0],
                    lon=c[1],
                    eta=eta,
                    weather=(w := sample_at(series_by_key[_key(c)], eta)),
                    assessment=risk.assess(w, req.load_weight_lb),
                )
                for j, (d, c, eta) in enumerate(zip(dists, coords, etas, strict=True))
            )
            results.append(
                RouteResult(
                    id=f"r{i + 1}",
                    label=f"Route {chr(65 + i)}",
                    geometry=g,
                    duration_s=duration,
                    departure=req.departure,
                    arrival=etas[-1],
                    checkpoints=checkpoints,
                    metrics=compute_metrics(checkpoints, total),
                    segments=tuple(risk_segments(checkpoints, total)),
                    tags=(),
                )
            )

        candidates = [Candidate(r.id, r.label, r.metrics, r.duration_s) for r in results]
        ranked = rank(candidates, self._s.ranking)
        best = ranked[0]
        reasons = explain(best, ranked[1:], self._s.ranking)

        fastest = min(results, key=lambda r: r.duration_s).id
        shortest = min(results, key=lambda r: r.geometry.distance_mi).id
        results = [
            _with_tags(
                r, [t for t, rid in (("Fastest", fastest), ("Shortest", shortest)) if rid == r.id]
            )
            for r in results
        ]
        warnings: list[str] = []
        if best.metrics.miles_by_level[RiskLevel.NO_TRAVEL] > 0:
            warnings.append(
                "Every route crosses no-travel conditions for this load. Consider a different departure time."
            )
        if any(c.weather.clamped for r in results for c in r.checkpoints):
            warnings.append(
                "Some arrival times fall outside the forecast window; the nearest forecast hour was used."
            )
        return TripPlan(req, tuple(results), best.route_id, tuple(reasons), tuple(warnings))

    def heatmap(self, req: HeatmapRequest) -> Heatmap:
        s = self._s
        total = sum(cumulative_miles(p)[-1] for p in req.paths)
        spacing = max(s.heatmap_spacing_mi, total * 3 / s.heatmap_max_points)
        seen: dict[tuple[int, int], LatLon] = {}
        for path in req.paths:
            for p in corridor_points(path, spacing, s.heatmap_half_width_mi):
                seen.setdefault(grid_key(p[0], p[1], 0.1), p)
        points = list(seen.values())
        if len(points) > s.heatmap_max_points:
            points = points[:: math.ceil(len(points) / s.heatmap_max_points)]

        start = req.departure.replace(minute=0, second=0, microsecond=0)
        series = self._weather.hourly(points, start, start + timedelta(hours=req.hours))
        return Heatmap(
            start,
            tuple(
                _heat_point(p, ser, start, req.hours) for p, ser in zip(points, series, strict=True)
            ),
        )


def _heat_point(p: LatLon, ser: HourlySeries, start: datetime, hours: int) -> HeatPoint:
    vals = tuple(
        round(risk.intensity(sample_at(ser, start + timedelta(hours=h))) * 100)
        for h in range(hours + 1)
    )
    return HeatPoint(p[0], p[1], vals)


def _with_tags(r: RouteResult, tags: Sequence[str]) -> RouteResult:
    return RouteResult(**{**r.__dict__, "tags": tuple(tags)})
