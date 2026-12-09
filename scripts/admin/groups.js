// ============================================================
// ملف المجموعة: أفرادها، كم دفعوا وكم باقي عليهم، وملفاتها
// (شعارات، صور، تصاميم…) محفوظة في مكان واحد:
// groupAssets/{مجموعة}/files/{id} + parts (داخل Firestore، حد 5MB للملف)
// ============================================================
import { h, clear, toDate, fmtDateTime, money, num, statusOf, badge, toast, errMsg, confirmBox, dueOf, paidOf, orderTotal, isLost } from "./util.js";
import { state } from "./state.js";
import * as data from "./data.js";
import { printGroupStatement } from "./print.js";
import { openMenu, onContext } from "./ctxmenu.js";
import { tr } from "./i18n.js";

const fmtSize = (b) => !b ? "" : b > 1048576 ? (b / 1048576).toFixed(1) + "MB" : Math.ceil(b / 1024) + "KB";
const isImg = (f) => String(f.type || "").startsWith("image/");

// اشتراك واحد بملفات المجموعة المفتوحة
let watched = null, unsub = null, files = null, filesErr = null, filesBox = null, countEl = null;
function watchFiles(name) {
  if (watched === name) return;
  unsub?.(); watched = name; files = null; filesErr = null;
  unsub = data.watchGroupFiles(name, (list) => { files = list; filesErr = null; paintFiles(); },
    (e) => { files = []; filesErr = e; paintFiles(); });
}

