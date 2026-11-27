from datetime import UTC, datetime, timedelta

import pytest
import requests
import responses

from routing.services.errors import UpstreamError
from routing.services.weather_provider import OpenMeteoProvider

URL = "https://om.test/v1/forecast"
START = datetime(2030, 1, 15, 12, tzinfo=UTC)


def loc(wind=10.0, rain=0.0, showers=0.0, snow=0.0, n=48):
    times = [
        (datetime(2030, 1, 15, tzinfo=UTC) + timedelta(hours=i)).strftime("%Y-%m-%dT%H:%M")
        for i in range(n)
    ]
    return {
        "hourly": {
            "time": times,
            "wind_speed_10m": [wind] * n,
            "rain": [rain] * n,
            "showers": [showers] * n,
            "snowfall": [snow] * n,
        }
    }


def provider():
    return OpenMeteoProvider(URL, requests.Session(), cache_seconds=60)


@responses.activate
def test_parses_multi_location_response_and_requests_us_units():
    responses.add(
        responses.GET, URL, json=[loc(wind=12, rain=0.1, showers=0.05), loc(wind=40, snow=1.5)]
    )
    a, b = provider().hourly([(40.0, -100.0), (41.0, -99.0)], START, START + timedelta(hours=6))
    assert a.wind_mph[0] == 12 and a.rain_in_hr[0] == pytest.approx(0.15)
    assert b.wind_mph[0] == 40 and b.snow_in_hr[0] == 1.5
    assert a.start == datetime(2030, 1, 15, tzinfo=UTC)
    q = responses.calls[0].request.params
    assert q["wind_speed_unit"] == "mph" and q["precipitation_unit"] == "inch"
    assert q["start_date"] == "2030-01-15" and q["end_date"] == "2030-01-15"


@responses.activate
def test_single_location_object_response():
    responses.add(responses.GET, URL, json=loc())
    assert len(provider().hourly([(40.0, -100.0)], START, START)) == 1


@responses.activate
def test_null_values_become_zero():
    data = loc()
    data["hourly"]["wind_speed_10m"][0] = None
    responses.add(responses.GET, URL, json=data)
    assert provider().hourly([(40.0, -100.0)], START, START)[0].wind_mph[0] == 0.0


@responses.activate
def test_second_call_is_served_from_cache_and_nearby_points_share_entries():
    responses.add(responses.GET, URL, json=loc())
    p = provider()
    p.hourly([(40.001, -100.001)], START, START)
    p.hourly([(40.002, -100.002)], START, START)  # same ~1 km cell
    assert len(responses.calls) == 1


@responses.activate
def test_deduplicates_identical_points_in_one_request():
    responses.add(responses.GET, URL, json=loc())
    out = provider().hourly([(40.0, -100.0)] * 3, START, START)
    assert len(out) == 3 and len(responses.calls) == 1


@responses.activate
def test_batches_large_requests():
    def cb(request):
        import json

        n = len(request.params["latitude"].split(","))
        return 200, {}, json.dumps([loc() for _ in range(n)])

    responses.add_callback(responses.GET, URL, callback=cb)
    pts = [(30 + i * 0.1, -100.0) for i in range(120)]
    assert len(provider().hourly(pts, START, START)) == 120
    assert len(responses.calls) == 3


@responses.activate
def test_api_error_maps_to_upstream_error():
    responses.add(responses.GET, URL, json={"error": True, "reason": "bad date"}, status=400)
    with pytest.raises(UpstreamError, match="bad date"):
        provider().hourly([(40.0, -100.0)], START, START)
