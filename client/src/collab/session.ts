import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { IndexeddbPersistence } from "y-indexeddb";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { javaPackageError, javaPathError, pathKey } from "../../../shared/java.ts";
import {
  CLOSE_BLOCKED, CLOSE_PROTOCOL_ERROR, CLOSE_ROOM_FULL, CLOSE_ROOM_TOO_LARGE, MSG_AWARENESS, MSG_CONTROL, MSG_SYNC,
  type Backup, type ClientControl, type ConsoleEntry, type Presence, type Problem, type RunnerInfo, type RunStatus, type ServerControl,
  type BlockedAccount, type Visitor,
} from "../../../shared/protocol.ts";
import { changeTheme, THEMES } from "../themes.ts";
import { resolveColorClash } from "./presence.ts";

const SILENCE_LIMIT_MS = 45_000; // the server pings every 20 s
const MAX_RETRY_MS = 8000;
const CONSOLE_CHARS = 400_000;

const FATAL: Record<number, string> = {
  [CLOSE_ROOM_FULL]: "This room is full.",
  [CLOSE_ROOM_TOO_LARGE]: "This workspace has grown past the server's size limit.",
  [CLOSE_BLOCKED]: "An admin has blocked your account from this site.",
  [CLOSE_PROTOCOL_ERROR]: "The server rejected this connection. Reload the page to rejoin.",
};

export interface RoomState {
  connection: "connecting" | "online" | "offline";
  /** True once the first full copy of the workspace has arrived. */
  synced: boolean;
  /** Set when the connection is over for good. */
  fatal: string | null;
  notice: string | null;
  runner: RunnerInfo | null;
  run: RunStatus;
  console: ConsoleEntry[];
  problems: Problem[];
  /** Who entered, with their emails. Null unless the server treats this person as an admin. */
  visitors: { list: Visitor[]; blocked: BlockedAccount[] } | null;
}

/**
 * This browser's live connection to a room: the shared Yjs document, presence,
 * and the server-owned run state. Edits made while offline stay in the
 * document and merge on reconnect.
 */
export class RoomSession {
  readonly doc = new Y.Doc();
  readonly files = this.doc.getMap<Y.Map<unknown>>("files");
  readonly backups = this.doc.getMap<Backup>("backups");
  /** Packages made with New package, by name, so they stay listed while empty. */
  readonly packages = this.doc.getMap<boolean>("packages");
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  readonly roomId: string;

  private state: RoomState = {
    connection: "connecting",
    synced: false,
    fatal: null,
    notice: null,
    runner: null,
    run: { phase: "idle", mainClass: null, backup: null, startedBy: null, outcome: null },
    console: [],
    problems: [],
    visitors: null,
  };
  private readonly listeners = new Set<() => void>();
  private ws: WebSocket | null = null;
  private destroyed = false;
  private failures = 0;
  private lastHeard = 0;
  private retryTimer = 0;
  private readonly watchdog: number;

