// Checks that the web KPIs match the Python reference values.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as k from "../kpis.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const payload = read("../data/dashboard.json");
const expected = read("../../tests/fixtures/expected_kpis.json");
const records = k.toRecords(payload);

function close(actual, wanted, path) {
  if (typeof wanted === "number" && typeof actual === "number") {
    assert.ok(Math.abs(actual - wanted) <= 0.011, `${path}: ${actual} != ${wanted}`);
  } else if (wanted && typeof wanted === "object") {
    assert.equal(Object.keys(actual).length, Object.keys(wanted).length, `${path} size`);
    for (const key of Object.keys(wanted)) close(actual[key], wanted[key], `${path}.${key}`);
  } else {
    assert.equal(actual, wanted, path);
  }
}

for (const [name, c] of Object.entries(expected)) {
  test(`KPIs match Python for case "${name}"`, () => {
    const sub = k.applyFilters(records, c.filters);
    close(k.summary(sub), c.summary, "summary");
    close(k.monthly(sub), c.monthly, "monthly");
    close(k.bySite(sub), c.by_site, "by_site");
    close(k.topEmployees(sub), c.top_employees, "top_employees");
  });
}

test("daily series covers every day of 2025 once", () => {
  const d = k.daily(records);
  assert.equal(d.length, 365);
  assert.equal(new Set(d.map((x) => x.date)).size, 365);
});
