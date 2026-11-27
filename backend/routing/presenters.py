"""Domain objects -> JSON-ready dicts (the API contract mirrored in frontend/src/types/api.ts)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

import polyline

from .domain.types import Checkpoint, RiskLevel
from .services.planner import Heatmap, RouteResult, TripPlan


def iso(dt: datetime) -> str:
    return dt.astimezone(UTC).isoformat().replace("+00:00", "Z")


def present_checkpoint(c: Checkpoint) -> dict[str, Any]:
    return {
        "index": c.index,
        "distance_mi": round(c.distance_mi, 1),
        "lat": round(c.lat, 5),
        "lon": round(c.lon, 5),
        "eta": iso(c.eta),
        "wind_mph": round(c.weather.wind_mph, 1),
        "rain_in_hr": round(c.weather.rain_in_hr, 2),
        "snow_in_hr": round(c.weather.snow_in_hr, 2),
        "risk": c.assessment.level.key,
        "risk_label": c.assessment.level.label,
        "reasons": list(c.assessment.reasons),
        "forecast_clamped": c.weather.clamped,
    }


def present_route(r: RouteResult) -> dict[str, Any]:
    m = r.metrics
    return {
        "id": r.id,
        "label": r.label,
        "tags": list(r.tags),
        "distance_mi": round(r.geometry.distance_mi, 1),
        "duration_s": round(r.duration_s),
        "departure_time": iso(r.departure),
        "arrival_time": iso(r.arrival),
        "polyline": polyline.encode(list(r.geometry.points), 5),
        "risk": {
            "max_level": m.max_level.key,
            "avg_score": round(m.avg_score, 2),
            "miles_by_level": {lvl.key: round(m.miles_by_level[lvl], 1) for lvl in RiskLevel},
            "blocked": m.miles_by_level[RiskLevel.NO_TRAVEL] > 0,
        },
        "segments": [
            {"start_mi": round(s.start_mi, 2), "end_mi": round(s.end_mi, 2), "risk": s.level.key}
            for s in r.segments
        ],
        "checkpoints": [present_checkpoint(c) for c in r.checkpoints],
    }


def present_plan(plan: TripPlan) -> dict[str, Any]:
    req = plan.request
    return {
        "id": uuid.uuid4().hex,
        "request": {
            "departure_time": iso(req.departure),
            "load_weight_lb": req.load_weight_lb,
            "interval_miles": req.interval_mi,
        },
        "recommended_route_id": plan.recommended_id,
        "recommendation": {
            "route_id": plan.recommended_id,
            "reasons": list(plan.reasons),
            "warnings": list(plan.warnings),
        },
        "routes": [present_route(r) for r in plan.routes],
    }


def present_heatmap(h: Heatmap) -> dict[str, Any]:
    return {
        "start": iso(h.start),
        "hours": len(h.points[0].values) if h.points else 0,
        "points": [
            {"lat": round(p.lat, 4), "lon": round(p.lon, 4), "v": list(p.values)} for p in h.points
        ],
    }
