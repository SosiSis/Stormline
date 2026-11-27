from __future__ import annotations

from datetime import timedelta
from typing import Any

import polyline
from django.utils import timezone
from rest_framework import serializers

from .domain.geometry import haversine_mi
from .services.planner import HeatmapRequest, PlanRequest

MAX_LOAD_LB = 100_000
MAX_PAST_HOURS = 6
MAX_FUTURE_DAYS = 14


class PlaceSerializer(serializers.Serializer):
    label = serializers.CharField(required=False, allow_blank=True, max_length=300)
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)


def _check_departure(value: Any) -> Any:
    now = timezone.now()
    if value < now - timedelta(hours=MAX_PAST_HOURS):
        raise serializers.ValidationError("Departure time is in the past.")
    if value > now + timedelta(days=MAX_FUTURE_DAYS):
        raise serializers.ValidationError(f"Forecasts only reach {MAX_FUTURE_DAYS} days ahead.")
    return value


class PlanRequestSerializer(serializers.Serializer):
    origin = PlaceSerializer()
    destination = PlaceSerializer()
    departure_time = serializers.DateTimeField(validators=[_check_departure])
    load_weight_lb = serializers.IntegerField(min_value=1, max_value=MAX_LOAD_LB)
    interval_miles = serializers.ChoiceField(choices=[10, 25, 50], default=25)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        o, d = attrs["origin"], attrs["destination"]
        if haversine_mi((o["lat"], o["lon"]), (d["lat"], d["lon"])) < 0.5:
            raise serializers.ValidationError("Origin and destination are the same place.")
        return attrs

    def to_domain(self) -> PlanRequest:
        v = self.validated_data
        return PlanRequest(
            origin=(v["origin"]["lat"], v["origin"]["lon"]),
            destination=(v["destination"]["lat"], v["destination"]["lon"]),
            departure=v["departure_time"],
            load_weight_lb=v["load_weight_lb"],
            interval_mi=v["interval_miles"],
        )


class HeatmapRequestSerializer(serializers.Serializer):
    polylines = serializers.ListField(
        child=serializers.CharField(max_length=2_000_000), min_length=1, max_length=5
    )
    departure_time = serializers.DateTimeField(validators=[_check_departure])
    hours = serializers.IntegerField(min_value=1, max_value=48, default=48)

    def validate_polylines(self, value: list[str]) -> list[str]:
        for encoded in value:
            try:
                if len(polyline.decode(encoded, 5)) < 2:
                    raise ValueError
            except Exception as exc:
                raise serializers.ValidationError("Invalid encoded polyline.") from exc
        return value

    def to_domain(self) -> HeatmapRequest:
        v = self.validated_data
        paths = tuple(
            tuple((float(a), float(b)) for a, b in polyline.decode(p, 5)) for p in v["polylines"]
        )
        return HeatmapRequest(paths=paths, departure=v["departure_time"], hours=v["hours"])


class GeocodeQuerySerializer(serializers.Serializer):
    q = serializers.CharField(min_length=2, max_length=120)
