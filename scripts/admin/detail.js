// ============================================================
// تفاصيل الطلب: بيانات الزبون، الدفع، المنتجات، ملفات التصميم،
// سجل الحالات، ملاحظة داخلية، والأزرار.
// ============================================================
import {
  h, $, clear, STATUSES, statusOf, statusIcon, statusLabel, badge, toDate, fmtDateTime,
  money, waNumber, toast, errMsg, confirmBox, copy, safeUrl,
  paidOf, dueOf, orderTotal, hasPaymentLog, isLost, customerKey,
} from "./util.js";
import * as data from "./data.js";
import { state } from "./state.js";
import { listsOf, openPicker } from "./lists.js";
import { can, roleInfo } from "./roles.js";
import { nameOf, activePeople } from "./people.js";
import { PRODUCTION_STATUSES } from "./roles.js";
import { printOrder } from "./print.js";
import { tr } from "./i18n.js";
import { designOrderCard } from "./design.js";
import { priceCheckBox } from "./pricecheck.js";

const PAY = {
  cash:     { label: tr("💵 نقداً في المحل") },
  cod:      { label: tr("💵 الدفع عند الاستلام") },
  ccp:      { label: tr("🏧 بريد موب / CCP") },
  chargily: { label: tr("💳 بطاقة (Chargily)") },
};
const SHOP_WHATSAPP = "213550901872";

const row = (label, value) => h("div", { class: "row" }, h("span", { class: "row-l" }, label), h("span", { class: "row-r" }, value ?? "—"));

