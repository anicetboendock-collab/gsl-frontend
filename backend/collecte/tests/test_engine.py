from datetime import UTC, datetime, timedelta
from decimal import Decimal

from collecte.engine import CampaignRules, check_submission, iac_scores, point_in_campaign, quorum, ussd_points

# Carre approximatif autour de Kawama (Lualaba), coordonnees GeoJSON [lon, lat].
POLYGON = {
    "type": "Polygon",
    "coordinates": [[[25.40, -10.75], [25.50, -10.75], [25.50, -10.65], [25.40, -10.65], [25.40, -10.75]]],
}
RULES = CampaignRules(polygon=POLYGON, chefferies=("Kawama", "Musompo", "Mutshatsha"))
NOW = datetime(2026, 10, 12, 10, 0, tzinfo=UTC)
REFS = {"AC2.1", "AC3.1"}


def check(**overrides):
    params = dict(
        latitude=Decimal("-10.70"),
        longitude=Decimal("25.45"),
        accuracy_m=Decimal("6"),
        device_captured_at=NOW - timedelta(hours=2),
        server_received_at=NOW,
        chefferie="Kawama",
        photo_count=2,
        answers={"AC2.1": 3, "AC3.1": 4},
        expected_refs=REFS,
        household_already_counted=False,
    )
    params.update(overrides)
    return check_submission(RULES, **params)


def test_valid_submission_is_accepted():
    result = check()
    assert result.accepted and result.reasons == []


def test_point_outside_concession_polygon_is_refused():
    assert not point_in_campaign(RULES, Decimal("-10.60"), Decimal("25.45"))
    assert "hors du perimetre" in check(latitude=Decimal("-10.60")).reasons[0]


def test_gps_accuracy_above_ten_metres_is_refused():
    assert not check(accuracy_m=Decimal("10.5")).accepted
    assert check(accuracy_m=Decimal("10")).accepted


def test_fewer_than_two_in_app_photos_is_refused():
    assert not check(photo_count=1).accepted


def test_device_clock_in_the_future_is_refused():
    assert not check(device_captured_at=NOW + timedelta(hours=1)).accepted


def test_stale_submission_beyond_allowed_skew_is_refused():
    assert not check(device_captured_at=NOW - timedelta(days=3)).accepted


def test_duplicate_household_and_unknown_chefferie_are_refused():
    assert not check(household_already_counted=True).accepted
    assert not check(chefferie="Autre village").accepted


def test_answers_must_be_complete_and_on_the_likert_scale():
    assert not check(answers={"AC2.1": 3}).accepted
    assert not check(answers={"AC2.1": 5, "AC3.1": 1}).accepted


def test_quorum_requires_100_households_on_3_chefferies():
    two_villages = [(f"H{i}", "Kawama" if i % 2 else "Musompo") for i in range(150)]
    q = quorum(two_villages, RULES)
    assert not q.reached and q.chefferies == 2
    three_villages = [(f"H{i}", RULES.chefferies[i % 3]) for i in range(100)]
    assert quorum(three_villages, RULES).reached
    assert not quorum(three_villages[:99], RULES).reached


def test_ussd_bands_from_the_iac_workbook():
    assert ussd_points(75, 100) == (Decimal("75.00"), Decimal("6"))
    assert ussd_points(74, 100)[1] == Decimal("3")
    assert ussd_points(50, 100)[1] == Decimal("3")
    assert ussd_points(49, 100)[1] == Decimal("0")
    assert ussd_points(0, 0) == (Decimal("0"), Decimal("0"))


def test_iac_criterion_score_is_likert_mean_scaled_to_max_points():
    scores = iac_scores(
        {"AC2.1": Decimal("10"), "AC1.3": Decimal("6")},
        [{"AC2.1": 4}, {"AC2.1": 2}],
        ussd_favorable=80,
        ussd_total=100,
    )
    assert scores == {"AC2.1": Decimal("7.50"), "AC1.3": Decimal("6")}
