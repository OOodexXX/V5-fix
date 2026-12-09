// ============================================================
// دردشة الفريق: قناة عامة + رسائل خاصة بين أي عاملين + ملفات.
// teamChannels/{general | dm__a__b}/messages
// رقم الطلب (A3M-…) في الرسالة يصير زر يفتح الطلب.
// ============================================================
import { h, $, clear, toDate, fmtTime, fmtAgo, safeUrl, toast, errMsg, confirmBox } from "./util.js";
import { state } from "./state.js";
import * as data from "./data.js";
import { roleInfo } from "./roles.js";
import { onPeople, nameOf, activePeople } from "./people.js";
import { openMenu, onContext, menuOpen } from "./ctxmenu.js";
import { isTyping } from "./util.js";
import { tr, LOCALE } from "./i18n.js";

const MAX_FILE = data.TEAM_FILE_MAX; // 5MB (الملفات داخل Firestore)
const ORDER_RE = /(A3M-[A-Z0-9-]{6,40})/g;
const LINK_RE = /(https:\/\/[^\s]+)/g;
const READ_KEY = "a3m_talk_read";

let currentCid = null;
let unsubMsgs = null;
let pendingFile = null;
let sending = false;
let bound = false;
let watching = false;
const metaUnsubs = new Map();   // cid → unsubscribe
const meta = new Map();         // cid → { lastAt, lastText, lastBy }
let lastRead = {};
let replyTo = null;      // { id, by, text }
let editing = null;      // { id, text }
let lastMsgs = [];
let seenCount = 0;

