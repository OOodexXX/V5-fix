// ============================================================
// A3M Admin — نقطة البداية: تسجيل الدخول، قائمة الطلبات،
// الفلاتر، الإحصائيات، والتنبيهات.
// ============================================================
import {
  h, $, clear, STATUSES, statusOf, badge, toDate, fmtAgo, money, num, toast, errMsg,
  WAITING_STATUSES, PRODUCTION_STATUSES, paidOf, dueOf,
} from "./util.js";
import { state } from "./state.js";
import * as data from "./data.js";
import { initLists } from "./lists.js";
import { renderDetail } from "./detail.js";
import { initChat, watchChat, stopChat } from "./chat.js";
import { initCustomers, refresh as refreshCustomers, customersKey } from "./customers.js";
import { initGraph, render as renderGraph } from "./graph.js";
import { initAccounting, render as renderAccounting } from "./accounting.js";
import { initTeam, render as renderTeam } from "./team.js";
import { can, roleInfo } from "./roles.js";
import { initPeople, onPeople, nameOf, activePeople } from "./people.js";
import { initTalk, show as showTalk, startTalkWatch } from "./talk.js";
import { openNewOrder } from "./neworder.js";
import { onContext, menuOpen } from "./ctxmenu.js";
import { isTyping } from "./util.js";
import * as acts from "./orderActions.js";
import { openShortcuts } from "./shortcuts.js";
import { tr, translateDom } from "./i18n.js";
import { initDialogs } from "./dialogs.js";
import { prefButtons, loginPrefs } from "./prefs.js";

// الصفحة الثابتة باللغة المختارة، ثم نظهرها
translateDom();
document.documentElement.classList.remove("i18n-pending");
initDialogs();
$("keysBtn").before(...prefButtons());
$("loginForm").append(loginPrefs());
import { initDesign, show as showDesign } from "./design.js";
import { initProducts, show as showProducts } from "./products.js";

const DONE_STATUSES = ["delivered", "cancelled", "returned"];
const FILTERS = [
  { id: "active",   label: tr("النشطة"),  test: (o) => !o.archived && !DONE_STATUSES.includes(statusOf(o)) },
  ...STATUSES.map((s) => ({ id: s.id, label: s.label, test: (o) => !o.archived && statusOf(o) === s.id })),
  { id: "due",      label: tr("💰 عليهم باقي"), money: true, test: (o) => !o.archived && owes(o) },
  { id: "all",      label: tr("الكل"),    test: (o) => !o.archived },
  { id: "archived", label: tr("الأرشيف"), test: (o) => !!o.archived },
];

/** دفع جزء أو استلم/جاهز وما دفع: يظهر "باقي" */
function owes(o) { return dueOf(o) > 0 && (paidOf(o) > 0 || ["ready", "shipped", "delivered"].includes(statusOf(o))); }

let unsubOrders = null;
let knownIds = null;          // عشان نعرف الطلب الجديد فعلاً
let lastDetailKey = "";

// ───────── تسجيل الدخول ─────────
function setLoginError(msg) { $("loginErr").textContent = msg || ""; }

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("loginEmail").value.trim(), pass = $("loginPass").value;
  if (!email || !pass) { setLoginError(tr("اكتب البريد وكلمة المرور")); return; }
  setLoginError("");
  $("loginBtn").disabled = true; $("loginBtn").textContent = tr("جاري الدخول…");
  try { await data.login(email, pass); }
  catch (ex) {
    const code = ex.code || "";
    setLoginError(
      ["auth/user-not-found", "auth/wrong-password", "auth/invalid-credential", "auth/invalid-email"].includes(code) ? tr("البريد أو كلمة المرور غلط")
      : code === "auth/too-many-requests" ? tr("محاولات كثيرة، انتظر شوي وجرّب")
      : code === "auth/network-request-failed" ? tr("مشكلة في الاتصال")
      : tr("خطأ: ") + (code || ex.message));
  } finally {
    $("loginBtn").disabled = false; $("loginBtn").textContent = tr("دخول");
  }
});

$("logoutBtn").addEventListener("click", () => data.logout());

