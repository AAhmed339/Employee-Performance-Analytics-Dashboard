"""KPI definitions for the dashboard.

Every measure here has a twin in web/kpis.js. The test suite checks both against
the same expected values, so the web dashboard and the Python analysis never drift.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import pandas as pd

from .generate import STATUSES, VIOLATION_STATUSES, WORKED_STATUSES


@dataclass(frozen=True)
class Filters:
    employee_id: str | None = None
    site_id: str | None = None
    month: int | None = None  # 1..12
    date_from: str | None = None  # ISO date, inclusive
    date_to: str | None = None  # ISO date, inclusive


def apply_filters(records: pd.DataFrame, f: Filters) -> pd.DataFrame:
    mask = pd.Series(True, index=records.index)
    if f.employee_id:
        mask &= records["employee_id"] == f.employee_id
    if f.site_id:
        mask &= records["site_id"] == f.site_id
    if f.month:
        mask &= records["date"].str.slice(5, 7).astype(int) == f.month
    if f.date_from:
        mask &= records["date"] >= f.date_from
    if f.date_to:
        mask &= records["date"] <= f.date_to
    return records[mask]


def _ratio(num: float, den: float) -> float | None:
    return None if den == 0 else num / den


def summary(records: pd.DataFrame) -> dict[str, Any]:
    """Headline KPIs for a (filtered) set of daily records."""
    worked = records[records["status"].isin(WORKED_STATUSES)]
    sales = float(records["sales"].sum())
    invoices = int(records["invoices"].sum())
    status_counts = {s: int((records["status"] == s).sum()) for s in STATUSES}
    ratings = worked["rating"].dropna()
    return {
        "total_sales": round(sales, 2),
        "invoices": invoices,
        "avg_invoice": _round(_ratio(sales, invoices)),
        "target_achievement": _round(_ratio(sales, float(records["daily_target"].sum())), 4),
        "employees": int(records["employee_id"].nunique()),
        "work_hours": round(float(records["hours"].sum()), 2),
        "overtime_hours": round(float(records["overtime"].sum()), 2),
        "work_days": int(len(worked)),
        # Share of scheduled days (not off, not approved leave) the employee actually worked.
        "attendance_rate": _round(
            _ratio(len(worked), int((~records["status"].isin(["off", "leave"])).sum())), 4
        ),
        "sales_per_hour": _round(_ratio(sales, float(records["hours"].sum()))),
        "avg_rating": _round(float(ratings.mean()) if len(ratings) else None),
        "status_counts": status_counts,
        "violations": int(records["status"].isin(VIOLATION_STATUSES).sum()),
        "missing_punches": status_counts["missing_punch"],
        "absences": status_counts["absent"],
    }


def _round(value: float | None, digits: int = 2) -> float | None:
    return None if value is None else round(value, digits)


def monthly(records: pd.DataFrame) -> list[dict[str, Any]]:
    g = records.assign(month=records["date"].str.slice(0, 7)).groupby("month", sort=True)
    out = g.agg(sales=("sales", "sum"), invoices=("invoices", "sum")).reset_index()
    return [
        {"month": r.month, "sales": round(r.sales, 2), "invoices": int(r.invoices)}
        for r in out.itertuples()
    ]


def by_site(records: pd.DataFrame) -> list[dict[str, Any]]:
    out = records.groupby("site_id")["sales"].sum().sort_values(ascending=False)
    return [{"site_id": k, "sales": round(float(v), 2)} for k, v in out.items()]


def top_employees(records: pd.DataFrame, n: int = 5) -> list[dict[str, Any]]:
    g = records.groupby("employee_id").agg(
        sales=("sales", "sum"), invoices=("invoices", "sum"), target=("daily_target", "sum")
    )
    g = g.sort_values(["sales", "employee_id"], ascending=[False, True]).head(n)
    return [
        {
            "employee_id": emp,
            "sales": round(float(r.sales), 2),
            "invoices": int(r.invoices),
            "avg_invoice": _round(_ratio(r.sales, r.invoices)),
            "target_achievement": _round(_ratio(r.sales, r.target), 4),
        }
        for emp, r in g.iterrows()
    ]
