"""Open-Meteo hourly forecasts (free, keyless, multi-location, 16-day horizon)."""

from __future__ import annotations

from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any, Protocol

import requests
from django.core.cache import cache

from ..domain.types import LatLon
from ..domain.weather import HourlySeries
from .errors import UpstreamError


class WeatherProvider(Protocol):
    def hourly(
        self, points: Sequence[LatLon], start: datetime, end: datetime
    ) -> list[HourlySeries]: ...


class OpenMeteoProvider:
    BATCH = 50

    def __init__(
        self,
        base_url: str,
        session: requests.Session,
        wind_field: str = "wind_speed_10m",
        cache_seconds: int = 900,
        timeout: float = 25.0,
    ) -> None:
        self._url = base_url
        self._session = session
        self._wind_field = wind_field
        self._ttl = cache_seconds
        self._timeout = timeout

    def hourly(
        self, points: Sequence[LatLon], start: datetime, end: datetime
    ) -> list[HourlySeries]:
        first = start.astimezone(UTC).date()
        last = (end.astimezone(UTC) + timedelta(hours=1)).date()
        keys = [
            (round(lat, 2), round(lon, 2)) for lat, lon in points
        ]  # ~1 km: finer than the model grid
        unique = list(dict.fromkeys(keys))

        def ck(k: tuple[float, float]) -> str:
            return f"om:{self._wind_field}:{k[0]:.2f}:{k[1]:.2f}:{first}:{last}"

        found: dict[tuple[float, float], HourlySeries] = {}
        cached = cache.get_many([ck(k) for k in unique])
        for k in unique:
            if (hit := cached.get(ck(k))) is not None:
                found[k] = hit
        missing = [k for k in unique if k not in found]

        batches = [missing[i : i + self.BATCH] for i in range(0, len(missing), self.BATCH)]
        if batches:
            with ThreadPoolExecutor(max_workers=min(4, len(batches))) as pool:
                for batch, series in zip(
                    batches, pool.map(lambda b: self._fetch(b, first, last), batches), strict=True
                ):
                    for k, s in zip(batch, series, strict=True):
                        found[k] = s
            cache.set_many({ck(k): found[k] for k in missing}, self._ttl)
        return [found[k] for k in keys]

    def _fetch(self, batch: list[tuple[float, float]], first: Any, last: Any) -> list[HourlySeries]:
        params = {
            "latitude": ",".join(f"{lat:.2f}" for lat, _ in batch),
            "longitude": ",".join(f"{lon:.2f}" for _, lon in batch),
            "hourly": f"{self._wind_field},rain,showers,snowfall",
            "wind_speed_unit": "mph",
            "precipitation_unit": "inch",
            "timezone": "GMT",
            "start_date": first.isoformat(),
            "end_date": last.isoformat(),
        }
        try:
            resp = self._session.get(self._url, params=params, timeout=self._timeout)
            data = resp.json()
        except (requests.RequestException, ValueError) as exc:
            raise UpstreamError(f"Weather service unavailable: {exc}") from exc
        if resp.status_code >= 400:
            reason = (
                data.get("reason", resp.status_code) if isinstance(data, dict) else resp.status_code
            )
            raise UpstreamError(f"Weather service error: {reason}")
        locations = data if isinstance(data, list) else [data]
        if len(locations) != len(batch):
            raise UpstreamError("Weather service returned an unexpected number of locations.")
        return [self._parse(loc) for loc in locations]

    def _parse(self, loc: dict[str, Any]) -> HourlySeries:
        h = loc["hourly"]

        def vals(name: str) -> list[float]:
            return [0.0 if v is None else float(v) for v in h[name]]

        start = datetime.fromisoformat(h["time"][0]).replace(tzinfo=UTC)
        rain = [r + s for r, s in zip(vals("rain"), vals("showers"), strict=True)]
        return HourlySeries(
            start=start,
            wind_mph=tuple(vals(self._wind_field)),
            rain_in_hr=tuple(rain),
            snow_in_hr=tuple(vals("snowfall")),
        )
