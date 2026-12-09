// ============================================================
// اللغات: العربية (الأصل) / English / Français
// النص العربي نفسه هو المفتاح: tr("نص") يرجّع الترجمة، ولو ما لقاها يرجّع العربي.
// tr("عندك {0} طلب", n) يحط القيم مكان {0} {1}…
// تغيير اللغة يحفظها ويعيد تحميل الصفحة (عشان كل شي يتبدّل صح).
// ============================================================
const KEY = "a3m_lang";
export const LANGS = [
  { id: "ar", label: "العربية", short: "ع",  dir: "rtl", locale: "ar-DZ" },
  { id: "en", label: "English", short: "EN", dir: "ltr", locale: "en-GB" },
  { id: "fr", label: "Français", short: "FR", dir: "ltr", locale: "fr-FR" },
];

function readLang() {
  try {
    const v = localStorage.getItem(KEY);
    if (LANGS.some((l) => l.id === v)) return v;
  } catch { /* */ }
  return "ar";
}

export const LANG = readLang();
const info = LANGS.find((l) => l.id === LANG);
export const LOCALE = info.locale;
export const DIR = info.dir;

// القاموس يتحمّل بس للغة المختارة
const DICT = LANG === "ar" ? {} : (await import(`./i18n-${LANG}.js`)).default;
const missing = new Set();

export function tr(s, ...args) {
  let out = s;
  if (LANG !== "ar") {
    const v = DICT[s];
    if (typeof v === "string") out = v;
    else if (s) missing.add(s);
  }
  return args.length ? out.replace(/\{(\d+)\}/g, (m, i) => (args[i] ?? "")) : out;
}

export function setLang(id) {
  if (id === LANG || !LANGS.some((l) => l.id === id)) return;
  try { localStorage.setItem(KEY, id); } catch { /* */ }
  location.reload();
}

/** للتجربة: النصوص اللي ما لها ترجمة */
export const missingTranslations = () => [...missing];

// ───── الصفحة الثابتة (admin.html): نترجم النصوص والعناوين مرة وحدة ─────
const ATTRS = ["placeholder", "title", "aria-label"];
const AR = /[؀-ۿ]/;
export function translateDom(root = document) {
  if (LANG === "ar") return;
  const walker = document.createTreeWalker(root.body || root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    const raw = n.nodeValue;
    if (!AR.test(raw)) continue;
    const key = raw.trim();
    const lead = raw.slice(0, raw.indexOf(key)), tail = raw.slice(raw.indexOf(key) + key.length);
    n.nodeValue = lead + tr(key) + tail;
  }
  (root.body || root).querySelectorAll("*").forEach((el) => {
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (v && AR.test(v)) el.setAttribute(a, tr(v.trim()));
    }
  });
  if (root === document && AR.test(document.title)) document.title = tr(document.title.trim());
}

// الاتجاه واللغة على الصفحة من أول لحظة
document.documentElement.lang = LANG;
document.documentElement.dir = DIR;
