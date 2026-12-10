// ============================================================
// 🏷️ المنتجات (للمالك والمدير): المنتجات والأسعار، الورق، وأسعار المصمم.
// كل التعديلات تبقى "مسودة" لين تضغط 💾، وبعدها تنكتب في Firestore
// catalog/main (الموقع يقرأ منه)، مع نسخة في catalogHistory تقدر ترجع لها.
// لو catalog/main ما انحفظ للحين، نبدأ من ملفات الموقع (scripts/data/*.json).
// المنتج ما ينحذف: ينخفي بس، عشان الطلبات القديمة تبقى تعرفه.
// ============================================================
import { h, $, clear, toast, errMsg, confirmBox, money, num, fmtAgo, toDate } from "./util.js";
import { state } from "./state.js";
import * as data from "./data.js";
import { tr, LANG } from "./i18n.js";
import { BASE_PRICES } from "../utils/constants.js";

const LANGS3 = [["ar", "العربية"], ["en", "English"], ["fr", "Français"]];
const CATS = [
  ["tshirt", tr("👕 تيشرت")], ["hoodie", tr("🧥 هودي")], ["hat", tr("🧢 قبعة")], ["mug", tr("☕ كوب")],
  ["bag", tr("👜 حقيبة")], ["paper", tr("📄 ورق ومطبوعات")], ["laser", tr("✨ نقش ليزر")], ["stamps", tr("🔖 أختام")],
];
const BADGES = [["", tr("بدون")], ["best", tr("الأكثر مبيعاً")], ["new", tr("جديد")], ["sale", tr("تخفيض")], ["gold", tr("✦ ذهبي")]];
const BADGE_CLASS = { best: "badge-gold", gold: "badge-gold", new: "badge-accent", sale: "badge-accent" };
const BASE_KEYS = [
  ["tshirt", tr("تيشرت")], ["hoodie", tr("هودي")], ["hat", tr("قبعة")], ["mug", tr("كوب")],
  ["bag", tr("حقيبة")], ["paper", tr("ورق")], ["stamps", tr("ختم")], ["default", tr("باقي المنتجات (ليزر…)")],
];
const MAX_PRICE = 1000000;
const IMG_MAX_SIDE = 1200;

let inited = false;
let tab = "products";          // products | papers | base
let base = null;               // آخر نسخة محفوظة (أو من ملفات الموقع)
let draft = null;              // المسودة اللي تعدّلها
let baseVersion = 0;           // 0 = لسه من ملفات الموقع
let baseMeta = null;           // { updatedBy, updatedAt }
let newer = null;              // نسخة أحدث وصلت وأنت تعدّل
let loadErr = null;
let filter = { q: "", cat: "", hidden: true };
let saving = false;
let assetList = null;

const clone = (x) => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const int = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : 0; };
// الصورة: صور الموقع (assets/…) أو صورة مرفوعة (data:image/…) بس. h() ما يقبل غير https، فنحط src بأنفسنا
const imgSrc = (p) => {
  const s = String(p || "");
  if (/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(s)) return s;
  if (/^assets\/[\w./-]+\.(jpe?g|png|webp|gif)$/i.test(s) && !s.includes("..")) return "../" + s;
  return "";
};
const imgEl = (p) => { const i = h("img", { alt: "", loading: "lazy" }); const u = imgSrc(p); if (u) i.src = u; return i; };

// ───────── التحميل ─────────
export function initProducts() {
  if (inited) return;
  inited = true;
  load();
  // نسخة جديدة حفظها أحد ثاني
  data.watchCatalog((c) => {
    if (!c || !base || int(c.version) <= baseVersion) return;
    if (!dirty()) { setBase(c); render(); toast(tr("🔄 وصلت نسخة جديدة من المنتجات ({0})", c.updatedBy || "")); }
    else { newer = c; render(); }
  }, () => { /* الخطأ يظهر من load */ });
  window.addEventListener("beforeunload", (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ""; } });
}

async function load() {
  loadErr = null;
  try {
    const c = await data.getCatalog();
    if (c && Array.isArray(c.products)) setBase(c);
    else setBase(await fromSiteFiles(), true);
  } catch (e) {
    console.warn("catalog:", e);
    loadErr = e;
    try { setBase(await fromSiteFiles(), true); } catch (e2) { loadErr = e2; }
  }
  render();
}

function setBase(c, fromFiles = false) {
  base = normalize(c);
  draft = clone(base);
  baseVersion = fromFiles ? 0 : int(c.version);
  baseMeta = fromFiles ? null : { updatedBy: c.updatedBy || "", updatedAt: c.updatedAt || null, note: c.note || "" };
  newer = null;
}

