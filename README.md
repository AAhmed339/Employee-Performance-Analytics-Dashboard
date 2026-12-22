# Employee Performance Analytics Dashboard

**English** | [العربية](README.ar.md)

A Power BI dashboard for tracking sales, target achievement, attendance, working hours and overtime per employee and per site, with a bilingual web edition that runs the same KPIs on a public synthetic sample dataset.

[![CI](https://github.com/AAhmed339/Employee-Performance-Analytics-Dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/AAhmed339/Employee-Performance-Analytics-Dashboard/actions/workflows/ci.yml)

**Live web edition:** https://aahmed339.github.io/Employee-Performance-Analytics-Dashboard/

![Web edition: performance overview](assets/screenshots/overview-en.png)

## Business problem

Branch managers usually keep sales in the point-of-sale system and attendance in the time-clock system. Answering simple questions such as "who is hitting target", "which site is losing hours to lateness" or "how much overtime are we paying for each riyal of sales" means stitching spreadsheets together every month. This project puts both sides in one model and one screen.

## Objectives

- Track sales, invoices, average invoice and target achievement by employee, site, month and day.
- Monitor attendance quality: lateness, unexcused absence, missing punches, leave and rest days.
- Measure working hours, overtime and productivity (sales per work hour).
- Compare employees on one scorecard to support fair, data-based evaluation.

## What is in this repository

| Part | Description |
|------|-------------|
| Power BI report | The original two-page Arabic report (Performance overview, Attendance & operations), developed using simulated operational data. The `.pbix` file and its source dataset are not publicly available; a preview is below. |
| Web edition (`web/`) | A dependency-free HTML/JS dashboard in English and Arabic (RTL), deployed on GitHub Pages. |
| Analytics package (`analytics/epa/`) | Python code that generates the sample dataset and defines every KPI. |
| Sample data (`data/sample/`) | 3,285 synthetic daily records: 9 employees, 4 sites, calendar year 2025. |
| Tests (`tests/`, `web/tests/`) | Python tests for data rules and KPI logic, plus JavaScript tests that check the web KPIs match the Python values. |

## Screenshots

### Original Power BI report

![Power BI report preview](assets/powerbi-dashboard-preview.png)

The Power BI report itself is not published, so it was not re-run for this update. The image above is the author's preview of the report, developed using simulated data for analytical and demonstration purposes.

### Web edition

| Attendance & operations | Focus on one employee, with hover details |
|---|---|
| ![Attendance view](assets/screenshots/attendance-en.png) | ![Employee focus](assets/screenshots/employee-focus-en.png) |

| Arabic, right-to-left | Mobile (Arabic) |
|---|---|
| ![Arabic overview](assets/screenshots/overview-ar.png) | ![Mobile view](assets/screenshots/mobile-ar.png) |

All web screenshots were captured from the running web edition with the synthetic sample data.

## Main features

- **Two views**, matching the Power BI report: *Performance overview* and *Attendance & operations*.
- **Filters** for employee, site, month and a date range, applied to every tile, chart and table.
- **KPI tiles**: total sales, target achievement against 100%, average invoice, invoices, sales per work hour, working hours, overtime share, average rating, attendance rate, violations, lateness, unexcused absences, missing punches and leave days.
- **Charts**: monthly sales, daily sales trend, sales by site, target achievement by site against a 100% line, day-status breakdown and violations by month. Every chart has hover details.
- **Employee scorecard**: sortable comparison of sales, target %, invoices, average invoice, sales per hour, attendance rate, rating and violations. Clicking a name filters the whole dashboard to that employee.
- **Attendance log**: paged daily records with shift, check-in/out, hours, overtime and a status filter. Missing check-outs are flagged.
- **English and Arabic** with full right-to-left layout, Latin digits and localized dates.
- Responsive layout for desktop and mobile, keyboard-accessible tabs and sorting, loading and error states.

## KPI definitions

The same definitions are implemented in `analytics/epa/kpis.py` and `web/kpis.js`, and the tests keep them identical.

| KPI | Definition |
|-----|-----------|
| Target achievement | Sales ÷ target. The daily target is the monthly target ÷ 22, counted on scheduled days only (rest days and approved leave carry no target). |
| Average invoice | Sales ÷ number of invoices |
| Sales per work hour | Sales ÷ working hours |
| Attendance rate | Days worked ÷ scheduled days (all days except rest days and approved leave) |
| Days worked | Days with status present, late or missing punch |
| Violations | Late arrivals + unexcused absences + missing punches |
| Overtime | Hours worked beyond the 8-hour shift |
| Average rating | Mean supervisor rating (1–5) on days worked |

## Dataset

**Power BI report:** Built using simulated operational data covering sales, attendance, working hours, shifts and employee performance for analytical and demonstration purposes.

**Web edition:** Uses a synthetic dataset created by `analytics/epa/generate.py` with a fixed seed, so it is identical on every run. It mirrors the structure of the original Power BI report: employees, sites, morning and evening shifts, daily attendance status, check-in/out times, invoices, sales, daily targets and ratings.

Names and sites in the web edition are fictional. All reported figures are used for demonstration purposes and do not represent actual employee performance or business operations.

| File | Rows | Content |
|------|------|---------|
| `data/sample/daily_records.csv` | 3,285 | One row per employee per day |
| `data/sample/employees.csv` | 9 | Employee ID, English and Arabic name, home site |
| `data/sample/sites.csv` | 4 | Site ID with English and Arabic name |

## Findings

**From the Power BI report preview (simulated data, full year 2025):** The dashboard illustrates the performance of 9 employees, with approximately 10M in sales at 100.97% of target, an average invoice value of 152.88 and an average performance rating of 4.20.

The simulated team recorded 21.48K working hours, including 282.79 overtime hours, across approximately 3K working days. The attendance page illustrates 22 violations, 51 missing punches and 63 absence days.

**From the synthetic sample data (illustrative results):** The views separate sales volume from operational efficiency. Central Branch has the highest sales because it has three employees, yet North Branch has the best target achievement (98.5%) and West Branch trails at 84.1%.

One employee leads both on total sales (104.2% of target) and on sales per work hour (602.6). Violations make up 9.3% of recorded days, most of them late arrivals.

These findings demonstrate the dashboard's capabilities in performance monitoring, KPI reporting, business intelligence and data-driven decision-making. They are illustrative results rather than actual business outcomes.

## Run it locally

Requirements: Python 3.10+ and Node.js 18+ (Node is only needed for the JavaScript tests).

```bash
git clone https://github.com/AAhmed339/Employee-Performance-Analytics-Dashboard.git
cd Employee-Performance-Analytics-Dashboard
pip install -r requirements.txt

# Rebuild the sample data, the web data file and the test fixture
cd analytics && python -m epa.export && cd ..

# Run the tests
python -m pytest -q
cd web && npm test && cd ..

# Open the web edition
python -m http.server 8000 --directory web
# then visit http://localhost:8000  (add ?lang=ar for Arabic)
```

## Tools and technologies

Microsoft Power BI, DAX, Power Query, Excel, Python (pandas, NumPy), JavaScript, SVG, HTML/CSS, pytest, Node test runner, GitHub Actions, GitHub Pages.

## Project structure

```
analytics/epa/      sample data generator, KPI definitions, export script
data/sample/        synthetic CSV dataset
web/                bilingual web dashboard (static, no build step)
tests/              Python tests and the shared KPI fixture
assets/             Power BI preview and web screenshots
.github/workflows/  CI and GitHub Pages deployment
```

## Author

**Ahmed Aljabri**
Data Analytics | Business Intelligence | Artificial Intelligence

- GitHub: [AAhmed339](https://github.com/AAhmed339)
- Portfolio: [aahmed339.github.io](https://aahmed339.github.io)
