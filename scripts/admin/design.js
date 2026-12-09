// ============================================================
// 🎨 قسم التصميم: لوحة للمصممين.
// كل طلب يحتاج تصميم عليه design = { status, designer, brief, due, groups, revisions, log }
// الحالات: جديد ← قيد التصميم ← عند الزبون ← (تعديلات ← قيد التصميم) ← معتمد ← جاهز للطباعة
// البروفات والملف النهائي: orders/{id}/proofs (داخل Firestore، حد 5MB للملف)
// ============================================================
import {
  h, $, clear, toDate, fmtDateTime, fmtAgo, num, statusOf, badge, toast, errMsg, confirmBox,
  promptBox, safeUrl, waNumber, customerKey, isTyping,
} from "./util.js";
import { state } from "./state.js";
import * as data from "./data.js";
import { can, roleInfo } from "./roles.js";
import { nameOf, activePeople, onPeople } from "./people.js";
import { openMenu, onContext } from "./ctxmenu.js";
import { tr, LOCALE } from "./i18n.js";

export const DSTATUSES = [
  { id: "new",      label: tr("جديد"),              icon: "🆕", hint: tr("ينتظر مصمم") },
  { id: "working",  label: tr("قيد التصميم"),        icon: "✏️", hint: tr("المصمم شغّال عليه") },
  { id: "review",   label: tr("عند الزبون"),         icon: "👀", hint: tr("البروفة انرسلت، ننتظر موافقته") },
  { id: "changes",  label: tr("تعديلات"),           icon: "🔁", hint: tr("الزبون طلب تعديل") },
  { id: "approved", label: tr("معتمد"),             icon: "✅", hint: tr("الزبون وافق، باقي الملف النهائي") },
  { id: "ready",    label: tr("جاهز للطباعة"),       icon: "🖨️", hint: tr("الملف النهائي مرفوع") },
];
const DMAP = Object.fromEntries(DSTATUSES.map((s) => [s.id, s]));
export const dLabel = (s) => DMAP[s]?.label || s || "—";
export const dIcon = (s) => DMAP[s]?.icon || "🎨";
export const hasDesign = (o) => !!(o && o.design && DMAP[o.design.status]);
export const dBadge = (s) => h("span", { class: "dbadge d-" + (DMAP[s] ? s : "new") }, dIcon(s) + " " + dLabel(s));

const DONE_ORDER = ["shipped", "delivered", "cancelled", "returned"];
const OPEN_D = ["new", "working", "review", "changes", "approved"];
const me = () => data.currentEmail().toLowerCase();
const designerOf = (o) => String(o.design?.designer || "").toLowerCase();
const fmtSize = (b) => !b ? "" : b > 1048576 ? (b / 1048576).toFixed(1) + "MB" : Math.ceil(b / 1024) + "KB";
const isImg = (f) => String(f.type || "").startsWith("image/");
const SHOP = "A3M Print";

let inited = false;
let who = "all";          // all | mine | none | <إيميل>
let search = "";
let showDone = false;
let openId = null;        // الطلب المفتوح في اللوحة الجانبية
let prev = null;          // عشان التنبيهات: id → { s, d }

// ───────── التشغيل ─────────
export function initDesign() {
  if (inited) return;
  inited = true;
  try { who = localStorage.getItem("a3m_design_who") || (state.role === "designer" ? "mine" : "all"); } catch { /* */ }
  let t;
  $("dsSearch").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { search = e.target.value.trim().toLowerCase(); render(); }, 120); });
  $("dsShowDone").addEventListener("change", (e) => { showDone = e.target.checked; render(); });
  $("dsDesigner").addEventListener("change", (e) => { setWho(e.target.value || "all"); });
  $("dsAdd").hidden = !can.designOffice();
  $("dsAdd").addEventListener("click", pickOrderForDesign);
  $("dsScrim").addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && openId && state.view === "design" && !document.querySelector("dialog[open]") && !isTyping()) closeDrawer();
  });
  state.onOrders.push(onOrders);
  onPeople(() => { if (state.view === "design") render(); });
  state.openDesign = (id) => { state.setView("design"); openDrawer(id); };
  state.sendToDesign = (o) => sendToDesign(o);
  // التنبيهات تبدأ مع أول تحميل للطلبات (onOrders)، عشان ما يطلع تنبيه لكل طلب قديم
  if (state.orders.length) { notify(); paintBadge(); }
}

function setWho(v) {
  who = v;
  try { localStorage.setItem("a3m_design_who", v); } catch { /* */ }
  render();
}

function onOrders() {
  notify();
  paintBadge();
  if (state.view === "design") render();
}

export function show() { render(); }

// ───────── التنبيهات ─────────
function notify() {
  const now = new Map();
  for (const o of state.orders) if (hasDesign(o)) now.set(o.id, { s: o.design.status, d: designerOf(o) });
  if (prev) {
    const mine = me();
    for (const o of state.orders) {
      if (!hasDesign(o)) continue;
      const was = prev.get(o.id), cur = now.get(o.id);
      const last = (o.design.log || []).slice(-1)[0];
      const byOther = last && String(last.by || "").toLowerCase() !== mine;
      if (!byOther) continue;
      let msg = "";
      if (cur.d === mine && was?.d !== mine) msg = tr("🎨 {0} عطاك تصميم {1}", nameOf(last.by), o.id);
      else if (cur.d === mine && cur.s === "changes" && was?.s !== "changes") msg = tr("🔁 الزبون طلب تعديل على {0}", o.id);
      else if (cur.d === mine && cur.s === "approved" && was?.s !== "approved") msg = tr("✅ الزبون وافق على تصميم {0}، ارفع الملف النهائي", o.id);
      else if (!was && !cur.d && state.role === "designer") msg = tr("🆕 تصميم جديد ينتظر: {0}", o.id);
      else if (can.designOffice() && cur.s === "review" && was && was.s !== "review") msg = tr("👀 بروفة {0} جاهزة، أرسلها للزبون", o.id);
      if (msg) {
        toast(msg, o.customer?.name || "");
        if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
          try { new Notification(tr("A3M — التصميم"), { body: msg, tag: "d-" + o.id }); } catch { /* */ }
        }
      }
    }
  }
  prev = now;
}

/** الرقم على زر القسم: اللي ينتظرني */
function paintBadge() {
  const b = $("dsBadge");
  if (!b) return;
  const mine = me();
  const n = live().filter((o) => {
    const s = o.design.status, d = designerOf(o);
    if (state.role === "designer") return (d === mine && ["new", "changes", "approved"].includes(s)) || (!d && s === "new");
    return s === "review" || (!d && s === "new");
  }).length;
  b.hidden = !n;
  b.textContent = n;
}

