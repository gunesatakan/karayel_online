import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { localRoomAliases, localRoomDefine } from "./local-room-aliases.mjs";

/**
 * Derlemenin surumu (`__APP_VERSION__`): paket surumu + commit ozeti.
 * Telemetri hatayi ve performansi hangi derlemenin urettigini bununla ayiriyor.
 * Git yoksa (ornegin arsivden derleme) yalnizca paket surumu.
 */
function resolveAppVersion() {
  let version = "0.0.0";
  try {
    version = (JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version?: string }).version ?? version;
  } catch {
    // Paket okunamadi: varsayilan surum.
  }
  let hash = (process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? "").slice(0, 7);
  if (!hash) {
    try {
      hash = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    } catch {
      hash = "";
    }
  }
  return hash ? `${version}+${hash}` : version;
}

/**
 * Yerel kipin girisi: `index.html` `boot.ts` yerine `local/boot-local.ts`i
 * yukluyor ve Google yazi tipi baglantilari kalkiyor (yazi tipleri paketten,
 * telefon internetsiz calisiyor). Vite'in kendi HTML islemesinden once.
 */
function localEntryHtml(): Plugin {
  return {
    name: "karayel-local-entry",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        const next = html
          .replace('src="/src/boot.ts"', 'src="/src/local/boot-local.ts"')
          .replace(/\s*<link rel="preconnect" href="https:\/\/fonts\.(googleapis|gstatic)\.com"[^>]*>/g, "")
          .replace(/\s*<link\s+rel="stylesheet"\s+href="https:\/\/fonts\.googleapis\.com[^>]*>/g, "");
        if (!next.includes("/src/local/boot-local.ts") || next.includes("fonts.googleapis.com")) {
          throw new Error("index.html yerel kipe cevrilemedi");
        }
        return next;
      }
    }
  };
}

export default defineConfig(({ mode }) => {
  // Yerel kip (`vite build --mode offline`): telefon paketi (APK). Oyun mantigi
  // cihazda bir worker'da; worker sunucunun `MatchRoom`unu ice aktariyor ve
  // sunucu paketleri taklitlere yonleniyor (`local-room-aliases.mjs`).
  // "local" Vite'ta kip adi olamiyor (`.env.local` ile cakisiyor).
  const local = mode === "offline";
  return {
    // Goreli taban: paket hem alan adinin kokunden (Vercel) hem de bir alt
    // yoldan (itch.io `html.itch.zone/html/<id>/`) ayni dosyalarla calissin.
    // `public/` dosyalarini kodda `assetUrl()` ile istiyoruz.
    base: "./",
    define: {
      __APP_VERSION__: JSON.stringify(resolveAppVersion()),
      ...(local ? localRoomDefine : {})
    },
    // three.js npm'den degil kopyadan (vendor/three/README.md): kilit dosyasi degismesin.
    resolve: {
      alias: [
        { find: /^three$/, replacement: fileURLToPath(new URL("./vendor/three/build/three.module.js", import.meta.url)) },
        { find: /^three\/addons\//, replacement: fileURLToPath(new URL("./vendor/three/examples/jsm/", import.meta.url)) },
        ...(local ? localRoomAliases : [])
      ]
    },
    worker: {
      format: "es" as const
    },
    plugins: local ? [localEntryHtml()] : [],
    ...(local ? { build: { outDir: "dist-offline" } } : {}),
    server: {
      port: 5173
    }
  };
});