/** المنتجات من ملفات الموقع بنفس شكل catalog/main */
async function fromSiteFiles() {
  const get = (f) => fetch("../scripts/data/" + f, { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(f + " " + r.status); return r.json(); });
  const [prods, papers, T] = await Promise.all([get("products.json"), get("papers.json"), get("translations.json")]);
  return {
    products: prods.map((p) => ({
      ...p,
      hidden: false,
      name: Object.fromEntries(LANGS3.map(([l]) => {
        const i = T?.[l]?.prods?.[p.id] || {};
        return [l, { n: i.n || "", s: i.s || "", desc: i.desc || "" }];
      })),
    })),
    papers,
    basePrices: { ...BASE_PRICES },
  };
}

/** نفس الشكل دايماً (عشان المقارنة والحفظ) */
function normalize(c) {
  const str = (v, max = 400) => String(v ?? "").slice(0, max);
  return {
    products: (c.products || []).map((p) => {
      const o = {
        id: int(p.id), cat: str(p.cat, 30), emoji: str(p.emoji, 8),
        price: int(p.price), old: int(p.old), badge: str(p.badge, 20), bt: BADGE_CLASS[p.badge] || str(p.bt, 30),
        sizes: (Array.isArray(p.sizes) ? p.sizes : []).map((s) => str(s, 12)).filter(Boolean),
        imgs: (Array.isArray(p.imgs) ? p.imgs : []).map((s) => str(s, 300)).filter(Boolean),
        hidden: !!p.hidden,
        name: Object.fromEntries(LANGS3.map(([l]) => {
          const n = p.name?.[l] || {};
          return [l, { n: str(n.n, 80), s: str(n.s, 120), desc: str(n.desc, 600) }];
        })),
      };
      const r = Number(p.rating);
      if (r >= 1 && r <= 5) { o.rating = Math.round(r * 10) / 10; o.reviews = Math.max(0, int(p.reviews)); }
      return o;
    }).sort((a, b) => a.id - b.id),
    papers: (c.papers || []).map((p) => ({
      size: str(p.size, 12), dims: str(p.dims, 40), use: str(p.use, 80), price: int(p.price), icon: str(p.icon, 8),
    })),
    basePrices: Object.fromEntries(BASE_KEYS.map(([k]) => [k, int(c.basePrices?.[k] ?? BASE_PRICES[k] ?? 0)])),
  };
}

const dirty = () => !!draft && !same(base, draft);
const nameOf = (p) => p.name?.[LANG]?.n || p.name?.ar?.n || p.name?.en?.n || p.emoji + " #" + p.id;

// ───────── الفرق بين النسخة المحفوظة والمسودة ─────────
function changes(from = base, to = draft) {
  const out = [];
  const before = new Map(from.products.map((p) => [p.id, p]));
  for (const p of to.products) {
    const o = before.get(p.id);
    const n = `#${p.id} ${nameOf(p)}`;
    if (!o) { out.push(tr("➕ منتج جديد: {0} ({1})", n, money(p.price))); continue; }
    if (o.price !== p.price) out.push(tr("💰 {0}: السعر {1} ← {2}", n, money(o.price), money(p.price)));
    if (o.old !== p.old) out.push(tr("🏷️ {0}: السعر القديم {1} ← {2}", n, o.old ? money(o.old) : "—", p.old ? money(p.old) : "—"));
    if (o.hidden !== p.hidden) out.push(p.hidden ? tr("🙈 {0}: انخفى من الموقع", n) : tr("👁️ {0}: رجع يظهر في الموقع", n));
    if (o.badge !== p.badge) out.push(tr("🔖 {0}: الشارة ← {1}", n, BADGES.find((b) => b[0] === p.badge)?.[1] || p.badge));
    const strip = ({ price, old, hidden, badge, bt, ...x }) => x;
    if (!same(strip(o), strip(p))) out.push(tr("✏️ {0}: تعديل التفاصيل", n));
  }
  const pb = new Map(from.papers.map((p) => [p.size, p]));
  const pa = new Map(to.papers.map((p) => [p.size, p]));
  for (const p of to.papers) {
    const o = pb.get(p.size);
    if (!o) out.push(tr("➕ ورق {0}: {1}", p.size, money(p.price)));
    else if (o.price !== p.price) out.push(tr("📄 ورق {0}: {1} ← {2}", p.size, money(o.price), money(p.price)));
    else if (!same(o, p)) out.push(tr("📄 ورق {0}: تعديل التفاصيل", p.size));
  }
  for (const p of from.papers) if (!pa.has(p.size)) out.push(tr("🗑️ ورق {0}: انحذف", p.size));
  for (const [k, label] of BASE_KEYS) {
    if (from.basePrices[k] !== to.basePrices[k]) out.push(tr("🎨 المصمم، {0}: {1} ← {2}", label, money(from.basePrices[k]), money(to.basePrices[k])));
  }
  return out;
}

