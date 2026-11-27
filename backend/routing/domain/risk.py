"""Weather risk classification — the rules from the brief live here and only here.

Boundary convention: each band's lower bound is inclusive ("25-34" -> 25 is Moderate), so a
value sitting exactly on a shared edge takes the *higher* risk. "No travel" is inclusive for
wind (>=55 mph) and exclusive for rain/snow (>1.00, >3.0), exactly as written.
"""

from __future__ import annotations

from dataclasses import dataclass

from .types import RiskAssessment, RiskLevel, WeatherSample


@dataclass(frozen=True)
class Thresholds:
    moderate: float
    high: float
    severe: float
    no_travel: float
    no_travel_inclusive: bool = False


WIND_MPH = Thresholds(25, 35, 45, 55, no_travel_inclusive=True)
RAIN_IN_HR = Thresholds(0.10, 0.25, 0.50, 1.00)
SNOW_IN_HR = Thresholds(0.5, 1.0, 2.0, 3.0)

# Load rules (lb)
HEAVY_LOAD_NO_TRAVEL_LB = 30_000  # with 45-54 mph wind
VERY_HEAVY_LOAD_SEVERE_LB = 40_000  # with 35-44 mph wind


def classify(value: float, t: Thresholds) -> RiskLevel:
    if value > t.no_travel or (t.no_travel_inclusive and value >= t.no_travel):
        return RiskLevel.NO_TRAVEL
    if value >= t.severe:
        return RiskLevel.SEVERE
    if value >= t.high:
        return RiskLevel.HIGH
    if value >= t.moderate:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def apply_load_rules(wind_mph: float, load_lb: float, base: RiskLevel) -> RiskLevel:
    """Escalate wind risk for heavy loads."""
    if wind_mph >= WIND_MPH.no_travel:
        return RiskLevel.NO_TRAVEL
    if wind_mph >= WIND_MPH.severe and load_lb > HEAVY_LOAD_NO_TRAVEL_LB:
        return RiskLevel.NO_TRAVEL
    if wind_mph >= WIND_MPH.high and load_lb > VERY_HEAVY_LOAD_SEVERE_LB:
        return max(base, RiskLevel.SEVERE)
    return base


def assess(sample: WeatherSample, load_lb: float) -> RiskAssessment:
    wind_base = classify(sample.wind_mph, WIND_MPH)
    wind = apply_load_rules(sample.wind_mph, load_lb, wind_base)
    rain = classify(sample.rain_in_hr, RAIN_IN_HR)
    snow = classify(sample.snow_in_hr, SNOW_IN_HR)

    reasons: list[str] = []
    if wind > RiskLevel.LOW:
        if wind > wind_base:
            reasons.append(
                f"{load_lb:,.0f} lb load in {sample.wind_mph:.0f} mph wind: {wind.label}"
            )
        else:
            reasons.append(f"Wind {sample.wind_mph:.0f} mph: {wind.label}")
    if rain > RiskLevel.LOW:
        reasons.append(f"Rain {sample.rain_in_hr:.2f} in/hr: {rain.label}")
    if snow > RiskLevel.LOW:
        reasons.append(f"Snow {sample.snow_in_hr:.1f} in/hr: {snow.label}")

    return RiskAssessment(
        level=max(wind, rain, snow), wind=wind, rain=rain, snow=snow, reasons=tuple(reasons)
    )


def _band_score(value: float, t: Thresholds) -> float:
    """Continuous 0-4 score: integer part = risk band, fraction = position inside the band."""
    edges = (0.0, t.moderate, t.high, t.severe, t.no_travel)
    if value >= t.no_travel:
        return 4.0
    for band in range(4):
        lo, hi = edges[band], edges[band + 1]
        if value < hi:
            return band + max(0.0, (value - lo) / (hi - lo))
    return 4.0


def intensity(sample: WeatherSample) -> float:
    """Heatmap intensity 0-1: worst parameter, continuous across the same risk bands."""
    return (
        max(
            _band_score(sample.wind_mph, WIND_MPH),
            _band_score(sample.rain_in_hr, RAIN_IN_HR),
            _band_score(sample.snow_in_hr, SNOW_IN_HR),
        )
        / 4.0
    )
