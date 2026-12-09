// ============================================================
// services/order-files.js  –  ملفات الطلب داخل Firestore
// ------------------------------------------------------------
// المشروع على خطة Firebase المجانية (Spark) وهي ما فيها Storage،
// فالملفات تنحفظ داخل Firestore مقطّعة (مثل ملفات الفريق في اللوحة):
//
//   orders/{orderId}/files/{fileId}               = الوصف
//     { name, type, size, parts, kind, by, at, item?, face?, dpi? }
//   orders/{orderId}/files/{fileId}/parts/000..005 = { data: Bytes ≤ 900KB }
//
// kind: design = ملف رفعه الزبون في صفحة الدفع
//       print  = ملف طباعة من المصمم (PNG بدقة الطباعة)
//       source = مشروع المصمم (.a3m.json، ينفتح بزر "فتح" في المصمم)
//       chat   = مرفق في محادثة الطلب
//
// الترتيب مهم: الأجزاء أولاً ثم الوصف. القواعد ما تسمح بإضافة أجزاء
// بعد ما ينكتب الوصف، فلو الوصف موجود يعني الملف كامل وما ينعدّل.
// ============================================================

import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getFirestore, collection, doc, setDoc, getDoc, getDocs, deleteDoc, serverTimestamp, Bytes,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

export const FILE_MAX = 5 * 1024 * 1024;   // 5MB لكل ملف (نفس الحد في firestore.rules)
const PART = 900 * 1024;                    // كل جزء ≤ 900KB (حد المستند في Firestore 1MB)
const MAX_PARTS = 6;
// HTML/SVG/JS تنحفظ كملف عادي (تنزيل بس، ما تنفتح في المتصفح)
const RISKY = /html|svg|javascript|xml/i;

const fs = () => getFirestore(getApps()[0] || initializeApp(firebaseConfig));
const partId = (i) => String(i).padStart(3, "0");

/**
 * يرفع ملف (File أو Blob) للطلب.
 * meta = { kind, by = "customer", item?, face?, dpi?, name? }
 * يرجّع { id, name, type, size }
 */
export async function uploadOrderFile(orderId, file, meta, onProgress) {
  const size = file.size || 0;
  if (!size) throw Object.assign(new Error("empty file"), { code: "a3m/empty" });
  if (size > FILE_MAX) throw Object.assign(new Error("file too big"), { code: "a3m/too-big" });
  const db = fs();
  const buf = new Uint8Array(await file.arrayBuffer());
  const parts = Math.max(1, Math.ceil(buf.length / PART));
  if (parts > MAX_PARTS) throw Object.assign(new Error("file too big"), { code: "a3m/too-big" });

  const ref = doc(collection(db, "orders", orderId, "files"));
  const writtenParts = [];
  try {
    for (let i = 0; i < parts; i++) {
      const partRef = doc(db, "orders", orderId, "files", ref.id, "parts", partId(i));
      await setDoc(partRef, { data: Bytes.fromUint8Array(buf.subarray(i * PART, (i + 1) * PART)) });
      writtenParts.push(partRef);
      if (onProgress) onProgress(Math.round(((i + 1) / parts) * 100));
    }
    const name = String(meta.name || file.name || "file").slice(0, 120);
    const type = RISKY.test(file.type || "") ? "application/octet-stream" : String(file.type || "application/octet-stream").slice(0, 100);
    await setDoc(ref, {
      name, type, size, parts,
      kind: meta.kind,
      by: meta.by || "customer",
      at: serverTimestamp(),
      ...(meta.item ? { item: String(meta.item).slice(0, 60) } : {}),
      ...(meta.face ? { face: String(meta.face).slice(0, 20) } : {}),
      ...(meta.dpi ? { dpi: Math.round(meta.dpi) } : {}),
    });
    return { id: ref.id, name, type, size };
  } catch (error) {
    // A failed upload must not leave orphaned chunks consuming Firestore quota.
    await Promise.all(writtenParts.map((partRef) => deleteDoc(partRef).catch(() => {})));
    throw error;
  }
}

// رابط blob محلي للملف (يتحمّل مرة وحدة لكل ملف)
const cache = new Map();
export function orderFileUrl(orderId, fileId) {
  const key = orderId + "/" + fileId;
  if (cache.has(key)) return cache.get(key);
  const p = (async () => {
    const db = fs();
    const meta = await getDoc(doc(db, "orders", orderId, "files", fileId));
    if (!meta.exists()) throw Object.assign(new Error("file not found"), { code: "a3m/gone" });
    const snap = await getDocs(collection(db, "orders", orderId, "files", fileId, "parts"));
    const expectedParts = Number(meta.get("parts")) || 0;
    const ordered = snap.docs.slice().sort((a, b) => a.id.localeCompare(b.id));
    if (!expectedParts || ordered.length !== expectedParts ||
        ordered.some((d, i) => d.id !== partId(i))) {
      throw Object.assign(new Error("incomplete file upload"), { code: "a3m/incomplete-file" });
    }
    const chunks = ordered.map((d) => d.get("data").toUint8Array());
    const actualSize = chunks.reduce((n, chunk) => n + chunk.length, 0);
    if (actualSize !== Number(meta.get("size"))) {
      throw Object.assign(new Error("file size mismatch"), { code: "a3m/corrupt-file" });
    }
    const type = meta.get("type") || "application/octet-stream";
    // الصور تنعرض، وأي شي ثاني يتنزّل بس
    const safeType = /^image\/(png|jpeg|webp|gif)$/.test(type) || type === "application/pdf" ? type : "application/octet-stream";
    return { url: URL.createObjectURL(new Blob(chunks, { type: safeType })), name: meta.get("name") || "file", type };
  })();
  cache.set(key, p);
  p.catch(() => cache.delete(key));
  return p;
}

// للصفحات الكلاسيكية (بدون import)
if (typeof window !== "undefined") {
  window.A3MOrderFiles = { uploadOrderFile, orderFileUrl, FILE_MAX };
}
