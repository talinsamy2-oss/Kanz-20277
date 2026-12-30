# بناء تطبيق أندرويد (APK) — كنز اليمن

التطبيق يُغلَّف كـ **Trusted Web Activity (TWA)** باستخدام Bubblewrap.  
هذا يعطي تطبيقاً أصلياً يفتح الموقع المباشر داخل Chrome Custom Tabs بدون شريط عنوان، مع دعم الإشعارات والموقع.

## الطريقة الموصى بها: GitHub Actions

1. اذهب إلى **Actions** → **Build Kanz Al-Yemen Android APK**.
2. اضغط **Run workflow**.
3. (اختياري) أدخل رابط الموقع الحي `live_url` إن كان مختلفاً عن الافتراضي.
4. بعد انتهاء البناء، حمّل الـ Artifact باسم `kanz-al-yemen-apk`.

### للتوقيع الإنتاجي (موصى به بشدة)

أضف أسرار المستودع التالية:

| Secret | الوصف |
|--------|--------|
| `ANDROID_KEYSTORE_BASE64` | محتوى ملف الـ keystore بعد `base64 -w0 your.keystore` |
| `ANDROID_KEYSTORE_PASSWORD` | كلمة مرور الـ keystore |
| `ANDROID_KEY_ALIAS` | اسم الـ alias |
| `ANDROID_KEY_PASSWORD` | كلمة مرور المفتاح |

بدون هذه الأسرار يُنشأ مفتاح مؤقت للـ CI فقط (غير مناسب للمتجر).

## البناء المحلي

```bash
# يتطلب Java 17 + Android SDK (platform 34 + build-tools 34)
export ANDROID_HOME=/path/to/Android/Sdk
./scripts/build-apk.sh https://your-live-domain.com
```

الناتج: `public/kanz-al-yemen.apk`

## Digital Asset Links (مهم للتحقق)

بعد أول بناء موقّع، استخرج البصمة:

```bash
keytool -list -v -keystore your.keystore -alias your-alias
```

ضع قيمة **SHA256** داخل `public/.well-known/assetlinks.json` بدلاً من `REPLACE_WITH_...`.

ثم تأكد أن الملف يُخدم على:

`https://your-domain/.well-known/assetlinks.json`

## خدمة التحميل من التطبيق

الخادم يقدّم الملف عبر:

`GET /api/app/download.apk`

ضع الملف في `public/kanz-al-yemen.apk` أو اضبط `APK_DOWNLOAD_URL`.

## ملاحظات

- الحزمة: `com.kanzalyemen.app`
- الإصدار الحالي في `twa-manifest.json`: 1.1.0 (versionCode 2)
- التوجيهات والاختصارات (Shortcuts) جاهزة للتتبع والصحة والوظائف.
- الموقع يجب أن يكون HTTPS ويدعم PWA (manifest + service worker) وهذا موجود مسبقاً.

