# إعداد ورفع قاعدة البيانات إلى Cloudflare D1 (`kanz-db`)

تم تجهيز ملفات الإعداد والترحيل لتعمل مباشرة من جهازك:

- `wrangler.jsonc` — ربط قاعدة البيانات `kanz-db` (`ae0ebddd-addc-4391-87b6-91816238e28f`).
- `src/index.ts` — نقطة دخول Cloudflare Worker مع مساري `/api/d1/health` و`/api/d1/status`.
- `scripts/cloudflare-d1/export-d1-sql.mjs` — يحوّل جداول PostgreSQL وبيانات التطبيق الحالية إلى ملفات SQL متوافقة مع D1 داخل المجلد المحمي `data/d1-export/` (مُضاف في `.gitignore` ولا يُرفع إلى Git).
- `scripts/cloudflare-d1/deploy-d1.sh` — ينفّذ التصدير، تسجيل الدخول في Cloudflare، رفع الجداول، ورفع البيانات بالترتيب.

## الخطوات على جهازك (بعد تحميل المشروع أو فتحه في الطرفية)

```bash
# 1. تسجيل الدخول بحساب Cloudflare (يفتح المتصفح تلقائياً)
npx wrangler login

# 2. رفع الجداول والبيانات الحالية إلى kanz-db
bash scripts/cloudflare-d1/deploy-d1.sh

# 3. (اختياري) بناء ونشر الواجهة مع ربط D1
npm run build
npx wrangler deploy
```

> **تنبيه أمني:** لا تقم برفع أو مشاركة ملف `data/d1-export/0002_data.sql` لأنه يحتوي بيانات المستخدمين الحالية.

## ملاحظة معمارية

الخادم الخلفي الحالي (`server.ts` و`server/app.ts`) يعمل بـ Express وPostgreSQL، لذا ستُرفع الجداول والبيانات إلى `kanz-db` بنجاح وتعمل مسارات `/api/d1/health` و`/api/d1/status`، بينما تبقى بقية مسارات `/api/*` بحاجة لإعادة ربطها بـ D1 أو تشغيلها على خادم Node.js / PostgreSQL.