export function renderDetail(order, goChat) {
  const pane = $("detailPane");
  const c = order.customer || {}, p = order.pricing || {}, pay = order.payment || {};
  const status = statusOf(order);
  const phone = String(c.phone || "");
  const wa = waNumber(phone);

  // ─ الرأس + تغيير الحالة
  const needsPriceReview = order.source !== "manual" && !order.priceReviewed;
  const allowed = can.statuses(STATUSES, status).filter((item) =>
    !(needsPriceReview && ["pending", "pending_payment"].includes(status)
      && ["confirmed", "printing", "ready", "shipped", "delivered"].includes(item.id)));
  const select = allowed.length && !order.archived ? h("select", { class: "select", "aria-label": tr("تغيير الحالة") },
    allowed.map((s) => h("option", { value: s.id, selected: s.id === status }, `${s.icon} ${s.label}`))) : null;
  select?.addEventListener("change", () => changeStatus(order, select.value, select));

  const head = h("div", { class: "detail-hd" },
    h("div", {},
      h("div", { class: "detail-id mono" }, order.id),
      h("div", { class: "detail-time" }, "📅 ", fmtDateTime(toDate(order.createdAt)),
        order.source === "manual" ? h("span", { class: "manual-tag" }, tr("✍️ يدوي") + (order.createdBy ? " · " + nameOf(order.createdBy) : "")) : null)),
    h("div", { class: "status-row" }, order.archived ? badge("archived") : badge(status), select));

  // ─ تنبيهات
  const alerts = [];
  if (order.archived) alerts.push(h("div", { class: "alert grey" }, tr("🗄️ هذا الطلب في الأرشيف. رجّعه عشان تقدر تعدّل حالته.")));
  if (pay.method === "ccp" && WAITINGish(status) && can.chat()) {
    alerts.push(h("div", { class: "alert gold" },
      tr("⚠️ الطلب بانتظار إيصال التحويل عبر بريد موب / CCP. اطلبه من الزبون في المحادثة أو على "),
      h("a", { href: `https://wa.me/${SHOP_WHATSAPP}`, target: "_blank", rel: "noopener" }, "WhatsApp"), "."));
  }

  // ─ الزبون والدفع
  const customer = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("👤 الزبون")),
    row(tr("الاسم"), c.name),
    can.seeContact() ? row(tr("الهاتف"), h("span", { class: "mono" }, phone || "—")) : null,
    row(tr("الولاية"), [c.wilaya, c.city].filter(Boolean).join(" — ") || "—"),
    can.seeContact() ? row(tr("العنوان"), c.address) : null,
    can.seeContact() && c.email ? row(tr("البريد"), h("span", { class: "mono" }, c.email)) : null,
    c.notes ? row(tr("ملاحظات الزبون"), c.notes) : null,
    groupsRow(order),
    can.seeContact() ? (order.userId ? row(tr("الحساب"), tr("مسجّل")) : row(tr("الحساب"), tr("زائر"))) : null);

  const shipping = typeof p.shipping === "number" ? (p.shipping === 0 ? tr("مجاني") : money(p.shipping)) : "—";
  const payment = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("💳 الدفع")),
    row(tr("الطريقة"), PAY[pay.method]?.label || pay.method || "—"),
    pay.status && !hasPaymentLog(order) ? row(tr("حالة الدفع"), pay.status === "paid" ? tr("✅ مدفوع") : pay.status) : null,
    row(tr("المجموع الجزئي"), money(p.subtotal)),
    p.bulkDiscount ? row(tr("خصم الجملة"), "− " + money(p.bulkDiscount)) : null,
    p.codeDiscount ? row(tr("كود ({0})", p.codeUsed || "—"), "− " + money(p.codeDiscount)) : null,
    row(tr("التوصيل"), shipping),
    h("div", { class: "row total" }, h("span", {}, tr("الإجمالي")), h("span", {}, money(p.total))));

  // ─ المنتجات
  const items = (order.cart || []).map((it) => {
    const img = thumbUrl(it.imgUrl || it.image || it.preview || it.previewUrl);
    let thumb;
    if (img) { thumb = h("img", { class: "thumb", alt: "", loading: "lazy" }); thumb.src = img; }
    else thumb = h("span", { class: "thumb" }, it.emoji || "📦");
    const sub = [it.size && tr("المقاس: {0}", it.size), it.color && tr("اللون: {0}", it.color), it.printType && tr("الطباعة: {0}", it.printType), it.details]
      .filter(Boolean).join(" · ");
    const qty = Number(it.qty) || 1;
    return h("tr", {},
      h("td", {}, h("div", { class: "prod" }, thumb, h("div", {}, h("div", {}, it.name || "—"), sub ? h("div", { class: "prod-sub" }, sub) : null))),
      h("td", { class: "num" }, "× ", qty),
      can.seeMoney() ? h("td", { class: "num" }, money((Number(it.price) || 0) * qty)) : null);
  });
  const products = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("🛒 المنتجات")),
    h("table", { class: "items" },
      h("thead", {}, h("tr", {}, h("th", {}, tr("المنتج")), h("th", { class: "num" }, tr("الكمية")), can.seeMoney() ? h("th", { class: "num" }, tr("السعر")) : null)),
      h("tbody", {}, items.length ? items : h("tr", {}, h("td", { colspan: "3", class: "muted" }, tr("ما فيه منتجات"))))));

  // ─ ملفات الطلب (داخل Firestore، تتحدّث مباشرة)
  const designs = filesCard(order);

  // ─ ملاحظة داخلية (ما يشوفها الزبون)
  const note = h("textarea", { class: "input note-area", placeholder: tr("ملاحظة لك أو للفريق، الزبون ما يشوفها"), maxlength: "1000" });
  note.value = order.adminNote || "";
  const saveNote = h("button", { type: "button", class: "btn sec" }, tr("💾 حفظ الملاحظة"));
  saveNote.addEventListener("click", async () => {
    saveNote.disabled = true;
    try { await data.setOrderNote(order.id, note.value.trim()); toast(tr("✅ انحفظت الملاحظة")); }
    catch (e) { toast(tr("ما انحفظت"), errMsg(e), true); }
    saveNote.disabled = false;
  });
  const noteCard = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("📝 ملاحظة داخلية")), note, h("div", { class: "actions" }, saveNote));

  // ─ سجل الحالات
  const hist = (order.statusHistory || []).slice().sort((a, b) => (toDate(b.at)?.getTime() || 0) - (toDate(a.at)?.getTime() || 0));
  const historyCard = hist.length ? h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("🕓 سجل الحالات")),
    h("ul", { class: "timeline" }, hist.slice(0, 20).map((e) => h("li", {},
      e.status === "archived" ? tr("🗄️ أرشفة") : e.status === "unarchived" ? tr("↩️ رجوع من الأرشيف")
        : e.status === "assigned" ? tr("👷 مسكه {0}", nameOf(e.note)) : e.status === "unassigned" ? tr("👷 شال التعيين")
        : `${statusIcon(e.status)} ${statusLabel(e.status)}`,
      e.note && !["assigned", "unassigned"].includes(e.status) ? h("span", { class: "muted" }, "· " + e.note) : null,
      e.by ? h("span", { class: "who" }, "— " + nameOf(e.by)) : null,
      h("span", { class: "when" }, fmtDateTime(toDate(e.at))))))) : null;

  // ─ مين ماسك الطلب
  const assignCard = renderAssign(order, status);

  // ─ القوائم
  const inLists = listsOf(order.id);

  // ─ الأزرار
  const btn = (cls, label, fn, extra) => h("button", { type: "button", class: "btn " + cls, onclick: fn, ...extra }, label);
  const priceReviewCard = can.reviewPrice() && needsPriceReview && !order.archived
      && ["pending", "pending_payment"].includes(status)
    ? h("div", { class: "card" },
        h("div", { class: "card-ttl" }, tr("🧾 مراجعة السعر قبل التأكيد")),
        h("p", { class: "muted" }, tr("راجع تحذيرات الكتالوج أعلاه، تفاصيل التصميم، الكمية والسعر النهائي. لا تؤكد الطلب قبل التحقق من أن المبلغ صحيح.")),
        btn("green", tr("✅ أؤكد أنني راجعت السعر"), async (e) => {
          const b = e.currentTarget;
          b.disabled = true;
          try {
            await data.reviewOrderPrice(order.id, "تمت مراجعة سعر الطلب يدوياً من لوحة الإدارة.");
            toast(tr("✅ تم تسجيل مراجعة السعر. يمكنك الآن تأكيد الطلب."));
          } catch (error) {
            toast(tr("تعذّرت مراجعة السعر"), errMsg(error), true);
            b.disabled = false;
          }
        }))
    : null;
  const actions = h("div", { class: "actions" },
    status === "pending" && !order.archived && can.chat()
      ? btn("green", tr("📞 تم التأكيد بالهاتف"), () => changeStatus(order, "confirmed", null, tr("تأكيد بالهاتف"))) : null,
    wa && can.seeContact() ? h("a", { class: "btn wa", target: "_blank", rel: "noopener",
      href: `https://wa.me/${wa}?text=${encodeURIComponent(tr("مرحباً {0}، بخصوص طلبك {1} من A3M Print", c.name || "", order.id))}` }, "💬 WhatsApp") : null,
    phone && can.seeContact() ? h("a", { class: "btn sec", href: `tel:${phone.replace(/[^\d+]/g, "")}` }, tr("📞 اتصال")) : null,
    can.chat() ? btn("blue", tr("💬 المحادثة"), goChat) : null,
    can.seeMoney() ? btn("sec", tr("🖨️ اطبع الوصل"), () => printOrder(order), { title: "Ctrl+P" }) : null,
    btn("sec", tr("📄 ورقة شغل"), () => printOrder(order, { work: true }), { title: tr("للمطبعة، بدون أسعار") }),
    btn("sec", tr("📤 أرسله للفريق"), () => state.shareToTeam?.(order.id)),
    btn("sec", tr("📋 نسخ رقم الطلب"), (e) => copy(order.id, e.currentTarget)),
    phone && can.seeContact() ? btn("sec", tr("📋 نسخ الهاتف"), (e) => copy(phone, e.currentTarget)) : null,
    btn("violet", inLists.length ? tr("📁 القوائم ({0})", inLists.length) : tr("📁 أضف لقائمة"), () => openPicker(order.id)),
    !can.archive() ? null : order.archived
      ? [btn("sec", tr("↩️ رجّعه من الأرشيف"), () => archive(order, false)),
         can.deleteForever() ? btn("danger", tr("🗑️ حذف نهائي"), () => removeForever(order)) : null]
      : btn("danger", tr("🗄️ أرشفة"), () => archive(order, true)));

  clear(pane, head, alerts,
    can.seeMoney() ? priceCheckBox(order) : null,
    priceReviewCard,
    can.seeMoney() ? h("div", { class: "grid2" }, customer, payment) : customer,
    can.seeMoney() ? renderPayments(order) : null,
    assignCard, designOrderCard(order), products, designs, actions,
    can.note() ? noteCard : order.adminNote
      ? h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("📝 ملاحظة من المكتب")), h("div", { class: "note-text" }, order.adminNote)) : null,
    historyCard);
}

