"""Write the sample CSVs, the web dashboard data file and the KPI test fixture."""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

from . import kpis
from .generate import generate, write_csv

ROOT = Path(__file__).resolve().parents[2]

# Filter cases shared by the Python and JavaScript tests.
CASES = {
    "all": kpis.Filters(),
    "employee_emp03": kpis.Filters(employee_id="EMP03"),
    "site_s2_march": kpis.Filters(site_id="S2", month=3),
    "q2_range": kpis.Filters(date_from="2025-04-01", date_to="2025-06-30"),
    "empty": kpis.Filters(employee_id="EMP01", site_id="S4"),
}


def web_payload(ds) -> dict:
    cols = list(ds.records.columns)
    rows = ds.records.astype(object).where(pd.notna(ds.records), None).values.tolist()
    return {
        "meta": {"year": 2025, "synthetic": True},
        "sites": ds.sites.to_dict(orient="records"),
        "employees": ds.employees.to_dict(orient="records"),
        "columns": cols,
        "rows": rows,
    }


def expected_kpis(records: pd.DataFrame) -> dict:
    out = {}
    for name, f in CASES.items():
        sub = kpis.apply_filters(records, f)
        out[name] = {
            "filters": {k: v for k, v in f.__dict__.items() if v is not None},
            "summary": kpis.summary(sub),
            "monthly": kpis.monthly(sub),
            "by_site": kpis.by_site(sub),
            "top_employees": kpis.top_employees(sub),
        }
    return out


def main() -> None:
    ds = generate()
    write_csv(ds, ROOT / "data" / "sample")
    (ROOT / "web" / "data").mkdir(parents=True, exist_ok=True)
    with open(ROOT / "web" / "data" / "dashboard.json", "w", encoding="utf-8") as fh:
        json.dump(web_payload(ds), fh, ensure_ascii=False, separators=(",", ":"))
    with open(ROOT / "tests" / "fixtures" / "expected_kpis.json", "w", encoding="utf-8") as fh:
        json.dump(expected_kpis(ds.records), fh, ensure_ascii=False, indent=1)
    print("Exported sample data, web data and KPI fixture.")


if __name__ == "__main__":
    main()
