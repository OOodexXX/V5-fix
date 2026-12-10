// ============================================================
// store/cart.js  –  A3M Print  –  السلة + المودال
// ✅ FIX: disc → discPct (اسم الدالة الصحيح في formatters.js)
// ============================================================

import { fmtPrice, discPct } from "../utils/formatters.js";
import { showToast, esc }      from "../utils/helpers.js";
// أكواد الخصم من Firestore (ما فيه أكواد داخل الكود) + نفس معادلة المجموع في صفحة الدفع والقواعد
import { checkDiscountCode, calcTotals } from "../services/discounts.js";

// ── State ─────────────────────────────────────────────────────
const CART_KEY       = "a3m_cart";

let cart                = JSON.parse(localStorage.getItem(CART_KEY)) || [];
let currentModalProduct = null;
let modalQty            = 1;
let selectedSize        = "";
let activeDiscount      = null;

Object.defineProperty(window, "cart", {
  get() { return cart; },
  set(v) { cart = v; },
  configurable: true,
});

// ── Persist ───────────────────────────────────────────────────

function saveCart() {
  const toSave = cart.map(({ img, ...rest }) => rest);
  localStorage.setItem(CART_KEY, JSON.stringify(toSave));
}

// ── أسعار السلة = أسعار الكتالوج الحالية ───────────────────────
// لو المالك غيّر السعر من اللوحة، المنتج اللي في سلة الزبون ياخذ السعر الجديد.
// التصاميم الخاصة (isCustom) سعرها من المصمم، ما نلمسها.
function repriceCart() {
  const PD = window.PD, PA = window.PAPERS;
  if (!Array.isArray(PD) || !cart.length) return;
  let changed = false;
  for (const it of cart) {
    if (it.isCustom) continue;
    const id = String(it.id);
    let price = null, m;
    if ((m = /^paper-(.+)$/.exec(id))) price = (PA || []).find((p) => String(p.size) === m[1])?.price ?? null;
    else if ((m = /^(\d+)(?:-.*)?$/.exec(id))) price = PD[Number(m[1])]?.price ?? null;
    price = Number(price);
    if (price > 0 && price !== Number(it.price)) { it.price = price; changed = true; }
  }
  if (changed) { saveCart(); updateCart(); }
}
window.addEventListener("a3m-data-ready", repriceCart);
window.addEventListener("a3m-catalog-updated", repriceCart);

// ── Paper add ─────────────────────────────────────────────────

function addPaperToCart(size, price) {
  const key = "paper-" + size;
  const ex  = cart.find(i => i.id === key);
  if (ex) ex.qty++;
  else cart.push({ id: key, name: `Print ${size}`, emoji: "📄", price, qty: 1 });
  saveCart(); updateCart();
  showToast(window.T?.[window.currentLang]?.toastAdded || "Added ✦");
}

// ── Quick add / add to cart ───────────────────────────────────

