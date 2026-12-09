// تنبيه "الأرقام محسوبة على جزء من الطلبات" مع زر تحميل الكل
import { h, clear, num } from "./util.js";
import { state } from "./state.js";
import { tr } from "./i18n.js";

export function renderPartial(el) {
  const partial = state.orders.length >= state.pageSize;
  el.hidden = !partial;
  if (!partial) return;
  clear(el, tr("الأرقام هنا محسوبة على آخر {0} طلب بس. ", num(state.orders.length)),
    h("button", { type: "button", class: "btn sec", onclick: () => state.loadAll() }, tr("حمّل كل الطلبات")));
}
