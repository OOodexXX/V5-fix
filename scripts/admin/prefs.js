// ============================================================
// تفضيلات الواجهة: اللغة (ع / EN / FR) والوضع (داكن / فاتح / حسب الجهاز)
// تنحفظ في المتصفح. boot.js يطبّق الوضع قبل رسم الصفحة.
// ============================================================
import { h } from "./util.js";
import { LANGS, LANG, setLang, tr } from "./i18n.js";
import { openMenu } from "./ctxmenu.js";

const KEY = "a3m_theme";
export const THEMES = [
  { id: "dark", icon: "🌙", label: tr("داكن") },
  { id: "light", icon: "☀️", label: tr("فاتح") },
  { id: "auto", icon: "🖥️", label: tr("حسب الجهاز") },
];
const mq = window.matchMedia?.("(prefers-color-scheme: light)");

export function getTheme() {
  try { const v = localStorage.getItem(KEY); if (THEMES.some((t) => t.id === v)) return v; } catch { /* */ }
  return "dark";
}
const resolve = (t) => (t === "auto" ? (mq?.matches ? "light" : "dark") : t);

const buttons = new Set();
function paint() {
  const t = THEMES.find((x) => x.id === getTheme());
  for (const b of buttons) {
    if (b.dataset.kind === "theme") { b.textContent = t.icon; b.title = tr("الوضع: {0}", t.label); b.setAttribute("aria-label", b.title); }
  }
}

export function applyTheme() {
  const r = resolve(getTheme()), root = document.documentElement;
  if (root.dataset.theme !== r) { root.dataset.theme = r; dispatchEvent(new Event("a3m-theme")); }
  paint();
}
export function setTheme(id) {
  try { localStorage.setItem(KEY, id); } catch { /* */ }
  applyTheme();
}
mq?.addEventListener?.("change", () => { if (getTheme() === "auto") applyTheme(); });
// لو تغيّر من تبويب ثاني
addEventListener("storage", (e) => { if (e.key === KEY) applyTheme(); });

const themeItems = () => THEMES.map((t) => ({ icon: t.icon, label: t.label + (getTheme() === t.id ? "  ✓" : ""), onClick: () => setTheme(t.id) }));
const langItems = () => LANGS.map((l) => ({ icon: l.short, label: l.label + (LANG === l.id ? "  ✓" : ""), onClick: () => setLang(l.id) }));

/** زرين صغار: اللغة والوضع (للشريط العلوي) */
export function prefButtons() {
  const cur = LANGS.find((l) => l.id === LANG);
  const lang = h("button", { type: "button", class: "icon-btn lang-btn", title: tr("اللغة"), "aria-label": tr("اللغة"), "data-kind": "lang" }, cur.short);
  lang.addEventListener("click", () => openMenu(lang, [{ title: tr("اللغة") }, ...langItems()]));
  const theme = h("button", { type: "button", class: "icon-btn", "data-kind": "theme" });
  theme.addEventListener("click", () => openMenu(theme, [{ title: tr("الوضع") }, ...themeItems()]));
  buttons.add(theme); paint();
  return [lang, theme];
}

/** شريط شاشة الدخول: ع · EN · FR وزر الوضع */
export function loginPrefs() {
  const langs = LANGS.map((l) => h("button", { type: "button", class: "lp-btn", "aria-pressed": String(l.id === LANG), lang: l.id, onclick: () => setLang(l.id) }, l.label));
  const theme = h("button", { type: "button", class: "lp-btn lp-theme", "data-kind": "theme" });
  theme.addEventListener("click", () => {
    const i = THEMES.findIndex((t) => t.id === getTheme());
    setTheme(THEMES[(i + 1) % THEMES.length].id);
  });
  buttons.add(theme); paint();
  return h("div", { class: "login-prefs" }, h("div", { class: "lp-langs" }, langs), theme);
}

applyTheme();
