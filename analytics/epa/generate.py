"""Generate a reproducible, fully synthetic sample dataset.

The original operational data behind the Power BI report is private. This module
builds a synthetic dataset with the same shape (employees, sites, shifts, daily
attendance and daily sales) so the KPIs and the web dashboard can be run and tested
publicly. No value in it describes a real person or business.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

YEAR = 2025
SEED = 2025

SITES = {
    "S1": ("North Branch", "فرع الشمال"),
    "S2": ("Central Branch", "فرع الوسط"),
    "S3": ("East Branch", "فرع الشرق"),
    "S4": ("West Branch", "فرع الغرب"),
}

# Synthetic staff: (id, English name, Arabic name, site, skill factor).
EMPLOYEES = [
    ("EMP01", "Khalid S.", "خالد س.", "S1", 1.12),
    ("EMP02", "Faisal M.", "فيصل م.", "S2", 1.05),
    ("EMP03", "Nora A.", "نورة ع.", "S3", 0.98),
    ("EMP04", "Omar H.", "عمر ح.", "S4", 0.93),
    ("EMP05", "Sara K.", "سارة ك.", "S1", 1.02),
    ("EMP06", "Majed R.", "ماجد ر.", "S2", 0.96),
    ("EMP07", "Huda T.", "هدى ت.", "S3", 1.08),
    ("EMP08", "Yousef D.", "يوسف د.", "S4", 0.90),
    ("EMP09", "Reem B.", "ريم ب.", "S2", 1.00),
]

STATUSES = ["present", "late", "off", "absent", "missing_punch", "leave"]
WORKED_STATUSES = {"present", "late", "missing_punch"}
VIOLATION_STATUSES = {"late", "absent", "missing_punch"}

SHIFTS = {"A": (8.0, 16.0), "B": (14.0, 22.0)}
SHIFT_HOURS = 8.0
MONTHLY_TARGET = 105_000.0

# Mild seasonality: stronger at the start of the year and around the year end.
SEASONALITY = np.array([1.06, 1.02, 1.08, 0.97, 1.00, 0.94, 0.92, 0.95, 0.99, 1.01, 0.97, 1.05])


@dataclass(frozen=True)
class Dataset:
    employees: pd.DataFrame
    sites: pd.DataFrame
    records: pd.DataFrame


def _fmt_time(hours: float | None) -> str:
    if hours is None or np.isnan(hours):
        return ""
    total_minutes = int(round(hours * 60)) % (24 * 60)
    return f"{total_minutes // 60:02d}:{total_minutes % 60:02d}"


def generate(year: int = YEAR, seed: int = SEED) -> Dataset:
    """Build the synthetic dataset. Same year and seed always give the same rows."""
    rng = np.random.default_rng(seed)
    employees = pd.DataFrame(
        EMPLOYEES, columns=["employee_id", "name_en", "name_ar", "site_id", "skill"]
    )
    sites = pd.DataFrame(
        [(k, en, ar) for k, (en, ar) in SITES.items()], columns=["site_id", "name_en", "name_ar"]
    )

    start = date(year, 1, 1)
    days = [start + timedelta(d) for d in range((date(year + 1, 1, 1) - start).days)]
    rows = []
    for emp_index, (emp_id, _, _, site_id, skill) in enumerate(EMPLOYEES):
        weekly_off = (emp_index % 7, (emp_index + 1) % 7)  # two rest days per week
        leave_start = int(rng.integers(30, 320))  # one annual leave block
        for day in days:
            shift = "A" if (day.isocalendar().week + emp_index) % 2 == 0 else "B"
            shift_start, shift_end = SHIFTS[shift]
            if day.weekday() in weekly_off:
                status = "off"
            elif leave_start <= day.timetuple().tm_yday < leave_start + 10:
                status = "leave"
            else:
                status = str(
                    rng.choice(
                        ["present", "late", "absent", "missing_punch"],
                        p=[0.86, 0.08, 0.025, 0.035],
                    )
                )

            check_in = check_out = None
            hours = overtime = sales = 0.0
            invoices = 0
            rating = None
            daily_target = 0.0 if status in ("off", "leave") else MONTHLY_TARGET / 22.0
            if status in WORKED_STATUSES:
                late_by = rng.uniform(0.25, 1.25) if status == "late" else rng.uniform(-0.25, 0.05)
                check_in = shift_start + late_by
                extra = rng.choice([0.0, 0.0, 0.0, rng.uniform(0.5, 3.0)])
                check_out = shift_end + extra + rng.uniform(-0.1, 0.1)
                if status == "missing_punch":
                    check_out = None
                    hours = SHIFT_HOURS  # credited at scheduled length until corrected
                else:
                    hours = round(check_out - check_in, 2)
                overtime = round(max(hours - SHIFT_HOURS, 0.0), 2)
                seasonal = SEASONALITY[day.month - 1] * (1.12 if day.weekday() in (3, 4) else 1.0)
                invoices = int(rng.poisson(26 * skill * seasonal))
                avg_ticket = rng.normal(168, 14)
                sales = round(max(invoices * avg_ticket, 0.0), 2)
                rating = round(float(np.clip(rng.normal(3.4 + skill, 0.45), 1, 5)), 1)
            rows.append(
                {
                    "date": day.isoformat(),
                    "employee_id": emp_id,
                    "site_id": site_id,
                    "shift": shift,
                    "shift_start": _fmt_time(shift_start),
                    "shift_end": _fmt_time(shift_end),
                    "status": status,
                    "check_in": _fmt_time(check_in),
                    "check_out": _fmt_time(check_out),
                    "hours": hours,
                    "overtime": overtime,
                    "invoices": invoices,
                    "sales": sales,
                    "daily_target": round(daily_target, 2),
                    "rating": rating,
                }
            )
    records = pd.DataFrame(rows)
    return Dataset(employees=employees.drop(columns="skill"), sites=sites, records=records)


def write_csv(dataset: Dataset, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    dataset.employees.to_csv(out_dir / "employees.csv", index=False)
    dataset.sites.to_csv(out_dir / "sites.csv", index=False)
    dataset.records.to_csv(out_dir / "daily_records.csv", index=False)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("data/sample"))
    parser.add_argument("--seed", type=int, default=SEED)
    args = parser.parse_args()
    write_csv(generate(seed=args.seed), args.out)
    print(f"Wrote sample data to {args.out}")


if __name__ == "__main__":
    main()
