// ============================================================
// فحص السعر: يقارن أسعار الطلب بالكتالوج الحالي
// ------------------------------------------------------------
// على الخطة المجانية ما فيه سيرفر يحسب السعر، فالمتصفح هو اللي يرسل
// السعر. firestore.rules تتأكد إن الخصومات والمجموع محسوبين صح، بس
// ما تقدر تعرف سعر كل منتج. هنا اللوحة تقارن كل سطر بالكتالوج وتنبّه
// لو السعر أقل منه، عشان تراجعه قبل ما تأكد الطلب.
// ============================================================
import { h, clear, money } from "./util.js";
import { tr } from "./i18n.js";
import { calcTotals } from "../services/discounts.js";
import { BASE_PRICES } from "../utils/constants.js";
import * as data from "./data.js";

// منتجات المصمم → مفتاح السعر الأساسي (نفس priceKey في scripts/designer/designer.js)
const DESIGNER_KEY = { mug: "mug", tshirt: "tshirt", hoodie: "hoodie", hat: "hat", bag: "bag", paper: "paper", laser: "default", stamp: "stamps" };

// الكتالوج: catalog/main في Firestore (قسم 🏷️ المنتجات)، ولو ما انحفظ للحين: ملفات الموقع
let catalogP = null;
let catalogAt = 0;
function loadCatalog() {
  if (!catalogP || Date.now() - catalogAt > 5 * 60 * 1000) {
    catalogAt = Date.now();
    const get = (f) => fetch("../scripts/data/" + f).then((r) => (r.ok ? r.json() : []));
    catalogP = data.getCatalog().catch(() => null)
      .then((live) => live && Array.isArray(live.products) ? live
        : Promise.all([get("products.json"), get("papers.json")]).then(([products, papers]) => ({ products, papers, basePrices: null })))
      .then(({ products, papers, basePrices }) => ({
        prod: new Map((products || []).map((p) => [String(p.id), Number(p.price)])),
        paper: new Map((papers || []).map((p) => [String(p.size), Number(p.price)])),
        base: { ...BASE_PRICES, ...(basePrices || {}) },
      }))
      .catch(() => { catalogP = null; return null; });
  }
  return catalogP;
}

/** أقل سعر مقبول لسطر من السلة (أو null لو ما نعرف المنتج) */
function minPrice(it, cat) {
  if (it.isCustom) {
    const key = DESIGNER_KEY[it.prodType] || "default";
    return cat.base[key] ?? cat.base.default;   // المصمم: السعر الأساسي + التصميم
  }
  const id = String(it.id ?? "");
  let m = /^(\d+)(?:-.*)?$/.exec(id);
  if (m && cat.prod.has(m[1])) return cat.prod.get(m[1]);
  m = /^paper-(.+)$/.exec(id);
  if (m && cat.paper.has(m[1])) return cat.paper.get(m[1]);
  return null;
}

/** قائمة الملاحظات على أسعار الطلب (فاضية = كل شي تمام) */
export function priceIssues(order, cat) {
  const out = [];
  const cart = Array.isArray(order.cart) ? order.cart : [];
  const p = order.pricing || {};
  cart.forEach((it) => {
    const name = it.name || tr("منتج");
    const price = Number(it.price), qty = Number(it.qty);
    if (!Number.isFinite(price) || price < 0) { out.push(tr("{0}: السعر غير صالح", name)); return; }
    if (!Number.isInteger(qty) || qty < 1) out.push(tr("{0}: الكمية غير صالحة ({1})", name, it.qty));
    const min = minPrice(it, cat);
    if (min == null) out.push(tr("{0}: منتج مو موجود في الكتالوج، راجع سعره ({1})", name, money(price)));
    else if (price < min) out.push(tr("{0}: السعر {1} أقل من سعر الكتالوج {2}", name, money(price), money(min)));
  });
  const T = calcTotals(cart, Number(p.discountPct) || 0);
  if (Number(p.subtotal) !== T.sub) out.push(tr("المجموع الجزئي {0} ما يطابق المنتجات ({1})", money(p.subtotal), money(T.sub)));
  else if (Number(p.total) !== T.tot) out.push(tr("الإجمالي {0} ما يطابق الحساب ({1})", money(p.total), money(T.tot)));
  return out;
}

/** صندوق تنبيه يتعبّى لما يتحمّل الكتالوج (مخفي لو ما فيه مشكلة) */
export function priceCheckBox(order) {
  const box = h("div", { hidden: true });
  if (order.source === "manual") return box;   // الطلب اليدوي سعره يحطه الفريق
  loadCatalog().then((cat) => {
    if (!cat) return;
    const issues = priceIssues(order, cat);
    if (!issues.length) return;
    clear(box, h("div", { class: "alert red" },
      h("b", {}, tr("⚠️ راجع السعر قبل ما تأكد الطلب")),
      h("ul", { class: "alert-list" }, issues.map((t) => h("li", {}, t)))));
    box.hidden = false;
  });
  return box;
}
