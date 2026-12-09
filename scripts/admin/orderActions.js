// ============================================================
// أوامر الطلبات: قائمة الكليك يمين، التحديد المتعدد (Ctrl / Shift / Ctrl+A)
// والأوامر الجماعية (الحالة، التعيين، القوائم، الطباعة، الأرشفة).
// ============================================================
import { h, $, clear, STATUSES, statusOf, statusIcon, statusLabel, money, num, toast, errMsg, confirmBox, promptBox, copy, waNumber, dueOf, customerKey } from "./util.js";
import { state } from "./state.js";
import * as data from "./data.js";
import { can, roleInfo } from "./roles.js";
import { nameOf, activePeople } from "./people.js";
import { openMenu } from "./ctxmenu.js";
import { changeStatus, archive, removeForever, assign } from "./detail.js";
import { openPicker, addManyToList, newListWith } from "./lists.js";
import { printOrders } from "./print.js";
import { tr } from "./i18n.js";

export const selected = new Set();   // أرقام الطلبات المحددة
let anchor = null;                    // آخر طلب ضغطته (بداية Shift)
let onChange = () => {};
export function initSelection(changed) { onChange = changed; }

const touchMode = () => matchMedia("(hover: none)").matches;
export const isSelecting = () => selected.size > 0;

export function clearSelection() { if (!selected.size) return; selected.clear(); onChange(); }
export function selectAll(ids) { ids.forEach((id) => selected.add(id)); onChange(); }
function setRange(ids, from, to, add = false) {
  const a = ids.indexOf(from), b = ids.indexOf(to);
  if (a < 0 || b < 0) { selected.add(to); return; }
  if (!add) selected.clear();
  for (let i = Math.min(a, b); i <= Math.max(a, b); i++) selected.add(ids[i]);
}

/**
 * ضغطة على كرت طلب. ترجّع true لو كانت تحديد (فما نفتح الطلب).
 * Ctrl+ضغطة: يضيف/يشيل.  Shift+ضغطة: يحدد كل اللي بينهم.  ضغطة عادية: يلغي التحديد ويفتح.
 */
export function cardClick(e, id, ids) {
  const ctrl = e.ctrlKey || e.metaKey;
  if (e.shiftKey) {
    const from = anchor && ids.includes(anchor) ? anchor : state.currentId && ids.includes(state.currentId) ? state.currentId : id;
    setRange(ids, from, id, ctrl);
    onChange(); return true;
  }
  if (ctrl || (touchMode() && selected.size)) {
    if (!selected.size && state.currentId && ids.includes(state.currentId) && state.currentId !== id && !touchMode()) selected.add(state.currentId);
    if (selected.has(id)) selected.delete(id); else selected.add(id);
    anchor = id;
    onChange(); return true;
  }
  anchor = id;
  if (selected.size) { selected.clear(); onChange(); }
  return false;
}

/** كليك يمين على كرت. Ctrl+كليك يمين = تحديد كل اللي بين آخر طلب وهذا */
export function cardContext(e, o, ids) {
  if (e.ctrlKey || e.metaKey || e.shiftKey) {
    const from = anchor && ids.includes(anchor) ? anchor : state.currentId && ids.includes(state.currentId) ? state.currentId : o.id;
    setRange(ids, from, o.id, true);
    onChange();
  } else if (selected.size && !selected.has(o.id)) { selected.clear(); onChange(); }
  if (selected.size > 1 && selected.has(o.id)) openMenu(e, bulkItems([...selected], ids));
  else openMenu(e, orderItems(o, ids));
}

/** يحرّك الطلب المفتوح بالأسهم (Shift = يوسّع التحديد) */
export function moveBy(step, ids, shift) {
  if (!ids.length) return null;
  const cur = state.currentId && ids.includes(state.currentId) ? state.currentId : anchor && ids.includes(anchor) ? anchor : null;
  const i = cur ? ids.indexOf(cur) : -1;
  const next = ids[Math.max(0, Math.min(ids.length - 1, i < 0 ? 0 : i + step))];
  if (shift) {
    if (!selected.size && cur) selected.add(cur);
    selected.add(next);
    if (!anchor) anchor = cur || next;
    onChange();
  } else anchor = next;
  return next;
}

