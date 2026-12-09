// ============================================================
// A3M Admin — طبقة البيانات (كل كلام Firebase هنا بس)
// باقي ملفات اللوحة ما تستورد Firebase مباشرة، فلو تغيّر شي في
// قاعدة البيانات أو انتقلنا لدوال سيرفر، نعدّل هذا الملف بس.
// ============================================================
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut,
  createUserWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  getFirestore, collection, doc, onSnapshot, updateDoc, addDoc, deleteDoc, setDoc,
  query, orderBy, limit, serverTimestamp, arrayUnion, arrayRemove, Timestamp, getDoc, getDocs, Bytes, writeBatch, increment,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
// الخطة المجانية ما فيها Storage: ملفات الطلب داخل Firestore (services/order-files.js)
import { uploadOrderFile, orderFileUrl, FILE_MAX as ORDER_FILE_MAX } from "../services/order-files.js";
import * as cfg from "../services/firebase-config.js";
import { tr } from "./i18n.js";
const { firebaseConfig } = cfg;

const app     = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth    = getAuth(app);
const db      = getFirestore(app);

// ───── الصلاحيات ─────
// المالك الأول: admin == true (من tools/set-admin-claim.js).
// باقي الفريق: staff/{الإيميل} = { role, disabled } يضيفه المالك من قسم الفريق.
// الحماية الحقيقية في firestore.rules (نفس المنطق).
const STAFF_ROLES = ["owner", "manager", "support", "production", "designer"];
export const UNVERIFIED = "unverified";

export async function getStaffRole(user) {
  await user.reload().catch(() => {});           // عشان emailVerified يكون محدّث
  const { claims } = await user.getIdTokenResult(true);
  if (claims.admin === true) return "owner";
  if (STAFF_ROLES.includes(claims.role)) return claims.role;
  const email = (user.email || "").toLowerCase();
  if (!email) return null;
  let snap;
  try { snap = await getDoc(doc(db, "staff", email)); } catch { return null; }
  if (!snap.exists() || snap.get("disabled") === true) return null;
  const role = snap.get("role");
  if (!STAFF_ROLES.includes(role)) return null;
  if (!auth.currentUser.emailVerified) {
    await sendEmailVerification(auth.currentUser).catch(() => {});
    return UNVERIFIED;
  }
  return role;
}

export const login   = (email, pass) => signInWithEmailAndPassword(auth, email, pass);
export const logout  = () => signOut(auth);
export const onAuth  = (cb) => onAuthStateChanged(auth, cb);
export const currentEmail = () => auth.currentUser?.email || "";

// ───── الطلبات ─────
// نجيب آخر N طلب بس (بدل كل الطلبات من أول يوم)، وزر "تحميل المزيد" يزيد N.
export function watchOrders(max, onData, onError, includePrivateCustomer = false) {
  const q = query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(max));
  let snapshotSequence = 0;
  return onSnapshot(q, async (snap) => {
    const sequence = ++snapshotSequence;
    const added = [];
    snap.docChanges().forEach((ch) => { if (ch.type === "added") added.push(ch.doc.id); });
    const orders = await Promise.all(snap.docs.map(async (d) => {
      const order = { ...d.data(), id: d.id };
      const legacyCustomer = order.customer;
      const legacyPricing = order.pricing;
      const legacyPayments = order.payments;
      const legacyCart = order.cart || [];
      // Strip sensitive fields from the objects sent to designer/production UI.
      delete order.customer;
      delete order.pricing;
      delete order.payments;
      order.cart = legacyCart.map((line) => {
        const safeLine = { ...line };
        delete safeLine.price;
        return safeLine;
      });
      if (includePrivateCustomer) {
        try {
          const privateSnap = await getDoc(doc(db, "orderPrivate", d.id));
          if (privateSnap.exists()) {
            order.customer = privateSnap.get("customer") || {};
            order.pricing = privateSnap.get("pricing") || {};
            const privatePayments = privateSnap.get("payments");
            if (Array.isArray(privatePayments)) order.payments = privatePayments;
            const linePrices = privateSnap.get("linePrices") || [];
            order.cart = order.cart.map((line, index) => ({
              ...line,
              price: Number(linePrices[index]?.price) || 0,
            }));
          } else {
            // Legacy orders are visible only to office roles until migration completes.
            if (legacyCustomer) order.customer = legacyCustomer;
            if (legacyPricing) order.pricing = legacyPricing;
            if (legacyPayments) order.payments = legacyPayments;
            order.cart = legacyCart;
          }
        } catch (e) {
          console.warn("private order record unavailable:", d.id, e && e.code);
          if (legacyCustomer) order.customer = legacyCustomer;
          if (legacyPricing) order.pricing = legacyPricing;
          if (legacyPayments) order.payments = legacyPayments;
          order.cart = legacyCart;
        }
      }
      return order;
    }));
    if (sequence !== snapshotSequence) return; // ignore stale async private-record reads
    onData(orders, added, snap.metadata.hasPendingWrites);
  }, onError);
}