// ───── إعدادات الدردشة (مثل تيليقرام) — محفوظة في هذا المتصفح ─────
const PREFS_KEY = "a3m_talk_prefs";
const DEFAULT_PREFS = { size: 14, radius: 16, bg: "dots", enter: "enter", sound: true, times: true, compact: false };
let prefs = { ...DEFAULT_PREFS };
try { prefs = { ...DEFAULT_PREFS, ...(JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") || {}) }; } catch { /* */ }
const BGS = [
  { id: "plain", label: tr("سادة") }, { id: "dots", label: tr("نقاط") }, { id: "waves", label: tr("موج") },
  { id: "night", label: tr("ليلي") }, { id: "ocean", label: tr("أزرق") }, { id: "forest", label: tr("أخضر") }, { id: "sunset", label: tr("غروب") },
];
try { lastRead = JSON.parse(localStorage.getItem(READ_KEY) || "{}") || {}; } catch { lastRead = {}; }

const me = () => data.currentEmail().toLowerCase();
const ms = (t) => toDate(t)?.getTime() || 0;

function channels() {
  const list = [{ id: "general", title: tr("📣 عام (كل الفريق)"), sub: tr("قناة لكل الفريق") }];
  for (const p of activePeople()) {
    if (p.email === me()) continue;
    list.push({ id: data.dmId(me(), p.email), title: `${roleInfo(p.role).icon} ${p.name}`, sub: roleInfo(p.role).label, email: p.email });
  }
  return list;
}
const titleOf = (cid) => channels().find((c) => c.id === cid)?.title || tr("محادثة");

function isUnread(cid) {
  const m = meta.get(cid);
  if (!m || !m.lastAt || String(m.lastBy || "").toLowerCase() === me()) return false;
  return ms(m.lastAt) > (lastRead[cid] || 0);
}
function markRead(cid) {
  const m = meta.get(cid);
  lastRead[cid] = Math.max(Date.now(), ms(m?.lastAt));
  try { localStorage.setItem(READ_KEY, JSON.stringify(lastRead)); } catch { /* */ }
  renderBadge();
}
const viewingNow = (cid) => state.view === "talk" && currentCid === cid && !document.hidden;

// ───── يشتغل من أول ما تدخل اللوحة (عشان تنبيهات الرسائل) ─────
export function startTalkWatch() {
  if (watching) return;
  watching = true;
  syncMetaWatchers();
  onPeople(() => { syncMetaWatchers(); if (state.view === "talk") renderChannels(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && state.view === "talk" && currentCid) markRead(currentCid); });
}

function syncMetaWatchers() {
  const want = new Set(channels().map((c) => c.id));
  for (const [cid, un] of metaUnsubs) if (!want.has(cid)) { un(); metaUnsubs.delete(cid); meta.delete(cid); }
  for (const cid of want) {
    if (metaUnsubs.has(cid)) continue;
    let first = true;
    metaUnsubs.set(cid, data.watchChannel(cid, (m) => {
      const prev = meta.get(cid);
      if (m) meta.set(cid, m); else meta.delete(cid);
      // رسالة جديدة من أحد ثاني وأنت مو فاتحها
      if (!first && m && ms(m.lastAt) > ms(prev?.lastAt) && String(m.lastBy || "").toLowerCase() !== me() && !viewingNow(cid)) {
        toast(`💬 ${nameOf(m.lastBy)}${cid === "general" ? tr(" (عام)") : ""}`, String(m.lastText || "").slice(0, 80));
        if (state.sound && prefs.sound) beep();
      }
      first = false;
      if (viewingNow(cid)) markRead(cid);
      renderBadge();
      if (state.view === "talk") renderChannels();
    }, (err) => console.warn("talk meta", cid, err?.code || err)));
  }
  renderBadge();
}

function renderBadge() {
  const n = channels().filter((c) => isUnread(c.id)).length;
  const b = $("talkBadge");
  if (!b) return;
  b.hidden = !n;
  b.textContent = n;
}

// ───── القسم نفسه ─────
export function initTalk() {
  if (bound) return;
  bound = true;
  $("talkSend").addEventListener("click", send);
  $("talkInput").addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === "Enter" && !e.shiftKey) {
      if (prefs.enter === "ctrl" && !ctrl) return;   // Enter = سطر جديد
      e.preventDefault(); send(); return;
    }
    if (e.key === "Escape" && (replyTo || editing)) { e.preventDefault(); e.stopPropagation(); cancelCompose(); return; }
    if (e.key === "ArrowUp" && !$("talkInput").value && !editing) {
      const mine = [...lastMsgs].reverse().find((m) => String(m.by || "").toLowerCase() === me() && m.text && !m.fileId);
      if (mine) { e.preventDefault(); startEdit(mine); }
    }
  });
  $("talkReplyX").addEventListener("click", cancelCompose);
  $("talkGear").addEventListener("click", openSettings);
  $("talkDown").addEventListener("click", () => { const b = $("talkMsgs"); b.scrollTo({ top: b.scrollHeight, behavior: "smooth" }); });
  $("talkMsgs").addEventListener("scroll", onScroll);
  document.addEventListener("keydown", (e) => {
    if (state.view !== "talk" || menuOpen() || document.querySelector("dialog[open]") || isTyping()) return;
    if (e.key === "Escape" && (replyTo || editing)) { cancelCompose(); return; }
    // أي حرف يكتب في الخانة على طول (مثل تيليقرام)
    if (currentCid && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== "?") $("talkInput").focus();
  });
  applyPrefs();
  $("talkInput").addEventListener("input", autoGrow);
  $("talkInput").addEventListener("paste", (e) => {
    const f = [...(e.clipboardData?.files || [])][0];
    if (f) { e.preventDefault(); pickFile(f); }
  });
  $("talkAttach").addEventListener("click", () => $("talkFile").click());
  $("talkFile").addEventListener("change", (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pickFile(f); });
  $("talkPendingX").addEventListener("click", clearFile);
  $("talkBack").addEventListener("click", closeChannel);
  const drop = $("talkChat");
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("drag"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("drag"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault(); drop.classList.remove("drag");
    const f = e.dataTransfer?.files?.[0];
    if (f && currentCid) pickFile(f);
  });
}

