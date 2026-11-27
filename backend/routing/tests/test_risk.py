from datetime import UTC, datetime

import pytest

from routing.domain.risk import (
    RAIN_IN_HR,
    SNOW_IN_HR,
    WIND_MPH,
    apply_load_rules,
    assess,
    classify,
    intensity,
)
from routing.domain.types import RiskLevel as L
from routing.domain.types import WeatherSample

T = datetime(2030, 1, 1, tzinfo=UTC)


def sample(wind=0.0, rain=0.0, snow=0.0) -> WeatherSample:
    return WeatherSample(wind, rain, snow, T)


@pytest.mark.parametrize(
    "mph,expected",
    [
        (0, L.LOW),
        (24.9, L.LOW),
        (25, L.MODERATE),
        (34.9, L.MODERATE),
        (35, L.HIGH),
        (44.9, L.HIGH),
        (45, L.SEVERE),
        (54.9, L.SEVERE),
        (55, L.NO_TRAVEL),
        (80, L.NO_TRAVEL),
    ],
)
def test_wind_bands(mph, expected):
    assert classify(mph, WIND_MPH) == expected


@pytest.mark.parametrize(
    "rate,expected",
    [
        (0.0, L.LOW),
        (0.09, L.LOW),
        (0.10, L.MODERATE),
        (0.25, L.HIGH),
        (0.49, L.HIGH),
        (0.50, L.SEVERE),
        (1.00, L.SEVERE),
        (1.01, L.NO_TRAVEL),
    ],
)
def test_rain_bands(rate, expected):
    assert classify(rate, RAIN_IN_HR) == expected


@pytest.mark.parametrize(
    "rate,expected",
    [
        (0.4, L.LOW),
        (0.5, L.MODERATE),
        (1.0, L.HIGH),
        (2.0, L.SEVERE),
        (3.0, L.SEVERE),
        (3.1, L.NO_TRAVEL),
    ],
)
def test_snow_bands(rate, expected):
    assert classify(rate, SNOW_IN_HR) == expected


@pytest.mark.parametrize(
    "wind,load,expected",
    [
        (55, 1_000, L.NO_TRAVEL),  # >=55 mph: any load
        (50, 30_001, L.NO_TRAVEL),  # 45-54 + >30k
        (50, 30_000, L.SEVERE),  # exactly 30k is not "over"
        (40, 40_001, L.SEVERE),  # 35-44 + >40k
        (40, 40_000, L.HIGH),
        (30, 80_000, L.MODERATE),  # load rules don't apply below 35 mph
        (46, 45_000, L.NO_TRAVEL),  # heavier than both thresholds -> strictest wins
    ],
)
def test_load_rules(wind, load, expected):
    assert assess(sample(wind=wind), load).level == expected


def test_load_rule_never_lowers_other_hazards():
    assert assess(sample(wind=40, snow=2.5), 45_000).level == L.SEVERE
    assert assess(sample(wind=10, rain=1.5), 10_000).level == L.NO_TRAVEL


def test_assessment_reports_each_factor_and_reasons():
    a = assess(sample(wind=40, rain=0.3), 42_000)
    assert (a.wind, a.rain, a.snow) == (L.SEVERE, L.HIGH, L.LOW)
    assert any("42,000 lb" in r for r in a.reasons) and any("Rain" in r for r in a.reasons)


def test_calm_weather_has_no_reasons():
    assert assess(sample(wind=5), 20_000).reasons == ()


def test_apply_load_rules_keeps_higher_base():
    assert apply_load_rules(36, 50_000, L.NO_TRAVEL) == L.NO_TRAVEL


def test_intensity_is_continuous_and_bounded():
    assert intensity(sample()) == 0
    assert intensity(sample(wind=25)) == pytest.approx(0.25)  # start of Moderate
    assert intensity(sample(wind=30)) == pytest.approx(0.25 + 0.25 * 0.5)
    assert intensity(sample(wind=200)) == 1
    assert intensity(sample(wind=10, rain=0.5)) == pytest.approx(0.75)