// ───────── الطلبات اللي في التصميم ─────────
function live() {
  return state.orders.filter((o) => hasDesign(o) && !o.archived);
}
function isFinished(o) {
  if (DONE_ORDER.includes(statusOf(o))) return true;
  if (o.design.status !== "ready") return false;
  const at = toDate(o.design.readyAt)?.getTime() || 0;
  return Date.now() - at > 3 * 86400000;   // الجاهز يبقى ظاهر 3 أيام
}
function isLate(o) {
  const due = toDate(o.design?.due);
  return !!due && OPEN_D.includes(o.design.status) && due.getTime() < Date.now();
}
function matches(o) {
  const d = designerOf(o);
  if (who === "mine" && d !== me()) return false;
  if (who === "none" && d) return false;
  if (who.includes("@") && d !== who) return false;
  if (!showDone && isFinished(o)) return false;
  if (!search) return true;
  const c = o.customer || {};
  const hay = [o.id, c.name, c.wilaya, o.design.brief, nameOf(d), ...(o.design.groups || []), ...(o.cart || []).map((it) => it.name)].join(" ").toLowerCase();
  return hay.includes(search);
}
/** وقت الشغل الفعلي (مجموع فترات "قيد التصميم") بالدقائق */
function workMinutes(design) {
  const log = (design.log || []).filter((e) => DMAP[e.s]).slice().sort((a, b) => (toDate(a.at)?.getTime() || 0) - (toDate(b.at)?.getTime() || 0));
  let sum = 0, start = null;
  for (const e of log) {
    const t = toDate(e.at)?.getTime() || 0;
    if (start != null) { sum += t - start; start = null; }
    if (e.s === "working") start = t;
  }
  if (start != null && design.status === "working") sum += Date.now() - start;
  return Math.round(sum / 60000);
}
const fmtMins = (m) => !m ? "—" : m < 60 ? tr("{0} د", m) : m < 1440 ? tr("{0} س {1}", Math.floor(m / 60), m % 60 ? (m % 60) + tr(" د") : "").trim() : tr("{0} يوم {1} س", Math.floor(m / 1440), Math.floor((m % 1440) / 60));

function itemsSummary(o, max = 2) {
  const items = (o.cart || []).map((it) => `${it.name || tr("منتج")} ×${Number(it.qty) || 1}`);
  return items.slice(0, max).join(" · ") + (items.length > max ? ` +${items.length - max}` : "");
}

// ───────── اللوحة ─────────
export function render() {
  if (!inited) return;
  renderWho();
  const all = live();
  const list = all.filter(matches);
  renderStats(all);
  const board = $("dsBoard");
  const cols = DSTATUSES.map((s) => {
    const items = list.filter((o) => o.design.status === s.id).sort(sortFn);
    const body = h("div", { class: "ds-col-body" }, items.length ? items.map(card) : h("div", { class: "ds-empty" }, s.hint));
    const col = h("section", { class: "ds-col", dataset: { s: s.id } },
      h("div", { class: "ds-col-hd" }, h("span", {}, s.icon + " " + s.label), h("span", { class: "n" }, num(items.length))), body);
    if (can.designWork()) {
      col.addEventListener("dragover", (e) => { if (dragId) { e.preventDefault(); col.classList.add("over"); } });
      col.addEventListener("dragleave", (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove("over"); });
      col.addEventListener("drop", (e) => { e.preventDefault(); col.classList.remove("over"); const o = state.byId.get(dragId); dragId = null; if (o) moveTo(o, s.id); });
    }
    return col;
  });
  const empty = !all.length ? h("div", { class: "ds-intro" },
    h("div", { class: "big" }, "🎨"),
    h("b", {}, tr("ما فيه طلبات في التصميم للحين")),
    h("div", { class: "muted" }, can.designOffice()
      ? tr("افتح أي طلب واضغط \"🎨 حوّله للتصميم\"، أو اضغط \"➕ طلب للتصميم\" فوق.")
      : tr("أول ما يحوّل المكتب طلب للتصميم يطلع لك هنا."))) : null;
  clear(board, empty, cols);
  if (openId) paintDrawer();
}

function sortFn(a, b) {
  // المتأخر أول، بعده الأقرب موعداً، بعده الأقدم
  const la = isLate(a), lb = isLate(b);
  if (la !== lb) return la ? -1 : 1;
  const da = toDate(a.design.due)?.getTime() || Infinity, db = toDate(b.design.due)?.getTime() || Infinity;
  if (da !== db) return da - db;
  return (toDate(a.design.createdAt)?.getTime() || 0) - (toDate(b.design.createdAt)?.getTime() || 0);
}

function renderWho() {
  const all = live().filter((o) => showDone || !isFinished(o));
  const mine = me();
  const cnt = (fn) => num(all.filter(fn).length);
  clear($("dsWho"),
    [["all", tr("الكل"), () => true], ["mine", tr("✋ تصاميمي"), (o) => designerOf(o) === mine], ["none", tr("❔ ما أحد ماسكها"), (o) => !designerOf(o)]]
      .map(([id, label, fn]) => h("button", { type: "button", class: "chip", "aria-pressed": String(who === id), onclick: () => setWho(id) }, label, h("span", { class: "n" }, cnt(fn)))));
  const sel = $("dsDesigner");
  const people = designPeople().filter((p) => p.email !== mine);
  sel.hidden = !people.length;
  clear(sel, h("option", { value: "" }, tr("🎨 مصمم معيّن…")),
    people.map((p) => h("option", { value: p.email }, `${roleInfo(p.role).icon} ${p.name} (${cnt((o) => designerOf(o) === p.email)})`)));
  sel.value = who.includes("@") ? who : "";
}

/** المصممين أول، بعدهم باقي اللي يقدرون يصممون (بدون المطبعة) */
function designPeople() {
  const list = activePeople().filter((p) => p.role !== "production");
  return list.sort((a, b) => Number(b.role === "designer") - Number(a.role === "designer"));
}

function renderStats(all) {
  const open = all.filter((o) => !isFinished(o));
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const doneMonth = all.filter((o) => ["approved", "ready"].includes(o.design.status) && (toDate(o.design.approvedAt || o.design.readyAt)?.getTime() || 0) >= monthStart.getTime());
  const revs = doneMonth.length ? doneMonth.reduce((s, o) => s + (Number(o.design.revisions) || 0), 0) / doneMonth.length : 0;
  const mins = doneMonth.map((o) => workMinutes(o.design)).filter(Boolean);
  const avgMins = mins.length ? Math.round(mins.reduce((a, b) => a + b, 0) / mins.length) : 0;
  const stat = (label, value, cls, onclick) => h(onclick ? "button" : "div", { class: "stat" + (cls ? " " + cls : ""), type: onclick ? "button" : null, onclick },
    h("div", { class: "stat-num" }, value), h("div", { class: "stat-lbl" }, label));
  const late = open.filter(isLate).length;
  clear($("dsStats"),
    stat(tr("ينتظر مصمم"), num(open.filter((o) => o.design.status === "new" && !designerOf(o)).length), "orange", () => setWho("none")),
    stat(tr("قيد التصميم"), num(open.filter((o) => ["working", "changes"].includes(o.design.status)).length), "violet"),
    stat(tr("عند الزبون"), num(open.filter((o) => o.design.status === "review").length), "blue"),
    stat(tr("متأخر عن الموعد"), num(late), late ? "red" : ""),
    stat(tr("خلص هذا الشهر"), num(doneMonth.length), "green"),
    stat(tr("متوسط التعديلات · الوقت"), `${revs ? revs.toFixed(1) : "0"} · ${fmtMins(avgMins)}`, "gold hide-sm"));
}

