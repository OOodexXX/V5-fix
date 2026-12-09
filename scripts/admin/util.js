import { tr, LOCALE } from "./i18n.js";
// ============================================================
// A3M Admin — أدوات مشتركة
// القاعدة: ما نستخدم innerHTML أبداً. كل عنصر يتبنى بـ h() والنص
// يدخل كـ textContent، فأي اسم أو رسالة من الزبون ما تقدر تنفّذ كود.
// ============================================================

/** h('div', {class:'x', onclick: fn}, 'نص', child, [children]) */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style") el.style.cssText = v; // CSSOM مسموح مع CSP، عكس style="" في HTML
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "href" || k === "src") { const u = safeUrl(v); if (u) el.setAttribute(k, u); }
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, String(v));
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : String(c));
  }
}

export const $ = (id) => document.getElementById(id);
export function clear(el, ...children) { el.replaceChildren(); append(el, children); }

/** روابط https فقط (يمنع javascript: و data:) */
export function safeUrl(u) {
  const s = String(u ?? "").trim();
  return /^https:\/\//i.test(s) || /^blob:/i.test(s) ? s : "";
}

// ───── الحالات ─────
export const STATUSES = [
  { id: "pending",         label: tr("جديد"),            icon: "⏳" },
  { id: "pending_payment", label: tr("بانتظار الدفع"),    icon: "💳" },
  { id: "confirmed",       label: tr("مؤكد"),            icon: "✅" },
  { id: "printing",        label: tr("قيد الطباعة"),      icon: "🖨️" },
  { id: "ready",           label: tr("جاهز للشحن"),       icon: "📦" },
  { id: "shipped",         label: tr("شُحن"),             icon: "🚚" },
  { id: "delivered",       label: tr("مُسلَّم"),           icon: "🏁" },
  { id: "cancelled",       label: tr("ملغي"),            icon: "❌" },
  { id: "returned",        label: tr("مرتجع"),           icon: "↩️" },
];
const STATUS_MAP = Object.fromEntries(STATUSES.map((s) => [s.id, s]));
export const statusLabel = (s) => STATUS_MAP[s]?.label || STATUS_MAP.pending.label;
export const statusIcon  = (s) => STATUS_MAP[s]?.icon || "";
export const statusOf    = (o) => (STATUS_MAP[o.status] ? o.status : "pending");
export const badge = (s) => h("span", { class: "badge s-" + (STATUS_MAP[s] || s === "archived" ? s : "pending") },
  s === "archived" ? tr("مؤرشف") : statusLabel(s));

export const WAITING_STATUSES    = ["pending", "pending_payment"];
export const PRODUCTION_STATUSES = ["confirmed", "printing", "ready"];

// ───── التواريخ والأرقام ─────
export function toDate(v) {
  if (!v) return null;
  if (typeof v.toDate === "function") return v.toDate();
  if (typeof v.seconds === "number") return new Date(v.seconds * 1000);
  const d = new Date(v);
  return isNaN(d) ? null : d;
}
export const fmtDateTime = (d) => d ? d.toLocaleString(LOCALE, { dateStyle: "medium", timeStyle: "short" }) : "—";
export const fmtTime = (d) => d ? d.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" }) : "";
export function fmtAgo(d) {
  if (!d) return "";
  const m = Math.round((Date.now() - d.getTime()) / 60000);
  if (m < 1) return tr("الحين");
  if (m < 60) return tr("قبل {0} د", m);
  const hrs = Math.round(m / 60);
  if (hrs < 24) return tr("قبل {0} س", hrs);
  return d.toLocaleDateString(LOCALE, { day: "numeric", month: "short" });
}
// 12500 → "12 500" (نفس طريقة كتابة الأسعار في الجزائر)
// المحارف \u2066 و\u2069 تخلي الرقم يظهر صح داخل نص عربي (بدونها "120 000" تنقلب "000 120")
export const num = (n) => "\u2066" + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "\u2069";
export const money = (n) => num(n) + tr(" دج");

