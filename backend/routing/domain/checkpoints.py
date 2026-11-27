"""Where to sample weather along a route, and when the truck gets there."""

from __future__ import annotations

from datetime import datetime, timedelta


def checkpoint_distances(total_mi: float, interval_mi: float) -> list[float]:
    """0, interval, 2*interval ... and always the destination."""
    distances: list[float] = []
    d = 0.0
    while d < total_mi - 1e-9:
        distances.append(d)
        d += interval_mi
    if distances and total_mi - distances[-1] < 1.0 and len(distances) > 1:
        distances.pop()  # avoid two checkpoints within a mile of each other
    distances.append(total_mi)
    return distances


def eta_at(departure: datetime, distance_mi: float, total_mi: float, duration_s: float) -> datetime:
    """ETA assuming constant average speed over the route."""
    fraction = 0.0 if total_mi <= 0 else min(max(distance_mi / total_mi, 0.0), 1.0)
    return departure + timedelta(seconds=duration_s * fraction)


def segment_bounds(distances: list[float], total_mi: float) -> list[tuple[float, float]]:
    """Each checkpoint 'owns' the stretch halfway to its neighbours; bounds tile [0, total]."""
    cuts = [0.0] + [(a + b) / 2 for a, b in zip(distances, distances[1:], strict=False)]
    cuts.append(total_mi)
    return list(zip(cuts, cuts[1:], strict=False))