const historyEntry = (status, note) => ({
  status, note: note || "", by: currentEmail(), at: Timestamp.now(),
});

export function setOrderStatus(orderId, status, note) {
  return updateDoc(doc(db, "orders", orderId), {
    status,
    updatedAt: serverTimestamp(),
    statusHistory: arrayUnion(historyEntry(status, note)),
  });
}

/** Only the owner/manager may explicitly approve a customer's submitted price. */
export function reviewOrderPrice(orderId, note = "") {
  return updateDoc(doc(db, "orders", orderId), {
    priceReviewed: true,
    priceReviewBy: currentEmail().toLowerCase(),
    priceReviewAt: serverTimestamp(),
    priceReviewNote: String(note || "").trim().slice(0, 500),
    updatedAt: serverTimestamp(),
  });
}

export function setOrderNote(orderId, adminNote) {
  return updateDoc(doc(db, "orders", orderId), { adminNote, updatedAt: serverTimestamp() });
}

// الحذف صار أرشفة: الطلب يختفي من القائمة ويرجع متى ما بغيت.
export function setArchived(orderId, archived) {
  return updateDoc(doc(db, "orders", orderId), {
    archived,
    updatedAt: serverTimestamp(),
    statusHistory: arrayUnion(historyEntry(archived ? "archived" : "unarchived")),
  });
}

// حذف مجموعة مستندات على دفعات (Firestore: 500 عملية كحد أقصى في الدفعة)
async function deleteRefs(refs) {
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    refs.slice(i, i + 400).forEach((r) => batch.delete(r));
    await batch.commit();
  }
}
// مستندات مجموعة فرعية مع أجزائها (files/{id}/parts، proofs/{id}/parts): الأجزاء أولاً ثم الوصف
async function refsWithParts(orderId, sub) {
  const snap = await getDocs(collection(db, "orders", orderId, sub));
  const refs = [];
  for (const d of snap.docs) {
    const parts = await getDocs(collection(db, "orders", orderId, sub, d.id, "parts"));
    parts.docs.forEach((p) => refs.push(p.ref));
    refs.push(d.ref);
  }
  return refs;
}

/** يحذف ملفات الطلب (ملف الزبون، ملفات الطباعة، مرفقات الشات). المساحة المجانية 1GB للمشروع كله */
export async function deleteOrderFiles(orderId) {
  await deleteRefs(await refsWithParts(orderId, "files"));
}

// الحذف النهائي: من الأرشيف بس، وبعد تأكيد. نحذف ملفاته ورسائله أول (Firestore ما يحذفها مع الطلب)
export async function deleteOrderForever(orderId) {
  const refs = [...await refsWithParts(orderId, "files"), ...await refsWithParts(orderId, "proofs")];
  const msgs = await getDocs(collection(db, "orders", orderId, "messages"));
  msgs.docs.forEach((d) => refs.push(d.ref));
  refs.push(doc(db, "orderPrivate", orderId));
  await deleteRefs(refs);
  await deleteDoc(doc(db, "orders", orderId));
}

