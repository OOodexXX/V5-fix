// ============================================================
// طلب جديد يدوي (المالك والمدير): زبون جاء للمحل أو كلّمك على
// الهاتف/WhatsApp، أو طلب قديم تبي تدخله للمحاسبة.
// ينحفظ بنفس شكل طلبات الموقع + source: "manual".
// ============================================================
import { h, $, clear, STATUSES, money, toast, errMsg, waNumber, CATEGORY_LIST, categoryOf, confirmBox } from "./util.js";
import { requestClose } from "./dialogs.js";
import { state } from "./state.js";
import * as data from "./data.js";
import { tr } from "./i18n.js";

const WILAYAS = ["أدرار", "الشلف", "الأغواط", "أم البواقي", "باتنة", "بجاية", "بسكرة", "بشار", "البليدة", "البويرة", "تمنراست", "تبسة", "تلمسان", "تيارت", "تيزي وزو", "الجزائر", "الجلفة", "جيجل", "سطيف", "سعيدة", "سكيكدة", "سيدي بلعباس", "عنابة", "قالمة", "قسنطينة", "المدية", "مستغانم", "المسيلة", "معسكر", "ورقلة", "وهران", "البيض", "إليزي", "برج بوعريريج", "بومرداس", "الطارف", "تندوف", "تيسمسيلت", "الوادي", "خنشلة", "سوق أهراس", "تيبازة", "ميلة", "عين الدفلى", "النعامة", "عين تموشنت", "غرداية", "غليزان", "تيميمون", "برج باجي مختار", "أولاد جلال", "بني عباس", "عين صالح", "عين قزام", "تقرت", "جانت", "المغير", "المنيعة"];
const PAYS = [
  { id: "cash", label: tr("💵 نقداً في المحل") },
  { id: "cod", label: tr("🚚 الدفع عند الاستلام") },
  { id: "ccp", label: tr("🏧 بريد موب / CCP") },
  { id: "chargily", label: tr("💳 بطاقة") },
];

let dlg = null;

/** ينشئ رقم طلب بنفس شكل الموقع: A3M-XXXX-XXXX-XXXX (عشوائي، ما ينخمّن) */
function newOrderId() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const r = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => A[b % A.length]).join("");
  return `A3M-${r(4)}-${r(4)}-${r(4)}`;
}

const numVal = (el) => Math.max(0, Number(String(el.value).replace(/[^\d.]/g, "")) || 0);

