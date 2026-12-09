// ============================================================
// الزبائن: كل زبون (حسب رقم الهاتف) مع إجمالي طلباته،
// والأقسام اللي يطلب منها، والمهام، والملاحظات.
// المهام والملاحظات في Firestore: adminCustomers/{مفتاح الزبون}
// ============================================================
import {
  h, $, clear, toDate, fmtDateTime, fmtAgo, money, num, statusOf, badge, waNumber,
  buildCustomers, CATEGORY_LIST, toast, errMsg, confirmBox, uid, copy, dueOf,
} from "./util.js";
import { renderGroupPane } from "./groups.js";
import { openMenu, onContext } from "./ctxmenu.js";
import { promptBox } from "./util.js";
import { printStatement, printStatements } from "./print.js";
import { state } from "./state.js";
import * as data from "./data.js";
import { renderPartial } from "./partial.js";
import { tr, LOCALE } from "./i18n.js";

const LOCAL_KEY = "a3m_customer_meta";
const SORTS = [
  { id: "spent",  label: tr("الأكثر دفعاً"), fn: (a, b) => b.spent - a.spent || b.orders.length - a.orders.length },
  { id: "recent", label: tr("الأحدث"),      fn: (a, b) => (b.last?.getTime() || 0) - (a.last?.getTime() || 0) },
  { id: "count",  label: tr("الأكثر طلبات"), fn: (a, b) => b.orders.length - a.orders.length },
  { id: "due",    label: tr("💰 عليهم باقي"), fn: (a, b) => b.due - a.due || b.paid - a.paid },
  { id: "tasks",  label: tr("عندهم مهام"),  fn: (a, b) => openTasks(b.key) - openTasks(a.key) },
];
let sort = "spent";
let groupFilter = "";
let search = "";
let currentKey = null;
let currentGroup = null;   // لو مفتوح ملف مجموعة بدل زبون
const picked = new Set();  // الزبائن المحددين (Ctrl / Shift)
let pickAnchor = null;
let visibleKeys = [];
let customers = [];
let inited = false;

const meta = (key) => state.customerMeta.get(key) || {};

/** كل المجموعات المستخدمة (شركات، مدارس، VIP…) */
export function allGroups() {
  const s = new Set();
  for (const m of state.customerMeta.values()) (m.groups || []).forEach((g) => s.add(g));
  return [...s].sort((a, b) => a.localeCompare(b, "ar"));
}
const openTasks = (key) => (meta(key).tasks || []).filter((t) => !t.done).length;

export function initCustomers() {
  if (inited) return;
  inited = true;
  data.watchCustomerMeta((m) => {
    state.metaLocal = false;
    state.customerMeta = m;
    state.onOrders.forEach((fn) => fn()); // الزبائن والمحاسبة والخريطة تتحدث (كل وحدة لو كانت ظاهرة)
  }, (err) => {
    console.warn("adminCustomers:", err.code);
    state.metaLocal = true;
    try { state.customerMeta = new Map(Object.entries(JSON.parse(localStorage.getItem(LOCAL_KEY) || "{}"))); } catch { /* */ }
    refresh();
  });
  let t;
  $("custSearch").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { search = e.target.value.trim().toLowerCase(); renderList(); }, 120); });
  $("custBack").addEventListener("click", closeCustomer);
  state.onOrders.push(() => { if (state.view === "customers") refresh(); });
  state.openGroup = (g) => { state.setView("customers"); openGroup(g); };
  state.openCustomer = (k) => { state.setView("customers"); openCustomer(k); };
}

/** يفتح ملف زبون من أي مكان (من الخريطة مثلاً) */
export function openCustomer(key) {
  currentKey = key;
  currentGroup = null;
  $("custLayout").classList.add("has-order");
  document.body.classList.add("has-order");
  $("custPlaceholder").hidden = true;
  $("custTabs").hidden = false;
  $("custPane").hidden = false;
  refresh();
}

/** يفتح ملف مجموعة (أفرادها، كم دفعوا وكم باقي، وملفاتها) */
export function openGroup(name) {
  currentGroup = name;
  currentKey = null;
  groupFilter = name;
  $("custLayout").classList.add("has-order");
  document.body.classList.add("has-order");
  $("custPlaceholder").hidden = true;
  $("custTabs").hidden = false;
  $("custPane").hidden = false;
  refresh();
}

