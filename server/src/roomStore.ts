import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import * as Y from "yjs";
import type { Limiter } from "./execution/limiter.ts";
import type { SandboxRunner } from "./execution/types.ts";
import type { People } from "./people.ts";
import { Room } from "./room.ts";

// 20 random hex digits, then 20 of signature when the server has an access code.
const ROOM_ID = /^[0-9a-f]{20}(?:[0-9a-f]{20})?$/;
const EMPTY_ROOM = Y.encodeStateAsUpdate(new Y.Doc());
const SAVE_DELAY_MS = 1500;
const EVICT_AFTER_MS = 60_000;

interface Entry {
  room: Room;
  dirty: boolean;
  saving: Promise<void>;
  saveTimer: NodeJS.Timeout | null;
  evictTimer: NodeJS.Timeout | null;
}

/** Owns every live room and its file on disk: one Yjs snapshot per room, in `dir`. */
export class RoomStore {
  private readonly dir: string;
  private readonly deps: { runner: SandboxRunner; limiter: Limiter; people: People };
  private readonly entries = new Map<string, Entry>();
  private readonly loading = new Map<string, Promise<Room | null>>();
  private readonly signingKey: Buffer | null;

  /**
   * With an access code, room ids are signed by a key derived from it. A server
   * that lost its disk can then still tell which rooms were really created, and
   * reopens them empty for returning browsers to refill from their own copies.
   */
  constructor(dir: string, deps: { runner: SandboxRunner; limiter: Limiter; people: People }, roomCode: string | null) {
    this.dir = dir;
    this.deps = deps;
    deps.people.onBlocksChanged = () => {
      for (const { room } of this.entries.values()) room.applyBlocks();
    };
    this.signingKey = roomCode === null ? null : scryptSync(roomCode, "oops room ids", 32);
  }

  /** The id is the only credential for a room, so it is 80 random bits. */
  async create(): Promise<string> {
    const random = randomBytes(10).toString("hex");
    const id = random + (this.signature(random) ?? "");
    const entry = this.open(id, null);
    entry.dirty = true;
    await this.save(entry);
    this.scheduleEviction(entry);
    return id;
  }

  /** Loads the room if needed. Null when there is no such room. */
  async get(id: string): Promise<Room | null> {
    if (!ROOM_ID.test(id)) return null;
    const live = this.entries.get(id);
    if (live) return live.room;
    let pending = this.loading.get(id);
    if (!pending) {
      pending = this.load(id).finally(() => this.loading.delete(id));
      this.loading.set(id, pending);
    }
    return pending;
  }

  pingAll() {
    for (const { room } of this.entries.values()) room.ping();
  }

  async close() {
    const entries = [...this.entries.values()];
    await Promise.all(entries.map((entry) => this.save(entry)));
    for (const entry of entries) {
      if (entry.evictTimer) clearTimeout(entry.evictTimer);
      entry.room.destroy();
    }
    this.entries.clear();
  }

  private fileFor(id: string) {
    return path.join(this.dir, `${id}.yjs`);
  }

  private signature(random: string): string | null {
    return this.signingKey && createHmac("sha256", this.signingKey).update(random).digest("hex").slice(0, 20);
  }

  private isGenuine(id: string): boolean {
    const expected = this.signature(id.slice(0, 20));
    return expected !== null && id.length === 40 && timingSafeEqual(Buffer.from(id.slice(20)), Buffer.from(expected));
  }

  private async load(id: string): Promise<Room | null> {
    let saved: Uint8Array;
    try {
      saved = await readFile(this.fileFor(id));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      if (!this.isGenuine(id)) return null;
      saved = EMPTY_ROOM;
    }
    const entry = this.open(id, saved);
    this.scheduleEviction(entry);
    return entry.room;
  }

  private open(id: string, saved: Uint8Array | null): Entry {
    const room = new Room(id, saved, {
      ...this.deps,
      hooks: {
        onChange: () => {
          entry.dirty = true;
          entry.saveTimer ??= setTimeout(() => void this.save(entry), SAVE_DELAY_MS);
        },
        onEmpty: () => this.scheduleEviction(entry),
      },
    });
    const entry: Entry = { room, dirty: false, saving: Promise.resolve(), saveTimer: null, evictTimer: null };
    this.entries.set(id, entry);
    return entry;
  }

  private save(entry: Entry): Promise<void> {
    if (entry.saveTimer) clearTimeout(entry.saveTimer);
    entry.saveTimer = null;
    // Chained, so two saves never write the same temp file at once.
    entry.saving = entry.saving.then(async () => {
      if (!entry.dirty) return;
      entry.dirty = false;
      const state = Y.encodeStateAsUpdate(entry.room.doc);
      entry.room.noteEncodedSize(state.length);
      const target = this.fileFor(entry.room.id);
      try {
        await mkdir(this.dir, { recursive: true });
        // Write then rename: a crash leaves the previous snapshot intact.
        await writeFile(`${target}.tmp`, state);
        await rename(`${target}.tmp`, target);
      } catch (err) {
        entry.dirty = true;
        console.error(`Could not save room ${entry.room.id.slice(0, 6)}…:`, err);
      }
    });
    return entry.saving;
  }

  /** Empty rooms leave memory after a while; their snapshot stays on disk. */
  private scheduleEviction(entry: Entry) {
    if (entry.evictTimer) clearTimeout(entry.evictTimer);
    entry.evictTimer = setTimeout(async () => {
      if (!entry.room.idle) return;
      await this.save(entry);
      // Someone may have joined during the save, or the save may have failed.
      if (!entry.room.idle) return;
      if (entry.dirty) return this.scheduleEviction(entry);
      this.entries.delete(entry.room.id);
      entry.room.destroy();
    }, EVICT_AFTER_MS);
    entry.evictTimer.unref();
  }
}
