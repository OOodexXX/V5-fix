// ============================================================
// scripts/designer/designer.js — A3M Designer V4
// المصمم الجديد كامل في ملف واحد (بدون مكتبات):
//   • الموديل: منتج + أوجه (أمام/خلف) + عناصر (نص/صورة/شكل) بالمليمتر
//   • الرسم على canvas واحد (المنتج + التصميم + حدود الطباعة + مقابض التحديد)
//   • الواجهة: شريط أدوات، مكتبة، خصائص سياقية، شريط سفلي
//   • الحفظ التلقائي في IndexedDB، التصدير 300 DPI، السلة والطلب
// المعاينة 3D في designer-3d.js وتتحمّل فقط لما الزبون يفتحها.
// الواجهة العامة: window.openDesigner(mode, catId, subId) و window.closeDesigner()
// ============================================================
(function () {
  "use strict";

  // ════════════════════════════════════════════════════════════
  // §1 — أدوات صغيرة
  // ════════════════════════════════════════════════════════════
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var round = function (v, d) { var p = Math.pow(10, d || 0); return Math.round(v * p) / p; };
  var uid = function (p) { return (p || "e") + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  var deg = Math.PI / 180;
  var isAr = function (t) { return /[\u0600-\u06FF]/.test(t || ""); };
  var esc = function (t) { return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  function debounce(fn, ms) { var t; return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms); }; }
  function h(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "class") e.className = attrs[k];
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    });
    if (html != null) e.innerHTML = html;
    return e;
  }
  function fmtDzd(n) { return Math.round(n).toLocaleString("en-US") + " دج"; }

  // أيقونات (stroke) — نفس الستايل في كل الواجهة
  var IC = {
    templates: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
    text: '<path d="M5 6V4h14v2"/><path d="M12 4v16"/><path d="M9 20h6"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    upload: '<path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 9a4.5 4.5 0 0 1-1 8.9"/><path d="M12 12v9"/><path d="m8.5 15.5 3.5-3.5 3.5 3.5"/>',
    shapes: '<circle cx="7.5" cy="7.5" r="4"/><circle cx="16.5" cy="7.5" r="4"/><circle cx="7.5" cy="16.5" r="4"/><circle cx="16.5" cy="16.5" r="4"/>',
    sticker: '<path d="M15.5 3H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h7l8-8V6a3 3 0 0 0-3-3z"/><path d="M13 21v-5a3 3 0 0 1 3-3h5"/><path d="M8.5 10h.01M14.5 10h.01"/><path d="M8.5 14.5c1 1 2.3 1.5 3.5 1.5"/>',
    bg: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m3 15 6-6M3 21 21 3M9 21l12-12M15 21l6-6"/>',
    product: '<path d="M4 9h12v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
    align: '<path d="M4 4v16"/><rect x="8" y="6" width="12" height="4" rx="1"/><rect x="8" y="14" width="7" height="4" rx="1"/>',
    order: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>',
    flip: '<path d="M12 3v18"/><path d="M8 7 3 12l5 5V7z"/><path d="M16 7l5 5-5 5V7z"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    heart: '<path d="M12 21s-7.5-4.6-9.5-9.3C1 8 3.4 4.5 7 4.5c2 0 3.5 1 5 3 1.5-2 3-3 5-3 3.6 0 6 3.5 4.5 7.2C19.5 16.4 12 21 12 21z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>',
    italic: '<path d="M10 5h8M6 19h8M14 5l-4 14"/>',
    underline: '<path d="M7 4v7a5 5 0 0 0 10 0V4"/><path d="M5 20h14"/>',
    aLeft: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>',
    aCenter: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>',
    aRight: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',
    alL: '<path d="M4 3v18"/><rect x="7" y="6" width="13" height="4" rx="1"/><rect x="7" y="14" width="8" height="4" rx="1"/>',
    alCH: '<path d="M12 3v18"/><rect x="5" y="6" width="14" height="4" rx="1"/><rect x="8" y="14" width="8" height="4" rx="1"/>',
    alR: '<path d="M20 3v18"/><rect x="4" y="6" width="13" height="4" rx="1"/><rect x="9" y="14" width="8" height="4" rx="1"/>',
    alT: '<path d="M3 4h18"/><rect x="6" y="7" width="4" height="13" rx="1"/><rect x="14" y="7" width="4" height="8" rx="1"/>',
    alCV: '<path d="M3 12h18"/><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="8" width="4" height="8" rx="1"/>',
    alB: '<path d="M3 20h18"/><rect x="6" y="4" width="4" height="13" rx="1"/><rect x="14" y="9" width="4" height="8" rx="1"/>',
    disH: '<path d="M4 3v18M20 3v18"/><rect x="9.5" y="7" width="5" height="10" rx="1"/>',
    disV: '<path d="M3 4h18M3 20h18"/><rect x="7" y="9.5" width="10" height="5" rx="1"/>',
    up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    down: '<path d="M12 5v14M5 12l7 7 7-7"/>',
    top: '<path d="M5 4h14M12 20V8M6 14l6-6 6 6"/>',
    bottom: '<path d="M5 20h14M12 4v12M6 10l6 6 6-6"/>',
    replace: '<path d="M4 7h11l-3-3M20 17H9l3 3"/>',
    grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'
  };
  function icon(name, cls) { return '<svg class="dz-i' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24">' + (IC[name] || "") + "</svg>"; }

  // ════════════════════════════════════════════════════════════
  // §2 — الخطوط
  // ════════════════════════════════════════════════════════════
  // id = اسم الخط في Google Fonts. ar = يدعم العربي.
  var FONTS = [
    { id: "Cairo", ar: 1, w: "400;700;900" },
    { id: "Tajawal", ar: 1, w: "400;700;900" },
    { id: "Almarai", ar: 1, w: "400;700;800" },
    { id: "Amiri", ar: 1, w: "400;700" },
    { id: "Reem Kufi", ar: 1, w: "400;700" },
    { id: "Aref Ruqaa", ar: 1, w: "400;700" },
    { id: "Lalezar", ar: 1, w: "400" },
    { id: "El Messiri", ar: 1, w: "400;700" },
    { id: "Changa", ar: 1, w: "400;700" },
    { id: "Marhey", ar: 1, w: "400;700" },
    { id: "Rakkas", ar: 1, w: "400" },
    { id: "Lemonada", ar: 1, w: "400;700" },
    { id: "Inter", ar: 0, w: "400;700;900" },
    { id: "Pacifico", ar: 0, w: "400" },
    { id: "Bebas Neue", ar: 0, w: "400" },
    { id: "Dancing Script", ar: 0, w: "400;700" },
    { id: "Permanent Marker", ar: 0, w: "400" },
    { id: "Playfair Display", ar: 0, w: "400;700;900" },
    { id: "Lobster", ar: 0, w: "400" },
    { id: "Montserrat", ar: 0, w: "400;700;900" },
    { id: "Caveat", ar: 0, w: "400;700" },
    { id: "Orbitron", ar: 0, w: "400;700" }
  ];
  var EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  function fontFamily(id) { return id === "emoji" ? EMOJI_FONT : '"' + id + '","Cairo",sans-serif'; }
  var fontsLinked = false;
  function linkFonts() {
    if (fontsLinked) return; fontsLinked = true;
    var fam = FONTS.map(function (f) {
      var w = f.w.indexOf(";") > -1 ? ":wght@" + f.w : "";
      return "family=" + f.id.replace(/ /g, "+") + w;
    }).join("&");
    var l = h("link", { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?" + fam + "&display=swap" });
    document.head.appendChild(l);
    if (document.fonts) document.fonts.addEventListener("loadingdone", function () { remeasureAll(); requestRender(true); });
  }
  var fontReady = {};
  function ensureFont(id, bold) {
    if (!document.fonts || id === "emoji") return;
    var key = id + (bold ? "b" : "");
    if (fontReady[key]) return;
    fontReady[key] = 1;
    document.fonts.load((bold ? "700 " : "400 ") + '40px "' + id + '"', "أبجد abc").then(function () { remeasureAll(); requestRender(true); }).catch(function () {});
  }

  // ════════════════════════════════════════════════════════════
  // §3 — المنتجات (أبعاد الطباعة بالمليمتر + رسم المنتج)
  // ════════════════════════════════════════════════════════════
  // scene = مساحة المشهد بالمليمتر. face.at = مكان الوجه في المشهد (أعلى يسار منطقة الطباعة).
  // bleed = الامتداد خارج حد القص. safe = الهامش الآمن للعناصر المهمة.
  // priceKey يطابق BASE_PRICES في functions/catalog.js
  var COLORS_MUG = ["#ffffff", "#111318", "#c62828", "#1e3a8a", "#f5c542", "#e8a0bf", "#2e7d32", "#9ca3af"];
  var COLORS_TEX = ["#ffffff", "#111318", "#9ca3af", "#1e3a8a", "#c62828", "#2e7d32", "#f5e6c8", "#6b21a8", "#f59e0b"];
  var PRODUCTS = {
    mug: {
      name: "كوب سيراميك", sub: "11 أونصة · طباعة حرارية", priceKey: "mug", icon: "product",
      scene: { w: 180, h: 150 }, bleed: 2, safe: 4, colors: COLORS_MUG, has3D: true,
      faces: [
        { id: "front", name: "أمام", w: 80, h: 80, at: { x: 40, y: 37 } },
        { id: "back", name: "خلف", w: 80, h: 80, at: { x: 60, y: 37 } }
      ],
      draw: drawMug, shade: shadeMug
    },
    tshirt: {
      name: "تيشيرت قطن", sub: "طباعة DTF · أمام وخلف", priceKey: "tshirt", icon: "text",
      scene: { w: 820, h: 800 }, bleed: 0, safe: 10, colors: COLORS_TEX,
      faces: [
        { id: "front", name: "أمام", w: 300, h: 380, at: { x: 260, y: 170 } },
        { id: "back", name: "خلف", w: 300, h: 400, at: { x: 260, y: 130 } }
      ],
      draw: drawShirt
    },
    hoodie: {
      name: "هودي", sub: "طباعة DTF · أمام وخلف", priceKey: "hoodie", icon: "text",
      scene: { w: 900, h: 860 }, bleed: 0, safe: 10, colors: COLORS_TEX,
      faces: [
        { id: "front", name: "أمام", w: 280, h: 260, at: { x: 310, y: 250 } },
        { id: "back", name: "خلف", w: 320, h: 380, at: { x: 290, y: 220 } }
      ],
      draw: drawHoodie
    },
    hat: {
      name: "كاب", sub: "طباعة أمامية", priceKey: "hat", icon: "text",
      scene: { w: 260, h: 200 }, bleed: 0, safe: 4, colors: COLORS_TEX,
      faces: [{ id: "front", name: "أمام", w: 100, h: 55, at: { x: 80, y: 62 } }],
      draw: drawCap
    },
    bag: {
      name: "حقيبة قماش", sub: "Tote bag · وجه واحد", priceKey: "bag", icon: "text",
      scene: { w: 520, h: 620 }, bleed: 0, safe: 10, colors: ["#f5e6c8", "#ffffff", "#111318", "#1e3a8a", "#c62828"],
      faces: [{ id: "front", name: "أمام", w: 280, h: 300, at: { x: 120, y: 250 } }],
      draw: drawBag
    },
    paper: {
      name: "ورق مطبوع", sub: "A4", priceKey: "paper", icon: "text",
      scene: { w: 270, h: 357 }, bleed: 3, safe: 5, colors: ["#ffffff", "#f8f4ea", "#eef2ff"],
      faces: [{ id: "front", name: "الوجه", w: 210, h: 297, at: { x: 30, y: 30 } }],
      draw: drawPaper
    },
    laser: {
      name: "ميدالية / بادج", sub: "حفر ليزر", priceKey: "default", icon: "text",
      scene: { w: 110, h: 80 }, bleed: 0, safe: 2, colors: ["#d6b25e", "#c0c4cc", "#7a4a26", "#111318"],
      faces: [{ id: "front", name: "الوجه", w: 60, h: 36, at: { x: 32, y: 24 } }],
      draw: drawTag
    },
    stamp: {
      name: "ختم", sub: "ختم دائري 40 مم", priceKey: "stamps", icon: "text",
      scene: { w: 80, h: 80 }, bleed: 0, safe: 2, colors: ["#1e3a8a", "#c62828", "#111318", "#2e7d32"], inkMode: true,
      faces: [{ id: "front", name: "الوجه", w: 40, h: 40, at: { x: 20, y: 20 }, round: true }],
      draw: drawStamp
    }
  };
  // مقاسات الورق حسب الاختيار في نافذة المنتجات
  var PAPER_SIZES = { a4: [210, 297, "A4"], a3: [297, 420, "A3"], "business-card": [90, 50, "بطاقة أعمال"], poster: [420, 594, "بوستر A2"] };
  function applyPaperSize(sub) {
    var p = PRODUCTS.paper, s = PAPER_SIZES[sub] || PAPER_SIZES.a4;
    var m = Math.round(Math.max(s[0], s[1]) * 0.12);
    p.scene = { w: s[0] + m * 2, h: s[1] + m * 2 };
    p.sub = s[2];
    p.faces = [{ id: "front", name: "الوجه", w: s[0], h: s[1], at: { x: m, y: m } }];
    if (sub === "business-card") p.faces.push({ id: "back", name: "الخلف", w: s[0], h: s[1], at: { x: m, y: m } });
  }
  // الربط مع فئات نافذة اختيار المنتج
  var CAT_MAP = { mug: "mug", mugs: "mug", hat: "hat", cap: "hat", tshirt: "tshirt", hoodie: "hoodie", paper: "paper", papers: "paper", bag: "bag", packs: "bag", laser: "laser", accessories: "laser", stamp: "stamp", stamps: "stamp" };

  function shade(hex, amt) { // amt -1..1
    var c = hex.replace("#", ""); if (c.length === 3) c = c.replace(/./g, "$&$&");
    var n = parseInt(c, 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    var t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  function lum(hex) { var c = hex.replace("#", ""); var n = parseInt(c, 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }

  // ── الكوب ── (الوجه الخلفي = نفس الكوب والمقبض على اليسار)
  var MUG = { x0: 38, x1: 122, top: 30, bot: 126, rx: 42, ry: 7.5 };
  function mugBodyPath(ctx) {
    var cx = (MUG.x0 + MUG.x1) / 2;
    ctx.beginPath();
    ctx.moveTo(MUG.x0, MUG.top);
    ctx.lineTo(MUG.x0, MUG.bot - 2);
    ctx.ellipse(cx, MUG.bot - 2, MUG.rx, MUG.ry - 1, 0, Math.PI, 0, true);
    ctx.lineTo(MUG.x1, MUG.top);
    ctx.ellipse(cx, MUG.top, MUG.rx, MUG.ry, 0, 0, Math.PI, true);
    ctx.closePath();
  }
  function mugGrad(ctx, a) {
    var g = ctx.createLinearGradient(MUG.x0, 0, MUG.x1, 0);
    g.addColorStop(0, "rgba(0,0,0," + (0.30 * a) + ")");
    g.addColorStop(0.10, "rgba(0,0,0," + (0.10 * a) + ")");
    g.addColorStop(0.28, "rgba(255,255,255," + (0.0) + ")");
    g.addColorStop(0.36, "rgba(255,255,255," + (0.55 * a) + ")");
    g.addColorStop(0.44, "rgba(255,255,255,0)");
    g.addColorStop(0.78, "rgba(0,0,0," + (0.06 * a) + ")");
    g.addColorStop(1, "rgba(0,0,0," + (0.34 * a) + ")");
    return g;
  }
  function drawMug(ctx, face, color) {
    var flip = face.id === "back";
    ctx.save();
    if (flip) { ctx.translate(PRODUCTS.mug.scene.w, 0); ctx.scale(-1, 1); }
    var cx = (MUG.x0 + MUG.x1) / 2;
    // ظل
    var sg = ctx.createRadialGradient(cx + 8, MUG.bot + 2, 4, cx + 8, MUG.bot + 2, 70);
    sg.addColorStop(0, "rgba(20,20,40,.30)"); sg.addColorStop(1, "rgba(20,20,40,0)");
    ctx.fillStyle = sg; ctx.beginPath(); ctx.ellipse(cx + 10, MUG.bot + 1, 68, 10, 0, 0, Math.PI * 2); ctx.fill();
    // المقبض: شكل مصمت بتدرج حتى يبان مجسّم
    var dark = lum(color) < 0.35, X = MUG.x1, Y = MUG.top;
    ctx.beginPath();
    ctx.moveTo(X - 6, Y + 14);
    ctx.bezierCurveTo(X + 30, Y + 4, X + 50, Y + 30, X + 46, Y + 52);
    ctx.bezierCurveTo(X + 42, Y + 76, X + 22, Y + 86, X - 6, Y + 84);
    ctx.lineTo(X - 6, Y + 72);
    ctx.bezierCurveTo(X + 14, Y + 72, X + 31, Y + 64, X + 33, Y + 50);
    ctx.bezierCurveTo(X + 35, Y + 33, X + 22, Y + 24, X - 6, Y + 27);
    ctx.closePath();
    var hg = ctx.createLinearGradient(X, Y + 10, X + 48, Y + 80);
    hg.addColorStop(0, shade(color, dark ? 0.05 : -0.2)); hg.addColorStop(0.45, shade(color, dark ? 0.2 : 0.02)); hg.addColorStop(1, shade(color, dark ? -0.2 : -0.3));
    ctx.fillStyle = hg; ctx.fill();
    ctx.beginPath(); ctx.moveTo(X + 4, Y + 15); ctx.bezierCurveTo(X + 30, Y + 10, X + 45, Y + 32, X + 42, Y + 50);
    ctx.strokeStyle = "rgba(255,255,255," + (dark ? 0.25 : 0.7) + ")"; ctx.lineWidth = 1.6; ctx.lineCap = "round"; ctx.stroke();
    // الجسم
    mugBodyPath(ctx);
    ctx.fillStyle = color; ctx.fill();
    ctx.fillStyle = mugGrad(ctx, dark ? 0.7 : 1); ctx.fill();
    // الحافة العلوية والداخل
    ctx.beginPath(); ctx.ellipse(cx, MUG.top, MUG.rx, MUG.ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(color, dark ? 0.12 : -0.04); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx, MUG.top + 0.6, MUG.rx - 2.6, MUG.ry - 1.8, 0, 0, Math.PI * 2);
    var ig = ctx.createLinearGradient(0, MUG.top - 6, 0, MUG.top + 6);
    ig.addColorStop(0, shade(color, dark ? 0.0 : -0.28)); ig.addColorStop(1, shade(color, dark ? 0.1 : -0.08));
    ctx.fillStyle = ig; ctx.fill();
    ctx.restore();
  }
  function shadeMug(ctx, face, color) {
    // ظلال الأسطوانة فوق التصميم حتى يبان مطبوع على الكوب
    var flip = face.id === "back";
    ctx.save();
    if (flip) { ctx.translate(PRODUCTS.mug.scene.w, 0); ctx.scale(-1, 1); }
    mugBodyPath(ctx); ctx.clip();
    ctx.globalCompositeOperation = "multiply";
    var g = ctx.createLinearGradient(MUG.x0, 0, MUG.x1, 0);
    g.addColorStop(0, "rgba(0,0,0,.32)"); g.addColorStop(0.12, "rgba(0,0,0,.08)"); g.addColorStop(0.3, "rgba(0,0,0,0)");
    g.addColorStop(0.75, "rgba(0,0,0,0)"); g.addColorStop(0.9, "rgba(0,0,0,.1)"); g.addColorStop(1, "rgba(0,0,0,.36)");
    ctx.fillStyle = g; ctx.fillRect(MUG.x0, MUG.top - 10, MUG.x1 - MUG.x0, MUG.bot - MUG.top + 20);
    ctx.globalCompositeOperation = "screen";
    var s = ctx.createLinearGradient(MUG.x0, 0, MUG.x1, 0);
    s.addColorStop(0.28, "rgba(255,255,255,0)"); s.addColorStop(0.36, "rgba(255,255,255,.28)"); s.addColorStop(0.44, "rgba(255,255,255,0)");
    ctx.fillStyle = s; ctx.fillRect(MUG.x0, MUG.top - 10, MUG.x1 - MUG.x0, MUG.bot - MUG.top + 20);
    ctx.restore();
  }

  // ── التيشيرت والهودي ──
  function shirtPath(ctx, back, longSleeve) {
    var neckY = back ? 60 : 92;
    ctx.beginPath();
    ctx.moveTo(300, 40);
    ctx.quadraticCurveTo(410, neckY + (back ? 0 : 10), 520, 40);   // فتحة الرقبة
    ctx.lineTo(640, 78);
    if (longSleeve) {
      ctx.lineTo(760, 250); ctx.lineTo(800, 610); ctx.lineTo(720, 625); ctx.lineTo(680, 330);
    } else {
      ctx.lineTo(800, 220); ctx.lineTo(720, 330);
    }
    ctx.lineTo(668, 300);
    ctx.lineTo(668, 760);
    ctx.quadraticCurveTo(410, 778, 152, 760);
    ctx.lineTo(152, 300);
    if (longSleeve) {
      ctx.lineTo(140, 330); ctx.lineTo(100, 625); ctx.lineTo(20, 610); ctx.lineTo(60, 250);
    } else {
      ctx.lineTo(100, 330); ctx.lineTo(20, 220);
    }
    ctx.lineTo(180, 78);
    ctx.closePath();
  }
  function fabricShade(ctx, x0, x1, y0, y1, color) {
    var dark = lum(color) < 0.35;
    var g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, "rgba(0,0,0," + (dark ? 0.25 : 0.12) + ")");
    g.addColorStop(0.18, "rgba(0,0,0,0)");
    g.addColorStop(0.5, "rgba(255,255,255," + (dark ? 0.06 : 0.08) + ")");
    g.addColorStop(0.82, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0," + (dark ? 0.25 : 0.12) + ")");
    ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  function drawShirt(ctx, face, color, hoodie) {
    var back = face.id === "back";
    ctx.save();
    ctx.shadowColor = "rgba(20,20,50,.18)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
    shirtPath(ctx, back, hoodie);
    ctx.fillStyle = color; ctx.fill();
    ctx.restore();
    ctx.save(); shirtPath(ctx, back, hoodie); ctx.clip();
    fabricShade(ctx, 0, 820, 0, 800, color);
    // خياطة الرقبة والأكمام
    ctx.strokeStyle = "rgba(0,0,0,.12)"; ctx.lineWidth = 3;
    var neckY = back ? 60 : 92;
    ctx.beginPath(); ctx.moveTo(300, 40); ctx.quadraticCurveTo(410, neckY + (back ? 0 : 10) + 22, 520, 40); ctx.stroke();
    if (!hoodie) {
      ctx.beginPath(); ctx.moveTo(152, 300); ctx.lineTo(180, 90); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(668, 300); ctx.lineTo(640, 90); ctx.stroke();
    }
    ctx.restore();
    ctx.save(); shirtPath(ctx, back, hoodie); ctx.strokeStyle = "rgba(0,0,0,.14)"; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  }
  function drawHoodie(ctx, face, color) {
    var back = face.id === "back";
    ctx.save(); ctx.translate(40, 60);
    drawShirt(ctx, face, color, true);
    // القبعة (hood)
    ctx.beginPath();
    if (back) {
      ctx.moveTo(280, 48); ctx.quadraticCurveTo(410, -60, 540, 48); ctx.quadraticCurveTo(410, 150, 280, 48);
    } else {
      ctx.moveTo(285, 45); ctx.quadraticCurveTo(410, -55, 535, 45); ctx.quadraticCurveTo(480, 50, 410, 130); ctx.quadraticCurveTo(340, 50, 285, 45);
    }
    ctx.fillStyle = shade(color, lum(color) < 0.35 ? 0.06 : -0.06); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.14)"; ctx.lineWidth = 2; ctx.stroke();
    if (!back) {
      // الجيب
      ctx.beginPath(); ctx.moveTo(260, 560); ctx.lineTo(560, 560); ctx.lineTo(600, 700); ctx.lineTo(220, 700); ctx.closePath();
      ctx.strokeStyle = "rgba(0,0,0,.16)"; ctx.lineWidth = 3; ctx.stroke();
      // الحبال
      ctx.strokeStyle = shade(color, -0.2); ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(380, 120); ctx.lineTo(372, 230); ctx.moveTo(440, 120); ctx.lineTo(448, 230); ctx.stroke();
    }
    ctx.restore();
  }
  // ── الكاب ──
  function drawCap(ctx, face, color) {
    var dark = lum(color) < 0.35;
    ctx.save();
    var sg = ctx.createRadialGradient(130, 175, 10, 130, 175, 120);
    sg.addColorStop(0, "rgba(20,20,40,.22)"); sg.addColorStop(1, "rgba(20,20,40,0)");
    ctx.fillStyle = sg; ctx.beginPath(); ctx.ellipse(130, 175, 120, 16, 0, 0, Math.PI * 2); ctx.fill();
    // التاج
    ctx.beginPath(); ctx.moveTo(30, 140); ctx.bezierCurveTo(30, 20, 230, 20, 230, 140); ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    var g = ctx.createLinearGradient(30, 0, 230, 0);
    g.addColorStop(0, "rgba(0,0,0,.22)"); g.addColorStop(0.3, "rgba(0,0,0,0)"); g.addColorStop(0.5, "rgba(255,255,255,.12)"); g.addColorStop(0.7, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.22)");
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.12)"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(130, 50); ctx.lineTo(130, 58); ctx.stroke();
    ctx.beginPath(); ctx.arc(130, 48, 4, 0, Math.PI * 2); ctx.fillStyle = shade(color, -0.1); ctx.fill();
    // الحافة الأمامية (visor) قدّام التاج
    ctx.beginPath(); ctx.moveTo(22, 136); ctx.quadraticCurveTo(130, 118, 238, 136); ctx.quadraticCurveTo(250, 150, 236, 158);
    ctx.quadraticCurveTo(130, 188, 24, 158); ctx.quadraticCurveTo(10, 150, 22, 136); ctx.closePath();
    var vg = ctx.createLinearGradient(0, 120, 0, 185); vg.addColorStop(0, shade(color, dark ? 0.14 : -0.04)); vg.addColorStop(1, shade(color, dark ? -0.1 : -0.22));
    ctx.fillStyle = vg; ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.12)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(30, 145); ctx.quadraticCurveTo(130, 128, 230, 145); ctx.setLineDash([3, 3]); ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }
  function drawBag(ctx, face, color) {
    ctx.save();
    ctx.strokeStyle = shade(color, -0.18); ctx.lineWidth = 18; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(170, 170); ctx.bezierCurveTo(170, 20, 350, 20, 350, 170); ctx.stroke();
    ctx.shadowColor = "rgba(20,20,50,.18)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;
    ctx.fillStyle = color; ctx.fillRect(60, 160, 400, 440);
    ctx.restore();
    fabricShade(ctx, 60, 460, 160, 600, color);
    ctx.strokeStyle = "rgba(0,0,0,.12)"; ctx.lineWidth = 2; ctx.strokeRect(60, 160, 400, 440);
    ctx.beginPath(); ctx.moveTo(60, 182); ctx.lineTo(460, 182); ctx.setLineDash([6, 6]); ctx.stroke(); ctx.setLineDash([]);
  }
  function drawPaper(ctx, face, color) {
    ctx.save();
    ctx.shadowColor = "rgba(20,20,50,.2)"; ctx.shadowBlur = Math.max(8, face.w * 0.05); ctx.shadowOffsetY = face.w * 0.02;
    ctx.fillStyle = color; ctx.fillRect(face.at.x, face.at.y, face.w, face.h);
    ctx.restore();
  }
  function drawTag(ctx, face, color) {
    ctx.save();
    ctx.shadowColor = "rgba(20,20,50,.25)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    rr(ctx, 24, 18, 76, 48, 8); ctx.fillStyle = color; ctx.fill();
    ctx.restore();
    var g = ctx.createLinearGradient(24, 18, 100, 66); g.addColorStop(0, "rgba(255,255,255,.35)"); g.addColorStop(0.5, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(0,0,0,.18)");
    rr(ctx, 24, 18, 76, 48, 8); ctx.fillStyle = g; ctx.fill();
    ctx.beginPath(); ctx.arc(16, 42, 7, 0, Math.PI * 2); ctx.strokeStyle = "#a8abb3"; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.beginPath(); ctx.arc(28, 42, 2.4, 0, Math.PI * 2); ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fill();
  }
  function drawStamp(ctx) {
    ctx.save();
    ctx.shadowColor = "rgba(20,20,50,.25)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    ctx.beginPath(); ctx.arc(40, 40, 24, 0, Math.PI * 2); ctx.fillStyle = "#f4f1ea"; ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(40, 40, 24, 0, Math.PI * 2); ctx.strokeStyle = "rgba(0,0,0,.15)"; ctx.lineWidth = 0.8; ctx.stroke();
  }
  function rr(ctx, x, y, w, hh, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(hh) / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + hh, r); ctx.arcTo(x + w, y + hh, x, y + hh, r);
    ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ════════════════════════════════════════════════════════════
  // §4 — الأشكال والملصقات والخلفيات
  // ════════════════════════════════════════════════════════════
  var SHAPES = [
    { id: "rect", name: "مربع" }, { id: "rounded", name: "مربع دائري" }, { id: "circle", name: "دائرة" },
    { id: "triangle", name: "مثلث" }, { id: "star", name: "نجمة" }, { id: "heart", name: "قلب" },
    { id: "hexagon", name: "سداسي" }, { id: "crescent", name: "هلال" }, { id: "line", name: "خط" },
    { id: "arrow", name: "سهم" }, { id: "ring", name: "إطار دائري" }, { id: "frame", name: "إطار" }
  ];
  function shapePath(ctx, el, w, hh) {
    var s = el.shape, hw = w / 2, hh2 = hh / 2, i;
    ctx.beginPath();
    switch (s) {
      case "rect": ctx.rect(-hw, -hh2, w, hh); break;
      case "frame": ctx.rect(-hw, -hh2, w, hh); break;
      case "rounded": rr(ctx, -hw, -hh2, w, hh, Math.min(w, hh) * ((el.radius == null ? 20 : el.radius) / 100)); break;
      case "circle": case "ring": ctx.ellipse(0, 0, hw, hh2, 0, 0, Math.PI * 2); break;
      case "triangle": ctx.moveTo(0, -hh2); ctx.lineTo(hw, hh2); ctx.lineTo(-hw, hh2); ctx.closePath(); break;
      case "star":
        for (i = 0; i < 10; i++) {
          var r = i % 2 ? 0.45 : 1, a = -Math.PI / 2 + i * Math.PI / 5;
          ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * hw * r, Math.sin(a) * hh2 * r * 1.05 + hh2 * 0.05);
        }
        ctx.closePath(); break;
      case "heart":
        ctx.moveTo(0, hh2 * 0.9);
        ctx.bezierCurveTo(-hw * 1.1, hh2 * 0.05, -hw * 0.9, -hh2 * 1.05, 0, -hh2 * 0.45);
        ctx.bezierCurveTo(hw * 0.9, -hh2 * 1.05, hw * 1.1, hh2 * 0.05, 0, hh2 * 0.9);
        ctx.closePath(); break;
      case "hexagon":
        for (i = 0; i < 6; i++) { var b = Math.PI / 6 + i * Math.PI / 3; ctx[i ? "lineTo" : "moveTo"](Math.cos(b) * hw, Math.sin(b) * hh2); }
        ctx.closePath(); break;
      case "crescent":
        ctx.ellipse(0, 0, hw, hh2, 0, Math.PI * 0.32, Math.PI * 1.68, false);
        ctx.ellipse(hw * 0.38, -hh2 * 0.06, hw * 0.78, hh2 * 0.8, 0, Math.PI * 1.55, Math.PI * 0.45, true);
        ctx.closePath(); break;
      case "line": ctx.moveTo(-hw, 0); ctx.lineTo(hw, 0); break;
      case "arrow":
        ctx.moveTo(-hw, -hh2 * 0.3); ctx.lineTo(hw * 0.3, -hh2 * 0.3); ctx.lineTo(hw * 0.3, -hh2); ctx.lineTo(hw, 0);
        ctx.lineTo(hw * 0.3, hh2); ctx.lineTo(hw * 0.3, hh2 * 0.3); ctx.lineTo(-hw, hh2 * 0.3); ctx.closePath(); break;
      default: ctx.rect(-hw, -hh2, w, hh);
    }
  }
  var STICKERS = ["☕", "❤️", "⭐", "🌙", "✨", "🎉", "🎂", "🎁", "🌸", "🌹", "🌿", "🍃", "🔥", "⚽", "🏆", "👑", "😍", "😎", "🥳", "😂", "👍", "🙏", "💪", "🕌", "🕋", "📿", "🏮", "🇩🇿", "🐱", "🐶", "🦋", "🌍", "🎵", "📚", "✈️", "🚗", "💎", "🍀", "☀️", "🌈"];
  var BG_COLORS = ["#ffffff", "#f8f4ea", "#fde68a", "#fecaca", "#fbcfe8", "#ddd6fe", "#bfdbfe", "#bbf7d0", "#111318", "#1e3a8a", "#7f1d1d", "#14532d"];
  var BG_GRADS = [["#fbc2eb", "#a6c1ee"], ["#f6d365", "#fda085"], ["#84fab0", "#8fd3f4"], ["#a18cd1", "#fbc2eb"], ["#fccb90", "#d57eeb"], ["#e0c3fc", "#8ec5fc"], ["#0f2027", "#2c5364"], ["#f5e6c8", "#d6b25e"]];
  var SWATCHES = ["#111318", "#ffffff", "#5b4cf0", "#d6a23b", "#e8a0bf", "#3b82f6", "#16a34a", "#dc2626", "#1e3a8a", "#6b4f2a"];

  // ════════════════════════════════════════════════════════════
  // §5 — القوالب (كلها نصوص وأشكال حقيقية قابلة للتعديل)
  // ════════════════════════════════════════════════════════════
  // كل قالب دالة تاخذ (W,H) للوجه وترجع عناصر. tags للتصنيف.
  function T(o) { return Object.assign({ type: "text", align: "center", bold: true, italic: false, underline: false, spacing: 0, lineHeight: 1.15, opacity: 1, rot: 0, color: "#111318" }, o); }
  function S(o) { return Object.assign({ type: "shape", opacity: 1, rot: 0, fill: "#111318", stroke: "", strokeW: 0 }, o); }
  var TEMPLATES = [
    { id: "t-coffee", name: "قهوتك بطريقتك", tags: ["modern"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        S({ shape: "ring", x: W / 2, y: H / 2, w: m * 0.86, h: m * 0.86, fill: "", stroke: "#c9a25a", strokeW: m * 0.012 }),
        S({ shape: "crescent", x: W * 0.2, y: H * 0.72, w: m * 0.2, h: m * 0.32, fill: "#e9cfa3", rot: -35, opacity: 0.85 }),
        S({ shape: "heart", x: W * 0.8, y: H * 0.26, w: m * 0.1, h: m * 0.09, fill: "#5d7a4a", rot: 18 }),
        T({ text: "قهوتك\nبطريقتك", font: "Reem Kufi", size: m * 0.15, x: W / 2, y: H / 2, color: "#2b2b2b", lineHeight: 1.25 })
      ];
    } },
    { id: "t-ramadan", name: "رمضان كريم", tags: ["ramadan", "occasion"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        S({ shape: "crescent", x: W * 0.74, y: H * 0.24, w: m * 0.24, h: m * 0.28, fill: "#d6a23b", rot: -20 }),
        S({ shape: "star", x: W * 0.24, y: H * 0.22, w: m * 0.07, h: m * 0.07, fill: "#d6a23b" }),
        S({ shape: "star", x: W * 0.36, y: H * 0.14, w: m * 0.045, h: m * 0.045, fill: "#d6a23b" }),
        T({ text: "رمضان كريم", font: "Aref Ruqaa", size: m * 0.2, x: W / 2, y: H * 0.56, color: "#1f2a44" }),
        T({ text: "كل عام وأنتم بخير", font: "Cairo", bold: false, size: m * 0.065, x: W / 2, y: H * 0.78, color: "#8a6a2c" })
      ];
    } },
    { id: "t-goodvibes", name: "Good Vibes", tags: ["modern"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        S({ shape: "rect", x: W * 0.32, y: H * 0.3, w: m * 0.5, h: m * 0.07, fill: "#d6a23b", rot: -12, opacity: 0.9 }),
        S({ shape: "rect", x: W * 0.68, y: H * 0.74, w: m * 0.46, h: m * 0.06, fill: "#1e2a52", rot: -12, opacity: 0.9 }),
        T({ text: "Good\nVibes", font: "Pacifico", bold: false, size: m * 0.2, x: W / 2, y: H / 2, color: "#1e2a52", rot: -8, lineHeight: 1.05 })
      ];
    } },
    { id: "t-birthday", name: "Happy Birthday", tags: ["occasion"], make: function (W, H) {
      var m = Math.min(W, H);
      var els = [
        T({ text: "Happy", font: "Dancing Script", size: m * 0.17, x: W / 2, y: H * 0.38, color: "#7c3aed" }),
        T({ text: "Birthday", font: "Dancing Script", size: m * 0.17, x: W / 2, y: H * 0.6, color: "#db2777" })
      ];
      [["#f59e0b", 0.15, 0.15], ["#3b82f6", 0.85, 0.18], ["#16a34a", 0.12, 0.85], ["#ef4444", 0.88, 0.84], ["#a855f7", 0.5, 0.1]].forEach(function (c) {
        els.unshift(S({ shape: "circle", x: W * c[1], y: H * c[2], w: m * 0.07, h: m * 0.07, fill: c[0] }));
      });
      return els;
    } },
    { id: "t-eid", name: "عيد مبارك", tags: ["occasion"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        S({ shape: "hexagon", x: W / 2, y: H / 2, w: m * 0.84, h: m * 0.84, fill: "#f3ead7", stroke: "#b8913f", strokeW: m * 0.01 }),
        S({ shape: "crescent", x: W / 2, y: H * 0.3, w: m * 0.14, h: m * 0.16, fill: "#b8913f" }),
        T({ text: "عيد مبارك", font: "El Messiri", size: m * 0.15, x: W / 2, y: H * 0.55, color: "#14532d" }),
        T({ text: "تقبّل الله منا ومنكم", font: "Amiri", bold: false, size: m * 0.06, x: W / 2, y: H * 0.72, color: "#6b4f2a" })
      ];
    } },
    { id: "t-coffeetime", name: "Coffee Time", tags: ["modern"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        S({ shape: "circle", x: W / 2, y: H / 2, w: m * 0.8, h: m * 0.8, fill: "#f6e7d3" }),
        T({ text: "☕", font: "emoji", bold: false, size: m * 0.2, x: W / 2, y: H * 0.3 }),
        T({ text: "COFFEE", font: "Bebas Neue", bold: false, size: m * 0.17, x: W / 2, y: H * 0.53, color: "#4a2c17", spacing: 0.08 }),
        T({ text: "time", font: "Pacifico", bold: false, size: m * 0.1, x: W / 2, y: H * 0.69, color: "#b5651d" })
      ];
    } },
    { id: "t-special", name: "أنت مميز", tags: ["occasion"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        S({ shape: "rounded", radius: 50, x: W / 2, y: H / 2, w: m * 0.78, h: m * 0.3, fill: "#fde2d6", rot: -4 }),
        T({ text: "أنت مميز", font: "Lalezar", bold: false, size: m * 0.17, x: W / 2, y: H * 0.49, color: "#2b2b2b" }),
        S({ shape: "heart", x: W / 2, y: H * 0.72, w: m * 0.09, h: m * 0.08, fill: "#e11d48" })
      ];
    } },
    { id: "t-nevergiveup", name: "Never Give Up", tags: ["modern"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        T({ text: "NEVER", font: "Permanent Marker", bold: false, size: m * 0.16, x: W / 2, y: H * 0.3, color: "#111318" }),
        T({ text: "give up", font: "Pacifico", bold: false, size: m * 0.13, x: W / 2, y: H * 0.52, color: "#d6a23b" }),
        S({ shape: "line", x: W / 2, y: H * 0.7, w: m * 0.5, h: 1, fill: "#111318", stroke: "#111318", strokeW: m * 0.012 })
      ];
    } },
    { id: "t-dreambig", name: "Dream Big", tags: ["modern"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        S({ shape: "star", x: W * 0.5, y: H * 0.24, w: m * 0.16, h: m * 0.16, fill: "#f5c542" }),
        T({ text: "Dream", font: "Playfair Display", size: m * 0.15, x: W / 2, y: H * 0.5, color: "#1e2a52", italic: true }),
        T({ text: "BIG", font: "Montserrat", size: m * 0.14, x: W / 2, y: H * 0.7, color: "#1e2a52", spacing: 0.3 })
      ];
    } },
    { id: "t-kulam", name: "كل عام وأنت بخير", tags: ["occasion"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        S({ shape: "frame", x: W / 2, y: H / 2, w: m * 0.86, h: m * 0.86, fill: "", stroke: "#b8913f", strokeW: m * 0.008 }),
        T({ text: "كل عام\nوأنت بخير", font: "Aref Ruqaa", size: m * 0.14, x: W / 2, y: H * 0.47, color: "#1f2a44", lineHeight: 1.35 }),
        S({ shape: "heart", x: W / 2, y: H * 0.78, w: m * 0.07, h: m * 0.06, fill: "#d6a23b" })
      ];
    } },
    { id: "t-name", name: "اسمك بخط جميل", tags: ["modern"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        T({ text: "اكتب اسمك", font: "Marhey", size: m * 0.15, x: W / 2, y: H * 0.45, color: "#5b4cf0" }),
        T({ text: "A3M · Made with love", font: "Inter", bold: false, size: m * 0.045, x: W / 2, y: H * 0.62, color: "#6b7089", spacing: 0.1 })
      ];
    } },
    { id: "t-ramadan2", name: "فانوس رمضان", tags: ["ramadan"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        S({ shape: "circle", x: W / 2, y: H / 2, w: m * 0.84, h: m * 0.84, fill: "#1f2a44" }),
        T({ text: "🏮", font: "emoji", bold: false, size: m * 0.16, x: W / 2, y: H * 0.3 }),
        T({ text: "أهلاً رمضان", font: "Lemonada", size: m * 0.11, x: W / 2, y: H * 0.56, color: "#f5c542" }),
        S({ shape: "star", x: W * 0.3, y: H * 0.72, w: m * 0.05, h: m * 0.05, fill: "#f5c542" }),
        S({ shape: "star", x: W * 0.7, y: H * 0.72, w: m * 0.05, h: m * 0.05, fill: "#f5c542" })
      ];
    } },
    // ── أنمي (تصاميم أصلية بدون شخصيات محمية) ──
    { id: "t-otaku", name: "Otaku Mode", tags: ["anime", "modern"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        S({ shape: "circle", x: W / 2, y: H / 2, w: m * 0.86, h: m * 0.86, fill: "#111318" }),
        S({ shape: "star", x: W * 0.27, y: H * 0.27, w: m * 0.07, h: m * 0.07, fill: "#f43f5e" }),
        S({ shape: "star", x: W * 0.74, y: H * 0.73, w: m * 0.05, h: m * 0.05, fill: "#38bdf8" }),
        T({ text: "オタク", font: "Cairo", size: m * 0.08, x: W / 2, y: H * 0.3, color: "#f43f5e" }),
        T({ text: "OTAKU", font: "Bebas Neue", bold: false, size: m * 0.2, x: W / 2, y: H * 0.5, color: "#ffffff", spacing: 0.06 }),
        T({ text: "MODE: ON", font: "Orbitron", size: m * 0.06, x: W / 2, y: H * 0.66, color: "#38bdf8", spacing: 0.2 })
      ];
    } },
    { id: "t-kawaii", name: "Kawaii", tags: ["anime", "occasion"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        S({ shape: "rounded", radius: 40, x: W / 2, y: H / 2, w: m * 0.82, h: m * 0.5, fill: "#fbcfe8" }),
        T({ text: "Kawaii", font: "Pacifico", bold: false, size: m * 0.17, x: W / 2, y: H * 0.47, color: "#db2777" }),
        T({ text: "かわいい", font: "Cairo", size: m * 0.06, x: W / 2, y: H * 0.64, color: "#9d174d" }),
        S({ shape: "heart", x: W * 0.2, y: H * 0.28, w: m * 0.08, h: m * 0.07, fill: "#f472b6", rot: -15 }),
        S({ shape: "heart", x: W * 0.8, y: H * 0.72, w: m * 0.07, h: m * 0.06, fill: "#f472b6", rot: 15 }),
        T({ text: "✨", font: "emoji", bold: false, size: m * 0.08, x: W * 0.8, y: H * 0.27 })
      ];
    } },
    { id: "t-powerup", name: "Power Up!", tags: ["anime", "modern"], make: function (W, H) {
      var m = Math.min(W, H), els = [];
      for (var k = 0; k < 12; k++) {
        var a = k * 30;
        els.push(S({ shape: "line", x: W / 2 + Math.cos(a * deg) * m * 0.36, y: H / 2 + Math.sin(a * deg) * m * 0.36, w: m * 0.22, h: m * 0.012, fill: "#111318", stroke: "#111318", strokeW: m * 0.012, rot: a }));
      }
      return els.concat([
        T({ text: "力", font: "Cairo", size: m * 0.24, x: W / 2, y: H * 0.42, color: "#dc2626" }),
        T({ text: "POWER UP!", font: "Permanent Marker", bold: false, size: m * 0.11, x: W / 2, y: H * 0.64, color: "#111318", rot: -6 })
      ]);
    } },
    { id: "t-animelover", name: "I ♥ Anime", tags: ["anime"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        T({ text: "I", font: "Montserrat", size: m * 0.16, x: W * 0.3, y: H * 0.36, color: "#1e2a52" }),
        S({ shape: "heart", x: W * 0.55, y: H * 0.36, w: m * 0.17, h: m * 0.15, fill: "#e11d48" }),
        T({ text: "ANIME", font: "Bebas Neue", bold: false, size: m * 0.22, x: W / 2, y: H * 0.58, color: "#1e2a52", spacing: 0.05 }),
        T({ text: "アニメ", font: "Cairo", size: m * 0.07, x: W / 2, y: H * 0.75, color: "#e11d48" })
      ];
    } },
    // ── رياضة، ألعاب، سيارات، حيوانات ──
    { id: "t-champion", name: "Champion", tags: ["modern"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        S({ shape: "hexagon", x: W / 2, y: H * 0.42, w: m * 0.5, h: m * 0.5, fill: "#14532d" }),
        T({ text: "⚽", font: "emoji", bold: false, size: m * 0.2, x: W / 2, y: H * 0.42 }),
        T({ text: "CHAMPION", font: "Bebas Neue", bold: false, size: m * 0.16, x: W / 2, y: H * 0.74, color: "#14532d", spacing: 0.08 }),
        T({ text: "10", font: "Montserrat", size: m * 0.09, x: W * 0.8, y: H * 0.2, color: "#16a34a" })
      ];
    } },
    { id: "t-gamer", name: "Gamer Mode", tags: ["modern"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        S({ shape: "rounded", radius: 30, x: W / 2, y: H / 2, w: m * 0.86, h: m * 0.56, fill: "#111318" }),
        T({ text: "🎮", font: "emoji", bold: false, size: m * 0.15, x: W / 2, y: H * 0.36 }),
        T({ text: "GAMER", font: "Orbitron", size: m * 0.13, x: W / 2, y: H * 0.54, color: "#22d3ee", spacing: 0.12 }),
        T({ text: "EAT · SLEEP · PLAY", font: "Orbitron", size: m * 0.04, x: W / 2, y: H * 0.66, color: "#a855f7", spacing: 0.15 })
      ];
    } },
    { id: "t-speed", name: "Speed", tags: ["modern"], make: function (W, H) {
      var m = Math.min(W, H), els = [];
      [0.38, 0.46, 0.54].forEach(function (yy, k) { els.push(S({ shape: "rect", x: W * (0.3 - k * 0.04), y: H * yy, w: m * (0.36 - k * 0.06), h: m * 0.018, fill: "#dc2626", opacity: 0.9 - k * 0.2 })); });
      return els.concat([
        T({ text: "🏎️", font: "emoji", bold: false, size: m * 0.2, x: W * 0.62, y: H * 0.46 }),
        T({ text: "FULL SPEED", font: "Bebas Neue", bold: false, size: m * 0.15, x: W / 2, y: H * 0.72, color: "#111318", spacing: 0.06, italic: true })
      ]);
    } },
    { id: "t-catlover", name: "Cat Lover", tags: ["modern", "occasion"], make: function (W, H) {
      var m = Math.min(W, H);
      return [
        S({ shape: "circle", x: W / 2, y: H * 0.42, w: m * 0.56, h: m * 0.56, fill: "#fde68a" }),
        T({ text: "🐱", font: "emoji", bold: false, size: m * 0.26, x: W / 2, y: H * 0.42 }),
        T({ text: "Cat Lover", font: "Pacifico", bold: false, size: m * 0.12, x: W / 2, y: H * 0.78, color: "#7a4a26" }),
        S({ shape: "heart", x: W * 0.78, y: H * 0.2, w: m * 0.07, h: m * 0.06, fill: "#e11d48" })
      ];
    } }
  ];
  // مواضيع القوالب: البوت يقترح منها حسب اهتمامات الزبون
  var TPL_TOPICS = {
    "t-coffee": ["coffee"], "t-coffeetime": ["coffee"], "t-ramadan": ["islamic", "ramadan"], "t-ramadan2": ["islamic", "ramadan"],
    "t-eid": ["islamic"], "t-birthday": ["birthday", "gift"], "t-kulam": ["birthday", "gift"], "t-special": ["love", "gift"],
    "t-goodvibes": ["motivation"], "t-nevergiveup": ["motivation", "sport"], "t-dreambig": ["motivation"], "t-name": ["name", "gift"],
    "t-otaku": ["anime"], "t-kawaii": ["anime", "love"], "t-powerup": ["anime", "sport"], "t-animelover": ["anime", "love"],
    "t-champion": ["sport"], "t-gamer": ["gaming"], "t-speed": ["cars"], "t-catlover": ["animals", "love"]
  };
  TEMPLATES.forEach(function (t) { t.topics = TPL_TOPICS[t.id] || []; });
  var TPL_CATS = [{ id: "all", name: "كل القوالب" }, { id: "occasion", name: "مناسبات" }, { id: "modern", name: "تصاميم عصرية" }, { id: "ramadan", name: "رمضان" }, { id: "anime", name: "أنمي" }, { id: "fav", name: "المفضلة" }];

  // ════════════════════════════════════════════════════════════
  // §6 — الحالة والتاريخ والحفظ
  // ════════════════════════════════════════════════════════════
  var D = {
    productId: "mug", sub: null, color: "#ffffff", faceId: "front", name: "مشروعي الجديد",
    faces: {},               // faceId → { bg:null|{type,color|a,b}, els:[] }
    designId: null
  };
  var assets = {};           // assetId → { src, w, h, img, vector }
  var UI = {
    sel: [], zoom: 1, panX: 0, panY: 0, panel: "templates", tab: null,
    guides: { print: true, safe: true, bleed: false, grid: false, snap: true },
    tplCat: "all", tplQuery: "", threeD: false, spinning: false, theme: "light",
    open: false, libOpen: true, propsOpen: true, saveState: "idle", savedAt: 0
  };
  var hist = { stack: [], idx: -1, lock: false };
  var clipboard = null;

  function P() { return PRODUCTS[D.productId]; }
  function F() { var p = P(); for (var i = 0; i < p.faces.length; i++) if (p.faces[i].id === D.faceId) return p.faces[i]; return p.faces[0]; }
  function FD(id) { id = id || D.faceId; if (!D.faces[id]) D.faces[id] = { bg: null, els: [] }; return D.faces[id]; }
  function els() { return FD().els; }
  function byId(id) { var a = els(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function selEls() { return UI.sel.map(byId).filter(Boolean); }
  function one() { var s = selEls(); return s.length === 1 ? s[0] : null; }

  function snapshot() { return JSON.stringify({ productId: D.productId, sub: D.sub, color: D.color, faceId: D.faceId, faces: D.faces, name: D.name }); }
  function restore(json) {
    var s = JSON.parse(json);
    D.productId = s.productId; D.sub = s.sub; D.color = s.color; D.faces = s.faces; D.name = s.name || D.name;
    if (D.productId === "paper") applyPaperSize(D.sub);
    D.faceId = P().faces.some(function (f) { return f.id === s.faceId; }) ? s.faceId : P().faces[0].id;
    UI.sel = UI.sel.filter(function (id) { return !!byId(id); });
  }
  function commit(opts) {
    if (hist.lock) return;
    var snap = snapshot();
    if (hist.stack[hist.idx] === snap) return;
    hist.stack = hist.stack.slice(0, hist.idx + 1);
    hist.stack.push(snap);
    if (hist.stack.length > 80) hist.stack.shift();
    hist.idx = hist.stack.length - 1;
    afterChange(opts);
  }
  var commitSoon = debounce(function () { commit(); }, 450);
  function resetHistory() { hist.stack = [snapshot()]; hist.idx = 0; updateUndo(); }
  function undo() { if (hist.idx <= 0) return; hist.idx--; restore(hist.stack[hist.idx]); afterChange({ rebuild: true }); }
  function redo() { if (hist.idx >= hist.stack.length - 1) return; hist.idx++; restore(hist.stack[hist.idx]); afterChange({ rebuild: true }); }
  function afterChange(opts) {
    opts = opts || {};
    setSaveState("dirty");
    autosave();
    updateUndo();
    refreshMeta();
    if (opts.rebuild) { renderProps(); renderFaceTabs(); if (UI.panel === "layers" || UI.panel === "products" || UI.panel === "backgrounds") renderLib(); }
    else if (UI.panel === "layers") renderLib();
    requestRender(true);
  }
  function updateUndo() {
    var u = $("#dzUndo"), r = $("#dzRedo");
    if (u) u.disabled = hist.idx <= 0;
    if (r) r.disabled = hist.idx >= hist.stack.length - 1;
  }

  // ── IndexedDB (المسودة + التصاميم المحفوظة). الصور الكبيرة ما تنفع في localStorage ──
  var idb = null;
  function db() {
    if (idb) return idb;
    idb = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error("no idb"));
      var r = indexedDB.open("a3m-designer", 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("kv"); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    return idb;
  }
  function kv(mode, fn) { return db().then(function (d) { return new Promise(function (res, rej) { var tx = d.transaction("kv", mode); var st = tx.objectStore("kv"); var q = fn(st); tx.oncomplete = function () { res(q && q.result); }; tx.onerror = function () { rej(tx.error); }; }); }); }
  function kvGet(k) { return kv("readonly", function (s) { return s.get(k); }); }
  function kvSet(k, v) { return kv("readwrite", function (s) { s.put(v, k); }); }
  function kvDel(k) { return kv("readwrite", function (s) { s.delete(k); }); }
  function kvKeys() { return kv("readonly", function (s) { return s.getAllKeys(); }); }

  function usedAssets() {
    var used = {};
    Object.keys(D.faces).forEach(function (f) { D.faces[f].els.forEach(function (e) { if (e.asset && assets[e.asset]) used[e.asset] = { src: assets[e.asset].src, w: assets[e.asset].w, h: assets[e.asset].h, vector: assets[e.asset].vector }; }); });
    return used;
  }
  function packDesign() { return { v: 4, state: JSON.parse(snapshot()), assets: usedAssets(), savedAt: Date.now(), designId: D.designId }; }
  function unpackDesign(pack) {
    Object.keys(pack.assets || {}).forEach(function (id) { if (!assets[id]) addAsset(id, pack.assets[id]); });
    restore(JSON.stringify(pack.state));
    D.designId = pack.designId || null;
  }
  var autosave = debounce(function () {
    if (!UI.open) return;
    setSaveState("saving");
    kvSet("draft", packDesign()).then(function () { UI.savedAt = Date.now(); setSaveState("saved"); })
      .catch(function () { setSaveState("error"); });
  }, 900);
  function setSaveState(s) {
    UI.saveState = s;
    var el = $("#dzSaveState"); if (!el) return;
    el.dataset.state = s;
    var t = { idle: "لم يُحفظ بعد", dirty: "تغييرات غير محفوظة", saving: "جاري الحفظ…", error: "تعذّر الحفظ", saved: savedAgo() };
    el.querySelector("span").textContent = t[s] || "";
  }
  function savedAgo() {
    var s = Math.round((Date.now() - UI.savedAt) / 1000);
    if (s < 45) return "تم الحفظ الآن";
    var m = Math.round(s / 60);
    if (m < 60) return "تم الحفظ منذ " + (m <= 1 ? "دقيقة" : m === 2 ? "دقيقتين" : m + " دقائق");
    return "تم الحفظ";
  }
  setInterval(function () { if (UI.open && UI.saveState === "saved") setSaveState("saved"); }, 30000);

  // ── الصور ──
  function addAsset(id, a) {
    assets[id] = { src: a.src, w: a.w, h: a.h, vector: !!a.vector, img: null };
    var img = new Image();
    img.onload = function () {
      assets[id].img = img;
      if (!assets[id].w) { assets[id].w = img.naturalWidth; assets[id].h = img.naturalHeight; }
      requestRender(true); if (UI.panel === "layers" || UI.panel === "uploads") renderLib();
    };
    img.src = a.src;
    return assets[id];
  }

  // ════════════════════════════════════════════════════════════
  // §7 — الرسم
  // ════════════════════════════════════════════════════════════
  var measCtx = document.createElement("canvas").getContext("2d");
  var MEAS_K = 8; // px لكل مم عند القياس
  function textFont(el, k) { return (el.italic ? "italic " : "") + (el.bold ? "700 " : "400 ") + (el.size * k) + "px " + fontFamily(el.font); }
  function textLines(el) { return String(el.text || "").split("\n"); }
  function setSpacing(ctx, el, k) { if ("letterSpacing" in ctx) ctx.letterSpacing = ((el.spacing || 0) * el.size * k) + "px"; }
  function measureText(el) {
    var k = MEAS_K;
    measCtx.font = textFont(el, k);
    setSpacing(measCtx, el, k);
    var lines = textLines(el), w = 0;
    lines.forEach(function (l) { w = Math.max(w, measCtx.measureText(l || " ").width); });
    var lh = el.size * (el.lineHeight || 1.15);
    var tw = w / k + (el.strokeW || 0), th = lh * lines.length + (el.strokeW || 0);
    if (el.curve) { var c = curveGeom(tw, th, el.curve); return { w: c.w, h: c.h, tw: tw, th: th }; }
    return { w: tw, h: th, tw: tw, th: th };
  }
  function fitText(el) { var m = measureText(el); el.w = Math.max(1, m.w); el.h = Math.max(1, m.h); }
  function remeasureAll() { Object.keys(D.faces).forEach(function (f) { D.faces[f].els.forEach(function (e) { if (e.type === "text") fitText(e); }); }); }

  // انحناء النص: نرسم النص مستقيم ثم نوزّع أعمدته على قوس — يحافظ على وصل الحروف العربية
  function curveGeom(tw, th, curve) {
    var A = Math.abs(curve) / 100 * 1.8 * Math.PI;  // زاوية القوس الكلية
    if (A < 0.01) return { w: tw, h: th, R: Infinity, A: 0 };
    var R = tw / A;
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (var i = 0; i <= 24; i++) {
      var t = (i / 24 - 0.5) * A;
      [R + th / 2, R - th / 2].forEach(function (rr2) {
        var x = Math.sin(t) * rr2, y = -Math.cos(t) * rr2;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      });
    }
    return { w: maxX - minX, h: maxY - minY, R: R, A: A, cy: (minY + maxY) / 2 };
  }
  var textCanvas = document.createElement("canvas");
  function renderTextFlat(ctx, el, k, tw, th) {
    var lines = textLines(el), lh = el.size * (el.lineHeight || 1.15) * k;
    ctx.font = textFont(el, k);
    setSpacing(ctx, el, k);
    ctx.textBaseline = "middle";
    ctx.direction = isAr(el.text) ? "rtl" : "ltr";
    var al = el.align || "center";
    ctx.textAlign = al;
    var x = al === "left" ? -tw * k / 2 + (el.strokeW || 0) * k / 2 : al === "right" ? tw * k / 2 - (el.strokeW || 0) * k / 2 : 0;
    var y0 = -(lines.length - 1) * lh / 2;
    if (el.shadow) {
      ctx.shadowColor = el.shadowColor || "rgba(0,0,0,.35)";
      ctx.shadowBlur = (el.shadowBlur == null ? 2 : el.shadowBlur) * k;
      ctx.shadowOffsetX = ctx.shadowOffsetY = (el.shadowOff == null ? 0.8 : el.shadowOff) * k;
    }
    lines.forEach(function (l, i) {
      var y = y0 + i * lh;
      if (el.strokeW > 0 && el.stroke) {
        ctx.lineJoin = "round"; ctx.miterLimit = 2;
        ctx.strokeStyle = el.stroke; ctx.lineWidth = el.strokeW * k; ctx.strokeText(l, x, y);
        ctx.shadowColor = "transparent";
      }
      ctx.fillStyle = el.color || "#111"; ctx.fillText(l, x, y);
      if (el.underline && l) {
        var lw = ctx.measureText(l).width, ux = al === "left" ? x : al === "right" ? x - lw : x - lw / 2;
        ctx.fillRect(ux, y + el.size * k * 0.55, lw, Math.max(1, el.size * k * 0.06));
      }
    });
    ctx.shadowColor = "transparent";
  }
  function drawText(ctx, el, k) {
    var m = measureText(el);
    if (!el.curve) { renderTextFlat(ctx, el, k, m.tw, m.th); return; }
    // نص منحني
    var pad = 4, cw = Math.ceil(m.tw * k + pad * 2), ch = Math.ceil(m.th * k + pad * 2);
    if (cw > 6000 || ch > 6000) { renderTextFlat(ctx, el, k, m.tw, m.th); return; }
    textCanvas.width = cw; textCanvas.height = ch;
    var tc = textCanvas.getContext("2d");
    tc.setTransform(1, 0, 0, 1, cw / 2, ch / 2);
    renderTextFlat(tc, el, k, m.tw, m.th);
    var g = curveGeom(m.tw, m.th, el.curve), up = el.curve > 0;
    var R = g.R * k, A = g.A, step = 1;
    ctx.save();
    // مركز الدائرة بالنسبة لمركز الصندوق
    var cyOff = (up ? -g.cy : g.cy) * k;
    for (var x = 0; x < cw; x += step) {
      var t = ((x - pad) / (m.tw * k) - 0.5) * A;
      ctx.save();
      if (up) { ctx.translate(Math.sin(t) * R, -Math.cos(t) * R - cyOff); ctx.rotate(t); }
      else { ctx.translate(Math.sin(t) * R, Math.cos(t) * R + cyOff); ctx.rotate(-t); }
      ctx.drawImage(textCanvas, x, 0, step + 0.6, ch, -step / 2, -ch / 2, step + 0.6, ch);
      ctx.restore();
    }
    ctx.restore();
  }
  function imgFilter(el) {
    var f = [];
    if (el.bright != null && el.bright !== 100) f.push("brightness(" + el.bright + "%)");
    if (el.contrast != null && el.contrast !== 100) f.push("contrast(" + el.contrast + "%)");
    if (el.sat != null && el.sat !== 100) f.push("saturate(" + el.sat + "%)");
    if (el.gray) f.push("grayscale(" + el.gray + "%)");
    if (el.blur) f.push("blur(" + el.blur + "px)");
    return f.join(" ") || "none";
  }
  // يرسم عنصر واحد. k = بكسل لكل مم. الإحداثيات بالنسبة لأصل الوجه.
  function drawEl(ctx, el, k, ink) {
    if (el.hidden) return;
    ctx.save();
    ctx.translate(el.x * k, el.y * k);
    ctx.rotate((el.rot || 0) * deg);
    ctx.scale(el.flipH ? -1 : 1, el.flipV ? -1 : 1);
    ctx.globalAlpha *= el.opacity == null ? 1 : el.opacity;
    var w = el.w * k, hh = el.h * k;
    if (el.type === "image") {
      var a = assets[el.asset];
      if (a && a.img) {
        if ("filter" in ctx) ctx.filter = imgFilter(el);
        if (el.radius) { rr(ctx, -w / 2, -hh / 2, w, hh, Math.min(w, hh) * el.radius / 100); ctx.clip(); }
        ctx.drawImage(a.img, -w / 2, -hh / 2, w, hh);
        if ("filter" in ctx) ctx.filter = "none";
      } else {
        ctx.fillStyle = "rgba(120,120,140,.15)"; ctx.fillRect(-w / 2, -hh / 2, w, hh);
      }
    } else if (el.type === "shape") {
      var line = el.shape === "line", outline = el.shape === "ring" || el.shape === "frame";
      shapePath(ctx, el, w, hh);
      if (!line && !outline && el.fill) { ctx.fillStyle = ink || el.fill; ctx.fill(); }
      var sw = (line ? (el.strokeW || 1) : el.strokeW) * k;
      if ((line || outline || el.strokeW > 0) && (el.stroke || line)) {
        ctx.lineWidth = Math.max(0.5, sw || (outline ? 1 * k : 0)); ctx.strokeStyle = ink || el.stroke || el.fill; ctx.lineJoin = "round"; ctx.lineCap = "round";
        if (outline) { // نرسم الإطار داخل الصندوق
          ctx.beginPath();
          if (el.shape === "ring") ctx.ellipse(0, 0, Math.max(0.1, w / 2 - sw / 2), Math.max(0.1, hh / 2 - sw / 2), 0, 0, Math.PI * 2);
          else ctx.rect(-w / 2 + sw / 2, -hh / 2 + sw / 2, w - sw, hh - sw);
        }
        ctx.stroke();
      }
    } else if (el.type === "text") {
      if (ink) { var c = Object.assign({}, el, { color: ink, stroke: el.stroke ? ink : "" }); drawText(ctx, c, k); }
      else drawText(ctx, el, k);
    }
    ctx.restore();
  }
  function drawFaceBg(ctx, fd, face, k, withBleed) {
    if (!fd.bg) return;
    var b = withBleed ? P().bleed : 0;
    var x = -b * k, y = -b * k, w = (face.w + b * 2) * k, hh = (face.h + b * 2) * k;
    if (fd.bg.type === "grad") {
      var g = ctx.createLinearGradient(x, y, x + w, y + hh); g.addColorStop(0, fd.bg.a); g.addColorStop(1, fd.bg.b); ctx.fillStyle = g;
    } else ctx.fillStyle = fd.bg.color;
    ctx.fillRect(x, y, w, hh);
  }
  function faceClip(ctx, face, k, b) {
    ctx.beginPath();
    if (face.round) ctx.ellipse(face.w * k / 2, face.h * k / 2, (face.w / 2 + b) * k, (face.h / 2 + b) * k, 0, 0, Math.PI * 2);
    else ctx.rect(-b * k, -b * k, (face.w + b * 2) * k, (face.h + b * 2) * k);
  }
  // رسم تصميم وجه كامل في ctx (الأصل = أعلى يسار منطقة الطباعة)
  function drawFaceDesign(ctx, faceId, k, opts) {
    opts = opts || {};
    var face = P().faces.filter(function (f) { return f.id === faceId; })[0], fd = FD(faceId);
    var b = opts.bleed ? P().bleed : 0;
    ctx.save();
    faceClip(ctx, face, k, b); ctx.clip();
    drawFaceBg(ctx, fd, face, k, opts.bleed);
    var ink = P().inkMode ? D.color : null;
    fd.els.forEach(function (e) { drawEl(ctx, e, k, ink); });
    ctx.restore();
  }

  // ── المسرح ──
  var cv, cx, stageEl, view = { s: 1, ox: 0, oy: 0 }, dpr = 1, cssW = 0, cssH = 0;
  var renderQueued = false, metaDirty = false;
  function requestRender(meta) { if (meta) metaDirty = true; if (renderQueued) return; renderQueued = true; requestAnimationFrame(function () { renderQueued = false; render(); }); }
  function resize() {
    if (!cv) return;
    var r = stageEl.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    cssW = Math.max(10, r.width); cssH = Math.max(10, r.height);
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    requestRender();
  }
  function computeView() {
    var sc = P().scene, mobile = cssW < 700;
    var padX = mobile ? 14 : 48, padT = mobile ? 56 : 70, padB = mobile ? 70 : 92;
    // على الجوال: إذا في لوح مفتوح من تحت، نخلي المنتج في المساحة اللي فوقه
    if (window.innerWidth <= 860) {
      var body = $(".dz-body"), sr = stageEl.getBoundingClientRect(), sheet = null;
      if (!body.classList.contains("props-closed")) sheet = $("#dzProps"); else if (!body.classList.contains("lib-closed")) sheet = $("#dzLib");
      if (sheet) { var top = sheet.getBoundingClientRect().top; if (top < sr.bottom) padB = Math.max(padB, sr.bottom - top + 16); }
      if (cssH - padT - padB < 120) padB = cssH - padT - 120;
    }
    var fit = Math.min((cssW - padX * 2) / sc.w, (cssH - padT - padB) / sc.h);
    view.s = fit * UI.zoom;
    view.ox = cssW / 2 - sc.w * view.s / 2 + UI.panX;
    view.oy = padT + (cssH - padT - padB) / 2 - sc.h * view.s / 2 + UI.panY;
  }
  // تحويلات: وجه(مم) ⇄ شاشة(px)
  function f2s(x, y) { var f = F(); return { x: view.ox + (f.at.x + x) * view.s, y: view.oy + (f.at.y + y) * view.s }; }
  function s2f(x, y) { var f = F(); return { x: (x - view.ox) / view.s - f.at.x, y: (y - view.oy) / view.s - f.at.y }; }

  var snapLines = [], marquee = null;
  function render() {
    if (!cv || !UI.open) return;
    computeView();
    var c = cx, p = P(), face = F(), s = view.s, fd = FD();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, cssW, cssH);
    if (UI.threeD) { if (metaDirty) { metaDirty = false; refreshMeta(); } positionCtx(); push3D(); return; }
    // المنتج
    c.save(); c.translate(view.ox, view.oy); c.scale(s, s);
    p.draw(c, face, D.color);
    c.restore();
    var o = f2s(0, 0);
    // التصميم
    c.save(); c.translate(o.x, o.y);
    // العناصر خارج المنطقة تظهر باهتة حتى يعرف الزبون إنها راح تنقص
    if (fd.els.length) {
      c.save(); c.globalAlpha = 0.22;
      var ink = p.inkMode ? D.color : null;
      fd.els.forEach(function (e) { drawEl(c, e, s, ink); });
      c.restore();
    }
    drawFaceDesign(c, face.id, s, { bleed: true });
    c.restore();
    // ظلال المنتج فوق التصميم
    if (p.shade) { c.save(); c.translate(view.ox, view.oy); c.scale(s, s); p.shade(c, face, D.color); c.restore(); }
    drawGuides(c, face, o, s);
    drawSelection(c);
    if (metaDirty) { metaDirty = false; refreshMeta(); }
    positionCtx();
  }
  function dashRect(c, x, y, w, hh, color, dash, round) {
    c.save(); c.strokeStyle = color; c.lineWidth = 1.25; c.setLineDash(dash);
    c.beginPath();
    if (round) c.ellipse(x + w / 2, y + hh / 2, w / 2, hh / 2, 0, 0, Math.PI * 2); else c.rect(x + 0.5, y + 0.5, w, hh);
    c.stroke(); c.restore();
  }
  function drawGuides(c, face, o, s) {
    var g = UI.guides, p = P(), W = face.w * s, H = face.h * s;
    if (g.grid) {
      c.save(); c.strokeStyle = "rgba(91,76,240,.12)"; c.lineWidth = 1;
      var step = (face.w > 150 ? 20 : 5) * s;
      c.beginPath();
      for (var x = step; x < W; x += step) { c.moveTo(o.x + x, o.y); c.lineTo(o.x + x, o.y + H); }
      for (var y = step; y < H; y += step) { c.moveTo(o.x, o.y + y); c.lineTo(o.x + W, o.y + y); }
      c.stroke(); c.restore();
    }
    if (g.bleed && p.bleed) dashRect(c, o.x - p.bleed * s, o.y - p.bleed * s, (face.w + p.bleed * 2) * s, (face.h + p.bleed * 2) * s, "rgba(220,38,38,.75)", [3, 3], face.round);
    if (g.print) dashRect(c, o.x, o.y, W, H, "rgba(91,76,240,.85)", [6, 4], face.round);
    if (g.safe && p.safe) dashRect(c, o.x + p.safe * s, o.y + p.safe * s, (face.w - p.safe * 2) * s, (face.h - p.safe * 2) * s, "rgba(22,163,74,.6)", [2, 4], face.round);
    if (snapLines.length) {
      c.save(); c.strokeStyle = "#ec4899"; c.lineWidth = 1;
      snapLines.forEach(function (l) {
        c.beginPath();
        if (l.x != null) { var a = f2s(l.x, -6), b = f2s(l.x, face.h + 6); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
        else { var d = f2s(-6, l.y), e = f2s(face.w + 6, l.y); c.moveTo(d.x, d.y); c.lineTo(e.x, e.y); }
        c.stroke();
      });
      c.restore();
    }
  }
  function corners(el) {
    var cs = Math.cos((el.rot || 0) * deg), sn = Math.sin((el.rot || 0) * deg), hw = el.w / 2, hh = el.h / 2;
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(function (p) { return { x: el.x + p[0] * cs - p[1] * sn, y: el.y + p[0] * sn + p[1] * cs }; });
  }
  function bbox(list) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    list.forEach(function (e) { corners(e).forEach(function (p) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }); });
    return { x0: x0, y0: y0, x1: x1, y1: y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  var HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
  function handlesFor(el) {
    var list = el.type === "text" || el.type === "image" ? HANDLES.filter(function (hd) { return hd[0] && hd[1]; }) : HANDLES;
    if (el.shape === "line") list = [[-1, 0], [1, 0]];
    return list;
  }
  function handlePos(el, hd) {
    var cs = Math.cos((el.rot || 0) * deg), sn = Math.sin((el.rot || 0) * deg);
    var lx = hd[0] * el.w / 2, ly = hd[1] * el.h / 2;
    return f2s(el.x + lx * cs - ly * sn, el.y + lx * sn + ly * cs);
  }
  function rotHandlePos(el) {
    var c = f2s(el.x, el.y), r = (el.rot || 0) * deg, d = el.h / 2 * view.s + 26;
    return { x: c.x + Math.sin(r) * d, y: c.y - Math.cos(r) * d };
  }
  function drawSelection(c) {
    var list = selEls();
    var hov = hoverId && UI.sel.indexOf(hoverId) < 0 ? byId(hoverId) : null;
    c.save();
    if (hov && !drag) { c.strokeStyle = "rgba(91,76,240,.55)"; c.lineWidth = 1; polyS(c, corners(hov)); c.stroke(); }
    list.forEach(function (el) { c.strokeStyle = el.locked ? "#9aa0b8" : "#5b4cf0"; c.lineWidth = 1.5; c.setLineDash(el.locked ? [4, 3] : []); polyS(c, corners(el)); c.stroke(); });
    c.setLineDash([]);
    if (list.length > 1) { var bb = bbox(list), a = f2s(bb.x0, bb.y0), b = f2s(bb.x1, bb.y1); c.strokeStyle = "rgba(91,76,240,.6)"; c.setLineDash([4, 3]); c.strokeRect(a.x - 4, a.y - 4, b.x - a.x + 8, b.y - a.y + 8); c.setLineDash([]); }
    var el = one();
    if (el && !el.locked && !(drag && drag.mode === "move")) {
      var rp = rotHandlePos(el), tc = handlePos(el, [0, -1]);
      c.strokeStyle = "#5b4cf0"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(tc.x, tc.y); c.lineTo(rp.x, rp.y); c.stroke();
      c.fillStyle = "#fff"; c.beginPath(); c.arc(rp.x, rp.y, 8, 0, Math.PI * 2); c.fill(); c.stroke();
      c.beginPath(); c.arc(rp.x, rp.y, 3.6, -Math.PI * 0.9, Math.PI * 0.55); c.stroke();
      handlesFor(el).forEach(function (hd) {
        var p = handlePos(el, hd), side = !(hd[0] && hd[1]);
        c.save(); c.translate(p.x, p.y); c.rotate((el.rot || 0) * deg);
        c.fillStyle = "#fff"; c.strokeStyle = "#5b4cf0"; c.lineWidth = 1.5;
        c.shadowColor = "rgba(0,0,0,.15)"; c.shadowBlur = 3;
        if (side) rr(c, hd[0] ? -3.5 : -9, hd[1] ? -3.5 : -9, hd[0] ? 7 : 18, hd[1] ? 7 : 18, 3.5);
        else { c.beginPath(); c.arc(0, 0, 6, 0, Math.PI * 2); }
        c.fill(); c.shadowColor = "transparent"; c.stroke(); c.restore();
      });
      // مقاس العنصر وقت التعديل
      if (drag && (drag.mode === "resize" || drag.mode === "rotate")) {
        var lbl = drag.mode === "rotate" ? Math.round(((el.rot % 360) + 360) % 360) + "°" : round(el.w, 1) + " × " + round(el.h, 1) + " مم";
        var bp = f2s(el.x, el.y + bbox([el]).h / 2);
        pill(c, lbl, bp.x, bp.y + 22);
      }
    }
    if (marquee) { c.fillStyle = "rgba(91,76,240,.08)"; c.strokeStyle = "rgba(91,76,240,.7)"; c.lineWidth = 1; c.fillRect(marquee.x, marquee.y, marquee.w, marquee.h); c.strokeRect(marquee.x + 0.5, marquee.y + 0.5, marquee.w, marquee.h); }
    c.restore();
  }
  function polyS(c, pts) { c.beginPath(); pts.forEach(function (p, i) { var s = f2s(p.x, p.y); c[i ? "lineTo" : "moveTo"](s.x, s.y); }); c.closePath(); }
  function pill(c, txt, x, y) {
    c.save(); c.font = "600 12px Inter, Cairo, sans-serif"; var w = c.measureText(txt).width + 16;
    c.fillStyle = "#1c1f33"; rr(c, x - w / 2, y - 11, w, 22, 8); c.fill();
    c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; c.direction = "rtl"; c.fillText(txt, x, y + 0.5); c.restore();
  }

  // صورة المنتج (موكاب) لوجه — للمصغرات والسلة والتصدير
  function mockup(faceId, size, opts) {
    opts = opts || {};
    var p = P(), sc = p.scene, face = p.faces.filter(function (f) { return f.id === faceId; })[0];
    var c = document.createElement("canvas"), pad = opts.pad == null ? 0.06 : opts.pad;
    var ar = sc.w / sc.h;
    c.width = size; c.height = Math.round(opts.square ? size : size / ar);
    var x = c.getContext("2d");
    if (opts.bg) {
      var g = x.createRadialGradient(c.width / 2, c.height * 0.38, 10, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.75);
      g.addColorStop(0, "#f7f7fb"); g.addColorStop(1, "#e3e5ee"); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    }
    var s = Math.min(c.width * (1 - pad * 2) / sc.w, c.height * (1 - pad * 2) / sc.h);
    var ox = (c.width - sc.w * s) / 2, oy = (c.height - sc.h * s) / 2;
    x.save(); x.translate(ox, oy); x.scale(s, s); p.draw(x, face, D.color); x.restore();
    x.save(); x.translate(ox + face.at.x * s, oy + face.at.y * s); drawFaceDesign(x, faceId, s, {}); x.restore();
    if (p.shade) { x.save(); x.translate(ox, oy); x.scale(s, s); p.shade(x, face, D.color); x.restore(); }
    return c;
  }

  // ════════════════════════════════════════════════════════════
  // §8 — الماوس واللمس ولوحة المفاتيح
  // ════════════════════════════════════════════════════════════
  var drag = null, hoverId = null, pointers = {}, pinch = null, spaceDown = false;
  function hitEl(fx, fy) {
    var a = els();
    for (var i = a.length - 1; i >= 0; i--) {
      var e = a[i]; if (e.hidden) continue;
      var dx = fx - e.x, dy = fy - e.y, r = -(e.rot || 0) * deg;
      var lx = dx * Math.cos(r) - dy * Math.sin(r), ly = dx * Math.sin(r) + dy * Math.cos(r);
      var pad = 3 / view.s, hh = e.shape === "line" ? Math.max(e.h, 8 / view.s) : e.h;
      if (Math.abs(lx) <= e.w / 2 + pad && Math.abs(ly) <= hh / 2 + pad) return e;
    }
    return null;
  }
  function hitHandle(sx, sy) {
    var el = one(); if (!el || el.locked) return null;
    var rp = rotHandlePos(el);
    if (Math.hypot(sx - rp.x, sy - rp.y) < 12) return { mode: "rotate" };
    var hs = handlesFor(el);
    for (var i = 0; i < hs.length; i++) { var p = handlePos(el, hs[i]); if (Math.hypot(sx - p.x, sy - p.y) < 11) return { mode: "resize", hd: hs[i] }; }
    return null;
  }
  function localPt(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function cursorFor(hd, rot) {
    var a = (Math.atan2(hd[1], hd[0]) / deg + (rot || 0) + 360) % 180;
    return a < 22.5 || a >= 157.5 ? "ew-resize" : a < 67.5 ? "nwse-resize" : a < 112.5 ? "ns-resize" : "nesw-resize";
  }
  function onDown(e) {
    if (!UI.open || UI.threeD) return;
    cv.focus({ preventScroll: true });
    closeMenus();
    pointers[e.pointerId] = localPt(e);
    cv.setPointerCapture(e.pointerId);
    var ids = Object.keys(pointers);
    if (ids.length === 2) { // تكبير بإصبعين
      var a = pointers[ids[0]], b = pointers[ids[1]];
      if (drag && drag.moved) commit();
      drag = null;
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: UI.zoom, panX: UI.panX, panY: UI.panY, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      return;
    }
    var p = pointers[e.pointerId], fp = s2f(p.x, p.y);
    if (e.button === 1 || spaceDown) { drag = { mode: "pan", sx: p.x, sy: p.y, px: UI.panX, py: UI.panY }; e.preventDefault(); return; }
    var hd = hitHandle(p.x, p.y);
    var el = one();
    if (hd && el) {
      var cs = Math.cos(el.rot * deg), sn = Math.sin(el.rot * deg);
      var ax = -(hd.hd ? hd.hd[0] : 0) * el.w / 2, ay = -(hd.hd ? hd.hd[1] : 0) * el.h / 2;
      drag = { mode: hd.mode, hd: hd.hd, el: el, start: JSON.parse(JSON.stringify(el)), anchor: { x: el.x + ax * cs - ay * sn, y: el.y + ax * sn + ay * cs }, sx: p.x, sy: p.y };
      return;
    }
    var hit = hitEl(fp.x, fp.y);
    if (hit) {
      var multi = e.shiftKey || e.ctrlKey || e.metaKey;
      if (multi) { toggleSel(hit.id); }
      else if (UI.sel.indexOf(hit.id) < 0) setSel([hit.id]);
      var movers = selEls().filter(function (x) { return !x.locked; });
      drag = { mode: "move", sx: p.x, sy: p.y, f0: fp, starts: movers.map(function (x) { return { el: x, x: x.x, y: x.y }; }), moved: false, dbl: e.detail >= 2 ? hit : null };
      if (e.detail >= 2 && hit.type === "text") { focusTextInput(); }
      if (e.detail >= 2 && hit.type === "image") { replaceImage(hit); }
      return;
    }
    // فراغ: تحديد بالسحب، وعلى الموبايل سحب = تحريك المشهد
    if (!(e.shiftKey || e.ctrlKey)) setSel([]);
    if (e.pointerType === "touch") drag = { mode: "pan", sx: p.x, sy: p.y, px: UI.panX, py: UI.panY };
    else drag = { mode: "marquee", sx: p.x, sy: p.y, base: UI.sel.slice() };
  }
  function onMove(e) {
    if (!UI.open || UI.threeD) return;
    var p = localPt(e);
    if (pointers[e.pointerId]) pointers[e.pointerId] = p;
    if (pinch) {
      var ids = Object.keys(pointers); if (ids.length < 2) return;
      var a = pointers[ids[0]], b = pointers[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt(clamp(pinch.zoom * d / pinch.d, 0.25, 6), pinch.mx, pinch.my);
      return;
    }
    if (!drag) {
      var hd = hitHandle(p.x, p.y), fp = s2f(p.x, p.y), hit = hitEl(fp.x, fp.y);
      var nh = hit ? hit.id : null;
      if (nh !== hoverId) { hoverId = nh; requestRender(); }
      cv.style.cursor = spaceDown ? "grab" : hd ? (hd.mode === "rotate" ? "crosshair" : cursorFor(hd.hd, one().rot)) : hit ? (hit.locked ? "not-allowed" : "move") : "default";
      return;
    }
    var f = s2f(p.x, p.y);
    if (drag.mode === "pan") { UI.panX = drag.px + p.x - drag.sx; UI.panY = drag.py + p.y - drag.sy; requestRender(); return; }
    if (drag.mode === "marquee") {
      marquee = { x: Math.min(drag.sx, p.x), y: Math.min(drag.sy, p.y), w: Math.abs(p.x - drag.sx), h: Math.abs(p.y - drag.sy) };
      var a0 = s2f(marquee.x, marquee.y), a1 = s2f(marquee.x + marquee.w, marquee.y + marquee.h);
      var inside = els().filter(function (x) { if (x.hidden) return false; var bb = bbox([x]); return bb.x0 >= a0.x && bb.x1 <= a1.x && bb.y0 >= a0.y && bb.y1 <= a1.y; }).map(function (x) { return x.id; });
      UI.sel = drag.base.concat(inside.filter(function (id) { return drag.base.indexOf(id) < 0; }));
      requestRender(); return;
    }
    if (drag.mode === "move") {
      if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) < 3) return;
      drag.moved = true;
      var dx = f.x - drag.f0.x, dy = f.y - drag.f0.y;
      drag.starts.forEach(function (s) { s.el.x = s.x + dx; s.el.y = s.y + dy; });
      if (UI.guides.snap && !e.altKey && drag.starts.length) snapMove(drag.starts.map(function (s) { return s.el; }));
      requestRender(); syncProps(); return;
    }
    var el = drag.el;
    if (drag.mode === "rotate") {
      var c = f2s(el.x, el.y);
      var ang = Math.atan2(p.y - c.y, p.x - c.x) / deg + 90;
      if (e.shiftKey) ang = Math.round(ang / 15) * 15;
      else { var near = Math.round(ang / 45) * 45; if (Math.abs(ang - near) < 3) ang = near; }
      el.rot = ((ang % 360) + 360) % 360; if (el.rot > 180) el.rot -= 360;
      requestRender(); syncProps(); return;
    }
    if (drag.mode === "resize") {
      var st = drag.start, hd2 = drag.hd, r = st.rot * deg, cs = Math.cos(r), sn = Math.sin(r);
      var vx = f.x - drag.anchor.x, vy = f.y - drag.anchor.y;
      var lx = vx * cs + vy * sn, ly = -vx * sn + vy * cs;
      var nw = st.w, nh2 = st.h, minS = 1.5;
      var keep = (hd2[0] && hd2[1]) && (st.type !== "shape" || e.shiftKey);
      if (keep) {
        var dirx = hd2[0] * st.w, diry = hd2[1] * st.h, sc2 = (lx * dirx + ly * diry) / (dirx * dirx + diry * diry);
        sc2 = Math.max(minS / Math.min(st.w, st.h), sc2);
        nw = st.w * sc2; nh2 = st.h * sc2;
      } else {
        if (hd2[0]) nw = Math.max(minS, lx * hd2[0]);
        if (hd2[1]) nh2 = Math.max(minS, ly * hd2[1]);
      }
      if (st.type === "text") { el.size = st.size * nw / st.w; fitText(el); nw = el.w; nh2 = el.h; }
      else { el.w = nw; el.h = nh2; }
      var ox = hd2[0] * nw / 2, oy = hd2[1] * nh2 / 2;
      el.x = drag.anchor.x + ox * cs - oy * sn; el.y = drag.anchor.y + ox * sn + oy * cs;
      requestRender(); syncProps(); return;
    }
  }
  function onUp(e) {
    delete pointers[e.pointerId];
    if (pinch) { if (Object.keys(pointers).length < 2) pinch = null; return; }
    if (!drag) return;
    var d = drag; drag = null; snapLines = []; marquee = null;
    if (d.mode === "move" && d.moved) commit();
    else if (d.mode === "rotate" || d.mode === "resize") commit();
    if (d.mode === "marquee") { renderProps(); }
    requestRender(true); syncProps();
  }
  function snapMove(list) {
    snapLines = [];
    var face = F(), p = P(), bb = bbox(list), th = 6 / view.s;
    var xs = [{ v: face.w / 2, k: "c" }, { v: 0, k: "e" }, { v: face.w, k: "e" }, { v: p.safe, k: "e" }, { v: face.w - p.safe, k: "e" }];
    var ys = [{ v: face.h / 2, k: "c" }, { v: 0, k: "e" }, { v: face.h, k: "e" }, { v: p.safe, k: "e" }, { v: face.h - p.safe, k: "e" }];
    // مراكز العناصر الأخرى
    els().forEach(function (o) { if (list.indexOf(o) > -1 || o.hidden) return; xs.push({ v: o.x, k: "c" }); ys.push({ v: o.y, k: "c" }); });
    function best(cands, vals) {
      var r = null;
      cands.forEach(function (c) { vals.forEach(function (v) { var dd = c.v - v.v; if (Math.abs(dd) < th && (!r || Math.abs(dd) < Math.abs(r.d))) r = { d: dd, line: c.v }; }); });
      return r;
    }
    var bx = best(xs, [{ v: bb.cx }, { v: bb.x0 }, { v: bb.x1 }]), by = best(ys, [{ v: bb.cy }, { v: bb.y0 }, { v: bb.y1 }]);
    if (bx) { list.forEach(function (x) { x.x += bx.d; }); snapLines.push({ x: bx.line }); }
    if (by) { list.forEach(function (x) { x.y += by.d; }); snapLines.push({ y: by.line }); }
  }
  function zoomAt(z, mx, my) {
    computeView();
    var sc = (mx - view.ox) / view.s, sy = (my - view.oy) / view.s;
    UI.zoom = z; computeView();
    UI.panX += mx - (view.ox + sc * view.s); UI.panY += my - (view.oy + sy * view.s);
    requestRender(); updateZoomLabel();
  }
  function setZoom(z) { UI.zoom = clamp(z, 0.25, 6); if (UI.zoom === 1) { UI.panX = 0; UI.panY = 0; } updateZoomLabel(); requestRender(); }
  function updateZoomLabel() { var z = $("#dzZoomVal"); if (z) z.textContent = Math.round(UI.zoom * 100) + "%"; }
  function onWheel(e) {
    if (!UI.open || UI.threeD) return;
    e.preventDefault();
    var p = localPt(e);
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= 40 && !e.shiftKey) zoomAt(clamp(UI.zoom * Math.pow(1.0015, -e.deltaY), 0.25, 6), p.x, p.y);
    else { UI.panX -= e.deltaX || (e.shiftKey ? e.deltaY : 0); UI.panY -= e.shiftKey ? 0 : e.deltaY; requestRender(); }
  }
  function isTyping(t) { return t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable); }
  function onKey(e) {
    if (!UI.open) return;
    if (e.key === " " && !isTyping(e.target)) { spaceDown = e.type === "keydown"; if (cv) cv.style.cursor = spaceDown ? "grab" : "default"; if (spaceDown) e.preventDefault(); return; }
    if (e.type !== "keydown") return;
    if (e.key === "Escape") { if (!$("#dzLayer").hidden) { closeDialog(); return; } if (UI.threeD) { set3D(false); return; } closeMenus(); setSel([]); return; }
    if (isTyping(e.target)) return;
    var mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === "z" && !e.shiftKey) { e.preventDefault(); undo(); return; }
    if (mod && (k === "y" || (k === "z" && e.shiftKey))) { e.preventDefault(); redo(); return; }
    if (mod && k === "s") { e.preventDefault(); act("save"); return; }
    if (mod && k === "a") { e.preventDefault(); setSel(els().filter(function (x) { return !x.hidden; }).map(function (x) { return x.id; })); return; }
    if (mod && k === "c") { copySel(); return; }
    if (mod && k === "v") { e.preventDefault(); paste(); return; }
    if (mod && k === "d") { e.preventDefault(); duplicate(); return; }
    if (e.key === "Delete" || e.key === "Backspace") { if (UI.sel.length) { e.preventDefault(); removeSel(); } return; }
    if (e.key.indexOf("Arrow") === 0 && UI.sel.length) {
      e.preventDefault();
      var st = e.shiftKey ? 10 : 1, dx = e.key === "ArrowLeft" ? -st : e.key === "ArrowRight" ? st : 0, dy = e.key === "ArrowUp" ? -st : e.key === "ArrowDown" ? st : 0;
      selEls().forEach(function (x) { if (!x.locked) { x.x += dx; x.y += dy; } });
      requestRender(); syncProps(); commitSoon(); return;
    }
    if (k === "t" && !mod) { addText(); return; }
    if ((k === "=" || k === "+") && !mod) { setZoom(UI.zoom * 1.2); return; }
    if (k === "-" && !mod) { setZoom(UI.zoom / 1.2); return; }
    if (k === "0" && !mod) { setZoom(1); return; }
  }

  // ════════════════════════════════════════════════════════════
  // §9 — عمليات على العناصر
  // ════════════════════════════════════════════════════════════
  function setSel(ids) {
    UI.sel = ids.slice();
    if (window.innerWidth <= 860) {
      $(".dz-body").classList.toggle("props-closed", !ids.length);
      if (ids.length) $(".dz-body").classList.add("lib-closed");
      setTimeout(requestRender, 280);
    }
    renderProps(); requestRender();
    if (UI.panel === "layers") renderLib();
  }
  function toggleSel(id) { var i = UI.sel.indexOf(id); if (i > -1) UI.sel.splice(i, 1); else UI.sel.push(id); setSel(UI.sel); }
  var NAMES = { text: "نص", image: "صورة", shape: "شكل" };
  function addEl(el, opts) {
    opts = opts || {};
    el.id = uid(); el.opacity = el.opacity == null ? 1 : el.opacity; el.rot = el.rot || 0;
    if (el.type === "text") { ensureFont(el.font, el.bold); fitText(el); }
    els().push(el);
    if (!opts.silent) { setSel([el.id]); commit({ rebuild: true }); }
    return el;
  }
  function addText(preset) {
    var f = F(), m = Math.min(f.w, f.h);
    preset = preset || {};
    var el = T(Object.assign({ text: "اكتب نصك هنا", font: "Cairo", size: m * 0.11, x: f.w / 2, y: f.h / 2, name: "" }, preset));
    if (preset.rel) { el.size = m * preset.rel; delete el.rel; }
    addEl(el);
    setTimeout(focusTextInput, 60);
  }
  function addShape(shape) {
    var f = F(), m = Math.min(f.w, f.h) * 0.4;
    var el = S({ shape: shape, x: f.w / 2, y: f.h / 2, w: m, h: shape === "line" ? 1 : shape === "arrow" ? m * 0.6 : m, fill: "#5b4cf0" });
    if (shape === "line") { el.stroke = "#111318"; el.strokeW = Math.max(0.6, m * 0.03); el.h = el.strokeW; }
    if (shape === "ring" || shape === "frame") { el.fill = ""; el.stroke = "#5b4cf0"; el.strokeW = Math.max(0.6, m * 0.04); }
    if (shape === "rounded") el.radius = 20;
    addEl(el);
  }
  function addSticker(ch) {
    var f = F(), m = Math.min(f.w, f.h);
    addEl(T({ text: ch, font: "emoji", bold: false, size: m * 0.22, x: f.w / 2, y: f.h / 2, name: "ملصق " + ch }));
  }
  function readFile(file) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(file); });
  }
  function loadImg(src) { return new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = rej; i.src = src; }); }
  function importFiles(files, replaceEl) {
    var list = Array.prototype.slice.call(files || []).filter(function (f) { return /^image\//.test(f.type); });
    if (!list.length) { toast("اختر صورة PNG أو JPG أو SVG", "error"); return; }
    list.reduce(function (pr, file) {
      return pr.then(function () {
        if (file.size > 25 * 1024 * 1024) { toast("الصورة أكبر من 25 ميغا", "error"); return; }
        return readFile(file).then(function (src) {
          return loadImg(src).then(function (img) {
            var vector = file.type === "image/svg+xml";
            var w = img.naturalWidth || 1000, hh = img.naturalHeight || 1000;
            var id = uid("a");
            addAsset(id, { src: src, w: w, h: hh, vector: vector });
            assets[id].img = img;
            addRecentUpload(id);
            if (replaceEl) {
              var ar = hh / w; replaceEl.asset = id; replaceEl.h = replaceEl.w * ar; replaceEl.name = file.name.replace(/\.[^.]+$/, "");
              commit({ rebuild: true }); checkDpi(replaceEl); return;
            }
            var f = F(), maxW = f.w * 0.6, maxH = f.h * 0.6, sc = Math.min(maxW / w, maxH / hh);
            var el = addEl({ type: "image", asset: id, x: f.w / 2, y: f.h / 2, w: w * sc, h: hh * sc, name: file.name.replace(/\.[^.]+$/, "").slice(0, 30), bright: 100, contrast: 100, sat: 100, gray: 0 });
            checkDpi(el);
          });
        });
      });
    }, Promise.resolve()).catch(function () { toast("تعذّر فتح الصورة", "error"); });
  }
  var recentUploads = [];
  function addRecentUpload(id) { recentUploads = [id].concat(recentUploads.filter(function (x) { return x !== id; })).slice(0, 24); if (UI.panel === "uploads") renderLib(); }
  function replaceImage(el) { pendingReplace = el; $("#dzFileImg").multiple = false; $("#dzFileImg").click(); }
  var pendingReplace = null;
  function dpiOf(el) {
    var a = assets[el.asset]; if (!a || !a.w) return null;
    if (a.vector) return Infinity;
    return Math.min(a.w / (el.w / 25.4), a.h / (el.h / 25.4));
  }
  function checkDpi(el) {
    var d = dpiOf(el);
    if (d != null && d < 120) toast("⚠️ دقة الصورة ضعيفة للطباعة (" + Math.round(d) + " DPI). صغّرها أو استعمل صورة أوضح.", "error", 4200);
  }
  function removeSel() {
    var ids = UI.sel.filter(function (id) { var e = byId(id); return e && !e.locked; });
    if (!ids.length) { if (UI.sel.length) toast("العنصر مقفول — افتح القفل أولاً"); return; }
    FD().els = els().filter(function (e) { return ids.indexOf(e.id) < 0; });
    UI.sel = []; commit({ rebuild: true });
  }
  function cloneEl(e, off) { var c = JSON.parse(JSON.stringify(e)); c.id = uid(); c.x += off; c.y += off; c.locked = false; return c; }
  function duplicate() {
    var list = selEls(); if (!list.length) return;
    var off = Math.max(2, F().w * 0.03), ids = [];
    list.forEach(function (e) { var c = cloneEl(e, off); els().push(c); ids.push(c.id); });
    UI.sel = ids; commit({ rebuild: true });
  }
  function copySel() { var l = selEls(); if (l.length) { clipboard = JSON.parse(JSON.stringify(l)); toast("تم النسخ"); } }
  function paste() {
    if (!clipboard) return;
    var off = Math.max(2, F().w * 0.03), ids = [];
    clipboard.forEach(function (e) { var c = cloneEl(e, off); els().push(c); ids.push(c.id); });
    clipboard = clipboard.map(function (e) { var c = JSON.parse(JSON.stringify(e)); c.x += off; c.y += off; return c; });
    UI.sel = ids; commit({ rebuild: true });
  }
  function reorder(dir) {
    var a = els(), ids = UI.sel; if (!ids.length) return;
    if (dir === "top" || dir === "bottom") {
      var moving = a.filter(function (e) { return ids.indexOf(e.id) > -1; }), rest = a.filter(function (e) { return ids.indexOf(e.id) < 0; });
      FD().els = dir === "top" ? rest.concat(moving) : moving.concat(rest);
    } else {
      var idxs = ids.map(function (id) { return a.indexOf(byId(id)); }).sort(function (x, y) { return dir === "up" ? y - x : x - y; });
      idxs.forEach(function (i) { var j = dir === "up" ? i + 1 : i - 1; if (j < 0 || j >= a.length || ids.indexOf(a[j].id) > -1) return; var t = a[i]; a[i] = a[j]; a[j] = t; });
    }
    commit();
  }
  function alignSel(how) {
    var list = selEls().filter(function (e) { return !e.locked; }); if (!list.length) return;
    var f = F(), single = list.length === 1;
    var ref = single ? { x0: 0, y0: 0, x1: f.w, y1: f.h, cx: f.w / 2, cy: f.h / 2 } : bbox(list);
    list.forEach(function (e) {
      var b = bbox([e]);
      if (how === "l") e.x += ref.x0 - b.x0; if (how === "r") e.x += ref.x1 - b.x1; if (how === "ch") e.x += ref.cx - b.cx;
      if (how === "t") e.y += ref.y0 - b.y0; if (how === "b") e.y += ref.y1 - b.y1; if (how === "cv") e.y += ref.cy - b.cy;
    });
    commit(); syncProps();
  }
  function distribute(axis) {
    var list = selEls().filter(function (e) { return !e.locked; }); if (list.length < 3) { toast("اختر 3 عناصر أو أكثر للتوزيع"); return; }
    var key = axis === "h" ? "x" : "y";
    list.sort(function (a, b) { return a[key] - b[key]; });
    var first = list[0][key], last = list[list.length - 1][key], step = (last - first) / (list.length - 1);
    list.forEach(function (e, i) { e[key] = first + step * i; });
    commit(); syncProps();
  }
  function setProp(el, k, v, live) {
    el[k] = v;
    if (el.type === "text" && ["text", "font", "size", "bold", "italic", "spacing", "lineHeight", "strokeW", "curve"].indexOf(k) > -1) {
      if (k === "font" || k === "bold") ensureFont(el.font, el.bold);
      fitText(el);
    }
    requestRender(true);
    if (live) commitSoon(); else commit();
  }
  function clearFace() {
    if (!els().length && !FD().bg) return;
    confirmDlg("حذف كل العناصر؟", "سيتم حذف كل العناصر في الوجه «" + F().name + "». تقدر ترجعها بزر التراجع.", "احذف الكل", function () {
      FD().els = []; FD().bg = null; UI.sel = []; commit({ rebuild: true });
    });
  }
  function copyFace() {
    var faces = P().faces; if (faces.length < 2) return;
    var other = faces.filter(function (f) { return f.id !== D.faceId; })[0], src = FD(), dst = FD(other.id);
    var go = function () {
      var sx = other.w / F().w, sy = other.h / F().h, s = Math.min(sx, sy);
      dst.els = src.els.map(function (e) {
        var c = JSON.parse(JSON.stringify(e)); c.id = uid(); c.x *= sx; c.y *= sy;
        if (c.type === "text") { c.size *= s; } else { c.w *= s; c.h *= s; }
        return c;
      });
      dst.els.forEach(function (e) { if (e.type === "text") fitText(e); });
      dst.bg = src.bg ? JSON.parse(JSON.stringify(src.bg)) : null;
      commit({ rebuild: true }); toast("تم نسخ التصميم إلى «" + other.name + "»", "ok");
    };
    if (dst.els.length) confirmDlg("استبدال تصميم «" + other.name + "»؟", "الوجه الآخر فيه تصميم، راح يتبدّل بنسخة من هذا الوجه.", "استبدال", go); else go();
  }
  function applyTemplate(t) {
    var f = F();
    var go = function () {
      FD().els = [];
      var ids = [];
      t.make(f.w, f.h).forEach(function (e) { var el = addEl(Object.assign({ name: e.type === "text" ? "" : "" }, e), { silent: true }); ids.push(el.id); });
      UI.sel = []; commit({ rebuild: true }); toast("تم تطبيق قالب «" + t.name + "»", "ok");
      emitTpl(t, "apply");
    };
    if (els().length) confirmDlg("تطبيق القالب؟", "القالب راح يستبدل العناصر الحالية في هذا الوجه. تقدر ترجع بزر التراجع.", "تطبيق", go); else go();
  }
  function setProduct(id, sub) {
    if (!PRODUCTS[id]) id = "mug";
    var changed = id !== D.productId || (id === "paper" && sub && sub !== D.sub);
    D.productId = id;
    if (id === "paper") { D.sub = sub || D.sub || "a4"; applyPaperSize(D.sub); } else D.sub = sub || null;
    var p = P();
    if (p.colors.indexOf(D.color) < 0) D.color = p.colors[0];
    if (!p.faces.some(function (f) { return f.id === D.faceId; })) D.faceId = p.faces[0].id;
    // نحوّل التصميم للمقاس الجديد بنسبة حتى ما يضيع
    if (changed) {
      Object.keys(D.faces).forEach(function (fid) {
        var nf = p.faces.filter(function (f) { return f.id === fid; })[0];
        if (!nf) { delete D.faces[fid]; return; }
        var fd = D.faces[fid]; if (!fd.els.length) return;
        var bb = bbox(fd.els), s = Math.min(nf.w * 0.9 / Math.max(bb.w, 1), nf.h * 0.9 / Math.max(bb.h, 1), 1e9);
        if (bb.w <= nf.w && bb.h <= nf.h && bb.x0 >= 0 && bb.y0 >= 0 && bb.x1 <= nf.w && bb.y1 <= nf.h) return;
        fd.els.forEach(function (e) {
          e.x = nf.w / 2 + (e.x - bb.cx) * s; e.y = nf.h / 2 + (e.y - bb.cy) * s;
          if (e.type === "text") { e.size *= s; fitText(e); } else { e.w *= s; e.h *= s; }
        });
      });
    }
    UI.sel = []; UI.zoom = 1; UI.panX = UI.panY = 0;
    update3DAvailability();
    if (UI.threeD && !p.has3D) set3D(false);
  }
  function setFace(id) {
    if (D.faceId === id) return;
    D.faceId = id; UI.sel = []; UI.zoom = 1; UI.panX = UI.panY = 0;
    renderFaceTabs(); renderProps(); renderThumbs(); updateZoomLabel();
    if (UI.panel === "layers") renderLib();
    requestRender(true);
    if (UI.threeD && window.A3M3D) window.A3M3D.face(id);
  }

  // ════════════════════════════════════════════════════════════
  // §10 — السعر والجودة
  // ════════════════════════════════════════════════════════════
  // نفس معادلة السيرفر (functions/catalog.js): سعر المنتج + تعقيد التصميم بحد أقصى 800 دج
  var BASE_FALLBACK = { tshirt: 1200, hoodie: 1800, hat: 900, mug: 700, bag: 1100, paper: 200, stamps: 1500, default: 800 };
  function calcPrice() {
    var bases = window.BASE_PRICES || BASE_FALLBACK, key = P().priceKey;
    var base = bases[key] != null ? bases[key] : (bases["default"] || 800);
    var all = [];
    Object.keys(D.faces).forEach(function (f) { if (P().faces.some(function (x) { return x.id === f; })) all = all.concat(D.faces[f].els.filter(function (e) { return !e.hidden; })); });
    if (!all.length) return { base: base, complexity: 0, total: base };
    var area = 0, img = false, txt = false, colors = {};
    all.forEach(function (e) {
      area += Math.abs(e.w / 10) * Math.abs(e.h / 10);
      if (e.type === "image") img = true; if (e.type === "text") txt = true;
      [e.color, e.fill, e.stroke].forEach(function (c) { if (c) colors[c] = 1; });
    });
    var nc = Object.keys(colors).length;
    var raw = Math.round(Math.min(nc, 10) / 2 * 50) + Math.round(Math.min(area, 2000) * 0.08) + (img ? 150 : 0) + (txt ? 50 : 0) + Math.max(0, all.length - 2) * 30;
    var cx2 = Math.min(800, raw);
    return { base: base, complexity: cx2, total: base + cx2 };
  }
  // جودة الطباعة: مبنية على فحص حقيقي (دقة الصور + الخروج عن منطقة الطباعة)
  function qualityReport() {
    var issues = [], p = P(), any = false, worst = "good", minDpi = Infinity;
    function bump(l) { var o = { good: 0, ok: 1, bad: 2 }; if (o[l] > o[worst]) worst = l; }
    p.faces.forEach(function (face) {
      var fd = FD(face.id);
      fd.els.forEach(function (e) {
        if (e.hidden) return; any = true;
        var b = bbox([e]), lbl = e.name || (e.type === "text" ? "«" + String(e.text).slice(0, 18) + "»" : NAMES[e.type]);
        var out = b.x1 < 0 || b.y1 < 0 || b.x0 > face.w || b.y0 > face.h;
        var cut = !out && (b.x0 < -p.bleed - 0.3 || b.y0 < -p.bleed - 0.3 || b.x1 > face.w + p.bleed + 0.3 || b.y1 > face.h + p.bleed + 0.3);
        if (out) { issues.push({ level: "bad", face: face, el: e, msg: lbl + " خارج منطقة الطباعة بالكامل" }); bump("bad"); }
        else if (cut && !(e.type === "image" && b.w >= face.w)) { issues.push({ level: "bad", face: face, el: e, msg: lbl + " يتجاوز حدود الطباعة وراح ينقص" }); bump("bad"); }
        else if (e.type === "text" && p.safe && (b.x0 < p.safe || b.y0 < p.safe || b.x1 > face.w - p.safe || b.y1 > face.h - p.safe)) { issues.push({ level: "ok", face: face, el: e, msg: lbl + " قريب من الحافة (خارج المنطقة الآمنة)" }); bump("ok"); }
        if (e.type === "image") {
          var d = dpiOf(e);
          if (d != null && d !== Infinity) {
            minDpi = Math.min(minDpi, d);
            if (d < 120) { issues.push({ level: "bad", face: face, el: e, msg: lbl + ": دقة ضعيفة " + Math.round(d) + " DPI" }); bump("bad"); }
            else if (d < 200) { issues.push({ level: "ok", face: face, el: e, msg: lbl + ": دقة مقبولة " + Math.round(d) + " DPI" }); bump("ok"); }
          }
        }
      });
    });
    var label = !any ? "التصميم فارغ" : worst === "good" ? "ممتازة" : worst === "ok" ? "مقبولة" : "تحتاج تعديل";
    return { level: any ? worst : "empty", label: label, issues: issues, minDpi: minDpi === Infinity ? null : minDpi, any: any };
  }
  function faceOutOfBounds() {
    var face = F(), p = P();
    return els().some(function (e) { if (e.hidden) return false; var b = bbox([e]); return b.x0 < -p.bleed - 0.3 || b.y0 < -p.bleed - 0.3 || b.x1 > face.w + p.bleed + 0.3 || b.y1 > face.h + p.bleed + 0.3; });
  }
  var thumbsSoon = debounce(function () { renderThumbs(); }, 250);
  function refreshMeta() {
    var pr = calcPrice();
    var pe = $("#dzPrice"); if (pe) pe.textContent = fmtDzd(pr.total);
    var q = qualityReport(), qe = $("#dzQuality");
    if (qe) { qe.dataset.level = q.level; qe.querySelector("b").textContent = q.label; }
    var chip = $("#dzPrintChip");
    if (chip) { var bad = faceOutOfBounds(); chip.dataset.ok = bad ? "0" : "1"; chip.querySelector("span").textContent = bad ? "خارج منطقة الطباعة" : "منطقة الطباعة"; }
    thumbsSoon();
  }

  // ════════════════════════════════════════════════════════════
  // §11 — الواجهة: الشريط الجانبي والمكتبة
  // ════════════════════════════════════════════════════════════
  var RAIL = [
    { id: "templates", name: "القوالب", ic: "templates" },
    { id: "text", name: "النصوص", ic: "text" },
    { id: "uploads", name: "الصور", ic: "upload" },
    { id: "elements", name: "العناصر", ic: "shapes" },
    { id: "stickers", name: "الملصقات", ic: "sticker" },
    { id: "backgrounds", name: "الخلفيات", ic: "bg" },
    { id: "products", name: "المنتجات", ic: "product" },
    { id: "layers", name: "الطبقات", ic: "layers" }
  ];
  function renderRail() {
    var r = $("#dzRail"); r.innerHTML = "";
    RAIL.forEach(function (it) {
      r.appendChild(h("button", { type: "button", "data-panel": it.id, class: UI.panel === it.id && UI.libOpen ? "on" : "", title: it.name, onclick: function () { openPanel(it.id, true); } }, icon(it.ic) + "<span>" + it.name + "</span>"));
    });
  }
  function openPanel(id, toggle) {
    var body = $(".dz-body");
    if (toggle && UI.panel === id && UI.libOpen) { UI.libOpen = false; body.classList.add("lib-closed"); renderRail(); setTimeout(resize, 300); return; }
    UI.panel = id; UI.libOpen = true; body.classList.remove("lib-closed");
    if (window.innerWidth <= 860) body.classList.add("props-closed");
    renderRail(); renderLib(); setTimeout(resize, 300);
  }
  function renderLib() {
    var body = $("#dzLibBody"), title = $("#dzLibTitle"), it = RAIL.filter(function (r) { return r.id === UI.panel; })[0];
    title.textContent = UI.panel === "templates" ? "قوالب جاهزة" : it ? it.name : "";
    var scroll = body.scrollTop;
    body.innerHTML = "";
    ({ templates: libTemplates, text: libText, uploads: libUploads, elements: libElements, stickers: libStickers, backgrounds: libBackgrounds, products: libProducts, layers: libLayers }[UI.panel] || function () {})(body);
    body.scrollTop = scroll;
  }
  function favs(key) { try { return JSON.parse(localStorage.getItem("a3m_dz_" + key) || "[]"); } catch (e) { return []; } }
  function toggleFav(key, id) { var a = favs(key), i = a.indexOf(id); if (i > -1) a.splice(i, 1); else a.push(id); try { localStorage.setItem("a3m_dz_" + key, JSON.stringify(a)); } catch (e) {} return i < 0; }
  // نبلّغ البوت عن القوالب اللي يحبها الزبون أو يطبّقها (يتعلم اهتماماته منها)
  function emitTpl(t, action) {
    if (!t) return;
    try { window.dispatchEvent(new CustomEvent("a3m-designer-template", { detail: { id: t.id, name: t.name, tags: t.tags, topics: t.topics || [], action: action } })); } catch (e) {}
  }

  // مصغرة قالب: نرسم القالب فعلياً بنفس محرك الرسم
  function tplThumb(t, size) {
    var f = F(), c = document.createElement("canvas"), ar = f.h / f.w;
    c.width = size; c.height = Math.round(size * Math.min(ar, 1.4));
    var x = c.getContext("2d"), k = Math.min(c.width / f.w, c.height / f.h) * 0.94;
    x.fillStyle = "#fbfaf7"; x.fillRect(0, 0, c.width, c.height);
    x.translate((c.width - f.w * k) / 2, (c.height - f.h * k) / 2);
    t.make(f.w, f.h).forEach(function (e) { if (e.type === "text") { ensureFont(e.font, e.bold); fitText(e); } drawEl(x, e, k); });
    return c;
  }
  function libTemplates(body) {
    // تصاميمي المحفوظة
    var mine = h("div");
    body.appendChild(mine);
    listSavedDesigns().then(function (list) {
      if (!list.length) return;
      mine.appendChild(h("div", { class: "dz-sec-title" }, "تصاميمي المحفوظة"));
      var g = h("div", { class: "dz-grid2" });
      list.forEach(function (d) {
        var b = h("button", { type: "button", class: "dz-tile", title: d.name, onclick: function () { openSavedDesign(d.key); } });
        if (d.thumb) b.appendChild(h("img", { src: d.thumb, alt: "" }));
        b.appendChild(h("span", { class: "dz-tile-label" }, esc(d.name)));
        var del = h("span", { class: "dz-fav on", title: "حذف", role: "button", onclick: function (ev) { ev.stopPropagation(); confirmDlg("حذف التصميم المحفوظ؟", "«" + d.name + "» راح ينحذف نهائياً من هذا الجهاز.", "حذف", function () { kvDel(d.key).then(function () { renderLib(); }); }); } }, icon("trash"));
        b.appendChild(del); g.appendChild(b);
      });
      mine.appendChild(g);
      mine.appendChild(h("div", { class: "dz-sec-title" }, "قوالب A3M"));
    }).catch(function () {});
    var s = h("label", { class: "dz-search" }, icon("search"));
    var inp = h("input", { type: "search", placeholder: "ابحث عن قالب…", value: UI.tplQuery });
    inp.addEventListener("input", debounce(function () { UI.tplQuery = inp.value.trim(); drawGrid(); }, 150));
    s.appendChild(inp); body.appendChild(s);
    var chips = h("div", { class: "dz-chips" });
    TPL_CATS.forEach(function (c) { chips.appendChild(h("button", { type: "button", class: "dz-chip" + (UI.tplCat === c.id ? " on" : ""), onclick: function () { UI.tplCat = c.id; renderLib(); } }, c.name)); });
    body.appendChild(chips);
    var grid = h("div", { class: "dz-grid2" }); body.appendChild(grid);
    function drawGrid() {
      grid.innerHTML = "";
      var fv = favs("tplfav"), q = UI.tplQuery.toLowerCase();
      var list = TEMPLATES.filter(function (t) {
        if (UI.tplCat === "fav" && fv.indexOf(t.id) < 0) return false;
        if (UI.tplCat !== "all" && UI.tplCat !== "fav" && t.tags.indexOf(UI.tplCat) < 0) return false;
        if (q && t.name.toLowerCase().indexOf(q) < 0) return false;
        return true;
      });
      if (!list.length) { grid.style.display = "block"; grid.innerHTML = '<div class="dz-empty">' + icon(UI.tplCat === "fav" ? "heart" : "search") + "<div>" + (UI.tplCat === "fav" ? "ما عندك قوالب مفضلة بعد. اضغط ♥ على أي قالب." : "ما في نتائج لـ «" + esc(UI.tplQuery) + "»") + "</div></div>"; return; }
      grid.style.display = "";
      list.forEach(function (t) {
        var b = h("button", { type: "button", class: "dz-tile", title: t.name, onclick: function () { applyTemplate(t); } });
        b.appendChild(tplThumb(t, 260));
        var fav = h("span", { class: "dz-fav" + (fv.indexOf(t.id) > -1 ? " on" : ""), role: "button", title: "المفضلة", onclick: function (ev) { ev.stopPropagation(); var on = toggleFav("tplfav", t.id); fav.classList.toggle("on", on); emitTpl(t, on ? "fav" : "unfav"); if (UI.tplCat === "fav") drawGrid(); } }, icon("heart"));
        b.appendChild(fav); grid.appendChild(b);
      });
    }
    drawGrid();
  }
  function libText(body) {
    body.appendChild(h("button", { type: "button", class: "dz-btn dz-btn-primary dz-big-btn", onclick: function () { addText(); } }, icon("text") + "<span>أضف مربع نص</span>"));
    var presets = [
      { label: "عنوان رئيسي", css: "font:900 26px Cairo", p: { text: "عنوان رئيسي", font: "Cairo", rel: 0.16 } },
      { label: "عنوان فرعي", css: "font:700 19px Cairo", p: { text: "عنوان فرعي", font: "Cairo", rel: 0.1 } },
      { label: "نص عادي", css: "font:400 15px Cairo", p: { text: "نص عادي", font: "Cairo", bold: false, rel: 0.065 } }
    ];
    presets.forEach(function (pr) { body.appendChild(h("button", { type: "button", class: "dz-add-text", style: pr.css, onclick: function () { addText(pr.p); } }, pr.label)); });
    body.appendChild(h("div", { class: "dz-sec-title" }, "تركيبات جاهزة"));
    var combos = [
      { t: "بسم الله", f: "Aref Ruqaa", c: "#1f2a44" }, { t: "Good Vibes", f: "Pacifico", c: "#1e2a52" },
      { t: "ماما", f: "Marhey", c: "#db2777" }, { t: "BE BRAVE", f: "Bebas Neue", c: "#111318" },
      { t: "شكراً", f: "Lalezar", c: "#5b4cf0" }, { t: "Love", f: "Dancing Script", c: "#e11d48" }
    ];
    var g = h("div", { class: "dz-grid2" });
    combos.forEach(function (cb) {
      ensureFont(cb.f, false);
      g.appendChild(h("button", { type: "button", class: "dz-tile", style: 'aspect-ratio:1.6;font-family:"' + cb.f + '",Cairo;font-size:22px;color:' + cb.c + ";background:#fbfaf7", onclick: function () { addText({ text: cb.t, font: cb.f, color: cb.c, bold: false, rel: 0.14 }); } }, esc(cb.t)));
    });
    body.appendChild(g);
    body.appendChild(h("p", { class: "dz-hint" }, "نصيحة: دبل كليك على أي نص في التصميم لتعديله. الخطوط العربية تنطبع بشكل صحيح مع التشكيل."));
  }
  function libUploads(body) {
    var drop = h("div", { class: "dz-drop", role: "button", tabindex: "0", onclick: function () { pendingReplace = null; $("#dzFileImg").multiple = true; $("#dzFileImg").click(); } }, icon("upload") + "<b>ارفع صورة</b><br/>اسحبها هنا أو اضغط للاختيار<br/><small>PNG · JPG · WEBP · SVG — حتى 25 ميغا</small>");
    ["dragover", "dragenter"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
    drop.addEventListener("drop", function (e) { importFiles(e.dataTransfer.files); });
    body.appendChild(drop);
    body.appendChild(h("p", { class: "dz-hint" }, "للطباعة الواضحة استعمل صورة دقتها 200 DPI أو أكثر بالمقاس اللي تحطها فيه. نعرض لك الدقة الفعلية لكل صورة."));
    var ids = recentUploads.filter(function (id) { return assets[id]; });
    // صور مستعملة في التصميم الحالي
    Object.keys(usedAssets()).forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); });
    if (!ids.length) return;
    body.appendChild(h("div", { class: "dz-sec-title" }, "صورك"));
    var g = h("div", { class: "dz-grid3" });
    ids.forEach(function (id) {
      var a = assets[id];
      var b = h("button", { type: "button", class: "dz-tile", title: "أضف للتصميم", onclick: function () {
        var f = F(), sc = Math.min(f.w * 0.6 / a.w, f.h * 0.6 / a.h);
        var el = addEl({ type: "image", asset: id, x: f.w / 2, y: f.h / 2, w: a.w * sc, h: a.h * sc, name: "صورة", bright: 100, contrast: 100, sat: 100, gray: 0 });
        checkDpi(el);
      } });
      b.appendChild(h("img", { src: a.src, alt: "" })); g.appendChild(b);
    });
    body.appendChild(g);
  }
  function shapeThumb(sh, size) {
    var c = document.createElement("canvas"); c.width = c.height = size; var x = c.getContext("2d");
    var el = S({ shape: sh.id, x: 0, y: 0, w: size * 0.62, h: sh.id === "line" ? 1 : sh.id === "arrow" ? size * 0.4 : size * 0.62, fill: "#5b4cf0", radius: 22 });
    if (sh.id === "line") { el.stroke = "#5b4cf0"; el.strokeW = size * 0.05; }
    if (sh.id === "ring" || sh.id === "frame") { el.fill = ""; el.stroke = "#5b4cf0"; el.strokeW = size * 0.06; }
    x.translate(size / 2, size / 2); drawEl(x, el, 1); return c;
  }
  function libElements(body) {
    body.appendChild(h("div", { class: "dz-sec-title" }, "الأشكال"));
    var g = h("div", { class: "dz-grid3" });
    SHAPES.forEach(function (sh) { var b = h("button", { type: "button", class: "dz-tile", title: sh.name, onclick: function () { addShape(sh.id); } }); b.appendChild(shapeThumb(sh, 120)); g.appendChild(b); });
    body.appendChild(g);
    body.appendChild(h("p", { class: "dz-hint" }, "كل الأشكال متجهة (vector) فتنطبع حادة بأي مقاس. غيّر لونها وحدودها من لوحة الخصائص."));
  }
  function libStickers(body) {
    var g = h("div", { class: "dz-grid4" });
    STICKERS.forEach(function (s) { g.appendChild(h("button", { type: "button", class: "dz-tile", style: "font-size:28px;font-family:" + EMOJI_FONT, onclick: function () { addSticker(s); } }, s)); });
    body.appendChild(g);
  }
  function libBackgrounds(body) {
    var fd = FD();
    body.appendChild(h("p", { class: "dz-hint", style: "margin-top:0" }, "الخلفية تملأ منطقة الطباعة في الوجه «" + F().name + "» فقط."));
    body.appendChild(h("div", { class: "dz-sec-title" }, "ألوان"));
    var sw = h("div", { class: "dz-swatches" });
    sw.appendChild(h("button", { type: "button", class: "dz-sw" + (!fd.bg ? " on" : ""), title: "بدون خلفية", style: "background:repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 50%/10px 10px", onclick: function () { FD().bg = null; commit({ rebuild: true }); } }));
    BG_COLORS.forEach(function (c) { sw.appendChild(h("button", { type: "button", class: "dz-sw" + (fd.bg && fd.bg.color === c ? " on" : ""), style: "background:" + c, title: c, onclick: function () { FD().bg = { type: "color", color: c }; commit({ rebuild: true }); } })); });
    var pick = h("label", { class: "dz-sw dz-sw-picker", title: "لون مخصص" });
    var ci = h("input", { type: "color", value: fd.bg && fd.bg.color || "#ffffff" });
    ci.addEventListener("input", function () { FD().bg = { type: "color", color: ci.value }; requestRender(true); commitSoon(); });
    pick.appendChild(ci); sw.appendChild(pick); body.appendChild(sw);
    body.appendChild(h("div", { class: "dz-sec-title" }, "تدرجات"));
    var g = h("div", { class: "dz-grid4" });
    BG_GRADS.forEach(function (gr) { g.appendChild(h("button", { type: "button", class: "dz-tile" + (fd.bg && fd.bg.a === gr[0] && fd.bg.b === gr[1] ? " on" : ""), style: "background:linear-gradient(135deg," + gr[0] + "," + gr[1] + ")", onclick: function () { FD().bg = { type: "grad", a: gr[0], b: gr[1] }; commit({ rebuild: true }); } })); });
    body.appendChild(g);
  }
  function productThumb(id, size) {
    var p = PRODUCTS[id], c = document.createElement("canvas"); c.width = c.height = size; var x = c.getContext("2d");
    var sc = p.scene, s = Math.min(size * 0.88 / sc.w, size * 0.88 / sc.h);
    x.translate((size - sc.w * s) / 2, (size - sc.h * s) / 2); x.scale(s, s);
    p.draw(x, p.faces[0], id === D.productId ? D.color : p.colors[0] === "#ffffff" && id !== "paper" ? "#f1f1f4" : p.colors[0]);
    return c;
  }
  function libProducts(body) {
    body.appendChild(h("div", { class: "dz-sec-title" }, "لون المنتج"));
    var sw = h("div", { class: "dz-swatches", style: "margin-bottom:6px" });
    P().colors.forEach(function (c) { sw.appendChild(h("button", { type: "button", class: "dz-sw" + (D.color === c ? " on" : ""), style: "background:" + c, title: c, onclick: function () { D.color = c; commit({ rebuild: true }); } })); });
    body.appendChild(sw);
    if (P().inkMode) body.appendChild(h("p", { class: "dz-hint" }, "في الختم، اللون هو لون الحبر وكل التصميم ينطبع بلون واحد."));
    if (D.productId === "paper") {
      body.appendChild(h("div", { class: "dz-sec-title" }, "المقاس"));
      var ch = h("div", { class: "dz-chips" });
      Object.keys(PAPER_SIZES).forEach(function (k) { ch.appendChild(h("button", { type: "button", class: "dz-chip" + (D.sub === k ? " on" : ""), onclick: function () { setProduct("paper", k); commit({ rebuild: true }); renderLib(); } }, PAPER_SIZES[k][2])); });
      body.appendChild(ch);
    }
    body.appendChild(h("div", { class: "dz-sec-title" }, "المنتجات"));
    Object.keys(PRODUCTS).forEach(function (id) {
      var p = PRODUCTS[id];
      var b = h("button", { type: "button", class: "dz-prod-card" + (id === D.productId ? " on" : ""), onclick: function () {
        if (id === D.productId) return;
        setProduct(id); commit({ rebuild: true }); renderLib(); toast("تم التغيير إلى " + p.name);
      } });
      b.appendChild(productThumb(id, 128));
      var fs = p.faces.map(function (f) { return f.name + " " + f.w + "×" + f.h + " مم"; }).join(" · ");
      b.appendChild(h("div", null, "<b>" + esc(p.name) + "</b><small>" + esc(p.sub) + "<br/>" + esc(fs) + "</small>"));
      body.appendChild(b);
    });
  }
  function elThumb(e, size) {
    var c = document.createElement("canvas"); c.width = c.height = size; var x = c.getContext("2d");
    var m = Math.max(e.w, e.h), k = size * 0.8 / m;
    x.translate(size / 2, size / 2);
    var copy = Object.assign({}, e, { x: 0, y: 0, rot: 0, hidden: false });
    drawEl(x, copy, k, P().inkMode ? D.color : null); return c;
  }
  var dragLayer = null;
  function libLayers(body) {
    var a = els().slice().reverse();
    if (!a.length) { body.innerHTML = '<div class="dz-empty">' + icon("layers") + "<div>ما في عناصر في هذا الوجه بعد.<br/>أضف نص أو صورة أو شكل.</div></div>"; return; }
    body.appendChild(h("p", { class: "dz-hint", style: "margin:0 0 10px" }, "الأعلى في القائمة = الأمام في التصميم. اسحب لتغيير الترتيب."));
    a.forEach(function (e) {
      var row = h("div", { class: "dz-layer" + (UI.sel.indexOf(e.id) > -1 ? " on" : ""), draggable: "true", "data-id": e.id });
      row.appendChild(h("span", { class: "dz-handle" }, icon("grip")));
      row.appendChild(elThumb(e, 76));
      var nm = e.name || (e.type === "text" ? String(e.text).split("\n")[0].slice(0, 24) : NAMES[e.type]);
      var sub = e.type === "text" ? e.font === "emoji" ? "ملصق" : "نص · " + e.font : e.type === "image" ? "صورة" + (dpiOf(e) && dpiOf(e) !== Infinity ? " · " + Math.round(dpiOf(e)) + " DPI" : "") : "شكل";
      row.appendChild(h("div", { class: "dz-layer-name" }, esc(nm) + "<small>" + esc(sub) + "</small>"));
      row.appendChild(h("button", { type: "button", class: "dz-ibtn" + (e.hidden ? " on" : ""), title: e.hidden ? "إظهار" : "إخفاء", onclick: function (ev) { ev.stopPropagation(); e.hidden = !e.hidden; if (e.hidden) UI.sel = UI.sel.filter(function (x) { return x !== e.id; }); commit({ rebuild: true }); } }, icon(e.hidden ? "eyeOff" : "eye")));
      row.appendChild(h("button", { type: "button", class: "dz-ibtn" + (e.locked ? " on" : ""), title: e.locked ? "فتح القفل" : "قفل", onclick: function (ev) { ev.stopPropagation(); e.locked = !e.locked; commit({ rebuild: true }); } }, icon(e.locked ? "lock" : "unlock")));
      row.addEventListener("click", function (ev) { if (ev.shiftKey || ev.ctrlKey || ev.metaKey) toggleSel(e.id); else setSel([e.id]); });
      row.addEventListener("dragstart", function (ev) { dragLayer = e.id; row.classList.add("dragging"); ev.dataTransfer.effectAllowed = "move"; });
      row.addEventListener("dragend", function () { dragLayer = null; row.classList.remove("dragging"); });
      row.addEventListener("dragover", function (ev) { if (!dragLayer || dragLayer === e.id) return; ev.preventDefault(); $$(".dz-layer", body).forEach(function (r) { r.classList.remove("drop-before"); }); row.classList.add("drop-before"); });
      row.addEventListener("drop", function (ev) {
        ev.preventDefault(); if (!dragLayer || dragLayer === e.id) return;
        var arr = els(), from = arr.indexOf(byId(dragLayer)), moving = arr.splice(from, 1)[0], to = arr.indexOf(e);
        arr.splice(to + 1, 0, moving); // فوق الهدف في القائمة = بعده في المصفوفة
        commit({ rebuild: true });
      });
      body.appendChild(row);
    });
  }

  // ════════════════════════════════════════════════════════════
  // §12 — لوحة الخصائص (تتغير حسب العنصر)
  // ════════════════════════════════════════════════════════════
  function field(label, inner, out) { var f = h("div", { class: "dz-field" }); f.appendChild(h("div", { class: "dz-flabel" }, "<span>" + label + "</span>" + (out != null ? "<output>" + out + "</output>" : ""))); if (inner) f.appendChild(inner); return f; }
  function numInput(el, key, opts) {
    opts = opts || {};
    var wrap = h("div", { class: "dz-num" });
    var inp = h("input", { class: "dz-input", type: "number", step: opts.step || 0.5, "data-k": key });
    inp.value = round(opts.get ? opts.get() : el[key], 1);
    inp.addEventListener("input", function () { var v = parseFloat(inp.value); if (isNaN(v)) return; if (opts.min != null) v = Math.max(opts.min, v); if (opts.set) opts.set(v); else el[key] = v; requestRender(true); commitSoon(); });
    if (opts.pre) wrap.appendChild(h("span", { class: "pre" }, opts.pre));
    wrap.appendChild(inp);
    wrap.appendChild(h("span", { class: "suf" }, opts.suf == null ? "مم" : opts.suf));
    return wrap;
  }
  function range(el, key, min, max, step, fmt, onSet) {
    var inp = h("input", { class: "dz-range", type: "range", min: min, max: max, step: step, "data-k": key });
    inp.value = el[key] == null ? (key === "opacity" ? 1 : 0) : el[key];
    var f = field(arguments[7] || "", inp, fmt(+inp.value));
    inp.addEventListener("input", function () { var v = parseFloat(inp.value); f.querySelector("output").textContent = fmt(v); if (onSet) onSet(v); else setProp(el, key, v, true); });
    return f;
  }
  function rangeF(label, el, key, min, max, step, fmt, onSet) { return range(el, key, min, max, step, fmt, onSet, label); }
  function colorRow(cur, onPick) {
    var sw = h("div", { class: "dz-swatches" });
    SWATCHES.forEach(function (c) { sw.appendChild(h("button", { type: "button", class: "dz-sw" + (cur && cur.toLowerCase() === c ? " on" : ""), style: "background:" + c, title: c, onclick: function () { onPick(c, false); $$(".dz-sw", sw).forEach(function (b) { b.classList.remove("on"); }); this.classList.add("on"); } })); });
    var pick = h("label", { class: "dz-sw dz-sw-picker", title: "لون مخصص" });
    var ci = h("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(cur || "") ? cur : "#5b4cf0" });
    ci.addEventListener("input", function () { onPick(ci.value, true); });
    pick.appendChild(ci); sw.appendChild(pick);
    return sw;
  }
  function seg(items, isOn, onClick) {
    var s = h("div", { class: "dz-seg" });
    items.forEach(function (it) { s.appendChild(h("button", { type: "button", class: isOn(it.v) ? "on" : "", title: it.t, onclick: function () { onClick(it.v); } }, it.ic ? icon(it.ic) : it.l)); });
    return s;
  }
  function toggleRow(label, sub, val, onCh, extra) {
    var r = h("label", { class: "dz-toggle-row" }, "<span>" + label + (extra || "") + (sub ? "<small>" + sub + "</small>" : "") + "</span>");
    var tg = h("span", { class: "dz-tg" }), inp = h("input", { type: "checkbox" }); inp.checked = !!val;
    inp.addEventListener("change", function () { onCh(inp.checked); });
    tg.appendChild(inp); tg.appendChild(h("i")); r.appendChild(tg); return r;
  }
  var TABS = {
    text: [{ id: "text", n: "النص" }, { id: "fx", n: "التأثيرات" }, { id: "pos", n: "الموضع" }],
    image: [{ id: "img", n: "الصورة" }, { id: "pos", n: "الموضع" }],
    shape: [{ id: "shape", n: "الشكل" }, { id: "pos", n: "الموضع" }]
  };
  function renderProps() {
    var box = $("#dzProps"); if (!box) return;
    var scroll = box.scrollTop;
    box.innerHTML = "";
    var list = selEls(), el = one();
    if (!list.length) { propsProduct(box); return; }
    var head = h("div", { class: "dz-props-head" });
    head.appendChild(h("h3", null, list.length > 1 ? "تحديد متعدد (" + list.length + ")" : "خصائص العنصر"));
    head.appendChild(h("button", { type: "button", class: "dz-ibtn dz-sm", title: "إلغاء التحديد", onclick: function () { setSel([]); } }, icon("close")));
    box.appendChild(head);
    if (list.length > 1) { propsMulti(box, list); return; }
    var tabs = TABS[el.type];
    if (!tabs.some(function (t) { return t.id === UI.tab; })) UI.tab = tabs[0].id;
    var tb = h("div", { class: "dz-tabs" });
    tabs.forEach(function (t) { tb.appendChild(h("button", { type: "button", class: "dz-tab" + (UI.tab === t.id ? " on" : ""), onclick: function () { UI.tab = t.id; renderProps(); } }, t.n)); });
    box.appendChild(tb);
    var b = h("div", { class: "dz-pbody" }); box.appendChild(b);
    if (el.locked) b.appendChild(h("div", { class: "dz-q", "data-level": "ok" }, icon("lock") + "<span>العنصر مقفول<small>افتح القفل من الشريط فوق العنصر لتعديله.</small></span>"));
    ({ text: propsText, fx: propsFx, pos: propsPos, img: propsImage, shape: propsShape })[UI.tab](b, el);
    box.scrollTop = scroll;
  }
  function focusTextInput() { var t = $("#dzProps textarea"); if (!t) { UI.tab = "text"; renderProps(); t = $("#dzProps textarea"); } if (t) { t.focus(); t.select(); } }
  function propsText(b, el) {
    var ta = h("textarea", { class: "dz-textarea", rows: 2, dir: "auto", "data-k": "text" }); ta.value = el.text;
    ta.addEventListener("input", function () { setProp(el, "text", ta.value || " ", true); });
    b.appendChild(field("النص", ta));
    // الخط
    var fbtn = h("button", { type: "button", class: "dz-font-btn", style: 'font-family:' + fontFamily(el.font) }, "<span>" + (el.font === "emoji" ? "ملصق" : esc(el.font)) + "</span><b>Aa</b>");
    var flist = h("div", { class: "dz-font-list", hidden: true });
    fbtn.addEventListener("click", function () {
      flist.hidden = !flist.hidden; if (flist.hidden) return;
      flist.innerHTML = "";
      var fv = favs("fontfav");
      var ordered = FONTS.slice().sort(function (a, c) { return (fv.indexOf(c.id) > -1) - (fv.indexOf(a.id) > -1); });
      ordered.forEach(function (f) {
        ensureFont(f.id, false);
        var row = h("button", { type: "button", class: el.font === f.id ? "on" : "", style: 'font-family:"' + f.id + '",Cairo' }, (f.ar ? "خط عربي " : "") + "<small>" + f.id + "</small>");
        var star = h("span", { class: "dz-fav-f", role: "button", title: "خط مفضل", style: fv.indexOf(f.id) > -1 ? "color:#e11d48" : "" }, icon("heart"));
        star.addEventListener("click", function (ev) { ev.stopPropagation(); var on = toggleFav("fontfav", f.id); star.style.color = on ? "#e11d48" : ""; });
        row.insertBefore(star, row.firstChild);
        row.addEventListener("click", function () { setProp(el, "font", f.id); renderProps(); });
        flist.appendChild(row);
      });
    });
    var ff = field("الخط", fbtn); ff.appendChild(flist); b.appendChild(ff);
    // الحجم
    var r = h("div", { class: "dz-row" });
    var sz = h("input", { class: "dz-range", type: "range", min: 1, max: Math.round(Math.max(F().w, F().h) * 0.6), step: 0.5, "data-k": "size" }); sz.value = el.size;
    var szn = numInput(el, "size", { step: 0.5, min: 0.5, set: function (v) { setProp(el, "size", v, true); sz.value = v; } });
    sz.addEventListener("input", function () { setProp(el, "size", +sz.value, true); szn.querySelector("input").value = round(+sz.value, 1); });
    r.appendChild(sz); szn.style.maxWidth = "96px"; r.appendChild(szn);
    b.appendChild(field("الحجم", r));
    b.appendChild(field("اللون", colorRow(el.color, function (c, live) { setProp(el, "color", c, live); })));
    var row2 = h("div", { class: "dz-row" });
    row2.appendChild(seg([{ v: "right", ic: "aRight", t: "يمين" }, { v: "center", ic: "aCenter", t: "وسط" }, { v: "left", ic: "aLeft", t: "يسار" }], function (v) { return el.align === v; }, function (v) { setProp(el, "align", v); renderProps(); }));
    row2.appendChild(seg([{ v: "bold", ic: "bold", t: "عريض" }, { v: "italic", ic: "italic", t: "مائل" }, { v: "underline", ic: "underline", t: "تسطير" }], function (v) { return !!el[v]; }, function (v) { setProp(el, v, !el[v]); renderProps(); }));
    b.appendChild(field("المحاذاة والنمط", row2));
    b.appendChild(rangeF("الشفافية", el, "opacity", 0, 1, 0.01, function (v) { return Math.round(v * 100) + "%"; }));
    b.appendChild(rangeF("الدوران", el, "rot", -180, 180, 1, function (v) { return Math.round(v) + "°"; }));
  }
  function propsFx(b, el) {
    b.appendChild(rangeF("تباعد الحروف", el, "spacing", -0.1, 0.6, 0.01, function (v) { return Math.round(v * 100) + "%"; }));
    if (isAr(el.text) && el.spacing) b.appendChild(h("p", { class: "dz-hint", style: "margin-top:-8px;margin-bottom:12px" }, "تباعد الحروف يفصل الحروف العربية المتصلة. استعمله بحذر مع النص العربي."));
    b.appendChild(rangeF("تباعد الأسطر", el, "lineHeight", 0.8, 2.5, 0.05, function (v) { return v.toFixed(2); }));
    b.appendChild(rangeF("انحناء النص", el, "curve", -100, 100, 1, function (v) { return v === 0 ? "بدون" : (v > 0 ? "قوس ↑ " : "قوس ↓ ") + Math.abs(v) + "%"; }));
    var card = h("div", { class: "dz-card" }); card.appendChild(h("h4", null, "حدود النص (Stroke)"));
    card.appendChild(rangeF("السماكة", el, "strokeW", 0, Math.max(1, el.size * 0.2), 0.05, function (v) { return v ? round(v, 2) + " مم" : "بدون"; }, function (v) { if (v && !el.stroke) el.stroke = "#ffffff"; setProp(el, "strokeW", v, true); }));
    card.appendChild(field("لون الحدود", colorRow(el.stroke || "#ffffff", function (c, live) { el.stroke = c; if (!el.strokeW) el.strokeW = Math.max(0.2, el.size * 0.04); fitText(el); requestRender(true); if (live) commitSoon(); else { commit(); renderProps(); } })));
    b.appendChild(card);
    var sh = h("div", { class: "dz-card" });
    sh.appendChild(toggleRow("ظل النص", null, el.shadow, function (v) { setProp(el, "shadow", v); renderProps(); }));
    if (el.shadow) {
      sh.appendChild(rangeF("نعومة الظل", el, "shadowBlur", 0, 6, 0.1, function (v) { return round(v, 1); }));
      sh.appendChild(rangeF("بُعد الظل", el, "shadowOff", 0, 4, 0.1, function (v) { return round(v, 1) + " مم"; }));
    }
    b.appendChild(sh);
  }
  function propsPos(b, el) {
    var r1 = h("div", { class: "dz-row" });
    r1.appendChild(numInput(el, "x", { pre: "X", get: function () { return el.x - el.w / 2; }, set: function (v) { el.x = v + el.w / 2; } }));
    r1.appendChild(numInput(el, "y", { pre: "Y", get: function () { return el.y - el.h / 2; }, set: function (v) { el.y = v + el.h / 2; } }));
    b.appendChild(field("الموضع (من أعلى يسار منطقة الطباعة)", r1));
    var r2 = h("div", { class: "dz-row" });
    var lockAr = el.type !== "shape";
    r2.appendChild(numInput(el, "w", { pre: "W", min: 1, set: function (v) { if (el.type === "text") { el.size *= v / el.w; fitText(el); } else { if (lockAr) el.h *= v / el.w; el.w = v; } syncProps(); } }));
    r2.appendChild(numInput(el, "h", { pre: "H", min: 1, set: function (v) { if (el.type === "text") { el.size *= v / el.h; fitText(el); } else { if (lockAr) el.w *= v / el.h; el.h = v; } syncProps(); } }));
    b.appendChild(field("المقاس" + (lockAr ? " (بنفس النسبة)" : ""), r2));
    b.appendChild(rangeF("الدوران", el, "rot", -180, 180, 1, function (v) { return Math.round(v) + "°"; }));
    b.appendChild(rangeF("الشفافية", el, "opacity", 0, 1, 0.01, function (v) { return Math.round(v * 100) + "%"; }));
    b.appendChild(field("المحاذاة داخل منطقة الطباعة", alignGrid()));
    var r3 = h("div", { class: "dz-row" });
    r3.appendChild(seg([{ v: "up", ic: "up", t: "للأمام" }, { v: "down", ic: "down", t: "للخلف" }, { v: "top", ic: "top", t: "للأمام بالكامل" }, { v: "bottom", ic: "bottom", t: "للخلف بالكامل" }], function () { return false; }, reorder));
    b.appendChild(field("ترتيب الطبقة", r3));
    var r4 = h("div", { class: "dz-row" });
    r4.appendChild(seg([{ v: "flipH", l: "⇋ أفقي", t: "قلب أفقي" }, { v: "flipV", l: "⇵ عمودي", t: "قلب عمودي" }], function (v) { return !!el[v]; }, function (v) { setProp(el, v, !el[v]); renderProps(); }));
    b.appendChild(field("القلب", r4));
  }
  function alignGrid() {
    var g = h("div", { class: "dz-seg", style: "flex-wrap:wrap" });
    [["r", "alR", "يمين"], ["ch", "alCH", "توسيط أفقي"], ["l", "alL", "يسار"], ["t", "alT", "أعلى"], ["cv", "alCV", "توسيط عمودي"], ["b", "alB", "أسفل"]].forEach(function (a) {
      g.appendChild(h("button", { type: "button", title: a[2], style: "flex:1 0 30%", onclick: function () { alignSel(a[0]); } }, icon(a[1])));
    });
    return g;
  }
  function propsImage(b, el) {
    var d = dpiOf(el), a = assets[el.asset];
    var lvl = d === Infinity ? "good" : d >= 200 ? "good" : d >= 120 ? "ok" : "bad";
    var txt = d === Infinity ? "صورة متجهة (SVG) — حادة بأي مقاس" : d == null ? "…" : Math.round(d) + " DPI — " + (lvl === "good" ? "ممتازة للطباعة" : lvl === "ok" ? "مقبولة، الأفضل 200+" : "ضعيفة، صغّر الصورة أو بدّلها");
    var q = h("div", { class: "dz-q", "data-level": lvl });
    if (a) { var t = h("img", { class: "dz-preview-thumb", src: a.src, alt: "", style: "object-fit:contain" }); q.appendChild(t); }
    q.appendChild(h("span", null, "دقة الطباعة<small>" + txt + (a && !a.vector ? "<br/>" + a.w + "×" + a.h + " بكسل · " + round(el.w, 1) + "×" + round(el.h, 1) + " مم" : "") + "</small>"));
    b.appendChild(q);
    b.appendChild(h("button", { type: "button", class: "dz-btn", style: "width:100%;justify-content:center;margin-bottom:14px", onclick: function () { replaceImage(el); } }, icon("replace") + "<span>استبدال الصورة</span>"));
    b.appendChild(rangeF("السطوع", el, "bright", 30, 180, 1, function (v) { return Math.round(v) + "%"; }));
    b.appendChild(rangeF("التباين", el, "contrast", 30, 180, 1, function (v) { return Math.round(v) + "%"; }));
    b.appendChild(rangeF("التشبع", el, "sat", 0, 200, 1, function (v) { return Math.round(v) + "%"; }));
    b.appendChild(rangeF("أبيض وأسود", el, "gray", 0, 100, 1, function (v) { return Math.round(v) + "%"; }));
    b.appendChild(rangeF("تدوير الزوايا", el, "radius", 0, 50, 1, function (v) { return v ? Math.round(v) + "%" : "بدون"; }));
    b.appendChild(rangeF("الشفافية", el, "opacity", 0, 1, 0.01, function (v) { return Math.round(v * 100) + "%"; }));
    var r = h("div", { class: "dz-row" });
    r.appendChild(h("button", { type: "button", class: "dz-btn", style: "justify-content:center", onclick: function () { el.bright = el.contrast = el.sat = 100; el.gray = 0; el.radius = 0; commit(); renderProps(); } }, "إعادة ضبط الفلاتر"));
    b.appendChild(r);
  }
  function propsShape(b, el) {
    var line = el.shape === "line", outline = el.shape === "ring" || el.shape === "frame";
    if (!line && !outline) b.appendChild(field("لون التعبئة", colorRow(el.fill, function (c, live) { setProp(el, "fill", c, live); })));
    b.appendChild(field(line || outline ? "اللون" : "لون الحدود", colorRow(el.stroke || "#111318", function (c, live) { el.stroke = c; if (!line && !outline && !el.strokeW) el.strokeW = Math.max(0.3, Math.min(el.w, el.h) * 0.03); requestRender(true); if (live) commitSoon(); else { commit(); renderProps(); } })));
    b.appendChild(rangeF(line || outline ? "السماكة" : "سماكة الحدود", el, "strokeW", 0, Math.max(2, Math.min(el.w, el.h) * 0.25), 0.1, function (v) { return v ? round(v, 1) + " مم" : "بدون"; }, function (v) { el.strokeW = v; if (line) el.h = Math.max(v, 0.5); setProp(el, "strokeW", v, true); }));
    if (el.shape === "rounded") b.appendChild(rangeF("استدارة الزوايا", el, "radius", 0, 50, 1, function (v) { return Math.round(v) + "%"; }));
    b.appendChild(rangeF("الشفافية", el, "opacity", 0, 1, 0.01, function (v) { return Math.round(v * 100) + "%"; }));
    b.appendChild(rangeF("الدوران", el, "rot", -180, 180, 1, function (v) { return Math.round(v) + "°"; }));
  }
  function propsMulti(box, list) {
    var b = h("div", { class: "dz-pbody" }); box.appendChild(b);
    b.appendChild(field("محاذاة العناصر مع بعض", alignGrid()));
    var d = h("div", { class: "dz-seg" });
    d.appendChild(h("button", { type: "button", title: "توزيع أفقي متساوٍ", onclick: function () { distribute("h"); } }, icon("disH")));
    d.appendChild(h("button", { type: "button", title: "توزيع عمودي متساوٍ", onclick: function () { distribute("v"); } }, icon("disV")));
    b.appendChild(field("توزيع متساوٍ (3 عناصر أو أكثر)", d));
    var r = h("div", { class: "dz-row" });
    r.appendChild(h("button", { type: "button", class: "dz-btn", style: "justify-content:center", onclick: duplicate }, icon("copy") + "<span>تكرار</span>"));
    r.appendChild(h("button", { type: "button", class: "dz-btn dz-btn-danger", style: "justify-content:center", onclick: removeSel }, icon("trash") + "<span>حذف</span>"));
    b.appendChild(r);
    b.appendChild(h("p", { class: "dz-hint" }, "Shift + كليك لإضافة أو إزالة عنصر من التحديد. اسحب في مكان فاضي لتحديد عدة عناصر."));
  }
  function propsProduct(box) {
    var p = P(), face = F();
    var head = h("div", { class: "dz-props-head" }); head.appendChild(h("h3", null, "المنتج والطباعة")); box.appendChild(head);
    var b = h("div", { class: "dz-pbody" }); box.appendChild(b);
    var card = h("div", { class: "dz-card", style: "display:flex;gap:12px;align-items:center" });
    var th = productThumb(D.productId, 112); th.style.cssText = "width:56px;height:56px;border-radius:12px;background:var(--dz-surface)";
    card.appendChild(th);
    card.appendChild(h("div", null, "<b>" + esc(p.name) + "</b><div class='dz-hint' style='margin:0'>" + esc(p.sub) + "<br/>الوجه «" + esc(face.name) + "»: " + face.w + "×" + face.h + " مم</div>"));
    b.appendChild(card);
    b.appendChild(field(p.inkMode ? "لون الحبر" : "لون المنتج", (function () {
      var sw = h("div", { class: "dz-swatches" });
      p.colors.forEach(function (c) { sw.appendChild(h("button", { type: "button", class: "dz-sw" + (D.color === c ? " on" : ""), style: "background:" + c, title: c, onclick: function () { D.color = c; commit({ rebuild: true }); } })); });
      return sw;
    })()));
    b.appendChild(h("button", { type: "button", class: "dz-btn", style: "width:100%;justify-content:center;margin-bottom:14px", onclick: function () { openPanel("products"); } }, icon("product") + "<span>تغيير المنتج</span>"));
    var g = h("div", { class: "dz-card" }); g.appendChild(h("h4", null, "أدلة الطباعة"));
    g.appendChild(toggleRow("منطقة الطباعة", "الحد اللي ينطبع فيه التصميم", UI.guides.print, function (v) { UI.guides.print = v; requestRender(); }, '<i class="dz-legend" style="color:#5b4cf0"></i>'));
    if (p.safe) g.appendChild(toggleRow("المنطقة الآمنة", "خلي النصوص المهمة داخلها (" + p.safe + " مم من الحافة)", UI.guides.safe, function (v) { UI.guides.safe = v; requestRender(); }, '<i class="dz-legend" style="color:#16a34a"></i>'));
    if (p.bleed) g.appendChild(toggleRow("الامتداد (Bleed)", "الخلفيات تمتد " + p.bleed + " مم خارج حد القص", UI.guides.bleed, function (v) { UI.guides.bleed = v; requestRender(); }, '<i class="dz-legend" style="color:#dc2626"></i>'));
    g.appendChild(toggleRow("الشبكة", null, UI.guides.grid, function (v) { UI.guides.grid = v; requestRender(); }));
    g.appendChild(toggleRow("الالتصاق بالأدلة", "يساعدك تحط العناصر في المنتصف", UI.guides.snap, function (v) { UI.guides.snap = v; }));
    b.appendChild(g);
    var q = qualityReport();
    var qc = h("div", { class: "dz-card" }); qc.appendChild(h("h4", null, "فحص الجودة"));
    if (!q.any) qc.appendChild(h("p", { class: "dz-hint", style: "margin:0" }, "أضف عناصر للتصميم وراح نفحص دقة الصور وحدود الطباعة تلقائياً."));
    else if (!q.issues.length) qc.appendChild(h("div", { class: "dz-q", "data-level": "good" }, "<span>كل شي تمام<small>كل العناصر داخل منطقة الطباعة" + (q.minDpi ? " وأقل دقة صورة " + Math.round(q.minDpi) + " DPI" : "") + ".</small></span>"));
    else q.issues.slice(0, 6).forEach(function (is) { qc.appendChild(h("button", { type: "button", class: "dz-q", "data-level": is.level, style: "width:100%;border:0;text-align:right", onclick: function () { setFace(is.face.id); setSel([is.el.id]); } }, "<span>" + esc(is.msg) + "<small>" + (p.faces.length > 1 ? "الوجه: " + esc(is.face.name) + " · " : "") + "اضغط للتحديد</small></span>")); });
    b.appendChild(qc);
  }
  // تحديث قيم الحقول بدون إعادة بناء اللوحة (أثناء السحب)
  function syncProps() {
    var el = one(); if (!el) return;
    $$("#dzProps [data-k]").forEach(function (inp) {
      if (document.activeElement === inp) return;
      var k = inp.dataset.k, v;
      if (k === "x") v = el.x - el.w / 2; else if (k === "y") v = el.y - el.h / 2; else v = el[k];
      if (v == null) return;
      if (inp.tagName === "TEXTAREA") { if (inp.value !== v) inp.value = v; return; }
      inp.value = inp.type === "range" ? v : round(v, 1);
      var out = inp.closest(".dz-field") && inp.closest(".dz-field").querySelector("output");
      if (out && inp.type === "range" && k === "rot") out.textContent = Math.round(v) + "°";
    });
  }

  // ── شريط الأدوات العائم فوق العنصر ──
  function positionCtx() {
    var bar = $("#dzCtx"); if (!bar) return;
    var list = selEls();
    if (!list.length || (drag && drag.mode !== "marquee" && drag.moved !== false) || UI.threeD) { bar.hidden = true; return; }
    var bb = bbox(list), top = f2s(bb.cx, bb.y0), el = one();
    var y = top.y - (el && !el.locked ? 46 : 14);
    if (y < 64) { var bot = f2s(bb.cx, bb.y1); y = bot.y + 60; bar.style.transform = "translate(-50%,0)"; } else bar.style.transform = "";
    bar.style.left = clamp(top.x, 180, cssW - 180) + "px"; bar.style.top = y + "px";
    var sig = UI.sel.join(",") + "|" + list.map(function (e) { return e.locked ? 1 : 0; }).join("");
    if (bar.dataset.sig !== sig) { bar.dataset.sig = sig; buildCtx(bar, list); }
    bar.hidden = false;
  }
  function buildCtx(bar, list) {
    bar.innerHTML = "";
    var locked = list.every(function (e) { return e.locked; });
    function b(ic, label, fn, cls) { bar.appendChild(h("button", { type: "button", class: cls || "", title: label, onclick: fn }, icon(ic) + "<span>" + label + "</span>")); }
    function sep() { bar.appendChild(h("span", { class: "dz-ctx-sep" })); }
    b(locked ? "lock" : "unlock", locked ? "مقفول" : "قفل", function () { var v = !locked; list.forEach(function (e) { e.locked = v; }); bar.dataset.sig = ""; commit({ rebuild: true }); }, locked ? "on" : "");
    if (!locked) {
      sep();
      var am = menuBtn("align", "محاذاة", [["محاذاة لليمين", function () { alignSel("r"); }], ["توسيط أفقي", function () { alignSel("ch"); }], ["محاذاة لليسار", function () { alignSel("l"); }], ["محاذاة للأعلى", function () { alignSel("t"); }], ["توسيط عمودي", function () { alignSel("cv"); }], ["محاذاة للأسفل", function () { alignSel("b"); }]].concat(list.length > 2 ? [["توزيع أفقي متساوٍ", function () { distribute("h"); }], ["توزيع عمودي متساوٍ", function () { distribute("v"); }]] : []));
      bar.appendChild(am);
      bar.appendChild(menuBtn("order", "ترتيب", [["للأمام خطوة", function () { reorder("up"); }], ["للخلف خطوة", function () { reorder("down"); }], ["للأمام بالكامل", function () { reorder("top"); }], ["للخلف بالكامل", function () { reorder("bottom"); }]]));
      bar.appendChild(menuBtn("flip", "قلب", [["قلب أفقي", function () { list.forEach(function (e) { e.flipH = !e.flipH; }); commit(); }], ["قلب عمودي", function () { list.forEach(function (e) { e.flipV = !e.flipV; }); commit(); }]]));
      sep();
      b("copy", "تكرار", duplicate);
      b("trash", "حذف", removeSel, "dz-danger");
    }
  }
  function menuBtn(ic, label, items) {
    var w = h("div", { class: "dz-menu-wrap" });
    var m = h("div", { class: "dz-menu", role: "menu" });
    items.forEach(function (it) { m.appendChild(h("button", { type: "button", onclick: function () { m.classList.remove("open"); it[1](); } }, it[0])); });
    w.appendChild(h("button", { type: "button", title: label, onclick: function (e) { e.stopPropagation(); var o = m.classList.contains("open"); closeMenus(); m.classList.toggle("open", !o); } }, icon(ic) + "<span>" + label + "</span>"));
    w.appendChild(m); return w;
  }
  function closeMenus() { $$(".dz .dz-menu.open").forEach(function (m) { m.classList.remove("open"); }); }

  // ── أوجه المنتج + المصغرات ──
  function renderFaceTabs() {
    var t = $("#dzFaceTabs"); if (!t) return;
    var faces = P().faces; t.innerHTML = "";
    t.hidden = faces.length < 2;
    faces.forEach(function (f) { t.appendChild(h("button", { type: "button", class: "dz-pbtn dz-face" + (f.id === D.faceId ? " on" : ""), onclick: function () { setFace(f.id); } }, icon(f.id === "back" ? "order" : "copy") + "<span>" + (f.id === "back" ? "خلف" : "أمام") + "</span>")); });
    var cp = $("#dzCopyFace"); if (cp) cp.hidden = faces.length < 2;
  }
  function renderThumbs() {
    var t = $("#dzThumbs"); if (!t || !UI.open) return;
    t.innerHTML = "";
    P().faces.forEach(function (f) {
      var b = h("button", { type: "button", class: "dz-thumb" + (f.id === D.faceId ? " on" : ""), title: f.name, onclick: function () { setFace(f.id); } });
      b.appendChild(mockup(f.id, 120, { square: true, pad: 0.04 })); b.appendChild(h("span", null, f.name)); t.appendChild(b);
    });
  }

  // ════════════════════════════════════════════════════════════
  // §13 — الحفظ والتصدير والسلة
  // ════════════════════════════════════════════════════════════
  function download(href, name) { var a = h("a", { href: href, download: name }); document.body.appendChild(a); a.click(); a.remove(); }
  // أسماء الملفات بالإنجليزي فقط (بعض المتصفحات ترفض الأسماء العربية في التنزيل)
  function slug() { var n = (D.name || "").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30); return D.productId + (n ? "_" + n : "") + "_" + new Date().toISOString().slice(0, 10); }
  // ملف الطباعة: 300 DPI + الامتداد، بدون المنتج والأدلة
  function printCanvas(faceId, dpi) {
    var p = P(), face = p.faces.filter(function (f) { return f.id === faceId; })[0], b = p.bleed, k = (dpi || 300) / 25.4;
    var c = document.createElement("canvas");
    c.width = Math.round((face.w + b * 2) * k); c.height = Math.round((face.h + b * 2) * k);
    var x = c.getContext("2d"); x.translate(b * k, b * k);
    drawFaceDesign(x, faceId, k, { bleed: true });
    return c;
  }
  function exportPrint() {
    var q = qualityReport();
    if (!q.any) { toast("التصميم فارغ", "error"); return; }
    var go = function () {
      var n = 0;
      P().faces.forEach(function (f) {
        if (!FD(f.id).els.length && !FD(f.id).bg) return;
        var c = printCanvas(f.id, 300);
        c.toBlob(function (blob) { var u = URL.createObjectURL(blob); download(u, "A3M_" + slug() + "_" + f.id + "_300dpi.png"); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); }, "image/png");
        n++;
      });
      toast("✅ تم تصدير " + n + " ملف طباعة (300 DPI)", "ok");
    };
    if (q.level === "bad") confirmDlg("التصميم فيه مشاكل طباعة", q.issues.filter(function (i) { return i.level === "bad"; }).map(function (i) { return "• " + i.msg; }).slice(0, 4).join("<br/>") + "<br/><br/>تبي تصدّر الملف كذا؟", "صدّر رغم ذلك", go);
    else go();
  }
  function exportMockup() {
    var c = mockup(D.faceId, 1600, { bg: true, pad: 0.08 });
    download(c.toDataURL("image/png"), "A3M_" + slug() + "_mockup.png");
  }
  function exportJson() {
    var blob = new Blob([JSON.stringify(packDesign())], { type: "application/json" }), u = URL.createObjectURL(blob);
    download(u, "A3M_" + slug() + ".a3m.json"); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  function importJson(file) {
    var r = new FileReader();
    r.onload = function () {
      try {
        var pack = JSON.parse(r.result); if (!pack || !pack.state || !pack.state.faces) throw 0;
        unpackDesign(pack); D.designId = null; UI.sel = []; resetHistory(); afterChange({ rebuild: true }); renderAll(); toast("تم فتح التصميم", "ok");
      } catch (e) { toast("الملف غير صالح", "error"); }
    };
    r.readAsText(file);
  }
  function saveDesign() {
    if (!D.designId) D.designId = uid("d");
    var pack = packDesign(); pack.name = D.name; pack.thumb = mockup(P().faces[0].id, 240, { square: true, bg: true }).toDataURL("image/jpeg", 0.8);
    setSaveState("saving");
    return Promise.all([kvSet("design:" + D.designId, pack), kvSet("draft", packDesign())]).then(function () {
      UI.savedAt = Date.now(); setSaveState("saved"); toast("✅ تم حفظ التصميم «" + D.name + "»", "ok");
      if (UI.panel === "templates") renderLib();
    }).catch(function () { setSaveState("error"); toast("تعذّر الحفظ على هذا الجهاز", "error"); });
  }
  function listSavedDesigns() {
    return kvKeys().then(function (keys) {
      keys = (keys || []).filter(function (k) { return String(k).indexOf("design:") === 0; });
      return Promise.all(keys.map(function (k) { return kvGet(k).then(function (v) { return { key: k, name: v && v.name || "تصميم", thumb: v && v.thumb, savedAt: v && v.savedAt || 0 }; }); }));
    }).then(function (l) { return l.sort(function (a, b) { return b.savedAt - a.savedAt; }); });
  }
  function openSavedDesign(key) {
    var go = function () {
      kvGet(key).then(function (pack) {
        if (!pack) return;
        unpackDesign(pack); D.designId = key.slice(7); UI.sel = []; resetHistory(); renderAll(); afterChange({ rebuild: true }); toast("تم فتح «" + D.name + "»", "ok");
      });
    };
    if (hasContent()) confirmDlg("فتح تصميم محفوظ؟", "التصميم الحالي راح يتبدّل. إذا تبيه احفظه أول.", "افتح", go); else go();
  }
  function hasContent() { return Object.keys(D.faces).some(function (f) { return D.faces[f].els.length; }); }

  // ── ملفات الطلب: ملف طباعة لكل وجه + مشروع التصميم ──
  // تنحفظ على الجهاز (IndexedDB) وصفحة الدفع ترفعها مع الطلب داخل Firestore
  // (pages/checkout.html → _readDesignFiles). المفاتيح:
  //   print:<itemId>:<face> = { blob, dpi }    src:<itemId> = مشروع التصميم
  // حد الملف 5MB (الملفات داخل Firestore): لو ملف 300 DPI أكبر نصغّره لـ 200 ثم 150 ثم 100.
  var ORDER_FILE_MAX = 5 * 1024 * 1024;
  function canvasBlob(c) { return new Promise(function (res) { try { c.toBlob(function (b) { res(b); }, "image/png"); } catch (e) { res(null); } }); }
  function scaledCanvas(src, k) {
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(src.width * k)); c.height = Math.max(1, Math.round(src.height * k));
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  function printBlob(faceId) {
    // نرسم مرة وحدة بأعلى دقة يتحمّلها الجهاز (الجوال أحياناً ما يرسم لوحة كبيرة)،
    // والدقة الأقل تصغير من نفس الرسمة لين يصير الملف ≤ 5MB
    var dpis = [300, 200, 150, 100], big = null, start = 0;
    for (; start < dpis.length; start++) {
      try { big = printCanvas(faceId, dpis[start]); break; } catch (e) { big = null; }
    }
    if (!big) return Promise.resolve(null);
    var list = dpis.slice(start), baseDpi = list[0];
    function next(i) {
      if (i >= list.length) { big.width = big.height = 0; return Promise.resolve(null); }
      var c;
      try { c = list[i] === baseDpi ? big : scaledCanvas(big, list[i] / baseDpi); }
      catch (e) { return next(i + 1); }
      return canvasBlob(c).then(function (b) {
        if (c !== big) c.width = c.height = 0;
        if (b && b.size <= ORDER_FILE_MAX) { big.width = big.height = 0; return { blob: b, dpi: list[i] }; }
        return next(i + 1);
      });
    }
    return next(0);
  }
  // كل وجه فيه تصميم لازم يطلع له ملف طباعة، ومشروع التصميم لازم ينحفظ. لو شي منها فشل
  // نمسح اللي انحفظ ونرجع خطأ، فالتصميم ما يدخل السلة (قبل كان الخطأ ينبلع ويوصل الطلب
  // للمطبعة بدون ملف الطباعة).
  function storeOrderFiles(itemId, pack) {
    var faces = P().faces.filter(function (f) { return FD(f.id).els.length || FD(f.id).bg; });
    if (!faces.length) return Promise.reject(new Error("ما في وجه فيه تصميم للطباعة"));
    // خطأ المتصفح (IndexedDB) يطلع بالإنجليزي، فنبدّله برسالة مفهومة
    var save = function (k, v) {
      return kvSet(k, v).catch(function (e) { console.warn("idb:", e); throw new Error("ما قدرت أحفظ ملفات التصميم على الجهاز (ممكن مساحة المتصفح ممتلئة)"); });
    };
    var jobs = faces.map(function (f) {
      return printBlob(f.id).then(function (r) {
        if (!r || !r.blob || !r.blob.size) throw new Error("ما قدرت أجهّز ملف الطباعة للوجه «" + f.name + "» (الصورة كبيرة جداً أو الجهاز ما قدر يرسمها)");
        return save("print:" + itemId + ":" + f.id, r);
      });
    });
    jobs.push(save("src:" + itemId, pack));
    return Promise.allSettled(jobs).then(function (res) {
      var bad = res.filter(function (x) { return x.status === "rejected"; })[0];
      if (!bad) return true;
      var undo = faces.map(function (f) { return kvDel("print:" + itemId + ":" + f.id).catch(function () {}); });
      undo.push(kvDel("src:" + itemId).catch(function () {}));
      return Promise.all(undo).then(function () { throw bad.reason || new Error("ما قدرت أحفظ ملفات التصميم على الجهاز"); });
    });
  }
  // نمسح ملفات منتجات انشالت من السلة (تاخذ مساحة على الجهاز)
  function pruneOrderFiles() {
    var inCart = {};
    try { (JSON.parse(localStorage.getItem("a3m_cart") || "[]") || []).forEach(function (i) { inCart[String(i.id)] = 1; }); } catch (e) {}
    kvKeys().then(function (keys) {
      (keys || []).forEach(function (k) {
        k = String(k);
        var m = /^(?:print:(.+):[^:]+|src:(.+))$/.exec(k);
        if (m && !inCart[m[1] || m[2]]) kvDel(k).catch(function () {});
      });
    }).catch(function () {});
  }

  var addingToCart = false;   // يمنع ضغطة ثانية وهو يجهّز ملفات الطباعة (تاخذ ثواني)
  function addToCart() {
    if (!hasContent()) { toast("⚠️ التصميم فارغ — أضف نص أو صورة أولاً", "error"); return Promise.resolve(false); }
    if (addingToCart) return Promise.resolve(false);
    var q = qualityReport();
    return new Promise(function (resolve) {
      var go = function () {
        addingToCart = true;
        var finish = function (ok) { addingToCart = false; resolve(ok); };
        var pr = calcPrice(), p = P();
        if (!D.designId) D.designId = uid("d");
        var thumb = mockup(p.faces[0].id, 300, { square: true, bg: true }).toDataURL("image/jpeg", 0.85);
        var item = {
          id: "custom-design-" + Date.now(), name: "تصميم مخصص — " + p.name, emoji: "🎨", price: pr.total, qty: 1,
          imgUrl: thumb, isCustom: true, prodType: D.productId, garmentColor: D.color, designId: D.designId,
          // نفس الأوجه اللي ينحفظ لها ملف طباعة (فيها عناصر أو خلفية)، وصفحة الدفع تتأكد إن لكل وجه ملف
          designName: D.name, faces: p.faces.filter(function (f) { return FD(f.id).els.length || FD(f.id).bg; }).map(function (f) { return f.id; }),
          designedAt: new Date().toISOString()
        };
        // نحفظ نسخة التصميم كاملة على الجهاز حتى نقدر نرجع لها (لو فشلت ما توقف الطلب)
        var pack = packDesign(); pack.name = D.name; pack.thumb = thumb;
        kvSet("design:" + D.designId, pack).catch(function () {});
        toast("⏳ جاري تجهيز ملفات الطباعة…", "", 20000);
        // ملف الطباعة ومشروع التصميم (صفحة الدفع ترفعها مع الطلب). المنتج ما يدخل السلة
        // إلا بعد ما تنحفظ فعلاً، عشان ما يوصل طلب للمطبعة بدون ملفاته.
        storeOrderFiles(item.id, pack).then(function () {
          var KEY = "a3m_cart";
          try { var cart = JSON.parse(localStorage.getItem(KEY) || "[]"); cart.push(item); localStorage.setItem(KEY, JSON.stringify(cart)); }
          catch (e) { pruneOrderFiles(); toast("تعذّر الإضافة للسلة (مساحة المتصفح ممتلئة)", "error"); finish(false); return; }
          if (Array.isArray(window.cart)) window.cart.push(item);
          if (typeof window.updateCart === "function") { try { window.updateCart(); } catch (e) {} }
          toast("🛒 تمت الإضافة للسلة — " + fmtDzd(pr.total), "ok");
          finish(true);
        }, function (e) {
          console.warn("order files:", e);
          toast("⚠️ ما انضاف التصميم للسلة: " + ((e && e.message) || "ما قدرت أجهّز ملفات الطباعة") + ". جرّب مرة ثانية.", "error", 7000);
          finish(false);
        });
      };
      if (q.level === "bad") confirmDlg("في مشاكل بالطباعة", q.issues.filter(function (i) { return i.level === "bad"; }).map(function (i) { return "• " + esc(i.msg); }).slice(0, 4).join("<br/>") + "<br/><br/>تقدر تكمل، بس النتيجة ممكن ما تكون مثل المتوقع.", "أكمل على أي حال", go, function () { resolve(false); });
      else go();
    });
  }
  // كان الكود القديم يستعمل هذي الأسماء
  window.saveToCart = function () { addToCart(); return hasContent(); };
  window.openOrderFromDesign = function () { orderNow(); };
  function orderNow() { addToCart().then(function (ok) { if (ok) setTimeout(function () { window.location.href = "pages/checkout.html"; }, 450); }); }

  // ── المعاينة ──
  function showPreview() {
    var layer = $("#dzLayer"); layer.innerHTML = ""; layer.hidden = false;
    var d = h("div", { class: "dz-dialog wide" });
    var hd = h("div", { style: "display:flex;justify-content:space-between;align-items:center;margin-bottom:12px" }, "<h3 style='margin:0'>معاينة قبل الطلب</h3>");
    hd.appendChild(h("button", { type: "button", class: "dz-ibtn", onclick: closeDialog, title: "إغلاق" }, icon("close")));
    d.appendChild(hd);
    var g = h("div", { class: "dz-preview-grid" });
    var shown = P().faces.filter(function (f) { return FD(f.id).els.length || FD(f.id).bg; });
    (shown.length ? shown : P().faces).forEach(function (f) {
      var fig = h("figure"); fig.appendChild(h("img", { src: mockup(f.id, 900, { pad: 0.08 }).toDataURL("image/png"), alt: f.name }));
      fig.appendChild(h("figcaption", null, esc(P().name) + " — " + esc(f.name))); g.appendChild(fig);
    });
    d.appendChild(g);
    var pr = calcPrice(), q = qualityReport();
    var foot = h("div", { class: "dz-dialog-acts", style: "justify-content:space-between;align-items:center" });
    foot.appendChild(h("div", { class: "dz-q", "data-level": q.level === "empty" ? "ok" : q.level, style: "margin:0" }, "<span>جودة التصميم: " + q.label + "<small>السعر: " + fmtDzd(pr.total) + " (المنتج " + fmtDzd(pr.base) + " + التصميم " + fmtDzd(pr.complexity) + ")</small></span>"));
    var acts = h("div", { style: "display:flex;gap:8px" });
    if (P().has3D) acts.appendChild(h("button", { type: "button", class: "dz-btn", onclick: function () { closeDialog(); set3D(true); } }, "عرض 3D"));
    acts.appendChild(h("button", { type: "button", class: "dz-btn dz-btn-primary", onclick: function () { closeDialog(); orderNow(); } }, "<span>اطلب الآن</span><b>" + fmtDzd(pr.total) + "</b>"));
    foot.appendChild(acts); d.appendChild(foot);
    layer.appendChild(d);
  }
  function confirmDlg(title, msg, okLabel, onOk, onCancel) {
    var layer = $("#dzLayer"); layer.innerHTML = ""; layer.hidden = false;
    var d = h("div", { class: "dz-dialog", role: "alertdialog" }, "<h3>" + esc(title) + "</h3><p>" + msg + "</p>");
    var a = h("div", { class: "dz-dialog-acts" });
    a.appendChild(h("button", { type: "button", class: "dz-btn dz-btn-primary", onclick: function () { closeDialog(); onOk(); } }, "<span>" + esc(okLabel) + "</span>"));
    a.appendChild(h("button", { type: "button", class: "dz-btn", onclick: function () { closeDialog(); if (onCancel) onCancel(); } }, "إلغاء"));
    d.appendChild(a); layer.appendChild(d);
    layer.onclick = function (e) { if (e.target === layer) { closeDialog(); if (onCancel) onCancel(); } };
    setTimeout(function () { var b = d.querySelector(".dz-btn-primary"); if (b) b.focus(); }, 30);
  }
  function qualityDlg() {
    var q = qualityReport();
    var msg = !q.any ? "التصميم فارغ." : !q.issues.length ? "كل العناصر داخل منطقة الطباعة" + (q.minDpi ? " وأقل دقة صورة " + Math.round(q.minDpi) + " DPI (ممتاز من 200 وفوق)." : " والنصوص والأشكال متجهة وتنطبع حادة.") : q.issues.map(function (i) { return "• " + esc(i.msg) + (P().faces.length > 1 ? " (" + esc(i.face.name) + ")" : ""); }).join("<br/>");
    var layer = $("#dzLayer"); layer.innerHTML = ""; layer.hidden = false;
    var d = h("div", { class: "dz-dialog" }, "<h3>جودة التصميم: " + q.label + "</h3><p>" + msg + "</p><p class='dz-hint'>نفحص دقة كل صورة بالنسبة لمقاس طباعتها، وإذا في عنصر يطلع عن منطقة الطباعة. الألوان على الشاشة تقريبية وممكن تختلف شوي عن الطباعة.</p>");
    var a = h("div", { class: "dz-dialog-acts" }); a.appendChild(h("button", { type: "button", class: "dz-btn dz-btn-primary", onclick: closeDialog }, "<span>تمام</span>")); d.appendChild(a);
    layer.appendChild(d); layer.onclick = function (e) { if (e.target === layer) closeDialog(); };
  }
  function closeDialog() { var l = $("#dzLayer"); l.hidden = true; l.innerHTML = ""; }
  var toastT;
  function toast(msg, kind, ms) {
    var t = $("#dzToast"); if (!t) return;
    t.textContent = msg; t.dataset.kind = kind || ""; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, ms || 2400);
  }

  // ════════════════════════════════════════════════════════════
  // §14 — المعاينة 3D (تتحمّل عند الحاجة)
  // ════════════════════════════════════════════════════════════
  var THREE_SRC = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";
  // بصمة الملف (SRI): لو تغيّر الملف على الـ CDN المتصفح يرفضه بدل ما يشغّل كود غريب
  var THREE_SRI = "sha384-CI3ELBVUz9XQO+97x6nwMDPosPR5XvsxW2ua7N1Xeygeh1IxtgqtCkGfQY9WWdHu";
  var loading3D = null;
  function loadScript(src, sri) { return new Promise(function (res, rej) { var s = document.createElement("script"); if (sri) { s.integrity = sri; s.crossOrigin = "anonymous"; } s.src = src; s.onload = res; s.onerror = function () { rej(new Error(src)); }; document.body.appendChild(s); }); }
  function load3D() {
    if (window.A3M3D) return Promise.resolve();
    if (!loading3D) {
      var base = (document.currentScript && document.currentScript.src) || "";
      loading3D = (window.THREE ? Promise.resolve() : loadScript(THREE_SRC, THREE_SRI)).then(function () { return loadScript(DZ_BASE + "designer-3d.js"); });
      loading3D.catch(function () { loading3D = null; });
    }
    return loading3D;
  }
  var DZ_BASE = (function () { var s = document.currentScript && document.currentScript.src; return s ? s.replace(/[^/]*$/, "") : "./scripts/designer/"; })();
  function wrapCanvas() {
    // الكوب: نلف الوجهين حول الأسطوانة (الأمام مقابل الكاميرا، الخلف من الجهة الثانية)
    var circ = 2 * Math.PI * 41, H = 95, W = 2048, k = W / circ, c = document.createElement("canvas");
    c.width = W; c.height = Math.round(H * k);
    var x = c.getContext("2d");
    P().faces.forEach(function (f) {
      var u = f.id === "front" ? 0.5 : 0.0, cxp = u * W, top = (H - f.h) / 2 * k;
      [cxp, cxp + W].forEach(function (px) {
        x.save(); x.translate(px - f.w * k / 2, top); drawFaceDesign(x, f.id, k, {}); x.restore();
      });
    });
    return c;
  }
  var push3D = debounce(function () { if (UI.threeD && window.A3M3D) window.A3M3D.update(wrapCanvas(), D.color); }, 120);
  function update3DAvailability() {
    var sw = $("#dz3dSwitch"), ok = !!P().has3D;
    if (!sw) return;
    // نخفي أزرار 3D للمنتجات اللي ما لها موديل (كل زر ظاهر لازم يشتغل)
    sw.hidden = !ok;
    $("#dzSpinBtn").hidden = !ok;
  }
  function set3D(on, spin) {
    var t = $("#dz3dToggle");
    if (on && !P().has3D) { t.checked = false; toast("المعاينة 3D متوفرة للكوب حالياً، باقي المنتجات قريباً"); return; }
    UI.threeD = on; t.checked = on;
    var box = $("#dz3d"), ld = $("#dz3dLoading");
    $("#dzCtx").hidden = true;
    if (!on) {
      box.hidden = true; if (window.A3M3D) window.A3M3D.unmount();
      UI.spinning = false; $("#dzSpinBtn").classList.remove("on"); requestRender(); return;
    }
    ld.hidden = false; requestRender();
    load3D().then(function () {
      if (!UI.threeD) return;
      ld.hidden = true; box.hidden = false;
      window.A3M3D.mount(box, { theme: UI.theme });
      window.A3M3D.update(wrapCanvas(), D.color);
      window.A3M3D.face(D.faceId);
      window.A3M3D.spin(!!spin || UI.spinning);
      UI.spinning = !!spin || UI.spinning; $("#dzSpinBtn").classList.toggle("on", UI.spinning);
    }).catch(function () {
      ld.hidden = true; UI.threeD = false; t.checked = false;
      toast("تعذّر تحميل المعاينة 3D — تأكد من الإنترنت وحاول مرة ثانية", "error", 3500);
    });
  }

  // ════════════════════════════════════════════════════════════
  // §15 — ربط الأزرار والفتح والإغلاق
  // ════════════════════════════════════════════════════════════
  function act(a) {
    switch (a) {
      case "close": closeDesigner(); break;
      case "undo": undo(); break;
      case "redo": redo(); break;
      case "preview": showPreview(); break;
      case "save": saveDesign(); break;
      case "export-menu": var m = $("#dzExportMenu"), o = m.classList.contains("open"); closeMenus(); m.classList.toggle("open", !o); break;
      case "export-print": closeMenus(); exportPrint(); break;
      case "export-mockup": closeMenus(); exportMockup(); break;
      case "export-json": closeMenus(); exportJson(); break;
      case "import-json": closeMenus(); $("#dzFileJson").click(); break;
      case "cart": addToCart(); break;
      case "order": orderNow(); break;
      case "theme": setTheme(UI.theme === "dark" ? "light" : "dark"); break;
      case "lib-close": openPanel(UI.panel, true); break;
      case "zoom-in": setZoom(UI.zoom * 1.2); break;
      case "zoom-out": setZoom(UI.zoom / 1.2); break;
      case "zoom-fit": setZoom(1); break;
      case "spin":
        if (!P().has3D) { toast("التدوير 360° متوفر للكوب حالياً"); break; }
        if (!UI.threeD) { UI.spinning = true; set3D(true, true); }
        else { UI.spinning = !UI.spinning; window.A3M3D && window.A3M3D.spin(UI.spinning); $("#dzSpinBtn").classList.toggle("on", UI.spinning); }
        break;
      case "fullscreen": $("#designerModal").classList.toggle("stage-full"); setTimeout(resize, 60); break;
      case "clear-face": clearFace(); break;
      case "copy-face": copyFace(); break;
      case "forward": reorder("up"); break;
      case "backward": reorder("down"); break;
      case "quality": qualityDlg(); break;
    }
  }
  function setTheme(t) {
    UI.theme = t; $("#designerModal").dataset.theme = t;
    try { localStorage.setItem("a3m_dz_theme", t); } catch (e) {}
    if (window.A3M3D && UI.threeD) window.A3M3D.theme(t);
  }
  var bound = false;
  function bindOnce() {
    if (bound) return; bound = true;
    stageEl = $("#dzStage"); cv = $("#dzCanvas"); cx = cv.getContext("2d");
    $("#designerModal").addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]"); if (b && $("#designerModal").contains(b)) { e.stopPropagation(); act(b.dataset.act); return; }
      if (!e.target.closest(".dz-menu-wrap")) closeMenus();
    });
    cv.addEventListener("pointerdown", onDown);
    cv.addEventListener("pointermove", onMove);
    cv.addEventListener("pointerup", onUp);
    cv.addEventListener("pointercancel", onUp);
    cv.addEventListener("pointerleave", function () { if (!drag && hoverId) { hoverId = null; requestRender(); } });
    cv.addEventListener("wheel", onWheel, { passive: false });
    cv.addEventListener("dragover", function (e) { e.preventDefault(); });
    cv.addEventListener("drop", function (e) { e.preventDefault(); if (e.dataTransfer.files.length) importFiles(e.dataTransfer.files); });
    document.addEventListener("keydown", onKey);
    document.addEventListener("keyup", onKey);
    document.addEventListener("paste", function (e) {
      if (!UI.open || isTyping(e.target)) return;
      var files = Array.prototype.slice.call(e.clipboardData && e.clipboardData.files || []);
      if (files.length) { e.preventDefault(); importFiles(files); }
    });
    window.addEventListener("resize", debounce(resize, 80));
    if (window.ResizeObserver) new ResizeObserver(debounce(resize, 30)).observe(stageEl);
    $("#dzFileImg").addEventListener("change", function () { var f = this.files; if (f && f.length) importFiles(f, pendingReplace); pendingReplace = null; this.value = ""; });
    $("#dzFileJson").addEventListener("change", function () { if (this.files[0]) importJson(this.files[0]); this.value = ""; });
    $("#dz3dToggle").addEventListener("change", function () { set3D(this.checked); });
    var nm = $("#dzName");
    nm.addEventListener("input", function () { D.name = nm.value.trim() || "مشروعي الجديد"; commitSoon(); });
    window.addEventListener("beforeunload", function () { if (UI.open && UI.saveState === "dirty") { try { autosave(); } catch (e) {} } });
  }
  function renderAll() {
    $("#dzName").value = D.name;
    renderRail(); renderLib(); renderProps(); renderFaceTabs(); update3DAvailability(); updateZoomLabel(); refreshMeta(); renderThumbs(); resize();
  }

  function openDesigner(mode, catId, subId) {
    var dm = $("#designerModal"); if (!dm) return;
    bindOnce(); linkFonts();
    // نوع المنتج: من الوسيط، أو من الكود القديم (window._A3MCanvas.canvasProdType)
    var want = catId || (window._A3MCanvas && window._A3MCanvas.canvasProdType) || null;
    if (window._A3MCanvas) window._A3MCanvas.canvasProdType = null;
    var prod = want ? CAT_MAP[want] || (PRODUCTS[want] ? want : null) : null;
    var sub = subId && PAPER_SIZES[subId] ? subId : null;
    try { var th = localStorage.getItem("a3m_dz_theme"); if (th) UI.theme = th; } catch (e) {}
    setTheme(UI.theme);
    UI.open = true; dm.classList.add("open"); dm.setAttribute("aria-hidden", "false");
    document.body.classList.add("designer-open");
    pruneOrderFiles();
    var startFresh = function () {
      D.faces = {}; D.designId = null; D.name = "مشروعي الجديد"; D.faceId = "front";
      setProduct(prod || "mug", sub);
      resetHistory(); setSaveState("idle");
    };
    var after = function () {
      UI.panel = mode === "template" ? "templates" : mode === "scratch" ? "text" : UI.panel;
      UI.libOpen = window.innerWidth > 860 || mode === "template";
      $(".dz-body").classList.toggle("lib-closed", !UI.libOpen);
      $(".dz-body").classList.toggle("props-closed", window.innerWidth <= 860);
      UI.sel = []; UI.zoom = 1; UI.panX = UI.panY = 0;
      renderAll();
      setTimeout(resize, 30);
      try { window.dispatchEvent(new Event("a3m-designer-opened")); } catch (e) {}
    };
    kvGet("draft").then(function (pack) {
      // نرجّع آخر مسودة إذا نفس المنتج (أو ما اختار منتج)، غير كذا نبدأ تصميم جديد
      if (pack && pack.state && (!prod || pack.state.productId === prod) && Object.keys(pack.state.faces || {}).some(function (f) { return (pack.state.faces[f].els || []).length; })) {
        unpackDesign(pack); setProduct(D.productId, sub || D.sub); resetHistory(); UI.savedAt = pack.savedAt || Date.now(); setSaveState("saved");
        setTimeout(function () { toast("رجّعنا آخر تصميم اشتغلت عليه"); }, 400);
      } else startFresh();
      after();
    }).catch(function () { startFresh(); after(); });
  }
  function closeDesigner() {
    var dm = $("#designerModal"); if (!dm) return;
    if (UI.threeD) set3D(false);
    closeDialog(); closeMenus();
    if (UI.saveState === "dirty") autosave();
    UI.open = false; dm.classList.remove("open", "stage-full"); dm.setAttribute("aria-hidden", "true");
    document.body.classList.remove("designer-open");
    if (typeof window._a3mShowPage === "function") window._a3mShowPage();
  }

  // ════════════════════════════════════════════════════════════
  // §bot — جسر A3M Bot: البوت يقرأ التصميم وينفّذ أوامر الزبون
  //   A3MDesigner.bot.describe()      → ملخص التصميم الحالي (للبوت وللذكاء الاصطناعي)
  //   A3MDesigner.bot.run([actions])  → ينفّذ أوامر، ويرجّع { done, errors, ask }
  // كل التعديلات تنحفظ بخطوة وحدة في التاريخ، فزر «تراجع» يرجّعها كلها.
  // ════════════════════════════════════════════════════════════
  var BOT_TYPE_NAMES = { text: "النص", shape: "الشكل", image: "الصورة", sticker: "الملصق" };
  function botKind(e) { return e.type === "text" && e.font === "emoji" ? "sticker" : e.type; }
  function botLabel(e) {
    var k = botKind(e);
    if (k === "text") return "النص «" + String(e.text || "").replace(/\n/g, " ").slice(0, 24) + "»";
    if (k === "sticker") return "الملصق " + e.text;
    if (k === "shape") { var sh = SHAPES.filter(function (x) { return x.id === e.shape; })[0]; return "الشكل «" + (sh ? sh.name : e.shape) + "»"; }
    return e.name || "الصورة";
  }
  function botNorm(t) { return String(t || "").toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[ً-ْ]/g, "").trim(); }
  function botDescribe() {
    var p = P(), f = F();
    var list = els().map(function (e, i) {
      var o = { n: i + 1, id: e.id, kind: botKind(e), label: botLabel(e), selected: UI.sel.indexOf(e.id) > -1 };
      if (e.type === "text") { o.text = e.text; o.color = e.color; o.font = e.font; }
      if (e.type === "shape") { o.shape = e.shape; o.color = e.fill || e.stroke; }
      if (e.locked) o.locked = true;
      return o;
    });
    return {
      open: !!UI.open, product: D.productId, productName: p.name, productColor: D.color, productColors: p.colors.slice(),
      face: D.faceId, faceName: f.name, faces: p.faces.map(function (x) { return x.id; }),
      background: FD().bg, elements: list,
      products: Object.keys(PRODUCTS), fonts: FONTS.map(function (x) { return x.id; }), shapes: SHAPES.map(function (x) { return x.id; }),
      templates: TEMPLATES.map(function (t) { return { id: t.id, name: t.name, topics: t.topics || [] }; })
    };
  }
  // يحدد العناصر المقصودة. target: { id | ids | ref: selected|all|last|first | kind | shape | match | index }
  function botResolve(target, wantKinds) {
    target = target || {};
    var all = els().slice();
    if (target.id) { var e1 = byId(target.id); return e1 ? { list: [e1] } : { error: "العنصر هذا ما عاد موجود" }; }
    if (target.ids) return { list: target.ids.map(byId).filter(Boolean) };
    var pool = all;
    if (target.kind) pool = pool.filter(function (e) { return botKind(e) === target.kind; });
    else if (wantKinds) pool = pool.filter(function (e) { return wantKinds.indexOf(botKind(e)) > -1; });
    if (target.shape) pool = pool.filter(function (e) { return e.type === "shape" && e.shape === target.shape; });
    if (target.match) {
      var q = botNorm(target.match);
      pool = pool.filter(function (e) { return e.type === "text" && botNorm(e.text).indexOf(q) > -1; });
      if (!pool.length) return { error: "ما لقيت نص فيه «" + target.match + "»" };
    }
    if (target.color) pool = pool.filter(function (e) { return (e.color || e.fill || "").toLowerCase() === String(target.color).toLowerCase(); });
    if (target.ref === "all") return pool.length ? { list: pool } : { error: "ما في عناصر من هذا النوع" };
    if (target.ref === "last") return pool.length ? { list: [pool[pool.length - 1]] } : { error: "ما في عناصر" };
    if (target.ref === "first") return pool.length ? { list: [pool[0]] } : { error: "ما في عناصر" };
    if (target.index) { var e2 = pool[target.index - 1]; return e2 ? { list: [e2] } : { error: "ما في عنصر رقم " + target.index }; }
    if (target.ref === "selected" || !(target.shape || target.match || target.color)) {
      var sel = selEls().filter(function (e) { return pool.indexOf(e) > -1; });
      if (sel.length) return { list: sel };
      if (target.ref === "selected") return { error: "ما في عنصر محدد. حدد العنصر بالضغط عليه أو قل لي اسمه" };
    }
    if (!pool.length) return { error: all.length ? "ما لقيت " + (BOT_TYPE_NAMES[target.kind] || "العنصر") + " في التصميم" : "التصميم فاضي، ما في عناصر" };
    if (pool.length === 1) return { list: pool };
    return { ask: { msg: "عندك أكثر من عنصر. أي واحد تقصد؟", options: pool.slice(0, 6).map(function (e) { return { label: botLabel(e), id: e.id, color: e.type === "shape" ? (e.fill || e.stroke) : (botKind(e) === "text" ? e.color : null) }; }) } };
  }
  function hexRgb(h) { h = String(h).replace("#", ""); if (h.length === 3) h = h.split("").map(function (c) { return c + c; }).join(""); var n = parseInt(h, 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function nearestColor(hex, list) {
    var a = hexRgb(hex), best = list[0], bd = 1e9;
    list.forEach(function (c) { var b = hexRgb(c), d = Math.pow(a[0] - b[0], 2) + Math.pow(a[1] - b[1], 2) + Math.pow(a[2] - b[2], 2); if (d < bd) { bd = d; best = c; } });
    return best;
  }
  var HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
  function botRun(actions) {
    var out = { done: [], errors: [], ask: null, changed: false };
    if (!UI.open) { out.errors.push("المصمم مو مفتوح"); return out; }
    (Array.isArray(actions) ? actions : [actions]).slice(0, 12).forEach(function (a) {
      if (!a || out.ask) return;
      var r, f = F(), m = Math.min(f.w, f.h);
      var need = function (kinds) {
        r = botResolve(a.target, kinds);
        if (r.ask) { out.ask = Object.assign({ action: a }, r.ask); return null; }
        if (r.error) { out.errors.push(r.error); return null; }
        // نحدد العنصر اللي اشتغلنا عليه، عشان الأمر الجاي («كبّره»، «خليه أحمر») يروح له
        if (a.op !== "delete") UI.sel = r.list.map(function (e) { return e.id; });
        return r.list;
      };
      switch (a.op) {
        case "delete": {
          var l = need(); if (!l) break;
          var unl = l.filter(function (e) { return !e.locked; });
          if (!unl.length) { out.errors.push("العنصر مقفول — افتح القفل أولاً"); break; }
          var ids = unl.map(function (e) { return e.id; });
          FD().els = els().filter(function (e) { return ids.indexOf(e.id) < 0; });
          UI.sel = UI.sel.filter(function (id) { return ids.indexOf(id) < 0; });
          out.done.push("حذفت " + (unl.length === 1 ? botLabel(unl[0]) : unl.length + " عناصر")); out.changed = true; break;
        }
        case "color": {
          if (!HEX_RE.test(a.color || "")) { out.errors.push("ما عرفت اللون"); break; }
          var lc = need(["text", "shape"]); if (!lc) break;
          lc.forEach(function (e) { if (e.type === "text") e.color = a.color; else if (e.type === "shape") { if (e.fill) e.fill = a.color; else e.stroke = a.color; } });
          out.done.push("غيّرت لون " + (lc.length === 1 ? botLabel(lc[0]) : lc.length + " عناصر")); out.changed = true; break;
        }
        case "text": {
          if (!a.text) { out.errors.push("وش النص الجديد؟"); break; }
          var lt = need(["text"]); if (!lt) break;
          lt.slice(0, 1).forEach(function (e) { e.text = String(a.text).slice(0, 200); fitText(e); });
          out.done.push("غيّرت النص إلى «" + a.text + "»"); out.changed = true; break;
        }
        case "replaceText": {
          var cnt = 0;
          els().forEach(function (e) { if (e.type === "text" && a.from && e.text.indexOf(a.from) > -1) { e.text = e.text.split(a.from).join(a.to || ""); fitText(e); cnt++; } });
          if (cnt) { out.done.push("بدّلت «" + a.from + "» بـ «" + (a.to || "") + "»"); out.changed = true; } else out.errors.push("ما لقيت «" + a.from + "» في النصوص");
          break;
        }
        case "font": {
          var fid = FONTS.filter(function (x) { return botNorm(x.id) === botNorm(a.font); })[0];
          if (!fid) { out.errors.push("الخط «" + a.font + "» مو موجود"); break; }
          var lf = need(["text"]); if (!lf) break;
          lf.forEach(function (e) { e.font = fid.id; ensureFont(e.font, e.bold); fitText(e); });
          out.done.push("غيّرت الخط إلى " + fid.id); out.changed = true; break;
        }
        case "size": {
          var sc = clamp(Number(a.scale) || 1, 0.2, 5);
          var ls = need(); if (!ls) break;
          ls.forEach(function (e) { if (e.type === "text") { e.size *= sc; fitText(e); } else { e.w *= sc; e.h *= sc; } });
          out.done.push((sc >= 1 ? "كبّرت " : "صغّرت ") + (ls.length === 1 ? botLabel(ls[0]) : ls.length + " عناصر")); out.changed = true; break;
        }
        case "move": {
          var lm = need(); if (!lm) break;
          var step = m * 0.12;
          lm.forEach(function (e) {
            switch (a.to) {
              case "center": e.x = f.w / 2; e.y = f.h / 2; break;
              case "hcenter": e.x = f.w / 2; break;
              case "top": e.y = Math.max(e.h / 2 + 2, f.h * 0.18); break;
              case "bottom": e.y = Math.min(f.h - e.h / 2 - 2, f.h * 0.82); break;
              case "left": e.x = Math.max(e.w / 2 + 2, f.w * 0.2); break;
              case "right": e.x = Math.min(f.w - e.w / 2 - 2, f.w * 0.8); break;
              case "up": e.y -= step; break;
              case "down": e.y += step; break;
              case "leftStep": e.x -= step; break;
              case "rightStep": e.x += step; break;
            }
          });
          out.done.push("حرّكت " + (lm.length === 1 ? botLabel(lm[0]) : lm.length + " عناصر")); out.changed = true; break;
        }
        case "rotate": {
          var lr = need(); if (!lr) break;
          lr.forEach(function (e) { e.rot = a.set != null ? Number(a.set) || 0 : ((e.rot || 0) + (Number(a.deg) || 0)) % 360; });
          out.done.push("دوّرت " + (lr.length === 1 ? botLabel(lr[0]) : lr.length + " عناصر")); out.changed = true; break;
        }
        case "style": {
          var lb = need(["text"]); if (!lb) break;
          lb.forEach(function (e) { ["bold", "italic", "underline"].forEach(function (k) { if (a[k] != null) e[k] = !!a[k]; }); ensureFont(e.font, e.bold); fitText(e); });
          out.done.push("عدّلت شكل الخط"); out.changed = true; break;
        }
        case "opacity": {
          var lo = need(); if (!lo) break;
          lo.forEach(function (e) { e.opacity = clamp(Number(a.value), 0.05, 1); });
          out.done.push("غيّرت الشفافية"); out.changed = true; break;
        }
        case "addText": {
          var el = T({ text: String(a.text || "اكتب نصك هنا").slice(0, 200), font: a.font && FONTS.some(function (x) { return x.id === a.font; }) ? a.font : (isAr(a.text) ? "Cairo" : "Montserrat"), size: m * (a.rel || 0.11), x: f.w / 2, y: a.pos === "top" ? f.h * 0.2 : a.pos === "bottom" ? f.h * 0.8 : f.h / 2, color: HEX_RE.test(a.color || "") ? a.color : (lum(D.color) < 0.45 ? "#ffffff" : "#111318"), name: "" });
          addEl(el, { silent: true }); UI.sel = [el.id];
          out.done.push("أضفت النص «" + el.text + "»"); out.changed = true; break;
        }
        case "addShape": {
          if (!SHAPES.some(function (x) { return x.id === a.shape; })) { out.errors.push("الشكل مو متوفر"); break; }
          var sm = m * 0.35;
          var se = S({ shape: a.shape, x: f.w / 2, y: f.h / 2, w: sm, h: a.shape === "line" ? 1 : sm, fill: HEX_RE.test(a.color || "") ? a.color : "#5b4cf0" });
          if (a.shape === "line") { se.stroke = se.fill; se.strokeW = Math.max(0.6, sm * 0.03); se.h = se.strokeW; }
          if (a.shape === "ring" || a.shape === "frame") { se.stroke = se.fill; se.fill = ""; se.strokeW = Math.max(0.6, sm * 0.04); }
          if (a.shape === "rounded") se.radius = 20;
          addEl(se, { silent: true }); UI.sel = [se.id];
          out.done.push("أضفت " + botLabel(se)); out.changed = true; break;
        }
        case "addSticker": {
          var ch = String(a.char || "").slice(0, 8); if (!ch) break;
          var st = T({ text: ch, font: "emoji", bold: false, size: m * 0.22, x: f.w / 2, y: f.h / 2, name: "ملصق " + ch });
          addEl(st, { silent: true }); UI.sel = [st.id];
          out.done.push("أضفت الملصق " + ch); out.changed = true; break;
        }
        case "bg": {
          if (a.color === null || a.color === "none") FD().bg = null;
          else if (HEX_RE.test(a.color || "")) FD().bg = { type: "color", color: a.color };
          else if (a.a && a.b && HEX_RE.test(a.a) && HEX_RE.test(a.b)) FD().bg = { type: "grad", a: a.a, b: a.b };
          else { out.errors.push("ما عرفت لون الخلفية"); break; }
          out.done.push(FD().bg ? "غيّرت الخلفية" : "شلت الخلفية"); out.changed = true; break;
        }
        case "productColor": {
          if (!HEX_RE.test(a.color || "")) { out.errors.push("ما عرفت اللون"); break; }
          var pc = nearestColor(a.color, P().colors);
          D.color = pc;
          out.done.push("غيّرت لون " + P().name + (pc.toLowerCase() !== a.color.toLowerCase() ? " لأقرب لون متوفر" : "")); out.changed = true; break;
        }
        case "product": {
          if (!PRODUCTS[a.id]) { out.errors.push("المنتج مو متوفر في المصمم"); break; }
          setProduct(a.id, a.sub); renderLib();
          out.done.push("غيّرت المنتج إلى " + P().name); out.changed = true; break;
        }
        case "template": {
          var t = TEMPLATES.filter(function (x) { return x.id === a.id; })[0];
          if (!t) { out.errors.push("القالب مو موجود"); break; }
          FD().els = [];
          t.make(f.w, f.h).forEach(function (e) { addEl(e, { silent: true }); });
          UI.sel = []; emitTpl(t, "apply");
          out.done.push("طبّقت قالب «" + t.name + "»"); out.changed = true; break;
        }
        case "clear": {
          if (!els().length && !FD().bg) { out.errors.push("التصميم فاضي أصلاً"); break; }
          // أمر يمسح كل شي: نسأل قبل (البوت ممكن يفهم الكلام غلط)
          if (!a.confirmed) {
            out.ask = { action: { op: "clear", confirmed: true }, msg: "متأكد؟ هذا يمسح كل العناصر والخلفية من الوجه الحالي.", options: [{ label: "🗑️ نعم، امسح الوجه", id: "confirm-clear" }] };
            break;
          }
          FD().els = []; FD().bg = null; UI.sel = [];
          out.done.push("مسحت كل العناصر"); out.changed = true; break;
        }
        case "face": {
          if (!P().faces.some(function (x) { return x.id === a.id; })) { out.errors.push("هذا المنتج ما فيه هذا الوجه"); break; }
          setFace(a.id); out.done.push("انتقلت للوجه «" + F().name + "»"); break;
        }
        case "duplicate": {
          var ld = need(); if (!ld) break;
          var nids = [];
          ld.forEach(function (e) { var c = cloneEl(e, Math.min(f.w, f.h) * 0.06); els().push(c); nids.push(c.id); });
          UI.sel = nids;
          out.done.push("نسخت " + (ld.length === 1 ? botLabel(ld[0]) : ld.length + " عناصر")); out.changed = true; break;
        }
        case "select": { var lsel = need(); if (!lsel) break; setSel(lsel.map(function (e) { return e.id; })); out.done.push("حددت " + botLabel(lsel[0])); break; }
        case "undo": undo(); out.done.push("تراجعت خطوة"); break;
        case "redo": redo(); out.done.push("رجّعت الخطوة"); break;
        default: out.errors.push("أمر غير معروف");
      }
    });
    if (out.changed) commit({ rebuild: true });
    return out;
  }

  // ── الواجهة العامة ──
  window._A3MCanvas = window._A3MCanvas || { canvasProdType: null };
  window.openDesigner = openDesigner;
  window.closeDesigner = closeDesigner;
  window.closeDesignerModal = closeDesigner;
  window._a3mDesignerReady = true;
  // للاختبار والتطوير
  window.A3MDesigner = { state: D, ui: UI, products: PRODUCTS, templates: TEMPLATES, calcPrice: calcPrice, quality: qualityReport, printCanvas: printCanvas, mockup: mockup, addText: addText, addShape: addShape, setProduct: setProduct, setFace: setFace, applyTemplate: function (id) { applyTemplate(TEMPLATES.filter(function (t) { return t.id === id; })[0]); }, select: setSel, undo: undo, redo: redo, act: act, set3D: set3D, importFiles: importFiles, bot: { describe: botDescribe, run: botRun } };
  window.dispatchEvent(new Event("a3m-designer-ready"));
})();