function renderAssign(order, status) {
  const me = data.currentEmail().toLowerCase();
  const who = String(order.assignedTo || "").toLowerCase();
  const mine = who && who === me;
  // مين اشتغل عليه: كل اللي غيّروا حالته (من السجل)
  const workers = [...new Set((order.statusHistory || []).map((e) => String(e.by || "").toLowerCase()).filter(Boolean))];
  const canClaim = !order.archived && !mine && (can.assignOthers() || PRODUCTION_STATUSES.includes(status));
  let picker = null;
  if (can.assignOthers() && !order.archived) {
    picker = h("select", { class: "select small", "aria-label": tr("عيّن الطلب لعامل") },
      h("option", { value: "" }, who ? tr("— شيل التعيين —") : tr("— عيّن لـ… —")),
      activePeople().map((p) => h("option", { value: p.email, selected: p.email === who }, `${roleInfo(p.role).icon} ${p.name}`)));
    picker.value = who;
    picker.addEventListener("change", () => assign(order, picker.value, picker));
  }
  return h("div", { class: "card assign-card" + (mine ? " mine" : "") },
    h("div", { class: "card-ttl" }, tr("👷 مين ماسك الطلب")),
    h("div", { class: "assign-row" },
      h("div", { class: "assign-who" }, who
        ? [h("b", {}, mine ? tr("أنت") : nameOf(who)), order.assignedAt ? h("span", { class: "muted" }, tr(" · من ") + fmtDateTime(toDate(order.assignedAt))) : null]
        : h("span", { class: "muted" }, tr("ما أحد ماسكه للحين"))),
      h("div", { class: "assign-actions" },
        canClaim ? h("button", { type: "button", class: "btn green small", onclick: (e) => assign(order, me, e.currentTarget) }, tr("✋ أنا ماسكه")) : null,
        picker)),
    workers.length ? h("div", { class: "muted assign-workers" }, tr("اشتغل عليه: "), workers.map(nameOf).join(tr("، "))) : null);
}