data.onAuth(async (user) => {
  if (!user) return showLogin();
  let role = null;
  try { role = await data.getStaffRole(user); } catch (e) { console.warn(e); }
  if (role === data.UNVERIFIED) {
    await data.logout();
    showLogin(tr("📧 باقي خطوة: أرسلنا رابط تأكيد على {0}. افتحه (شوف Spam لو ما لقيته) وبعدها ادخل من جديد.", user.email));
    return;
  }
  if (!role) {
    await data.logout();
    showLogin(tr("⛔ هذا الحساب ما عنده صلاحية دخول اللوحة"));
    return;
  }
  state.role = role;
  const info = roleInfo(role);
  $("userName").textContent = `${info.icon} ${(user.email || "").split("@")[0]} · ${info.label}`;
  applyRoleUi();
  $("loginScreen").hidden = true;
  $("app").hidden = false;
  start();
});

function showLogin(msg) {
  if (unsubOrders) { unsubOrders(); unsubOrders = null; }
  stopChat();
  knownIds = null;
  $("app").hidden = true;
  $("loginScreen").hidden = false;
  setLoginError(msg || "");
}

// يخفي اللي ما يخص الرتبة (الحماية الحقيقية في القواعد)
function applyRoleUi() {
  document.querySelectorAll("#viewNav button").forEach((b) => { b.hidden = !can.view(b.dataset.view); });
  $("viewNav").hidden = [...document.querySelectorAll("#viewNav button")].filter((b) => !b.hidden).length < 2;
  $("statRevenue").closest(".stat").hidden = !can.seeRevenue();
  $("statUnread").closest(".stat").hidden = !can.chat();
  $("tabChat").hidden = !can.chat();
  $("newOrderBtn").hidden = !can.createOrder();
  if (!can.chat()) state.tab = "detail";
  if (started && !can.view(state.view)) setView(can.home());
}

// ───────── التشغيل ─────────
let started = false;
function start() {
  if (!started) {
    started = true;
    initChat();
    initPeople();
    if (can.view("customers")) initCustomers(); // المجموعات تظهر في تفاصيل الطلب والخريطة
    if (can.view("design")) initDesign();       // التنبيهات والرقم على زر القسم
    onPeople(() => { renderAssigneeFilter(); refreshList(); lastDetailKey = ""; refreshCurrent(); });
    initLists(() => { refreshList(); refreshCurrent(); });
    startTalkWatch();
    bindUi();
    setView(location.hash.slice(1));
  }
  listenOrders();
}

function listenOrders() {
  if (unsubOrders) unsubOrders();
  // الهاتف والعنوان (orderPrivate) للرتب اللي تشوفها بس: القواعد ترفضها للمطبعة والمصمم
  unsubOrders = data.watchOrders(state.pageSize, (orders) => {
    const fresh = [];
    if (knownIds) {
      const tenMin = Date.now() - 10 * 60 * 1000;
      for (const o of orders) {
        if (!knownIds.has(o.id) && (toDate(o.createdAt)?.getTime() || Date.now()) > tenMin) fresh.push(o);
      }
    }
    // طلب انعيّن لي من أحد ثاني
    const me = data.currentEmail().toLowerCase();
    if (knownIds) for (const o of orders) {
      const was = state.byId.get(o.id);
      const now = String(o.assignedTo || "").toLowerCase();
      if (was && now === me && String(was.assignedTo || "").toLowerCase() !== me) {
        const last = (o.statusHistory || []).filter((e) => e.status === "assigned").pop();
        if (last && String(last.by || "").toLowerCase() !== me) {
          toast(tr("👷 {0} عطاك الطلب {1}", nameOf(last.by), o.id), o.customer?.name || "");
          if (state.sound) beep();
        }
      }
    }
    knownIds = new Set(orders.map((o) => o.id));
    state.orders = orders;
    state.byId = new Map(orders.map((o) => [o.id, o]));
    fresh.forEach(notifyNewOrder);
    refreshAll();
  }, (err) => {
    console.error("orders:", err);
    clear($("orders"), h("div", { class: "empty error" }, tr("❌ ما قدرت أحمّل الطلبات"), h("br"), errMsg(err)));
  }, { contacts: can.seeContact() });
}

