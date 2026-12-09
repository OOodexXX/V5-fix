// ============================================================
// الطباعة: وصل الطلب، كشف حساب الزبون أو المجموعة، وورقة شغل
// للمطبعة (بدون أسعار). نرسم في #printArea ونطبع الصفحة نفسها
// (CSS @media print يخفي كل شي ثاني) عشان يشتغل مع CSP.
// ============================================================
import { h, $, clear, toDate, money, num, statusLabel, statusOf, orderTotal, paidOf, dueOf, isLost, hasPaymentLog } from "./util.js";
import { can } from "./roles.js";
import { nameOf } from "./people.js";
import { tr, LOCALE } from "./i18n.js";

const SHOP = { name: "A3M Print", tag: tr("مطبعة A3M"), phone: "0550 90 18 72" };
const PAY_LABEL = { cash: tr("نقداً"), cod: tr("عند الاستلام"), ccp: tr("بريد موب / CCP"), chargily: tr("بطاقة") };
const d8 = (d) => d ? d.toLocaleDateString(LOCALE, { year: "numeric", month: "2-digit", day: "2-digit" }) : "—";

function header(title, sub) {
  return h("div", { class: "p-head" },
    h("div", {}, h("div", { class: "p-shop" }, SHOP.name), h("div", { class: "p-muted" }, SHOP.tag + " · " + SHOP.phone)),
    h("div", { class: "p-doc" }, h("div", { class: "p-title" }, title), sub ? h("div", { class: "p-muted" }, sub) : null));
}
const kv = (k, v) => v ? h("div", { class: "p-kv" }, h("span", {}, k), h("b", {}, v)) : null;

function paymentsOf(o) {
  if (hasPaymentLog(o)) return o.payments.slice().sort((a, b) => (toDate(a.at)?.getTime() || 0) - (toDate(b.at)?.getTime() || 0));
  return paidOf(o) > 0 ? [{ amount: paidOf(o), method: o.payment?.method, note: tr("مدفوع"), at: o.updatedAt || o.createdAt }] : [];
}

/** وصل طلب واحد. withMoney=false = ورقة شغل للمطبعة */
function orderSheet(o, withMoney) {
  const c = o.customer || {}, p = o.pricing || {};
  const items = (o.cart || []).map((it) => {
    const qty = Number(it.qty) || 1;
    const sub = [it.size && tr("المقاس: {0}", it.size), it.color && tr("اللون: {0}", it.color), it.printType && tr("الطباعة: {0}", it.printType), it.details].filter(Boolean).join(" · ");
    return h("tr", {}, h("td", {}, it.name || "—", sub ? h("div", { class: "p-muted" }, sub) : null), h("td", { class: "n" }, num(qty)),
      withMoney ? h("td", { class: "n" }, money(it.price)) : null, withMoney ? h("td", { class: "n" }, money((Number(it.price) || 0) * qty)) : null);
  });
  const pays = withMoney ? paymentsOf(o) : [];
  const due = dueOf(o);
  return h("section", { class: "p-page" },
    header(withMoney ? tr("وصل طلب") : tr("ورقة شغل"), o.id),
    h("div", { class: "p-grid" },
      h("div", { class: "p-box" }, h("div", { class: "p-ttl" }, tr("الزبون")), kv(tr("الاسم"), c.name),
        withMoney || can.seeContact() ? kv(tr("الهاتف"), c.phone) : null, kv(tr("الولاية"), [c.wilaya, c.city].filter(Boolean).join(" — ")),
        withMoney ? kv(tr("العنوان"), c.address) : null),
      h("div", { class: "p-box" }, h("div", { class: "p-ttl" }, tr("الطلب")), kv(tr("الرقم"), o.id), kv(tr("التاريخ"), d8(toDate(o.createdAt))),
        kv(tr("الحالة"), statusLabel(statusOf(o))), withMoney ? kv(tr("الدفع"), PAY_LABEL[o.payment?.method] || o.payment?.method) : null,
        o.assignedTo ? kv(tr("ماسكه"), nameOf(o.assignedTo)) : null)),
    h("table", { class: "p-table" },
      h("thead", {}, h("tr", {}, h("th", {}, tr("المنتج")), h("th", { class: "n" }, tr("الكمية")), withMoney ? h("th", { class: "n" }, tr("السعر")) : null, withMoney ? h("th", { class: "n" }, tr("المجموع")) : null)),
      h("tbody", {}, items)),
    withMoney ? h("div", { class: "p-totals" },
      kv(tr("المجموع"), money(p.subtotal ?? orderTotal(o))),
      p.bulkDiscount ? kv(tr("خصم الجملة"), "− " + money(p.bulkDiscount)) : null,
      p.codeDiscount ? kv(tr("خصم") + (p.codeUsed ? ` (${p.codeUsed})` : ""), "− " + money(p.codeDiscount)) : null,
      typeof p.shipping === "number" ? kv(tr("التوصيل"), p.shipping ? money(p.shipping) : tr("مجاني")) : null,
      h("div", { class: "p-kv big" }, h("span", {}, tr("الإجمالي")), h("b", {}, money(orderTotal(o)))),
      h("div", { class: "p-kv" }, h("span", {}, tr("دفع")), h("b", {}, money(isLost(o) ? 0 : paidOf(o)))),
      h("div", { class: "p-kv big" + (due > 0 ? " due" : "") }, h("span", {}, tr("الباقي")), h("b", {}, due > 0 ? money(due) : tr("خالص ✓")))) : null,
    pays.length ? h("div", { class: "p-box" }, h("div", { class: "p-ttl" }, tr("الدفعات")),
      pays.map((x) => h("div", { class: "p-kv" }, h("span", {}, d8(toDate(x.at)) + " · " + (PAY_LABEL[x.method] || x.method || "") + (x.note ? " · " + x.note : "")), h("b", {}, money(x.amount))))) : null,
    !withMoney && o.adminNote ? h("div", { class: "p-box" }, h("div", { class: "p-ttl" }, tr("ملاحظة")), h("div", {}, o.adminNote)) : null,
    h("div", { class: "p-foot" }, withMoney ? tr("شكراً لتعاملك مع A3M Print") : tr("طُبعت ") + d8(new Date())));
}

