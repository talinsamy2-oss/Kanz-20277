#!/usr/bin/env bash
set -euo pipefail

DB_NAME="kanz-db"

echo "1) تجهيز ملفات SQLite/D1 من البيانات الحالية..."
node scripts/cloudflare-d1/export-d1-sql.mjs

echo "2) التحقق من تسجيل الدخول إلى Cloudflare..."
if ! npx --yes wrangler whoami >/dev/null 2>&1; then
  npx --yes wrangler login
fi

echo "3) إنشاء الجداول داخل قاعدة البيانات ${DB_NAME}..."
npx --yes wrangler d1 execute "${DB_NAME}" --remote --file=data/d1-export/0001_schema.sql

echo "4) رفع البيانات الحالية إلى ${DB_NAME}..."
npx --yes wrangler d1 execute "${DB_NAME}" --remote --file=data/d1-export/0002_data.sql

echo "5) التحقق من الجداول المرفوعة..."
npx --yes wrangler d1 execute "${DB_NAME}" --remote --command "SELECT count(*) AS tables_count FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%';"

echo "تم رفع المخطط والبيانات إلى Cloudflare D1 (${DB_NAME}) بنجاح."
