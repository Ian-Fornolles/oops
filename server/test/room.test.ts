import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { WebSocket } from "ws";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { MSG_AWARENESS, MSG_CONTROL, MSG_SYNC, type ClientControl, type ServerControl } from "../../shared/protocol.ts";
import { createApp, type App } from "../src/app.ts";
import { config } from "../src/config.ts";
import type { SandboxRunner, SourceFile } from "../src/execution/types.ts";

const ORIGIN = "http://localhost:5173";
let dataDir: string;
let app: App;
let base: string;
let compiled: SourceFile[] = [];

/** Echoes stdin until it closes, so room behaviour is tested without a JDK. */
const fakeRunner: SandboxRunner = {
  name: "fake",
  isolated: true,
  check: async () => null,
  async compile(files) {
    compiled = files;
    const exit = { reason: "exit" as const, exitCode: 0 };
    return {
      exit,
      diagnostics: "",
      program: {
        dispose: async () => {},
        run(_main, onOutput) {
          const { promise, resolve } = Promise.withResolvers<{ reason: "exit" | "stopped"; exitCode: number | null }>();
          onOutput("stdout", "ready\n");
          return {
            done: promise,
            writeStdin: (text) => onOutput("stdout", `echo ${text}`),
            closeStdin: () => resolve(exit),
            stop: () => resolve({ reason: "stopped", exitCode: null }),
          };
        },
      },
    };
  },
};

async function start() {
  app = createApp(fakeRunner, dataDir);
  await new Promise<void>((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  base = `127.0.0.1:${(app.server.address() as AddressInfo).port}`;
}
before(async () => {
  dataDir = await mkdtemp(path.join(tmpdir(), "collab-test-"));
  await start();
});
after(async () => {
  await app.close();
  await rm(dataDir, { recursive: true, force: true });
});

const createRoom = async () => ((await (await fetch(`http://${base}/api/rooms`, { method: "POST" })).json()) as { id: string }).id;

class Client {
  doc = new Y.Doc();
  files = this.doc.getMap<Y.Map<unknown>>("files");
  awareness = new awarenessProtocol.Awareness(this.doc);
  control: ServerControl[] = [];
  ws: WebSocket;
  constructor(room: string, readonly name: string) {
    this.ws = new WebSocket(`ws://${base}/ws/${room}`, { origin: ORIGIN });
    this.doc.on("update", (u: Uint8Array, origin: unknown) => {
      if (origin !== this) this.frame(MSG_SYNC, (e) => syncProtocol.writeUpdate(e, u));
    });
    this.ws.on("open", () => {
      this.frame(MSG_SYNC, (e) => syncProtocol.writeSyncStep1(e, this.doc));
      this.awareness.setLocalState({ user: { name, color: "#fff" } });
      this.frame(MSG_AWARENESS, (e) =>
        encoding.writeVarUint8Array(e, awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.doc.clientID])));
    });
    this.ws.on("message", (data: Buffer) => {
      const d = decoding.createDecoder(new Uint8Array(data));
      const type = decoding.readVarUint(d);
      if (type === MSG_SYNC) {
        this.frame(MSG_SYNC, (e) => void syncProtocol.readSyncMessage(d, e, this.doc, this));
      } else if (type === MSG_AWARENESS) awarenessProtocol.applyAwarenessUpdate(this.awareness, decoding.readVarUint8Array(d), this);
      else this.control.push(JSON.parse(decoding.readVarString(d)));
    });
  }
  frame(type: number, write: (e: encoding.Encoder) => void) {
    const e = encoding.createEncoder();
    encoding.writeVarUint(e, type);
    write(e);
    if (encoding.length(e) > 1 && this.ws.readyState === WebSocket.OPEN) this.ws.send(encoding.toUint8Array(e));
  }
  send(message: ClientControl) {
    this.frame(MSG_CONTROL, (e) => encoding.writeVarString(e, JSON.stringify(message)));
  }
  add(id: string, filePath: string, text = "") {
    this.files.set(id, new Y.Map<unknown>([["path", filePath], ["content", new Y.Text(text)]]));
  }
  text = (id: string) => this.files.get(id)?.get("content") as Y.Text;
  paths = () => [...this.files.values()].map((f) => f.get("path") as string).sort();
  output = () => this.control.flatMap((m) => (m.type === "console" ? m.entries : m.type === "hello" ? m.console : [])).map((e) => e.text).join("");
  close() {
    this.ws.close();
    this.awareness.destroy();
  }
}

