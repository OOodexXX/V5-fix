// ============================================================
// كل النوافذ: الضغط برا النافذة (على الخلفية المعتمة) يسكّرها، وزر ✕.
// النافذة تقدر تمنع الإغلاق بـ dlg.beforeClose = async () => false
// (مثلاً الطلب الجديد يسأل لو فيه بيانات مكتوبة).
// ============================================================
import { h } from "./util.js";
import { tr } from "./i18n.js";
import { menuOpen } from "./ctxmenu.js";

let downOnBackdrop = null;

/** يحاول يسكّر النافذة (يمر على beforeClose ثم حدث cancel) */
export async function requestClose(dlg) {
  if (!dlg?.open) return;
  if (typeof dlg.beforeClose === "function" && (await dlg.beforeClose()) === false) return;
  const ev = new Event("cancel", { cancelable: true });
  dlg.dispatchEvent(ev);
  if (!ev.defaultPrevented && dlg.open) dlg.close();
}

const outside = (dlg, e) => {
  const r = dlg.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
};

export function initDialogs() {
  // نسجّل وين بدأت الضغطة: لو بدأت داخل النافذة (تحديد نص مثلاً) ما نسكّر
  document.addEventListener("pointerdown", (e) => {
    downOnBackdrop = e.target instanceof HTMLDialogElement && e.target.open && outside(e.target, e) ? e.target : null;
  }, true);
  document.addEventListener("click", (e) => {
    const dlg = e.target;
    if (dlg instanceof HTMLDialogElement && dlg === downOnBackdrop && outside(dlg, e)) requestClose(dlg);
    downOnBackdrop = null;
  });
  // Esc يمر على نفس المنطق (beforeClose). النافذة اللي فوق هي اللي فيها التركيز
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || menuOpen()) return;
    const open = e.target?.closest?.("dialog[open]");
    if (open && typeof open.beforeClose === "function") { e.preventDefault(); e.stopPropagation(); requestClose(open); }
  }, true);
  // كل نافذة تنفتح ياخذ زر ✕ (حتى اللي تنبني من جديد كل مرة)
  const show = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () { if (!this.hasAttribute("data-nox")) addCloseX(this); return show.call(this); };
}

/** يضيف زر ✕ في زاوية النافذة */
export function addCloseX(dlg) {
  if (dlg.querySelector(":scope > .dlg-x")) return;
  const x = h("button", { type: "button", class: "dlg-x", "aria-label": tr("إغلاق"), title: tr("إغلاق (Esc)") }, "✕");
  x.addEventListener("click", () => requestClose(dlg));
  dlg.prepend(x);
}
