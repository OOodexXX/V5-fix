// ============================================================
// designer-patch.js  –  A3M Print Designer
// الإصدار النهائي الموحد — يدمج v5 + v6 + v7
//
// يُحمَّل مرة واحدة فقط في HTML، بعد designer-publish-patch.js:
//   <script src="scripts/designer/designer-patch.js"></script>
//
// يُغطي:
//  • CSS: توبار، export dropdown، pointer-events، z-index
//  • الترجمة الكاملة (ar/en/fr) — تتجاوز applyDesignerI18n
//  • التسعير المبني على حجم العناصر
//  • حفظ/استعادة التصاميم في localStorage
//  • مودال تصاميمي + استكشاف + طلب
//  • حل اختفاء أزرار الزوم عند التكبير
//  • قائمة كليك يمين على كامل الـ workspace
//  • إعادة ربط كل أزرار التوبار
//  • Ctrl+S للحفظ
// ============================================================

(function (window, document) {
  "use strict";

  // ── حماية من التحميل المزدوج ──
  if (window._a3mPatchLoaded) return;
  window._a3mPatchLoaded = true;

  // ══════════════════════════════════════════════════════════
  // §0 — CONSTANTS
  // ══════════════════════════════════════════════════════════

  var Z = 2147483647;          // أعلى z-index ممكن
  var SAVE_KEY = "a3m_saved_designs";
  var MAX_SAVES = 20;

  // ══════════════════════════════════════════════════════════
  // §1 — CSS (حقن مرة واحدة — يجمع كل التصحيحات)
  // ══════════════════════════════════════════════════════════

  function injectCSS() {
    if (document.getElementById("a3m-patch-css")) return;
    var s = document.createElement("style");
    s.id = "a3m-patch-css";
    s.textContent = [

      // ── التوبار: فوق كل شيء، overflow visible للـ dropdown ──
      ".designer-topbar{position:relative!important;z-index:10500!important;overflow:visible!important;pointer-events:auto!important;}",
      ".designer-topbar *,.designer-topbar-right *{pointer-events:auto!important;}",
      ".designer-topbar-left{display:none!important;}",

      // ── Export dropdown ──
      ".ds-export-menu{position:relative!important;overflow:visible!important;z-index:10600!important;}",
      ".ds-export-dd{position:absolute!important;top:calc(100% + 4px)!important;right:0!important;left:auto!important;",
      "  z-index:"+Z+"!important;min-width:180px!important;background:#0d1225!important;",
      "  border:1px solid rgba(124,58,237,.3)!important;border-radius:12px!important;padding:6px!important;",
      "  box-shadow:0 16px 48px rgba(0,0,0,.7)!important;display:none;}",
      ".ds-export-menu:hover .ds-export-dd,.ds-export-menu:focus-within .ds-export-dd{display:block!important;}",

      // ── Modals داخل الديزاينر ──
      ".a3m-inner-modal{position:fixed!important;inset:0!important;z-index:"+Z+"!important;",
      "  display:flex!important;align-items:center!important;justify-content:center!important;",
      "  background:rgba(0,0,0,.82)!important;backdrop-filter:blur(12px)!important;",
      "  font-family:'Cairo',sans-serif!important;}",
      "#dsSettingsModal,#ds-publish-modal{z-index:"+Z+"!important;}",
      "#dsToast{z-index:"+Z+"!important;}",

      // ── Workspace: لا تحجب التوبار ──
      ".designer-workspace,.designer-canvas-wrap,#designerWorkspace{z-index:1!important;}",

      // ── Context menus ──
      "#a3m-ctx-menu,#a3m-ws-ctx-menu{z-index:"+Z+"!important;font-family:'Cairo',sans-serif!important;}",

      // ── Zoom controls: ثابتة، لا تختفي عند الزوم ──
      ".ds-zoom-controls{position:fixed!important;top:auto!important;bottom:14px!important;left:50%!important;",
      "  transform:translateX(-50%)!important;z-index:10500!important;",
      "  display:flex!important;align-items:center!important;gap:2px!important;",
      "  background:rgba(13,18,37,.92)!important;border:1px solid rgba(124,58,237,.25)!important;",
      "  border-radius:10px!important;padding:4px 6px!important;",
      "  box-shadow:0 4px 20px rgba(0,0,0,.5)!important;backdrop-filter:blur(10px)!important;",
      "  pointer-events:auto!important;}",
      ".ds-zoom-btn{background:transparent!important;border:1px solid rgba(255,255,255,.1)!important;",
      "  color:#d1d5db!important;border-radius:6px!important;width:26px!important;height:26px!important;",
      "  font-size:14px!important;cursor:pointer!important;display:flex!important;",
      "  align-items:center!important;justify-content:center!important;",
      "  padding:0!important;line-height:1!important;transition:all .15s!important;}",
      ".ds-zoom-btn:hover{background:rgba(124,58,237,.2)!important;border-color:rgba(124,58,237,.4)!important;color:#fff!important;}",
      "#dsZoomVal{font-size:11px!important;color:#9ca3af!important;font-family:monospace!important;",
      "  min-width:36px!important;text-align:center!important;padding:0 3px!important;}",
      "body:not(.designer-open) .ds-zoom-controls{display:none!important;}",

      // ── Panel titles: إزالة uppercase ──
      ".d-panel-title,.d-panel-title span,.ds-acc-header,.ds-acc-header span{",
      "  text-transform:none!important;letter-spacing:normal!important;}",

      // ── أزرار الكانفاس الجانبية: مخفية — الرايت كليك بدلها ──
      ".ds-canvas-tools{display:none!important;}",

    ].join("\n");
    document.head.appendChild(s);
  }

  // ══════════════════════════════════════════════════════════
  // §2 — UTILITIES
  // ══════════════════════════════════════════════════════════

  /** قراءة اللغة الصحيحة من A3MSettings (وليس window.currentLang المعطوب) */
  function getLang() {
    try {
      var s = window.A3MSettings && window.A3MSettings.get && window.A3MSettings.get();
      if (s && s.lang) return s.lang;
      var saved = JSON.parse(localStorage.getItem("a3m_settings") || "{}");
      if (saved.lang) return saved.lang;
    } catch (e) {}
    return localStorage.getItem("a3m_lang") || "ar";
  }

  /** thumbnail مصغّر من الكانفاس */
  function getThumb() {
    var dc = document.getElementById("designCanvas");
    if (!dc) return "";
    try {
      var tc = document.createElement("canvas");
      tc.width = tc.height = 200;
      tc.getContext("2d").drawImage(dc, 0, 0, 200, 200);
      return tc.toDataURL("image/jpeg", 0.7);
    } catch (e) { return ""; }
  }

  /** قراءة/كتابة التصاميم المحفوظة */
  function getSaves() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY) || "[]"); } catch (e) { return []; }
  }
  function putSaves(arr) {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(arr.slice(0, MAX_SAVES))); } catch (e) {}
  }

  /** modal داخل #designerModal لضمان الظهور فوقه */
  function createModal(id, innerHTML) {
    var old = document.getElementById(id);
    if (old) old.remove();
    var wrap = document.createElement("div");
    wrap.id = id;
    wrap.className = "a3m-inner-modal";
    wrap.innerHTML = innerHTML;
    var target = document.getElementById("designerModal") || document.body;
    target.appendChild(wrap);
    wrap.addEventListener("click", function (e) { if (e.target === wrap) wrap.remove(); });
    return wrap;
  }

  /** إشعار toast */
  function toast(msg, type) {
    var t = document.getElementById("dsToast");
    if (t) {
      t.textContent = msg;
      t.className = "toast-msg show" + (type ? " toast-" + type : "");
      clearTimeout(t._tt);
      t._tt = setTimeout(function () { t.classList.remove("show"); }, 2600);
      return;
    }
    var el = document.createElement("div");
    el.textContent = msg;
    el.style.cssText = "position:fixed;bottom:2rem;left:50%;transform:translateX(-50%);"
      + "background:linear-gradient(135deg,#0d1225,#111827);"
      + "border:1px solid rgba(201,168,76,.3);color:#f1f5f9;"
      + "padding:.7rem 1.5rem;border-radius:12px;font-size:13px;"
      + "font-family:'Cairo',sans-serif;z-index:" + Z + ";"
      + "box-shadow:0 8px 30px rgba(0,0,0,.5);pointer-events:none";
    document.body.appendChild(el);
    setTimeout(function () {
      el.style.opacity = "0"; el.style.transition = "opacity .3s";
      setTimeout(function () { el.remove(); }, 300);
    }, 2500);
  }

  /** حقول الفورم */
  function _fld(id, type, label, placeholder, extra) {
    return '<div><label style="display:block;font-size:10px;font-weight:700;color:#475569;'
      + 'letter-spacing:.5px;text-transform:uppercase;margin-bottom:5px">' + label + '</label>'
      + '<input id="' + id + '" type="' + type + '" placeholder="' + placeholder + '" ' + (extra || "")
      + ' style="width:100%;box-sizing:border-box;background:#141d2e;border:1px solid rgba(255,255,255,.1);'
      + 'color:#f1f5f9;border-radius:9px;padding:.55rem .85rem;font-size:13px;font-family:inherit;outline:none"></div>';
  }
  function _fldSel(id) {
    var cities = ["الجزائر العاصمة","البليدة","وهران","قسنطينة","عنابة",
                  "سطيف","تيزي وزو","بجاية","مستغانم","باتنة","بسكرة","المدية","ولاية أخرى"];
    return '<div><label style="display:block;font-size:10px;font-weight:700;color:#475569;'
      + 'letter-spacing:.5px;text-transform:uppercase;margin-bottom:5px">الولاية</label>'
      + '<select id="' + id + '" style="width:100%;box-sizing:border-box;background:#141d2e;'
      + 'border:1px solid rgba(255,255,255,.1);color:#f1f5f9;border-radius:9px;'
      + 'padding:.55rem .85rem;font-size:13px;font-family:inherit;outline:none">'
      + '<option value="">اختر...</option>'
      + cities.map(function (c) { return "<option>" + c + "</option>"; }).join("")
      + "</select></div>";
  }

  // ══════════════════════════════════════════════════════════
  // §3 — TRANSLATION
  // ══════════════════════════════════════════════════════════

  var PANEL_MAP = {
    ar: { "نص":"نص","text":"نص","أشكال":"أشكال","shapes":"أشكال",
          "تحويل":"تحويل","transform":"تحويل","قوالب":"قوالب","templates":"قوالب",
          "الخلفية":"الخلفية","background":"الخلفية","صورة":"صورة","image":"صورة",
          "الطبقات":"الطبقات","layers":"الطبقات",
          "ai design":"AI تصميم","ai تصميم":"AI تصميم","الثيمة":"الثيمة" },
    en: { "نص":"Text","أشكال":"Shapes","تحويل":"Transform","قوالب":"Templates",
          "الخلفية":"Background","صورة":"Image","الطبقات":"Layers","ai تصميم":"AI Design",
          "text":"Text","shapes":"Shapes","transform":"Transform","templates":"Templates",
          "background":"Background","image":"Image","layers":"Layers" },
    fr: { "نص":"Texte","أشكال":"Formes","تحويل":"Transformation","قوالب":"Modèles",
          "الخلفية":"Arrière-plan","صورة":"Image","الطبقات":"Calques","ai تصميم":"Design IA" },
  };

  var LBL_MAP = {
    ar: { select:"اختيار",text:"نص",snap:"التصاق",grid:"شبكة",
          rect:"مستطيل",circle:"دائرة",tri:"مثلث",star:"نجمة",line:"خط","أشكال":"أشكال" },
    en: { select:"Select",text:"Text",snap:"Snap",grid:"Grid",
          rect:"Rect",circle:"Circle",tri:"Tri",star:"Star",line:"Line","أشكال":"Shapes" },
    fr: { select:"Sélect.",text:"Texte",snap:"Magn.",grid:"Grille",
          rect:"Rect.",circle:"Cercle",tri:"Triangle",star:"Étoile",line:"Ligne","أشكال":"Formes" },
  };

  var DATA_I18N = {
    ar: { settings:"إعدادات",back:"رجوع",cart:"سلة",order:"اطلب",
          export:"تصدير",publish:"نشر",preview3d:"3D",clear:"مسح" },
    en: { settings:"Settings",back:"Back",cart:"Cart",order:"Order",
          export:"Export",publish:"Publish",preview3d:"3D",clear:"Clear" },
    fr: { settings:"Paramètres",back:"Retour",cart:"Panier",order:"Cmd",
          export:"Exporter",publish:"Publier",preview3d:"3D",clear:"Effacer" },
  };

  /** الترجمة الكاملة — تُطبَّق بعد أي تحديث */
  function applyTranslation() {
    var dm = document.getElementById("designerModal");
    if (!dm) return;

    var lang = getLang();
    var pm   = PANEL_MAP[lang]  || PANEL_MAP.ar;
    var lm   = LBL_MAP[lang]    || LBL_MAP.ar;
    var di   = DATA_I18N[lang]  || DATA_I18N.ar;
    var cnt  = (window._A3MCanvas && window._A3MCanvas.layers)
               ? window._A3MCanvas.layers.length : 0;

    // ① عناوين الـ sections
    dm.querySelectorAll(".d-panel-title,.ds-acc-header").forEach(function (pt) {
      var span = null;
      for (var i = 0; i < pt.children.length; i++) {
        var c = pt.children[i];
        if (!c.classList.contains("ds-acc-arrow") && c.tagName === "SPAN" && !c.onclick) {
          span = c; break;
        }
      }
      if (!span) return;
      var raw   = span.textContent.trim();
      var clean = raw.replace(/\s*\(\d+\)\s*/g, "").trim().toLowerCase();
      var nums  = raw.match(/\(\d+\)/);
      var match = pm[clean] || pm[raw.toLowerCase()];
      if (match) span.textContent = match + (nums ? " " + nums[0] : "");
    });

    // ② تحديث عدد الطبقات
    dm.querySelectorAll(".d-panel-title span,.ds-acc-header span").forEach(function (sp) {
      if (sp.classList.contains("ds-acc-arrow")) return;
      if (/الطبقات|Layers|Calques/.test(sp.textContent)) {
        var base = lang === "ar" ? "الطبقات" : lang === "fr" ? "Calques" : "Layers";
        sp.textContent = base + " (" + cnt + ")";
      }
    });

    // ③ أزرار الشريط الأيسر
    dm.querySelectorAll(".lbl,span.lbl").forEach(function (el) {
      var k = el.textContent.trim().toLowerCase();
      if (lm[k]) { el.textContent = lm[k]; return; }
      if (lm[el.textContent.trim()]) el.textContent = lm[el.textContent.trim()];
    });

    // ④ data-i18n-ds
    dm.querySelectorAll("[data-i18n-ds]").forEach(function (el) {
      var k = el.getAttribute("data-i18n-ds");
      if (di[k]) el.textContent = di[k];
    });
  }

  /** تجاوز applyDesignerI18n الأصلية لضمان اللغة الصحيحة */
  function patchI18n() {
    if (window._a3mI18nPatched) return;
    window._a3mI18nPatched = true;
    var _orig = window.applyDesignerI18n;
    window.applyDesignerI18n = function () {
      window.currentLang = getLang();  // ← إصلاح السبب الجذري
      if (typeof _orig === "function") { try { _orig(); } catch (e) {} }
      setTimeout(applyTranslation, 60);
    };
  }

  // ══════════════════════════════════════════════════════════
  // §4 — PRICING (يشمل حجم العناصر)
  //
  // مشكلة: index.html يحتوي inline <script> يُعيد تعريف
  // window._a3mUpdatePrice على DOMContentLoaded بنسخة بسيطة
  // تُلغي حساب الحجم.
  //
  // الحل: نحفظ التنفيذ الجيد في _pricingImpl (private) ونربط
  // الـ events به مباشرة بدل window._a3mUpdatePrice.
  // ثم نُعيد تعيين window._a3mUpdatePrice في window.load
  // (بعد DOMContentLoaded) لإصلاح أي استدعاء خارجي.
  // ══════════════════════════════════════════════════════════

  function _pricingImpl() {
    var el = document.getElementById("ds-price-val");
    if (!el) return;

    var C = window._A3MCanvas;
    if (!C) { el.textContent = "500 دج"; return; }

    var layers = C.layers || [];
    var AREA   = (C.canvasW || 1200) * (C.canvasH || 1200);
    var cov    = 0, hasImg = false, hasTxt = false;
    var colors = new Set();

    layers.forEach(function (l) {
      if (l.visible === false) return;
      var w = Math.abs(l.w || 0);
      var h = Math.abs(l.h || 0);
      if (l.type === "text") {
        hasTxt = true;
        w = w || (l.text || "").length * (l.fontSize || 40) * 0.6;
        h = h || (l.fontSize || 40) * 1.5;
      }
      if (l.type === "image" || l.type === "photo") hasImg = true;
      [l.fillColor, l.fill, l.strokeColor, l.color].forEach(function (c) { if (c) colors.add(c); });
      cov += w * h;
    });

    var total = 500 + Math.min(
      Math.round(Math.min(cov / AREA, 1) * 1200)
      + Math.round(Math.min(colors.size || 1, 10) / 2 * 60)
      + (hasImg ? 350 : 0)
      + (hasTxt ? 120 : 0)
      + Math.round(Math.max(0, layers.length - 2) * 40)
    , 2500);

    var cur = window.currency || localStorage.getItem("a3m_currency") || "DZD";
    var fmt = cur === "USD"
      ? "$" + (total / (window.DZD_PER_USD || 135)).toFixed(2)
      : total.toLocaleString("ar-DZ") + " دج";

    el.textContent = fmt;
    el.style.color = "#c9a84c";
    if (window._a3mState) window._a3mState.set({ price: total });
    if (window.A3M && window.A3M.Bus) window.A3M.Bus.emit("pricing:updated", { total: total, fmt: fmt });
  }

  // التعيين المبكر (قبل DOMContentLoaded)
  window._a3mUpdatePrice = _pricingImpl;

  // ربط الأحداث بـ _pricingImpl مباشرة — لا يتأثر بأي overwrite لاحق
  document.addEventListener("a3m:canvas-change", _pricingImpl);
  document.addEventListener("a3m:designer-open", function () { setTimeout(_pricingImpl, 350); });

  // إعادة التعيين بعد DOMContentLoaded + load (بعد الـ inline script)
  window.addEventListener("load", function () { window._a3mUpdatePrice = _pricingImpl; });
  setTimeout(function () { window._a3mUpdatePrice = _pricingImpl; }, 800);

  // ══════════════════════════════════════════════════════════
  // §5 — SAVE DESIGN
  // ══════════════════════════════════════════════════════════

  window.saveDesign = function () {
    var C = window._A3MCanvas;
    if (!C || !(C.layers || []).length) { toast("⚠️ الكانفاس فارغ", "error"); return; }

    var prodSel  = document.getElementById("canvasProduct");
    var prodText = prodSel ? ((prodSel.options[prodSel.selectedIndex] || {}).text || "") : "";
    var now      = new Date();
    var defName  = "تصميم " + now.toLocaleString("ar-DZ", { month:"short", day:"numeric", hour:"2-digit", minute:"2-digit" });
    var thumb    = getThumb();

    var snap = {
      id:       now.getTime(),
      name:     defName,
      thumb:    thumb,
      layers:   JSON.parse(JSON.stringify(C.layers || [])),
      bgColor:  C.bgColorVal || "#ffffff",
      product:  prodSel ? prodSel.value : "tshirt",
      prodText: prodText,
      savedAt:  now.getTime(),
    };

    var modal = createModal("a3m-save-modal", [
      '<div style="background:linear-gradient(145deg,#0d1225,#111827);border:1px solid rgba(124,58,237,.25);',
      'border-radius:18px;padding:26px 30px;width:min(90vw,400px);box-shadow:0 40px 100px rgba(0,0,0,.9)">',
      '<h2 style="font-size:15px;color:#e2e8f0;margin:0 0 18px;font-weight:800">💾 حفظ التصميم</h2>',
      '<div style="display:flex;gap:12px;margin-bottom:16px;align-items:center">',
      '<div style="width:72px;height:72px;border-radius:10px;overflow:hidden;background:#141d2e;',
      'border:1px solid rgba(255,255,255,.07);flex-shrink:0;display:flex;align-items:center;justify-content:center">',
      thumb ? '<img src="' + thumb + '" style="width:100%;height:100%;object-fit:contain">' : '<span style="font-size:28px">🎨</span>',
      '</div>',
      '<div style="flex:1">',
      '<label style="display:block;font-size:10px;font-weight:700;color:#475569;margin-bottom:6px">اسم التصميم</label>',
      '<input id="a3m-sv-name" value="' + defName + '" style="width:100%;box-sizing:border-box;',
      'background:#141d2e;border:1.5px solid rgba(124,58,237,.3);color:#f1f5f9;',
      'border-radius:9px;padding:.55rem .85rem;font-size:13px;font-family:inherit;outline:none">',
      '</div></div>',
      '<div style="font-size:11px;color:#4b5563;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.05);',
      'border-radius:8px;padding:.5rem .8rem;margin-bottom:18px">',
      '📦 ' + (C.layers || []).length + ' طبقة  •  ' + prodText,
      '</div>',
      '<div style="display:flex;gap:10px">',
      '<button id="a3m-sv-cancel" style="padding:.6rem 1.1rem;background:rgba(255,255,255,.04);',
      'border:1px solid rgba(255,255,255,.1);color:#94a3b8;border-radius:9px;font-size:13px;',
      'font-family:inherit;cursor:pointer">إلغاء</button>',
      '<button id="a3m-sv-ok" style="flex:1;padding:.6rem;',
      'background:linear-gradient(135deg,#7c3aed,#2563eb);color:#fff;border:none;',
      'border-radius:9px;font-size:14px;font-weight:800;font-family:inherit;cursor:pointer">💾 حفظ</button>',
      '</div></div>',
    ].join(""));

    var nameInp = document.getElementById("a3m-sv-name");
    setTimeout(function () { if (nameInp) { nameInp.focus(); nameInp.select(); } }, 80);

    document.getElementById("a3m-sv-cancel").onclick = function () { modal.remove(); };
    document.getElementById("a3m-sv-ok").onclick = function () {
      snap.name = (nameInp.value || "").trim() || defName;
      var saves = getSaves().filter(function (s) { return s.name !== snap.name; });
      saves.unshift(snap);
      putSaves(saves);
      modal.remove();
      toast("✅ تم الحفظ: " + snap.name, "success");
    };
    if (nameInp) nameInp.addEventListener("keydown", function (e) {
      if (e.key === "Enter") document.getElementById("a3m-sv-ok").click();
    });
  };

  // ══════════════════════════════════════════════════════════
  // §6 — LOAD / DELETE DESIGN
  // ══════════════════════════════════════════════════════════

  window.loadSavedDesign = function (id) {
    var snap = getSaves().find(function (s) { return s.id === id; });
    if (!snap) { toast("⚠️ التصميم غير موجود", "error"); return; }
    var C = window._A3MCanvas;
    if (!C) { toast("⚠️ الديزاينر غير جاهز", "error"); return; }

    if (typeof C.saveHist === "function") C.saveHist();
    C.layers     = JSON.parse(JSON.stringify(snap.layers || []));
    C.selectedId = null;
    C.bgColorVal = snap.bgColor || "#ffffff";
    var bgEl = document.getElementById("bgColor");
    if (bgEl) bgEl.value = C.bgColorVal;
    var prodSel = document.getElementById("canvasProduct");
    if (prodSel && snap.product) {
      prodSel.value = snap.product;
      if (typeof window.changeProduct === "function") window.changeProduct();
    }
    if (typeof C.drawAll === "function") C.drawAll();
    if (typeof window.notifyChange === "function") window.notifyChange();

    var m = document.getElementById("a3m-mydesigns-modal");
    if (m) m.remove();
    toast("✅ " + snap.name, "success");
  };

  window.deleteSavedDesign = function (id) {
    putSaves(getSaves().filter(function (s) { return s.id !== id; }));
    _renderMyDesignsList();
    toast("🗑 تم الحذف");
  };

  // ══════════════════════════════════════════════════════════
  // §7 — MY DESIGNS MODAL
  // ══════════════════════════════════════════════════════════

  function _renderMyDesignsList() {
    var grid    = document.getElementById("a3m-md-grid");
    var emptyEl = document.getElementById("a3m-md-empty");
    var cntEl   = document.getElementById("a3m-md-count");
    if (!grid) return;
    var saves = getSaves();
    if (cntEl) cntEl.textContent = saves.length + " تصميم";
    Array.prototype.slice.call(grid.querySelectorAll(".a3m-md-card")).forEach(function (c) { c.remove(); });
    if (!saves.length) { if (emptyEl) emptyEl.style.display = ""; return; }
    if (emptyEl) emptyEl.style.display = "none";

    saves.forEach(function (snap) {
      var card = document.createElement("div");
      card.className = "a3m-md-card";
      card.style.cssText = "background:#0d1225;border:1px solid rgba(255,255,255,.07);"
        + "border-radius:12px;overflow:hidden;cursor:pointer;transition:all .2s;position:relative";
      card.innerHTML = [
        '<div style="height:120px;background:#141d2e;display:flex;align-items:center;justify-content:center;overflow:hidden">',
        snap.thumb ? '<img src="' + snap.thumb + '" style="width:100%;height:100%;object-fit:contain" loading="lazy">' : '<span style="font-size:40px">🎨</span>',
        '</div>',
        '<div style="padding:10px 11px">',
        '<div style="font-size:12px;font-weight:700;color:#e2e8f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="' + snap.name + '">' + snap.name + '</div>',
        '<div style="font-size:10px;color:#475569;margin-top:3px">' + (snap.layers ? snap.layers.length : 0) + ' طبقة • ' + new Date(snap.savedAt || snap.id).toLocaleDateString("ar-DZ") + '</div>',
        '</div>',
        '<div class="a3m-md-ov" style="position:absolute;inset:0;background:rgba(0,0,0,.75);',
        'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;',
        'opacity:0;transition:opacity .18s;backdrop-filter:blur(2px)">',
        '<button onclick="event.stopPropagation();window.loadSavedDesign(' + snap.id + ')" ',
        'style="padding:7px 18px;background:linear-gradient(135deg,#7c3aed,#2563eb);color:#fff;',
        'border:none;border-radius:8px;font-size:12px;font-weight:800;',
        "font-family:'Cairo',sans-serif;cursor:pointer;width:110px\">✏️ تعديل</button>",
        '<button onclick="event.stopPropagation();if(confirm(\'حذف؟\'))window.deleteSavedDesign(' + snap.id + ')" ',
        'style="padding:6px 18px;background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.3);',
        "color:#f87171;border-radius:8px;font-size:12px;font-family:'Cairo',sans-serif;cursor:pointer;width:110px\">🗑 حذف</button>",
        '</div>',
      ].join("");

      card.addEventListener("mouseenter", function () {
        card.style.borderColor = "rgba(124,58,237,.4)";
        card.style.transform = "translateY(-3px)";
        card.style.boxShadow = "0 10px 28px rgba(124,58,237,.2)";
        var ov = card.querySelector(".a3m-md-ov");
        if (ov) ov.style.opacity = "1";
      });
      card.addEventListener("mouseleave", function () {
        card.style.borderColor = "rgba(255,255,255,.07)";
        card.style.transform = "";
        card.style.boxShadow = "";
        var ov = card.querySelector(".a3m-md-ov");
        if (ov) ov.style.opacity = "0";
      });
      card.addEventListener("click", function () { window.loadSavedDesign(snap.id); });
      grid.appendChild(card);
    });
  }

  window.openMyDesigns = function () {
    var modal = createModal("a3m-mydesigns-modal", [
      '<div style="background:linear-gradient(145deg,#0a0f1e,#111827);',
      'border:1px solid rgba(124,58,237,.2);border-radius:20px;padding:0;',
      'width:min(96vw,700px);max-height:85vh;overflow:hidden;',
      'display:flex;flex-direction:column;box-shadow:0 40px 100px rgba(0,0,0,.9)">',
      '<div style="display:flex;align-items:center;justify-content:space-between;',
      'padding:16px 22px;border-bottom:1px solid rgba(255,255,255,.06)">',
      '<div style="display:flex;align-items:center;gap:10px">',
      '<span style="font-size:18px">📁</span>',
      '<div><div style="font-size:14px;font-weight:800;color:#e2e8f0">تصاميمي المحفوظة</div>',
      '<div id="a3m-md-count" style="font-size:11px;color:#475569"></div></div></div>',
      '<button id="a3m-md-close" style="background:rgba(255,255,255,.05);',
      'border:1px solid rgba(255,255,255,.1);color:#64748b;font-size:15px;',
      'cursor:pointer;border-radius:8px;padding:5px 10px">✕</button></div>',
      '<div id="a3m-md-grid" style="flex:1;overflow-y:auto;padding:18px;',
      'display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px">',
      '<div id="a3m-md-empty" style="grid-column:1/-1;text-align:center;padding:3rem;color:#374151">',
      '<div style="font-size:3rem;margin-bottom:.7rem">📭</div>',
      '<div style="font-size:13px;font-weight:700;color:#4b5563">لا توجد تصاميم محفوظة</div>',
      '<div style="font-size:11px;color:#374151;margin-top:.3rem">اضغط "حفظ" (Ctrl+S) لحفظ تصميمك</div>',
      '</div></div></div>',
    ].join(""));
    document.getElementById("a3m-md-close").onclick = function () { modal.remove(); };
    _renderMyDesignsList();
  };

  // ══════════════════════════════════════════════════════════
  // §8 — EXPLORE DESIGNS
  // ══════════════════════════════════════════════════════════

  window.openExploreDesigns = function () {
    var community = [];
    try { community = JSON.parse(localStorage.getItem("a3m_community_designs") || "[]"); } catch (e) {}
    if (!community.length) {
      community = [
        { id:1, author:"محمد أيوب",   emoji:"🎨", caption:"شعار براند ملابس",   tags:["👕 تيشرت","💎 فاخر"],   likes:42, date:"اليوم"  },
        { id:2, author:"سارة الأمين", emoji:"✨", caption:"تصميم كوب قهوة",     tags:["☕ كوب","🔥 ترند"],     likes:31, date:"أمس"    },
        { id:3, author:"يوسف كريم",   emoji:"🛸", caption:"ستايل سايبربانك",    tags:["🎨 تصميم","✨ إبداع"],   likes:28, date:"3 أيام" },
        { id:4, author:"ليلى بن علي", emoji:"🌸", caption:"تصميم بنفسجي راقي", tags:["💎 فاخر","🇩🇿 الجزائر"], likes:55, date:"أسبوع"  },
        { id:5, author:"عمر حداد",    emoji:"⚡", caption:"نيون جرافيتي",       tags:["🔥 ترند","✨ إبداع"],   likes:19, date:"أسبوع"  },
        { id:6, author:"نور الهدى",   emoji:"🌺", caption:"تصميم عيد وطني",    tags:["🇩🇿 الجزائر","🎉 عيد"],  likes:88, date:"أسبوع"  },
      ];
    }

    var cards = community.map(function (d) {
      return [
        '<div style="background:#0d1225;border:1px solid rgba(255,255,255,.07);border-radius:13px;',
        'overflow:hidden;transition:all .2s"',
        ' onmouseenter="this.style.borderColor=\'rgba(124,58,237,.4)\';this.style.transform=\'translateY(-4px)\';this.style.boxShadow=\'0 14px 36px rgba(124,58,237,.2)\'"',
        ' onmouseleave="this.style.borderColor=\'rgba(255,255,255,.07)\';this.style.transform=\'\';this.style.boxShadow=\'\'"',
        '>',
        '<div style="height:130px;background:linear-gradient(135deg,#0d1225,#1a0533);',
        'display:flex;align-items:center;justify-content:center;font-size:52px">',
        d.image ? '<img src="' + d.image + '" style="width:100%;height:100%;object-fit:contain">' : (d.emoji || "🎨"),
        '</div>',
        '<div style="padding:10px 12px">',
        '<div style="font-size:11px;color:#64748b;margin-bottom:3px">@' + (d.author || "مصمم") + '</div>',
        '<div style="font-size:13px;font-weight:700;color:#e2e8f0;margin-bottom:7px">' + (d.caption || "") + '</div>',
        '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px">',
        (d.tags || []).map(function (t) {
          return '<span style="background:rgba(37,99,235,.1);border:1px solid rgba(37,99,235,.2);'
            + 'color:#60a5fa;border-radius:20px;padding:2px 8px;font-size:10px">' + t + '</span>';
        }).join(""),
        '</div>',
        '<div style="display:flex;justify-content:space-between;align-items:center">',
        '<span style="font-size:10px;color:#374151">' + (d.date || "") + '</span>',
        '<button id="like-' + d.id + '" data-l="' + (d.likes || 0) + '"',
        ' onclick="var b=this;var n=parseInt(b.getAttribute(\'data-l\')||0)+1;b.setAttribute(\'data-l\',n);b.textContent=\'❤️ \'+n;"',
        ' style="background:rgba(239,68,68,.08);border:1px solid rgba(239,68,68,.2);',
        'color:#f87171;border-radius:8px;padding:4px 10px;font-size:11px;cursor:pointer;font-family:inherit">',
        '♡ ' + (d.likes || 0) + '</button>',
        '</div></div></div>',
      ].join("");
    }).join("");

    createModal("a3m-explore-modal", [
      '<div style="background:linear-gradient(145deg,#0a0f1e,#111827);',
      'border:1px solid rgba(124,58,237,.2);border-radius:20px;padding:0;',
      'width:min(96vw,760px);max-height:88vh;overflow:hidden;display:flex;flex-direction:column;',
      'box-shadow:0 40px 100px rgba(0,0,0,.9)">',
      '<div style="display:flex;align-items:center;justify-content:space-between;',
      'padding:16px 22px;border-bottom:1px solid rgba(255,255,255,.06)">',
      '<div><div style="font-size:15px;font-weight:800;color:#e2e8f0">🌐 استكشاف التصاميم</div>',
      '<div style="font-size:11px;color:#475569">تصاميم مجتمع A3M Print</div></div>',
      '<button id="a3m-exp-close" style="background:rgba(255,255,255,.05);',
      'border:1px solid rgba(255,255,255,.1);color:#64748b;font-size:15px;',
      'cursor:pointer;border-radius:8px;padding:5px 10px">✕</button></div>',
      '<div style="flex:1;overflow-y:auto;padding:18px;',
      'display:grid;grid-template-columns:repeat(auto-fill,minmax(195px,1fr));gap:14px">',
      cards, '</div></div>',
    ].join(""));

    document.getElementById("a3m-exp-close").onclick = function () {
      var m = document.getElementById("a3m-explore-modal");
      if (m) m.remove();
    };
  };

  // ══════════════════════════════════════════════════════════
  // §9 — ORDER FROM DESIGN
  // ══════════════════════════════════════════════════════════

  window.openOrderFromDesign = function () {
    var priceEl  = document.getElementById("ds-price-val");
    var price    = priceEl ? priceEl.textContent.trim() : "500 دج";
    var prodSel  = document.getElementById("canvasProduct");
    var product  = prodSel ? ((prodSel.options[prodSel.selectedIndex] || {}).text || "منتج مخصص") : "منتج مخصص";
    var thumb    = getThumb();
    var rawPrice = parseInt(price.replace(/[^\d]/g, ""), 10) || 500;

    var modal = createModal("a3m-order-modal", [
      '<div style="background:linear-gradient(145deg,#0d1225,#111827);',
      'border:1px solid rgba(201,168,76,.2);border-radius:20px;padding:26px 30px;',
      'width:min(94vw,490px);box-shadow:0 40px 100px rgba(0,0,0,.9);max-height:90vh;overflow-y:auto">',
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:22px">',
      '<h2 style="font-size:16px;color:#f1f5f9;margin:0;font-weight:800">📋 تفاصيل الطلب</h2>',
      '<button id="a3m-ord-close" style="background:rgba(255,255,255,.05);',
      'border:1px solid rgba(255,255,255,.1);color:#64748b;font-size:15px;',
      'cursor:pointer;border-radius:8px;padding:5px 10px">✕</button></div>',
      '<div style="display:flex;gap:14px;margin-bottom:20px;align-items:flex-start">',
      '<div style="width:88px;height:88px;border-radius:12px;overflow:hidden;background:#141d2e;',
      'border:1px solid rgba(255,255,255,.08);flex-shrink:0;display:flex;align-items:center;justify-content:center">',
      thumb ? '<img src="' + thumb + '" style="width:100%;height:100%;object-fit:contain">' : '<span style="font-size:32px">🎨</span>',
      '</div>',
      '<div style="flex:1">',
      '<div style="font-size:12px;color:#64748b;margin-bottom:4px">المنتج</div>',
      '<div style="font-size:14px;font-weight:700;color:#e2e8f0;margin-bottom:8px">' + product + '</div>',
      '<div style="font-size:11px;color:#64748b;margin-bottom:3px">السعر التقديري</div>',
      '<div style="font-size:22px;font-weight:800;color:#c9a84c">' + price + '</div>',
      '</div></div>',
      '<div style="display:flex;flex-direction:column;gap:11px;margin-bottom:18px">',
      _fld("a3m-ord-name",  "text",   "الاسم الكامل", "مثال: محمد الأمين"),
      _fld("a3m-ord-phone", "tel",    "رقم الهاتف",   "0555 12 34 56"),
      _fldSel("a3m-ord-city"),
      '<div style="display:flex;gap:10px">',
      '<div style="flex:1">' + _fld("a3m-ord-qty", "number", "الكمية", "1", 'min="1" max="500" value="1"') + '</div>',
      '<div style="flex:1"><label style="display:block;font-size:10px;font-weight:700;',
      'color:#475569;letter-spacing:.5px;text-transform:uppercase;margin-bottom:5px">الإجمالي</label>',
      '<div id="a3m-ord-total" style="background:#141d2e;border:1px solid rgba(201,168,76,.15);',
      'border-radius:9px;padding:.55rem .85rem;font-size:14px;font-weight:800;color:#c9a84c">' + price + '</div></div>',
      '</div>',
      '<div><label style="display:block;font-size:10px;font-weight:700;color:#475569;',
      'letter-spacing:.5px;text-transform:uppercase;margin-bottom:5px">ملاحظات</label>',
      '<textarea id="a3m-ord-notes" rows="2" placeholder="أي تفاصيل إضافية..." ',
      'style="width:100%;box-sizing:border-box;background:#141d2e;',
      'border:1px solid rgba(255,255,255,.1);color:#f1f5f9;border-radius:9px;',
      'padding:.55rem .85rem;font-size:13px;font-family:inherit;outline:none;resize:vertical"></textarea></div>',
      '</div>',
      '<div style="display:flex;gap:10px">',
      '<button id="a3m-ord-cancel" style="padding:.65rem 1.1rem;background:rgba(255,255,255,.04);',
      'border:1px solid rgba(255,255,255,.1);color:#94a3b8;border-radius:9px;font-size:13px;',
      'font-family:inherit;cursor:pointer">إلغاء</button>',
      '<button id="a3m-ord-submit" style="flex:1;padding:.65rem;',
      'background:linear-gradient(135deg,#c9a84c,#f59e0b);color:#111827;border:none;',
      'border-radius:9px;font-size:14px;font-weight:800;font-family:inherit;cursor:pointer">📦 تأكيد الطلب</button>',
      '</div></div>',
    ].join(""));

    var qtyInp = document.getElementById("a3m-ord-qty");
    var totEl  = document.getElementById("a3m-ord-total");
    if (qtyInp && totEl) {
      qtyInp.addEventListener("input", function () {
        totEl.textContent = ((parseInt(qtyInp.value, 10) || 1) * rawPrice).toLocaleString("ar-DZ") + " دج";
      });
    }
    document.getElementById("a3m-ord-close").onclick  = function () { modal.remove(); };
    document.getElementById("a3m-ord-cancel").onclick = function () { modal.remove(); };
    document.getElementById("a3m-ord-submit").onclick = function () {
      var name  = ((document.getElementById("a3m-ord-name")  || {}).value || "").trim();
      var phone = ((document.getElementById("a3m-ord-phone") || {}).value || "").trim();
      if (!name || !phone) { toast("يرجى إدخال الاسم والهاتف ⚠️", "error"); return; }
      var orders = [];
      try { orders = JSON.parse(localStorage.getItem("a3m_orders") || "[]"); } catch (e) {}
      orders.unshift({
        id: Date.now(), name: name, phone: phone,
        city:    ((document.getElementById("a3m-ord-city")  || {}).value || ""),
        qty:     parseInt(((document.getElementById("a3m-ord-qty")   || {}).value || "1"), 10),
        notes:   ((document.getElementById("a3m-ord-notes") || {}).value || ""),
        product: product, price: price, image: thumb, status: "pending",
        date: new Date().toLocaleDateString("ar-DZ"),
      });
      try { localStorage.setItem("a3m_orders", JSON.stringify(orders)); } catch (e) {}
      try { localStorage.setItem("a3m_xp", String(parseInt(localStorage.getItem("a3m_xp") || "0", 10) + 10)); } catch (e) {}
      modal.remove();
      toast("✅ تم إرسال طلبك! سنتواصل معك قريباً", "success");
    };
  };

  // ══════════════════════════════════════════════════════════
  // §10 — ZOOM FIX
  // نقل .ds-zoom-controls خارج #dsCanvasWrap حتى لا تختفي
  // عند تطبيق transform:scale() على الـ wrapper
  // ══════════════════════════════════════════════════════════

  function fixZoom() {
    var dm = document.getElementById("designerModal");
    if (!dm) return;
    var zc = dm.querySelector(".ds-zoom-controls") || document.querySelector(".ds-zoom-controls");
    if (!zc || zc._zoomed) return;
    zc._zoomed = true;

    if (zc.parentElement !== dm) dm.appendChild(zc);
    zc.style.display = "flex";

    var _lv = window._dsZoomLevel || 1;

    window.dsZoom = function (delta) {
      _lv = Math.max(0.15, Math.min(5, _lv + (delta || 0)));
      window._dsZoomLevel = _lv;
      var w = document.getElementById("dsCanvasWrap");
      if (w) { w.style.transform = "scale(" + _lv + ")"; w.style.transformOrigin = "top center"; }
      var v = document.getElementById("dsZoomVal");
      if (v) v.textContent = Math.round(_lv * 100) + "%";
      zc.style.display = "flex";
    };

    window.dsFitCanvas = function () {
      var w = document.getElementById("dsCanvasWrap"), p = w && w.parentElement;
      if (!w || !p) return;
      var r = Math.min((p.clientWidth - 40) / (w.offsetWidth || 1200), (p.clientHeight - 40) / (w.offsetHeight || 1200));
      window.dsZoom(Math.max(0.15, Math.min(2, r)) - _lv);
    };

    var tgt = document.getElementById("dsCanvasWrap") || dm;
    if (!tgt._wheelBound) {
      tgt._wheelBound = true;
      tgt.addEventListener("wheel", function (e) {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        window.dsZoom(e.deltaY < 0 ? 0.1 : -0.1);
      }, { passive: false });
    }
  }

  // ══════════════════════════════════════════════════════════
  // §11 — WORKSPACE CONTEXT MENU (الـ gray area)
  // ══════════════════════════════════════════════════════════

  function bindWorkspaceRightClick() {
    var dm = document.getElementById("designerModal");
    if (!dm || dm._wsCtxBound) return;
    dm._wsCtxBound = true;

    dm.addEventListener("contextmenu", function (e) {
      if (!dm.classList.contains("open")) return;
      var cv = document.getElementById("designCanvas");
      if (cv && (e.target === cv || cv.contains(e.target))) return; // canvas.js يعالجه
      e.preventDefault();
      e.stopPropagation();
      _showWsMenu(e);
    });
  }

  function _showWsMenu(e) {
    var m = _ensureWsMenu();
    m.innerHTML = "";
    var rows = [
      { i:"↩", l:"تراجع",      f: function () { if (window.undoAction) window.undoAction(); } },
      { i:"↪", l:"إعادة",      f: function () { if (window.redoAction) window.redoAction(); } },
      { sep: true },
      { i:"T", l:"إضافة نص",   f: function () { if (window.addText)    window.addText(); } },
      { i:"▭", l:"مستطيل",     f: function () { if (window.addShape)   window.addShape("rect"); } },
      { i:"●", l:"دائرة",      f: function () { if (window.addShape)   window.addShape("circle"); } },
      { i:"★", l:"نجمة",       f: function () { if (window.addShape)   window.addShape("star"); } },
      { sep: true },
      { i:"⊡", l:"ملاءمة",     f: function () { if (window.dsFitCanvas) window.dsFitCanvas(); } },
      { i:"🗑", l:"مسح الكل",  f: function () { if (window.clearCanvas) window.clearCanvas(); }, d: true },
    ];

    rows.forEach(function (r) {
      if (r.sep) {
        var hr = document.createElement("div");
        hr.style.cssText = "height:1px;background:rgba(255,255,255,.07);margin:.2rem 0";
        m.appendChild(hr);
        return;
      }
      var div = document.createElement("div");
      div.style.cssText = "display:flex;align-items:center;gap:.5rem;padding:.4rem 1rem;"
        + "font-size:13px;cursor:pointer;color:" + (r.d ? "#f87171" : "#d1d5db") + ";transition:background .1s";
      div.innerHTML = "<span style='width:16px;text-align:center'>" + r.i + "</span>" + r.l;
      div.onmouseenter = function () { div.style.background = r.d ? "rgba(239,68,68,.12)" : "rgba(255,255,255,.06)"; };
      div.onmouseleave = function () { div.style.background = ""; };
      div.onclick = function (ev) { ev.stopPropagation(); _closeMenus(); r.f(); };
      m.appendChild(div);
    });

    m.style.left = Math.min(e.clientX, window.innerWidth  - 190) + "px";
    m.style.top  = Math.min(e.clientY, window.innerHeight - 320) + "px";
    m.style.display = "block";
  }

  function _ensureWsMenu() {
    var m = document.getElementById("a3m-ws-ctx-menu");
    if (m) return m;
    m = document.createElement("div");
    m.id = "a3m-ws-ctx-menu";
    m.style.cssText = "position:fixed;z-index:" + Z + ";min-width:160px;background:#111827;"
      + "border:1px solid rgba(124,58,237,.3);border-radius:10px;padding:.25rem 0;"
      + "box-shadow:0 14px 44px rgba(0,0,0,.8);font-family:'Cairo',sans-serif;"
      + "display:none;user-select:none";
    document.body.appendChild(m);
    return m;
  }

  function _closeMenus() {
    ["a3m-ws-ctx-menu", "a3m-ctx-menu"].forEach(function (id) {
      var m = document.getElementById(id);
      if (m) m.style.display = "none";
    });
  }

  document.addEventListener("click", _closeMenus);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") _closeMenus(); });

  // ══════════════════════════════════════════════════════════
  // §12 — TOPBAR BUTTONS (حفظ + تصاميمي + استكشاف)
  // ══════════════════════════════════════════════════════════

  function injectTopbarButtons() {
    var topbar = document.querySelector(".designer-topbar-right");
    if (!topbar) return;

    var btns = [
      { id:"a3m-btn-explore",   fn:"openExploreDesigns()", label:"استكشاف", icon:"🔍",
        css:"background:rgba(201,168,76,.07)!important;border-color:rgba(201,168,76,.2)!important;color:#c9a84c!important" },
      { id:"a3m-btn-mydesigns", fn:"openMyDesigns()",      label:"تصاميمي",  icon:"📁", css:"" },
      { id:"a3m-btn-save",      fn:"saveDesign()",         label:"حفظ",      icon:"💾",
        css:"background:rgba(34,197,94,.08)!important;border-color:rgba(34,197,94,.25)!important;color:#4ade80!important;font-weight:800" },
    ];

    var anchor = topbar.querySelector("[onclick*='saveToCart'],[onclick*='Cart'],#dsCartBtn");
    btns.forEach(function (b) {
      if (document.getElementById(b.id)) return;
      var btn = document.createElement("button");
      btn.id = b.id;
      btn.className = "d-btn";
      btn.title = b.label;
      btn.style.cssText = b.css + ";pointer-events:auto!important";
      btn.innerHTML = b.icon + " " + b.label;
      btn.setAttribute("onclick", b.fn);
      if (anchor) topbar.insertBefore(btn, anchor);
      else topbar.appendChild(btn);
    });
  }

  /** إعادة ربط كل أزرار التوبار بعد أي تحديث للـ DOM */
  function reattachButtons() {
    var map = [
      { sel:"[onclick*='closeDesigner'],[data-action='close']",   fn:function(){if(window.closeDesigner)window.closeDesigner();} },
      { sel:"[onclick*='openDesignerSettings'],#dsSettingsBtn",   fn:function(){if(window.openDesignerSettings)window.openDesignerSettings();} },
      { sel:"[onclick*='openDsPublishModal'],#ds-publish-btn",    fn:function(){if(window.openDsPublishModal)window.openDsPublishModal();} },
      { sel:"[onclick*='saveToCart'],#dsCartBtn",                 fn:function(){if(window.saveToCart)window.saveToCart();} },
      { sel:"[onclick*='openOrderFromDesign'],#a3m-btn-order",    fn:function(){window.openOrderFromDesign();} },
      { sel:"#a3m-btn-save,[onclick*='saveDesign']",              fn:function(){window.saveDesign();} },
      { sel:"#a3m-btn-mydesigns,[onclick*='openMyDesigns']",      fn:function(){window.openMyDesigns();} },
      { sel:"#a3m-btn-explore,[onclick*='openExploreDesigns']",   fn:function(){window.openExploreDesigns();} },
    ];
    map.forEach(function (item) {
      try {
        document.querySelectorAll(item.sel).forEach(function (btn) {
          if (btn._bound) return;
          btn._bound = true;
          btn.removeAttribute("onclick");
          btn.addEventListener("click", function (e) {
            e.preventDefault(); e.stopPropagation(); item.fn();
          });
        });
      } catch (err) {}
    });
  }

  // ══════════════════════════════════════════════════════════
  // §13 — SETTINGS MODAL: داخل #designerModal
  // ══════════════════════════════════════════════════════════

  function patchSettings() {
    if (window._a3mSettingsPatched) return;
    window._a3mSettingsPatched = true;
    var _orig = window.openDesignerSettings;
    window.openDesignerSettings = function () {
      var dm = document.getElementById("designerModal");
      var ex = document.getElementById("dsSettingsModal");
      if (ex && ex.parentElement === document.body && dm) dm.appendChild(ex);
      if (typeof _orig === "function") { try { _orig(); } catch (e) {} }
      setTimeout(function () {
        var m = document.getElementById("dsSettingsModal");
        if (!m) return;
        if (dm && m.parentElement !== dm) dm.appendChild(m);
        m.style.zIndex  = Z;
        m.style.display = "flex";
      }, 50);
    };
  }

  // ══════════════════════════════════════════════════════════
  // §14 — CLOSE DESIGNER: تنظيف عند الإغلاق
  // ══════════════════════════════════════════════════════════

  function patchClose() {
    if (window._a3mClosePatched) return;
    window._a3mClosePatched = true;
    var _orig = window.closeDesigner;
    window.closeDesigner = function () {
      _closeMenus();
      var zc = document.querySelector(".ds-zoom-controls");
      if (zc) zc.style.display = "none";
      document.body.classList.remove("designer-open");
      if (typeof _orig === "function") { try { _orig(); } catch (e) {} }
    };
    var _origOpen = window.openDesigner;
    window.openDesigner = function () {
      if (typeof _origOpen === "function") _origOpen.apply(this, arguments);
      document.body.classList.add("designer-open");
    };
  }

  // ══════════════════════════════════════════════════════════
  // §15 — KEYBOARD SHORTCUTS
  // ══════════════════════════════════════════════════════════

  document.addEventListener("keydown", function (e) {
    var dm = document.getElementById("designerModal");
    if (!dm || !dm.classList.contains("open")) return;
    if ((e.ctrlKey || e.metaKey) && e.key === "s") {
      e.preventDefault();
      window.saveDesign();
    }
  });

  // ══════════════════════════════════════════════════════════
  // §16 — BOOT
  // ══════════════════════════════════════════════════════════

  function _onOpen() {
    document.body.classList.add("designer-open");
    setTimeout(function () {
      injectTopbarButtons();
      reattachButtons();
      fixZoom();
      bindWorkspaceRightClick();
      patchI18n();
      applyTranslation();
      window._a3mUpdatePrice();
      setTimeout(applyTranslation, 400);
      setTimeout(applyTranslation, 900);
    }, 200);
  }

  function _onClose() {
    document.body.classList.remove("designer-open");
    _closeMenus();
    var zc = document.querySelector(".ds-zoom-controls");
    if (zc) zc.style.display = "none";
  }

  // تحديث الترجمة عند تغيير اللغة
  document.addEventListener("a3m:lang", function () {
    var dm = document.getElementById("designerModal");
    if (dm && dm.classList.contains("open")) setTimeout(applyTranslation, 100);
  });

  function boot() {
    injectCSS();
    patchSettings();
    patchClose();

    var dm = document.getElementById("designerModal");
    if (!dm) { setTimeout(boot, 300); return; }

    new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        if (m.target.classList.contains("open")) _onOpen();
        else _onClose();
      });
    }).observe(dm, { attributes: true, attributeFilter: ["class"] });

    if (dm.classList.contains("open")) _onOpen();
    document.addEventListener("a3m:designer-open", _onOpen);

    console.log("%c✦ A3M designer-patch loaded ✓", "color:#4ade80;font-weight:800;font-size:13px");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(boot, 500); });
  } else {
    setTimeout(boot, 500);
  }

})(window, document);
