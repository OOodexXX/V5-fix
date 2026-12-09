# A3M Print

متجر طباعة أونلاين للجزائر (عربي أولاً، مع الإنجليزية والفرنسية). الزبون يختار المنتج
(تيشيرت، هودي، قبعة، كوب، ختم…)، يصمّمه في المصمم مع معاينة 3D، ويطلبه. الأسعار بالدينار.

موقع ثابت: HTML و CSS و JavaScript بدون أي build، والسيرفر Cloud Functions على Firebase.

## التشغيل محلياً

الصفحات تستعمل ES modules و `fetch()`، فما تشتغل لو فتحت الملف مباشرة (file://).

```bash
node tools/dev-server.js
```

ثم افتح http://localhost:8000. السيرفر المحلي بدون أي مكتبة، وما يعرض الملفات السرية،
ويطبّق نفس ترويسات الأمان (CSP…) اللي في `firebase.json`، يعني اللي يشتغل عندك يشتغل بعد النشر.

## هيكل المشروع

```
index.html              الصفحة الرئيسية + المصمم (نافذة داخل الصفحة)
pages/                  باقي الصفحات: checkout, success, chat (متابعة الطلب), profile, print-types, admin
scripts/
  main.js               مدخل الصفحة الرئيسية (module): يحمّل الخدمات ثم المتجر ثم البيانات
  checkout-main.js      مدخل صفحة الدفع
  settings/             اللغة والمظهر والعملة لكل الصفحات (a3m-settings.js، يتحمّل أولاً)
  services/             Firebase (firebase-config.js = المصدر الوحيد للإعدادات)
  utils/ core/ auth/    ثوابت ومساعدات، اللغة، تسجيل الدخول
  pricing/ store/       التسعير، السلة، بطاقات المنتجات
  data/                 المنتجات والترجمات (JSON) + data-loader.js
  home/                 سلوك الصفحة الرئيسية (home.js)
  designer/             المصمم (designer.js) + المعاينة 3D (designer-3d.js، تتحمّل عند الحاجة)
  ai/                   المساعد (البوت)
  admin/                لوحة التحكم (modules)
styles/                 base/ components/ pages/ home/
assets/                 الصور والنماذج 3D (أسماء صغيرة بدون مسافات)
functions/              Cloud Functions: placeOrder، أكواد الخصم، الدفع Chargily، aiChat
tools/                  dev-server.js، set-admin-claim.js، build-catalog.js
docs/                   DEPLOY.md (خطوات النشر بالترتيب)، قالب EmailJS، شعارات أصلية
firestore.rules storage.rules firebase.json
```

`tools/`، `docs/`، `functions/`، ملفات `.md` و`.rules` وملفات `.glb` ما تنرفع للاستضافة.

## تعديل المحتوى

- المنتجات والأسعار: `scripts/data/products.json` (والسيرفر: `functions/catalog.js`، لازم يتطابقوا).
- نصوص الواجهة: `scripts/data/translations.json`، أو خصائص `data-ar` / `data-en` / `data-fr` على العنصر.
- أسعار الصرف: `scripts/settings/a3m-settings.js` (مكان واحد بس).

## النشر

اقرأ [docs/DEPLOY.md](docs/DEPLOY.md) قبل أي نشر: ترتيب الخطوات مهم
(صلاحية الأدمن قبل القواعد، وإلا تنقفل لوحة التحكم عليك).

```bash
firebase deploy --only hosting
firebase deploy --only firestore:rules,storage
firebase deploy --only functions
```

## الأمان باختصار

- `service-account.json` مفتاح سري كامل الصلاحيات: لا ترسله لأحد ولا تحطه في zip. مكانه خارج مجلد المشروع: `C:\Users\<you>\a3m-keys\`. ارفع المشروع لـ GitHub بـ git، لا بالسحب والإفلات في الموقع (الموقع يتجاهل `.gitignore`).
- مفتاح Firebase للويب ومفتاح EmailJS عامّين بطبيعتهم؛ قيّدهم بالدومين من لوحاتهم.
- لا تحط مفتاح Anthropic في الكود أبداً: البوت في الموقع الحقيقي يمر من دالة `aiChat` على السيرفر.
