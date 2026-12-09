// ============================================================
// المحاسبة: إجماليات الطلبات حسب الفترة، الأشهر، الأقسام،
// الولايات، طرق الدفع، وأفضل الزبائن + تصدير لملف Excel.
// المبيعات المحققة = الطلبات المُسلَّمة بس.
// ============================================================
import {
  h, $, clear, toDate, money, num, statusOf, statusLabel, categoryOf, CATEGORY_LIST,
  isRealized, isLost, orderTotal, buildCustomers, toast, customerKey, STATUSES, paidOf, dueOf,
} from "./util.js";
import { state } from "./state.js";
import { renderPartial } from "./partial.js";
import { buildXlsx, download } from "./xlsx.js";
import { initCustomers, allGroups } from "./customers.js";
import { tr } from "./i18n.js";

const PAY_LABEL = { cash: tr("نقداً في المحل"), cod: tr("الدفع عند الاستلام"), ccp: tr("بريد موب / CCP"), chargily: tr("بطاقة (Chargily)") };
const PERIODS = [
  { id: "month", label: tr("هذا الشهر") },
  { id: "prev",  label: tr("الشهر الماضي") },
  { id: "30d",   label: tr("آخر 30 يوم") },
  { id: "year",  label: tr("هذي السنة") },
  { id: "all",   label: tr("الكل") },
];
let period = "month";       // month | prev | 30d | year | all | custom | y:2025
let inited = false;
// الفلاتر: كلها اختيارية، وتنطبق على الأرقام والجداول والتصدير
const filters = { group: "", customer: "", category: "", wilaya: "", pay: "", status: "" };
const FILTER_LABELS = { group: tr("المجموعة"), customer: tr("الزبون"), category: tr("القسم"), wilaya: tr("الولاية"), pay: tr("طريقة الدفع"), status: tr("الحالة") };

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

function range() {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  switch (period) {
    case "month": return [new Date(y, m, 1), null];
    case "prev":  return [new Date(y, m - 1, 1), new Date(y, m, 1)];
    case "30d":   return [new Date(Date.now() - 30 * 864e5), null];
    case "year":  return [new Date(y, 0, 1), null];
    case "custom": {
      const f = $("accFrom").value, t = $("accTo").value;
      const to = t ? new Date(t + "T00:00:00") : null;
      if (to) to.setDate(to.getDate() + 1);
      return [f ? new Date(f + "T00:00:00") : null, to];
    }
    default: {
      if (period.startsWith("y:")) { const yr = Number(period.slice(2)); return [new Date(yr, 0, 1), new Date(yr + 1, 0, 1)]; }
      return [null, null];
    }
  }
}

const selectedYear = () => (period.startsWith("y:") ? Number(period.slice(2)) : null);

/** السنوات اللي فيها طلبات (للأرشيف) */
function yearsWithOrders() {
  const ys = new Set();
  for (const o of state.orders) { const d = toDate(o.createdAt); if (d && !o.archived) ys.add(d.getFullYear()); }
  return [...ys].sort((a, b) => b - a);
}

/** يطبّق فلاتر المجموعة والزبون والقسم... (بدون الفترة) */
function matchesFilters(o) {
  const c = o.customer || {};
  if (filters.group) {
    if (filters.group.startsWith("list:")) {
      const l = state.lists.find((x) => x.id === filters.group.slice(5));
      if (!l || !(l.orderIds || []).includes(o.id)) return false;
    } else {
      const g = state.customerMeta.get(customerKey(o))?.groups || [];
      if (!g.includes(filters.group)) return false;
    }
  }
  if (filters.customer) {
    const q = filters.customer.trim().toLowerCase(), digits = q.replace(/\D/g, "");
    const byName = String(c.name || "").toLowerCase().includes(q);
    const byPhone = digits.length >= 3 && String(c.phone || "").replace(/\D/g, "").includes(digits);
    if (!byName && !byPhone) return false;
  }
  if (filters.category && !(o.cart || []).some((it) => categoryOf(it).id === filters.category)) return false;
  if (filters.wilaya && (c.wilaya || tr("غير محددة")) !== filters.wilaya) return false;
  if (filters.pay && (o.payment?.method || "") !== filters.pay) return false;
  if (filters.status && statusOf(o) !== filters.status) return false;
  return true;
}
let custInput = null;
const activeFilters = () => Object.entries(filters).filter(([, v]) => v);