function closeCustomer() {
  currentKey = null;
  currentGroup = null;
  $("custLayout").classList.remove("has-order");
  document.body.classList.remove("has-order");
  $("custPlaceholder").hidden = false;
  $("custTabs").hidden = true;
  $("custPane").hidden = true;
  renderList();
}

export function refresh() {
  if (state.view !== "customers") return;
  customers = buildCustomers(state.orders);
  renderPartial($("custPartial"));
  renderList();
  if (currentKey) renderProfile();
  else if (currentGroup) renderGroup();
}

function renderGroup() {
  const members = customers.filter((c) => (meta(c.key).groups || []).includes(currentGroup));
  renderGroupPane($("custPane"), currentGroup, members, { openCustomer, onGone: closeCustomer });
}

function renderList() {
  clear($("custSort"), SORTS.map((s) => h("button", { type: "button", class: "chip", "aria-pressed": String(sort === s.id),
    onclick: () => { sort = s.id; renderList(); } }, s.label)), groupSelect(), h("span", { class: "muted" }, tr(" {0} زبون", num(customers.length))));
  const digits = search.replace(/\D/g, "");
  const groupBtn = groupFilter ? h("button", { type: "button", class: "btn sec small group-open", "aria-current": String(currentGroup === groupFilter),
    onclick: () => openGroup(groupFilter) }, tr("📁 ملف مجموعة ") + groupFilter) : null;
  const list = customers.filter((c) => !groupFilter || (meta(c.key).groups || []).includes(groupFilter))
    .filter((c) => !search
      || [c.name, c.wilaya].join(" ").toLowerCase().includes(search)
      || (digits.length >= 3 && String(c.phone).replace(/\D/g, "").includes(digits)))
    .sort(SORTS.find((s) => s.id === sort).fn);
  const shown = list.slice(0, 300);
  visibleKeys = shown.map((c) => c.key);
  for (const k of [...picked]) if (!visibleKeys.includes(k)) picked.delete(k);
  clear($("custList"), groupBtn, pickedBar(), list.length ? shown.map((c) => {
    const tasks = openTasks(c.key);
    const sel = picked.has(c.key);
    const card = h("button", { type: "button", class: "order-card" + (sel ? " selected" : ""), "aria-current": String(c.key === currentKey), "aria-selected": String(sel),
      onclick: (e) => { if (!pickClick(e, c.key)) openCustomer(c.key); } },
      sel ? h("span", { class: "oc-check", "aria-hidden": "true" }, "✓") : null,
      h("div", { class: "oc-row" }, h("span", { class: "oc-name" }, c.name || "—"), h("span", { class: "oc-time" }, fmtAgo(c.last))),
      h("div", { class: "oc-row" },
        h("span", { class: "muted" }, tr("{0} طلب", num(c.orders.length)), c.wilaya ? " · " + c.wilaya : ""),
        h("span", { class: "oc-flags" }, tasks ? h("span", { class: "unread", title: tr("مهام مفتوحة") }, "✓ " + tasks) : null,
          c.due > 0 ? h("span", { class: "oc-due" }, tr("باقي ") + money(c.due)) : null,
          h("span", { class: "oc-total" }, money(c.paid)))));
    onContext(card, (e) => customerMenu(e, c));
    card.addEventListener("mousedown", (e) => { if (e.shiftKey) e.preventDefault(); });
    return card;
  }) : h("div", { class: "empty" }, customers.length ? tr("ما فيه نتائج") : tr("ما فيه زبائن للحين")));
}