export const markOrderRead = (orderId) =>
  updateDoc(doc(db, "orders", orderId), { adminUnread: 0 }).catch(() => {});

// ───── الشات ─────
export function watchMessages(orderId, onData, onError) {
  const q = query(collection(db, "orders", orderId, "messages"), orderBy("createdAt", "asc"));
  return onSnapshot(q, (snap) => onData(snap.docs.map((d) => ({ ...d.data(), id: d.id }))), onError);
}

export const sendMessage = (orderId, text) =>
  addDoc(collection(db, "orders", orderId, "messages"), {
    text, role: "admin", createdAt: serverTimestamp(), read: true,
  });

// ───── ملفات الطلب: orders/{id}/files (ملف الزبون، ملفات الطباعة من المصمم، مرفقات الشات) ─────
export { ORDER_FILE_MAX };
export const orderFileLink = (orderId, fileId) => orderFileUrl(orderId, fileId);
export function watchOrderFiles(orderId, onData, onError) {
  const q = query(collection(db, "orders", orderId, "files"), orderBy("at", "asc"));
  return onSnapshot(q, (snap) => onData(snap.docs.map((d) => ({ ...d.data(), id: d.id }))), onError);
}

export async function sendFile(orderId, file, onProgress) {
  const f = await uploadOrderFile(orderId, file, { kind: "chat", by: currentEmail().toLowerCase() }, onProgress);
  await addDoc(collection(db, "orders", orderId, "messages"), {
    text: f.name, fileId: f.id,
    fileType: /^image\/(png|jpeg|webp|gif)$/.test(f.type) ? "image" : "file",
    role: "admin", createdAt: serverTimestamp(), read: true,
  });
}

// ───── القوائم (محفوظة في Firestore عشان تظهر على كل أجهزتك) ─────
export function watchLists(onData, onError) {
  return onSnapshot(query(collection(db, "adminLists"), orderBy("createdAt", "asc")),
    (snap) => onData(snap.docs.map((d) => ({ ...d.data(), id: d.id }))), onError);
}
export const createList = (name, color, orderIds = []) =>
  addDoc(collection(db, "adminLists"), { name, color, orderIds, createdAt: serverTimestamp() });
export const deleteList = (id) => deleteDoc(doc(db, "adminLists", id));
export const toggleInList = (listId, orderId, add) =>
  updateDoc(doc(db, "adminLists", listId), { orderIds: add ? arrayUnion(orderId) : arrayRemove(orderId) });

// ───── ملف الزبون: المهام والملاحظات (adminCustomers/{مفتاح الزبون}) ─────
// المفتاح = رقم الهاتف بصيغة 213xxxxxxxxx (أو معرّف الحساب لو ما فيه هاتف)
export function watchCustomerMeta(onData, onError) {
  return onSnapshot(collection(db, "adminCustomers"),
    (snap) => onData(new Map(snap.docs.map((d) => [d.id, d.data()]))), onError);
}
export const saveCustomerMeta = (key, patch) =>
  setDoc(doc(db, "adminCustomers", key), { ...patch, updatedAt: serverTimestamp() }, { merge: true });

// ───── الفريق (المالك بس) ─────
// كل شي من المتصفح (بدون دوال سيرفر، يشتغل على الخطة المجانية).
export const currentUid = () => auth.currentUser?.uid || "";
const cleanEmail = (e) => String(e || "").trim().toLowerCase();

export function watchStaff(onData, onError) {
  return onSnapshot(collection(db, "staff"), (snap) => onData(snap.docs.map((d) => ({ ...d.data(), email: d.id }))), onError);
}

const audit = (action, target, extra) =>
  addDoc(collection(db, "adminAudit"), { by: currentEmail().toLowerCase(), action, target, ...(extra || {}), at: serverTimestamp() }).catch(() => {});

