// Small dependency-free SVG charts with hover tooltips.
const NS = "http://www.w3.org/2000/svg";
const tip = () => document.getElementById("tooltip");

function el(name, attrs = {}, parent) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}

function svgRoot(container, width, height, label) {
  container.replaceChildren();
  const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": label, direction: "ltr" });
  container.appendChild(svg);
  return svg;
}

export function emptyState(container, text) {
  container.innerHTML = "";
  const div = document.createElement("div");
  div.className = "empty";
  div.textContent = text;
  container.appendChild(div);
}

/** Rounds the axis maximum up so that four equal ticks land on round numbers. */
function niceMax(v) {
  if (v <= 0) return 4;
  const raw = v / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  return Math.max(step, mag >= 1 ? Math.ceil(step) : step) * 4;
}

export function showTip(evt, title, rows) {
  const t = tip();
  t.replaceChildren();
  const s = document.createElement("strong");
  s.textContent = title;
  t.appendChild(s);
  for (const [k, v] of rows) {
    const r = document.createElement("div");
    r.className = "row";
    const a = document.createElement("span");
    a.textContent = k;
    const b = document.createElement("span");
    b.textContent = v;
    r.append(a, b);
    t.appendChild(r);
  }
  t.hidden = false;
  const pad = 14;
  const { innerWidth: w, innerHeight: h } = window;
  const rect = t.getBoundingClientRect();
  let x = evt.clientX + pad;
  let y = evt.clientY + pad;
  if (x + rect.width > w - 8) x = evt.clientX - rect.width - pad;
  if (y + rect.height > h - 8) y = evt.clientY - rect.height - pad;
  t.style.left = `${Math.max(8, x)}px`;
  t.style.top = `${Math.max(8, y)}px`;
}
export const hideTip = () => { tip().hidden = true; };

/** Vertical bars. data: [{label, value, tip: [title, rows]}]. Labels the max and last bar. */
export function columnChart(container, data, { fmtAxis, fmtValue, label, height = 260, color }) {
  const W = 640, H = height, m = { t: 22, r: 8, b: 28, l: 52 };
  const svg = svgRoot(container, W, H, label);
  const max = niceMax(Math.max(...data.map((d) => d.value)));
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const step = iw / data.length, bw = Math.min(38, step * 0.62);
  for (let i = 0; i <= 4; i++) {
    const y = m.t + ih - (ih * i) / 4;
    el("line", { x1: m.l, x2: W - m.r, y1: y, y2: y, class: i ? "grid-line" : "axis-line" }, svg);
    el("text", { x: m.l - 8, y: y + 4, "text-anchor": "end" }, svg).textContent = fmtAxis((max * i) / 4);
  }
  const maxIdx = data.reduce((bi, d, i) => (d.value > data[bi].value ? i : bi), 0);
  data.forEach((d, i) => {
    const cx = m.l + step * i + step / 2;
    const h = (d.value / max) * ih;
    const y = m.t + ih - h;
    const r = Math.min(4, bw / 2, h / 2);
    const bar = el("path", {
      class: "bar",
      d: `M${cx - bw / 2},${m.t + ih} V${y + r} q0,-${r} ${r},-${r} H${cx + bw / 2 - r} q${r},0 ${r},${r} V${m.t + ih} Z`,
    }, svg);
    if (color) bar.style.fill = color;
    el("text", { x: cx, y: H - 8, "text-anchor": "middle" }, svg).textContent = d.label;
    if ((i === maxIdx || i === data.length - 1) && d.value > 0) {
      el("text", { x: cx, y: y - 6, "text-anchor": "middle", class: "val" }, svg).textContent = fmtValue(d.value);
    }
    const hit = el("rect", { x: cx - step / 2, y: m.t, width: step, height: ih, class: "hit" }, svg);
    hit.addEventListener("pointermove", (e) => { bar.classList.add("is-hover"); showTip(e, ...d.tip); });
    hit.addEventListener("pointerleave", () => { bar.classList.remove("is-hover"); hideTip(); });
  });
}

/** Horizontal bar list in HTML with direct name and value labels.
 * data: [{label, value, valueText, color, tip}]; opts.max fixes the scale, opts.ref draws a reference mark. */