/** مشاكل تمنع الحفظ */
function problems() {
  const out = [];
  for (const p of draft.products) {
    const n = `#${p.id}`;
    if (!p.hidden && !p.name.ar.n.trim()) out.push(tr("{0}: اكتب اسم المنتج بالعربي (أو أخفه)", n + " " + (p.name.en.n || p.emoji)));
    if (!(p.price > 0) || p.price > MAX_PRICE) out.push(tr("{0}: السعر لازم يكون بين 1 و {1}", n + " " + nameOf(p), num(MAX_PRICE)));
    if (p.old < 0 || p.old > MAX_PRICE) out.push(tr("{0}: السعر القديم غير صالح", n + " " + nameOf(p)));
    if (!p.cat) out.push(tr("{0}: اختر الفئة", n + " " + nameOf(p)));
  }
  const sizes = new Set();
  for (const p of draft.papers) {
    if (!p.size.trim()) out.push(tr("ورق بدون مقاس"));
    else if (sizes.has(p.size)) out.push(tr("مقاس الورق {0} مكرر", p.size));
    sizes.add(p.size);
    if (!(p.price > 0) || p.price > MAX_PRICE) out.push(tr("ورق {0}: السعر غير صالح", p.size || "?"));
  }
  for (const [k, label] of BASE_KEYS) if (!(draft.basePrices[k] > 0)) out.push(tr("أسعار المصمم: {0} لازم يكون أكبر من صفر", label));
  return out;
}

// ───────── الرسم ─────────
export function render() {
  const box = $("prodBody");
  if (!box || state.view !== "products") return;
  if (!draft) { clear(box, h("div", { class: "empty" }, loadErr ? [tr("❌ ما قدرت أحمّل المنتجات"), h("br"), errMsg(loadErr)] : tr("⏳ جاري التحميل…"))); return; }

  const tabs = h("div", { class: "chips pr-tabs", role: "tablist" },
    [["products", tr("🏷️ المنتجات")], ["papers", tr("📄 الورق")], ["base", tr("🎨 أسعار المصمم")]].map(([id, label]) =>
      h("button", { type: "button", class: "chip", role: "tab", "aria-pressed": String(tab === id), onclick: () => { tab = id; render(); } }, label)));

  const source = baseVersion
    ? h("div", { class: "muted" }, tr("النسخة {0} · آخر حفظ {1} · {2}", num(baseVersion), fmtAgo(toDate(baseMeta?.updatedAt)), baseMeta?.updatedBy || "—"),
      baseMeta?.note ? h("span", {}, " · " + baseMeta.note) : null)
    : h("div", { class: "alert gold" }, tr("المنتجات للحين من ملفات الموقع. راجعها واضغط 💾 حفظ عشان تنتقل للوحة، وبعدها أي تعديل هنا يظهر في الموقع مباشرة."));

  const newerBox = newer ? h("div", { class: "alert red" },
    tr("⚠️ {0} حفظ نسخة أحدث ({1}) وأنت تعدّل. لو حفظت الحين بينرفض حفظك عشان ما يمسح شغله.", newer.updatedBy || tr("أحد"), num(newer.version)),
    h("div", { class: "actions" }, h("button", { type: "button", class: "btn sec small", onclick: async () => {
      if (await confirmBox(tr("تحميل النسخة الجديدة"), tr("تعديلاتك اللي ما انحفظت بتروح. متأكد؟"), tr("نعم، حمّلها"))) { setBase(newer); render(); }
    } }, tr("🔄 حمّل النسخة الجديدة")))) : null;

  const head = h("div", { class: "pr-head" }, tabs, h("span", { class: "spacer" }),
    tab === "products" ? h("button", { type: "button", class: "btn blue small", onclick: newProduct }, tr("➕ منتج جديد")) : null,
    h("button", { type: "button", class: "btn sec small", onclick: openHistory, disabled: !baseVersion }, tr("🕓 السجل")));

  const body = tab === "products" ? productsTable() : tab === "papers" ? papersTable() : baseTable();
  clear(box, head, source, newerBox, loadErr && !baseVersion ? h("div", { class: "alert grey" }, tr("ما قدرت أقرأ catalog/main من Firestore: "), errMsg(loadErr)) : null, body);
  renderBar();
}

function renderBar() {
  const bar = $("prodBar");
  if (!bar) return;
  const ch = draft ? changes() : [];
  const show = state.view === "products" && draft && (ch.length > 0 || baseVersion === 0);
  bar.hidden = !show;
  if (!show) return;
  clear(bar,
    h("span", { class: "pr-bar-txt" }, ch.length ? tr("✏️ {0} تغيير ما انحفظ", num(ch.length)) : tr("المنتجات من ملفات الموقع")),
    ch.length ? h("button", { type: "button", class: "btn sec small", onclick: () => showList(tr("التغييرات"), ch) }, tr("👁️ عرض")) : null,
    ch.length ? h("button", { type: "button", class: "btn sec small", onclick: undo }, tr("↩️ تراجع")) : null,
    h("button", { type: "button", class: "btn blue small", disabled: saving, onclick: save }, saving ? tr("⏳ جاري الحفظ…") : tr("💾 حفظ")));
}

