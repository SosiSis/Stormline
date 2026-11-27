from datetime import timedelta

import pytest

from routing.domain.types import RiskLevel
from routing.services.planner import HeatmapRequest, PlannerSettings, PlanRequest, TripPlanner

from .fakes import DEPARTURE, FakeRoutes, FakeWeather, three_routes


def make_planner(weather, settings=None):
    return TripPlanner(
        FakeRoutes(three_routes()), weather, settings or PlannerSettings(truck_duration_factor=1.0)
    )


def request(load=20_000, interval=25):
    return PlanRequest((40.0, -100.0), (40.0, -92.0), DEPARTURE, load, interval)


def test_returns_three_routes_with_checkpoints_every_interval():
    plan = make_planner(FakeWeather()).plan(request(interval=50))
    assert [r.id for r in plan.routes] == ["r1", "r2", "r3"]
    r = plan.routes[0]
    assert r.checkpoints[0].distance_mi == 0
    assert r.checkpoints[-1].distance_mi == pytest.approx(r.geometry.distance_mi, rel=0.05)
    assert r.checkpoints[-1].eta == r.arrival == DEPARTURE + timedelta(hours=8)
    steps = {
        round(b.distance_mi - a.distance_mi)
        for a, b in zip(r.checkpoints, r.checkpoints[1:-1], strict=False)
    }
    assert steps == {50}


def test_weather_is_sampled_at_each_checkpoints_eta_not_departure():
    # calm for 5h after departure, then a 50 mph blow
    planner = make_planner(FakeWeather(wind=lambda h: 5 if h < 5 else 50))
    plan = planner.plan(request(load=20_000))
    cps = plan.routes[0].checkpoints
    early = [c for c in cps if c.eta <= DEPARTURE + timedelta(hours=4)]
    late = [c for c in cps if c.eta >= DEPARTURE + timedelta(hours=6)]
    assert early and late
    assert all(c.assessment.level == RiskLevel.LOW for c in early)
    assert all(c.assessment.level == RiskLevel.SEVERE for c in late)


def test_load_weight_changes_the_outcome():
    weather = FakeWeather(wind=lambda h: 50)
    light = make_planner(weather).plan(request(load=20_000)).routes[0]
    heavy = make_planner(weather).plan(request(load=35_000)).routes[0]
    assert light.metrics.max_level == RiskLevel.SEVERE
    assert heavy.metrics.max_level == RiskLevel.NO_TRAVEL


def test_recommends_route_with_fewest_severe_miles():
    # storm hits from hour 5: slower routes spend longer inside it
    plan = make_planner(FakeWeather(wind=lambda h: 5 if h < 5 else 50)).plan(request())
    sev = {r.id: r.metrics.miles_by_level[RiskLevel.SEVERE] for r in plan.routes}
    assert plan.recommended_id == min(sev, key=sev.get)
    assert plan.reasons


def test_calm_weather_recommends_fastest_and_tags_it():
    plan = make_planner(FakeWeather()).plan(request())
    assert plan.recommended_id == "r1"
    assert "Fastest" in plan.routes[0].tags
    assert not plan.warnings


def test_warns_when_every_route_is_blocked():
    plan = make_planner(FakeWeather(wind=lambda h: 60)).plan(request())
    assert any("no-travel" in w for w in plan.warnings)


def test_flags_forecast_clamp_when_eta_beyond_window():
    plan = make_planner(FakeWeather(hours=3)).plan(request())
    assert any("forecast window" in w for w in plan.warnings)
    assert plan.routes[0].checkpoints[-1].weather.clamped


def test_weather_is_fetched_once_for_all_routes():
    weather = FakeWeather()
    make_planner(weather).plan(request())
    assert weather.calls == 1


def test_heatmap_has_values_for_every_hour_and_reflects_forecast():
    planner = make_planner(FakeWeather(wind=lambda h: 0 if h < 24 else 55))
    paths = tuple(r.points for r in three_routes())
    hm = planner.heatmap(HeatmapRequest(paths, DEPARTURE, 48))
    assert 0 < len(hm.points) <= 320
    p = hm.points[0]
    assert len(p.values) == 49
    assert p.values[0] == 0 and p.values[48] == 100