function refreshAll() {
  renderStats();
  renderChips();
  renderAssigneeFilter();
  refreshList();
  refreshCurrent();
  state.onOrders.forEach((fn) => fn());
}

// ───────── الأقسام ─────────
const VIEWS = {
  orders:     { el: "viewOrders" },
  customers:  { el: "viewCustomers",  init: initCustomers,  show: refreshCustomers, layout: "custLayout" },
  graph:      { el: "viewGraph",      init: initGraph,      show: renderGraph },
  accounting: { el: "viewAccounting", init: initAccounting, show: renderAccounting },
  team:       { el: "viewTeam",       init: initTeam,       show: renderTeam },
  talk:       { el: "viewTalk",       init: initTalk,       show: showTalk,         layout: "talkLayout" },
  design:     { el: "viewDesign",     init: initDesign,     show: showDesign },
  products:   { el: "viewProducts",   init: initProducts,   show: showProducts },
};

function setView(v) {
  if (!VIEWS[v] || !can.view(v)) v = can.home();
  state.view = v;
  for (const [id, cfg] of Object.entries(VIEWS)) $(cfg.el).hidden = id !== v;
  document.querySelectorAll("#viewNav button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
  const layout = v === "orders" ? $("layout") : VIEWS[v].layout ? $(VIEWS[v].layout) : null;
  document.body.classList.toggle("has-order", !!layout?.classList.contains("has-order"));
  VIEWS[v].init?.();
  VIEWS[v].show?.();
  try { history.replaceState(null, "", "#" + v); } catch { /* */ }
}
state.setView = setView;
state.setTab = (t) => setTab(t);
state.openOrder = (id) => { if (!can.view("orders")) { state.openDesign?.(id); return; } setView("orders"); openOrder(id); };
state.loadAll = () => { state.pageSize = 100000; listenOrders(); toast(tr("⏳ جاري تحميل كل الطلبات…")); };

// ───────── الإحصائيات ─────────
function renderStats() {
  const live = state.orders.filter((o) => !o.archived);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const month = new Date(today.getFullYear(), today.getMonth(), 1);
  const created = (o) => toDate(o.createdAt)?.getTime() || 0;
  $("statToday").textContent = num(live.filter((o) => created(o) >= today.getTime()).length);
  $("statWaiting").textContent = num(live.filter((o) => WAITING_STATUSES.includes(statusOf(o))).length);
  $("statProduction").textContent = num(live.filter((o) => PRODUCTION_STATUSES.includes(statusOf(o))).length);
  $("statUnread").textContent = num(live.filter((o) => Number(o.adminUnread) > 0).length);
  // المبيعات = المُسلَّمة بس (مو الملغية ولا اللي لسه ما وصلت)
  const revenue = live.filter((o) => statusOf(o) === "delivered" && created(o) >= month.getTime())
    .reduce((s, o) => s + (Number(o.pricing?.total) || 0), 0);
  $("statRevenue").textContent = num(Math.round(revenue));
}

// ───────── الفلاتر ─────────
function renderChips() {
  clear($("statusChips"), FILTERS.map((f) => {
    if (f.money && !can.seeMoney()) return null;
    const count = state.orders.filter(f.test).length;
    if (count === 0 && !["active", "all", "archived", state.filter].includes(f.id)) return null;
    return h("button", { type: "button", class: "chip", "aria-pressed": String(state.filter === f.id),
      onclick: () => { state.filter = f.id; renderChips(); refreshList(); } },
      f.label, h("span", { class: "n" }, num(count)));
  }));
}

function matchesSearch(o, q) {
  if (!q) return true;
  const c = o.customer || {};
  const digits = q.replace(/\D/g, "");
  const hay = [o.id, c.name, c.wilaya, c.city, c.address, c.email].join(" ").toLowerCase();
  if (hay.includes(q)) return true;
  return digits.length >= 3 && String(c.phone || "").replace(/\D/g, "").includes(digits);
}

function visibleOrders() {
  const f = FILTERS.find((x) => x.id === state.filter) || FILTERS[0];
  const q = state.search.trim().toLowerCase();
  const list = state.listFilter ? state.lists.find((l) => l.id === state.listFilter) : null;
  const inList = list ? new Set(list.orderIds || []) : null;
  const me = data.currentEmail().toLowerCase();
  const who = state.assignee === "me" ? me : state.assignee;
  const byAssignee = (o) => !state.assignee ? true
    : state.assignee === "none" ? !o.assignedTo
    : String(o.assignedTo || "").toLowerCase() === who;
  return state.orders.filter((o) => f.test(o) && matchesSearch(o, q) && (!inList || inList.has(o.id)) && byAssignee(o));
}

// فلتر "مين ماسك الطلب"
function renderAssigneeFilter() {
  const sel = $("assigneeFilter");
  const live = state.orders.filter((o) => !o.archived);
  const count = (fn) => num(live.filter(fn).length);
  const me = data.currentEmail().toLowerCase();
  const others = activePeople().filter((p) => p.email !== me);
  clear(sel,
    h("option", { value: "" }, tr("👷 كل الطلبات")),
    h("option", { value: "me" }, tr("✋ طلباتي ({0})", count((o) => String(o.assignedTo || "").toLowerCase() === me))),
    h("option", { value: "none" }, tr("❔ ما أحد ماسكها ({0})", count((o) => !o.assignedTo))),
    others.map((p) => h("option", { value: p.email }, `${roleInfo(p.role).icon} ${p.name} (${count((o) => String(o.assignedTo || "").toLowerCase() === p.email)})`)));
  if (state.assignee && ![...sel.options].some((o) => o.value === state.assignee)) state.assignee = "";
  sel.value = state.assignee;
}

// ───────── قائمة الطلبات ─────────
function refreshList() {
  const box = $("orders");
  const orders = visibleOrders();
  const ids = orders.map((o) => o.id);
  for (const id of [...acts.selected]) if (!state.byId.has(id)) acts.selected.delete(id);
  const cards = orders.map((o) => {
    const unread = Number(o.adminUnread) || 0;
    const due = can.seeMoney() ? dueOf(o) : 0;
    const showDue = due > 0 && owes(o);
    const sel = acts.selected.has(o.id);
    const card = h("button", { type: "button", class: "order-card" + (sel ? " selected" : ""), "aria-current": String(o.id === state.currentId), "aria-selected": String(sel),
      dataset: { id: o.id }, onclick: (e) => { if (!acts.cardClick(e, o.id, ids)) openOrder(o.id); } },
      sel ? h("span", { class: "oc-check", "aria-hidden": "true" }, "✓") : null,
      h("div", { class: "oc-row" }, h("span", { class: "oc-id mono" }, o.id), h("span", { class: "oc-time" }, fmtAgo(toDate(o.createdAt)))),
      h("div", { class: "oc-name" }, o.customer?.name || "—", o.customer?.wilaya ? h("span", { class: "muted" }, " · " + o.customer.wilaya) : null),
      h("div", { class: "oc-row" }, h("span", { class: "oc-total" }, can.seeMoney() ? money(o.pricing?.total)
        : tr("{0} قطعة", num((o.cart || []).reduce((n, it) => n + (Number(it.qty) || 1), 0))),
        showDue ? h("span", { class: "oc-due", title: tr("باقي على الزبون") }, tr("باقي ") + money(due)) : null),
        h("span", { class: "oc-flags" }, o.assignedTo ? h("span", { class: "oc-who", title: tr("ماسكه") }, "👷 " + nameOf(o.assignedTo)) : null, unread ? h("span", { class: "unread", title: tr("رسائل جديدة") }, unread) : null, badge(o.archived ? "archived" : statusOf(o)))));
    onContext(card, (e) => acts.cardContext(e, o, ids));
    // Shift+ضغطة ما تحدد نص الصفحة
    card.addEventListener("mousedown", (e) => { if (e.shiftKey) e.preventDefault(); });
    return card;
  });
  const more = state.orders.length >= state.pageSize
    ? h("button", { type: "button", class: "load-more", onclick: () => { state.pageSize += 150; listenOrders(); } }, tr("تحميل طلبات أقدم"))
    : null;
  clear(box, cards.length ? cards : h("div", { class: "empty" }, state.orders.length ? tr("ما فيه طلبات بهذا الفلتر") : tr("ما فيه طلبات للحين")), more);
  acts.renderBulkBar(ids);
}

// ───────── فتح طلب ─────────
function openOrder(id) {
  state.currentId = id;
  lastDetailKey = "";
  $("layout").classList.add("has-order");
  document.body.classList.add("has-order");
  $("placeholder").hidden = true;
  $("tabs").hidden = false;
  if (can.chat()) watchChat(id);
  setTab(can.chat() ? state.tab : "detail");
  refreshCurrent();
  refreshList();
}

function closeOrder() {
  state.currentId = null;
  stopChat();
  $("layout").classList.remove("has-order");
  document.body.classList.remove("has-order");
  $("placeholder").hidden = false;
  $("tabs").hidden = true;
  $("detailPane").hidden = true;
  $("chatPane").hidden = true;
  refreshList();
}

function refreshCurrent() {
  if (!state.currentId) return;
  const o = state.byId.get(state.currentId);
  if (!o) {
    if (state.orders.length) { toast(tr("الطلب انحذف أو ما عاد ظاهر")); closeOrder(); }
    return;
  }
  const unread = Number(o.adminUnread) || 0;
  $("chatUnread").hidden = !unread || state.tab === "chat";
  $("chatUnread").textContent = unread;
  // ما نعيد الرسم وأنت تكتب ملاحظة
  const key = JSON.stringify(o) + "|" + state.staff.size + "|" + state.lists.map((l) => l.id + (l.orderIds || []).length).join();
  const typing = document.activeElement?.classList.contains("note-area");
  if (key === lastDetailKey || typing) return;
  lastDetailKey = key;
  renderDetail(o, () => setTab("chat"));
}

function setTab(tab) {
  if (!can.chat()) tab = "detail";
  state.tab = tab;
  $("tabDetail").setAttribute("aria-selected", String(tab === "detail"));
  $("tabChat").setAttribute("aria-selected", String(tab === "chat"));
  $("detailPane").hidden = tab !== "detail";
  $("chatPane").hidden = tab !== "chat";
  if (tab === "chat" && state.currentId) {
    $("chatUnread").hidden = true;
    data.markOrderRead(state.currentId);
    const box = $("msgs"); box.scrollTop = box.scrollHeight;
    if (matchMedia("(min-width: 901px)").matches) $("msgInput").focus();
  }
}

// ───────── التنبيهات ─────────
function notifyNewOrder(o) {
  const title = tr("📦 طلب جديد ") + o.id;
  const sub = (o.customer?.name || "—") + " · " + money(o.pricing?.total);
  toast(title, sub);
  $("notifDot").hidden = false;
  if (state.sound) beep();
  // آيفون (Safari) ما فيه Notification، فلازم نتأكد قبل
  if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
    try { new Notification(tr("A3M — طلب جديد"), { body: sub, tag: o.id }); } catch { /* بعض الجوالات تمنعها */ }
  }
}

