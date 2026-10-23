// ============================================================
// index-fixes.js  –  A3M Print
// يُعرّف كل الدوال المفقودة في index.html:
//   openSidebar, closeSidebar, toggleSB, filterAndClose
//
// أضفه في HTML قبل </body>:
//   <script src="scripts/ui/index-fixes.js"></script>
// ============================================================

(function () {
  "use strict";

  // ══════════════════════════════════════════════════════════
  // §1 — SIDEBAR
  // ══════════════════════════════════════════════════════════

  window.openSidebar = function () {
    var sb = document.getElementById("sidebar");
    var ov = document.getElementById("sidebarOverlay");
    if (sb) { sb.classList.add("open"); sb.setAttribute("aria-hidden", "false"); }
    if (ov) ov.classList.add("open");
    document.body.classList.add("sidebar-open");
    document.body.style.overflow = "hidden";  // منع scroll خلف الـ overlay
  };

  window.closeSidebar = function () {
    var sb = document.getElementById("sidebar");
    var ov = document.getElementById("sidebarOverlay");
    if (sb) { sb.classList.remove("open"); sb.setAttribute("aria-hidden", "true"); }
    if (ov) ov.classList.remove("open");
    document.body.classList.remove("sidebar-open");
    document.body.style.overflow = "";
  };

  /** toggle sub-menu داخل السايدبار */
  window.toggleSB = function (el, id) {
    var sub = document.getElementById("sub-" + id);
    if (!sub) return;

    var isOpen = sub.classList.contains("open");

    // أغلق كل الـ sub-menus المفتوحة
    document.querySelectorAll(".sidebar-sub.open").forEach(function (s) {
      s.classList.remove("open");
      s.style.maxHeight = "";
    });
    document.querySelectorAll(".sidebar-item.active").forEach(function (i) {
      i.classList.remove("active");
    });
    document.querySelectorAll(".sidebar-arrow.rotated").forEach(function (a) {
      a.classList.remove("rotated");
    });

    // افتح الحالي إذا كان مغلقاً
    if (!isOpen) {
      sub.classList.add("open");
      sub.style.maxHeight = sub.scrollHeight + "px";
      el.classList.add("active");
      var arrow = el.querySelector(".sidebar-arrow");
      if (arrow) arrow.classList.add("rotated");
    }
  };

  /** فلتر المنتجات وإغلاق السايدبار */
  window.filterAndClose = function (type) {
    window.closeSidebar();

    // ابحث عن زر الفلتر المناسب
    var btn = document.getElementById("c-" + type)
           || document.querySelector("[data-cat='" + type + "']");

    if (typeof window.filterCat === "function") {
      window.filterCat(type, btn || null);
    } else if (typeof window.filterProducts === "function") {
      window.filterProducts(type);
    } else if (typeof window.setFilter === "function") {
      window.setFilter(type);
    } else {
      // Fallback: فعّل الزر يدوياً
      if (btn) btn.click();
    }

    // scroll للـ products section
    setTimeout(function () {
      var sec = document.getElementById("products") || document.querySelector(".products-section");
      if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 100);
  };

  // ── إغلاق السايدبار بـ Escape ──
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") window.closeSidebar();
  });

  // ══════════════════════════════════════════════════════════
  // §2 — PRICING FIX
  // المشكلة: inline <script> في index.html يُعيد تعريف
  // _a3mUpdatePrice على DOMContentLoaded ويُلغي نسخة
  // designer-patch.js (التي تشمل حجم العناصر)
  //
  // الحل: بعد DOMContentLoaded نُعيد تعريف النسخة الجيدة
  // ══════════════════════════════════════════════════════════

  function _goodPricingFn() {
    var el = document.getElementById("ds-price-val");
    if (!el) return;

    var C = window._A3MCanvas;
    if (!C) { el.textContent = "500 دج"; return; }

    var layers  = C.layers || [];
    var CW      = C.canvasW || 1200;
    var CH      = C.canvasH || 1200;
    var AREA    = CW * CH;

    var coverage  = 0;
    var hasImg    = false;
    var hasTxt    = false;
    var colors    = new Set();

    layers.forEach(function (l) {
      if (l.visible === false) return;

      // حجم العنصر (المهم جداً)
      var w = Math.abs(l.w || 0);
      var h = Math.abs(l.h || 0);

      if (l.type === "text") {
        hasTxt = true;
        w = w || (l.text || "").length * (l.fontSize || 40) * 0.6;
        h = h || (l.fontSize || 40) * 1.5;
      }
      if (l.type === "image" || l.type === "photo") hasImg = true;

      [l.fillColor, l.fill, l.strokeColor, l.color].forEach(function (c) {
        if (c) colors.add(c);
      });

      coverage += w * h;
    });

    var sizeFactor  = Math.round(Math.min(coverage / AREA, 1) * 1200);
    var colorAdd    = Math.round(Math.min(colors.size || 1, 10) / 2 * 60);
    var imageAdd    = hasImg ? 350 : 0;
    var textAdd     = hasTxt ? 120 : 0;
    var layerAdd    = Math.round(Math.max(0, layers.length - 2) * 40);

    var total = 500 + Math.min(
      sizeFactor + colorAdd + imageAdd + textAdd + layerAdd,
      2500
    );

    var cur = window.currency || localStorage.getItem("a3m_currency") || "DZD";
    var fmt = cur === "USD"
      ? "$" + (total / (window.DZD_PER_USD || 135)).toFixed(2)
      : total.toLocaleString("ar-DZ") + " دج";

    el.textContent   = fmt;
    el.style.color   = "#c9a84c";

    // إشعار الـ state
    if (window._a3mState) window._a3mState.set({ price: total });
    if (window.A3M && window.A3M.Bus) window.A3M.Bus.emit("pricing:updated", { total: total, fmt: fmt });
  }

  // الـ inline script يُشغَّل على DOMContentLoaded فيكتب فوق _a3mUpdatePrice
  // نحن نُعيد الكتابة بعده بـ 0ms (micro-queue بعد كل DOMContentLoaded handlers)
  window.addEventListener("load", function () {
    window._a3mUpdatePrice = _goodPricingFn;
    // أضف listener مباشر على الأحداث (بدلاً من window._a3mUpdatePrice الديناميكي)
    document.addEventListener("a3m:canvas-change", _goodPricingFn);
  });

  // تأمين إضافي: بعد 1.5 ثانية للتأكد
  setTimeout(function () {
    window._a3mUpdatePrice = _goodPricingFn;
  }, 1500);

  // ══════════════════════════════════════════════════════════
  // §3 — SIDEBAR CSS (إضافة حركة انسيابية إذا لم تكن موجودة)
  // ══════════════════════════════════════════════════════════

  (function () {
    if (document.getElementById("a3m-sidebar-fix-css")) return;
    var s = document.createElement("style");
    s.id = "a3m-sidebar-fix-css";
    s.textContent = [

      // ── حركة السايدبار ──
      "#sidebar {",
      "  transition: transform .28s cubic-bezier(.4,0,.2,1) !important;",
      "}",
      // ✅ FIX: السايدبار "sidebar-left" على اليسار في كل اللغات. translateX(100%) في RTL
      //    كان يرجّعه للشاشة وهو مغلق (يغطي الصفحة، خاصة في الهاتف).
      "#sidebar:not(.open) {",
      "  transform: translateX(-110%) !important;",
      "}",
      "#sidebar.open {",
      "  transform: translateX(0) !important;",
      "}",

      // ── overlay ──
      "#sidebarOverlay {",
      "  transition: opacity .28s !important;",
      "  opacity: 0 !important;",
      "  pointer-events: none !important;",
      "}",
      "#sidebarOverlay.open {",
      "  opacity: 1 !important;",
      "  pointer-events: auto !important;",
      "}",

      // ── sub-menus ──
      ".sidebar-sub {",
      "  max-height: 0 !important;",
      "  overflow: hidden !important;",
      "  transition: max-height .25s ease !important;",
      "}",
      ".sidebar-sub.open {",
      "  max-height: 400px !important;",
      "}",

      // ── سهم الـ accordion ──
      ".sidebar-arrow {",
      "  display: inline-block !important;",
      "  transition: transform .2s !important;",
      "}",
      ".sidebar-arrow.rotated {",
      "  transform: rotate(90deg) !important;",
      "}",

    ].join("\n");
    document.head.appendChild(s);
  })();

  console.log("%c✦ A3M index-fixes loaded ✓", "color:#c9a84c;font-weight:800");

})();
