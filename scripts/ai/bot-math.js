// ================================================================
//  bot-math.js — حاسبة A3M Bot (بدون eval وبدون إنترنت)
//  • عمليات: 1500*3 ، (200+50)/5 ، 2^10 ، جذر 144
//  • نسب: 20% من 1500 ، كم نسبة 300 من 1200 ، 1500 + 19%
//  • تخفيضات: 3000 بخصم 15% ، خصم 20% ثم 10% على 5000
//  • معادلات من الدرجة 1 و 2: 2x+3=11 ، 3س - 4 = 2س + 1 ، x^2-5x+6=0
//  الواجهة: window.A3MMath.answer(text) → { text } أو null لو الرسالة مو حساب
// ================================================================
(function () {
  "use strict";

  // ── تنظيف النص: أرقام عربية، رموز، كلمات ──
  function normalize(t) {
    return String(t || "")
      .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
      .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
      .replace(/٫/g, ".").replace(/٬/g, "").replace(/٪/g, "%")
      .replace(/[×✕✖]/g, "*").replace(/÷/g, "/").replace(/[−–—]/g, "-")
      .replace(/²/g, "^2").replace(/³/g, "^3")
      .replace(/(\d),(\d{3})(?!\d)/g, "$1$2")          // 1,500 → 1500
      .replace(/\s+/g, " ").trim();
  }

  const fmt = (n) => {
    if (!isFinite(n)) return String(n);
    const r = Math.round(n * 1e6) / 1e6;
    return r.toLocaleString("en-US", { maximumFractionDigits: 6 });
  };
  const money = (n) => fmt(Math.round(n * 100) / 100);

  // ════════════════════════════════════════════════════════════
  // محلّل تعابير: يرجّع كثيرة حدود [c0, c1, c2] بمتغير واحد (x)
  // ════════════════════════════════════════════════════════════
  const VAR_RE = /^(x|y|س|ص|n)/i;

  function tokenize(s) {
    const out = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === " ") { i++; continue; }
      const num = /^\d+(\.\d+)?|^\.\d+/.exec(s.slice(i));
      if (num) { out.push({ t: "n", v: parseFloat(num[0]) }); i += num[0].length; continue; }
      if (/^(sqrt|جذر|√)/i.test(s.slice(i))) { const m = /^(sqrt|جذر|√)/i.exec(s.slice(i)); out.push({ t: "f", v: "sqrt" }); i += m[0].length; continue; }
      const v = VAR_RE.exec(s.slice(i));
      if (v) { out.push({ t: "x", v: v[0] }); i += v[0].length; continue; }
      if ("+-*/^()%".includes(c)) { out.push({ t: c }); i++; continue; }
      return null; // حرف غريب → مو تعبير رياضي
    }
    return out;
  }

  const P = {
    add(a, b) { const r = []; for (let i = 0; i < Math.max(a.length, b.length); i++) r[i] = (a[i] || 0) + (b[i] || 0); return r; },
    neg(a) { return a.map(x => -x); },
    mul(a, b) {
      const r = new Array(a.length + b.length - 1).fill(0);
      a.forEach((x, i) => b.forEach((y, j) => { r[i + j] += x * y; }));
      return P.trim(r);
    },
    trim(a) { a = a.slice(); while (a.length > 1 && Math.abs(a[a.length - 1]) < 1e-12) a.pop(); return a; },
    isConst(a) { return P.trim(a).length === 1; },
  };

  function parseExpr(tokens) {
    let i = 0, usedVar = null, ops = 0;
    const peek = () => tokens[i], eat = (t) => { if (tokens[i] && tokens[i].t === t) { i++; return true; } return false; };
    function fail() { throw new Error("syntax"); }

    function expr() {
      let a = term();
      while (peek() && (peek().t === "+" || peek().t === "-")) {
        const op = tokens[i++].t; ops++;
        const b = term();
        a = op === "+" ? P.add(a, b) : P.add(a, P.neg(b));
      }
      return a;
    }
    function term() {
      let a = unary();
      for (;;) {
        const t = peek();
        if (t && (t.t === "*" || t.t === "/")) {
          i++; ops++;
          const b = unary();
          if (t.t === "*") a = P.mul(a, b);
          else { if (!P.isConst(b)) fail(); if (b[0] === 0) throw new Error("div0"); a = a.map(x => x / b[0]); }
        } else if (t && (t.t === "n" || t.t === "x" || t.t === "(" || t.t === "f")) {
          a = P.mul(a, unary()); // ضرب ضمني: 2x ، 3(x+1)
        } else break;
      }
      return a;
    }
    function unary() {
      if (eat("-")) { ops++; return P.neg(unary()); }
      if (eat("+")) return unary();
      return power();
    }
    function power() {
      let a = postfix();
      if (eat("^")) {
        ops++;
        const e = unary();
        if (!P.isConst(e)) fail();
        const n = e[0];
        if (P.isConst(a)) a = [Math.pow(a[0], n)];
        else { if (!Number.isInteger(n) || n < 0 || n > 4) fail(); let r = [1]; for (let k = 0; k < n; k++) r = P.mul(r, a); a = r; }
      }
      return a;
    }
    function postfix() {
      let a = atom();
      while (peek() && peek().t === "%") { i++; ops++; a = a.map(x => x / 100); }
      return a;
    }
    function atom() {
      const t = tokens[i++];
      if (!t) fail();
      if (t.t === "n") return [t.v];
      if (t.t === "x") { usedVar = usedVar || t.v; return [0, 1]; }
      if (t.t === "(") { const a = expr(); if (!eat(")")) fail(); return a; }
      if (t.t === "f") {
        ops++;
        const a = (peek() && peek().t === "(") ? atom() : postfix();
        if (!P.isConst(a) || a[0] < 0) fail();
        return [Math.sqrt(a[0])];
      }
      fail();
    }
    const poly = expr();
    if (i !== tokens.length) fail();
    return { poly: P.trim(poly), usedVar, ops };
  }

  function evalSide(s) {
    const toks = tokenize(s);
    if (!toks || !toks.length) return null;
    try { return parseExpr(toks); } catch (e) { return e.message === "div0" ? { div0: true } : null; }
  }

  // ════════════════════════════════════════════════════════════
  // 1) معادلات
  // ════════════════════════════════════════════════════════════
  function solveEquation(t) {
    if ((t.match(/=/g) || []).length !== 1) return null;
    let [l, r] = t.split("=");
    // نحذف الكلمات قبل المعادلة: "حل المعادلة 2x+3=7"
    l = l.replace(/^.*?(?=[-+(\d.√xyسصn])/i, "");
    r = r.replace(/[؟?!.]+\s*$/, "").trim();
    const L = evalSide(l), R = evalSide(r);
    if (!L || !R || L.div0 || R.div0) return null;
    const v = L.usedVar || R.usedVar;
    if (!v) return null;
    const p = P.trim(P.add(L.poly, P.neg(R.poly)));
    const name = v;
    if (p.length > 3) return { text: "أقدر أحل المعادلات من الدرجة الأولى والثانية بس 🙏" };
    const [c, b, a] = [p[0] || 0, p[1] || 0, p[2] || 0];
    const eq = `${l.trim()} = ${r}`;
    if (p.length === 1) return { text: c === 0 ? `المعادلة ${eq} صحيحة لأي قيمة لـ ${name} ✅` : `المعادلة ${eq} ما لها حل ❌` };
    if (p.length === 2) {
      const x = -c / b;
      const steps = b === 1 ? "" : `• ننقل الأرقام لطرف و ${name} لطرف: ${fmt(b)}${name} = ${fmt(-c)}\n• نقسم على ${fmt(b)}\n\n`;
      return { text: `🧮 حل المعادلة ${eq}\n\n${steps}✅ **${name} = ${fmt(x)}**` };
    }
    const D = b * b - 4 * a * c;
    let res;
    if (D < -1e-12) res = `المميز Δ = ${fmt(D)} سالب، فما في حل حقيقي ❌`;
    else if (Math.abs(D) < 1e-12) res = `Δ = 0 ، حل واحد:\n\n✅ **${name} = ${fmt(-b / (2 * a))}**`;
    else {
      const s = Math.sqrt(D), x1 = (-b - s) / (2 * a), x2 = (-b + s) / (2 * a);
      res = `Δ = ${fmt(D)} موجب، حلّين:\n\n✅ **${name}₁ = ${fmt(Math.min(x1, x2))}** و **${name}₂ = ${fmt(Math.max(x1, x2))}**`;
    }
    return { text: `🧮 معادلة من الدرجة الثانية: ${eq}\n\n• a = ${fmt(a)} ، b = ${fmt(b)} ، c = ${fmt(c)}\n• Δ = b² − 4ac\n\n${res}` };
  }

  // ════════════════════════════════════════════════════════════
  // 2) نسب وتخفيضات (بالكلام)
  // ════════════════════════════════════════════════════════════
  const N = "(\\d+(?:\\.\\d+)?)";
  const PCT = "(\\d+(?:\\.\\d+)?)\\s*(?:%|بالمية|بالمئة|في المية|في المئة|percent|pour ?cent)";
  const DISC = "(?:خصم|تخفيض|تخفيظ|ريميز|remise|discount|off|promo|تنزيل)";

  function percentQuestions(t) {
    let m;
    // خصمين متتاليين: خصم 20% ثم 10% على 5000
    m = new RegExp(DISC + "\\s*" + PCT + "\\s*(?:ثم|وبعدين|و|then|puis|\\+)\\s*(?:خصم\\s*)?" + PCT + ".*?" + N, "i").exec(t)
      || new RegExp(N + ".*?" + DISC + "\\s*" + PCT + "\\s*(?:ثم|وبعدين|و|then|puis|\\+)\\s*(?:خصم\\s*)?" + PCT, "i").exec(t);
    if (m) {
      const nums = m.slice(1).map(Number);
      const [p1, p2, base] = /^\d/.test(m[0]) ? [nums[1], nums[2], nums[0]] : [nums[0], nums[1], nums[2]];
      const a1 = base * (1 - p1 / 100), a2 = a1 * (1 - p2 / 100);
      const total = (1 - a2 / base) * 100;
      return { text: `🧮 خصمين ورا بعض على ${money(base)}:\n\n• بعد ${fmt(p1)}%: ${money(a1)}\n• بعد ${fmt(p2)}%: **${money(a2)}**\n\nيعني الخصم الكلي ${fmt(total)}% (مو ${fmt(p1 + p2)}%) ووفّرت ${money(base - a2)} 💡` };
    }
    // السعر الأصلي قبل الخصم: صار 800 بعد خصم 20% كم كان؟
    m = new RegExp("(?:قبل الخصم|الأصلي|الاصلي|كم كان|original)", "i").test(t) && new RegExp(N + "\\D{0,30}?" + PCT, "i").exec(t);
    if (m) {
      const after = +m[1], p = +m[2];
      if (p >= 100) return null;
      return { text: `🧮 لو السعر بعد خصم ${fmt(p)}% صار ${money(after)}:\n\nالسعر الأصلي = ${money(after)} ÷ ${fmt(1 - p / 100)} = **${money(after / (1 - p / 100))}**` };
    }
    // سعر بخصم: 3000 بخصم 15% / خصم 15% على 3000 / 3000 - 15%
    m = new RegExp(N + "[^\\d%]{0,25}?" + DISC + "[^\\d]{0,8}" + PCT, "i").exec(t)
      || new RegExp(DISC + "[^\\d]{0,8}" + PCT + "[^\\d]{0,25}?" + N, "i").exec(t)
      || new RegExp("^\\D{0,20}?" + N + "\\s*-\\s*" + PCT + "\\s*[؟?]?$", "i").exec(t);
    if (m) {
      let base, p;
      if (new RegExp("^" + DISC, "i").test(m[0].trim())) { p = +m[1]; base = +m[2]; } else { base = +m[1]; p = +m[2]; }
      const off = base * p / 100;
      return { text: `🧮 ${money(base)} بخصم ${fmt(p)}%:\n\n• قيمة الخصم: ${money(off)}\n• السعر بعد الخصم: **${money(base - off)}**` };
    }
    // زيادة: 1500 + 19%
    m = new RegExp("^\\D{0,20}?" + N + "\\s*\\+\\s*" + PCT + "\\s*[؟?]?$", "i").exec(t);
    if (m) {
      const base = +m[1], p = +m[2], add = base * p / 100;
      return { text: `🧮 ${money(base)} + ${fmt(p)}%:\n\n• الزيادة: ${money(add)}\n• المجموع: **${money(base + add)}**` };
    }
    // كم نسبة A من B
    m = new RegExp("(?:نسبة|نسبه|كم بالمية|كم بالمئة|كم في المية|what percent(?:age)?(?: is)?|quel pourcentage)\\D{0,12}" + N + "\\s*(?:من|of|de|sur|على)\\s*" + N, "i").exec(t)
      || new RegExp(N + "\\s*(?:من|of|de|sur)\\s*" + N + "\\s*(?:كم|كام|شحال)\\s*(?:بالمية|بالمئة|نسبة|في المية|%)", "i").exec(t);
    if (m) {
      const a = +m[1], b = +m[2];
      if (b === 0) return { text: "ما نقدر نقسم على صفر 🙂" };
      return { text: `🧮 ${fmt(a)} من ${fmt(b)} = **${fmt(a / b * 100)}%**\n\n(${fmt(a)} ÷ ${fmt(b)} × 100)` };
    }
    // X% من Y
    m = new RegExp(PCT + "\\s*(?:من|of|de|du|des)\\s*" + N, "i").exec(t);
    if (m) {
      const p = +m[1], b = +m[2];
      return { text: `🧮 ${fmt(p)}% من ${fmt(b)} = **${fmt(b * p / 100)}**` };
    }
    return null;
  }

  // ════════════════════════════════════════════════════════════
  // 3) عملية حسابية عادية
  // ════════════════════════════════════════════════════════════
  const WORDS = /(كم|كام|شحال|يساوي|تساوي|يعطي|احسب(?:لي)?|حسب(?:لي)?|ابي|أبي|ابغى|أبغى|حاصل|ناتج|النتيجة|نتيجة|ممكن|لو سمحت|من فضلك|combien|fait|font|calcule|what(?:'s| is)?|calculate|equals?|بزاف|=)/gi;
  function arithmetic(t) {
    let s = t.replace(/(\d)\s*[xX]\s*(\d)/g, "$1*$2")     // 3 x 4
      .replace(/\s(ضرب|في)\s/g, " * ").replace(/\sزائد\s|\sزايد\s|\splus\s/gi, " + ")
      .replace(/\sناقص\s|\smoins\s|\sminus\s/gi, " - ").replace(/\s(على|تقسيم|قسمة)\s/g, " / ")
      .replace(WORDS, " ").replace(/[؟?!،,:]+/g, " ").trim();
    if (!/\d/.test(s)) return null;
    const r = evalSide(s);
    if (!r) return null;
    if (r.div0) return { text: "ما نقدر نقسم على صفر 🙂" };
    if (r.usedVar || r.ops === 0 || !P.isConst(r.poly)) return null;
    return { text: `🧮 ${s.replace(/\*/g, "×").replace(/\//g, "÷")} = **${fmt(r.poly[0])}**` };
  }

  function answer(text) {
    const t = normalize(text);
    if (!/\d/.test(t)) return null;
    if (t.length > 160) return null;
    return solveEquation(t) || percentQuestions(t) || arithmetic(t);
  }

  window.A3MMath = { answer, normalize };
})();
