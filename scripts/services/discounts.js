// ============================================================
// services/discounts.js  –  أكواد الخصم + حساب المجموع
// ------------------------------------------------------------
// ما فيه أي كود خصم داخل الكود العام. كل كود مستند في Firestore:
//   discountCodes/{الكود}  =  { active: true, pct: 25, expiresAt?: تاريخ }
//   الكود: حروف إنجليزية كبيرة وأرقام (2–20)، pct رقم صحيح من 1 إلى 90.
//   توقيف الكود: active = false أو expiresAt. (عدد مرات الاستعمال يحتاج سيرفر = خطة Blaze)
// المتصفح يقرأ الكود بالاسم بس (القواعد تمنع عرض القائمة)، و firestore.rules
// تتأكد عند إنشاء الطلب إن النسبة تطابق الكود والحساب صحيح.
// ============================================================

import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { firebaseConfig, FUNCTIONS_REGION, SERVER_ORDERS } from "./firebase-config.js";

const CODE_RE = /^[A-Z0-9_-]{2,20}$/;
export const normalizeCode = (c) => String(c || "").trim().toUpperCase();

// نفس الشروط في firestore.rules (validCode)
function usable(d) {
  if (!d || d.active !== true) return false;
  if (!(Number.isInteger(d.pct) && d.pct > 0 && d.pct <= 90)) return false;
  if (d.expiresAt && typeof d.expiresAt.toMillis === "function" && d.expiresAt.toMillis() <= Date.now()) return false;
  return true;
}

/** يرجّع { valid, pct, code }. يرمي خطأ لو ما قدر يتصل (عشان نقول "حاول لاحقاً" بدل "كود غلط") */
export async function checkDiscountCode(raw) {
  const code = normalizeCode(raw);
  if (!CODE_RE.test(code)) return { valid: false, pct: 0, code };
  const app = getApps()[0] || initializeApp(firebaseConfig);
  if (SERVER_ORDERS) {
    const { getFunctions, httpsCallable } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-functions.js");
    const r = await httpsCallable(getFunctions(app, FUNCTIONS_REGION), "checkDiscount")({ code });
    return { valid: !!r.data?.valid, pct: Number(r.data?.pct) || 0, code };
  }
  const snap = await getDoc(doc(getFirestore(app), "discountCodes", code));
  const d = snap.exists() ? snap.data() : null;
  return usable(d) ? { valid: true, pct: d.pct, code } : { valid: false, pct: 0, code };
}

/**
 * المجموع: نفس المعادلة حرفياً في firestore.rules (validPricing) و functions/index.js.
 * الخصومات تُقرّب للأسفل (floor) عشان المتصفح والقواعد يطلعون نفس الرقم بالضبط.
 */
export const BULK_THRESHOLD = 5000;
export const BULK_PCT = 20;
export function calcTotals(cart, pct) {
  const sub = (cart || []).reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.qty) || 1), 0);
  const bulk = sub >= BULK_THRESHOLD ? Math.floor(sub * BULK_PCT / 100) : 0;
  const aft = sub - bulk;
  const p = Number(pct) || 0;
  const disc = p > 0 ? Math.floor(aft * p / 100) : 0;
  return { sub, bulk, aft, disc, tot: aft - disc };
}

if (typeof window !== "undefined") {
  window.A3MDiscounts = { checkDiscountCode, calcTotals, normalizeCode };
}