// ───── الهاتف (الجزائر) ─────
/** 0550 12 34 56 → 213550123456 (لروابط WhatsApp) */
export function waNumber(phone) {
  let d = String(phone ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0") && d.length === 10) d = "213" + d.slice(1);
  else if (d.length === 9 && /^[567]/.test(d)) d = "213" + d;
  return d.length >= 11 ? d : "";
}

// ───── تنبيهات صغيرة ─────
export function toast(title, sub, isError) {
  const t = h("div", { class: "toast" + (isError ? " err" : ""), role: isError ? "alert" : "status" },
    h("b", {}, title), sub ? h("span", { class: "muted" }, sub) : null);
  $("toasts").append(t);
  setTimeout(() => t.remove(), isError ? 7000 : 4500);
}

export function errMsg(e) {
  const code = e?.code || "";
  if (code.includes("permission-denied")) return tr("ما عندك صلاحية لهذي العملية (تأكد من قواعد Firestore).");
  if (code.includes("unavailable") || code.includes("network")) return tr("مشكلة في الاتصال، جرّب مرة ثانية.");
  return code || e?.message || tr("خطأ غير معروف");
}

/** نافذة تأكيد بدل confirm() */
export function confirmBox(title, body, yesLabel = tr("تأكيد")) {
  const dlg = $("confirmDlg");
  $("confirmTitle").textContent = title;
  $("confirmBody").textContent = body;
  $("confirmYes").textContent = yesLabel;
  return new Promise((resolve) => {
    const done = (v) => { dlg.close(); cleanup(); resolve(v); };
    const yes = () => done(true), no = () => done(false), cancel = (e) => { e.preventDefault(); done(false); };
    const cleanup = () => {
      $("confirmYes").removeEventListener("click", yes);
      $("confirmNo").removeEventListener("click", no);
      dlg.removeEventListener("cancel", cancel);
    };
    $("confirmYes").addEventListener("click", yes);
    $("confirmNo").addEventListener("click", no);
    dlg.addEventListener("cancel", cancel);
    dlg.showModal();
  });
}

export async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); } catch { return; }
  if (!btn) return;
  const old = btn.textContent;
  btn.textContent = tr("✓ تم النسخ");
  setTimeout(() => { btn.textContent = old; }, 1400);
}