/** كشف حساب: كل طلبات الزبون (أو المجموعة) مع الدفع والباقي */
function statementSheet(title, sub, orders, people) {
  const list = orders.slice().sort((a, b) => (toDate(a.createdAt)?.getTime() || 0) - (toDate(b.createdAt)?.getTime() || 0));
  const live = list.filter((o) => !isLost(o) && !o.archived);
  const total = live.reduce((s, o) => s + orderTotal(o), 0);
  const paid = live.reduce((s, o) => s + paidOf(o), 0);
  const due = list.reduce((s, o) => s + dueOf(o), 0);
  const showWho = people && people.size > 1;
  return h("section", { class: "p-page" },
    header(tr("كشف حساب"), sub),
    h("div", { class: "p-box" }, h("div", { class: "p-ttl" }, title),
      h("div", { class: "p-sum" },
        h("div", {}, h("div", { class: "p-muted" }, tr("مجموع الطلبات")), h("b", {}, money(total))),
        h("div", {}, h("div", { class: "p-muted" }, tr("دفع")), h("b", {}, money(paid))),
        h("div", { class: due > 0 ? "due" : "" }, h("div", { class: "p-muted" }, tr("الباقي")), h("b", {}, due > 0 ? money(due) : tr("خالص ✓"))))),
    h("table", { class: "p-table" },
      h("thead", {}, h("tr", {}, h("th", {}, tr("التاريخ")), h("th", {}, tr("الطلب")), showWho ? h("th", {}, tr("الزبون")) : null, h("th", {}, tr("الحالة")),
        h("th", { class: "n" }, tr("الإجمالي")), h("th", { class: "n" }, tr("دفع")), h("th", { class: "n" }, tr("الباقي")))),
      h("tbody", {}, list.map((o) => h("tr", { class: isLost(o) ? "lost" : "" },
        h("td", {}, d8(toDate(o.createdAt))), h("td", { class: "mono" }, o.id), showWho ? h("td", {}, o.customer?.name || "—") : null,
        h("td", {}, statusLabel(statusOf(o))), h("td", { class: "n" }, money(orderTotal(o))),
        h("td", { class: "n" }, isLost(o) ? "—" : money(paidOf(o))), h("td", { class: "n" }, dueOf(o) > 0 ? money(dueOf(o)) : "—")))),
      h("tfoot", {}, h("tr", {}, h("td", { colspan: showWho ? "4" : "3" }, tr("المجموع")), h("td", { class: "n" }, money(total)), h("td", { class: "n" }, money(paid)), h("td", { class: "n" }, money(due))))),
    h("div", { class: "p-foot" }, tr("طُبع ") + d8(new Date()) + " · " + SHOP.name));
}

function doPrint(...pages) {
  const area = $("printArea");
  clear(area, pages);
  document.body.classList.add("printing");
  const done = () => { document.body.classList.remove("printing"); clear(area); window.removeEventListener("afterprint", done); };
  window.addEventListener("afterprint", done);
  // ننتظر الرسم قبل نافذة الطباعة
  requestAnimationFrame(() => setTimeout(() => { window.print(); if (!("onafterprint" in window)) done(); }, 50));
}

/** وصل (أو ورقة شغل للمطبعة) لطلب أو أكثر، كل واحد في صفحة */
export function printOrders(orders, { work = false } = {}) {
  const withMoney = !work && can.seeMoney();
  doPrint(orders.map((o) => orderSheet(o, withMoney)));
}
export const printOrder = (o, opts) => printOrders([o], opts);

/** كشف حساب زبون: c من buildCustomers */
export function printStatement(c) {
  doPrint(statementSheet(c.name || "—", [c.phone, c.wilaya].filter(Boolean).join(" · "), c.orders, null));
}
/** كشف حساب مجموعة */
export function printGroupStatement(name, members) {
  const orders = members.flatMap((c) => c.orders);
  doPrint(statementSheet("👥 " + name, tr("{0} فرد", num(members.length)), orders, new Set(members.map((c) => c.key))));
}
/** كشف لعدة زبائن (من التحديد) */
export function printStatements(customers) {
  doPrint(customers.map((c) => statementSheet(c.name || "—", [c.phone, c.wilaya].filter(Boolean).join(" · "), c.orders, null)));
}
