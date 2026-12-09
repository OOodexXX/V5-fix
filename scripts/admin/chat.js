// ============================================================
// المحادثة مع الزبون على كل طلب (orders/{id}/messages)
// ============================================================
import { h, $, clear, toDate, fmtTime, safeUrl, toast, errMsg } from "./util.js";
import { state } from "./state.js";
import * as data from "./data.js";
import { tr } from "./i18n.js";

const QUICK_REPLIES = [
  tr("مرحباً! استلمنا طلبك وبنأكده معك قريب."),
  tr("ممكن ترسل لنا إيصال التحويل؟"),
  tr("طلبك الحين قيد الطباعة 🖨️"),
  tr("طلبك انشحن 🚚 وبيوصلك خلال أيام."),
  tr("ممكن ترسل التصميم بجودة أعلى (PNG أو PDF)؟"),
];
const MAX_FILE = data.ORDER_FILE_MAX; // 5MB: الملفات داخل Firestore (نفس الحد في firestore.rules)

let unsub = null;
let watchingId = null;
let pendingFile = null;
let sending = false;

export function initChat() {
  clear($("quickReplies"), QUICK_REPLIES.map((t) => h("button", { type: "button", onclick: () => {
    const inp = $("msgInput"); inp.value = t; inp.focus();
  } }, t.length > 28 ? t.slice(0, 26) + "…" : t)));

  $("sendBtn").addEventListener("click", send);
  $("msgInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
  });
  $("msgInput").addEventListener("input", autoGrow);
  $("attachBtn").addEventListener("click", () => $("fileInput").click());
  $("fileInput").addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > MAX_FILE) { toast(tr("الملف كبير"), tr("الحد 5MB للمحادثة"), true); return; }
    if (/\.svg$/i.test(f.name) || f.type === "image/svg+xml") { toast(tr("ملفات SVG ممنوعة"), tr("لأسباب أمنية، أرسلها PDF أو PNG"), true); return; }
    pendingFile = f;
    $("pendingFileName").textContent = f.name;
    $("pendingFile").hidden = false;
  });
  $("pendingFileCancel").addEventListener("click", clearFile);
}

function autoGrow() {
  const t = $("msgInput");
  t.style.height = "auto";
  t.style.height = Math.min(t.scrollHeight, 130) + "px";
}

function clearFile() { pendingFile = null; $("pendingFile").hidden = true; }

/** يبدأ يسمع رسائل الطلب (ويوقف القديم). onCustomerMsgs(n) = عدد رسائل الزبون غير المقروءة */
export function watchChat(orderId) {
  if (watchingId === orderId) return;
  stopChat();
  watchingId = orderId;
  clear($("msgs"), h("div", { class: "empty" }, tr("جاري تحميل الرسائل…")));
  unsub = data.watchMessages(orderId, (msgs) => {
    if (watchingId !== orderId) return;
    renderMsgs(msgs);
    if (state.tab === "chat") data.markOrderRead(orderId);
  }, (err) => {
    clear($("msgs"), h("div", { class: "empty error" }, tr("ما قدرت أحمّل الرسائل: "), errMsg(err)));
  });
}

export function stopChat() {
  if (unsub) unsub();
  unsub = null; watchingId = null;
  clearFile();
}

function renderMsgs(msgs) {
  const box = $("msgs");
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  if (!msgs.length) { clear(box, h("div", { class: "empty" }, tr("💬 ما فيه رسائل. ابدأ المحادثة مع الزبون."))); return; }
  const orderId = watchingId;
  clear(box, msgs.map((m) => {
    const isAdmin = m.role === "admin";
    const url = safeUrl(m.fileUrl);          // رسائل قديمة (Storage)
    const fid = m.fileId ? String(m.fileId) : ""; // الجديدة: الملف داخل الطلب في Firestore
    let content;
    if ((url || fid) && m.fileType === "image") {
      const img = h("img", { src: url || "", alt: m.text || tr("صورة"), loading: "lazy" });
      content = h("a", { href: url || "#", target: "_blank", rel: "noopener" }, img);
      if (fid) linkFile(orderId, fid, content, img);
    } else if (url || fid) {
      content = h("a", { href: url || "#", target: "_blank", rel: "noopener", download: m.text || "file" }, "📎 ", m.text || tr("ملف"), " ⬇️");
      if (fid) linkFile(orderId, fid, content, null);
    } else {
      content = m.text || "";
    }
    return h("div", { class: "msg " + (isAdmin ? "admin" : "customer") },
      h("div", { class: "bubble" }, content),
      h("div", { class: "meta" }, isAdmin ? tr("أنت") : tr("الزبون"), " · ", fmtTime(toDate(m.createdAt)) || tr("يرسل…")));
  }));
  if (nearBottom || msgs[msgs.length - 1]?.role === "admin") box.scrollTop = box.scrollHeight;
}

// يحمّل الملف من Firestore ويحط رابطه (blob) على الرابط والصورة
function linkFile(orderId, fileId, a, img) {
  data.orderFileLink(orderId, fileId).then((r) => {
    a.href = r.url;
    if (!img) a.download = r.name || "file";
    if (img) img.src = r.url;
  }).catch((e) => {
    a.title = tr("ما قدرت أحمّل الملف: ") + errMsg(e);
    a.style.opacity = ".5";
  });
}

async function send() {
  const orderId = state.currentId;
  if (!orderId || sending) return;
  const inp = $("msgInput");
  const text = inp.value.trim();
  if (!pendingFile && !text) return;
  sending = true; $("sendBtn").disabled = true;
  try {
    if (pendingFile) {
      const f = pendingFile; clearFile();
      $("uploadProgress").hidden = false;
      await data.sendFile(orderId, f, (pct) => { $("uploadBar").style.width = pct + "%"; });
    }
    if (text) {
      await data.sendMessage(orderId, text.slice(0, 2000));
      inp.value = ""; autoGrow();
    }
  } catch (e) {
    toast(tr("ما انرسلت"), errMsg(e), true);
  } finally {
    sending = false; $("sendBtn").disabled = false;
    $("uploadProgress").hidden = true; $("uploadBar").style.width = "0";
  }
}