// ───── التحديد والكليك يمين في الزبائن ─────
function pickRange(to, add) {
  const from = pickAnchor && visibleKeys.includes(pickAnchor) ? pickAnchor : currentKey && visibleKeys.includes(currentKey) ? currentKey : to;
  const a = visibleKeys.indexOf(from), b = visibleKeys.indexOf(to);
  if (!add) picked.clear();
  for (let i = Math.min(a, b); i <= Math.max(a, b); i++) picked.add(visibleKeys[i]);
}
function pickClick(e, key) {
  const ctrl = e.ctrlKey || e.metaKey;
  if (e.shiftKey) { pickRange(key, ctrl); renderList(); return true; }
  if (ctrl || (matchMedia("(hover: none)").matches && picked.size)) {
    if (!picked.size && currentKey && currentKey !== key && visibleKeys.includes(currentKey)) picked.add(currentKey);
    if (picked.has(key)) picked.delete(key); else picked.add(key);
    pickAnchor = key; renderList(); return true;
  }
  pickAnchor = key;
  if (picked.size) picked.clear();
  return false;
}
function pickedBar() {
  if (!picked.size) return null;
  const btn = h("button", { type: "button", class: "btn blue small" }, tr("⋯ أوامر"));
  btn.addEventListener("click", () => openMenu(btn, bulkCustomerItems()));
  return h("div", { class: "bulk-bar in-list" }, h("b", {}, tr("☑️ {0} محدد", num(picked.size))), h("span", { class: "spacer" }), btn,
    h("button", { type: "button", class: "icon-btn", title: tr("إلغاء التحديد (Esc)"), onclick: () => { picked.clear(); renderList(); } }, "✕"));
}
const pickedCustomers = () => [...picked].map((k) => customers.find((c) => c.key === k)).filter(Boolean);

function customerMenu(e, c) {
  if (e.ctrlKey || e.metaKey || e.shiftKey) { pickRange(c.key, true); renderList(); }
  else if (picked.size && !picked.has(c.key)) { picked.clear(); renderList(); }
  if (picked.size > 1 && picked.has(c.key)) { openMenu(e, bulkCustomerItems()); return; }
  const wa = waNumber(c.phone);
  const groups = meta(c.key).groups || [];
  const others = allGroups().filter((g) => !groups.includes(g));
  openMenu(e, [
    { title: c.name || "—" },
    { icon: "👤", label: tr("فتح الملف"), kbd: "Enter", onClick: () => openCustomer(c.key) },
    wa ? { icon: "🟢", label: "WhatsApp", onClick: () => window.open(`https://wa.me/${wa}`, "_blank", "noopener") } : null,
    c.phone ? { icon: "📋", label: tr("نسخ الهاتف"), onClick: () => copy(c.phone) } : null,
    { icon: "🖨️", label: tr("اطبع كشف الحساب"), onClick: () => printStatement(c) },
    "-",
    { icon: "👥", label: tr("أضف لمجموعة"), sub: [...others.map((g) => ({ icon: "👥", label: g, onClick: () => addGroupTo([c], g) })), others.length ? "-" : null,
      { icon: "+", label: tr("مجموعة جديدة…"), onClick: () => askGroup([c]) }] },
    groups.length ? { icon: "📁", label: tr("ملف المجموعة"), sub: groups.map((g) => ({ icon: "📁", label: g, onClick: () => openGroup(g) })) } : null,
    groups.length ? { icon: "➖", label: tr("شيله من مجموعة"), sub: groups.map((g) => ({ icon: "✕", label: g, onClick: () => removeGroupFrom([c], g) })) } : null,
    "-",
    { icon: "☑️", label: picked.has(c.key) ? tr("شيل التحديد") : tr("حدّد"), kbd: "Ctrl+Click", onClick: () => { if (picked.has(c.key)) picked.delete(c.key); else picked.add(c.key); pickAnchor = c.key; renderList(); } },
    { icon: "☑️", label: tr("حدّد الكل"), kbd: "Ctrl+A", onClick: () => { visibleKeys.forEach((k) => picked.add(k)); renderList(); } },
  ]);
}