let dragId = null;
function card(o) {
  const d = o.design, des = designerOf(o);
  const due = toDate(d.due);
  const late = isLate(o);
  const soon = due && !late && OPEN_D.includes(d.status) && due.getTime() - Date.now() < 86400000;
  const el = h("button", { type: "button", class: "ds-card" + (o.id === openId ? " open" : "") + (late ? " late" : ""), dataset: { id: o.id },
    draggable: can.designWork() ? "true" : null, onclick: () => openDrawer(o.id) },
    h("div", { class: "oc-row" }, h("span", { class: "oc-id mono" }, o.id),
      due ? h("span", { class: "ds-due" + (late ? " late" : soon ? " soon" : ""), title: tr("الموعد: ") + fmtDateTime(due) }, (late ? tr("⏰ متأخر ") : "📅 ") + fmtDue(due))
        : h("span", { class: "oc-time" }, fmtAgo(toDate(d.createdAt)))),
    h("div", { class: "oc-name" }, o.customer?.name || "—"),
    (d.groups || []).length ? h("div", { class: "ds-groups" }, d.groups.map((g) => h("span", { class: "tag group" }, "👥 " + g))) : null,
    h("div", { class: "ds-items" }, itemsSummary(o)),
    d.brief ? h("div", { class: "ds-brief" }, d.brief) : null,
    h("div", { class: "oc-row" },
      h("span", { class: "ds-who" + (des ? "" : " none") }, des ? "🎨 " + nameOf(des) : tr("❔ ما أحد")),
      h("span", { class: "oc-flags" },
        Number(d.revisions) ? h("span", { class: "ds-rev", title: tr("عدد التعديلات") }, "🔁 " + num(d.revisions)) : null,
        badge(statusOf(o)))));
  el.addEventListener("dragstart", (e) => { dragId = o.id; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", o.id); } catch { /* */ } el.classList.add("dragging"); });
  el.addEventListener("dragend", () => { dragId = null; el.classList.remove("dragging"); document.querySelectorAll(".ds-col.over").forEach((c) => c.classList.remove("over")); });
  onContext(el, (e) => openMenu(e, cardMenu(o)));
  return el;
}

function fmtDue(d) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const day = new Date(d); day.setHours(0, 0, 0, 0);
  const diff = Math.round((day - today) / 86400000);
  if (diff === 0) return tr("اليوم");
  if (diff === 1) return tr("بكرة");
  if (diff === -1) return tr("أمس");
  return d.toLocaleDateString(LOCALE, { day: "numeric", month: "short" });
}

function cardMenu(o) {
  const d = o.design, mine = me();
  return [
    { title: o.id + " · " + (o.customer?.name || "—") },
    { icon: "📂", label: tr("فتح"), onClick: () => openDrawer(o.id) },
    can.view("orders") ? { icon: "📦", label: tr("فتح الطلب"), onClick: () => state.openOrder(o.id) } : null,
    "-",
    can.designWork() ? { icon: "🔄", label: tr("انقل إلى"), sub: DSTATUSES.filter((s) => s.id !== d.status).map((s) => ({ icon: s.icon, label: s.label, onClick: () => moveTo(o, s.id) })) } : null,
    can.designWork() && designerOf(o) !== mine ? { icon: "✋", label: tr("أنا أصممه"), onClick: () => assignDesigner(o, mine) } : null,
    can.designOffice() ? { icon: "🎨", label: tr("عيّنه لـ"), sub: [
      ...designPeople().map((p) => ({ icon: roleInfo(p.role).icon, label: p.name, onClick: () => assignDesigner(o, p.email) })),
      designerOf(o) ? "-" : null, designerOf(o) ? { icon: "✕", label: tr("شيل المصمم"), onClick: () => assignDesigner(o, "") } : null] } : null,
    { icon: "📋", label: tr("نسخ رقم الطلب"), onClick: () => navigator.clipboard?.writeText(o.id).then(() => toast(tr("📋 انسخ ") + o.id)) },
    { icon: "📤", label: tr("أرسله للفريق"), onClick: () => state.shareToTeam?.(o.id) },
    can.designOffice() ? "-" : null,
    can.designOffice() ? { icon: "🗑️", label: tr("شيله من التصميم"), danger: true, onClick: () => removeFromDesign(o) } : null,
  ];
}

// ───────── الأوامر ─────────
async function moveTo(o, s, note = "") {
  const d = o.design;
  if (!d || d.status === s) return;
  const extra = {};
  if (s === "working" && !designerOf(o)) extra.designer = me();
  if (s === "changes" && !note) {
    note = await promptBox(tr("🔁 وش يبي الزبون يعدّل؟"), tr("يوصل للمصمم ويبقى في سجل التصميم"), { placeholder: tr("مثلاً: كبّر الشعار، غيّر اللون للأزرق"), yes: tr("سجّل التعديل") });
    if (note == null) return;
  }
  if (s === "review" && !(await hasProofs(o.id, "proof")) &&
      !(await confirmBox(tr("ما فيه بروفة"), tr("ما رفعت أي بروفة لهذا الطلب. تنقله لـ \"عند الزبون\" برضو؟"), tr("انقله")))) return;
  if (s === "ready" && !(await hasProofs(o.id, "final")) &&
      !(await confirmBox(tr("ما فيه ملف نهائي"), tr("المطبعة تحتاج ملف الطباعة النهائي. تنقله لـ \"جاهز للطباعة\" بدونه؟"), tr("انقله")))) return;
  try {
    await data.setDesignStatus(o.id, s, note, extra);
    toast(`${dIcon(s)} ${o.id}: ${dLabel(s)}`, s === "review" && can.designOffice() ? tr("أرسل البروفة للزبون من اللوحة الجانبية") : "");
  } catch (e) { toast(tr("ما تغيّرت الحالة"), errMsg(e), true); }
}

async function assignDesigner(o, email) {
  try {
    await data.setDesigner(o.id, email);
    toast(email ? tr("🎨 {0} صار عند {1}", o.id, email === me() ? tr("ك") : nameOf(email)) : tr("انشال المصمم"));
  } catch (e) { toast(tr("ما تعيّن"), errMsg(e), true); }
}

async function removeFromDesign(o) {
  if (!(await confirmBox(tr("شيله من التصميم"), tr("{0} يطلع من قسم التصميم وينحذف سجله (البروفات المرفوعة تبقى في الطلب). متأكد؟", o.id), tr("شيله")))) return;
  try { await data.removeDesign(o.id); if (openId === o.id) closeDrawer(); toast(tr("انشال من التصميم")); }
  catch (e) { toast(tr("ما انشال"), errMsg(e), true); }
}

async function hasProofs(orderId, kind) {
  if (proofs.id === orderId && proofs.list) return proofs.list.some((p) => p.kind === kind);
  return true; // ما نعرف (اللوحة الجانبية مقفلة)، فما نوقفه
}

// ───────── تحويل طلب للتصميم ─────────
async function pickOrderForDesign() {
  const cands = state.orders.filter((o) => !o.archived && !hasDesign(o) && !DONE_ORDER.includes(statusOf(o)));
  if (!cands.length) { toast(tr("كل الطلبات النشطة في التصميم أصلاً")); return; }
  const label = (o) => `${o.id} · ${o.customer?.name || "—"}`;
  const v = await promptBox(tr("➕ طلب للتصميم"), tr("اكتب رقم الطلب أو اسم الزبون واختاره"), { placeholder: "A3M-…", options: cands.slice(0, 200).map(label), yes: tr("التالي") });
  if (!v) return;
  const q = v.trim().toLowerCase();
  const o = cands.find((x) => label(x).toLowerCase() === q) || cands.find((x) => x.id.toLowerCase() === q.split(" ")[0])
    || cands.find((x) => label(x).toLowerCase().includes(q));
  if (!o) { toast(tr("ما لقيت الطلب"), v, true); return; }
  sendToDesign(o);
}

/** نافذة: الوصف للمصمم + مين يصممه + الموعد */
export function sendToDesign(o) {
  if (!can.designOffice()) return;
  if (hasDesign(o)) { state.openDesign?.(o.id); return; }
  const groups = state.customerMeta.get(customerKey(o))?.groups || [];
  const notes = [o.customer?.notes, ...(o.cart || []).map((it) => it.details && `${it.name || ""}: ${it.details}`)].filter(Boolean).join("\n");
  const brief = h("textarea", { class: "input", rows: "4", maxlength: "1500", placeholder: tr("وش يبي الزبون؟ الألوان، النص، مكان الشعار، المقاسات…") });
  brief.value = notes.slice(0, 1500);
  const whoSel = h("select", { class: "select" }, h("option", { value: "" }, tr("❔ أي مصمم فاضي (يطلع للكل)")),
    designPeople().map((p) => h("option", { value: p.email }, `${roleInfo(p.role).icon} ${p.name}`)));
  const due = h("input", { class: "input", type: "date" });
  const yes = h("button", { type: "submit", class: "btn blue" }, tr("🎨 حوّله للتصميم"));
  const no = h("button", { type: "button", class: "btn sec" }, tr("إلغاء"));
  const dlg = h("dialog", { class: "ds-dlg" }, h("form", { method: "dialog" },
    h("div", { class: "dlg-ttl" }, tr("🎨 حوّل ") + o.id + tr(" للتصميم")),
    h("div", { class: "dlg-body" }, (o.customer?.name || "") + " · " + itemsSummary(o, 4)),
    groups.length ? h("div", { class: "ds-groups" }, groups.map((g) => h("span", { class: "tag group" }, "👥 " + g)), h("span", { class: "muted" }, tr(" ملفات المجموعة تطلع للمصمم"))) : null,
    h("label", { class: "ds-lbl" }, tr("الوصف للمصمم"), brief),
    h("div", { class: "ds-row2" }, h("label", { class: "ds-lbl" }, tr("المصمم"), whoSel), h("label", { class: "ds-lbl" }, tr("الموعد (اختياري)"), due)),
    h("div", { class: "dlg-btns" }, no, yes)));
  document.body.append(dlg);
  const close = () => { dlg.close(); dlg.remove(); };
  no.addEventListener("click", close);
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  dlg.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    yes.disabled = true;
    try {
      await data.startDesign(o.id, { brief: brief.value.trim(), designer: whoSel.value, due: due.value ? new Date(due.value + "T18:00") : null, groups });
      close();
      toast("🎨 " + o.id + tr(" انضاف لقسم التصميم"), whoSel.value ? tr("عند ") + nameOf(whoSel.value) : tr("يطلع لكل المصممين"));
    } catch (ex) { yes.disabled = false; toast(tr("ما انضاف"), errMsg(ex), true); }
  });
  dlg.showModal();
  brief.focus();
}