function ordersInRange(fromTo = range()) {
  const [from, to] = fromTo;
  return state.orders.filter((o) => {
    if (o.archived || !matchesFilters(o)) return false;
    const d = toDate(o.createdAt);
    if (!d) return !from && !to;
    return (!from || d >= from) && (!to || d < to);
  });
}

export function initAccounting() {
  if (inited) return;
  inited = true;
  $("accFrom").addEventListener("change", () => { period = "custom"; render(); });
  $("accTo").addEventListener("change", () => { period = "custom"; render(); });
  $("accExport").addEventListener("click", exportXlsx);
  initCustomers(); // عشان مجموعات الزبائن تكون جاهزة للفلتر
  state.onOrders.push(() => { if (state.view === "accounting") render(); });
}

function sumBy(list, keyFn) {
  const m = new Map();
  for (const o of list) {
    const k = keyFn(o);
    const r = m.get(k) || { key: k, count: 0, realized: 0, pipeline: 0, lost: 0 };
    r.count++;
    if (isRealized(o)) r.realized += orderTotal(o);
    else if (isLost(o)) r.lost += orderTotal(o);
    else r.pipeline += orderTotal(o);
    m.set(k, r);
  }
  return [...m.values()];
}

function byCategory(list) {
  const m = new Map(CATEGORY_LIST.map((c) => [c.id, { key: c.label, qty: 0, revenue: 0, orders: new Set() }]));
  for (const o of list) {
    if (!isRealized(o)) continue;
    for (const it of o.cart || []) {
      const r = m.get(categoryOf(it).id);
      const q = Number(it.qty) || 1;
      r.qty += q; r.revenue += (Number(it.price) || 0) * q; r.orders.add(o.id);
    }
  }
  return [...m.values()].filter((r) => r.qty).sort((a, b) => b.revenue - a.revenue);
}

function summary(list) {
  const realized = list.filter(isRealized), lost = list.filter(isLost);
  const pipeline = list.filter((o) => !isRealized(o) && !isLost(o));
  const sum = (l, f = orderTotal) => l.reduce((s, o) => s + f(o), 0);
  const realizedSum = sum(realized);
  return {
    count: list.length,
    realized: realizedSum, realizedCount: realized.length,
    pipeline: sum(pipeline), pipelineCount: pipeline.length,
    lost: sum(lost), lostCount: lost.length,
    avg: realized.length ? realizedSum / realized.length : 0,
    discounts: sum(realized, (o) => (Number(o.pricing?.bulkDiscount) || 0) + (Number(o.pricing?.codeDiscount) || 0)),
    shipping: sum(realized, (o) => Number(o.pricing?.shipping) || 0),
  };
}

