// ============================================================
// الفريق (للمالك بس): إضافة عامل برتبة، تغيير رتبته، إيقافه،
// رابط كلمة سر جديد، ونشاط كل واحد (من سجل حالات الطلبات).
// كل شي من المتصفح (staff/{الإيميل})، والحماية في firestore.rules.
// ============================================================
import { h, $, clear, toDate, fmtAgo, num, toast, errMsg, confirmBox, copy } from "./util.js";
import { state } from "./state.js";
import * as data from "./data.js";
import { ROLES, roleInfo } from "./roles.js";
import { tr } from "./i18n.js";

let staff = [];
let loadError = null;
let lastSent = null; // { name, email }
let inited = false;
let busy = false;

export function initTeam() {
  if (inited) return;
  inited = true;
  data.watchStaff((list) => { staff = list; loadError = null; render(); },
    (err) => { loadError = err; render(); });
  state.onOrders.push(() => { if (state.view === "team") render(); });
}

/** نشاط كل عامل من statusHistory في الطلبات المحمّلة */
function activity() {
  const m = new Map();
  // كم طلب نشط ماسك
  for (const o of state.orders) {
    const who = String(o.assignedTo || "").toLowerCase();
    if (!who || o.archived || ["delivered", "cancelled", "returned"].includes(o.status)) continue;
    const r = m.get(who) || { count: 0, last: null, holding: 0 };
    r.holding = (r.holding || 0) + 1;
    m.set(who, r);
  }
  for (const o of state.orders) for (const e of o.statusHistory || []) {
    if (!e.by) continue;
    const by = String(e.by).toLowerCase();
    const r = m.get(by) || { count: 0, last: null, holding: 0 };
    r.count++;
    const d = toDate(e.at);
    if (d && (!r.last || d > r.last)) r.last = d;
    m.set(by, r);
  }
  return m;
}

export function render() {
  if (state.view !== "team") return;
  const act = activity();
  const meEmail = data.currentEmail();

  // ─ إضافة عامل
  const name = h("input", { class: "input", placeholder: tr("اسم العامل"), maxlength: "60", autocomplete: "off" });
  const email = h("input", { class: "input", type: "email", placeholder: tr("إيميله"), dir: "ltr", autocomplete: "off" });
  const role = h("select", { class: "select", "aria-label": tr("الرتبة") },
    ROLES.filter((r) => r.id !== "owner").map((r) => h("option", { value: r.id }, `${r.icon} ${r.label}`)),
    h("option", { value: "owner" }, tr("👑 مالك (شريك)")));
  const addBtn = h("button", { type: "button", class: "btn blue" }, tr("➕ أضف للفريق"));
  addBtn.addEventListener("click", async () => {
    if (busy) return;
    const payload = { name: name.value.trim(), email: email.value.trim().toLowerCase(), role: role.value };
    if (!payload.name) { name.focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) { email.focus(); toast(tr("الإيميل غير صحيح"), "", true); return; }
    if (payload.role === "owner" && !(await confirmBox(tr("رتبة مالك"), tr("{0} بيقدر يشوف المحاسبة ويضيف ويوقف أي عامل ويحذف الطلبات. متأكد؟", payload.name), tr("نعم، مالك")))) return;
    busy = true; addBtn.disabled = true; addBtn.textContent = tr("⏳ جاري الإضافة…");
    try {
      await data.createStaff(payload);
      lastSent = { name: payload.name, email: payload.email };
      toast(tr("✅ انضاف ") + payload.name);
    } catch (e) { toast(tr("ما انضاف"), fnError(e), true); }
    busy = false;
    render();
  });

  const addCard = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("➕ عامل جديد")),
    h("div", { class: "team-form" }, name, email, role, addBtn),
    h("div", { class: "muted note" }, tr("يوصله إيميل من Firebase فيه رابط يختار منه كلمة سره بنفسه. لو الإيميل عنده حساب في الموقع (زبون)، ناخذ نفس الحساب ونعطيه الرتبة.")));

  // ─ بعد الإضافة: وصله إيميل
  const panelUrl = location.origin + location.pathname;
  const linkCard = lastSent ? h("div", { class: "alert gold link-card" },
    h("div", {}, tr("📧 أرسلنا لـ {0} إيميل على {1} فيه رابط يختار منه كلمة سره. بعدها يدخل اللوحة من:", lastSent.name, lastSent.email)),
    h("div", { class: "mono link-text" }, panelUrl),
    h("div", { class: "actions" },
      h("a", { class: "btn wa", target: "_blank", rel: "noopener",
        href: `https://wa.me/?text=${encodeURIComponent(tr("مرحباً {0}، ضفتك لفريق A3M 👋\n1) شوف إيميلك ({1}) وافتح رسالة Firebase، واختار كلمة سرك. لو ما لقيتها شوف Spam.\n2) ادخل اللوحة من هنا بإيميلك وكلمة سرك:\n{2}", lastSent.name, lastSent.email, panelUrl))}` }, tr("💬 بلّغه WhatsApp")),
      h("button", { type: "button", class: "btn sec", onclick: (e) => copy(panelUrl, e.currentTarget) }, tr("📋 نسخ رابط اللوحة")),
      h("button", { type: "button", class: "btn sec", onclick: () => { lastSent = null; render(); } }, tr("إخفاء"))),
    h("div", { class: "muted" }, tr("لو ما وصله الإيميل أو انتهى الرابط، اضغط \"📧 إيميل جديد\" جنب اسمه."))) : null;

  // ─ الأعضاء
  const rows = [];
  const inList = staff.some((s) => s.email === meEmail.toLowerCase());
  if (!inList) rows.push(memberRow({ email: meEmail, name: tr("أنت"), role: state.role }, true, act));
  staff.slice().sort((a, b) => Number(!!a.disabled) - Number(!!b.disabled) || ROLES.findIndex((r) => r.id === a.role) - ROLES.findIndex((r) => r.id === b.role))
    .forEach((s) => rows.push(memberRow(s, s.email === meEmail.toLowerCase(), act)));

  const membersCard = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("👥 الفريق ({0} نشط)", num(staff.filter((s) => !s.disabled).length + (inList ? 0 : 1)))),
    loadError ? h("div", { class: "alert grey" }, tr("ما قدرت أحمّل الفريق: "), errMsg(loadError), tr(". تأكد إنك نشرت firestore.rules الجديدة (firebase.cmd deploy --only firestore:rules).")) : null,
    h("div", { class: "table-wrap" }, h("table", { class: "items team-table" },
      h("thead", {}, h("tr", {}, [tr("العامل"), tr("الرتبة"), tr("النشاط"), tr("الحالة"), ""].map((x) => h("th", {}, x)))),
      h("tbody", {}, rows))),
    h("div", { class: "muted note" }, tr("النشاط = كم طلب ماسك الحين، وكم مرة غيّر حالة طلب (من الطلبات المحمّلة). لما تغيّر رتبة أحد أو توقفه، الصلاحية تتغيّر فوراً، واللوحة عنده تتحدث لما يحدّث الصفحة.")));

  // ─ شرح الرتب
  const rolesCard = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("🛡️ وش تقدر كل رتبة تسوي")),
    h("ul", { class: "roles-list" }, ROLES.map((r) => h("li", {}, h("b", {}, `${r.icon} ${r.label}: `), r.desc))));

  clear($("teamBody"), linkCard, addCard, membersCard, rolesCard);
}

