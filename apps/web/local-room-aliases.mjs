/**
 * Yerel kipin (APK) paketleme takma adlari: Vite (`vite.config.ts`, `--mode
 * offline`) ve testler ayni haritayi kullaniyor.
 *
 * Worker sunucunun `MatchRoom.ts`ini dogrudan ice aktariyor. Onun ihtiyac
 * duydugu sunucu paketleri burada taklitlere yonleniyor; boylece paket
 * tarayicida (Android WebView) calisiyor:
 * - `colyseus` (sunucu paketi) -> `src/local/shims/colyseus.ts`
 * - `node:crypto`, `node:perf_hooks`, `node:net` -> `src/local/shims/*`
 * `colyseus.js` (istemci paketi) etkilenmiyor: eslesme tam ad uzerinden.
 */
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

export const localRoomAliases = [
  { find: "@karayel/local-match-room", replacement: here("../server/src/rooms/MatchRoom.ts") },
  { find: /^colyseus$/, replacement: here("./src/local/shims/colyseus.ts") },
  { find: /^node:crypto$/, replacement: here("./src/local/shims/node-crypto.ts") },
  { find: /^node:perf_hooks$/, replacement: here("./src/local/shims/node-perf-hooks.ts") },
  { find: /^node:net$/, replacement: here("./src/local/shims/node-net.ts") }
];

/** Odanin okudugu ortam degiskenleri; tarayicida `process` yok. */
export const localRoomDefine = {
  "process.env.SNAPSHOT_SIZE_METRICS": JSON.stringify(""),
  "process.env.MAX_CONCURRENT_ROOMS": JSON.stringify("")
};

/** esbuild'in `alias` secenegi duz ad bekliyor (testler esbuild ile paketliyor). */
export const localRoomEsbuildAliases = {
  "@karayel/local-match-room": here("../server/src/rooms/MatchRoom.ts"),
  colyseus: here("./src/local/shims/colyseus.ts"),
  "node:crypto": here("./src/local/shims/node-crypto.ts"),
  "node:perf_hooks": here("./src/local/shims/node-perf-hooks.ts"),
  "node:net": here("./src/local/shims/node-net.ts")
};
