import pytest

from routing.domain.geometry import (
    bearing_deg,
    corridor_points,
    cumulative_miles,
    decimate,
    haversine_mi,
    offset_point,
    point_at,
)


def test_haversine_one_degree_latitude():
    assert haversine_mi((40, -100), (41, -100)) == pytest.approx(69.09, abs=0.1)


def test_cumulative_and_point_at():
    pts = [(0.0, 0.0), (0.0, 1.0), (0.0, 2.0)]
    cum = cumulative_miles(pts)
    assert cum[0] == 0 and cum[-1] == pytest.approx(2 * 69.09, abs=0.2)
    mid = point_at(pts, cum, cum[-1] / 2)
    assert mid == pytest.approx((0.0, 1.0), abs=1e-6)
    assert point_at(pts, cum, -5) == pts[0]
    assert point_at(pts, cum, 1e9) == pts[-1]


def test_point_at_handles_duplicate_vertices():
    pts = [(0.0, 0.0), (0.0, 0.0), (0.0, 1.0)]
    cum = cumulative_miles(pts)
    assert point_at(pts, cum, 10)[1] > 0


def test_offset_point_roundtrip_distance_and_bearing():
    start = (40.0, -100.0)
    end = offset_point(start, 90, 50)
    assert haversine_mi(start, end) == pytest.approx(50, abs=0.01)
    assert bearing_deg(start, end) == pytest.approx(90, abs=0.5)


def test_decimate_keeps_endpoints_and_thins():
    pts = [(0.0, i * 0.0001) for i in range(1000)]
    out = decimate(pts, 0.5)
    assert out[0] == pts[0] and out[-1] == pts[-1] and len(out) < 200


def test_corridor_points_are_offset_from_centre_line():
    pts = [(40.0, -100.0 + i * 0.1) for i in range(81)]
    cps = corridor_points(pts, 50, 15)
    assert len(cps) % 3 == 0 and len(cps) >= 3 * 5
    centre, left, right = cps[0], cps[1], cps[2]
    assert haversine_mi(centre, left) == pytest.approx(15, abs=0.1)
    assert left[0] != right[0]