function quickAdd(id) {
  const PD = window.PD;
  const t  = window.T?.[window.currentLang || "en"];
  if (!PD) return;
  const p    = PD[id];
  const info = t?.prods?.[id] || { n: p.emoji };
  const ex   = cart.find(i => i.id === id);
  // Store first product image URL for cart display
  const rawImg = window.PROD_IMGS?.[id]?.[0] || null;
  // Normalize path — always store relative to root (no ../)
  const imgUrl = rawImg && !rawImg.startsWith("data:") ? rawImg.replace(/^\.\.\//, '') : null;
  if (ex) ex.qty++;
  else cart.push({ id, name: info.n, emoji: p.emoji, price: p.price, qty: 1, imgUrl });
  saveCart(); updateCart();
  showToast(t?.toastAdded || "Added ✦");
}

function addToCart(id) { quickAdd(id); }

// ── Product modal ─────────────────────────────────────────────

function openProdModal(id) {
  const PD = window.PD;
  const t  = window.T?.[window.currentLang || "en"];
  if (!PD || !t) return;
  const p = PD[id];
  if (!p) return;
  const info = t.prods?.[id] || { n: p.emoji, s: "", desc: "" };
  currentModalProduct = p;
  modalQty    = 1;
  selectedSize = "";

  const s = (elId, val) => { const el = document.getElementById(elId); if (el) el.textContent = val; };
  s("modalHeadTitle", t.modalHead  || "Product Details");
  s("modalTitle",     info.n);
  s("modalSub",       info.s);
  s("modalPrice",     fmtPrice(p.price));
  s("modalOld",       p.old ? fmtPrice(p.old) : "");
  s("modalDisc",      p.old ? "-" + discPct(p.price, p.old) : ""); // ✅ FIX: كان disc()
  s("modalDesc",      info.desc || "");

  // التقييم: فقط من بيانات حقيقية (products.json: rating + reviews)
  const rating = Math.round(Number(p.rating) || 0);
  const starsRow = document.getElementById("modalStarsRow");
  if (starsRow) starsRow.style.display = rating > 0 ? "" : "none";
  s("modalStars",   rating > 0 ? "★".repeat(rating) + "☆".repeat(5 - rating) : "");
  s("modalReviews", p.reviews ? "(" + Number(p.reviews) + " تقييم)" : "");
  s("modalQty",       "1");
  s("modalAddBtn",    t.addToCart  || "Add to Cart");
  s("qtyLabelM",      t.qtyLabelM  || "QTY");
  s("sizeLabel",      t.sizeLabel  || "SIZE");
  s("totalLabel",     t.totalLabel || "Total");

  // ── Images ──
  const imgEl = document.getElementById("modalImg");
  if (imgEl) {
    const imgs = window.PROD_IMGS?.[id];
    if (imgs?.length) {
      imgEl.innerHTML = `<img src="${imgs[0]}" style="width:100%;height:100%;object-fit:contain;border-radius:8px"/>`;
      if (imgs.length > 1) {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;gap:.4rem;margin-top:.5rem;flex-wrap:wrap";
        imgs.forEach((src, i) => {
          const thumb = document.createElement("img");
          thumb.src = src;
          thumb.style.cssText = `width:44px;height:44px;border-radius:6px;cursor:pointer;object-fit:cover;border:2px solid ${i === 0 ? "var(--accent)" : "transparent"}`;
          thumb.onclick = () => {
            imgEl.querySelector("img").src = src;
            row.querySelectorAll("img").forEach(x => x.style.borderColor = "transparent");
            thumb.style.borderColor = "var(--accent)";
          };
          row.appendChild(thumb);
        });
        imgEl.appendChild(row);
      }
    } else {
      imgEl.textContent = p.emoji;
    }
  }

  // ── Sizes ──
  const sw = document.getElementById("sizesWrap");
  if (sw) {
    if (p.sizes?.length) {
      sw.style.display = "block";
      const sr = document.getElementById("sizesRow");
      if (sr) sr.innerHTML = p.sizes.map(s =>
        `<span class="size-chip" onclick="selectSize('${s}',this)">${s}</span>`
      ).join("");
    } else {
      sw.style.display = "none";
    }
  }

  updateModalTotal();
  document.getElementById("prodModal")?.classList.add("open");
}

function updateModalTotal() {
  if (!currentModalProduct) return;
  const el = document.getElementById("modalTotalVal");
  if (el) el.textContent = fmtPrice(currentModalProduct.price * modalQty);
}

function selectSize(s, el) {
  selectedSize = s;
  document.querySelectorAll(".size-chip").forEach(c => c.classList.remove("active"));
  el.classList.add("active");
}

function closeProdModal() {
  document.getElementById("prodModal")?.classList.remove("open");
}

function changeModalQty(d) {
  modalQty = Math.max(1, modalQty + d);
  const el = document.getElementById("modalQty");
  if (el) el.textContent = modalQty;
  updateModalTotal();
}

function addToCartFromModal() {
  if (!currentModalProduct) return;
  const p    = currentModalProduct;
  const t    = window.T?.[window.currentLang || "en"];
  const info = t?.prods?.[p.id] || { n: p.emoji };
  const key   = p.id + (selectedSize ? "-" + selectedSize : "");
  const label = info.n + (selectedSize ? ` (${selectedSize})` : "");
  const rawImg2 = window.PROD_IMGS?.[p.id]?.[0] || null;
  const imgUrl = rawImg2 && !rawImg2.startsWith("data:") ? rawImg2.replace(/^\.\.\//, '') : null;
  const ex = cart.find(i => i.id === key);
  if (ex) ex.qty += modalQty;
  else cart.push({ id: key, name: label, emoji: p.emoji, price: p.price, qty: modalQty, imgUrl });
  saveCart(); updateCart(); closeProdModal();
  showToast(t?.toastAdded || "Added ✦");
}

// ── Cart panel render ─────────────────────────────────────────

function updateCart() {
  const t     = window.T?.[window.currentLang || "en"];
  const count = cart.reduce((s, i) => s + i.qty, 0);

  const ce = document.getElementById("cartCount");
  if (ce) { ce.textContent = count; ce.style.display = count > 0 ? "flex" : "none"; }

  const cartTitle = document.getElementById("cartTitle");
  if (cartTitle) cartTitle.textContent = t?.cartTitle || "🛒 Cart";

  const ie = document.getElementById("cartItems");
  const fe = document.getElementById("cartFooter");
  if (!ie) return;

  const ds = document.getElementById("discountSection");
  if (ds) ds.style.display = cart.length > 0 ? "block" : "none";

  if (!cart.length) {
    ie.innerHTML = `<div class="cart-empty">${t?.cartEmpty || "Your cart is empty"}</div>`;
    if (fe) fe.style.display = "none";
    return;
  }

  ie.innerHTML = cart.map((item, i) => {
    // item.imgUrl: base64 (custom design) OR relative path (product) OR null
    const idStr   = String(item.id);
    const numId   = parseInt(idStr);
    const imgs    = window.PROD_IMGS?.[item.id] || window.PROD_IMGS?.[numId];
    const prodImg = imgs?.[0];

    // imgUrl from custom design is base64 — use directly
    // imgUrl from product is relative path — keep as-is (root-relative)
    const thumb = item.imgUrl || prodImg || null;

    // Custom design badge
    const customBadge = item.isCustom
      ? `<div style="position:absolute;top:2px;right:2px;background:#7c3aed;color:#fff;font-size:8px;font-weight:800;padding:1px 5px;border-radius:4px;letter-spacing:.3px">مخصص</div>`
      : '';

    const visual = thumb
      ? `<div class="cart-item-emoji" style="position:relative;width:56px;height:56px;min-width:56px;border-radius:8px;overflow:hidden;padding:0;display:flex;align-items:center;justify-content:center;background:var(--bg3);flex-shrink:0">
           <img src="${esc(thumb)}" style="width:56px;height:56px;object-fit:cover;border-radius:8px;display:block"
             data-fb="${esc(item.emoji)}" onerror="var p=this.parentElement;p.style.fontSize='1.5rem';p.textContent=this.dataset.fb"/>
           ${customBadge}
         </div>`
      : `<div class="cart-item-emoji">${esc(item.emoji)}</div>`;
    return `<div class="cart-item">
      ${visual}
      <div class="cart-item-info">
        <div class="cart-item-name">${esc(item.name)}</div>
        <div class="cart-item-price">${fmtPrice(item.price * item.qty)}</div>
        <div class="cart-item-qty">
          <button onclick="cartQty(${i},-1)">−</button>
          <span class="cart-qty-val">${item.qty}</span>
          <button onclick="cartQty(${i},1)">+</button>
        </div>
      </div>
      <button class="cart-item-remove" onclick="removeFromCart(${i})">✕</button>
    </div>`;
  }).join("");

  if (fe) fe.style.display = "block";
  const ctl = document.getElementById("cartTotalLabel");
  if (ctl && t) ctl.textContent = t.cartTotal || "Total";
  refreshCartTotal();
  const cBtn = document.getElementById("checkoutBtn");
  if (cBtn && t) cBtn.textContent = t.checkout || "Checkout →";
}

function cartQty(i, d) {
  cart[i].qty = Math.max(1, cart[i].qty + d);
  saveCart(); updateCart();
}

function removeFromCart(i) {
  cart.splice(i, 1);
  saveCart(); updateCart();
}

// ── Cart panel open/close ─────────────────────────────────────

function openCart() {
  document.getElementById("cartPanel")?.classList.add("open");
  document.getElementById("cartOverlay")?.classList.add("open");
}

function closeCart() {
  document.getElementById("cartPanel")?.classList.remove("open");
  document.getElementById("cartOverlay")?.classList.remove("open");
}

function checkout() {
  const t = window.T?.[window.currentLang || "en"];
  showToast(t?.toastCheckout || "Redirecting...");
  setTimeout(() => {
    window.ROUTES?.checkout?.() || (window.location.href = "pages/checkout.html");
  }, 600);
}

// ── Discount ──────────────────────────────────────────────────

const DISC_TXT = {
  ok:    { ar: "✦ خصم {0}% مطبّق", en: "✦ {0}% off applied", fr: "✦ Remise de {0}% appliquée" },
  bad:   { ar: "✕ كود غير صالح", en: "✕ Invalid code", fr: "✕ Code invalide" },
  check: { ar: "… جاري التحقق", en: "… Checking", fr: "… Vérification" },
  net:   { ar: "⚠️ تعذّر التحقق، حاول لاحقاً", en: "⚠️ Couldn't check the code, try later", fr: "⚠️ Vérification impossible, réessayez" },
};
const discTxt = (k, v) => {
  const l = document.documentElement.lang;
  return (DISC_TXT[k][l] || DISC_TXT[k].ar).replace("{0}", v);
};

async function applyDiscount() {
  const inp = document.getElementById("discountInput");
  const msg = document.getElementById("discountMsg");
  if (!inp || !msg) return;
  const code = inp.value.trim().toUpperCase();
  if (!code) return;
  msg.innerHTML = `<span class="discount-badge">${discTxt("check")}</span>`;
  let r;
  try { r = await checkDiscountCode(code); }
  catch (e) {
    console.warn("discount check:", e?.code || e);
    msg.innerHTML = `<span class="discount-badge error">${discTxt("net")}</span>`;
    return;
  }
  if (r.valid) {
    activeDiscount = { pct: r.pct, code: r.code };
    try { sessionStorage.setItem("a3m_disc_code", r.code); } catch (e) {}
    msg.innerHTML  = `<span class="discount-badge">${discTxt("ok", r.pct)}</span>`;
    refreshCartTotal();
    showToast(`${r.code}: -${r.pct}% ✦`);
  } else {
    activeDiscount = null;
    try { sessionStorage.removeItem("a3m_disc_code"); } catch (e) {}
    msg.innerHTML  = `<span class="discount-badge error">${discTxt("bad")}</span>`;
    refreshCartTotal();
  }
}

function refreshCartTotal() {
  if (!cart.length) return;
  const t     = calcTotals(cart, activeDiscount ? activeDiscount.pct : 0);
  const raw   = t.sub, bulk = t.bulk, final = t.tot;
  const el    = document.getElementById("cartTotalVal");
  if (!el) return;
  if (activeDiscount || bulk > 0) {
    el.innerHTML = `<span style="text-decoration:line-through;font-size:.85rem;opacity:.55;margin-right:.3rem">${fmtPrice(raw)}</span><span style="color:var(--gold)">${fmtPrice(final)}</span>`;
  } else {
    el.textContent = fmtPrice(raw);
  }
}

// ── Window exports ────────────────────────────────────────────
Object.assign(window, {
  addPaperToCart, addToCart, quickAdd,
  openProdModal, closeProdModal, changeModalQty,
  addToCartFromModal, selectSize,
  updateCart, cartQty, removeFromCart,
  openCart, closeCart, checkout,
  applyDiscount, refreshCartTotal, saveCart,
});

export { cart, saveCart, updateCart, addToCart, quickAdd, openCart, closeCart, applyDiscount, refreshCartTotal };

// ── Init ──────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  updateCart();
});