export async function assign(order, email, el) {
  if (el) el.disabled = true;
  try {
    await data.assignOrder(order.id, email);
    const me = data.currentEmail().toLowerCase();
    toast(!email ? tr("👷 انشال التعيين") : email === me ? tr("👷 الطلب صار معك") : tr("👷 صار مع {0}", nameOf(email)));
  } catch (e) { toast(tr("ما صار"), errMsg(e), true); }
  if (el) el.disabled = false;
}

const WAITINGish = (s) => s === "pending" || s === "pending_payment";

export async function changeStatus(order, status, select, note) {
  if (status === order.status) return;
  if (["cancelled", "returned"].includes(status) &&
      !(await confirmBox(tr("تغيير الحالة"), tr("تحوّل الطلب {0} إلى \"{1}\"؟", order.id, statusLabel(status)), tr("نعم")))) {
    if (select) select.value = statusOf(order);
    return;
  }
  try {
    await data.setOrderStatus(order.id, status, note);
    toast(tr("{0} صار الطلب: {1}", statusIcon(status), statusLabel(status)));
  } catch (e) {
    if (select) select.value = statusOf(order);
    toast(tr("ما تغيّرت الحالة"), errMsg(e), true);
  }
}

export async function archive(order, archived) {
  try {
    await data.setArchived(order.id, archived);
    toast(archived ? tr("🗄️ انتقل الطلب للأرشيف") : tr("↩️ رجع الطلب"), archived ? tr("تلقاه في فلتر \"الأرشيف\"") : "");
  } catch (e) { toast(tr("ما صار"), errMsg(e), true); }
}

export async function removeForever(order) {
  const ok = await confirmBox(tr("حذف نهائي"), tr("الطلب {0} بينحذف نهائياً وما فيه تراجع. متأكد؟", order.id), tr("احذف نهائياً"));
  if (!ok) return;
  try {
    await data.deleteOrderForever(order.id);
    toast(tr("🗑️ انحذف الطلب"));
  } catch (e) { toast(tr("ما انحذف"), errMsg(e), true); }
}

