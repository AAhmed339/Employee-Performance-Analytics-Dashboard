import json
from pathlib import Path

import pytest
from epa import kpis
from epa.export import CASES, expected_kpis
from epa.generate import generate

FIXTURE = Path(__file__).parent / "fixtures" / "expected_kpis.json"


@pytest.fixture(scope="module")
def records():
    return generate().records


def test_fixture_is_up_to_date(records):
    """The fixture the JavaScript tests use must match the current Python KPIs."""
    assert json.loads(FIXTURE.read_text(encoding="utf-8")) == json.loads(
        json.dumps(expected_kpis(records))
    )


def test_summary_identities(records):
    s = kpis.summary(records)
    assert s["employees"] == 9
    assert sum(s["status_counts"].values()) == len(records)
    assert s["violations"] == (s["status_counts"]["late"] + s["absences"] + s["missing_punches"])
    assert s["avg_invoice"] == pytest.approx(s["total_sales"] / s["invoices"], abs=0.01)
    target = records["daily_target"].sum()
    assert s["target_achievement"] == pytest.approx(s["total_sales"] / target, abs=1e-4)


def test_breakdowns_add_up(records):
    s = kpis.summary(records)
    assert sum(m["sales"] for m in kpis.monthly(records)) == pytest.approx(s["total_sales"])
    assert sum(m["invoices"] for m in kpis.monthly(records)) == s["invoices"]
    assert sum(x["sales"] for x in kpis.by_site(records)) == pytest.approx(s["total_sales"])


def test_top_employees_sorted_and_limited(records):
    top = kpis.top_employees(records, n=5)
    assert len(top) == 5
    assert [t["sales"] for t in top] == sorted((t["sales"] for t in top), reverse=True)


def test_filters(records):
    sub = kpis.apply_filters(records, CASES["site_s2_march"])
    assert set(sub["site_id"]) == {"S2"}
    assert set(sub["date"].str.slice(5, 7)) == {"03"}
    q2 = kpis.apply_filters(records, CASES["q2_range"])
    assert q2["date"].min() == "2025-04-01" and q2["date"].max() == "2025-06-30"


def test_empty_selection_returns_nulls_not_errors(records):
    s = kpis.summary(kpis.apply_filters(records, CASES["empty"]))
    assert s["total_sales"] == 0 and s["invoices"] == 0
    assert s["avg_invoice"] is None and s["target_achievement"] is None
    assert s["avg_rating"] is None
