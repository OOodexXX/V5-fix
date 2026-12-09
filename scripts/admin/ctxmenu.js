// ============================================================
// قائمة الكليك يمين (مثل الويندوز): openMenu(event, items)
// item = { icon, label, kbd, onClick, danger, disabled, sub: [items] } أو "-" للفاصل
// تشتغل بالماوس والكيبورد (الأسهم، Enter، Esc) واللمس المطوّل.
// ============================================================
import { h, clear } from "./util.js";
import { DIR } from "./i18n.js";

const RTL = DIR === "rtl";
// مفتاح فتح القائمة الفرعية: باتجاه القراءة
const KEY_IN = RTL ? "ArrowLeft" : "ArrowRight", KEY_OUT = RTL ? "ArrowRight" : "ArrowLeft";

let menu = null;
let subMenu = null;
let restoreFocus = null;

function ensure() {
  if (menu) return;
  menu = h("div", { class: "ctx", role: "menu", hidden: true });
  subMenu = h("div", { class: "ctx sub", role: "menu", hidden: true });
  document.body.append(menu, subMenu);
  const close = (e) => { if (!menu.hidden && !menu.contains(e.target) && !subMenu.contains(e.target)) closeMenu(); };
  document.addEventListener("pointerdown", close, true);
  window.addEventListener("blur", () => closeMenu());
  window.addEventListener("resize", () => closeMenu());
  document.addEventListener("scroll", (e) => { if (!menu.contains(e.target) && !subMenu.contains(e.target)) closeMenu(); }, true);
  document.addEventListener("keydown", onKey, true);
}

export const menuOpen = () => !!menu && !menu.hidden;

export function closeMenu() {
  if (!menu || menu.hidden) return;
  menu.hidden = true; subMenu.hidden = true;
  restoreFocus?.focus?.({ preventScroll: true });
  restoreFocus = null;
}

function build(box, items) {
  const clean = items.filter(Boolean).filter((it, i, a) => it !== "-" || (i > 0 && a[i - 1] !== "-" && i < a.length - 1));
  clear(box, clean.map((it) => {
    if (it === "-") return h("div", { class: "ctx-sep", role: "separator" });
    if (it.title) return h("div", { class: "ctx-title" }, it.title);
    const b = h("button", { type: "button", role: "menuitem", class: "ctx-item" + (it.danger ? " danger" : ""), disabled: !!it.disabled },
      h("span", { class: "ctx-ico" }, it.icon || ""), h("span", { class: "ctx-lbl" }, it.label),
      it.sub ? h("span", { class: "ctx-kbd" }, RTL ? "◂" : "▸") : it.kbd ? h("span", { class: "ctx-kbd", dir: "ltr" }, it.kbd) : null);
    if (it.sub) {
      b.setAttribute("aria-haspopup", "true");
      const openSub = () => { build(subMenu, it.sub); place(subMenu, b); };
      b.addEventListener("pointerenter", openSub);
      b.addEventListener("click", (e) => { e.stopPropagation(); openSub(); subMenu.querySelector(".ctx-item:not([disabled])")?.focus(); });
    } else {
      b.addEventListener("pointerenter", () => { if (box === menu) subMenu.hidden = true; b.focus({ preventScroll: true }); });
      b.addEventListener("click", () => { closeMenu(); it.onClick?.(); });
    }
    return b;
  }));
}

function place(box, anchor) {
  box.hidden = false;
  box.style.left = "0px"; box.style.top = "0px";
  const r = box.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  let x, y;
  if (anchor instanceof Element) {
    const a = anchor.getBoundingClientRect();
    if (RTL) { x = a.left - r.width + 4; if (x < 4) x = a.right - 4; }          // RTL: الفرعية على اليسار
    else { x = a.right - 4; if (x + r.width > W - 4) x = a.left - r.width + 4; } // LTR: على اليمين
    y = a.top - 6;
  } else if (RTL) { x = anchor.x - r.width; y = anchor.y; if (x < 4) x = anchor.x; }
  else { x = anchor.x; y = anchor.y; if (x + r.width > W - 4) x = anchor.x - r.width; }
  x = Math.max(4, Math.min(x, W - r.width - 4));
  y = Math.max(4, Math.min(y, H - r.height - 4));
  box.style.left = x + "px"; box.style.top = y + "px";
}

/** e = حدث contextmenu (أو أي حدث فيه clientX/Y)، أو عنصر نفتح القائمة جنبه */
export function openMenu(e, items) {
  ensure();
  e?.preventDefault?.();
  restoreFocus = document.activeElement;
  subMenu.hidden = true;
  build(menu, items);
  if (e instanceof Element) {
    const a = e.getBoundingClientRect();
    place(menu, { x: RTL ? a.right : a.left, y: a.bottom + 4 });
  } else if (e && (e.clientX || e.clientY)) place(menu, { x: e.clientX, y: e.clientY });
  else {
    const a = e?.target?.getBoundingClientRect?.() || { right: innerWidth / 2, top: innerHeight / 2 };
    place(menu, { x: RTL ? a.right : a.left, y: a.top + 20 });
  }
  menu.querySelector(".ctx-item:not([disabled])")?.focus({ preventScroll: true });
}

function onKey(e) {
  if (!menu || menu.hidden) return;
  const inSub = !subMenu.hidden && subMenu.contains(document.activeElement);
  const box = inSub ? subMenu : menu;
  const items = [...box.querySelectorAll(".ctx-item:not([disabled])")];
  const i = items.indexOf(document.activeElement);
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (inSub) { subMenu.hidden = true; menu.querySelector("[aria-haspopup]:focus, .ctx-item")?.focus(); } else closeMenu(); }
  else if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
  else if (e.key === KEY_IN && !inSub && document.activeElement?.getAttribute("aria-haspopup")) { e.preventDefault(); document.activeElement.click(); }
  else if (e.key === KEY_OUT && inSub) { e.preventDefault(); subMenu.hidden = true; }
  else if (e.key === "Tab") { e.preventDefault(); }
  else return;
  e.stopPropagation();
}

/** كليك يمين على عنصر + ضغطة مطوّلة على الجوال (آيفون ما يطلق contextmenu) */
export function onContext(el, fn) {
  let t = null, start = null, fired = false, firedAt = 0;
  el.addEventListener("contextmenu", (e) => { e.preventDefault(); if (Date.now() - firedAt < 900) return; fn(e); });
  el.addEventListener("touchstart", (e) => {
    fired = false;
    const p = e.touches[0]; start = { x: p.clientX, y: p.clientY };
    t = setTimeout(() => { fired = true; firedAt = Date.now(); fn({ clientX: start.x, clientY: start.y, preventDefault() {}, target: el, touch: true }); }, 550);
  }, { passive: true });
  const cancel = () => { clearTimeout(t); t = null; };
  el.addEventListener("touchmove", (e) => { const p = e.touches[0]; if (start && Math.hypot(p.clientX - start.x, p.clientY - start.y) > 10) cancel(); }, { passive: true });
  el.addEventListener("touchend", (e) => { cancel(); if (fired) { e.preventDefault(); fired = false; } });
  el.addEventListener("touchcancel", cancel);
}