export function render() {
  renderPartial($("accPartial"));
  clear($("accPeriods"), PERIODS.map((p) => h("button", { type: "button", class: "chip", "aria-pressed": String(period === p.id),
    onclick: () => { period = p.id; $("accFrom").value = ""; $("accTo").value = ""; render(); } }, p.label)),
    period === "custom" ? h("span", { class: "chip", "aria-pressed": "true" }, tr("فترة مخصصة")) : null);

  renderYears();
  renderFilters();

  const list = ordersInRange();
  const s = summary(list);
  const card = (cls, label, value, sub, extra) => h("div", { class: "stat " + cls },
    h("div", { class: "stat-num" }, value), h("div", { class: "stat-lbl" }, label), sub ? h("div", { class: "stat-sub" }, sub) : null, extra || null);

  // مقارنة بالسنة اللي قبلها (لما تختار سنة من الأرشيف)
  const yr = selectedYear();
  let compare = null;
  if (yr) {
    const prev = summary(ordersInRange([new Date(yr - 1, 0, 1), new Date(yr, 0, 1)]));
    if (prev.count) {
      const pct = prev.realized ? Math.round(((s.realized - prev.realized) / prev.realized) * 100) : null;
      compare = h("div", { class: "stat-sub " + (pct == null ? "" : pct >= 0 ? "up" : "down") },
        tr("مقابل {0}: {1}", yr - 1, money(prev.realized)), pct == null ? "" : ` \u2066(${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct)}%)\u2069`);
    }
  }

  const months = sumBy(list.filter((o) => toDate(o.createdAt)), (o) => monthKey(toDate(o.createdAt)))
    .sort((a, b) => (yr ? a.key.localeCompare(b.key) : b.key.localeCompare(a.key)));
  const wilayas = sumBy(list, (o) => o.customer?.wilaya || tr("غير محددة")).sort((a, b) => b.realized - a.realized || b.count - a.count);
  const pays = sumBy(list, (o) => PAY_LABEL[o.payment?.method] || o.payment?.method || tr("غير محدد")).sort((a, b) => b.count - a.count);
  const statuses = sumBy(list, (o) => statusLabel(statusOf(o))).sort((a, b) => b.count - a.count);
  const cats = byCategory(list);
  const collected = list.filter((o) => !isLost(o)).reduce((t, o) => t + paidOf(o), 0);
  const dueNow = list.reduce((t, o) => t + dueOf(o), 0);
  const owing = buildCustomers(state.orders).filter((c) => c.due > 0).sort((a, b) => b.due - a.due);
  const customers = buildCustomers(list).sort((a, b) => b.spent - a.spent || b.orders.length - a.orders.length).slice(0, 15);

  const table = (title, head, rows, note) => h("div", { class: "card" }, h("div", { class: "card-ttl" }, title),
    rows.length ? h("div", { class: "table-wrap" }, h("table", { class: "items" },
      h("thead", {}, h("tr", {}, head.map((x, i) => h("th", { class: i ? "num" : "" }, x)))),
      h("tbody", {}, rows.map((r) => h("tr", {}, r.map((x, i) => h("td", { class: i ? "num" : "" }, x)))))))
      : h("div", { class: "muted" }, activeFilters().length ? tr("ما فيه بيانات بهذي الفلاتر") : tr("ما فيه بيانات في هذي الفترة")),
    note ? h("div", { class: "muted note" }, note) : null);

  clear($("accBody"),
    h("section", { class: "stats acc-stats" },
      card("gold", tr("مبيعات محققة (مُسلَّمة)"), money(s.realized), tr("{0} طلب", num(s.realizedCount)), compare),
      card("blue", tr("قيد التنفيذ"), money(s.pipeline), tr("{0} طلب", num(s.pipelineCount))),
      card("red", tr("ملغي أو مرتجع"), money(s.lost), tr("{0} طلب", num(s.lostCount))),
      card("violet", tr("متوسط الطلب المُسلَّم"), money(s.avg)),
      card("orange", tr("خصومات على المُسلَّم"), money(s.discounts), s.shipping ? tr("توصيل محصّل: {0}", money(s.shipping)) : null),
      card("green", tr("💵 محصّل فعلاً"), money(collected), tr("مجموع الدفعات (مع العربون)")),
      card("due", tr("💰 باقي على الزبائن"), money(dueNow), tr("{0} طلب ما خلص", num(list.filter((o) => dueOf(o) > 0).length)))),
    h("div", { class: "acc-grid" },
      table(yr ? tr("📅 أشهر {0}", yr) : tr("📅 حسب الشهر"), [tr("الشهر"), tr("الطلبات"), tr("محقق"), tr("قيد التنفيذ"), tr("ملغي/مرتجع")],
        months.map((r) => [r.key, num(r.count), money(r.realized), money(r.pipeline), money(r.lost)])),
      table(tr("🏷️ حسب القسم (المُسلَّم)"), [tr("القسم"), tr("القطع"), tr("الطلبات"), tr("المبيعات")],
        cats.map((r) => [r.key, num(r.qty), num(r.orders.size), money(r.revenue)]), tr("سعر القطع قبل الخصم والتوصيل.")),
      table(tr("📍 حسب الولاية"), [tr("الولاية"), tr("الطلبات"), tr("محقق"), tr("قيد التنفيذ")],
        wilayas.slice(0, 20).map((r) => [r.key, num(r.count), money(r.realized), money(r.pipeline)])),
      table(tr("💳 حسب طريقة الدفع"), [tr("الطريقة"), tr("الطلبات"), tr("محقق"), tr("ملغي/مرتجع")],
        pays.map((r) => [r.key, num(r.count), money(r.realized), money(r.lost)])),
      table(tr("🔖 حسب الحالة"), [tr("الحالة"), tr("الطلبات"), tr("المبلغ")],
        statuses.map((r) => [r.key, num(r.count), money(r.realized + r.pipeline + r.lost)])),
      table(tr("⭐ أفضل الزبائن"), [tr("الزبون"), tr("الطلبات"), tr("دفع (مُسلَّم)"), tr("قيد التنفيذ")],
        customers.map((c) => [c.name, num(c.orders.length), money(c.spent), money(c.pipeline)])),
      table(tr("💰 أكثر الزبائن عليهم باقي ({0})", num(owing.length)), [tr("الزبون"), tr("الطلبات"), tr("دفع"), tr("باقي")],
        owing.slice(0, 20).map((c) => [c.name, num(c.orders.length), money(c.paid), h("b", { class: "due" }, money(c.due))]),
        tr("المجموع: {0} · من كل الطلبات المحمّلة، مو بس هذي الفترة.", money(owing.reduce((t, c) => t + c.due, 0)))),
      groupsTable(list)));
}