function field(value, onInput, attrs = {}) {
  const el = h("input", { class: "input pr-in", value: value ?? "", ...attrs });
  el.addEventListener("input", () => { onInput(el.value); markRow(el); renderBar(); });
  return el;
}
function markRow(el) {
  const tr_ = el.closest("tr[data-id]");
  if (!tr_) return;
  const id = Number(tr_.dataset.id);
  const a = base.products.find((p) => p.id === id), b = draft.products.find((p) => p.id === id);
  tr_.classList.toggle("chg", !a || !same(a, b));
}

function productsTable() {
  const q = filter.q.trim().toLowerCase();
  const list = draft.products.filter((p) => (!filter.cat || p.cat === filter.cat) && (filter.hidden || !p.hidden)
    && (!q || ["ar", "en", "fr"].some((l) => (p.name[l].n + " " + p.name[l].s).toLowerCase().includes(q)) || String(p.id) === q));
  const search = h("input", { class: "input pr-search", type: "search", placeholder: tr("ابحث باسم المنتج أو رقمه"), value: filter.q });
  search.addEventListener("input", () => { filter.q = search.value; const pos = search.selectionStart; render(); const s = document.querySelector(".pr-search"); s?.focus(); s?.setSelectionRange(pos, pos); });
  const cat = h("select", { class: "select small", "aria-label": tr("الفئة") },
    h("option", { value: "" }, tr("كل الفئات")), CATS.map(([id, l]) => h("option", { value: id, selected: filter.cat === id }, l)));
  cat.addEventListener("change", () => { filter.cat = cat.value; render(); });
  const showHidden = h("label", { class: "muted pr-check" }, h("input", { type: "checkbox", checked: filter.hidden, onchange: (e) => { filter.hidden = e.target.checked; render(); } }), tr("أظهر المخفية"));

  const before = new Map(base.products.map((p) => [p.id, p]));
  const rows = list.map((p) => {
    const thumb = h("span", { class: "pr-thumb" }, p.emoji || "📦");
    if (p.imgs[0]) loadThumb(p.imgs[0], thumb);
    const badge = h("select", { class: "select small", "aria-label": tr("الشارة") }, BADGES.map(([id, l]) => h("option", { value: id, selected: p.badge === id }, l)));
    badge.addEventListener("change", () => { p.badge = badge.value; p.bt = BADGE_CLASS[p.badge] || ""; markRow(badge); renderBar(); });
    const vis = h("input", { type: "checkbox", checked: !p.hidden, "aria-label": tr("ظاهر في الموقع") });
    vis.addEventListener("change", () => { p.hidden = !vis.checked; vis.closest("tr").classList.toggle("off", p.hidden); markRow(vis); renderBar(); });
    const o = before.get(p.id);
    return h("tr", { dataset: { id: p.id }, class: [o && same(o, p) ? "" : "chg", p.hidden ? "off" : ""].join(" ").trim() },
      h("td", {}, thumb),
      h("td", { class: "mono muted" }, "#" + p.id),
      h("td", {}, h("div", { class: "member-name" }, nameOf(p)), h("div", { class: "muted" }, CATS.find((c) => c[0] === p.cat)?.[1] || p.cat)),
      h("td", {}, field(p.price, (v) => { p.price = int(v); }, { type: "number", min: "1", step: "10", inputmode: "numeric", "aria-label": tr("السعر") })),
      h("td", {}, field(p.old || "", (v) => { p.old = int(v); }, { type: "number", min: "0", step: "10", inputmode: "numeric", placeholder: "—", "aria-label": tr("السعر القديم") })),
      h("td", {}, badge),
      h("td", { class: "pr-c" }, vis),
      h("td", {}, h("div", { class: "member-actions" },
        h("button", { type: "button", class: "btn sec small", onclick: () => editProduct(p) }, tr("✏️ تعديل")),
        h("button", { type: "button", class: "btn sec small", title: tr("نسخة من هذا المنتج"), onclick: () => duplicate(p) }, "⧉"))));
  });

  return h("div", { class: "card" },
    h("div", { class: "pr-tools" }, search, cat, showHidden, h("span", { class: "muted" }, tr("{0} منتج", num(list.length)))),
    h("div", { class: "table-wrap" }, h("table", { class: "items pr-table" },
      h("thead", {}, h("tr", {}, ["", "#", tr("المنتج"), tr("السعر"), tr("السعر القديم"), tr("الشارة"), tr("ظاهر"), ""].map((x) => h("th", {}, x)))),
      h("tbody", {}, rows.length ? rows : h("tr", {}, h("td", { colspan: "8", class: "empty" }, tr("ما فيه منتجات بهذا الفلتر")))))),
    h("div", { class: "muted note" }, tr("السعر القديم يظهر مشطوب جنب السعر (اتركه فاضي لو ما فيه تخفيض). المنتج المخفي ما يظهر في الموقع، بس الطلبات القديمة تبقى تعرفه.")));
}

