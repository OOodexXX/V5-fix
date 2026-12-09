// ============================================================
// الخريطة (على طريقة Obsidian): كل مجموعة (مدرسة، شركة…) نقطة كبيرة
// مربوطة بأفرادها. وتقدر تضيف الأقسام (تيشرتات، أكواب…) والولايات.
// سحب للتحريك، عجلة الماوس أو إصبعين للتكبير، ضغطة على زبون تفتح بطاقته.
// ============================================================
import { h, $, clear, money, num, buildCustomers, CATEGORY_LIST } from "./util.js";
import { state } from "./state.js";
import { renderPartial } from "./partial.js";
import { openCustomer, openGroup } from "./customers.js";
import { tr, DIR } from "./i18n.js";

const CAT_COLORS = {
  tshirt: "#60a5fa", hoodie: "#a78bfa", mug: "#f59e0b", cap: "#f472b6", stamp: "#2dd4bf",
  print: "#4ade80", banner: "#fb923c", bag: "#e879f9", other: "#94a3b8",
};
const WILAYA_COLOR = "#d4b45c";
const CUSTOMER_COLOR = "#cbd5e1";
const DUE_COLOR = "#f87171";
const GROUP_COLORS = ["#38bdf8", "#a3e635", "#fbbf24", "#c084fc", "#34d399", "#60a5fa", "#facc15", "#2dd4bf", "#818cf8", "#4ade80"];
const groupColor = (g) => GROUP_COLORS[[...g].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7) % GROUP_COLORS.length];

let show = { groups: true, loners: false, categories: false, wilayas: false };
let nodes = [], links = [], byId = new Map(), adj = new Map();
let view = { x: 0, y: 0, k: 1 };
let hover = null, selected = null, dragging = null, panning = null, searchHit = null;
let alpha = 0, raf = 0, inited = false, lastKey = "", refit = false;
let canvas, ctx, W = 0, H = 0, dpr = 1;
const pointers = new Map();

export function initGraph() {
  if (inited) return;
  inited = true;
  canvas = $("graphCanvas");
  ctx = canvas.getContext("2d");
  new ResizeObserver(resize).observe($("graphWrap"));
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", () => { if (!dragging && !panning) { hover = null; draw(); } });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  $("graphSearch").addEventListener("input", (e) => findCustomer(e.target.value));
  state.onOrders.push(() => { if (state.view === "graph") render(); });
}

export function render() {
  renderPartial($("graphPartial"));
  const chip = (k, label) => h("button", { type: "button", class: "chip", "aria-pressed": String(show[k]), onclick: () => { show[k] = !show[k]; lastKey = ""; refit = true; render(); } }, label);
  clear($("graphToggles"),
    chip("groups", tr("👥 المجموعات")),
    chip("loners", tr("👤 بدون مجموعة")),
    h("button", { type: "button", class: "chip", "aria-pressed": String(show.categories), onclick: () => { show.categories = !show.categories; lastKey = ""; render(); } }, tr("🏷️ الأقسام")),
    h("button", { type: "button", class: "chip", "aria-pressed": String(show.wilayas), onclick: () => { show.wilayas = !show.wilayas; lastKey = ""; render(); } }, tr("📍 الولايات")),
    h("button", { type: "button", class: "chip", onclick: () => { fit(); draw(); } }, tr("⤢ توسيط")));
  build();
  const groupNodes = nodes.filter((n) => n.type === "group");
  clear($("graphLegend"),
    groupNodes.length ? h("span", { class: "legend-item" }, h("span", { class: "list-dot", style: `background:${groupNodes[0].color}` }), tr("مجموعة")) : null,
    CATEGORY_LIST.filter((c) => nodes.some((n) => n.id === "cat:" + c.id)).map((c) =>
    h("span", { class: "legend-item" }, h("span", { class: "list-dot", style: `background:${CAT_COLORS[c.id]}` }), c.label)),
    show.wilayas ? h("span", { class: "legend-item" }, h("span", { class: "list-dot", style: `background:${WILAYA_COLOR}` }), tr("ولاية")) : null,
    h("span", { class: "legend-item" }, h("span", { class: "list-dot", style: `background:${CUSTOMER_COLOR}` }), tr("زبون")),
    h("span", { class: "legend-item" }, h("span", { class: "list-dot", style: `background:${DUE_COLOR}` }), tr("عليه باقي")));
  const empty = show.groups && !groupNodes.length && !show.categories && !show.wilayas && !show.loners;
  $("graphEmpty").hidden = !empty;
  if (empty) clear($("graphEmpty"), h("b", {}, tr("ما فيه مجموعات للحين")),
    h("div", { class: "muted" }, tr("افتح ملف أي زبون في قسم الزبائن وأضف له مجموعة (مثلاً: مدرسة النور، شركة سونلغاز). المجموعة تطلع هنا مع كل أفرادها.")));
  resize();
}

