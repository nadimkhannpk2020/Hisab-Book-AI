# HISABBOOK AI — Android APK (Personal Use) & Google Play Store (AAB) Build Guide

HISABBOOK AI is fully configured as an installable Progressive Web App (PWA) with:
- Complete Web App Manifest (`id`, `short_name: "HisabBook"`, `display: "standalone"`, shortcuts, 192×192, 512×512, and padded maskable 512×512 PNG icons).
- Offline-first Workbox service worker + IndexedDB v3 storage.
- Live Play Store Privacy Policy at `/privacy`.
- Trusted Web Activity (TWA) Digital Asset Links at `/.well-known/assetlinks.json`.
- Ready-to-use `android/twa-manifest.json` and `capacitor.config.ts` (`appId: com.hisabbook.ai`).

---

## Option 1: Instant Personal Android Install (No Build Needed — 10 Seconds)

1. Deploy/publish HISABBOOK AI to your HTTPS URL (e.g., Cloud Run / Shared App URL).
2. Open the URL in **Google Chrome** on your Android phone.
3. Tap **Install App** inside the app header (or Chrome Menu `⋮` → **Install app**).
4. HISABBOOK AI installs to your Android home screen, opens fullscreen without a browser bar, and works offline.

---

## Option 2: Generate Signed `.apk` (Personal Use) & `.aab` (Play Store) via PWABuilder (Easiest — 2 Minutes)

This uses Google's official **Trusted Web Activity (TWA)** technology, which keeps your live AI Voice, Bill OCR, and AI Assistant backend working automatically:

1. Deploy/publish HISABBOOK AI to a public HTTPS domain (e.g. `https://your-hisabbook-domain.com`).
2. Open **[https://www.pwabuilder.com](https://www.pwabuilder.com)** and paste your live HTTPS URL.
3. Click **Package for Stores** → **Android** → **Generate Package**:
   - **Package ID**: `com.hisabbook.ai`
   - **App Name**: `HISABBOOK AI`
   - **Signing Key**: Choose *Create New* (save the generated `.keystore` file and passwords safely!).
4. Download the generated ZIP — it contains:
   - **`app-release-signed.apk`** → Copy to your Android phone and install directly for **personal use**.
   - **`app-release-bundle.aab`** → Upload directly to **Google Play Console** for **Play Store release**.
   - **`assetlinks.json`** → Replace the SHA-256 fingerprint in `public/.well-known/assetlinks.json` (and after Play Store App Signing, add the Play Console App Signing SHA-256 fingerprint too) and redeploy so the Chrome URL bar disappears completely!

---

## Option 3: Build APK / AAB Locally via Bubblewrap CLI

Requires Node.js 18+ (Bubblewrap downloads JDK & Android CLI tools automatically):

```bash
npm install -g @bubblewrap/cli
mkdir hisabbook-android && cd hisabbook-android
bubblewrap init --manifest="https://YOUR-DEPLOYED-HTTPS-DOMAIN/manifest.webmanifest"
bubblewrap build
```

Outputs:
- `app-release-signed.apk` (Personal Android installation)
- `app-release-bundle.aab` (Google Play Store upload)

---

## Option 4: Native Android Studio Project via Capacitor

If you want a standalone Android Studio project using `capacitor.config.ts`:

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

Inside Android Studio:
- **Personal APK**: `Build → Build Bundle(s) / APK(s) → Build APK(s)`
- **Play Store AAB**: `Build → Generate Signed Bundle / APK → Android App Bundle (.aab)`
- Note: In `android/app/src/main/AndroidManifest.xml`, ensure `CAMERA`, `RECORD_AUDIO`, and `INTERNET` permissions are declared, and point `capacitor.config.ts` `server.url` to your deployed HTTPS backend for live AI Voice & Bill OCR.

---

## Google Play Store Submission Checklist

- [ ] **Package ID**: `com.hisabbook.ai` (unique on Google Play)
- [ ] **App Bundle**: Upload signed `.aab` (Google Play requires `.aab` for new apps)
- [ ] **Privacy Policy URL**: `https://YOUR-DEPLOYED-HTTPS-DOMAIN/privacy`
- [ ] **Digital Asset Links**: Copy SHA-256 from Play Console → *Setup → App Signing* into `public/.well-known/assetlinks.json` and redeploy
- [ ] **App Icon (512×512 PNG)**: Already generated at `public/pwa-512x512.png`
- [ ] **Data Safety Form**: Declare optional Camera (Bill Scan) & Microphone (Voice Entry) user-initiated processing, local device storage, and no data sold to third parties.