// ───── الأرشيف حسب السنة ─────
function renderYears() {
  const years = yearsWithOrders();
  clear($("accYears"), h("span", { class: "acc-years-ttl" }, tr("🗂️ الأرشيف:")),
    years.length ? years.map((y) => h("button", { type: "button", class: "chip year", "aria-pressed": String(period === "y:" + y),
      onclick: () => { period = "y:" + y; $("accFrom").value = ""; $("accTo").value = ""; render(); } }, String(y)))
      : h("span", { class: "muted" }, tr("ما فيه طلبات")));
}

// ───── الفلاتر ─────
function renderFilters() {
  const live = state.orders.filter((o) => !o.archived);
  const wilayas = [...new Set(live.map((o) => o.customer?.wilaya || tr("غير محددة")))].sort((a, b) => a.localeCompare(b, "ar"));
  const pays = [...new Set(live.map((o) => o.payment?.method).filter(Boolean))];
  const groups = allGroups();

  const select = (key, options, allLabel) => {
    const el = h("select", { class: "select", "aria-label": FILTER_LABELS[key] },
      h("option", { value: "" }, allLabel),
      options.map(([v, label]) => h("option", { value: v, selected: filters[key] === v }, label)));
    el.addEventListener("change", () => { filters[key] = el.value; render(); });
    if (filters[key]) el.classList.add("on");
    return el;
  };
  // خانة الزبون تنبني مرة وحدة عشان ما يضيع المؤشر وأنت تكتب
  if (!custInput) {
    custInput = h("input", { class: "input", type: "search", placeholder: tr("زبون: اسم أو هاتف") });
    let t;
    custInput.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { filters.customer = custInput.value; render(); }, 300); });
  }
  if (custInput.value !== filters.customer) custInput.value = filters.customer;
  custInput.classList.toggle("on", !!filters.customer);
  const cust = custInput;

  const hasAny = activeFilters().length > 0;
  clear($("accFilters"),
    select("group", [
      ...groups.map((g) => [g, "👥 " + g]),
      ...state.lists.map((l) => ["list:" + l.id, "📁 " + l.name]),
    ], groups.length || state.lists.length ? tr("كل المجموعات") : tr("ما فيه مجموعات")),
    cust,
    select("category", CATEGORY_LIST.map((c) => [c.id, c.label]), tr("كل الأقسام")),
    select("wilaya", wilayas.map((w) => [w, w]), tr("كل الولايات")),
    select("pay", pays.map((p) => [p, PAY_LABEL[p] || p]), tr("كل طرق الدفع")),
    select("status", STATUSES.map((x) => [x.id, x.label]), tr("كل الحالات")),
    hasAny ? h("button", { type: "button", class: "btn sec", onclick: () => { Object.keys(filters).forEach((k) => (filters[k] = "")); render(); } }, tr("✕ مسح الفلاتر")) : null);
}