// ───── الدفعات: كم دفع وكم باقي ─────
function renderPayments(order) {
  const total = orderTotal(order), paid = paidOf(order), due = dueOf(order);
  const log = hasPaymentLog(order) ? order.payments : null;
  const lost = isLost(order);
  const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 100;
  // حذف دفعة للمالك بس (firestore.rules: غيره يضيف دفعات بس، ما يحذف ولا يعدّل)
  const canRemove = state.role === "owner";

  const summary = h("div", { class: "pay-sum" },
    h("div", { class: "pay-box" }, h("div", { class: "pay-num" }, money(total)), h("div", { class: "pay-lbl" }, tr("الإجمالي"))),
    h("div", { class: "pay-box ok" }, h("div", { class: "pay-num" }, money(paid)), h("div", { class: "pay-lbl" }, tr("دفع"))),
    h("div", { class: "pay-box " + (due > 0 ? "due" : "ok") }, h("div", { class: "pay-num" }, due > 0 ? money(due) : tr("✅ خالص")),
      h("div", { class: "pay-lbl" }, lost ? tr("ملغي/مرتجع") : tr("باقي"))));
  const bar = h("div", { class: "pay-bar", title: pct + "%" }, h("span", { style: `width:${pct}%` }));

  // السجل
  const list = log && log.length ? h("ul", { class: "pay-list" }, log.slice()
    .sort((a, b) => (toDate(a.at)?.getTime() || 0) - (toDate(b.at)?.getTime() || 0))
    .map((x) => h("li", {},
      h("b", {}, money(x.amount)),
      h("span", { class: "muted" }, [PAY[x.method]?.label || x.method, x.note].filter(Boolean).join(" · ")),
      h("span", { class: "when" }, fmtDateTime(toDate(x.at)), x.by ? " — " + nameOf(x.by) : ""),
      canRemove ? h("button", { type: "button", class: "list-x", "aria-label": tr("حذف الدفعة"), onclick: async () => {
        if (!(await confirmBox(tr("حذف الدفعة"), tr("تحذف دفعة {0}؟", money(x.amount)), tr("احذف")))) return;
        try { await data.setPayments(order.id, log.filter((y) => y.id !== x.id)); toast(tr("انحذفت الدفعة")); }
        catch (e) { toast(tr("ما انحذفت"), errMsg(e), true); }
      } }, "✕") : null))) : null;

  // طلب قديم بدون سجل
  const legacy = !log ? h("div", { class: "muted small" }, paid > 0
    ? tr("طلب قديم محسوب مدفوع كامل (مُسلَّم أو مكتوب عليه مدفوع).")
    : tr("ما فيه دفعات مسجّلة.")) : null;
  const startLog = !log && paid > 0 && !order.archived ? h("button", { type: "button", class: "btn sec small", onclick: async () => {
    if (!(await confirmBox(tr("سجّل الدفعات يدوي"), tr("الطلب بيصير كأنه ما دفع شي، وتسجّل كم دفع فعلاً. تكمل؟"), tr("كمّل")))) return;
    try { await data.setPayments(order.id, []); } catch (e) { toast(tr("ما انحفظ"), errMsg(e), true); }
  } }, tr("✏️ مو صحيح؟ سجّل الدفعات يدوي")) : null;

  // إضافة دفعة
  let form = null;
  if (due > 0 && !order.archived) {
    const amount = h("input", { class: "input", type: "number", min: "1", step: "any", inputmode: "decimal", "aria-label": tr("المبلغ"), placeholder: tr("المبلغ") });
    amount.value = String(due);
    const method = h("select", { class: "select", "aria-label": tr("طريقة الدفع") },
      Object.entries(PAY).map(([id, v]) => h("option", { value: id, selected: id === (order.payment?.method === "chargily" ? "chargily" : "cash") }, v.label)));
    const date = h("input", { class: "input date", type: "date", "aria-label": tr("التاريخ") });
    date.value = new Date().toISOString().slice(0, 10);
    const note = h("input", { class: "input", maxlength: "200", placeholder: tr("ملاحظة (اختياري): عربون، دفعة ثانية…") });
    const save = async (value) => {
      const v = Math.round(Number(value) * 100) / 100;
      if (!(v > 0)) { toast(tr("اكتب المبلغ"), "", true); amount.focus(); return; }
      if (v > due + 0.001 && !(await confirmBox(tr("المبلغ أكبر من الباقي"), tr("الباقي {0} بس، وكتبت {1}. تسجّله كذا؟", money(due), money(v)), tr("سجّل")))) return;
      btns.forEach((b) => { b.disabled = true; });
      const d = date.value ? new Date(date.value + "T12:00:00") : null;
      const today = new Date().toISOString().slice(0, 10);
      try {
        await data.addPayment(order.id, log, { amount: v, method: method.value, note: note.value.trim(), at: date.value && date.value !== today ? d : null });
        toast(tr("✅ انسجّلت الدفعة"), tr("{0} · باقي {1}", money(v), money(Math.max(0, due - v))));
      } catch (e) { toast(tr("ما انسجّلت"), errMsg(e), true); btns.forEach((b) => { b.disabled = false; }); }
    };
    const btns = [
      h("button", { type: "button", class: "btn blue", onclick: () => save(amount.value) }, tr("➕ سجّل دفعة")),
      h("button", { type: "button", class: "btn green", onclick: () => save(due) }, tr("💰 دفع الباقي كامل ({0})", money(due))),
    ];
    amount.addEventListener("keydown", (e) => { if (e.key === "Enter") save(amount.value); });
    form = h("div", { class: "pay-form" }, h("div", { class: "inline-form" }, amount, method, date), note, h("div", { class: "actions" }, btns));
  }

  return h("div", { class: "card", id: "payCard" }, h("div", { class: "card-ttl" }, tr("💰 الدفعات")),
    summary, bar, list, legacy, startLog, form);
}