export function show() {
  renderChannels();
  if (currentCid) { markRead(currentCid); return; }
  // على الكمبيوتر نفتح العامة على طول
  if (matchMedia("(min-width: 901px)").matches) openChannel("general");
}

/** من تفاصيل الطلب: "أرسل للفريق" */
state.shareToTeam = (orderId) => {
  state.setView("talk");
  if (!currentCid) openChannel("general");
  const inp = $("talkInput");
  inp.value = (inp.value ? inp.value.trimEnd() + " " : "") + orderId + " ";
  autoGrow(); inp.focus();
};

function renderChannels() {
  const list = channels().map((c) => {
    const m = meta.get(c.id);
    const unread = isUnread(c.id);
    const last = m?.lastText ? `${String(m.lastBy || "").toLowerCase() === me() ? tr("أنت") : nameOf(m.lastBy)}: ${m.lastText}` : c.sub;
    return h("button", { type: "button", class: "order-card talk-ch" + (unread ? " unread-ch" : ""), "aria-current": String(c.id === currentCid), onclick: () => openChannel(c.id) },
      h("div", { class: "oc-row" }, h("span", { class: "oc-name" }, c.title), h("span", { class: "oc-time" }, m?.lastAt ? fmtAgo(toDate(m.lastAt)) : "")),
      h("div", { class: "oc-row" }, h("span", { class: "talk-last" }, last), unread ? h("span", { class: "unread" }, "•") : null));
  });
  const solo = channels().length === 1
    ? h("div", { class: "muted talk-tip" }, tr("لما تضيف عمال من قسم 🛡️ الفريق، يطلعون هنا وتقدر تكلّم كل واحد لحاله.")) : null;
  clear($("talkChannels"), list, solo);
}

function openChannel(cid) {
  if (unsubMsgs) unsubMsgs();
  currentCid = cid;
  clearFile();
  cancelCompose();
  seenCount = 0;
  $("talkLayout").classList.add("has-order");
  document.body.classList.add("has-order");
  $("talkPlaceholder").hidden = true;
  $("talkTabs").hidden = false;
  $("talkChat").hidden = false;
  $("talkTitle").textContent = titleOf(cid);
  clear($("talkMsgs"), h("div", { class: "empty" }, tr("جاري التحميل…")));
  unsubMsgs = data.watchTeamMessages(cid, 200, (msgs) => {
    if (currentCid !== cid) return;
    renderMsgs(msgs);
    if (viewingNow(cid)) markRead(cid);
  }, (err) => clear($("talkMsgs"), h("div", { class: "empty error" }, tr("ما قدرت أحمّل الرسائل: "), errMsg(err),
    err?.code === "permission-denied" ? tr(". تأكد إنك نشرت firestore.rules الجديدة.") : "")));
  markRead(cid);
  renderChannels();
  if (matchMedia("(min-width: 901px)").matches) $("talkInput").focus();
}

function closeChannel() {
  if (unsubMsgs) unsubMsgs();
  unsubMsgs = null; currentCid = null;
  $("talkLayout").classList.remove("has-order");
  document.body.classList.remove("has-order");
  $("talkPlaceholder").hidden = false;
  $("talkTabs").hidden = true;
  $("talkChat").hidden = true;
  renderChannels();
}

/** نص الرسالة: أرقام الطلبات أزرار، والروابط https قابلة للضغط */
function richText(text) {
  const out = [];
  String(text || "").split(ORDER_RE).forEach((part, i) => {
    if (i % 2) {
      out.push(h("button", { type: "button", class: "order-link mono", title: tr("افتح الطلب"), onclick: () => openOrderFromChat(part) }, "📦 " + part));
      return;
    }
    part.split(LINK_RE).forEach((p, j) => {
      const url = j % 2 ? safeUrl(p) : null;
      out.push(url ? h("a", { href: url, target: "_blank", rel: "noopener" }, p) : p);
    });
  });
  return out;
}