async function until(what: string, condition: () => unknown) {
  const deadline = Date.now() + 3000;
  while (!condition()) {
    if (Date.now() > deadline) assert.fail(`Timed out waiting until ${what}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

async function pair() {
  const room = await createRoom();
  const a = new Client(room, "Ada");
  const b = new Client(room, "Grace");
  await until("both are synced", () => a.files.has("main") && b.files.has("main") && a.awareness.getStates().size === 2);
  return { room, a, b };
}

test("concurrent edits to one spot converge and keep everyone's text", async () => {
  const { a, b } = await pair();
  for (let i = 0; i < 20; i++) {
    a.text("main").insert(0, "A");
    b.text("main").insert(0, "B");
  }
  await until("documents match", () => a.text("main").toString() === b.text("main").toString() && /^[AB]{40}/.test(a.text("main").toString()));
  const merged = a.text("main").toString().slice(0, 40);
  assert.equal([...merged].filter((c) => c === "A").length, 20);
  assert.equal([...merged].filter((c) => c === "B").length, 20);
  a.close(); b.close();
});

test("renaming a file while someone edits it loses nothing", async () => {
  const { a, b } = await pair();
  a.files.get("main")!.set("path", "Renamed.java");
  b.text("main").insert(0, "// hi\n");
  await until("rename and edit arrive everywhere", () =>
    [a, b].every((c) => c.paths()[0] === "Renamed.java" && c.text("main").toString().startsWith("// hi\n")));
  a.close(); b.close();
});

test("simultaneous creation of one path is settled the same way for all", async () => {
  const { a, b } = await pair();
  a.add("id-a", "Foo.java", "a");
  b.add("id-b", "foo.java", "b");
  await until("the clash is resolved", () => [a, b].every((c) => c.paths().join() === "Foo.java,Main.java,foo_2.java"));
  a.close(); b.close();
});

test("a run compiles the latest edits and streams to everyone, including late joiners", async () => {
  const { room, a, b } = await pair();
  a.text("main").insert(0, "// just typed\n");
  a.send({ type: "run", mainClass: "Main" });
  await until("output reaches both", () => [a, b].every((c) => c.output().includes("Ada ran Main\nready\n")));
  assert.ok(compiled[0].content.startsWith("// just typed\n"));

  b.send({ type: "run", mainClass: "Main" });
  await until("a second run is refused", () => b.control.some((m) => m.type === "notice"));
  b.send({ type: "stdin", text: "x\n" });
  await until("stdin is echoed", () => a.output().endsWith("x\necho x\n"));

  const late = new Client(room, "Late");
  await until("history is replayed once", () => late.output() === a.output());
  late.send({ type: "stop" });
  await until("everyone sees it stop", () => {
    const last = a.control.findLast((m) => m.type === "status");
    return last?.type === "status" && last.status.phase === "idle" && last.status.outcome?.kind === "stopped";
  });
  assert.ok(a.output().includes("\nStopped by Late."));
  a.close(); b.close(); late.close();
});

test("a backup runs its own copy and leaves live files and markers alone", async () => {
  const { a, b } = await pair();
  const files = [{ path: "Old.java", content: "class Old {}" }];
  a.doc.getMap("backups").set("b1", { name: "Monday", by: "Ada", at: 1, files });
  a.text("main").insert(0, "// live\n");
  a.send({ type: "run", mainClass: "Old", backupId: "b1" });
  await until("both see where it came from", () => [a, b].every((c) => c.output().includes('Ada ran Old from backup "Monday"\nready')));
  assert.deepEqual(compiled, files);
  assert.deepEqual(b.paths(), ["Main.java"]);
  a.send({ type: "eof" });
  await until("it ends", () => a.control.some((m) => m.type === "status" && m.status.outcome));

  compiled = [];
  a.send({ type: "run", mainClass: "Old", backupId: "gone" });
  await until("a missing backup is refused", () => b.output().includes("That backup no longer exists."));
  a.doc.getMap("backups").set("evil", { name: "x", by: "x", at: 1, files: [{ path: "../x.java", content: "" }, null] });
  a.send({ type: "run", mainClass: "Old", backupId: "evil" });
  await until("a hostile backup is refused", () => b.output().includes("../x.java:"));
  assert.deepEqual(compiled, []);
  a.close(); b.close();
});

test("hostile file names never reach the runner", async () => {
  const { a, b } = await pair();
  compiled = [];
  a.add("evil", "../../evil.java", "x");
  a.send({ type: "run", mainClass: "Main" });
  await until("the run is refused", () => b.output().includes("../../evil.java:"));
  assert.deepEqual(compiled, []);
  a.close(); b.close();
});

test("leaving removes presence", async () => {
  const { a, b } = await pair();
  b.close();
  await until("the cursor is gone", () => a.awareness.getStates().size === 1);
  a.close();
});

test("malformed frames close only the sender", async () => {
  const { a, b } = await pair();
  b.ws.send(new Uint8Array([0, 2, 255, 255, 255]));
  await until("the sender is dropped", () => b.ws.readyState === WebSocket.CLOSED);
  a.text("main").insert(0, "still fine");
  assert.equal(a.ws.readyState, WebSocket.OPEN);
  a.close(); b.close();
});

test("foreign origins and unknown rooms are refused", async () => {
  const room = await createRoom();
  const status = (id: string, origin: string) =>
    new Promise<number | undefined>((resolve) => {
      const ws = new WebSocket(`ws://${base}/ws/${id}`, { origin });
      ws.on("error", () => {});
      ws.on("unexpected-response", (_req, res) => resolve(res.statusCode));
      ws.on("open", () => resolve(101));
    });
  assert.equal(await status(room, "https://evil.example"), 403);
  assert.equal(await status("0".repeat(20), ORIGIN), 404);
  assert.equal((await fetch(`http://${base}/api/rooms/..%2F..%2Fx`)).status, 404);
});

