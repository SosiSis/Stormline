"""Route recommendation.

Lexicographic preference from the brief:
  1. fewest Severe miles  2. fewest High miles  3. lowest average risk  4. shortest time
Routes crossing No-Travel conditions are ranked behind any route that avoids them.

Because floating-point miles are never exactly equal, each criterion is bucketed by a small
tolerance (default 1 mi / 0.05 risk points / 5 min) before comparing; this is what makes the
final choice a genuine balance of weather risk and travel time rather than "time only breaks
exact ties".
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

from .types import RiskLevel, RouteMetrics


@dataclass(frozen=True)
class RankingConfig:
    miles_tolerance: float = 1.0
    score_tolerance: float = 0.05
    time_tolerance_s: float = 300.0


@dataclass(frozen=True)
class Candidate:
    route_id: str
    label: str
    metrics: RouteMetrics
    duration_s: float


Key = tuple[int, int, int, int, int]


def _bucket(value: float, tolerance: float) -> int:
    return round(value / tolerance)


def ranking_key(c: Candidate, cfg: RankingConfig = RankingConfig()) -> Key:
    m = c.metrics
    return (
        _bucket(m.miles_by_level[RiskLevel.NO_TRAVEL], cfg.miles_tolerance),
        _bucket(m.miles_by_level[RiskLevel.SEVERE], cfg.miles_tolerance),
        _bucket(m.miles_by_level[RiskLevel.HIGH], cfg.miles_tolerance),
        _bucket(m.avg_score, cfg.score_tolerance),
        _bucket(c.duration_s, cfg.time_tolerance_s),
    )


def rank(candidates: Sequence[Candidate], cfg: RankingConfig = RankingConfig()) -> list[Candidate]:
    return sorted(candidates, key=lambda c: (ranking_key(c, cfg), c.duration_s))


def explain(
    best: Candidate, others: Sequence[Candidate], cfg: RankingConfig = RankingConfig()
) -> list[str]:
    """One human-readable reason per alternative: the first criterion where `best` wins."""
    if not others:
        return ["Only one drivable route was found."]
    reasons: list[str] = []
    kb = ranking_key(best, cfg)
    for other in others:
        ko = ranking_key(other, cfg)
        bm, om = best.metrics, other.metrics
        if kb[0] != ko[0]:
            miles = om.miles_by_level[RiskLevel.NO_TRAVEL] - bm.miles_by_level[RiskLevel.NO_TRAVEL]
            reasons.append(
                f"Avoids {miles:.0f} mi of no-travel weather that {other.label} crosses."
            )
        elif kb[1] != ko[1]:
            miles = om.miles_by_level[RiskLevel.SEVERE] - bm.miles_by_level[RiskLevel.SEVERE]
            reasons.append(f"{miles:.0f} fewer severe-weather miles than {other.label}.")
        elif kb[2] != ko[2]:
            miles = om.miles_by_level[RiskLevel.HIGH] - bm.miles_by_level[RiskLevel.HIGH]
            reasons.append(f"{miles:.0f} fewer high-risk miles than {other.label}.")
        elif kb[3] != ko[3]:
            reasons.append(
                f"Lower average risk than {other.label} ({bm.avg_score:.2f} vs {om.avg_score:.2f})."
            )
        else:
            saved = (other.duration_s - best.duration_s) / 60
            if saved >= 1:
                reasons.append(f"Same weather exposure as {other.label}, {saved:.0f} min faster.")
            else:
                reasons.append(f"Equivalent to {other.label} on weather and time.")
    return reasons
