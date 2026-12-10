// ============================================================
// data/data-loader.js  –  A3M Print
// يقرأ ملفات JSON ويعبّي window.PD, window.T, window.BL, ...
// يُحمَّل كـ <script type="module"> في index.html
// ============================================================

// المنتجات والأسعار من لوحة الإدارة (Firestore catalog/main)، لو انحفظت هناك
import { cachedCatalog, fetchCatalog, applyCatalog, loadCatalogImages } from "./catalog-live.js";

// مسار مجلد data — يتكيّف تلقائياً حسب موقع الصفحة
const IN_PAGES = window.location.pathname.includes("/pages/");
const DATA_BASE = IN_PAGES ? "../scripts/data/" : "scripts/data/";

// نحاول 3 مرات (شبكة الجوال تنقطع أحياناً) قبل ما نستسلم
async function fetchJSON(filename, tries = 3) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(DATA_BASE + filename, i ? { cache: "no-store" } : undefined);
      if (!res.ok) throw new Error(`Failed to load ${filename}: ${res.status}`);
      return await res.json();
    } catch (e) {
      if (i >= tries - 1) throw e;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
}

// لو المنتجات ما تحمّلت: شريط ظاهر فيه زر إعادة المحاولة، بدل صفحة فاضية بدون سبب
function showLoadError() {
  if (document.getElementById("a3m-load-error")) return;
  const lang = (localStorage.getItem("a3m_lang") || document.documentElement.lang || "ar").slice(0, 2);
  const TXT = {
    ar: ["تعذّر تحميل المنتجات. تأكد من الإنترنت.", "↻ إعادة المحاولة"],
    en: ["Couldn't load the products. Check your connection.", "↻ Try again"],
    fr: ["Impossible de charger les produits. Vérifiez votre connexion.", "↻ Réessayer"],
  };
  const [msg, label] = TXT[lang] || TXT.ar;
  const bar = document.createElement("div");
  bar.id = "a3m-load-error";
  bar.setAttribute("role", "alert");
  bar.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483000;display:flex;gap:.75rem;align-items:center;justify-content:center;flex-wrap:wrap;padding:.7rem 1rem;background:#7f1d1d;color:#fff;font:700 14px/1.5 Cairo,system-ui,sans-serif;text-align:center";
  const text = document.createElement("span");
  text.textContent = msg;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = label;
  btn.style.cssText = "font:inherit;cursor:pointer;border:1px solid rgba(255,255,255,.6);background:transparent;color:#fff;border-radius:8px;padding:.2rem .8rem";
  btn.onclick = () => location.reload();
  bar.append(text, btn);
  (document.body || document.documentElement).appendChild(bar);
}

async function loadAllData() {
  let products, translations, badges, papers, prints;
  try {
    [products, translations, badges, papers, prints] = await Promise.all([
      fetchJSON("products.json"),
      fetchJSON("translations.json"),
      fetchJSON("badges.json"),
      fetchJSON("papers.json"),
      fetchJSON("prints.json"),
    ]);
  } catch (err) {
    console.error("✕ A3M data load error:", err);
    showLoadError();
    return;
  }
  try {

    // ── PD: مصفوفة المنتجات ──────────────────────────────────
    window.PD = products;

    // ── T: الترجمات (prods تبقى array كما هي) ────────────────
    window.T = translations;

    // ── BL: الـ badges ────────────────────────────────────────
    window.BL = badges;

    // ── PAPERS: أحجام الورق ──────────────────────────────────
    window.PAPERS = papers;

    // ── PRINTS: أنواع الطباعة ────────────────────────────────
    window.PRINTS = prints;

    // ── PROD_IMGS: بناء الصور من products.json ───────────────
    // كل منتج فيه "imgs" مباشرة — نبنيها كـ object مفتاحه الـ id
    window.PROD_IMGS = {};
    products.forEach(p => {
      if (p.imgs && p.imgs.length) {
        window.PROD_IMGS[p.id] = p.imgs;
      }
    });

    // ── window.PRODUCTS (للتوافق مع cart.js القديم) ──────────
    window.PRODUCTS = products.map(p => ({
      id:    p.id,
      name:  p.emoji + " " + p.id,
      price: p.price,
      category: p.cat,
      image: p.imgs?.[0] || "",
      qualityAlert: false,
      sizes:  p.sizes || [],
      emoji:  p.emoji,
      old:    p.old,
      badge:  p.badge,
      bt:     p.bt,
    }));

    // ── آخر نسخة من لوحة الإدارة محفوظة في المتصفح: نطبّقها فوراً ──
    const cached = cachedCatalog();
    if (cached) {
      try { applyCatalog(cached); }
      catch (e) { console.warn("A3M catalog cache:", e); }
    }

    // ── أطلق event: البيانات جاهزة ────────────────────────────
    // العلامة تخلّي أي سكربت يتحمّل متأخراً يعرف إن الحدث فات
    window._a3mDataReady = true;
    window.dispatchEvent(new Event("a3m-data-ready"));
    console.log("✦ A3M data loaded:", window.PD.length, "products", cached ? "(catalog v" + cached.version + ")" : "(json)");

    // ── طبّق اللغة المحفوظة بعد تحميل البيانات ───────────────
    const savedLang = localStorage.getItem("a3m_lang") || "ar";
    if (typeof window.applyLang === "function") {
      window.applyLang(savedLang);
    }

    // ── ارسم المنتجات ─────────────────────────────────────────
    if (typeof window.renderProducts === "function") {
      window.renderProducts(window.currentCat || "all");
    }

    refreshCatalog(cached);

  } catch (err) {
    console.error("✕ A3M data setup error:", err);
  }
}

// ── نسأل Firestore عن نسخة أحدث من اللي طبّقناها ─────────────
function rerender() {
  if (typeof window.renderProducts === "function") window.renderProducts(window.currentCat || "all");
  window.dispatchEvent(new Event("a3m-catalog-updated"));
}
async function refreshCatalog(cached) {
  let live;
  try { live = await fetchCatalog(); }
  catch (e) { console.warn("A3M catalog:", e.message || e); live = cached; }
  if (!live) {
    // المستند انحذف من اللوحة: نرجع لملفات JSON مع التحميل الجاي (الكاش انمسح)
    return;
  }
  if (!cached || live.version !== cached.version) {
    applyCatalog(live);
    rerender();
    console.log("✦ A3M catalog v" + live.version);
  }
  if (await loadCatalogImages(live)) { applyCatalog(live); rerender(); }
}

// تحميل فوري
loadAllData();