function papersTable() {
  const rows = draft.papers.map((p, i) => {
    const o = base.papers.find((x) => x.size === p.size);
    return h("tr", { class: o && same(o, p) ? "" : "chg" },
      h("td", {}, field(p.icon, (v) => { p.icon = v.slice(0, 8); }, { class: "input pr-in pr-emoji", maxlength: "8", "aria-label": tr("الأيقونة") })),
      h("td", {}, field(p.size, (v) => { p.size = v.trim().slice(0, 12); }, { maxlength: "12", dir: "ltr", "aria-label": tr("المقاس") })),
      h("td", {}, field(p.dims, (v) => { p.dims = v.slice(0, 40); }, { maxlength: "40", dir: "ltr", "aria-label": tr("الأبعاد") })),
      h("td", {}, field(p.use, (v) => { p.use = v.slice(0, 80); }, { maxlength: "80", "aria-label": tr("الاستعمال") })),
      h("td", {}, field(p.price, (v) => { p.price = int(v); }, { type: "number", min: "1", step: "10", "aria-label": tr("السعر") })),
      h("td", {}, h("button", { type: "button", class: "btn danger small", title: tr("حذف المقاس"), onclick: () => { draft.papers.splice(i, 1); render(); } }, "🗑️")));
  });
  return h("div", { class: "card" },
    h("div", { class: "table-wrap" }, h("table", { class: "items pr-table" },
      h("thead", {}, h("tr", {}, ["", tr("المقاس"), tr("الأبعاد"), tr("الاستعمال"), tr("السعر"), ""].map((x) => h("th", {}, x)))),
      h("tbody", {}, rows))),
    h("div", { class: "actions" }, h("button", { type: "button", class: "btn sec small", onclick: () => { draft.papers.push({ size: "", dims: "", use: "", price: 0, icon: "📄" }); render(); } }, tr("➕ مقاس جديد"))),
    h("div", { class: "muted note" }, tr("أسعار طباعة الورق اللي تظهر في قسم المطبوعات. الأبعاد والاستعمال تظهر للزبون كما هي.")));
}

function baseTable() {
  const rows = BASE_KEYS.map(([k, label]) => h("tr", { class: base.basePrices[k] === draft.basePrices[k] ? "" : "chg" },
    h("td", { class: "member-name" }, label),
    h("td", {}, field(draft.basePrices[k], (v) => { draft.basePrices[k] = int(v); markBase(); }, { type: "number", min: "1", step: "10", "aria-label": label }))));
  return h("div", { class: "card" },
    h("div", { class: "table-wrap" }, h("table", { class: "items pr-table pr-base" },
      h("thead", {}, h("tr", {}, [tr("المنتج في المصمم"), tr("السعر الأساسي")].map((x) => h("th", {}, x)))),
      h("tbody", {}, rows))),
    h("div", { class: "muted note" }, tr("سعر المنتج في المصمم قبل التصميم. المصمم يزيد عليه حسب التصميم (الألوان والمساحة والصور) لحد 800 دج.")));
}
function markBase() {
  document.querySelectorAll(".pr-base tbody tr").forEach((row, i) => {
    const k = BASE_KEYS[i][0];
    row.classList.toggle("chg", base.basePrices[k] !== draft.basePrices[k]);
  });
}

// ───────── الصور ─────────
function loadThumb(src, el) {
  const put = (u) => { if (imgSrc(u)) clear(el, imgEl(u)); };
  if (src.startsWith("img:")) data.catalogImage(src.slice(4)).then(put);
  else put(src);
}

/** يصغّر الصورة ويحوّلها WebP (أو JPEG لو المتصفح ما يدعم) */
function compress(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp|gif|bmp)$/.test(file.type)) { reject(new Error(tr("الملف لازم يكون صورة (JPG أو PNG أو WebP)"))); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, IMG_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.85, 0.75, 0.6, 0.45]) {
        let u = c.toDataURL("image/webp", q);
        if (!u.startsWith("data:image/webp")) u = c.toDataURL("image/jpeg", q);
        if (u.length < 900000) { resolve(u); return; }
      }
      reject(new Error(tr("الصورة كبيرة بزاف حتى بعد التصغير")));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(tr("ما قدرت أقرأ الصورة"))); };
    img.src = url;
  });
}