test("creating a room needs the access code when one is set", async () => {
  const create = async (code?: string) =>
    (await fetch(`http://${base}/api/rooms`, { method: "POST", headers: code === undefined ? {} : { "X-Room-Code": code } })).status;
  config.roomCode = "s3cret";
  try {
    assert.deepEqual([await create(), await create("wrong"), await create("s3cret")], [403, 403, 201]);
  } finally {
    config.roomCode = null;
  }
});

test("a server that lost its disk refills genuine rooms from a returning browser", async () => {
  const restart = async (roomCode: string | null) => {
    await app.close();
    await rm(dataDir, { recursive: true, force: true });
    config.roomCode = roomCode;
    await start();
  };
  await restart("s3cret");
  try {
    const response = await fetch(`http://${base}/api/rooms`, { method: "POST", headers: { "X-Room-Code": "s3cret" } });
    const { id } = (await response.json()) as { id: string };
    const first = new Client(id, "First");
    await until("the room loads", () => first.files.has("main"));
    first.text("main").insert(0, "// keep me\n");
    const copy = Y.encodeStateAsUpdate(first.doc);
    first.close();

    await restart("s3cret");
    const forged = id.slice(0, 39) + (id.endsWith("0") ? "1" : "0");
    assert.equal((await fetch(`http://${base}/api/rooms/${forged}`)).status, 404);
    const newcomer = new Client(id, "Newcomer");
    await until("the empty room opens", () => newcomer.control.length > 0);
    assert.equal(newcomer.files.size, 0);
    const returning = new Client(id, "Returning");
    Y.applyUpdate(returning.doc, copy);
    await until("the newcomer gets the files", () => newcomer.files.has("main"));
    assert.ok(newcomer.text("main").toString().startsWith("// keep me\n"));
    newcomer.close(); returning.close();
  } finally {
    await restart(null);
  }
});

test("rooms survive a server restart", async () => {
  const { room, a, b } = await pair();
  a.add("extra", "Extra.java", "class Extra {}");
  await until("the file is shared", () => b.files.has("extra"));
  a.close(); b.close();
  await app.close();
  await start();
  const c = new Client(room, "Back");
  await until("the saved files load", () => c.paths().join() === "Extra.java,Main.java");
  c.close();
});