// ───── قائمة طلب واحد ─────
export function orderItems(o, ids = []) {
  const status = statusOf(o);
  const c = o.customer || {};
  const wa = waNumber(c.phone);
  const me = data.currentEmail().toLowerCase();
  const allowed = o.archived ? [] : can.statuses(STATUSES, status).filter((s) => s.id !== status);
  const due = can.seeMoney() ? dueOf(o) : 0;
  const groups = can.seeContact() ? (state.customerMeta.get(customerKey(o))?.groups || []) : [];
  return [
    { title: o.id + " · " + (c.name || "—") },
    { icon: "📂", label: tr("فتح"), kbd: "Enter", onClick: () => state.openOrder(o.id) },
    can.chat() ? { icon: "💬", label: tr("المحادثة مع الزبون"), onClick: () => { state.openOrder(o.id); state.setTab?.("chat"); } } : null,
    "-",
    allowed.length ? { icon: "🔄", label: tr("غيّر الحالة"), sub: allowed.map((s) => ({ icon: s.icon, label: s.label, onClick: () => changeStatus(o, s.id) })) } : null,
    !o.archived && String(o.assignedTo || "").toLowerCase() !== me && (can.assignOthers() || ["confirmed", "printing", "ready"].includes(status))
      ? { icon: "✋", label: tr("أنا ماسكه"), onClick: () => assign(o, me) } : null,
    !o.archived && can.assignOthers() ? { icon: "👷", label: tr("عيّن لـ"), sub: [
      ...activePeople().map((p) => ({ icon: roleInfo(p.role).icon, label: p.name, onClick: () => assign(o, p.email) })),
      o.assignedTo ? "-" : null, o.assignedTo ? { icon: "✕", label: tr("شيل التعيين"), onClick: () => assign(o, "") } : null] } : null,
    due > 0 && !o.archived ? { icon: "💰", label: tr("دفع الباقي كامل ({0})", money(due)), onClick: () => payRest(o) } : null,
    { icon: "📁", label: tr("أضف لقائمة…"), onClick: () => openPicker(o.id) },
    "-",
    can.seeMoney() ? { icon: "🖨️", label: tr("اطبع الوصل"), kbd: "Ctrl+P", onClick: () => printOrders([o]) } : null,
    { icon: "📄", label: tr("اطبع ورقة شغل (بدون أسعار)"), onClick: () => printOrders([o], { work: true }) },
    { icon: "📋", label: tr("نسخ رقم الطلب"), kbd: "Ctrl+C", onClick: () => copyText(o.id, tr("انسخ رقم الطلب")) },
    can.seeContact() && c.phone ? { icon: "📋", label: tr("نسخ الهاتف"), onClick: () => copyText(c.phone, tr("انسخ الهاتف")) } : null,
    can.seeContact() && wa ? { icon: "🟢", label: "WhatsApp", onClick: () => window.open(`https://wa.me/${wa}?text=${encodeURIComponent(tr("مرحباً {0}، بخصوص طلبك {1} من A3M Print", c.name || "", o.id))}`, "_blank", "noopener") } : null,
    can.view("customers") ? { icon: "👤", label: tr("ملف الزبون"), onClick: () => state.openCustomer?.(customerKey(o)) } : null,
    groups.length ? { icon: "👥", label: groups.length === 1 ? tr("ملف مجموعة ") + groups[0] : tr("ملف المجموعة"), sub: groups.length > 1 ? groups.map((g) => ({ icon: "👥", label: g, onClick: () => state.openGroup?.(g) })) : undefined, onClick: () => state.openGroup?.(groups[0]) } : null,
    { icon: "📤", label: tr("أرسله للفريق"), onClick: () => state.shareToTeam?.(o.id) },
    o.design?.status && can.view("design") ? { icon: "🎨", label: tr("افتح التصميم"), onClick: () => state.openDesign?.(o.id) }
      : !o.archived && can.designOffice() && state.sendToDesign ? { icon: "🎨", label: tr("حوّله للتصميم…"), onClick: () => state.sendToDesign(o) } : null,
    "-",
    ids.length ? { icon: "☑️", label: selected.has(o.id) ? tr("شيل التحديد") : tr("حدّد"), kbd: "Ctrl+Click", onClick: () => { if (selected.has(o.id)) selected.delete(o.id); else selected.add(o.id); anchor = o.id; onChange(); } } : null,
    ids.length > 1 ? { icon: "☑️", label: tr("حدّد الكل"), kbd: "Ctrl+A", onClick: () => selectAll(ids) } : null,
    "-",
    can.archive() && !o.archived ? { icon: "🗄️", label: tr("أرشفة"), kbd: "Delete", danger: true, onClick: () => archiveMany([o.id]) } : null,
    can.archive() && o.archived ? { icon: "↩️", label: tr("رجّعه من الأرشيف"), onClick: () => archive(o, false) } : null,
    can.deleteForever() && o.archived ? { icon: "🗑️", label: tr("حذف نهائي"), kbd: "Shift+Del", danger: true, onClick: () => removeForever(o) } : null,
  ];
}

