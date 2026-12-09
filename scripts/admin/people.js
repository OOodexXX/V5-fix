// ============================================================
// دليل الفريق: إيميل ← اسم ورتبة (من staff في Firestore).
// تستخدمه الدردشة، و"مين ماسك الطلب"، وسجل الحالات.
// ============================================================
import { state } from "./state.js";
import * as data from "./data.js";
import { tr } from "./i18n.js";

const subs = [];
let started = false;

export function initPeople() {
  if (started) return;
  started = true;
  data.watchStaff((list) => {
    state.staff = new Map(list.map((s) => [String(s.email || "").toLowerCase(), s]));
    subs.forEach((fn) => fn());
  }, (err) => console.warn("staff:", err?.code || err));
}
export const onPeople = (fn) => subs.push(fn);

const me = () => data.currentEmail().toLowerCase();

/** الاسم اللي يطلع للناس بدل الإيميل */
export function nameOf(email) {
  const e = String(email || "").toLowerCase();
  if (!e) return "—";
  const s = state.staff.get(e);
  if (s?.name) return s.name;
  return e.split("@")[0];
}

/** الفريق النشط (بدون الموقوفين)، وأنا معهم حتى لو ما عندي مستند (المالك الأول) */
export function activePeople() {
  const list = [...state.staff.values()].filter((s) => !s.disabled).map((s) => ({ email: String(s.email).toLowerCase(), name: s.name || s.email, role: s.role }));
  if (me() && !list.some((p) => p.email === me())) list.unshift({ email: me(), name: tr("أنا"), role: state.role });
  return list.sort((a, b) => (a.email === me() ? -1 : b.email === me() ? 1 : a.name.localeCompare(b.name, "ar")));
}