// ───── بناء النقاط والروابط ─────
function build() {
  const all = buildCustomers(state.orders);
  const groupsOf = (c) => state.customerMeta.get(c.key)?.groups || [];
  // بدون الأقسام والولايات: نعرض اللي في مجموعة بس (إلا لو شغّلت "بدون مجموعة")
  const customers = all.filter((c) => show.loners || show.categories || show.wilayas || (show.groups && groupsOf(c).length));
  const gsig = show.groups ? customers.map((c) => groupsOf(c).join(",")).join("|") : "";
  const key = customers.length + "|" + state.orders.length + "|" + JSON.stringify(show) + "|" + gsig.length + ":" + hashStr(gsig)
    + "|" + customers.reduce((s, c) => s + c.due, 0);
  if (key === lastKey) return;
  lastKey = key;
  const old = new Map(nodes.map((n) => [n.id, n]));
  nodes = []; links = [];
  const add = (n) => {
    const o = old.get(n.id);
    Object.assign(n, o ? { x: o.x, y: o.y, vx: 0, vy: 0, fixed: o.fixed } : { x: (Math.random() - 0.5) * 400, y: (Math.random() - 0.5) * 400, vx: 0, vy: 0 });
    nodes.push(n); return n;
  };
  const hubCount = new Map();
  for (const c of customers) {
    add({ id: "c:" + c.key, type: "customer", key: c.key, label: c.name || "—", c,
      r: 3.5 + Math.min(9, Math.sqrt(c.orders.length) * 2 + Math.sqrt(c.paid) / 60), color: c.due > 0 ? DUE_COLOR : CUSTOMER_COLOR });
    if (show.groups) for (const g of groupsOf(c)) {
      links.push({ s: "c:" + c.key, t: "g:" + g, w: 3 });
      hubCount.set("g:" + g, (hubCount.get("g:" + g) || 0) + 1);
    }
    if (show.categories) for (const [cat, qty] of c.categories) {
      links.push({ s: "c:" + c.key, t: "cat:" + cat, w: qty });
      hubCount.set("cat:" + cat, (hubCount.get("cat:" + cat) || 0) + 1);
    }
    if (show.wilayas && c.wilaya) {
      const id = "w:" + c.wilaya.trim();
      links.push({ s: "c:" + c.key, t: id, w: 1 });
      hubCount.set(id, (hubCount.get(id) || 0) + 1);
    }
  }
  for (const [id, count] of hubCount) {
    if (id.startsWith("g:")) {
      const g = id.slice(2);
      add({ id, type: "group", label: g, count, r: 12 + Math.min(28, Math.sqrt(count) * 4), color: groupColor(g) });
      continue;
    }
    const isCat = id.startsWith("cat:");
    const cat = isCat ? CATEGORY_LIST.find((x) => "cat:" + x.id === id) : null;
    add({ id, type: isCat ? "category" : "wilaya", label: isCat ? cat.label : id.slice(2), count,
      r: 9 + Math.min(26, Math.sqrt(count) * 3.2), color: isCat ? CAT_COLORS[cat.id] : WILAYA_COLOR });
  }
  byId = new Map(nodes.map((n) => [n.id, n]));
  links = links.filter((l) => byId.has(l.s) && byId.has(l.t)).map((l) => ({ ...l, s: byId.get(l.s), t: byId.get(l.t) }));
  adj = new Map(nodes.map((n) => [n, new Set()]));
  for (const l of links) { adj.get(l.s).add(l.t); adj.get(l.t).add(l.s); }
  const gCount = nodes.filter((n) => n.type === "group").length;
  $("graphInfo").textContent = (gCount ? tr("{0} مجموعة · ", num(gCount)) : "") + tr("{0} زبون · {1} رابط", num(customers.length), num(links.length));
  if (selected && !byId.has(selected.id)) { selected = null; $("graphCard").hidden = true; }
  alpha = 1;
  if (!old.size) { for (let i = 0; i < 120; i++) tick(); refit = true; } // ترتيب أولي سريع قبل أول رسم
  startSim();
}

