# A3M Print — النشر وسجل الإصلاحات الأمنية

> هذا الملف كان اسمه `CHANGES.md` في جذر المشروع.
> قبل النشر جرّب الموقع محلياً: `node tools/dev-server.js` ثم افتح http://localhost:8000
> (السيرفر المحلي يطبّق نفس ترويسات الأمان اللي في `firebase.json`).

## ⚠️ ترتيب التنفيذ مهم (لا تنشر القواعد أولاً!)

نشر `firestore.rules` قبل تعيين صلاحية الأدمن **يقفل لوحة الأدمن عليك** (ما راح تقدر تقرأ الطلبات).

1. ✅ **مفتاح Firebase الصحيح** محطوط في `scripts/services/firebase-config.js`
   (تم التحقق منه في 2026-10-23: `...YeaR1NZUmOO8lQ` صحيح، الآخر غير صالح).
2. **ثبّت الأدوات** (مرة واحدة): `npm i -g firebase-tools` ثم `firebase login` ثم `firebase use a3mmedia-b4abb`
3. **عيّن صلاحية الأدمن لحسابك:**
   ```
   cd functions && npm install && cd ..
   # نزّل service-account.json من Firebase Console → Project settings → Service accounts
   # واحفظه خارج مجلد المشروع، في ~/a3m-keys/ (أي C:\Users\<you>\a3m-keys\)
   GOOGLE_APPLICATION_CREDENTIALS=~/a3m-keys/service-account.json node tools/set-admin-claim.js بريدك@example.com
   ```
   ثم سجّل خروج ودخول في `admin.html`.
4. **انشر القواعد:** `firebase deploy --only firestore:rules,storage`
   - جرّب قبلها في Firebase Console → Firestore → Rules → **Rules Playground**.
5. **انشر الدوال:** `firebase deploy --only functions`
   - غيّر `SITE_URL` في `functions/index.js` إلى دومينك (أو اضبط متغير البيئة).
6. **أنشئ أكواد الخصم الجديدة** في Firestore: collection `discountCodes`، اسم المستند = الكود
   (مثال `WELCOME25`)، الحقول: `active: true`, `pct: 25`, `maxUses: 100`, `uses: 0`, `expiresAt` (اختياري).
   ⚠️ الأكواد القديمة (VIP50, A3M20...) مكشوفة في الكود العام — لا تعيد استعمالها.
6b. **(اختياري) بوت الذكاء الاصطناعي الحي:**
   ```
   firebase functions:secrets:set ANTHROPIC_API_KEY      # المفتاح يبقى على السيرفر فقط
   firebase deploy --only functions:aiChat
   ```
   ثم في `index.html` فك التعليق عن سطري `A3M_AI_MODE` و`A3M_AI_PROXY` (ضع رابط الدالة الذي يظهر بعد النشر).
   الموديل الافتراضي `claude-haiku-4-5-20251001` (رخيص)، تغيّره بمتغير البيئة `AI_MODEL`. السقف اليومي `AI_DAILY_CAP` (افتراضي 3000).
7. **فعّل المسار الآمن:** في `firebase-config.js` غيّر `SERVER_ORDERS = true`، وجرّب طلباً كاملاً (COD + طلب بملف تصميم + كود خصم).
8. **بعد نجاح التجربة:** في `firestore.rules` غيّر `allow create` في `/orders` إلى `if false;` وأعد نشر القواعد.
   ثم احذف `DISCOUNT_CODES` من `scripts/utils/constants.js` و`CHECKOUT_CODES` من `pages/checkout.html`.

---

## ما الذي تغيّر