function openOrderFromChat(id) {
  if (!state.byId.has(id)) { toast(tr("الطلب مو ظاهر"), tr("يمكن قديم: اضغط \"حمّل كل الطلبات\" أو مو من الطلبات اللي تقدر تشوفها"), true); return; }
  state.openOrder(id);
}

const fmtSize = (b) => !b ? "" : b > 1048576 ? (b / 1048576).toFixed(1) + "MB" : Math.ceil(b / 1024) + "KB";

const COLORS = ["#60a5fa", "#f472b6", "#34d399", "#fbbf24", "#a78bfa", "#fb923c", "#22d3ee", "#f87171"];
const colorOf = (email) => COLORS[[...String(email || "")].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 3) % COLORS.length];
const initial = (email) => (nameOf(email) || "?").trim().charAt(0) || "?";

function dayLabel(d) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  const diff = Math.round((t - x) / 86400000);
  if (diff === 0) return tr("اليوم");
  if (diff === 1) return tr("أمس");
  return d.toLocaleDateString(LOCALE, diff < 7 ? { weekday: "long" } : { weekday: "long", day: "numeric", month: "long", year: d.getFullYear() === t.getFullYear() ? undefined : "numeric" });
}

function renderMsgs(msgs) {
  const box = $("talkMsgs");
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
  const grown = msgs.length > lastMsgs.length;
  lastMsgs = msgs;
  if (!msgs.length) {
    clear(box, h("div", { class: "empty talk-empty" }, h("div", { class: "big" }, currentCid === "general" ? "📣" : "👋"),
      currentCid === "general" ? tr("ما فيه رسائل. اكتب أول رسالة للفريق.") : tr("ما فيه رسائل بينكم للحين. قل هلا 👋")));
    return;
  }
  const byId = new Map(msgs.map((m) => [m.id, m]));
  let lastDay = "", prev = null;
  const items = [];
  msgs.forEach((m, i) => {
    const mine = String(m.by || "").toLowerCase() === me();
    const d = toDate(m.at);
    const day = d ? dayLabel(d) : "";
    if (day && day !== lastDay) { items.push(h("div", { class: "day-sep" }, h("span", {}, day))); lastDay = day; prev = null; }
    const next = msgs[i + 1];
    const sameAsPrev = prev && prev.by === m.by && d && toDate(prev.at) && d - toDate(prev.at) < 5 * 60000;
    const nd = next && toDate(next.at);
    const lastOfGroup = !next || next.by !== m.by || !nd || !d || nd - d >= 5 * 60000 || (nd && dayLabel(nd) !== day);
    const showName = !mine && currentCid === "general" && !sameAsPrev;
    const file = m.fileId ? storedFile(m) : fileLink(m);
    const quote = m.replyTo ? h("button", { type: "button", class: "quote", style: `--q:${colorOf(m.replyTo.by)}`, onclick: () => jumpTo(m.replyTo.id) },
      h("b", {}, String(m.replyTo.by || "").toLowerCase() === me() ? tr("أنت") : nameOf(m.replyTo.by)),
      h("span", {}, byId.has(m.replyTo.id) ? (byId.get(m.replyTo.id).text || "📎 " + (byId.get(m.replyTo.id).fileName || tr("ملف"))) : m.replyTo.text || "…")) : null;
    const time = h("span", { class: "b-time" }, m.editedAt ? tr("معدّلة · ") : "", fmtTime(d) || "⏳");
    const bubble = h("div", { class: "bubble" + (file && !m.text ? " only-file" : "") },
      showName ? h("div", { class: "sender", style: `color:${colorOf(m.by)}` }, nameOf(m.by)) : null,
      quote, file, m.text ? h("div", { class: "b-text" }, richText(m.text), prefs.times ? time : null) : prefs.times ? h("div", { class: "b-text" }, time) : null);
    const avatar = !mine && currentCid === "general"
      ? (lastOfGroup ? h("span", { class: "avatar", style: `background:${colorOf(m.by)}`, title: nameOf(m.by) }, initial(m.by)) : h("span", { class: "avatar ghost" }))
      : null;
    const more = h("button", { type: "button", class: "msg-more", title: tr("خيارات (أو كليك يمين)"), "aria-label": tr("خيارات الرسالة") }, "⋯");
    const replyBtn = h("button", { type: "button", class: "msg-more", title: tr("رد"), "aria-label": tr("رد") }, "↩");
    const row = h("div", { class: "msg " + (mine ? "admin" : "customer") + (sameAsPrev ? " cont" : "") + (lastOfGroup ? " tail" : ""), dataset: { id: m.id } },
      avatar, bubble, h("div", { class: "msg-tools" }, replyBtn, more));
    more.addEventListener("click", () => openMenu(more, msgItems(m, mine)));
    replyBtn.addEventListener("click", () => startReply(m));
    onContext(row, (e) => openMenu(e, msgItems(m, mine)));
    row.addEventListener("dblclick", (e) => { if (!e.target.closest("a,button")) startReply(m); });
    items.push(row);
    prev = m;
  });
  clear(box, items);
  const lastMine = String(msgs[msgs.length - 1]?.by || "").toLowerCase() === me();
  if (nearBottom || lastMine || !seenCount) { box.scrollTop = box.scrollHeight; seenCount = msgs.length; }
  else if (grown) { $("talkDownN").hidden = false; $("talkDownN").textContent = String(msgs.length - seenCount); }
  onScroll();
}