// ───── المجموعات ─────
function groupsTable(list) {
  const groups = allGroups();
  if (!groups.length) return null;
  const rows = groups.map((g) => {
    const l = list.filter((o) => (state.customerMeta.get(customerKey(o))?.groups || []).includes(g));
    const s = summary(l);
    return { g, people: new Set(l.map(customerKey)).size, due: l.reduce((t, o) => t + dueOf(o), 0), ...s };
  }).filter((r) => r.count).sort((a, b) => b.realized - a.realized);
  return h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("👥 حسب مجموعة الزبائن")),
    rows.length ? h("div", { class: "table-wrap" }, h("table", { class: "items" },
      h("thead", {}, h("tr", {}, [tr("المجموعة"), tr("الزبائن"), tr("الطلبات"), tr("محقق"), tr("قيد التنفيذ"), tr("باقي")].map((x, i) => h("th", { class: i ? "num" : "" }, x)))),
      h("tbody", {}, rows.map((r) => h("tr", { class: "clickable", onclick: () => { filters.group = r.g; render(); } },
        h("td", {}, r.g), h("td", { class: "num" }, num(r.people)), h("td", { class: "num" }, num(r.count)),
        h("td", { class: "num" }, money(r.realized)), h("td", { class: "num" }, money(r.pipeline)),
        h("td", { class: "num" + (r.due > 0 ? " due" : "") }, r.due > 0 ? money(r.due) : "—"))))))
      : h("div", { class: "muted" }, tr("ما فيه طلبات لمجموعات في هذي الفترة")),
    h("div", { class: "muted note" }, tr("اضغط على مجموعة تشوف أرقامها بس. تحدد مجموعة الزبون من ملفه في قسم الزبائن.")));
}