// ───── المحاكاة ─────
function tick() {
  const n = nodes.length;
  // تنافر بين النقاط (لو كثيرة نقارن مع عيّنة عشان ما تثقل)
  const step = n > 700 ? Math.ceil(n / 700) : 1;
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    for (let j = i + 1 + ((i * 7) % step); j < n; j += step) {
      const b = nodes[j];
      let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
      if (d2 > 160000) continue;
      if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1; }
      const hubs = (a.type !== "customer") + (b.type !== "customer");
      const f = (hubs === 2 ? 9000 : hubs === 1 ? 1400 : 260) * step * alpha / d2;
      a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
    }
  }
  // الروابط
  for (const l of links) {
    const dx = l.t.x - l.s.x, dy = l.t.y - l.s.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    const target = 55 + l.t.r * 2.2;
    const f = (d - target) / d * 0.06 * alpha;
    l.s.vx += dx * f; l.s.vy += dy * f;
    l.t.vx -= dx * f * 0.25; l.t.vy -= dy * f * 0.25;
  }
  for (const p of nodes) {
    p.vx -= p.x * 0.004 * alpha; p.vy -= p.y * 0.004 * alpha; // جاذبية للمركز
    if (p.fixed || p === dragging) { p.vx = p.vy = 0; continue; }
    p.vx *= 0.6; p.vy *= 0.6;
    p.x += Math.max(-30, Math.min(30, p.vx)); p.y += Math.max(-30, Math.min(30, p.vy));
  }
  alpha = Math.max(0, alpha * 0.985 - 0.0005);
}

function startSim() {
  if (raf) return;
  const loop = () => {
    if (alpha > 0.02 || dragging) { tick(); draw(); raf = requestAnimationFrame(loop); }
    else { raf = 0; if (refit && W) { refit = false; fit(); } draw(); }
  };
  raf = requestAnimationFrame(loop);
}

// ───── الرسم ─────
function resize() {
  if (state.view !== "graph") return;
  const r = $("graphWrap").getBoundingClientRect();
  if (!r.width) return;
  const first = !W;
  dpr = window.devicePixelRatio || 1;
  W = r.width; H = r.height;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  if (first) fit();
  draw();
}

function fit() {
  if (!nodes.length || !W) { view = { x: W / 2, y: H / 2, k: 1 }; return; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const n of nodes) { x0 = Math.min(x0, n.x - n.r - 40); y0 = Math.min(y0, n.y - n.r - 10); x1 = Math.max(x1, n.x + n.r + 40); y1 = Math.max(y1, n.y + n.r + 28); }
  const k = Math.min(1.6, 0.85 * Math.min(W / (x1 - x0 || 1), H / (y1 - y0 || 1)));
  view = { k, x: W / 2 - ((x0 + x1) / 2) * k, y: H / 2 - ((y0 + y1) / 2) * k };
}

function focusSet() {
  const f = hover || selected || searchHit;
  if (!f) return null;
  const s = new Set([f]);
  adj.get(f)?.forEach((n) => s.add(n));
  return s;
}

// ألوان الخريطة من الثيم (داكن/فاتح)
let C = null;
function themeColors() {
  const cs = getComputedStyle(document.documentElement), v = (k, d) => cs.getPropertyValue(k).trim() || d;
  C = { bg: v("--graph-bg", "#0b0f19"), edge: v("--graph-edge", "148,163,184"), label: v("--graph-label", "#f1f5f9"),
    label2: v("--graph-label2", "#cbd5e1"), labelDim: v("--graph-label-dim", "rgba(241,245,249,.25)"), sel: v("--graph-sel", "#fff"),
    ring: v("--graph-ring", "") };
}
addEventListener("a3m-theme", () => { themeColors(); draw(); });

