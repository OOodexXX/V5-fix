// ============================================================
// designer-publish-patch.js  –  A3M Print
// Adds "Publish to Community" functionality to the designer
// Include AFTER designer.js
// ============================================================

(function () {
  "use strict";

  // ── Publish Modal HTML (injected into body) ──
  var PUBLISH_MODAL_HTML = `
  <div id="ds-publish-modal" style="
    display:none; position:fixed; inset:0; z-index:9998;
    background:rgba(0,0,0,.72); backdrop-filter:blur(8px);
    align-items:center; justify-content:center; padding:1rem;
  ">
    <div style="
      width:min(94vw,440px); background:#111827;
      border:1px solid rgba(255,255,255,.13); border-radius:20px;
      overflow:hidden; box-shadow:0 24px 80px rgba(0,0,0,.65);
      animation:dsPubIn .22s cubic-bezier(.2,.8,.3,1);
    ">
      <style>
        @keyframes dsPubIn{from{opacity:0;transform:scale(.96) translateY(8px)}to{opacity:1;transform:none}}
        #ds-publish-modal input, #ds-publish-modal textarea, #ds-publish-modal select {
          background:#141d2e; border:1px solid rgba(255,255,255,.13); color:#f1f5f9;
          border-radius:10px; padding:.6rem 1rem; font-size:13px;
          font-family:'Cairo',sans-serif; outline:none; transition:.18s; width:100%;
        }
        #ds-publish-modal input:focus, #ds-publish-modal textarea:focus {
          border-color:#2563eb;
        }
        .ds-pub-tag {
          display:inline-block; background:rgba(37,99,235,.12);
          border:1px solid rgba(37,99,235,.3); color:#2563eb;
          border-radius:20px; padding:3px 11px; font-size:11px; font-weight:700;
          cursor:pointer; transition:.15s; margin:2px;
        }
        .ds-pub-tag:hover { background:rgba(37,99,235,.22); }
        .ds-pub-tag.sel { background:#2563eb; color:#fff; border-color:#2563eb; }
      </style>
      <!-- Header -->
      <div style="display:flex;align-items:center;justify-content:space-between;padding:.9rem 1.2rem;border-bottom:1px solid rgba(255,255,255,.07)">
        <div style="font-size:15px;font-weight:800;color:#f1f5f9" id="ds-pub-title">🚀 نشر في الكوميونيتي</div>
        <button onclick="closeDsPublishModal()" style="background:none;border:none;color:#4b5563;font-size:18px;cursor:pointer;line-height:1;padding:4px 6px;border-radius:6px;transition:.15s" onmouseover="this.style.color='#e63946'" onmouseout="this.style.color='#4b5563'">✕</button>
      </div>

      <!-- Preview + Form -->
      <div style="padding:1.2rem">
        <div style="display:flex;gap:1rem;margin-bottom:1rem">
          <div style="width:90px;height:90px;flex-shrink:0;border-radius:12px;overflow:hidden;background:#141d2e;border:1px solid rgba(255,255,255,.08);display:flex;align-items:center;justify-content:center;">
            <canvas id="ds-pub-thumb" width="90" height="90" style="width:90px;height:90px;object-fit:contain"></canvas>
          </div>
          <div style="flex:1">
            <label style="display:block;font-size:10px;font-weight:800;color:#c9a84c;letter-spacing:1px;text-transform:uppercase;margin-bottom:.4rem" id="ds-pub-cap-lbl">الوصف</label>
            <textarea id="ds-pub-caption" rows="3" placeholder="صِف تصميمك للمجتمع..."></textarea>
          </div>
        </div>

        <div style="margin-bottom:.8rem">
          <label style="display:block;font-size:10px;font-weight:800;color:#c9a84c;letter-spacing:1px;text-transform:uppercase;margin-bottom:.5rem" id="ds-pub-tags-lbl">التاغات</label>
          <div id="ds-pub-tags">
            <span class="ds-pub-tag" onclick="this.classList.toggle('sel')">🎨 تصميم</span>
            <span class="ds-pub-tag" onclick="this.classList.toggle('sel')">👕 تيشرت</span>
            <span class="ds-pub-tag" onclick="this.classList.toggle('sel')">☕ كوب</span>
            <span class="ds-pub-tag" onclick="this.classList.toggle('sel')">🧢 قبعة</span>
            <span class="ds-pub-tag" onclick="this.classList.toggle('sel')">✨ إبداع</span>
            <span class="ds-pub-tag" onclick="this.classList.toggle('sel')">🇩🇿 الجزائر</span>
            <span class="ds-pub-tag" onclick="this.classList.toggle('sel')">🔥 ترند</span>
            <span class="ds-pub-tag" onclick="this.classList.toggle('sel')">💎 فاخر</span>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div style="display:flex;gap:.6rem;padding:.9rem 1.2rem;border-top:1px solid rgba(255,255,255,.07)">
        <button onclick="closeDsPublishModal()" id="ds-pub-cancel" style="
          background:#141d2e; border:1px solid rgba(255,255,255,.13); color:#94a3b8;
          border-radius:10px; padding:.65rem 1.2rem; font-size:13px; font-weight:700;
          cursor:pointer; font-family:inherit; transition:.18s;
        " onmouseover="this.style.borderColor='#94a3b8';this.style.color='#f1f5f9'" onmouseout="this.style.borderColor='rgba(255,255,255,.13)';this.style.color='#94a3b8'">إلغاء</button>
        <button onclick="confirmDsPublish()" id="ds-pub-confirm" style="
          flex:1; background:linear-gradient(135deg,#2563eb,#7c3aed);
          color:#fff; border:none; border-radius:10px; padding:.65rem;
          font-size:14px; font-weight:800; cursor:pointer; font-family:inherit;
          transition:.18s;
        " onmouseover="this.style.filter='brightness(1.1)'" onmouseout="this.style.filter=''">🚀 نشر الآن</button>
      </div>
    </div>
  </div>`;

  // ── Inject modal on DOM ready ──
  function injectModal() {
    if (document.getElementById("ds-publish-modal")) return;
    var div = document.createElement("div");
    div.innerHTML = PUBLISH_MODAL_HTML.trim();
    document.body.appendChild(div.firstChild);
  }

  // ── Inject Publish button in designer topbar ──
  function injectPublishButton() {
    var topbarRight = document.querySelector(".designer-topbar-right");
    if (!topbarRight || document.getElementById("ds-publish-btn")) return;

    var btn = document.createElement("button");
    btn.id = "ds-publish-btn";
    btn.className = "d-btn";
    btn.title = "نشر التصميم في الكوميونيتي";
    btn.style.cssText = "background:linear-gradient(135deg,rgba(124,58,237,.2),rgba(201,168,76,.12))!important;border-color:rgba(124,58,237,.5)!important;color:#c9a84c!important;font-weight:800;";
    btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="vertical-align:middle;margin-left:3px"><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg><span id="ds-pub-btn-lbl">نشر</span>`;
    btn.onclick = openDsPublishModal;

    // Insert before the first button (after price box)
    var firstBtn = topbarRight.querySelector(".d-btn");
    if (firstBtn) {
      topbarRight.insertBefore(btn, firstBtn);
    } else {
      topbarRight.appendChild(btn);
    }
  }

  // ── Open/Close ──
  window.openDsPublishModal = function () {
    var modal = document.getElementById("ds-publish-modal");
    if (!modal) { injectModal(); modal = document.getElementById("ds-publish-modal"); }
    if (!modal) return;

    // Copy canvas thumbnail
    var srcCanvas = document.getElementById("designCanvas");
    var thumbCanvas = document.getElementById("ds-pub-thumb");
    if (srcCanvas && thumbCanvas) {
      var ctx2 = thumbCanvas.getContext("2d");
      ctx2.clearRect(0, 0, 90, 90);
      ctx2.drawImage(srcCanvas, 0, 0, 90, 90);
    }

    // Reset form
    document.getElementById("ds-pub-caption").value = "";
    document.querySelectorAll(".ds-pub-tag").forEach(function (t) { t.classList.remove("sel"); });

    modal.style.display = "flex";
  };

  window.closeDsPublishModal = function () {
    var modal = document.getElementById("ds-publish-modal");
    if (modal) modal.style.display = "none";
  };

  window.confirmDsPublish = function () {
    var caption = (document.getElementById("ds-pub-caption") || {}).value || "";
    var tags = [];
    document.querySelectorAll(".ds-pub-tag.sel").forEach(function (t) {
      tags.push(t.textContent.trim());
    });

    // Get canvas data
    var srcCanvas = document.getElementById("designCanvas");
    var dataURL = srcCanvas ? srcCanvas.toDataURL("image/png") : null;

    // Save to localStorage
    try {
      var user = JSON.parse(localStorage.getItem("a3m_user") || "{}");
      var designs = JSON.parse(localStorage.getItem("a3m_community_designs") || "[]");
      var lang = localStorage.getItem("a3m_lang") || "ar";
      designs.unshift({
        id: Date.now(),
        caption: caption,
        tags: tags,
        author: user.name || "مصمم A3M",
        username: user.username || "user",
        emoji: "🎨",
        likes: 0,
        own: true,
        image: dataURL,
        date: new Date().toLocaleDateString(lang === "ar" ? "ar-DZ" : "en-US"),
      });
      localStorage.setItem("a3m_community_designs", JSON.stringify(designs));

      // +20 XP
      var xp = parseInt(localStorage.getItem("a3m_xp") || "0") + 20;
      localStorage.setItem("a3m_xp", String(xp));
    } catch (e) {}

    window.closeDsPublishModal();

    // Toast
    var lang2 = localStorage.getItem("a3m_lang") || "ar";
    var msg = lang2 === "en"
      ? "🎉 Design published to community! +20 XP"
      : lang2 === "fr"
      ? "🎉 Design publié dans la communauté! +20 XP"
      : "🎉 تم نشر تصميمك في الكوميونيتي! +20 XP";

    if (typeof window.showToast === "function") window.showToast(msg, "success");
    else {
      var t = document.getElementById("toast");
      if (t) { t.textContent = msg; t.className = "toast-msg show toast-success"; setTimeout(function () { t.classList.remove("show"); }, 2500); }
    }
  };

  // ── Translation support ──
  var PUB_T = {
    ar: { title: "🚀 نشر في الكوميونيتي", capLbl: "الوصف", tagsLbl: "التاغات", cancel: "إلغاء", confirm: "🚀 نشر الآن", btnLbl: "نشر" },
    en: { title: "🚀 Publish to Community", capLbl: "Caption", tagsLbl: "Tags", cancel: "Cancel", confirm: "🚀 Publish Now", btnLbl: "Publish" },
    fr: { title: "🚀 Publier Communauté", capLbl: "Description", tagsLbl: "Tags", cancel: "Annuler", confirm: "🚀 Publier", btnLbl: "Publier" },
  };

  function applyPublishTranslation() {
    var lang = localStorage.getItem("a3m_lang") || "ar";
    var t = PUB_T[lang] || PUB_T.ar;
    var safe = function (id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
    safe("ds-pub-title", t.title);
    safe("ds-pub-cap-lbl", t.capLbl);
    safe("ds-pub-tags-lbl", t.tagsLbl);
    safe("ds-pub-cancel", t.cancel);
    safe("ds-pub-confirm", t.confirm);
    safe("ds-pub-btn-lbl", t.btnLbl);
    // Placeholder
    var cap = document.getElementById("ds-pub-caption");
    var placeholders = { ar: "صِف تصميمك للمجتمع...", en: "Describe your design...", fr: "Décrivez votre design..." };
    if (cap) cap.placeholder = placeholders[lang] || placeholders.ar;
  }

  // Listen for lang change events
  window.addEventListener("a3m:lang", applyPublishTranslation);
  document.addEventListener("a3m:lang", applyPublishTranslation);

  // ── Auto init when designer opens ──
  function tryInit() {
    injectModal();
    injectPublishButton();
    applyPublishTranslation();
  }

  // Watch designer modal via MutationObserver — don't patch openDesigner
  // (patching openDesigner breaks other patches in index.html)
  document.addEventListener("DOMContentLoaded", function () {
    // Init after a short delay
    setTimeout(tryInit, 500);

    // Watch for modal open via MutationObserver
    var dm = document.getElementById('designerModal');
    if (dm) {
      new MutationObserver(function() {
        if (dm.classList.contains('open')) {
          setTimeout(function() {
            injectPublishButton();
            applyPublishTranslation();
          }, 150);
        }
      }).observe(dm, { attributes: true, attributeFilter: ['class'] });
    }
  });

  if (document.readyState !== "loading") {
    setTimeout(tryInit, 600);
  }

})();

(function () {
  "use strict";

  /* ══════════════════════════════════════════════════════
     PART 1 — FIX closeDesigner & back buttons
     المشكلة: canvas-patches.js يُعيد تعريف openDesigner
     وهذا يكسر سلسلة الـ patches.
     الحل: نعيد تعريف closeDesigner بعد كل شيء وبشكل نهائي
  ══════════════════════════════════════════════════════ */
  function patchCloseDesigner() {
    window.closeDesigner = function () {
      // 1. أغلق الـ modal
      var dm = document.getElementById("designerModal");
      if (dm) {
        dm.classList.remove("open");
        dm.style.display = "none";
      }

      // 2. أعِد overflow للصفحة
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";

      // 3. أعِد ظهور عناصر الصفحة (footer, navbar, bot)
      ["footer", ".footer", "footer.footer", "nav", ".navbar", "#navbar",
       ".nav-main", "#a3m-bot-wrap", "#chatWidget", ".chat-widget"].forEach(function (sel) {
        try {
          document.querySelectorAll(sel).forEach(function (el) {
            el.style.removeProperty("display");
            el.style.removeProperty("visibility");
            el.style.removeProperty("pointer-events");
          });
        } catch (e) {}
      });

      // 4. أطلق حدث مخصص للصفحة الرئيسية
      window.dispatchEvent(new CustomEvent("designer:closed"));
      document.dispatchEvent(new CustomEvent("designer:closed"));

      // 5. إن وُجد router أو history
      // (بعض المشاريع تستخدم history.back() — احذف السطر التالي إن كان يسبب مشكلة)
      // history.back();
    };

    // Escape key للإغلاق
    if (!window._a3mEscBound) {
      window._a3mEscBound = true;
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") {
          var dm = document.getElementById("designerModal");
          if (dm && (dm.classList.contains("open") || dm.style.display !== "none")) {
            window.closeDesigner();
          }
        }
      });
    }
  }

  /* ══════════════════════════════════════════════════════
     PART 2 — FIX openDesignerSettings
     المشكلة: الدالة قد تُعرَّف داخل IIFE في HTML
     وتضيع بعد تحميل patches أخرى
  ══════════════════════════════════════════════════════ */
  function patchSettingsButton() {
    // تأكد من وجود الدالة — إن لم تكن موجودة، أنشئها
    if (typeof window.openDesignerSettings !== "function") {
      window.openDesignerSettings = function () {
        var modal = document.getElementById("dsSettingsModal");
        if (!modal) {
          modal = document.createElement("div");
          modal.id = "dsSettingsModal";
          modal.style.cssText = "position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.75);backdrop-filter:blur(8px)";
          modal.innerHTML = buildSettingsHTML();
          document.body.appendChild(modal);
          modal.addEventListener("click", function (e) {
            if (e.target === modal) modal.remove();
          });
        } else {
          modal.style.display = "flex";
        }
        updateSettingsPills();
      };
    }

    // إصلاح زر الإعدادات مباشرةً
    document.querySelectorAll("#dsSettingsBtn, [onclick*='openDesignerSettings']").forEach(function (btn) {
      // احذف onclick القديم وأضف listener نظيف
      btn.removeAttribute("onclick");
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof window.openDesignerSettings === "function") {
          window.openDesignerSettings();
        }
      });
    });
  }

  function buildSettingsHTML() {
    return `
      <div style="
        background:linear-gradient(135deg,#0d1225,#111827);
        border:1px solid rgba(124,58,237,.25);
        border-radius:18px;padding:28px 32px;
        min-width:320px;max-width:430px;width:90%;
        font-family:'Cairo',sans-serif;
        box-shadow:0 32px 80px rgba(0,0,0,.8),0 0 0 1px rgba(124,58,237,.1);
        animation:dsSettIn .2s cubic-bezier(.2,.8,.3,1);
      ">
        <style>
          @keyframes dsSettIn{from{opacity:0;transform:scale(.95) translateY(8px)}to{opacity:1;transform:none}}
          .ds-sett-pill{
            padding:8px 16px;border-radius:9px;border:1.5px solid rgba(255,255,255,.1);
            background:rgba(255,255,255,.04);color:#94a3b8;
            font-family:'Cairo',sans-serif;font-size:13px;cursor:pointer;transition:.18s;
          }
          .ds-sett-pill:hover{border-color:rgba(124,58,237,.4);color:#c4b5fd;background:rgba(124,58,237,.1)}
          .ds-sett-pill.active{border-color:#7c3aed;background:rgba(124,58,237,.2);color:#a78bfa;box-shadow:0 0 10px rgba(124,58,237,.2)}
          .ds-sett-lbl{display:block;font-size:11px;color:#475569;margin-bottom:8px;font-weight:700;letter-spacing:.6px;text-transform:uppercase}
        </style>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:24px">
          <h2 style="font-size:17px;color:#e2e8f0;margin:0;font-weight:800">⚙️ إعدادات الديزاينر</h2>
          <button onclick="document.getElementById('dsSettingsModal').remove()" style="
            background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);
            color:#64748b;font-size:16px;cursor:pointer;line-height:1;
            padding:5px 8px;border-radius:7px;transition:.15s;
          " onmouseover="this.style.color='#ef4444'" onmouseout="this.style.color='#64748b'">✕</button>
        </div>

        <!-- Language -->
        <div style="margin-bottom:20px">
          <label class="ds-sett-lbl">🌐 اللغة</label>
          <div style="display:flex;gap:8px">
            <button class="ds-sett-pill" data-sett-lang="ar" onclick="window.A3MSettings?.setLang('ar');updateSettingsPills()">العربية</button>
            <button class="ds-sett-pill" data-sett-lang="en" onclick="window.A3MSettings?.setLang('en');updateSettingsPills()">English</button>
            <button class="ds-sett-pill" data-sett-lang="fr" onclick="window.A3MSettings?.setLang('fr');updateSettingsPills()">Français</button>
          </div>
        </div>

        <!-- Theme -->
        <div style="margin-bottom:20px">
          <label class="ds-sett-lbl">🎨 المظهر</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="ds-sett-pill" data-sett-theme="blue-dark" onclick="window.A3MSettings?.setTheme('blue-dark');updateSettingsPills()">🌙 أزرق داكن</button>
            <button class="ds-sett-pill" data-sett-theme="purple-dark" onclick="window.A3MSettings?.setTheme('purple-dark');updateSettingsPills()">💜 بنفسجي</button>
            <button class="ds-sett-pill" data-sett-theme="light" onclick="window.A3MSettings?.setTheme('light');updateSettingsPills()" style="color:#374151;background:#f1f5f9">☀️ فاتح</button>
          </div>
        </div>

        <!-- Currency -->
        <div style="margin-bottom:28px">
          <label class="ds-sett-lbl">💰 العملة</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="ds-sett-pill" data-sett-curr="DZD" onclick="window.A3MSettings?.setCurrency('DZD');updateSettingsPills()">🇩🇿 دج</button>
            <button class="ds-sett-pill" data-sett-curr="USD" onclick="window.A3MSettings?.setCurrency('USD');updateSettingsPills()">🇺🇸 USD</button>
            <button class="ds-sett-pill" data-sett-curr="EUR" onclick="window.A3MSettings?.setCurrency('EUR');updateSettingsPills()">🇪🇺 EUR</button>
          </div>
        </div>

        <button onclick="document.getElementById('dsSettingsModal').remove()" style="
          width:100%;padding:12px;
          background:linear-gradient(135deg,#7c3aed,#2563eb);
          color:#fff;border:none;border-radius:10px;font-size:14px;
          font-family:'Cairo',sans-serif;cursor:pointer;font-weight:700;
          transition:.18s;letter-spacing:.3px;
        " onmouseover="this.style.filter='brightness(1.1)'" onmouseout="this.style.filter=''">
          ✓ تم
        </button>
      </div>`;
  }

  window.updateSettingsPills = function () {
    var s   = window.A3MSettings ? window.A3MSettings.get() : {};
    var lang  = s.lang  || localStorage.getItem("a3m_lang")  || "ar";
    var theme = s.theme || localStorage.getItem("a3m_theme") || "blue-dark";
    var curr  = s.currency || "DZD";
    document.querySelectorAll("[data-sett-lang]").forEach(function (b) {
      b.classList.toggle("active", b.dataset.settLang === lang);
    });
    document.querySelectorAll("[data-sett-theme]").forEach(function (b) {
      b.classList.toggle("active", b.dataset.settTheme === theme);
    });
    document.querySelectorAll("[data-sett-curr]").forEach(function (b) {
      b.classList.toggle("active", b.dataset.settCurr === curr);
    });
  };

  /* ══════════════════════════════════════════════════════
     PART 3 — FIX canvas left-click
     نستبدل bindCanvasEvents بنسخة نظيفة تشتغل دائماً
  ══════════════════════════════════════════════════════ */
  function patchCanvasEvents() {
    var C = window._A3MCanvas;
    if (!C || !C.canvas) return;

    var canvas = C.canvas;

    // حذف events القديمة بـ clone
    var parent = canvas.parentNode;
    if (!parent) return;
    var fresh = canvas.cloneNode(true);
    parent.replaceChild(fresh, canvas);
    C.canvas = fresh;
    C.ctx    = fresh.getContext("2d");
    fresh.width  = 1200;
    fresh.height = 1200;
    fresh.style.width  = "100%";
    fresh.style.height = "100%";
    var ctx2d = fresh.getContext("2d");
    ctx2d.imageSmoothingEnabled = true;
    ctx2d.imageSmoothingQuality = "high";

    // ── State ──
    var state = { drag: false, resize: false, draw: false, dragOff: null, drawStart: null, resH: null, origL: null };

    function pt(e) {
      var r  = fresh.getBoundingClientRect();
      var sx = fresh.width  / r.width;
      var sy = fresh.height / r.height;
      var s  = e.touches ? e.touches[0] : e;
      return { x: (s.clientX - r.left) * sx, y: (s.clientY - r.top) * sy };
    }

    function findLayer(id) {
      return (C.layers || []).find(function (l) { return l.id === id; }) || null;
    }

    function layerAt(px, py) {
      var ls = C.layers || [];
      for (var i = ls.length - 1; i >= 0; i--) {
        var l = ls[i];
        if (!l.visible || l.hidden) continue;
        var a   = (l.rotation || 0) * Math.PI / 180;
        var cos = Math.cos(-a), sin = Math.sin(-a);
        var lx  = cos*(px-l.x) - sin*(py-l.y);
        var ly  = sin*(px-l.x) + cos*(py-l.y);
        if (lx >= -l.w/2-6 && lx <= l.w/2+6 && ly >= -l.h/2-6 && ly <= l.h/2+6) return l;
      }
      return null;
    }

    function handleAt(layer, px, py) {
      if (!layer || layer.locked) return null;
      var hw  = layer.w / 2, hh = layer.h / 2;
      var a   = (layer.rotation || 0) * Math.PI / 180;
      var cos = Math.cos(-a), sin = Math.sin(-a);
      var lx  = cos*(px-layer.x) - sin*(py-layer.y);
      var ly  = sin*(px-layer.x) + cos*(py-layer.y);
      var hs  = 10;
      var pts = [
        {lx:-hw-4,ly:-hh-4,h:"tl"},{lx:0,ly:-hh-4,h:"tm"},{lx:hw+4,ly:-hh-4,h:"tr"},
        {lx:hw+4,ly:0,h:"mr"},
        {lx:hw+4,ly:hh+4,h:"br"},{lx:0,ly:hh+4,h:"bm"},{lx:-hw-4,ly:hh+4,h:"bl"},
        {lx:-hw-4,ly:0,h:"ml"}
      ];
      for (var i = 0; i < pts.length; i++) {
        if (Math.abs(lx-pts[i].lx) < hs && Math.abs(ly-pts[i].ly) < hs) return pts[i].h;
      }
      if (Math.abs(lx) < 9 && Math.abs(ly-(-hh-22)) < 10) return "rot";
      return null;
    }

    fresh.addEventListener("mousedown", function (e) {
      if (e.button !== 0) return;
      var p  = pt(e);
      var ac = C.activeTool;

      if (ac === "select") {
        var sel = findLayer(C.selectedId);
        if (sel) {
          var h = handleAt(sel, p.x, p.y);
          if (h) { state.resize=true; state.resH=h; state.origL=Object.assign({},sel); state.dragOff=p; return; }
        }
        var hit = layerAt(p.x, p.y);
        if (hit) {
          if (hit.locked) { C.showToast && C.showToast("🔒 مقفولة"); return; }
          C.selectedId  = hit.id;
          state.drag    = true;
          state.dragOff = { x: p.x - hit.x, y: p.y - hit.y };
          C.drawAll && C.drawAll();
        } else {
          C.selectedId = null;
          C.drawAll && C.drawAll();
        }
      } else {
        C.saveHist && C.saveHist();
        state.draw      = true;
        state.drawStart = p;
      }
    });

    fresh.addEventListener("mousemove", function (e) {
      var p  = pt(e);
      if (state.drag && C.selectedId) {
        var l = findLayer(C.selectedId);
        if (l && !l.locked) {
          l.x = C.snap ? C.snap(p.x - state.dragOff.x) : p.x - state.dragOff.x;
          l.y = C.snap ? C.snap(p.y - state.dragOff.y) : p.y - state.dragOff.y;
          C.drawAll && C.drawAll();
        }
      } else if (state.resize && C.selectedId && state.origL) {
        var l2  = findLayer(C.selectedId);
        if (!l2) return;
        var dx  = p.x - state.dragOff.x, dy = p.y - state.dragOff.y;
        var nx  = state.origL.x, ny = state.origL.y, nw = state.origL.w, nh = state.origL.h;
        var rh  = state.resH;
        if (rh === "rot") { l2.rotation = Math.round(Math.atan2(p.x-l2.x, -(p.y-l2.y))*180/Math.PI); C.drawAll && C.drawAll(); return; }
        if (rh.indexOf("r") !== -1) nw = Math.max(10, state.origL.w + dx);
        if (rh.indexOf("l") !== -1) { nw = Math.max(10, state.origL.w - dx); nx = state.origL.x + (state.origL.w-nw)/2; }
        if (rh.indexOf("b") !== -1) nh = Math.max(5,  state.origL.h + dy);
        if (rh.indexOf("t") !== -1) { nh = Math.max(5, state.origL.h - dy); ny = state.origL.y + (state.origL.h-nh)/2; }
        if (l2.type === "circle") nh = nw;
        if (C.snap) { l2.x=C.snap(nx); l2.y=C.snap(ny); l2.w=C.snap(nw); l2.h=C.snap(nh); }
        else { l2.x=nx; l2.y=ny; l2.w=nw; l2.h=nh; }
        C.drawAll && C.drawAll();
      } else {
        // cursor
        var sel2 = findLayer(C.selectedId);
        if (sel2) {
          var h2 = handleAt(sel2, p.x, p.y);
          var cm = {tl:"nw-resize",tr:"ne-resize",bl:"sw-resize",br:"se-resize",tm:"n-resize",bm:"s-resize",ml:"w-resize",mr:"e-resize",rot:"crosshair"};
          fresh.style.cursor = h2 ? (cm[h2]||"crosshair") : (layerAt(p.x,p.y) ? "move" : "default");
        } else {
          fresh.style.cursor = C.activeTool === "select" ? "default" : "crosshair";
        }
        var cEl = document.getElementById("dsCoords");
        if (cEl) cEl.textContent = Math.round(p.x) + ", " + Math.round(p.y);
      }
    });

    document.addEventListener("mouseup", function (e) {
      if (state.draw && state.drawStart) {
        var p   = { x: e.clientX, y: e.clientY };
        var r   = fresh.getBoundingClientRect();
        var sx  = fresh.width / r.width, sy = fresh.height / r.height;
        var ep  = { x: (p.x - r.left) * sx, y: (p.y - r.top) * sy };
        var cx  = (state.drawStart.x + ep.x) / 2;
        var cy  = (state.drawStart.y + ep.y) / 2;
        var w   = Math.max(20, Math.abs(ep.x - state.drawStart.x));
        var h   = Math.max(20, Math.abs(ep.y - state.drawStart.y));
        var fill   = (document.getElementById("shapeFill")   || {}).value || "#7c3aed";
        var stroke = (document.getElementById("shapeStroke") || {}).value || "#c9a84c";
        var sw     = parseInt((document.getElementById("strokeW")      || {}).value) || 2;
        var op     = parseInt((document.getElementById("shapeOpacity") || {}).value) || 100;
        var cr     = parseInt((document.getElementById("cornerRadius") || {}).value) || 0;
        var t      = C.activeTool;
        if      (t==="rect"     && window.addRect)     window.addRect(cx,cy,w,h,fill,stroke,sw,op,{cornerRadius:cr});
        else if (t==="circle"   && window.addCircle)   window.addCircle(cx,cy,Math.min(w,h)/2,fill,stroke,op);
        else if (t==="triangle" && window.addTriangle) window.addTriangle(cx,cy,w,h,fill,stroke,op);
        else if (t==="star"     && window.addStar)     window.addStar(cx,cy,Math.min(w,h)/2,fill,stroke,op);
        else if (t==="line"     && window.addLine)     window.addLine(state.drawStart.x,state.drawStart.y,ep.x,ep.y,fill,sw,op);
        else if (t==="text"     && window.addText)     window.addText();
      }
      state.drag=false; state.resize=false; state.draw=false;
      state.dragOff=null; state.origL=null; state.resH=null; state.drawStart=null;
    });

    fresh.addEventListener("dblclick", function (e) {
      var p   = pt(e);
      var hit = layerAt(p.x, p.y);
      if (hit && hit.type === "text") {
        var nt = prompt("تعديل النص:", hit.text);
        if (nt !== null) { C.saveHist && C.saveHist(); hit.text = nt; C.drawAll && C.drawAll(); }
      }
    });

    // Touch
    fresh.addEventListener("touchstart", function (e) {
      e.preventDefault();
      fresh.dispatchEvent(new MouseEvent("mousedown", {button:0, clientX:e.touches[0].clientX, clientY:e.touches[0].clientY}));
    }, {passive:false});
    fresh.addEventListener("touchmove", function (e) {
      e.preventDefault();
      fresh.dispatchEvent(new MouseEvent("mousemove", {clientX:e.touches[0].clientX, clientY:e.touches[0].clientY}));
    }, {passive:false});
    fresh.addEventListener("touchend", function (e) {
      document.dispatchEvent(new MouseEvent("mouseup", {clientX:(e.changedTouches[0]||{}).clientX||0, clientY:(e.changedTouches[0]||{}).clientY||0}));
    });

    // Keyboard shortcuts
    if (!window._a3mKbBound) {
      window._a3mKbBound = true;
      document.addEventListener("keydown", function (e) {
        var dm = document.getElementById("designerModal");
        if (!dm || !dm.classList.contains("open")) return;
        var ac = window._A3MCanvas;
        if (!ac) return;
        var tag = (document.activeElement || {}).tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

        if ((e.ctrlKey||e.metaKey) && e.key === "z") { e.preventDefault(); ac.undoAction && ac.undoAction(); }
        if ((e.ctrlKey||e.metaKey) && (e.key === "y" || e.key === "Y")) { e.preventDefault(); ac.redoAction && ac.redoAction(); }
        if ((e.ctrlKey||e.metaKey) && (e.key === "d" || e.key === "D")) { e.preventDefault(); if (window.duplicateSelected) window.duplicateSelected(); }
        if ((e.ctrlKey||e.metaKey) && (e.key === "a" || e.key === "A")) { e.preventDefault(); /* select all hook */ }
        if (e.key === "v" || e.key === "V") { if (window.setTool) window.setTool("select"); }
        if (e.key === "t" || e.key === "T") { if (window.setTool) window.setTool("text"); }
        if (e.key === "r" || e.key === "R") { if (window.setTool) window.setTool("rect"); }
        if (e.key === "c" || e.key === "C") { if (window.setTool) window.setTool("circle"); }
        if ((e.key === "Delete" || e.key === "Backspace") && ac.selectedId) {
          ac.saveHist && ac.saveHist();
          ac.layers    = (ac.layers || []).filter(function (l) { return l.id !== ac.selectedId; });
          ac.selectedId = null;
          ac.drawAll && ac.drawAll();
          ac.showToast && ac.showToast("🗑 حُذف");
        }
      });
    }

    // إعادة رسم بعد ربط الأحداث
    C.drawAll && C.drawAll();
    console.log("%c✅ A3M canvas events rebound", "color:#7c3aed;font-weight:700");
  }

  /* ══════════════════════════════════════════════════════
     PART 4 — Watch designer open → rebind canvas each time
  ══════════════════════════════════════════════════════ */
  function watchDesignerOpen() {
    var dm = document.getElementById("designerModal");
    if (!dm) { setTimeout(watchDesignerOpen, 200); return; }

    var obs = new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        if (m.target.id === "designerModal" && m.target.classList.contains("open")) {
          dm.style.removeProperty("display"); // ضمان الظهور
          setTimeout(function () {
            patchCanvasEvents();
            patchSettingsButton();
          }, 80);
        }
      });
    });
    obs.observe(dm, { attributes: true, attributeFilter: ["class"] });
  }

  /* ══════════════════════════════════════════════════════
     PART 5 — UI polish (CSS injection)
  ══════════════════════════════════════════════════════ */
  function injectStyles() {
    if (document.getElementById("a3m-v4-fix-css")) return;
    var s = document.createElement("style");
    s.id  = "a3m-v4-fix-css";
    s.textContent = `
      /* ── Back button always visible & styled ── */
      #designerModal button[onclick*="closeDesigner"],
      #designerModal [data-action="close"] {
        background: rgba(239,68,68,.08) !important;
        border-color: rgba(239,68,68,.22) !important;
        color: #f87171 !important;
        position: relative !important;
        z-index: 10001 !important;
        pointer-events: auto !important;
      }
      #designerModal button[onclick*="closeDesigner"]:hover,
      #designerModal [data-action="close"]:hover {
        background: rgba(239,68,68,.18) !important;
        border-color: rgba(239,68,68,.45) !important;
        color: #fca5a5 !important;
        transform: translateY(-1px) !important;
        box-shadow: 0 4px 14px rgba(239,68,68,.2) !important;
      }

      /* ── Settings button glow ── */
      #dsSettingsBtn {
        background: rgba(201,168,76,.07) !important;
        border-color: rgba(201,168,76,.2) !important;
        color: #c9a84c !important;
      }
      #dsSettingsBtn:hover {
        background: rgba(201,168,76,.15) !important;
        border-color: rgba(201,168,76,.4) !important;
        box-shadow: 0 4px 14px rgba(201,168,76,.2) !important;
      }

      /* ── Topbar buttons (cleaner) ── */
      .designer-topbar .d-btn {
        font-size: 12px !important;
        padding: 6px 11px !important;
        border-radius: 9px !important;
        transition: all .18s cubic-bezier(.2,.8,.3,1) !important;
      }
      .designer-topbar .d-btn:hover {
        transform: translateY(-1px) !important;
        box-shadow: 0 4px 12px rgba(124,58,237,.2) !important;
      }

      /* ── Tool buttons ── */
      .d-tool-btn {
        position: relative !important;
        transition: all .2s cubic-bezier(.2,.8,.3,1) !important;
      }
      .d-tool-btn.active::after {
        content: '' !important;
        position: absolute !important;
        bottom: 4px !important;
        left: 50% !important;
        transform: translateX(-50%) !important;
        width: 4px !important;
        height: 4px !important;
        background: #c9a84c !important;
        border-radius: 50% !important;
        box-shadow: 0 0 6px rgba(201,168,76,.7) !important;
      }

      /* ── Panel inputs ── */
      .d-panel input:focus,
      .d-panel select:focus {
        border-color: rgba(124,58,237,.5) !important;
        box-shadow: 0 0 0 2px rgba(124,58,237,.1) !important;
        outline: none !important;
      }

      /* ── Canvas glow ── */
      #designCanvas {
        box-shadow:
          0 0 0 1px rgba(124,58,237,.25),
          0 0 0 3px rgba(0,0,0,.5),
          0 16px 60px rgba(0,0,0,.75),
          0 0 80px rgba(124,58,237,.07) !important;
      }

      /* ── Scrollbars ── */
      .designer-modal *::-webkit-scrollbar { width: 3px; height: 3px; }
      .designer-modal *::-webkit-scrollbar-track { background: transparent; }
      .designer-modal *::-webkit-scrollbar-thumb { background: rgba(124,58,237,.25); border-radius: 2px; }

      /* ── Template items ── */
      .template-thumb:hover,
      .ds-tmpl-mini-item:hover {
        transform: translateY(-2px) scale(1.02) !important;
        box-shadow: 0 8px 20px rgba(124,58,237,.22) !important;
      }

      /* ── Export dropdown ── */
      .ds-export-menu:hover .ds-export-dd { display: block !important; }

      /* ── Toast ── */
      #dsToast {
        backdrop-filter: blur(12px) !important;
        border-radius: 12px !important;
      }

      /* ── Settings modal ── */
      #dsSettingsModal > div {
        backdrop-filter: blur(4px) !important;
      }
    `;
    document.head.appendChild(s);
  }

  /* ══════════════════════════════════════════════════════
     BOOT
  ══════════════════════════════════════════════════════ */
  function boot() {
    injectStyles();
    patchCloseDesigner();
    watchDesignerOpen();

    // انتظر _A3MCanvas لإصلاح الكانفاس إن كان الدزاينر مفتوحاً مسبقاً
    var tryCanvas = function (n) {
      if (window._A3MCanvas && window._A3MCanvas.canvas) {
        var dm = document.getElementById("designerModal");
        if (dm && dm.classList.contains("open")) {
          patchCanvasEvents();
          patchSettingsButton();
        }
      } else if (n < 30) {
        setTimeout(function () { tryCanvas(n + 1); }, 100);
      }
    };
    tryCanvas(0);

    // أصلح زر الإعدادات بعد تحميل DOM
    setTimeout(patchSettingsButton, 500);
    setTimeout(patchSettingsButton, 1500); // fallback

    console.log("%c✅ A3M inline fix v4 — active", "color:#c9a84c;font-weight:700;font-size:12px");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(boot, 200); });
  } else {
    setTimeout(boot, 200);
  }


})();
