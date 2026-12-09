// ============================================================
// auth/auth.js  –  A3M Print  –  Firebase Authentication
// ------------------------------------------------------------
// ✅ تم حذف الـ fallback القديم الذي كان يخزّن كلمات السر نصاً عادياً
//    في localStorage ويقبل الدخول منها. الآن: Firebase فقط.
// ✅ a3m_user في localStorage = كاش للعرض فقط (لا يُعتمد عليه لأي صلاحية)
// ============================================================

import { auth, db } from "../services/firebase.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  updateProfile,
  linkWithCredential,
  EmailAuthProvider
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  doc, setDoc, getDoc, serverTimestamp, collection, query, where, limit, getDocs
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// ════════════════════════════════════════════════════════════
// STATE  (كاش عرض فقط، يُستبدل بمجرد ما Firebase يؤكد الجلسة)
// ════════════════════════════════════════════════════════════

function readCache() {
  try { return JSON.parse(localStorage.getItem("a3m_user") || "null"); }
  catch { return null; }
}
// نظّف أي بقايا من النظام القديم (كلمات سر نصية)
try { localStorage.removeItem("a3m_users"); } catch {}

let currentUser = readCache();
if (currentUser) { delete currentUser.pass; delete currentUser.password; }
window.currentUser = currentUser;

function setUser(u) {
  currentUser = u;
  window.currentUser = u;
  try {
    if (u) localStorage.setItem("a3m_user", JSON.stringify(u));
    else   localStorage.removeItem("a3m_user");
  } catch {}
}

const refreshUI = () => {
  if (typeof updateNavAccount === "function") updateNavAccount();
};

async function hasGuestOrders(uid) {
  const q = query(collection(db, "orders"), where("userId", "==", uid), limit(1));
  const snap = await getDocs(q);
  return !snap.empty;
}

// ════════════════════════════════════════════════════════════
// FIREBASE AUTH STATE SYNC
// ════════════════════════════════════════════════════════════

onAuthStateChanged(auth, async (fbUser) => {
  if (!fbUser) {
    if (currentUser) setUser(null);      // الجلسة انتهت → امسح الكاش
    refreshUI();
    return;
  }
  // Guest checkout uses Firebase Anonymous Auth; do not present it as a store profile.
  if (fbUser.isAnonymous) {
    setUser(null);
    refreshUI();
    return;
  }
  let profile = {};
  try {
    const snap = await getDoc(doc(db, "users", fbUser.uid));
    if (snap.exists()) profile = snap.data();
  } catch (e) { /* offline — نستعمل بيانات الحساب الأساسية */ }

  setUser({
    name: fbUser.displayName || profile.name || fbUser.email.split("@")[0],
    username: profile.username || "@" + (fbUser.email.split("@")[0]),
    xp: 0, followers: 0, following: 0, designs: 0, sold: 0,
    ...profile,
    uid: fbUser.uid,
    email: fbUser.email,
    joinDate: profile.joinDate?.toDate ? profile.joinDate.toDate().toISOString() : (profile.joinDate || null),
  });
  refreshUI();
  if (document.getElementById("accountModal")?.classList.contains("open") &&
      typeof showProfilePane === "function") showProfilePane();
});

// ════════════════════════════════════════════════════════════
// ERRORS
// ════════════════════════════════════════════════════════════

function authMessage(e) {
  switch (e?.code) {
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":        return "⚠️ البريد أو كلمة المرور غير صحيحة";
    case "auth/email-already-in-use":
    case "auth/credential-already-in-use":
      return "⚠️ هذا البريد مسجّل مسبقاً. بقيت جلسة طلب الضيف كما هي؛ سجّل الدخول فقط بعد أن تتأكد أنك لا تحتاج طلباته.";
    case "auth/provider-already-linked":
      return "⚠️ هذا الحساب مرتبط مسبقاً بمزوّد تسجيل الدخول هذا.";
    case "auth/weak-password":         return "⚠️ كلمة المرور ضعيفة (6 أحرف على الأقل)";
    case "auth/invalid-email":         return "⚠️ بريد إلكتروني غير صالح";
    case "auth/too-many-requests":     return "⚠️ محاولات كثيرة — انتظر قليلاً";
    case "auth/network-request-failed":return "⚠️ تعذّر الاتصال بالإنترنت";
    default:                           return "⚠️ حدث خطأ — حاول مرة أخرى";
  }
}

// ════════════════════════════════════════════════════════════
// LOGIN
// ════════════════════════════════════════════════════════════