// ───────── اللوحة الجانبية (تفاصيل تصميم واحد) ─────────
const proofs = { id: null, list: null, err: null, unsub: null };
const groupFiles = new Map();   // اسم المجموعة → { list, err, unsub }

function openDrawer(id) {
  if (!state.byId.get(id)) { toast(tr("الطلب مو ظاهر (يمكن قديم)، حمّل كل الطلبات")); return; }
  openId = id;
  $("dsDrawer").hidden = false;
  $("dsScrim").hidden = false;
  document.querySelectorAll(".ds-card").forEach((c) => c.classList.toggle("open", c.dataset.id === id));
  if (proofs.id !== id) {
    proofs.unsub?.();
    Object.assign(proofs, { id, list: null, err: null });
    proofs.unsub = data.watchProofs(id, (l) => { proofs.list = l; proofs.err = null; paintProofs(); }, (e) => { proofs.list = []; proofs.err = e; paintProofs(); });
  }
  lastKey = "";
  paintDrawer();
  $("dsDrawer").focus({ preventScroll: true });
}

function closeDrawer() {
  openId = null;
  $("dsDrawer").hidden = true;
  $("dsScrim").hidden = true;
  proofs.unsub?.(); Object.assign(proofs, { id: null, list: null, err: null, unsub: null });
  for (const g of groupFiles.values()) g.unsub?.();
  groupFiles.clear();
  document.querySelectorAll(".ds-card.open").forEach((c) => c.classList.remove("open"));
}