// مجموعات الزبون (مدرسة، شركة…) مع رابط لملفها
function groupsRow(order) {
  if (!can.seeContact()) return null;
  const groups = state.customerMeta.get(customerKey(order))?.groups || [];
  if (!groups.length) return null;
  return row(tr("المجموعة"), h("span", { class: "tags" }, groups.map((g) =>
    h("button", { type: "button", class: "tag group tag-link", title: tr("ملف المجموعة"), onclick: () => state.openGroup?.(g) }, "👥 " + g))));
}

// ───── صور المنتجات في الطلب ─────
// صورة التصميم المصغّرة (data:image من المصمم)، أو مسار صورة المنتج من الكتالوج، أو https
function thumbUrl(u) {
  const s = String(u ?? "").trim();
  if (/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(s)) return s;
  if (/^(assets\/[\w\-./]+)\.(webp|png|jpe?g|gif)$/i.test(s) && !s.includes("..")) return "/" + s;
  return safeUrl(s);
}

// ───── ملفات الطلب: orders/{id}/files (+ روابط الطلبات القديمة) ─────
const KIND = {
  design: { icon: "🎨", label: tr("ملف الزبون") },
  print:  { icon: "🖨️", label: tr("ملف طباعة") },
  source: { icon: "🧩", label: tr("مشروع التصميم (افتحه بزر «فتح» في المصمم)") },
  chat:   { icon: "💬", label: tr("من المحادثة") },
};
let filesWatch = { id: null, unsub: null, list: null, err: null };
function watchFiles(orderId) {
  if (filesWatch.id === orderId) return;
  filesWatch.unsub?.();
  const w = { id: orderId, unsub: null, list: null, err: null };
  filesWatch = w;
  w.unsub = data.watchOrderFiles(orderId,
    (list) => { w.list = list; w.err = null; refreshFiles(w); },
    (e) => { w.err = e; refreshFiles(w); });
}
function refreshFiles(w) {
  const el = document.getElementById("filesCard");
  const o = state.byId.get(w.id);
  if (filesWatch === w && el && o && el.dataset.order === o.id) el.replaceWith(filesCard(o));
}
const sizeTxt = (n) => !n ? "" : n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1024 / 1024).toFixed(1) + " MB";