function draw() {
  if (!ctx || !W) return;
  if (!C) themeColors();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
  const focus = focusSet();
  // الروابط
  ctx.lineWidth = 1 / view.k;
  for (const l of links) {
    const on = focus && focus.has(l.s) && focus.has(l.t);
    ctx.strokeStyle = on ? hexA(l.t.color, 0.85) : `rgba(${C.edge},${focus ? 0.05 : 0.16})`;
    ctx.beginPath(); ctx.moveTo(l.s.x, l.s.y); ctx.lineTo(l.t.x, l.t.y); ctx.stroke();
  }
  // النقاط
  for (const n of nodes) {
    const dim = focus && !focus.has(n);
    ctx.globalAlpha = dim ? 0.18 : 1;
    ctx.fillStyle = n.color;
    ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
    if (C.ring) { ctx.strokeStyle = C.ring; ctx.lineWidth = 1 / view.k; ctx.stroke(); }
    if (n.type === "group") { ctx.strokeStyle = hexA(n.color, 0.35); ctx.lineWidth = 6 / view.k; ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 4 / view.k, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); }
    if (n === selected || n === searchHit) { ctx.strokeStyle = C.sel; ctx.lineWidth = 2 / view.k; ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
  // الأسماء
  ctx.textAlign = "center"; ctx.direction = DIR;
  for (const n of nodes) {
    const hub = n.type !== "customer";
    const showLabel = hub || (focus ? focus.has(n) : view.k > 1.6);
    if (!showLabel || (focus && !focus.has(n) && !hub)) continue;
    const size = (hub ? 13 : 11) / Math.max(view.k, 0.6);
    ctx.font = `${hub ? 800 : 600} ${size}px Cairo, system-ui, sans-serif`;
    ctx.fillStyle = focus && !focus.has(n) ? C.labelDim : hub ? C.label : C.label2;
    const label = hub ? `${n.label} (${num(n.count)})` : n.label;
    ctx.fillText(label.length > 28 ? label.slice(0, 27) + "…" : label, n.x, n.y + n.r + size + 2 / view.k);
  }
}

function hexA(hex, a) {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
}

// ───── التفاعل ─────
const toWorld = (x, y) => ({ x: (x - view.x) / view.k, y: (y - view.y) / view.k });
function nodeAt(x, y) {
  const p = toWorld(x, y);
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i], d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d <= n.r + 4 / view.k) return n;
  }
  return null;
}

function zoomAt(x, y, factor) {
  const k = Math.max(0.15, Math.min(6, view.k * factor));
  view.x = x - (x - view.x) * (k / view.k);
  view.y = y - (y - view.y) * (k / view.k);
  view.k = k;
  draw();
}

let downAt = null;
function onDown(e) {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (pointers.size === 2) { dragging = null; panning = null; return; }
  downAt = { x: e.offsetX, y: e.offsetY, t: Date.now() };
  const n = nodeAt(e.offsetX, e.offsetY);
  if (n) { dragging = n; alpha = Math.max(alpha, 0.3); startSim(); }
  else panning = { x: e.offsetX - view.x, y: e.offsetY - view.y };
}

function onMove(e) {
  const prev = pointers.get(e.pointerId);
  if (prev && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const before = Math.hypot(a.x - b.x, a.y - b.y);
    pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    const [c, d] = [...pointers.values()];
    const after = Math.hypot(c.x - d.x, c.y - d.y);
    if (before > 0) zoomAt((c.x + d.x) / 2, (c.y + d.y) / 2, after / before);
    return;
  }
  if (prev) pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (dragging) {
    const p = toWorld(e.offsetX, e.offsetY);
    dragging.x = p.x; dragging.y = p.y; draw(); return;
  }
  if (panning) { view.x = e.offsetX - panning.x; view.y = e.offsetY - panning.y; draw(); return; }
  const n = nodeAt(e.offsetX, e.offsetY);
  if (n !== hover) { hover = n; canvas.style.cursor = n ? "pointer" : "grab"; draw(); }
}

function onUp(e) {
  pointers.delete(e.pointerId);
  const click = downAt && Math.hypot(e.offsetX - downAt.x, e.offsetY - downAt.y) < 5 && Date.now() - downAt.t < 400;
  if (dragging && !click) dragging.fixed = true; // النقطة اللي سحبتها تبقى مكانها
  if (click) select(nodeAt(e.offsetX, e.offsetY));
  dragging = null; panning = null; downAt = null;
}

