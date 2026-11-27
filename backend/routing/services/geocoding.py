from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol

import requests

from .errors import UpstreamError


@dataclass(frozen=True)
class Place:
    label: str
    lat: float
    lon: float


class Geocoder(Protocol):
    def search(self, query: str, limit: int = 5) -> list[Place]: ...


class PhotonGeocoder:
    """Photon (OSM) — built for search-as-you-type, unlike Nominatim."""

    def __init__(self, base_url: str, session: requests.Session, timeout: float = 8.0) -> None:
        self._url = f"{base_url.rstrip('/')}/api/"
        self._session = session
        self._timeout = timeout

    def search(self, query: str, limit: int = 5) -> list[Place]:
        try:
            resp = self._session.get(
                self._url, params={"q": query, "limit": str(limit), "lang": "en"}, timeout=self._timeout
            )
            resp.raise_for_status()
            features = resp.json().get("features", [])
        except (requests.RequestException, ValueError) as exc:
            raise UpstreamError(f"Geocoding failed: {exc}") from exc
        return [p for f in features if (p := self._to_place(f)) is not None]

    @staticmethod
    def _to_place(feature: dict[str, Any]) -> Place | None:
        try:
            lon, lat = feature["geometry"]["coordinates"][:2]
        except (KeyError, TypeError, ValueError):
            return None
        props = feature.get("properties", {})
        parts: list[str] = []
        for key in ("name", "street", "city", "state", "country"):
            value = props.get(key)
            if value and value not in parts:
                parts.append(str(value))
        return Place(
            label=", ".join(parts) or f"{lat:.4f}, {lon:.4f}", lat=float(lat), lon=float(lon)
        )