let audioCtx = null;
function beep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.frequency.value = 880; gain.gain.value = 0.08;
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + 0.18);
  } catch { /* بدون صوت */ }
}

// ───────── اختصارات الكيبورد (مثل الويندوز) ─────────
function onKeys(e) {
  if (menuOpen() || document.querySelector("dialog[open]")) return;
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  // في أي مكان
  if (ctrl && k === "f" && ["orders", "customers"].includes(state.view)) { e.preventDefault(); $(state.view === "orders" ? "search" : "custSearch").focus(); $(state.view === "orders" ? "search" : "custSearch").select(); return; }
  if (e.key === "?" && !isTyping()) { e.preventDefault(); openShortcuts(); return; }
  if (ctrl && k === "p" && state.view === "orders") { if (acts.printKey()) e.preventDefault(); return; }
  if (isTyping()) { if (e.key === "Escape") document.activeElement.blur(); return; }
  if (!ctrl && !e.altKey && /^[1-9]$/.test(e.key)) {
    const v = [...document.querySelectorAll("#viewNav button")].filter((b) => !b.hidden)[Number(e.key) - 1];
    if (v) { e.preventDefault(); setView(v.dataset.view); }
    return;
  }
  if (state.view === "customers") { customersKey(e); return; }
  if (state.view !== "orders") return;
  const ids = visibleOrders().map((o) => o.id);
  if (e.key === "Escape") { if (acts.isSelecting()) acts.clearSelection(); else if (state.currentId) closeOrder(); return; }
  if (ctrl && k === "a") { e.preventDefault(); acts.selectAll(ids); return; }
  if (ctrl && k === "c") { if (!String(getSelection() || "") && acts.copyKey()) e.preventDefault(); return; }
  if (e.key === "Delete") { e.preventDefault(); acts.deleteKey(e.shiftKey); return; }
  if (e.key === "ArrowDown" || e.key === "ArrowUp" || (!ctrl && (k === "j" || k === "k"))) {
    e.preventDefault();
    const next = acts.moveBy(e.key === "ArrowDown" || k === "j" ? 1 : -1, ids, e.shiftKey);
    if (next) { openOrder(next); document.querySelector(`.order-card[data-id="${next}"]`)?.scrollIntoView({ block: "nearest" }); }
    return;
  }
  if (e.key === "Home" || e.key === "End") { e.preventDefault(); const id = e.key === "Home" ? ids[0] : ids[ids.length - 1]; if (id) { openOrder(id); document.querySelector(`.order-card[data-id="${id}"]`)?.scrollIntoView({ block: "nearest" }); } return; }
  if (!ctrl && !e.altKey && k === "n" && can.createOrder()) { e.preventDefault(); openNewOrder(); return; }
  if (!ctrl && !e.altKey && k === "c" && state.currentId && can.chat()) { e.preventDefault(); setTab(state.tab === "chat" ? "detail" : "chat"); return; }
  if ((e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) && state.currentId) {
    e.preventDefault();
    const card = document.querySelector(`.order-card[data-id="${state.currentId}"]`);
    const o = state.byId.get(state.currentId);
    if (card && o) { const r = card.getBoundingClientRect(); acts.cardContext({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, preventDefault() {} }, o, ids); }
  }
}