async function pickAsset() {
  if (!assetList) {
    try { assetList = await fetch("../scripts/data/asset-images.json", { cache: "no-store" }).then((r) => r.json()); }
    catch { assetList = []; }
  }
  return new Promise((resolve) => {
    let q = "";
    const grid = h("div", { class: "pr-assets" });
    const draw = () => clear(grid, assetList.filter((p) => !q || p.toLowerCase().includes(q)).map((p) =>
      h("button", { type: "button", class: "pr-asset", title: p, onclick: () => { dlg.close(); resolve(p); } },
        imgEl(p), h("span", { dir: "ltr" }, p.split("/").pop()))));
    const search = h("input", { class: "input", type: "search", placeholder: tr("ابحث (مثلاً mug أو black)"), dir: "ltr" });
    search.addEventListener("input", () => { q = search.value.trim().toLowerCase(); draw(); });
    const dlg = h("dialog", { class: "wide" },
      h("div", { class: "dlg-ttl" }, tr("🖼️ اختر صورة من صور الموقع")), search, grid,
      h("div", { class: "dlg-btns" }, h("button", { type: "button", class: "btn sec", onclick: () => { dlg.close(); } }, tr("إلغاء"))));
    dlg.addEventListener("close", () => { dlg.remove(); resolve(null); });
    document.body.append(dlg);
    draw();
    dlg.showModal();
  });
}

