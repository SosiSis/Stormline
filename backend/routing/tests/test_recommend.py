from routing.domain.recommend import Candidate, explain, rank
from routing.domain.types import RiskLevel, RouteMetrics


def cand(rid, severe=0.0, high=0.0, avg=0.5, minutes=480, no_travel=0.0):
    miles = {lvl: 0.0 for lvl in RiskLevel}
    miles[RiskLevel.SEVERE], miles[RiskLevel.HIGH], miles[RiskLevel.NO_TRAVEL] = (
        severe,
        high,
        no_travel,
    )
    return Candidate(rid, rid.upper(), RouteMetrics(400, miles, avg, RiskLevel.LOW), minutes * 60)


def ids(cs):
    return [c.route_id for c in rank(cs)]


def test_fewest_severe_miles_wins_even_if_slower():
    assert (
        ids([cand("fast", severe=40, minutes=300), cand("safe", severe=0, minutes=600)])[0]
        == "safe"
    )


def test_high_miles_break_severe_ties():
    assert ids([cand("a", high=60), cand("b", high=10)])[0] == "b"


def test_average_risk_breaks_high_ties():
    assert ids([cand("a", avg=0.9), cand("b", avg=0.4)])[0] == "b"


def test_time_breaks_remaining_ties():
    assert ids([cand("slow", minutes=600), cand("fast", minutes=500)])[0] == "fast"


def test_tolerance_treats_near_equal_exposure_as_equal_so_time_decides():
    # 0.3 mi of severe is noise; the 2-hour faster route should win
    assert (
        ids([cand("noisy", severe=0.3, minutes=300), cand("clean", severe=0, minutes=420)])[0]
        == "noisy"
    )


def test_no_travel_routes_rank_last():
    assert ids([cand("blocked", no_travel=20, severe=0), cand("ok", severe=80)])[0] == "ok"


def test_explain_reports_first_deciding_criterion():
    best, other = cand("safe", severe=0), cand("fast", severe=40, minutes=300)
    assert "40 fewer severe-weather miles than FAST" in explain(best, [other])[0]
    assert "faster" in explain(cand("a", minutes=400), [cand("b", minutes=480)])[0]
    assert explain(best, []) == ["Only one drivable route was found."]