// نسوي الحساب من نسخة ثانية من Firebase، عشان ما ينطرد المالك من جلسته
let makerAuth = null;
async function ensureAccount(email) {
  if (!makerAuth) makerAuth = getAuth(initializeApp(cfg.firebaseConfig, "a3m-staff-maker"));
  const pass = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
  try { await createUserWithEmailAndPassword(makerAuth, email, pass); return "created"; }
  catch (e) { if (e.code === "auth/email-already-in-use") return "existing"; throw e; }
  finally { await signOut(makerAuth).catch(() => {}); }
}

/** { name, email, role } → يحفظ الرتبة، يسوي الحساب لو ما فيه، ويرسل له إيميل يختار فيه كلمة السر */
export async function createStaff({ name, email, role }) {
  email = cleanEmail(email);
  if (email === currentEmail().toLowerCase()) throw Object.assign(new Error(tr("هذا حسابك أنت")), { code: "a3m/self" });
  await setDoc(doc(db, "staff", email), {
    email, name: String(name || "").trim().slice(0, 60), role, disabled: false,
    createdAt: serverTimestamp(), createdBy: currentEmail(),
  });
  const account = await ensureAccount(email);
  await sendPasswordResetEmail(auth, email);
  audit("staff.create", email, { role, account });
  return { email, account };
}
export async function setStaffRole({ email, role }) {
  await updateDoc(doc(db, "staff", email), { role, updatedAt: serverTimestamp(), updatedBy: currentEmail() });
  audit("staff.role", email, { role });
}
export async function setStaffDisabled({ email, disabled }) {
  await updateDoc(doc(db, "staff", email), { disabled: !!disabled, updatedAt: serverTimestamp(), updatedBy: currentEmail() });
  audit(disabled ? "staff.disable" : "staff.enable", email);
}
export async function staffResetLink({ email }) {
  await sendPasswordResetEmail(auth, email);
  audit("staff.resetLink", email);
}

// ───── مين ماسك الطلب ─────
/** email = إيميل العامل، أو "" عشان نشيل التعيين */
export function assignOrder(orderId, email) {
  email = cleanEmail(email);
  return updateDoc(doc(db, "orders", orderId), {
    assignedTo: email || null,
    assignedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    statusHistory: arrayUnion({ status: email ? "assigned" : "unassigned", note: email, by: currentEmail(), at: Timestamp.now() }),
  });
}

// ───── دردشة الفريق (teamChannels/{قناة}/messages) ─────
export const dmId = (a, b) => "dm__" + [cleanEmail(a), cleanEmail(b)].sort().join("__");

export function watchChannel(cid, onData, onError) {
  return onSnapshot(doc(db, "teamChannels", cid), (d) => onData(d.exists() ? d.data() : null), onError);
}
export function watchTeamMessages(cid, max, onData, onError) {
  const q = query(collection(db, "teamChannels", cid, "messages"), orderBy("at", "desc"), limit(max));
  return onSnapshot(q, (snap) => onData(snap.docs.map((d) => ({ ...d.data(), id: d.id })).reverse()), onError);
}
async function touchChannel(cid, lastText) {
  await setDoc(doc(db, "teamChannels", cid), {
    type: cid === "general" ? "general" : "dm",
    lastAt: serverTimestamp(), lastText: String(lastText).slice(0, 200), lastBy: currentEmail().toLowerCase(),
  });
}
const replyField = (r) => r ? { replyTo: { id: String(r.id), by: String(r.by || "").toLowerCase(), text: String(r.text || "").slice(0, 120) } } : {};
export async function sendTeamMessage(cid, text, replyTo = null) {
  await addDoc(collection(db, "teamChannels", cid, "messages"), { text: text.slice(0, 4000), by: currentEmail().toLowerCase(), at: serverTimestamp(), ...replyField(replyTo) });
  await touchChannel(cid, text);
}
/** تعديل رسالتك (النص بس) */
export const editTeamMessage = (cid, mid, text) =>
  updateDoc(doc(db, "teamChannels", cid, "messages", mid), { text: text.slice(0, 4000), editedAt: serverTimestamp() });