function onScroll() {
  const box = $("talkMsgs");
  const far = box.scrollHeight - box.scrollTop - box.clientHeight > 200;
  $("talkDown").hidden = !far;
  if (!far) { seenCount = lastMsgs.length; $("talkDownN").hidden = true; }
}

function jumpTo(id) {
  const el = $("talkMsgs").querySelector(`.msg[data-id="${CSS.escape(id)}"]`);
  if (!el) { toast(tr("الرسالة الأصلية قديمة أو انحذفت")); return; }
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
}

function msgItems(m, mine) {
  const ids = String(m.text || "").match(ORDER_RE) || [];
  const canDel = mine || state.role === "owner";
  return [
    { icon: "↩️", label: tr("رد"), kbd: tr("دبل كليك"), onClick: () => startReply(m) },
    m.text ? { icon: "📋", label: tr("نسخ النص"), onClick: () => navigator.clipboard?.writeText(m.text).then(() => toast(tr("📋 انسخ النص"))) } : null,
    mine && m.text && !m.fileId ? { icon: "✏️", label: tr("تعديل"), kbd: "↑", onClick: () => startEdit(m) } : null,
    m.fileId ? { icon: "⬇️", label: tr("تحميل الملف"), onClick: () => downloadStored(m) } : null,
    ...[...new Set(ids)].slice(0, 3).map((id) => ({ icon: "📦", label: tr("افتح ") + id, onClick: () => openOrderFromChat(id) })),
    { icon: "↪️", label: tr("أعد توجيهها…"), sub: channels().filter((c) => c.id !== currentCid).map((c) => ({ label: c.title, onClick: () => forward(m, c.id) })) },
    { title: `${mine ? tr("أنت") : nameOf(m.by)} · ${toDate(m.at)?.toLocaleString(LOCALE, { dateStyle: "medium", timeStyle: "short" }) || ""}` },
    canDel ? "-" : null,
    canDel ? { icon: "🗑️", label: tr("حذف الرسالة"), danger: true, onClick: () => removeMsg(m) } : null,
  ];
}

async function forward(m, cid) {
  try {
    const head = tr("↪️ من {0}:\n", String(m.by || "").toLowerCase() === me() ? tr("رسالتي") : nameOf(m.by));
    await data.sendTeamMessage(cid, head + (m.text || ("📎 " + (m.fileName || tr("ملف")))));
    toast(tr("↪️ انرسلت"), titleOf(cid));
  } catch (e) { toast(tr("ما انرسلت"), errMsg(e), true); }
}

