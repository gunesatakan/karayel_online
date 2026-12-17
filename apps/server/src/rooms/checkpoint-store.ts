import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { readdir, stat, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { deserialize, serialize } from "node:v8";

const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
const FORMAT = 1;

// Only server-created data goes through v8. The browser holds the random owner
// secret, never a writable copy of the player's inventory or match state.
export class CheckpointStore {
  constructor(private readonly directory = resolve(process.env.CHECKPOINT_DIR
    || (existsSync("/data") ? "/data/checkpoints" : "data/checkpoints"))) {}

  private path(owner: Buffer) {
    return join(this.directory, owner.toString("hex") + ".save");
  }

  save(owner: Buffer, state: unknown) {
    const file = this.path(owner);
    const data = serialize({ format: FORMAT, state });
    mkdirSync(this.directory, { recursive: true, mode: 0o700 });
    // Publish only a complete checkpoint, even if the process is interrupted.
    writeFileSync(file + ".tmp", data, { mode: 0o600 });
    renameSync(file + ".tmp", file);
  }

  load(owner: Buffer): unknown {
    const file = this.path(owner);
    if (!existsSync(file) || Date.now() - statSync(file).mtimeMs > MAX_AGE) return;
    const record = deserialize(readFileSync(file));
    if (record.format === FORMAT) return record.state;
  }

  remove(owner: Buffer) {
    rmSync(this.path(owner), { force: true });
  }

  async prune() {
    if (!existsSync(this.directory)) return;
    for (const name of await readdir(this.directory)) {
      if (!/^[a-f0-9]{64}\.save(\.tmp)?$/.test(name)) continue;
      const file = join(this.directory, name);
      try {
        if (Date.now() - (await stat(file)).mtimeMs > MAX_AGE) await unlink(file);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
  }
}