### 🔴 حرجة
| المشكلة | الإصلاح |
|---|---|
| لوحة الأدمن تفتح لأي مستخدم مسجّل | `admin.html` يتحقق من `claims.admin === true` ويطرد غيره. + قواعد Firestore تعتمد نفس الشرط |
| لا توجد قواعد في المشروع | `firestore.rules` و`storage.rules` جديدتان: رفض افتراضي، الطلب بشكل صارم، الأدمن فقط للقراءة الشاملة/التعديل/الحذف، حقول XP/المبيعات ممنوعة على المتصفح |
| السعر والمجموع من المتصفح | `functions/index.js → placeOrder`: السعر من الكتالوج (`functions/catalog.js`)، خصم الجملة وكود الخصم على السيرفر، رقم طلب عشوائي 72 بت، حد معدّل لكل IP ولكل رقم هاتف |
| أكواد الخصم ظاهرة في الكود | تنتقل لـ Firestore (`discountCodes`) مع حد استعمال وانتهاء، `checkDiscount` للمعاينة |
| دالة الدفع تثق بمبلغ العميل وتكتب فوق أي طلب | `createChargilyPayment` تأخذ المبلغ من قاعدة البيانات؛ الـ webhook يتحقق من التوقيع على الـ raw body بمقارنة ثابتة الزمن، ويطابق المبلغ، ولا يغيّر طلباً غير `pending_payment` |
| `auth.js` يخزّن كلمات السر نصاً في localStorage ويقبل الدخول منها | حُذف الـ fallback بالكامل، وتُمسح بقايا `a3m_users` عند التحميل |
| تسجيل الخروج لا يغلق جلسة Firebase | `doLogout` يستدعي `signOut` |
| XSS مخزّن في لوحة الأدمن (اسم/ملاحظات/عنوان/رسائل/روابط) | `esc()` قوي (يشمل علامات الاقتباس) + `sid()` للمعرّفات داخل `onclick` + `surl()` لمنع `javascript:` في الروابط |
| `store/checkout.js` يكتب فوق `placeOrder` ويحوّل لصفحة النجاح عند فشل الحفظ | عُطّل المنطق القديم (الملف باقٍ لأن `checkout-main.js` يستورده) |

### 🟠 دفعة XSS الثانية + البوت
- تنظيف `innerHTML` في: السلة (`cart.js` — مع إصلاح `onerror` الخطير)، ملخص الدفع (`pricing-engine.js`)، قائمة طبقات الديزاينر (`tools.js` — نص الطبقة يكتبه المستخدم)، البحث (`a3m-search.js`)، زر الحساب، البروفايل، **معرض المجتمع في `index.html`** (تصاميم مستخدمين آخرين — أخطر موضع عند ربطه بقاعدة بيانات).
- **البوت `ai.js`:** عرض الرسائل كان آمناً أصلاً (`parseMarkup` يعمل escape أولاً). الخطر كان في وضع `direct` (مفتاح API في المتصفح) — صار يعمل على `localhost` فقط. للموقع الحقيقي: دالة `aiChat` الجديدة (المفتاح سرّي على السيرفر، الموديل وحد الإخراج يحددهما السيرفر، 20 رسالة/10 دقائق لكل IP + سقف يومي).
- قواعد الرسائل: العميل لا يرسل إلا `role: customer`، و`fileUrl` يجب أن يكون رابط Firebase Storage.

### 🟠 أخرى
- **مفتاح Firebase** موحّد في ملف واحد (`firebase-config.js`) بدل 4 نسخ مختلفة.
- **`index.html`** كان يحمّل `designer-patch-v5.js` و`v6.js` (غير موجودين → 404 → تسعير الديزاينر والترجمة والحفظ لا تعمل). الآن يحمّل `designer-patch.js` الموحّد (الذي يقول في رأسه إنه يدمج v5+v6+v7). **راجع الديزاينر بعد هذا التغيير.**
- **`index-fixes.js`** كان يُحمَّل مرتين (احتمال أحداث مكررة في السايدبار). حُذف التحميل المبكر وحُذفت النسخة المكررة في `designer/`.
- حُذف `scripts/functions/` (كود السيرفر لا يوضع في المجلد العام) و`designer-main.js` (غير مستعمل). كود السيرفر الآن في `/functions`.
- رفع الملفات: `.svg` و`.rar` ممنوعان (SVG باب XSS)، الحجم محدود (25MB للتصميم، 10MB للشات).
- `firebase.json` فيه ترويسات أمان أساسية للاستضافة.