// ───────── ربط الأزرار ─────────
function bindUi() {
  let t;
  $("search").addEventListener("input", (e) => {
    clearTimeout(t);
    t = setTimeout(() => { state.search = e.target.value; refreshList(); }, 120);
  });
  document.querySelectorAll("#viewNav button").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
  $("keysBtn").addEventListener("click", openShortcuts);
  $("newOrderBtn").addEventListener("click", () => { if (can.createOrder()) openNewOrder(); });
  $("assigneeFilter").addEventListener("change", (e) => { state.assignee = e.target.value; refreshList(); });
  $("tabDetail").addEventListener("click", () => setTab("detail"));
  $("tabChat").addEventListener("click", () => setTab("chat"));
  $("backBtn").addEventListener("click", closeOrder);

  try { state.sound = localStorage.getItem("a3m_admin_sound") === "1"; } catch { /* */ }
  $("soundBtn").setAttribute("aria-pressed", String(state.sound));
  $("soundBtn").textContent = state.sound ? "🔊" : "🔈";
  $("soundBtn").addEventListener("click", () => {
    state.sound = !state.sound;
    try { localStorage.setItem("a3m_admin_sound", state.sound ? "1" : "0"); } catch { /* */ }
    $("soundBtn").setAttribute("aria-pressed", String(state.sound));
    $("soundBtn").textContent = state.sound ? "🔊" : "🔈";
    if (state.sound) beep();
  });

  $("notifBtn").addEventListener("click", async () => {
    $("notifDot").hidden = true;
    if (!("Notification" in window)) { toast(tr("المتصفح هذا ما يدعم الإشعارات"), tr("فعّل الصوت 🔈 بداله")); return; }
    if (Notification.permission === "granted") { toast(tr("الإشعارات مفعّلة ✅")); return; }
    const p = await Notification.requestPermission();
    toast(p === "granted" ? tr("✅ بيوصلك إشعار مع كل طلب جديد") : tr("ما انسمح بالإشعارات"), p === "granted" ? "" : tr("تقدر تفعّلها من إعدادات المتصفح"));
  });

  acts.initSelection(() => refreshList());
  document.addEventListener("keydown", onKeys);

  // عشان "قبل 5 د" تبقى صحيحة
  setInterval(() => { if (!document.hidden) refreshList(); }, 60000);
}
