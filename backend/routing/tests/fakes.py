"""Deterministic fakes + builders shared by tests."""

from __future__ import annotations

from collections.abc import Callable, Sequence
from datetime import UTC, datetime, timedelta

from routing.domain.types import LatLon, RouteGeometry
from routing.domain.weather import HourlySeries

DEPARTURE = datetime(2030, 1, 15, 12, 0, tzinfo=UTC)


def line(a: LatLon, b: LatLon, n: int = 120, bend: float = 0.0) -> tuple[LatLon, ...]:
    pts = []
    for i in range(n + 1):
        t = i / n
        pts.append((a[0] + (b[0] - a[0]) * t + bend * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t))
    return tuple(pts)


class FakeRoutes:
    def __init__(self, geoms: list[RouteGeometry]) -> None:
        self._geoms = geoms

    def routes(self, origin: LatLon, destination: LatLon, count: int = 3) -> list[RouteGeometry]:
        return self._geoms[:count]


class FakeWeather:
    """wind(hours_since_start) -> mph; rain/snow default to 0."""

    def __init__(
        self,
        wind: Callable[[int], float] = lambda h: 5.0,
        rain: Callable[[int], float] = lambda h: 0.0,
        snow: Callable[[int], float] = lambda h: 0.0,
        hours: int = 72,
    ) -> None:
        self._w, self._r, self._s, self._n = wind, rain, snow, hours
        self.calls = 0

    def hourly(
        self, points: Sequence[LatLon], start: datetime, end: datetime
    ) -> list[HourlySeries]:
        self.calls += 1
        s = start.replace(minute=0, second=0, microsecond=0)
        series = HourlySeries(
            s,
            tuple(self._w(h) for h in range(self._n)),
            tuple(self._r(h) for h in range(self._n)),
            tuple(self._s(h) for h in range(self._n)),
        )
        return [series for _ in points]


def three_routes() -> list[RouteGeometry]:
    a, b = (40.0, -100.0), (40.0, -92.0)
    return [
        RouteGeometry(line(a, b), 424.0, 8 * 3600),
        RouteGeometry(line(a, b, bend=1.5), 440.0, 9 * 3600),
        RouteGeometry(line(a, b, bend=-3.0), 470.0, 10 * 3600),
    ]


__all__ = ["DEPARTURE", "FakeRoutes", "FakeWeather", "line", "three_routes", "timedelta"]