export function barList(container, data, { label, max, ref } = {}) {
  container.replaceChildren();
  const ul = document.createElement("ul");
  ul.className = "blist";
  ul.setAttribute("aria-label", label);
  const top = max ?? (Math.max(...data.map((d) => d.value)) || 1);
  for (const d of data) {
    const li = document.createElement("li");
    li.innerHTML = '<span class="blist__name"></span><span class="blist__track"><span class="blist__fill"></span></span><span class="blist__val"></span>';
    li.querySelector(".blist__name").textContent = d.label;
    li.querySelector(".blist__val").textContent = d.valueText;
    const fill = li.querySelector(".blist__fill");
    fill.style.width = `${Math.min(d.value / top, 1) * 100}%`;
    if (d.color) fill.style.background = d.color;
    if (ref !== undefined) {
      const track = li.querySelector(".blist__track");
      track.classList.add("blist__ref");
      track.style.setProperty("--ref", `${(ref / top) * 100}%`);
      track.style.overflow = "visible";
    }
    li.addEventListener("pointermove", (e) => showTip(e, ...d.tip));
    li.addEventListener("pointerleave", hideTip);
    ul.appendChild(li);
  }
  container.appendChild(ul);
}

/** Area + line over time with a crosshair tooltip. data: [{date, value}] */
export function areaChart(container, data, { fmtAxis, fmtTip, fmtDate, monthLabels, label }) {
  const W = 1200, H = 240, m = { t: 14, r: 12, b: 26, l: 56 };
  const svg = svgRoot(container, W, H, label);
  const defs = el("defs", {}, svg);
  const g = el("linearGradient", { id: "area-grad", x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
  el("stop", { offset: "0%", "stop-color": "#a8561f", "stop-opacity": ".32" }, g);
  el("stop", { offset: "100%", "stop-color": "#a8561f", "stop-opacity": ".02" }, g);
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const max = niceMax(Math.max(...data.map((d) => d.value)));
  const x = (i) => m.l + (data.length === 1 ? iw / 2 : (iw * i) / (data.length - 1));
  const y = (v) => m.t + ih - (v / max) * ih;
  for (let i = 0; i <= 4; i++) {
    const yy = m.t + ih - (ih * i) / 4;
    el("line", { x1: m.l, x2: W - m.r, y1: yy, y2: yy, class: i ? "grid-line" : "axis-line" }, svg);
    el("text", { x: m.l - 8, y: yy + 4, "text-anchor": "end" }, svg).textContent = fmtAxis((max * i) / 4);
  }
  let seen = "";
  data.forEach((d, i) => {
    const mo = d.date.slice(0, 7);
    if (mo !== seen) {
      seen = mo;
      el("text", { x: x(i), y: H - 6, "text-anchor": "start" }, svg).textContent = monthLabels[Number(d.date.slice(5, 7)) - 1];
    }
  });
  const pts = data.map((d, i) => `${x(i).toFixed(1)},${y(d.value).toFixed(1)}`);
  el("path", { class: "area", d: `M${x(0)},${m.t + ih} L${pts.join(" L")} L${x(data.length - 1)},${m.t + ih} Z` }, svg);
  el("path", { class: "line", d: `M${pts.join(" L")}` }, svg);
  const cross = el("line", { class: "cross", y1: m.t, y2: m.t + ih, visibility: "hidden" }, svg);
  const dot = el("circle", { class: "dot", r: 5, visibility: "hidden" }, svg);
  const hit = el("rect", { x: m.l, y: m.t, width: iw, height: ih, class: "hit" }, svg);
  hit.addEventListener("pointermove", (e) => {
    const box = svg.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.max(0, Math.min(data.length - 1, Math.round(((px - m.l) / iw) * (data.length - 1))));
    const d = data[i];
    cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
    dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(d.value)); dot.setAttribute("visibility", "visible");
    showTip(e, fmtDate(d.date), [[fmtTip[0], fmtTip[1](d.value)]]);
  });
  hit.addEventListener("pointerleave", () => {
    cross.setAttribute("visibility", "hidden"); dot.setAttribute("visibility", "hidden"); hideTip();
  });
}