let lastKey = "";
let proofsBox = null;
function paintDrawer() {
  const o = state.byId.get(openId);
  if (!o || !hasDesign(o)) { if (openId) closeDrawer(); return; }
  const key = JSON.stringify(o.design) + statusOf(o) + state.staff.size;
  const pane = $("dsPane");
  if (key === lastKey) return;
  if (pane.contains(document.activeElement) && isTyping()) return;   // ما نمسح اللي تكتبه
  lastKey = key;
  const d = o.design, des = designerOf(o), mine = me();
  const c = o.customer || {};

  // ─ الرأس
  const head = h("div", { class: "ds-hd" },
    h("div", {},
      h("div", { class: "detail-id mono" }, o.id),
      h("div", { class: "detail-time" }, c.name || "—", c.wilaya ? " · " + c.wilaya : "", tr(" · الطلب "), badge(statusOf(o)))),
    h("div", { class: "ds-hd-end" }, dBadge(d.status),
      h("button", { type: "button", class: "icon-btn", "aria-label": tr("إغلاق (Esc)"), title: tr("إغلاق (Esc)"), onclick: closeDrawer }, "✕")));

  // ─ الخطوة الجاية
  const btn = (cls, label, fn) => h("button", { type: "button", class: "btn " + cls, onclick: fn }, label);
  const steps = [];
  if (can.designWork()) {
    if (d.status === "new") steps.push(btn("blue", des && des !== mine ? tr("✏️ ابدأ التصميم") : tr("✋ أنا أبدأ التصميم"), () => moveTo(o, "working")));
    if (d.status === "working") steps.push(btn("blue", tr("📤 البروفة جاهزة: للزبون"), () => moveTo(o, "review")));
    if (d.status === "review") steps.push(btn("green", tr("✅ الزبون وافق"), () => moveTo(o, "approved")), btn("violet", tr("🔁 الزبون طلب تعديل"), () => moveTo(o, "changes")));
    if (d.status === "changes") steps.push(btn("blue", tr("✏️ أبدأ التعديل"), () => moveTo(o, "working")));
    if (d.status === "approved") steps.push(btn("blue", tr("🖨️ جاهز للطباعة"), () => moveTo(o, "ready")));
    if (d.status === "ready" && can.view("orders")) steps.push(btn("sec", tr("📦 افتح الطلب"), () => state.openOrder(o.id)));
  }
  const moveSel = can.designWork() ? h("select", { class: "select small", "aria-label": tr("انقل إلى") },
    DSTATUSES.map((s) => h("option", { value: s.id, selected: s.id === d.status }, `${s.icon} ${s.label}`))) : null;
  moveSel?.addEventListener("change", () => { const v = moveSel.value; moveSel.value = d.status; moveTo(o, v); });
  const lastChange = d.status === "changes" ? (d.log || []).filter((e) => e.s === "changes").slice(-1)[0] : null;
  const stepCard = h("div", { class: "card ds-step" },
    h("div", { class: "ds-step-hint" }, dIcon(d.status) + " " + DMAP[d.status].hint),
    lastChange?.note ? h("div", { class: "alert gold" }, tr("🔁 المطلوب: ") + lastChange.note) : null,
    h("div", { class: "actions" }, steps, moveSel ? h("span", { class: "spacer" }) : null, moveSel));

  // ─ المصمم والموعد
  let whoCell;
  if (can.designOffice()) {
    const sel = h("select", { class: "select small", "aria-label": tr("المصمم") }, h("option", { value: "" }, tr("❔ ما أحد")),
      designPeople().map((p) => h("option", { value: p.email, selected: p.email === des }, `${roleInfo(p.role).icon} ${p.name}`)),
      des && !designPeople().some((p) => p.email === des) ? h("option", { value: des, selected: true }, nameOf(des)) : null);
    sel.addEventListener("change", () => assignDesigner(o, sel.value));
    whoCell = sel;
  } else {
    whoCell = h("span", {}, des ? "🎨 " + nameOf(des) : tr("❔ ما أحد"),
      can.designWork() && des !== mine ? h("button", { type: "button", class: "btn sec small", onclick: () => assignDesigner(o, mine) }, tr("✋ أنا أصممه")) : null);
  }
  const dueIn = h("input", { class: "input date", type: "date", "aria-label": tr("الموعد") });
  const due = toDate(d.due);
  if (due) dueIn.value = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, "0")}-${String(due.getDate()).padStart(2, "0")}`;
  dueIn.disabled = !can.designWork();
  dueIn.addEventListener("change", async () => {
    try { await data.setDesignFields(o.id, { due: dueIn.value ? new Date(dueIn.value + "T18:00") : null }); toast(tr("📅 انحفظ الموعد")); }
    catch (e) { toast(tr("ما انحفظ"), errMsg(e), true); }
  });
  const row = (label, value) => h("div", { class: "row" }, h("span", { class: "row-l" }, label), h("span", { class: "row-r" }, value));
  const infoCard = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("👤 مين ومتى")),
    row(tr("المصمم"), whoCell),
    row(tr("الموعد"), h("span", {}, dueIn, isLate(o) ? h("span", { class: "ds-due late" }, tr(" ⏰ متأخر")) : null)),
    row(tr("انضاف للتصميم"), `${fmtDateTime(toDate(d.createdAt))} · ${nameOf(d.createdBy)}`),
    row(tr("وقت الشغل"), fmtMins(workMinutes(d))),
    row(tr("التعديلات"), num(d.revisions || 0)));

  // ─ الوصف
  const brief = h("textarea", { class: "input note-area", rows: "3", maxlength: "1500", placeholder: tr("وش يبي الزبون؟ الألوان، النص، مكان الشعار…") });
  brief.value = d.brief || "";
  brief.readOnly = !can.designWork();
  const saveBrief = can.designWork() ? h("button", { type: "button", class: "btn sec small" }, tr("💾 حفظ")) : null;
  saveBrief?.addEventListener("click", async () => {
    saveBrief.disabled = true;
    try { await data.setDesignFields(o.id, { brief: brief.value.trim() }); toast(tr("✅ انحفظ الوصف")); }
    catch (e) { toast(tr("ما انحفظ"), errMsg(e), true); }
    saveBrief.disabled = false;
  });
  const briefCard = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("📝 وش يبي الزبون")),
    brief, c.notes && c.notes !== d.brief ? h("div", { class: "muted note" }, tr("ملاحظة الزبون في الطلب: ") + c.notes) : null,
    saveBrief ? h("div", { class: "actions" }, saveBrief) : null);

  // ─ المنتجات
  const items = (o.cart || []).map((it) => {
    const img = safeUrl(it.image || it.preview || it.previewUrl);
    const sub = [it.size && tr("المقاس: {0}", it.size), it.color && tr("اللون: {0}", it.color), it.printType && tr("الطباعة: {0}", it.printType), it.details].filter(Boolean).join(" · ");
    return h("div", { class: "prod ds-prod" },
      img ? h("img", { class: "thumb", src: img, alt: "", loading: "lazy" }) : h("span", { class: "thumb" }, it.emoji || "📦"),
      h("div", {}, h("div", {}, h("b", {}, it.name || "—"), " × ", num(Number(it.qty) || 1)), sub ? h("div", { class: "prod-sub" }, sub) : null));
  });
  const prodCard = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("🛒 المنتجات")), items.length ? items : h("div", { class: "muted" }, tr("ما فيه منتجات")));

  // ─ ملفات الزبون
  const files = [];
  (o.cart || []).forEach((it) => {
    const url = safeUrl(it.designUrl || it.designFile || it.fileUrl);
    if (url) files.push({ url, name: it.designName || it.fileName || tr("{0} — تصميم", it.name || tr("منتج")) });
  });
  if (safeUrl(o.designFileUrl)) files.push({ url: safeUrl(o.designFileUrl), name: o.designFileName || tr("ملف التصميم") });
  const custCard = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("📎 ملفات من الزبون")),
    files.length ? files.map((f) => h("div", { class: "file-row" }, h("span", {}, "📎"), h("span", { class: "file-name" }, f.name),
      h("a", { class: "link-btn", href: f.url, target: "_blank", rel: "noopener", download: f.name }, tr("⬇️ تحميل"))))
      : h("div", { class: "muted" }, tr("ما رفع الزبون ملفات.")));

  // ─ ملفات المجموعة (الشعارات)
  const groups = d.groups || [];
  const live = state.customerMeta.get(customerKey(o))?.groups || [];
  const groupsOut = can.designOffice() && live.join("|") !== groups.join("|");
  const grpCard = groups.length || groupsOut ? h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("👥 ملفات المجموعة (شعارات وصور)")),
    groupsOut ? h("div", { class: "alert grey" }, tr("مجموعات الزبون تغيّرت. "),
      h("button", { type: "button", class: "btn sec small", onclick: () => data.setDesignFields(o.id, { groups: live }).then(() => toast(tr("🔄 تحدّثت"))).catch((e) => toast(tr("ما تحدّثت"), errMsg(e), true)) }, tr("🔄 حدّثها"))) : null,
    groups.map((g) => groupBox(g))) : null;

  // ─ البروفات
  proofsBox = h("div", {});
  const proofsCard = h("div", { class: "card", id: "dsProofs" }, h("div", { class: "card-ttl" }, tr("🖼️ البروفات والملف النهائي")),
    can.designWork() ? uploader(o) : null, proofsBox);

  // ─ السجل
  const log = (d.log || []).slice().sort((a, b) => (toDate(b.at)?.getTime() || 0) - (toDate(a.at)?.getTime() || 0));
  const logCard = log.length ? h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("🕓 سجل التصميم")),
    h("ul", { class: "timeline" }, log.slice(0, 30).map((e) => h("li", {},
      e.s === "assigned" ? (e.note ? tr("🎨 صار عند {0}", nameOf(e.note)) : tr("🎨 انشال المصمم"))
        : e.s === "new" ? tr("🆕 انضاف للتصميم") + (String(e.note || "").startsWith("assigned:") ? tr(" (لـ {0})", nameOf(e.note.slice(9))) : "")
        : `${dIcon(e.s)} ${dLabel(e.s)}`,
      e.note && !["assigned", "new"].includes(e.s) ? h("span", { class: "muted" }, "· " + e.note) : null,
      e.by ? h("span", { class: "who" }, "— " + nameOf(e.by)) : null,
      h("span", { class: "when" }, fmtDateTime(toDate(e.at))))))) : null;

  clear(pane, head, stepCard, proofsCard, briefCard, infoCard, prodCard, custCard, grpCard, logCard,
    can.designOffice() ? h("div", { class: "actions ds-foot" },
      can.view("orders") ? btn("sec", tr("📦 افتح الطلب"), () => state.openOrder(o.id)) : null,
      btn("sec", tr("📤 أرسله للفريق"), () => state.shareToTeam?.(o.id)),
      h("span", { class: "spacer" }),
      btn("danger", tr("🗑️ شيله من التصميم"), () => removeFromDesign(o))) : null);
  paintProofs();
}

function uploader(o) {
  const kind = h("select", { class: "select small", "aria-label": tr("نوع الملف") },
    h("option", { value: "proof" }, tr("🖼️ بروفة للزبون")), h("option", { value: "final" }, tr("🖨️ ملف الطباعة النهائي")));
  if (["approved", "ready"].includes(o.design.status)) kind.value = "final";
  const note = h("input", { class: "input", maxlength: "300", placeholder: tr("ملاحظة (اختياري): وش تغيّر في هذي النسخة") });
  const input = h("input", { type: "file", multiple: true, hidden: true });
  const bar = h("div", { class: "pay-bar", hidden: true }, h("span", {}));
  const pick = h("button", { type: "button", class: "btn blue" }, tr("⬆️ ارفع"));
  pick.addEventListener("click", () => input.click());
  const go = (list) => uploadProofs(o, [...list], kind.value, note, bar, pick);
  input.addEventListener("change", () => { go(input.files); input.value = ""; });
  const drop = h("div", { class: "asset-drop" }, kind, tr("اسحب الملف هنا، أو "), pick, h("div", { class: "muted small" }, tr("صور، PDF، AI، PSD… حد الملف 5MB")));
  drop.addEventListener("dragover", (e) => { if (e.dataTransfer?.types?.includes("Files")) { e.preventDefault(); drop.classList.add("over"); } });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); go(e.dataTransfer.files); });
  // لصق صورة (Ctrl+V) داخل اللوحة
  drop.tabIndex = 0;
  drop.addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); go(f); } });
  return h("div", {}, drop, note, bar, input);
}

async function uploadProofs(o, list, kind, noteEl, bar, btn) {
  if (!list.length) return;
  const big = list.filter((f) => f.size > data.PROOF_MAX);
  if (big.length) toast(tr("ملفات أكبر من 5MB ما تنرفع"), big.map((f) => f.name).join(tr("، ")) + tr(" · حطها في Google Drive وارسل الرابط"), true);
  const ok = list.filter((f) => f.size <= data.PROOF_MAX);
  if (!ok.length) return;
  btn.disabled = true; bar.hidden = false;
  const fill = bar.firstChild;
  const cur = proofs.id === o.id && proofs.list ? proofs.list : [];
  let version = Math.max(0, ...cur.filter((p) => p.kind === kind).map((p) => Number(p.version) || 0)) + 1;
  let done = 0;
  for (const f of ok) {
    try {
      await data.uploadProof(o.id, f, { kind, version, note: noteEl.value.trim() }, (p) => { fill.style.width = Math.round(((done + p / 100) / ok.length) * 100) + "%"; });
      done++;
      if (kind === "proof") version++;
    } catch (e) { toast(tr("ما انرفع ") + f.name, errMsg(e), true); }
  }
  btn.disabled = false; bar.hidden = true; fill.style.width = "0";
  if (!done) return;
  noteEl.value = "";
  toast(tr("✅ انرفع {0} ملف", num(done)), kind === "final" ? tr("ملف الطباعة النهائي") : tr("بروفة"));
  // الخطوة الجاية تلقائياً
  const s = state.byId.get(o.id)?.design?.status;
  if (kind === "proof" && ["new", "working", "changes"].includes(s) &&
      await confirmBox(tr("البروفة جاهزة؟"), tr("تنقل التصميم لـ \"عند الزبون\" عشان المكتب يرسلها له؟"), tr("إيه، للزبون"))) moveTo(state.byId.get(o.id), "review");
  if (kind === "final" && s === "approved" &&
      await confirmBox(tr("جاهز للطباعة؟"), tr("تنقل التصميم لـ \"جاهز للطباعة\"؟"), tr("إيه"))) moveTo(state.byId.get(o.id), "ready");
}

function paintProofs() {
  if (!proofsBox || !openId) return;
  const o = state.byId.get(openId);
  if (!o) return;
  if (proofs.err) {
    clear(proofsBox, h("div", { class: "alert grey" }, proofs.err.code === "permission-denied"
      ? tr("البروفات تحتاج نشر القواعد الجديدة (firestore.rules).") : tr("ما قدرت أجيب البروفات: ") + errMsg(proofs.err)));
    return;
  }
  if (!proofs.list) { clear(proofsBox, h("div", { class: "muted" }, tr("⏳ جاري التحميل…"))); return; }
  if (!proofs.list.length) { clear(proofsBox, h("div", { class: "muted" }, tr("ما فيه بروفات للحين."))); return; }
  const finals = proofs.list.filter((p) => p.kind === "final");
  const drafts = proofs.list.filter((p) => p.kind !== "final");
  const latest = drafts[0];
  const wa = can.seeContact() ? waNumber(o.customer?.phone) : "";
  const send = latest && can.designOffice() && wa ? h("div", { class: "ds-send" },
    h("span", {}, tr("آخر بروفة: v{0}", latest.version || 1)),
    h("button", { type: "button", class: "btn wa", onclick: (e) => sendToCustomer(o, latest, wa, e.currentTarget) }, tr("💬 أرسلها للزبون (WhatsApp)"))) : null;
  clear(proofsBox, send,
    finals.length ? [h("div", { class: "ds-sub" }, tr("🖨️ ملف الطباعة النهائي")), h("div", { class: "asset-grid" }, finals.map((p) => proofTile(o, p)))] : null,
    drafts.length ? [h("div", { class: "ds-sub" }, tr("🖼️ البروفات ({0})", num(drafts.length))), h("div", { class: "asset-grid" }, drafts.map((p) => proofTile(o, p)))] : null);
}

function proofTile(o, p) {
  const thumb = isImg(p) ? h("img", { alt: p.name || tr("بروفة"), loading: "lazy" }) : h("span", { class: "asset-ico" }, iconOf(p));
  const box = h("button", { type: "button", class: "asset-thumb", title: isImg(p) ? tr("تكبير") : tr("تحميل ") + (p.name || "") }, thumb);
  if (isImg(p)) data.proofUrl(o.id, p.id).then((u) => { thumb.src = u; }).catch(() => thumb.replaceWith(h("span", { class: "asset-ico" }, "⚠️")));
  box.addEventListener("click", () => isImg(p) ? viewImage(o, p) : download(o, p, box));
  const mine = me();
  const canDel = state.role === "owner" || state.role === "manager" || p.by === mine;
  const del = async () => {
    if (!(await confirmBox(tr("حذف الملف"), tr("تحذف \"{0}\"؟", p.name), tr("احذف")))) return;
    try { await data.deleteProof(o.id, p.id); toast(tr("انحذف")); } catch (e) { toast(tr("ما انحذف"), errMsg(e), true); }
  };
  const tile = h("div", { class: "asset" + (p.kind === "final" ? " final" : "") }, box,
    h("div", { class: "asset-name", title: p.name }, h("b", {}, p.kind === "final" ? tr("نهائي ") : "v" + (p.version || 1) + " "), p.name || tr("ملف")),
    p.note ? h("div", { class: "asset-note" }, p.note) : null,
    h("div", { class: "asset-meta" }, [fmtSize(p.size), nameOf(p.by), fmtDateTime(toDate(p.at))].filter(Boolean).join(" · ")),
    h("button", { type: "button", class: "btn sec small", onclick: (e) => download(o, p, e.currentTarget) }, tr("⬇️ تحميل")),
    canDel ? h("button", { type: "button", class: "list-x asset-del", "aria-label": tr("حذف ") + (p.name || tr("الملف")), onclick: del }, "✕") : null);
  onContext(tile, (e) => openMenu(e, [
    { title: p.name || tr("ملف") },
    { icon: "⬇️", label: tr("تحميل"), onClick: () => download(o, p, box) },
    isImg(p) ? { icon: "🔍", label: tr("تكبير"), onClick: () => viewImage(o, p) } : null,
    can.designOffice() && can.seeContact() && waNumber(o.customer?.phone) ? { icon: "💬", label: tr("أرسلها للزبون (WhatsApp)"), onClick: () => sendToCustomer(o, p, waNumber(o.customer?.phone), box) } : null,
    canDel ? "-" : null,
    canDel ? { icon: "🗑️", label: tr("حذف"), danger: true, onClick: del } : null,
  ]));
  return tile;
}

function iconOf(f) {
  const n = String(f.name || "").toLowerCase();
  if (/\.pdf$/.test(n)) return "📕";
  if (/\.(ai|eps|psd|cdr|svg)$/.test(n)) return "🎨";
  if (/\.(zip|rar|7z)$/.test(n)) return "🗜️";
  return "📎";
}

async function download(o, p, btn) {
  if (btn) btn.disabled = true;
  try {
    const u = await data.proofUrl(o.id, p.id);
    const a = h("a", { href: u, download: p.name || "file" });
    document.body.append(a); a.click(); a.remove();
  } catch (e) { toast(tr("ما قدرت أحمّل الملف"), errMsg(e), true); }
  if (btn) btn.disabled = false;
}

async function viewImage(o, p) {
  let u;
  try { u = await data.proofUrl(o.id, p.id); } catch (e) { toast(tr("ما انفتحت"), errMsg(e), true); return; }
  const dlg = h("dialog", { class: "ds-view" },
    h("img", { src: u, alt: p.name || "" }),
    h("div", { class: "dlg-btns" },
      h("span", { class: "muted" }, (p.kind === "final" ? tr("نهائي · ") : `v${p.version || 1} · `) + (p.name || "")),
      h("button", { type: "button", class: "btn sec", onclick: () => download(o, p) }, tr("⬇️ تحميل")),
      h("button", { type: "button", class: "btn blue", onclick: () => { dlg.close(); dlg.remove(); } }, tr("إغلاق"))));
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); dlg.close(); dlg.remove(); });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) { dlg.close(); dlg.remove(); } });
  document.body.append(dlg);
  dlg.showModal();
}

/** يرسل البروفة للزبون: على الجوال يفتح المشاركة (WhatsApp مع الصورة)، وعلى الكمبيوتر يحمّلها ويفتح WhatsApp */
async function sendToCustomer(o, p, wa, btn) {
  const text = tr("مرحباً {0} 👋\nهذي بروفة تصميم طلبك {1} من {2} (نسخة {3}).\nلو عجبتك قلنا \"موافق\" ✅، ولو تبي تعديل قلنا وش تبي نغيّر.", o.customer?.name || "", o.id, SHOP, p.version || 1);
  if (btn) btn.disabled = true;
  try {
    const blob = await data.proofBlob(o.id, p.id);
    const file = new File([blob], p.name || "proof", { type: blob.type });
    if (navigator.canShare?.({ files: [file] }) && matchMedia("(hover:none)").matches) {
      try { await navigator.share({ files: [file], text }); }
      catch (e) { if (e.name !== "AbortError") throw e; if (btn) btn.disabled = false; return; }
    } else {
      const u = await data.proofUrl(o.id, p.id);
      const a = h("a", { href: u, download: p.name || "proof" });
      document.body.append(a); a.click(); a.remove();
      window.open(`https://wa.me/${wa}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
      toast(tr("⬇️ انحملت البروفة"), tr("اسحبها لمحادثة الزبون في WhatsApp"));
    }
    if (o.design?.status !== "review" && ["new", "working", "changes"].includes(o.design?.status)) await data.setDesignStatus(o.id, "review", tr("انرسلت v{0}", p.version || 1));
  } catch (e) { toast(tr("ما انرسلت"), errMsg(e), true); }
  if (btn) btn.disabled = false;
}

