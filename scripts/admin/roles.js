// ============================================================
// الرتب: مين يشوف وش في اللوحة.
// ⚠️ هذا للواجهة بس. الحماية الحقيقية في firestore.rules ودوال السيرفر.
// ============================================================
import { state } from "./state.js";
import { tr } from "./i18n.js";

export const ROLES = [
  { id: "owner",      label: tr("المالك"),       icon: "👑", desc: tr("كل شي: المحاسبة، الفريق، الحذف النهائي.") },
  { id: "manager",    label: tr("مدير"),         icon: "🧭", desc: tr("الطلبات والمحادثات والزبائن والخريطة والأرشفة. بدون المحاسبة والفريق والحذف النهائي.") },
  { id: "support",    label: tr("خدمة عملاء"),   icon: "🎧", desc: tr("يغيّر حالة الطلب ويكلّم الزبون ويكتب ملاحظات ومهام. ما يأرشف ولا يحذف.") },
  { id: "designer",   label: tr("مصمم"),         icon: "🎨", desc: tr("قسم التصميم بس: يشوف الطلبات اللي تحتاج تصميم، ويرفع البروفات والملف النهائي، ويغيّر حالة التصميم. ما يشوف الهاتف ولا الأسعار ولا المحاسبة.") },
  { id: "production", label: tr("المطبعة"),      icon: "🖨️", desc: tr("يشوف المنتجات وملفات التصميم، وينقل الطلب: مؤكد ← قيد الطباعة ← جاهز. ما يشوف الهاتف ولا الأسعار.") },
];
export const roleInfo = (id) => ROLES.find((r) => r.id === id) || { id, label: id || "—", icon: "❔", desc: "" };

const VIEWS = {
  orders:     ["owner", "manager", "support", "production"],
  design:     ["owner", "manager", "support", "designer"],
  customers:  ["owner", "manager", "support"],
  graph:      ["owner", "manager"],
  accounting: ["owner"],
  team:       ["owner"],
  talk:       ["owner", "manager", "support", "production", "designer"],
};
export const PRODUCTION_STATUSES = ["confirmed", "printing", "ready"];

const r = () => state.role;
export const can = {
  view: (v) => (VIEWS[v] || []).includes(r()),
  seeContact: () => !["production", "designer"].includes(r()),   // الهاتف والعنوان والإيميل
  seeMoney:   () => !["production", "designer"].includes(r()),   // الأسعار والمجاميع
  reviewPrice: () => ["owner", "manager"].includes(r()),
  seeRevenue: () => r() === "owner",        // المبيعات الشهرية
  chat:       () => !["production", "designer"].includes(r()),
  note:       () => !["production", "designer"].includes(r()),
  /** يحوّل طلب للتصميم، يعيّن المصمم، يسجّل رد الزبون */
  designOffice: () => ["owner", "manager", "support"].includes(r()),
  /** يشتغل على التصميم (يغيّر حالته ويرفع بروفات) */
  designWork: () => ["owner", "manager", "support", "designer"].includes(r()),
  /** أول قسم يفتح للرتبة */
  home: () => r() === "designer" ? "design" : "orders",
  archive:    () => r() === "owner" || r() === "manager",
  deleteForever: () => r() === "owner",
  createOrder: () => r() === "owner" || r() === "manager",
  /** يعيّن الطلب لأي عامل (المطبعة تمسكه لنفسها بس) */
  assignOthers: () => !["production", "designer"].includes(r()),
  /** الحالات اللي يقدر يختارها لطلب حالته الحالية s */
  statuses: (all, s) => r() === "designer" ? [] : r() !== "production" ? all
    : PRODUCTION_STATUSES.includes(s) ? all.filter((x) => PRODUCTION_STATUSES.includes(x.id)) : [],
};