function startReply(m) {
  editing = null;
  replyTo = { id: m.id, by: m.by, text: m.text || "📎 " + (m.fileName || tr("ملف")) };
  $("talkReplyIco").textContent = "↩️";
  $("talkReplyWho").textContent = tr("رد على ") + (String(m.by || "").toLowerCase() === me() ? tr("نفسك") : nameOf(m.by));
  $("talkReplyWho").style.color = colorOf(m.by);
  $("talkReplyText").textContent = replyTo.text.slice(0, 120);
  $("talkReply").hidden = false;
  $("talkInput").focus();
}
function startEdit(m) {
  replyTo = null;
  editing = { id: m.id, text: m.text };
  $("talkReplyIco").textContent = "✏️";
  $("talkReplyWho").textContent = tr("تعديل الرسالة");
  $("talkReplyWho").style.color = "";
  $("talkReplyText").textContent = m.text.slice(0, 120);
  $("talkReply").hidden = false;
  $("talkInput").value = m.text; autoGrow();
  $("talkInput").focus();
}
function cancelCompose() {
  if (editing) { $("talkInput").value = ""; autoGrow(); }
  replyTo = null; editing = null;
  if ($("talkReply")) $("talkReply").hidden = true;
}

// ───── نافذة الإعدادات ─────
function applyPrefs() {
  const v = $("viewTalk");
  v.style.setProperty("--talk-fs", prefs.size + "px");
  v.style.setProperty("--talk-r", prefs.radius + "px");
  v.className = v.className.replace(/\btalk-bg-\S+/g, "").trim() + " talk-bg-" + prefs.bg;
  v.classList.toggle("talk-compact", !!prefs.compact);
  $("talkInput").placeholder = prefs.enter === "ctrl" ? tr("اكتب رسالة… (Ctrl+Enter للإرسال)") : tr("اكتب رسالة…");
}
function savePrefs() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* */ }
  applyPrefs();
  if (lastMsgs.length) renderMsgs(lastMsgs);
}