  constructor(roomId: string, user: Presence["user"]) {
    this.roomId = roomId;
    const presence: Presence = { user, fileId: null, selection: null };
    this.awareness.setLocalState(presence);

    // A copy in this browser. It refills the room if the server has lost its disk,
    // and the CRDT makes merging an old copy into a newer room harmless.
    new IndexeddbPersistence(`oops-${roomId}`, this.doc); // closes itself with the document
    this.doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin !== this) this.send(MSG_SYNC, (e) => syncProtocol.writeUpdate(e, update));
    });
    this.awareness.on("update", (_changes: unknown, origin: unknown) => {
      if (origin !== this) return this.sendPresence();
      const color = resolveColorClash(this.awareness);
      if (color) this.setPresence("user", { name: user.name, color });
    });
    this.watchdog = window.setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN && Date.now() - this.lastHeard > SILENCE_LIMIT_MS) this.ws.close();
    }, 5000);
    window.addEventListener("online", this.retryNow);
    this.connect();
  }

  destroy() {
    this.destroyed = true;
    clearInterval(this.watchdog);
    clearTimeout(this.retryTimer);
    window.removeEventListener("online", this.retryNow);
    this.ws?.close();
    this.awareness.destroy();
    this.doc.destroy();
  }

  // ------------------------------------------------------ store for React

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getState = () => this.state;

  private update(patch: Partial<RoomState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  notify(notice: string | null) {
    this.update({ notice });
  }

  // --------------------------------------------------------------- actions

  control(message: ClientControl) {
    this.send(MSG_CONTROL, (e) => encoding.writeVarString(e, JSON.stringify(message)));
  }

  setPresence<K extends keyof Presence>(key: K, value: Presence[K]) {
    this.awareness.setLocalStateField(key, value);
  }

  text(fileId: string): Y.Text | null {
    const content = this.files.get(fileId)?.get("content");
    return content instanceof Y.Text ? content : null;
  }

  path(fileId: string): string | null {
    const path = this.files.get(fileId)?.get("path");
    return typeof path === "string" ? path : null;
  }

  /** Explains why `path` cannot be used, or returns null. `except` is the file being renamed. */
  pathError(path: string, except?: string): string | null {
    const problem = javaPathError(path);
    if (problem) return problem;
    for (const id of this.files.keys()) {
      if (id !== except && pathKey(this.path(id) ?? "") === pathKey(path)) return `${this.path(id)} already exists.`;
    }
    return null;
  }

  createFile(path: string): string {
    const folders = path.split("/");
    const name = folders.pop()!.replace(/\.java$/, "");
    const pkg = folders.length ? `package ${folders.join(".")};\n\n` : "";
    return this.addFile(path, `${pkg}public class ${name} {\n\n}\n`);
  }

  /** Explains why a package cannot be created, or returns null. */
  packageError(name: string): string | null {
    const problem = javaPackageError(name);
    if (problem) return problem;
    const existing = this.packageNames().find((other) => other.toLowerCase() === name.toLowerCase());
    return existing === undefined ? null : `${existing} already exists.`;
  }

  packageNames(): string[] {
    const used = [...this.files.keys()].map((id) => packageOfPath(this.path(id) ?? ""));
    return [...new Set([...this.packages.keys(), ...used])].filter(Boolean);
  }

  /** Makes a package with a small program in it, ready to run, and returns that file's id. */
  createPackage(name: string): string {
    const lines = [
      `package ${name};`, "", "public class Main {", "    public static void main(String[] args) {",
      `        System.out.println("Hello from ${name}!");`, "    }", "}", "",
    ];
    return this.doc.transact(() => {
      this.packages.set(name, true);
      return this.addFile(`${name.replaceAll(".", "/")}/Main.java`, lines.join("\n"));
    });
  }

  /** Deletes a package and the files directly in it. */
  deletePackage(name: string) {
    this.doc.transact(() => {
      this.packages.delete(name);
      for (const id of [...this.files.keys()]) if (packageOfPath(this.path(id) ?? "") === name) this.files.delete(id);
    });
  }

  addFile(path: string, content: string): string {
    const id = this.newId();
    this.files.set(id, new Y.Map<unknown>([["path", path], ["content", new Y.Text(content)]]));
    return id;
  }

  newId(): string {
    return crypto.getRandomValues(new Uint32Array(3)).reduce((id, n) => id + n.toString(36), "");
  }

  renameFile(fileId: string, path: string) {
    this.files.get(fileId)?.set("path", path);
  }

  deleteFile(fileId: string) {
    this.files.delete(fileId);
  }

  // ------------------------------------------------------------ connection

  private connect() {
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${scheme}://${location.host}/ws/${this.roomId}`);
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    let opened = false;

    ws.onopen = () => {
      opened = true;
      this.failures = 0;
      this.lastHeard = Date.now();
      this.send(MSG_SYNC, (e) => syncProtocol.writeSyncStep1(e, this.doc));
      this.sendPresence();
      this.update({ connection: "online" });
    };
    ws.onmessage = (event: MessageEvent<ArrayBuffer>) => {
      this.lastHeard = Date.now();
      this.receive(new Uint8Array(event.data));
    };
    ws.onclose = (event) => {
      if (this.destroyed) return;
      // Peers are unknown until we are back; keep only ourselves.
      const peers = [...this.awareness.getStates().keys()].filter((id) => id !== this.doc.clientID);
      awarenessProtocol.removeAwarenessStates(this.awareness, peers, this);
      const fatal = FATAL[event.code];
      if (fatal) return this.update({ connection: "offline", fatal });
      this.update({ connection: "offline" });
      if (!opened) void this.checkRoomExists();
      const delay = Math.min(MAX_RETRY_MS, 500 * 2 ** this.failures++) * (0.75 + Math.random() / 2);
      this.retryTimer = window.setTimeout(() => this.connect(), delay);
    };
  }

  private retryNow = () => {
    if (this.ws?.readyState !== WebSocket.CLOSED || this.state.fatal) return;
    clearTimeout(this.retryTimer);
    this.connect();
  };

  private async checkRoomExists() {
    const response = await fetch(`/api/rooms/${this.roomId}`).catch(() => null);
    if (this.destroyed) return;
    if (response?.status === 401) return location.reload(); // signed out; the page asks again, and edits are kept in this browser
    if (response?.status !== 404) return;
    clearTimeout(this.retryTimer);
    this.update({ fatal: "This room no longer exists on the server." });
  }

  private send(type: number, write: (encoder: encoding.Encoder) => void) {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, type);
    write(encoder);
    // A sync handler that had nothing to answer leaves only the type byte.
    if (encoding.length(encoder) > 1) this.ws.send(encoding.toUint8Array(encoder));
  }

  private sendPresence() {
    this.send(MSG_AWARENESS, (e) =>
      encoding.writeVarUint8Array(e, awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.doc.clientID])),
    );
  }

  private receive(frame: Uint8Array) {
    const decoder = decoding.createDecoder(frame);
    switch (decoding.readVarUint(decoder)) {
      case MSG_SYNC: {
        let kind = -1;
        this.send(MSG_SYNC, (e) => void (kind = syncProtocol.readSyncMessage(decoder, e, this.doc, this)));
        if (kind === syncProtocol.messageYjsSyncStep2 && !this.state.synced) this.update({ synced: true });
        return;
      }
      case MSG_AWARENESS:
        awarenessProtocol.applyAwarenessUpdate(this.awareness, decoding.readVarUint8Array(decoder), this);
        return;
      case MSG_CONTROL:
        return this.receiveControl(JSON.parse(decoding.readVarString(decoder)) as ServerControl);
    }
  }

  private receiveControl(message: ServerControl) {
    switch (message.type) {
      case "hello":
        return this.update({
          runner: message.runner, run: message.status, problems: message.problems, console: merge([], message.console),
        });
      case "console":
        return this.update({ console: merge(this.state.console, message.entries) });
      case "status":
        return this.update({ run: message.status });
      case "problems":
        return this.update({ problems: message.problems });
      case "visitors":
        return this.update({ visitors: { list: message.visitors, blocked: message.blocked } });
      case "theme": {
        const theme = THEMES.find(({ id }) => id === message.theme);
        if (!theme) return;
        changeTheme(theme);
        return this.update({ notice: `An admin changed everyone's theme to ${theme.name}.` });
      }
      case "clear":
        return this.update({ console: [] });
      case "notice":
        return this.update({ notice: message.message });
      case "ping":
        return;
    }
  }
}

export const packageOfPath = (path: string) => path.split("/").slice(0, -1).join(".");

/** Appends entries, joining neighbours of the same stream and dropping the oldest text past the limit. */
function merge(existing: ConsoleEntry[], added: ConsoleEntry[]): ConsoleEntry[] {
  const result = [...existing];
  for (const entry of added) {
    const last = result.at(-1);
    // Long entries stay split, so trimming can drop old output in pieces.
    if (last?.stream === entry.stream && last.text.length < 20_000) {
      result[result.length - 1] = { stream: last.stream, text: last.text + entry.text };
    } else result.push(entry);
  }
  let chars = result.reduce((n, e) => n + e.text.length, 0);
  while (chars > CONSOLE_CHARS && result.length > 1) chars -= result.shift()!.text.length;
  return result;
}
