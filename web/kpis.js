// KPI definitions for the web dashboard. Mirrors analytics/epa/kpis.py:
// both are tested against tests/fixtures/expected_kpis.json.

export const STATUSES = ["present", "late", "off", "absent", "missing_punch", "leave"];
const WORKED = new Set(["present", "late", "missing_punch"]);
const VIOLATIONS = new Set(["late", "absent", "missing_punch"]);

const round = (v, d = 2) => (v === null ? null : Math.round(v * 10 ** d) / 10 ** d);
const ratio = (n, d) => (d === 0 ? null : n / d);

/** Turn the compact {columns, rows} payload into an array of record objects. */
export function toRecords(payload) {
  const { columns, rows } = payload;
  return rows.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]])));
}

export function applyFilters(records, f = {}) {
  return records.filter(
    (r) =>
      (!f.employee_id || r.employee_id === f.employee_id) &&
      (!f.site_id || r.site_id === f.site_id) &&
      (!f.month || Number(r.date.slice(5, 7)) === Number(f.month)) &&
      (!f.date_from || r.date >= f.date_from) &&
      (!f.date_to || r.date <= f.date_to),
  );
}

export function summary(records) {
  let sales = 0, invoices = 0, target = 0, hours = 0, overtime = 0, workDays = 0;
  let ratingSum = 0, ratingN = 0, violations = 0;
  const statusCounts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  const employees = new Set();
  for (const r of records) {
    sales += r.sales;
    invoices += r.invoices;
    target += r.daily_target;
    hours += r.hours;
    overtime += r.overtime;
    statusCounts[r.status] += 1;
    employees.add(r.employee_id);
    if (VIOLATIONS.has(r.status)) violations += 1;
    if (WORKED.has(r.status)) {
      workDays += 1;
      if (r.rating !== null) { ratingSum += r.rating; ratingN += 1; }
    }
  }
  return {
    total_sales: round(sales),
    invoices,
    avg_invoice: round(ratio(sales, invoices)),
    target_achievement: round(ratio(sales, target), 4),
    employees: employees.size,
    work_hours: round(hours),
    overtime_hours: round(overtime),
    work_days: workDays,
    attendance_rate: round(ratio(workDays, records.length - statusCounts.off - statusCounts.leave), 4),
    sales_per_hour: round(ratio(sales, hours)),
    avg_rating: round(ratingN ? ratingSum / ratingN : null),
    status_counts: statusCounts,
    violations,
    missing_punches: statusCounts.missing_punch,
    absences: statusCounts.absent,
  };
}

function groupSum(records, keyFn, fields) {
  const map = new Map();
  for (const r of records) {
    const k = keyFn(r);
    if (!map.has(k)) map.set(k, Object.fromEntries(fields.map((f) => [f, 0])));
    const acc = map.get(k);
    for (const f of fields) acc[f] += r[f];
  }
  return map;
}

export function monthly(records) {
  const m = groupSum(records, (r) => r.date.slice(0, 7), ["sales", "invoices"]);
  return [...m.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, sales: round(v.sales), invoices: v.invoices }));
}

export function daily(records) {
  const m = groupSum(records, (r) => r.date, ["sales"]);
  return [...m.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({ date, sales: round(v.sales) }));
}

export function bySite(records) {
  const m = groupSum(records, (r) => r.site_id, ["sales"]);
  return [...m.entries()]
    .map(([site_id, v]) => ({ site_id, sales: round(v.sales) }))
    .sort((a, b) => b.sales - a.sales);
}

export function topEmployees(records, n = 5) {
  const m = groupSum(records, (r) => r.employee_id, ["sales", "invoices", "daily_target"]);
  return [...m.entries()]
    .sort(([ea, a], [eb, b]) => b.sales - a.sales || ea.localeCompare(eb))
    .slice(0, n)
    .map(([employee_id, v]) => ({
      employee_id,
      sales: round(v.sales),
      invoices: v.invoices,
      avg_invoice: round(ratio(v.sales, v.invoices)),
      target_achievement: round(ratio(v.sales, v.daily_target), 4),
    }));
}
