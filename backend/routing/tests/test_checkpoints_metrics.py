from datetime import UTC, datetime, timedelta

import pytest

from routing.domain.checkpoints import checkpoint_distances, eta_at, segment_bounds
from routing.domain.metrics import compute_metrics, risk_segments
from routing.domain.types import Checkpoint, RiskAssessment, RiskLevel, WeatherSample

DEP = datetime(2030, 1, 1, 8, tzinfo=UTC)


def test_distances_every_interval_and_end_at_destination():
    assert checkpoint_distances(100, 25) == [0, 25, 50, 75, 100]
    assert checkpoint_distances(110, 50) == [0, 50, 100, 110]


def test_distances_merge_checkpoint_within_a_mile_of_destination():
    d = checkpoint_distances(100.5, 25)
    assert d[-1] == 100.5 and d[-2] == 75


def test_short_route():
    assert checkpoint_distances(4, 10) == [0, 4]


def test_eta_is_proportional():
    assert eta_at(DEP, 50, 100, 7200) == DEP + timedelta(hours=1)
    assert eta_at(DEP, 0, 100, 7200) == DEP
    assert eta_at(DEP, 100, 100, 7200) == DEP + timedelta(hours=2)


def test_segment_bounds_tile_the_route():
    d = checkpoint_distances(137, 25)
    bounds = segment_bounds(d, 137)
    assert bounds[0][0] == 0 and bounds[-1][1] == 137
    assert all(a[1] == b[0] for a, b in zip(bounds, bounds[1:], strict=False))
    assert sum(e - s for s, e in bounds) == pytest.approx(137)


def cp(i, d, level):
    a = RiskAssessment(level, level, RiskLevel.LOW, RiskLevel.LOW, ())
    return Checkpoint(i, d, 0, 0, DEP, WeatherSample(0, 0, 0, DEP), a)


def test_metrics_miles_and_average():
    levels = [RiskLevel.LOW, RiskLevel.SEVERE, RiskLevel.SEVERE, RiskLevel.LOW, RiskLevel.LOW]
    cps = [cp(i, d, lv) for i, (d, lv) in enumerate(zip([0, 25, 50, 75, 100], levels, strict=True))]
    m = compute_metrics(cps, 100)
    assert sum(m.miles_by_level.values()) == pytest.approx(100)
    assert m.miles_by_level[RiskLevel.SEVERE] == pytest.approx(50)
    assert m.avg_score == pytest.approx(1.5)
    assert m.max_level == RiskLevel.SEVERE


def test_risk_segments_merge_neighbours():
    levels = [RiskLevel.LOW, RiskLevel.HIGH, RiskLevel.HIGH, RiskLevel.LOW]
    cps = [cp(i, d, lv) for i, (d, lv) in enumerate(zip([0, 30, 60, 90], levels, strict=True))]
    segs = risk_segments(cps, 90)
    assert [s.level for s in segs] == [RiskLevel.LOW, RiskLevel.HIGH, RiskLevel.LOW]
    assert segs[0].start_mi == 0 and segs[-1].end_mi == 90
