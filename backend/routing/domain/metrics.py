from __future__ import annotations

from collections.abc import Sequence

from .checkpoints import segment_bounds
from .types import Checkpoint, RiskLevel, RiskSegment, RouteMetrics


def compute_metrics(checkpoints: Sequence[Checkpoint], total_mi: float) -> RouteMetrics:
    bounds = segment_bounds([c.distance_mi for c in checkpoints], total_mi)
    miles = {level: 0.0 for level in RiskLevel}
    for (start, end), cp in zip(bounds, checkpoints, strict=True):
        miles[cp.assessment.level] += end - start
    weighted = sum(level.value * m for level, m in miles.items())
    return RouteMetrics(
        total_mi=total_mi,
        miles_by_level=miles,
        avg_score=weighted / total_mi if total_mi > 0 else 0.0,
        max_level=max(c.assessment.level for c in checkpoints),
    )


def risk_segments(checkpoints: Sequence[Checkpoint], total_mi: float) -> list[RiskSegment]:
    """Contiguous stretches of equal risk, for colouring the route on the map."""
    bounds = segment_bounds([c.distance_mi for c in checkpoints], total_mi)
    merged: list[RiskSegment] = []
    for (start, end), cp in zip(bounds, checkpoints, strict=True):
        level = cp.assessment.level
        if merged and merged[-1].level == level:
            merged[-1] = RiskSegment(merged[-1].start_mi, end, level)
        else:
            merged.append(RiskSegment(start, end, level))
    return merged
