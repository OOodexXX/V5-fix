// ============================================================
// store/products.js  –  A3M Print  –  Product rendering
// ✅ FIX 1: import path "./utils/formatters.js" → "../utils/formatters.js"
// ✅ FIX 2: disc → discPct (اسم الدالة الصحيح في formatters.js)
// ============================================================

import { fmtPrice, discPct } from "../utils/formatters.js";

// ════════════════════════════════════════════════════════════
// RENDER PRODUCTS GRID
// ════════════════════════════════════════════════════════════

function renderProducts(cat) {
  if (cat !== undefined) window.currentCat = cat;
  const useCat = window.currentCat || "all";
  const PD = window.PD;
  const t  = window.T?.[window.currentLang || "en"];
  const bl = window.BL?.[window.currentLang || "en"];
  if (!PD || !t) { setTimeout(() => renderProducts(useCat), 100); return; }

  const paperSection = document.getElementById("paperSection");
  const grid = document.getElementById("grid");
  if (!grid) return;

  if (useCat === "paper") {
    if (paperSection) paperSection.style.display = "block";
    grid.innerHTML = "";
    renderPaper();
    return;
  }
  if (paperSection) paperSection.style.display = "none";

  const CAT_ALIASES = { hat: ["hat","cap"], mug: ["mug","mugs"] };
  const matchCat = (p) => {
    if (useCat === "all") return true;
    const aliases = CAT_ALIASES[useCat] || [useCat];
    return aliases.includes(p.cat);
  };

  const list = PD.filter(matchCat);
  grid.innerHTML = list.map(function(p) {
    const info   = t.prods?.[p.id] || { n: p.emoji, s: "", desc: "" };
    const onSale = p.old > 0;
    const d      = discPct(p.price, p.old);
    const bTxt   = p.badge && bl ? (bl[p.badge] || "") : "";
    const imgs   = window.PROD_IMGS?.[p.id];
    const hasImg = imgs && imgs.length > 0;

    // Badge color
    const bClrMap = { "badge-gold": "#c9a84c", "badge-accent": "#2563eb" };
    const bClr    = bClrMap[p.bt] || "#7c3aed";

    // Image or emoji
    let imgHtml = "";
    if (hasImg) {
      imgHtml = "<img src='" + imgs[0] + "' class='a3m-prod-photo' loading='lazy'"
        + " onerror=\"this.style.display='none';this.nextElementSibling.style.display='flex'\"/>"
        + "<span class='a3m-prod-emoji-fb' style='display:none;font-size:3.5rem'>" + p.emoji + "</span>";
    } else {
      imgHtml = "<span style='font-size:3.5rem;line-height:1'>" + p.emoji + "</span>";
    }

    // Badge
    let badgeHtml = bTxt
      ? "<div class='a3m-badge' style='background:" + bClr + "'>" + bTxt + "</div>"
      : "";

    // Sale ribbon
    let ribbonHtml = onSale
      ? "<div class='a3m-sale-ribbon'>-" + d + "</div>"
      : "";

    // Old price
    let oldHtml = onSale
      ? "<span class='a3m-old'>" + fmtPrice(p.old) + "</span>"
      : "";

    // Stars — ✅ تظهر فقط إذا المنتج عنده تقييم حقيقي في products.json (rating 1-5 + reviews)
    //    كانت 5 نجوم ثابتة لكل منتج، وهذا يبان مزيف للزبون
    const rating = Number(p.rating);
    const starsHtml = rating > 0
      ? "★".repeat(Math.round(rating)) + "☆".repeat(5 - Math.round(rating)) + (p.reviews ? " <span class='a3m-prod-rev'>(" + Number(p.reviews) + ")</span>" : "")
      : "";

    return "<div class='product-card a3m-prod-card" + (onSale ? " on-sale" : "") + "'"
      + " onclick='openProdModal(" + p.id + ")'>"
      + "<div class='product-img a3m-prod-img'>"
        + imgHtml
        + badgeHtml
        + ribbonHtml
        + "<button class='a3m-quick-add' onclick='event.stopPropagation();quickAdd(" + p.id + ")'>"
          + "<svg width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.5'>"
          + "<path d='M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z'/>"
          + "<line x1='3' y1='6' x2='21' y2='6'/><path d='M16 10a4 4 0 01-8 0'/>"
          + "</svg> " + (t.addToCartShort || "ADD")
        + "</button>"
      + "</div>"
      + "<div class='product-info a3m-prod-info'>"
        + "<div class='product-name a3m-prod-name'>" + info.n + "</div>"
        + (info.s ? "<div class='product-sub a3m-prod-sub'>" + info.s + "</div>" : "")
        + (starsHtml ? "<div class='a3m-prod-stars'>" + starsHtml + "</div>" : "")
        + "<div class='product-footer a3m-prod-footer'>"
          + "<div class='a3m-prod-prices'>"
            + oldHtml
            + "<span class='product-price a3m-price'>" + fmtPrice(p.price) + "</span>"
          + "</div>"
          + "<button class='add-btn a3m-add-btn' onclick='event.stopPropagation();quickAdd(" + p.id + ")'>"
            + "+ سلة"
          + "</button>"
        + "</div>"
      + "</div>"
    + "</div>";
  }).join("");

  // Inject premium CSS once
  if (!document.getElementById("a3m-prod-css")) {
    const s = document.createElement("style");
    s.id = "a3m-prod-css";
    s.textContent = [
      ".a3m-prod-card{background:var(--bg2,#111827);border:1px solid rgba(255,255,255,.07);border-radius:18px;overflow:hidden;transition:transform .25s,box-shadow .25s,border-color .25s;cursor:pointer;position:relative;}",
      ".a3m-prod-card:hover{transform:translateY(-6px);box-shadow:0 20px 50px rgba(0,0,0,.4);border-color:rgba(37,99,235,.3);}",
      ".a3m-prod-img{position:relative;aspect-ratio:1/1;overflow:hidden;background:var(--bg3,#1e293b);display:flex;align-items:center;justify-content:center;}",
      ".a3m-prod-photo{width:100%;height:100%;object-fit:cover;transition:transform .4s ease;}",
      ".a3m-prod-card:hover .a3m-prod-photo{transform:scale(1.06);}",
      ".a3m-prod-emoji-fb{width:100%;height:100%;display:flex;align-items:center;justify-content:center;}",
      ".a3m-badge{position:absolute;top:10px;right:10px;color:#fff;font-size:10px;font-weight:800;padding:3px 10px;border-radius:20px;letter-spacing:.4px;text-transform:uppercase;box-shadow:0 2px 8px rgba(0,0,0,.3);}",
      ".a3m-sale-ribbon{position:absolute;top:10px;left:10px;background:#ef4444;color:#fff;font-size:10px;font-weight:900;padding:3px 8px;border-radius:6px;}",
      ".a3m-quick-add{position:absolute;bottom:0;left:0;right:0;background:linear-gradient(135deg,rgba(29,78,216,.92),rgba(37,99,235,.92));color:#fff;border:none;padding:10px;font-size:12px;font-weight:800;cursor:pointer;font-family:'Cairo',sans-serif;display:flex;align-items:center;justify-content:center;gap:.4rem;transform:translateY(100%);transition:transform .25s ease;}",
      ".a3m-prod-card:hover .a3m-quick-add{transform:translateY(0);}",
      ".a3m-prod-info{padding:.85rem 1rem .95rem;}",
      ".a3m-prod-name{font-size:13.5px;font-weight:800;color:var(--txt,#f1f5f9);margin-bottom:.15rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
      ".a3m-prod-sub{font-size:11.5px;color:rgba(148,163,184,.6);font-weight:600;margin-bottom:.3rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
      ".a3m-prod-stars{font-size:11px;color:#f59e0b;margin-bottom:.45rem;}",
      ".a3m-prod-footer{display:flex;align-items:center;justify-content:space-between;gap:.5rem;}",
      ".a3m-prod-prices{display:flex;flex-direction:column;}",
      ".a3m-old{font-size:11px;color:rgba(148,163,184,.4);text-decoration:line-through;font-weight:600;}",
      ".a3m-price{font-size:15px;font-weight:900;color:var(--gold,#c9a84c);}",
      ".a3m-add-btn{background:linear-gradient(135deg,#1d4ed8,#2563eb);color:#fff;border:none;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:800;cursor:pointer;font-family:'Cairo',sans-serif;transition:.2s;white-space:nowrap;box-shadow:0 3px 10px rgba(37,99,235,.35);}",
      ".a3m-add-btn:hover{background:#1e40af;transform:translateY(-1px);}",
      ".products-grid{display:grid !important;grid-template-columns:repeat(auto-fill,minmax(210px,1fr)) !important;gap:1.1rem !important;}",
      "@media(max-width:600px){.products-grid{grid-template-columns:repeat(2,1fr) !important;gap:.7rem !important;}.a3m-quick-add{transform:translateY(0) !important;font-size:11px;padding:8px;}}"
    ].join("");
    document.head.appendChild(s);
  }
}