// الملفات تنحفظ داخل Firestore مقطّعة (بدون Storage، يشتغل على الخطة المجانية):
// teamChannels/{قناة}/files/{id} = { name, type, size, by, at, parts }
// teamChannels/{قناة}/files/{id}/parts/{000..} = { data: Bytes ≤ 900KB }
export const TEAM_FILE_MAX = 5 * 1024 * 1024;
const PART = 900 * 1024;

export async function sendTeamFile(cid, file, text, onProgress, replyTo = null) {
  if (file.size > TEAM_FILE_MAX) throw Object.assign(new Error(tr("الملف أكبر من 5MB")), { code: "a3m/too-big" });
  const by = currentEmail().toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());
  const parts = Math.max(1, Math.ceil(buf.length / PART));
  const fileRef = doc(collection(db, "teamChannels", cid, "files"));
  await setDoc(fileRef, { name: file.name.slice(0, 120), type: (file.type || "").slice(0, 100), size: file.size, by, at: serverTimestamp(), parts });
  for (let i = 0; i < parts; i++) {
    await setDoc(doc(db, "teamChannels", cid, "files", fileRef.id, "parts", String(i).padStart(3, "0")),
      { data: Bytes.fromUint8Array(buf.subarray(i * PART, (i + 1) * PART)) });
    onProgress && onProgress(Math.round(((i + 1) / parts) * 100));
  }
  await addDoc(collection(db, "teamChannels", cid, "messages"), {
    text: (text || "").slice(0, 4000), by, at: serverTimestamp(),
    fileId: fileRef.id, fileName: file.name.slice(0, 120), fileSize: file.size,
    fileType: file.type.startsWith("image/") ? "image" : "file",
    ...replyField(replyTo),
  });
  await touchChannel(cid, "📎 " + file.name);
}

/** يجمع أجزاء الملف ويرجّع رابط blob (محفوظ عشان ما نقرأه مرتين) */
const blobCache = new Map();
export async function teamFileUrl(cid, fileId) {
  if (blobCache.has(fileId)) return blobCache.get(fileId);
  const p = (async () => {
    const meta = await getDoc(doc(db, "teamChannels", cid, "files", fileId));
    if (!meta.exists()) throw Object.assign(new Error(tr("الملف انحذف")), { code: "a3m/gone" });
    const snap = await getDocs(collection(db, "teamChannels", cid, "files", fileId, "parts"));
    const chunks = snap.docs.slice().sort((a, b) => a.id.localeCompare(b.id)).map((d) => d.get("data").toUint8Array());
    return URL.createObjectURL(new Blob(chunks, { type: meta.get("type") || "application/octet-stream" }));
  })();
  blobCache.set(fileId, p);
  p.catch(() => blobCache.delete(fileId));
  return p;
}

export async function deleteTeamMessage(cid, mid, fileId) {
  await deleteDoc(doc(db, "teamChannels", cid, "messages", mid));
  if (fileId) {
    const parts = await getDocs(collection(db, "teamChannels", cid, "files", fileId, "parts")).catch(() => null);
    const batch = writeBatch(db);
    parts?.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, "teamChannels", cid, "files", fileId));
    await batch.commit().catch(() => {});
  }
}