function bulkCustomerItems() {
  const list = pickedCustomers();
  const inGroups = [...new Set(list.flatMap((c) => meta(c.key).groups || []))];
  return [
    { title: tr("☑️ {0} زبون محدد", num(list.length)) },
    { icon: "👥", label: tr("أضفهم لمجموعة"), sub: [...allGroups().map((g) => ({ icon: "👥", label: g, onClick: () => addGroupTo(list, g) })), allGroups().length ? "-" : null,
      { icon: "+", label: tr("مجموعة جديدة…"), onClick: () => askGroup(list) }] },
    inGroups.length ? { icon: "➖", label: tr("شيلهم من مجموعة"), sub: inGroups.map((g) => ({ icon: "✕", label: g, onClick: () => removeGroupFrom(list, g) })) } : null,
    "-",
    { icon: "🖨️", label: tr("اطبع كشوف الحساب ({0})", num(list.length)), onClick: () => printStatements(list) },
    { icon: "📋", label: tr("نسخ الهواتف"), onClick: () => copy(list.map((c) => c.phone).filter(Boolean).join("\n")) },
    { icon: "🧮", label: tr("دفعوا {0} · باقي {1}", money(list.reduce((s, c) => s + c.paid, 0)), money(list.reduce((s, c) => s + c.due, 0))), disabled: true },
    "-",
    { icon: "✕", label: tr("إلغاء التحديد"), kbd: "Esc", onClick: () => { picked.clear(); renderList(); } },
  ];
}

async function askGroup(list) {
  const g = await promptBox(tr("مجموعة جديدة"), list.length > 1 ? tr("بتنضاف لـ {0} زبون", num(list.length)) : tr("بتنضاف لـ {0}", list[0].name || tr("الزبون")),
    { placeholder: tr("مثلاً: مدرسة النور، شركة سونلغاز"), options: allGroups() });
  if (g) addGroupTo(list, g.replace(/\s+/g, " ").slice(0, 30));
}
async function addGroupTo(list, g) {
  let n = 0;
  for (const c of list) { const gs = meta(c.key).groups || []; if (!gs.includes(g) && await save(c, { groups: [...gs, g] }, true)) n++; }
  refreshAfterBulk();
  toast(tr("👥 {0} انضافوا لـ {1}", num(n), g));
}
async function removeGroupFrom(list, g) {
  let n = 0;
  for (const c of list) { const gs = meta(c.key).groups || []; if (gs.includes(g) && await save(c, { groups: gs.filter((x) => x !== g) }, true)) n++; }
  refreshAfterBulk();
  toast(tr("➖ {0} انشالوا من {1}", num(n), g));
}
function refreshAfterBulk() { renderList(); if (currentKey) renderProfile(); else if (currentGroup) renderGroup(); }

/** اختصارات قسم الزبائن (من app.js) */
export function customersKey(e) {
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && e.key.toLowerCase() === "a") { e.preventDefault(); visibleKeys.forEach((k) => picked.add(k)); renderList(); return true; }
  if (e.key === "Escape") { if (picked.size) { picked.clear(); renderList(); } else if (currentKey || currentGroup) closeCustomer(); return true; }
  return false;
}

function groupSelect() {
  const groups = allGroups();
  if (!groups.length) { groupFilter = ""; return null; }
  const el = h("select", { class: "select small", "aria-label": tr("المجموعة") }, h("option", { value: "" }, tr("كل المجموعات")),
    groups.map((g) => h("option", { value: g, selected: g === groupFilter }, "👥 " + g)));
  el.addEventListener("change", () => { groupFilter = el.value; if (groupFilter) openGroup(groupFilter); else renderList(); });
  return el;
}