function select(n) {
  selected = n;
  const card = $("graphCard");
  if (!n) { card.hidden = true; draw(); return; }
  card.hidden = false;
  if (n.type === "customer") {
    const c = n.c;
    const cats = [...c.categories.keys()].map((id) => CATEGORY_LIST.find((x) => x.id === id)?.label).filter(Boolean).join(tr("، "));
    clear(card, h("b", {}, c.name || "—"),
      h("div", { class: "muted" }, [c.phone, c.wilaya].filter(Boolean).join(" · ")),
      h("div", {}, tr("{0} طلب · دفع {1}", num(c.orders.length), money(c.paid)), c.due > 0 ? h("b", { class: "due" }, tr(" · باقي {0}", money(c.due))) : null),
      (state.customerMeta.get(c.key)?.groups || []).length ? h("div", { class: "muted" }, "👥 " + state.customerMeta.get(c.key).groups.join(tr("، "))) : null,
      cats ? h("div", { class: "muted" }, tr("يطلب من: ") + cats) : null,
      h("div", { class: "actions" },
        h("button", { type: "button", class: "btn blue", onclick: () => { state.setView("customers"); openCustomer(c.key); } }, tr("👤 ملف الزبون")),
        h("button", { type: "button", class: "btn sec", onclick: () => select(null) }, tr("إغلاق"))));
  } else if (n.type === "group") {
    const people = [...(adj.get(n) || [])].map((x) => x.c).filter(Boolean);
    const paid = people.reduce((s, c) => s + c.paid, 0), due = people.reduce((s, c) => s + c.due, 0);
    const cats = new Map();
    people.forEach((c) => c.categories.forEach((q, id) => cats.set(id, (cats.get(id) || 0) + q)));
    const top = [...cats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
      .map(([id, q]) => (CATEGORY_LIST.find((x) => x.id === id)?.label || id) + " × " + num(q)).join(tr("، "));
    clear(card, h("b", {}, "👥 " + n.label),
      h("div", {}, tr("{0} فرد · دفعوا {1}", num(people.length), money(paid))),
      h("div", { class: due > 0 ? "due" : "muted" }, due > 0 ? tr("باقي عليهم {0}", money(due)) : tr("✅ ما عليهم شي")),
      top ? h("div", { class: "muted" }, tr("يطلبون: ") + top) : null,
      h("div", { class: "muted" }, tr("الأفراد: ") + people.sort((a, b) => b.paid - a.paid).slice(0, 6).map((c) => c.name).join(tr("، ")) + (people.length > 6 ? "…" : "")),
      h("div", { class: "actions" },
        h("button", { type: "button", class: "btn blue", onclick: () => { state.setView("customers"); openGroup(n.label); } }, tr("📁 ملف المجموعة")),
        h("button", { type: "button", class: "btn sec", onclick: () => select(null) }, tr("إغلاق"))));
  } else {
    const people = [...(adj.get(n) || [])].map((x) => x.c).filter(Boolean);
    const spent = people.reduce((s, c) => s + c.paid, 0);
    clear(card, h("b", {}, (n.type === "category" ? "🏷️ " : "📍 ") + n.label),
      h("div", {}, tr("{0} زبون · دفعوا {1}", num(people.length), money(spent))),
      h("div", { class: "muted" }, tr("أكثرهم: ") + people.sort((a, b) => b.paid - a.paid).slice(0, 5).map((c) => c.name).join(tr("، "))),
      h("div", { class: "actions" }, h("button", { type: "button", class: "btn sec", onclick: () => select(null) }, tr("إغلاق"))));
  }
  draw();
}

function findCustomer(q) {
  q = q.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  searchHit = !q ? null : nodes.find((n) => n.type === "group" && n.label.toLowerCase().includes(q)) || nodes.find((n) => n.type === "customer" &&
    (n.label.toLowerCase().includes(q) || (digits.length >= 3 && String(n.c.phone).replace(/\D/g, "").includes(digits)))) || null;
  if (searchHit) { view.k = Math.max(view.k, 1.4); view.x = W / 2 - searchHit.x * view.k; view.y = H / 2 - searchHit.y * view.k; }
  draw();
}

function hashStr(str) { let x = 0; for (let i = 0; i < str.length; i++) x = (x * 31 + str.charCodeAt(i)) | 0; return x; }

// للتجربة الآلية
export const _debug = { get nodes() { return nodes; }, get links() { return links; }, get view() { return view; } };
