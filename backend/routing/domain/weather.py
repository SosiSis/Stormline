"""Hourly forecast series and time-based sampling."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta

from .types import WeatherSample


@dataclass(frozen=True)
class HourlySeries:
    """Contiguous hourly values (UTC) starting at `start`."""

    start: datetime
    wind_mph: tuple[float, ...]
    rain_in_hr: tuple[float, ...]
    snow_in_hr: tuple[float, ...]

    def __len__(self) -> int:
        return len(self.wind_mph)


def sample_at(series: HourlySeries, when: datetime) -> WeatherSample:
    """Nearest-hour sample at `when`; flags `clamped` if outside the forecast window."""
    raw = round((when - series.start).total_seconds() / 3600)
    idx = min(max(raw, 0), len(series) - 1)
    return WeatherSample(
        wind_mph=series.wind_mph[idx],
        rain_in_hr=series.rain_in_hr[idx],
        snow_in_hr=series.snow_in_hr[idx],
        forecast_time=series.start + timedelta(hours=idx),
        clamped=idx != raw,
    )