function fileRow(order, f) {
  const k = KIND[f.kind] || { icon: "📎", label: f.kind || "" };
  const meta = [k.label, f.face ? tr("وجه: {0}", f.face) : "", f.dpi ? f.dpi + " DPI" : "", sizeTxt(f.size),
    f.by && f.by !== "customer" ? nameOf(f.by) : ""].filter(Boolean).join(" · ");
  const low = f.kind === "print" && f.dpi && f.dpi < 150;
  const btn = h("button", { type: "button", class: "link-btn" }, tr("⬇️ تحميل"));
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    try {
      const r = await data.orderFileLink(order.id, f.id);
      const a = h("a", { download: r.name || f.name || "file" });
      a.href = r.url;
      document.body.append(a); a.click(); a.remove();
    } catch (e) { toast(tr("ما قدرت أحمّل الملف"), errMsg(e), true); }
    btn.disabled = false;
  });
  return h("div", { class: "file-row" }, h("span", {}, k.icon),
    h("span", { class: "file-name" }, f.name || tr("ملف"),
      h("div", { class: "file-meta" }, meta),
      low ? h("div", { class: "file-meta" }, tr("⚠️ دقة منخفضة (الملف كان كبير). افتح مشروع التصميم في المصمم وصدّره 300 DPI، أو اطلب الأصل من الزبون.")) : null),
    btn);
}

function filesCard(order) {
  watchFiles(order.id);
  const w = filesWatch;
  // طلبات قديمة: روابط Storage
  const legacy = [];
  (order.cart || []).forEach((it) => {
    const url = safeUrl(it.designUrl || it.designFile || it.fileUrl);
    if (url) legacy.push({ url, name: it.designName || it.fileName || tr("{0} — تصميم", it.name || tr("منتج")) });
  });
  const orderFile = safeUrl(order.designFileUrl);
  if (orderFile) legacy.push({ url: orderFile, name: order.designFileName || tr("ملف التصميم") });

  const list = w.list || [];
  const got = list.filter((f) => f.kind !== "chat").length;
  const expected = Number(order.filesExpected) || 0;
  const rows = [
    ...list.map((f) => fileRow(order, f)),
    ...legacy.map((f) => h("div", { class: "file-row" }, h("span", {}, "🎨"), h("span", { class: "file-name" }, f.name),
      h("a", { class: "link-btn", href: f.url, target: "_blank", rel: "noopener", download: f.name }, tr("⬇️ تحميل")))),
  ];

  // تفضية المساحة: Firestore المجاني 1GB للمشروع كله، فملفات الطلبات المنتهية تنحذف
  const done = ["delivered", "cancelled", "returned"].includes(statusOf(order)) || order.archived;
  let clean = null;
  if (list.length && can.archive() && done) {
    clean = h("button", { type: "button", class: "btn sec small" }, tr("🗑️ احذف الملفات (يفضّي مساحة)"));
    clean.addEventListener("click", async () => {
      if (!(await confirmBox(tr("حذف ملفات الطلب"), tr("تحذف {0} ملف من الطلب {1}؟ ما ترجع بعد الحذف.", list.length, order.id), tr("احذف")))) return;
      clean.disabled = true;
      try { await data.deleteOrderFiles(order.id); toast(tr("انحذفت ملفات الطلب")); }
      catch (err) { toast(tr("ما انحذفت"), errMsg(err), true); clean.disabled = false; }
    });
  }

  return h("div", { class: "card", id: "filesCard", dataset: { order: order.id } },
    h("div", { class: "card-ttl" }, tr("📁 ملفات الطلب")),
    w.list && expected > got ? h("div", { class: "alert gold" },
      tr("⚠️ كان المفروض يوصل {0} ملف مع الطلب، ووصل {1}. اطلب الناقص من الزبون في المحادثة.", expected, got)) : null,
    w.err ? h("div", { class: "muted" }, tr("ما قدرت أحمّل الملفات: "), errMsg(w.err)) : null,
    !w.list && !w.err ? h("div", { class: "muted" }, tr("جاري تحميل الملفات…")) : null,
    rows.length ? rows : w.list ? h("div", { class: "muted" }, tr("ما فيه ملفات لهذا الطلب.")) : null,
    clean ? h("div", { class: "actions" }, clean) : null);
}
