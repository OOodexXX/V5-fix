// ============================================================
// data/catalog-live.js  –  A3M Print
// المنتجات والأسعار اللي يعدّلها المالك من لوحة الإدارة (قسم 🏷️ المنتجات).
// تنحفظ في Firestore: catalog/main. لو المستند ما انحفظ للحين، الموقع يبقى
// على ملفات JSON (products.json و papers.json) مثل قبل.
//
// السرعة: آخر نسخة تنحفظ في المتصفح (localStorage)، فالصفحة تفتح عليها فوراً،
// وبعدها نسأل Firestore: لو فيه نسخة أحدث نطبّقها ونعيد رسم المنتجات.
// الصور المرفوعة من اللوحة (img:<id>) في catalogImages، وتتحمّل بعد الصفحة.
// ============================================================
import { db } from "../services/firebase.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { BASE_PRICES } from "../utils/constants.js";

const KEY = "a3m_catalog";
const LANGS = ["ar", "en", "fr"];
const images = new Map();          // id → data:image/… (الصور المرفوعة)

/** آخر نسخة محفوظة في المتصفح (أو null) */
export function cachedCatalog() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || "null");
    return c && Array.isArray(c.products) && Number.isInteger(c.version) ? c : null;
  } catch { return null; }
}

/** يقرأ catalog/main. null = ما فيه كتالوج في اللوحة (نبقى على JSON) */
export async function fetchCatalog(timeoutMs = 8000) {
  const snap = await Promise.race([
    getDoc(doc(db, "catalog", "main")),
    new Promise((_, rej) => setTimeout(() => rej(new Error("catalog timeout")), timeoutMs)),
  ]);
  if (!snap.exists()) { try { localStorage.removeItem(KEY); } catch { /* */ } return null; }
  const d = snap.data();
  if (!Array.isArray(d.products)) return null;
  const c = { version: Number(d.version) || 0, products: d.products, papers: Array.isArray(d.papers) ? d.papers : [], basePrices: d.basePrices || {} };
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* المساحة ممتلئة: نكمل بدون حفظ */ }
  return c;
}

const imgOf = (src) => (String(src).startsWith("img:") ? images.get(src.slice(4)) || null : src);

/**
 * يطبّق الكتالوج على window.PD و T و PAPERS و BASE_PRICES …
 * PD[id] لازم يكون المنتج رقم id (السلة والروابط تعتمد على هذا)،
 * فالأرقام الناقصة تصير منتج مخفي فاضي.
 */
export function applyCatalog(c) {
  const T = window.T || {};
  const PD = [];
  for (const p of c.products) {
    const id = Number(p.id);
    if (!Number.isInteger(id) || id < 0 || id > 5000) continue;
    PD[id] = {
      id, cat: p.cat || "", emoji: p.emoji || "📦",
      price: Number(p.price) || 0, old: Number(p.old) || 0,
      badge: p.badge || "", bt: p.bt || "",
      sizes: Array.isArray(p.sizes) ? p.sizes : [],
      imgs: (Array.isArray(p.imgs) ? p.imgs : []).map(imgOf).filter(Boolean),
      hidden: !!p.hidden,
      ...(Number(p.rating) >= 1 ? { rating: Number(p.rating), reviews: Number(p.reviews) || 0 } : {}),
    };
    // الأسماء: لغة ناقصة تاخذ العربي ثم الإنجليزي
    const names = p.name || {};
    const any = names.ar?.n ? names.ar : names.en?.n ? names.en : names.fr || {};
    for (const l of LANGS) {
      if (!T[l]) continue;
      if (!Array.isArray(T[l].prods)) T[l].prods = [];
      const n = names[l]?.n ? names[l] : any;
      if (n?.n) T[l].prods[id] = { n: n.n, s: n.s || "", desc: n.desc || "" };
    }
  }
  for (let i = 0; i < PD.length; i++) {
    if (!PD[i]) PD[i] = { id: i, cat: "", emoji: "📦", price: 0, old: 0, badge: "", bt: "", sizes: [], imgs: [], hidden: true };
  }

  window.PD = PD;
  if (c.papers?.length) window.PAPERS = c.papers;
  window.PROD_IMGS = {};
  PD.forEach((p) => { if (p.imgs.length) window.PROD_IMGS[p.id] = p.imgs; });
  window.PRODUCTS = PD.map((p) => ({
    id: p.id, name: p.emoji + " " + p.id, price: p.price, category: p.cat, image: p.imgs[0] || "",
    qualityAlert: false, sizes: p.sizes, emoji: p.emoji, old: p.old, badge: p.badge, bt: p.bt, hidden: p.hidden,
  }));
  // أسعار المصمم: designer.js يقرأ window.BASE_PRICES، والباقي constants.js (نفس الكائن)
  const bp = {};
  for (const [k, v] of Object.entries(c.basePrices || {})) if (Number(v) > 0) bp[k] = Number(v);
  Object.assign(BASE_PRICES, bp);
  window.BASE_PRICES = BASE_PRICES;
}

/** يحمّل الصور المرفوعة اللي يحتاجها الكتالوج. يرجّع true لو انضاف شي */
export async function loadCatalogImages(c) {
  const ids = new Set();
  for (const p of c.products) for (const s of p.imgs || []) if (String(s).startsWith("img:") && !images.has(s.slice(4))) ids.add(s.slice(4));
  if (!ids.size) return false;
  const got = await Promise.all([...ids].map((id) => getDoc(doc(db, "catalogImages", id))
    .then((s) => { const d = s.exists() ? s.get("data") : ""; if (/^data:image\/(webp|jpeg|png);base64,/.test(d)) { images.set(id, d); return true; } return false; })
    .catch(() => false)));
  return got.some(Boolean);
}
