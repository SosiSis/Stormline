from datetime import timedelta

import polyline
import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from routing.services.errors import NoRouteError, UpstreamError
from routing.services.geocoding import Place
from routing.services.planner import PlannerSettings, TripPlanner

from .fakes import FakeRoutes, FakeWeather, three_routes


@pytest.fixture
def client():
    return APIClient()


@pytest.fixture
def planner(monkeypatch):
    p = TripPlanner(
        FakeRoutes(three_routes()), FakeWeather(), PlannerSettings(truck_duration_factor=1.0)
    )
    monkeypatch.setattr("routing.views.get_planner", lambda: p)
    return p


def body(**over):
    data = {
        "origin": {"label": "A", "lat": 40.0, "lon": -100.0},
        "destination": {"label": "B", "lat": 40.0, "lon": -92.0},
        "departure_time": (timezone.now() + timedelta(hours=2)).isoformat(),
        "load_weight_lb": 38_000,
        "interval_miles": 25,
    }
    data.update(over)
    return data


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_plan_success_contract(client, planner):
    r = client.post("/api/plan", body(), format="json")
    assert r.status_code == 200
    data = r.json()
    assert data["recommended_route_id"] in {x["id"] for x in data["routes"]}
    route = data["routes"][0]
    assert {
        "polyline",
        "segments",
        "checkpoints",
        "risk",
        "arrival_time",
        "distance_mi",
    } <= route.keys()
    assert set(route["risk"]["miles_by_level"]) == {
        "low",
        "moderate",
        "high",
        "severe",
        "no_travel",
    }
    assert route["checkpoints"][0]["eta"].endswith("Z")
    assert len(polyline.decode(route["polyline"])) > 10


@pytest.mark.parametrize(
    "override,field",
    [
        ({"load_weight_lb": 0}, "load_weight_lb"),
        ({"load_weight_lb": 500_000}, "load_weight_lb"),
        ({"interval_miles": 30}, "interval_miles"),
        ({"departure_time": "2001-01-01T00:00:00Z"}, "departure_time"),
        ({"departure_time": (timezone.now() + timedelta(days=30)).isoformat()}, "departure_time"),
        ({"origin": {"lat": 120, "lon": 0}}, "origin"),
    ],
)
def test_plan_validation(client, planner, override, field):
    r = client.post("/api/plan", body(**override), format="json")
    assert r.status_code == 400 and field in r.json()


def test_plan_rejects_identical_endpoints(client, planner):
    r = client.post("/api/plan", body(destination={"lat": 40.0, "lon": -100.0}), format="json")
    assert r.status_code == 400


@pytest.mark.parametrize(
    ("exc", "code", "http"),
    [(NoRouteError("none"), "no_route", 422), (UpstreamError("down"), "upstream_error", 502)],
)
def test_plan_maps_domain_errors(client, monkeypatch, exc, code, http):
    class Boom:
        def plan(self, _):
            raise exc

    monkeypatch.setattr("routing.views.get_planner", lambda: Boom())
    r = client.post("/api/plan", body(), format="json")
    assert (r.status_code, r.json()["code"]) == (http, code)


def test_heatmap(client, planner):
    enc = polyline.encode(list(three_routes()[0].points), 5)
    r = client.post(
        "/api/heatmap",
        {"polylines": [enc], "departure_time": body()["departure_time"], "hours": 48},
        format="json",
    )
    assert r.status_code == 200
    d = r.json()
    assert d["hours"] == 49 and d["points"] and len(d["points"][0]["v"]) == 49


def test_heatmap_rejects_garbage_polyline(client, planner):
    r = client.post(
        "/api/heatmap",
        {"polylines": ["!"], "departure_time": body()["departure_time"]},
        format="json",
    )
    assert r.status_code == 400


def test_geocode(client, monkeypatch):
    class G:
        def search(self, q, limit=5):
            return [Place("Omaha, Nebraska, United States", 41.26, -95.93)]

    monkeypatch.setattr("routing.views.get_geocoder", lambda: G())
    r = client.get("/api/geocode", {"q": "omaha"})
    assert r.json()["results"][0]["label"].startswith("Omaha")
    assert client.get("/api/geocode", {"q": "o"}).status_code == 400
