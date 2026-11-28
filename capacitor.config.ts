/**
 * Capacitor Native Android Wrapper Configuration for HISABBOOK AI.
 *
 * Allows packaging the compiled Vite bundle (`dist/`) into a standalone
 * Android Studio project for generating signed personal `.apk` and
 * Google Play Store `.aab` bundles.
 *
 * Usage on a machine with Node.js + Android Studio:
 *   npm install @capacitor/core @capacitor/cli @capacitor/android
 *   npm run build
 *   npx cap add android
 *   npx cap sync android
 *   npx cap open android
 */
const config = {
  appId: 'com.hisabbook.ai',
  appName: 'HISABBOOK AI',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    // For AI Voice, Bill OCR, and AI Assistant inside a standalone APK,
    // point `url` to your deployed HTTPS HISABBOOK AI server (or configure API base URL).
    // url: 'https://your-deployed-hisabbook-domain.com',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#0F766E',
      showSpinner: false,
    },
  },
};

export default config;