// ───── طلب يدوي (المالك والمدير) ─────
/** order = { id, status, customer, cart, pricing, payment, adminNote? }  opts = { at: Date|null, assignToMe } */
export async function createManualOrder(order, { at = null, assignToMe = false, paidNow = 0 } = {}) {
  const by = currentEmail().toLowerCase();
  const when = at ? Timestamp.fromDate(at) : serverTimestamp();
  const history = [{ status: order.status, note: tr("طلب يدوي"), by, at: at ? Timestamp.fromDate(at) : Timestamp.now() }];
  if (assignToMe) history.push({ status: "assigned", note: by, by, at: Timestamp.now() });

  const { customer, pricing, cart: items, ...publicOrder } = order;
  const orderRef = doc(db, "orders", order.id);
  const privateRef = doc(db, "orderPrivate", order.id);
  const batch = writeBatch(db);

  batch.set(orderRef, {
    ...publicOrder,
    cart: (items || []).map((line) => {
      const clean = { ...line };
      delete clean.price;
      return clean;
    }),
    source: "manual", createdBy: by, userId: null,
    createdAt: when, updatedAt: serverTimestamp(),
    statusHistory: history,
    ...(assignToMe ? { assignedTo: by, assignedAt: serverTimestamp() } : {}),
  });
  batch.set(privateRef, {
    uid: null,
    customer: customer || {},
    pricing: pricing || {},
    linePrices: (items || []).map((line) => ({ id: String(line.id || ""), price: Number(line.price) || 0, qty: Number(line.qty) || 1 })),
    payments: paidNow > 0 ? [{
      id: Date.now().toString(36), amount: Math.round(Number(paidNow) * 100) / 100, method: order.payment?.method || "",
      note: tr("عند الطلب"), at: at ? Timestamp.fromDate(at) : Timestamp.now(), by,
    }] : [],
    createdAt: serverTimestamp(),
  });
  await batch.commit();
  return order.id;
}

// ───── الدفعات (payments على الطلب) ─────
/** p = { amount, method, note, at: Date|null }  current = مصفوفة الدفعات الحالية (أو null لطلب قديم) */
export function addPayment(orderId, current, { amount, method = "", note = "", at = null }) {
  const entry = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    amount: Math.round(Number(amount) * 100) / 100, method: String(method).slice(0, 30), note: String(note).slice(0, 200),
    at: at ? Timestamp.fromDate(at) : Timestamp.now(), by: currentEmail().toLowerCase(),
  };
  // Payment entries live in orderPrivate so production/design roles cannot read amounts.
  // arrayUnion prevents concurrent additions from overwriting one another.
  return updateDoc(doc(db, "orderPrivate", orderId), { payments: arrayUnion(entry) });
}
/** Replaces the payment log (owner only), or initializes it for an older order. */
export const setPayments = (orderId, payments) =>
  updateDoc(doc(db, "orderPrivate", orderId), { payments });

// ───── ملف كل مجموعة: groupAssets/{مجموعة}/files/{id} (+ parts مثل ملفات الدردشة) ─────
export const groupId = (name) => "g_" + String(name).trim().toLowerCase().replace(/[\/\s.#$\[\]]+/g, "_").slice(0, 80);
export const GROUP_FILE_MAX = TEAM_FILE_MAX;

export function watchGroupFiles(name, onData, onError) {
  const q = query(collection(db, "groupAssets", groupId(name), "files"), orderBy("at", "desc"));
  return onSnapshot(q, (snap) => onData(snap.docs.map((d) => ({ ...d.data(), id: d.id }))), onError);
}
export async function uploadGroupFile(name, file, note, onProgress) {
  if (file.size > GROUP_FILE_MAX) throw Object.assign(new Error(tr("الملف أكبر من 5MB")), { code: "a3m/too-big" });
  const gid = groupId(name);
  const by = currentEmail().toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());
  const parts = Math.max(1, Math.ceil(buf.length / PART));
  // المجموعة نفسها (عشان نعرف اسمها)
  await setDoc(doc(db, "groupAssets", gid), { name: String(name).slice(0, 60), updatedAt: serverTimestamp(), updatedBy: by });
  const fileRef = doc(collection(db, "groupAssets", gid, "files"));
  // SVG/HTML تنحفظ كملف عادي (تنزيل بس، ما تنفتح في المتصفح) عشان الأمان
  const type = /html|svg|javascript|xml/i.test(file.type || "") ? "application/octet-stream" : (file.type || "").slice(0, 100);
  await setDoc(fileRef, { name: file.name.slice(0, 120), type, size: file.size, by, at: serverTimestamp(), parts, note: String(note || "").slice(0, 300) });
  for (let i = 0; i < parts; i++) {
    await setDoc(doc(db, "groupAssets", gid, "files", fileRef.id, "parts", String(i).padStart(3, "0")),
      { data: Bytes.fromUint8Array(buf.subarray(i * PART, (i + 1) * PART)) });
    onProgress && onProgress(Math.round(((i + 1) / parts) * 100));
  }
  return fileRef.id;
}
export async function groupFileUrl(name, fileId) {
  const key = "grp:" + fileId;
  if (blobCache.has(key)) return blobCache.get(key);
  const gid = groupId(name);
  const p = (async () => {
    const meta = await getDoc(doc(db, "groupAssets", gid, "files", fileId));
    if (!meta.exists()) throw Object.assign(new Error(tr("الملف انحذف")), { code: "a3m/gone" });
    const snap = await getDocs(collection(db, "groupAssets", gid, "files", fileId, "parts"));
    const chunks = snap.docs.slice().sort((a, b) => a.id.localeCompare(b.id)).map((d) => d.get("data").toUint8Array());
    return URL.createObjectURL(new Blob(chunks, { type: meta.get("type") || "application/octet-stream" }));
  })();
  blobCache.set(key, p);
  p.catch(() => blobCache.delete(key));
  return p;
}
export async function deleteGroupFile(name, fileId) {
  const gid = groupId(name);
  const parts = await getDocs(collection(db, "groupAssets", gid, "files", fileId, "parts"));
  const batch = writeBatch(db);
  parts.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, "groupAssets", gid, "files", fileId));
  await batch.commit();
}

