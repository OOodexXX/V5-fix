// ================================================================
//  bot-designer.js — يفهم أوامر الزبون للمصمم ويحوّلها لأوامر تنفيذ
//  أمثلة: «احذف النص» ، «خلي القلب أحمر» ، «غير الكتابة إلى أحمد»
//         «كبر الشعار» ، «حط النص في النص» ، «خلي التيشرت أسود»
//         «غير التصميم إلى أنمي» ، «ضيف نجمة صفراء» ، «تراجع»
//  الواجهة: window.A3MBotDesigner
//    .topicsIn(text)          → ["anime", …] مواضيع مذكورة في الرسالة
//    .parse(text, desc)       → { actions:[…], openDesigner?:cat } أو null
//    .TOPICS / .COLORS
// ================================================================
(function () {
  "use strict";

  const norm = (t) => String(t || "").toLowerCase()
    .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/[ً-ْـ]/g, "").replace(/(\p{L})\1{2,}/gu, "$1").replace(/\s+/g, " ").trim();

  // ── المواضيع (للاهتمامات والاقتراحات) ──
  const TOPICS = {
    anime:      { name: "الأنمي", emoji: "🎌", re: /(انمي|انيمي|انميات|مانجا|مانغا|مانهوا|اوتاكو|كاواي|ناروتو|ون بيس|دراغون بول|دراجون بول|هجوم العمالقه|قاتل الشياطين|جوجوتسو|anime|manga|manhwa|otaku|kawaii|naruto|one piece|dragon ball|attack on titan|demon slayer|jujutsu)/ },
    islamic:    { name: "التصاميم الإسلامية", emoji: "🌙", re: /(رمضان|عيد مبارك|عيد الفطر|عيد الاضحي|اسلامي|اسلاميه|دعاء|ادعيه|ايه|قران|ramadan|eid|islam)/ },
    birthday:   { name: "أعياد الميلاد", emoji: "🎂", re: /(عيد ميلاد|ميلاد|birthday|anniversaire)/ },
    coffee:     { name: "القهوة", emoji: "☕", re: /(قهوه|قهوتي|كافي|coffee|cafe|café)/ },
    motivation: { name: "العبارات التحفيزية", emoji: "💪", re: /(تحفيز|تحفيزي|تحفيزيه|motivation|نجاح|طموح|dream|never give up)/ },
    sport:      { name: "الرياضة", emoji: "⚽", re: /(رياضه|كوره|كره القدم|football|foot|جيم|gym|sport|ريال|برشلونه|المنتخب)/ },
    love:       { name: "الحب والرومانسية", emoji: "❤️", re: /((?:^|\s)(?:حب|الحب|حبي)(?:\s|$)|رومانسي|رومنسي|love|amour|خطيبي|خطيبتي|زوجي|زوجتي|كابل|couple)/ },
    gift:       { name: "الهدايا", emoji: "🎁", re: /(هديه|هدايا|gift|cadeau)/ },
    gaming:     { name: "الألعاب", emoji: "🎮", re: /(قيمر|قيمنق|العاب|ألعاب|gaming|gamer|pubg|ببجي|فري فاير|free fire|fortnite|فورتنايت|ps5|بلايستيشن)/ },
    cars:       { name: "السيارات", emoji: "🚗", re: /(سيارات|سياره|cars|voiture|موتور|درفت|drift)/ },
    animals:    { name: "الحيوانات", emoji: "🐱", re: /(قطط|قطه|كلاب|كلب|حيوانات|cat|dog|chat|chien)/ },
  };
  function topicsIn(text) {
    const n = norm(text);
    return Object.keys(TOPICS).filter((k) => TOPICS[k].re.test(n));
  }

  // ── الألوان ──
  const COLORS = [
    [/(احمر|حمرا|حمراء|حمر|red|rouge)/, "#dc2626", "أحمر"],
    [/(كحلي|navy|marine)/, "#1e3a8a", "كحلي"],
    [/(سماوي|ازرق فاتح|لبني|sky|ciel)/, "#38bdf8", "سماوي"],
    [/(ازرق|زرقا|زرقاء|زرق|blue|bleu|bleue)/, "#2563eb", "أزرق"],
    [/(تركواز|turquoise|فيروزي)/, "#14b8a6", "تركواز"],
    [/(اخضر|خضرا|خضراء|خضر|green|vert|verte)/, "#16a34a", "أخضر"],
    [/(اصفر|صفرا|صفراء|صفر(?!ي)|yellow|jaune)/, "#facc15", "أصفر"],
    [/(برتقالي|اورنج|orange)/, "#f97316", "برتقالي"],
    [/(بنفسجي|موف|ليلكي|purple|violet|mauve)/, "#7c3aed", "بنفسجي"],
    [/(وردي|زهري|بمبي|فوشي|pink|rose)/, "#ec4899", "وردي"],
    [/(ذهبي|gold|doré|dore)/, "#d6a23b", "ذهبي"],
    [/(فضي|silver|argent)/, "#c0c4cc", "فضي"],
    [/(رمادي|رصاصي|gr[ae]y|gris)/, "#9ca3af", "رمادي"],
    [/(بني|قهوي|brown|marron)/, "#7a4a26", "بني"],
    [/(بيج|beige)/, "#f5e6c8", "بيج"],
    [/(عنابي|بوردو|نبيتي|maroon|bordeaux)/, "#7f1d1d", "عنابي"],
    [/(اسود|سودا|سوداء|كحله|كحل(?!ي)|black|noir)/, "#111318", "أسود"],
    [/(ابيض|بيضا|بيضاء|بيض(?!ه)|white|blanc|blanche)/, "#ffffff", "أبيض"],
  ];
  function colorIn(n) {
    const hex = /#([0-9a-f]{6}|[0-9a-f]{3})\b/i.exec(n);
    if (hex) return hex[0];
    for (const [re, c] of COLORS) if (re.test(n)) return c;
    return null;
  }

  // ── الأشكال والمنتجات ──
  const SHAPES = [
    [/(قلب|قلوب|heart|coeur|cœur)/, "heart"], [/(نجمه|نجوم|نجمة|star|etoile|étoile)/, "star"],
    [/(دايره|دائره|دوائر|circle|cercle|دائري)/, "circle"], [/(مربع|مربعات|مستطيل|square|carre|carré|rect)/, "rect"],
    [/(مثلث|triangle)/, "triangle"], [/(هلال|crescent|croissant)/, "crescent"], [/(سهم|arrow|fleche|flèche)/, "arrow"],
    [/(سداسي|hexagon)/, "hexagon"], [/(اطار دائري|ring)/, "ring"], [/(اطار|برواز|frame|cadre)/, "frame"],
    [/(خط مستقيم|خط تحت|line|ligne)/, "line"],
  ];
  function shapeIn(n) { for (const [re, id] of SHAPES) if (re.test(n)) return id; return null; }
  const PRODUCTS = [
    [/(هودي|هوديه|hoodie|sweat)/, "hoodie"], [/(تيشرت|تي شيرت|تيشيرت|تريكو|قميص|بلوزه|t-?shirt|shirt|tee|maillot)/, "tshirt"],
    [/(كوب|مق|ماق|فنجان|mug|tasse)/, "mug"], [/(كاب|قبعه|كاسكيت|cap|casquette|hat)/, "hat"],
    [/(شنطه|حقيبه|توت|bag|sac|tote)/, "bag"], [/(ورق|ورقه|بوستر|بطاقه|paper|poster|affiche)/, "paper"],
    [/(ختم|stamp|tampon)/, "stamp"], [/(ميداليه|بادج|ليزر|keychain|badge)/, "laser"],
  ];
  function productIn(n) { for (const [re, id] of PRODUCTS) if (re.test(n)) return id; return null; }

  // ── الكلمات ──
  const W = {
    del: /(احذف|احذفه|احذفها|حذف|امسح|امسحه|امسحها|مسح|شيل|شيله|شيلها|ازل|ازله|ازيل|نحي|نحيه|نحيها|نحيلي|قلع|قلعه|delete|remove|supprime|efface|enleve|enlève|retire)/,
    add: /(ضيف|اضف|اضيف|زيد|زيدلي|زود|حط|حطلي|ركب|add|ajoute|rajoute)/,
    change: /(غير|غيري|غيره|غيرها|غيرلي|بدل|بدله|بدلي|بدلها|حول|خلي|خليه|خليها|اجعل|سوي|سويه|خل|دير|ديرلي|ديره|ديرها|رده|ردها|change|make|mets|rends|passe)/,
    write: /(اكتب|اكتبي|كتب|write|ecris|écris)/,
    bigger: /(كبر|كبره|كبرها|كبرلي|اكبر|تكبير|bigger|larger|agrandi|plus grand|grossi)/,
    smaller: /(صغر|صغره|صغرها|صغرلي|اصغر|تصغير|smaller|reduce|plus petit|reduis|retreci)/,
    move: /(حرك|حركه|حركها|انقل|انقله|نقل|ودي|move|deplace|déplace)/,
    rotate: /(^|\s)(دور|دوره|دورها|دوّر|لف|لفه|لفها|ميل|ميله|rotate|tourne)(\s|$)/,
    undo: /^(تراجع|ارجع|رجع|رجعه|رجعها|undo|annule|annuler)(\s|$)|(تراجع عن|ارجع زي ما كان|رجعه زي ما كان|رجعو كيما كان|كيما كان|الغي اخر|ما عجبنيش|ماعجبنيش)/,
    redo: /^(اعاده|اعد|redo|refaire)(\s|$)/,
    all: /(الكل|كلهم|كلها|كل شي|كلشي|كل العناصر|كل الاشياء|جميع|everything|all|tout)/,
    selected: /(هذا|هاذا|هاد|هاذ|هذي|هاذي|هذه|المحدد|اللي محدد|اللي حددته|this|ce)/,
    text: /(النص|نص|الكتابه|كتابه|الكلام|الكلمه|كلمه|الجمله|العنوان|text|texte|titre)/,
    image: /(الصوره|صوره|الشعار|شعار|اللوقو|لوقو|اللوجو|logo|image|photo)/,
    sticker: /(الملصق|ملصق|الايموجي|ايموجي|emoji|sticker)/,
    shape: /(الشكل|شكل|الاشكال)/,
    bg: /(الخلفيه|خلفيه|background|fond|الباكقراوند)/,
    productWord: /(المنتج|لون المنتج|product|produit)/,
    template: /(قالب|قوالب|template|modele|modèle|تصميم|التصميم|ستايل|style)/,
    font: /(الخط|خط|font|police)/,
    bold: /(عريض|bold|gras|ثقيل)/,
    italic: /(مائل|مايل|italic|italique)/,
    center: /(بالنص|في النص|في الوسط|بالوسط|الوسط|المنتصف|نص التصميم|فالوسط|فالنص|center|centre|milieu)/,
    up: /(فوق|لفوق|اعلي|لاعلي|up|haut)/, down: /(تحت|لتحت|اسفل|down|bas)/,
    right: /(يمين|لليمين|right|droite)/, left: /(يسار|لليسار|شمال|left|gauche)/,
    back: /(الخلف|للخلف|خلف|ورا|الظهر|من ورا|back|dos|arriere)/, front: /(الامام|للامام|امام|قدام|front|devant)/,
    much: /(كثير|بزاف|واجد|مره|جدا|very|beaucoup|بقوه|ياسر|bcp)/,
    last: /(الاخير|اخر واحد|last|dernier)/, first: /(الاول|اول واحد|first|premier)/,
  };
  const ORD = [[/(الثاني|الثانيه|2nd|second)/, 2], [/(الثالث|الثالثه|3rd|third)/, 3], [/(الرابع|الرابعه)/, 4]];

  function quoted(raw) {
    const m = /[«"“'‘]([^»"”'’]{1,120})[»"”'’]/.exec(raw);
    return m ? m[1].trim() : null;
  }
  const EMOJI_RE = /(\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*)/u;

  // يبني الهدف: أي عنصر يقصد الزبون
  function targetOf(n, raw, desc) {
    const t = {};
    const q = quoted(raw);
    if (q && !W.write.test(n)) t.match = q;
    const sh = shapeIn(n);
    if (sh) { t.kind = "shape"; t.shape = sh; }
    else if (W.sticker.test(n)) t.kind = "sticker";
    else if (W.image.test(n)) t.kind = "image";
    else if (W.text.test(n) && !t.match) t.kind = "text";
    else if (W.shape.test(n)) t.kind = "shape";
    if (W.all.test(n)) t.ref = "all";
    else if (W.last.test(n)) t.ref = "last";
    else if (W.first.test(n)) t.ref = "first";
    else if (W.selected.test(n)) t.ref = "selected";
    const num = /(?:رقم|number|n°)\s*(\d+)/.exec(n);
    if (num) t.index = +num[1];
    else for (const [re, i] of ORD) if (re.test(n)) { t.index = i; break; }
    // كلمة من النص: «احذف كلمة مرحبا» ، «لون مرحبا أحمر»
    if (!t.match && desc && desc.elements) {
      const texts = desc.elements.filter((e) => e.kind === "text");
      const hit = texts.find((e) => { const w = norm(e.text).split(/\s+/).filter((x) => x.length > 2); return w.some((x) => n.includes(x)); });
      if (hit && !t.kind) { t.match = hit.text.split(/\s+/).find((x) => n.includes(norm(x))) || hit.text; }
    }
    return t;
  }

  let lastTpl = null;
  window.addEventListener("a3m-designer-template", (e) => { if (e.detail && e.detail.action === "apply") lastTpl = e.detail.id; });
  function pickTemplate(topic, desc) {
    const tpls = (desc && desc.templates) || [];
    const list = tpls.filter((t) => (t.topics || []).includes(topic));
    if (!list.length) return null;
    // نختار قالب مختلف عن آخر واحد طبّقناه لو أمكن
    const fresh = list.filter((t) => t.id !== lastTpl);
    const pool = fresh.length ? fresh : list;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    lastTpl = pick.id;
    return pick;
  }

  // ════════════════════════════════════════════════════════════
  // المحلّل
  // ════════════════════════════════════════════════════════════
  function parse(raw, desc) {
    const n = norm(raw);
    if (!n || n.length > 220) return null;
    const open = !!(desc && desc.open);
    const A = [];

    // تراجع / إعادة
    if (open && W.undo.test(n) && !topicsIn(n).length) return { actions: [{ op: "undo" }] };
    if (open && W.redo.test(n)) return { actions: [{ op: "redo" }] };

    const topic = topicsIn(n)[0];
    const wantsDesign = /(صمم|صممي|سوي لي|سويلي|اعطني|عطني|ابي|ابغي|ابغا|بدي|نبي|حاب|اقترح|غير التصميم|بدل التصميم|غير القالب|طبق|design|propose|fais)/.test(n) && (W.template.test(n) || topic);

    // تصميم حسب موضوع: «غير التصميم إلى أنمي» / «صمم لي تيشرت أنمي»
    if (wantsDesign && topic) {
      const tpl = pickTemplate(topic, desc);
      const prod = productIn(n);
      if (tpl) {
        if (!open) return { openDesigner: prod || "tshirt", actions: [{ op: "template", id: tpl.id }], topic };
        if (prod && prod !== desc.product) A.push({ op: "product", id: prod });
        A.push({ op: "template", id: tpl.id });
        return { actions: A, topic };
      }
      return null; // ما عندنا قالب للموضوع → يرد عليه البوت باقتراحات
    }

    if (!open) return null;

    const color = colorIn(n);
    const prod = productIn(n);
    const tgt = targetOf(n, raw, desc);
    const hasTarget = tgt.kind || tgt.match || tgt.ref || tgt.index;

    // الخلفية
    if (W.bg.test(n)) {
      if (W.del.test(n)) return { actions: [{ op: "bg", color: null }] };
      if (color) return { actions: [{ op: "bg", color }] };
    }

    // المسح الكامل: «امسح كل شي»
    if (W.del.test(n) && W.all.test(n) && !tgt.kind && !tgt.match) return { actions: [{ op: "clear" }] };

    // حذف
    if (W.del.test(n)) return { actions: [{ op: "delete", target: tgt }] };

    // تغيير المنتج: «غيره إلى هودي» / «خليه على كوب»
    if (prod && W.change.test(n) && !color && /(الي|علي|ل|لـ|to|en)\s*\S*$/.test(n.replace(/[؟?.!]+$/, "")) && prod !== desc.product)
      return { actions: [{ op: "product", id: prod }] };

    if (W.bold.test(n) || W.italic.test(n)) {
      const off = /(بدون|شيل|الغي|no|sans)/.test(n);
      const a = { op: "style", target: Object.assign({ kind: "text" }, tgt) };
      if (W.bold.test(n)) a.bold = !off; if (W.italic.test(n)) a.italic = !off;
      return { actions: [a] };
    }

    // كتابة نص: «اكتب أحمد» / «غير النص إلى …»
    const wr = /(?:اكتب|اكتبي|كتب|اكتبلي|كتبلي|write|ecris|écris)\s+(?:لي\s+)?(?:اسم\s+)?(.+)$/i.exec(raw.trim())
      || /(?:change|remplace|modifie)\s+(?:le\s+|the\s+)?(?:texte|text)\s+(?:en|par|à|a|to|into)\s+(.+)$/i.exec(raw.trim())
      || /(?:غير|غيّر|بدل|بدّل|خلي|خلّي|change)\s+(?:ال)?(?:نص|كتابة|كتابه|كلام|عنوان|text)\s+(?:إلى|الى|ل|لـ|to|:|يصير|يكون)?\s*(.+)$/i.exec(raw.trim());
    if (wr) {
      const txt = (quoted(wr[1]) || wr[1]).replace(/[.!؟?]+$/, "").trim();
      if (txt) {
        const hasText = (desc.elements || []).some((e) => e.kind === "text");
        if (W.add.test(n) || !hasText) return { actions: [{ op: "addText", text: txt, color: color || undefined }] };
        return { actions: [{ op: "text", target: tgt.kind === "text" || tgt.match ? tgt : Object.assign({ kind: "text" }, tgt), text: txt }] };
      }
    }
    // «بدل كلمة أحمد بـ محمد»
    const rep = /(?:بدل|بدّل|استبدل|replace)\s+(?:كلمة|كلمه)?\s*[«"]?([^«»"]+?)[»"]?\s+(?:ب|بـ|بكلمة|with|par)\s*[«"]?([^«»"]+?)[»"]?$/i.exec(raw.trim());
    if (rep) return { actions: [{ op: "replaceText", from: rep[1].trim(), to: rep[2].trim() }] };

    const dirWord = W.center.test(n) || W.up.test(n) || W.down.test(n) || W.right.test(n) || W.left.test(n);
    // إضافة (لو فيه اتجاه مثل «حط النص في الوسط» فهو تحريك مو إضافة)
    if (W.add.test(n) && !(dirWord && !/(ضيف|اضف|اضيف|زيد|add|ajoute)/.test(n))) {
      const emo = EMOJI_RE.exec(raw);
      if (emo) return { actions: [{ op: "addSticker", char: emo[1] }] };
      const sh = shapeIn(n);
      if (sh) return { actions: [{ op: "addShape", shape: sh, color: color || undefined }] };
      if (W.text.test(n)) {
        const q = quoted(raw) || (/(?:نص|كتابه|كتابة|text)\s+(?:فيه|مكتوب|يقول)?\s*(.+)$/i.exec(raw) || [])[1];
        return { actions: [{ op: "addText", text: q ? q.trim() : "اكتب نصك هنا", color: color || undefined }] };
      }
    }

    // لون المنتج: «خلي التيشرت أسود» / «لون المنتج أبيض»
    if (color && (prod || W.productWord.test(n)) && !tgt.kind && !tgt.match) {
      if (prod && prod !== desc.product) return { actions: [{ op: "product", id: prod }, { op: "productColor", color }] };
      return { actions: [{ op: "productColor", color }] };
    }

    // نسخ عنصر: «كرر القلب» / «duplique le texte»
    if (/(كرر|كررلي|انسخ|نسخه ثانيه|دوبل|دبل|duplicate|duplique|copie)/.test(n)) return { actions: [{ op: "duplicate", target: tgt }] };

    // الخط: بالاسم أو بالوصف («خط رقعة»، «خط كوفي»، «خط يد»)
    if (W.font.test(n) && desc.fonts) {
      const alias = [[/(رقعه|رقعة|ruqaa)/, "Aref Ruqaa"], [/(كوفي|kufi)/, "Reem Kufi"], [/(اميري|خط النسخ|amiri)/, "Amiri"], [/(خط يد|بخط اليد|handwrit|manuscrit)/, "Caveat"],
        [/(رياضي|sport)/, "Bebas Neue"], [/(مستقبلي|قيمنق|gaming|futur)/, "Orbitron"], [/(كلاسيك|فخم|classic|elegant|élégant)/, "Playfair Display"], [/(مرح|كيوت|cute|fun)/, "Pacifico"]];
      const al = alias.find(([re]) => re.test(n));
      const f = al ? al[1] : desc.fonts.find((x) => n.includes(norm(x)));
      if (f) return { actions: [{ op: "font", font: f, target: Object.assign({ kind: "text" }, tgt) }] };
    }
    // تكبير/تصغير
    if (W.bigger.test(n) || W.smaller.test(n)) {
      const pct = /(\d+)\s*(%|بالمي|بالمئ)/.exec(n);
      let s = W.bigger.test(n) ? (W.much.test(n) ? 1.6 : 1.25) : (W.much.test(n) ? 0.6 : 0.8);
      if (pct) s = W.bigger.test(n) ? 1 + pct[1] / 100 : 1 - Math.min(90, pct[1]) / 100;
      return { actions: [{ op: "size", scale: s, target: tgt }] };
    }

    // تدوير
    if (W.rotate.test(n)) {
      const d = /(-?\d+)/.exec(n);
      return { actions: [{ op: "rotate", deg: d ? +d[1] : 15, target: tgt }] };
    }

    // تحريك
    if (W.move.test(n) || ((W.change.test(n) || /حط/.test(n)) && dirWord)) {
      let to = null;
      if (W.center.test(n)) to = "center";
      else if (W.up.test(n)) to = W.much.test(n) || /(اعلي|top)/.test(n) ? "top" : "up";
      else if (W.down.test(n)) to = W.much.test(n) || /(اسفل|bottom)/.test(n) ? "bottom" : "down";
      else if (W.right.test(n)) to = "rightStep";
      else if (W.left.test(n)) to = "leftStep";
      if (to) return { actions: [{ op: "move", to, target: tgt }] };
    }

    // الوجه الخلفي/الأمامي
    if (/(روح|انتقل|افتح|اعرض|وريني|show|go)/.test(n)) {
      if (W.back.test(n)) return { actions: [{ op: "face", id: "back" }] };
      if (W.front.test(n)) return { actions: [{ op: "face", id: "front" }] };
    }

    // تغيير اللون: «خلي النص أحمر» ، «لون القلب أزرق» ، «خليه أخضر»
    if (color && (W.change.test(n) || /(لون|لوّن|colou?r|couleur)/.test(n) || hasTarget))
      return { actions: [{ op: "color", color, target: tgt }] };

    return null;
  }

  // اسم اللون بالعربي لأقرب لون معروف (للأزرار: «النجمة (أحمر)»)
  function colorName(hex) {
    const rgb = (h) => { h = String(h).replace("#", ""); if (h.length === 3) h = h.replace(/./g, "$&$&"); const n = parseInt(h, 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
    const a = rgb(hex); let best = "", bd = 1e9;
    COLORS.forEach(([, c, name]) => { const b = rgb(c), d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (d < bd) { bd = d; best = name; } });
    return best;
  }

  window.A3MBotDesigner = { parse, topicsIn, norm, colorName, TOPICS, COLORS };
})();