// ════════════════════════════════════════════════════════════
// RENDER PAPER SECTION
// ════════════════════════════════════════════════════════════

function renderPaper() {
  const t  = window.T?.[window.currentLang || "en"];
  const PA = window.PAPERS;
  if (!t || !PA) return;
  const paperSub = document.getElementById("paperSub");
  if (paperSub) paperSub.textContent = t.paperSub || "";
  const paperGrid = document.getElementById("paperGrid");
  if (!paperGrid) return;
  paperGrid.innerHTML = PA.map(p => `
    <div class="paper-card">
      <div style="position:absolute;top:.7rem;right:.7rem;opacity:.1;font-size:1.8rem">${p.icon}</div>
      <div class="paper-size">${p.size}</div>
      <div class="paper-dims">${p.dims}</div>
      <div class="paper-use">${p.use}</div>
      <div class="paper-price">${fmtPrice(p.price)}</div>
      <button class="paper-order-btn" onclick="addPaperToCart('${p.size}',${p.price})">
        ${t.orderPaper || "Order"}
      </button>
    </div>`).join("");
}

// ════════════════════════════════════════════════════════════
// SWAP REAL IMAGES INTO GRID
// ════════════════════════════════════════════════════════════

function applyRealImages() {
  document.querySelectorAll(".product-card").forEach(card => {
    const m = (card.getAttribute("onclick") || "").match(/openProdModal\((\d+)\)/);
    if (!m) return;
    const id   = parseInt(m[1]);
    const imgs = window.PROD_IMGS?.[id];
    if (imgs) {
      const sp = card.querySelector(".product-img span");
      if (sp) {
        const img = document.createElement("img");
        img.src = imgs[0]; img.className = "prod-img-thumb"; img.alt = "";
        sp.replaceWith(img);
      }
    }
  });
}

// ════════════════════════════════════════════════════════════
// EXPOSE TO WINDOW
// ════════════════════════════════════════════════════════════

window.renderProducts  = renderProducts;
window.renderPaper     = renderPaper;
window.applyRealImages = applyRealImages;

export { renderProducts, renderPaper };