/** يضيف أكثر من طلب لقائمة مرة وحدة */
export const addManyToList = (listId, orderIds) =>
  updateDoc(doc(db, "adminLists", listId), { orderIds: arrayUnion(...orderIds) });

// ───── قسم التصميم ─────
// على الطلب: design = { status, designer, brief, due, groups, revisions, createdAt, createdBy, updatedAt, log: [...] }
// البروفات والملف النهائي: orders/{id}/proofs/{pid} + parts (داخل Firestore مثل ملفات المجموعات، حد 5MB)
const designLog = (s, note) => ({ s, note: String(note || "").slice(0, 300), by: currentEmail().toLowerCase(), at: Timestamp.now() });

/** يحوّل الطلب لقسم التصميم */
export function startDesign(orderId, { brief = "", designer = "", due = null, groups = [] } = {}) {
  const by = currentEmail().toLowerCase();
  return updateDoc(doc(db, "orders", orderId), {
    design: {
      status: "new", designer: cleanEmail(designer) || null, brief: String(brief).slice(0, 1500),
      due: due ? Timestamp.fromDate(due) : null, groups: groups.slice(0, 10).map((g) => String(g).slice(0, 60)),
      revisions: 0, createdAt: Timestamp.now(), createdBy: by, updatedAt: Timestamp.now(),
      log: [designLog("new", designer ? "assigned:" + cleanEmail(designer) : "")],
    },
    updatedAt: serverTimestamp(),
  });
}

/** يغيّر حالة التصميم (و"تعديلات" تزيد عداد التعديلات) */
export function setDesignStatus(orderId, status, note = "", extra = {}) {
  const patch = {
    "design.status": status,
    "design.updatedAt": Timestamp.now(),
    "design.log": arrayUnion(designLog(status, note)),
    updatedAt: serverTimestamp(),
  };
  if (status === "changes") patch["design.revisions"] = increment(1);
  if (status === "approved") patch["design.approvedAt"] = Timestamp.now();
  if (status === "ready") patch["design.readyAt"] = Timestamp.now();
  for (const [k, v] of Object.entries(extra)) patch["design." + k] = v;
  return updateDoc(doc(db, "orders", orderId), patch);
}

/** يعيّن المصمم ("" = ما أحد) */
export function setDesigner(orderId, email) {
  email = cleanEmail(email);
  return updateDoc(doc(db, "orders", orderId), {
    "design.designer": email || null,
    "design.updatedAt": Timestamp.now(),
    "design.log": arrayUnion(designLog("assigned", email)),
    updatedAt: serverTimestamp(),
  });
}