function groupBox(name) {
  const box = h("div", { class: "ds-grp" }, h("div", { class: "ds-sub" }, "👥 " + name));
  const grid = h("div", { class: "asset-grid" }, h("div", { class: "muted" }, tr("⏳ جاري التحميل…")));
  box.append(grid);
  let g = groupFiles.get(name);
  const paint = () => {
    if (g.err) { clear(grid, h("div", { class: "muted" }, g.err.code === "permission-denied" ? tr("تحتاج نشر القواعد الجديدة.") : errMsg(g.err))); return; }
    if (!g.list) return;
    if (!g.list.length) { clear(grid, h("div", { class: "muted" }, tr("ما فيه ملفات في هذي المجموعة."))); return; }
    clear(grid, g.list.map((f) => {
      const thumb = isImg(f) ? h("img", { alt: f.name || "", loading: "lazy" }) : h("span", { class: "asset-ico" }, iconOf(f));
      if (isImg(f)) data.groupFileUrl(name, f.id).then((u) => { thumb.src = u; }).catch(() => {});
      const b = h("button", { type: "button", class: "asset-thumb", title: tr("تحميل ") + (f.name || "") }, thumb);
      b.addEventListener("click", async () => {
        try { const u = await data.groupFileUrl(name, f.id); const a = h("a", { href: u, download: f.name || "file" }); document.body.append(a); a.click(); a.remove(); }
        catch (e) { toast(tr("ما انحمل"), errMsg(e), true); }
      });
      return h("div", { class: "asset" }, b, h("div", { class: "asset-name", title: f.name }, f.name || tr("ملف")), f.note ? h("div", { class: "asset-note" }, f.note) : null);
    }));
  };
  if (!g) {
    g = { list: null, err: null, unsub: null, paints: new Set() };
    groupFiles.set(name, g);
    g.unsub = data.watchGroupFiles(name, (l) => { g.list = l; g.err = null; g.paints.forEach((fn) => fn()); }, (e) => { g.list = []; g.err = e; g.paints.forEach((fn) => fn()); });
  }
  g.paints.clear();
  g.paints.add(paint);
  paint();
  return box;
}

