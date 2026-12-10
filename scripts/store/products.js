// ============================================================
// store/products.js  –  A3M Print  –  رسم بطاقات المنتجات والورق
// يرسم داخل #grid و #paperGrid في الصفحة الرئيسية.
// الستايل كله في styles/home/home.css (ما عادش نحقن CSS من هنا).
// الضغطات تتعالج بتفويض واحد على #grid (بدون onclick داخل النص).
// ============================================================

import { fmtPrice, discPct } from "../utils/formatters.js";

// نصوص البطاقة (قليلة، فخليناها هنا بدل translations.json)
const TXT = {
  ar: { customize: "خصّص المنتج", add: "أضف للسلة", fav: "المفضلة", empty: "لا توجد منتجات في هذا القسم حالياً." },
  en: { customize: "Customize",   add: "Add to cart", fav: "Favourite", empty: "No products in this category yet." },
  fr: { customize: "Personnaliser", add: "Ajouter au panier", fav: "Favori", empty: "Aucun produit dans cette catégorie pour le moment." },
};

// فئات مجمّعة: "ملابس" = تيشيرتات + هوديات
const CAT_GROUPS = { wear: ["tshirt", "hoodie"], hat: ["hat", "cap"], mug: ["mug", "mugs"] };

// المفضلة محفوظة على الجهاز
const FAV_KEY = "a3m_favs";
const loadFavs = () => { try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]")); } catch (e) { return new Set(); } };
const saveFavs = (set) => { try { localStorage.setItem(FAV_KEY, JSON.stringify([...set])); } catch (e) {} };

const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const heart = '<svg class="ic ic-sm"><use href="#i-heart"/></svg>';
const brushIc = '<svg class="ic ic-sm"><use href="#i-brush"/></svg>';

// صور المنتجات المحلية لها نسخة بدون خلفية في assets/home/cut (نفس الاسم بصيغة webp)
// لو ما لقيناها نرجع للصورة الأصلية تلقائياً (onerror)
const cutSrc = (src) => {
  const m = /^assets\/images\/[^/]+\/([^/]+)\.(jpe?g|png|webp)$/i.exec(src || "");
  return m ? `assets/home/cut/${m[1]}.webp` : null;
};
const imgTag = (src, alt) => {
  const cut = cutSrc(src);
  return cut
    ? `<img class="is-cut" src="${esc(cut)}" data-orig="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.classList.remove('is-cut');this.src=this.dataset.orig">`
    : `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async">`;
};

// ── بطاقة منتج واحدة ──────────────────────────────────────────
function cardHTML(p, info, badges, txt, favs) {
  const onSale = p.old > p.price;
  const imgs = window.PROD_IMGS?.[p.id];
  const media = imgs?.length
    ? imgTag(imgs[0], info.n)
    : `<span class="pcard-emoji">${esc(p.emoji)}</span>`;

  // شارة وحدة فقط: التخفيض أولى، وإلا "جديد" / "الأكثر مبيعاً"
  let badge = "";
  if (onSale) badge = `<span class="pcard-badge pcard-badge--sale">-${discPct(p.price, p.old)}</span>`;
  else if (p.badge && badges?.[p.badge]) badge = `<span class="pcard-badge${p.badge === "new" ? " pcard-badge--new" : ""}">${esc(badges[p.badge])}</span>`;

  // النجوم تظهر فقط لو فيه تقييم حقيقي في products.json
  const r = Math.round(Number(p.rating) || 0);
  const stars = r > 0 ? `<div class="pcard-stars">${"★".repeat(r)}${"☆".repeat(5 - r)}${p.reviews ? ` (${Number(p.reviews)})` : ""}</div>` : "";

  const isFav = favs.has(p.id);
  return `
  <article class="pcard" data-id="${p.id}" tabindex="0" aria-label="${esc(info.n)}">
    <div class="pcard-media">
      ${media}
      ${badge}
      <button class="pcard-fav" type="button" data-fav="${p.id}" aria-pressed="${isFav}" aria-label="${esc(txt.fav)}">${heart}</button>
    </div>
    <div class="pcard-body">
      <h3 class="pcard-title">${esc(info.n)}</h3>
      ${info.s ? `<p class="pcard-sub">${esc(info.s)}</p>` : ""}
      ${stars}
      <div class="pcard-price">
        <strong>${fmtPrice(p.price)}</strong>
        ${onSale ? `<s>${fmtPrice(p.old)}</s>` : ""}
      </div>
      <div class="pcard-actions">
        <button class="pcard-cta" type="button" data-customize="${esc(p.cat)}">${brushIc}<span>${esc(txt.customize)}</span></button>
      </div>
    </div>
  </article>`;
}

