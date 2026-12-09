import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Telefon paketi (Android APK): internetsiz, tek kisilik.
 *
 * Web dosyalari yerel derlemeden (`vite build --mode offline` ->
 * `dist-offline`); oyun mantigi cihazda bir worker'da calisiyor
 * (`src/local/`). Derleme: `npm run build:apk` (tools/build-apk.mjs).
 */
const config: CapacitorConfig = {
  appId: "com.gunesatakan.nexhold",
  appName: "Nexhold",
  webDir: "dist-offline",
  android: {
    // Oyunun zemini; WebView acilirken beyaz parlama olmasin.
    backgroundColor: "#000000"
  }
};

export default config;
