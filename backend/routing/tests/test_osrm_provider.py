import re

import polyline
import pytest
import requests
import responses

from routing.services.errors import NoRouteError, UpstreamError
from routing.services.routing_provider import OsrmProvider, distinct_routes

from .fakes import line

URL = re.compile(r"https://osrm\.test/route/v1/driving/.*")
A, B = (40.0, -100.0), (40.0, -92.0)


def raw(points, dur=28_800):
    return {"geometry": polyline.encode(list(points), 5), "distance": 680_000, "duration": dur}


def provider():
    return OsrmProvider("https://osrm.test", requests.Session())


@responses.activate
def test_uses_native_alternatives_when_osrm_returns_enough():
    routes = [raw(line(A, B, bend=b), 28_800 + i * 900) for i, b in enumerate((0, 1.5, -3))]
    responses.add(responses.GET, URL, json={"code": "Ok", "routes": routes})
    out = provider().routes(A, B, 3)
    assert len(out) == 3 and len(responses.calls) == 1
    assert out[0].duration_s <= out[1].duration_s <= out[2].duration_s


@responses.activate
def test_fills_missing_routes_with_via_point_detours():
    def cb(request):
        import json
        from urllib.parse import unquote

        coords = unquote(request.url.split("/driving/")[1].split("?")[0]).split(";")
        if len(coords) == 2:
            return 200, {}, json.dumps({"code": "Ok", "routes": [raw(line(A, B))]})
        lon, lat = (float(x) for x in coords[1].split(","))
        pts = line(A, (lat, lon), 60)[:-1] + line((lat, lon), B, 60)
        return 200, {}, json.dumps({"code": "Ok", "routes": [raw(pts, 33_000)]})

    responses.add_callback(responses.GET, URL, callback=cb)
    out = provider().routes(A, B, 3)
    assert len(out) == 3
    assert len(responses.calls) == 1 + 4  # primary + four probed detours


@responses.activate
def test_slow_detours_are_discarded():
    def cb(request):
        import json

        n = request.url.split("/driving/")[1].split("?")[0].count(";")
        route = raw(line(A, B)) if n == 1 else raw(line(A, B, bend=3), 99_999)
        return 200, {}, json.dumps({"code": "Ok", "routes": [route]})

    responses.add_callback(responses.GET, URL, callback=cb)
    assert len(provider().routes(A, B, 3)) == 1


@responses.activate
def test_no_route_maps_to_domain_error():
    responses.add(responses.GET, URL, json={"code": "NoRoute", "message": "x"}, status=200)
    with pytest.raises(NoRouteError):
        provider().routes(A, B)


@responses.activate
def test_http_failure_maps_to_upstream_error():
    responses.add(responses.GET, URL, body=requests.ConnectionError("boom"))
    with pytest.raises(UpstreamError):
        provider().routes(A, B)


def test_distinct_routes_drops_near_duplicates():
    from routing.domain.types import RouteGeometry

    a = RouteGeometry(line(A, B), 1, 100)
    dup = RouteGeometry(line(A, B, bend=0.001), 1, 110)
    far = RouteGeometry(line(A, B, bend=2), 1, 120)
    assert [r.duration_s for r in distinct_routes([a, dup, far], 3)] == [100, 120]