/** يرسم ملف المجموعة داخل pane */
export function renderGroupPane(pane, name, members, { openCustomer }) {
  watchFiles(name);
  const orders = members.flatMap((c) => c.orders.map((o) => ({ o, c })));
  const live = orders.filter(({ o }) => !isLost(o));
  const total = live.reduce((s, { o }) => s + orderTotal(o), 0);
  const paid = live.reduce((s, { o }) => s + paidOf(o), 0);
  const due = members.reduce((s, c) => s + c.due, 0);
  const stat = (label, value, cls) => h("div", { class: "stat" + (cls ? " " + cls : "") }, h("div", { class: "stat-num" }, value), h("div", { class: "stat-lbl" }, label));

  // الأفراد
  const people = members.slice().sort((a, b) => b.due - a.due || b.paid - a.paid);
  const membersCard = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("👤 الأفراد ({0})", num(members.length))),
    people.length ? h("div", { class: "table-wrap" }, h("table", { class: "items" },
      h("thead", {}, h("tr", {}, h("th", {}, tr("الاسم")), h("th", { class: "num" }, tr("طلبات")), h("th", { class: "num" }, tr("دفع")), h("th", { class: "num" }, tr("باقي")))),
      h("tbody", {}, people.map((c) => h("tr", { class: "clickable", onclick: () => openCustomer(c.key) },
        h("td", {}, c.name || "—", c.phone ? h("div", { class: "muted mono small" }, c.phone) : null),
        h("td", { class: "num" }, num(c.orders.length)),
        h("td", { class: "num" }, money(c.paid)),
        h("td", { class: "num" + (c.due > 0 ? " due" : "") }, c.due > 0 ? money(c.due) : "✅"))))))
      : h("div", { class: "muted" }, tr("ما فيه أحد في هذي المجموعة. أضفها من ملف أي زبون.")));

  // الطلبات اللي عليها باقي
  const owing = orders.filter(({ o }) => dueOf(o) > 0)
    .sort((a, b) => (toDate(b.o.createdAt)?.getTime() || 0) - (toDate(a.o.createdAt)?.getTime() || 0));
  const owingCard = h("div", { class: "card" }, h("div", { class: "card-ttl" }, tr("💰 طلبات ما خلصت فلوسها ({0})", num(owing.length))),
    owing.length ? h("div", { class: "table-wrap" }, h("table", { class: "items" },
      h("thead", {}, h("tr", {}, h("th", {}, tr("الطلب")), h("th", {}, tr("الزبون")), h("th", {}, tr("الحالة")), h("th", { class: "num" }, tr("الإجمالي")), h("th", { class: "num" }, tr("باقي")))),
      h("tbody", {}, owing.slice(0, 100).map(({ o, c }) => h("tr", { class: "clickable", onclick: () => state.openOrder(o.id) },
        h("td", { class: "mono" }, o.id), h("td", {}, c.name || "—"), h("td", {}, badge(statusOf(o))),
        h("td", { class: "num" }, money(orderTotal(o))), h("td", { class: "num due" }, money(dueOf(o))))))))
      : h("div", { class: "muted" }, tr("✅ كل الطلبات خالصة.")));

  // الملفات
  filesBox = h("div", { class: "asset-grid" });
  const input = h("input", { type: "file", multiple: true, hidden: true });
  const note = h("input", { class: "input", maxlength: "300", placeholder: tr("وصف (اختياري): الشعار الرسمي، ألوان المدرسة…") });
  const bar = h("div", { class: "pay-bar", hidden: true }, h("span", {}));
  const pick = h("button", { type: "button", class: "btn blue" }, tr("⬆️ ارفع ملفات"));
  pick.addEventListener("click", () => input.click());
  input.addEventListener("change", () => { upload(name, [...input.files], note, bar, pick); input.value = ""; });
  const drop = h("div", { class: "asset-drop" }, tr("اسحب الصور والملفات هنا، أو "), pick, h("div", { class: "muted small" }, tr("حد الملف 5MB")));
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); upload(name, [...e.dataTransfer.files], note, bar, pick); });
  const filesCard = h("div", { class: "card", id: "groupFiles" }, h("div", { class: "card-ttl" }, tr("📁 ملفات المجموعة")),
    drop, note, bar, input, filesBox);
  paintFiles();

  clear(pane,
    h("div", { class: "detail-hd" },
      h("div", {}, h("div", { class: "detail-id" }, "👥 " + name),
        h("div", { class: "detail-time" }, tr("{0} فرد · {1} طلب", num(members.length), num(orders.length)))),
      h("div", { class: "actions" }, h("button", { type: "button", class: "btn sec", onclick: () => printGroupStatement(name, members) }, tr("🖨️ اطبع كشف الحساب")))),
    h("section", { class: "stats mini" },
      stat(tr("مجموع الطلبات"), money(total)), stat(tr("دفعوا"), money(paid)),
      stat(tr("باقي عليهم"), due > 0 ? money(due) : tr("✅ خالص"), due > 0 ? "due" : ""),
      (countEl = stat(tr("الملفات"), files ? num(files.length) : "…"))),
    filesCard, membersCard, owingCard);
}