// ───────── نافذة تعديل المنتج ─────────
function editProduct(p, isNew = false) {
  const w = clone(p);
  let busyImg = false;
  const imgsBox = h("div", { class: "pr-imgs" });
  const drawImgs = () => clear(imgsBox, w.imgs.length ? w.imgs.map((src, i) => {
    const t = h("span", { class: "pr-thumb big" }, "…");
    loadThumb(src, t);
    return h("div", { class: "pr-img" }, t,
      h("div", { class: "pr-img-btns" },
        i ? h("button", { type: "button", class: "btn sec small", title: tr("اجعلها الأولى"), onclick: () => { w.imgs.unshift(w.imgs.splice(i, 1)[0]); drawImgs(); } }, "★") : h("span", { class: "muted" }, tr("الأولى")),
        h("button", { type: "button", class: "btn danger small", title: tr("شيل الصورة"), onclick: () => { w.imgs.splice(i, 1); drawImgs(); } }, "✕")));
  }) : h("div", { class: "muted" }, tr("ما فيه صور: يظهر الإيموجي بدالها")));
  drawImgs();

  const file = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true });
  const upBtn = h("button", { type: "button", class: "btn sec small", onclick: () => file.click() }, tr("⬆️ رفع صورة"));
  file.addEventListener("change", async () => {
    const f = file.files?.[0]; file.value = "";
    if (!f || busyImg) return;
    busyImg = true; upBtn.disabled = true; upBtn.textContent = tr("⏳ جاري الرفع…");
    try {
      const url = await compress(f);
      const id = await data.uploadCatalogImage(url, f.name);
      w.imgs.push("img:" + id);
      drawImgs();
    } catch (e) { toast(tr("ما انرفعت الصورة"), e.code ? errMsg(e) : e.message, true); }
    busyImg = false; upBtn.disabled = false; upBtn.textContent = tr("⬆️ رفع صورة");
  });

  const inp = (value, set, attrs = {}) => { const el = h("input", { class: "input", value: value ?? "", ...attrs }); el.addEventListener("input", () => set(el.value)); return el; };
  const lbl = (text, el) => h("label", { class: "pr-field" }, h("span", { class: "muted" }, text), el);

  const cat = h("select", { class: "select" }, CATS.map(([id, l]) => h("option", { value: id, selected: w.cat === id }, l)),
    CATS.some((c) => c[0] === w.cat) ? null : h("option", { value: w.cat, selected: true }, w.cat));
  cat.addEventListener("change", () => { w.cat = cat.value; });
  const badge = h("select", { class: "select" }, BADGES.map(([id, l]) => h("option", { value: id, selected: w.badge === id }, l)));
  badge.addEventListener("change", () => { w.badge = badge.value; });
  const vis = h("input", { type: "checkbox", checked: !w.hidden });
  vis.addEventListener("change", () => { w.hidden = !vis.checked; });

  const names = LANGS3.map(([l, label]) => h("fieldset", { class: "pr-lang", dir: l === "ar" ? "rtl" : "ltr" },
    h("legend", {}, label + (l === "ar" ? " *" : "")),
    lbl(tr("الاسم"), inp(w.name[l].n, (v) => { w.name[l].n = v; }, { maxlength: "80" })),
    lbl(tr("سطر قصير تحت الاسم"), inp(w.name[l].s, (v) => { w.name[l].s = v; }, { maxlength: "120" })),
    lbl(tr("الوصف"), (() => { const t = h("textarea", { class: "input", rows: "3", maxlength: "600" }); t.value = w.name[l].desc; t.addEventListener("input", () => { w.name[l].desc = t.value; }); return t; })())));

  const err = h("div", { class: "login-err" });
  const dlg = h("dialog", { class: "wide pr-dlg" },
    h("div", { class: "dlg-ttl" }, isNew ? tr("➕ منتج جديد #{0}", w.id) : tr("✏️ تعديل المنتج #{0}", w.id)),
    h("div", { class: "pr-grid" },
      lbl(tr("الفئة"), cat),
      lbl(tr("الإيموجي"), inp(w.emoji, (v) => { w.emoji = v.trim().slice(0, 8); }, { maxlength: "8" })),
      lbl(tr("السعر (دج)"), inp(w.price || "", (v) => { w.price = int(v); }, { type: "number", min: "1", step: "10" })),
      lbl(tr("السعر القديم (اختياري)"), inp(w.old || "", (v) => { w.old = int(v); }, { type: "number", min: "0", step: "10" })),
      lbl(tr("الشارة"), badge),
      lbl(tr("المقاسات (افصل بفاصلة)"), inp(w.sizes.join(", "), (v) => { w.sizes = v.split(/[,،]/).map((s) => s.trim()).filter(Boolean).slice(0, 20); }, { dir: "ltr", placeholder: "S, M, L, XL" })),
      lbl(tr("التقييم (1 إلى 5، اختياري)"), inp(w.rating ?? "", (v) => { w.rating = v === "" ? undefined : Number(v); }, { type: "number", min: "1", max: "5", step: "0.1" })),
      lbl(tr("عدد التقييمات"), inp(w.reviews ?? "", (v) => { w.reviews = int(v); }, { type: "number", min: "0", step: "1" })),
      h("label", { class: "pr-field pr-check" }, vis, tr("ظاهر في الموقع"))),
    h("div", { class: "card-ttl pr-sub" }, tr("🖼️ الصور (الأولى هي اللي تظهر في البطاقة)")),
    imgsBox,
    h("div", { class: "actions" }, upBtn, file,
      h("button", { type: "button", class: "btn sec small", onclick: async () => { const p2 = await pickAsset(); if (p2) { w.imgs.push(p2); drawImgs(); } } }, tr("🖼️ من صور الموقع"))),
    h("div", { class: "card-ttl pr-sub" }, tr("📝 الاسم والوصف")),
    h("div", { class: "pr-langs" }, names),
    err,
    h("div", { class: "dlg-btns" },
      h("button", { type: "button", class: "btn sec", onclick: () => dlg.close() }, tr("إلغاء")),
      h("button", { type: "button", class: "btn blue", onclick: () => {
        if (!(w.price > 0)) { err.textContent = tr("اكتب السعر"); return; }
        if (!w.hidden && !w.name.ar.n.trim()) { err.textContent = tr("اكتب الاسم بالعربي (أو خلّ المنتج مخفي)"); return; }
        if (w.rating != null && !(w.rating >= 1 && w.rating <= 5)) { err.textContent = tr("التقييم من 1 إلى 5"); return; }
        const clean = normalize({ products: [w], papers: [], basePrices: draft.basePrices }).products[0];
        const i = draft.products.findIndex((x) => x.id === w.id);
        if (i >= 0) draft.products[i] = clean; else draft.products.push(clean);
        dlg.close();
        render();
        toast(tr("✅ تمام. اضغط 💾 حفظ تحت عشان يوصل للموقع"));
      } }, isNew ? tr("➕ أضف") : tr("تطبيق"))));
  dlg.addEventListener("close", () => dlg.remove());
  dlg.beforeClose = async () => same(w, p) ? true
    : confirmBox(tr("إغلاق بدون تطبيق؟"), tr("التعديلات اللي في هذي النافذة بتروح."), tr("أغلق"));
  document.body.append(dlg);
  dlg.showModal();
}

const nextId = () => Math.max(-1, ...draft.products.map((p) => p.id), ...base.products.map((p) => p.id)) + 1;

function newProduct() {
  const blank = { id: nextId(), cat: "tshirt", emoji: "👕", price: 0, old: 0, badge: "new", bt: "badge-accent", sizes: [], imgs: [], hidden: false,
    name: { ar: { n: "", s: "", desc: "" }, en: { n: "", s: "", desc: "" }, fr: { n: "", s: "", desc: "" } } };
  editProduct(blank, true);
}

function duplicate(p) {
  const c = clone(p);
  c.id = nextId();
  for (const [l] of LANGS3) if (c.name[l].n) c.name[l].n = (c.name[l].n + " " + tr("(نسخة)")).slice(0, 80);
  editProduct(c, true);
}