// ───── قائمة التحديد ─────
export function bulkItems(ids) {
  const orders = ids.map((id) => state.byId.get(id)).filter(Boolean);
  const n = orders.length;
  const live = orders.filter((o) => !o.archived);
  const archived = orders.filter((o) => o.archived);
  const statuses = STATUSES.filter((s) => live.some((o) => can.statuses(STATUSES, statusOf(o)).some((x) => x.id === s.id) && statusOf(o) !== s.id));
  const me = data.currentEmail().toLowerCase();
  return [
    { title: tr("☑️ {0} طلب محدد", num(n)) },
    statuses.length ? { icon: "🔄", label: tr("غيّر الحالة للكل"), sub: statuses.map((s) => ({ icon: s.icon, label: s.label, onClick: () => statusMany(ids, s.id) })) } : null,
    live.length ? { icon: "✋", label: tr("أنا ماسكها كلها"), onClick: () => assignMany(ids, me) } : null,
    live.length && can.assignOthers() ? { icon: "👷", label: tr("عيّنها لـ"), sub: [
      ...activePeople().map((p) => ({ icon: roleInfo(p.role).icon, label: p.name, onClick: () => assignMany(ids, p.email) })),
      "-", { icon: "✕", label: tr("شيل التعيين"), onClick: () => assignMany(ids, "") }] } : null,
    { icon: "📁", label: tr("أضف لقائمة"), sub: [
      ...state.lists.map((l) => ({ icon: "●", label: l.name, onClick: () => addManyToList(l, ids).then(() => toast(tr("📁 انضافت {0} طلبات لـ {1}", num(n), l.name))) })),
      state.lists.length ? "-" : null,
      { icon: "+", label: tr("قائمة جديدة…"), onClick: async () => {
        const name = await promptBox(tr("قائمة جديدة"), tr("فيها {0} طلب", num(n)), { placeholder: tr("مثلاً: طلبات الجمعة") });
        if (name) { await newListWith(name.slice(0, 30), ids); toast(tr("📁 انسوت القائمة ") + name); }
      } }] },
    "-",
    can.seeMoney() ? { icon: "🖨️", label: tr("اطبع الوصولات ({0})", num(n)), kbd: "Ctrl+P", onClick: () => printOrders(orders) } : null,
    { icon: "📄", label: tr("اطبع أوراق الشغل"), onClick: () => printOrders(orders, { work: true }) },
    { icon: "📋", label: tr("نسخ أرقام الطلبات"), kbd: "Ctrl+C", onClick: () => copyText(ids.join("\n"), tr("انسخ {0} رقم", num(n))) },
    can.seeContact() ? { icon: "📋", label: tr("نسخ الهواتف"), onClick: () => copyText([...new Set(orders.map((o) => o.customer?.phone).filter(Boolean))].join("\n"), tr("انسخت الهواتف")) } : null,
    can.seeMoney() ? { icon: "🧮", label: tr("المجموع: {0} · باقي {1}", money(orders.reduce((s, o) => s + (Number(o.pricing?.total) || 0), 0)), money(orders.reduce((s, o) => s + dueOf(o), 0))), disabled: true } : null,
    "-",
    { icon: "✕", label: tr("إلغاء التحديد"), kbd: "Esc", onClick: clearSelection },
    can.archive() && live.length ? { icon: "🗄️", label: tr("أرشفة ({0})", num(live.length)), kbd: "Delete", danger: true, onClick: () => archiveMany(live.map((o) => o.id)) } : null,
    can.archive() && archived.length ? { icon: "↩️", label: tr("رجّعها من الأرشيف ({0})", num(archived.length)), onClick: () => unarchiveMany(archived.map((o) => o.id)) } : null,
    can.deleteForever() && archived.length ? { icon: "🗑️", label: tr("حذف نهائي ({0})", num(archived.length)), kbd: "Shift+Del", danger: true, onClick: () => deleteMany(archived.map((o) => o.id)) } : null,
  ];
}

