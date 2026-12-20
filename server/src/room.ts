import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import type { WebSocket } from "ws";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { filesToRun, isClassName, javaPathError, pathKey } from "../../shared/java.ts";
import {
  CLOSE_BLOCKED, CLOSE_PROTOCOL_ERROR, CLOSE_ROOM_TOO_LARGE, MSG_AWARENESS, MSG_CONTROL, MSG_SYNC,
  type Account, type Backup, type ClientControl, type ConsoleEntry, type OutcomeKind, type Presence, type Problem, type RunStatus,
  type ServerControl,
} from "../../shared/protocol.ts";
import { config } from "./config.ts";
import { parseDiagnostics } from "./execution/diagnostics.ts";
import type { Limiter } from "./execution/limiter.ts";
import type { ExitInfo, RunHandle, SandboxRunner, SourceFile } from "./execution/types.ts";
import type { People } from "./people.ts";

const CONSOLE_HISTORY_CHARS = 400_000;
const MAX_STDIN_CHARS = 64 * 1024;
const MAX_SOCKET_BACKLOG = 8 * 1024 * 1024;
const OUTPUT_FLUSH_MS = 40;
// Sustained frames per second per connection, and the burst allowed on top.
const FRAMES_PER_SECOND = 200;
const FRAME_BURST = 600;

interface Connection {
  ws: WebSocket;
  /** Proven by Google, unlike the display name. Null when the site has no sign-in. */
  account: Account | null;
  /** The one awareness id this connection may speak for. */
  clientId: number | null;
  /** The display name last passed on to the visitor list. */
  listedName: string | null;
  frameBudget: number;
  budgetAt: number;
}

interface RoomHooks {
  onChange(): void;
  onEmpty(): void;
}

/**
 * One shared workspace.
 *
 * Three kinds of state, each with the sync strategy that suits it:
 *  - the Yjs document (file tree and text): a CRDT, merged on every peer
 *  - awareness (names, cursors): ephemeral, last write wins per client
 *  - run status and console: owned by this server and broadcast in order
 */
export class Room {
  readonly id: string;
  readonly doc = new Y.Doc();
  private readonly files: Y.Map<Y.Map<unknown>>;
  private readonly awareness = new awarenessProtocol.Awareness(this.doc);
  private readonly connections = new Set<Connection>();
  private readonly people: People;
  /** Emails of the signed-in people connected now. */
  private present = new Set<string>();
  private readonly runner: SandboxRunner;
  private readonly limiter: Limiter;
  private readonly hooks: RoomHooks;