// ───── الزبون والتصنيف ─────
/** مفتاح ثابت للزبون: الهاتف (213...) ثم الحساب ثم الاسم */
export function customerKey(o) {
  const c = o.customer || {};
  const p = waNumber(c.phone);
  if (p) return p;
  if (o.userId) return "u_" + String(o.userId).replace(/[^\w-]/g, "");
  return "n_" + String(c.name || tr("مجهول")).trim().toLowerCase().replace(/[\/.#$\[\]\s]+/g, "_").slice(0, 60);
}

const CATEGORIES = [
  { id: "tshirt",  ar: "تيشرتات", label: tr("تيشرتات"),       keys: ["تيشرت", "قميص", "قمصان", "شيرت", "t-shirt", "tshirt"] },
  { id: "hoodie",  ar: "هوديات وسترات", label: tr("هوديات وسترات"), keys: ["هودي", "سترة", "جاكيت", "سويتشيرت", "hoodie"] },
  { id: "mug",     ar: "أكواب", label: tr("أكواب"),          keys: ["كوب", "مج", "اكواب", "أكواب", "mug"] },
  { id: "cap",     ar: "قبعات", label: tr("قبعات"),          keys: ["قبعة", "كاب", "طاقية", "cap"] },
  { id: "stamp",   ar: "أختام", label: tr("أختام"),          keys: ["ختم", "أختام", "اختام", "stamp"] },
  { id: "print",   ar: "ورق وطباعة", label: tr("ورق وطباعة"),     keys: ["بطاقة", "كرت", "فلاير", "دفتر", "ملصق", "ستيكر", "ورق", "مطوية", "card", "sticker"] },
  { id: "banner",  ar: "لوحات وبانرات", label: tr("لوحات وبانرات"),  keys: ["لوحة", "بانر", "رول", "لافتة", "كانفاس", "banner", "canvas"] },
  { id: "bag",     ar: "حقائب", label: tr("حقائب"),          keys: ["حقيبة", "شنطة", "bag"] },
];
export const CATEGORY_LIST = [...CATEGORIES, { id: "other", label: tr("أخرى") }];
export function categoryOf(item) {
  if (item?.category) {
    const byId = CATEGORY_LIST.find((c) => c.id === item.category || c.label === item.category || c.ar === item.category);
    if (byId) return byId;
  }
  const n = String(item?.name || "").toLowerCase();
  return CATEGORIES.find((c) => c.keys.some((k) => n.includes(k))) || CATEGORY_LIST[CATEGORY_LIST.length - 1];
}

/** هل الطلب يُحسب في المبيعات المحققة؟ */
export const isRealized = (o) => !o.archived && statusOf(o) === "delivered";
export const isLost = (o) => ["cancelled", "returned"].includes(statusOf(o));
export const orderTotal = (o) => Number(o.pricing?.total) || 0;

// ───── الدفعات ─────
// payments = [{ id, amount, method, note, at, by }] على الطلب.
// الطلبات القديمة (بدون payments): المُسلَّم أو المكتوب عليه "مدفوع" = مدفوع كامل، غيره = ما دفع شي.
export const hasPaymentLog = (o) => Array.isArray(o.payments);
export function paidOf(o) {
  if (hasPaymentLog(o)) {
    const logged = o.payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    // New orders begin with an explicit empty ledger; preserve the established
    // full-payment convention for a paid card checkout or delivered COD order.
    if (logged === 0 && (o.payment?.status === "paid" || statusOf(o) === "delivered")) return orderTotal(o);
    return logged;
  }
  return o.payment?.status === "paid" || statusOf(o) === "delivered" ? orderTotal(o) : 0;
}
/** الباقي على الزبون (الملغي والمرتجع ما عليه شي) */
export const dueOf = (o) => (o.archived || isLost(o)) ? 0 : Math.max(0, orderTotal(o) - paidOf(o));

/** تجميع الزبائن من الطلبات */
export function buildCustomers(orders) {
  const map = new Map();
  for (const o of orders) {
    if (o.archived) continue;
    const key = customerKey(o);
    let c = map.get(key);
    if (!c) {
      c = { key, name: "", phone: "", wilaya: "", orders: [], paid: 0, due: 0, spent: 0, pipeline: 0, lost: 0, first: null, last: null, categories: new Map() };
      map.set(key, c);
    }
    const d = toDate(o.createdAt);
    c.orders.push(o);
    if (!c.last || (d && d > c.last)) { c.last = d; c.name = o.customer?.name || c.name; c.phone = o.customer?.phone || c.phone; c.wilaya = o.customer?.wilaya || c.wilaya; }
    if (!c.first || (d && d < c.first)) c.first = d;
    if (!c.name) c.name = o.customer?.name || "—";
    if (isRealized(o)) c.spent += orderTotal(o);
    else if (isLost(o)) c.lost += orderTotal(o);
    else c.pipeline += orderTotal(o);
    if (!isLost(o)) c.paid += paidOf(o);
    c.due += dueOf(o);
    for (const it of o.cart || []) {
      const cat = categoryOf(it);
      c.categories.set(cat.id, (c.categories.get(cat.id) || 0) + (Number(it.qty) || 1));
    }
  }
  return [...map.values()];
}

export function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

/** نافذة تكتب فيها نص (اسم مجموعة مثلاً). ترجّع النص أو null */
export function promptBox(title, body = "", { placeholder = "", value = "", options = [], yes = tr("تم") } = {}) {
  const dlg = $("promptDlg"), inp = $("promptInput");
  $("promptTitle").textContent = title;
  $("promptBody").textContent = body;
  $("promptYes").textContent = yes;
  inp.placeholder = placeholder; inp.value = value;
  clear($("promptOptions"), options.map((o) => h("option", { value: o })));
  return new Promise((resolve) => {
    const done = (v) => { if (dlg.open) dlg.close(); cleanup(); resolve(v); };
    const submit = (e) => { e.preventDefault(); const v = inp.value.trim(); if (!v) { inp.focus(); return; } done(v); };
    const no = () => done(null), cancel = (e) => { e.preventDefault(); done(null); };
    const cleanup = () => { $("promptForm").removeEventListener("submit", submit); $("promptNo").removeEventListener("click", no); dlg.removeEventListener("cancel", cancel); };
    $("promptForm").addEventListener("submit", submit);
    $("promptNo").addEventListener("click", no);
    dlg.addEventListener("cancel", cancel);
    dlg.showModal(); inp.focus(); inp.select();
  });
}

/** هل المستخدم يكتب الحين (عشان الاختصارات ما تتدخل) */
export const isTyping = (el = document.activeElement) =>
  !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
