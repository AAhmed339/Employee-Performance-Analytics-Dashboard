import pandas as pd
import pytest
from epa.generate import EMPLOYEES, SITES, STATUSES, generate


@pytest.fixture(scope="module")
def ds():
    return generate()


def test_generation_is_deterministic(ds):
    again = generate()
    pd.testing.assert_frame_equal(ds.records, again.records)


def test_one_row_per_employee_per_day(ds):
    r = ds.records
    assert len(r) == len(EMPLOYEES) * 365
    assert not r.duplicated(["date", "employee_id"]).any()


def test_codes_are_valid(ds):
    r = ds.records
    assert set(r["status"]) <= set(STATUSES)
    assert set(r["site_id"]) <= set(SITES)
    assert set(r["employee_id"]) == set(ds.employees["employee_id"])


def test_non_working_days_have_no_activity(ds):
    idle = ds.records[ds.records["status"].isin(["off", "leave", "absent"])]
    assert (idle["sales"] == 0).all()
    assert (idle["hours"] == 0).all()
    assert idle["rating"].isna().all()
    assert (idle["check_in"] == "").all()


def test_values_are_in_range(ds):
    r = ds.records
    assert (r["sales"] >= 0).all() and (r["invoices"] >= 0).all()
    assert (r["overtime"] >= 0).all() and (r["overtime"] <= r["hours"]).all()
    assert r["rating"].dropna().between(1, 5).all()


def test_missing_punch_has_no_check_out(ds):
    mp = ds.records[ds.records["status"] == "missing_punch"]
    assert len(mp) > 0
    assert (mp["check_out"] == "").all() and (mp["check_in"] != "").all()


def test_off_and_leave_days_carry_no_target(ds):
    r = ds.records
    assert (r.loc[r["status"].isin(["off", "leave"]), "daily_target"] == 0).all()


def test_committed_sample_matches_generator(ds):
    committed = pd.read_csv("data/sample/daily_records.csv", keep_default_na=False)
    assert len(committed) == len(ds.records)
    assert committed["sales"].astype(float).sum() == pytest.approx(ds.records["sales"].sum())