// ───────── الحفظ ─────────
function showList(title, items, extra = null) {
  return new Promise((resolve) => {
    const dlg = h("dialog", { class: "wide" },
      h("div", { class: "dlg-ttl" }, title),
      h("ul", { class: "alert-list pr-list" }, items.map((t) => h("li", {}, t))),
      extra?.body || null,
      h("div", { class: "dlg-btns" },
        h("button", { type: "button", class: "btn sec", onclick: () => { dlg.close(); } }, extra ? tr("إلغاء") : tr("تمام")),
        extra ? h("button", { type: "button", class: "btn blue", onclick: () => { ok = true; dlg.close(); } }, extra.yes) : null));
    let ok = false;
    dlg.addEventListener("close", () => { dlg.remove(); resolve(ok); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

async function undo() {
  if (!(await confirmBox(tr("تراجع عن كل التغييرات"), tr("كل التغييرات اللي ما انحفظت بتروح وترجع النسخة المحفوظة."), tr("تراجع")))) return;
  draft = clone(base);
  render();
}

async function save() {
  if (saving) return;
  const bad = problems();
  if (bad.length) { showList(tr("⚠️ صلّح هذي قبل الحفظ"), bad); return; }
  const ch = changes();
  const note = h("input", { class: "input", maxlength: "200", placeholder: tr("ملاحظة على هذا الحفظ (اختياري)، مثلاً: أسعار رمضان") });
  const list = ch.length ? ch : [tr("نقل {0} منتج و {1} مقاس ورق وأسعار المصمم من ملفات الموقع للوحة", num(draft.products.length), num(draft.papers.length))];
  const ok = await showList(tr("💾 حفظ {0} تغيير؟ يظهر في الموقع مباشرة", num(list.length)), list,
    { yes: tr("💾 احفظ"), body: h("div", { class: "pr-note" }, note) });
  if (!ok) return;
  saving = true; renderBar();
  try {
    const v = await data.saveCatalog(baseVersion, clone(draft), note.value.trim());
    baseVersion = v;
    base = clone(draft);
    baseMeta = { updatedBy: data.currentEmail(), updatedAt: new Date(), note: note.value.trim() };
    newer = null;
    toast(tr("✅ انحفظت النسخة {0}", num(v)), tr("الموقع بياخذ الأسعار الجديدة مع أول تحميل للصفحة"));
  } catch (e) {
    if (e.code === "a3m/conflict") {
      toast(tr("⚠️ ما انحفظ: {0} حفظ نسخة أحدث ({1})", e.by || tr("أحد"), num(e.version)), tr("ما انمسح شي. حمّل النسخة الجديدة وعدّل عليها."), true);
      try { const c = await data.getCatalog(); if (c) newer = c; } catch { /* */ }
    } else toast(tr("ما انحفظ"), e.code === "permission-denied" ? tr("القواعد ما تسمح. تأكد إنك نشرت firestore.rules الجديدة.") : errMsg(e), true);
  }
  saving = false;
  render();
}

// ───────── السجل ─────────
async function openHistory() {
  const body = h("div", {}, h("div", { class: "muted" }, tr("⏳ جاري التحميل…")));
  const dlg = h("dialog", { class: "wide" }, h("div", { class: "dlg-ttl" }, tr("🕓 سجل النسخ")), body,
    h("div", { class: "dlg-btns" }, h("button", { type: "button", class: "btn sec", onclick: () => dlg.close() }, tr("إغلاق"))));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  let list;
  try { list = await data.listCatalogHistory(); }
  catch (e) { clear(body, h("div", { class: "alert red" }, errMsg(e))); return; }
  clear(body, h("div", { class: "table-wrap" }, h("table", { class: "items" },
    h("thead", {}, h("tr", {}, [tr("النسخة"), tr("متى"), tr("مين"), tr("ملاحظة"), ""].map((x) => h("th", {}, x)))),
    h("tbody", {}, list.map((v) => h("tr", {},
      h("td", { class: "mono" }, "v" + v.version + (v.version === baseVersion ? tr(" (الحالية)") : "")),
      h("td", {}, fmtAgo(toDate(v.updatedAt))),
      h("td", { class: "muted" }, v.updatedBy || "—"),
      h("td", {}, v.note || "—"),
      h("td", {}, v.version === baseVersion ? null : h("button", { type: "button", class: "btn sec small", onclick: async () => {
        const ch = changes(base, normalize(v));
        if (dirty() && !(await confirmBox(tr("استرجاع النسخة {0}", v.version), tr("تعديلاتك اللي ما انحفظت بتروح."), tr("استرجع")))) return;
        draft = normalize(v);
        dlg.close();
        render();
        toast(tr("↩️ رجعت النسخة {0} كتغييرات ({1})", v.version, num(ch.length)), tr("راجعها واضغط 💾 حفظ عشان تصير هي الحالية"));
      } }, tr("↩️ استرجاع")))))))),
    list.length ? null : h("div", { class: "empty" }, tr("ما فيه نسخ محفوظة للحين")));
}

export function show() { render(); }
