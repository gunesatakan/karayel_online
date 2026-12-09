/**
 * Telefon paketi (Android APK): internetsiz, tek kisilik oyun.
 *
 *   npm run build:apk
 *
 * Adimlar: paylasilan paket, yerel web derlemesi (`vite build --mode offline`
 * -> apps/web/dist-offline), `cap sync android`, Gradle `assembleDebug`.
 * Cikti `dist/apk/nexhold-debug.apk`. Ayrinti: docs/android-apk.md.
 *
 * Gereken: Android Studio (JDK'si ve Android SDK). `JAVA_HOME` yoksa Android
 * Studio'nun JDK'si kullaniliyor.
 *
 * HTTPS inceleyen antivirus/vekil (ornegin Norton): Windows ve Node onun kok
 * sertifikasina guveniyor, Java'nin kendi deposu guvenmiyor ve Gradle indirme
 * yapamiyor. `NODE_EXTRA_CA_CERTS` bir sertifika dosyasini gosteriyorsa
 * JDK deposunun bir kopyasina yalnizca o sertifika ekleniyor ve Gradle o
 * kopyayla calisiyor. JDK'nin kendisine ve sistem ayarlarina dokunulmuyor.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const web = join(root, "apps/web");
const android = join(web, "android");
const windows = process.platform === "win32";

function run(command, args, options = {}) {
  console.log(`\n> ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, { stdio: "inherit", shell: windows, ...options });
  if (result.status !== 0) {
    console.error(`\nAdim basarisiz: ${command} ${args.join(" ")}`);
    process.exit(result.status ?? 1);
  }
}

function findJavaHome() {
  if (process.env.JAVA_HOME && existsSync(process.env.JAVA_HOME)) return process.env.JAVA_HOME;
  const candidates = windows
    ? ["C:\\Program Files\\Android\\Android Studio\\jbr"]
    : ["/Applications/Android Studio.app/Contents/jbr/Contents/Home", "/opt/android-studio/jbr"];
  return candidates.find((path) => existsSync(path));
}

/** HTTPS inceleyen yazilimin kok sertifikasini iceren gecici JDK guven deposu. */
function prepareTrustStore(javaHome) {
  const pem = process.env.NODE_EXTRA_CA_CERTS;
  if (!pem || !existsSync(pem)) return undefined;
  const cacerts = join(javaHome, "lib", "security", "cacerts");
  if (!existsSync(cacerts)) return undefined;
  const dir = join(root, "node_modules", ".cache", "karayel-apk");
  mkdirSync(dir, { recursive: true });
  const store = join(dir, "truststore.p12");
  copyFileSync(cacerts, store);
  const keytool = join(javaHome, "bin", windows ? "keytool.exe" : "keytool");
  const result = spawnSync(keytool, ["-importcert", "-noprompt", "-alias", "extra-ca", "-file", pem, "-keystore", store, "-storepass", "changeit"], { stdio: "pipe" });
  if (result.status !== 0) {
    console.warn("Ek sertifika eklenemedi; Gradle varsayilan JDK deposuyla calisacak.");
    return undefined;
  }
  console.log(`Gradle icin guven deposu: JDK deposu + ${pem}`);
  return store;
}

const javaHome = findJavaHome();
if (!javaHome) {
  console.error("JDK bulunamadi. Android Studio'yu kurun ya da JAVA_HOME'u ayarlayin.");
  process.exit(1);
}

run("npm", ["run", "build", "--workspace", "@karayel/shared"], { cwd: root });
run("npx", ["vite", "build", "--mode", "offline"], { cwd: web });
run("npx", ["cap", "sync", "android"], { cwd: web });

const store = prepareTrustStore(javaHome);
const gradleEnv = {
  ...process.env,
  JAVA_HOME: javaHome,
  ...(store ? { JAVA_TOOL_OPTIONS: `-Djavax.net.ssl.trustStore=${store} -Djavax.net.ssl.trustStorePassword=changeit` } : {})
};
// Tam yol: Windows'ta gecerli klasor komut aramasi kapali olabiliyor
// (`NoDefaultCurrentDirectoryInExePath`); yol bosluk ve Turkce harf iceriyor.
const gradlew = windows ? `"${join(android, "gradlew.bat")}"` : join(android, "gradlew");
run(gradlew, ["assembleDebug", "--console=plain"], { cwd: android, env: gradleEnv });

const built = join(android, "app", "build", "outputs", "apk", "debug", "app-debug.apk");
const outDir = join(root, "dist", "apk");
mkdirSync(outDir, { recursive: true });
const out = join(outDir, "nexhold-debug.apk");
copyFileSync(built, out);
console.log(`\nAPK: ${relative(root, out).split("\\").join("/")} (${(statSync(out).size / 1024 / 1024).toFixed(1)} MB)`);
