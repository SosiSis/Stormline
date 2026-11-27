"""Plain, immutable domain types. No Django or HTTP imports in this package."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from enum import IntEnum

LatLon = tuple[float, float]


class RiskLevel(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4

    @property
    def label(self) -> str:
        return {0: "Low", 1: "Moderate", 2: "High", 3: "Severe", 4: "No travel"}[self.value]

    @property
    def key(self) -> str:
        return self.name.lower()


@dataclass(frozen=True)
class WeatherSample:
    wind_mph: float
    rain_in_hr: float
    snow_in_hr: float
    forecast_time: datetime
    clamped: bool = False  # True when the ETA fell outside the forecast window


@dataclass(frozen=True)
class RiskAssessment:
    level: RiskLevel
    wind: RiskLevel
    rain: RiskLevel
    snow: RiskLevel
    reasons: tuple[str, ...]


@dataclass(frozen=True)
class RouteGeometry:
    points: tuple[LatLon, ...]
    distance_mi: float
    duration_s: float


@dataclass(frozen=True)
class Checkpoint:
    index: int
    distance_mi: float
    lat: float
    lon: float
    eta: datetime
    weather: WeatherSample
    assessment: RiskAssessment


@dataclass(frozen=True)
class RiskSegment:
    start_mi: float
    end_mi: float
    level: RiskLevel


@dataclass(frozen=True)
class RouteMetrics:
    total_mi: float
    miles_by_level: dict[RiskLevel, float]
    avg_score: float  # distance-weighted mean of RiskLevel values (0-4)
    max_level: RiskLevel