/** يعدّل الوصف أو الموعد أو المجموعات */
export function setDesignFields(orderId, fields) {
  const patch = { "design.updatedAt": Timestamp.now(), updatedAt: serverTimestamp() };
  if ("brief" in fields) patch["design.brief"] = String(fields.brief || "").slice(0, 1500);
  if ("due" in fields) patch["design.due"] = fields.due ? Timestamp.fromDate(fields.due) : null;
  if ("groups" in fields) patch["design.groups"] = (fields.groups || []).slice(0, 10).map((g) => String(g).slice(0, 60));
  return updateDoc(doc(db, "orders", orderId), patch);
}

/** يشيل الطلب من قسم التصميم (المكتب بس) */
export const removeDesign = (orderId) =>
  updateDoc(doc(db, "orders", orderId), { design: null, updatedAt: serverTimestamp() });

export const PROOF_MAX = TEAM_FILE_MAX;
export function watchProofs(orderId, onData, onError) {
  const q = query(collection(db, "orders", orderId, "proofs"), orderBy("at", "desc"));
  return onSnapshot(q, (snap) => onData(snap.docs.map((d) => ({ ...d.data(), id: d.id }))), onError);
}
/** kind = proof (بروفة للزبون) | final (ملف الطباعة النهائي) */
export async function uploadProof(orderId, file, { kind = "proof", version = 1, note = "" } = {}, onProgress) {
  if (file.size > PROOF_MAX) throw Object.assign(new Error(tr("الملف أكبر من 5MB")), { code: "a3m/too-big" });
  const by = currentEmail().toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());
  const parts = Math.max(1, Math.ceil(buf.length / PART));
  const ref = doc(collection(db, "orders", orderId, "proofs"));
  const type = /html|svg|javascript|xml/i.test(file.type || "") ? "application/octet-stream" : (file.type || "").slice(0, 100);
  await setDoc(ref, { name: file.name.slice(0, 120), type, size: file.size, by, at: serverTimestamp(), parts,
    kind: kind === "final" ? "final" : "proof", version: Math.max(1, Math.min(999, Math.round(version) || 1)), note: String(note || "").slice(0, 300) });
  for (let i = 0; i < parts; i++) {
    await setDoc(doc(db, "orders", orderId, "proofs", ref.id, "parts", String(i).padStart(3, "0")),
      { data: Bytes.fromUint8Array(buf.subarray(i * PART, (i + 1) * PART)) });
    onProgress && onProgress(Math.round(((i + 1) / parts) * 100));
  }
  return ref.id;
}
export async function proofBlob(orderId, pid) {
  const meta = await getDoc(doc(db, "orders", orderId, "proofs", pid));
  if (!meta.exists()) throw Object.assign(new Error(tr("الملف انحذف")), { code: "a3m/gone" });
  // الملف يطلع قبل ما تخلص أجزاؤه ترتفع، فننتظر لين تكمل
  let snap;
  for (let i = 0; i < 40; i++) {
    snap = await getDocs(collection(db, "orders", orderId, "proofs", pid, "parts"));
    if (snap.size >= (meta.get("parts") || 1)) break;
    await new Promise((r) => setTimeout(r, 750));
  }
  if (snap.size < (meta.get("parts") || 1)) throw Object.assign(new Error(tr("الملف للحين يرتفع، جرّب بعد شوي")), { code: "a3m/uploading" });
  const chunks = snap.docs.slice().sort((a, b) => a.id.localeCompare(b.id)).map((d) => d.get("data").toUint8Array());
  return new Blob(chunks, { type: meta.get("type") || "application/octet-stream" });
}
export async function proofUrl(orderId, pid) {
  const key = "prf:" + pid;
  if (blobCache.has(key)) return blobCache.get(key);
  const p = proofBlob(orderId, pid).then((b) => URL.createObjectURL(b));
  blobCache.set(key, p);
  p.catch(() => blobCache.delete(key));
  return p;
}
export async function deleteProof(orderId, pid) {
  const parts = await getDocs(collection(db, "orders", orderId, "proofs", pid, "parts"));
  const batch = writeBatch(db);
  parts.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, "orders", orderId, "proofs", pid));
  await batch.commit();
}
