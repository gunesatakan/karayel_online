import cors from "cors";
import express from "express";
import { createServer } from "node:http";
import { Server } from "colyseus";
import { CheckpointStore } from "./rooms/checkpoint-store.js";
import { MatchRoom } from "./rooms/MatchRoom.js";
import { installTelemetry } from "./telemetry.js";
import { installDebugRecorder } from "./debug/index.js";

const port = Number(process.env.PORT ?? 2567);
const app = express();

// Telemetri kendi kaynak listesini uyguluyor: genel cors()'tan once.
installTelemetry(app);
// Mac kaydedicisi ve yonetici paneli (/admin); DEBUG_RECORDER=off kapatir.
installDebugRecorder(app);
app.use(cors());
app.get("/health", (_request, response) => {
  response.json({
    ok: true,
    service: "karayel-server",
    version: "tower-defense-core",
    features: ["tower-defense-path", "tower-placement", "tower-upgrades", "latency-ping"]
  });
});

app.get("/rooms", (_request, response) => {
  response.json({
    rooms: MatchRoom.listPublicRooms()
  });
});

const httpServer = createServer(app);
const gameServer = new Server({
  server: httpServer
});

const checkpoints = MatchRoom.checkpoints = new CheckpointStore();
const pruneCheckpoints = () => checkpoints.prune().catch((error) => console.warn("Checkpoint cleanup failed", error));
void pruneCheckpoints();
setInterval(pruneCheckpoints, 24 * 60 * 60 * 1000).unref();
gameServer.define("match", MatchRoom);

httpServer.listen(port, () => {
  console.log(`Karayel game server listening on :${port}`);
});