function paintFiles() {
  if (!filesBox) return;
  if (countEl && files) countEl.querySelector(".stat-num").textContent = num(files.length);
  if (filesErr) {
    clear(filesBox, h("div", { class: "alert grey" }, filesErr.code === "permission-denied"
      ? tr("الملفات تحتاج نشر القواعد الجديدة (firestore.rules).") : tr("ما قدرت أجيب الملفات: ") + errMsg(filesErr)));
    return;
  }
  if (!files) { clear(filesBox, h("div", { class: "muted" }, tr("⏳ جاري التحميل…"))); return; }
  if (!files.length) { clear(filesBox, h("div", { class: "muted" }, tr("ما فيه ملفات للحين."))); return; }
  const me = data.currentEmail().toLowerCase();
  const canDel = (f) => state.role === "owner" || state.role === "manager" || f.by === me;
  const name = watched;
  clear(filesBox, files.map((f) => {
    const thumb = isImg(f) ? h("img", { alt: f.name || tr("صورة"), loading: "lazy" }) : h("span", { class: "asset-ico" }, iconOf(f));
    const box = h("button", { type: "button", class: "asset-thumb", title: tr("تحميل ") + (f.name || "") }, thumb);
    if (isImg(f)) data.groupFileUrl(name, f.id).then((u) => { thumb.src = u; }).catch(() => { thumb.replaceWith(h("span", { class: "asset-ico" }, "⚠️")); });
    box.addEventListener("click", () => download(name, f, box));
    const del = async () => {
      if (!(await confirmBox(tr("حذف الملف"), tr("تحذف \"{0}\" من ملف المجموعة؟", f.name), tr("احذف")))) return;
      try { await data.deleteGroupFile(name, f.id); toast(tr("انحذف الملف")); } catch (e) { toast(tr("ما انحذف"), errMsg(e), true); }
    };
    const tile = h("div", { class: "asset" }, box,
      h("div", { class: "asset-name", title: f.name }, f.name || tr("ملف")),
      f.note ? h("div", { class: "asset-note" }, f.note) : null,
      h("div", { class: "asset-meta" }, [fmtSize(f.size), f.by ? (state.staff.get(f.by)?.name || f.by.split("@")[0]) : "", fmtDateTime(toDate(f.at))].filter(Boolean).join(" · ")),
      canDel(f) ? h("button", { type: "button", class: "list-x asset-del", "aria-label": tr("حذف ") + (f.name || tr("الملف")), onclick: del }, "✕") : null);
    onContext(tile, (e) => openMenu(e, [
      { title: f.name || tr("ملف") },
      { icon: "⬇️", label: tr("تحميل"), onClick: () => download(name, f, box) },
      isImg(f) ? { icon: "🔍", label: tr("فتح في تبويب جديد"), onClick: async () => { try { window.open(await data.groupFileUrl(name, f.id), "_blank", "noopener"); } catch (e) { toast(tr("ما انفتح"), errMsg(e), true); } } } : null,
      { icon: "📋", label: tr("نسخ اسم الملف"), onClick: () => navigator.clipboard?.writeText(f.name || "").then(() => toast(tr("📋 انسخ الاسم"))) },
      canDel(f) ? "-" : null,
      canDel(f) ? { icon: "🗑️", label: tr("حذف"), kbd: "Delete", danger: true, onClick: del } : null,
    ]));
    return tile;
  }));
}

function iconOf(f) {
  const n = String(f.name || "").toLowerCase();
  if (/\.(pdf)$/.test(n)) return "📕";
  if (/\.(ai|eps|psd|cdr|svg)$/.test(n)) return "🎨";
  if (/\.(zip|rar|7z)$/.test(n)) return "🗜️";
  if (/\.(docx?|txt)$/.test(n)) return "📄";
  if (/\.(xlsx?|csv)$/.test(n)) return "📊";
  return "📎";
}

async function download(name, f, btn) {
  btn.disabled = true;
  try {
    const u = await data.groupFileUrl(name, f.id);
    const a = h("a", { href: u, download: f.name || "file" });
    document.body.append(a); a.click(); a.remove();
  } catch (e) { toast(tr("ما قدرت أحمّل الملف"), errMsg(e), true); }
  btn.disabled = false;
}

async function upload(name, list, noteEl, bar, btn) {
  if (!list.length) return;
  const big = list.filter((f) => f.size > data.GROUP_FILE_MAX);
  if (big.length) toast(tr("ملفات أكبر من 5MB ما تنرفع"), big.map((f) => f.name).join(tr("، ")), true);
  const ok = list.filter((f) => f.size <= data.GROUP_FILE_MAX);
  if (!ok.length) return;
  btn.disabled = true; bar.hidden = false;
  const fill = bar.firstChild;
  let done = 0;
  for (const f of ok) {
    try {
      await data.uploadGroupFile(name, f, noteEl.value.trim(), (p) => { fill.style.width = Math.round(((done + p / 100) / ok.length) * 100) + "%"; });
      done++;
    } catch (e) { toast(tr("ما انرفع ") + f.name, errMsg(e), true); }
  }
  if (done) { toast(tr("✅ انرفع {0} ملف", num(done)), tr("في ملف مجموعة ") + name); noteEl.value = ""; }
  btn.disabled = false; bar.hidden = true; fill.style.width = "0";
}