function exportXlsx() {
  const list = ordersInRange();
  if (!list.length) { toast(tr("ما فيه طلبات في هذي الفترة")); return; }
  const n = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const ordersSheet = [[tr("رقم الطلب"), tr("التاريخ"), tr("الحالة"), tr("الزبون"), tr("الهاتف"), tr("الولاية"), tr("البلدية"), tr("طريقة الدفع"), tr("المنتجات"), tr("عدد القطع"), tr("المجموع الجزئي"), tr("خصم الجملة"), tr("خصم الكود"), tr("الكود"), tr("التوصيل"), tr("الإجمالي"), tr("محقق؟"), tr("مدفوع"), tr("باقي")]];
  for (const o of list) {
    const c = o.customer || {}, p = o.pricing || {}, d = toDate(o.createdAt);
    ordersSheet.push([o.id, d ? `${ymd(d)} ${d.toTimeString().slice(0, 5)}` : "", statusLabel(statusOf(o)), c.name || "", c.phone || "", c.wilaya || "", c.city || "",
      PAY_LABEL[o.payment?.method] || o.payment?.method || "",
      (o.cart || []).map((it) => `${it.name || "—"} × ${Number(it.qty) || 1}`).join(" | "),
      (o.cart || []).reduce((s, it) => s + (Number(it.qty) || 1), 0),
      n(p.subtotal), n(p.bulkDiscount), n(p.codeDiscount), p.codeUsed || "", n(p.shipping), n(p.total),
      isRealized(o) ? tr("نعم") : isLost(o) ? tr("ملغي") : tr("لا"), isLost(o) ? 0 : n(paidOf(o)), n(dueOf(o))]);
  }
  const months = sumBy(list.filter((o) => toDate(o.createdAt)), (o) => monthKey(toDate(o.createdAt))).sort((a, b) => a.key.localeCompare(b.key));
  const s = summary(list);
  const periodText = selectedYear() ? tr("سنة {0}", selectedYear()) : period === "custom" ? `${$("accFrom").value || tr("البداية")} → ${$("accTo").value || tr("الحين")}` : (PERIODS.find((p) => p.id === period)?.label || "");
  const filterRows = activeFilters().map(([k, v]) => [FILTER_LABELS[k], filterText(k, v), ""]);
  const sheets = [
    { name: tr("ملخص"), widths: [30, 22, 12], rows: [[tr("البند"), tr("المبلغ (دج)"), tr("الطلبات")],
      [tr("الفترة"), periodText, ""], ...filterRows,
      [tr("مبيعات محققة (مُسلَّمة)"), n(s.realized), s.realizedCount], [tr("قيد التنفيذ"), n(s.pipeline), s.pipelineCount],
      [tr("ملغي أو مرتجع"), n(s.lost), s.lostCount], [tr("متوسط الطلب المُسلَّم"), n(s.avg), ""],
      [tr("خصومات على المُسلَّم"), n(s.discounts), ""], [tr("توصيل محصّل"), n(s.shipping), ""], [tr("كل الطلبات"), "", s.count]] },
    { name: tr("الطلبات"), widths: [16, 17, 13, 22, 15, 14, 14, 20, 45, 9, 13, 11, 11, 11, 10, 13, 8], rows: ordersSheet },
    { name: tr("حسب الشهر"), widths: [10, 10, 15, 15, 15], rows: [[tr("الشهر"), tr("الطلبات"), tr("محقق"), tr("قيد التنفيذ"), tr("ملغي/مرتجع")], ...months.map((r) => [r.key, r.count, n(r.realized), n(r.pipeline), n(r.lost)])] },
    { name: tr("حسب القسم"), widths: [20, 10, 10, 15], rows: [[tr("القسم"), tr("القطع"), tr("الطلبات"), tr("المبيعات قبل الخصم")], ...byCategory(list).map((r) => [r.key, r.qty, r.orders.size, n(r.revenue)])] },
    { name: tr("حسب الولاية"), widths: [18, 10, 15, 15, 15], rows: [[tr("الولاية"), tr("الطلبات"), tr("محقق"), tr("قيد التنفيذ"), tr("ملغي/مرتجع")], ...sumBy(list, (o) => o.customer?.wilaya || tr("غير محددة")).sort((a, b) => b.realized - a.realized).map((r) => [r.key, r.count, n(r.realized), n(r.pipeline), n(r.lost)])] },
    { name: tr("الزبائن"), widths: [22, 15, 14, 10, 15, 15, 12, 12], rows: [[tr("الزبون"), tr("الهاتف"), tr("الولاية"), tr("الطلبات"), tr("دفع (مُسلَّم)"), tr("قيد التنفيذ"), tr("أول طلب"), tr("آخر طلب")],
      ...buildCustomers(list).sort((a, b) => b.spent - a.spent).map((c) => [c.name, c.phone, c.wilaya, c.orders.length, n(c.spent), n(c.pipeline), c.first ? ymd(c.first) : "", c.last ? ymd(c.last) : ""])] },
  ];
  const label = (selectedYear() ? String(selectedYear()) : period === "custom" ? `${$("accFrom").value || "start"}_${$("accTo").value || "now"}` : period)
    + (activeFilters().length ? "-filtered" : "");
  download(buildXlsx(sheets), `A3M-accounting-${label}-${ymd(new Date())}.xlsx`);
  toast(tr("⬇️ تم تجهيز ملف Excel"), tr("{0} طلب في 6 أوراق", num(list.length)));
}

function filterText(k, v) {
  if (k === "group") return v.startsWith("list:") ? tr("قائمة: ") + (state.lists.find((l) => l.id === v.slice(5))?.name || v) : v;
  if (k === "category") return CATEGORY_LIST.find((c) => c.id === v)?.label || v;
  if (k === "pay") return PAY_LABEL[v] || v;
  if (k === "status") return statusLabel(v);
  return v;
}