let setDlg = null;
function openSettings() {
  if (setDlg) setDlg.remove();
  const range = (key, min, max, label, unit) => {
    const out = h("b", {}, prefs[key] + unit);
    const inp = h("input", { type: "range", min: String(min), max: String(max), value: String(prefs[key]), "aria-label": label });
    inp.addEventListener("input", () => { prefs[key] = Number(inp.value); out.textContent = inp.value + unit; savePrefs(); });
    return h("div", { class: "set-row" }, h("div", { class: "set-lbl" }, label, out), inp);
  };
  const toggle = (key, label, sub) => {
    const cb = h("input", { type: "checkbox", checked: !!prefs[key] });
    cb.addEventListener("change", () => { prefs[key] = cb.checked; savePrefs(); });
    return h("label", { class: "set-toggle" }, h("span", {}, h("div", {}, label), sub ? h("div", { class: "muted small" }, sub) : null), cb, h("span", { class: "switch", "aria-hidden": "true" }));
  };
  const radio = (val, label) => {
    const r = h("input", { type: "radio", name: "talkEnter", value: val, checked: prefs.enter === val });
    r.addEventListener("change", () => { prefs.enter = val; savePrefs(); });
    return h("label", { class: "set-radio" }, r, label);
  };
  const preview = h("div", { class: "set-preview msgs" },
    h("div", { class: "msg customer tail" }, h("div", { class: "bubble" }, h("div", { class: "sender", style: "color:#f472b6" }, tr("سارة")), h("div", { class: "b-text" }, tr("الطلب A3M جاهز للطباعة؟"), h("span", { class: "b-time" }, "10:41")))),
    h("div", { class: "msg admin tail" }, h("div", { class: "bubble" }, h("div", { class: "b-text" }, tr("إيه، بعد ساعة يكون جاهز 👍"), h("span", { class: "b-time" }, "10:42")))));
  setDlg = h("dialog", { class: "talk-settings" },
    h("div", { class: "dlg-ttl" }, tr("⚙️ إعدادات الدردشة")),
    preview,
    h("div", { class: "set-sec" }, h("div", { class: "set-ttl" }, tr("المظهر")),
      range("size", 12, 20, tr("حجم الخط"), "px"),
      range("radius", 4, 22, tr("زوايا الرسائل"), "px"),
      h("div", { class: "set-lbl" }, tr("الخلفية")),
      h("div", { class: "bg-swatches" }, BGS.map((b) => h("button", { type: "button", class: "bg-swatch talk-bg-" + b.id, "aria-pressed": String(prefs.bg === b.id), title: b.label,
        onclick: (e) => { prefs.bg = b.id; savePrefs(); e.currentTarget.parentNode.querySelectorAll(".bg-swatch").forEach((x) => x.setAttribute("aria-pressed", String(x === e.currentTarget))); } }, h("span", {}, b.label)))),
      toggle("compact", tr("وضع مضغوط"), tr("رسائل أقرب لبعض")),
      toggle("times", tr("إظهار الوقت داخل الرسالة"))),
    h("div", { class: "set-sec" }, h("div", { class: "set-ttl" }, tr("الإرسال")),
      radio("enter", tr("Enter يرسل · Shift+Enter سطر جديد")),
      radio("ctrl", tr("Ctrl+Enter يرسل · Enter سطر جديد"))),
    h("div", { class: "set-sec" }, h("div", { class: "set-ttl" }, tr("الإشعارات")),
      toggle("sound", tr("صوت الرسائل"), state.sound ? "" : tr("مفعّل لما يكون زر الصوت 🔈 فوق شغّال"))),
    h("div", { class: "dlg-btns" },
      h("button", { type: "button", class: "btn sec", onclick: () => { prefs = { ...DEFAULT_PREFS }; savePrefs(); openSettings(); } }, tr("↺ الافتراضي")),
      h("button", { type: "button", class: "btn blue", onclick: () => setDlg.close() }, tr("تمام"))));
  document.body.append(setDlg);
  // المعاينة تاخذ نفس متغيرات القسم
  setDlg.style.setProperty("--talk-fs", prefs.size + "px");
  const sync = () => { setDlg.style.setProperty("--talk-fs", prefs.size + "px"); setDlg.style.setProperty("--talk-r", prefs.radius + "px"); preview.className = "set-preview msgs talk-bg-" + prefs.bg + (prefs.compact ? " compact" : ""); preview.querySelectorAll(".b-time").forEach((t) => { t.hidden = !prefs.times; }); };
  setDlg.addEventListener("input", sync); setDlg.addEventListener("click", sync); sync();
  setDlg.showModal();
}

// ملف برابط (Storage، لو انفعّل يوم)
function fileLink(m) {
  const url = safeUrl(m.fileUrl);
  if (!url) return null;
  return m.fileType === "image"
    ? h("a", { href: url, target: "_blank", rel: "noopener" }, h("img", { src: url, alt: m.fileName || tr("صورة"), loading: "lazy" }))
    : h("a", { class: "file-chip", href: url, target: "_blank", rel: "noopener", download: m.fileName || "file" },
        "📎 ", m.fileName || tr("ملف"), m.fileSize ? h("span", { class: "muted" }, " · " + fmtSize(m.fileSize)) : null, " ⬇️");
}