---

## الدفعة 3 (2026-12-07): تنظيف وهيكلة وترويسات أمان
- **رقم الطلب** في `checkout.html` كان من الوقت + `Math.random` (حوالي 20 بت، ينخمّن)، وهو نفسه "مفتاح" قراءة الطلب
  في `chat.html` (الاسم والهاتف والعنوان). صار 12 حرف من `crypto.getRandomValues` (حوالي 60 بت): `A3M-XXXX-XXXX-XXXX`.
  نفس الشي في لوحة الأدمن (`neworder.js`). الطلبات القديمة تبقى تشتغل (نفس الشكل في القواعد).
- **CSP** في `firebase.json` لكل الموقع: السكربتات من الموقع نفسه و gstatic و cdnjs و jsdelivr بس، `object-src 'none'`،
  `base-uri 'self'`، `frame-ancestors 'self'`. ما زال فيه `'unsafe-inline'` لأن الصفحات فيها سكربتات و `onclick` مضمّنة.
  لوحة الأدمن عندها CSP أشد (بدون inline) في الـ meta.
- ترويسات إضافية: `Strict-Transport-Security`، `Permissions-Policy` (لا كاميرا/مايك/موقع)، `Cross-Origin-Opener-Policy`.
- الكاش: HTML/JS/CSS/JSON `no-cache` (يتحقق من النسخة كل مرة)، الصور والموديلات أسبوع.
- **SRI**: three.js (r128) و EmailJS (مثبّت على 4.4.1) عليهم بصمة `integrity`؛ لو تغيّر الملف على الـ CDN المتصفح يرفضه.
  لو حدّثت النسخة لازم تحسب البصمة الجديدة.
- ملفات النماذج `.glb` (غير مستعملة حالياً، واحد منها 151MB) ما تنرفع للاستضافة، ولا `docs/`.
- حُذفت الملفات الميتة (النسخ الاحتياطية، المصمم القديم وملفات الـ patches، `scripts/ui/`، `store/app.js` و`store/config.js`
  و`store/checkout.js`، صفحات قديمة)، وأسعار الصرف صار مصدرها واحد (`a3m-settings.js`).

## ما لم يُنجز بعد
- **CSP كاملة بدون `'unsafe-inline'`**: يحتاج إزالة `onclick=` المضمّنة والانتقال لـ `addEventListener`.
- **App Check** (reCAPTCHA) لتقليل الطلبات الوهمية: ثم ضع `ENFORCE_APPCHECK=true`.
- **XP والمتابعون والمبيعات** صارت للقراءة فقط من المتصفح؛ تحتاج منطقاً على السيرفر لتحديثها.
- **سعر التصميم المخصص** ما زال يُحسب جزئياً في المتصفح (السيرفر يحصره بين السعر الأساسي والسقف +800 دج). الحل الكامل: إرسال تصميم JSON وحسابه على السيرفر — جزء من إعادة هيكلة الديزاينر.
- **EmailJS**: المفاتيح عامة بطبيعتها؛ قيّدها بدومينك من لوحة EmailJS.
- **معاينة التصاميم المخصصة**: ما زالت تُرسل داخل الطلب كصورة صغيرة؛ الأفضل رفعها لـ Storage.
- **أكواد الخصم القديمة** (`DISCOUNT_CODES` في `scripts/utils/constants.js` و`CHECKOUT_CODES` في `pages/checkout.html`)
  ما زالت ظاهرة لأي أحد يفتح الكود (فيها VIP50 = خصم 50%). تنحذف في الخطوة 8 فوق بعد تشغيل `SERVER_ORDERS`.