async function doLogin() {
  const email = document.getElementById("loginEmail")?.value?.trim() || "";
  const pass  = document.getElementById("loginPass")?.value          || "";
  if (!email || !pass) { showToast("⚠️ Fill all fields"); return; }

  try {
    const guest = auth.currentUser;
    if (guest?.isAnonymous) {
      let hasOrders = false;
      try { hasOrders = await hasGuestOrders(guest.uid); }
      catch (checkError) {
        showToast("⚠️ تعذّر التأكد من طلبات الضيف. تأكد من الإنترنت وحاول مرة أخرى.");
        return;
      }
      if (hasOrders && !window.confirm(
        "لديك طلب أو أكثر أُرسل كضيف من هذا المتصفح. تسجيل الدخول إلى حساب آخر سيُنهي جلسة الضيف وقد يفقدك الوصول إلى تلك الطلبات. أنصحك بإلغاء العملية ثم إنشاء حساب جديد من خلال التسجيل لربط الطلبات بالحساب. هل تريد المتابعة على أي حال؟"
      )) return;
    }
    await signInWithEmailAndPassword(auth, email, pass);
    showToast("Welcome back ✦");
    closeAccount();
  } catch (e) {
    console.warn("Login failed:", e.code);
    showToast(authMessage(e));
  }
}

// ════════════════════════════════════════════════════════════
// REGISTER
// ════════════════════════════════════════════════════════════

async function doRegister() {
  const name  = document.getElementById("regName")?.value?.trim()  || "";
  const user  = document.getElementById("regUser")?.value?.trim()  || "";
  const email = document.getElementById("regEmail")?.value?.trim() || "";
  const pass  = document.getElementById("regPass")?.value          || "";

  if (!name || !email || !pass) { showToast("⚠️ Fill required fields"); return; }
  if (name.length > 60)         { showToast("⚠️ الاسم طويل جداً"); return; }
  if (pass.length < 6)          { showToast("⚠️ Password min 6 chars"); return; }

  const username = (user || ("@" + name.split(" ")[0].toLowerCase()))
    .replace(/[^\w@.\-\u0600-\u06FF]/g, "").slice(0, 30);

  try {
    // Upgrade the current guest identity instead of replacing its UID.
    // Orders created anonymously remain owned by the same UID after registration.
    const guest = auth.currentUser?.isAnonymous ? auth.currentUser : null;
    const cred = guest
      ? await linkWithCredential(guest, EmailAuthProvider.credential(email, pass))
      : await createUserWithEmailAndPassword(auth, email, pass);
    await updateProfile(cred.user, { displayName: name });

    // فقط الحقول المسموحة في القواعد — XP والمتابعين والمبيعات يكتبها السيرفر لاحقاً
    await setDoc(doc(db, "users", cred.user.uid), {
      name, email, username, joinDate: serverTimestamp()
    });

    setUser({
      name, email, username, uid: cred.user.uid,
      xp: 0, followers: 0, following: 0, designs: 0, sold: 0,
      joinDate: new Date().toISOString()
    });

    if (typeof showProfilePane === "function") showProfilePane();
    refreshUI();
    showToast("Account created! Welcome " + name + " ✦");
  } catch (e) {
    console.warn("Register failed:", e.code);
    showToast(authMessage(e));
  }
}

// ════════════════════════════════════════════════════════════
// LOGOUT   (✅ كان يمسح الكاش فقط ولا يغلق جلسة Firebase)
// ════════════════════════════════════════════════════════════

async function doLogout() {
  try { await signOut(auth); } catch (e) { console.warn("signOut:", e.code); }
  setUser(null);
  if (typeof showAuthPane === "function") showAuthPane();
  refreshUI();
  showToast("Signed out ✦");
}

// ════════════════════════════════════════════════════════════
// MODAL PANE SWITCHING
// ════════════════════════════════════════════════════════════

function openAccount() {
  document.getElementById("accountModal")?.classList.add("open");
  currentUser ? showProfilePane() : showAuthPane();
}
function closeAccount() {
  document.getElementById("accountModal")?.classList.remove("open");
}
function showAuthPane() {
  document.getElementById("authPane")   && (document.getElementById("authPane").style.display    = "block");
  document.getElementById("profilePane")&& (document.getElementById("profilePane").style.display = "none");
}
function showProfilePane() {
  document.getElementById("authPane")   && (document.getElementById("authPane").style.display    = "none");
  document.getElementById("profilePane")&& (document.getElementById("profilePane").style.display = "block");
  if (typeof populateProfile === "function") populateProfile();
}
function showRegister() {
  document.getElementById("loginForm")    && (document.getElementById("loginForm").style.display    = "none");
  document.getElementById("registerForm") && (document.getElementById("registerForm").style.display = "block");
}
function showLogin() {
  document.getElementById("registerForm") && (document.getElementById("registerForm").style.display = "none");
  document.getElementById("loginForm")    && (document.getElementById("loginForm").style.display    = "block");
}

// ════════════════════════════════════════════════════════════
// EXPOSE TO WINDOW
// ════════════════════════════════════════════════════════════

Object.assign(window, {
  doLogin, doRegister, doLogout,
  openAccount, closeAccount,
  showAuthPane, showProfilePane,
  showRegister, showLogin,
});

export { currentUser, doLogin, doRegister, doLogout, openAccount, closeAccount };