function memberRow(s, isMe, act) {
  const info = roleInfo(s.role);
  const a = act.get(String(s.email || "").toLowerCase());
  let roleCell;
  if (isMe) roleCell = h("span", {}, `${info.icon} ${info.label}`, h("span", { class: "muted" }, tr(" (أنت)")));
  else {
    const sel = h("select", { class: "select small", "aria-label": tr("رتبة ") + (s.name || s.email), disabled: s.disabled },
      ROLES.map((r) => h("option", { value: r.id, selected: r.id === s.role }, `${r.icon} ${r.label}`)));
    sel.addEventListener("change", async () => {
      const next = sel.value;
      if (next === "owner" && !(await confirmBox(tr("رتبة مالك"), tr("{0} بيصير يشوف المحاسبة ويدير الفريق. متأكد؟", s.name || s.email), tr("نعم")))) { sel.value = s.role; return; }
      sel.disabled = true;
      try { await data.setStaffRole({ email: s.email, role: next }); toast(tr("✅ صار {0}: {1}", s.name || s.email, roleInfo(next).label)); }
      catch (e) { sel.value = s.role; toast(tr("ما تغيّرت الرتبة"), fnError(e), true); }
      sel.disabled = false;
    });
    roleCell = sel;
  }
  const actions = isMe ? null : [
    h("button", { type: "button", class: "btn sec small", disabled: s.disabled, title: tr("يرسل له إيميل يختار فيه كلمة سر جديدة"), onclick: async (ev) => {
      const b = ev.currentTarget; b.disabled = true;
      try { await data.staffResetLink({ email: s.email }); toast(tr("📧 انرسل الإيميل لـ ") + s.email); }
      catch (e) { toast(tr("ما انرسل"), fnError(e), true); }
      b.disabled = false;
    } }, tr("📧 إيميل جديد")),
    h("button", { type: "button", class: "btn small " + (s.disabled ? "green" : "danger"), onclick: async () => {
      const disable = !s.disabled;
      if (disable && !(await confirmBox(tr("إيقاف الحساب"), tr("{0} ما بيقدر يشوف ولا يعدّل أي شي في اللوحة من الحين. تقدر ترجعه بعدين.", s.name || s.email), tr("أوقفه")))) return;
      try { await data.setStaffDisabled({ email: s.email, disabled: disable }); toast(disable ? tr("⛔ انوقف الحساب") : tr("✅ رجع الحساب")); }
      catch (e) { toast(tr("ما صار"), fnError(e), true); }
    } }, s.disabled ? tr("↩️ تفعيل") : tr("⛔ إيقاف")),
  ];
  return h("tr", { class: s.disabled ? "disabled" : "" },
    h("td", {}, h("div", { class: "member-name" }, s.name || "—"), h("div", { class: "muted mono" }, s.email || "")),
    h("td", {}, roleCell),
    h("td", {}, a ? [a.holding ? h("div", {}, tr("👷 ماسك {0} طلب", num(a.holding))) : null,
      a.count ? h("div", { class: a.holding ? "muted" : "" }, tr("{0} تغيير · {1}", num(a.count), fmtAgo(a.last))) : null] : h("span", { class: "muted" }, "—")),
    h("td", {}, s.disabled ? h("span", { class: "badge s-cancelled" }, tr("موقوف")) : h("span", { class: "badge s-delivered" }, tr("نشط"))),
    h("td", {}, actions ? h("div", { class: "member-actions" }, actions) : null));
}

function fnError(e) {
  const c = e?.code || "";
  if (c === "a3m/self") return tr("هذا حسابك أنت");
  if (c === "permission-denied") return tr("القواعد ما تسمح. تأكد إنك نشرت firestore.rules الجديدة.");
  if (c === "auth/operation-not-allowed") return tr("فعّل الدخول بالإيميل وكلمة السر في Firebase ← Authentication.");
  if (c === "auth/invalid-email") return tr("الإيميل غير صحيح");
  if (c === "auth/too-many-requests") return tr("محاولات كثيرة، انتظر شوي وجرّب");
  return errMsg(e);
}