export function openNewOrder() {
  if (!dlg) { dlg = h("dialog", { class: "wide", id: "newOrderDlg", "aria-label": tr("طلب جديد") }); document.body.append(dlg); }

  // ─ الزبون
  const f = (ph, extra = {}) => h("input", { class: "input", placeholder: ph, autocomplete: "off", ...extra });
  const name = f(tr("اسم الزبون *"), { maxlength: "100" });
  const phone = f(tr("الهاتف (0550…)"), { type: "tel", dir: "ltr", maxlength: "20" });
  const wilaya = f(tr("الولاية"), { list: "wilayaList", maxlength: "40" });
  const city = f(tr("البلدية"), { maxlength: "60" });
  const address = f(tr("العنوان"), { maxlength: "400" });
  const email = f(tr("الإيميل (اختياري)"), { type: "email", dir: "ltr", maxlength: "120" });
  const notes = h("textarea", { class: "input", rows: "2", placeholder: tr("ملاحظات الزبون (اختياري)"), maxlength: "500" });
  const hint = h("div", { class: "muted no-hint" });
  // زبون قديم؟ نعبّي بياناته من آخر طلب له
  phone.addEventListener("change", () => {
    const key = waNumber(phone.value);
    if (!key) { hint.textContent = ""; return; }
    const prev = state.orders.find((o) => waNumber(o.customer?.phone) === key);
    if (!prev) { hint.textContent = tr("🆕 زبون جديد"); return; }
    const c = prev.customer || {};
    if (!name.value) name.value = c.name || "";
    if (!wilaya.value) wilaya.value = c.wilaya || "";
    if (!city.value) city.value = c.city || "";
    if (!address.value) address.value = c.address || "";
    if (!email.value) email.value = c.email || "";
    hint.textContent = tr("👤 زبون قديم: {0} ({1} طلب). عبّينا بياناته.", c.name || "—", state.orders.filter((o) => waNumber(o.customer?.phone) === key).length);
  });

  // ─ المنتجات
  const rowsBox = h("div", { class: "no-items" });
  const productNames = [...new Set(state.orders.flatMap((o) => (o.cart || []).map((it) => it.name)).filter(Boolean))].slice(0, 200);
  const addRow = (focus) => {
    const pname = f(tr("المنتج *"), { list: "productList", maxlength: "120", class: "input p-name" });
    const qty = f(tr("الكمية"), { type: "number", min: "1", value: "1", inputmode: "numeric", class: "input p-qty" });
    const price = f(tr("سعر الحبة"), { type: "number", min: "0", inputmode: "numeric", class: "input p-price" });
    const cat = h("select", { class: "select p-cat", "aria-label": tr("القسم") }, CATEGORY_LIST.map((c) => h("option", { value: c.id }, c.label)));
    const details = f(tr("المقاس / اللون / نوع الطباعة"), { maxlength: "120", class: "input p-det" });
    const line = h("div", { class: "p-line muted" });
    cat.value = "other";
    const del = h("button", { type: "button", class: "list-x p-del", "aria-label": tr("حذف المنتج") }, "✕");
    const row = h("div", { class: "no-item" }, pname, qty, price, cat, del, details, line);
    let catTouched = false;
    cat.addEventListener("change", () => { catTouched = true; });
    pname.addEventListener("input", () => { if (!catTouched) cat.value = categoryOf({ name: pname.value }).id; });
    [qty, price].forEach((el) => el.addEventListener("input", recalc));
    del.addEventListener("click", () => { if (rowsBox.children.length > 1) { row.remove(); recalc(); } });
    row._get = () => ({ name: pname.value.trim(), qty: Math.max(1, Math.round(numVal(qty)) || 1), price: numVal(price), category: cat.value, details: details.value.trim() });
    row._line = line;
    rowsBox.append(row);
    if (focus) pname.focus();
  };
  addRow();
  const addBtn = h("button", { type: "button", class: "btn-dashed", onclick: () => addRow(true) }, tr("+ منتج ثاني"));

  // ─ السعر والخصم والتوصيل
  const discount = f(tr("الخصم"), { type: "number", min: "0", inputmode: "numeric" });
  const discType = h("select", { class: "select", "aria-label": tr("نوع الخصم") }, h("option", { value: "amount" }, tr("دج")), h("option", { value: "pct" }, "%"));
  const discLabel = f(tr("سبب الخصم (مثلاً: زبون دائم)"), { maxlength: "40" });
  const shipping = f(tr("التوصيل (دج)"), { type: "number", min: "0", inputmode: "numeric" });
  [discount, shipping].forEach((el) => el.addEventListener("input", recalc));
  discType.addEventListener("change", recalc);

  // ─ الدفع والحالة والتاريخ
  const pay = h("select", { class: "select", "aria-label": tr("طريقة الدفع") }, PAYS.map((p) => h("option", { value: p.id }, p.label)));
  const paid = h("input", { class: "input", type: "number", min: "0", step: "any", inputmode: "decimal", placeholder: "0", "aria-label": tr("المدفوع الآن") });
  const paidAll = h("button", { type: "button", class: "btn sec small", onclick: () => { paid.value = String(totals().total); recalc(); } }, tr("كامل"));
  paid.addEventListener("input", recalc);
  const status = h("select", { class: "select", "aria-label": tr("الحالة") }, STATUSES.map((s) => h("option", { value: s.id, selected: s.id === "confirmed" }, `${s.icon} ${s.label}`)));
  const today = new Date(); const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const date = h("input", { class: "input date", type: "date", value: iso(today), max: iso(today), "aria-label": tr("تاريخ الطلب") });
  const note = h("textarea", { class: "input", rows: "2", placeholder: tr("ملاحظة داخلية (الزبون ما يشوفها)"), maxlength: "1000" });
  const mine = h("input", { type: "checkbox", checked: true });

  const sumBox = h("div", { class: "no-sum" });
  function totals() {
    const items = [...rowsBox.children].map((r) => r._get());
    const subtotal = items.reduce((s, it) => s + it.qty * it.price, 0);
    const d = numVal(discount);
    const disc = Math.min(subtotal, Math.round(discType.value === "pct" ? subtotal * Math.min(d, 100) / 100 : d));
    const ship = Math.round(numVal(shipping));
    return { items, subtotal: Math.round(subtotal), disc, ship, total: Math.max(0, Math.round(subtotal - disc + ship)) };
  }
  function recalc() {
    const t = totals();
    [...rowsBox.children].forEach((r) => { const it = r._get(); r._line.textContent = it.price ? "= " + money(it.qty * it.price) : ""; });
    clear(sumBox,
      h("div", { class: "row" }, h("span", { class: "row-l" }, tr("المجموع")), h("span", {}, money(t.subtotal))),
      t.disc ? h("div", { class: "row" }, h("span", { class: "row-l" }, tr("الخصم")), h("span", {}, "− " + money(t.disc))) : null,
      h("div", { class: "row" }, h("span", { class: "row-l" }, tr("التوصيل")), h("span", {}, t.ship ? money(t.ship) : tr("مجاني"))),
      h("div", { class: "row total" }, h("span", {}, tr("الإجمالي")), h("span", {}, money(t.total))),
      numVal(paid) > 0 ? h("div", { class: "row" }, h("span", { class: "row-l" }, tr("دفع الآن")), h("span", {}, money(numVal(paid)))) : null,
      numVal(paid) > 0 ? h("div", { class: "row" }, h("span", { class: "row-l" }, tr("باقي عليه")), h("span", {}, t.total - numVal(paid) > 0 ? money(t.total - numVal(paid)) : tr("✅ خالص"))) : null);
  }

  const err = h("div", { class: "login-err", role: "alert" });
  const save = h("button", { type: "button", class: "btn blue" }, tr("💾 احفظ الطلب"));
  const cancel = h("button", { type: "button", class: "btn sec", onclick: () => requestClose(dlg) }, tr("إلغاء"));
  save.addEventListener("click", async () => {
    err.textContent = "";
    const t = totals();
    const items = t.items.filter((it) => it.name);
    if (!name.value.trim()) { err.textContent = tr("اكتب اسم الزبون"); name.focus(); return; }
    if (!items.length) { err.textContent = tr("أضف منتج واحد على الأقل"); rowsBox.querySelector(".p-name")?.focus(); return; }
    const zero = items.some((it) => !it.price);
    if (zero && !save._zeroOk) { save._zeroOk = true; err.textContent = tr("⚠️ فيه منتج سعره 0. لو هذا مقصود اضغط حفظ مرة ثانية."); return; }
    const d = new Date(date.value + "T12:00:00");
    const isToday = !date.value || date.value === iso(new Date());
    const st = status.value;
    const order = {
      id: newOrderId(),
      status: st,
      customer: {
        name: name.value.trim().slice(0, 100), phone: phone.value.trim().slice(0, 20),
        wilaya: wilaya.value.trim(), city: city.value.trim(), address: address.value.trim(),
        ...(email.value.trim() ? { email: email.value.trim().toLowerCase() } : {}),
        ...(notes.value.trim() ? { notes: notes.value.trim() } : {}),
      },
      cart: items.map((it) => ({ name: it.name, qty: it.qty, price: it.price, category: it.category, ...(it.details ? { details: it.details } : {}) })),
      pricing: {
        subtotal: t.subtotal, shipping: t.ship, total: t.total,
        ...(t.disc ? { codeDiscount: t.disc, codeUsed: discLabel.value.trim() || (discType.value === "pct" ? tr("خصم {0}%", numVal(discount)) : tr("خصم يدوي")) } : {}),
      },
      payment: { method: pay.value, ...(numVal(paid) >= t.total && t.total > 0 ? { status: "paid" } : {}) },
      ...(note.value.trim() ? { adminNote: note.value.trim() } : {}),
    };
    save.disabled = true; save.textContent = tr("⏳ جاري الحفظ…");
    try {
      await data.createManualOrder(order, { at: isToday ? null : d, assignToMe: mine.checked, paidNow: numVal(paid) });
      dlg.close();
      toast(tr("✅ انضاف الطلب ") + order.id, `${order.customer.name} · ${money(order.pricing.total)}`);
      if (state.filter !== "all" && state.filter !== "active" && state.filter !== st) state.filter = "all";
      setTimeout(() => state.openOrder(order.id), 300);
    } catch (e) {
      err.textContent = e?.code === "permission-denied" ? tr("القواعد ما تسمح. تأكد إنك نشرت firestore.rules الجديدة.") : tr("ما انحفظ: ") + errMsg(e);
    }
    save.disabled = false; save.textContent = tr("💾 احفظ الطلب");
  });

  const sec = (title, ...kids) => h("fieldset", { class: "no-sec" }, h("legend", {}, title), ...kids);
  clear(dlg,
    h("div", { class: "dlg-ttl" }, tr("➕ طلب جديد")),
    h("datalist", { id: "wilayaList" }, WILAYAS.map((w) => h("option", { value: w }))),
    h("datalist", { id: "productList" }, productNames.map((n) => h("option", { value: n }))),
    sec(tr("👤 الزبون"), h("div", { class: "no-grid" }, phone, name, wilaya, city), address, email, notes, hint),
    sec(tr("🛒 المنتجات"), rowsBox, addBtn),
    sec(tr("💰 الخصم والتوصيل"), h("div", { class: "no-grid" }, h("div", { class: "no-disc" }, discount, discType), discLabel, shipping)),
    sec(tr("📋 الطلب"), h("div", { class: "no-grid" },
      h("label", { class: "no-lbl" }, tr("طريقة الدفع"), pay),
      h("label", { class: "no-lbl" }, tr("الحالة"), status),
      h("label", { class: "no-lbl" }, tr("التاريخ"), date),
      h("label", { class: "no-lbl" }, tr("المدفوع الآن (دج)"), h("div", { class: "no-disc" }, paid, paidAll))),
      note,
      h("label", { class: "no-check" }, mine, tr(" أنا ماسك هذا الطلب"))),
    sumBox, err,
    h("div", { class: "dlg-btns" }, cancel, save));
  recalc();
  let dirty = false;
  dlg.oninput = () => { dirty = true; if (err.textContent && !err.textContent.startsWith("⚠️")) err.textContent = ""; save._zeroOk = false; };
  // لو كتب شي ثم سكّر (✕، Esc، برا النافذة، إلغاء) نسأله قبل ما يضيع
  dlg.beforeClose = async () => !dirty || save.disabled || confirmBox(tr("تسكّر بدون حفظ؟"), tr("البيانات اللي كتبتها في الطلب بتضيع."), tr("سكّر بدون حفظ"));
  dlg.showModal();
  phone.focus();
}
