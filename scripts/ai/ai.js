// ================================================================
//  ai.js — A3M Print — A3M Bot v5.0
//  ✅ v5: حاسبة (bot-math.js)، أوامر المصمم بالكلام (bot-designer.js)،
//         اقتراحات حسب الذوق، تتبع الطلب، الدارجة والفرنسية
//  ✅ v4 FEATURES:
//  1. 📌 Draggable — ضغط مطوّل يفعّل السحب
//  2. 🧠 Personalization Engine — يتعلم اهتمامات المستخدم
//  3. 🎯 Smart Recommendations — اقتراحات مخصصة لكل شخص
//  4. 💡 Proactive nudges — يبادر بعروض حسب السلوك
//  5. 🔥 Enhanced local AI — ردود أذكى وأشمل
//  6. ⭐ Sentiment & intent detection
//  7. 📊 Behavioral tracking (clicks, views, time)
// ================================================================
(function () {
  "use strict";

  const DEFAULT_MODEL   = "claude-sonnet-4-20250514";
  // ⚠️ وضع direct يضع مفتاح API في المتصفح — مسموح للتجربة المحلية فقط. على الموقع الحقيقي استعمل proxy.
  const IS_DEV_HOST = ["localhost", "127.0.0.1", ""].includes(location.hostname);
  const BOT_NAME        = "A3M Bot";
  const FALLBACK_EMOJI  = "🤖";
  const MAX_SAVED_CHATS = 8;
  const VERSION         = "5.0";
  let _robotSrc = null;

  // ════════════════════════════════════════════════════════════
  // 🧠 PERSONALIZATION ENGINE
  // ════════════════════════════════════════════════════════════

  const Profile = {
    _data: null,

    load() {
      if (this._data) return this._data;
      try {
        this._data = JSON.parse(localStorage.getItem("a3m_user_profile") || "{}");
      } catch { this._data = {}; }
      // Defaults
      this._data.interests   = this._data.interests   || {};   // { "tshirt": 5, "mug": 2 }
      this._data.categories  = this._data.categories  || {};   // clicked categories
      this._data.designCount = this._data.designCount || 0;    // how many designs made
      this._data.cartCount   = this._data.cartCount   || 0;    // times added to cart
      this._data.sessions    = this._data.sessions    || 0;    // visit count
      this._data.lastVisit   = this._data.lastVisit   || null;
      this._data.preferredLang = this._data.preferredLang || (localStorage.getItem("a3m_lang") || "ar");
      this._data.timeOnPage  = this._data.timeOnPage  || 0;    // seconds
      this._data.nudgeSent   = this._data.nudgeSent   || {};   // avoid duplicate nudges
      this._data.xp          = this._data.xp          || 0;
      this._data.orderHistory= this._data.orderHistory|| [];
      return this._data;
    },

    save() {
      try { localStorage.setItem("a3m_user_profile", JSON.stringify(this._data)); } catch {}
    },

    // Record interest in a product/topic
    addInterest(key, weight = 1) {
      const p = this.load();
      p.interests[key] = (p.interests[key] || 0) + weight;
      this.save();
    },

    // Get top interests sorted by score
    topInterests(n = 3) {
      const p = this.load();
      return Object.entries(p.interests)
        .sort((a, b) => b[1] - a[1])
        .slice(0, n)
        .map(e => e[0]);
    },

    // Detect if user is a designer (has made designs)
    isDesigner()   { return this.load().designCount > 2; },
    isBuyer()      { return this.load().cartCount   > 0; },
    isNewVisitor() { return this.load().sessions    < 2; },
    isReturning()  { return this.load().sessions    > 4; },

    // Increment session
    newSession() {
      const p = this.load();
      p.sessions++;
      p.lastVisit = Date.now();
      this.save();
    },

    markNudge(key) {
      const p = this.load();
      p.nudgeSent[key] = Date.now();
      this.save();
    },

    wasNudged(key, cooldownMs = 24 * 60 * 60 * 1000) {
      const p = this.load();
      const t = p.nudgeSent[key];
      return t && (Date.now() - t) < cooldownMs;
    },
  };


  // ════════════════════════════════════════════════════════════
  // 🎌 TOPICS — اهتمامات الزبون (أنمي، رياضة، …) ومفضلته
  //    تنحفظ في a3m_user_profile.topics (لكل زبون على جهازه)
  //    مصادرها: كلامه مع البوت، القوالب اللي يضغط عليها ♥، والقوالب اللي يطبّقها
  // ════════════════════════════════════════════════════════════

  const Topics = {
    meta(k) { return (window.A3MBotDesigner?.TOPICS || {})[k] || { name: k, emoji: "✨" }; },
    add(k, w = 1) {
      const p = Profile.load(); p.topics = p.topics || {};
      p.topics[k] = Math.max(-20, Math.min(100, (p.topics[k] || 0) + w));
      Profile.save();
    },
    like(k)   { const p = Profile.load(); p.likes = p.likes || {}; p.likes[k] = Date.now(); this.add(k, 10); },
    unlike(k) { const p = Profile.load(); if (p.likes) delete p.likes[k]; p.topics = p.topics || {}; p.topics[k] = -10; Profile.save(); },
    top(n = 3) {
      const p = Profile.load(), t = p.topics || {}, likes = p.likes || {};
      return Object.keys(t).filter(k => t[k] > 0)
        .sort((a, b) => (t[b] + (likes[b] ? 50 : 0)) - (t[a] + (likes[a] ? 50 : 0))).slice(0, n);
    },
  };

  window.addEventListener("a3m-designer-template", (e) => {
    const d = e.detail || {}; const w = d.action === "fav" ? 5 : d.action === "unfav" ? -5 : 2;
    (d.topics || []).forEach(k => Topics.add(k, w));
  });

  const LIKE_RE    = /(احب|نحب|حبيت|يعجبني|تعجبني|عاجبني|عاجبتني|مهتم|مهووس|اموت في|اعشق|نموت على|fan|i love|i like|j'aime|j adore|j'adore)/;
  const DISLIKE_RE = /(ما احب|ما نحب|ماحب|ما يعجبني|ما تعجبني|ماعجبنيش|ما عجبني|اكره|مو حلو|i hate|don't like|dont like|je n'aime pas|j'aime pas)/;
  const RECO_RE    = /(اقترح|اقتراح|اقتراحات|تنصحني|انصحني|عطني فكره|اعطني فكره|فكره تصميم|افكار|وش يناسبني|شو يناسبني|ايش يناسبني|suggest|recommend|propose|idee|idée)/;

  // يتعلم من كلام الزبون، ويرجّع ملاحظة لو قال صراحة يحب/ما يحب شي
  function learnFromText(text) {
    const B = window.A3MBotDesigner; if (!B) return null;
    const n = B.norm(text), topics = B.topicsIn(text);
    if (!topics.length) return null;
    if (DISLIKE_RE.test(n)) { topics.forEach(k => Topics.unlike(k)); return { kind: "unlike", topics }; }
    if (LIKE_RE.test(n))    { topics.forEach(k => Topics.like(k));   return { kind: "like", topics }; }
    topics.forEach(k => Topics.add(k, 1));
    return null;
  }

  // ════════════════════════════════════════════════════════════
  // 🎨 DESIGNER CONTROL — البوت يعدّل التصميم فعلياً
  // ════════════════════════════════════════════════════════════

  const designerOpen = () => !!window.A3MDesigner?.ui?.open;
  const designerDesc = () => { try { return window.A3MDesigner?.bot?.describe() || null; } catch { return null; } };

  function openDesignerAndWait(cat) {
    return new Promise((resolve) => {
      if (designerOpen()) return resolve(true);
      if (typeof window.openDesigner !== "function") return resolve(false);
      const done = () => { clearTimeout(t); window.removeEventListener("a3m-designer-opened", done); resolve(true); };
      const t = setTimeout(done, 3500);
      window.addEventListener("a3m-designer-opened", done);
      window.openDesigner("scratch", cat || null);
    });
  }

  async function runDesignerActions(actions, openCat) {
    if (!designerOpen()) {
      const ok = await openDesignerAndWait(openCat);
      if (!ok || !window.A3MDesigner?.bot) return { text: "المصمم ما تحمّل بعد، جرّب بعد ثواني 🙏" };
    }
    const r = window.A3MDesigner.bot.run(actions);
    return designerResultReply(r);
  }

  function designerResultReply(r) {
    const lines = [];
    r.done.forEach(d => lines.push("✅ " + d));
    r.errors.forEach(e => lines.push("⚠️ " + e));
    const buttons = [];
    if (r.ask) {
      lines.push((lines.length ? "\n" : "") + "🤔 " + r.ask.msg);
      r.ask.options.forEach(o => buttons.push({
        label: o.label + (o.color && window.A3MBotDesigner?.colorName ? " (" + window.A3MBotDesigner.colorName(o.color) + ")" : ""),
        run: () => respond(() => designerResultReply(window.A3MDesigner.bot.run([Object.assign({}, r.ask.action, { target: { id: o.id } })]))),
      }));
    } else if (r.done.length && r.changed !== false) {
      buttons.push({ label: "↩️ تراجع", run: () => respond(() => designerResultReply(window.A3MDesigner.bot.run([{ op: "undo" }]))) });
    }
    if (!lines.length) lines.push("ما تغيّر شي 🤷");
    return { text: lines.join("\n"), buttons };
  }

  // ════════════════════════════════════════════════════════════
  // 💡 RECOMMENDATIONS — اقتراحات حسب اهتمامات الزبون
  // ════════════════════════════════════════════════════════════

  const ALL_TOPIC_KEYS = ["anime", "sport", "gaming", "islamic", "love", "motivation", "coffee", "birthday", "cars", "animals"];

  function templatesFor(topic) {
    return (window.A3MDesigner?.templates || []).filter(t => (t.topics || []).includes(topic));
  }

  function recommend(topic, intro) {
    topic = topic || Topics.top(1)[0];
    if (!topic) {
      return {
        text: (intro ? intro + "\n\n" : "") + "عشان أقترح عليك صح، وش أكثر شي تحبه؟ 👇\nأحفظ اختيارك وأقترح عليك على ذوقك كل مرة.",
        buttons: ALL_TOPIC_KEYS.slice(0, 8).map(k => ({ label: Topics.meta(k).emoji + " " + Topics.meta(k).name.replace(/^ال/, ""), run: () => { Topics.like(k); respond(() => recommend(k, `تمام، حفظت إنك تحب ${Topics.meta(k).name} ${Topics.meta(k).emoji}`)); } })),
      };
    }
    const m = Topics.meta(topic), list = templatesFor(topic);
    const head = intro || `بما إنك تحب ${m.name} ${m.emoji}`;
    if (!list.length) {
      return {
        text: `${head}\n\nما عندنا قوالب جاهزة لـ ${m.name} للحين، بس تقدر ترفع أي صورة أو رسمة تعجبك في المصمم ونطبعها لك على تيشرت أو هودي أو كوب 🎨\n\n💡 نصيحة: اختر صورة بدقة عالية (PNG) عشان تطلع الطباعة واضحة.`,
        buttons: [{ label: "🎨 افتح المصمم", run: () => { openDesignerAndWait("tshirt"); } }],
      };
    }
    return {
      text: `${head}\n\nهذي تصاميم ممكن تعجبك، اضغط على أي واحد وأطبّقه لك في المصمم 👇\n\nوبعدها تقدر تقول لي: «غير الكتابة إلى اسمك» أو «خلي التيشرت أسود».`,
      buttons: list.slice(0, 4).map(t => ({ label: "🎨 " + t.name, run: () => respond(() => runDesignerActions([{ op: "template", id: t.id }], "tshirt")) })),
    };
  }

  // ════════════════════════════════════════════════════════════
  // 🛠️ LOCAL TOOLS — أشياء البوت يسويها بنفسه بدون ذكاء اصطناعي
  // ════════════════════════════════════════════════════════════

  async function localTools(text, learned) {
    const B = window.A3MBotDesigner;
    // 1) أوامر المصمم
    if (B) {
      const cmd = B.parse(text, designerDesc() || { open: false, templates: (window.A3MDesigner?.templates || []).map(t => ({ id: t.id, name: t.name, topics: t.topics })) });
      if (cmd && cmd.actions?.length) {
        if (cmd.topic) Topics.add(cmd.topic, 3);
        return runDesignerActions(cmd.actions, cmd.openDesigner);
      }
    }
    // 2) الحساب
    const math = window.A3MMath?.answer(text);
    if (math) return math;
    // 3) «أنا أحب الأنمي» / «ما أحب الرياضة»
    if (learned?.kind === "like") {
      const k = learned.topics[0], m = Topics.meta(k);
      return recommend(k, `حلو! حفظت إنك تحب ${m.name} ${m.emoji}\nمن الحين بقترح عليك تصاميم على ذوقك.`);
    }
    if (learned?.kind === "unlike") {
      const m = Topics.meta(learned.topics[0]);
      return { text: `تمام، شلت ${m.name} من اهتماماتك ✅ ما راح أقترحها عليك.` };
    }
    // 4) «اقترح لي تصميم»
    if (B && RECO_RE.test(B.norm(text))) return recommend(B.topicsIn(text)[0]);
    // 5) أسئلة شائعة وتتبع الطلب
    return faqAnswer(text);
  }


  // ════════════════════════════════════════════════════════════
  // 📚 FAQ + 📦 تتبع الطلب — يفهم الفصحى والدارجة والفرنسية
  // ════════════════════════════════════════════════════════════

  const ORDER_RE = /\bA3M-[A-Z0-9-]{6,40}\b/i;
  const ST_AR = { pending: "🆕 جديد، ينتظر التأكيد", pending_payment: "💳 ينتظر الدفع", confirmed: "✅ مؤكد", printing: "🖨️ في الطباعة", ready: "📦 جاهز للشحن", shipped: "🚚 انشحن وفي الطريق", delivered: "📦 تم التسليم", cancelled: "❌ ملغي", returned: "↩️ مرتجع" };
  const FUNCTIONS_URL = "https://europe-west1-a3mmedia-b4abb.cloudfunctions.net";

  function localOrders() { try { const o = JSON.parse(localStorage.getItem("a3m_orders") || "[]"); return Array.isArray(o) ? o.filter(x => x && x.id) : []; } catch { return []; } }

  async function trackOrder(id) {
    id = String(id).toUpperCase();
    let status = null;
    try {
      const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 8000);
      const r = await fetch(FUNCTIONS_URL + "/getOrderStatus", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: { orderId: id } }), signal: ctrl.signal }).finally(() => clearTimeout(t));
      const d = await r.json().catch(() => null);
      if (r.ok && d && d.result) status = d.result.status;
      else if (d && d.error && /not.?found|NOT_FOUND/i.test(d.error.status || d.error.message || "")) return { text: `ما لقيت طلب بالرقم **${id}** 🤔\nتأكد من الرقم (تلقاه في رسالة التأكيد أو في حسابك).` };
    } catch { /* السيرفر مو متاح: نستعمل النسخة المحفوظة في الجهاز */ }
    const local = localOrders().find(o => String(o.id).toUpperCase() === id);
    if (!status && local) status = local.status || "pending";
    if (!status) return { text: `ما قدرت أجيب حالة الطلب **${id}** الحين 🙏\nتقدر تسأل الفريق مباشرة من صفحة المحادثة.`, buttons: [{ label: "💬 كلّم الفريق", run: () => { location.href = chatHref(id); } }] };
    const steps = ["pending", "confirmed", "printing", "ready", "shipped", "delivered"], i = steps.indexOf(status);
    const bar = i < 0 ? "" : "\n\n" + steps.map((s2, k) => (k <= i ? "🟢" : "⚪")).join("──");
    return {
      text: `📦 طلب **${id}**\nالحالة: **${ST_AR[status] || status}**${bar}${status === "shipped" ? "\n\nالتوصيل عادة من 3 إلى 7 أيام حسب الولاية." : ""}`,
      buttons: [{ label: "💬 اسأل الفريق عن طلبك", run: () => { location.href = chatHref(id); } }],
    };
  }
  function chatHref(id) { return (/\/pages\//.test(location.pathname) ? "" : "pages/") + "chat.html?ref=" + encodeURIComponent(id || ""); }

  function sizesText() {
    const pd = (Array.isArray(window.PD) && window.PD.length) ? window.PD : (_pdFallback || []);
    const by = {};
    pd.forEach(p => { if (p && !p.hidden && p.cat && Array.isArray(p.sizes) && p.sizes.length) (by[p.cat] = by[p.cat] || new Set()); if (by[p.cat]) p.sizes.forEach(s2 => by[p.cat].add(s2)); });
    const lines = Object.keys(by).map(k => `• **${CAT_AR[k] || k}**: ${[...by[k]].join(" · ")}`);
    return lines.length ? lines.join("\n") : "• التيشرتات والهوديات من XS إلى XXL حسب الموديل";
  }

  // كل سؤال: كلمات (فصحى/دارجة/فرنسي/إنجليزي) → رد
  const FAQ = [
    { re: /(تتبع|تتبّع|وين وصل|وين راه|وين طلبي|حاله طلبي|حالة طلبي|طلبيتي|كوموند|commande|suivi|track|tracking|وصلت طلبي|متى يوصل طلبي)/, run: () => {
        // أحدث 4 طلبات (صفحة الدفع تحفظ الأحدث أول القائمة، فنرتّب بالتاريخ بدل ما نفترض ترتيب)
        const mine = localOrders().sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))).slice(0, 4);
        return {
          text: "📦 اكتب لي **رقم الطلب** (يبدأ بـ A3M-) وأقولك وين وصل." + (mine.length ? "\n\nأو اختر من طلباتك على هذا الجهاز:" : ""),
          buttons: mine.map(o => ({ label: "📦 " + o.id, run: () => respond(() => trackOrder(o.id)) })),
        };
      } },
    { re: /(كيف استعمل الحاسبه|الحاسبه|تحسب|تقدر تحسب|calcul|calculator)/, run: () => ({ text: "🧮 اكتب لي الحساب بأي طريقة، مثلاً:\n\n• «3000 بخصم 15%»\n• «خصم 20% ثم 10% على 5000»\n• «كم نسبة 300 من 1200»\n• «صار 800 بعد خصم 20% كم كان»\n• «3 × 950 + 400»\n• «2x + 3 = 11» أو «x² - 5x + 6 = 0»" }) },
    { re: /(مقاس|مقاسات|قياس|قياسات|المقاسات|تايل|taille|size|sizes|xl|xxl|لارج|ميديوم)/, run: () => ({ text: "📏 المقاسات المتوفرة:\n\n" + sizesText() + "\n\n💡 لو محتار بين مقاسين، خذ الأكبر، خاصة في الهودي." }) },
    { re: /(خامه|خامة|نوع القماش|القماش|قطن|جوده|جودة|كواليتي|qualit|tissu|coton|material|fabric|يتغسل|الغسيل|لافاج|يروح اللون|يبهت)/, run: () => ({ text: "🧵 عن الجودة:\n\n• **التيشرت والهودي**: قطن، طباعة DTF أمام وخلف\n• **الكوب**: سيراميك 11 أونصة، طباعة حرارية\n• **الكاب**: طباعة أمامية\n\n🧼 للغسيل: اقلب القطعة على الوجه الداخلي واغسلها بماء بارد، وكوي على الوجه الداخلي فقط." }) },
    { re: /(صيغه|صيغة|فورما|format|png|jpg|jpeg|svg|pdf|دقه|دقة|resolution|dpi|جوده الصوره|صورتي|ارفع صوره|رفع صوره|upload)/, run: () => ({ text: "🖼️ رفع الصور في المصمم:\n\n• الصيغ: **PNG، JPG، WEBP، SVG**\n• الأفضل PNG بخلفية شفافة\n• المصمم يفحص الدقة تلقائياً ويقولك لو الصورة ضعيفة للطباعة\n• الحجم: كل ما كانت الصورة أكبر، الطباعة أوضح", buttons: [{ label: "🎨 افتح المصمم", run: () => openStudio() }] }) },
    { re: /(وقتاش|قداش من يوم|كم يوم|كم ياخذ|مده|مدة|متي يجهز|متى يجهز|délai|delai|combien de jours|how long|يستغرق)/, run: () => ({ text: "⏱️ المدة:\n\n• نأكد طلبك خلال **24 ساعة**\n• التوصيل **3 إلى 7 أيام** حسب الولاية\n• لو مستعجل، كلّمنا على واتساب ونشوف إذا نقدر نسرّعه 🙏" }) },
    { re: /(الدفع|نخلص|كيفاش نخلص|كيف ادفع|طرق الدفع|paiement|payer|payment|cash|كاش|عند الاستلام|بريدي موب|ccp|cib|الذهبيه|edahabia)/, run: () => ({ text: "💳 طرق الدفع المتاحة الحين:\n\n• **الدفع عند الاستلام** لكل الولايات ✅\n• **بريدي موب / CCP** (تحويل ثم ترسل صورة الإيصال)\n\nتختار الطريقة في صفحة إتمام الطلب. الدفع بالبطاقة (CIB / الذهبية) مو متاح للحين." }) },
    { re: /(ارجاع|إرجاع|استرجاع|ترجيع|تبديل|retour|rembours|refund|return|exchange|عيب|فيها مشكل|غلط في الطلب)/, run: () => ({ text: "🔄 لو وصلك الطلب فيه عيب أو غلط في الطباعة، صوّره وكلّم الفريق بأسرع وقت ونشوف الحل معك.", buttons: [{ label: "💬 كلّم الفريق", run: () => { location.href = chatHref(""); } }] }) },
    { re: /(كميه|كمية|بالجمله|بالجملة|جمله|جملة|قطع كثير|50 قطعه|100 قطعه|شركه|شركة|مؤسسه|مؤسسة|gros|quantit|bulk|wholesale|événement|evenement|زفاف|عرس)/, run: () => ({ text: "📦 الطلبات الكبيرة:\n\n• خصم **20%** تلقائي لما الطلب يفوق 5000 دج\n• للكميات الكبيرة (شركات، فرق، أعراس) كلّمنا على واتساب نعطيك عرض خاص 🤝" }) },
  ];

  function faqAnswer(text) {
    const n = window.A3MBotDesigner ? window.A3MBotDesigner.norm(text) : normalizeAr(text);
    const id = ORDER_RE.exec(text);
    if (id) return trackOrder(id[0]);
    for (const f of FAQ) if (f.re.test(n)) return f.run();
    return null;
  }

  // يرسم رد البوت (مع أزرار اختيارية) ويرجع لما يخلص
  function renderBotReply(reply) {
    return new Promise((resolve) => {
      const msgs = document.getElementById("a3m-msgs");
      const w = document.createElement("div"); w.className = "a3m-msg bot"; w.appendChild(makeAvatar());
      const bubble = document.createElement("div"); bubble.className = "a3m-bubble";
      w.appendChild(bubble); msgs?.appendChild(w); scrollToBottom();
      streamText(bubble, String(reply.text || ""), () => {
        if (reply.buttons?.length) {
          const ac = document.createElement("div"); ac.className = "a3m-btn-row";
          reply.buttons.forEach(b => {
            const btn = document.createElement("button"); btn.type = "button"; btn.className = "a3m-sug-btn"; btn.textContent = b.label;
            btn.onclick = () => { if (state.isTyping) return; ac.querySelectorAll("button").forEach(x => x.disabled = true); btn.classList.add("on"); b.run(); };
            ac.appendChild(btn);
          });
          bubble.appendChild(ac); scrollToBottom();
        }
        resolve(bubble);
      });
    });
  }

  // رد على ضغطة زر (بدون رسالة من الزبون)
  async function respond(fn) {
    if (state.isTyping) return;
    state.isTyping = true; showTyping();
    let r; try { r = await fn(); } catch (e) { console.warn("A3M Bot:", e); r = { text: "صار خطأ بسيط، جرّب مرة ثانية 🙏" }; }
    removeTyping();
    if (r) { state.history.push({ role: "assistant", content: r.text }); await renderBotReply(r); }
    state.isTyping = false;
  }

  // ملخص يرسله البوت للسيرفر عشان الذكاء الاصطناعي يفهم وضع الزبون
  function buildContext() {
    const p = Profile.load();
    const ctx = {
      lang: p.preferredLang || "ar",
      page: detectPage(),
      likes: Object.keys(p.likes || {}),
      topics: Topics.top(3),
      visits: p.sessions, designs: p.designCount, carts: p.cartCount,
      prices: priceRanges(),
    };
    const d = designerDesc();
    if (d && d.open) {
      ctx.designer = {
        product: d.product, productName: d.productName, productColor: d.productColor, productColors: d.productColors,
        face: d.face, faces: d.faces, background: d.background,
        elements: d.elements.slice(0, 20).map(e => ({ id: e.id, kind: e.kind, label: e.label, text: e.text, color: e.color, shape: e.shape, selected: e.selected })),
        fonts: d.fonts, shapes: d.shapes, products: d.products,
        templates: d.templates.map(t => ({ id: t.id, name: t.name, topics: t.topics })),
      };
    }
    return ctx;
  }

  // أسعار حقيقية من الكتالوج (products.json أو اللي عدّله المدير)
  let _pdFallback = null;
  function loadPdFallback() {
    if (Array.isArray(window.PD) && window.PD.length) return;
    const base = /\/pages\//.test(location.pathname) ? "../" : "";
    fetch(base + "scripts/data/products.json").then(r => r.ok ? r.json() : null).then(d => { if (Array.isArray(d)) _pdFallback = d; }).catch(() => {});
  }
  function priceRanges() {
    const out = {};
    ((Array.isArray(window.PD) && window.PD.length) ? window.PD : (_pdFallback || [])).forEach(x => {
      if (!x || x.hidden || !x.cat || !(x.price > 0)) return;
      const r = out[x.cat] || (out[x.cat] = { min: x.price, max: x.price });
      r.min = Math.min(r.min, x.price); r.max = Math.max(r.max, x.price);
    });
    return out;
  }
  const CAT_AR = { tshirt: "تيشرت", hoodie: "هودي", mug: "كوب", hat: "قبعة", bag: "حقيبة", paper: "طباعة ورق", laser: "نقش ليزر", stamps: "ختم", stamp: "ختم" };
  function priceLines() {
    const r = priceRanges(), keys = Object.keys(r);
    if (!keys.length) return null;
    return keys.map(k => `• **${CAT_AR[k] || k}** — ${r[k].min === r[k].max ? r[k].min : r[k].min + "–" + r[k].max} دج`).join("\n");
  }

  // ينفّذ أوامر المصمم اللي يرجعها الذكاء الاصطناعي: [ACTIONS:[…]]
  function extractActions(reply) {
    const m = String(reply || "").match(/\[ACTIONS:\s*(\[[\s\S]*?\])\s*\]/);
    if (!m) return null;
    try { const a = JSON.parse(m[1]); return Array.isArray(a) ? a : null; } catch { return null; }
  }

  // ════════════════════════════════════════════════════════════
  // 🎯 BEHAVIORAL TRACKER — tracks what user does on the page
  // ════════════════════════════════════════════════════════════

  const Tracker = {
    _bound: false,

    start() {
      if (this._bound) return;
      this._bound = true;
      Profile.newSession();

      // Track product card clicks
      document.addEventListener("click", e => {
        const card = e.target.closest(".product-card");
        if (card) {
          const onclick = card.getAttribute("onclick") || "";
          const m = onclick.match(/openProdModal\((\d+)\)/);
          if (m) {
            const id = parseInt(m[1]);
            const PD = window.PD || [];
            const product = PD[id];
            if (product?.cat) {
              Profile.addInterest(product.cat, 3);
              Profile.addInterest("viewed_product", 1);
            }
          }
        }

        // Track cart adds
        if (e.target.closest(".add-btn") || e.target.id === "checkoutBtn") {
          Profile.addInterest("buyer", 5);
          const p = Profile.load();
          p.cartCount++;
          Profile.save();
        }

        // Track category filter clicks
        const catBtn = e.target.closest(".cat-btn");
        if (catBtn) {
          const id = catBtn.id?.replace("c-", "");
          if (id && id !== "all") Profile.addInterest(id, 2);
        }

        // Track designer opens
        if (e.target.closest("#tool-text") || e.target.closest(".d-tool-btn")) {
          Profile.addInterest("designer", 2);
          const p = Profile.load();
          p.designCount++;
          Profile.save();
        }
      }, { passive: true });

      // Track time on page
      setInterval(() => {
        const p = Profile.load();
        p.timeOnPage = (p.timeOnPage || 0) + 10;
        Profile.save();
      }, 10000);

      // Schedule proactive nudges
      this._scheduleNudges();
    },

    _scheduleNudges() {
      // After 30s — if new visitor, offer help
      setTimeout(() => {
        if (state.isOpen) return;
        if (Profile.isNewVisitor() && !Profile.wasNudged("welcome_30s")) {
          Profile.markNudge("welcome_30s");
          showNudge("👋 محتاج مساعدة في اختيار المنتج؟ أنا هنا!", "اسألني", () => {
            toggleChat();
            setTimeout(() => sendText("أريد مساعدة في اختيار المنتج المناسب"), 400);
          });
        }
      }, 30000);

      // After 60s — personalized suggestion based on interests
      setTimeout(() => {
        if (state.isOpen) return;
        const top = Profile.topInterests(1)[0];
        if (!top) return;

        const nudgeMap = {
          tshirt: { msg: "👕 رأيت اهتمامك بالتيشرتات — جاهز تصمم واحد؟", action: "صمم الآن" },
          mug:    { msg: "☕ بحثت عن أكواب؟ نقدر نصمملك كوب مميز!", action: "اعرض الأكواب" },
          hoodie: { msg: "🧥 هوديات A3M بجودة عالية — عنا عروض خاصة!", action: "تفضل" },
          hat:    { msg: "🧢 قبعات مخصصة بشعارك؟ سهل وسريع!", action: "ابدأ" },
          bag:    { msg: "🎒 حقيبة بتصميمك الخاص — فكرة هدية رائعة!", action: "استكشف" },
          designer: { msg: "🎨 كمّلت تصميمك؟ جاهزين نطبعه لك!", action: "اطلب الآن" },
        };

        const n = nudgeMap[top];
        if (n && !Profile.wasNudged(`interest_${top}`)) {
          Profile.markNudge(`interest_${top}`);
          showNudge(n.msg, n.action, () => {
            toggleChat();
            setTimeout(() => sendText(`أريد معرفة المزيد عن ${top}`), 400);
          });
        }
      }, 65000);
    },
  };

  // ════════════════════════════════════════════════════════════
  // SYSTEM PROMPT — advanced with personalization context
  // ════════════════════════════════════════════════════════════

  function buildSystemPrompt() {
    const p = Profile.load();
    const lang = p.preferredLang || "ar";

    const prices = priceLines() || "اسأل الزبون يشوف الأسعار في صفحة المنتجات";
    const ctx = buildContext();
    return `أنت A3M Bot، مساعد متجر A3M Print للطباعة في الجزائر. ودود ومختصر، وإيموجي بقلة.
المنتجات: تيشرتات، هوديات، أكواب، قبعات، حقائب، طباعة ورق، نقش ليزر، أختام.
الأسعار الحالية (دج):
${prices}
خصم 20% تلقائي لما الطلب يفوق 5000 دج. أكواد الخصم تنكتب في صفحة الدفع، لا تخترع أكواد.
التوصيل لكل الولايات، والدفع عند الاستلام متوفر.
اهتمامات الزبون: ${Topics.top(3).join(", ") || "غير معروفة"}. اقترح تصاميم تناسبها.
رد بلغة الزبون (${lang === "ar" ? "عربي" : lang === "fr" ? "فرنسي" : "إنجليزي"}).
لو المصمم مفتوح وطلب الزبون تعديل، أضف في آخر ردك سطر: [ACTIONS:[{"op":"color","color":"#hex","target":{"kind":"text"}}]]
العمليات: delete, color, text, replaceText, font, size(scale), move(to), rotate(deg), style(bold), addText, addShape, addSticker, bg, productColor, product(id), template(id), clear, undo.
وضع الزبون الحالي (بيانات): ${JSON.stringify(ctx).slice(0, 5000)}`;
  }

  // ════════════════════════════════════════════════════════════
  // STATE
  // ════════════════════════════════════════════════════════════

  const state = {
    isOpen: false, isTyping: false, hasGreeted: false,
    history: [], lastSpec: null,
  };

  const settings = {
    mode:     (window.A3M_AI_MODE  || localStorage.getItem("a3m_ai_mode")       || "local").trim(),
    apiKey:   (window.A3M_AI_KEY   || localStorage.getItem("a3m_ai_key")         || "").trim(),
    proxyUrl: (window.A3M_AI_PROXY || localStorage.getItem("a3m_ai_proxy_url")  || "").trim(),
    model:    (window.A3M_AI_MODEL || localStorage.getItem("a3m_ai_model")      || DEFAULT_MODEL).trim(),
    timeoutMs: 30000,
  };

  // ════════════════════════════════════════════════════════════
  // 📌 DRAG SYSTEM — long press to drag
  // ════════════════════════════════════════════════════════════

  const Drag = {
    active:   false,
    enabled:  false,
    startX:   0, startY: 0,
    origRight: 24, origBottom: 24,
    curRight:  null, curBottom: null,
    _longPressTimer: null,
    _LONG_PRESS_MS: 600,

    _loadPos() {
      try {
        const saved = JSON.parse(localStorage.getItem("a3m_bot_pos") || "{}");
        if (saved.right  !== undefined) this.curRight  = saved.right;
        if (saved.bottom !== undefined) this.curBottom = saved.bottom;
      } catch {}
    },

    _savePos() {
      try { localStorage.setItem("a3m_bot_pos", JSON.stringify({ right: this.curRight, bottom: this.curBottom })); } catch {}
    },

    applyPos(wrap) {
      this._loadPos();
      if (this.curRight  !== null) wrap.style.right  = this.curRight  + "px";
      if (this.curBottom !== null) wrap.style.bottom = this.curBottom + "px";
    },

    bind(wrap, trigger) {
      this.applyPos(wrap);

      // Long press start
      const startLong = (e) => {
        const isTouch = e.type === "touchstart";
        const pt = isTouch ? e.touches[0] : e;
        this._longPressTimer = setTimeout(() => {
          this.enabled = true;
          trigger.style.cursor = "grabbing";
          trigger.style.transform = "scale(1.15)";
          wrap.style.transition = "none";
          // Show drag hint
          trigger.style.boxShadow = "0 0 0 4px rgba(201,168,76,0.6), 0 8px 32px rgba(0,0,0,.5)";
          if (typeof showToast === "function") showToast("📌 اسحب البوت لأي مكان", "info");
        }, this._LONG_PRESS_MS);
      };

      const onMove = (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        const isTouch = e.type === "touchmove";
        const pt = isTouch ? e.touches[0] : e;
        const W = window.innerWidth, H = window.innerHeight;
        const wrapW = wrap.offsetWidth || 70, wrapH = wrap.offsetHeight || 70;
        const newRight  = Math.max(8, Math.min(W - wrapW - 8, W - pt.clientX - wrapW / 2));
        const newBottom = Math.max(8, Math.min(H - wrapH - 8, H - pt.clientY - wrapH / 2));
        this.curRight  = newRight;
        this.curBottom = newBottom;
        wrap.style.right  = newRight  + "px";
        wrap.style.bottom = newBottom + "px";
      };

      const endDrag = () => {
        clearTimeout(this._longPressTimer);
        if (this.enabled) {
          this.enabled = false;
          trigger.style.cursor = "pointer";
          trigger.style.transform = "";
          trigger.style.boxShadow = "";
          wrap.style.transition = "";
          this._savePos();
        }
      };

      // Touch events
      trigger.addEventListener("touchstart", startLong, { passive: true });
      trigger.addEventListener("touchmove",  onMove,    { passive: false });
      trigger.addEventListener("touchend",   endDrag,   { passive: true });

      // Mouse events
      trigger.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        startLong(e);
        const mouseMoveHandler = (ev) => onMove(ev);
        const mouseUpHandler   = ()   => { document.removeEventListener("mousemove", mouseMoveHandler); document.removeEventListener("mouseup", mouseUpHandler); endDrag(); };
        document.addEventListener("mousemove", mouseMoveHandler);
        document.addEventListener("mouseup",   mouseUpHandler);
      });

      // Prevent click when drag happened
      trigger.addEventListener("click", (e) => {
        if (this.enabled) { e.stopImmediatePropagation(); e.preventDefault(); }
      }, true);
    },
  };

  // ════════════════════════════════════════════════════════════
  // SMART SUGGESTIONS — personalized per user
  // ════════════════════════════════════════════════════════════

  function buildPersonalizedSugs() {
    if (designerOpen()) {
      const fav = Topics.top(1)[0], m = fav && Topics.meta(fav);
      return [
        { label: "✏️ أضف نص", text: "ضيف نص «اكتب اسمك هنا»" },
        { label: "🎨 لون المنتج أسود", text: "خلي المنتج أسود" },
        { label: m ? m.emoji + " تصميم " + m.name.replace(/^ال/, "") : "💡 اقترح تصميم", text: m ? "غير التصميم إلى " + m.name : "اقترح لي تصميم" },
        { label: "↩️ تراجع", text: "تراجع" },
      ];
    }
    const top = Profile.topInterests(3);
    const p   = Profile.load();
    const sugs = [];

    // Always add: most relevant first based on profile
    if (top.includes("tshirt") || top.includes("hoodie")) {
      sugs.push({ label: "👕 صمم ملابسك", text: "أريد تصميم تيشرت مخصص بشعاري" });
    }
    if (top.includes("mug")) {
      sugs.push({ label: "☕ كوب مميز", text: "أريد تصميم كوب هدية" });
    }
    if (top.includes("designer") || p.designCount > 0) {
      sugs.push({ label: "🎨 تصميم جديد", text: "ساعدني في إنشاء تصميم جديد" });
    }
    if (p.cartCount > 0) {
      sugs.push({ label: "🛒 إتمام الطلب", text: "كيف أكمل طلبي؟" });
    }
    if (Profile.isNewVisitor()) {
      sugs.push({ label: "🛍️ المنتجات", text: "ماذا تبيعون؟" });
      sugs.push({ label: "💰 الأسعار", text: "ما هي أسعار المنتجات؟" });
    }
    if (Profile.isReturning()) {
      sugs.push({ label: "🎁 كود خصم", text: "هل عندكم عروض جديدة؟" });
    }

    // Fill remaining from page context
    const page = detectPage();
    const pageSugs = PAGE_SUGS[page] || PAGE_SUGS.home;
    for (const s of pageSugs) {
      if (sugs.length >= 5) break;
      if (!sugs.find(x => x.text === s.text || x.label.slice(2) === s.label.slice(2))) sugs.push(s);
    }

    return sugs.slice(0, 5);
  }

  function detectPage() {
    const p = window.location.pathname + window.location.hash;
    if (/design|studio|designer/i.test(p)) return "design";
    if (/product|shop|catalog/i.test(p))   return "products";
    if (/checkout|cart|order/i.test(p))    return "checkout";
    if (/contact/i.test(p))                return "contact";
    return "home";
  }

  const PAGE_SUGS = {
    home:     [{ label:"🛍️ المنتجات", text:"ماذا تبيعون؟" },{ label:"🎨 صمّم", text:"أريد تصميم تيشرت" },{ label:"💰 الأسعار", text:"ما أسعار المنتجات؟" },{ label:"🖨️ الطباعة", text:"أنواع الطباعة؟" }],
    products: [{ label:"👕 التيشرتات", text:"أسعار التيشرتات؟" },{ label:"☕ الأكواب", text:"أنواع الأكواب؟" },{ label:"🎁 هدايا", text:"ما أفضل هدية مخصصة؟" }],
    design:   [{ label:"🎨 شعار", text:"صمم لي شعار احترافي" },{ label:"👕 تيشرت", text:"تصميم تيشرت أزرق" },{ label:"📋 بوستر", text:"بوستر ترويجي جذاب" }],
    checkout: [{ label:"🚚 التوصيل", text:"كم يستغرق التوصيل؟" },{ label:"💳 الدفع", text:"طرق الدفع؟" },{ label:"🎁 كود", text:"هل يوجد كود خصم؟" }],
    contact:  [{ label:"📞 تواصل", text:"كيف أتواصل؟" },{ label:"⏰ مواعيد", text:"أوقات العمل؟" }],
  };

  const CTX_SUGS = {
    products: [{ label:"💰 الأسعار", text:"كم أسعار المنتجات؟" },{ label:"🚚 التوصيل", text:"كيف يتم التوصيل؟" },{ label:"🛒 اطلب", text:"كيف أضيف للسلة؟" }],
    prices:   [{ label:"🛒 اطلب الآن", text:"كيف أكمل الطلب؟" },{ label:"🎁 خصم؟", text:"هل يوجد كود خصم؟" }],
    design:   [{ label:"🎨 الاستوديو", text:"كيف أفتح الاستوديو؟" },{ label:"📥 تحميل", text:"كيف أحمل التصميم؟" }],
    printing: [{ label:"💰 أسعار الطباعة", text:"كم أسعار الطباعة؟" },{ label:"⏱️ الوقت", text:"كم يستغرق الطلب؟" }],
    order:    [{ label:"🚚 التوصيل", text:"كم يستغرق التوصيل؟" },{ label:"🔄 تعديل", text:"أقدر أعدل طلبي؟" }],
    gift:     [{ label:"🎁 هدية مثالية", text:"ما أفضل هدية مخصصة؟" },{ label:"☕ كوب هدية", text:"أريد كوب هدية بتصميم خاص" }],
  };

  // ════════════════════════════════════════════════════════════
  // INTENT & SENTIMENT DETECTION
  // ════════════════════════════════════════════════════════════

  function detectIntent(text) {
    const n = normalizeAr(text);
    if (/(خصم|تخفيض|ريميز|remise|discount|promo|كود|code|كوبون|coupon|solde)/.test(n))  return "discount";
    if (/(سعر|اسعار|الاسعار|يكلف|بكم|بقداش|قداش|شحال|سومه|سومة|ثمن|price|prix|combien|tarif|how much)/.test(n)) return "price";
    if (/(صمم|تصميم|design|logo|شعار|اعمل لي|سويلي|ديرلي تصميم)/.test(n))         return "design";
    if (/(اطلب|نطلب|طلب|شري|نشري|نشتري|buy|commander|order|سله|سلة|panier)/.test(n)) return "order";
    if (/^(مرحبا|سلام|السلام|اهلا|هلا|صباح|مساء|واش راك|واش راكم|كيراك|لاباس|salut|bonjour|bonsoir|hello|hi|hey|cava|ça va|كيفاش)/.test(n)) return "greeting";
    if (/(شكرا|شكرًا|يعطيك الصحه|يعطيك الصحة|صحيت|بارك الله|merci|thanks|thank you|برشا|مشكور)/.test(n)) return "thanks";
    if (/(مشكلة|مشكله|مشكل|problem|probleme|خطا|خطأ|error|ما يخدمش|مايخدمش|ما يمشيش|bug)/.test(n))  return "issue";
    if (/(توصيل|تسليم|ليفريزون|يوصل|توصلني|delivery|livraison|شحن|expedition)/.test(n)) return "delivery";
    if (/(طباعه|طباعة|print|impression|dtg|dtf|uv|ليزر|حراري|تطريز|broderie)/.test(n)) return "printing";
    if (/(هديه|هدية|gift|cadeau|عيد|مناسبه|مناسبة)/.test(n))                          return "gift";
    if (/(تواصل|contact|واتساب|whatsapp|هاتف|نومرو|numero|رقمكم|phone|اتصل)/.test(n))   return "contact";
    if (/(منتج|منتجات|تبيعو|تبيعون|عندكم|تيشرت|هودي|كوب|قبعه|قبعة|كاب|حقيبه|حقيبة|product|produit)/.test(n)) return "product_info";
    return "general";
  }

  function detectSentiment(text) {
    const n = normalizeAr(text);
    if (/(ممتاز|رائع|شكرا|بارك|زوين|bravo|excellent|perfect)/.test(n))  return "positive";
    if (/(غالي|مشكلة|ما عجبنيش|سيء|لا|يغلط|bug)/.test(n))              return "negative";
    if (/(urgent|عاجل|ضروري|vite|besoin)/.test(n))                       return "urgent";
    return "neutral";
  }

  // ════════════════════════════════════════════════════════════
  // NUDGE (proactive popup)
  // ════════════════════════════════════════════════════════════

  function showNudge(msg, actionLabel, onAction) {
    const existing = document.getElementById("a3m-nudge");
    if (existing) existing.remove();

    const nudge = document.createElement("div");
    nudge.id = "a3m-nudge";
    nudge.style.cssText = `
      position:fixed;bottom:100px;right:24px;z-index:9998;
      background:var(--bg2,#111827);border:1px solid var(--gold,#c9a84c);
      border-radius:16px;padding:12px 16px;max-width:260px;
      box-shadow:0 8px 32px rgba(0,0,0,.5);
      animation:a3m-nudgeIn .35s cubic-bezier(.34,1.56,.64,1);
      font-family:'Cairo',sans-serif;direction:rtl;
    `;
    nudge.innerHTML = `
      <button style="position:absolute;top:6px;left:8px;background:none;border:none;color:#6b7280;cursor:pointer;font-size:14px;line-height:1;" onclick="this.parentElement.remove()">✕</button>
      <div style="font-size:13px;color:var(--txt,#fff);line-height:1.55;margin-bottom:8px">${msg}</div>
      <button style="background:var(--gold,#c9a84c);color:#111;border:none;padding:6px 14px;border-radius:20px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;"
        onclick="this.parentElement.remove();(${onAction.toString()})()">
        ${actionLabel} →
      </button>
    `;
    document.body.appendChild(nudge);
    setTimeout(() => nudge.remove(), 12000);
  }

  // ════════════════════════════════════════════════════════════
  // UTILS
  // ════════════════════════════════════════════════════════════

  function normalizeAr(t) {
    return String(t || "").toLowerCase()
      .replace(/[ًٌٍَُِّْـ]/g, "").replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه").replace(/ى/g, "ي")
      .replace(/(\p{L})\1{2,}/gu, "$1")          // «شكراااا» → «شكرا»
      .replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  }

  function escapeHTML(s) {
    return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  }

  function resolveRobotSrc() {
    if (_robotSrc) return _robotSrc;
    _robotSrc = "assets/images/Ai/robot.webp";
    return _robotSrc;
  }

  function makeAvatar() {
    const src = resolveRobotSrc();
    const av = document.createElement("div"); av.className = "a3m-msg-avatar";
    const img = document.createElement("img"); img.src = src; img.alt = BOT_NAME;
    img.onerror = () => { av.removeChild(img); av.textContent = FALLBACK_EMOJI; };
    av.appendChild(img); return av;
  }

  // ════════════════════════════════════════════════════════════
  // CHAT HISTORY
  // ════════════════════════════════════════════════════════════

  function saveCurrentChat() {
    if (state.history.length < 2) return;
    try {
      const saved = JSON.parse(localStorage.getItem("a3m_chat_history") || "[]");
      const preview = (state.history.find(m => m.role === "user")?.content || "محادثة").slice(0, 60);
      saved.unshift({ id: Date.now(), date: new Date().toLocaleDateString("ar-DZ"), preview, messages: state.history.slice(-20) });
      if (saved.length > MAX_SAVED_CHATS) saved.length = MAX_SAVED_CHATS;
      localStorage.setItem("a3m_chat_history", JSON.stringify(saved));
    } catch {}
  }

  function loadChatHistory() { try { return JSON.parse(localStorage.getItem("a3m_chat_history") || "[]"); } catch { return []; } }
  function deleteSavedChat(id) { try { const s = loadChatHistory().filter(c => c.id !== id); localStorage.setItem("a3m_chat_history", JSON.stringify(s)); renderHistoryPanel(); } catch {} }

  function restoreChat(entry) {
    state.history = entry.messages || []; state.hasGreeted = true;
    const msgs = document.getElementById("a3m-msgs"); if (!msgs) return;
    msgs.innerHTML = "";
    for (const m of state.history) {
      if (m.role === "user" || m.role === "assistant") {
        const c = String(m.content || "").replace(/\n?\[GENERATE_DESIGN:[\s\S]*?\]\s*$/, "").trim();
        if (c) appendMessage(m.role === "assistant" ? "bot" : "user", c);
      }
    }
    closeHistory(); scrollToBottom();
  }

  function renderHistoryPanel() {
    const panel = document.getElementById("a3m-history-panel"); if (!panel) return;
    const chats = loadChatHistory();
    if (!chats.length) { panel.innerHTML = `<div style="padding:24px;text-align:center;color:var(--txt3,#9ca3af);font-size:13px">📭 لا توجد محادثات محفوظة</div>`; return; }
    panel.innerHTML = chats.map(c => `
      <div class="a3m-hist-item">
        <div class="a3m-hist-info">
          <div class="a3m-hist-date">${escapeHTML(c.date)}</div>
          <div class="a3m-hist-preview">${escapeHTML(c.preview)}</div>
        </div>
        <div class="a3m-hist-actions">
          <button class="a3m-hist-restore" data-id="${c.id}">↩ استرجاع</button>
          <button class="a3m-hist-delete"  data-id="${c.id}">🗑</button>
        </div>
      </div>`).join("");
    panel.querySelectorAll(".a3m-hist-restore").forEach(btn => {
      btn.onclick = () => { const e = chats.find(c => c.id === Number(btn.dataset.id)); if (e) restoreChat(e); };
    });
    panel.querySelectorAll(".a3m-hist-delete").forEach(btn => {
      btn.onclick = () => deleteSavedChat(Number(btn.dataset.id));
    });
  }

  function openHistory()  { renderHistoryPanel(); document.getElementById("a3m-history-modal")?.classList.add("open"); }
  function closeHistory() { document.getElementById("a3m-history-modal")?.classList.remove("open"); }

  // ════════════════════════════════════════════════════════════
  // CSS
  // ════════════════════════════════════════════════════════════

  function ensureStyle() {
    if (document.getElementById("a3m-bot-styles")) return;
    const s = document.createElement("style"); s.id = "a3m-bot-styles";
    s.textContent = `
#a3m-bot-wrap{--b-acc:var(--accent,#2563eb);--b-acc2:color-mix(in srgb,var(--accent,#2563eb) 72%,#000);--b-bg:var(--bg,#0b0f19);--b-bg2:var(--bg2,#111827);--b-bg3:var(--bg3,#1f2937);--b-bd:var(--border,#2a2f3a);--b-txt:var(--txt,#fff);--b-txt2:var(--txt2,#d1d5db);--b-txt3:var(--txt3,#9ca3af);position:fixed;bottom:24px;right:24px;z-index:9999;font-family:'Cairo',sans-serif;direction:rtl;transition:right .2s,bottom .2s;}
#a3m-bot-wrap *{box-sizing:border-box}
#a3m-bot-trigger{width:62px;height:62px;border-radius:22px;background:linear-gradient(145deg,var(--b-acc),var(--b-acc2));border:none;cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 30px -6px color-mix(in srgb,var(--b-acc) 70%,transparent),0 2px 6px rgba(0,0,0,.25);transition:transform .25s cubic-bezier(.34,1.56,.64,1),border-radius .25s;position:relative;overflow:visible;user-select:none;-webkit-user-select:none;}
#a3m-bot-trigger:hover{transform:translateY(-3px) scale(1.04)}
#a3m-bot-trigger>img{width:44px;height:44px;object-fit:contain;display:block;pointer-events:none;filter:drop-shadow(0 2px 4px rgba(0,0,0,.25))}
#a3m-bot-trigger .a3m-fb{font-size:1.8rem;pointer-events:none}
#a3m-bot-trigger::after{content:'';position:absolute;bottom:3px;left:3px;width:12px;height:12px;border-radius:50%;background:#22c55e;border:2px solid var(--b-bg2)}
#a3m-bot-wrap.is-open #a3m-bot-trigger{border-radius:50%;transform:rotate(-8deg) scale(.92)}
#a3m-bot-badge{position:absolute;top:-6px;left:-6px;z-index:1;min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#ef4444;border:2px solid var(--b-bg2);font-size:11px;font-weight:800;color:#fff;display:flex;align-items:center;justify-content:center;}
#a3m-bot-trigger.dragging{cursor:grabbing!important;}
#a3m-drag-hint{position:absolute;bottom:72px;right:0;background:var(--b-bg2);border:1px solid var(--b-bd);color:var(--b-txt2);padding:5px 12px;border-radius:20px;font-size:11px;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .3s;}
#a3m-bot-trigger:active + #a3m-drag-hint{opacity:1}
#a3m-bot-tooltip{position:absolute;bottom:74px;right:0;background:var(--b-bg2);border:1px solid var(--b-bd);color:var(--b-txt);padding:11px 16px;border-radius:16px 16px 4px 16px;font-size:13px;font-weight:600;box-shadow:0 12px 32px -8px rgba(0,0,0,.45);cursor:pointer;width:max-content;max-width:250px;text-align:right;line-height:1.55;display:none;animation:a3m-pop .35s cubic-bezier(.34,1.56,.64,1);}
#a3m-bot-chat{position:absolute;bottom:78px;right:0;width:400px;height:min(640px,calc(100vh - 120px));background:var(--b-bg2);border:1px solid var(--b-bd);border-radius:24px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 30px 80px -20px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.03);transform:scale(.9) translateY(20px);transform-origin:bottom right;opacity:0;pointer-events:none;transition:transform .32s cubic-bezier(.34,1.3,.64,1),opacity .2s}
#a3m-bot-chat.open{transform:none;opacity:1;pointer-events:all}
.a3m-chat-header{position:relative;display:flex;align-items:center;gap:12px;padding:16px 16px 18px;background:linear-gradient(135deg,var(--b-acc),var(--b-acc2));color:#fff;flex-shrink:0;overflow:hidden}
.a3m-chat-header::before{content:'';position:absolute;width:180px;height:180px;border-radius:50%;background:rgba(255,255,255,.08);top:-90px;left:-40px}
.a3m-chat-header::after{content:'';position:absolute;width:90px;height:90px;border-radius:50%;background:rgba(255,255,255,.06);bottom:-50px;left:90px}
.a3m-chat-avatar{position:relative;width:46px;height:46px;border-radius:16px;background:rgba(255,255,255,.18);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;font-size:1.4rem;flex-shrink:0;z-index:1}
.a3m-chat-avatar img{width:36px;height:36px;object-fit:contain;display:block}
.a3m-chat-avatar::after{content:'';position:absolute;bottom:-2px;left:-2px;width:12px;height:12px;border-radius:50%;background:#22c55e;border:2px solid var(--b-acc)}
.a3m-chat-info{flex:1;min-width:0;z-index:1}.a3m-chat-name{font-size:16px;font-weight:800;color:#fff;letter-spacing:.2px}.a3m-chat-status{font-size:11.5px;color:rgba(255,255,255,.85);margin-top:1px}
.a3m-mode-badge{display:none}
.a3m-header-actions{display:flex;gap:4px;flex-shrink:0;z-index:1}
.a3m-hbtn{width:34px;height:34px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.14);border:none;color:#fff;cursor:pointer;border-radius:11px;transition:background .2s,transform .2s;padding:0}.a3m-hbtn:hover{background:rgba(255,255,255,.26)}.a3m-hbtn:active{transform:scale(.92)}
.a3m-hbtn svg,.a3m-send-btn svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#a3m-reco-strip{display:none;padding:10px 14px;gap:6px;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--b-bd);flex-shrink:0;align-items:center}
#a3m-reco-strip::-webkit-scrollbar{display:none}
#a3m-reco-strip.visible{display:flex;}
#a3m-reco-strip>span{font-size:11px;font-weight:700;color:var(--b-txt3);white-space:nowrap}
.a3m-reco-chip{background:color-mix(in srgb,var(--b-acc) 12%,transparent);border:1px solid color-mix(in srgb,var(--b-acc) 30%,transparent);color:var(--b-acc);padding:5px 12px;border-radius:999px;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;transition:.15s;font-family:inherit;}
.a3m-reco-chip:hover{background:var(--b-acc);color:#fff}
.a3m-messages{flex:1;overflow-y:auto;padding:16px 14px;display:flex;flex-direction:column;gap:12px;min-height:0;background:radial-gradient(circle at 100% 0,color-mix(in srgb,var(--b-acc) 7%,transparent),transparent 45%),var(--b-bg);scrollbar-width:thin;scrollbar-color:var(--b-bd) transparent;}
.a3m-messages::-webkit-scrollbar{width:5px}.a3m-messages::-webkit-scrollbar-thumb{background:var(--b-bd);border-radius:3px}
.a3m-msg{display:flex;gap:8px;align-items:flex-end;animation:a3m-fadeIn .3s ease both}.a3m-msg.bot{flex-direction:row}.a3m-msg.user{flex-direction:row-reverse}
.a3m-msg-avatar{width:28px;height:28px;border-radius:10px;background:linear-gradient(145deg,var(--b-acc),var(--b-acc2));display:flex;align-items:center;justify-content:center;font-size:.9rem;flex-shrink:0;overflow:hidden}
.a3m-msg-avatar img{width:22px;height:22px;object-fit:contain;display:block}
.a3m-bubble{max-width:82%;padding:11px 15px;border-radius:20px;font-size:13.5px;line-height:1.7;color:var(--b-txt);white-space:pre-wrap;word-break:break-word}
.a3m-msg.bot .a3m-bubble{background:var(--b-bg2);border:1px solid var(--b-bd);border-bottom-right-radius:6px;box-shadow:0 2px 10px -4px rgba(0,0,0,.25)}
.a3m-msg.user .a3m-bubble{background:linear-gradient(135deg,var(--b-acc),var(--b-acc2));border-bottom-left-radius:6px;color:#fff;box-shadow:0 6px 16px -8px var(--b-acc)}
.a3m-msg.bot .a3m-bubble strong{color:var(--b-acc);font-weight:800}
.a3m-msg.user .a3m-bubble strong{color:#fff}
.a3m-cursor{display:inline-block;width:2px;height:14px;background:var(--b-acc);margin-right:2px;animation:a3m-cur .65s infinite;vertical-align:middle}
@keyframes a3m-cur{0%,100%{opacity:1}50%{opacity:0}}
.a3m-typing-dots{display:flex;gap:4px;padding:4px 2px}.a3m-typing-dots i{width:7px;height:7px;border-radius:50%;background:var(--b-acc);opacity:.5;animation:a3m-dot 1.1s infinite}.a3m-typing-dots i:nth-child(2){animation-delay:.15s}.a3m-typing-dots i:nth-child(3){animation-delay:.3s}
.a3m-design-card{margin-top:10px;border:1px solid var(--b-bd);border-radius:16px;overflow:hidden}
.a3m-design-canvas{padding:18px;min-height:100px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:8px}
.a3m-design-title{font-size:20px;font-weight:800;line-height:1.2}.a3m-design-sub{font-size:11px;opacity:.75}
.a3m-design-actions{display:flex;gap:6px;padding:10px;background:var(--b-bg3)}
.a3m-design-btn{flex:1;padding:8px;border-radius:11px;font-size:12px;font-weight:700;cursor:pointer;border:none;font-family:inherit;transition:.2s}.a3m-design-btn.primary{background:var(--b-acc);color:#fff}.a3m-design-btn.gold{background:transparent;border:1.5px solid var(--b-acc);color:var(--b-acc)}
.a3m-btn-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;white-space:normal}
.a3m-btn-row .a3m-sug-btn{background:color-mix(in srgb,var(--b-acc) 10%,var(--b-bg2));border-color:color-mix(in srgb,var(--b-acc) 35%,transparent);color:var(--b-txt);font-weight:700}
.a3m-btn-row .a3m-sug-btn:hover:not(:disabled){background:var(--b-acc);color:#fff}
.a3m-btn-row .a3m-sug-btn.on{background:var(--b-acc);color:#fff}.a3m-btn-row .a3m-sug-btn:disabled:not(.on){opacity:.45;cursor:default}
.a3m-welcome{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px;white-space:normal}
.a3m-wcard{display:flex;flex-direction:column;align-items:flex-start;gap:3px;text-align:right;padding:11px 12px;border-radius:16px;border:1px solid var(--b-bd);background:var(--b-bg);color:var(--b-txt);cursor:pointer;font-family:inherit;transition:border-color .2s,transform .2s}
.a3m-wcard:hover{border-color:var(--b-acc);transform:translateY(-2px)}
.a3m-wcard b{font-size:12.5px;font-weight:800}.a3m-wcard small{font-size:10.5px;color:var(--b-txt3);line-height:1.45}.a3m-wcard .ic{font-size:18px;line-height:1}
.a3m-suggestions{display:flex;gap:6px;padding:10px 14px 4px;overflow-x:auto;scrollbar-width:none;flex-shrink:0;background:var(--b-bg2)}
.a3m-suggestions:empty{display:none}
.a3m-suggestions::-webkit-scrollbar{display:none}
.a3m-sug-btn{background:var(--b-bg2);border:1px solid var(--b-bd);color:var(--b-txt2);padding:7px 13px;border-radius:999px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit;transition:.18s;white-space:nowrap;flex-shrink:0}
.a3m-sug-btn:hover{background:var(--b-acc);border-color:var(--b-acc);color:#fff}
.a3m-input-area{display:flex;gap:8px;padding:10px 12px 12px;background:var(--b-bg2);flex-shrink:0;align-items:center}
.a3m-input-box{flex:1;display:flex;align-items:center;gap:6px;background:var(--b-bg);border:1.5px solid var(--b-bd);border-radius:18px;padding:3px 4px 3px 6px;transition:border-color .2s,box-shadow .2s}
.a3m-input-box:focus-within{border-color:var(--b-acc);box-shadow:0 0 0 4px color-mix(in srgb,var(--b-acc) 15%,transparent)}
.a3m-input{flex:1;min-width:0;background:transparent;border:none;color:var(--b-txt);padding:9px 10px;font-size:13.5px;font-family:inherit;outline:none;direction:rtl}.a3m-input::placeholder{color:var(--b-txt3)}.a3m-input:disabled{opacity:.5}
.a3m-send-btn{width:38px;height:38px;background:linear-gradient(145deg,var(--b-acc),var(--b-acc2));border:none;border-radius:14px;color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:transform .2s,opacity .2s}.a3m-send-btn:hover:not(:disabled){transform:scale(1.06)}.a3m-send-btn:disabled{opacity:.35;cursor:not-allowed}
.a3m-send-btn svg{transform:scaleX(-1)}
.a3m-foot{font-size:10px;color:var(--b-txt3);text-align:center;padding:0 12px 8px;background:var(--b-bg2)}
#a3m-history-modal{position:absolute;inset:0;background:var(--b-bg2);display:flex;flex-direction:column;opacity:0;pointer-events:none;transform:translateX(-18px);transition:.25s;z-index:10}
#a3m-history-modal.open{opacity:1;pointer-events:all;transform:translateX(0)}
.a3m-hist-header{display:flex;align-items:center;justify-content:space-between;padding:16px;background:linear-gradient(135deg,var(--b-acc),var(--b-acc2));color:#fff;flex-shrink:0}
.a3m-hist-title{font-size:15px;font-weight:800;color:#fff}
#a3m-history-panel{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;scrollbar-width:thin;background:var(--b-bg)}
.a3m-hist-item{display:flex;align-items:center;gap:10px;padding:11px 12px;background:var(--b-bg2);border:1px solid var(--b-bd);border-radius:14px;transition:.2s}.a3m-hist-item:hover{border-color:var(--b-acc)}
.a3m-hist-info{flex:1;min-width:0}.a3m-hist-date{font-size:10px;color:var(--b-txt3)}.a3m-hist-preview{font-size:12px;color:var(--b-txt2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.a3m-hist-actions{display:flex;gap:5px;flex-shrink:0}
.a3m-hist-restore{background:var(--b-acc);color:#fff;border:none;padding:5px 11px;border-radius:9px;font-size:11px;cursor:pointer;font-family:inherit;white-space:nowrap}
.a3m-hist-delete{background:transparent;color:var(--b-txt3);border:1px solid var(--b-bd);padding:5px 9px;border-radius:9px;font-size:11px;cursor:pointer;transition:.2s}.a3m-hist-delete:hover{color:#ef4444;border-color:#ef4444}
#a3m-design-context{display:none!important}
body.designer-open #a3m-bot-chat{height:min(560px,calc(100vh - 250px))}body.designer-open #a3m-bot-trigger{width:54px;height:54px;border-radius:18px}body.designer-open #a3m-bot-trigger>img{width:38px;height:38px}body.designer-open #a3m-bot-tooltip{display:none!important}
@keyframes a3m-nudgeIn{from{opacity:0;transform:translateY(16px) scale(.9)}to{opacity:1;transform:translateY(0) scale(1)}}
@keyframes a3m-pop{from{opacity:0;transform:translateY(8px) scale(.92)}to{opacity:1;transform:none}}
@keyframes a3m-dot{0%,100%{transform:translateY(0);opacity:.4}50%{transform:translateY(-4px);opacity:1}}
@keyframes a3m-fadeIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media(max-width:560px){
  #a3m-bot-wrap{right:14px;bottom:14px}
  #a3m-bot-chat{position:fixed;inset:auto 0 0 0;width:100vw;height:min(88vh,100dvh);border-radius:24px 24px 0 0;transform:translateY(100%);transform-origin:bottom center}
  #a3m-bot-chat.open{transform:none}
  #a3m-bot-wrap.is-open #a3m-bot-trigger{opacity:0;pointer-events:none}
  .a3m-bubble{max-width:88%}
}
@media(prefers-reduced-motion:reduce){#a3m-bot-wrap *{animation:none!important;transition:none!important}}
    `;
    document.head.appendChild(s);
  }

  // ════════════════════════════════════════════════════════════
  // BUILD HTML
  // ════════════════════════════════════════════════════════════

  const ICONS = {
    send:    '<svg viewBox="0 0 24 24"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/></svg>',
    close:   '<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    plus:    '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    history: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>',
  };

  function buildHTML() {
    if (document.getElementById("a3m-bot-wrap")) return;
    const src       = resolveRobotSrc();
    const modeLabel = settings.mode === "direct" ? "🟢 AI" : settings.mode === "proxy" ? "🟡 Proxy" : "🔵 محلي";
    const isLive    = settings.mode !== "local";
    const top       = Profile.topInterests(2);

    const wrap = document.createElement("div"); wrap.id = "a3m-bot-wrap";
    wrap.innerHTML = `
      <div id="a3m-drag-hint">📌 اسحبني لأي مكان</div>
      <div id="a3m-bot-tooltip">👋 أهلاً! أنا A3M Bot — اضغط لنتحدث 🎨</div>
      <div id="a3m-bot-chat" role="dialog" aria-modal="true">
        <div id="a3m-history-modal">
          <div class="a3m-hist-header">
            <span class="a3m-hist-title">📂 المحادثات المحفوظة</span>
            <button class="a3m-hbtn" id="a3m-hist-close" aria-label="رجوع">${ICONS.close}</button>
          </div>
          <div id="a3m-history-panel"></div>
        </div>
        <div class="a3m-chat-header">
          <div class="a3m-chat-avatar">
            <img src="${src}" alt="${BOT_NAME}" onerror="this.remove();this.parentElement.textContent='${FALLBACK_EMOJI}'">
          </div>
          <div class="a3m-chat-info">
            <div class="a3m-chat-name">${BOT_NAME}</div>
            <div class="a3m-chat-status">متصل الآن · يرد فوراً</div>
          </div>
          <span class="a3m-mode-badge ${isLive ? "live" : ""}">${modeLabel}</span>
          <div class="a3m-header-actions">
            <button class="a3m-hbtn" id="a3m-hist-btn"  title="المحادثات المحفوظة" aria-label="المحادثات المحفوظة">${ICONS.history}</button>
            <button class="a3m-hbtn" id="a3m-clear-btn" title="محادثة جديدة" aria-label="محادثة جديدة">${ICONS.plus}</button>
            <button class="a3m-hbtn" id="a3m-close-btn" title="إغلاق" aria-label="إغلاق">${ICONS.close}</button>
          </div>
        </div>
        <!-- Personalized recommendation strip -->
        <div id="a3m-reco-strip" class="${top.length ? "visible" : ""}"></div>
        <div class="a3m-messages" id="a3m-msgs" role="log" aria-live="polite"></div>
        <div class="a3m-suggestions" id="a3m-sugs"></div>
        <div class="a3m-input-area">
          <div class="a3m-input-box">
            <input class="a3m-input" id="a3m-input" placeholder="اكتب رسالتك… مثلاً: خلي التيشرت أسود" autocomplete="off" maxlength="600" aria-label="رسالتك"/>
            <button class="a3m-send-btn" id="a3m-send" type="button" aria-label="إرسال">${ICONS.send}</button>
          </div>
        </div>
        <div class="a3m-foot">A3M Bot يحسب، يقترح، ويعدّل تصميمك ✨</div>
      </div>
      <button id="a3m-bot-trigger" type="button" aria-label="فتح A3M Bot">
        <div id="a3m-bot-badge">1</div>
        <img src="${src}" alt="${BOT_NAME}" onerror="this.remove();document.getElementById('a3m-bot-trigger').insertAdjacentHTML('beforeend','<span class=a3m-fb>${FALLBACK_EMOJI}</span>')">
      </button>`;

    document.body.appendChild(wrap);

    // Build recommendation strip
    _buildRecoStrip();

    // Bind events
    const $ = id => document.getElementById(id);
    $("a3m-close-btn").addEventListener("click", toggleChat);
    $("a3m-clear-btn").addEventListener("click", clearChat);
    $("a3m-hist-btn").addEventListener("click", openHistory);
    $("a3m-hist-close").addEventListener("click", closeHistory);
    $("a3m-send").addEventListener("click", sendMessage);
    $("a3m-bot-tooltip").addEventListener("click", toggleChat);
    $("a3m-input").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } });

    // ✅ Drag system — trigger click only if not dragging
    const trigger = $("a3m-bot-trigger");
    Drag.bind(wrap, trigger);
    trigger.addEventListener("click", (e) => {
      if (!Drag.enabled) toggleChat();
    });

    buildDesignContextBadge();
    scheduleTooltip();
    detectDesignStudio();
  }

  function _buildRecoStrip() {
    const strip = document.getElementById("a3m-reco-strip"); if (!strip) return;
    const top = Profile.topInterests(3);
    if (!top.length && !Topics.top(1).length) return;

    const labels = {
      tshirt:  "👕 تيشرتات",   hoodie: "🧥 هوديات",
      mug:     "☕ أكواب",      hat:    "🧢 قبعات",
      bag:     "🎒 حقائب",     laser:  "🔍 نقش ليزر",
      designer:"🎨 تصميم",     buyer:  "🛒 تسوق",
    };

    const questions = {
      tshirt:   "أريد تصميم تيشرت",          hoodie: "أسعار الهوديات؟",
      mug:      "أريد كوب هدية",              hat:    "أنواع القبعات؟",
      bag:      "أريد حقيبة مخصصة",           laser:  "كم سعر النقش بالليزر؟",
      designer: "مساعدة في التصميم",          buyer:  "كيف أكمل طلبي؟",
    };

    strip.innerHTML = `<span style="font-size:10px;color:var(--txt3,#9ca3af);margin-left:4px">🎯 لك:</span>`;
    Topics.top(2).forEach(k => {
      const m = Topics.meta(k), chip = document.createElement("button");
      chip.className = "a3m-reco-chip"; chip.textContent = m.emoji + " تصاميم " + m.name.replace(/^ال/, "");
      chip.onclick = () => { if (!state.isOpen) toggleChat(); setTimeout(() => respond(() => recommend(k)), 300); };
      strip.appendChild(chip);
    });
    top.forEach(key => {
      if (!labels[key]) return;
      const chip = document.createElement("button");
      chip.className = "a3m-reco-chip";
      chip.textContent = labels[key];
      chip.onclick = () => { toggleChat(); setTimeout(() => sendText(questions[key] || key), 400); };
      strip.appendChild(chip);
    });

    strip.classList.toggle("visible", strip.children.length > 1);
  }

  function scheduleTooltip() {
    // Personalized tooltip based on profile
    const p = Profile.load();
    let msg = "👋 أهلاً! أنا A3M Bot — اضغط لنتحدث 🎨";
    const top = Profile.topInterests(1)[0];
    if (top === "tshirt")   msg = "👕 جاهز تصمم تيشرتك؟ تعال نساعدك!";
    else if (top === "mug") msg = "☕ كوب هدية مخصص؟ A3M Bot جاهز!";
    else if (Profile.isDesigner()) msg = "🎨 مصمم محترف؟ عندنا أدوات تناسبك!";
    else if (Profile.isBuyer())    msg = "🛒 مرحباً بعودتك! جاهزين نكمل طلبك.";

    const tt = document.getElementById("a3m-bot-tooltip");
    if (tt) tt.textContent = msg;

    setTimeout(() => {
      if (state.isOpen) return;
      if (tt) { tt.style.display = "block"; setTimeout(() => { if (!state.isOpen) tt.style.display = "none"; }, 6000); }
    }, 5000);
  }

  function buildDesignContextBadge() {
    if (document.getElementById("a3m-design-context")) return;
    const b = document.createElement("div"); b.id = "a3m-design-context";
    b.innerHTML = `🧠 وضع التصميم: <span>جاهز</span>`;
    b.addEventListener("click", openStudio);
    document.body.appendChild(b);
    // ✅ Position badge relative to bot icon on every frame
    _tickContextBadge();
  }

  function _tickContextBadge() {
    const badge = document.getElementById("a3m-design-context");
    if (!badge) return;
    const wrap = document.getElementById("a3m-bot-wrap");
    if (wrap) {
      // Read computed position of wrap (supports drag)
      const r = wrap.getBoundingClientRect();
      const W = window.innerWidth, H = window.innerHeight;
      // Place badge just above the bot icon, right-aligned to it
      const badgeW = badge.offsetWidth || 180;
      const right  = W - r.right;
      const bottom = H - r.top + 10;
      badge.style.right  = Math.max(8, right)  + "px";
      badge.style.bottom = Math.min(H - 60, bottom) + "px";
    }
    if (badge.style.display !== "none") requestAnimationFrame(_tickContextBadge);
  }

  function updateDesignContextBadge(t) {
    const sp = document.querySelector("#a3m-design-context span");
    if (sp) sp.textContent = t || (window.A3MDesignerAI ? "جاهز" : "—");
  }

  // ════════════════════════════════════════════════════════════
  // CHAT CONTROLS
  // ════════════════════════════════════════════════════════════

  function toggleChat() {
    state.isOpen = !state.isOpen;
    const chat  = document.getElementById("a3m-bot-chat");
    const tt    = document.getElementById("a3m-bot-tooltip");
    const badge = document.getElementById("a3m-bot-badge");
    document.getElementById("a3m-bot-wrap")?.classList.toggle("is-open", state.isOpen);
    if (state.isOpen) {
      chat?.classList.add("open");
      if (tt)    tt.style.display = "none";
      if (badge) badge.style.display = "none";
      if (!state.hasGreeted) greetUser();
      _buildRecoStrip(); // refresh personalized strip
      setTimeout(scrollToBottom, 150);
      setTimeout(() => document.getElementById("a3m-input")?.focus(), 320);
    } else {
      saveCurrentChat();
      chat?.classList.remove("open");
      closeHistory();
    }
  }

  function clearChat() {
    saveCurrentChat();
    state.history = []; state.hasGreeted = false; state.lastSpec = null;
    const m = document.getElementById("a3m-msgs"), s = document.getElementById("a3m-sugs");
    if (m) m.innerHTML = ""; if (s) s.innerHTML = "";
    setTimeout(greetUser, 180);
  }

  function greetUser() {
    state.hasGreeted = true;
    const fav = Topics.top(1)[0];
    let greeting = Profile.isNewVisitor()
      ? "أهلاً بك في **A3M Print** 👋\nأنا A3M Bot، أساعدك تصمم وتحسب وتطلب. وش تحب نسوي؟"
      : "أهلاً من جديد 👋\nوش نسوي اليوم؟";
    if (fav) greeting += `\n\n${Topics.meta(fav).emoji} عندي تصاميم على ذوقك في ${Topics.meta(fav).name}.`;
    if (designerOpen()) greeting = "🎨 **المصمم مفتوح**\nقل لي وش أغيّر، مثل «خلي النص أحمر» أو «احذف القلب» أو «غير التصميم إلى أنمي».";

    const cards = designerOpen() ? [
      { ic: "✏️", t: "أضف نص", d: "اسمك أو أي عبارة", say: "ضيف نص «اكتب اسمك هنا»" },
      { ic: "🎨", t: "لون المنتج", d: "خليه أسود", say: "خلي المنتج أسود" },
      { ic: "💡", t: "اقترح تصميم", d: "على ذوقك", say: fav ? "غير التصميم إلى " + Topics.meta(fav).name : "اقترح لي تصميم" },
      { ic: "↩️", t: "تراجع", d: "ألغِ آخر تعديل", say: "تراجع" },
    ] : [
      { ic: "🎨", t: "صمّم منتجك", d: "تيشرت، هودي، كوب…", run: () => openStudio() },
      { ic: "💡", t: "اقترح لي", d: "تصاميم على ذوقك", say: "اقترح لي تصميم" },
      { ic: "🧮", t: "احسب لي", d: "خصم، نسبة، معادلة", say: "كيف أستعمل الحاسبة؟" },
      { ic: "📦", t: "تتبع طلبي", d: "برقم الطلب", say: "أبي أتتبع طلبي" },
    ];

    setTimeout(() => {
      const m = appendMessage("bot", greeting);
      if (m) {
        const g = document.createElement("div"); g.className = "a3m-welcome";
        cards.forEach(c => {
          const b = document.createElement("button"); b.type = "button"; b.className = "a3m-wcard";
          b.innerHTML = `<span class="ic">${c.ic}</span><b>${escapeHTML(c.t)}</b><small>${escapeHTML(c.d)}</small>`;
          b.onclick = () => { if (state.isTyping) return; c.run ? c.run() : sendText(c.say); };
          g.appendChild(b);
        });
        m.bubble.appendChild(g);
      }
      showSuggestions(null);
    }, 250);
  }

  function showSuggestions(ctxKey) {
    const c = document.getElementById("a3m-sugs"); if (!c) return;
    const list = ctxKey && CTX_SUGS[ctxKey]
      ? CTX_SUGS[ctxKey]
      : buildPersonalizedSugs();
    c.innerHTML = "";
    for (const s of list) {
      const btn = document.createElement("button");
      btn.className = "a3m-sug-btn"; btn.textContent = s.label;
      btn.onclick = () => sendText(s.text);
      c.appendChild(btn);
    }
  }

  function scrollToBottom() { const m = document.getElementById("a3m-msgs"); if (m) m.scrollTop = m.scrollHeight; }

  function appendMessage(role, content) {
    const msgs = document.getElementById("a3m-msgs"); if (!msgs) return null;
    const w = document.createElement("div"); w.className = `a3m-msg ${role}`;
    if (role === "bot") w.appendChild(makeAvatar());
    const b = document.createElement("div"); b.className = "a3m-bubble";
    b.innerHTML = parseMarkup(String(content || "")); w.appendChild(b);
    msgs.appendChild(w); scrollToBottom();
    return { wrapper: w, bubble: b };
  }

  function parseMarkup(t) {
    return escapeHTML(t)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(/\n/g, "<br>");
  }

  function showTyping() {
    const msgs = document.getElementById("a3m-msgs");
    if (!msgs || document.getElementById("a3m-typing")) return;
    const w = document.createElement("div"); w.className = "a3m-msg bot"; w.id = "a3m-typing"; w.appendChild(makeAvatar());
    const b = document.createElement("div"); b.className = "a3m-bubble";
    b.innerHTML = `<div class="a3m-typing-dots"><i></i><i></i><i></i></div>`;
    w.appendChild(b); msgs.appendChild(w); scrollToBottom();
  }

  function removeTyping() { document.getElementById("a3m-typing")?.remove(); }

  function streamText(bubble, fullText, onDone) {
    const words = fullText.split(/(\s+)/); let i = 0, displayed = "";
    bubble.innerHTML = '<span class="a3m-cursor"></span>';
    function step() {
      if (i >= words.length) { bubble.innerHTML = parseMarkup(displayed); if (onDone) onDone(); return; }
      displayed += words[i++];
      bubble.innerHTML = parseMarkup(displayed) + '<span class="a3m-cursor"></span>';
      scrollToBottom();
      setTimeout(step, 18 + Math.random() * 18);
    }
    step();
  }

  // ════════════════════════════════════════════════════════════
  // SEND MESSAGE
  // ════════════════════════════════════════════════════════════

  function sendMessage() {
    const input = document.getElementById("a3m-input"); if (!input) return;
    const text = input.value.trim(); if (!text || state.isTyping) return;
    input.value = ""; sendText(text);
  }

  async function sendText(text) {
    if (!text?.trim() || state.isTyping) return;
    const sugs = document.getElementById("a3m-sugs"); if (sugs) sugs.innerHTML = "";
    appendMessage("user", text);
    state.history.push({ role: "user", content: text });
    state.isTyping = true;

    // 🧠 Track intent for personalization
    const intent = detectIntent(text);
    const intentToInterest = { product_info:"viewed_product", gift:"gift", printing:"printing", design:"designer", order:"buyer" };
    if (intentToInterest[intent]) Profile.addInterest(intentToInterest[intent], 2);
    const learned = learnFromText(text);

    const sendBtn = document.getElementById("a3m-send"), input = document.getElementById("a3m-input");
    if (sendBtn) sendBtn.disabled = true;
    if (input)   input.disabled   = true;
    showTyping();

    // 1) أدوات محلية: أوامر المصمم، الحساب، المفضلة، الاقتراحات (فورية ومجانية)
    let local = null;
    try { local = await localTools(text, learned); } catch (e) { console.warn("A3M local tools:", e); }

    // 2) الذكاء الاصطناعي (لو مفعّل)
    let reply = "";
    if (!local) {
      if      (settings.mode === "direct" && settings.apiKey && IS_DEV_HOST)  { try { reply = await callDirectAI(text); } catch (e) { console.warn("Direct AI:", e.message); } }
      else if (settings.mode === "proxy"  && settings.proxyUrl){ try { reply = await callProxyAI(text);  } catch (e) { console.warn("Proxy AI:",  e.message); } }
      else if (settings.mode === "auto") {
        if (settings.apiKey && IS_DEV_HOST) try { reply = await callDirectAI(text); } catch {}
        if (!reply && settings.proxyUrl) try { reply = await callProxyAI(text); } catch {}
      }
    }

    // 3) الردود المحلية (لو ما في ذكاء اصطناعي أو تعطّل)
    let buttons = [];
    if (local) { reply = local.text; buttons = local.buttons || []; }
    else if (!reply) {
      const l = localSmartReply(text, intent);
      reply = l.text; buttons = l.buttons || [];
      if (l.designSpec) reply += `\n[GENERATE_DESIGN:${JSON.stringify(l.designSpec)}]`;
    } else {
      // الذكاء الاصطناعي طلب تعديل التصميم
      const acts = extractActions(reply);
      if (acts && acts.length) {
        const r = await runDesignerActions(acts);
        reply = reply.replace(/\[ACTIONS:[\s\S]*?\]\s*\]/, "").trim();
        if (r.text) reply = (reply ? reply + "\n\n" : "") + r.text;
        buttons = r.buttons || [];
      }
    }

    const cleanReply = String(reply).replace(/\n?\[GENERATE_DESIGN:[\s\S]*?\]\s*$/, "").replace(/\[ACTIONS:[\s\S]*?\]\s*\]/, "").trim();
    removeTyping();
    state.history.push({ role: "assistant", content: cleanReply });

    const ctxKey = detectCtxKey(cleanReply + " " + text);
    const bubble = await renderBotReply({ text: cleanReply, buttons });
    const spec = parseAndApplyDesign(reply);
    if (spec) bubble.appendChild(buildDesignCard(spec));
    state.isTyping = false;
    if (sendBtn) sendBtn.disabled = false;
    if (input)   { input.disabled = false; setTimeout(() => input.focus(), 80); }
    if (!buttons.length) setTimeout(() => showSuggestions(ctxKey), 400);
  }

  // ════════════════════════════════════════════════════════════
  // AI CALLS
  // ════════════════════════════════════════════════════════════

  async function callDirectAI(userText) {
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), settings.timeoutMs);
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": settings.apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({ model: settings.model, system: buildSystemPrompt(), max_tokens: 1000, messages: state.history.slice(-14).filter(m => m.role === "user" || m.role === "assistant") }),
      signal: ctrl.signal,
    }).finally(() => clearTimeout(t));
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e?.error?.message || `HTTP ${res.status}`); }
    const d = await res.json();
    const txt = d.content?.find(b => b.type === "text")?.text;
    if (!txt) throw new Error("Empty response");
    return txt;
  }

  async function callProxyAI(userText) {
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), settings.timeoutMs);
    const res = await fetch(settings.proxyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // التعليمات تنكتب على السيرفر؛ نرسل بس المحادثة وملخص وضع الزبون
      body: JSON.stringify({ messages: state.history.slice(-14).filter(m => m.role === "user" || m.role === "assistant"), context: buildContext() }),
      signal: ctrl.signal,
    }).finally(() => clearTimeout(t));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const d = await res.json();
    const txt = extractReply(d); if (!txt) throw new Error("Empty proxy");
    return txt;
  }

  function extractReply(d) {
    if (!d) return "";
    if (typeof d === "string") return d;
    if (d.reply) return String(d.reply);
    if (d.output_text) return String(d.output_text);
    if (Array.isArray(d.content)) { const f = d.content.find(x => typeof x?.text === "string"); if (f) return f.text; }
    if (Array.isArray(d.choices)) { const t = d.choices[0]?.message?.content || d.choices[0]?.text; if (typeof t === "string") return t; }
    return "";
  }

  function detectCtxKey(text) {
    const n = normalizeAr(text);
    if (/(منتج|تيشرت|هودي|كوب|قبعه|mug|starbucks)/.test(n)) return "products";
    if (/(سعر|دج|تكلف)/.test(n))                           return "prices";
    if (/(تصميم|لون|شعار|generate)/.test(n))                return "design";
    if (/(طباعه|dtg|uv|ليزر)/.test(n))                     return "printing";
    if (/(طلب|سله|checkout)/.test(n))                       return "order";
    if (/(هدية|gift|cadeau)/.test(n))                       return "gift";
    return null;
  }

  function parseAndApplyDesign(reply) {
    const m = String(reply || "").match(/\[GENERATE_DESIGN:({[\s\S]*?})\]/);
    if (!m) return null;
    try {
      const spec = JSON.parse(m[1]); state.lastSpec = spec;
      if (window.A3MDesignerAI?.applyDesignSpec) { window.A3MDesignerAI.applyDesignSpec(spec, { source: "chat" }); updateDesignContextBadge("تم إنشاء تصميم ✓"); }
      Profile.addInterest("designer", 3);
      const p = Profile.load(); p.designCount++; Profile.save();
      return spec;
    } catch { return null; }
  }

  function buildDesignCard(spec) {
    const card = document.createElement("div"); card.className = "a3m-design-card";
    const cv = document.createElement("div"); cv.className = "a3m-design-canvas";
    cv.style.cssText = `background:linear-gradient(135deg,${spec.bg || "#0b0f19"},${spec.color || "#2563eb"}33);color:${spec.textColor || "#fff"}`;
    const ti = document.createElement("div"); ti.className = "a3m-design-title"; ti.textContent = spec.title || "A3M Design";
    const su = document.createElement("div"); su.className = "a3m-design-sub";   su.textContent = spec.subtitle || "اقتراح من A3M Bot";
    cv.append(ti, su);
    const ac = document.createElement("div"); ac.className = "a3m-design-actions";
    const b1 = document.createElement("button"); b1.className = "a3m-design-btn primary"; b1.textContent = "🎨 افتح الاستوديو"; b1.onclick = openStudio;
    const b2 = document.createElement("button"); b2.className = "a3m-design-btn gold";    b2.textContent = "✨ طبّق التصميم";
    b2.onclick = () => {
      if (window.A3MDesignerAI?.applyDesignSpec) { window.A3MDesignerAI.applyDesignSpec(spec, { source: "chat" }); state.lastSpec = spec; updateDesignContextBadge("تم التطبيق ✓"); b2.textContent = "✅ تم التطبيق"; b2.disabled = true; }
      else openStudio();
    };
    ac.append(b1, b2); card.append(cv, ac); return card;
  }

  function openStudio() {
    if (state.isOpen) toggleChat();
    if (typeof window.openModePicker === "function") { window.openModePicker(); return; }
    if (typeof window.openDesigner   === "function") { window.openDesigner("scratch"); return; }
    window.location.hash = "#products";
  }

  function detectDesignStudio() {
    const obs = new MutationObserver(() => {
      const vis = document.getElementById("designerModal")?.classList.contains("open");
      const b   = document.getElementById("a3m-design-context");
      if (b) {
        b.style.display = vis ? "block" : "none";
        if (vis) _tickContextBadge(); // restart position tracking
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  // ════════════════════════════════════════════════════════════
  // 🔥 LOCAL SMART REPLY — enhanced with intent + sentiment
  // ════════════════════════════════════════════════════════════

  function localSmartReply(text, intent) {
    const n   = normalizeAr(text);
    const sen = detectSentiment(text);
    const p   = Profile.load();
    const top = Profile.topInterests(1)[0];

    // Greetings — personalized
    if (intent === "greeting" || /(السلام|مرحبا|اهلا|سلام|bonjour|hello|hi\b|hey\b)/i.test(n)) {
      if (Profile.isReturning()) {
        const prod = { tshirt:"التيشرتات", mug:"الأكواب", hoodie:"الهوديات", hat:"القبعات" }[top];
        return { text: `أهلاً بعودتك! 👋 رأيت اهتمامك بـ **${prod || "منتجاتنا"}** — هل تريد مواصلة من حيث توقفنا؟` };
      }
      return { text: "أهلاً وسهلاً! 👋 كيف أساعدك اليوم؟\n\n• 🛍️ المنتجات\n• 🎨 التصميم\n• 💰 الأسعار\n• 🖨️ الطباعة" };
    }

    // Thanks
    if (intent === "thanks") return { text: "العفو! 😊 أنا دائماً هنا إذا احتجت أي شيء." };

    // Gift recommendations — personalized
    if (intent === "gift" || /(هدية|gift|cadeau|عيد|مناسبة)/.test(n)) {
      return { text: "🎁 أفضل هدايا مخصصة:\n\n• **كوب سيراميك** بصورة أو اسم — 800دج\n• **تيشرت مخصص** بتصميمك — 1200دج\n• **قبعة بتطريز شعارك** — 1000دج\n• **مجموعة** (كوب + تيشرت) — 2500دج\n\nكل هدية تأتي مغلفة باحترافية 🎀\n\n💡 أي مناسبة تفكر فيها؟" };
    }

    // Products
    if (intent === "product_info" || /(ماذا تبيع|المنتجات|products|catalog)/i.test(n)) {
      return { text: "🛍️ منتجاتنا:\n\n• **تيشرتات** — قطن عالي الجودة\n• **هوديات** — مريحة وأنيقة\n• **أكواب سيراميك** — أبيض وأسود 330ml\n• **أكواب ستاربكس** — ورقية فاخرة\n• **قبعات** — Cap وBucket\n• **حقائب Tote**\n• **بطاقات أعمال** — ورق فاخر\n• **ملصقات** — مقاومة للماء\n• **طباعة A3/A4/A5**\n• **نقش ليزر** — معادن وخشب وأكريليك" };
    }

    // Mugs specific
    if (/(كوب|mug|starbucks|سيراميك)/i.test(n) && intent !== "design") {
      const mr = priceRanges().mug, mp = mr ? `**${mr.min}–${mr.max} دج**` : "شوفه في صفحة المنتجات";
      return { text: `☕ أكوابنا:\n\n• **كوب سيراميك أبيض** — 330ml، طباعة حرارية\n• **كوب سيراميك أسود** — 330ml، أنيق\n• **كوب ستاربكس ورقي أبيض** — حجم وسط\n• **كوب ستاربكس ورقي أسود** — حجم وسط\n\n💰 السعر: ${mp}\n✦ أفضل هدية مخصصة لأي مناسبة 🎁\n\nتريد كوب بتصميم خاص؟` };
    }

    // Discounts — ما ننشر الأكواد هنا
    if (intent === "discount" || /(خصم|discount|promo|كود|code)/i.test(n)) {
      return { text: "🎁 العروض:\n\n• خصم **20%** تلقائي لما طلبك يفوق 5000 دج\n• لو عندك كود خصم، اكتبه في صفحة الدفع ويتطبّق مباشرة 🛒\n• تابعنا على Instagram **@a3mprint** عشان توصلك العروض الجديدة أول بأول" };
    }

    // Prices — من الكتالوج الحقيقي
    if (intent === "price" || /(الاسعار|السعر|price|كم يكلف|combien|tarif)/i.test(n)) {
      const lines = priceLines();
      const ask = [["tshirt", /(تيشرت|تيشيرت|تريكو|t-?shirt|maillot)/], ["hoodie", /(هودي|sweat|hoodie)/], ["mug", /(كوب|فنجان|tasse|mug)/], ["hat", /(قبعه|كاب|كاسكيت|casquette|cap)/], ["bag", /(حقيبه|شنطه|sac|bag)/], ["paper", /(ورق|بوستر|poster|papier)/], ["laser", /(ليزر|ميداليه|laser)/]].find(([, re]) => re.test(n));
      const pr = ask && priceRanges()[ask[0]];
      if (pr) return { text: `💰 سعر **${CAT_AR[ask[0]]}**: ${pr.min === pr.max ? pr.min : "من " + pr.min + " إلى " + pr.max} دج حسب الموديل\n\n✦ خصم **20%** تلقائي لما طلبك يفوق 5000 دج\n💡 تبي أحسب لك كمية؟ اكتب مثلاً «3 × ${pr.min}»`, buttons: [{ label: "🎨 صمّم " + CAT_AR[ask[0]], run: () => openDesignerAndWait(ask[0]) }] };
      return { text: "💰 أسعارنا الحالية:\n\n" + (lines || "تلقاها في صفحة المنتجات 🛍️") + "\n\n✦ خصم **20%** تلقائي لما طلبك يفوق 5000 دج\n\n💡 تقدر تسألني أحسب لك، مثلاً: «3 تيشرتات بـ 950 بخصم 20%»" };
    }

    // Printing types
    if (intent === "printing" || /(طباعة|dtg|uv|حراري|تطريز|ليزر|فينيل|offset|silk)/i.test(n)) {
      return { text: "🖨️ أنواع الطباعة:\n\n• **حرارية** — للأقمشة، ألوان زاهية\n• **تطريز** — قبعات وبولو، متين\n• **DTG** — رقمية مباشرة، تفاصيل عالية\n• **UV** — أسطح صلبة (أكواب، أكريليك)\n• **ليزر** — معادن وخشب وزجاج\n• **فينيل** — حروف وأرقام دقيقة\n• **سيلك سكرين** — للكميات الكبيرة\n• **أوفست** — ورق وكروت احترافية" };
    }

    // Delivery
    if (intent === "delivery" || /(توصيل|delivery|livraison|شحن)/i.test(n)) {
      return { text: "🚚 التوصيل:\n\n• جميع ولايات الجزائر الـ 58\n• **3–7 أيام** عمل\n• دفع عند الاستلام ✅\n• تأكيد الطلب خلال 24 ساعة\n• تتبع الشحنة عبر WhatsApp" };
    }

    // Contact
    if (intent === "contact" || /(تواصل|contact|whatsapp|واتساب|هاتف)/i.test(n)) {
      return { text: "📞 تواصل معنا:\n\n• **WhatsApp**: wa.me/213550901872\n• **البريد**: contact@a3mprint.dz\n• **Instagram**: @a3mprint\n• **أوقات العمل**: الأحد–الجمعة، 8ص–6م\n\nنرد خلال ساعة 🕐" };
    }

    // Design request
    if (intent === "design" || /صمم|تصميم|design|logo|شعار|اعمل|سويلي/i.test(n)) {
      const spec = buildDesignSpec(text);
      // Update profile
      Profile.addInterest("designer", 4);
      return { text: spec._reply || "أكيد! جهزت لك تصميماً أولياً 🎨\nاضغط **طبّق التصميم** أو **افتح الاستوديو** لتخصيصه.", designSpec: spec };
    }

    // Order process
    if (intent === "order" || /(طلب|اطلب|اشتري|buy|commander)/i.test(n)) {
      return { text: "✅ لإتمام طلبك:\n\n1. أضف المنتجات للسلة 🛒\n2. اضغط **إتمام الطلب**\n3. أدخل اسمك، هاتفك، عنوانك\n4. اختر الدفع عند الاستلام أو بريدي موب / CCP\n5. سنتواصل معك خلال **24 ساعة** ✓\n\nهل تحتاج مساعدة في خطوة معينة؟" };
    }

    // Studio
    if (/(استوديو|studio|designer|canvas)/i.test(n)) {
      return { text: "🎨 استوديو A3M:\n\n• نصوص بـ 10+ خطوط احترافية\n• رفع صورك الخاصة\n• أشكال جاهزة وألوان\n• معاينة 3D على المنتج\n• تحميل PNG/SVG\n• ذكاء اصطناعي يساعدك في التصميم\n\nاضغط **ابدأ التصميم** في الشريط العلوي!" };
    }

    // Urgent sentiment
    if (sen === "urgent") return { text: "🚨 فهمت أن الأمر عاجل!\n\nتواصل مباشرة عبر **WhatsApp**: wa.me/213550901872\nسنرد في أقل من 30 دقيقة ⚡" };

    // Negative — handle complaint
    if (sen === "negative") return { text: "آسف على الإزعاج 😔\n\nيرجى تواصل مع فريقنا مباشرة لحل المشكلة:\n• **WhatsApp**: wa.me/213550901872\n• نضمن حل مشكلتك خلال 24 ساعة ✓" };

    // Default — personalized based on top interest
    const topRecs = {
      tshirt:   "👕 اقترح عليك تيشرت مخصص!\nسعره يبدأ من **1200 دج** — ما رأيك نصمم واحد معاً؟",
      mug:      "☕ لديك ذوق رائع في الأكواب!\nكوب سيراميك بتصميمك من **800 دج** فقط.",
      hoodie:   "🧥 الهوديات المخصصة شائعة جداً!\nسعر يبدأ من **2800 دج** مع طباعة احترافية.",
      designer: "🎨 أنت مصمم محترف!\nجرب الاستوديو الجديد — فيه أدوات متقدمة.",
    };

    if (top && topRecs[top]) return { text: topRecs[top] };
    const tTop = Topics.top(1)[0];
    if (tTop) return recommend(tTop, "ما فهمت قصدك تماماً 🙏 بس عندي لك شي على ذوقك:");

    return { text: "أقدر أساعدك في:\n• 🛍️ **المنتجات والأسعار**\n• 🎨 **التصميم**: افتح المصمم وقل لي «احذف النص» أو «خلي التيشرت أسود»\n• 🧮 **الحساب**: «1500 بخصم 15%» أو «2x+3=11»\n• 💡 **اقتراحات على ذوقك**: قل لي وش تحب (أنمي، رياضة…)\n• 🚚 **التوصيل**\n\nما الذي يهمك؟ ✨" };
  }

  function pickColors(t) {
    const n = normalizeAr(t);
    if (/(احمر|red|rouge)/.test(n))       return { fg:"#fff", accent:"#ef4444", bg:"#2a0f12" };
    if (/(اخضر|green|vert)/.test(n))      return { fg:"#fff", accent:"#22c55e", bg:"#0f2416" };
    if (/(بنفسجي|purple|violet)/.test(n)) return { fg:"#fff", accent:"#7c3aed", bg:"#140f24" };
    if (/(ذهبي|gold|or)/.test(n))         return { fg:"#111", accent:"#c9a84c", bg:"#f5efe0" };
    if (/(اسود|black|noir|dark)/.test(n)) return { fg:"#fff", accent:"#374151", bg:"#0b0f19" };
    if (/(وردي|pink|rose)/.test(n))       return { fg:"#fff", accent:"#ec4899", bg:"#26101f" };
    if (/(ازرق|blue|bleu)/.test(n))       return { fg:"#fff", accent:"#2563eb", bg:"#0b0f19" };
    if (/(برتقالي|orange)/.test(n))       return { fg:"#fff", accent:"#f97316", bg:"#1f0f00" };
    return { fg:"#fff", accent:"#2563eb", bg:"#0b0f19" };
  }

  function buildDesignSpec(prompt) {
    const n = normalizeAr(prompt), c = pickColors(prompt);
    const isLogo    = /(logo|شعار|براند|brand)/.test(n);
    const isCard    = /(كرت|business.?card|card)/.test(n);
    const isPoster  = /(poster|ملصق|banner|بوستر)/.test(n);
    const isTshirt  = /(تيشرت|tshirt|shirt|هودي|hoodie)/.test(n);
    const isMug     = /(كوب|mug)/.test(n);
    const type = isLogo?"logo":isCard?"card":isPoster?"poster":isTshirt?"tshirt":isMug?"mug":"text";
    const titles  = { logo:"YOUR BRAND", card:"BUSINESS CARD", poster:"SPECIAL DROP", tshirt:"A3M STYLE", mug:"COFFEE TIME", text:"A3M DESIGN" };
    const subs    = { logo:"Premium Print Studio", card:"Clean & Modern", poster:"Eye-catching", tshirt:"Custom Apparel", mug:"For coffee lovers", text:"Ready for print" };
    const replies = { logo:"تصميم شعار أولي جاهز! 🎨\n\n", card:"تصور كرت أعمال أنيق 💼\n\n", poster:"بوستر جذاب جاهز! 🌟\n\n" };
    return { type, color:c.accent, bg:c.bg, textColor:c.fg, title:titles[type]||"A3M DESIGN", subtitle:subs[type]||"Ready for print", _reply:replies[type]||"أكيد! جهزت لك تصميماً 🎨\n\n" };
  }

  // ════════════════════════════════════════════════════════════
  // INIT
  // ════════════════════════════════════════════════════════════

  function init() {
    ensureStyle();
    buildHTML();
    Tracker.start();
    loadPdFallback(); setTimeout(loadPdFallback, 4000);

    window.A3MBot = {
      toggleChat, clearChat, sendMessage, sendText, openStudio, openHistory, closeHistory,
      getProfile:    () => Profile.load(),
      getTopInterests: () => Profile.topInterests(5),
      setMode(m)    { settings.mode = m; localStorage.setItem("a3m_ai_mode", m); },
      setApiKey(k)  { settings.apiKey = k; localStorage.setItem("a3m_ai_key", k); },
      setProxyUrl(u){ settings.proxyUrl = u; localStorage.setItem("a3m_ai_proxy_url", u); },
      setModel(m)   { settings.model = m; localStorage.setItem("a3m_ai_model", m); },
      getLastDesign: () => state.lastSpec,
      showNudge,
      version: VERSION,
    };

    console.log(`✅ A3M Bot v${VERSION} — Mode: ${settings.mode} | Profile: ${Profile.topInterests(2).join(", ") || "new visitor"}`);
  }

  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", init); }
  else { init(); }

})();
