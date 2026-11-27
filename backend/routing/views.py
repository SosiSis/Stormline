from __future__ import annotations

from typing import Any

from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from .container import get_geocoder, get_planner
from .presenters import present_heatmap, present_plan
from .serializers import GeocodeQuerySerializer, HeatmapRequestSerializer, PlanRequestSerializer
from .services.errors import NoRouteError, UpstreamError


def _error(detail: str, code: str, http_status: int) -> Response:
    return Response({"detail": detail, "code": code}, status=http_status)


class HealthView(APIView):
    throttle_classes: list[Any] = []

    def get(self, request: Request) -> Response:
        return Response({"status": "ok"})


class GeocodeView(APIView):
    def get(self, request: Request) -> Response:
        params = GeocodeQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        try:
            places = get_geocoder().search(params.validated_data["q"])
        except UpstreamError as exc:
            return _error(str(exc), "upstream_error", status.HTTP_502_BAD_GATEWAY)
        return Response(
            {"results": [{"label": p.label, "lat": p.lat, "lon": p.lon} for p in places]}
        )


class PlanView(APIView):
    def post(self, request: Request) -> Response:
        body = PlanRequestSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            plan = get_planner().plan(body.to_domain())
        except NoRouteError as exc:
            return _error(str(exc), "no_route", status.HTTP_422_UNPROCESSABLE_ENTITY)
        except UpstreamError as exc:
            return _error(str(exc), "upstream_error", status.HTTP_502_BAD_GATEWAY)
        return Response(present_plan(plan))


class HeatmapView(APIView):
    def post(self, request: Request) -> Response:
        body = HeatmapRequestSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            heatmap = get_planner().heatmap(body.to_domain())
        except UpstreamError as exc:
            return _error(str(exc), "upstream_error", status.HTTP_502_BAD_GATEWAY)
        return Response(present_heatmap(heatmap))
