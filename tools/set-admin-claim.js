// ============================================================
// تعيين صلاحية أدمن لمستخدم موجود (مرة واحدة، من جهازك)
//   1) Firebase Console → Project settings → Service accounts → Generate new private key
//   2) احفظه خارج مجلد المشروع، مثلاً C:\Users\<you>\a3m-keys\service-account.json
//      (لا تضعه داخل المشروع: رفع المجلد بالسحب والإفلات على GitHub يتجاهل .gitignore)
//   3) cd functions && npm i  ثم (من Git Bash):
//      GOOGLE_APPLICATION_CREDENTIALS=~/a3m-keys/service-account.json node ../tools/set-admin-claim.js admin@example.com
// بعدها على الأدمن تسجيل الخروج والدخول من جديد لتصله الصلاحية.
// ============================================================
const admin = require("../functions/node_modules/firebase-admin");
admin.initializeApp();
const email = process.argv[2];
if (!email) { console.error("Usage: node set-admin-claim.js <email>"); process.exit(1); }
admin.auth().getUserByEmail(email)
  .then(u => admin.auth().setCustomUserClaims(u.uid, { admin: true }).then(() => u))
  .then(u => { console.log("✅ admin claim set for", u.email, u.uid); process.exit(0); })
  .catch(e => { console.error("❌", e.message); process.exit(1); });