// ملف محفوظ داخل Firestore: الصور تنحمّل تلقائياً، والباقي لما تضغط
function storedFile(m) {
  const cid = currentCid;
  const label = ["📎 ", m.fileName || tr("ملف"), m.fileSize ? h("span", { class: "muted" }, " · " + fmtSize(m.fileSize)) : null];
  if (m.fileType === "image") {
    const img = h("img", { alt: m.fileName || tr("صورة") });
    const box = h("a", { class: "img-wrap", target: "_blank", rel: "noopener" }, img);
    data.teamFileUrl(cid, m.fileId).then((u) => { img.src = u; box.href = u; box.download = m.fileName || "image"; })
      .catch((e) => { box.replaceWith(h("span", { class: "muted" }, "⚠️ ", errMsg(e))); });
    return box;
  }
  const btn = h("button", { type: "button", class: "file-chip as-btn", title: tr("تحميل") }, label, " ⬇️");
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    try {
      const u = await data.teamFileUrl(cid, m.fileId);
      const a = h("a", { href: u, download: m.fileName || "file" });
      document.body.append(a); a.click(); a.remove();
    } catch (e) { toast(tr("ما قدرت أحمّل الملف"), errMsg(e), true); }
    btn.disabled = false;
  });
  return btn;
}

async function downloadStored(m) {
  try {
    const u = await data.teamFileUrl(currentCid, m.fileId);
    const a = h("a", { href: u, download: m.fileName || "file" });
    document.body.append(a); a.click(); a.remove();
  } catch (e) { toast(tr("ما قدرت أحمّل الملف"), errMsg(e), true); }
}

async function removeMsg(m) {
  if (!(await confirmBox(tr("حذف الرسالة"), tr("تنحذف الرسالة عند الكل."), tr("احذف")))) return;
  try { await data.deleteTeamMessage(currentCid, m.id, m.fileId); }
  catch (e) { toast(tr("ما انحذفت"), errMsg(e), true); }
}

function autoGrow() {
  const t = $("talkInput");
  t.style.height = "auto";
  t.style.height = Math.min(t.scrollHeight, 130) + "px";
}

function pickFile(f) {
  if (f.size > MAX_FILE) { toast(tr("الملف كبير"), tr("الحد 5MB. للملفات الأكبر حطه في Google Drive وارسل الرابط"), true); return; }
  if (/\.(svg|html?|js|exe|bat|cmd)$/i.test(f.name) || /svg|html|javascript/.test(f.type)) { toast(tr("نوع الملف ممنوع"), tr("أرسله PDF أو PNG أو ZIP"), true); return; }
  pendingFile = f;
  $("talkPendingName").textContent = `${f.name} (${fmtSize(f.size)})`;
  $("talkPending").hidden = false;
}
function clearFile() { pendingFile = null; $("talkPending").hidden = true; }

async function send() {
  const cid = currentCid;
  if (!cid || sending) return;
  const inp = $("talkInput");
  const text = inp.value.trim();
  if (editing) {
    if (!text) return;
    const ed = editing;
    if (text === ed.text) { cancelCompose(); return; }
    sending = true;
    try { await data.editTeamMessage(cid, ed.id, text); cancelCompose(); }
    catch (e) { toast(tr("ما تعدّلت"), e?.code === "permission-denied" ? tr("انشر firestore.rules الجديدة.") : errMsg(e), true); }
    finally { sending = false; }
    return;
  }
  if (!pendingFile && !text) return;
  sending = true; $("talkSend").disabled = true;
  const rep = replyTo;
  try {
    if (pendingFile) {
      const f = pendingFile; clearFile();
      $("talkProgress").hidden = false;
      await data.sendTeamFile(cid, f, text, (pct) => { $("talkBar").style.width = pct + "%"; }, rep);
    } else {
      await data.sendTeamMessage(cid, text, rep);
    }
    inp.value = ""; autoGrow();
    cancelCompose();
    markRead(cid);
  } catch (e) {
    toast(tr("ما انرسلت"), e?.code === "permission-denied"
      ? tr("القواعد ما تسمح. تأكد إنك نشرت firestore.rules الجديدة.") : errMsg(e), true);
  } finally {
    sending = false; $("talkSend").disabled = false;
    $("talkProgress").hidden = true; $("talkBar").style.width = "0";
  }
}

let audioCtx = null;
function beep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.frequency.value = 660; gain.gain.value = 0.06;
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + 0.12);
  } catch { /* */ }
}