// ───── شريط التحديد (فوق القائمة) ─────
export function renderBulkBar(ids) {
  const bar = $("bulkBar");
  if (!bar) return;
  const sel = [...selected].filter((id) => state.byId.has(id));
  bar.hidden = !sel.length;
  if (!sel.length) { clear(bar); return; }
  const actions = h("button", { type: "button", class: "btn blue small" }, tr("⋯ أوامر"));
  actions.addEventListener("click", () => openMenu(actions, bulkItems(sel, ids)));
  clear(bar,
    h("b", {}, tr("☑️ {0} محدد", num(sel.length))),
    ids.length > sel.length ? h("button", { type: "button", class: "chip", onclick: () => selectAll(ids) }, tr("الكل ({0})", num(ids.length))) : null,
    h("span", { class: "spacer" }),
    actions,
    can.seeMoney() ? h("button", { type: "button", class: "icon-btn", title: tr("اطبع (Ctrl+P)"), onclick: () => printOrders(sel.map((id) => state.byId.get(id))) }, "🖨️") : null,
    can.archive() ? h("button", { type: "button", class: "icon-btn", title: tr("أرشفة (Delete)"), onclick: () => deleteKey(false) }, "🗄️") : null,
    h("button", { type: "button", class: "icon-btn", title: tr("إلغاء التحديد (Esc)"), onclick: clearSelection }, "✕"));
}

// ───── الأوامر الجماعية ─────
function copyText(text, msg) {
  navigator.clipboard?.writeText(text).then(() => toast("📋 " + msg), () => toast(tr("ما قدرت أنسخ"), "", true));
}

async function payRest(o) {
  const due = dueOf(o);
  if (!(await confirmBox(tr("دفع الباقي كامل"), tr("تسجّل إن {0} دفع {1} للطلب {2}؟", o.customer?.name || tr("الزبون"), money(due), o.id), tr("سجّل")))) return;
  try {
    await data.addPayment(o.id, Array.isArray(o.payments) ? o.payments : null, { amount: due, method: o.payment?.method === "chargily" ? "chargily" : "cash", note: tr("الباقي كامل") });
    toast(tr("✅ انسجّلت الدفعة"), tr("{0} · {1} خالص", money(due), o.id));
  } catch (e) { toast(tr("ما انسجّلت"), errMsg(e), true); }
}