  private status: RunStatus = { phase: "idle", mainClass: null, backup: null, startedBy: null, outcome: null };
  private console: ConsoleEntry[] = [];
  private consoleChars = 0;
  private problems: Problem[] = [];
  private activeRun: { abort: AbortController; handle: RunHandle | null } | null = null;
  private pendingOutput: ConsoleEntry[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private tooLarge = false;

  constructor(id: string, saved: Uint8Array | null, deps: { runner: SandboxRunner; limiter: Limiter; people: People; hooks: RoomHooks }) {
    this.id = id;
    this.people = deps.people;
    this.runner = deps.runner;
    this.limiter = deps.limiter;
    this.hooks = deps.hooks;
    this.files = this.doc.getMap("files");
    this.awareness.setLocalState(null);

    if (saved) Y.applyUpdate(this.doc, saved);
    else this.seed();

    this.doc.on("update", (update: Uint8Array, origin: unknown) => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MSG_SYNC);
      syncProtocol.writeUpdate(encoder, update);
      this.broadcast(encoding.toUint8Array(encoder), origin);
      this.hooks.onChange();
    });
    this.awareness.on("update", (c: Record<"added" | "updated" | "removed", number[]>, origin: unknown) => {
      const changed = [...c.added, ...c.updated, ...c.removed];
      this.broadcast(this.awarenessFrame(changed), origin);
    });
    this.files.observeDeep((events) => {
      // Plain typing only touches Y.Text; tree changes touch a Y.Map.
      if (events.some((e) => e.target instanceof Y.Map)) queueMicrotask(() => this.resolveNameClashes());
    });
  }

  get clientCount() {
    return this.connections.size;
  }

  get idle() {
    return this.connections.size === 0 && !this.activeRun;
  }

  /** Called after each save, when the encoded size is known anyway. */
  noteEncodedSize(bytes: number) {
    this.tooLarge = bytes > config.rooms.maxDocBytes;
  }

  destroy() {
    this.activeRun?.abort.abort();
    for (const { ws } of this.connections) ws.close(1001);
    this.awareness.destroy();
    this.doc.destroy();
  }

  // ---------------------------------------------------------------- sockets

  connect(ws: WebSocket, account: Account | null = null) {
    const conn: Connection = { ws, account, clientId: null, listedName: null, frameBudget: FRAME_BURST, budgetAt: Date.now() };
    // Flushed before joining, so pending output is not sent twice: once here, once in "hello".
    this.flushOutput();
    this.connections.add(conn);
    ws.on("message", (data: Buffer) => {
      if (!this.connections.has(conn)) return; // removed, but its socket has not finished closing
      if (!this.spendFrame(conn)) return ws.close(CLOSE_PROTOCOL_ERROR, "Too many messages");
      try {
        this.receive(conn, new Uint8Array(data));
      } catch (err) {
        console.warn(`Room ${this.id.slice(0, 6)}…: dropped a client that sent a bad frame: ${(err as Error).message}`);
        ws.close(CLOSE_PROTOCOL_ERROR, "Malformed message");
      }
    });
    ws.on("error", () => ws.terminate());
    ws.on("close", () => this.disconnect(conn));

    const sync = encoding.createEncoder();
    encoding.writeVarUint(sync, MSG_SYNC);
    syncProtocol.writeSyncStep1(sync, this.doc);
    ws.send(encoding.toUint8Array(sync));

    this.sendControl(conn, {
      type: "hello",
      runner: { name: this.runner.name, isolated: this.runner.isolated },
      status: this.status,
      console: this.console,
      problems: this.problems,
    });
    const present = [...this.awareness.getStates().keys()];
    if (present.length) ws.send(this.awarenessFrame(present));
    this.updateVisitors(conn);
  }

  private disconnect(conn: Connection) {
    if (!this.connections.delete(conn)) return;
    if (conn.clientId !== null) awarenessProtocol.removeAwarenessStates(this.awareness, [conn.clientId], null);
    this.updateVisitors();
    if (this.connections.size === 0) this.hooks.onEmpty();
  }

  /** Puts out everyone whose account is now blocked, at once: a socket can take its time to close. */
  applyBlocks() {
    for (const conn of [...this.connections]) {
      if (!conn.account || !this.people.isBlocked(conn.account.email)) continue;
      conn.ws.close(CLOSE_BLOCKED, "Blocked");
      this.disconnect(conn);
    }
    this.sendVisitors();
  }

  /** Call when someone arrives, leaves or changes their display name. */
  private updateVisitors(joined?: Connection) {
    const before = this.present;
    this.present = new Set();
    for (const conn of this.connections) if (conn.account) this.present.add(conn.account.email);
    if (!before.size && !this.present.size) return; // a site without sign-in
    for (const email of before) if (!this.present.has(email)) this.people.see(this.id, email, null, false);
    for (const conn of this.connections) {
      if (!conn.account) continue;
      const { email, name } = conn.account;
      conn.listedName = this.displayName(conn);
      this.people.see(this.id, email, conn.listedName ?? (conn === joined ? name : null), !before.has(email));
    }
    this.sendVisitors();
  }

  /**
   * To admins only. Emails must never go into the document or the awareness,
   * because every browser in the room receives those.
   */
  private sendVisitors() {
    const admins = [...this.connections].filter((conn) => conn.account?.isAdmin);
    if (!admins.length) return;
    const message: ServerControl = {
      type: "visitors", visitors: this.people.visitors(this.id, this.present), blocked: this.people.blockedAccounts(),
    };
    for (const conn of admins) this.sendControl(conn, message);
  }

  private spendFrame(conn: Connection): boolean {
    const now = Date.now();
    conn.frameBudget = Math.min(FRAME_BURST, conn.frameBudget + ((now - conn.budgetAt) / 1000) * FRAMES_PER_SECOND);
    conn.budgetAt = now;
    return --conn.frameBudget >= 0;
  }

  private receive(conn: Connection, frame: Uint8Array) {
    const decoder = decoding.createDecoder(frame);
    switch (decoding.readVarUint(decoder)) {
      case MSG_SYNC: {
        if (this.tooLarge) return conn.ws.close(CLOSE_ROOM_TOO_LARGE, "Workspace is too large");
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MSG_SYNC);
        syncProtocol.readSyncMessage(decoder, encoder, this.doc, conn, (err) => {
          throw err;
        });
        if (encoding.length(encoder) > 1) conn.ws.send(encoding.toUint8Array(encoder));
        return;
      }
      case MSG_AWARENESS: {
        const update = decoding.readVarUint8Array(decoder);
        const clientId = soleAwarenessClient(update);
        if (conn.clientId !== null && conn.clientId !== clientId) throw new Error("awareness id changed");
        if (conn.clientId === null) {
          // A reconnecting tab can arrive before its dead socket is noticed; the new one takes over.
          for (const other of this.connections) if (other.clientId === clientId) other.clientId = null;
          conn.clientId = clientId;
        }
        awarenessProtocol.applyAwarenessUpdate(this.awareness, update, conn);
        // Cursor movements come through here too.
        if (conn.account && this.displayName(conn) !== conn.listedName) this.updateVisitors();
        return;
      }
      case MSG_CONTROL:
        return this.control(conn, JSON.parse(decoding.readVarString(decoder)) as ClientControl);
      default:
        throw new Error("unknown message type");
    }
  }

  private awarenessFrame(clients: number[]): Uint8Array {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MSG_AWARENESS);
    encoding.writeVarUint8Array(encoder, awarenessProtocol.encodeAwarenessUpdate(this.awareness, clients));
    return encoding.toUint8Array(encoder);
  }

  private broadcast(frame: Uint8Array, except?: unknown) {
    for (const conn of this.connections) {
      if (conn === except || conn.ws.readyState !== conn.ws.OPEN) continue;
      // A client that cannot keep up reconnects and resyncs instead of exhausting our memory.
      if (conn.ws.bufferedAmount > MAX_SOCKET_BACKLOG) conn.ws.terminate();
      else conn.ws.send(frame);
    }
  }

  private sendControl(to: Connection | "all", message: ServerControl) {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MSG_CONTROL);
    encoding.writeVarString(encoder, JSON.stringify(message));
    const frame = encoding.toUint8Array(encoder);
    if (to === "all") this.broadcast(frame);
    else to.ws.send(frame);
  }

  ping() {
    this.sendControl("all", { type: "ping" });
  }

  // -------------------------------------------------------------- file tree

  private seed() {
    this.doc.transact(() => {
      const text = new Y.Text();
      text.insert(0, STARTER);
      this.files.set("main", new Y.Map<unknown>([["path", "Main.java"], ["content", text]]));
    });
  }

  /**
   * Two people can create or rename to the same path at the same moment, and
   * the CRDT keeps both. Only the server settles it, so all peers agree: the
   * lowest id keeps the name and the rest get a numeric suffix.
   */
  private resolveNameClashes() {
    const taken = new Set<string>();
    const clashes: [Y.Map<unknown>, string][] = [];
    for (const [, file] of [...this.files.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const path = file instanceof Y.Map ? file.get("path") : null;
      if (typeof path !== "string") continue;
      if (taken.has(pathKey(path))) clashes.push([file, path]);
      else taken.add(pathKey(path));
    }
    if (!clashes.length) return;
    this.doc.transact(() => {
      for (const [file, path] of clashes) {
        const base = path.replace(/\.java$/, "");
        let n = 2;
        while (taken.has(pathKey(`${base}_${n}.java`))) n++;
        taken.add(pathKey(`${base}_${n}.java`));
        file.set("path", `${base}_${n}.java`);
      }
    });
  }

  private liveFiles(): { path: unknown; content: unknown }[] {
    return [...this.files.values()].map((file) => {
      const content = file instanceof Y.Map ? file.get("content") : null;
      return { path: file instanceof Y.Map ? file.get("path") : null, content: content instanceof Y.Text ? content.toString() : null };
    });
  }

  private backup(id: unknown): { name: string; files: { path: unknown; content: unknown }[] } {
    const backup = typeof id === "string" ? (this.doc.getMap("backups").get(id) as Partial<Backup> | undefined) : undefined;
    if (!Array.isArray(backup?.files)) throw new Error("That backup no longer exists.");
    return { name: String(backup.name).slice(0, 80), files: backup.files.map((file) => ({ path: file?.path, content: file?.content })) };
  }

  /** Validated, sorted copy of the given files. Their contents come from clients, so nothing is assumed. */
  private validate(files: { path: unknown; content: unknown }[]): SourceFile[] {
    if (files.length > config.rooms.maxFiles) throw new Error(`A room can run at most ${config.rooms.maxFiles} files.`);
    const result: SourceFile[] = [];
    let bytes = 0;
    for (const { path, content } of files) {
      if (typeof path !== "string" || typeof content !== "string") throw new Error("The workspace contains an invalid file.");
      const problem = javaPathError(path);
      if (problem) throw new Error(`${path}: ${problem}`);
      bytes += Buffer.byteLength(content);
      result.push({ path, content });
    }
    if (bytes > config.rooms.maxSourceBytes) throw new Error("The project is too large to run.");
    if (!result.length) throw new Error("There are no files to compile.");
    return result.sort((a, b) => (a.path < b.path ? -1 : 1));
  }

  // ------------------------------------------------------- runs and console

  private control(conn: Connection, message: ClientControl) {
    switch (message.type) {
      case "run":
        if (this.activeRun) return this.sendControl(conn, { type: "notice", message: "A run is already in progress." });
        if (!isClassName(message.mainClass)) {
          return this.sendControl(conn, { type: "notice", message: "That is not a valid class name." });
        }
        void this.run(message.mainClass, this.nameOf(conn), message.backupId);
        return;
      case "stop":
        if (!this.activeRun) return;
        this.log("system", `Stopped by ${this.nameOf(conn)}.\n`);
        this.activeRun.abort.abort();
        return;
      case "stdin":
        if (typeof message.text !== "string" || message.text.length > MAX_STDIN_CHARS || !this.activeRun?.handle) return;
        this.log("stdin", message.text);
        this.activeRun.handle.writeStdin(message.text);
        return;
      case "eof":
        this.activeRun?.handle?.closeStdin();
        return;
      case "block":
      case "unblock": {
        const problem = conn.account?.isAdmin
          ? this.people.setBlocked(message.email, message.type === "block")
          : "Only admins can do that.";
        if (problem) this.sendControl(conn, { type: "notice", message: problem });
        return;
      }
      case "theme": {
        // Only passed on: the browsers know which themes there are.
        const problem = !conn.account?.isAdmin ? "Only admins can do that." : /^[a-z]{1,20}$/.test(String(message.theme)) ? null : "There is no such theme.";
        if (problem) this.sendControl(conn, { type: "notice", message: problem });
        else this.sendControl("all", { type: "theme", theme: String(message.theme) });
        return;
      }
      case "clear":
        this.pendingOutput = [];
        this.console = [];
        this.consoleChars = 0;
        this.sendControl("all", { type: "clear" });
        return;
      default:
        throw new Error("unknown control message");
    }
  }

  private displayName(conn: Connection): string | null {
    const state = conn.clientId === null ? undefined : (this.awareness.getStates().get(conn.clientId) as Presence | undefined);
    const name = state?.user?.name;
    return typeof name === "string" && name.trim() ? name.trim().slice(0, 40) : null;
  }

  private nameOf = (conn: Connection): string => this.displayName(conn) ?? "Someone";

  private setStatus(patch: Partial<RunStatus>) {
    this.status = { ...this.status, ...patch };
    this.sendControl("all", { type: "status", status: this.status });
  }

  private setProblems(problems: Problem[]) {
    this.problems = problems;
    this.sendControl("all", { type: "problems", problems });
  }

  private async run(mainClass: string, startedBy: string, backupId?: string) {
    const run = (this.activeRun = { abort: new AbortController(), handle: null as RunHandle | null });
    const { signal } = run.abort;
    let startedAt = Date.now();
    let release = () => {};
    let outcome: { kind: OutcomeKind; exitCode: number | null } = { kind: "sandbox-error", exitCode: null };

    try {
      // Taken now, before any await, so the run matches what its starter saw.
      const backup = backupId === undefined ? null : this.backup(backupId);
      const files = filesToRun(mainClass, this.validate(backup?.files ?? this.liveFiles()));
      this.setProblems([]);
      this.setStatus({ phase: this.limiter.busy ? "queued" : "compiling", mainClass, backup: backup?.name ?? null, startedBy });
      this.log("system", `${startedBy} ran ${mainClass}${backup ? ` from backup "${backup.name}"` : ""}\n`);

      const unavailable = await this.prepareRunner();
      if (unavailable) throw new Error(unavailable);
      release = await this.limiter.acquire(signal);
      startedAt = Date.now();
      this.setStatus({ phase: "compiling" });

      const compiled = await this.runner.compile(files, signal);
      // Editor markers belong to the live files; a backup's errors show in the console only.
      if (!backup) this.setProblems(parseDiagnostics(compiled.diagnostics));
      if (compiled.diagnostics) this.log("stderr", compiled.diagnostics);

      if (!compiled.program) {
        outcome = this.settle(compiled.exit, "compile-error");
      } else {
        try {
          signal.throwIfAborted();
          this.setStatus({ phase: "running" });
          run.handle = compiled.program.run(mainClass, (stream, text) => this.log(stream, text));
          signal.addEventListener("abort", run.handle.stop, { once: true });
          outcome = this.settle(await run.handle.done, "runtime-error");
        } finally {
          run.handle = null;
          await compiled.program.dispose();
        }
      }
    } catch (err) {
      if (signal.aborted) outcome = { kind: "stopped", exitCode: null };
      else this.log("system", `${(err as Error).message}\n`);
    } finally {
      release();
      this.flushOutput();
      this.activeRun = null;
      this.setStatus({ phase: "idle", outcome: { ...outcome, durationMs: Date.now() - startedAt } });
      if (this.connections.size === 0) this.hooks.onEmpty();
    }
  }

  private async prepareRunner(): Promise<string | null> {
    // Normally instant, but the first Docker run may wait for an image download.
    const slow = setTimeout(() => this.log("system", "Preparing the Java sandbox. The first time can take a few minutes.\n"), 3000);
    try {
      return await this.runner.check();
    } finally {
      clearTimeout(slow);
    }
  }

  /** Maps how a process ended to an outcome, and explains the abnormal ones in the console. */
  private settle(exit: ExitInfo, failure: "compile-error" | "runtime-error"): { kind: OutcomeKind; exitCode: number | null } {
    const step = failure === "compile-error" ? "Compilation" : "The program";
    const { limits } = config;
    const seconds = (failure === "compile-error" ? limits.compileTimeoutMs : limits.runTimeoutMs) / 1000;
    if (exit.error) {
      this.log("system", `${exit.error}\n`);
      return { kind: "sandbox-error", exitCode: exit.exitCode };
    }
    if (exit.outOfMemory) {
      this.log("system", `${step} was killed for using more than ${limits.memoryMb} MB of memory.\n`);
      return { kind: "memory", exitCode: exit.exitCode };
    }
    switch (exit.reason) {
      case "timeout":
        this.log("system", `${step} was stopped after the ${seconds} second time limit.\n`);
        return { kind: "timeout", exitCode: null };
      case "output-limit":
        this.log("system", `${step} was stopped after printing ${Math.round(limits.maxOutputBytes / 1024)} KB, the output limit.\n`);
        return { kind: "output-limit", exitCode: null };
      case "stopped":
        return { kind: "stopped", exitCode: null };
      default:
        return { kind: exit.exitCode === 0 ? "success" : failure, exitCode: exit.exitCode };
    }
  }

  /** Queues console text. Bursts are merged so a tight println loop does not become thousands of frames. */
  private log(stream: ConsoleEntry["stream"], text: string) {
    if (!text) return;
    const last = this.pendingOutput.at(-1);
    // Our own messages start on a fresh line, even after an unfinished prompt.
    const previous = last ?? this.console.at(-1);
    if (stream === "system" && previous && !previous.text.endsWith("\n")) text = `\n${text}`;
    if (last?.stream === stream) last.text += text;
    else this.pendingOutput.push({ stream, text });
    this.flushTimer ??= setTimeout(() => this.flushOutput(), OUTPUT_FLUSH_MS);
  }

  private flushOutput() {
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    if (!this.pendingOutput.length) return;
    const entries = this.pendingOutput;
    this.pendingOutput = [];
    for (const entry of entries) {
      this.console.push(entry);
      this.consoleChars += entry.text.length;
    }
    while (this.consoleChars > CONSOLE_HISTORY_CHARS && this.console.length > 1) {
      this.consoleChars -= this.console.shift()!.text.length;
    }
    this.sendControl("all", { type: "console", entries });
  }
}

/** Reads an awareness update's client id, insisting it describes exactly one client. */
function soleAwarenessClient(update: Uint8Array): number {
  const decoder = decoding.createDecoder(update);
  if (decoding.readVarUint(decoder) !== 1) throw new Error("awareness update must describe one client");
  return decoding.readVarUint(decoder);
}

const STARTER = `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        System.out.print("What is your name? ");
        String name = in.nextLine();
        System.out.println("Hello, " + name + "!");
    }
}
`;
