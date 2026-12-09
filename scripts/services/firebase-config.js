// ============================================================
// services/firebase-config.js  –  مصدر واحد لإعدادات Firebase
// ============================================================
// ✅ المفتاح الصحيح هو ...YeaR1NZUmOO8lQ (تم التحقق منه 2026-10-23 مع Firebase:
//    المفتاح الآخر ...Year1NZUmO08lQ يرجّع "API key not valid").
// مفتاح الويب ليس سرياً، لكن قيّده بالدومين من
// Google Cloud Console → APIs & Services → Credentials → HTTP referrers
// ============================================================

export const firebaseConfig = {
  apiKey:            "AIzaSyCCb9EZyW1-QcZIJznTfYeaR1NZUmOO8lQ",
  authDomain:        "a3mmedia-b4abb.firebaseapp.com",
  projectId:         "a3mmedia-b4abb",
  storageBucket:     "a3mmedia-b4abb.firebasestorage.app",
  messagingSenderId: "963128106205",
  appId:             "1:963128106205:web:4449c5172cc97b1b6c0f34",
};

// منطقة Cloud Functions (يجب أن تطابق region في functions/index.js)
export const FUNCTIONS_REGION = "europe-west1";

// false = المسار القديم (حفظ الطلب من المتصفح)  |  true = المسار الآمن (Cloud Function)
// فعّله فقط بعد نشر functions وتجربتها (انظر docs/DEPLOY.md)
export const SERVER_ORDERS = false;
