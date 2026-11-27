"""Spherical geometry helpers (miles, degrees)."""

from __future__ import annotations

import math
from bisect import bisect_right
from collections.abc import Sequence

from .types import LatLon

EARTH_RADIUS_MI = 3958.7613  # keep in sync with frontend/src/lib/geo.ts


def haversine_mi(a: LatLon, b: LatLon) -> float:
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 2 * EARTH_RADIUS_MI * math.asin(min(1.0, math.sqrt(h)))


def cumulative_miles(points: Sequence[LatLon]) -> list[float]:
    cum = [0.0]
    for prev, cur in zip(points, points[1:], strict=False):
        cum.append(cum[-1] + haversine_mi(prev, cur))
    return cum


def point_at(points: Sequence[LatLon], cum: Sequence[float], distance_mi: float) -> LatLon:
    """Interpolate the position `distance_mi` along the polyline."""
    if distance_mi <= 0:
        return points[0]
    if distance_mi >= cum[-1]:
        return points[-1]
    i = bisect_right(cum, distance_mi)  # cum[i-1] <= d < cum[i]  => segment length > 0
    t = (distance_mi - cum[i - 1]) / (cum[i] - cum[i - 1])
    a, b = points[i - 1], points[i]
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def bearing_deg(a: LatLon, b: LatLon) -> float:
    lat1, lat2 = math.radians(a[0]), math.radians(b[0])
    dlon = math.radians(b[1] - a[1])
    y = math.sin(dlon) * math.cos(lat2)
    x = math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(dlon)
    return (math.degrees(math.atan2(y, x)) + 360) % 360


def offset_point(origin: LatLon, bearing: float, miles: float) -> LatLon:
    """Point reached travelling `miles` from `origin` on initial `bearing` (great circle)."""
    ang = miles / EARTH_RADIUS_MI
    brg = math.radians(bearing)
    lat1, lon1 = math.radians(origin[0]), math.radians(origin[1])
    lat2 = math.asin(
        math.sin(lat1) * math.cos(ang) + math.cos(lat1) * math.sin(ang) * math.cos(brg)
    )
    lon2 = lon1 + math.atan2(
        math.sin(brg) * math.sin(ang) * math.cos(lat1),
        math.cos(ang) - math.sin(lat1) * math.sin(lat2),
    )
    return (math.degrees(lat2), (math.degrees(lon2) + 540) % 360 - 180)


def decimate(points: Sequence[LatLon], min_spacing_mi: float) -> tuple[LatLon, ...]:
    """Drop vertices closer than `min_spacing_mi` to the previous kept one (keeps endpoints)."""
    if len(points) <= 2:
        return tuple(points)
    kept = [points[0]]
    for p in points[1:-1]:
        if haversine_mi(kept[-1], p) >= min_spacing_mi:
            kept.append(p)
    kept.append(points[-1])
    return tuple(kept)


def grid_key(lat: float, lon: float, step: float) -> tuple[int, int]:
    return (round(lat / step), round(lon / step))


def corridor_points(
    points: Sequence[LatLon], spacing_mi: float, half_width_mi: float
) -> list[LatLon]:
    """Sample a band around a route: points every `spacing_mi`, plus one each side."""
    cum = cumulative_miles(points)
    total = cum[-1]
    n = max(1, math.ceil(total / spacing_mi))
    out: list[LatLon] = []
    for i in range(n + 1):
        d = min(i * spacing_mi, total)
        centre = point_at(points, cum, d)
        heading = bearing_deg(
            point_at(points, cum, max(0.0, d - 1.0)), point_at(points, cum, min(total, d + 1.0))
        )
        out.append(centre)
        out.append(offset_point(centre, (heading + 90) % 360, half_width_mi))
        out.append(offset_point(centre, (heading - 90) % 360, half_width_mi))
    return out