// ───────── كرت التصميم داخل تفاصيل الطلب ─────────
const finals = { id: null, list: null, unsub: null, paint: null };
/** يرجّع كرت للطلب (أو زر "حوّله للتصميم") */
export function designOrderCard(o) {
  if (!hasDesign(o)) {
    if (!can.designOffice() || o.archived || DONE_ORDER.includes(statusOf(o))) return null;
    return h("div", { class: "card ds-mini" }, h("div", { class: "card-ttl" }, tr("🎨 التصميم")),
      h("div", { class: "actions" }, h("span", { class: "muted" }, tr("الطلب هذا يحتاج تصميم أو تعديل على ملف الزبون؟")),
        h("button", { type: "button", class: "btn violet", onclick: () => sendToDesign(o) }, tr("🎨 حوّله للتصميم"))));
  }
  const d = o.design;
  if (finals.id !== o.id) {
    finals.unsub?.();
    Object.assign(finals, { id: o.id, list: null });
    finals.unsub = data.watchProofs(o.id, (l) => { finals.list = l; finals.paint?.(); }, () => { finals.list = []; finals.paint?.(); });
  }
  const box = h("div", { class: "ds-finals" });
  const cardEl = h("div", { class: "card ds-mini" }, h("div", { class: "card-ttl" }, tr("🎨 التصميم")),
    h("div", { class: "actions" }, dBadge(d.status),
      h("span", {}, designerOf(o) ? "🎨 " + nameOf(designerOf(o)) : tr("❔ ما أحد ماسكه")),
      Number(d.revisions) ? h("span", { class: "muted" }, "🔁 " + num(d.revisions) + tr(" تعديل")) : null,
      d.due ? h("span", { class: "ds-due" + (isLate(o) ? " late" : "") }, "📅 " + fmtDue(toDate(d.due))) : null,
      h("span", { class: "spacer" }),
      can.view("design") ? h("button", { type: "button", class: "btn sec small", onclick: () => state.openDesign?.(o.id) }, tr("افتح في قسم التصميم ←")) : null),
    box);
  finals.paint = paintFinals;
  paintFinals();
  function paintFinals() {
    if (finals.id !== o.id) return;
    const fin = (finals.list || []).filter((p) => p.kind === "final");
    if (!finals.list) { clear(box); return; }
    clear(box, fin.length ? [h("div", { class: "ds-sub" }, tr("🖨️ ملف الطباعة النهائي")),
      fin.map((p) => h("div", { class: "file-row" }, h("span", {}, "🖨️"), h("span", { class: "file-name" }, p.name),
        h("button", { type: "button", class: "link-btn", onclick: (e) => download(o, p, e.currentTarget) }, tr("⬇️ تحميل"))))]
      : d.status === "ready" ? h("div", { class: "muted" }, tr("ما فيه ملف نهائي مرفوع.")) : null);
  }
  return cardEl;
}
