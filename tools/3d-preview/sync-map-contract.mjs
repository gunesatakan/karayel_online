import { readFileSync, writeFileSync } from "node:fs";
import {
  ARENA_SCALES,
  createOpenArenaMap,
  getMapGridSize,
  getMapOrigin,
  getMapWorldBounds,
} from "../../packages/shared/src/map.ts";

// Arena sizes come from the shared table the server builds arenas from
// (`ARENA_SCALES`, used by MatchRoom.configureArenaForScale).
const presets = Object.entries(ARENA_SCALES).map(([scale, size]) => {
  const map = createOpenArenaMap(size.cols, size.rows);
  return {
    scale: Number(scale),
    cols: map.cols,
    rows: map.rows,
    cellSize: getMapGridSize(map),
    origin: getMapOrigin(map),
    bounds: getMapWorldBounds(map),
  };
});
if (presets.length === 0) throw new Error("No arena sizes in ARENA_SCALES.");
const result =
  JSON.stringify(
    { source: "shared/map.ts ARENA_SCALES (MatchRoom.configureArenaForScale)", presets },
    null,
    2,
  ) + "\n";
const target = new URL("src/game-map.json", import.meta.url);
if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8").replaceAll("\r\n", "\n") !== result)
    throw new Error(
      "Map contract changed. Run npm run sync:map and review the differences.",
    );
  console.log("Preview map dimensions match the game sources.");
} else {
  writeFileSync(target, result);
  console.log("Updated the preview-only map contract.");
}
