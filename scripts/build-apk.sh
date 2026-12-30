#!/usr/bin/env bash
# Build a signed Trusted Web Activity (TWA) APK for Kanz Al-Yemen using Bubblewrap.
# Usage:
#   ./scripts/build-apk.sh [LIVE_HTTPS_URL]
# Example:
#   ./scripts/build-apk.sh https://your-production-domain.com
#
# Requirements: Java 17+, Android SDK (platforms;android-34 + build-tools;34.0.0), Node 18+.
# For production signing, set:
#   ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD
#   and place a keystore or let the script generate a local one under .twa-build/

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v java >/dev/null 2>&1; then
  echo "ERROR: Java is required (recommend Temurin 17)."
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js is required."
  exit 1
fi

if [ -z "${ANDROID_HOME:-}" ] && [ -z "${ANDROID_SDK_ROOT:-}" ]; then
  echo "ERROR: ANDROID_HOME or ANDROID_SDK_ROOT is not set."
  echo "Prefer running via GitHub Actions (.github/workflows/build-android-apk.yml)"
  echo "or install Android SDK Build-Tools 34+ and Platform 34."
  exit 1
fi

LIVE_URL="${1:-https://ais-pre-mwuo763yag756raxdwqw72-1012547033472.europe-west2.run.app}"
LIVE_URL="${LIVE_URL%/}"
BUILD_DIR="$ROOT_DIR/.twa-build"
KEYSTORE_PATH="$BUILD_DIR/kanz-release.keystore"
KEY_ALIAS="${ANDROID_KEY_ALIAS:-kanz-key}"
KEYSTORE_PASS="${ANDROID_KEYSTORE_PASSWORD:-kanz-local-build}"
KEY_PASS="${ANDROID_KEY_PASSWORD:-$KEYSTORE_PASS}"

mkdir -p "$BUILD_DIR" public
cp "$ROOT_DIR/twa-manifest.json" "$BUILD_DIR/twa-manifest.json"

if [ ! -f "$KEYSTORE_PATH" ]; then
  echo "Generating local release keystore (for development only)..."
  keytool -genkeypair -v \
    -keystore "$KEYSTORE_PATH" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA -keysize 2048 -validity 3650 \
    -storepass "$KEYSTORE_PASS" \
    -keypass "$KEY_PASS" \
    -dname "CN=Kanz Al-Yemen, OU=Mobile, O=KanzAlYemen, L=Sanaa, C=YE"
fi

# Inject live host + signing key into the TWA manifest
node -e '
  const fs = require("fs");
  const path = process.argv[1];
  const liveUrl = process.argv[2];
  const keystore = process.argv[3];
  const alias = process.argv[4];
  const m = JSON.parse(fs.readFileSync(path, "utf8"));
  const u = new URL(liveUrl);
  m.host = u.host;
  m.iconUrl = liveUrl + "/pwa-512x512.png";
  m.maskableIconUrl = liveUrl + "/pwa-maskable-512x512.png";
  m.webManifestUrl = liveUrl + "/manifest.webmanifest";
  m.signingKey = { path: keystore, alias };
  // Bump version code automatically if not set higher
  if (!m.appVersionCode || m.appVersionCode < 2) m.appVersionCode = 2;
  if (!m.appVersionName) m.appVersionName = "1.1.0";
  fs.writeFileSync(path, JSON.stringify(m, null, 2));
  console.log("TWA manifest prepared for host:", m.host);
' "$BUILD_DIR/twa-manifest.json" "$LIVE_URL" "$KEYSTORE_PATH" "$KEY_ALIAS"

cd "$BUILD_DIR"
echo "Running Bubblewrap update..."
npx --yes @bubblewrap/cli update --skipPwaValidation

echo "Building signed APK..."
BUBBLEWRAP_KEYSTORE_PASSWORD="$KEYSTORE_PASS" \
BUBBLEWRAP_KEY_PASSWORD="$KEY_PASS" \
  npx --yes @bubblewrap/cli build

APK_SRC="$BUILD_DIR/app-release-signed.apk"
if [ ! -f "$APK_SRC" ]; then
  # Some Bubblewrap versions name it differently
  APK_SRC=$(find "$BUILD_DIR" -name "*.apk" | head -1)
fi

if [ -z "$APK_SRC" ] || [ ! -f "$APK_SRC" ]; then
  echo "ERROR: Signed APK not found after Bubblewrap build."
  exit 1
fi

cp "$APK_SRC" "$ROOT_DIR/public/kanz-al-yemen.apk"
echo ""
echo "SUCCESS: Signed APK ready at public/kanz-al-yemen.apk"
echo "Serve it via GET /api/app/download.apk after deploying the web app."
echo ""
echo "To update Digital Asset Links (assetlinks.json), run:"
echo "  keytool -list -v -keystore $KEYSTORE_PATH -alias $KEY_ALIAS -storepass $KEYSTORE_PASS | grep SHA256"
echo "Then put the fingerprint into public/.well-known/assetlinks.json"
