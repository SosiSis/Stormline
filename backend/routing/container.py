"""Composition root: wires concrete providers from settings (cached per process)."""

from __future__ import annotations

from functools import lru_cache

from django.conf import settings

from .domain.recommend import RankingConfig
from .services.geocoding import Geocoder, PhotonGeocoder
from .services.http import build_session
from .services.planner import PlannerSettings, TripPlanner
from .services.routing_provider import OsrmProvider
from .services.weather_provider import OpenMeteoProvider


@lru_cache(maxsize=1)
def get_planner() -> TripPlanner:
    session = build_session(settings.USER_AGENT)
    return TripPlanner(
        routes=OsrmProvider(settings.OSRM_BASE_URL, session),
        weather=OpenMeteoProvider(
            settings.OPEN_METEO_URL,
            session,
            settings.WEATHER_WIND_FIELD,
            settings.WEATHER_CACHE_SECONDS,
        ),
        settings=PlannerSettings(
            truck_duration_factor=settings.TRUCK_DURATION_FACTOR, ranking=RankingConfig()
        ),
    )


@lru_cache(maxsize=1)
def get_geocoder() -> Geocoder:
    return PhotonGeocoder(settings.PHOTON_BASE_URL, build_session(settings.USER_AGENT))