async function runMany(ids, label, fn) {
  let ok = 0, fail = 0;
  for (const id of ids) {
    const o = state.byId.get(id);
    if (!o) continue;
    try { if (await fn(o) !== false) ok++; } catch (e) { fail++; console.warn(label, id, e); }
  }
  toast(tr("{0}: {1} طلب", label, num(ok)), fail ? tr("ما صار في {0}", num(fail)) : "", !!fail && !ok);
  return ok;
}

async function statusMany(ids, status) {
  const risky = ["cancelled", "returned"].includes(status);
  if ((risky || ids.length > 1) && !(await confirmBox(tr("تغيير الحالة"), tr("تحوّل {0} طلب إلى \"{1} {2}\"؟", num(ids.length), statusIcon(status), statusLabel(status)), tr("نعم")))) return;
  await runMany(ids, `${statusIcon(status)} ${statusLabel(status)}`, async (o) => {
    const s = statusOf(o);
    if (o.archived || s === status || !can.statuses(STATUSES, s).some((x) => x.id === status)) return false;
    await data.setOrderStatus(o.id, status);
  });
}

async function assignMany(ids, email) {
  const me = data.currentEmail().toLowerCase();
  await runMany(ids, !email ? tr("👷 انشال التعيين") : email === me ? tr("👷 صارت معك") : tr("👷 صارت مع {0}", nameOf(email)), async (o) => {
    if (o.archived || String(o.assignedTo || "").toLowerCase() === email) return false;
    if (!can.assignOthers() && !["confirmed", "printing", "ready"].includes(statusOf(o))) return false;
    await data.assignOrder(o.id, email);
  });
}

async function archiveMany(ids) {
  if (!can.archive()) return;
  const live = ids.filter((id) => !state.byId.get(id)?.archived);
  if (!live.length) return;
  if (!(await confirmBox(tr("أرشفة"), live.length === 1 ? tr("تأرشف الطلب {0}؟ تقدر ترجّعه من فلتر الأرشيف.", live[0]) : tr("تأرشف {0} طلب؟ تقدر ترجّعها من فلتر الأرشيف.", num(live.length)), tr("أرشفة")))) return;
  await runMany(live, tr("🗄️ انأرشف"), (o) => data.setArchived(o.id, true));
  live.forEach((id) => selected.delete(id)); onChange();
}
async function unarchiveMany(ids) {
  await runMany(ids, tr("↩️ رجع"), (o) => data.setArchived(o.id, false));
}
async function deleteMany(ids) {
  if (!can.deleteForever() || !ids.length) return;
  if (!(await confirmBox(tr("حذف نهائي"), tr("{0} طلب بينحذف نهائياً وما فيه تراجع. متأكد؟", num(ids.length)), tr("احذف نهائياً")))) return;
  await runMany(ids, tr("🗑️ انحذف"), (o) => data.deleteOrderForever(o.id));
  ids.forEach((id) => selected.delete(id)); onChange();
}

/** زر Delete: يأرشف المحدد (أو المفتوح). Shift+Delete: حذف نهائي للمؤرشف */
export function deleteKey(forever) {
  const ids = selected.size ? [...selected] : state.currentId ? [state.currentId] : [];
  if (!ids.length) return;
  if (forever) deleteMany(ids.filter((id) => state.byId.get(id)?.archived));
  else archiveMany(ids);
}
export function printKey() {
  const ids = selected.size ? [...selected] : state.currentId ? [state.currentId] : [];
  const orders = ids.map((id) => state.byId.get(id)).filter(Boolean);
  if (!orders.length) return false;
  printOrders(orders, { work: !can.seeMoney() });
  return true;
}
export function copyKey() {
  const ids = selected.size ? [...selected] : state.currentId ? [state.currentId] : [];
  if (!ids.length) return false;
  copyText(ids.join("\n"), ids.length > 1 ? tr("انسخ {0} رقم", num(ids.length)) : tr("انسخ رقم الطلب"));
  return true;
}
