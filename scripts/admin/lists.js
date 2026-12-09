// ============================================================
// القوائم الملونة لتجميع الطلبات (مثلاً: "طلبات الجمعة")
// صارت في Firestore (adminLists) بدل localStorage، فتظهر على كل أجهزتك.
// لو قواعد adminLists ما انتشرت بعد، تشتغل محلياً مؤقتاً.
// ============================================================
import { h, $, clear, toast, errMsg, confirmBox } from "./util.js";
import { state } from "./state.js";
import * as data from "./data.js";
import { tr } from "./i18n.js";

const COLORS = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316", "#64748b"];
const LOCAL_KEY = "a3m_lists";
const MIGRATED_KEY = "a3m_lists_migrated";
let pickedColor = COLORS[0];
let onChange = () => {};

function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]").filter((l) => l && l.name); }
  catch { return []; }
}
function writeLocal() {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(state.lists)); } catch { /* مساحة ممتلئة */ }
}

export function initLists(changed) {
  onChange = changed;
  data.watchLists(async (lists) => {
    state.listsLocal = false;
    state.lists = lists;
    await migrateOldLists(lists);
    render(); onChange();
  }, (err) => {
    console.warn("adminLists:", err.code);
    state.listsLocal = true;
    state.lists = readLocal();
    render(); onChange();
  });

  $("newListBtn").addEventListener("click", openCreate);
  $("listCancel").addEventListener("click", () => $("listDlg").close());
  $("listSave").addEventListener("click", saveNew);
  $("listName").addEventListener("keydown", (e) => { if (e.key === "Enter") saveNew(); });
  $("pickListClose").addEventListener("click", () => $("pickListDlg").close());
}

// القوائم القديمة اللي كانت في المتصفح تنتقل لـ Firestore مرة وحدة
let migrating = false;
async function migrateOldLists(remote) {
  if (migrating) return;
  let done = false;
  try { done = localStorage.getItem(MIGRATED_KEY) === "1"; } catch { return; }
  const old = readLocal();
  if (done || !old.length) return;
  migrating = true;
  try {
    const names = new Set(remote.map((l) => l.name));
    for (const l of old) if (!names.has(l.name)) await data.createList(l.name, l.color || COLORS[0], l.orderIds || []);
    localStorage.setItem(MIGRATED_KEY, "1");
    toast(tr("📁 نقلت قوائمك القديمة"), tr("صارت محفوظة على حسابك وتظهر على كل أجهزتك"));
  } catch (e) { console.warn("migrate lists", e); }
  migrating = false;
}

export function render() {
  const el = $("listChips");
  if (!state.lists.length) { clear(el, h("span", { class: "muted" }, tr("ما فيه قوائم"))); return; }
  clear(el, state.lists.map((l) => {
    const active = state.listFilter === l.id;
    const toggleView = () => { state.listFilter = active ? null : l.id; render(); onChange(); };
    return h("span", { class: "list-chip", "aria-pressed": String(active) },
      h("button", { type: "button", class: "list-x", title: tr("عرض طلبات القائمة"), onclick: toggleView },
        h("span", { class: "list-dot", style: `background:${safeColor(l.color)}` }), " ", l.name, " ",
        h("span", { class: "list-count" }, (l.orderIds || []).length)),
      h("button", { type: "button", class: "list-x", "aria-label": tr("حذف القائمة ") + l.name, onclick: () => remove(l) }, "✕"));
  }));
}

const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : COLORS[0]);

function openCreate() {
  $("listName").value = "";
  pickedColor = COLORS[0];
  renderColors();
  $("listDlg").showModal();
  $("listName").focus();
}

function renderColors() {
  clear($("listColors"), COLORS.map((c) => h("button", {
    type: "button", class: "color", style: `background:${c}`, "aria-label": c,
    "aria-pressed": String(c === pickedColor), onclick: () => { pickedColor = c; renderColors(); },
  })));
}

async function saveNew() {
  const name = $("listName").value.trim().slice(0, 30);
  if (!name) { $("listName").focus(); return; }
  $("listDlg").close();
  if (state.listsLocal) {
    state.lists.push({ id: "l" + Date.now(), name, color: pickedColor, orderIds: [] });
    writeLocal(); render(); return;
  }
  try { await data.createList(name, pickedColor); } catch (e) { toast(tr("ما انحفظت القائمة"), errMsg(e), true); }
}

async function remove(l) {
  if (!(await confirmBox(tr("حذف القائمة"), tr("تحذف قائمة \"{0}\"؟ الطلبات نفسها ما تنحذف.", l.name), tr("احذف")))) return;
  if (state.listFilter === l.id) state.listFilter = null;
  if (state.listsLocal) { state.lists = state.lists.filter((x) => x.id !== l.id); writeLocal(); render(); onChange(); return; }
  try { await data.deleteList(l.id); } catch (e) { toast(tr("ما انحذفت"), errMsg(e), true); }
}

export function listsOf(orderId) {
  return state.lists.filter((l) => (l.orderIds || []).includes(orderId));
}

export function openPicker(orderId) {
  const renderItems = () => clear($("pickListItems"),
    state.lists.length
      ? state.lists.map((l) => {
          const inIt = (l.orderIds || []).includes(orderId);
          return h("button", { type: "button", class: "pick", "aria-pressed": String(inIt), onclick: () => toggle(l, orderId, !inIt).then(renderItems) },
            h("span", { class: "list-dot", style: `background:${safeColor(l.color)}` }), h("span", {}, l.name), inIt ? " ✓" : "");
        })
      : h("div", { class: "muted" }, tr("ما عندك قوائم. سوّ وحدة من \"+ جديدة\" في القائمة الجانبية.")));
  renderItems();
  $("pickListDlg").showModal();
}

async function toggle(list, orderId, add) {
  if (state.listsLocal) {
    list.orderIds = add ? [...new Set([...(list.orderIds || []), orderId])] : (list.orderIds || []).filter((x) => x !== orderId);
    writeLocal(); render(); onChange(); return;
  }
  // تحديث فوري في الشاشة، والـ snapshot يأكده
  list.orderIds = add ? [...new Set([...(list.orderIds || []), orderId])] : (list.orderIds || []).filter((x) => x !== orderId);
  try { await data.toggleInList(list.id, orderId, add); } catch (e) { toast(tr("ما انحفظ"), errMsg(e), true); }
}

/** يضيف طلبات كثيرة لقائمة (من التحديد) */
export async function addManyToList(list, ids) {
  list.orderIds = [...new Set([...(list.orderIds || []), ...ids])];
  if (state.listsLocal) { writeLocal(); render(); onChange(); return; }
  try { await data.addManyToList(list.id, ids); render(); onChange(); } catch (e) { toast(tr("ما انحفظ"), errMsg(e), true); }
}
/** قائمة جديدة فيها هذي الطلبات */
export async function newListWith(name, ids) {
  const color = COLORS[state.lists.length % COLORS.length];
  if (state.listsLocal) {
    state.lists.push({ id: "local_" + Date.now(), name, color, orderIds: ids });
    writeLocal(); render(); onChange(); return;
  }
  try { await data.createList(name, color, ids); } catch (e) { toast(tr("ما انحفظت"), errMsg(e), true); }
}
export const safeListColor = (c) => safeColor(c);
