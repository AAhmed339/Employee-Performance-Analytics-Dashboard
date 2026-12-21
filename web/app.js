import * as K from "./kpis.js";
import { STRINGS, MONTHS } from "./i18n.js";
import { columnChart, barList, areaChart, emptyState } from "./charts.js";

const STATUS_COLORS = {
  present: "var(--s-present)", late: "var(--s-late)", leave: "var(--s-leave)",
  absent: "var(--s-absent)", missing_punch: "var(--s-missing)", off: "var(--s-off)",
};
const STATUS_ORDER = ["present", "late", "leave", "absent", "missing_punch", "off"];
const PAGE_SIZE = 15;

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const state = {
  lang: params.get("lang") || localStorage.getItem("epa-lang") || "en",
  tab: params.get("view") === "attendance" ? "att" : "perf",
  filters: { employee_id: "", site_id: "", month: "", date_from: "2025-01-01", date_to: "2025-12-31" },
  sort: { key: "total_sales", dir: -1 },
  status: "",
  page: 1,
};
let records = [];
let employees = {};
let sites = {};

const t = () => STRINGS[state.lang];
const locale = () => (state.lang === "ar" ? "ar-SA-u-nu-latn" : "en-US");
const nf = (v, d = 0) => (v === null || v === undefined ? "–" : new Intl.NumberFormat(locale(), { maximumFractionDigits: d, minimumFractionDigits: d }).format(v));
const compact = (v) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: v >= 1e6 ? 2 : 0 }).format(v);
const pct = (v, d = 1) => (v === null ? "–" : `${nf(v * 100, d)}%`);
const money = (v) => `${nf(v)} ${t().currency}`;
const empName = (id) => (employees[id] ? employees[id][`name_${state.lang}`] : id);
const siteName = (id) => (sites[id] ? sites[id][`name_${state.lang}`] : id);
const fmtDate = (iso) => new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${iso}T00:00:00`));

function applyLanguage() {
  const s = t();
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === "ar" ? "rtl" : "ltr";
  document.title = `${s.title} | ${state.lang === "ar" ? "أحمد الجابري" : "Ahmed Aljabri"}`;
  document.querySelectorAll("[data-i18n]").forEach((n) => {
    const v = s[n.dataset.i18n];
    if (typeof v === "string") n.textContent = v;
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((n) => n.setAttribute("aria-label", s[n.dataset.i18nAria]));
  const btn = $("lang-toggle");
  btn.textContent = s.lang_other;
  btn.lang = state.lang === "ar" ? "en" : "ar";
}

function fillSelect(sel, items, allLabel, value) {
  sel.replaceChildren(new Option(allLabel, ""), ...items.map(([v, l]) => new Option(l, v)));
  sel.value = value;
}

function buildFilters() {
  const s = t();
  fillSelect($("f-employee"), Object.keys(employees).map((id) => [id, empName(id)]), s.all_employees, state.filters.employee_id);
  fillSelect($("f-site"), Object.keys(sites).map((id) => [id, siteName(id)]), s.all_sites, state.filters.site_id);
  fillSelect($("f-month"), MONTHS[state.lang].map((m, i) => [String(i + 1), m]), s.all_months, state.filters.month);
  fillSelect($("f-status"), STATUS_ORDER.map((k) => [k, s.status[k]]), s.all_statuses, state.status);
}

function kpiTile({ label, value, note, lead }) {
  const div = document.createElement("div");
  div.className = `kpi${lead ? " kpi--lead" : ""}`;
  div.innerHTML = `<div class="kpi__label"></div><div class="kpi__value"></div>${note ? '<div class="kpi__note"></div>' : ""}`;
  div.querySelector(".kpi__label").textContent = label;
  div.querySelector(".kpi__value").textContent = value;
  if (note) div.querySelector(".kpi__note").innerHTML = note;
  return div;
}

function renderKpis(sum) {
  const s = t();
  const target = sum.target_achievement;
  const targetNote = target === null ? "" : `<span class="${target >= 1 ? "up" : "down"}">${target >= 1 ? "▲" : "▼"} ${pct(Math.abs(target - 1))}</span> ${s.n_target("100%")}`;
  $("kpis-perf").replaceChildren(
    kpiTile({ label: s.k_sales, value: `${compact(sum.total_sales)} ${s.currency}`, note: money(sum.total_sales), lead: true }),
    kpiTile({ label: s.k_target, value: pct(target), note: targetNote, lead: true }),
    kpiTile({ label: s.k_avg_invoice, value: money(sum.avg_invoice) }),
    kpiTile({ label: s.k_invoices, value: nf(sum.invoices) }),
    kpiTile({ label: s.k_sph, value: money(sum.sales_per_hour) }),
    kpiTile({ label: s.k_hours, value: `${nf(sum.work_hours)} ${s.hours_unit}`, note: sum.employees ? s.n_per_employee(`${nf(sum.work_hours / sum.employees)} ${s.hours_unit}`) : "" }),
    kpiTile({ label: s.k_overtime, value: `${nf(sum.overtime_hours)} ${s.hours_unit}`, note: sum.work_hours ? s.n_overtime_share(pct(sum.overtime_hours / sum.work_hours)) : "" }),
    kpiTile({ label: s.k_rating, value: nf(sum.avg_rating, 2), note: s.n_out_of }),
  );
  const days = Object.values(sum.status_counts).reduce((a, b) => a + b, 0);
  $("kpis-att").replaceChildren(
    kpiTile({ label: s.k_employees, value: nf(sum.employees), lead: true }),
    kpiTile({ label: s.k_att_rate, value: pct(sum.attendance_rate), note: s.n_of_sched, lead: true }),
    kpiTile({ label: s.k_workdays, value: nf(sum.work_days) }),
    kpiTile({ label: s.k_violations, value: nf(sum.violations), note: days ? s.n_ratio(pct(sum.violations / days)) : "" }),
    kpiTile({ label: s.k_late, value: nf(sum.status_counts.late) }),
    kpiTile({ label: s.k_absences, value: nf(sum.absences) }),
    kpiTile({ label: s.k_missing, value: nf(sum.missing_punches) }),
    kpiTile({ label: s.k_leave, value: nf(sum.status_counts.leave) }),
  );
}

function renderPerformance(sub, sum) {
  const s = t();
  const months = K.monthly(sub);
  if (!sub.length) {
    for (const id of ["ch-monthly", "ch-site", "ch-site-target", "ch-daily"]) emptyState($(id), s.no_data);
  } else {
    columnChart($("ch-monthly"), months.map((m) => ({
      label: MONTHS[state.lang][Number(m.month.slice(5)) - 1],
      value: m.sales,
      tip: [`${MONTHS[state.lang][Number(m.month.slice(5)) - 1]} 2025`, [
        [s.t_sales, money(m.sales)], [s.t_invoices, nf(m.invoices)], [s.t_avg_invoice, money(m.invoices ? m.sales / m.invoices : null)],
      ]],
    })), { fmtAxis: compact, fmtValue: compact, label: s.c_monthly });

    barList($("ch-site"), K.bySite(sub).map((x) => ({
      label: siteName(x.site_id), value: x.sales, valueText: compact(x.sales),
      tip: [siteName(x.site_id), [[s.t_sales, money(x.sales)], [s.t_share, pct(x.sales / sum.total_sales)]]],
    })), { label: s.c_site });

    const siteTargets = [...new Set(sub.map((r) => r.site_id))].map((id) => ({ id, ...K.summary(sub.filter((r) => r.site_id === id)) }))
      .sort((a, b) => (b.target_achievement ?? 0) - (a.target_achievement ?? 0));
    barList($("ch-site-target"), siteTargets.map((x) => ({
      label: siteName(x.id), value: x.target_achievement ?? 0, valueText: pct(x.target_achievement),
      color: (x.target_achievement ?? 0) >= 1 ? "var(--good)" : "var(--copper)",
      tip: [siteName(x.id), [[s.th_target, pct(x.target_achievement)], [s.th_sph, money(x.sales_per_hour)], [s.th_att, pct(x.attendance_rate)]]],
    })), { label: s.c_site_target, max: 1.2, ref: 1 });

    areaChart($("ch-daily"), K.daily(sub).map((d) => ({ date: d.date, value: d.sales })), {
      fmtAxis: compact, fmtTip: [s.t_sales, money], fmtDate, monthLabels: MONTHS[state.lang], label: s.c_daily,
    });
  }
  renderScorecard(sub);
}

function renderScorecard(sub) {
  const s = t();
  const byEmp = new Map();
  for (const r of sub) {
    if (!byEmp.has(r.employee_id)) byEmp.set(r.employee_id, []);
    byEmp.get(r.employee_id).push(r);
  }
  const rows = [...byEmp.entries()].map(([id, rs]) => ({ id, site: rs[0].site_id, ...K.summary(rs) }));
  const { key, dir } = state.sort;
  const val = (r) => (key === "name" ? empName(r.id) : r[key] ?? -Infinity);
  rows.sort((a, b) => (key === "name" ? val(a).localeCompare(val(b), locale()) : val(a) - val(b)) * dir);

  const cols = [
    ["name", s.th_employee, false], ["site", s.th_site, false], ["total_sales", s.th_sales, true],
    ["target_achievement", s.th_target, true], ["invoices", s.th_invoices, true], ["avg_invoice", s.th_avg_invoice, true],
    ["sales_per_hour", s.th_sph, true], ["attendance_rate", s.th_att, true], ["avg_rating", s.th_rating, true],
    ["violations", s.th_violations, true],
  ];
  const tbl = $("tbl-score");
  tbl.replaceChildren();
  const thead = tbl.createTHead().insertRow();
  for (const [k, label, num] of cols) {
    const th = document.createElement("th");
    th.scope = "col";
    if (num) th.className = "num";
    if (k !== "site") {
      th.setAttribute("aria-sort", state.sort.key === k ? (dir > 0 ? "ascending" : "descending") : "none");
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.addEventListener("click", () => {
        state.sort = { key: k, dir: state.sort.key === k ? -state.sort.dir : k === "name" ? 1 : -1 };
        renderScorecard(sub);
      });
      th.appendChild(b);
    } else th.textContent = label;
    thead.appendChild(th);
  }
  const body = tbl.createTBody();
  if (!rows.length) {
    const c = body.insertRow().insertCell();
    c.colSpan = cols.length; c.className = "muted"; c.textContent = s.no_data;
    return;
  }
  for (const r of rows) {
    const tr = body.insertRow();
    const name = tr.insertCell();
    const link = document.createElement("button");
    link.className = "link"; link.type = "button"; link.textContent = empName(r.id);
    link.addEventListener("click", () => { state.filters.employee_id = r.id; $("f-employee").value = r.id; update(); });
    name.appendChild(link);
    tr.insertCell().textContent = siteName(r.site);
    const cells = [
      nf(r.total_sales), null, nf(r.invoices), nf(r.avg_invoice, 2), nf(r.sales_per_hour, 1),
      pct(r.attendance_rate), nf(r.avg_rating, 2), nf(r.violations),
    ];
    cells.forEach((v, i) => {
      const td = tr.insertCell();
      td.className = "num";
      if (i === 1) {
        const a = r.target_achievement ?? 0;
        td.innerHTML = `<span class="meter${a >= 1 ? " meter--hit" : ""}"><span class="meter__bar"><span class="meter__fill" style="width:${Math.min(a, 1) * 100}%"></span></span><span></span></span>`;
        td.querySelector(".meter > span:last-child").textContent = pct(r.target_achievement);
      } else td.textContent = v;
    });
  }
}

function renderAttendance(sub, sum) {
  const s = t();
  if (!sub.length) {
    emptyState($("ch-status"), s.no_data);
    emptyState($("ch-viol"), s.no_data);
  } else {
    const total = sub.length;
    barList($("ch-status"), STATUS_ORDER.map((k) => ({
      label: s.status[k], value: sum.status_counts[k], color: STATUS_COLORS[k],
      valueText: `${nf(sum.status_counts[k])} · ${pct(sum.status_counts[k] / total, 0)}`,
      tip: [s.status[k], [[s.t_days, nf(sum.status_counts[k])], [s.t_share, pct(sum.status_counts[k] / total)]]],
    })), { label: s.c_status });

    const vm = new Map();
    for (const r of sub) {
      const m = r.date.slice(0, 7);
      if (!vm.has(m)) vm.set(m, { late: 0, absent: 0, missing_punch: 0 });
      if (r.status in vm.get(m)) vm.get(m)[r.status] += 1;
    }
    columnChart($("ch-viol"), [...vm.entries()].sort().map(([m, v]) => {
      const label = MONTHS[state.lang][Number(m.slice(5)) - 1];
      return {
        label, value: v.late + v.absent + v.missing_punch,
        tip: [`${label} 2025`, [[s.status.late, nf(v.late)], [s.status.absent, nf(v.absent)], [s.status.missing_punch, nf(v.missing_punch)]]],
      };
    }), { fmtAxis: (v) => nf(v), fmtValue: (v) => nf(v), label: s.c_viol, color: "#9a3b22" });
  }
  renderRecords(sub);
}

function renderRecords(sub) {
  const s = t();
  const rows = (state.status ? sub.filter((r) => r.status === state.status) : sub)
    .slice().sort((a, b) => b.date.localeCompare(a.date) || a.employee_id.localeCompare(b.employee_id));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  state.page = Math.min(state.page, pages);
  $("rec-count").textContent = s.rec_count(nf(rows.length));
  $("pg-info").textContent = s.page(nf(state.page), nf(pages));
  $("pg-prev").disabled = state.page <= 1;
  $("pg-next").disabled = state.page >= pages;

  const tbl = $("tbl-records");
  tbl.replaceChildren();
  const head = tbl.createTHead().insertRow();
  const cols = [
    [s.th_date], [s.th_employee], [s.th_site], [s.th_shift], [s.th_status], [s.th_in, 1], [s.th_out, 1], [s.th_hours, 1], [s.th_ot, 1], [s.th_sales, 1],
  ];
  for (const [label, num] of cols) {
    const th = document.createElement("th");
    th.scope = "col"; th.textContent = label; if (num) th.className = "num";
    head.appendChild(th);
  }
  const body = tbl.createTBody();
  if (!rows.length) {
    const c = body.insertRow().insertCell();
    c.colSpan = cols.length; c.className = "muted"; c.textContent = s.no_data;
    return;
  }
  for (const r of rows.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE)) {
    const tr = body.insertRow();
    tr.insertCell().textContent = fmtDate(r.date);
    tr.insertCell().textContent = empName(r.employee_id);
    tr.insertCell().textContent = siteName(r.site_id);
    tr.insertCell().textContent = `${s.shift[r.shift]} ${r.shift_start}–${r.shift_end}`;
    const st = tr.insertCell();
    const pill = document.createElement("span");
    pill.className = "pill"; pill.style.setProperty("--c", STATUS_COLORS[r.status]); pill.textContent = s.status[r.status];
    st.appendChild(pill);
    const vals = [r.check_in || "–", r.check_out || "–", r.hours ? nf(r.hours, 2) : "–", r.overtime ? nf(r.overtime, 2) : "–", r.sales ? nf(r.sales) : "–"];
    vals.forEach((v, i) => {
      const td = tr.insertCell();
      td.className = "num";
      td.textContent = v;
      if (i === 1 && r.status === "missing_punch") td.className = "num flag";
    });
  }
}

function update() {
  const f = state.filters;
  const sub = K.applyFilters(records, f);
  const sum = K.summary(sub);
  const range = `${fmtDate(f.date_from || "2025-01-01")} – ${fmtDate(f.date_to || "2025-12-31")}`;
  $("scope").textContent = t().scope(nf(sub.length), range);
  state.page = 1;
  renderKpis(sum);
  renderPerformance(sub, sum);
  renderAttendance(sub, sum);
}

function selectTab(which) {
  state.tab = which;
  for (const [tab, view] of [["tab-perf", "view-perf"], ["tab-att", "view-att"]]) {
    const on = tab === `tab-${which}`;
    $(tab).setAttribute("aria-selected", on);
    $(tab).tabIndex = on ? 0 : -1;
    $(view).hidden = !on;
  }
}

function bind() {
  const map = { "f-employee": "employee_id", "f-site": "site_id", "f-month": "month", "f-from": "date_from", "f-to": "date_to" };
  for (const [id, key] of Object.entries(map)) {
    $(id).addEventListener("change", (e) => { state.filters[key] = e.target.value; update(); });
  }
  $("f-reset").addEventListener("click", () => {
    state.filters = { employee_id: "", site_id: "", month: "", date_from: "2025-01-01", date_to: "2025-12-31" };
    state.status = "";
    $("f-from").value = "2025-01-01"; $("f-to").value = "2025-12-31";
    buildFilters(); update();
  });
  $("f-status").addEventListener("change", (e) => {
    state.status = e.target.value; state.page = 1;
    renderRecords(K.applyFilters(records, state.filters));
  });
  $("pg-prev").addEventListener("click", () => { state.page -= 1; renderRecords(K.applyFilters(records, state.filters)); });
  $("pg-next").addEventListener("click", () => { state.page += 1; renderRecords(K.applyFilters(records, state.filters)); });
  $("lang-toggle").addEventListener("click", () => {
    state.lang = state.lang === "ar" ? "en" : "ar";
    localStorage.setItem("epa-lang", state.lang);
    applyLanguage(); buildFilters(); update();
  });
  const tabs = ["perf", "att"];
  for (const which of tabs) {
    $(`tab-${which}`).addEventListener("click", () => selectTab(which));
    $(`tab-${which}`).addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const next = tabs[(tabs.indexOf(which) + 1) % 2];
      selectTab(next); $(`tab-${next}`).focus();
    });
  }
}

async function init() {
  applyLanguage();
  try {
    const res = await fetch("data/dashboard.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    records = K.toRecords(payload);
    employees = Object.fromEntries(payload.employees.map((e) => [e.employee_id, e]));
    sites = Object.fromEntries(payload.sites.map((x) => [x.site_id, x]));
  } catch (err) {
    console.error(err);
    const st = $("state");
    st.classList.add("state--error");
    st.textContent = t().load_error;
    return;
  }
  $("state").hidden = true;
  $("app").hidden = false;
  buildFilters();
  bind();
  selectTab(state.tab);
  update();
}

init();
