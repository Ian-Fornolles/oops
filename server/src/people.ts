import { readFileSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { BlockedAccount, Visitor } from "../../shared/protocol.ts";

/** Promised in client/public/privacy.html; change both together. */
export const KEEP_VISITS_MS = 7 * 24 * 60 * 60 * 1000;
const SAME_VISIT_MS = 60_000; // a dropped connection that comes back is not a new visit
const MAX_PER_ROOM = 500;
const SAVE_DELAY_MS = 500;
const PRUNE_EVERY_MS = 60 * 60 * 1000;

interface Visit {
  name: string;
  enteredAt: number;
  seenAt: number;
}

interface Options {
  file: string;
  /** Blocked by the server's settings, so no button can undo it. */
  alwaysBlocked: string[];
  isAdmin(email: string): boolean;
}

/** Who entered which room in the last week, and which accounts are blocked from all of them. */
export class People {
  /** Called when the set of blocked accounts changes. */
  onBlocksChanged = () => {};
  private readonly options: Options;
  private readonly rooms = new Map<string, Map<string, Visit>>();
  private readonly blocked = new Set<string>();
  private readonly alwaysBlocked: Set<string>;
  private readonly pruner: NodeJS.Timeout;
  private saveTimer: NodeJS.Timeout | null = null;
  private saving: Promise<void> = Promise.resolve();

  constructor(options: Options) {
    this.options = options;
    this.alwaysBlocked = new Set(options.alwaysBlocked.map((email) => email.toLowerCase()).filter((email) => !options.isAdmin(email)));
    this.load();
    this.prune();
    this.pruner = setInterval(() => this.prune(), PRUNE_EVERY_MS);
    this.pruner.unref();
  }

  /** Notes that someone is in a room. `isArriving` when they were not a moment ago. */
  see(roomId: string, email: string, name: string | null, isArriving: boolean) {
    const now = Date.now();
    let room = this.rooms.get(roomId);
    if (!room) this.rooms.set(roomId, (room = new Map()));
    const known = room.get(email);
    const isNewVisit = !known || (isArriving && now - known.seenAt > SAME_VISIT_MS);
    room.set(email, { name: name ?? known?.name ?? "", enteredAt: isNewVisit ? now : known.enteredAt, seenAt: now });
    if (room.size > MAX_PER_ROOM) room.delete([...room].reduce((oldest, entry) => (entry[1].seenAt < oldest[1].seenAt ? entry : oldest))[0]);
    this.saveSoon();
  }

  visitors(roomId: string, here: ReadonlySet<string>): Visitor[] {
    const oldest = Date.now() - KEEP_VISITS_MS;
    return [...(this.rooms.get(roomId) ?? [])]
      .filter(([email, visit]) => here.has(email) || visit.seenAt > oldest)
      .map(([email, { name, enteredAt, seenAt }]) => ({
        email, name, enteredAt, leftAt: here.has(email) ? null : seenAt, isAdmin: this.options.isAdmin(email),
      }));
  }

  isBlocked(email: string): boolean {
    // Admins always get in, or two of them could lock each other out.
    return !this.options.isAdmin(email) && (this.blocked.has(email) || this.alwaysBlocked.has(email));
  }

  blockedAccounts(): BlockedAccount[] {
    return [...new Set([...this.alwaysBlocked, ...this.blocked])]
      .filter((email) => this.isBlocked(email))
      .sort()
      .map((email) => ({ email, isPermanent: this.alwaysBlocked.has(email) }));
  }

  /** Returns why it could not be done, or null. */
  setBlocked(email: unknown, block: boolean): string | null {
    if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email)) return "That is not an email address.";
    const address = email.toLowerCase();
    if (block && this.options.isAdmin(address)) return "Admins cannot be blocked.";
    if (!block && this.alwaysBlocked.has(address)) return "That account is blocked in the server's settings (BLOCKED_EMAILS).";
    if (block) this.blocked.add(address);
    else this.blocked.delete(address);
    this.save();
    this.onBlocksChanged();
    return null;
  }

  async close() {
    clearInterval(this.pruner);
    await this.save();
  }

  /** Forgets visits older than a week, on disk too. */
  private prune() {
    const oldest = Date.now() - KEEP_VISITS_MS;
    let changed = false;
    for (const [id, room] of this.rooms) {
      for (const [email, visit] of room) if (visit.seenAt <= oldest) changed = room.delete(email);
      if (!room.size) this.rooms.delete(id);
    }
    if (changed) void this.save();
  }

  private load() {
    try {
      const saved = JSON.parse(readFileSync(this.options.file, "utf8")) as { rooms: Record<string, Record<string, Visit>>; blocked: string[] };
      for (const email of saved.blocked) this.blocked.add(email);
      for (const [id, room] of Object.entries(saved.rooms)) this.rooms.set(id, new Map(Object.entries(room)));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") console.error("Could not read the visitor list and blocks:", err);
    }
  }

  private saveSoon() {
    this.saveTimer ??= setTimeout(() => void this.save(), SAVE_DELAY_MS);
  }

  private save(): Promise<void> {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    const { file } = this.options;
    // Chained, so two saves never write the same temp file at once.
    this.saving = this.saving.then(async () => {
      const rooms = Object.fromEntries([...this.rooms].map(([id, room]) => [id, Object.fromEntries(room)]));
      try {
        await mkdir(path.dirname(file), { recursive: true });
        // Emails and room links: readable by the server's own user only.
        await writeFile(`${file}.tmp`, JSON.stringify({ blocked: [...this.blocked], rooms }), { mode: 0o600 });
        await rename(`${file}.tmp`, file);
      } catch (err) {
        console.error("Could not save the visitor list and blocks:", err);
      }
    });
    return this.saving;
  }
}