function renderProfile() {
  const c = customers.find((x) => x.key === currentKey);
  const pane = $("custPane");
  if (!c) { clear(pane, h("div", { class: "empty" }, tr("الزبون هذا ما عاد عنده طلبات ظاهرة."))); return; }
  const m = meta(c.key);
  const wa = waNumber(c.phone);
  const stat = (label, value) => h("div", { class: "stat" }, h("div", { class: "stat-num" }, value), h("div", { class: "stat-lbl" }, label));

  const cats = [...c.categories.entries()].sort((a, b) => b[1] - a[1])
    .map(([id, qty]) => h("span", { class: "tag" }, (CATEGORY_LIST.find((x) => x.id === id)?.label || id) + " × " + num(qty)));

  // ─ المجموعات (مثلاً: شركات، مدارس، VIP)
  const groups = m.groups || [];
  const gInput = h("input", { class: "input", placeholder: tr("أضف مجموعة: شركات، مدارس، VIP…"), maxlength: "30", list: "groupOptions" });
  const addGroup = async () => {
    const g = gInput.value.trim().replace(/\s+/g, " ");
    if (!g) { gInput.focus(); return; }
    if (groups.includes(g)) { gInput.value = ""; return; }
    if (await save(c, { groups: [...groups, g] })) gInput.value = "";
  };
  gInput.addEventListener("keydown", (e) => { if (e.key === "Enter") addGroup(); });
  const groupsCard = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("👥 المجموعات")),
    groups.length ? h("div", { class: "tags", style: "margin-bottom:.6rem" }, groups.map((g) => h("span", { class: "tag group" },
      h("button", { type: "button", class: "tag-link", title: tr("افتح ملف المجموعة"), onclick: () => openGroup(g) }, "📁 " + g),
      h("button", { type: "button", class: "list-x", "aria-label": tr("شيل المجموعة ") + g, onclick: () => save(c, { groups: groups.filter((x) => x !== g) }) }, "✕")))) : null,
    h("div", { class: "inline-form" }, gInput, h("button", { type: "button", class: "btn blue", onclick: addGroup }, tr("إضافة"))),
    h("datalist", { id: "groupOptions" }, allGroups().filter((g) => !groups.includes(g)).map((g) => h("option", { value: g }))));

  // ─ المهام
  const taskInput = h("input", { class: "input", placeholder: tr("مهمة جديدة، مثلاً: اتصل فيه يأكد المقاس"), maxlength: "200" });
  const taskDue = h("input", { class: "input date", type: "date", "aria-label": tr("تاريخ الاستحقاق") });
  const addTask = async () => {
    const text = taskInput.value.trim();
    if (!text) { taskInput.focus(); return; }
    const tasks = [...(m.tasks || []), { id: uid(), text, due: taskDue.value || "", done: false, at: new Date().toISOString(), by: data.currentEmail() }];
    if (await save(c, { tasks })) { taskInput.value = ""; taskDue.value = ""; }
  };
  taskInput.addEventListener("keydown", (e) => { if (e.key === "Enter") addTask(); });
  const today = new Date().toISOString().slice(0, 10);
  const tasks = (m.tasks || []).slice().sort((a, b) => Number(a.done) - Number(b.done) || String(a.due || "9").localeCompare(String(b.due || "9")));
  const taskCard = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("✅ المهام ({0} مفتوحة)", openTasks(c.key))),
    h("div", { class: "inline-form" }, taskInput, taskDue, h("button", { type: "button", class: "btn blue", onclick: addTask }, tr("إضافة"))),
    tasks.length ? h("ul", { class: "checklist" }, tasks.map((t) => {
      const box = h("input", { type: "checkbox", checked: t.done, "aria-label": tr("تم") });
      box.addEventListener("change", () => save(c, { tasks: (m.tasks || []).map((x) => x.id === t.id ? { ...x, done: box.checked, doneAt: box.checked ? new Date().toISOString() : "" } : x) }));
      const late = !t.done && t.due && t.due < today;
      return h("li", { class: t.done ? "done" : "" }, h("label", {}, box, h("span", {}, t.text)),
        t.due ? h("span", { class: "due" + (late ? " late" : "") }, (late ? "⚠️ " : "📅 ") + t.due) : null,
        h("button", { type: "button", class: "list-x", "aria-label": tr("حذف المهمة"), onclick: () => save(c, { tasks: (m.tasks || []).filter((x) => x.id !== t.id) }) }, "✕"));
    })) : h("div", { class: "muted" }, tr("ما فيه مهام.")));

  // ─ الملاحظات
  const noteInput = h("textarea", { class: "input note-area", placeholder: tr("ملاحظة عن الزبون: ذوقه، مقاساته، تنبيهات…"), maxlength: "1500" });
  const addNote = async () => {
    const text = noteInput.value.trim();
    if (!text) { noteInput.focus(); return; }
    const notes = [{ id: uid(), text, at: new Date().toISOString(), by: data.currentEmail() }, ...(m.notes || [])];
    if (await save(c, { notes })) noteInput.value = "";
  };
  const notesCard = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("📝 الملاحظات")),
    noteInput, h("div", { class: "actions" }, h("button", { type: "button", class: "btn blue", onclick: addNote }, tr("حفظ الملاحظة"))),
    (m.notes || []).length ? h("ul", { class: "notes" }, (m.notes || []).map((n) => h("li", {},
      h("div", { class: "note-text" }, n.text),
      h("div", { class: "meta" }, fmtDateTime(new Date(n.at)), n.by ? " · " + n.by.split("@")[0] : "",
        h("button", { type: "button", class: "list-x", "aria-label": tr("حذف الملاحظة"), onclick: async () => {
          if (await confirmBox(tr("حذف الملاحظة"), tr("تحذف هذي الملاحظة؟"), tr("احذف"))) save(c, { notes: (m.notes || []).filter((x) => x.id !== n.id) });
        } }, "✕"))))) : null);

  // ─ الطلبات
  const orders = c.orders.slice().sort((a, b) => (toDate(b.createdAt)?.getTime() || 0) - (toDate(a.createdAt)?.getTime() || 0));
  const ordersCard = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("📦 الطلبات ({0})", num(orders.length))),
    h("div", { class: "table-wrap" }, h("table", { class: "items" },
      h("thead", {}, h("tr", {}, h("th", {}, tr("الطلب")), h("th", {}, tr("التاريخ")), h("th", {}, tr("الحالة")), h("th", { class: "num" }, tr("الإجمالي")), h("th", { class: "num" }, tr("باقي")))),
      h("tbody", {}, orders.map((o) => h("tr", { class: "clickable", onclick: () => state.openOrder(o.id) },
        h("td", { class: "mono" }, o.id), h("td", {}, fmtDateTime(toDate(o.createdAt))),
        h("td", {}, badge(statusOf(o))), h("td", { class: "num" }, money(o.pricing?.total)),
        h("td", { class: "num" + (dueOf(o) > 0 ? " due" : "") }, dueOf(o) > 0 ? money(dueOf(o)) : "—")))))));

  clear(pane,
    h("div", { class: "detail-hd" },
      h("div", {}, h("div", { class: "detail-id" }, c.name || "—"),
        h("div", { class: "detail-time" }, [c.phone && h("span", { class: "mono" }, c.phone), c.wilaya].filter(Boolean).flatMap((x, i) => i ? [" · ", x] : [x]))),
      h("div", { class: "actions" },
        wa ? h("a", { class: "btn wa", href: `https://wa.me/${wa}`, target: "_blank", rel: "noopener" }, "💬 WhatsApp") : null,
        c.phone ? h("button", { type: "button", class: "btn sec", onclick: (e) => copy(c.phone, e.currentTarget) }, tr("📋 نسخ الهاتف")) : null,
        h("button", { type: "button", class: "btn sec", onclick: () => printStatement(c) }, tr("🖨️ اطبع كشف الحساب")))),
    state.metaLocal ? h("div", { class: "alert grey" }, tr("المهام والملاحظات محفوظة في هذا المتصفح بس لحد ما تنشر القواعد الجديدة.")) : null,
    h("section", { class: "stats mini" },
      stat(tr("دفع"), money(c.paid)), stat(tr("باقي عليه"), c.due > 0 ? money(c.due) : tr("✅ خالص")),
      stat(tr("قيد التنفيذ"), money(c.pipeline)),
      stat(tr("الطلبات"), num(c.orders.length)), stat(tr("ملغي/مرتجع"), money(c.lost)),
      stat(tr("زبون من"), c.first ? c.first.toLocaleDateString(LOCALE, { month: "short", year: "numeric" }) : "—")),
    h("div", { class: "grid2" },
      groupsCard,
      h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("🏷️ يطلب من")), cats.length ? h("div", { class: "tags" }, cats) : h("div", { class: "muted" }, "—"))),
    h("div", { class: "grid2" }, taskCard, notesCard),
    ordersCard);
}

async function save(c, patch, quiet = false) {
  const next = { ...meta(c.key), ...patch, name: c.name, phone: c.phone };
  state.customerMeta.set(c.key, next);
  if (!quiet) { renderProfile(); renderList(); }
  if (state.metaLocal) {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(Object.fromEntries(state.customerMeta))); } catch { /* */ }
    return true;
  }
  try { await data.saveCustomerMeta(c.key, { ...patch, name: c.name || "", phone: c.phone || "" }); return true; }
  catch (e) { toast(tr("ما انحفظ"), errMsg(e), true); return false; }
}