// ترتيب دوري على الفئات: تيشيرت، كوب، قبعة، حقيبة… ثم الجولة الثانية
function mixByCategory(list) {
  const groups = new Map();
  list.forEach((p) => { const k = p.cat; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); });
  const queues = [...groups.values()];
  const out = [];
  while (out.length < list.length) queues.forEach((q) => { if (q.length) out.push(q.shift()); });
  return out;
}

// ════════════════════════════════════════════════════════════
// RENDER PRODUCTS GRID
// ════════════════════════════════════════════════════════════
function renderProducts(cat) {
  if (cat !== undefined) window.currentCat = cat;
  const useCat = window.currentCat || "all";
  const lang = window.currentLang || "ar";
  const PD = window.PD;
  const t = window.T?.[lang];
  if (!PD || !t) { setTimeout(() => renderProducts(useCat), 100); return; }

  const grid = document.getElementById("grid");
  if (!grid) return;
  const txt = TXT[lang] || TXT.ar;
  const badges = window.BL?.[lang];
  const favs = loadFavs();

  const allowed = useCat === "all" ? null : (CAT_GROUPS[useCat] || [useCat]);
  // المنتج المخفي من لوحة الإدارة ما يظهر (بس يبقى في PD عشان الطلبات والسلة القديمة)
  let list = PD.filter((p) => p && !p.hidden && (!allowed || allowed.includes(p.cat)));
  // في "الكل" نبدأ بمنتج من كل فئة (تنويع)، ثم الباقي بنفس الترتيب
  if (!allowed) list = mixByCategory(list);

  grid.innerHTML = list.length
    ? list.map((p) => cardHTML(p, t.prods?.[p.id] || { n: p.emoji, s: "" }, badges, txt, favs)).join("")
    : `<p class="grid-empty">${esc(txt.empty)}</p>`;

  // قسم الورق يظهر مع فئة "مطبوعات"
  const paperSection = document.getElementById("paperSection");
  if (paperSection) {
    paperSection.hidden = useCat !== "paper";
    if (useCat === "paper") renderPaper();
  }
}

// ════════════════════════════════════════════════════════════
// RENDER PAPER SECTION
// ════════════════════════════════════════════════════════════
function renderPaper() {
  const t = window.T?.[window.currentLang || "ar"];
  const PA = window.PAPERS;
  const paperGrid = document.getElementById("paperGrid");
  if (!t || !PA || !paperGrid) return;
  paperGrid.innerHTML = PA.map((p) => `
    <div class="paper-card">
      <div class="paper-size">${esc(p.size)}</div>
      <div class="paper-dims">${esc(p.dims)}</div>
      <div class="paper-use">${esc(p.use)}</div>
      <div class="paper-price">${fmtPrice(p.price)}</div>
      <button class="btn btn-outline btn-sm" type="button" data-paper="${esc(p.size)}" data-price="${Number(p.price)}">${esc(t.orderPaper || "Order")}</button>
    </div>`).join("");
}

// ════════════════════════════════════════════════════════════
// ضغطات البطاقات (تفويض واحد)
// ════════════════════════════════════════════════════════════
function onGridClick(e) {
  const t = e.target;
  const fav = t.closest("[data-fav]");
  if (fav) {
    const id = Number(fav.dataset.fav);
    const favs = loadFavs();
    if (favs.has(id)) favs.delete(id); else favs.add(id);
    saveFavs(favs);
    fav.setAttribute("aria-pressed", String(favs.has(id)));
    return;
  }
  const add = t.closest("[data-add]");
  if (add) { window.quickAdd?.(Number(add.dataset.add)); return; }

  const custom = t.closest("[data-customize]");
  if (custom) { window.launchDesigner?.(custom.dataset.customize); return; }

  const card = t.closest(".pcard[data-id]");
  if (card) window.openProdModal?.(Number(card.dataset.id));
}

function onPaperClick(e) {
  const b = e.target.closest("[data-paper]");
  if (b) window.addPaperToCart?.(b.dataset.paper, Number(b.dataset.price));
}

document.addEventListener("DOMContentLoaded", () => {
  const grid = document.getElementById("grid");
  if (grid) {
    grid.addEventListener("click", onGridClick);
    grid.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && e.target.matches(".pcard[data-id]")) {
        e.preventDefault();
        window.openProdModal?.(Number(e.target.dataset.id));
      }
    });
  }
  document.getElementById("paperGrid")?.addEventListener("click", onPaperClick);
});

// ════════════════════════════════════════════════════════════
// EXPOSE TO WINDOW
// ════════════════════════════════════════════════════════════
window.renderProducts = renderProducts;
window.renderPaper = renderPaper;

export { renderProducts, renderPaper };
